import type { OpenApiIR } from "@openapi-platform/ir";

export interface FileArtifact {
  path: string;
  content: string;
  overwrite?: boolean;
  strategy?: "replace" | "merge" | "skip";
}

export interface GenerationConfig {
  input: string;
  output: string;
  template: "enterprise-react" | "husha-hrm" | string;
  dryRun: boolean;
  diff: boolean;
  incremental: boolean;
  debug: boolean;
  features: {
    types: boolean;
    api: boolean;
    services: boolean;
    hooks: boolean;
    forms: boolean;
    tables: boolean;
    pages: boolean;
    routing: boolean;
    auth: boolean;
    layouts: boolean;
    tests: boolean;
  };
  naming: NamingStrategy;
  plugins: Plugin[];
  protectedRegionPrefix: string;
}

export interface NamingStrategy {
  entityName(input: string): string;
  fieldName(input: string): string;
  operationName(input: string, fallback: string): string;
  fileName(input: string): string;
  routePath(input: string): string;
}

export interface GeneratorContext {
  ir: OpenApiIR;
  config: GenerationConfig;
  logger: Logger;
  templates: TemplateRegistry;
  services: ServiceContainer;
}

export interface Generator {
  name: string;
  generate(context: GeneratorContext): Promise<FileArtifact[]>;
}

export interface Plugin {
  name: string;
  generators?: Generator[];
  templates?: Record<string, string>;
  hooks?: Partial<LifecycleHooks>;
  configure?(config: GenerationConfig): GenerationConfig | Promise<GenerationConfig>;
}

export interface LifecycleHooks {
  beforeParse(input: string): Promise<void> | void;
  afterParse(ir: OpenApiIR): Promise<OpenApiIR | void> | OpenApiIR | void;
  beforeGenerate(context: GeneratorContext): Promise<void> | void;
  afterGenerate(context: GeneratorContext, artifacts: FileArtifact[]): Promise<FileArtifact[] | void> | FileArtifact[] | void;
  beforeWrite(artifacts: FileArtifact[]): Promise<FileArtifact[] | void> | FileArtifact[] | void;
  afterWrite(summary: WriteSummary): Promise<void> | void;
}

export interface WriteSummary {
  written: number;
  skipped: number;
  merged: number;
  conflicts: number;
  artifacts: FileArtifact[];
}

export interface Logger {
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
  debug(message: string, meta?: unknown): void;
}

export interface TemplateRegistry {
  register(name: string, template: string): void;
  get(name: string): string | undefined;
  render(name: string, data: Record<string, unknown>): string;
}

export class InMemoryTemplateRegistry implements TemplateRegistry {
  private readonly templates = new Map<string, string>();

  register(name: string, template: string): void {
    this.templates.set(name, template);
  }

  get(name: string): string | undefined {
    return this.templates.get(name);
  }

  render(name: string, data: Record<string, unknown>): string {
    const template = this.get(name);
    if (!template) throw new Error(`Template "${name}" is not registered.`);
    return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
      const value = key.split(".").reduce<unknown>((acc, part) => {
        if (acc && typeof acc === "object" && part in acc) return (acc as Record<string, unknown>)[part];
        return undefined;
      }, data);
      return value == null ? "" : String(value);
    });
  }
}

export class ServiceContainer {
  private readonly factories = new Map<string, () => unknown>();
  private readonly instances = new Map<string, unknown>();

  register<T>(key: string, factory: () => T): void {
    this.factories.set(key, factory);
  }

  resolve<T>(key: string): T {
    if (!this.instances.has(key)) {
      const factory = this.factories.get(key);
      if (!factory) throw new Error(`Service "${key}" is not registered.`);
      this.instances.set(key, factory());
    }
    return this.instances.get(key) as T;
  }
}

export class ConsoleLogger implements Logger {
  constructor(private readonly verbose = false) {}

  info(message: string, meta?: unknown): void {
    console.log(formatLog("info", message, meta));
  }

  warn(message: string, meta?: unknown): void {
    console.warn(formatLog("warn", message, meta));
  }

  error(message: string, meta?: unknown): void {
    console.error(formatLog("error", message, meta));
  }

  debug(message: string, meta?: unknown): void {
    if (this.verbose) console.log(formatLog("debug", message, meta));
  }
}

const formatLog = (level: string, message: string, meta?: unknown): string => {
  const suffix = meta === undefined ? "" : ` ${JSON.stringify(meta)}`;
  return `[openapi-platform:${level}] ${message}${suffix}`;
};

export const defaultNamingStrategy: NamingStrategy = {
  entityName: pascalCase,
  fieldName: camelCase,
  operationName: (input, fallback) => camelCase(input || fallback),
  fileName: kebabCase,
  routePath: kebabCase
};

export const defaultFeatures = (): GenerationConfig["features"] => ({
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

export const createDefaultConfig = (input: string, output: string): GenerationConfig => ({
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

export async function runGeneratorPipeline(
  context: GeneratorContext,
  generators: Generator[]
): Promise<FileArtifact[]> {
  await runHook(context.config.plugins, "beforeGenerate", context);
  const artifacts: FileArtifact[] = [];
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

export async function runHook<K extends keyof LifecycleHooks>(
  plugins: Plugin[],
  hook: K,
  ...args: Parameters<LifecycleHooks[K]>
): Promise<void> {
  for (const plugin of plugins) {
    const fn = plugin.hooks?.[hook] as ((...inner: unknown[]) => unknown) | undefined;
    if (fn) await fn(...args);
  }
}

const runArtifactHook = async (
  plugins: Plugin[],
  hook: "afterGenerate",
  context: GeneratorContext,
  artifacts: FileArtifact[]
): Promise<FileArtifact[] | undefined> => {
  let current: FileArtifact[] | undefined;
  for (const plugin of plugins) {
    const fn = plugin.hooks?.[hook];
    const result = await fn?.(context, current ?? artifacts);
    if (Array.isArray(result)) current = result;
  }
  return current;
};

export function pascalCase(value: string): string {
  return value
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

export function camelCase(value: string): string {
  const pascal = pascalCase(value);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

export function kebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}
