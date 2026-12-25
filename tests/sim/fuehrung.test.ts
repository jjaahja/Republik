import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { EIGENSCHAFTEN, generalname, NAMEN } from "../../src/shared/generaele.ts";
import {
  BEWEGLICH,
  D_ANGREIFEN,
  D_HALTEN,
  D_RESERVE,
  D_SCHWERPUNKT,
  D_ZURUECK,
  ERREICHT,
  HINHALTEND,
  STARR,
  TEILT_NEU,
  WEITER,
  W_ARMEE,
  W_EINBRUCH,
  W_ETAPPE,
  W_KESSEL,
  W_MUEDE,
} from "../../src/shared/regeln.ts";
import { erstelleSim, SCHEMA, type Zustand } from "../../src/sim/index.ts";
import {
  type Armee,
  armeen,
  ausgeglichen,
  front,
  grenze,
  HEERE,
  haupt,
  heer,
  karte,
  kopie,
  lauf,
  nachbarn,
  ohneFuehrung,
  partie,
  R,
  sim,
  tu,
  U,
} from "./hilfe.ts";

const { netz } = sim.rahmen;
const km = (x: number, y: number) => netz.km(x, y);
const truppe = (z: Zustand, a: Armee) => z.brigaden.filter((b) => b.armee === a.id);
const meldungen = (z: Zustand, staat = R) => z.staaten[staat]?.meldungen.map((m) => m.text) ?? [];
const an = (z: Zustand, i: number, sie: number) => nachbarn(i).some((m) => z.besitz[m] === sie);
/** Räumt alle Verteidiger im Umkreis ab, damit ein Vorstoß sicher gelingt */
const raeume = (z: Zustand, ort: number, umkreis: number, staat = U) => {
  for (const b of z.brigaden)
    if (b.staat === staat && km(b.ort, ort) < umkreis) Object.assign(b, { ort: haupt("POL"), weg: [], posten: -1 });
};
/** Ziel ein paar Zellen vor der Front einer Armee */
const davor = (z: Zustand, a: Armee, weit = 100) =>
  [...z.besitz.keys()]
    .filter((i) => z.besitz[i] === U && km(i, a.anker) < weit)
    .sort((x, y) => km(y, a.anker) - km(x, a.anker) || x - y)[0] as number;

