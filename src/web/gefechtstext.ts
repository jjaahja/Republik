/** Kurze Sätze zu einem laufenden Gefecht, für Tafel, Leiste und Liste gleich. */
import type { Kampf } from "../sim/index.ts";
import { G } from "../sim/sichtfelder.ts";

const w = (g: Kampf, f: number) => g[f] as number;
/** Wie es steht, in Worten. Dieselben Grenzen wie die Farben auf der Karte. */
export function urteil(g: Kampf): string {
  const s = w(g, G.stand);
  const jetzt =
    s >= 75 ? "Es läuft sehr gut" : s >= 55 ? "Es läuft gut" : s > 45 ? "Es steht offen" : s > 25 ? "Es läuft schlecht" : "Wir verlieren";
  const t = w(g, G.trend);
  return `${jetzt}${t > 0 ? " und wird besser" : t < 0 ? " und wird schlechter" : ""}.`;
}
