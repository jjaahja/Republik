/** Die KI zieht Feuer zusammen, und zwar nur mit dem, was sie sehen kann. */
import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { erstelleSim, SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { lenkeFeuer } from "../../src/sim/kifeuer.ts";
import { Lage } from "../../src/sim/lage.ts";
import { GES } from "../../src/sim/zustand.ts";
import { armeen, ausgeglichen, HEERE, heer, karte, partie, R, sim, U } from "./hilfe.ts";

const { ki } = spiel;
const mit = (werte: Partial<typeof ki>) => erstelleSim({ ...spiel, ki: { ...ki, ...werte } }, karte, HEERE);
const lauf = (z: Zustand, stunden: number, s = sim) => {
  for (let t = 0; t < stunden; t++) s.tick(z);
};

it("Spielstände mit den entfernten Alarmen der KI laufen weiter wie ohne sie", () => {
  const { z } = partie(["RUS"]);
  lauf(z, 48);
  const alt = JSON.parse(sim.packe(z)) as { version: number; staaten: Record<string, unknown>[] };
  alt.version = 20;
  for (const s of alt.staaten) Object.assign(s, { alarme: [[5, 40, 2]], ruhe: { "3": [9000, 5] } });
  const neu = sim.entpacke(JSON.stringify(alt));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.staaten.some((s) => "alarme" in s || "ruhe" in s)).toBe(false);
  expect(sim.packe(neu)).toBe(sim.packe(z));
  lauf(neu, 48);
  lauf(z, 48);
  expect(sim.packe(neu)).toBe(sim.packe(z));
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
