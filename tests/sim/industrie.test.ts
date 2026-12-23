import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { CHIPS, OEL, STAHL } from "../../src/shared/rohstoffe.ts";
import { beschaedige, istZiel } from "../../src/sim/fernwaffen.ts";
import {
  fest,
  heeresmangel,
  industrietag,
  raffinerieausfall,
  sperren,
  stoffbremse,
  strommangel,
  treibstoff,
} from "../../src/sim/industrie.ts";
import { Lage } from "../../src/sim/lage.ts";
import { produktion, ruestungProTag, tagesarbeit } from "../../src/sim/ruestung.ts";
import { FZG, GRA, JET, MARSCH, PZ, SCHEMA, type StaatLage, Z_RAFFINERIE, Z_STROM, type Zustand } from "../../src/sim/zustand.ts";
import { ausgeglichen, buche, front, kopie, lauf, nr, ohneIndustrie, partie, R, sim, tu, U } from "./hilfe.ts";

const lage = (z: Zustand) => new Lage(sim.rahmen, z);
const staat = (z: Zustand, s: number) => z.staaten[s] as StaatLage;
/** Nur der Haushalt der Industrie, ohne den Rest der Welt */
const tage = (z: Zustand, s: number, n: number) => {
  const l = lage(z);
  for (let t = 0; t < n; t++) industrietag(l, s);
  return l;
};

describe("Rohstoffe", () => {
  it("im Frieden fehlt keinem Staat etwas, die Vorräte bleiben voll", () => {
    const { z } = partie(["DEU"]);
    lauf(z, 24 * 60);
    z.staaten.forEach((st, s) => {
      if (z.kriege.some((w) => w.a.includes(s) || w.b.includes(s))) return;
      expect([sim.rahmen.k.staaten[s]?.id, ...st.mangel]).toEqual([sim.rahmen.k.staaten[s]?.id, 0, 0, 0]);
    });
  });
  it("wer nichts mehr einführen kann, zehrt erst vom Vorrat und leidet dann Mangel. Das trifft Chips stärker als Granaten", () => {
    const { z } = partie(["JPN"]);
    const J = nr("JPN");
    const st = staat(z, J);
    st.einfuhr = 0;
    const l = tage(z, J, 30);
    expect(st.mangel).toEqual([0, 0, 0]);
    expect(st.vorrat[OEL]).toBeLessThan(spiel.industrie.vorratTage[OEL] as number);
    const vorher = produktion(l, J);
    tage(z, J, 90);
    expect(st.mangel[OEL]).toBeGreaterThan(0.9);
    expect(st.mangel[STAHL]).toBe(0);
    expect(treibstoff(l, J)).toBeLessThan(0.4);
    st.mangel[CHIPS] = 0.8;
    const nachher = produktion(l, J);
    const rest = (i: number) => (nachher[i] as number) / (vorher[i] as number);
    expect(rest(MARSCH)).toBeLessThan(rest(GRA) * 0.6);
  });
  it("höhere Mobilmachung schützt das Heer vor Mangel, kostet aber dauerhaft Wirtschaft", () => {
    const { z } = partie(["DEU"]);
    const D = nr("DEU");
    const st = staat(z, D);
    const l = lage(z);
    st.mangel = [0.3, 0, 0];
    expect(heeresmangel(l, D, OEL)).toBeCloseTo(0.3);
    st.mobil = 3;
    expect(heeresmangel(l, D, OEL)).toBe(0);
    tage(z, D, 365);
    expect(st.leistung).toBeLessThan(0.75);
    expect(st.leistung).toBeGreaterThan(0.4);
  });
  it("die Kriegswirtschaft folgt der gewählten Stufe, nicht mehr dem Krieg allein", () => {
    const { z, ids } = partie(["DEU"]);
    const D = nr("DEU");
    tu(z, ids[0], { typ: "industrie.mobil", stufe: 1 });
    expect(staat(z, D).stab).toBe(false);
    const l = lage(z);
    for (let t = 0; t < 400; t++) tagesarbeit(l, D);
    expect(staat(z, D).wirtschaft).toBeCloseTo(0.5);
  });
});

