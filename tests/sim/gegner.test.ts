/** Die KI deutet Vorbereitungen, zieht Feuer zusammen und plant in Phasen, und zwar nur mit dem, was sie sehen kann. */
import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { type Aktion, erstelleSim, SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { alarmiere, bedroht, deute, V_AUFMARSCH, V_FEUER, V_PLAN } from "../../src/sim/kilage.ts";
import { lenkeFeuer } from "../../src/sim/kifeuer.ts";
import { fuehreEigene } from "../../src/sim/kiplan.ts";
import { gewarnt } from "../../src/sim/abschreckung.ts";
import { Lage } from "../../src/sim/lage.ts";
import { FESSELN, GES } from "../../src/sim/zustand.ts";
import { armeen, ausgeglichen, HEERE, haupt, heer, karte, nr, ohneAlarme, partie, R, U } from "./hilfe.ts";

const { ki } = spiel;
const mit = (werte: Partial<typeof ki>) => erstelleSim({ ...spiel, ki: { ...ki, ...werte } }, karte, HEERE);
/** Deuten und Planen sind ab Werk aus, weil sie gemessen nichts bringen. Wer sie einschaltet, bekommt geprüfte Regeln. */
const sim = mit({ deutet: true });
const tu = (z: Zustand, id: string | undefined, a: Aktion) => sim.applyAction(z, id as string, a);
const lauf = (z: Zustand, stunden: number, s = sim) => {
  for (let t = 0; t < stunden; t++) s.tick(z);
};
const st = (z: Zustand) => z.staaten[U] as Zustand["staaten"][number];
/** Russland führt ein Mensch, die Ukraine die KI. Ihre Reserve steht, die gewohnte Stärke ist gemerkt. */
function lage(stunden = 48) {
  const { z, ids } = partie(["RUS"]);
  lauf(z, stunden);
  const l = new Lage(sim.rahmen, z);
  const front = l.front(U, -1).filter((i) => z.besitz[i] === U);
  const an = armeen(z, "UKR").filter((a) => a.auftrag === "front");
  const reserve = armeen(z, "UKR").find((a) => a.auftrag === "eingreif") as Zustand["armeen"][number];
  return { z, r: ids[0] as string, l, front, an, reserve };
}
const km = (a: number, b: number) => sim.rahmen.netz.km(a, b);

describe("Aufmarsch", () => {
  /** Verdreifacht, was vor dieser Armee gemeldet ist */
  const waechst = (s: ReturnType<typeof lage>, a: Zustand["armeen"][number]) => {
    for (const [i, x] of Object.entries(st(s.z).sichtungen)) if (km(Number(i), a.anker) < 150) x[3] = x[3] * 3 + 9000;
  };
  it("wächst die gemeldete Stärke vor einer Armee, rechnet sie dort mit einem Angriff", () => {
    const s = lage();
    st(s.z).alarme = [];
    deute(s.l, U, s.front, s.an);
    expect(st(s.z).alarme).toEqual([]);
    const a = s.an.reduce((p, q) => (km(q.anker, s.reserve.anker) > km(p.anker, s.reserve.anker) ? q : p));
    waechst(s, a);
    deute(s.l, U, s.front, s.an);
    const [alarm] = st(s.z).alarme;
    expect(alarm?.[2]).toBe(V_AUFMARSCH);
    expect(km(alarm?.[0] as number, a.anker)).toBeLessThan(spiel.armee.kmVonFrontAnker + 150);
    // Die Reserve steht am nächsten Tag dahinter
    lauf(s.z, 25);
    expect(st(s.z).alarme.some((x) => km(x[0], s.reserve.anker) < ki.alarmKm)).toBe(true);
  });
  it("was die Aufklärung nicht meldet, löst nichts aus, auch wenn es wirklich da ist", () => {
    const s = lage();
    st(s.z).alarme = [];
    deute(s.l, U, s.front, s.an);
    for (const b of heer(s.z, "RUS")) b.menschen *= 3;
    deute(s.l, U, s.front, s.an);
    expect(st(s.z).alarme).toEqual([]);
  });
  it("wächst der Gegner überall gleich, verrät das keinen Ort", () => {
    const s = lage();
    st(s.z).alarme = [];
    deute(s.l, U, s.front, s.an);
    for (const x of Object.values(st(s.z).sichtungen)) x[3] *= 3;
    deute(s.l, U, s.front, s.an);
    expect(st(s.z).alarme).toEqual([]);
  });
  it("ein Scheinaufmarsch bindet sie, bis sie sich daran gewöhnt hat", () => {
    const s = lage();
    st(s.z).alarme = [];
    deute(s.l, U, s.front, s.an);
    waechst(s, s.an[0] as Zustand["armeen"][number]);
    let tage = 0;
    for (; tage < 100; tage++) {
      deute(s.l, U, s.front, s.an);
      s.z.stunde += 24;
      if (!st(s.z).alarme.length) break;
    }
    expect(tage).toBeGreaterThan(ki.alarmTage);
    expect(tage).toBeLessThan(60);
  });
});

describe("Feuer und verratene Pläne", () => {
  it("schweres Artilleriefeuer holt die Reserve in derselben Stunde", () => {
    const s = lage();
    const ziel = [...s.z.besitz.keys()]
      .filter((i) => s.z.besitz[i] === U && s.front.includes(i))
      .reduce((p, q) => (km(q, s.reserve.anker) > km(p, s.reserve.anker) ? q : p));
    const wer = armeen(s.z, "RUS").filter((a) => a.auftrag === "front");
    let kann = false;
    for (const i of [ziel, ...s.front.toSorted((a, b) => km(a, ziel) - km(b, ziel))]) {
      try {
        tu(s.z, s.r, { typ: "armee.feuer", armeen: wer.map((a) => a.id), ziel: i, stunden: 24 });
        expect(st(s.z).alarme.some((x) => x[0] === i && x[2] === V_FEUER)).toBe(true);
        expect(s.reserve.anker).toBe(i);
        kann = true;
        break;
      } catch (e) {
        if (!String(e).includes("Artillerie")) throw e;
      }
    }
    expect(kann).toBe(true);
  });
  it("ein starkes Netz verrät den Plan, ein schwaches nicht", () => {
    for (const [staerke, sieht] of [
      [90, true],
      [50, false],
    ] as const) {
      const s = lage();
      const netz = s.z.netze.find((x) => x.staat === U && x.in === R);
      if (netz) netz.staerke = staerke;
      else s.z.netze.push({ id: ++s.z.zaehler, staat: U, in: R, staerke, seit: 0, bereit: 0 });
      const a = armeen(s.z, "RUS").find((x) => x.auftrag === "front") as Zustand["armeen"][number];
      const ziel = s.front.reduce((p, q) => (km(q, a.anker) < km(p, a.anker) ? q : p));
      tu(s.z, s.r, { typ: "plan.setzen", armeen: [a.id], ziele: [ziel] });
      st(s.z).alarme = [];
      deute(s.l, U, s.front, s.an);
      expect(st(s.z).alarme.some((x) => x[2] === V_PLAN)).toBe(sieht);
    }
  });
  it("sichere Zeichen gehen vor, und wer ihn selbst führt, bekommt keinen Alarm", () => {
    const s = lage();
    const [a, b] = [s.front[0] as number, s.front.reduce((p, q) => (km(q, s.front[0] as number) > km(p, s.front[0] as number) ? q : p))];
    st(s.z).alarme = [];
    alarmiere(s.l, U, a, V_AUFMARSCH);
    alarmiere(s.l, U, b, V_FEUER);
    alarmiere(s.l, R, a, V_FEUER);
    expect(s.z.staaten[R]?.alarme).toEqual([]);
    const gleich = s.an.map((x) => ({ ...x }));
    expect([a, b]).toContain(bedroht(s.l, U, s.front, gleich, a));
  });
});

it("abgeschaltet merkt sie sich nichts, und alte Spielstände laufen weiter", () => {
  const aus = erstelleSim({ ...spiel, ki: { ...ki, deutet: false } }, karte, HEERE);
  const z = aus.neueWelt({ seed: 7 });
  lauf(z, 72, aus);
  expect(z.staaten.every((s) => !s.alarme.length && !Object.keys(s.ruhe).length)).toBe(true);
  const { z: y } = partie(["RUS"]);
  lauf(y, 48);
  const alt = JSON.parse(sim.packe(y)) as Record<string, unknown>;
  ohneAlarme(alt);
  const neu = sim.entpacke(JSON.stringify(alt));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.staaten.every((s) => s.alarme.length === 0)).toBe(true);
  lauf(neu, 48);
  expect(ausgeglichen(neu)).toBe(true);
});

