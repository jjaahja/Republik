/** Leitung zur Einführung. Diese Datei holt die Simulation mit, deshalb lädt die Oberfläche sie erst bei Bedarf. */
import heere from "../shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { ladeZellen } from "../web/globus/laden.ts";
import { Leitung, type Quelle } from "./leitung.ts";
import { erstelleEinfuehrung } from "./szenario.ts";

/** Jeder Aufruf beginnt von vorn. Gesichert wird nichts. */
export function neueEinfuehrung(): Quelle {
  const q: Quelle = {
    name: "Einführung",
    stand: null,
    stufe: 0,
    lade: async () => {
      q.stand ??= erstelleEinfuehrung(await ladeZellen(), heere as unknown as Record<string, Streitkraft>);
    },
  };
  return q;
}
export const leitungZu = (q: Quelle) => new Leitung(q);
