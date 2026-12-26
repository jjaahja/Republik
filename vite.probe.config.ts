import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const pfad = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Soloversion ohne Server als reine statische Seite, siehe src/probe/main.tsx. „--mode app“ baut den Inhalt der Apps. */
export default defineConfig(({ mode }) => ({
  root: pfad("src/probe"),
  base: "./",
  publicDir: pfad("public"),
  define: { __BAU__: JSON.stringify("probe"), __PROBE__: "true", __APP__: String(mode === "app") },
  plugins: [react()],
  worker: { format: "es" },
  build: { outDir: pfad(mode === "app" ? "dist-app" : "dist-probe"), emptyOutDir: true, target: "es2022" },
}));