describe("Generäle", () => {
  it("jede Armee hat einen mit zwei bis drei verschiedenen Eigenschaften, kein Name kommt im Staat doppelt vor", () => {
    const { z } = partie(["RUS"]);
    expect(z.armeen.length).toBeGreaterThan(100);
    for (const { general: g } of z.armeen) {
      expect([2, 3]).toContain(g.eigen.length);
      expect(new Set(g.eigen).size).toBe(g.eigen.length);
      expect(g.eigen.every((e) => EIGENSCHAFTEN[e])).toBe(true);
      expect(g.erf).toBeGreaterThanOrEqual(0);
      expect(g.erf).toBeLessThanOrEqual(1);
    }
    const namen = armeen(z, "RUS").map((a) => generalname(a.general.nr));
    expect(new Set(namen).size).toBe(namen.length);
    expect(new Set(Array.from({ length: NAMEN }, (_, i) => generalname(i))).size).toBe(NAMEN);
    expect(EIGENSCHAFTEN.length).toBe(spiel.generaele.wirkung.length);
  });

  it("auflösen und neu bilden bringt keinen anderen", () => {
    const { z, ids } = partie(["RUS"]);
    const alt = armeen(z, "RUS").at(-1) as Armee;
    const { platz, nr, eigen } = alt.general;
    const br = truppe(z, alt).map((b) => b.id);
    tu(z, ids[0], { typ: "armee.neu", brigaden: br, name: "Neu" });
    if (z.armeen.includes(alt)) tu(z, ids[0], { typ: "armee.aufloesen", armee: alt.id });
    tu(z, ids[0], { typ: "armee.neu", brigaden: br, name: "Noch einmal" });
    expect(
      armeen(z, "RUS").some((a) => a.general.platz === platz && a.general.nr === nr && isDeepStrictEqual(a.general.eigen, eigen)),
    ).toBe(true);
  });

  it("nach einem Tausch wirken beide erst nach der Einarbeitung", () => {
    const { z, r, da } = front();
    const [a, b] = da as [Armee, Armee];
    const [x, y] = [a.general.nr, b.general.nr];
    tu(z, r, { typ: "general.tauschen", armeen: [a.id, b.id] });
    expect([a.general.nr, b.general.nr]).toEqual([y, x]);
    expect(a.general.ab).toBe(z.stunde + spiel.generaele.einarbeitungStunden);
    expect(() => tu(z, r, { typ: "general.tauschen", armeen: [a.id, a.id] })).toThrow("andere");
    const fremd = armeen(z, "UKR")[0] as Armee;
    expect(() => tu(z, r, { typ: "general.tauschen", armeen: [a.id, fremd.id] })).toThrow();
  });

  it("lernen im Gefecht, und die Wirkung bleibt klein", () => {
    const { z, r, da } = front();
    const x = da[0] as Armee;
    tu(z, r, { typ: "plan.setzen", armeen: [x.id], ziele: [davor(z, x, 200)] });
    tu(z, r, { typ: "angriff.start", armeen: [x.id], in: 0 });
    const vorher = new Map(z.armeen.map((a) => [a.id, a.general.erf]));
    lauf(z, 24 * 15);
    const mehr = z.armeen.filter((a) => a.general.erf > (vorher.get(a.id) ?? 1));
    expect(mehr.length).toBeGreaterThan(0);
    for (const a of mehr) expect([R, U]).toContain(a.staat);
    expect(x.general.erf).toBeGreaterThan(vorher.get(x.id) as number);
    // Höchstens eine Eigenschaft für Angriff oder Abwehr, eine für das Gelände und die volle Erfahrung
    const [a, d, ...ort] = spiel.generaele.wirkung;
    expect(Math.max(a as number, d as number) + Math.max(...ort.slice(0, 3)) + spiel.generaele.erfahrung).toBeLessThanOrEqual(0.25);
  });
});

