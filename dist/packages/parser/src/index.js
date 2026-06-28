import SwaggerParser from "@apidevtools/swagger-parser";
import { camelCase, pascalCase } from "@openapi-platform/core";
import { emptyPermissions } from "@openapi-platform/ir";
const methods = ["get", "post", "put", "patch", "delete", "head", "options", "trace"];
export async function parseOpenApi(options) {
    const document = (await SwaggerParser.bundle(options.input, {
        dereference: { circular: "ignore" },
        resolve: { external: true }
    }));
    return buildIR(document);
}
export function buildIR(document) {
    const diagnostics = [];
    const schemas = getSchemas(document);
    const entities = Object.entries(schemas).map(([name, schema]) => schemaToEntity(name, schema, schemas, new Set(), diagnostics));
    const operations = buildOperations(document, schemas, diagnostics);
    const services = buildServices(operations);
    const routes = buildRoutes(operations);
    const forms = buildForms(entities, operations);
    const tables = buildTables(entities, operations);
    const permissions = uniquePermissions(operations.map((operation) => operation.permissions));
    return {
        source: {
            title: String(document.info?.title ?? "OpenAPI Platform"),
            version: String(document.info?.version ?? "0.0.0"),
            openapiVersion: String(document.openapi ?? document.swagger ?? "unknown")
        },
        entities,
        operations,
        services,
        routes,
        forms,
        tables,
        permissions,
        layouts: [{ name: "DashboardLayout", routePrefix: "/", navigation: routes }],
        diagnostics
    };
}
const getSchemas = (document) => {
    const components = document.components;
    const definitions = document.definitions;
    return (components?.schemas ?? definitions ?? {});
};
function schemaToEntity(name, schema, schemas, seen, diagnostics) {
    const normalized = normalizeSchema(schema, schemas, seen, diagnostics, `#/components/schemas/${name}`);
    const required = new Set(normalized.required ?? []);
    const properties = normalized.properties ?? {};
    return {
        name: pascalCase(name),
        description: normalized.description,
        circular: seen.has(name),
        discriminator: getDiscriminator(normalized),
        variants: getVariants(normalized),
        fields: Object.entries(properties).map(([fieldName, fieldSchema]) => schemaToField(fieldName, fieldSchema, schemas, required.has(fieldName), seen, diagnostics))
    };
}
function normalizeSchema(schema, schemas, seen, diagnostics, path) {
    const ref = schema.$ref;
    if (ref) {
        const refName = ref.split("/").pop();
        if (!refName)
            return schema;
        if (seen.has(refName)) {
            diagnostics.push({ level: "warning", code: "circular-ref", message: `Circular reference detected for ${refName}`, path });
            return { type: "object", title: refName, "x-circular-ref": true };
        }
        const next = schemas[refName];
        if (!next)
            return schema;
        return normalizeSchema(next, schemas, new Set([...seen, refName]), diagnostics, ref);
    }
    if (Array.isArray(schema.allOf)) {
        const merged = schema.allOf
            .map((part, index) => normalizeSchema(part, schemas, seen, diagnostics, `${path}/allOf/${index}`))
            .reduce((acc, part) => ({
            ...acc,
            ...part,
            required: [...new Set([...acc.required ?? [], ...part.required ?? []])],
            properties: { ...(acc.properties ?? {}), ...(part.properties ?? {}) }
        }), {});
        return { ...schema, ...merged, allOf: undefined };
    }
    return schema;
}
function schemaToField(name, schema, schemas, required, seen, diagnostics) {
    const normalized = normalizeSchema(schema, schemas, seen, diagnostics, name);
    const refName = typeof schema.$ref === "string" ? pascalCase(schema.$ref.split("/").pop() ?? name) : undefined;
    const unionSchemas = (normalized.oneOf ?? normalized.anyOf) ?? undefined;
    const kind = inferKind(normalized, unionSchemas);
    const typeName = inferTypeName(name, normalized, kind, refName);
    return {
        name: camelCase(name),
        typeName,
        kind,
        required,
        nullable: normalized.nullable === true,
        readOnly: normalized.readOnly === true,
        writeOnly: normalized.writeOnly === true,
        description: normalized.description,
        enumValues: normalized.enum,
        fields: kind === "object" ? nestedFields(normalized, schemas, seen, diagnostics) : undefined,
        item: kind === "array" ? schemaToField("item", normalized.items ?? {}, schemas, true, seen, diagnostics) : undefined,
        union: unionSchemas?.map((part, index) => schemaToField(`${name}${index}`, part, schemas, true, seen, diagnostics)),
        discriminator: getDiscriminator(normalized),
        refName
    };
}
const nestedFields = (schema, schemas, seen, diagnostics) => {
    const required = new Set(schema.required ?? []);
    return Object.entries(schema.properties ?? {}).map(([name, value]) => schemaToField(name, value, schemas, required.has(name), seen, diagnostics));
};
const inferKind = (schema, unionSchemas) => {
    if (unionSchemas)
        return "union";
    if (schema.enum)
        return "enum";
    if (schema.type === "array")
        return "array";
    if (schema.type === "object" || schema.properties || schema.$ref)
        return "object";
    if (schema.type === "integer")
        return "integer";
    if (schema.type === "number")
        return "number";
    if (schema.type === "boolean")
        return "boolean";
    if (schema.type === "string" && schema.format === "binary")
        return "file";
    if (schema.type === "string" && schema.format === "date")
        return "date";
    if (schema.type === "string" && schema.format === "date-time")
        return "dateTime";
    if (schema.type === "string")
        return "string";
    return "unknown";
};
const inferTypeName = (name, schema, kind, refName) => {
    if (refName)
        return refName;
    if (kind === "array")
        return `${inferTypeName(name, schema.items ?? {}, inferKind(schema.items ?? {}))}[]`;
    if (kind === "enum")
        return pascalCase(name);
    if (kind === "object")
        return pascalCase(schema.title ?? name);
    if (kind === "union")
        return "unknown";
    if (kind === "integer" || kind === "number")
        return "number";
    if (kind === "boolean")
        return "boolean";
    if (kind === "file")
        return "File";
    if (kind === "date" || kind === "dateTime" || kind === "string")
        return "string";
    return "unknown";
};
function buildOperations(document, schemas, diagnostics) {
    const paths = document.paths ?? {};
    const result = [];
    for (const [path, item] of Object.entries(paths)) {
        for (const method of methods) {
            const operation = item[method];
            if (!operation)
                continue;
            const tag = (operation.tags?.[0] ?? path.split("/").filter(Boolean)[0] ?? "default").toString();
            const fallback = `${method}-${path}`;
            const id = camelCase(String(operation.operationId ?? fallback));
            result.push({
                id,
                method,
                path,
                tag: pascalCase(tag),
                summary: operation.summary,
                description: operation.description,
                permissions: readPermissions(operation),
                parameters: readParameters(operation, item, schemas, diagnostics),
                requestBody: readRequestBody(operation, schemas, diagnostics),
                response: readResponse(operation, schemas, diagnostics),
                isList: /list|search|getAll|paged/i.test(id) || method === "get",
                isCreate: method === "post" || /create|add/i.test(id),
                isUpdate: method === "put" || method === "patch" || /update|edit/i.test(id),
                isDelete: method === "delete" || /delete|remove/i.test(id),
                isDetail: method === "get" && /byId|detail|get/i.test(id) && !/all|list|search/i.test(id)
            });
        }
    }
    return result;
}
const readParameters = (operation, pathItem, schemas, diagnostics) => {
    const parameters = [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])];
    return parameters.map((parameter) => ({
        ...schemaToField(String(parameter.name ?? "parameter"), parameter.schema ?? parameter, schemas, parameter.required === true, new Set(), diagnostics),
        location: parameter.in ?? "query"
    }));
};
const readRequestBody = (operation, schemas, diagnostics) => {
    const body = operation.requestBody;
    const content = body?.content;
    const media = content?.["application/json"] ?? content?.["multipart/form-data"] ?? Object.values(content ?? {})[0];
    const schema = media?.schema;
    return schema ? schemaToField("body", schema, schemas, body?.required === true, new Set(), diagnostics) : undefined;
};
const readResponse = (operation, schemas, diagnostics) => {
    const responses = operation.responses;
    const response = responses?.["200"] ?? responses?.["201"] ?? responses?.["204"] ?? Object.values(responses ?? {})[0];
    const content = response?.content;
    const media = content?.["application/json"] ?? content?.["text/plain"] ?? Object.values(content ?? {})[0];
    const schema = media?.schema;
    return schema ? schemaToField("response", schema, schemas, true, new Set(), diagnostics) : undefined;
};
const readPermissions = (operation) => ({
    roles: stringArray(operation["x-roles"]),
    permissions: stringArray(operation["x-permissions"])
});
const stringArray = (value) => (Array.isArray(value) ? value.map(String) : typeof value === "string" ? [value] : []);
const buildServices = (operations) => {
    const byTag = new Map();
    for (const operation of operations)
        byTag.set(operation.tag, [...(byTag.get(operation.tag) ?? []), operation]);
    return [...byTag.entries()].map(([tag, serviceOperations]) => ({
        name: `${tag}Service`,
        tag,
        basePath: commonPrefix(serviceOperations.map((operation) => operation.path)),
        operations: serviceOperations
    }));
};
const buildRoutes = (operations) => operations
    .filter((operation) => operation.isList || operation.isCreate || operation.isUpdate || operation.isDetail)
    .map((operation) => ({
    id: `${operation.tag}.${operation.id}`,
    path: routePathFor(operation),
    name: operation.summary ?? operation.id,
    entity: operation.response?.refName ?? operation.requestBody?.refName,
    operation: operation.id,
    componentName: `${pascalCase(operation.id)}Page`,
    lazy: true,
    layout: "DashboardLayout",
    permissions: operation.permissions,
    children: [],
    meta: { breadcrumb: [operation.tag, operation.summary ?? operation.id], sidebar: operation.tag }
}));
const routePathFor = (operation) => {
    const base = `/${operation.tag.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
    if (operation.isCreate)
        return `${base}/create`;
    if (operation.isUpdate)
        return `${base}/:id/edit`;
    if (operation.isDetail)
        return `${base}/:id`;
    return base;
};
const buildForms = (entities, operations) => entities.flatMap((entity) => {
    const create = operations.find((operation) => operation.isCreate && matchesEntity(operation, entity.name));
    const update = operations.find((operation) => operation.isUpdate && matchesEntity(operation, entity.name));
    return [
        { name: `${entity.name}CreateForm`, entity: entity.name, mode: "create", fields: writableFields(entity), submitOperation: create?.id },
        { name: `${entity.name}EditForm`, entity: entity.name, mode: "edit", fields: writableFields(entity), submitOperation: update?.id }
    ];
});
const buildTables = (entities, operations) => entities.map((entity) => ({
    name: `${entity.name}Table`,
    entity: entity.name,
    columns: entity.fields.filter((field) => !field.writeOnly && field.kind !== "object" && field.kind !== "array").slice(0, 12),
    listOperation: operations.find((operation) => operation.isList && matchesEntity(operation, entity.name))?.id,
    rowActions: ["details", "edit", "delete"]
}));
const matchesEntity = (operation, entity) => [operation.id, operation.path, operation.requestBody?.refName, operation.response?.refName].filter(Boolean).some((value) => String(value).includes(entity));
const writableFields = (entity) => entity.fields.filter((field) => !field.readOnly && field.name.toLowerCase() !== "id");
const commonPrefix = (paths) => {
    if (paths.length === 0)
        return "/";
    const parts = paths.map((path) => path.split("/").filter(Boolean));
    const prefix = [];
    for (let index = 0; index < Math.min(...parts.map((part) => part.length)); index += 1) {
        const segment = parts[0]?.[index];
        if (!segment || parts.some((part) => part[index] !== segment))
            break;
        prefix.push(segment);
    }
    return `/${prefix.join("/")}`;
};
const uniquePermissions = (permissions) => {
    const seen = new Set();
    return permissions.filter((permission) => {
        const key = JSON.stringify(permission);
        if (seen.has(key))
            return false;
        seen.add(key);
        return permission.roles.length > 0 || permission.permissions.length > 0;
    });
};
const getDiscriminator = (schema) => {
    const discriminator = schema.discriminator;
    return discriminator?.propertyName;
};
const getVariants = (schema) => [...(schema.oneOf ?? []), ...(schema.anyOf ?? [])]
    .map((part) => part.$ref)
    .filter((value) => Boolean(value))
    .map((value) => pascalCase(value.split("/").pop() ?? value));
export { emptyPermissions };
//# sourceMappingURL=index.js.map