/** Rechnet Läufe eines Planspiels. Holt die ganze Simulation mit und wird deshalb erst beim ersten Durchspielen geladen. */
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import heere from "../shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { type Ansicht, erstelleSim, type Sim } from "../sim/index.ts";
import { Spielfehler } from "../sim/basis.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Auftrag, Lauf } from "../web/planspiel.ts";
import { baueNach, spielConfig, spieleDurch } from "./planspiel.ts";

const c = spielConfig(spiel);
let merk: { k: Karte; sim: Sim } | null = null;
function simFuer(k: Karte): Sim {
  if (merk?.k !== k) merk = { k, sim: erstelleSim(c, k, heere as unknown as Record<string, Streitkraft>) };
  return merk.sim;
}
export const rechne = (x: Auftrag, nr: number): Generator<void, Lauf> => spieleDurch(simFuer(x.k), c, x.a, x.operation, nr, x.aktionen);
/** Befehle an einem Nachbau der Ansicht ausführen. Gibt die Ansicht danach oder den Grund, warum es nicht geht. */
export function wendeAn(k: Karte, a: Ansicht, aktionen: readonly Aktion[]): Ansicht | string {
  const sim = simFuer(k);
  const z = baueNach(sim, c, a, 1);
  try {
    for (const x of aktionen) sim.applyAction(z, a.ich.id, x);
  } catch (e) {
    if (e instanceof Spielfehler) return e.message;
    throw e;
  }
  return sim.viewFor(z, a.ich.id);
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
