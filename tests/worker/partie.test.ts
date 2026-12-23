import { env, evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import type { Ausgang } from "../../src/shared/nachrichten.ts";
import type { Zustand } from "../../src/sim/index.ts";
import type { Partie } from "../../src/worker/partie.ts";

const URL_ = "https://weltlage.test";
const stub = () => (env.PARTIE as unknown as DurableObjectNamespace<Partie>).getByName("haupt");
/** Liest Antworten immer ganz, sonst halten offene Körper das Durable Object wach. */
const holen = async (pfad: string, init: RequestInit = {}) => {
  const r = await (exports as unknown as { default: Fetcher }).default.fetch(`${URL_}/api/${pfad}`, init);
  return r.webSocket ? r : new Response(await r.text(), { status: r.status, headers: r.headers });
};
const post = (pfad: string, daten: unknown, cookie = "", kopf: Record<string, string> = {}) =>
  holen(pfad, {
    method: "POST",
    headers: { origin: URL_, "content-type": "application/json", cookie, ...kopf },
    body: JSON.stringify(daten),
  });
const cookieAus = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

interface Draht {
  ws: WebSocket;
  post: Ausgang[];
  warte: (f: (n: Ausgang) => boolean) => Promise<Ausgang>;
  aktion: (aktion: unknown, id?: string) => Promise<Extract<Ausgang, { t: "antwort" }>>;
}
async function verbinde(cookie: string): Promise<Draht> {
  const r = await holen("ws", { headers: { upgrade: "websocket", origin: URL_, cookie } });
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
      const uhr = setTimeout(() => nein(new Error("Keine passende Nachricht")), 5000);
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
  return {
    ws,
    post: eingang,
    warte,
    aktion: (aktion, id = crypto.randomUUID()) => {
      ws.send(JSON.stringify({ t: "aktion", id, aktion }));
      return warte((n) => n.t === "antwort" && n.id === id) as never;
    },
  };
}
const innen = <T>(f: (w: { z: Zustand }, s: DurableObjectState) => T | Promise<T>) =>
  runInDurableObject(stub(), (w: unknown, s) => f(w as { z: Zustand }, s)) as Promise<T>;
const zustand = () => innen((w) => JSON.stringify(w.z));

let admin = "";
let anna = "";
let einladung = "";

beforeAll(async () => {
  expect((await post("partie", { schluessel: "falsch", name: "Chefin" })).status).toBe(400);
  const r = await post("partie", { schluessel: "test-schluessel", name: "Chefin" });
  expect(r.status).toBe(200);
  einladung = ((await r.json()) as { einladung: string }).einladung;
  admin = cookieAus(r);
  const b = await post("beitreten", { code: einladung, name: "Anna" });
  expect(b.status).toBe(200);
  anna = cookieAus(b);
});

describe("Zugang", () => {
  it("lehnt fremde Herkunft, fehlende Anmeldung und falsche Codes ab", async () => {
    expect((await holen("ws", { headers: { upgrade: "websocket", origin: "https://boese.test", cookie: anna } })).status).toBe(403);
    expect((await holen("ws", { headers: { upgrade: "websocket", cookie: anna } })).status).toBe(403);
    expect((await holen("ws", { headers: { upgrade: "websocket", origin: URL_ } })).status).toBe(401);
    expect(
      (await holen("ws", { headers: { upgrade: "websocket", origin: URL_, cookie: `__Host-sitzung=${"A".repeat(43)}` } })).status,
    ).toBe(401);
    expect((await post("beitreten", { code: "FALSCH", name: "Eve" }, "", { "cf-connecting-ip": "9.9.9.1" })).status).toBe(400);
    expect((await post("beitreten", { code: einladung, name: "Eve" }, "", { origin: "https://boese.test" })).status).toBe(403);
    expect((await post("beitreten", { code: einladung, name: "anna" })).status).toBe(400);
    expect((await post("partie", { schluessel: "test-schluessel", name: "Zwei" })).status).toBe(400);
  });
  it("speichert Sitzungen nur als Hash und setzt ein sicheres Cookie", async () => {
    const r = await post("beitreten", { code: einladung, name: "Kai" });
    const kopf = r.headers.get("set-cookie") ?? "";
    for (const x of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(kopf).toContain(x);
    const wert = cookieAus(r).split("=")[1] as string;
    const alles = await innen((_, s) => JSON.stringify(s.storage.sql.exec("SELECT * FROM sitzungen").toArray()));
    expect(alles).not.toContain(wert);
  });
  it("Gerätewechsel: Code gilt genau einmal", async () => {
    const { code } = (await (await post("geraetecode", {}, anna)).json()) as { code: string };
    const neu = await post("geraet", { code });
    expect(neu.status).toBe(200);
    const status = (await (await holen("status", { headers: { cookie: cookieAus(neu) } })).json()) as { spieler: { name: string } };
    expect(status.spieler.name).toBe("Anna");
    expect((await post("geraet", { code })).status).toBe(400);
  });
  it("Verwaltung ist nur für die Spielleitung", async () => {
    expect((await holen("admin", { headers: { cookie: anna } })).status).toBe(403);
    expect((await holen("admin/sicherung", { headers: { cookie: anna } })).status).toBe(403);
    expect((await post("admin", { typ: "pause" }, anna)).status).toBe(403);
    expect((await holen("admin", { headers: { cookie: admin } })).status).toBe(200);
  });
});

describe("Spielen", () => {
  it("führt Aktionen aus, wiederholt sie nicht und schickt nur, was man wissen darf", async () => {
    const d = await verbinde(anna);
    const erster = (await d.warte((n) => n.t === "stand" && n.voll)) as Extract<Ausgang, { t: "stand" }>;
    expect(erster.d.ich?.name).toBe("Anna");
    expect(erster.server.admin).toBe(false);
    const id = crypto.randomUUID();
    expect((await d.aktion({ typ: "staat", staat: "FRA" }, id)).ok).toBe(true);
    expect((await d.aktion({ typ: "staat", staat: "DEU" })).ok).toBe(true);
    // Dieselbe Aktion noch einmal, wie nach einem Verbindungsabbruch: bestätigt, aber ohne Wirkung
    expect((await d.aktion({ typ: "staat", staat: "FRA" }, id)).ok).toBe(true);
    expect(await innen((w) => Object.values(w.z.spieler).find((s) => s.name === "Anna")?.staat)).toBe("DEU");
    const chefin = await verbinde(admin);
    expect(await chefin.aktion({ typ: "staat", staat: "DEU" })).toMatchObject({
      ok: false,
      text: "Deutschland ist schon vergeben, an Anna.",
    });
    chefin.ws.close();
    for (const falsch of [
      { typ: "staat", staat: "XXX" },
      { typ: "staat", staat: "DEU", extra: 1 },
      { typ: "staat" },
      { typ: "beitreten", name: "X" },
      { typ: "entfernen", id: "s1" },
    ])
      expect((await d.aktion(falsch)).ok).toBe(false);
    expect(JSON.stringify(d.post)).not.toMatch(/"(seed|aktionen|zaehler)"/);
    d.ws.close();
  });
  it("nach dem Ruhezustand ergibt das Nachspielen exakt denselben Zustand, die Verbindung bleibt", async () => {
    const d = await verbinde(anna);
    await d.warte((n) => n.t === "stand" && n.voll);
    for (const s of ["POL", "XXX", "UKR", null, "JPN"]) await d.aktion({ typ: "staat", staat: s });
    expect(await innen((_, s) => s.storage.sql.exec<{ n: number }>("SELECT count(*) n FROM journal").one().n)).toBeGreaterThan(3);
    const vorher = await zustand();
    await evictDurableObject(stub(), { webSockets: "hibernate" });
    expect(await zustand()).toBe(vorher);
    expect((await d.aktion({ typ: "staat", staat: "DEU" })).ok).toBe(true);
    d.ws.close();
  });
  it("Chat kommt an, privat nur beim Empfänger, HTML bleibt Text", async () => {
    const a = await verbinde(anna);
    const c = await verbinde(admin);
    const kaiCookie = cookieAus(await post("beitreten", { code: einladung, name: "Lauscher" }));
    const l = await verbinde(kaiCookie);
    const chefin = await innen((w) => Object.values(w.z.spieler).find((s) => s.name === "Chefin")?.id);
    a.ws.send(JSON.stringify({ t: "chat", id: crypto.randomUUID(), an: null, text: "<b>Hallo</b>" }));
    const n = (await l.warte((x) => x.t === "chat" && !x.voll)) as Extract<Ausgang, { t: "chat" }>;
    expect(n.zeilen[0]?.text).toBe("<b>Hallo</b>");
    a.ws.send(JSON.stringify({ t: "chat", id: crypto.randomUUID(), an: chefin, text: "geheim-4711" }));
    await c.warte((x) => x.t === "chat" && !x.voll && x.zeilen[0]?.text === "geheim-4711");
    await new Promise((r) => setTimeout(r, 100));
    expect(JSON.stringify(l.post)).not.toContain("geheim-4711");
    const l2 = await verbinde(kaiCookie);
    const voll = await l2.warte((x) => x.t === "chat" && x.voll);
    expect(JSON.stringify(voll)).not.toContain("geheim-4711");
    for (const x of [a, c, l, l2]) x.ws.close();
  });
  it("bremst zu schnelle Eingaben", async () => {
    const d = await verbinde(admin);
    const r = await Promise.all(Array.from({ length: 60 }, () => d.aktion({ typ: "staat", staat: null })));
    expect(r.some((x) => x.text === "Langsamer, bitte.")).toBe(true);
    d.ws.close();
  });
});

describe("Zeit", () => {
  const STUNDE = 150_000;
  const meta = (k: string) => innen((_, s) => s.storage.sql.exec<{ w: string }>("SELECT w FROM meta WHERE k = ?", k).toArray()[0]?.w);
  const stunde = () => innen((w) => w.z.stunde);
  /** Stellt die Uhr so, als wäre die Partie so lange ausgefallen. */
  const ausfall = (ms: number) =>
    innen((_, s) => {
      const v = Number(s.storage.sql.exec<{ w: string }>("SELECT w FROM meta WHERE k = 'naechste'").one().w);
      s.storage.sql.exec("UPDATE meta SET w = ? WHERE k = 'naechste'", String(v - ms));
    });
  it("holt nach einem Ausfall alle Spielstunden in Paketen nach, doppelte Alarme schaden nicht", async () => {
    const start = await stunde();
    await ausfall(1200 * STUNDE);
    await runDurableObjectAlarm(stub());
    expect((await stunde()) - start).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) await runDurableObjectAlarm(stub());
    const t = await stunde();
    expect(t - start).toBeGreaterThanOrEqual(1200);
    expect(t - start).toBeLessThanOrEqual(1201);
    await runDurableObjectAlarm(stub());
    await runDurableObjectAlarm(stub());
    expect(await stunde()).toBe(t);
    await evictDurableObject(stub(), { webSockets: "hibernate" });
    expect(await stunde()).toBe(t);
  });
  it("Pause hält die Uhr an, danach fehlt keine Zeit und es wird keine nachgeholt", async () => {
    expect((await post("admin", { typ: "pause" }, admin)).status).toBe(200);
    const t = await stunde();
    const rest = Number(await meta("pause"));
    await runDurableObjectAlarm(stub());
    expect(await stunde()).toBe(t);
    const d = await verbinde(anna);
    const s = (await d.warte((n) => n.t === "stand" && n.voll)) as Extract<Ausgang, { t: "stand" }>;
    expect(s.server).toMatchObject({ pausiert: true, bisNaechste: rest, msProStunde: STUNDE });
    d.ws.close();
    expect((await post("admin", { typ: "weiter" }, admin)).status).toBe(200);
    expect(Math.abs(Number(await meta("naechste")) - Date.now() - rest)).toBeLessThan(2000);
    expect(await stunde()).toBe(t);
  });
  it("Tempowechsel behält den Anteil der laufenden Spielstunde", async () => {
    const vorher = Number(await meta("naechste")) - Date.now();
    expect((await post("admin", { typ: "tempo", tempo: 2 }, admin)).status).toBe(200);
    expect(Math.abs(Number(await meta("naechste")) - Date.now() - vorher / 2)).toBeLessThan(2000);
    expect((await post("admin", { typ: "tempo", tempo: 1000 }, admin)).status).toBe(400);
    expect((await post("admin", { typ: "tempo", tempo: null }, admin)).status).toBe(200);
  });
  it("Sicherung herunterladen, weiterspielen, wieder einspielen", async () => {
    const stand = JSON.parse(await (await holen("admin/sicherung", { headers: { cookie: admin } })).text()) as Zustand;
    const d = await verbinde(anna);
    await d.aktion({ typ: "staat", staat: "BRA" });
    d.ws.close();
    expect((await post("admin/import", { ...stand, version: 99 }, admin)).status).toBe(400);
    expect((await post("admin/import", { ...stand, spieler: {} }, admin)).status).toBe(400);
    expect((await post("admin/import", stand, admin)).status).toBe(200);
    expect(await innen((w) => w.z)).toEqual(stand);
  });
  it("Entfernte Spieler verlieren den Zugang sofort", async () => {
    const id = await innen((w) => Object.values(w.z.spieler).find((s) => s.name === "Anna")?.id);
    expect((await post("admin", { typ: "entfernen", id }, admin)).status).toBe(200);
    expect((await holen("ws", { headers: { upgrade: "websocket", origin: URL_, cookie: anna } })).status).toBe(401);
  });
});
