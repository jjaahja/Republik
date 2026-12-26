/** Angriffsarten und die Frage, ob ein Plan vollständig ist. Ohne Oberfläche, damit Vorschläge und Tafeln dasselbe rechnen. */
import type { ArmeeSicht } from "../sim/index.ts";

export const [AUSGEWOGEN, DURCHBRUCH, BREIT, FESSELN, LANDUNG] = [0, 1, 2, 3, 4];
/** Kann diese Armee losschlagen, sobald man es ihr sagt? Dieselbe Regel wie in der Simulation. */
export const landet = (x: Pick<ArmeeSicht, "art" | "auftrag" | "ziel">) => x.art === LANDUNG && x.auftrag === "reserve" && x.ziel >= 0;
export const hatPlan = (x: Pick<ArmeeSicht, "art" | "auftrag" | "ziel">) =>
  landet(x) || (x.auftrag === "front" && (x.ziel >= 0 || x.art === FESSELN));
