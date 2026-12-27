import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import type { Zustand } from "../../src/sim/index.ts";
import { G } from "../../src/sim/sichtfelder.ts";
import { seitenVon, wegeVon } from "../../src/web/lage.ts";
import { angriffAuf, rueckgabe, schwachstellen } from "../../src/web/schwachstellen.ts";
import { vorschlaege } from "../../src/web/vorschlaege.ts";
import { front, grenze, haupt, heer, karte, kopie, lauf, nachbarn, R, sim, tu, U } from "./hilfe.ts";

const c = spiel.vorschlaege;
const bild = (z: Zustand, id: string) => {
  const a = sim.viewFor(z, id);
  return { k: karte, a, seiten: seitenVon(karte, a) };
};
const finde = (z: Zustand, id: string, m: number) => schwachstellen(bild(z, id)).find((x) => x.zelle === m);

/** Eine ukrainische Zelle mit einer schwachen Brigade, ringsum frische russische. Sonst steht niemand in der Nähe. */
function schwach(feinde = 1, jeSeite = 3, menschen = 1500) {
  const f = front();
  const { z } = f;
  const russisch = (i: number) => nachbarn(i).filter((x) => z.besitz[x] === R);
  const m = [...z.besitz.keys()].find((i) => z.besitz[i] === U && russisch(i).length === 3) as number;
  expect(m).toBeGreaterThan(0);
  expect(grenze(z, R, U)).toBeGreaterThan(0);
  const orte = russisch(m);
  for (const b of heer(z, "UKR")) b.ort = haupt("UKR");
  for (const b of heer(z, "RUS")) b.ort = haupt("RUS");
  for (const o of orte) z.bau[o] = 0;
  heer(z, "UKR")
    .slice(0, feinde)
    .forEach((b) => {
      Object.assign(b, { ort: m, menschen, weg: [], armee: 0, hand: 1 });
    });
  const wir = heer(z, "RUS")
    .filter((b) => b.armee)
    .slice(0, orte.length * jeSeite);
  wir.forEach((b, i) => {
    Object.assign(b, { ort: orte[i % orte.length], weg: [], orga: 1, vorrat: 1, hand: 0, kampf: -1 });
  });
  // Die Aufklärung meldet, was sie jetzt sieht
  z.staaten[R]!.sichtungen = feinde ? { [m]: [z.stunde, U, feinde, menschen * feinde] } : {};
  return { ...f, m, orte, wir };
}