describe("Feuer zusammenziehen", () => {
  /** Ein Gefecht, das für die Ukraine bei diesem Stand steht */
  function kippelt(stand: number, an = true) {
    const s = mit({ ziehtFeuerZusammen: an });
    const { z } = partie(["RUS"]);
    lauf(z, 24);
    const l = new Lage(s.rahmen, z);
    const wer = armeen(z, "UKR").filter((a) => a.auftrag === "front");
    const vorn = l.front(U, -1).filter((i) => z.besitz[i] === U);
    const jeStunde = (i: number) =>
      Math.max(...wer.map((a) => heer(z, "UKR").reduce((n, b) => n + (b.armee === a.id && b.ort === i ? b.mat[GES] : 0), 0)));
    const zelle = vorn.reduce((p, q) => (jeStunde(q) > jeStunde(p) ? q : p));
    z.gefechte = [
      { zelle: zelle, seit: z.stunde, zuletzt: z.stunde, stand: 1 - stand / 100, a: [R], d: [U] } as Zustand["gefechte"][number],
    ];
    for (const b of heer(z, "UKR")) b.kampf = -99;
    lenkeFeuer(new Lage(s.rahmen, z), U);
    return { z, zelle, schiessen: armeen(z, "UKR").filter((a) => a.feuerziel >= 0) };
  }
  it("nur wo es auf der Kippe steht, und eine Armee je Gefecht", () => {
    const s = kippelt(50);
    expect(s.schiessen.map((a) => a.feuerziel)).toEqual([s.zelle]);
    expect(s.schiessen[0]?.feuerende).toBe(s.z.stunde + ki.feuerStunden);
    expect(kippelt(85).schiessen).toEqual([]);
    expect(kippelt(15).schiessen).toEqual([]);
    expect(kippelt(50, false).schiessen).toEqual([]);
  });
});

