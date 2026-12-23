import { evictDurableObject, runDurableObjectAlarm } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import type { Ausgang } from "../../src/shared/nachrichten.ts";
import { setzeZusammen } from "../../src/shared/teilsendung.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { erster, gruende, holen, innen, lade, post, type Stand, stub, URL_, verbinde, zustand } from "./hilfe.ts";

let admin = "";
let anna = "";
let einladung = "";
let p = "";
beforeAll(async () => {
  ({ cookie: admin, partie: p, einladung } = await gruende("Chefin"));
  anna = await lade(einladung, "Anna");
});
const verwalte = (daten: unknown) => post(`p/${p}/admin`, daten, admin);

describe("Spielen", () => {
  it("führt Aktionen aus, wiederholt sie nicht und schickt nur, was man wissen darf", async () => {
    const d = await verbinde(p, anna);
    const e = await erster(d);
    expect(e.d.ich.name).toBe("Anna");
    expect(e.server).toMatchObject({ admin: false, partie: "Runde von Chefin", abend: null });
    const id = crypto.randomUUID();
    expect((await d.aktion({ typ: "staat", staat: "FRA" }, id)).ok).toBe(true);
    expect((await d.aktion({ typ: "staat", staat: "DEU" })).ok).toBe(true);
    // Dieselbe Aktion noch einmal, wie nach einem Verbindungsabbruch: bestätigt, aber ohne Wirkung
    expect((await d.aktion({ typ: "staat", staat: "FRA" }, id)).ok).toBe(true);
    expect(await innen(p, (w) => Object.values(w.z.spieler).find((s) => s.name === "Anna")?.staat)).toBe("DEU");
    const chefin = await verbinde(p, admin);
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
      { typ: "brigade.marsch", brigaden: [1.5], ziel: 0 },
    ])
      expect((await d.aktion(falsch)).ok).toBe(false);
    expect((await d.tempo(1)).ok).toBe(false);
    expect(JSON.stringify(d.post)).not.toMatch(/"(seed|zufall|aktionen|zaehler|sichtungen|bewegung)"/);
    d.ws.close();
  });
  it("Teilsendungen ergeben zusammengesetzt genau die volle Sicht", async () => {
    const d = await verbinde(p, anna);
    let a = (await erster(d)).d as Ansicht;
    const gross = JSON.stringify(a).length;
    const weiter = async () => {
      const n = (await d.warte((x) => x.t === "stand" && !x.voll)) as Stand;
      a = setzeZusammen(a, n);
      return n;
    };
    let groesste = 0;
    for (let i = 0; i < 6; i++) {
      await ausfall(8 * STUNDE);
      await runDurableObjectAlarm(stub(p));
      let n = await weiter();
      const soll = await innen(p, (w) => w.z.stunde);
      while (a.zeit.stunde < soll) n = await weiter();
      groesste = Math.max(groesste, JSON.stringify(n.d).length);
    }
    const frisch = await verbinde(p, anna);
    const e = await erster(frisch);
    expect(a).toEqual(e.d);
    expect(groesste).toBeLessThan(gross);
    for (const x of [d, frisch]) x.ws.close();
  });
  it("nach dem Ruhezustand ergibt das Nachspielen exakt denselben Zustand, die Verbindung bleibt", async () => {
    const d = await verbinde(p, anna);
    await erster(d);
    for (const s of ["POL", "XXX", "UKR", null, "JPN"]) await d.aktion({ typ: "staat", staat: s });
    expect(await innen(p, (_, s) => s.storage.sql.exec<{ n: number }>("SELECT count(*) n FROM journal").one().n)).toBeGreaterThan(3);
    const vorher = await zustand(p);
    await evictDurableObject(stub(p), { webSockets: "hibernate" });
    expect(await zustand(p)).toBe(vorher);
    expect((await d.aktion({ typ: "staat", staat: "DEU" })).ok).toBe(true);
    d.ws.close();
  });
  it("Chat kommt an, privat nur beim Empfänger, HTML bleibt Text", async () => {
    const a = await verbinde(p, anna);
    const c = await verbinde(p, admin);
    const lauscher = await lade(einladung, "Lauscher");
    const l = await verbinde(p, lauscher);
    const chefin = await innen(p, (w) => Object.values(w.z.spieler).find((s) => s.name === "Chefin")?.id);
    a.ws.send(JSON.stringify({ t: "chat", id: crypto.randomUUID(), an: null, text: "<b>Hallo</b>" }));
    const n = (await l.warte((x) => x.t === "chat" && !x.voll)) as Extract<Ausgang, { t: "chat" }>;
    expect(n.zeilen[0]?.text).toBe("<b>Hallo</b>");
    a.ws.send(JSON.stringify({ t: "chat", id: crypto.randomUUID(), an: chefin, text: "geheim-4711" }));
    await c.warte((x) => x.t === "chat" && !x.voll && x.zeilen[0]?.text === "geheim-4711");
    await new Promise((r) => setTimeout(r, 100));
    expect(JSON.stringify(l.post)).not.toContain("geheim-4711");
    const l2 = await verbinde(p, lauscher);
    const voll = await l2.warte((x) => x.t === "chat" && x.voll);
    expect(JSON.stringify(voll)).not.toContain("geheim-4711");
    for (const x of [a, c, l, l2]) x.ws.close();
  });
  it("bremst zu schnelle Eingaben", async () => {
    const d = await verbinde(p, admin);
    const r = await Promise.all(Array.from({ length: 60 }, () => d.aktion({ typ: "staat", staat: null })));
    expect(r.some((x) => x.text === "Langsamer, bitte.")).toBe(true);
    d.ws.close();
  });
});

