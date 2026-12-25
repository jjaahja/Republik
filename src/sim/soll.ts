/** Eigene Datei, damit der Browser dafür nicht die ganze Simulation lädt */
import type { SpielConfig } from "../../spiel.config.ts";
import type { Bataillone, Material } from "./zustand.ts";

/** Sollstärke einer Vorlage: Soldaten und Material */
export function soll(c: SpielConfig, bat: Bataillone): { menschen: number; mat: Material; tonnen: number; breite: number } {
  const b = c.bataillone;
  const summe = (w: readonly number[]) => bat.reduce((a, x, i) => a + x * (w[i] as number), 0);
  const menschen = b.stabMenschen + summe(b.menschen);
  const ges = summe(b.geschuetze);
  return {
    menschen,
    mat: [menschen, summe(b.fahrzeuge), summe(b.panzer), ges, ges * c.kampf.granatenJeGeschuetz],
    tonnen: summe(b.tonnen),
    breite: Math.max(1, summe(b.breite)),
  };
}
export type Soll = ReturnType<typeof soll>;
