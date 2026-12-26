import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { AUSGEFALLEN, E_LUFT, E_SCHLAG, E_SEE, type Einsatz, LAEUFT, P_STUNDEN, VORBEI, WARTET } from "../../src/shared/operationen.ts";
import type { Aktion, Zustand } from "../../src/sim/index.ts";
import { SCHEMA } from "../../src/sim/index.ts";
import { vorgemerkt } from "../../src/sim/einsatzbuch.ts";
import { Lage } from "../../src/sim/lage.ts";
import { reicht } from "../../src/sim/luft.ts";
import { fahrt, istTauchflotte } from "../../src/sim/see.ts";
import {
  BEREIT,
  BLOCKADE,
  DECKUNG,
  FESSELN,
  HERRSCHAFT,
  JET,
  LANDUNG,
  SCHUTZ,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  Z_DEPOT,
} from "../../src/sim/zustand.ts";
import { ausgeglichen, front, haupt, karte, kopie, lauf, nr, ohneEinsaetze, partie, R, sim, tu, U } from "./hilfe.ts";

const kiew = haupt("UKR");
const lage = (z: Zustand) => new Lage(sim.rahmen, z);
type Plan = Partial<Extract<Aktion, { typ: "operation.einsatz" }>> & { art: number; auftrag: number };

/** Zwei russische Armeen in zwei Phasen, die zweite beginnt einen Tag nach der ersten. Der Stab führt Luft und See. */
function zwei() {
  const f = front();
  const { z, r, id } = f;
  tu(z, r, { typ: "angriff.stopp", armeen: id });
  tu(z, r, { typ: "plan.setzen", armeen: [id[0], id[1]], ziele: [kiew], haltung: 0, art: 0 });
  tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[id[0]], [id[1]]] });
  const o = z.operationen.at(-1) as Zustand["operationen"][number];
  tu(z, r, { typ: "operation.beginn", operation: o.id, phase: 1, beginn: [P_STUNDEN, 24] });
  const plane = (x: Plan) => {
    tu(z, r, {
      typ: "operation.einsatz",
      operation: o.id,
      phase: 0,
      einsatz: 0,
      nach: 0,
      wer: [],
      zone: -1,
      ziel: -1,
      folgt: 0,
      n: [0, 0, 0],
      ...x,
    });
    return o.phasen.flatMap((p) => p.einsaetze).at(-1) as Einsatz;
  };
  /** Jagdflugzeuge, die bis Kiew reichen */
  const zone = karte.zone[kiew] as number;
  const jets = z.geschwader.filter((g) => g.staat === R && g.art === JET && reicht(lage(z), g, zone)).slice(0, 3);
  const start = (nach = 0) => tu(z, r, { typ: "operation.start", operation: o.id, in: nach });
  const texte = () => (z.staaten[R]?.meldungen ?? []).map((m) => m.text).filter((t) => t.startsWith("Nordwind"));
  return { ...f, o, n: o.id, plane, zone, jets, wer: jets.map((g) => g.id), start, texte };
}

