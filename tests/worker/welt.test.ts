import { env, evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";
import type { Ausgang } from "../../src/shared/nachrichten.ts";
import type { Zustand } from "../../src/sim/index.ts";
import type { Welt } from "../../src/worker/welt-do.ts";

const URL_ = "https://republik.test";
const stub = () => (env.WELT as unknown as DurableObjectNamespace<Welt>).getByName("haupt");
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
  expect((await post("welt", { schluessel: "falsch", name: "Chefin", herkunft: "oekonom", spieler: 5 })).status).toBe(400);
  const r = await post("welt", { schluessel: "test-schluessel", name: "Chefin", herkunft: "oekonom", spieler: 5 });
  expect(r.status).toBe(200);
  einladung = ((await r.json()) as { einladung: string }).einladung;
  admin = cookieAus(r);
  const b = await post("beitreten", { code: einladung, name: "Anna", herkunft: "erbe" });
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
    expect((await post("beitreten", { code: "FALSCH", name: "Eve", herkunft: "erbe" }, "", { "cf-connecting-ip": "9.9.9.1" })).status).toBe(
      400,
    );
    expect((await post("beitreten", { code: einladung, name: "Eve", herkunft: "erbe" }, "", { origin: "https://boese.test" })).status).toBe(
      403,
    );
    expect((await post("beitreten", { code: einladung, name: "anna", herkunft: "erbe" })).status).toBe(400);
    expect((await post("welt", { schluessel: "test-schluessel", name: "Zwei", herkunft: "erbe", spieler: 5 })).status).toBe(400);
  });
  it("speichert Sitzungen nur als Hash und setzt ein sicheres Cookie", async () => {
    const r = await post("beitreten", { code: einladung, name: "Kai", herkunft: "erbe" });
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
  it("führt Aktionen aus, wiederholt sie nicht und schickt nur die eigene Sicht", async () => {
    const d = await verbinde(anna);
    const erster = (await d.warte((n) => n.t === "stand" && n.voll)) as Extract<Ausgang, { t: "stand" }>;
    expect(erster.d.ich?.name).toBe("Anna");
    expect(erster.server.admin).toBe(false);
    expect((await d.aktion({ typ: "gruenden", name: "Annas Brot", branche: "nahrung" })).ok).toBe(true);
    const id = crypto.randomUUID();
    expect((await d.aktion({ typ: "werben", betrag: 10_000 }, id)).ok).toBe(true);
    expect((await d.aktion({ typ: "werben", betrag: 10_000 }, id)).ok).toBe(true);
    const kampagnen = await innen((w) => Object.values(w.z.firmen).find((f) => f.name === "Annas Brot")?.kampagnen);
    expect(kampagnen).toBe(1);
    expect((await d.aktion({ typ: "preis", preis: -5 })).ok).toBe(false);
    expect((await d.aktion({ typ: "preis", preis: 500, extra: 1 })).ok).toBe(false);
    expect((await d.aktion({ typ: "beitreten", name: "X", herkunft: "erbe" })).ok).toBe(false);
    expect(JSON.stringify(d.post)).not.toMatch(/"(seed|rng|grenze|geduld|konten)"/);
    d.ws.close();
  });
  it("nach Ruhezustand ergibt das Nachspielen exakt denselben Zustand, die Verbindung bleibt", async () => {
    const d = await verbinde(anna);
    await d.warte((n) => n.t === "stand" && n.voll);
    for (const p of [480, 505, 512, 530]) {
      expect((await d.aktion({ typ: "preis", preis: p })).ok).toBe(true);
      expect((await d.aktion({ typ: "entnehmen", betrag: 9e12 })).ok).toBe(false);
      await new Promise((r) => setTimeout(r, 30));
    }
    await d.aktion({ typ: "bauen", art: "maschine", anzahl: 1 });
    const vorher = await zustand();
    await evictDurableObject(stub(), { webSockets: "hibernate" });
    expect(await zustand()).toBe(vorher);
    expect((await d.aktion({ typ: "preis", preis: 555 })).ok).toBe(true);
    d.ws.close();
  });
  it("Chat kommt an, privat nur beim Empfänger, HTML bleibt Text", async () => {
    const a = await verbinde(anna);
    const c = await verbinde(admin);
    const kaiCookie = cookieAus(await post("beitreten", { code: einladung, name: "Lauscher", herkunft: "erbe" }));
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
    const r = await Promise.all(Array.from({ length: 60 }, () => d.aktion({ typ: "ziel", art: "ruf", wert: 60 })));
    expect(r.some((x) => x.text === "Langsamer, bitte.")).toBe(true);
    d.ws.close();
  });
});

