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
export declare class InMemoryTemplateRegistry implements TemplateRegistry {
    private readonly templates;
    register(name: string, template: string): void;
    get(name: string): string | undefined;
    render(name: string, data: Record<string, unknown>): string;
}
export declare class ServiceContainer {
    private readonly factories;
    private readonly instances;
    register<T>(key: string, factory: () => T): void;
    resolve<T>(key: string): T;
}
export declare class ConsoleLogger implements Logger {
    private readonly verbose;
    constructor(verbose?: boolean);
    info(message: string, meta?: unknown): void;
    warn(message: string, meta?: unknown): void;
    error(message: string, meta?: unknown): void;
    debug(message: string, meta?: unknown): void;
}
export declare const defaultNamingStrategy: NamingStrategy;
export declare const defaultFeatures: () => GenerationConfig["features"];
export declare const createDefaultConfig: (input: string, output: string) => GenerationConfig;
export declare function runGeneratorPipeline(context: GeneratorContext, generators: Generator[]): Promise<FileArtifact[]>;
export declare function runHook<K extends keyof LifecycleHooks>(plugins: Plugin[], hook: K, ...args: Parameters<LifecycleHooks[K]>): Promise<void>;
export declare function pascalCase(value: string): string;
export declare function camelCase(value: string): string;
export declare function kebabCase(value: string): string;
//# sourceMappingURL=index.d.ts.map