it("die Tafel zeigt von der ersten Stunde an, was gedeckt ist: Russland fehlen Chips, Öl hat es reichlich", () => {
  const { z, r } = front();
  const i = sim.viewFor(z, r).industrie;
  expect(i?.eigen[OEL]).toBeGreaterThan(150);
  expect(i?.eigen[CHIPS]).toBeLessThan(25);
  expect(i?.zufuhr[OEL]).toBe(100);
  expect(i?.zufuhr[CHIPS]).toBeLessThan(90);
});

describe("Handel und Sanktionen", () => {
  it("technische Sanktionen treffen nur Chips, ein Abbruch alles", () => {
    const { z, ids } = partie(["USA", "TUR"]);
    const T = nr("TUR");
    const l = lage(z);
    const kauf = () => sim.viewFor(z, ids[1] as string).industrie?.kauf as number[];
    const frei = kauf();
    z.sanktionen = [
      ...z.sanktionen,
      ...["USA", "TWN", "KOR", "MYS", "SGP", "JPN", "NLD", "ISR"].map((s): [number, number, number, number] => [nr(s), T, 1, 0]),
    ];
    expect(kauf()[CHIPS]).toBeLessThan(frei[CHIPS] as number);
    expect(kauf()[OEL]).toBe(frei[OEL]);
    tu(z, ids[0], { typ: "handel.sanktion", gegen: T, stufe: 2 });
    expect(sperren(l, T)[nr("USA")]).toBe(2);
    expect(sperren(l, nr("USA"))[T]).toBe(2);
    tu(z, ids[0], { typ: "handel.sanktion", gegen: T, stufe: 0 });
    expect(sperren(l, T)[nr("USA")]).toBe(0);
    expect(() => tu(z, ids[0], { typ: "handel.sanktion", gegen: nr("USA"), stufe: 1 })).toThrow("gibt es nicht");
  });
  it("Verbündete des Angegriffenen verhängen Sanktionen und heben sie nach dem Krieg auf", () => {
    const { z } = partie(["CHL"]);
    z.kriege = [];
    const [A, P, F] = [nr("ARG"), nr("URY"), nr("CHL")];
    z.pakte.push([Math.min(P, F), Math.max(P, F), 0]);
    z.kriege.push({ id: ++z.zaehler, seit: z.stunde, angreifer: A, verteidiger: P, a: [A], b: [P], bewegung: 0 });
    // Den Verbündeten führt hier die KI
    z.spieler = {};
    lauf(z, 24 * 8);
    expect(z.sanktionen.some((x) => x[0] === F && x[1] === A && x[2] === 2)).toBe(true);
    z.kriege = [];
    lauf(z, 24 * 8);
    expect(z.sanktionen.some((x) => x[0] === F && x[1] === A)).toBe(false);
  });
  it("Waffenlieferungen kommen nach einer Woche an und die Bilanz beider Seiten geht jederzeit auf", () => {
    const { z, ids } = partie(["POL", "UKR"]);
    const P = nr("POL");
    staat(z, P).lager[PZ] += 50;
    staat(z, P).stab = false;
    buche(z);
    const da = staat(z, P).lager[PZ];
    expect(() => tu(z, ids[0], { typ: "handel.liefern", an: U, gut: PZ, zahl: da + 1 })).toThrow("nicht im Lager");
    expect(() => tu(z, ids[0], { typ: "handel.liefern", an: U, gut: 17, zahl: 1 })).toThrow("nicht liefern");
    expect(() => tu(z, ids[1], { typ: "handel.liefern", an: R, gut: GRA, zahl: 1 })).toThrow("Kriegsgegner");
    tu(z, ids[0], { typ: "handel.liefern", an: U, gut: PZ, zahl: 40 });
    expect(staat(z, P).lager[PZ]).toBe(da - 40);
    expect(z.lieferungen).toHaveLength(1);
    expect(ausgeglichen(z)).toBe(true);
    // Unbeteiligte erfahren nichts davon
    expect(sim.viewFor(z, ids[1] as string).industrie?.lieferungen).toHaveLength(1);
    lauf(z, 24);
    expect(ausgeglichen(z)).toBe(true);
    lauf(z, 24 * 8);
    expect(z.lieferungen).toHaveLength(0);
    expect(staat(z, U).meldungen.some((m) => m.text.includes("angekommen"))).toBe(true);
    expect(ausgeglichen(z)).toBe(true);
  });
});