describe("Wenn-dann-Befehle", () => {
  it("prüfen Zahl, Werte und fremde Armeen, bevor sie etwas ändern", () => {
    const { z, r, da } = front();
    const [a, b] = da as [Armee, Armee];
    const regel = { wenn: [W_MUEDE, 40, 0] as [number, number, number], dann: [D_HALTEN, 0] as [number, number], scharf: true };
    tu(z, r, { typ: "armee.regeln", armee: a.id, regeln: [regel] });
    const vorher = structuredClone(a.regeln);
    const falsch = (regeln: (typeof regel)[]) => expect(() => tu(z, r, { typ: "armee.regeln", armee: a.id, regeln })).toThrow();
    falsch(Array.from({ length: spiel.grenzen.regelnJeArmee + 1 }, () => regel));
    falsch([{ ...regel, wenn: [W_MUEDE, 0, 0] }]);
    falsch([{ ...regel, wenn: [W_ARMEE, 0, a.id] }]);
    falsch([{ ...regel, wenn: [W_ARMEE, 0, (armeen(z, "UKR")[0] as Armee).id] }]);
    falsch([{ ...regel, dann: [D_RESERVE, 999999] }]);
    expect(a.regeln).toEqual(vorher);
    // Ausgelöste Regeln bleiben ausgelöst, bis man sie wieder scharf stellt
    (a.regeln[0] as { seit: number }).seit = 5;
    tu(z, r, {
      typ: "armee.regeln",
      armee: a.id,
      regeln: [
        { ...regel, scharf: false },
        { ...regel, wenn: [W_ARMEE, 0, b.id], scharf: false },
      ],
    });
    expect(a.regeln.map((x) => x.seit)).toEqual([5, -1]);
    tu(z, r, { typ: "armee.regeln", armee: a.id, regeln: [regel] });
    expect(a.regeln[0]?.seit).toBe(-1);
  });

  it("erschöpfte Truppe hält an, die Regel gilt nur einmal", () => {
    const { z, r, da } = front();
    const a = da[0] as Armee;
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [davor(z, a, 200)], abbruch: 0 });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    tu(z, r, { typ: "armee.regeln", armee: a.id, regeln: [{ wenn: [W_MUEDE, 60, 0], dann: [D_HALTEN, 0], scharf: true }] });
    lauf(z, 6);
    expect(a.los).toBe(true);
    for (const b of truppe(z, a)) b.orga = 0.4;
    lauf(z, 7);
    expect(a.los).toBe(false);
    expect(a.ziel).toBeGreaterThanOrEqual(0);
    expect(a.regeln[0]?.seit).toBeGreaterThan(0);
    expect(meldungen(z).some((t) => t.includes("erschöpft"))).toBe(true);
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    for (const b of truppe(z, a)) b.orga = 0.45;
    lauf(z, 7);
    expect(a.los).toBe(true);
  });

  it("ist die Nachbararmee am Ziel, beginnt der eigene Plan", () => {
    const { z, r, da } = front();
    const [a, b] = da as [Armee, Armee];
    const ziel = davor(z, a);
    raeume(z, ziel, 250);
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [ziel] });
    tu(z, r, { typ: "plan.setzen", armeen: [b.id], ziele: [davor(z, b, 200)] });
    tu(z, r, { typ: "armee.regeln", armee: b.id, regeln: [{ wenn: [W_ARMEE, 0, a.id], dann: [D_ANGREIFEN, 0], scharf: true }] });
    lauf(z, 12);
    expect(b.los).toBe(false);
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    for (let t = 0; t < 240 && a.fertig < 0; t++) lauf(z, 1);
    expect(a.fertig).toBeGreaterThan(0);
    lauf(z, 8);
    expect(b.los).toBe(true);
    expect(meldungen(z).some((t) => t.includes(`${a.name} ist am Ziel`))).toBe(true);
  });

  it("nach einem Einbruch rückt die Reserve daneben in die Front", () => {
    const { z, u } = front();
    const eigene = armeen(z, "UKR").filter((a) => a.auftrag === "front");
    const [a, res] = eigene as [Armee, Armee];
    tu(z, u, { typ: "armee.auftrag", armee: res.id, auftrag: "reserve", anker: haupt("UKR"), gegner: -1, abstand: 0 });
    tu(z, u, { typ: "armee.regeln", armee: a.id, regeln: [{ wenn: [W_EINBRUCH, 1, 0], dann: [D_RESERVE, res.id], scharf: true }] });
    lauf(z, 6);
    const b = truppe(z, a).find((x) => an(z, x.ort, R));
    const loch = b?.ort as number;
    for (const x of heer(z, "UKR")) if (x.ort === loch) x.ort = nachbarn(loch).find((i) => z.besitz[i] === U) as number;
    z.besitz[loch] = R;
    z.bewegt.push([loch, z.stunde, U, 0]);
    lauf(z, 7);
    expect(res.auftrag).toBe("front");
    expect(res.front).toBeGreaterThan(0);
    expect(res.front).toBe(a.front);
    const f = z.fronten.find((x) => x.id === a.front);
    for (const x of [a, res]) expect(f?.wer.includes(x.id)).toBe(true);
    lauf(z, 48);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("der Schwerpunkt der Gruppe wechselt nach einer Etappe hierher", () => {
    const { z, r, da } = front();
    const [a, b] = da as [Armee, Armee];
    tu(z, r, { typ: "gruppe.neu", armeen: [a.id, b.id], name: "Mitte" });
    const g = z.gruppen.at(-1);
    tu(z, r, { typ: "gruppe.schwerpunkt", gruppe: g?.id ?? 0, armee: b.id, stufe: 1 });
    tu(z, r, { typ: "armee.regeln", armee: a.id, regeln: [{ wenn: [W_ETAPPE, 1, 0], dann: [D_SCHWERPUNKT, 0], scharf: true }] });
    lauf(z, 6);
    expect(g?.schwer).toBe(b.id);
    a.erreicht = 1;
    lauf(z, 6);
    expect(g?.schwer).toBe(a.id);
  });

  it("droht ein Kessel, geht die Truppe auf die Rückfalllinie. Ohne Linie wartet die Regel.", () => {
    const { z, r, da } = front();
    const a = da[0] as Armee;
    tu(z, r, { typ: "armee.regeln", armee: a.id, regeln: [{ wenn: [W_KESSEL, 0, 0], dann: [D_ZURUECK, 0], scharf: true }] });
    lauf(z, 6);
    expect(a.regeln[0]?.seit).toBe(-1);
    // Rundherum fällt alles bis auf einen Schlauch von einer Zelle Breite
    const kern = a.anker;
    const ring = [...z.besitz.keys()].filter((i) => z.besitz[i] === R && km(i, kern) > 60 && km(i, kern) < 160);
    const offen = ring.reduce((p, q) => (km(q, haupt("RUS")) < km(p, haupt("RUS")) ? q : p));
    for (const b of z.brigaden) if (b.staat === R && ring.includes(b.ort)) b.ort = b.armee === a.id ? kern : haupt("RUS");
    for (const b of truppe(z, a)) Object.assign(b, { ort: kern, weg: [], posten: -1 });
    for (const i of ring) if (km(i, offen) > 50) z.besitz[i] = U;
    const y = kopie(z);
    const c = y.armeen.find((x) => x.id === a.id) as Armee;
    lauf(y, 6);
    expect(c.regeln[0]?.seit).toBe(-1);
    c.rueckfall = [...z.besitz.keys()].filter((i) => z.besitz[i] === R && km(i, offen) > 150 && km(i, offen) < 260).slice(0, 5);
    lauf(y, 6);
    expect(c.regeln[0]?.seit).toBeGreaterThan(0);
    expect(c.auftrag).toBe("linie");
  });
});

