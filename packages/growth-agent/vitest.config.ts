import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@transcreate/core": fileURLToPath(new URL("../core/src/index.ts", import.meta.url)),
      "@transcreate/quota-router": fileURLToPath(
        new URL("../quota-router/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
});
