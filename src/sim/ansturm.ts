/**
 * Gemeinsamer Angriff aus mehreren Richtungen: Wer stellt sich vor welcher Seite des Ziels bereit?
 * Eigene Datei ohne den Rest der Simulation, damit die Vorschau im Browser dasselbe zeigt, was danach geschieht.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import type { Gebiet, Netz } from "./netz.ts";

export interface Stuermer {
  id: number;
  ort: number;
  /** Platz, den die Brigade an der Front braucht */
  breite: number;
}
export interface Ansturm {
  /** Weg je Brigade bis ins Ziel. Wer nicht hinkommt, fehlt. */
  wege: Map<number, number[]>;
  /** Längste Marschzeit bis zur Ausgangsstellung ohne Halt */
  stunden: number;
  /** Aus so vielen Zellen wird angegriffen */
  seiten: number;
}
/** tore: eigene Zellen neben dem Ziel. gebiet: wo die Brigaden bis dorthin marschieren dürfen */
export function planeAnsturm(
  c: SpielConfig,
  netz: Netz,
  gebiet: Gebiet,
  tore: readonly number[],
  ziel: number,
  br: readonly Stuermer[],
): Ansturm {
  const voll = new Map(tore.map((m) => [m, 0]));
  const belege = (m: number, b: Stuermer) => voll.set(m, (voll.get(m) as number) + b.breite / c.kampf.frontbreite);
  const wege = new Map<number, number[]>();
  for (const b of br)
    if (voll.has(b.ort)) {
      belege(b.ort, b);
      wege.set(b.id, [ziel]);
    }
  const fern = br.filter((b) => !voll.has(b.ort));
  const strecken = new Map<string, [stunden: number, weg: number[]]>();
  const orte = [...new Set(fern.map((b) => b.ort))];
  if (orte.length)
    for (const m of tore) {
      netz.feld([m], gebiet, { ziele: orte });
      for (const o of orte) if (netz.dauer(o) >= 0) strecken.set(`${o}:${m}`, [netz.dauer(o) / 10, netz.zurueck(o)]);
    }
  const naechstes = (b: Stuermer) => Math.min(...tore.map((m) => strecken.get(`${b.ort}:${m}`)?.[0] ?? Infinity));
  let stunden = 0;
  for (const b of fern.sort((x, y) => naechstes(x) - naechstes(y) || x.id - y.id)) {
    let best = -1;
    let min = Infinity;
    for (const m of tore) {
      const w = strecken.get(`${b.ort}:${m}`);
      const kosten = w ? w[0] + c.bewegung.richtungVorteil * (voll.get(m) as number) : Infinity;
      if (kosten < min) [min, best] = [kosten, m];
    }
    if (best < 0) continue;
    const [h, weg] = strecken.get(`${b.ort}:${best}`) as [number, number[]];
    belege(best, b);
    stunden = Math.max(stunden, h);
    wege.set(b.id, [...weg, ziel]);
  }
  return { wege, stunden, seiten: [...voll.values()].filter((x) => x > 0).length };
}
