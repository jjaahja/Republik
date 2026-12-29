import { describe, expect, it } from "vitest";
import { FEUERWALZE } from "../../src/shared/angriffsweise.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { G } from "../../src/sim/sichtfelder.ts";
import { bewegungVon } from "../../src/web/frontlage.ts";
import { type Bildpfeil, buendle, type Pfeil, raeume } from "../../src/web/globus/marken.ts";
import { frontkanten } from "../../src/web/globus/netz.ts";
import { type Gefechtszeichen, radius, sammle } from "../../src/web/globus/zeichen.ts";
import { pfeileVon, seitenVon, verlusteJeArmee, wechselVon } from "../../src/web/lage.ts";
import { front, haupt, karte, lauf, R, sim, tu, U } from "./hilfe.ts";

const kampf = (angriff: number, stand: number) => {
  const g: number[] = [];
  g[G.angriff] = angriff;
  g[G.stand] = stand;
  return g;
};
const lage = (bewegt: Record<string, [number, number, number]>, gefechte: Record<string, number[]> = {}) =>
  bewegungVon({ bewegt, gefechte, zeit: { stunde: 100 } } as unknown as Ansicht, 24);

describe("Bewegung an der Front", () => {
  it("genommen heißt vorwärts, verloren zurück, ohne Ereignis ist es ruhig", () => {
    expect(lage({ 1: [90, 0, 5] })(1, 2)).toBe(1);
    expect(lage({ 2: [90, 0, 0] })(1, 2)).toBe(-1);
    expect(lage({})(1, 2)).toBe(0);
  });
  it("der jüngere Wechsel zählt, und was länger her ist als der Rückblick, zählt nicht", () => {
    expect(lage({ 1: [95, 0, 5], 2: [90, 0, 0] })(1, 2)).toBe(1);
    expect(lage({ 1: [90, 0, 5], 2: [95, 0, 0] })(1, 2)).toBe(-1);
    expect(lage({ 1: [75, 0, 5] })(1, 2)).toBe(0);
  });
  it("ohne Wechsel entscheidet nur ein klares Gefecht", () => {
    expect(lage({}, { 2: kampf(1, 60) })(1, 2)).toBe(1);
    expect(lage({}, { 1: kampf(0, 40) })(1, 2)).toBe(-1);
    // Ein eigener Angriff, der schlecht läuft, ist kein Rückzug
    expect(lage({}, { 2: kampf(1, 30) })(1, 2)).toBe(0);
    expect(lage({}, { 1: kampf(0, 80) })(1, 2)).toBe(0);
    expect(lage({}, { 1: kampf(0, 40), 2: kampf(1, 60) })(1, 2)).toBe(0);
  });
});

/** Ein Vormarsch, den die Karte zeigen muss, gesehen von beiden Seiten */
const vormarsch = (() => {
  const { z, r, u, id } = front();
  // Erschöpfte Verteidiger, sonst steht die Front wochenlang
  for (const b of z.brigaden) if (b.staat === U) Object.assign(b, { orga: 0.2, grab: 0 });
  tu(z, r, { typ: "plan.setzen", armeen: [...id], ziele: [haupt("UKR")], haltung: 2 });
  // Gegen die ausgebaute Front kommt der Angriff mit der Feuerwalze am ehesten voran
  tu(z, r, { typ: "armee.weise", armeen: [...id], weise: FEUERWALZE });
  tu(z, r, { typ: "angriff.start", armeen: [...id], in: 0 });
  for (let t = 0; t < 60 && z.bewegt.filter(([i]) => z.besitz[i] === R).length < 5; t++) lauf(z, 12);
  const sicht = (wer: string) => {
    const a = sim.viewFor(z, wer) as Ansicht;
    return { k: karte, a, seiten: seitenVon(karte, a) };
  };
  return { wir: sicht(r), sie: sicht(u), id };
})();

describe("Geländegewinn", () => {
  it("was der eine gewinnt, verliert der andere", () => {
    const { wir, sie } = vormarsch;
    const plus = wechselVon(karte, wir.a, wir.seiten).filter((w) => w.gewonnen);
    const minus = wechselVon(karte, sie.a, sie.seiten).filter((w) => !w.gewonnen);
    expect(plus.length).toBeGreaterThan(0);
    expect(minus.map((w) => w.zelle)).toEqual(expect.arrayContaining(plus.map((w) => w.zelle)));
  });
  it("ein kürzerer Rückblick zeigt nie mehr", () => {
    const { a, seiten } = vormarsch.wir;
    expect(wechselVon(karte, a, seiten, 24).length).toBeLessThanOrEqual(wechselVon(karte, a, seiten).length);
    expect(wechselVon(karte, a, seiten, -1)).toEqual([]);
  });
  it("verlorene Orte zählen für höchstens eine Armee", () => {
    const { sie } = vormarsch;
    const m = verlusteJeArmee(sie);
    const weg = wechselVon(karte, sie.a, sie.seiten).filter((w) => !w.gewonnen).length;
    expect([...m.values()].reduce((s, n) => s + n, 0)).toBeLessThanOrEqual(weg);
    for (const n of m.keys()) expect(sie.a.armeen[n]).toBeDefined();
  });
  it("an genommenen Zellen rückt die Front vor", () => {
    const { a, seiten } = vormarsch.wir;
    const besitz = Uint8Array.from(karte.kontrolle, (x, i) => a.besitz[i] ?? x);
    const l = frontkanten(karte, besitz, (x) => seiten[x] as number);
    const vor = bewegungVon(a, 72);
    expect(l.length).toBeGreaterThan(20);
    for (const [hier, dort] of l) expect([seiten[besitz[hier] as number], seiten[besitz[dort] as number]]).not.toEqual([3, 3]);
    expect(l.some(([hier, dort]) => a.bewegt[hier] && vor(hier, dort) === 1)).toBe(true);
  });
  it("der Pfeil einer Armee füllt sich mit dem Weg, den sie geschafft hat", () => {
    const { a } = vormarsch.wir;
    const p = pfeileVon(karte, a, new Set(), null).filter((x) => x.los && x.nr === 1);
    expect(p.length).toBeGreaterThan(0);
    for (const x of p) {
      expect(x.weit).toBeGreaterThanOrEqual(0);
      expect(x.weit).toBeLessThanOrEqual(1);
    }
    expect(p.some((x) => x.weit > 0)).toBe(true);
    const ohne = pfeileVon(karte, { ...a, bewegt: {} }, new Set(), null).filter((x) => x.los && x.nr === 1);
    for (const x of ohne) expect(x.weit).toBe(0);
  });
});