describe("Fernschläge in einer Operation", () => {
  it("schlagen genau zur geplanten Stunde ein, auch wenn die Waffen dafür vor der Phase starten", () => {
    const { z, o, plane, start } = zwei();
    const erst = plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [100, 20, 10], nach: 0 });
    const dann = plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [50, 5, 0], nach: 4, phase: 1 });
    start(48);
    const beginn = z.stunde + 48;
    lauf(z, 47);
    expect([erst.stand, erst.ab, o.phasen[0]?.ab]).toEqual([LAEUFT, beginn, -1]);
    lauf(z, 1);
    expect(o.phasen[0]?.ab).toBe(beginn);
    expect(erst.stand).toBe(VORBEI);
    expect(z.einschlaege.some((x) => x[0] === kiew && x[1] === beginn && x[3] === 130)).toBe(true);
    expect(erst.bilanz[0]).toBe(130);
    expect(erst.bilanz[1]).toBeGreaterThan(0);
    lauf(z, 28);
    expect([dann.stand, dann.ab]).toEqual([VORBEI, beginn + 28]);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("der Stab verschießt nicht, was eingeplant ist. Reicht der Vorrat nicht, fliegt der Rest, und eine Meldung sagt, was fehlte", () => {
    const { z, plane, start, texte, r } = zwei();
    const lager = z.staaten[R]?.lager as number[];
    const da = lager[15] as number;
    plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [0, 0, 30] });
    expect(vorgemerkt(lage(z), R)).toEqual([0, 0, 30]);
    // Zwei Wochen lang führt der Stab die Fernwaffen und lässt den geplanten Teil liegen
    const ab = z.staaten[R]?.bilanz as { produziert: number[] };
    lager[15] = 25;
    const vorher = ab.produziert[15] as number;
    lauf(z, 24 * 14);
    expect((ab.produziert[15] as number) - vorher).toBeGreaterThan(5);
    expect(lager[15]).toBeGreaterThanOrEqual(30);
    expect(da).toBeGreaterThan(0);
    tu(z, r, { typ: "luft.stab", was: "fern", an: false });
    lager[15] = 12;
    start();
    lauf(z, 2);
    expect(texte().some((t) => t.includes("Es fehlten 18 ballistische Raketen"))).toBe(true);
    expect(z.schlaege.some((x) => x.n[2] === 12 && x.einsatz)).toBe(true);
    expect(vorgemerkt(lage(z), R)).toEqual([0, 0, 0]);
  });

  it("fällt aus, wenn dort kein Feind mehr steht", () => {
    const { z, plane, start, texte } = zwei();
    const e = plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: haupt("POL"), n: [10, 0, 0] });
    start();
    lauf(z, 2);
    expect(e.stand).toBe(AUSGEFALLEN);
    expect(texte().some((t) => t.includes("fällt aus"))).toBe(true);
  });
});

