import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { frontlinie, kette, reihe, schneide, stuecke } from "../../src/shared/abschnitt.ts";
import { SCHEMA, type Zustand } from "../../src/sim/index.ts";
import {
  type Armee,
  armeen,
  ausgeglichen,
  front,
  grenze,
  haupt,
  heer,
  karte,
  kopie,
  lauf,
  nachbarn,
  nr,
  ohneFronten,
  R,
  sim,
  tu,
  U,
} from "./hilfe.ts";

const { netz } = sim.rahmen;
const km = (x: number, y: number) => netz.km(x, y);
const linie = (z: Zustand, wir = R, sie = U) =>
  Array.from(z.besitz.keys()).filter((i) => z.besitz[i] === wir && nachbarn(i).some((m) => z.besitz[m] === sie));
const der = (z: Zustand, a: Armee) => z.fronten.find((f) => f.id === a.front);
const teil = (z: Zustand, a: Armee) => {
  const f = der(z, a);
  return f ? f.zellen.filter((_, i) => f.wer[i] === a.id) : [];
};
/** Alle russischen Frontarmeen teilen sich die ganze Front */
function geteilt() {
  const f = front();
  tu(f.z, f.r, { typ: "front.setzen", armeen: f.id, punkte: [grenze(f.z, R, U)], gegner: U, dazu: false });
  return f;
}
/** Genau eine Armee je Frontzelle, und die Front ist die heutige */
function lueckenlos(z: Zustand, da: readonly Armee[]) {
  const f = der(z, da[0] as Armee);
  if (!f) throw new Error("keine Front");
  expect([...f.zellen].sort((x, y) => x - y)).toEqual(linie(z));
  expect(new Set(f.zellen).size).toBe(f.zellen.length);
  expect(f.wer.length).toBe(f.zellen.length);
  expect(f.wer.filter((x) => !da.some((a) => a.id === x))).toEqual([]);
  for (const a of da) expect(teil(z, a).length).toBeGreaterThan(0);
}

describe("Geometrie", () => {
  it("ordnet eine Front der Länge nach und schneidet sie lückenlos", () => {
    const { z } = front();
    const f = linie(z);
    const r = reihe(karte.nachbarn, f, km);
    expect([...r].sort((x, y) => x - y)).toEqual(f);
    // Von Zelle zu Zelle geht es nie weit zurück: Jeder Teil bleibt beisammen
    for (const n of [2, 4]) {
      const wer = schneide(
        r.length,
        Array.from({ length: n }, () => 1),
      );
      for (let j = 0; j < n; j++) {
        const t = r.filter((_, i) => wer[i] === j);
        expect(t.length).toBeGreaterThan(0);
        expect(stuecke(karte.nachbarn, t).length).toBeLessThanOrEqual(stuecke(karte.nachbarn, f).length + 1);
      }
    }
    expect(schneide(3, [100, 1, 1])).toEqual([0, 1, 2]);
    expect(schneide(10, [3, 2])).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  });
  it("läuft einen Ring einmal rundherum", () => {
    // Alles in vier Schritten Abstand um einen Punkt mitten in Russland
    const mitte = haupt("RUS");
    let innen = new Set([mitte]);
    for (let t = 0; t < 4; t++) innen = new Set([...innen].flatMap((i) => [i, ...nachbarn(i)]));
    const ring = [...new Set([...innen].flatMap(nachbarn))].filter((i) => !innen.has(i));
    const r = reihe(karte.nachbarn, ring, km);
    expect(r.length).toBe(ring.length);
    for (let i = 1; i < r.length; i++) expect(km(r[i - 1] as number, r[i] as number)).toBeLessThan(160);
    const haelfte = schneide(r.length, [1, 1]);
    for (const j of [0, 1])
      expect(
        stuecke(
          karte.nachbarn,
          r.filter((_, i) => haelfte[i] === j),
        ).length,
      ).toBe(1);
  });
  it("verbindet gezeichnete Punkte zu einer Kette", () => {
    const [a, b] = [haupt("DEU"), haupt("POL")];
    const w = kette(karte.nachbarn, [a, b], km);
    expect([w[0], w.at(-1)]).toEqual([a, b]);
    for (let i = 1; i < w.length; i++) expect(nachbarn(w[i - 1] as number)).toContain(w[i]);
    expect(kette(karte.nachbarn, [a], km)).toEqual([a]);
  });
});

