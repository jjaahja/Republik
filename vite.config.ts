import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Kennung dieses Builds. Server und Browser vergleichen sie und laden nach einem Update neu. */
const bau = new Date().toISOString().slice(0, 16);

export default defineConfig({
  define: { __BAU__: JSON.stringify(bau), __PROBE__: "false", __APP__: "false" },
  plugins: [react(), cloudflare()],
  worker: { format: "es" },
  server: { port: 5173, strictPort: true },
});
