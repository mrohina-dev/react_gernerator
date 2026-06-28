import type { OpenApiIR } from "@openapi-platform/ir";
import { emptyPermissions } from "@openapi-platform/ir";
type OpenApiDocument = Record<string, unknown>;
export interface ParseOptions {
    input: string;
}
export declare function parseOpenApi(options: ParseOptions): Promise<OpenApiIR>;
export declare function buildIR(document: OpenApiDocument): OpenApiIR;
export { emptyPermissions };
//# sourceMappingURL=index.d.ts.map