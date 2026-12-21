import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@octoforge/core": fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url)),
      "@octoforge/testing": fileURLToPath(
        new URL("./packages/testing/src/index.ts", import.meta.url)
      )
    }
  },
  test: {
    include: [
      "packages/**/src/**/*.test.ts",
      "plugins/**/src/**/*.test.ts",
      "apps/**/src/**/*.test.ts"
    ],
    environment: "node",
    coverage: { reporter: ["text", "lcov"] },
    testTimeout: 10_000
  }
});