describe("Nach dem letzten Ziel", () => {
  /** Nimmt ein leeres Ziel vor der Front */
  function amZiel(danach: number) {
    const f = front();
    const { z, r, da } = f;
    tu(z, r, { typ: "front.setzen", armeen: f.id, punkte: [grenze(z, R, U)], gegner: U, dazu: false });
    lauf(z, 24);
    const a = da[0] as Armee;
    const ziel = davor(z, a);
    raeume(z, ziel, 260);
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [ziel], danach });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    for (let t = 0; t < 240 && a.fertig < 0; t++) lauf(z, 1);
    expect(a.fertig).toBeGreaterThan(0);
    return { ...f, a };
  }
  it("hält sie von sich aus", () => {
    const { z, a } = amZiel(0);
    lauf(z, 72);
    expect([a.ziel, a.ab, a.los]).toEqual([-1, -1, false]);
  });
  it("teilt die Front neu nach Stärke auf", () => {
    const { z, a, da } = amZiel(TEILT_NEU);
    const f = z.fronten.find((x) => x.id === a.front);
    for (const x of da) expect(f?.wer.includes(x.id)).toBe(true);
    const je = da.map((x) => (f?.wer.filter((w) => w === x.id).length ?? 0) / truppe(z, x).length);
    expect(Math.max(...je) / Math.min(...je)).toBeLessThan(4);
    expect(f?.fest).toBe(false);
  });
  it("rückt weiter vor, solange die Aussicht reicht, sonst nicht", () => {
    const { z, a } = amZiel(WEITER);
    const y = kopie(z);
    const stur = erstelleSim({ ...spiel, operation: { ...spiel.operation, weiterAb: 1 } }, karte, HEERE);
    lauf(z, 48);
    expect(a.ziel).toBeGreaterThanOrEqual(0);
    expect(z.besitz[a.ziel]).toBe(U);
    lauf(y, 48, stur);
    expect(y.armeen.find((x) => x.id === a.id)?.ziel).toBe(-1);
  });
});

