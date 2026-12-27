import { env, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { expect } from "vitest";
import type { Ausgang } from "../../src/shared/nachrichten.ts";
import type { Ansicht, Spielart, Zustand } from "../../src/sim/index.ts";
import type { Partie } from "../../src/worker/partie.ts";
import type { Verzeichnis } from "../../src/worker/verzeichnis.ts";

export const URL_ = "https://weltlage.test";
export const stub = (id: string) => (env.PARTIE as unknown as DurableObjectNamespace<Partie>).getByName(id);
export const register = () => (env.VERZEICHNIS as unknown as DurableObjectNamespace<Verzeichnis>).getByName("haupt");
/** Liest Antworten immer ganz, sonst halten offene Körper das Durable Object wach. */
export const holen = async (pfad: string, init: RequestInit = {}) => {
  const r = await (exports as unknown as { default: Fetcher }).default.fetch(`${URL_}/api/${pfad}`, init);
  return r.webSocket ? r : new Response(await r.text(), { status: r.status, headers: r.headers });
};
let absender = 0;
export const post = (pfad: string, daten: unknown, cookie = "", kopf: Record<string, string> = {}) =>
  holen(pfad, {
    method: "POST",
    // Jede Anfrage von einer anderen Adresse, damit die Zugangsbremse nur dort greift, wo sie geprüft wird
    headers: { origin: URL_, "content-type": "application/json", cookie, "cf-connecting-ip": `10.0.0.${++absender}`, ...kopf },
    body: JSON.stringify(daten),
  });
export const cookieAus = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

export interface Draht {
  ws: WebSocket;
  post: Ausgang[];
  warte: (f: (n: Ausgang) => boolean) => Promise<Ausgang>;
  aktion: (aktion: unknown, id?: string) => Promise<Extract<Ausgang, { t: "antwort" }>>;
  tempo: (stufe: number) => Promise<Extract<Ausgang, { t: "antwort" }>>;
}
export async function verbinde(partie: string, cookie: string): Promise<Draht> {
  const r = await holen(`p/${partie}/ws`, { headers: { upgrade: "websocket", origin: URL_, cookie } });
  expect(r.status).toBe(101);
  const ws = r.webSocket as WebSocket;
  const eingang: Ausgang[] = [];
  const hoerer = new Set<() => void>();
  ws.addEventListener("message", (e) => {
    if (e.data === "pong") return;
    eingang.push(JSON.parse(e.data as string) as Ausgang);
    for (const h of hoerer) h();
  });
  ws.accept();
  const warte = (f: (n: Ausgang) => boolean) =>
    new Promise<Ausgang>((ok, nein) => {
      const uhr = setTimeout(() => nein(new Error("Keine passende Nachricht")), 8000);
      const pruefe = () => {
        const i = eingang.findIndex(f);
        if (i < 0) return;
        clearTimeout(uhr);
        hoerer.delete(pruefe);
        ok(eingang.splice(i, 1)[0] as Ausgang);
      };
      hoerer.add(pruefe);
      pruefe();
    });
  const frage = (daten: Record<string, unknown>, id: string) => {
    ws.send(JSON.stringify({ ...daten, id }));
    return warte((n) => n.t === "antwort" && n.id === id) as never;
  };
  return {
    ws,
    post: eingang,
    warte,
    aktion: (aktion, id = crypto.randomUUID()) => frage({ t: "aktion", aktion }, id),
    tempo: (stufe) => frage({ t: "tempo", stufe }, crypto.randomUUID()),
  };
}
export type Stand = Extract<Ausgang, { t: "stand" }>;
export const erster = async (d: Draht) => (await d.warte((n) => n.t === "stand" && n.voll)) as Stand & { d: Ansicht };
interface Innen {
  z: Zustand;
  sim: { packe: (z: Zustand) => string; bilanz: (z: Zustand) => number[][]; tick: (z: Zustand) => void };
}
export const innen = <T>(id: string, f: (w: Innen, s: DurableObjectState) => T | Promise<T>) =>
  runInDurableObject(stub(id), (w: unknown, s) => f(w as Innen, s)) as Promise<T>;
export const zustand = (id: string) => innen(id, (w) => w.sim.packe(w.z));

/** Konto mit eigener Partie */
export async function gruende(name: string, art: Spielart = "dauerwelt") {
  const k = await post("konto", { schluessel: "test-schluessel", name });
  expect(k.status).toBe(200);
  const cookie = cookieAus(k);
  const p = await post("partie", { name: `Runde von ${name}`, art }, cookie);
  expect(p.status).toBe(200);
  return { cookie, ...((await p.json()) as { partie: string; einladung: string }) };
}
export async function lade(einladung: string, name: string) {
  const r = await post("beitreten", { code: einladung, name });
  expect(r.status).toBe(200);
  return cookieAus(r);
}