describe("Geschwader in einer Operation", () => {
  it("übernehmen ihren Auftrag mit der Phase und gehen danach mit dem alten Auftrag zurück", () => {
    const { z, r, n, plane, zone, jets, wer, start } = zwei();
    expect(jets.length).toBe(3);
    tu(z, r, { typ: "luft.auftrag", geschwader: [wer[0] as number], auftrag: SCHUTZ, zone, ziel: -1 });
    const e = plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer, nach: 6 });
    start();
    lauf(z, 6);
    expect([e.stand, jets[0]?.auftrag, jets[0]?.hand]).toEqual([WARTET, SCHUTZ, 1]);
    lauf(z, 1);
    expect(e.stand).toBe(LAEUFT);
    for (const g of jets) expect(g).toMatchObject({ auftrag: UEBERLEGENHEIT, zone, hand: 2 });
    // Der Stab lässt sie in Ruhe
    lauf(z, 48);
    for (const g of jets) expect(g).toMatchObject({ auftrag: UEBERLEGENHEIT, zone, hand: 2 });
    tu(z, r, { typ: "operation.ende", operation: n });
    expect(e.stand).toBe(VORBEI);
    expect(jets.map((g) => g.hand)).toEqual([1, 0, 0]);
    expect(jets[0]).toMatchObject({ auftrag: SCHUTZ, zone });
    expect(e.vorher).toEqual([]);
  });

  it("Halt holt sie herunter, weiter geht es mit demselben Auftrag. Das gilt auch für eine einzelne Phase", () => {
    const { z, r, n, o, plane, zone, jets, wer, start } = zwei();
    plane({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, wer });
    const spaet = plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [10, 0, 0], nach: 60 });
    start();
    lauf(z, 2);
    const auftraege = () => jets.map((g) => [g.auftrag, g.hand]);
    expect(auftraege()).toEqual([
      [UNTERSTUETZUNG, 2],
      [UNTERSTUETZUNG, 2],
      [UNTERSTUETZUNG, 2],
    ]);
    tu(z, r, { typ: "operation.halt", operation: n });
    lauf(z, 30);
    expect(auftraege()[0]).toEqual([BEREIT, 2]);
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 1);
    expect(auftraege()[0]).toEqual([UNTERSTUETZUNG, 2]);
    tu(z, r, { typ: "operation.phase", operation: n, phase: 0, los: false });
    lauf(z, 80);
    expect(auftraege()[0]).toEqual([BEREIT, 2]);
    expect(spaet.stand).toBe(WARTET);
    tu(z, r, { typ: "operation.phase", operation: n, phase: 0, los: true });
    expect([spaet.nach, o.phasen[0]?.halt]).toEqual([140, -1]);
    lauf(z, 1);
    expect(auftraege()[0]).toEqual([UNTERSTUETZUNG, 2]);
  });

  it("ein Befehl von Hand geht vor, eine Freigabe auch", () => {
    const { z, r, plane, zone, jets, wer, start } = zwei();
    const e = plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer });
    start();
    lauf(z, 1);
    tu(z, r, { typ: "luft.auftrag", geschwader: [wer[0] as number], auftrag: SCHUTZ, zone, ziel: -1 });
    tu(z, r, { typ: "luft.freigeben", geschwader: [wer[1] as number] });
    lauf(z, 1);
    expect(e.wer).toEqual([wer[2]]);
    expect(jets[0]).toMatchObject({ auftrag: SCHUTZ, hand: 1 });
    expect(jets[1]?.hand).toBe(0);
    tu(z, r, { typ: "luft.freigeben", geschwader: [wer[2] as number] });
    lauf(z, 1);
    expect(e.stand).toBe(VORBEI);
  });

  it("verlieren sie ihren Flugplatz, fliegen sie nach der Verlegung weiter", () => {
    const { z, plane, zone, jets, wer, start } = zwei();
    const e = plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer });
    start();
    lauf(z, 1);
    const g = jets[0] as (typeof jets)[number];
    z.besitz[g.ort] = U;
    lauf(z, spiel.luft.alleStunden);
    expect(g.ort).not.toBe(-1);
    expect(z.besitz[g.ort]).toBe(R);
    expect(e.wer).toContain(g.id);
    expect(g.hand).toBe(2);
    lauf(z, 1);
    expect(g.auftrag).toBe(reicht(lage(z), g, zone) ? UEBERLEGENHEIT : BEREIT);
  });

  it("die Unterstützung zieht mit ihrer Armee in die nächste Luftzone", () => {
    const { z, id, plane, zone, jets, wer, start } = zwei();
    const e = plane({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone: -1, wer, folgt: id[0] });
    const vorher = e.zone;
    expect(vorher).toBeGreaterThanOrEqual(0);
    start();
    lauf(z, 1);
    expect(jets[0]?.zone).toBe(vorher);
    const neu = vorher === zone ? (karte.zone[haupt("RUS")] as number) : zone;
    const ort = karte.zonen[neu]?.mitte as number;
    for (const b of z.brigaden) if (b.armee === id[0]) Object.assign(b, { ort, weg: [], hand: 1 });
    lauf(z, spiel.luft.alleStunden);
    expect(e.zone).toBe(neu);
    // Wer schon zu Beginn nicht hinreichte, kam gar nicht erst mit
    const da = jets.filter((g) => e.wer.includes(g.id) && reicht(lage(z), g, neu));
    expect(da.length).toBeGreaterThan(0);
    for (const g of da) expect(g).toMatchObject({ auftrag: UNTERSTUETZUNG, zone: neu });
  });

  it("wechseln von Phase zu Phase und stehen nur in einer Operation", () => {
    const { z, r, n, id, plane, zone, jets, wer, start } = zwei();
    const erst = plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer });
    const dann = plane({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, wer: wer.slice(0, 2), phase: 1 });
    tu(z, r, { typ: "operation.neu", name: "Ostwind", phasen: [[id[2]]] });
    const zweite = z.operationen.at(-1) as Zustand["operationen"][number];
    start();
    lauf(z, 26);
    expect([erst.wer, dann.stand]).toEqual([[wer[2]], LAEUFT]);
    expect(jets.map((g) => g.auftrag)).toEqual([UNTERSTUETZUNG, UNTERSTUETZUNG, UEBERLEGENHEIT]);
    const klau = {
      typ: "operation.einsatz",
      operation: zweite.id,
      phase: 0,
      einsatz: 0,
      art: E_LUFT,
      nach: 0,
      wer,
      auftrag: SCHUTZ,
      zone,
      ziel: -1,
      folgt: 0,
      n: [0, 0, 0],
    } as const;
    expect(() => tu(z, r, { ...klau, wer: [...wer], n: [0, 0, 0] })).toThrow("Nordwind");
    tu(z, r, { typ: "operation.ende", operation: n });
    expect(jets.map((g) => g.hand)).toEqual([0, 0, 0]);
  });
});