describe("Schläge auf die Industrie", () => {
  it("Raffinerien: Der Kraftstoff sinkt weniger als die Kapazität ausfällt, Reserve fängt den Anfang ab", () => {
    const { z } = front();
    const l = lage(z);
    const orte = fest(sim.rahmen).raffinerien[R] as number[];
    expect(orte.length).toBeGreaterThan(4);
    const vorher = tage(z, R, 1) && staat(z, R).foerderung[OEL];
    beschaedige(l, orte[0] as number, Z_RAFFINERIE, 100, U);
    tage(z, R, 1);
    expect(staat(z, R).foerderung[OEL]).toBe(vorher);
    for (const d of orte.slice(0, Math.ceil(orte.length / 2))) beschaedige(l, d, Z_RAFFINERIE, 100, U);
    tage(z, R, 1);
    const rest = staat(z, R).foerderung[OEL] / vorher;
    expect(rest).toBeLessThan(0.7);
    expect(1 - rest).toBeLessThan(raffinerieausfall(l, R));
    const ohne = sim.rahmen.netz.depots.find((d) => !fest(sim.rahmen).istRaffinerie[d]) as number;
    expect(istZiel(l, ohne, Z_RAFFINERIE)).toBe(false);
    expect(istZiel(l, orte[0] as number, Z_RAFFINERIE)).toBe(true);
  });
  it("Kraftwerke: Erst wenn die Reserve weg ist, sinkt die Rüstung, und weniger als der Strom", () => {
    const { z } = front();
    const l = lage(z);
    const vorher = ruestungProTag(l, U);
    const orte = sim.rahmen.netz.depots.filter((d) => z.besitz[d] === U);
    for (const d of orte) beschaedige(l, d, Z_STROM, 20, R);
    expect(ruestungProTag(l, U)).toBe(vorher);
    for (const d of orte) beschaedige(l, d, Z_STROM, 40, R);
    expect(strommangel(l, U)).toBeGreaterThan(0.4);
    expect(ruestungProTag(l, U) / vorher).toBeLessThan(0.8);
    expect(1 - ruestungProTag(l, U) / vorher).toBeLessThan(0.6);
  });
});

