import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import type { Planstand } from "../../src/shared/aktionen.ts";
import { EINSCHLIESSEN, NEHMEN, UMGEHEN } from "../../src/shared/umgang.ts";
import { SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { type Armee, ausgeglichen, front, grenze, haupt, heer, kopie, lauf, nachbarn, ohneUmgang, R, sim, tu, U } from "./hilfe.ts";

const { netz } = sim.rahmen;
/** Der Plan, wie er jetzt steht */
const stand = (a: Armee, neu: Partial<Planstand> = {}): Planstand => ({
  armee: a.id,
  ziele: a.ziel < 0 ? [] : [a.ziel, ...a.etappen],
  linien: Object.entries(a.linien).map(([i, z]) => [Number(i), z]),
  umgang: Object.entries(a.umgang).map(([i, u]) => [Number(i), u]),
  art: a.art,
  haltung: a.haltung,
  start: a.start,
  feuer: a.feuer,
  feuerort: a.feuerort,
  sammeln: a.sammeln,
  abbruch: a.abbruch,
  danach: a.danach,
  luft: a.luft,
  schlag: a.schlag,
  rueckfall: a.rueckfall,
  ausbau: a.ausbau,
  ...neu,
});
const feindlich = (z: Zustand, i: number) => z.besitz[i] === U;
/** Überlegene russische Armee vor einer besetzten Zelle, zwei Zellen hinter der Front, sonst steht dort fast niemand */
function vorStadt() {
  const f = front();
  const { z } = f;
  const vorn = [...z.besitz.keys()].filter((i) => feindlich(z, i) && nachbarn(i).some((m) => z.besitz[m] === R));
  const stadt = vorn
    .flatMap(nachbarn)
    .find((i) => feindlich(z, i) && !vorn.includes(i) && nachbarn(i).length === 6 && nachbarn(i).every((m) => feindlich(z, m))) as number;
  const hinten = nachbarn(stadt)
    .flatMap(nachbarn)
    .find((i) => feindlich(z, i) && i !== stadt && !nachbarn(stadt).includes(i) && !vorn.includes(i)) as number;
  const a = f.da.reduce((x, y) => (netz.km(y.anker, stadt) < netz.km(x.anker, stadt) ? y : x));
  const weit = haupt("UKR");
  for (const x of heer(z, "UKR")) Object.assign(x, { weg: [], hand: 1, ort: netz.km(x.ort, stadt) < 400 ? weit : x.ort });
  const wache = heer(z, "UKR").slice(0, 3);
  for (const x of wache) x.ort = stadt;
  const tor = [...z.besitz.keys()]
    .filter((i) => z.besitz[i] === R && nachbarn(i).some((m) => feindlich(z, m)))
    .reduce((x, y) => (netz.km(y, stadt) < netz.km(x, stadt) ? y : x));
  for (const x of heer(z, "RUS")) if (x.armee !== a.id && netz.km(x.ort, stadt) < 300) x.armee = a.id;
  for (const x of heer(z, "RUS")) if (x.armee === a.id) Object.assign(x, { ort: tor, weg: [], hand: 0, orga: 1, vorrat: 1, posten: -1 });
  Object.assign(a, { anker: tor, front: 0 });
  return { ...f, a, stadt, hinten, wache, tor };
}

describe("Vorgabe je Ziel", () => {
  it("einschließen: greift den Ort nicht an, nimmt aber alles ringsum", () => {
    const { z, r, a, stadt, hinten } = vorStadt();
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [stadt, hinten], umgang: [[stadt, EINSCHLIESSEN]] });
    expect(a.umgang).toEqual({ [stadt]: EINSCHLIESSEN });
    expect(sim.viewFor(z, r).armeen[a.id]?.umgang).toEqual({ [stadt]: EINSCHLIESSEN });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    let t = 0;
    for (; t < 900 && a.ziel === stadt; t++) {
      sim.tick(z);
      expect(heer(z, "RUS").some((b) => b.armee === a.id && b.weg.includes(stadt))).toBe(false);
    }
    expect(a.ziel).not.toBe(stadt);
    expect(feindlich(z, stadt)).toBe(true);
    expect(nachbarn(stadt).filter((i) => feindlich(z, i))).toEqual([]);
    const text = z.staaten[R]?.meldungen.map((m) => m.text).join("\n");
    expect(text).toContain("ist eingeschlossen");
    expect(ausgeglichen(z)).toBe(true);
  });
  it("einschließen: Steht niemand mehr im Ort, wird er einfach besetzt", () => {
    const { z, r, a, stadt, wache } = vorStadt();
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [stadt], umgang: [[stadt, EINSCHLIESSEN]] });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    for (const x of wache) x.ort = haupt("UKR");
    lauf(z, 240);
    expect(z.besitz[stadt]).toBe(R);
    expect(a.ziel).toBe(-1);
  });
  it("umgehen: Der Weg zum nächsten Ziel führt außen herum, der Ort bleibt dem Gegner", () => {
    const { z, r, a, stadt, hinten } = vorStadt();
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [stadt, hinten], umgang: [[stadt, UMGEHEN]] });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    for (let t = 0; t < 900 && a.ziel >= 0; t++) {
      sim.tick(z);
      expect(heer(z, "RUS").some((b) => b.armee === a.id && b.weg.includes(stadt))).toBe(false);
    }
    expect(z.besitz[hinten]).toBe(R);
    expect(feindlich(z, stadt)).toBe(true);
    // Nach dem letzten Ziel gilt keine Vorgabe mehr
    expect(a.umgang).toEqual({});
  });
  it("lehnt ab, was keinen Sinn hat, und räumt auf, wenn sich die Ziele ändern", () => {
    const { z, r, a, stadt, hinten } = vorStadt();
    const setze = (x: object) => tu(z, r, { typ: "plan.setzen", armeen: [a.id], ...x });
    expect(() => setze({ ziele: [stadt], umgang: [[stadt, UMGEHEN]] })).toThrow("danach noch ein Ziel");
    expect(() => setze({ ziele: [stadt], umgang: [[hinten, EINSCHLIESSEN]] })).toThrow("kein Ziel von");
    expect(a.ziel).toBe(-1);
    setze({ ziele: [stadt, hinten], umgang: [[stadt, UMGEHEN]] });
    // Reihenfolge getauscht: Hinter der Stadt kommt nichts mehr
    setze({ ziele: [hinten, stadt] });
    expect(a.umgang).toEqual({});
    setze({ umgang: [[hinten, EINSCHLIESSEN]] });
    expect(a.umgang).toEqual({ [hinten]: EINSCHLIESSEN });
    setze({ umgang: [[hinten, NEHMEN]] });
    expect(a.umgang).toEqual({});
  });
});