describe("Flotten in einer Operation", () => {
  const flotte = (z: Zustand, s: number) => {
    const l = lage(z);
    for (const f of z.flotten) {
      if (f.staat !== s || istTauchflotte(f)) continue;
      const von = f.zone >= 0 ? f.zone : (karte.seezone[f.hafen] as number);
      for (const [zone] of sim.rahmen.see.wege[von] ?? []) if (fahrt(l, f, zone)) return { f, zone };
    }
    throw new Error("keine Flotte");
  };
  it("laufen mit der Phase aus und danach zurück", () => {
    const { z, r, n, plane, start } = zwei();
    tu(z, r, { typ: "see.stab", an: false });
    const { f, zone } = flotte(z, R);
    const alt = { auftrag: f.auftrag, ziel: f.ziel };
    const e = plane({ art: E_SEE, auftrag: HERRSCHAFT, zone, wer: [f.id] });
    start();
    lauf(z, 1);
    expect(f).toMatchObject({ auftrag: HERRSCHAFT, ziel: zone, hand: 2 });
    tu(z, r, { typ: "operation.halt", operation: n });
    lauf(z, 1);
    expect(f.auftrag).toBe(HERRSCHAFT);
    tu(z, r, { typ: "operation.ende", operation: n });
    expect(e.stand).toBe(VORBEI);
    expect(f).toMatchObject({ ...alt, hand: 0 });
  });
  it("fällt aus, wenn eine Meerenge gesperrt ist", () => {
    const { z, plane, start, texte } = zwei();
    const schwarz = z.flotten.find(
      (f) => f.staat === R && karte.seezonen[f.zone >= 0 ? f.zone : (karte.seezone[f.hafen] as number)]?.name.includes("Schwarzes"),
    ) as Zustand["flotten"][number];
    const usa = karte.seezone[haupt("USA")] as number;
    const weit = usa === 255 ? (karte.seezone[sim.rahmen.see.haefen.find((h) => z.besitz[h] === nr("USA")) as number] as number) : usa;
    const e = plane({ art: E_SEE, auftrag: BLOCKADE, zone: weit, wer: [schwarz.id] });
    start();
    lauf(z, 1);
    expect(e.stand).toBe(AUSGEFALLEN);
    expect(schwarz.hand).toBe(0);
    expect(texte().some((t) => t.includes("Keine Flotte kommt dorthin"))).toBe(true);
  });
  it("eine Landung wartet auf Wunsch, bis die Seezone beherrscht ist", () => {
    const { z, ids } = partie(["JPN", "NZL"]);
    const [j] = ids as [string, string];
    const [J, N] = [nr("JPN"), nr("NZL")];
    z.kriege.push({ ...(z.kriege[0] as Zustand["kriege"][number]), id: ++z.zaehler, a: [J], b: [N] });
    const a = z.armeen.find((x) => x.staat === J) as Zustand["armeen"][number];
    const strand = sim.rahmen.see.kueste.find((i) => z.besitz[i] === N) as number;
    for (const f of z.flotten) if (f.staat === J) f.schiffe[4] += 8;
    tu(z, j, { typ: "plan.setzen", armeen: [a.id], art: LANDUNG, ziele: [strand], erstSee: true });
    for (const b of z.brigaden) if (b.armee === a.id) Object.assign(b, { ort: a.anker, orga: 1, vorrat: 1, weg: [] });
    tu(z, j, { typ: "angriff.start", armeen: [a.id], in: 0 });
    const zone = karte.seezone[strand] as number;
    const aufSee = (x: Zustand) => x.brigaden.some((b) => b.armee === a.id && b.lage === 2);
    const frei = kopie(z);
    (frei.armeen.find((x) => x.id === a.id) as typeof a).erstSee = false;
    const herr = kopie(z);
    for (let t = 0; t < 24; t++) {
      for (const x of [z, frei, herr]) x.see = { ...x.see, [zone]: [[J, x === herr ? 60 : 0, 0]] };
      lauf(z, 1);
      lauf(frei, 1);
      lauf(herr, 1);
    }
    expect([aufSee(z), aufSee(frei), aufSee(herr)]).toEqual([false, true, true]);
  });
});

