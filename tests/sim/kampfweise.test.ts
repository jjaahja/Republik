import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { abschnitte, BREITE_FRONT, FEUERWALZE, PANZERKEIL, STOSSTRUPPS, wahlDesGenerals } from "../../src/shared/angriffsweise.ts";
import { KEIN_NACHBAR } from "../../src/shared/karte.ts";
import { BEWEGLICH } from "../../src/shared/regeln.ts";
import { erstelleSim, G, SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { bewegeUndKaempfe } from "../../src/sim/kampf.ts";
import { stadttag } from "../../src/sim/kampfweise.ts";
import { Lage, soll } from "../../src/sim/lage.ts";
import { neueArmee } from "../../src/sim/start.ts";
import { type Armee, type Brigade, DROHNENBAT, FRONTDROHNE, type Gefecht, type Material } from "../../src/sim/zustand.ts";
import { weisenlage } from "../../src/web/weisenlage.ts";
import { ausgeglichen, HEERE, heer, karte, lauf, luecke, nachbarn, ohneWeisen, partie, R, sim, tu, U } from "./hilfe.ts";

const LEICHT = 1;
const PANZER = 3;
interface Feld {
  gelaende: number;
  /** Verteidiger und ihre Stellung */
  gegner: number;
  grab: number;
  angreifer?: number;
  vorlage?: number;
  drohnen?: boolean;
  beweglich?: boolean;
  granaten?: number;
  bev?: number;
}
/** Ein einzelnes Gefecht auf leerer Karte */
function aufstellen(f: Feld, s = sim) {
  const z = s.neueWelt({ seed: 5 });
  z.brigaden = [];
  const zelle = [...z.besitz.keys()].find(
    (i) =>
      karte.gelaende[i] === f.gelaende &&
      (karte.bev[i] as number) > (f.bev ?? 0) &&
      !karte.fluss[i] &&
      [0, 1, 2, 3, 4, 5].every((e) => karte.nachbarn[i * 6 + e] !== KEIN_NACHBAR),
  ) as number;
  const von = nachbarn(zelle)[0] as number;
  z.besitz[zelle] = U;
  for (const m of nachbarn(zelle)) z.besitz[m] = R;
  if (!z.kriege.length) z.kriege.push({ id: ++z.zaehler, seit: 0, angreifer: R, verteidiger: U, a: [R], b: [U], bewegung: 0 });
  const l = new Lage(s.rahmen, z);
  const an = neueArmee(z, R, "Angriff", "front", von);
  Object.assign(an, { plan: 1, los: true, ziel: zelle });
  const ab = neueArmee(z, U, "Abwehr", "front", zelle);
  if (f.beweglich) ab.abwehr = BEWEGLICH;
  const neu = (a: Armee, vorlage: number, ort: number, grab: number) => {
    const v = z.staaten[a.staat]?.vorlagen.find((x) => x.id === vorlage);
    if (!v) throw new Error("keine Vorlage");
    const w = soll(spiel, v.bat);
    const b = l.gruende(a.staat, vorlage, a.id, ort, 0);
    Object.assign(b, { menschen: w.menschen, mat: [...w.mat] as Material, orga: 1, grab, hand: 1, erf: 0.5 });
    return b;
  };
  const wehr = Array.from({ length: f.gegner }, () => neu(ab, LEICHT, zelle, f.grab));
  const sturm = Array.from({ length: f.angreifer ?? 4 }, () => neu(an, f.vorlage ?? LEICHT, von, 0));
  for (const b of sturm) Object.assign(b, { weg: [zelle] });
  if (f.granaten !== undefined) for (const b of sturm) b.mat[4] = f.granaten;
  const lager = z.staaten[U]?.lager as number[];
  lager[FRONTDROHNE] = f.drohnen ? 1e6 : 0;
  if (f.drohnen) (z.staaten[U]?.vorlagen.find((x) => x.id === LEICHT)?.bat as number[])[DROHNENBAT] = 1;
  return { z, zelle, von, an, ab, wehr, sturm, s };
}
const stunde = (x: ReturnType<typeof aufstellen>) => {
  x.z.stunde++;
  const l = new Lage(x.s.rahmen, x.z);
  bewegeUndKaempfe(l);
  l.raeumeAuf();
  return l;
};
/** Eine Stunde Gefecht mit dieser Angriffsweise */
function eine(f: Feld, weise: number, s = sim) {
  const x = aufstellen(f, s);
  x.an.weise = weise;
  stunde(x);
  const g = x.z.gefechte[0] as Gefecht;
  return { ...x, g };
}
const ALLE = [BREITE_FRONT, STOSSTRUPPS, FEUERWALZE, PANZERKEIL];
const beste = (f: Feld) => {
  const q = ALLE.map((w) => eine(f, w).g.q);
  return { sieger: ALLE[q.indexOf(Math.max(...q))], letzter: ALLE[q.indexOf(Math.min(...q))], q };
};

describe("Angriffsweise", () => {
  const OFFEN: Feld = { gelaende: 0, gegner: 1, grab: 0.2, vorlage: PANZER };
  const DICHT: Feld = { gelaende: 0, gegner: 4, grab: 0.9 };
  const GEBIRGE: Feld = { gelaende: 2, gegner: 1, grab: 0.9 };
  it("jede gewinnt eine Lage und verliert eine andere, keine ist immer die beste", () => {
    expect(beste(OFFEN).sieger).toBe(PANZERKEIL);
    expect(beste(DICHT).sieger).toBe(FEUERWALZE);
    expect(beste(GEBIRGE).sieger).toBe(STOSSTRUPPS);
    // Dünn besetzt, beweglich verteidigt und ohne Panzer: Da hilft nichts Besonderes
    expect(beste({ gelaende: 0, gegner: 1, grab: 0, beweglich: true }).sieger).toBe(BREITE_FRONT);
    expect(beste(GEBIRGE).letzter).toBe(PANZERKEIL);
    expect(beste({ ...OFFEN, beweglich: true }).letzter).toBe(FEUERWALZE);
    expect(beste({ ...OFFEN, gegner: 1, grab: 0 }).letzter).not.toBe(BREITE_FRONT);
  });
  it("Frontdrohnen und ausweichende Gegner drehen das Ergebnis", () => {
    const ohne = beste(OFFEN).q;
    const mit = beste({ ...OFFEN, drohnen: true }).q;
    const keil = (q: number[]) => (q[3] as number) / (q[0] as number);
    expect(keil(mit)).toBeLessThan(keil(ohne) - 0.15);
    const walze = (q: number[]) => (q[2] as number) / (q[0] as number);
    expect(walze(beste({ ...DICHT, beweglich: true }).q)).toBeLessThan(walze(beste(DICHT).q) - 0.2);
  });
  it("Stoßtrupps verlieren weniger, sind aber langsamer, und die Feuerwalze frisst Granaten", () => {
    const verlust = (x: { sturm: Brigade[] }) => x.sturm.reduce((n, b) => n + 4150 - b.menschen, 0);
    const munition = (x: { sturm: Brigade[] }) => x.sturm.reduce((n, b) => n + 2160 - b.mat[4], 0);
    const [breit, stoss, walze] = [BREITE_FRONT, STOSSTRUPPS, FEUERWALZE].map((w) => eine(DICHT, w)) as [
      ReturnType<typeof eine>,
      ReturnType<typeof eine>,
      ReturnType<typeof eine>,
    ];
    expect(verlust(stoss)).toBeLessThan(verlust(breit) * 0.7);
    expect(munition(walze)).toBeGreaterThan(munition(breit) * 2);
    const schwund = (x: { wehr: Brigade[] }) => 1 - (x.wehr[0]?.orga ?? 0);
    expect(schwund(stoss)).toBeLessThan(schwund(breit));
    // Ohne Granaten bleibt von der Walze nichts übrig
    const leer = beste({ ...DICHT, granaten: 40 }).q;
    expect(leer[2]).toBeLessThan(leer[0] as number);
  });
  it("ohne Vorgabe wählt der General nach Gelände, Truppe und Zahl der Gegner, nicht nach dem, was er nicht weiß", () => {
    expect(eine(OFFEN, 0).g.weise).toBe(PANZERKEIL);
    expect(eine({ ...OFFEN, drohnen: true }, 0).g.weise).toBe(PANZERKEIL);
    expect(eine(DICHT, 0).g.weise).toBe(FEUERWALZE);
    expect(eine({ ...DICHT, beweglich: true }, 0).g.weise).toBe(FEUERWALZE);
    expect(eine({ ...GEBIRGE, gegner: 4, granaten: 40 }, 0).g.weise).toBe(STOSSTRUPPS);
    expect(eine({ ...DICHT, gelaende: 4 }, 0).g.weise).toBe(STOSSTRUPPS);
    expect(eine(GEBIRGE, 0).g.weise).toBe(BREITE_FRONT);
    // Wer die Aufklärung liest, macht es besser
    const f = { ...DICHT, beweglich: true };
    expect(eine(f, BREITE_FRONT).g.q).toBeGreaterThan(eine(f, 0).g.q);
  });
  it("darf er nicht wählen, greifen alle auf breiter Front an, nur in Großstädten mit Stoßtrupps", () => {
    const { angriffsweise } = spiel;
    const c = { ...spiel, angriffsweise: { ...angriffsweise, general: { ...angriffsweise.general, waehlt: false } } };
    const fest = erstelleSim(c, karte, HEERE);
    for (const f of [OFFEN, DICHT, GEBIRGE]) expect(eine(f, 0, fest).g.weise).toBe(BREITE_FRONT);
    expect(eine({ gelaende: 4, gegner: 2, grab: 0.5 }, 0, fest).g.weise).toBe(STOSSTRUPPS);
  });
  it("je dünner die Linie, desto mehr achtet der General auf das Tempo", () => {
    const wald = { offen: 0.1, grab: 1, ausweicht: 0, drohnen: 0, panzer: 0, granaten: 0 };
    expect(wahlDesGenerals(spiel, { ...wald, dichte: 1 })).toBe(STOSSTRUPPS);
    expect(wahlDesGenerals(spiel, { ...wald, dichte: 0.1 })).toBe(BREITE_FRONT);
  });

  it("nach dem Gefecht stößt der Panzerkeil schneller nach als Stoßtrupps, später marschieren alle gleich", () => {
    const { z, b, m } = luecke();
    const a = z.armeen.find((x) => x.id === b.armee) as Armee;
    const weit = (gilt: number, vor: number) => {
      const y = sim.entpacke(sim.packe(z));
      y.stunde += 480;
      (y.armeen.find((x) => x.id === a.id) as Armee).weiseGilt = gilt;
      const c = y.brigaden.find((x) => x.id === b.id) as Brigade;
      Object.assign(c, { weg: [m], hand: 1, lage: 0, fort: 0, kampf: y.stunde - vor });
      bewegeUndKaempfe(new Lage(sim.rahmen, y));
      return c.fort;
    };
    expect(weit(PANZERKEIL, 1)).toBeGreaterThan(weit(BREITE_FRONT, 1) * 1.3);
    expect(weit(STOSSTRUPPS, 1)).toBeLessThan(weit(BREITE_FRONT, 1) * 0.7);
    expect(weit(PANZERKEIL, 200)).toBe(weit(BREITE_FRONT, 200));
  });
  it("lässt sich für Armeen und für ein einzelnes Gefecht befehlen, das endet mit dem Gefecht", () => {
    const { z, r, b, m } = luecke();
    const a = z.armeen.find((x) => x.id === b.armee) as Armee;
    tu(z, r, { typ: "armee.weise", armeen: [a.id], weise: STOSSTRUPPS });
    expect(a.weise).toBe(STOSSTRUPPS);
    expect(() => tu(z, r, { typ: "armee.weise", armeen: [a.id], weise: FEUERWALZE, zelle: m })).toThrow("nicht gekämpft");
    const wehr = heer(z, "UKR")[0] as Brigade;
    Object.assign(wehr, { ort: m, weg: [], hand: 1, orga: 1, lage: 0 });
    Object.assign(b, { weg: [m], hand: 1, orga: 1, vorrat: 1, lage: 0 });
    lauf(z, 1);
    tu(z, r, { typ: "armee.weise", armeen: [a.id], weise: FEUERWALZE, zelle: m });
    Object.assign(b, { weg: [m], orga: 1 });
    lauf(z, 1);
    expect(z.gefechte.find((g) => g.zelle === m)?.weise).toBe(FEUERWALZE);
    expect(sim.viewFor(z, r).gefechte[m]?.[G.weise]).toBe(FEUERWALZE);
    z.gefechte = [];
    stadttag(new Lage(sim.rahmen, z));
    expect(a.weiseBei).toEqual({});
    // Fremde Armeen lassen sich nicht führen
    const fremd = z.armeen.find((x) => x.staat === U) as Armee;
    expect(() => tu(z, r, { typ: "armee.weise", armeen: [fremd.id], weise: 1 })).toThrow();
  });
  it("das Gefechtsfenster rechnet wie das Gefecht und nennt, was es nicht weiß", () => {
    const { z, r, b, m } = luecke();
    const a = z.armeen.find((x) => x.id === b.armee) as Armee;
    const wehr = heer(z, "UKR")[0] as Brigade;
    Object.assign(wehr, { ort: m, weg: [], hand: 1, orga: 1, lage: 0, grab: 0.8 });
    for (const x of z.brigaden.filter((y) => y.staat === R && y.id !== b.id)) Object.assign(x, { weg: [], hand: 1 });
    Object.assign(b, { weg: [m], hand: 1, orga: 1, vorrat: 1, lage: 0 });
    for (const weise of ALLE) {
      const y = sim.entpacke(sim.packe(z));
      (y.armeen.find((x) => x.id === a.id) as Armee).weise = weise;
      lauf(y, 1);
      const g = y.gefechte.find((x) => x.zelle === m) as Gefecht;
      Object.assign(g, { aufA: true });
      const lage = weisenlage(karte, sim.viewFor(y, r), m);
      expect(lage?.vorgabe).toBe(weise);
      expect(lage?.unbekannt).toEqual([]);
      const da = lage?.wahl.find((x) => x.weise === weise)?.prozent as number;
      expect(Math.abs(da - (g.nutzen - 1) * 100)).toBeLessThanOrEqual(8);
      Object.assign(g, { aufA: false });
      expect(weisenlage(karte, sim.viewFor(y, r), m)?.unbekannt).toHaveLength(2);
    }
  });
  it("die Angriffsweise des Gegners sieht nur, wer Aufklärer im Gefecht hat, und wie er sich wehrt ebenso", () => {
    const { z, r, u, b, m } = luecke();
    const wehr = heer(z, "UKR")[0] as Brigade;
    Object.assign(wehr, { ort: m, weg: [], hand: 1, orga: 1, lage: 0 });
    Object.assign(b, { weg: [m], hand: 1, orga: 1, vorrat: 1, lage: 0 });
    lauf(z, 1);
    const g = z.gefechte.find((x) => x.zelle === m) as Gefecht;
    Object.assign(g, { weise: PANZERKEIL, aufA: false, aufD: false, ausweicht: 1, drohnen: true });
    const zeile = (id: string) => sim.viewFor(z, id).gefechte[m] as number[];
    expect([zeile(u)[G.weise], zeile(u)[G.nutzen]]).toEqual([-1, -1]);
    expect([zeile(r)[G.ausweicht], zeile(r)[G.drohnen]]).toEqual([-1, -1]);
    Object.assign(g, { aufA: true, aufD: true });
    expect(zeile(u)[G.weise]).toBe(PANZERKEIL);
    expect([zeile(r)[G.ausweicht], zeile(r)[G.drohnen]]).toEqual([100, 1]);
  });
});

describe("Kampf um Städte", () => {
  const STADT: Feld = { gelaende: 4, bev: 1.5e6, gegner: 2, grab: 1, angreifer: 12 };
  /** Stunden, bis die Zelle geräumt ist. Die Angreifer lösen sich ab. */
  function sturm(offen: boolean, s = sim, tage = 120) {
    const x = aufstellen(STADT, s);
    if (offen) for (const m of nachbarn(x.zelle).slice(1)) x.z.besitz[m] = U;
    const { erholt, vorrat } = spiel.haeuserkampf;
    expect(erholt * vorrat).toBeGreaterThan(0);
    for (let t = 1; t <= tage * 24; t++) {
      const l = stunde(x);
      if (t % 24 === 0) stadttag(l);
      for (const b of x.wehr) b.vorrat = offen ? 1 : Math.max(0, b.vorrat - 0.002);
      for (const b of x.sturm) {
        b.vorrat = 1;
        if (b.orga > 0.8 && b.ort !== x.zelle && !b.weg.length) b.weg = [x.zelle];
      }
      if (x.wehr.every((b) => b.ort !== x.zelle || !x.z.brigaden.includes(b))) return { t, ...x };
    }
    return { t: Infinity, ...x };
  }
  it("eine Großstadt fällt Abschnitt für Abschnitt, eingeschlossen schneller", () => {
    const ohne = erstelleSim({ ...spiel, haeuserkampf: { ...spiel.haeuserkampf, wirken: false } }, karte, HEERE);
    const [auf, zu, aus] = [sturm(true), sturm(false), sturm(true, ohne)];
    expect(auf.t).toBeGreaterThan(aus.t * 1.4);
    expect(zu.t).toBeLessThan(auf.t);
    expect(aus.z.staedte).toEqual([]);
  });
  it("das Gefecht zeigt die Abschnitte beiden Seiten, und ohne Kampf fallen sie zurück", () => {
    const x = aufstellen(STADT);
    for (const b of x.wehr) b.orga = 0.1;
    stunde(x);
    expect(abschnitte(spiel, karte.bev[x.zelle] as number)).toBeGreaterThan(2);
    // Beide sammeln sich gemeinsam im nächsten Abschnitt
    expect(x.z.staedte).toEqual([{ zelle: x.zelle, weg: 1, zuletzt: x.z.stunde }]);
    expect(x.wehr.every((b) => b.ort === x.zelle)).toBe(true);
    x.z.gefechte = [];
    x.z.stunde += spiel.haeuserkampf.zurueckStunden;
    stadttag(new Lage(sim.rahmen, x.z));
    expect(x.z.staedte).toEqual([]);
  });
  it("Panzer kommen zwischen Häusern schlecht voran, Stoßtrupps gut", () => {
    const f = { ...STADT, angreifer: 4 };
    const { g } = eine({ ...f, vorlage: PANZER }, BREITE_FRONT);
    expect(g.nutzen).toBeLessThan(0.75);
    expect(eine(f, STOSSTRUPPS).g.nutzen).toBeGreaterThan(1.2);
  });
});

describe("Erfahrung", () => {
  it("wächst im Kampf, und Ersatz verdünnt sie", () => {
    const x = eine({ gelaende: 0, gegner: 2, grab: 0.5 }, BREITE_FRONT);
    expect(x.sturm[0]?.erf).toBeGreaterThan(0.5);
    const { z } = partie(["RUS"]);
    const b = heer(z, "RUS")[0] as Brigade;
    Object.assign(b, { erf: 0.9, menschen: Math.round(b.menschen / 2) });
    z.staaten[R]?.meldungen.splice(0);
    (z.staaten[R] as { reserve: number }).reserve = 1e6;
    lauf(z, 24);
    expect(b.erf).toBeLessThan(0.9);
    expect(b.erf).toBeGreaterThan(0.7);
  });
  it("Veteranen kämpfen besser als Neulinge", () => {
    const mit = (erf: number) => {
      const x = aufstellen({ gelaende: 0, gegner: 2, grab: 0.5 });
      for (const b of x.sturm) b.erf = erf;
      stunde(x);
      return (x.z.gefechte[0] as Gefecht).q;
    };
    expect(mit(1) / mit(0.5)).toBeCloseTo(1 + spiel.erfahrung.wirkung, 1);
    expect(mit(0)).toBeLessThan(mit(0.5));
  });
});

it("abgeschaltet bleibt alles neutral, und Spielstände der Version 17 laufen weiter", () => {
  const aus = { wirken: false };
  const s = erstelleSim(
    {
      ...spiel,
      angriffsweise: { ...spiel.angriffsweise, ...aus },
      haeuserkampf: { ...spiel.haeuserkampf, ...aus },
      erfahrung: { ...spiel.erfahrung, ...aus },
    },
    karte,
    HEERE,
  );
  const z = s.neueWelt({ seed: 7 });
  lauf(z, 96, s);
  expect(z.staedte).toEqual([]);
  expect(new Set(z.brigaden.map((b) => b.erf)).size).toBeLessThanOrEqual(2);
  expect(z.gefechte.every((g) => g.weise === 1 && g.nutzen === 1)).toBe(true);
  const { z: y } = partie(["RUS"]);
  lauf(y, 96);
  const alt = JSON.parse(sim.packe(y)) as Record<string, unknown>;
  ohneWeisen(alt);
  const neu: Zustand = sim.entpacke(JSON.stringify(alt));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.brigaden.every((b) => b.erf === 0.5)).toBe(true);
  expect(neu.armeen.every((a) => a.weise === 0 && a.weiseGilt === 1)).toBe(true);
  lauf(neu, 48);
  expect(ausgeglichen(neu)).toBe(true);
});
