import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { mergeProtected, writeArtifacts } from "./index.js";
describe("writer", () => {
    it("preserves protected regions during merge", () => {
        const existing = `before
// openapi-platform:region custom
const value = 1;
// openapi-platform:endregion custom
after`;
        const generated = `next
// openapi-platform:region custom
const value = 0;
// openapi-platform:endregion custom
done`;
        expect(mergeProtected(existing, generated, "openapi-platform")).toContain("const value = 1;");
    });
    it("writes artifacts inside the output root", async () => {
        const root = await mkdtemp(join(tmpdir(), "openapi-platform-"));
        try {
            await writeArtifacts([{ path: "src/file.ts", content: "export const value = 1;", strategy: "replace" }], { output: root });
            await expect(readFile(join(root, "src/file.ts"), "utf8")).resolves.toContain("value");
        }
        finally {
            await rm(root, { recursive: true, force: true });
        }
    });
    it("rejects traversal outside the output root", async () => {
        const root = await mkdtemp(join(tmpdir(), "openapi-platform-"));
        try {
            await expect(writeArtifacts([{ path: "../escape.ts", content: "", strategy: "replace" }], { output: root })).rejects.toThrow(/outside output root/);
        }
        finally {
            await rm(root, { recursive: true, force: true });
        }
    });
});
//# sourceMappingURL=writer.test.js.map