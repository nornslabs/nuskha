import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

// Server API seam: route handlers run in Node, as they do on the server.
// Browser tests live in tests/e2e as *.spec.ts and belong to Playwright.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // Next resolves this itself; outside Next it needs pointing at the no-op.
      "server-only": "next/dist/compiled/server-only/empty.js",
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: [...configDefaults.exclude, ".claude/**"],
    setupFiles: ["tests/setup.ts"],
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    // Everything the server and screens run, whether or not a test loads it.
    coverage: { include: ["app/**/*.{ts,tsx}", "components/**/*.tsx", "lib/**/*.ts"] },
  },
});
