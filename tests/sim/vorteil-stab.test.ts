import { it } from "vitest";
import { ARTEN } from "../../scripts/fuehrung.ts";
import { pruefeVorteil } from "./vorteil.ts";

it("klug eingreifen bringt mehr Gelände als der Stab, aber höchstens das Doppelte", () => {
  pruefeVorteil(ARTEN[0], ARTEN[1]);
}, 180_000);
