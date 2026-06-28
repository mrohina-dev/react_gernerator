export class InMemoryTemplateRegistry {
    templates = new Map();
    register(name, template) {
        this.templates.set(name, template);
    }
    get(name) {
        return this.templates.get(name);
    }
    render(name, data) {
        const template = this.get(name);
        if (!template)
            throw new Error(`Template "${name}" is not registered.`);
        return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => {
            const value = key.split(".").reduce((acc, part) => {
                if (acc && typeof acc === "object" && part in acc)
                    return acc[part];
                return undefined;
            }, data);
            return value == null ? "" : String(value);
        });
    }
}
export class ServiceContainer {
    factories = new Map();
    instances = new Map();
    register(key, factory) {
        this.factories.set(key, factory);
    }
    resolve(key) {
        if (!this.instances.has(key)) {
            const factory = this.factories.get(key);
            if (!factory)
                throw new Error(`Service "${key}" is not registered.`);
            this.instances.set(key, factory());
        }
        return this.instances.get(key);
    }
}
export class ConsoleLogger {
    verbose;
    constructor(verbose = false) {
        this.verbose = verbose;
    }
    info(message, meta) {
        console.log(formatLog("info", message, meta));
    }
    warn(message, meta) {
        console.warn(formatLog("warn", message, meta));
    }
    error(message, meta) {
        console.error(formatLog("error", message, meta));
    }
    debug(message, meta) {
        if (this.verbose)
            console.log(formatLog("debug", message, meta));
    }
}
const formatLog = (level, message, meta) => {
    const suffix = meta === undefined ? "" : ` ${JSON.stringify(meta)}`;
    return `[openapi-platform:${level}] ${message}${suffix}`;
};
export const defaultNamingStrategy = {
    entityName: pascalCase,
    fieldName: camelCase,
    operationName: (input, fallback) => camelCase(input || fallback),
    fileName: kebabCase,
    routePath: kebabCase
};
export const defaultFeatures = () => ({
    types: true,
    api: true,
    services: true,
    hooks: true,
    forms: true,
    tables: true,
    pages: true,
    routing: true,
    auth: true,
    layouts: true,
    tests: true
});
export const createDefaultConfig = (input, output) => ({
    input,
    output,
    template: "enterprise-react",
    dryRun: false,
    diff: false,
    incremental: true,
    debug: false,
    features: defaultFeatures(),
    naming: defaultNamingStrategy,
    plugins: [],
    protectedRegionPrefix: "openapi-platform"
});
export async function runGeneratorPipeline(context, generators) {
    await runHook(context.config.plugins, "beforeGenerate", context);
    const artifacts = [];
    for (const generator of generators) {
        context.logger.info(`Running ${generator.name}`);
        artifacts.push(...(await generator.generate(context)));
    }
    const pluginGenerators = context.config.plugins.flatMap((plugin) => plugin.generators ?? []);
    for (const generator of pluginGenerators) {
        context.logger.info(`Running plugin generator ${generator.name}`);
        artifacts.push(...(await generator.generate(context)));
    }
    const next = await runArtifactHook(context.config.plugins, "afterGenerate", context, artifacts);
    return next ?? artifacts;
}
export async function runHook(plugins, hook, ...args) {
    for (const plugin of plugins) {
        const fn = plugin.hooks?.[hook];
        if (fn)
            await fn(...args);
    }
}
const runArtifactHook = async (plugins, hook, context, artifacts) => {
    let current;
    for (const plugin of plugins) {
        const fn = plugin.hooks?.[hook];
        const result = await fn?.(context, current ?? artifacts);
        if (Array.isArray(result))
            current = result;
    }
    return current;
};
export function pascalCase(value) {
    return value
        .replace(/[^a-zA-Z0-9]+/g, " ")
        .split(" ")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("");
}
export function camelCase(value) {
    const pascal = pascalCase(value);
    return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}
export function kebabCase(value) {
    return value
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase();
}
//# sourceMappingURL=index.js.map