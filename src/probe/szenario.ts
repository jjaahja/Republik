/** Partie für die Einführung: zwei Nachbarn im Krieg, sonst Frieden auf der Welt. Alle Zahlen stehen in spiel.config.ts. */
import { type SpielConfig, spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { erstelleSim, type Sim, type Zustand } from "../sim/index.ts";

export function erstelleEinfuehrung(
  karte: Karte,
  heere: Record<string, Streitkraft>,
  seed = spiel.einfuehrung.seed,
): { sim: Sim; z: Zustand } {
  const c = spiel.einfuehrung;
  const config = {
    ...spiel,
    diplomatie: { ...spiel.diplomatie, vorlaufStunden: 0 },
    ki: { ...spiel.ki, friedenAbTagen: c.friedenAbTagen, friedenFruehestens: c.friedenAbTagen, friedenswille: 0 },
  } as SpielConfig;
  const mit = (id: string, brigaden: readonly number[]) => ({ [id]: { ...heere[id], brigaden: [...brigaden] } as unknown as Streitkraft });
  const sim = erstelleSim(config, karte, { ...heere, ...mit(c.wir, c.brigadenWir), ...mit(c.gegner, c.brigadenGegner) });
  const z = sim.neueWelt({ seed, art: "spielabend", atom: false });
  z.kriege = [];
  z.buende = [];
  z.pakte = [];
  const id = sim.applySystem(z, { typ: "beitreten", name: "Du" }) as string;
  sim.applyAction(z, id, { typ: "staat", staat: c.wir });
  sim.applyAction(z, id, { typ: "krieg.erklaeren", an: karte.staaten.findIndex((s) => s.id === c.gegner) });
  sim.tick(z);
  return { sim, z };
}