describe("Fronten", () => {
  it("ein Tipp nimmt die ganze Front, die Armeen teilen sie sich nach Stärke", () => {
    const { z, r, da } = geteilt();
    lueckenlos(z, da);
    const zahl = (a: Armee) => z.brigaden.filter((b) => b.armee === a.id).length;
    const alle = da.reduce((s, a) => s + zahl(a), 0);
    for (const a of da) expect(teil(z, a).length / linie(z).length).toBeCloseTo(zahl(a) / alle, 1);
    expect(() => tu(z, r, { typ: "front.setzen", armeen: [da[0]?.id as number], punkte: [haupt("CHN")], gegner: U, dazu: false })).toThrow(
      "keine Front",
    );
    expect(() => tu(z, r, { typ: "front.setzen", armeen: [da[0]?.id as number], punkte: [0], gegner: nr("BRA"), dazu: false })).toThrow();
  });

  it("zwei Punkte meinen die Strecke dazwischen, und wer dazukommt, teilt mit", () => {
    const { z, r, da } = front();
    const [a, b] = da as [Armee, Armee];
    const ganz = reihe(karte.nachbarn, linie(z), km);
    const pfad = frontlinie(karte.nachbarn, linie(z), ganz[0] as number, ganz[Math.floor(ganz.length / 2)] as number);
    const [von, bis] = [pfad.at(-1) as number, pfad[0] as number];
    tu(z, r, { typ: "front.setzen", armeen: [a.id], punkte: [von, bis], gegner: U, dazu: false });
    const vorher = teil(z, a);
    expect(vorher).toContain(von);
    expect(vorher).toContain(bis);
    expect(vorher.length).toBeLessThan(ganz.length * 0.8);
    expect(vorher.length).toBeGreaterThan(5);
    tu(z, r, { typ: "front.setzen", armeen: [b.id], punkte: [von, bis], gegner: U, dazu: true });
    expect(a.front).toBe(b.front);
    expect(z.fronten.length).toBe(1);
    expect([...teil(z, a), ...teil(z, b)].sort((x, y) => x - y)).toEqual([...vorher].sort((x, y) => x - y));
    // Außerhalb der Strecke gehört die Front niemandem, auch nicht nach einigen Tagen
    lauf(z, 72);
    expect(der(z, a)?.wer.some((x) => x === 0)).toBe(true);
  });

  it("wandert nach Gewinn, Verlust, Einbruch und Ausbuchtung mit", () => {
    const { z, da } = geteilt();
    const [a] = da as [Armee];
    const alt = teil(z, a);
    // Gewinn: Alles, was vor der ersten Armee liegt, fällt an sie
    for (const i of alt) for (const m of nachbarn(i)) if (z.besitz[m] === U) z.besitz[m] = R;
    lauf(z, 6);
    lueckenlos(z, da);
    const neu = teil(z, a);
    expect(neu.length).toBeGreaterThan(2);
    // Sie steht jetzt vorn, nicht mehr auf der alten Linie
    expect(neu.filter((i) => alt.includes(i)).length).toBeLessThan(neu.length / 2);
    for (const i of neu) expect(Math.min(...alt.map((x) => km(x, i)))).toBeLessThan(200);
    // Verlust: tiefer Einbruch des Gegners vor einer anderen Armee
    const b = da[1] as Armee;
    let loch = new Set([teil(z, b)[0] as number]);
    for (let t = 0; t < 3; t++) loch = new Set([...loch].flatMap((i) => [i, ...nachbarn(i)]));
    for (const i of loch) if (z.besitz[i] === R) z.besitz[i] = U;
    for (const x of heer(z, "RUS")) if (loch.has(x.ort)) x.ort = haupt("RUS");
    lauf(z, 6);
    lueckenlos(z, da);
    // Die Brigaden stehen dort, wo ihre Armee ihren Teil hat, oder gleich dahinter
    lauf(z, 24 * 4);
    lueckenlos(z, da);
    for (const x of da) {
      const mein = new Set(teil(z, x));
      const posten = z.brigaden.filter((y) => y.armee === x.id && y.posten >= 0 && !y.hand).map((y) => y.posten);
      expect(posten.filter((i) => mein.has(i) || nachbarn(i).some((m) => mein.has(m))).length / posten.length).toBeGreaterThan(0.9);
    }
    expect(ausgeglichen(z)).toBe(true);
  });

  it("bleibt über 60 Tage Krieg lückenlos, auch wenn Armeen gehen oder ihre Seite aufgelöst wird", () => {
    const { z, r, da } = geteilt();
    const ziele = [...Array(z.besitz.length).keys()].filter((i) => z.besitz[i] === U && netz.depots.includes(i));
    for (const a of da) {
      const ziel = ziele.reduce((p, q) => (km(q, a.anker) < km(p, a.anker) ? q : p));
      tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [ziel], art: 2, haltung: 2 });
    }
    tu(z, r, { typ: "angriff.start", armeen: da.map((a) => a.id), in: 0 });
    for (let t = 0; t < 30; t++) {
      lauf(z, 24);
      const f = der(z, da[0] as Armee);
      expect(new Set(f?.zellen).size).toBe(f?.zellen.length);
      expect(f?.wer.every((x) => da.some((a) => a.id === x))).toBe(true);
    }
    // Eine Armee geht in Reserve: Ihr Teil fällt an die Nachbarn
    const [weg, ...rest] = da as [Armee, ...Armee[]];
    tu(z, r, { typ: "armee.auftrag", armee: weg.id, auftrag: "reserve", anker: haupt("RUS"), gegner: -1, abstand: 0 });
    lauf(z, 24 * 30);
    lueckenlos(z, rest);
    for (const a of rest) tu(z, r, { typ: "armee.auftrag", armee: a.id, auftrag: "reserve", anker: haupt("RUS"), gegner: -1, abstand: 0 });
    lauf(z, 24);
    expect(z.fronten).toEqual([]);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("die Grenze zwischen zwei Nachbarn lässt sich verschieben und bleibt dann dort", () => {
    const { z, r, da } = geteilt();
    const f = der(z, da[0] as Armee);
    if (!f) throw new Error("keine Front");
    const r1 = reihe(karte.nachbarn, f.zellen, km);
    const wem = (i: number) => f.wer[f.zellen.indexOf(i)] as number;
    const schnitt = r1.findIndex((i, j) => j > 0 && wem(i) !== wem(r1[j - 1] as number));
    const [x, y] = [wem(r1[schnitt - 1] as number), wem(r1[schnitt] as number)];
    const vorher = f.wer.filter((w) => w === x).length;
    tu(z, r, { typ: "front.grenze", armeen: [x, y], zelle: r1[Math.max(0, Math.floor(schnitt / 2) - 1)] as number });
    const nachher = f.wer.filter((w) => w === x).length;
    expect(nachher).toBeLessThan(vorher);
    expect(nachher).toBeGreaterThan(0);
    lueckenlos(z, da);
    lauf(z, 24);
    expect(der(z, da[0] as Armee)?.fest).toBe(true);
    const fremd = armeen(z, "RUS").find((a) => a.auftrag === "reserve") as Armee;
    expect(() => tu(z, r, { typ: "front.grenze", armeen: [x, fremd.id], zelle: r1[0] as number })).toThrow();
  });

  it("zieht nach einer Kapitulation an das nächste Stück weiter und übersteht eine Waffenruhe", () => {
    const { z, da } = geteilt();
    const f = der(z, da[0] as Armee);
    if (!f) throw new Error("keine Front");
    const zellen = [...f.zellen];
    const kriege = z.kriege;
    z.kriege = [];
    f.gegner = -1;
    lauf(z, 6);
    expect(der(z, da[0] as Armee)?.zellen).toEqual(zellen);
    z.kriege = kriege;
    lauf(z, 6);
    lueckenlos(z, da);
  });

  it("bleibt vor anderen verborgen und kommt vollständig bei der eigenen Seite an", () => {
    const { z, r, u, da } = geteilt();
    const [a] = da as [Armee];
    const ziele = nachbarn(teil(z, a)[0] as number).filter((i) => z.besitz[i] === U);
    tu(z, r, { typ: "plan.linie", armeen: [a.id], punkte: ziele, dazu: false });
    tu(z, r, { typ: "plan.rueckfall", armeen: [a.id], punkte: [haupt("RUS")], ausbau: false });
    const [wir, sie] = [sim.viewFor(z, r), sim.viewFor(z, u)];
    expect(Object.keys(wir.fronten)).toEqual([String(a.front)]);
    expect(wir.linien[a.id]?.rueckfall).toEqual([haupt("RUS")]);
    expect(sie.fronten).toEqual({});
    expect(sie.linien).toEqual({});
    expect(JSON.stringify(sie)).not.toContain("rueckfall");
  });

  it("gleicher Startwert und gleiche Befehle ergeben denselben Zustand, auch nach dem Speichern", () => {
    const { z } = geteilt();
    const y = kopie(z);
    lauf(z, 60);
    lauf(y, 60);
    expect(sim.packe(y)).toBe(sim.packe(z));
  });

  it("hebt Spielstände mit zwei Enden je Armee an", () => {
    const { z, da } = front();
    lauf(z, 5);
    const o = JSON.parse(sim.packe(z));
    ohneFronten(o);
    const r = reihe(karte.nachbarn, linie(z), km);
    const [a, b] = da as [Armee, Armee];
    for (const x of o.armeen) {
      if (x.id === a.id) Object.assign(x, { von: r[0], bis: r[8], gegner: U });
      if (x.id === b.id) Object.assign(x, { von: r[10], bis: r[20], gegner: U });
    }
    const neu = sim.entpacke(JSON.stringify(o));
    expect(neu.version).toBe(SCHEMA);
    expect(neu.fronten.length).toBe(1);
    const [c, d] = [a, b].map((x) => neu.armeen.find((y) => y.id === x.id) as Armee) as [Armee, Armee];
    expect(teil(neu, c)).toContain(r[0]);
    expect(teil(neu, d)).toContain(r[20]);
    expect(JSON.stringify(neu.armeen)).not.toContain('"von"');
    lauf(neu, 48);
    expect(ausgeglichen(neu)).toBe(true);
  });
});

