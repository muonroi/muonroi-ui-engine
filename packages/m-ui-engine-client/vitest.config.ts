import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // Resolve the workspace sibling from source so tests do not depend on a
      // prior build / node_modules link of @muonroi/ui-engine-contract.
      "@muonroi/ui-engine-contract": fileURLToPath(
        new URL("../m-ui-engine-contract/src/index.ts", import.meta.url)
      )
    }
  },
  test: {
    environment: "node",
    include: ["tests/**/*.spec.ts"]
  }
});