describe("Ganzer Plan auf einmal", () => {
  it("setzt genau, was darin steht, und lässt sich damit rückgängig machen", () => {
    const { z, r, a, stadt, hinten } = vorStadt();
    const leer = stand(a);
    const ring = nachbarn(stadt);
    const plan = stand(a, {
      ziele: [ring[0] as number, stadt, hinten],
      linien: [[ring[0] as number, ring.slice(0, 3)]],
      umgang: [[stadt, EINSCHLIESSEN]],
      art: 2,
      feuer: 12,
      rueckfall: nachbarn(a.anker).filter((i) => z.besitz[i] === R),
    });
    tu(z, r, { typ: "plan.stand", staende: [plan] });
    expect(stand(a)).toEqual(plan);
    tu(z, r, { typ: "plan.stand", staende: [leer] });
    expect(stand(a)).toEqual(leer);
    tu(z, r, { typ: "plan.stand", staende: [plan] });
    expect(stand(a)).toEqual(plan);
    expect(sim.packe(kopie(z))).toBe(sim.packe(z));
  });
  it("verschieben kostet Vorbereitung je Kilometer, in vielen Schritten genauso viel wie in einem", () => {
    const { z, r, a, stadt } = vorStadt();
    const zellen = [stadt, ...nachbarn(stadt)];
    tu(z, r, { typ: "plan.stand", staende: [stand(a, { ziele: [stadt] })] });
    a.plan = 1;
    const ziel = zellen[1] as number;
    tu(z, r, { typ: "plan.stand", staende: [stand(a, { ziele: [ziel] })] });
    const { verschiebenKm } = spiel.operation;
    expect(a.plan).toBeCloseTo(Math.exp(-netz.km(stadt, ziel) / verschiebenKm), 3);
    // Zurück ist kein geschenkter Weg
    tu(z, r, { typ: "plan.stand", staende: [stand(a, { ziele: [stadt] })] });
    expect(a.plan).toBeCloseTo(Math.exp((-2 * netz.km(stadt, ziel)) / verschiebenKm), 3);
    // Ein laufender Angriff schwenkt mit, solange das Ziel in der Nähe bleibt
    a.los = true;
    tu(z, r, { typ: "plan.stand", staende: [stand(a, { ziele: [ziel] })] });
    expect(a.los).toBe(true);
    tu(z, r, { typ: "plan.stand", staende: [stand(a, { ziele: [haupt("UKR")] })] });
    expect(a.los).toBe(false);
  });
  it("prüft alle Armeen, bevor sich eine ändert", () => {
    const { z, r, da, stadt, hinten } = vorStadt();
    const [a, b] = da as [Armee, Armee];
    const vorher = sim.packe(z);
    const setze = (...staende: Planstand[]) => tu(z, r, { typ: "plan.stand", staende });
    expect(() => setze(stand(a, { ziele: [stadt] }), stand(b, { ziele: [haupt("RUS")] }))).toThrow("eigener oder verbündeter Hand");
    expect(() => setze(stand(a, { ziele: [stadt] }), stand(a))).toThrow("nur einmal");
    expect(() => setze(stand(a, { ziele: [stadt, stadt] }))).toThrow("nur einmal");
    expect(() => setze(stand(a, { ziele: [haupt("POL")] }))).toThrow("nicht im Krieg");
    expect(() => setze(stand(a, { ziele: [stadt], linien: [[hinten, [hinten]]] }))).toThrow("fehlt das Ziel");
    expect(() => setze(stand(a, { ziele: [stadt], umgang: [[stadt, UMGEHEN]] }))).toThrow("danach noch ein Ziel");
    expect(() => setze(stand(a, { ziele: Array.from({ length: 7 }, (_, i) => i) }))).toThrow("Etappen");
    expect(() => setze(stand(a, { rueckfall: [stadt] }))).toThrow("eure Truppen stehen dürfen");
    expect(() => setze(stand(a, { ziele: [stadt], start: [3, 1, b.id] }), stand(b, { ziele: [stadt], start: [3, 1, a.id] }))).toThrow(
      "ewig",
    );
    expect(sim.packe(z)).toBe(vorher);
    setze(stand(a, { ziele: [stadt], start: [3, 1, b.id] }), stand(b, { ziele: [stadt] }));
    expect(a.start).toEqual([3, 1, b.id]);
  });
  it("Ziele, die inzwischen uns gehören, fallen weg, eine Linie behält ihren Streifen", () => {
    const { z, r, a, stadt, hinten } = vorStadt();
    const ring = nachbarn(stadt);
    const plan = stand(a, { ziele: [ring[0] as number, stadt, hinten], linien: [[ring[0] as number, ring.slice(0, 3)]] });
    z.besitz[ring[0] as number] = R;
    z.besitz[stadt] = R;
    tu(z, r, { typ: "plan.stand", staende: [plan] });
    expect(ring.slice(1, 3)).toContain(a.ziel);
    expect(a.linien[a.ziel]).toEqual(ring.slice(0, 3));
    expect(a.etappen).toEqual([hinten]);
  });
  it("eine Zange bleibt eine Zange, wenn beide Arme ihren Treffpunkt gemeinsam verschieben", () => {
    const { z, r, da } = front();
    const ziele = [...z.besitz.keys()].filter((i) => z.besitz[i] === U);
    const [a, b] = da as [Armee, Armee];
    a.anker = grenze(z, R, U);
    b.anker = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === R && nachbarn(i).some((m) => z.besitz[m] === U))
      .reduce((x, y) => (Math.abs(netz.km(y, a.anker) - 250) < Math.abs(netz.km(x, a.anker) - 250) ? y : x));
    const mitte = ziele.reduce((x, y) =>
      Math.abs(netz.km(y, a.anker) - 200) + Math.abs(netz.km(y, b.anker) - 200) <
      Math.abs(netz.km(x, a.anker) - 200) + Math.abs(netz.km(x, b.anker) - 200)
        ? y
        : x,
    );
    tu(z, r, { typ: "plan.zange", armeen: [a.id, b.id], treff: mitte });
    const neu = nachbarn(mitte).find((i) => z.besitz[i] === U && ![a, b].some((x) => [x.ziel, ...x.etappen].includes(i))) as number;
    const mit = (x: Armee) => stand(x, { ziele: [x.ziel, ...x.etappen].map((i) => (i === mitte ? neu : i)) });
    tu(z, r, { typ: "plan.stand", staende: [mit(a), mit(b)] });
    expect([a.zange, b.zange]).toEqual([b.id, a.id]);
    expect([a, b].map((x) => x.etappen.at(-1) ?? x.ziel)).toEqual([neu, neu]);
    expect(() => tu(z, r, { typ: "plan.setzen", armeen: [a.id], umgang: [[neu, EINSCHLIESSEN]] })).toThrow("Zange");
  });
});

it("alte Spielstände laufen ohne Vorgaben je Ziel weiter", () => {
  const { z } = front();
  lauf(z, 5);
  const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
  ohneUmgang(o);
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  lauf(z, 48);
  lauf(neu, 48);
  expect(sim.packe(neu)).toBe(sim.packe(z));
});
