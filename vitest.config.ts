import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts"]
  },
  resolve: {
    alias: {
      "@openapi-platform/core": fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url)),
      "@openapi-platform/ir": fileURLToPath(new URL("./packages/ir/src/index.ts", import.meta.url)),
      "@openapi-platform/parser": fileURLToPath(new URL("./packages/parser/src/index.ts", import.meta.url)),
      "@openapi-platform/generators": fileURLToPath(new URL("./packages/generators/src/index.ts", import.meta.url)),
      "@openapi-platform/writers": fileURLToPath(new URL("./packages/writers/src/index.ts", import.meta.url)),
      "@openapi-platform/templates": fileURLToPath(new URL("./packages/templates/src/index.ts", import.meta.url)),
      "@openapi-platform/plugins": fileURLToPath(new URL("./packages/plugins/src/index.ts", import.meta.url))
    }
  }
});