describe("Einsätze im Ganzen", () => {
  it("prüft, was nicht geht, und ändert dann nichts", () => {
    const { z, r, plane, zone, wer, id, o } = zwei();
    const vorher = JSON.stringify(o);
    expect(() => plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: haupt("RUS"), n: [1, 0, 0] })).toThrow("eigenes Land");
    expect(() => plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [0, 0, 0] })).toThrow("mindestens eine Waffe");
    expect(() => plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: -1, n: [1, 0, 0] })).toThrow("Ort");
    expect(() => plane({ art: E_LUFT, auftrag: BEREIT, zone, wer })).toThrow("Auftrag");
    expect(() => plane({ art: E_LUFT, auftrag: SCHUTZ, zone, wer: [] })).toThrow("Geschwader");
    expect(() => plane({ art: E_LUFT, auftrag: SCHUTZ, zone, wer, folgt: id[0] })).toThrow("Luftunterstützung");
    expect(() => plane({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, wer, folgt: id[2] })).toThrow("gehört nicht");
    expect(() => plane({ art: E_SEE, auftrag: DECKUNG, zone: 0, wer })).toThrow("Flotte");
    expect(() => plane({ art: E_LUFT, auftrag: SCHUTZ, zone, wer, phase: 2 })).toThrow("Phase");
    expect(JSON.stringify(o)).toBe(vorher);
    for (let i = 0; i < spiel.grenzen.einsaetzeJePhase; i++) plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [1, 0, 0] });
    expect(() => plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [1, 0, 0] })).toThrow("Mehr als");
    const e = o.phasen[0]?.einsaetze[0] as Einsatz;
    plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [2, 0, 0], einsatz: e.id, phase: 1 });
    expect(o.phasen.map((p) => p.einsaetze.length)).toEqual([spiel.grenzen.einsaetzeJePhase - 1, 1]);
    expect(o.phasen[1]?.einsaetze[0]).toMatchObject({ id: e.id, n: [2, 0, 0] });
    tu(z, r, { typ: "operation.einsatzweg", operation: o.id, einsatz: e.id });
    expect(o.phasen[1]?.einsaetze).toEqual([]);
  });

  it("eine Phase kann nur aus Einsätzen bestehen, die nächste beginnt dann nach der Uhr", () => {
    const { z, r, id, o, n, plane, zone, wer, start } = zwei();
    plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer });
    tu(z, r, { typ: "operation.zuteilen", operation: n, armeen: [id[0]], phase: 1 });
    expect(o.phasen.map((p) => p.armeen.length)).toEqual([0, 2]);
    start();
    lauf(z, 24);
    expect([o.phasen[0]?.stand, o.phasen[0]?.steckt, o.phasen[1]?.ab]).toEqual([-1, -1, -1]);
    lauf(z, 1);
    expect(o.phasen[1]?.ab).toBe(z.stunde);
    // Ohne Armee gibt es keine Operation mehr, die Geschwader gehen zurück
    tu(z, r, { typ: "operation.zuteilen", operation: n, armeen: id, phase: -1 });
    expect(z.operationen.length).toBe(0);
    expect(z.geschwader.filter((g) => g.hand === 2)).toEqual([]);
  });

  it("der Gegner erfährt nichts davon, und wer vorher führte, bleibt auf dem Server", () => {
    const { z, r, u, plane, zone, wer, start, n } = zwei();
    plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer });
    plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [7, 0, 0], nach: 100 });
    start();
    lauf(z, 2);
    expect(sim.viewFor(z, u).operationen).toEqual({});
    expect(JSON.stringify(sim.viewFor(z, u))).not.toContain("einsaetze");
    const eigene = sim.viewFor(z, r).operationen[n]?.phasen[0]?.einsaetze;
    expect(eigene?.length).toBe(2);
    expect(JSON.stringify(eigene)).not.toContain("vorher");
  });

  it("gleicher Verlauf nach dem Speichern, die Bilanz stimmt, alte Spielstände laufen weiter", () => {
    const { z, r, n, id, plane, zone, wer, start } = zwei();
    plane({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, wer, folgt: id[0] });
    plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [60, 10, 5], nach: 20 });
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], ziele: [], art: FESSELN });
    start();
    const y = kopie(z);
    lauf(z, 24 * 6);
    lauf(y, 24 * 3);
    const x = kopie(y);
    lauf(x, 24 * 3);
    expect(sim.packe(x)).toBe(sim.packe(z));
    expect(ausgeglichen(z)).toBe(true);
    const alt = JSON.parse(sim.packe(z)) as Record<string, unknown>;
    ohneEinsaetze(alt);
    const neu = sim.entpacke(JSON.stringify(alt));
    expect(neu.version).toBe(SCHEMA);
    expect(neu.operationen.find((o) => o.id === n)?.phasen.every((p) => p.einsaetze.length === 0 && p.halt === -1)).toBe(true);
    expect(neu.armeen.every((a) => a.erstSee === false)).toBe(true);
    lauf(neu, 5);
  });
});