it("mit Verlustgrenze macht ihr Angriff Pause, ohne nicht", () => {
  const pausen = (grenze: number) => {
    const s = mit({ verlustgrenze: grenze });
    const { z } = partie(["RUS"]);
    tu(z, Object.keys(z.spieler)[0], { typ: "staat", staat: "USA" });
    let n = 0;
    for (let t = 0; t < 40 * 24; t++) {
      s.tick(z);
      n += z.armeen.filter((a) => a.pause).length;
    }
    expect(ausgeglichen(z)).toBe(true);
    return n;
  };
  expect(pausen(0)).toBe(0);
  expect(pausen(1)).toBeGreaterThan(0);
});

describe("Operationen in Phasen", () => {
  const s = mit({ plantOperationen: true, operationAb: 0.2, friedenswille: 0 });
  const iran = nr("IRN");
  /** Iran gegen Irak, beide führt die KI. Zurück am Tag, an dem die erste Operation entsteht. */
  const stand = (() => {
    const z = s.neueWelt({ seed: 3 });
    const id = s.applySystem(z, { typ: "beitreten", name: "Test" }) as string;
    s.applyAction(z, id, { typ: "staat", staat: "IRN" });
    s.applyAction(z, id, { typ: "krieg.erklaeren", an: nr("IRQ") });
    s.applyAction(z, id, { typ: "staat", staat: "NZL" });
    for (let t = 0; t < 60 * 24 && !z.operationen.some((o) => o.staat === iran); t++) s.tick(z);
    return s.packe(z);
  })();
  const op = (z: Zustand) => z.operationen.find((o) => o.staat === iran);
  const dabei = (z: Zustand, o = op(z)) => o?.phasen.flatMap((p) => p.armeen.map((id) => z.armeen.find((a) => a.id === id))) ?? [];

  it("sie bindet mit den Nachbarn, stößt mit dem Schwerpunkt vor und startet erst vorbereitet", () => {
    const z = s.entpacke(stand);
    const o = op(z);
    if (!o) throw new Error("keine Operation");
    expect(o.seit).toBe(-1);
    expect(o.phasen.length).toBeGreaterThan(1);
    const haupt = dabei(z).find((a) => a && a.art !== FESSELN);
    expect(haupt?.ziel).toBeGreaterThanOrEqual(0);
    expect(dabei(z).every((a) => a?.staat === iran && !a.los)).toBe(true);
    for (let t = 0; t < 40 * 24 && op(z)?.seit === -1; t++) {
      expect(dabei(z).some((a) => a?.los)).toBe(false);
      s.tick(z);
    }
    const seit = op(z)?.seit ?? -1;
    expect(seit).toBeGreaterThan(0);
    expect(dabei(z).find((a) => a?.id === haupt?.id)?.plan).toBeGreaterThanOrEqual(ki.operationVorbereitung);
    for (let t = 0; t < 10 * 24 && !dabei(z).some((a) => a?.los); t++) s.tick(z);
    expect(dabei(z).some((a) => a?.los)).toBe(true);
    // Irgendwann ist Schluss, dann ist niemand mehr gebunden
    for (let t = 0; t < 80 * 24 && op(z)?.id === o.id; t++) s.tick(z);
    expect(op(z)?.id).not.toBe(o.id);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("nach einer letzten Warnung bricht sie ab", () => {
    const z = s.entpacke(stand);
    const usa = nr("USA");
    z.kriege.find((w) => w.a.includes(iran))?.b.push(usa);
    z.drohungen.push({ von: usa, an: iran, stufe: 3, bedingung: 0, seit: z.stunde, ab: z.stunde + 480 });
    z.besitz[haupt("USA")] = iran;
    const l = new Lage(s.rahmen, z);
    if (gewarnt(l, iran) < 0) throw new Error("die Warnung gilt nicht");
    const wer = dabei(z).map((a) => a?.id);
    fuehreEigene(l, iran);
    expect(op(z)).toBeUndefined();
    expect(z.armeen.filter((a) => wer.includes(a.id) && (a.los || a.ziel >= 0))).toEqual([]);
  });
  it("wer den Staat übernimmt, plant selbst", () => {
    const z = s.entpacke(stand);
    z.operationen = [];
    const id = Object.keys(z.spieler)[0] as string;
    s.applyAction(z, id, { typ: "staat", staat: "IRN" });
    s.applyAction(z, id, { typ: "vertretung", an: true });
    for (let t = 0; t < 20 * 24; t++) s.tick(z);
    expect(op(z)).toBeUndefined();
  });
});
