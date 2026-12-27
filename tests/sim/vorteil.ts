import { expect } from "vitest";
import { type ARTEN, ohneEnde, vergleiche } from "../../scripts/fuehrung.ts";
import { spiel } from "../../spiel.config.ts";
import { erstelleSim } from "../../src/sim/index.ts";
import { HEERE, karte } from "./hilfe.ts";

type Art = (typeof ARTEN)[number];
/**
 * Gegenstück zur Klickregel in klicks.test.ts: Wer mit Verstand eingreift, kommt weiter, aber höchstens doppelt so weit.
 * Zwei Testdateien, damit beide Vergleiche gleichzeitig laufen. Größere Messung: scripts/fuehrung.ts.
 */
export function pruefeVorteil(ohne: Art, mit: Art) {
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, karte, HEERE);
  const l = ohneEnde([1, 2, 3, 4, 5, 6].flatMap((seed) => vergleiche(sim, seed, 21, [ohne, mit])));
  const summe = (art: Art, f: "genommen" | "wir") => l.reduce((s, x) => s + (x.art === art[0] ? x[f] : 0), 0);
  const [vorher, nachher] = [summe(ohne, "genommen"), summe(mit, "genommen")];
  expect(vorher).toBeGreaterThan(60);
  // Gemessen sind es rund 20 bis 40 % (docs/REALISMUS.md), einzelne Startwerte schwanken stark
  expect(nachher / vorher).toBeGreaterThan(1.1);
  expect(nachher / vorher).toBeLessThan(2);
  // Das Gelände ist nicht mit Blut erkauft: Je Zelle fallen kaum mehr Leute als sonst
  expect(summe(mit, "wir") / nachher).toBeLessThan((summe(ohne, "wir") / vorher) * 1.25);
}
