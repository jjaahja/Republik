import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pfad = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Soloversion ohne Server als reine statische Seite, siehe src/probe/main.tsx */
export default defineConfig({
  root: pfad("src/probe"),
  base: "./",
  publicDir: pfad("public"),
  define: { __BAU__: JSON.stringify("probe"), __PROBE__: "true" },
  plugins: [react()],
  build: { outDir: pfad("dist-probe"), emptyOutDir: true, target: "es2022" },
});
