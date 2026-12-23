import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __BAU__: JSON.stringify("test") },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: { bindings: { EINRICHTUNGSSCHLUESSEL: "test-schluessel", RECHTSRAUM: "lokal" } },
    }),
  ],
  test: { include: ["tests/worker/**/*.test.ts"], testTimeout: 60_000 },
});
