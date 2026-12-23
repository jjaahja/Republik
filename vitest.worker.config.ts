import { readFile } from "node:fs/promises";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

/** Liefert public/ aus, wie es sonst die statischen Dateien des Workers tun */
const dateien = async (req: { url: string }) => {
  const name = new URL(req.url).pathname;
  if (!/^\/karte\/[a-z]+\.(json|dat)$/.test(name)) return new Response("fehlt", { status: 404 });
  return new Response(await readFile(new URL(`./public${name}`, import.meta.url)));
};

export default defineConfig({
  define: { __BAU__: JSON.stringify("test") },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: { EINRICHTUNGSSCHLUESSEL: "test-schluessel", RECHTSRAUM: "lokal" },
        serviceBindings: { ASSETS: dateien as never },
      },
    }),
  ],
  test: { include: ["tests/worker/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 60_000 },
});