describe("Schwache Stellen", () => {
  it("nennt eine schwach besetzte Zelle mit allen Seiten, und der Angriff lässt sich genau so befehlen", () => {
    const { z, r, m, orte } = schwach();
    const x = finde(z, r, m);
    expect(x).toMatchObject({ zelle: m, gegner: U, soldaten: 1500, seiten: orte.length });
    expect(x?.uebermacht).toBeGreaterThan(c.schwachAb);
    if (!x) return;
    // Der Pfeil auf der Karte zeigt jede Seite einmal
    const { a, seiten } = bild(z, r);
    expect(wegeVon(karte, a, seiten, new Set([...x.vorn, ...x.helfer]), m)).toHaveLength(orte.length);
    for (const y of angriffAuf(m, x.vorn, x.helfer)) tu(z, r, y);
    const br = new Map(z.brigaden.map((b) => [b.id, b]));
    for (const n of [...x.vorn, ...x.helfer]) expect(br.get(n)).toMatchObject({ hand: 1, weg: [m] });
    expect(new Set(x.vorn.map((n) => br.get(n)?.ort)).size).toBe(1);
    // Wohin schon jemand unterwegs ist, braucht keinen zweiten Vorschlag
    expect(finde(z, r, m)).toBeUndefined();
    // Ohne Entsatz aus dem Hinterland fällt die Zelle
    for (const b of heer(z, "UKR")) if (b.ort !== m) Object.assign(b, { hand: 1, weg: [] });
    lauf(z, 72);
    expect(z.besitz[m]).toBe(R);
  });

  it("in eine Lücke rückt eine einzige Brigade ein", () => {
    const { z, r, m } = schwach(0, 1);
    const x = finde(z, r, m);
    expect([x?.soldaten, x?.vorn.length, x?.helfer.length]).toEqual([0, 1, 0]);
  });

  it("schweigt bei starkem Gegner, müder Truppe und ausgebauter Front", () => {
    const stark = schwach(10, 3, 4000);
    expect(finde(stark.z, stark.r, stark.m)).toBeUndefined();
    const muede = schwach();
    for (const b of muede.wir) b.orga = c.schwachOrga - 0.1;
    expect(finde(muede.z, muede.r, muede.m)).toBeUndefined();
    const fest = schwach();
    for (const o of fest.orte) fest.z.bau[o] = 80;
    expect(sim.viewFor(fest.z, fest.r).ausbau[fest.orte[0] as number]).toBe(80);
    expect(finde(fest.z, fest.r, fest.m)).toBeUndefined();
  });

  it("nach einem gescheiterten Angriff bleibt die Stelle eine Weile außen vor", () => {
    const { z, r, m } = schwach();
    const b = bild(z, r);
    const [stunde, ruhe] = [b.a.zeit.stunde, c.schwachRuhe * 24];
    const verlauf = { zelle: m, von: 0, seit: 0, angriff: true, gegner: U, wir: 0, sie: 0, wende: [], armeen: [] };
    const mit = (bis: number, genommen: boolean) =>
      schwachstellen({
        ...b,
        a: { ...b.a, verlaeufe: { 1: { ...verlauf, bis, genommen } }, zeit: { ...b.a.zeit, stunde: stunde + ruhe } },
      });
    expect(mit(stunde + 1, false).some((x) => x.zelle === m)).toBe(false);
    expect(mit(stunde, false).some((x) => x.zelle === m)).toBe(true);
    expect(mit(stunde + 1, true).some((x) => x.zelle === m)).toBe(true);
  });

  it("wer fertig ist, geht an den General zurück, wer halten soll, bleibt", () => {
    const { z, r, wir } = schwach();
    const [x, y, unterwegs] = wir as [(typeof wir)[0], (typeof wir)[0], (typeof wir)[0]];
    tu(z, r, { typ: "brigade.befehl", brigaden: [x.id], befehl: "anhalten" });
    tu(z, r, { typ: "brigade.befehl", brigaden: [y.id], befehl: "halten" });
    tu(z, r, { typ: "brigade.marsch", brigaden: [unterwegs.id], ziel: haupt("RUS") });
    expect(rueckgabe(bild(z, r))).toEqual({ abbrechen: [], fertig: [x.id] });
    const v = vorschlaege(bild(z, r)).find((q) => q.art === "zurueck");
    expect(v?.titel).toBe("Eine Brigade wartet auf deinen Befehl");
    for (const q of v?.aktionen ?? []) tu(z, r, q);
    expect([x.hand, y.hand]).toEqual([0, 1]);
    expect(rueckgabe(bild(z, r)).fertig).toEqual([]);
  });

  it("rät zum Abbruch, wenn ein Angriff von Hand nach einem halben Tag schlecht steht", () => {
    const { z, r, m, wir } = schwach(8, 1, 4000);
    for (const b of heer(z, "UKR")) if (b.ort === m) Object.assign(b, { orga: 1, vorrat: 1, grab: 1 });
    tu(z, r, { typ: "brigade.marsch", brigaden: wir.map((b) => b.id), ziel: m });
    let g: number[] | undefined;
    for (let t = 0; t < 24 && !rueckgabe(bild(z, r)).abbrechen.length; t++) {
      lauf(z, 1);
      g = sim.viewFor(z, r).gefechte[m];
      // Zu früh gibt niemand auf
      if (g && z.stunde - (g[G.seit] as number) < c.abbruchNach) expect(rueckgabe(bild(z, r)).abbrechen).toEqual([]);
      for (const b of wir) b.orga = Math.max(b.orga, 0.5);
    }
    expect(rueckgabe(bild(z, r)).abbrechen[0]).toMatchObject({ zelle: m, stand: g?.[G.stand] });
    const v = vorschlaege(bild(z, r)).find((q) => q.art === "abbruch");
    expect(v?.titel).toMatch(/kommt nicht voran$/);
    for (const q of v?.aktionen ?? []) tu(z, r, q);
    expect(wir.filter((b) => b.hand)).toEqual([]);
  });

  it("der Ausbau in der Ansicht betrifft nur eigene Zellen am Gegner", () => {
    const { z, r, u } = front();
    for (const [id, staat] of [
      [r, R],
      [u, U],
    ] as const) {
      const zellen = Object.keys(sim.viewFor(z, id).ausbau).map(Number);
      expect(zellen.length).toBeGreaterThan(0);
      for (const i of zellen) expect(z.besitz[i]).toBe(staat);
    }
  });

  it("verrät nichts über Truppen und Stellungen, die niemand gemeldet hat", () => {
    const { z, r } = front();
    lauf(z, 48);
    const vorher = schwachstellen(bild(z, r));
    const anders = kopie(z);
    for (const b of heer(anders, "UKR")) Object.assign(b, { menschen: 1, orga: 0.01, grab: 0 });
    for (const [i, s] of anders.besitz.entries()) if (s === U) anders.bau[i] = 0;
    expect(
      schwachstellen({ ...bild(anders, r), a: { ...bild(anders, r).a, fremde: bild(z, r).a.fremde, gefechte: bild(z, r).a.gefechte } }),
    ).toEqual(vorher);
  });
});
