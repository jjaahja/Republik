/**
 * Startet den fertigen Build lokal mit eigenem Speicher: node scripts/testserver.ts <port> [--neu]
 * Für Browser- und Lasttests. Vorher muss "npm run build" gelaufen sein.
 */
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const wurzel = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.argv[2]);
if (!Number.isInteger(port)) throw new Error("Aufruf: node scripts/testserver.ts <port> [--neu]");
const config = `${wurzel}dist/die_republik/wrangler.json`;
if (!existsSync(config)) throw new Error("Es fehlt der Build. Erst „npm run build“ ausführen.");
const speicher = `${wurzel}.wrangler/test-${port}`;
if (process.argv.includes("--neu")) rmSync(speicher, { recursive: true, force: true });

const p = spawn(
  process.execPath,
  [
    `${wurzel}node_modules/wrangler/bin/wrangler.js`,
    "dev",
    ...["--config", config, "--port", String(port), "--inspector-port", String(port + 1000), "--persist-to", speicher],
    ...["--var", "EINRICHTUNGSSCHLUESSEL:nur-zum-testen", "--var", "RECHTSRAUM:lokal", "--show-interactive-dev-session=false"],
  ],
  { cwd: wurzel, stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" } },
);
for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => p.kill(s));
p.on("exit", (code) => process.exit(code ?? 0));
