/**
 * Prüft nach einem Deploy die echte Adresse von außen, ohne etwas zu verändern: npm run live -- https://weltlage.….workers.dev
 */
const basis = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!/^https:\/\/[^/]+$|^http:\/\/localhost:\d+$/.test(basis))
  throw new Error("Aufruf: npm run live -- https://weltlage.DEIN-NAME.workers.dev");

let fehler = 0;
async function pruefe(was: string, f: () => Promise<string | false>) {
  let r: string | false = false;
  let grund = "";
  try {
    r = await f();
  } catch (e) {
    grund = `: ${e instanceof Error ? e.message : e}`;
  }
  if (r === false) fehler++;
  console.log(`${r === false ? "FEHLER" : "  gut "}  ${was}${r ? ` (${r})` : grund}`);
}
const hole = (pfad: string, o: RequestInit = {}) => fetch(basis + pfad, { redirect: "manual", signal: AbortSignal.timeout(20_000), ...o });

await pruefe("Startseite mit Schutzkopfzeilen", async () => {
  const r = await hole("/");
  const csp = r.headers.get("content-security-policy") ?? "";
  return r.status === 200 && csp.includes("frame-ancestors 'none'") && r.headers.get("x-content-type-options") === "nosniff" && "CSP steht";
});
await pruefe("Kartendaten", async () => {
  const [w, z] = await Promise.all([hole("/karte/welt.json"), hole("/karte/zellen.dat")]);
  const n = (await z.arrayBuffer()).byteLength;
  const staaten = ((await w.json()) as { staaten: unknown[] }).staaten.length;
  return staaten > 150 && n > 1_000_000 && `${staaten} Staaten, ${(n / 1e6).toFixed(1)} MB`;
});
await pruefe("Server und Datenbank antworten", async () => {
  const t = performance.now();
  const r = await hole("/api/status");
  const s = (await r.json()) as { bau: string; eingerichtet: boolean; konto: unknown };
  const ms = Math.round(performance.now() - t);
  return r.status === 200 && s.konto === null && `Bau ${s.bau}, ${s.eingerichtet ? "eingerichtet" : "noch kein Konto"}, ${ms} ms`;
});
const json = { "content-type": "application/json" };
await pruefe("Fremde Seiten werden abgewiesen", async () => {
  const r = await hole("/api/konto", { method: "POST", headers: { ...json, origin: "https://fremd.invalid" }, body: "{}" });
  return r.status === 403 && "403";
});
await pruefe("Ohne Anmeldung kein Zugriff auf Partien", async () => {
  const r = await hole("/api/p/abcdefghjk/admin");
  return r.status === 401 && "401";
});
await pruefe("Falscher Einrichtungsschlüssel wird abgelehnt", async () => {
  const body = JSON.stringify({ schluessel: "falsch", name: "Pruefer" });
  const r = await hole("/api/konto", { method: "POST", headers: { ...json, origin: basis }, body });
  return r.status === 400 && ((await r.json()) as { fehler: string }).fehler.includes("Einrichtungsschlüssel") && "400";
});
console.log(
  fehler ? `\n${fehler} Prüfungen fehlgeschlagen.` : "\nAlles gut. Als Nächstes die Seite öffnen und das erste Konto einrichten.",
);
process.exitCode = fehler ? 1 : 0;

export {};
