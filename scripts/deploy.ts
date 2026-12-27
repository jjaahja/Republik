/**
 * Lädt den Worker „weltlage“ zu Cloudflare hoch, mit Prüfungen davor. Ablauf für Menschen: docs/DEPLOY.md
 * Erstes Mal: npm run deploy. Später: npm run deploy -- --aktualisieren
 * Ohne eigenen Rechner: Cloudflare baut aus GitHub und ruft denselben Befehl auf, siehe inDerCloud().
 * Nur prüfen, nichts hochladen und nichts bei Cloudflare nachfragen: npm run deploy -- --probe
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const wurzel = fileURLToPath(new URL("..", import.meta.url));
const NAME = "weltlage";
/** Nur dieser Branch geht über Cloudflare online. Auf allen anderen wird laufend gearbeitet. */
const LIVE = "live";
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

/** Warum ein Lauf bei Cloudflare nichts hochladen darf, oder null. Dort kann niemand nachfragen, also entscheidet der Branch. */
export function cloudSperre(e: Record<string, string | undefined>): string | null {
  if (e.WORKERS_CI_BRANCH !== LIVE) return `Online geht nur der Branch „${LIVE}“, das hier ist „${e.WORKERS_CI_BRANCH ?? "unbekannt"}“.`;
  const ziel = e.WRANGLER_CI_OVERRIDE_NAME ?? NAME;
  if (ziel !== NAME) return `Verbunden ist der Worker „${ziel}“. Er muss „${NAME}“ heißen.`;
  const s = e.EINRICHTUNGSSCHLUESSEL;
  if (s !== undefined && s.trim().length < 20) return "Der EINRICHTUNGSSCHLUESSEL braucht mindestens 20 Zeichen.";
  return null;
}

/** Der Schlüssel reist mit: Ohne ihn lehnt Cloudflare den ersten Upload ab, und vorher setzen geht nicht. */
function ladeHoch(schluessel: string | undefined, ...args: string[]): boolean {
  if (!schluessel) return wrangler("deploy", ...args);
  const ordner = mkdtempSync(join(tmpdir(), "weltlage-"));
  try {
    const datei = join(ordner, "geheim.json");
    writeFileSync(datei, JSON.stringify({ EINRICHTUNGSSCHLUESSEL: schluessel }), { mode: 0o600 });
    return wrangler("deploy", ...args, "--secrets-file", datei);
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
}

function baue() {
  if (!starte("node_modules/vite/bin/vite.js", "build")) abbruch("Der Build ist fehlgeschlagen.");
  const datei = join(wurzel, "dist", NAME, "wrangler.json");
  if (!existsSync(datei)) abbruch(`Der Build hat keinen Worker „${NAME}“ erzeugt.`);
  const { name } = JSON.parse(readFileSync(datei, "utf8")) as { name: string };
  if (name !== NAME) abbruch(`Der Worker heißt „${name}“ statt „${NAME}“.`);
}

/** Workers Builds: Die Zustimmung ist hier der Stand auf dem Branch „live“ */
function inDerCloud() {
  const grund = cloudSperre(process.env);
  if (grund) abbruch(grund);
  baue();
  // Ohne --strict: Eine im Dashboard geänderte Einstellung ließe sich sonst ohne Rechner nicht mehr auflösen
  if (!ladeHoch(process.env.EINRICHTUNGSSCHLUESSEL?.trim(), ...(probe ? ["--dry-run"] : []))) process.exitCode = 1;
}

async function los() {
  if (process.env.WORKERS_CI) return inDerCloud();
  const git = spawnSync("git", ["status", "--porcelain"], { cwd: wurzel, encoding: "utf8" });
  if (git.status === 0 && git.stdout.trim()) {
    if (!probe) abbruch("Es gibt ungesicherte Änderungen. Erst committen, damit klar ist, welcher Stand online geht.");
    console.log("Hinweis: Es gibt ungesicherte Änderungen. Beim echten Hochladen wäre hier Schluss.");
  }
  baue();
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
    const schluessel = randomBytes(24).toString("base64url");
    console.log(`\nDein Einrichtungsschlüssel, bitte im Passwortmanager ablegen. Er wird nur jetzt gezeigt:\n\n  ${schluessel}\n`);
    if (!ladeHoch(schluessel, "--strict")) process.exit(1);
  }
  console.log("\nJetzt prüfen, mit der Adresse von oben:\n  npm run live -- https://weltlage.DEIN-NAME.workers.dev");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await los();
