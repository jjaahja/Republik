/** Geheimdienste, Cyber, Satelliten, Eskalationsleiter und Atomwaffen */
import { describe, expect, it, vi } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { eskalationsstunde, gewarnt, hoch, leiterstab, schlage, sollstufe } from "../../src/sim/abschreckung.ts";
import * as basis from "../../src/sim/basis.ts";
import { diensttag, fernbild, satellitenblick } from "../../src/sim/dienste.ts";
import { stromausfall } from "../../src/sim/industrie.ts";
import { Lage } from "../../src/sim/lage.ts";
import type { StaatLage, Zustand } from "../../src/sim/zustand.ts";
import { ausgeglichen, haupt, HEERE, karte, kopie, lauf, nr, ohneEskalation, partie, R, sim, tu, U } from "./hilfe.ts";
import { erstelleSim, SCHEMA } from "../../src/sim/index.ts";

const lage = (z: Zustand) => new Lage(sim.rahmen, z);
const st = (z: Zustand, s: number) => z.staaten[s] as StaatLage;
const stadt = (z: Zustand, s: number) =>
  sim.rahmen.netz.depots
    .filter((d) => z.besitz[d] === s && d !== karte.staaten[s]?.haupt)
    .sort((a, b) => (karte.bev[b] as number) - (karte.bev[a] as number))[0] as number;
/** Alle Stufen bis zur letzten Warnung, danach ist die Frist um */
function drohe(z: Zustand, id: string, an: number) {
  for (let i = 0; i < 3; i++) {
    tu(z, id, { typ: "leiter.hoch", an, bedingung: 0 });
    z.stunde += spiel.abschreckung.stufenStunden[i] as number;
  }
}
/** `s` verliert Land an `an`, bis nur noch der Anteil `rest` der Einwohner übrig ist, die Hauptstadt zuletzt */
function verliereLand(z: Zustand, s: number, an: number, rest: number, mitHaupt: boolean) {
  const eigene = [...z.besitz.keys()].filter((i) => z.besitz[i] === s && i !== karte.staaten[s]?.haupt);
  const start = sim.rahmen.startBev[s] as number;
  let da = lage(z).zaehlung().bev[s] as number;
  const nimm = (i: number) => {
    z.besitz[i] = an;
    da -= karte.bev[i] as number;
  };
  if (mitHaupt) nimm(karte.staaten[s]?.haupt as number);
  for (const i of eigene) if (da > rest * start) nimm(i);
}