describe("Zeit", () => {
  /** Verschiebt die Spieluhr nach vorn, als wäre die Welt so lange ausgefallen. */
  const ausfall = (ms: number) =>
    innen((_, s) => {
      const v = Number(s.storage.sql.exec<{ w: string }>("SELECT w FROM meta WHERE k = 'versatz'").one().w);
      s.storage.sql.exec("UPDATE meta SET w = ? WHERE k = 'versatz'", String(v - ms));
    });
  it("holt nach einem Ausfall alle Ticks in Paketen nach, doppelte Alarme schaden nicht", async () => {
    const start = await innen((w) => w.z.tick);
    await ausfall(100 * 5 * 60_000);
    await runDurableObjectAlarm(stub());
    const nachEinem = await innen((w) => w.z.tick);
    expect(nachEinem - start).toBeGreaterThan(0);
    expect(nachEinem - start).toBeLessThanOrEqual(48);
    for (let i = 0; i < 6; i++) await runDurableObjectAlarm(stub());
    const t = await innen((w) => w.z.tick);
    expect(t - start).toBeGreaterThanOrEqual(100);
    expect(t - start).toBeLessThanOrEqual(101);
    await runDurableObjectAlarm(stub());
    await runDurableObjectAlarm(stub());
    expect(await innen((w) => w.z.tick)).toBe(t);
    const summe = await innen((w) => Object.values(w.z.konten).reduce((a, b) => a + b, 0));
    expect(summe).toBe(0);
  });
  it("Pause hält die Uhr an und lässt keine Zeit nachholen", async () => {
    expect((await post("admin", { typ: "pause" }, admin)).status).toBe(200);
    const d = await verbinde(anna);
    expect((await d.aktion({ typ: "preis", preis: 500 })).text).toContain("pausiert");
    d.ws.close();
    const t = await innen((w) => w.z.jetzt);
    expect((await post("admin", { typ: "weiter" }, admin)).status).toBe(200);
    expect(await innen((w) => w.z.jetzt)).toBe(t);
  });
  it("Sicherung herunterladen, weiterspielen, wieder einspielen", async () => {
    const datei = await (await holen("admin/sicherung", { headers: { cookie: admin } })).text();
    const stand = JSON.parse(datei) as Zustand;
    const d = await verbinde(anna);
    await d.aktion({ typ: "preis", preis: 777 });
    d.ws.close();
    expect((await post("admin/import", { ...stand, konten: { ...stand.konten, zb: 1 } }, admin)).status).toBe(400);
    expect((await post("admin/import", stand, admin)).status).toBe(200);
    const jetzt = await innen((w) => w.z);
    expect(Object.values(jetzt.firmen).find((f) => f.name === "Annas Brot")?.preis).toBe(
      Object.values(stand.firmen).find((f) => f.name === "Annas Brot")?.preis,
    );
  });
  it("Entfernte Spieler verlieren den Zugang sofort", async () => {
    const id = await innen((w) => Object.values(w.z.spieler).find((s) => s.name === "Anna")?.id);
    expect((await post("admin", { typ: "entfernen", id }, admin)).status).toBe(200);
    expect((await holen("ws", { headers: { upgrade: "websocket", origin: URL_, cookie: anna } })).status).toBe(401);
  });
});
