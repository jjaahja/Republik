/** Was Worker, Verzeichnis und Partie gemeinsam brauchen. */
import * as v from "valibot";
import { Spielfehler } from "../sim/basis.ts";
import type { Partie } from "./partie.ts";
import type { Verzeichnis } from "./verzeichnis.ts";

export const SEKUNDE = 1000;
export const KOPF = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
};
export const antwort = (daten: unknown, status = 200, kopf: Record<string, string> = {}) =>
  new Response(JSON.stringify(daten), { status, headers: { ...KOPF, ...kopf } });

/** Daten in der EU halten. Lokal gibt es keine Rechtsräume. */
function raum<T extends Rpc.DurableObjectBranded>(env: Env, ns: unknown): DurableObjectNamespace<T> {
  const n = ns as DurableObjectNamespace<T>;
  return (env.RECHTSRAUM as string) === "lokal" ? n : n.jurisdiction("eu");
}
export const verzeichnis = (env: Env) => raum<Verzeichnis>(env, env.VERZEICHNIS).getByName("haupt");
export const partie = (env: Env, id: string) => raum<Partie>(env, env.PARTIE).getByName(id);

export async function koerper(req: Request, max: number): Promise<unknown> {
  const t = await req.text();
  if (t.length > max) throw new Spielfehler("Zu viele Daten.");
  return JSON.parse(t);
}
/** Übersetzt Fehler in Antworten. Unerwartetes landet nur im Protokoll. */
export async function sicher(f: () => Promise<Response>): Promise<Response> {
  try {
    return await f();
  } catch (e) {
    if (e instanceof Spielfehler) return antwort({ fehler: e.message }, 400);
    if (e instanceof v.ValiError || e instanceof SyntaxError) return antwort({ fehler: "Diese Eingabe ist ungültig." }, 400);
    console.error(e);
    return antwort({ fehler: "Unerwarteter Fehler." }, 500);
  }
}
/** Zählt geschriebene Zeilen, denn das Tageslimit gilt fürs ganze Konto. */
export class Datenbank {
  zeilen = { tag: "", n: 0 };
  private s: DurableObjectStorage;
  constructor(s: DurableObjectStorage) {
    this.s = s;
  }
  sql<T extends Record<string, SqlStorageValue>>(text: string, ...werte: SqlStorageValue[]): T[] {
    const c = this.s.sql.exec<T>(text, ...werte);
    const r = c.toArray();
    this.zaehle(c.rowsWritten);
    return r;
  }
  zaehle(n: number) {
    const tag = new Date().toISOString().slice(0, 10);
    if (tag !== this.zeilen.tag) this.zeilen = { tag, n: 0 };
    this.zeilen.n += n;
  }
  /** Jeder Schritt läuft genau einmal. Neue Schritte nur hinten anfügen. */
  aufbauen(schritte: string[][]) {
    this.sql("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, w TEXT NOT NULL) WITHOUT ROWID");
    const version = Number(this.meta("db") ?? 0);
    if (version >= schritte.length) return;
    this.s.transactionSync(() => {
      for (const s of schritte.slice(version)) for (const text of s) this.sql(text);
      this.meta("db", String(schritte.length));
    });
  }
  meta(k: string, w?: string | null): string | null {
    if (w === undefined) return this.sql<{ w: string }>("SELECT w FROM meta WHERE k = ?", k)[0]?.w ?? null;
    if (w === null) this.sql("DELETE FROM meta WHERE k = ?", k);
    else this.sql("INSERT INTO meta (k, w) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET w = excluded.w", k, w);
    return w;
  }
}
