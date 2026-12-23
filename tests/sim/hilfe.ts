import { spiel } from "../../spiel.config.ts";
import { leseKarte } from "../../scripts/karte/lesen.ts";
import heere from "../../src/shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../../src/shared/streitkraefte.ts";
import { type Aktion, erstelleSim, type Zustand } from "../../src/sim/index.ts";

export const karte = leseKarte();
export const HEERE = heere as unknown as Record<string, Streitkraft>;
export const sim = erstelleSim(spiel, karte, HEERE);
export const nr = (id: string) => karte.staaten.findIndex((s) => s.id === id);
/** Neue Partie mit Spielenden, die gleich ihren Staat führen */
export function partie(staaten: string[], art: "dauerwelt" | "spielabend" = "dauerwelt", seed = 7) {
  const z = sim.neueWelt({ seed, art });
  const ids = staaten.map((s, i) => {
    const id = sim.applySystem(z, { typ: "beitreten", name: `Spieler ${i + 1}` }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: s });
    return id;
  });
  return { z, ids };
}
export const lauf = (z: Zustand, stunden: number, s = sim) => {
  for (let t = 0; t < stunden; t++) s.tick(z);
};
export const tu = (z: Zustand, id: string | undefined, a: Aktion) => sim.applyAction(z, id as string, a);
export const heer = (z: Zustand, staat: string) => z.brigaden.filter((b) => b.staat === nr(staat));
export const armeen = (z: Zustand, staat: string) => z.armeen.filter((a) => a.staat === nr(staat));
