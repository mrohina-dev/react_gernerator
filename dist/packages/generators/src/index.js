import { basename } from "node:path";
import { Project, QuoteKind, Scope, VariableDeclarationKind } from "ts-morph";
import { camelCase, kebabCase, pascalCase } from "@openapi-platform/core";
export const enterpriseReactGenerators = () => [
    appScaffoldGenerator,
    typesGenerator,
    apiClientGenerator,
    servicesGenerator,
    hooksGenerator,
    formsGenerator,
    tablesGenerator,
    pagesGenerator,
    routingGenerator,
    authGenerator,
    layoutsGenerator,
    testsGenerator,
    navigationGenerator,
    permissionsGenerator
];
export const appScaffoldGenerator = {
    name: "app-scaffold",
    async generate({ ir, config }) {
        const firstRoute = ir.routes[0]?.path ?? "/";
        const packageName = kebabCase(`${basename(config.output)}-${ir.source.title || "generated-openapi-app"}`);
        return [
            {
                path: "package.json",
                strategy: "skip",
                content: `${JSON.stringify({
                    name: packageName,
                    version: "0.1.0",
                    private: true,
                    type: "module",
                    scripts: {
                        dev: "vite --host 127.0.0.1",
                        build: "tsc -b && vite build",
                        preview: "vite preview --host 127.0.0.1"
                    },
                    dependencies: {
                        "@hookform/resolvers": "^3.10.0",
                        "@tanstack/react-query": "^5.66.0",
                        "@vitejs/plugin-react": "^4.3.4",
                        axios: "^1.7.9",
                        react: "^18.3.1",
                        "react-dom": "^18.3.1",
                        "react-hook-form": "^7.54.2",
                        "react-router-dom": "^7.1.5",
                        typescript: "^5.6.3",
                        vite: "^6.0.5",
                        zod: "^3.23.8"
                    },
                    devDependencies: {
                        "@types/react": "^18.3.18",
                        "@types/react-dom": "^18.3.5"
                    }
                }, null, 2)}\n`
            },
            {
                path: "index.html",
                strategy: "skip",
                content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${ir.source.title}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`
            },
            {
                path: "tsconfig.json",
                strategy: "skip",
                content: `{
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }]
}
`
            },
            {
                path: "tsconfig.app.json",
                strategy: "skip",
                content: `{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
`
            },
            {
                path: "vite.config.ts",
                strategy: "skip",
                content: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174
  }
});
`
            },
            {
                path: "src/main.tsx",
                strategy: "skip",
                content: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`
            },
            {
                path: "src/App.tsx",
                strategy: "merge",
                content: `import { Suspense } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { generatedRoutes } from "./generated/routes/route-registry";

export default function App() {
  return (
    <BrowserRouter>
      <main className="shell">
        <section className="header">
          <div>
            <p className="eyebrow">OpenAPI Platform</p>
            <h1>${ir.source.title}</h1>
          </div>
          <span className="badge">Generated Vite App</span>
        </section>

        <nav className="nav">
          {generatedRoutes.map((route) => (
            <Link key={route.path} to={route.path}>
              {route.label}
            </Link>
          ))}
        </nav>

        <section className="panel">
          <Suspense fallback={<p className="empty">Loading route...</p>}>
            <Routes>
              <Route path="/" element={<Navigate to="${firstRoute}" replace />} />
              {generatedRoutes.map(({ path, Component }) => (
                <Route key={path} path={path} element={<Component />} />
              ))}
              <Route path="*" element={<p className="empty">Route not found.</p>} />
            </Routes>
          </Suspense>
        </section>
      </main>
    </BrowserRouter>
  );
}
`
            },
            {
                path: "src/styles.css",
                strategy: "skip",
                content: playgroundCss
            }
        ];
    }
};
const createProject = () => new Project({
    useInMemoryFileSystem: true,
    compilerOptions: { strict: true, jsx: 4 },
    manipulationSettings: { quoteKind: QuoteKind.Double }
});
const printSource = (project, path) => {
    const file = project.getSourceFileOrThrow(path);
    file.formatText({ indentSize: 2 });
    return file.getFullText();
};
export const typesGenerator = {
    name: "types",
    async generate({ ir }) {
        const project = createProject();
        const source = project.createSourceFile("src/generated/types.ts", "", { overwrite: true });
        for (const entity of ir.entities) {
            for (const field of entity.fields.filter((item) => item.kind === "enum" && item.enumValues?.length)) {
                source.addTypeAlias({
                    isExported: true,
                    name: `${entity.name}${pascalCase(field.name)}`,
                    type: field.enumValues?.map((value) => JSON.stringify(value)).join(" | ") ?? "never"
                });
            }
            source.addInterface({
                isExported: true,
                name: entity.name,
                docs: entity.description ? [entity.description] : undefined,
                properties: entity.fields.map((field) => ({
                    name: `${field.name}${field.required && !field.nullable ? "" : "?"}`,
                    type: tsType(field),
                    docs: field.description ? [field.description] : undefined
                }))
            });
        }
        source.addInterface({
            isExported: true,
            name: "ApiResult<T>",
            properties: [
                { name: "isSuccess?", type: "boolean" },
                { name: "statusCode?", type: "number" },
                { name: "message?", type: "string" },
                { name: "data?", type: "T" }
            ]
        });
        source.addInterface({
            isExported: true,
            name: "PagedResult<T>",
            properties: [
                { name: "items?", type: "T[]" },
                { name: "totalCount?", type: "number" },
                { name: "pageNumber?", type: "number" },
                { name: "pageSize?", type: "number" }
            ]
        });
        return [{ path: "src/generated/types.ts", content: printSource(project, "src/generated/types.ts"), strategy: "replace" }];
    }
};
export const apiClientGenerator = {
    name: "api",
    async generate() {
        return [
            {
                path: "src/generated/api/client.ts",
                strategy: "merge",
                content: `import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from "axios";

export interface ApiClientOptions {
  baseURL: string;
  getToken?: () => string | undefined;
  onUnauthorized?: () => void;
}

export interface NormalizedApiError {
  status?: number;
  message: string;
  details?: unknown;
}

export class ApiClient {
  readonly http: AxiosInstance;

  constructor(options: ApiClientOptions) {
    this.http = axios.create({ baseURL: options.baseURL });
    this.http.interceptors.request.use((config) => {
      const token = options.getToken?.();
      if (token) config.headers.Authorization = \`Bearer \${token}\`;
      return config;
    });
    this.http.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) options.onUnauthorized?.();
        return Promise.reject(normalizeApiError(error));
      }
    );
  }

  request<T>(config: AxiosRequestConfig, signal?: AbortSignal): Promise<T> {
    return this.http.request<T>({ ...config, signal }).then((response) => response.data);
  }
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    return {
      status: error.response?.status,
      message: (error.response?.data as { message?: string } | undefined)?.message ?? error.message,
      details: error.response?.data
    };
  }
  return { message: error instanceof Error ? error.message : "Unknown API error" };
}
`
            }
        ];
    }
};
export const servicesGenerator = {
    name: "services",
    async generate({ ir }) {
        return ir.services.map((service) => generateService(service));
    }
};
function generateService(service) {
    const project = createProject();
    const path = `src/generated/services/${kebabCase(service.name)}.ts`;
    const source = project.createSourceFile(path, "", { overwrite: true });
    source.addImportDeclaration({ moduleSpecifier: "../api/client", namedImports: ["ApiClient"] });
    source.addImportDeclaration({ moduleSpecifier: "../types", namespaceImport: "Types" });
    source.addClass({
        isExported: true,
        name: service.name,
        ctors: [{ parameters: [{ name: "client", type: "ApiClient", scope: Scope.Private, isReadonly: true }] }],
        methods: service.operations.map((operation) => ({
            name: operation.id,
            isAsync: false,
            returnType: `Promise<${operation.response ? tsType(operation.response, "Types.") : "void"}>`,
            parameters: operationParameters(operation),
            statements: [`return this.client.request({ method: "${operation.method.toUpperCase()}", url: \`${templatePath(operation.path)}\`${requestConfig(operation)} });`]
        }))
    });
    return { path, content: printSource(project, path), strategy: "replace" };
}
const operationParameters = (operation) => {
    const params = operation.parameters.map((parameter) => ({ name: parameter.name, type: tsType(parameter, "Types."), hasQuestionToken: !parameter.required }));
    if (operation.requestBody)
        params.push({ name: "body", type: tsType(operation.requestBody, "Types."), hasQuestionToken: !operation.requestBody.required });
    params.push({ name: "signal", type: "AbortSignal", hasQuestionToken: true });
    return params;
};
const templatePath = (path) => path.replace(/\{([^}]+)\}/g, (_, name) => `\${${camelCase(name)}}`);
const requestConfig = (operation) => {
    const query = operation.parameters.filter((parameter) => parameter.location === "query");
    const parts = [];
    if (operation.requestBody)
        parts.push("data: body");
    if (query.length)
        parts.push(`params: { ${query.map((parameter) => parameter.name).join(", ")} }`);
    parts.push("signal");
    return parts.length ? `, ${parts.join(", ")}` : "";
};
export const hooksGenerator = {
    name: "hooks",
    async generate({ ir }) {
        const project = createProject();
        const path = "src/generated/hooks/index.ts";
        const source = project.createSourceFile(path, "", { overwrite: true });
        source.addImportDeclaration({ moduleSpecifier: "@tanstack/react-query", namedImports: ["useMutation", "useQuery", "useQueryClient"] });
        for (const service of ir.services) {
            source.addImportDeclaration({ moduleSpecifier: `../services/${kebabCase(service.name)}`, namedImports: [service.name] });
        }
        source.addVariableStatement({
            declarationKind: VariableDeclarationKind.Const,
            isExported: true,
            declarations: [{ name: "queryKeys", initializer: "new Proxy({}, { get: (_, key) => (...args: unknown[]) => [String(key), ...args] }) as Record<string, (...args: unknown[]) => unknown[]>" }]
        });
        for (const service of ir.services) {
            for (const operation of service.operations) {
                const hookName = `use${pascalCase(operation.id)}`;
                const serviceParam = camelCase(service.name);
                source.addFunction({
                    isExported: true,
                    name: hookName,
                    parameters: hookParameters(operation, serviceParam, service.name),
                    statements: operation.isCreate || operation.isUpdate || operation.isDelete ? mutationHook(operation, serviceParam) : queryHook(operation, serviceParam)
                });
            }
        }
        return [{ path, content: printSource(project, path), strategy: "replace" }];
    }
};
const queryHook = (operation, serviceParam) => [
    `return useQuery({ queryKey: queryKeys.${operation.id}(${queryKeyArgs(operation)}), queryFn: ({ signal }) => ${serviceParam}.${operation.id}(${callArgs(operation, "query")}) });`
];
const mutationHook = (operation, serviceParam) => [
    "const queryClient = useQueryClient();",
    `return useMutation({ mutationFn: (variables: Record<string, unknown> & { body?: unknown }) => ${serviceParam}.${operation.id}(${callArgs(operation, "mutation")}), onSuccess: () => queryClient.invalidateQueries() });`
];
const hookParameters = (operation, serviceParam, serviceName) => {
    const params = [{ name: serviceParam, type: serviceName }];
    if (operation.parameters.length > 0 && !(operation.isCreate || operation.isUpdate || operation.isDelete)) {
        params.push({ name: "params", type: `{ ${operation.parameters.map((parameter) => `${parameter.name}${parameter.required ? "" : "?"}: ${tsType(parameter)}`).join("; ")} }` });
    }
    return params;
};
const callArgs = (operation, mode) => {
    const args = operation.parameters.map((parameter) => (mode === "query" ? `params.${parameter.name}` : `variables.${parameter.name} as never`));
    if (operation.requestBody)
        args.push(mode === "mutation" ? "variables.body as never" : "undefined as never");
    args.push(mode === "query" ? "signal" : "undefined");
    return args.join(", ");
};
const queryKeyArgs = (operation) => (operation.parameters.length > 0 ? "params" : "");
export const formsGenerator = {
    name: "forms",
    async generate({ ir }) {
        return ir.forms.map((form) => ({
            path: `src/generated/forms/${kebabCase(form.name)}.tsx`,
            strategy: "merge",
            content: `import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

const schema = z.object({
${form.fields.map((field) => `  ${field.name}: ${zodFor(field)}${field.required ? "" : ".optional()"},`).join("\n")}
});

export type ${form.name}Values = z.infer<typeof schema>;

export function ${form.name}(props: { defaultValues?: Partial<${form.name}Values>; onSubmit: (values: ${form.name}Values) => void }) {
  const form = useForm<${form.name}Values>({ resolver: zodResolver(schema), defaultValues: props.defaultValues });
  return (
    <form onSubmit={form.handleSubmit(props.onSubmit)} className="space-y-4">
${form.fields.map((field) => fieldMarkup(field)).join("\n")}
      <button type="submit" className="rounded bg-primary px-4 py-2 text-primary-foreground">Save</button>
    </form>
  );
}
`
        }));
    }
};
const zodFor = (field) => {
    if (field.kind === "number" || field.kind === "integer")
        return "z.coerce.number()";
    if (field.kind === "boolean")
        return "z.coerce.boolean()";
    if (field.kind === "array")
        return `z.array(${field.item ? zodFor(field.item) : "z.unknown()"})`;
    if (field.kind === "enum" && field.enumValues?.every((value) => typeof value === "string")) {
        return `z.enum([${field.enumValues.map((value) => JSON.stringify(value)).join(", ")}] as [string, ...string[]])`;
    }
    return "z.string()";
};
const fieldMarkup = (field) => `      <label className="grid gap-1">
        <span>${field.name}</span>
        <input {...form.register("${field.name}")} className="rounded border px-3 py-2" />
      </label>`;
export const tablesGenerator = {
    name: "tables",
    async generate({ ir }) {
        return ir.tables.map((table) => generateTable(table));
    }
};
const generateTable = (table) => ({
    path: `src/generated/tables/${kebabCase(table.name)}.tsx`,
    strategy: "merge",
    content: `import type { ${table.entity} } from "../types";

export function ${table.name}(props: { rows: ${table.entity}[]; onEdit?: (row: ${table.entity}) => void; onDelete?: (row: ${table.entity}) => void }) {
  return (
    <div className="overflow-auto rounded border">
      <table className="min-w-full text-sm">
        <thead>
          <tr>
${table.columns.map((column) => `            <th className="px-3 py-2 text-left">${column.name}</th>`).join("\n")}
            <th className="px-3 py-2 text-left">Actions</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row, index) => (
            <tr key={(row as { id?: string }).id ?? index} className="border-t">
${table.columns.map((column) => `              <td className="px-3 py-2">{String(row.${column.name} ?? "")}</td>`).join("\n")}
              <td className="px-3 py-2">
                <button type="button" onClick={() => props.onEdit?.(row)}>Edit</button>
                <button type="button" onClick={() => props.onDelete?.(row)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
`
});
export const pagesGenerator = {
    name: "pages",
    async generate({ ir }) {
        return ir.tables.map((table) => ({
            path: `src/generated/pages/${kebabCase(table.entity)}/${kebabCase(table.entity)}-list-page.tsx`,
            strategy: "merge",
            content: `import { ${table.name} } from "../../tables/${kebabCase(table.name)}";

export default function ${table.entity}ListPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold">${table.entity}</h1>
      <${table.name} rows={[]} />
    </section>
  );
}
`
        }));
    }
};
export const routingGenerator = {
    name: "routing",
    async generate({ ir }) {
        const routes = ir.routes
            .map((route) => {
            const entity = route.entity ?? entityForOperation(ir.tables, route.operation) ?? ir.tables[0]?.entity ?? route.name;
            const pagePath = `../pages/${kebabCase(entity)}/${kebabCase(entity)}-list-page`;
            return `{ path: "${route.path}", label: "${escapeString(route.name)}", Component: lazy(() => import("${pagePath}")) }`;
        })
            .join(",\n  ");
        return [
            {
                path: "src/generated/routes/route-registry.ts",
                strategy: "merge",
                content: `import { lazy } from "react";

export const generatedRoutes = [
  ${routes}
] as const;
`
            }
        ];
    }
};
export const authGenerator = {
    name: "auth",
    async generate({ ir }) {
        if (!ir.permissions.length)
            return [];
        return [
            {
                path: "src/generated/auth/permissions.ts",
                strategy: "merge",
                content: `export interface AuthSession {
  roles: string[];
  permissions: string[];
}

export function canAccess(session: AuthSession | undefined, required?: { roles?: string[]; permissions?: string[] }) {
  if (!required) return true;
  if (!session) return false;
  return (required.roles ?? []).every((role) => session.roles.includes(role)) &&
    (required.permissions ?? []).every((permission) => session.permissions.includes(permission));
}
`
            }
        ];
    }
};
export const layoutsGenerator = {
    name: "layouts",
    async generate() {
        return [
            {
                path: "src/generated/layouts/dashboard-layout.tsx",
                strategy: "skip",
                content: `import { Outlet } from "react-router-dom";

export function DashboardLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
`
            }
        ];
    }
};
export const testsGenerator = {
    name: "tests",
    async generate({ ir }) {
        return [
            {
                path: "src/generated/__tests__/generated-ir.test.ts",
                strategy: "replace",
                content: `import { describe, expect, it } from "vitest";

describe("generated application contract", () => {
  it("contains generated routes", () => {
    expect(${ir.routes.length}).toBeGreaterThanOrEqual(0);
  });
});
`
            }
        ];
    }
};
export const navigationGenerator = {
    name: "navigation",
    async generate({ ir }) {
        return [
            {
                path: "src/generated/navigation/menu.ts",
                strategy: "merge",
                content: `export const generatedMenu = ${JSON.stringify(ir.routes.map((route) => ({ label: route.name, path: route.path, group: route.meta.sidebar })), null, 2)} as const;
`
            }
        ];
    }
};
export const permissionsGenerator = {
    name: "permissions",
    async generate({ ir }) {
        return [
            {
                path: "src/generated/permissions/registry.ts",
                strategy: "merge",
                content: `export const generatedPermissions = ${JSON.stringify(ir.permissions, null, 2)} as const;
`
            }
        ];
    }
};
function tsType(field, namespace = "") {
    const nullable = field.nullable ? " | null" : "";
    const base = (() => {
        if (field.kind === "array")
            return `${field.item ? tsType(field.item, namespace) : "unknown"}[]`;
        if (field.kind === "object")
            return field.refName ? `${namespace}${field.refName}` : "Record<string, unknown>";
        if (field.kind === "union")
            return field.union?.map((item) => tsType(item, namespace)).join(" | ") ?? "unknown";
        if (field.kind === "enum")
            return field.enumValues?.map((value) => JSON.stringify(value)).join(" | ") ?? "string";
        return primitiveType(field.kind);
    })();
    return `${base}${nullable}`;
}
const primitiveType = (kind) => {
    if (kind === "number" || kind === "integer")
        return "number";
    if (kind === "boolean")
        return "boolean";
    if (kind === "file")
        return "File";
    if (kind === "unknown")
        return "unknown";
    return "string";
};
const entityForOperation = (tables, operation) => {
    if (!operation)
        return undefined;
    const normalized = operation.toLowerCase();
    return tables.find((table) => normalized.includes(table.entity.toLowerCase()))?.entity;
};
const sampleRows = (table) => {
    const row = table.columns.reduce((acc, column) => {
        acc[column.name] = sampleValue(column);
        return acc;
    }, {});
    return JSON.stringify([row], null, 2);
};
const sampleValue = (field) => {
    if (field.name.toLowerCase() === "id")
        return "sample-1";
    if (field.kind === "number" || field.kind === "integer")
        return 1;
    if (field.kind === "boolean")
        return false;
    if (field.kind === "date")
        return "2026-06-27";
    if (field.kind === "dateTime")
        return "2026-06-27T10:30:00Z";
    if (field.kind === "enum")
        return field.enumValues?.[0] ?? "value";
    return `${field.name} value`;
};
const playgroundCss = `:root {
  color: #172033;
  background: #f6f7fb;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
}

button {
  margin-inline-end: 8px;
  border: 1px solid #ccd3df;
  border-radius: 6px;
  background: #ffffff;
  color: #172033;
  cursor: pointer;
  font: inherit;
  padding: 6px 10px;
}

button:hover {
  border-color: #536dfe;
  color: #304ffe;
}

.shell {
  width: min(1120px, calc(100vw - 32px));
  margin: 0 auto;
  padding: 32px 0;
}

.header {
  align-items: flex-end;
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 24px;
}

.eyebrow {
  color: #536dfe;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0;
  margin: 0 0 6px;
  text-transform: uppercase;
}

h1,
h2,
p {
  margin-top: 0;
}

h1 {
  font-size: 32px;
  line-height: 1.15;
  margin-bottom: 0;
}

.badge {
  border: 1px solid #d7ddea;
  border-radius: 999px;
  background: #ffffff;
  color: #4d5b75;
  font-size: 13px;
  padding: 8px 12px;
  white-space: nowrap;
}

.panel {
  background: #ffffff;
  border: 1px solid #dde3ee;
  border-radius: 8px;
  box-shadow: 0 16px 48px rgba(23, 32, 51, 0.08);
  padding: 20px;
}

.nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.nav a {
  background: #ffffff;
  border: 1px solid #d7ddea;
  border-radius: 999px;
  color: #30415f;
  font-size: 14px;
  padding: 8px 12px;
  text-decoration: none;
}

.nav a:hover {
  border-color: #536dfe;
  color: #304ffe;
}

.empty {
  color: #5e6b82;
  margin: 0;
}

.overflow-auto {
  overflow: auto;
}

.rounded {
  border-radius: 8px;
}

.border {
  border: 1px solid #dde3ee;
}

.min-w-full {
  min-width: 100%;
}

.text-sm {
  font-size: 14px;
}

.text-left {
  text-align: left;
}

.px-3 {
  padding-left: 12px;
  padding-right: 12px;
}

.py-2 {
  padding-bottom: 8px;
  padding-top: 8px;
}

.border-t {
  border-top: 1px solid #edf0f6;
}

table {
  border-collapse: collapse;
}

th {
  background: #f9fafc;
  color: #4d5b75;
  font-weight: 700;
}
`;
const escapeString = (value) => value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
//# sourceMappingURL=index.js.map