describe("Gezeichnete Linien", () => {
  /** Linie so viele Zellen vor der ganzen russischen Front */
  function vor(z: Zustand, tiefe: number) {
    let ring = linie(z);
    const da = new Set(ring);
    for (let t = 0; t < tiefe; t++) {
      ring = [...new Set(ring.flatMap(nachbarn))].filter((i) => z.besitz[i] === U && !da.has(i));
      for (const i of ring) da.add(i);
    }
    return reihe(karte.nachbarn, ring, km);
  }
  it("jede Armee bekommt einen eigenen Streifen, zusammen ergeben sie die Linie", () => {
    const { z, r, da } = geteilt();
    const l = vor(z, 2);
    const punkte = [l[0] as number, l[Math.floor(l.length / 2)] as number, l.at(-1) as number];
    tu(z, r, { typ: "plan.linie", armeen: da.map((a) => a.id), punkte, dazu: false });
    const streifen = da.map((a) => a.linien[a.ziel] ?? []);
    expect(streifen.every((s) => s.length > 0)).toBe(true);
    const alle = streifen.flat();
    expect(new Set(alle).size).toBe(alle.length);
    expect(alle.every((i) => z.besitz[i] === U)).toBe(true);
    // Eine zweite Linie wird zur nächsten Etappe
    tu(z, r, { typ: "plan.linie", armeen: da.map((a) => a.id), punkte: vor(z, 4), dazu: true });
    expect(da.every((a) => a.etappen.length === 1 && Object.keys(a.linien).length === 2)).toBe(true);
    // Umsortieren und Streichen behält die Streifen der übrigen Etappen
    const a = da[0] as Armee;
    const [erste, zweite] = [a.ziel, a.etappen[0] as number];
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [zweite, erste] });
    expect(Object.keys(a.linien).length).toBe(2);
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [erste] });
    expect(Object.keys(a.linien)).toEqual([String(erste)]);
    expect(() => tu(z, r, { typ: "plan.linie", armeen: [a.id], punkte: [haupt("RUS")], dazu: false })).toThrow("dem Gegner gehört");
  });

  it("gilt erst als erreicht, wenn der eingestellte Teil genommen ist, dann kommt die nächste", () => {
    const { z, r, da } = geteilt();
    const a = da[0] as Armee;
    const mein = teil(z, a);
    const vorn = [...new Set(mein.flatMap(nachbarn))].filter((i) => z.besitz[i] === U);
    const punkte = reihe(karte.nachbarn, vorn, km);
    tu(z, r, { typ: "plan.linie", armeen: [a.id], punkte, dazu: false });
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [a.ziel, haupt("UKR")] });
    const streifen = a.linien[a.ziel] as number[];
    const erstes = a.ziel;
    // Das Ziel selbst fällt: Die Linie steht noch, ein anderes Stück wird zum Ziel
    z.besitz[erstes] = R;
    lauf(z, 1);
    expect(a.ziel).not.toBe(erstes);
    expect(streifen).toContain(a.ziel);
    expect(a.erreicht).toBe(0);
    for (const i of streifen.slice(0, Math.ceil(streifen.length * spiel.front.linieGenommen))) z.besitz[i] = R;
    lauf(z, 1);
    expect(a.ziel).toBe(haupt("UKR"));
    expect(a.linien).toEqual({});
    expect(a.erreicht).toBe(1);
  });

  it("der Angriff geht über die ganze Breite des Streifens", () => {
    const { z, r, da } = geteilt();
    const a = da[0] as Armee;
    const ids = da.map((x) => x.id);
    tu(z, r, { typ: "plan.linie", armeen: ids, punkte: vor(z, 3), dazu: false });
    tu(z, r, { typ: "plan.setzen", armeen: ids, art: 2, haltung: 2 });
    tu(z, r, { typ: "angriff.start", armeen: ids, in: 0 });
    const mein = new Set(teil(z, a));
    const an = new Set<number>();
    for (let t = 0; t < 48; t++) {
      sim.tick(z);
      for (const b of z.brigaden) if (b.armee === a.id && b.weg.length && z.besitz[b.weg[0] as number] === U) an.add(b.ort);
    }
    expect([...an].filter((i) => mein.has(i)).length).toBeGreaterThan(mein.size * 0.3);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("die Rückfalllinie wird ausgebaut, die Truppe geht mit Nachhut zurück und hält dort", () => {
    const { z, r, da } = geteilt();
    const a = da[0] as Armee;
    let ring = teil(z, a);
    const schon = new Set(linie(z));
    const davor = new Set<number>();
    for (let t = 0; t < 4; t++) {
      for (const i of ring) davor.add(i);
      ring = [...new Set(ring.flatMap(nachbarn))].filter((i) => z.besitz[i] === R && !schon.has(i));
      for (const i of ring) schon.add(i);
    }
    const punkte = reihe(karte.nachbarn, ring, km);
    expect(() => tu(z, r, { typ: "armee.zurueckgehen", armeen: [a.id], an: true })).toThrow("Rückfalllinie");
    tu(z, r, { typ: "plan.rueckfall", armeen: [a.id], punkte, ausbau: true });
    const vorher = a.rueckfall.reduce((s, i) => s + (z.bau[i] as number), 0);
    lauf(z, 24 * 12);
    expect(a.rueckfall.reduce((s, i) => s + (z.bau[i] as number), 0)).toBeGreaterThan(vorher);
    tu(z, r, { typ: "armee.zurueckgehen", armeen: [a.id], an: true });
    lauf(z, 6);
    const posten = () => z.brigaden.filter((b) => b.armee === a.id && b.posten >= 0).map((b) => b.posten);
    const hinten = () => posten().filter((i) => a.rueckfall.includes(i)).length;
    expect(hinten()).toBeGreaterThan(0);
    expect(hinten()).toBeLessThan(posten().length);
    lauf(z, spiel.front.nachhutStunden);
    if (a.auftrag === "linie") expect(hinten()).toBeGreaterThan(posten().length * 0.7);
    // Rückt der Gegner bis an die Linie vor, wird sie zur Front
    const halt = new Set(a.rueckfall);
    for (const i of davor) if (z.besitz[i] === R && !halt.has(i)) z.besitz[i] = U;
    lauf(z, 6);
    expect(a.auftrag).toBe("front");
    expect(ausgeglichen(z)).toBe(true);
  });
});
