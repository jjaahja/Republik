/**
 * Lädt den Worker „weltlage“ zu Cloudflare hoch, mit Prüfungen davor. Ablauf für Menschen: docs/DEPLOY.md
 * Erstes Mal: npm run deploy. Später: npm run deploy -- --aktualisieren
 * Nur prüfen, nichts hochladen und nichts bei Cloudflare nachfragen: npm run deploy -- --probe
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const wurzel = fileURLToPath(new URL("..", import.meta.url));
const NAME = "weltlage";
const probe = process.argv.includes("--probe");
const aktualisieren = process.argv.includes("--aktualisieren");
const env = { ...process.env, WRANGLER_HIDE_BANNER: "true" };
const abbruch = (text: string): never => {
  console.error(`\nAbgebrochen: ${text}\nEs wurde nichts hochgeladen.`);
  process.exit(1);
};
const starte = (datei: string, ...args: string[]) =>
  spawnSync(process.execPath, [join(wurzel, datei), ...args], { cwd: wurzel, env, stdio: "inherit" }).status === 0;
const wrangler = (...args: string[]) => starte("node_modules/wrangler/bin/wrangler.js", ...args);

export type Fund = "frei" | "vorhanden" | "unklar";
/** Deutet die Antwort auf „deployments list“. Alles, was nicht eindeutig ist, gilt als unklar. */
export function deute(status: number | null, ausgabe: string): Fund {
  if (status === 0) return "vorhanden";
  return /\[code: (?:10007|10090)\]/.test(ausgabe) ? "frei" : "unklar";
}

async function los() {
  const git = spawnSync("git", ["status", "--porcelain"], { cwd: wurzel, encoding: "utf8" });
  if (git.status === 0 && git.stdout.trim()) {
    if (!probe) abbruch("Es gibt ungesicherte Änderungen. Erst committen, damit klar ist, welcher Stand online geht.");
    console.log("Hinweis: Es gibt ungesicherte Änderungen. Beim echten Hochladen wäre hier Schluss.");
  }
  if (!starte("node_modules/vite/bin/vite.js", "build")) abbruch("Der Build ist fehlgeschlagen.");
  const gebaut = JSON.parse(readFileSync(join(wurzel, "dist", NAME, "wrangler.json"), "utf8")) as { name: string };
  if (gebaut.name !== NAME) abbruch(`Der Worker heißt „${gebaut.name}“ statt „${NAME}“.`);
  if (probe) {
    if (!wrangler("deploy", "--dry-run")) abbruch("Der Probelauf ist fehlgeschlagen.");
    console.log("\nProbelauf bestanden. Es wurde nichts hochgeladen.");
    return;
  }

  if (!wrangler("whoami")) abbruch("Du bist nicht angemeldet. Führe zuerst „npx wrangler login“ aus.");
  const r = spawnSync(process.execPath, [join(wurzel, "node_modules/wrangler/bin/wrangler.js"), "deployments", "list", "--name", NAME], {
    cwd: wurzel,
    env,
    encoding: "utf8",
  });
  const fund = deute(r.status, `${r.stdout}${r.stderr}`);
  if (fund === "unklar") abbruch(`Ob es „${NAME}“ schon gibt, ließ sich nicht klären:\n${r.stdout}${r.stderr}`);
  if (fund === "vorhanden" && !aktualisieren)
    abbruch(
      `In diesem Konto gibt es schon einen Worker „${NAME}“. Ist es dieses Spiel, dann: npm run deploy -- --aktualisieren\nWenn nicht, würde er überschrieben.`,
    );
  if (fund === "frei" && aktualisieren)
    abbruch(`In diesem Konto gibt es „${NAME}“ noch nicht. Stimmt das Konto? Sonst ohne --aktualisieren.`);

  const frage = createInterface({ input: process.stdin, output: process.stdout });
  const ja = await frage.question(
    `\n„${NAME}“ jetzt in das oben genannte Konto ${fund === "frei" ? "neu anlegen" : "hochladen"}? Tippe „ja“: `,
  );
  frage.close();
  if (ja.trim().toLowerCase() !== "ja") abbruch("Nicht bestätigt.");

  if (fund === "vorhanden") {
    if (!wrangler("deploy", "--strict")) process.exit(1);
  } else {
    // Ohne Schlüssel lehnt Cloudflare den ersten Upload ab, und vorher setzen geht nicht. Also reist er mit.
    const ordner = mkdtempSync(join(tmpdir(), "weltlage-"));
    try {
      const datei = join(ordner, "geheim.json");
      const schluessel = randomBytes(24).toString("base64url");
      writeFileSync(datei, JSON.stringify({ EINRICHTUNGSSCHLUESSEL: schluessel }), { mode: 0o600 });
      console.log(`\nDein Einrichtungsschlüssel, bitte im Passwortmanager ablegen. Er wird nur jetzt gezeigt:\n\n  ${schluessel}\n`);
      if (!wrangler("deploy", "--strict", "--secrets-file", datei)) process.exitCode = 1;
    } finally {
      rmSync(ordner, { recursive: true, force: true });
    }
    if (process.exitCode) return;
  }
  console.log("\nJetzt prüfen, mit der Adresse von oben:\n  npm run live -- https://weltlage.DEIN-NAME.workers.dev");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await los();