describe("Zeichen auf dem Bildschirm", () => {
  const f: Pfeil = {
    ...{ von: [0, 0, 1], nach: [0, 1, 0], nr: 1, zaehlt: false, plan: 0.5, los: false, gewaehlt: false },
    ...{ zange: 0, breit: false, phase: 0, fremd: false, weit: 0, zahl: 1 },
  };
  const pfeil = (x: number, y: number, mehr: Partial<Pfeil> = {}): Bildpfeil => ({
    f: { ...f, ...mehr },
    von: { x, y },
    nach: { x: 400, y: 0 },
  });
  it("Armeen mit demselben Ziel teilen sich einen Pfeil, von nah besehen nicht", () => {
    const l = buendle([pfeil(0, 0, { plan: 0.2 }), pfeil(40, 0, { plan: 0.6 }), pfeil(0, 300)]);
    expect(l.map((x) => x.f.zahl).sort()).toEqual([1, 2]);
    expect(l.find((x) => x.f.zahl === 2)?.f.plan).toBeCloseTo(0.4);
    expect(l.find((x) => x.f.zahl === 2)?.von).toEqual({ x: 20, y: 0 });
    expect(buendle([pfeil(0, 0), pfeil(500, 0)])).toHaveLength(2);
  });
  it("gewählte Armeen, Zangen und spätere Etappen behalten ihren eigenen Pfeil", () => {
    expect(buendle([pfeil(0, 0), pfeil(1, 0, { gewaehlt: true }), pfeil(2, 0, { zange: 1 }), pfeil(3, 0, { nr: 2 })])).toHaveLength(4);
  });
  it("Truppenzeichen geben die Gefechtspunkte frei und bleiben in der Nähe", () => {
    const l = [
      { x: 100, y: 100, b: 48 },
      { x: 110, y: 112, b: 48 },
      { x: 300, y: 100, b: 48 },
    ];
    const vorher = l.map((z) => ({ ...z }));
    const p = { x: 104, y: 104, r: 14 };
    raeume(l, [p]);
    for (const z of l) expect(Math.abs(z.x - p.x) >= z.b / 2 + p.r || Math.abs(z.y - p.y) >= 12 + p.r).toBe(true);
    l.forEach((z, i) => {
      expect(Math.hypot(z.x - (vorher[i]?.x ?? 0), z.y - (vorher[i]?.y ?? 0))).toBeLessThan(43);
    });
    expect(l[2]).toEqual(vorher[2]);
  });
  it("mehr Brigaden machen den Punkt größer, bis zu einer Grenze", () => {
    expect(radius({ brigaden: 20 })).toBeGreaterThan(radius({ brigaden: 3 }));
    expect(radius({ brigaden: 5000 })).toBe(radius({ brigaden: 500 }));
  });
  it("zusammengefasste Gefechte zeigen in die Richtung der stärkeren Seite und bleiben auf der Front", () => {
    const g = (x: number, brigaden: number, angriff: boolean): Gefechtszeichen => ({
      ...{ p: [x, 0, Math.sqrt(1 - x * x)], zelle: Math.round(x * 1e4), stand: 50, trend: 0, gewaehlt: false },
      ...{ brigaden, angriff, richtung: [angriff ? 1 : -1, 0, 0], armee: 0, name: "", farbe: "" },
    });
    const l = [g(0.001, 10, true), g(0.002, 3, false)];
    const [s] = sammle(l, 800);
    expect(s?.zahl).toBe(2);
    expect(s?.angriff).toBe(true);
    expect(s?.richtung[0]).toBeGreaterThan(0);
    expect(l.map((x) => x.p)).toContainEqual(s?.p);
  });
  it("weit weg bleibt je Armee ein Punkt, und Punkte liegen nie aufeinander", () => {
    const g = (x: number, armee: number, gewaehlt = false): Gefechtszeichen => ({
      ...{ p: [x, 0, Math.sqrt(1 - x * x)], zelle: Math.round(x * 1e4), stand: 50, trend: 0, gewaehlt },
      ...{ brigaden: 4, angriff: true, richtung: [1, 0, 0], armee, name: `Armee ${armee}`, farbe: "#fff" },
    });
    // Armee 1 kämpft auf 380 Kilometern, Armee 2 weit daneben, Armee 3 mitten unter Armee 2
    const l = [g(0, 1), g(0.03, 1), g(0.06, 1), g(0.3, 2), g(0.302, 3)];
    const weit = sammle(l, 200);
    expect(weit.map((x) => [x.armee, x.zahl]).sort()).toEqual([
      [0, 2],
      [1, 3],
    ]);
    expect(sammle(l, 30).filter((x) => x.armee === 1)).toHaveLength(3);
    // Das gewählte Gefecht bleibt für sich
    expect(sammle([...l.slice(0, 2), g(0.06, 1, true)], 200).find((x) => x.gewaehlt)?.zahl).toBe(1);
  });
});
