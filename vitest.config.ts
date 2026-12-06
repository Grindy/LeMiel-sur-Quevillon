import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests unitaires (ENF-10) : fichiers *.test.ts placés à côté du code testé.
export default defineConfig({
  resolve: {
    // Même alias que tsconfig.json : « @/lib/taxes » → src/lib/taxes
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
