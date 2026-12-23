/** Friedensverträge: Aufbau und Wirkung auf die Karte. Server und Oberfläche rechnen mit derselben Funktion. */
import type { Karte } from "./karte.ts";

export interface Vertrag {
  /** Besetztes Land ohne eigene Vereinbarung: 0 zurück an den rechtmäßigen Staat, 1 wer es hält, behält es, 2 ungeklärt, bleibt besetzt */
  land: number;
  /** Regionen, die ganz an einen der beiden Staaten gehen: Region, Staat */
  regionen: [number, number][];
  /** Wer dem anderen `anteil` Prozent seiner Rüstung liefert und wie viele Tage. -1 = niemand */
  zahlt: number;
  anteil: number;
  tage: number;
  /** Staat, der für die Dauer des Friedens keinem Bündnis angehört, -1 = niemand */
  neutral: number;
  /** Sanktionen zwischen beiden fallen */
  handel: boolean;
  /** Friedenspflicht in Tagen */
  ruhe: number;
}
export const LAND = ["Besetztes Land kommt zurück", "Jeder behält, was er hält", "Die Front bleibt, der Status ist offen"] as const;
export const VERWALTUNG = ["Selbstverwaltung", "Militärverwaltung", "Harte Hand"] as const;

const zellenJe = new WeakMap<Karte, number[][]>();
export function regionZellen(k: Karte, region: number): readonly number[] {
  let m = zellenJe.get(k);
  if (!m) {
    m = k.regionen.map(() => []);
    for (let i = 0; i < k.n; i++) m[k.region[i] as number]?.push(i);
    zellenJe.set(k, m);
  }
  return m[region] ?? [];
}
/** Die Region mit der Hauptstadt eines Staats lässt sich nicht abtreten */
export const istHauptregion = (k: Karte, region: number, staat: number) => {
  const h = k.staaten[staat]?.haupt ?? -1;
  return h >= 0 && k.region[h] === region;
};
/**
 * Was der Vertrag an der Karte ändert: Zelle, neuer Besitzer, neuer rechtmäßiger Staat.
 * `besetzt` sind alle Zellen, die ein anderer hält als ihr rechtmäßiger Staat.
 */
export function wirkung(
  k: Karte,
  besitz: (i: number) => number,
  recht: (i: number) => number,
  besetzt: Iterable<number>,
  a: ReadonlySet<number>,
  b: ReadonlySet<number>,
  v: Vertrag,
): [number, number, number][] {
  const l: [number, number, number][] = [];
  const dabei = (s: number) => a.has(s) || b.has(s);
  const eigens = new Set(v.regionen.map((x) => x[0]));
  for (const [r, s] of v.regionen)
    for (const i of regionZellen(k, r)) {
      const [x, y] = [besitz(i), recht(i)];
      if (dabei(x) && dabei(y) && (x !== s || y !== s)) l.push([i, s, s]);
    }
  for (const i of besetzt) {
    const r = k.region[i] as number;
    const [x, y] = [besitz(i), recht(i)];
    if (eigens.has(r) || !((a.has(x) && b.has(y)) || (b.has(x) && a.has(y)))) continue;
    if (v.land === 0 || istHauptregion(k, r, y)) l.push([i, y, y]);
    else if (v.land === 1) l.push([i, x, x]);
  }
  return l;
}
