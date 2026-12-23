import {
  alleFirmen,
  beschaeftigteGesamt,
  bevoelkerung,
  type C,
  firmenkonto,
  grenze,
  gruppenkonto,
  melde,
  runde,
  verteile,
} from "./basis.ts";
import { gefuehlterLohn } from "./fluss.ts";
import type { Firma, Zustand } from "./typen.ts";

/** Entlässt sofort und zahlt die Abfindung. */
export function entlasse(z: Zustand, c: C, f: Firma, zahl: number) {
  const n = Math.min(f.personal, Math.max(0, Math.round(zahl)));
  if (!n) return;
  f.personal -= n;
  f.zaehler.entlassen += n;
  verteile(
    z,
    firmenkonto(f.id),
    z.gruppen.map((g, i) => [gruppenkonto(i), g.zahl]),
    n * f.lohn * c.arbeitsmarkt.abfindungMonate,
    "abfindung",
  );
}

/** Kündigungen, Entlassungen und Neueinstellungen für `m` Monate. */
export function arbeitsmarkt(z: Zustand, c: C, m: number) {
  const a = c.arbeitsmarkt;
  const alle = alleFirmen(z);
  const L = beschaeftigteGesamt(z);
  if (L > 0) z.lohnschnitt = alle.reduce((s, f) => s + f.lohn * f.personal, 0) / L;

  for (const f of alle) {
    const w = gefuehlterLohn(f, c);
    let rate = a.kuendigungProMonat * Math.min(6, (z.lohnschnitt / w) ** a.lohnElastizitaet);
    // Wer keinen Lohn bekommt, geht.
    if (f.rueckstand > 0.02) rate += 6 * Math.min(1, f.rueckstand * 4);
    const weg = Math.min(f.personal, runde(z, f.personal * (1 - Math.exp(-rate * m))));
    f.personal -= weg;
    f.zaehler.gekuendigt += weg;
    if (f.personal > f.ziel) {
      const zuViel = f.personal - f.ziel;
      // KI-Firmen bauen schrittweise ab, erst über Fluktuation
      if (f.besitzer && !f.auto.stellen) entlasse(z, c, f, zuViel);
      else if (zuViel > f.ziel * 0.05) entlasse(z, c, f, runde(z, zuViel * (1 - Math.exp(-a.entlassungstempo * m))));
    }
  }

  const offen = alle.map((f) => Math.max(0, f.ziel - f.personal));
  const V = offen.reduce((s, x) => s + x, 0);
  const U = Math.max(0, bevoelkerung(z) - beschaeftigteGesamt(z));
  if (V > 0 && U > 0) {
    const H = Math.min(V, U, a.matching * Math.sqrt(U * V) * m);
    const zug = alle.map((f, i) =>
      f.rueckstand > 0.02 ? 0 : (offen[i] ?? 0) * grenze(gefuehlterLohn(f, c) / z.lohnschnitt, 0.3, 2) ** a.lohnElastizitaet,
    );
    const zs = zug.reduce((s, x) => s + x, 0);
    let frei = Math.floor(U);
    if (zs > 0)
      alle.forEach((f, i) => {
        const n = Math.min(frei, offen[i] ?? 0, runde(z, (H * (zug[i] ?? 0)) / zs));
        if (n <= 0) return;
        const erste = f.personal === 0;
        f.personal += n;
        f.zaehler.eingestellt += n;
        frei -= n;
        if (erste) melde(z, f.besitzer, "gut", "Die ersten Beschäftigten haben angefangen.");
      });
  }
}