describe("Verteidigung", () => {
  it("starr weicht später, hinhaltend früher und mit weniger Verlust an Gerät", () => {
    const { z, r, da } = front();
    const [starr, zaeh] = da as [Armee, Armee];
    tu(z, r, { typ: "armee.verteidigung", armeen: [starr.id], art: STARR });
    tu(z, r, { typ: "armee.verteidigung", armeen: [zaeh.id], art: HINHALTEND });
    expect([starr.abwehr, zaeh.abwehr]).toEqual([STARR, HINHALTEND]);
    const { weichtUnter, geraet } = spiel.verteidigung;
    expect(weichtUnter[0]).toBeLessThan(spiel.kampf.rueckzugOrga);
    expect(weichtUnter[2]).toBeGreaterThan(spiel.kampf.rueckzugOrga);
    expect(geraet[2]).toBeLessThan(1);
    expect(() => tu(z, r, { typ: "armee.verteidigung", armeen: [(armeen(z, "UKR")[0] as Armee).id], art: 1 })).toThrow();
  });

  it("beweglich: ein Teil steht dahinter, die vordere Linie bleibt besetzt, verlorenes Land holt der Gegenstoß", () => {
    const { z, u } = front();
    const a = armeen(z, "UKR")
      .filter((x) => x.auftrag === "front")
      .reduce((p, q) => (truppe(z, q).length > truppe(z, p).length ? q : p));
    tu(z, u, { typ: "armee.verteidigung", armeen: [a.id], art: BEWEGLICH });
    lauf(z, 24 * 6);
    const steht = truppe(z, a).filter((b) => b.lage === 0 && !b.weg.length);
    const hinten = steht.filter((b) => !an(z, b.ort, R));
    expect(hinten.length).toBeGreaterThan(1);
    expect(steht.length - hinten.length).toBeGreaterThan(1);
    // Eine Zelle fällt an einer Stelle, an der der Gegner sie nicht gleich mit Verstärkung füllen kann
    const loch = (steht.find((b) => an(z, b.ort, R)) as { ort: number }).ort;
    for (const b of heer(z, "UKR")) if (b.ort === loch) b.ort = nachbarn(loch).find((i) => z.besitz[i] === U) as number;
    for (const b of heer(z, "RUS")) if (km(b.ort, loch) < 250) Object.assign(b, { ort: haupt("RUS"), weg: [], posten: -1 });
    for (const b of hinten) b.orga = 0.9;
    z.besitz[loch] = R;
    z.bewegt.push([loch, z.stunde, U, 0]);
    for (let t = 0; t < 120 && z.besitz[loch] !== U; t++) lauf(z, 1);
    expect(z.besitz[loch]).toBe(U);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("hinhaltend: Ein Teil steht auf der Rückfalllinie. Kommt die Front dort an, wird gehalten.", () => {
    const { z, u } = front();
    const a = armeen(z, "UKR")
      .filter((x) => x.auftrag === "front")
      .reduce((p, q) => (truppe(z, q).length > truppe(z, p).length ? q : p));
    const linie = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === U && !an(z, i, R) && km(i, a.anker) > 80 && km(i, a.anker) < 200)
      .slice(0, 6);
    a.rueckfall = linie;
    tu(z, u, { typ: "armee.verteidigung", armeen: [a.id], art: HINHALTEND });
    lauf(z, 24 * 6);
    expect(truppe(z, a).filter((b) => linie.includes(b.ort)).length).toBeGreaterThan(0);
    for (const i of z.besitz.keys())
      if (z.besitz[i] === U && linie.some((j) => nachbarn(j).includes(i)) && !linie.includes(i)) z.besitz[i] = R;
    lauf(z, 6);
    expect(a.abwehr).toBe(0);
    expect(meldungen(z, U).some((t) => t.includes("Rückfalllinie erreicht"))).toBe(true);
  });
});

describe("Auswertung", () => {
  function operation() {
    const f = front();
    const { z, r, da } = f;
    const a = da[0] as Armee;
    const ziel = davor(z, a);
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [ziel] });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    return { ...f, a, ziel };
  }
  it("führt Buch über Verluste, Gelände und Gründe und schließt am Ziel ab", () => {
    const { z, r, u, a, ziel } = operation();
    lauf(z, 72);
    const x = sim.viewFor(z, r).berichte[a.lauf?.id ?? 0];
    expect(x?.bis).toBe(-1);
    expect(x?.stunden).toBeGreaterThan(0);
    expect(x?.wir).toBeGreaterThan(0);
    expect(x?.sie).toBeGreaterThan(0);
    expect(x?.aussicht.length).toBe(4);
    expect(x?.faktoren.every(Number.isFinite)).toBe(true);
    raeume(z, ziel, 260);
    for (let t = 0; t < 300 && a.lauf; t++) lauf(z, 1);
    expect(a.lauf).toBeNull();
    const fertig = z.berichte.at(-1);
    expect(fertig).toMatchObject({ staat: R, armee: a.id, ende: ERREICHT, geschafft: 1 });
    // Die Meldung führt zur Auswertung
    expect(z.staaten[R]?.meldungen.some((m) => m.bericht === fertig?.id && m.text.includes("erreicht"))).toBe(true);
    expect(fertig?.plus).toBeGreaterThan(0);
    // Der Gegner erfährt davon nichts
    const fremd = sim.viewFor(z, u);
    expect(fremd.berichte).toEqual({});
    expect(fremd.fuehrung[a.id]).toBeUndefined();
    expect(ausgeglichen(z)).toBe(true);
  });
  it("behält nur die neuesten, je Staat", () => {
    const { z, r, a } = operation();
    lauf(z, 48);
    const eins = a.lauf;
    expect(eins).not.toBeNull();
    z.berichte = [
      ...Array.from({ length: spiel.grenzen.berichteJeStaat }, (_, i) => ({ ...(eins as NonNullable<typeof eins>), id: -1 - i, bis: i })),
      { ...(eins as NonNullable<typeof eins>), id: -99, staat: U },
    ];
    tu(z, r, { typ: "angriff.stopp", armeen: [a.id] });
    expect(z.berichte.filter((x) => x.staat === R).length).toBe(spiel.grenzen.berichteJeStaat);
    expect(z.berichte.some((x) => x.id === -1)).toBe(false);
    expect(z.berichte.some((x) => x.id === -99)).toBe(true);
  });
  it("die KI führt kein Buch", () => {
    const { z } = partie(["FRA"]);
    lauf(z, 24 * 40);
    expect(z.berichte).toEqual([]);
    expect(z.armeen.every((a) => a.lauf === null)).toBe(true);
  });
});