describe("Werkstatt und Forschung", () => {
  it("Beschädigtes kommt in die Werkstatt, das meiste kehrt zurück, die Bilanz bleibt exakt", () => {
    const { z } = front();
    lauf(z, 24 * 10);
    const st = staat(z, R);
    expect(st.werkstatt[0] + st.werkstatt[1] + st.werkstatt[2]).toBeGreaterThan(5);
    expect(ausgeglichen(z)).toBe(true);
    st.werkstatt = [1000, 0, 0];
    buche(z);
    const [lager, weg] = [st.lager[FZG], st.bilanz.verloren[FZG]];
    tage(z, R, 200);
    const schrott = st.bilanz.verloren[FZG] - weg;
    expect(st.werkstatt[0]).toBeLessThan(20);
    expect(st.lager[FZG] - lager).toBeGreaterThan(schrott * 2);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("Forschung bringt Stufen, höherer Einsatz geht schneller und kostet mehr", () => {
    const dauer = (anteil: number) => {
      const { z, ids } = partie(["FRA"]);
      const F = nr("FRA");
      tu(z, ids[0], { typ: "industrie.forschung", feld: 0, anteil });
      const l = lage(z);
      const geld = ruestungProTag(l, F);
      let t = 0;
      for (; t < 2000 && (staat(z, F).forschung.stand[0] as number) < 1; t++) industrietag(l, F);
      return { t, geld, mehr: ruestungProTag(l, F) / geld };
    };
    const [wenig, viel] = [dauer(1), dauer(3)];
    expect(viel.t).toBeLessThan(wenig.t * 0.6);
    expect(viel.geld).toBeLessThan(wenig.geld);
    expect(wenig.mehr).toBeGreaterThan(1.03);
    expect(dauer(0).t).toBe(2000);
  });
  it("Werkstoffe senken den Bedarf", () => {
    const { z, ids } = partie(["JPN"]);
    const l = lage(z);
    const j = ids[0] as string;
    const J = nr("JPN");
    staat(z, J).mangel = [0, 0, 0.4];
    expect(stoffbremse(l, J, JET)).toBeLessThan(0.75);
    const vorher = sim.viewFor(z, j).industrie?.eigen[STAHL] as number;
    staat(z, J).forschung.stand[1] = 3;
    expect(sim.viewFor(z, j).industrie?.eigen[STAHL]).toBeGreaterThan(vorher);
  });
});

it("Industrie des Gegners bleibt geheim", () => {
  const { z, u } = front();
  staat(z, R).vorrat = [12.3456, 23.4567, 34.5678];
  staat(z, R).leistung = 0.7654;
  const text = JSON.stringify(sim.viewFor(z, u));
  expect(text).not.toContain("0.7654");
  expect(text).not.toContain("12.3456");
});
it("Spielstände von vor der Industrie laufen ausgeglichen weiter", () => {
  const { z } = front();
  lauf(z, 30);
  const o = JSON.parse(sim.packe(z));
  ohneIndustrie(o);
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.besitz).toEqual(z.besitz);
  expect(ausgeglichen(neu)).toBe(true);
  expect(staat(neu, R).mobil).toBe(2);
  lauf(neu, 48);
  expect(ausgeglichen(neu)).toBe(true);
  expect(sim.packe(kopie(neu))).toBe(sim.packe(neu));
});
it("ein langer Krieg wird an der Industrie entschieden: Wer abgeschnitten ist, fällt auf einen Bruchteil der Rüstung zurück", () => {
  const krieg = (abgeschnitten: boolean) => {
    const { z } = partie(["JPN"]);
    const J = nr("JPN");
    z.kriege.push({ id: ++z.zaehler, seit: 0, angreifer: J, verteidiger: nr("NZL"), a: [J], b: [nr("NZL")], bewegung: 0 });
    const l = lage(z);
    staat(z, J).mobil = 2;
    const wert: number[] = [];
    for (let t = 1; t <= 540; t++) {
      if (abgeschnitten) staat(z, J).einfuhr = Math.max(0.05, staat(z, J).einfuhr - 0.02);
      industrietag(l, J);
      tagesarbeit(l, J);
      if (t % 180 === 0) wert.push(produktion(l, J).reduce((a, x, i) => a + x * (spiel.ruestung.kosten[i] as number), 0));
    }
    return wert as [number, number, number];
  };
  const frei = krieg(false);
  const zu = krieg(true);
  const teil = zu.map((x, i) => x / (frei[i] as number)) as [number, number, number];
  expect(teil[1]).toBeLessThan(teil[0]);
  // Sind die Vorräte leer, bleibt es bei dem, was das Land selbst schafft
  expect(teil[2]).toBeLessThan(0.45);
  expect(teil[2]).toBeGreaterThan(0.15);
});
