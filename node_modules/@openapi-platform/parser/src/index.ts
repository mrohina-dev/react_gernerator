import SwaggerParser from "@apidevtools/swagger-parser";
import { camelCase, pascalCase } from "@openapi-platform/core";
import type {
  Diagnostic,
  EntityModel,
  FieldKind,
  FieldModel,
  FormModel,
  HttpMethod,
  OpenApiIR,
  OperationModel,
  OperationParameterModel,
  PermissionModel,
  RouteModel,
  ServiceModel,
  TableModel
} from "@openapi-platform/ir";
import { emptyPermissions } from "@openapi-platform/ir";

type SchemaObject = Record<string, unknown>;
type OpenApiDocument = Record<string, unknown>;

const methods: HttpMethod[] = ["get", "post", "put", "patch", "delete", "head", "options", "trace"];

export interface ParseOptions {
  input: string;
}

export async function parseOpenApi(options: ParseOptions): Promise<OpenApiIR> {
  const document = (await SwaggerParser.bundle(options.input, {
    dereference: { circular: "ignore" },
    resolve: { external: true }
  })) as OpenApiDocument;

  return buildIR(document);
}

export function buildIR(document: OpenApiDocument): OpenApiIR {
  const diagnostics: Diagnostic[] = [];
  const schemas = getSchemas(document);
  const entities = Object.entries(schemas).map(([name, schema]) =>
    schemaToEntity(name, schema as SchemaObject, schemas, new Set(), diagnostics)
  );
  const operations = buildOperations(document, schemas, diagnostics);
  const services = buildServices(operations);
  const routes = buildRoutes(operations);
  const forms = buildForms(entities, operations);
  const tables = buildTables(entities, operations);
  const permissions = uniquePermissions(operations.map((operation) => operation.permissions));

  return {
    source: {
      title: String((document.info as SchemaObject | undefined)?.title ?? "OpenAPI Platform"),
      version: String((document.info as SchemaObject | undefined)?.version ?? "0.0.0"),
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

const getSchemas = (document: OpenApiDocument): Record<string, unknown> => {
  const components = document.components as SchemaObject | undefined;
  const definitions = document.definitions as SchemaObject | undefined;
  return ((components?.schemas as Record<string, unknown> | undefined) ?? definitions ?? {}) as Record<string, unknown>;
};

function schemaToEntity(
  name: string,
  schema: SchemaObject,
  schemas: Record<string, unknown>,
  seen: Set<string>,
  diagnostics: Diagnostic[]
): EntityModel {
  const normalized = normalizeSchema(schema, schemas, seen, diagnostics, `#/components/schemas/${name}`);
  const required = new Set((normalized.required as string[] | undefined) ?? []);
  const properties = (normalized.properties as Record<string, SchemaObject> | undefined) ?? {};
  return {
    name: pascalCase(name),
    description: normalized.description as string | undefined,
    circular: seen.has(name),
    discriminator: getDiscriminator(normalized),
    variants: getVariants(normalized),
    fields: Object.entries(properties).map(([fieldName, fieldSchema]) =>
      schemaToField(fieldName, fieldSchema, schemas, required.has(fieldName), seen, diagnostics)
    )
  };
}

function normalizeSchema(
  schema: SchemaObject,
  schemas: Record<string, unknown>,
  seen: Set<string>,
  diagnostics: Diagnostic[],
  path: string
): SchemaObject {
  const ref = schema.$ref as string | undefined;
  if (ref) {
    const refName = ref.split("/").pop();
    if (!refName) return schema;
    if (seen.has(refName)) {
      diagnostics.push({ level: "warning", code: "circular-ref", message: `Circular reference detected for ${refName}`, path });
      return { type: "object", title: refName, "x-circular-ref": true };
    }
    const next = schemas[refName] as SchemaObject | undefined;
    if (!next) return schema;
    return normalizeSchema(next, schemas, new Set([...seen, refName]), diagnostics, ref);
  }

  if (Array.isArray(schema.allOf)) {
    const merged = schema.allOf
      .map((part, index) => normalizeSchema(part as SchemaObject, schemas, seen, diagnostics, `${path}/allOf/${index}`))
      .reduce<SchemaObject>(
        (acc, part) => ({
          ...acc,
          ...part,
          required: [...new Set([...(acc.required as string[] | undefined) ?? [], ...(part.required as string[] | undefined) ?? []])],
          properties: { ...((acc.properties as SchemaObject | undefined) ?? {}), ...((part.properties as SchemaObject | undefined) ?? {}) }
        }),
        {}
      );
    return { ...schema, ...merged, allOf: undefined };
  }

  return schema;
}

function schemaToField(
  name: string,
  schema: SchemaObject,
  schemas: Record<string, unknown>,
  required: boolean,
  seen: Set<string>,
  diagnostics: Diagnostic[]
): FieldModel {
  const normalized = normalizeSchema(schema, schemas, seen, diagnostics, name);
  const refName = typeof schema.$ref === "string" ? pascalCase(schema.$ref.split("/").pop() ?? name) : undefined;
  const unionSchemas = ((normalized.oneOf ?? normalized.anyOf) as SchemaObject[] | undefined) ?? undefined;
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
    description: normalized.description as string | undefined,
    enumValues: normalized.enum as Array<string | number | boolean> | undefined,
    fields: kind === "object" ? nestedFields(normalized, schemas, seen, diagnostics) : undefined,
    item: kind === "array" ? schemaToField("item", (normalized.items as SchemaObject | undefined) ?? {}, schemas, true, seen, diagnostics) : undefined,
    union: unionSchemas?.map((part, index) => schemaToField(`${name}${index}`, part, schemas, true, seen, diagnostics)),
    discriminator: getDiscriminator(normalized),
    refName
  };
}

const nestedFields = (
  schema: SchemaObject,
  schemas: Record<string, unknown>,
  seen: Set<string>,
  diagnostics: Diagnostic[]
): FieldModel[] => {
  const required = new Set((schema.required as string[] | undefined) ?? []);
  return Object.entries((schema.properties as Record<string, SchemaObject> | undefined) ?? {}).map(([name, value]) =>
    schemaToField(name, value, schemas, required.has(name), seen, diagnostics)
  );
};

const inferKind = (schema: SchemaObject, unionSchemas?: SchemaObject[]): FieldKind => {
  if (unionSchemas) return "union";
  if (schema.enum) return "enum";
  if (schema.type === "array") return "array";
  if (schema.type === "object" || schema.properties || schema.$ref) return "object";
  if (schema.type === "integer") return "integer";
  if (schema.type === "number") return "number";
  if (schema.type === "boolean") return "boolean";
  if (schema.type === "string" && schema.format === "binary") return "file";
  if (schema.type === "string" && schema.format === "date") return "date";
  if (schema.type === "string" && schema.format === "date-time") return "dateTime";
  if (schema.type === "string") return "string";
  return "unknown";
};

const inferTypeName = (name: string, schema: SchemaObject, kind: FieldKind, refName?: string): string => {
  if (refName) return refName;
  if (kind === "array") return `${inferTypeName(name, (schema.items as SchemaObject | undefined) ?? {}, inferKind((schema.items as SchemaObject | undefined) ?? {}))}[]`;
  if (kind === "enum") return pascalCase(name);
  if (kind === "object") return pascalCase((schema.title as string | undefined) ?? name);
  if (kind === "union") return "unknown";
  if (kind === "integer" || kind === "number") return "number";
  if (kind === "boolean") return "boolean";
  if (kind === "file") return "File";
  if (kind === "date" || kind === "dateTime" || kind === "string") return "string";
  return "unknown";
};

function buildOperations(document: OpenApiDocument, schemas: Record<string, unknown>, diagnostics: Diagnostic[]): OperationModel[] {
  const paths = (document.paths as Record<string, SchemaObject> | undefined) ?? {};
  const result: OperationModel[] = [];
  for (const [path, item] of Object.entries(paths)) {
    for (const method of methods) {
      const operation = item[method] as SchemaObject | undefined;
      if (!operation) continue;
      const tag = ((operation.tags as string[] | undefined)?.[0] ?? path.split("/").filter(Boolean)[0] ?? "default").toString();
      const fallback = `${method}-${path}`;
      const id = camelCase(String(operation.operationId ?? fallback));
      result.push({
        id,
        method,
        path,
        tag: pascalCase(tag),
        summary: operation.summary as string | undefined,
        description: operation.description as string | undefined,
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

const readParameters = (
  operation: SchemaObject,
  pathItem: SchemaObject,
  schemas: Record<string, unknown>,
  diagnostics: Diagnostic[]
): OperationParameterModel[] => {
  const parameters = [...((pathItem.parameters as SchemaObject[] | undefined) ?? []), ...((operation.parameters as SchemaObject[] | undefined) ?? [])];
  return parameters.map((parameter) => ({
    ...schemaToField(
      String(parameter.name ?? "parameter"),
      (parameter.schema as SchemaObject | undefined) ?? parameter,
      schemas,
      parameter.required === true,
      new Set(),
      diagnostics
    ),
    location: (parameter.in as OperationParameterModel["location"] | undefined) ?? "query"
  }));
};

const readRequestBody = (operation: SchemaObject, schemas: Record<string, unknown>, diagnostics: Diagnostic[]): FieldModel | undefined => {
  const body = operation.requestBody as SchemaObject | undefined;
  const content = body?.content as Record<string, SchemaObject> | undefined;
  const media = content?.["application/json"] ?? content?.["multipart/form-data"] ?? Object.values(content ?? {})[0];
  const schema = media?.schema as SchemaObject | undefined;
  return schema ? schemaToField("body", schema, schemas, body?.required === true, new Set(), diagnostics) : undefined;
};

const readResponse = (operation: SchemaObject, schemas: Record<string, unknown>, diagnostics: Diagnostic[]): FieldModel | undefined => {
  const responses = operation.responses as Record<string, SchemaObject> | undefined;
  const response = responses?.["200"] ?? responses?.["201"] ?? responses?.["204"] ?? Object.values(responses ?? {})[0];
  const content = response?.content as Record<string, SchemaObject> | undefined;
  const media = content?.["application/json"] ?? content?.["text/plain"] ?? Object.values(content ?? {})[0];
  const schema = media?.schema as SchemaObject | undefined;
  return schema ? schemaToField("response", schema, schemas, true, new Set(), diagnostics) : undefined;
};

const readPermissions = (operation: SchemaObject): PermissionModel => ({
  roles: stringArray(operation["x-roles"]),
  permissions: stringArray(operation["x-permissions"])
});

const stringArray = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : typeof value === "string" ? [value] : []);

const buildServices = (operations: OperationModel[]): ServiceModel[] => {
  const byTag = new Map<string, OperationModel[]>();
  for (const operation of operations) byTag.set(operation.tag, [...(byTag.get(operation.tag) ?? []), operation]);
  return [...byTag.entries()].map(([tag, serviceOperations]) => ({
    name: `${tag}Service`,
    tag,
    basePath: commonPrefix(serviceOperations.map((operation) => operation.path)),
    operations: serviceOperations
  }));
};

const buildRoutes = (operations: OperationModel[]): RouteModel[] =>
  operations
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

const routePathFor = (operation: OperationModel): string => {
  const base = `/${operation.tag.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`;
  if (operation.isCreate) return `${base}/create`;
  if (operation.isUpdate) return `${base}/:id/edit`;
  if (operation.isDetail) return `${base}/:id`;
  return base;
};

const buildForms = (entities: EntityModel[], operations: OperationModel[]): FormModel[] =>
  entities.flatMap((entity) => {
    const create = operations.find((operation) => operation.isCreate && matchesEntity(operation, entity.name));
    const update = operations.find((operation) => operation.isUpdate && matchesEntity(operation, entity.name));
    return [
      { name: `${entity.name}CreateForm`, entity: entity.name, mode: "create", fields: writableFields(entity), submitOperation: create?.id },
      { name: `${entity.name}EditForm`, entity: entity.name, mode: "edit", fields: writableFields(entity), submitOperation: update?.id }
    ] as FormModel[];
  });

const buildTables = (entities: EntityModel[], operations: OperationModel[]): TableModel[] =>
  entities.map((entity) => ({
    name: `${entity.name}Table`,
    entity: entity.name,
    columns: entity.fields.filter((field) => !field.writeOnly && field.kind !== "object" && field.kind !== "array").slice(0, 12),
    listOperation: operations.find((operation) => operation.isList && matchesEntity(operation, entity.name))?.id,
    rowActions: ["details", "edit", "delete"]
  }));

const matchesEntity = (operation: OperationModel, entity: string): boolean =>
  [operation.id, operation.path, operation.requestBody?.refName, operation.response?.refName].filter(Boolean).some((value) => String(value).includes(entity));

const writableFields = (entity: EntityModel): FieldModel[] =>
  entity.fields.filter((field) => !field.readOnly && field.name.toLowerCase() !== "id");

const commonPrefix = (paths: string[]): string => {
  if (paths.length === 0) return "/";
  const parts = paths.map((path) => path.split("/").filter(Boolean));
  const prefix: string[] = [];
  for (let index = 0; index < Math.min(...parts.map((part) => part.length)); index += 1) {
    const segment = parts[0]?.[index];
    if (!segment || parts.some((part) => part[index] !== segment)) break;
    prefix.push(segment);
  }
  return `/${prefix.join("/")}`;
};

const uniquePermissions = (permissions: PermissionModel[]): PermissionModel[] => {
  const seen = new Set<string>();
  return permissions.filter((permission) => {
    const key = JSON.stringify(permission);
    if (seen.has(key)) return false;
    seen.add(key);
    return permission.roles.length > 0 || permission.permissions.length > 0;
  });
};

const getDiscriminator = (schema: SchemaObject): string | undefined => {
  const discriminator = schema.discriminator as SchemaObject | undefined;
  return discriminator?.propertyName as string | undefined;
};

const getVariants = (schema: SchemaObject): string[] =>
  [...((schema.oneOf as SchemaObject[] | undefined) ?? []), ...((schema.anyOf as SchemaObject[] | undefined) ?? [])]
    .map((part) => part.$ref as string | undefined)
    .filter((value): value is string => Boolean(value))
    .map((value) => pascalCase(value.split("/").pop() ?? value));

export { emptyPermissions };
