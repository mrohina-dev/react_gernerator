import type { FileArtifact, Logger, WriteSummary } from "@openapi-platform/core";
export interface WriterOptions {
    output: string;
    dryRun?: boolean;
    diff?: boolean;
    rollback?: boolean;
    protectedRegionPrefix?: string;
    logger?: Logger;
}
export declare function writeArtifacts(artifacts: FileArtifact[], options: WriterOptions): Promise<WriteSummary>;
export declare function mergeProtected(existing: string, generated: string, prefix: string): string;
//# sourceMappingURL=index.d.ts.map