it("gleicher Startwert und gleiche Befehle ergeben mit allem Neuen denselben Zustand, auch nach dem Speichern", () => {
  const { z, r, da } = front();
  const [a, b, c] = da as [Armee, Armee, Armee];
  tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [davor(z, a, 200)], danach: WEITER });
  tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
  tu(z, r, { typ: "armee.verteidigung", armeen: [b.id], art: BEWEGLICH });
  tu(z, r, { typ: "armee.regeln", armee: c.id, regeln: [{ wenn: [W_EINBRUCH, 1, 0], dann: [D_RESERVE, b.id], scharf: true }] });
  const y = kopie(z);
  lauf(z, 24 * 8);
  lauf(y, 24 * 4);
  const x = kopie(y);
  lauf(x, 24 * 4);
  expect(sim.packe(x)).toBe(sim.packe(z));
});

it("Spielstände von vor den Generälen laufen weiter", () => {
  const { z } = partie(["RUS"]);
  lauf(z, 30);
  const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
  ohneFuehrung(o);
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.armeen.every((a) => a.general.eigen.length >= 2 && a.regeln.length === 0 && a.lauf === null)).toBe(true);
  expect(neu.armeen.map((a) => a.general.nr)).toEqual(z.armeen.map((a) => a.general.nr));
  lauf(neu, 48);
  expect(ausgeglichen(neu)).toBe(true);
});
