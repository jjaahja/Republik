import { expect, it } from "vitest";
import { Merker, setzeZusammen } from "../../src/shared/teilsendung.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { MITTEL, Z_DEPOT } from "../../src/sim/zustand.ts";
import { front, haupt, lauf, nr, partie, R, sim, tu, U } from "./hilfe.ts";

it("eigene Luftwaffe genau, fremde nur geschätzt und nur, wo aufgeklärt ist", () => {
  const { z, u } = front();
  lauf(z, 72);
  const a = sim.viewFor(z, u);
  const eigene = z.geschwader.filter((g) => g.staat === U);
  expect(Object.keys(a.geschwader).map(Number).sort()).toEqual(eigene.map((g) => g.id).sort());
  expect(Object.keys(a.stellungen).length).toBe(z.stellungen.filter((x) => x.staat === U).length);
  const russisch = new Set(z.geschwader.filter((g) => g.staat === R).map((g) => g.ort));
  const gesehen = Object.values(a.fremdeLuft).filter((x) => x[1] === R);
  expect(russisch.size).toBeGreaterThan(3);
  // Die Plätze tief in Russland kennt die Ukraine nicht
  expect(gesehen.length).toBeLessThan(russisch.size);
  for (const x of gesehen) expect(x[2] % 5).toBe(0);
});
it("Vorräte, Befehle und anfliegende Waffen des Gegners stehen in keiner Nachricht", () => {
  const { z, r, u } = front();
  const [gegner, wir] = [z.staaten[R], z.staaten[U]];
  if (!gegner || !wir) throw new Error("Staaten fehlen");
  gegner.lager[MITTEL + 6] = 987_654;
  gegner.lager[11] = 876_543;
  gegner.fern[0] = 765_432;
  lauf(z, 1);
  tu(z, r, { typ: "schlag.starten", ziel: haupt("UKR"), art: Z_DEPOT, n: [40, 0, 0] });
  const flug = z.schlaege.find((x) => x.staat === R && x.ziel === haupt("UKR"));
  expect(flug).toBeDefined();
  const [von, sie] = [JSON.stringify(sim.viewFor(z, u)), sim.viewFor(z, r)];
  for (const x of [gegner.lager[14], gegner.lager[11], gegner.fern[0]]) expect(von).not.toContain(String(x));
  expect(sim.viewFor(z, u).schlaege.some((x) => x.id === flug?.id)).toBe(false);
  expect(sie.schlaege.some((x) => x.id === flug?.id)).toBe(true);
  // Wer fliegt wohin? Namen und Aufträge fremder Geschwader bleiben geheim
  for (const g of z.geschwader) if (g.staat === R) expect(von).not.toContain(`"name":"${g.name}","art":${g.art},"ort":${g.ort},`);
});
it("ohne Staat und ohne Krieg gibt es keine Auskunft über fremde Luftwaffen", () => {
  const { z, ids } = partie(["CHE"]);
  lauf(z, 24);
  const schweiz = sim.viewFor(z, ids[0] as string);
  expect(Object.keys(schweiz.geschwader).length).toBeGreaterThan(0);
  expect(Object.keys(schweiz.himmel)).toEqual([]);
  for (const x of Object.values(schweiz.fremdeLuft)) expect(x[1]).not.toBe(nr("RUS"));
  const gast = sim.applySystem(z, { typ: "beitreten", name: "Gast" }) as string;
  const a = sim.viewFor(z, gast);
  expect([a.luft, a.geschwader, a.stellungen, a.fremdeLuft, a.schlaege, a.himmel, a.schaeden, a.einschlaege]).toEqual([
    null,
    {},
    {},
    {},
    [],
    {},
    {},
    {},
  ]);
});
it("Teilsendungen ergeben über Tage dieselbe Luftlage wie die volle Sicht", () => {
  const { z, u } = front();
  const m = new Merker();
  let da: Ansicht | null = null;
  for (let t = 0; t < 60; t++) {
    lauf(z, 1);
    da = setzeZusammen(da, JSON.parse(JSON.stringify(m.vergleiche(sim.viewFor(z, u)))));
  }
  expect(da).toEqual(JSON.parse(JSON.stringify(sim.viewFor(z, u))));
});
