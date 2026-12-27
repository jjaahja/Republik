import { it } from "vitest";
import { ARTEN } from "../../scripts/fuehrung.ts";
import { pruefeVorteil } from "./vorteil.ts";

it("klug eingreifen bringt mehr Gelände als der Schlachtplan allein, aber höchstens das Doppelte", () => {
  pruefeVorteil(ARTEN[3], ARTEN[4]);
}, 300_000);