describe("Eskalation", () => {
  it("Netze wachsen über Monate und liefern Berichte erst nach Wochen", () => {
    const { z, ids } = partie(["DEU"]);
    tu(z, ids[0], { typ: "dienst.netz", in: R });
    const x = z.netze.find((y) => y.staat === nr("DEU"));
    if (!x) throw new Error("kein Netz");
    const l = lage(z);
    const ab: number[] = [];
    for (let t = 1; t <= 400 && ab.length < 2; t++) {
      x.staerke = Math.min(100, x.staerke + spiel.dienste.wachstum * (0.5 + l.guete(nr("DEU")) / 140) * (100 - x.staerke));
      if (ab.length === 0 && x.staerke >= (spiel.dienste.bildAb[0] as number)) ab.push(t);
      if (ab.length === 1 && x.staerke >= spiel.dienste.cyberAb) ab.push(t);
    }
    expect(ab[0]).toBeGreaterThan(20);
    expect(ab[1]).toBeGreaterThan(90);
    expect(ab[1]).toBeLessThan(240);
  });
  it("Ein Netz bleibt bei mittlerer Abwehr im Median 80 bis 200 Tage unentdeckt", () => {
    const { z, ids } = partie(["DEU"]);
    const tage: number[] = [];
    for (let n = 0; n < 150; n++) {
      z.netze = [{ id: 1000 + n, staat: nr("DEU"), in: R, staerke: 50, seit: 0, bereit: 0 }];
      let t = 0;
      while (z.netze.length && t < 2000) {
        z.stunde += 24;
        t++;
        diensttag(lage(z), nr("DEU"));
      }
      tage.push(t);
    }
    tage.sort((a, b) => a - b);
    expect(tage[75]).toBeGreaterThan(80);
    expect(tage[75]).toBeLessThan(200);
    expect(ids.length).toBe(1);
  });
  it("Ein aufgeflogenes Netz verliert sein Lagebild, vorher weiß das Opfer nichts", () => {
    const { z, ids } = partie(["DEU", "RUS"]);
    const [d, r] = ids as [string, string];
    tu(z, d, { typ: "dienst.netz", in: R });
    const x = z.netze.find((y) => y.staat === nr("DEU"));
    if (!x) throw new Error("kein Netz");
    x.staerke = 100;
    const feld = new Uint8Array(karte.n);
    expect(fernbild(lage(z), nr("DEU"), feld).filter((y) => y[1] === R).length).toBeGreaterThan(5);
    expect(sim.viewFor(z, d).dienste?.netze.some((y) => y.in === R && y.bericht)).toBe(true);
    const fremd = sim.viewFor(z, r);
    expect(fremd.dienste?.netze.some((y) => y.in === R)).toBe(false);
    expect(JSON.stringify(fremd)).not.toContain(`"id":${x.id}`);
    expect(fremd.dienste?.enttarnt).toEqual([]);
    vi.spyOn(basis, "streu").mockReturnValue(0);
    diensttag(lage(z), nr("DEU"));
    vi.restoreAllMocks();
    expect(fernbild(lage(z), nr("DEU"), feld).filter((y) => y[1] === R)).toEqual([]);
    expect(sim.viewFor(z, r).dienste?.enttarnt).toHaveLength(1);
  });
  it("Cyberangriffe brauchen ein starkes Netz, wirken einige Tage und dann nicht mehr", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const x = z.netze.find((y) => y.staat === R && y.in === U);
    if (!x) throw new Error("kein Netz");
    expect(() => tu(z, ids[0], { typ: "dienst.cyber", netz: x.id, art: 0 })).toThrow("zu schwach");
    x.staerke = 90;
    const vorher = stromausfall(lage(z), U);
    tu(z, ids[0], { typ: "dienst.cyber", netz: x.id, art: 0 });
    expect(stromausfall(lage(z), U)).toBeGreaterThan(vorher + 0.3);
    const sicht = sim.viewFor(z, ids[1] as string).dienste?.stoerungen[0];
    expect(sicht?.von).toBe(z.stoerungen[0]?.erkannt ? R : -1);
    if (z.netze.includes(x)) expect(() => tu(z, ids[0], { typ: "dienst.cyber", netz: x.id, art: 1 })).toThrow("Ruhe");
    lauf(z, (spiel.dienste.cyberStunden[0] as number) + 1);
    expect(lage(z).stoerung(U, 0)).toBe(0);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("Gestörte Satelliten liefern nichts", () => {
    const { z, ids } = partie(["USA", "CHN"]);
    expect(satellitenblick(lage(z), nr("CHN"))).toBeGreaterThan(0.5);
    tu(z, ids[0], { typ: "satellit.stoeren", gegen: nr("CHN") });
    expect(satellitenblick(lage(z), nr("CHN"))).toBe(0);
    expect(() => tu(z, ids[0], { typ: "satellit.stoeren", gegen: R })).toThrow("erst wieder");
    lauf(z, spiel.satelliten.stoerenStunden + 1);
    expect(satellitenblick(lage(z), nr("CHN"))).toBeGreaterThan(0.5);
  });
  it("Ein Abschuss trifft alle und kostet Handelspartner", () => {
    const { z, ids } = partie(["RUS"]);
    expect(() => tu(z, ids[0], { typ: "satellit.abschiessen", gegen: nr("USA") })).toThrow("nicht im Krieg");
    z.kriege.push({ id: 99999, seit: 0, angreifer: R, verteidiger: nr("USA"), a: [R], b: [nr("USA")], bewegung: 0 });
    const vorher = z.sanktionen.length;
    tu(z, ids[0], { typ: "satellit.abschiessen", gegen: nr("USA") });
    expect(st(z, nr("USA")).satelliten).toBeLessThan(80);
    expect(st(z, nr("CHN")).satelliten).toBeLessThan(100);
    expect(z.sanktionen.length).toBeGreaterThan(vorher + 20);
  });
});

describe("Atomwaffen", () => {
  it("Ein Einsatz ohne alle Stufen davor scheitert", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const r = ids[0] as string;
    const schuss = { typ: "atom.einsetzen", an: U, ziel: stadt(z, U), bestaetigt: true } as const;
    expect(() => tu(z, r, schuss)).toThrow("letzte Warnung");
    tu(z, r, { typ: "leiter.hoch", an: U, bedingung: 0 });
    expect(() => tu(z, r, { typ: "leiter.hoch", an: U, bedingung: 0 })).toThrow("nächste Stufe");
    expect(() => tu(z, r, schuss)).toThrow("letzte Warnung");
    z.stunde += 48;
    tu(z, r, { typ: "leiter.hoch", an: U, bedingung: 0 });
    z.stunde += 72;
    tu(z, r, { typ: "leiter.hoch", an: U, bedingung: 0 });
    expect(() => tu(z, r, schuss)).toThrow("Frist");
    expect(st(z, R).sprengkoepfe).toBe(4400);
    expect(() => tu(z, ids[1], { typ: "leiter.hoch", an: R, bedingung: 0 })).toThrow("keine Atomwaffen");
  });
  it("Drohungen lassen sich zurücknehmen und sind für alle sichtbar", () => {
    const { z, ids } = partie(["RUS", "BRA"]);
    drohe(z, ids[0] as string, U);
    expect(sim.viewFor(z, ids[1] as string).welt.drohungen).toMatchObject([{ von: R, an: U, stufe: 3 }]);
    for (let i = 0; i < 3; i++) tu(z, ids[0], { typ: "leiter.zurueck", an: U });
    expect(z.drohungen).toEqual([]);
  });
  it("Ein einzelner Schlag beendet die Partie nicht, macht den Angreifer aber einsam", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const ziel = stadt(z, U);
    drohe(z, ids[0] as string, U);
    const bev = lage(z).zaehlung().bev[U] as number;
    const halt = st(z, R).rueckhalt;
    tu(z, ids[0], { typ: "atom.einsetzen", an: U, ziel, bestaetigt: true });
    expect(lage(z).zaehlung().bev[U]).toBeLessThan(bev);
    expect(st(z, R).rueckhalt).toBeLessThan(halt - 30);
    expect(z.buende.some((b) => b.mitglieder.includes(R))).toBe(false);
    expect(z.sanktionen.filter((x) => x[1] === R && x[2] === 2).length).toBeGreaterThan(180);
    expect(z.vergeltung).toEqual([]);
    expect(z.ausgang).toBe("");
    lauf(z, 72);
    expect(z.stunde).toBeLessThan(z.ende);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("Der Gegenschlag überlebt den Erstschlag und beendet die Partie ohne Sieger", () => {
    const { z, ids } = partie(["IND", "PAK"]);
    const [i, p] = [nr("IND"), nr("PAK")];
    z.kriege.push({ id: 99999, seit: 0, angreifer: i, verteidiger: p, a: [i], b: [p], bewegung: 0 });
    st(z, p).sprengkoepfe = 1;
    drohe(z, ids[0] as string, p);
    tu(z, ids[0], { typ: "atom.einsetzen", an: p, ziel: stadt(z, p), bestaetigt: true });
    expect(st(z, p).sprengkoepfe).toBe(1);
    expect(sim.viewFor(z, ids[1] as string).vergeltung).toMatchObject([{ an: i }]);
    expect(sim.viewFor(z, ids[0] as string).vergeltung).toEqual([]);
    tu(z, ids[1], { typ: "atom.gegenschlag", an: i, bestaetigt: true });
    expect(z.ausgang).toBe("atomkrieg");
    expect(z.stunde).toBe(z.ende);
    expect(sim.viewFor(z, ids[0] as string).wertung.every((x) => x.punkte === 0)).toBe(true);
    const h = z.stunde;
    lauf(z, 5);
    expect(z.stunde).toBe(h);
  });
  it("Unter dem Schirm einer Atommacht: Der Verbündete antwortet, für Menschen aber nie von selbst", () => {
    for (const mensch of [false, true]) {
      const { z, ids } = partie(mensch ? ["RUS", "USA", "GBR", "FRA"] : ["RUS"]);
      const pol = nr("POL");
      z.kriege.push({ id: 99999, seit: 0, angreifer: R, verteidiger: pol, a: [R], b: [pol], bewegung: 0 });
      drohe(z, ids[0] as string, pol);
      if (mensch) tu(z, ids[1], { typ: "vertretung", an: true });
      tu(z, ids[0], { typ: "atom.einsetzen", an: pol, ziel: stadt(z, pol), bestaetigt: true });
      expect(z.vergeltung.map((x) => x.von).sort()).toEqual([nr("USA"), nr("GBR"), nr("FRA")].sort());
      z.stunde += spiel.abschreckung.bedenkStunden + 1;
      eskalationsstunde(lage(z));
      eskalationsstunde(lage(z));
      eskalationsstunde(lage(z));
      expect(z.ausgang).toBe(mensch ? "" : "atomkrieg");
    }
  });
  it("Eine Partie ohne Atomwaffen lehnt alles dazu ab", () => {
    const z = sim.neueWelt({ seed: 3, atom: false });
    const id = sim.applySystem(z, { typ: "beitreten", name: "Ohne" }) as string;
    tu(z, id, { typ: "staat", staat: "RUS" });
    expect(() => tu(z, id, { typ: "leiter.hoch", an: U, bedingung: 0 })).toThrow("keine Atomwaffen");
    expect(() => tu(z, id, { typ: "atom.einsetzen", an: U, ziel: haupt("UKR"), bestaetigt: true })).toThrow("keine Atomwaffen");
    expect(() => tu(z, id, { typ: "atom.gegenschlag", an: U, bestaetigt: true })).toThrow();
    expect(sim.viewFor(z, id).dienste?.sprengkoepfe).toBe(0);
  });
  it("Fremde Bestände gehen nie über die Leitung", () => {
    const { z, ids } = partie(["RUS", "USA"]);
    const vorher = JSON.stringify(sim.viewFor(z, ids[1] as string));
    st(z, R).sprengkoepfe = 17;
    expect(JSON.stringify(sim.viewFor(z, ids[1] as string))).toBe(vorher);
    expect(sim.viewFor(z, ids[0] as string).dienste?.sprengkoepfe).toBe(17);
  });
});

describe("Atomwaffen der KI", () => {
  /** Die Ukraine rückt weit nach Russland vor, dort führt niemand */
  const untergang = (seed: number, rest: number, mitHaupt: boolean) => {
    const z = sim.neueWelt({ seed });
    verliereLand(z, R, U, rest, mitHaupt);
    return z;
  };
  it("Die Stufe folgt der Lage und steigt höchstens einmal am Tag", () => {
    expect(sollstufe(lage(sim.neueWelt({ seed: 1 })), R)).toBe(0);
    expect(sollstufe(lage(untergang(1, 0.8, false)), R)).toBeGreaterThanOrEqual(1);
    expect(sollstufe(lage(untergang(1, 0.5, false)), R)).toBe(3);
    expect(sollstufe(lage(untergang(1, 0.5, true)), R)).toBe(4);
  });
  it("Entscheidet bei jedem Startwert gleich und ohne Zufall des Spielstands", () => {
    const wege = [1, 2, 3, 4, 5].map((seed) => {
      const z = untergang(seed, 0.5, true);
      const vorher = z.zufall;
      const weg: number[] = [];
      for (let tag = 0; tag < 14; tag++) {
        leiterstab(lage(z), R);
        weg.push(z.drohungen.find((x) => x.von === R)?.stufe ?? 0);
        z.stunde += 24;
      }
      expect(z.zufall).toBe(vorher);
      expect(z.atomschlaege).toHaveLength(1);
      return weg.join("");
    });
    expect(new Set(wege).size).toBe(1);
    // 48 Stunden Warnung, 72 Stunden Bereitschaft, 96 Stunden letzte Warnung, erst dann der Einsatz
    expect(wege[0]).toBe("11222333344444");
  });
  it("Geht der Gegner zurück, sinkt die Leiter Stufe für Stufe", () => {
    const z = untergang(1, 0.5, true);
    const besitz = z.besitz.slice();
    for (let tag = 0; tag < 6; tag++) {
      leiterstab(lage(z), R);
      z.stunde += 24;
    }
    expect(z.drohungen[0]?.stufe).toBe(3);
    for (let i = 0; i < besitz.length; i++) if (z.besitz[i] === U && z.recht[i] === R) z.besitz[i] = R;
    const weg: number[] = [];
    for (let tag = 0; tag < 3; tag++) {
      leiterstab(lage(z), R);
      weg.push(z.drohungen[0]?.stufe ?? 0);
      z.stunde += 24;
    }
    expect(weg).toEqual([2, 1, 0]);
    expect(z.atomschlaege).toEqual([]);
  });
  it("Führt ein Mensch den Staat, droht und schlägt die Vertretung nicht", () => {
    const { z, ids } = partie(["RUS"]);
    tu(z, ids[0], { typ: "vertretung", an: true });
    verliereLand(z, R, U, 0.5, true);
    for (let tag = 0; tag < 14; tag++) {
      leiterstab(lage(z), R);
      z.stunde += 24;
    }
    expect(z.drohungen).toEqual([]);
    expect(z.atomschlaege).toEqual([]);
  });
  it("Angreifer der KI halten nach einer letzten Warnung an und suchen Frieden", () => {
    const { z, ids } = partie(["RUS"]);
    verliereLand(z, R, U, 0.9, false);
    drohe(z, ids[0] as string, U);
    lauf(z, 48);
    expect(z.armeen.filter((a) => a.staat === U && a.los)).toEqual([]);
    expect(z.angebote.some((x) => x.art === "waffenruhe" && x.von === U && x.an === R) || !z.kriege.some((w) => w.b.includes(U))).toBe(
      true,
    );
  });
  it("Leeren Drohungen glaubt die KI nicht", () => {
    const { z, ids } = partie(["RUS"]);
    drohe(z, ids[0] as string, U);
    expect(gewarnt(lage(z), U)).toBe(-1);
    verliereLand(z, R, U, 0.9, false);
    expect(gewarnt(lage(z), U)).toBe(R);
  });
  it("Prüft alles, bevor sich etwas ändert", () => {
    const z = sim.neueWelt({ seed: 1 });
    const vorher = sim.packe(z);
    expect(() => hoch(lage(z), nr("BRA"), U, 0)).toThrow();
    expect(() => schlage(lage(z), R, U, stadt(z, U))).toThrow();
    expect(sim.packe(z)).toBe(vorher);
  });
});

describe("Migration", () => {
  it("Spielstände von vor der Eskalation laufen weiter, ohne Atomwaffen", () => {
    const { z } = partie(["RUS", "UKR"]);
    lauf(z, 30);
    const o = JSON.parse(sim.packe(z));
    ohneEskalation(o);
    const neu = sim.entpacke(JSON.stringify(o));
    expect(neu.version).toBe(SCHEMA);
    expect(neu.atom).toBe(false);
    expect([...neu.besitz]).toEqual([...z.besitz]);
    lauf(neu, 30);
    expect(ausgeglichen(neu)).toBe(true);
  });
  it("Gleicher Startwert ergibt denselben Zustand, auch nach dem Laden", () => {
    const s = erstelleSim(spiel, karte, HEERE);
    const a = s.neueWelt({ seed: 5 });
    lauf(a, 48, s);
    const b = kopie(a);
    lauf(a, 48, s);
    lauf(b, 48);
    expect(sim.packe(b)).toBe(s.packe(a));
  });
});