const STUNDE = 150_000;
const meta = (k: string) => innen(p, (_, s) => s.storage.sql.exec<{ w: string }>("SELECT w FROM meta WHERE k = ?", k).toArray()[0]?.w);
const stunde = () => innen(p, (w) => w.z.stunde);
/** Stellt die Uhr so, als wäre die Partie so lange ausgefallen. */
const ausfall = (ms: number) =>
  innen(p, (_, s) => {
    const v = Number(s.storage.sql.exec<{ w: string }>("SELECT w FROM meta WHERE k = 'naechste'").one().w);
    s.storage.sql.exec("UPDATE meta SET w = ? WHERE k = 'naechste'", String(v - ms));
  });
describe("Zeit", () => {
  it("holt nach einem Ausfall alle Spielstunden in Paketen nach, doppelte Alarme schaden nicht", async () => {
    const start = await stunde();
    await ausfall(500 * STUNDE);
    await runDurableObjectAlarm(stub(p));
    expect((await stunde()) - start).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) await runDurableObjectAlarm(stub(p));
    const t = await stunde();
    expect(t - start).toBeGreaterThanOrEqual(500);
    expect(t - start).toBeLessThanOrEqual(501);
    await runDurableObjectAlarm(stub(p));
    await runDurableObjectAlarm(stub(p));
    expect(await stunde()).toBe(t);
    await evictDurableObject(stub(p), { webSockets: "hibernate" });
    expect(await stunde()).toBe(t);
    expect(
      await innen(p, (w) =>
        w.sim
          .bilanz(w.z)
          .flat()
          .every((x) => x === 0),
      ),
    ).toBe(true);
  });
  it("Pause hält die Uhr an, danach fehlt keine Zeit und es wird keine nachgeholt", async () => {
    expect((await verwalte({ typ: "pause" })).status).toBe(200);
    const t = await stunde();
    const rest = Number(await meta("pause"));
    await runDurableObjectAlarm(stub(p));
    expect(await stunde()).toBe(t);
    const d = await verbinde(p, anna);
    expect((await erster(d)).server).toMatchObject({ pausiert: true, bisNaechste: rest, msProStunde: STUNDE });
    d.ws.close();
    expect((await verwalte({ typ: "weiter" })).status).toBe(200);
    expect(Math.abs(Number(await meta("naechste")) - Date.now() - rest)).toBeLessThan(2000);
    expect(await stunde()).toBe(t);
  });
  it("Tempowechsel behält den Anteil der laufenden Spielstunde", async () => {
    const vorher = Number(await meta("naechste")) - Date.now();
    expect((await verwalte({ typ: "tempo", tempo: 2 })).status).toBe(200);
    expect(Math.abs(Number(await meta("naechste")) - Date.now() - vorher / 2)).toBeLessThan(2000);
    expect((await verwalte({ typ: "tempo", tempo: 1000 })).status).toBe(400);
    expect((await verwalte({ typ: "tempo", tempo: null })).status).toBe(200);
  });
  it("Sicherung herunterladen, weiterspielen, wieder einspielen", async () => {
    const text = await (await holen(`p/${p}/admin/sicherung`, { headers: { cookie: admin } })).text();
    const stand = JSON.parse(text);
    const d = await verbinde(p, anna);
    await d.aktion({ typ: "staat", staat: "BRA" });
    d.ws.close();
    const spiele = (x: unknown) => post(`p/${p}/admin/import`, x, admin);
    expect((await spiele({ ...stand, version: 99 })).status).toBe(400);
    expect((await spiele({ ...stand, spieler: {} })).status).toBe(400);
    expect((await spiele({ ...stand, art: "spielabend" })).status).toBe(400);
    expect((await spiele(stand)).status).toBe(200);
    expect(await zustand(p)).toBe(text);
  });
  it("Entfernte Spieler verlieren den Zugang sofort", async () => {
    const id = await innen(p, (w) => Object.values(w.z.spieler).find((s) => s.name === "Anna")?.id);
    expect((await verwalte({ typ: "entfernen", id })).status).toBe(200);
    expect((await holen(`p/${p}/ws`, { headers: { upgrade: "websocket", origin: URL_, cookie: anna } })).status).toBe(403);
  });
});
