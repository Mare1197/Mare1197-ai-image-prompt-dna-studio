import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@studio/shared-types": fileURLToPath(
        new URL("./packages/shared-types/src/index.ts", import.meta.url),
      ),
      "@studio/validation": fileURLToPath(
        new URL("./packages/validation/src/index.ts", import.meta.url),
      ),
      "@studio/prompt-dna": fileURLToPath(
        new URL("./packages/prompt-dna/src/index.ts", import.meta.url),
      ),
      "@studio/database": fileURLToPath(
        new URL("./database/index.ts", import.meta.url),
      ),
      "@studio/banks": fileURLToPath(
        new URL("./banks/index.ts", import.meta.url),
      ),
      "@studio/compatibility-engine": fileURLToPath(
        new URL("./packages/compatibility-engine/src/index.ts", import.meta.url),
      ),
      "@studio/positive-reframing": fileURLToPath(
        new URL("./packages/positive-reframing/src/index.ts", import.meta.url),
      ),
      "@studio/prompt-composer": fileURLToPath(
        new URL("./packages/prompt-composer/src/index.ts", import.meta.url),
      ),
      "@studio/prompt-history": fileURLToPath(
        new URL("./packages/prompt-history/src/index.ts", import.meta.url),
      ),
      "@studio/variation-engine": fileURLToPath(
        new URL("./packages/variation-engine/src/index.ts", import.meta.url),
      ),
      "@studio/reference-engine": fileURLToPath(
        new URL("./packages/reference-engine/src/index.ts", import.meta.url),
      ),
      "@studio/preset-engine": fileURLToPath(
        new URL("./packages/preset-engine/src/index.ts", import.meta.url),
      ),
      "@studio/result-feedback": fileURLToPath(
        new URL("./packages/result-feedback/src/index.ts", import.meta.url),
      ),
      "@studio/generation-history": fileURLToPath(
        new URL("./packages/generation-history/src/index.ts", import.meta.url),
      ),
      "@studio/workflow-engine": fileURLToPath(
        new URL("./packages/workflow-engine/src/index.ts", import.meta.url),
      ),
      "@studio/provider-adapters": fileURLToPath(
        new URL("./packages/provider-adapters/src/index.ts", import.meta.url),
      ),
      "@studio/prompt-quality": fileURLToPath(
        new URL("./packages/prompt-quality/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    globals: true,
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
