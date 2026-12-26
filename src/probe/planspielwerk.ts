/** Rechnet Läufe eines Planspiels. Holt die ganze Simulation mit und wird deshalb erst beim ersten Durchspielen geladen. */
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import heere from "../shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { erstelleSim, type Sim } from "../sim/index.ts";
import type { Auftrag, Lauf } from "../web/planspiel.ts";
import { spielConfig, spieleDurch } from "./planspiel.ts";

const c = spielConfig(spiel);
let merk: { k: Karte; sim: Sim } | null = null;
export function* rechne(x: Auftrag, nr: number): Generator<void, Lauf> {
  if (merk?.k !== x.k) merk = { k: x.k, sim: erstelleSim(c, x.k, heere as unknown as Record<string, Streitkraft>) };
  return yield* spieleDurch(merk.sim, c, x.a, x.operation, nr);
}
/** Im selben Faden wie die Oberfläche: Nach jedem Spieltag kommt sie wieder zum Zug */
export async function rechneHier(x: Auftrag, nr: number, aus: () => boolean): Promise<Lauf | null> {
  const g = rechne(x, nr);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
    await new Promise((f) => setTimeout(f));
    if (aus()) return null;
  }
}
