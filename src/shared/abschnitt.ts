/** Selbst gezogene Frontabschnitte: welche Frontzellen liegen zwischen zwei Punkten? Simulation und Oberfläche rechnen gleich. */
import { KEIN_NACHBAR } from "./karte.ts";

/** Schritte entlang der Front ab `start`. Lücken von einer Zelle werden übersprungen. */
function entlang(nachbarn: ArrayLike<number>, front: ReadonlySet<number>, start: number): Map<number, number> {
  const weit = new Map([[start, 0]]);
  let ring = [start];
  let naechster: number[] = [];
  const besuche = (m: number, d: number, reihe: number[]) => {
    if (!front.has(m) || (weit.get(m) ?? Infinity) <= d) return;
    weit.set(m, d);
    reihe.push(m);
  };
  for (let d = 0; ring.length || naechster.length; d++) {
    const eins = naechster;
    const zwei: number[] = [];
    for (const i of ring) {
      if (weit.get(i) !== d) continue;
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nachbarn[e] as number;
        if (m === KEIN_NACHBAR) continue;
        besuche(m, d + 1, eins);
        for (let f = m * 6; f < m * 6 + 6; f++) {
          const w = nachbarn[f] as number;
          if (w !== KEIN_NACHBAR) besuche(w, d + 2, zwei);
        }
      }
    }
    ring = eins;
    naechster = zwei;
  }
  return weit;
}
/** Frontzellen von einem Punkt zum anderen, der Reihe nach. Leer, wenn die Front dazwischen abreißt. */
export function abschnitt(nachbarn: ArrayLike<number>, front: readonly number[], von: number, bis: number): number[] {
  const da = new Set(front);
  if (!da.has(von) || !da.has(bis)) return [];
  const a = entlang(nachbarn, da, von);
  const ganz = a.get(bis);
  if (ganz === undefined) return [];
  const b = entlang(nachbarn, da, bis);
  return front
    .filter((i) => (a.get(i) ?? Infinity) + (b.get(i) ?? Infinity) <= ganz + 2)
    .sort((x, y) => (a.get(x) as number) - (a.get(y) as number) || x - y);
}
/** Eine einzige Reihe von Frontzellen zwischen den Punkten, zum Zeichnen */
export function frontlinie(nachbarn: ArrayLike<number>, front: readonly number[], von: number, bis: number): number[] {
  const weit = entlang(nachbarn, new Set(front), von);
  if (!weit.has(bis)) return [];
  const l = [bis];
  for (let i = bis; i !== von; ) {
    const hier = weit.get(i) as number;
    let best = -1;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nachbarn[e] as number;
      if (m === KEIN_NACHBAR) continue;
      if (weit.get(m) === hier - 1) best = m;
      for (let f = m * 6; best < 0 && f < m * 6 + 6; f++) if (weit.get(nachbarn[f] as number) === hier - 2) best = nachbarn[f] as number;
      if (weit.get(m) === hier - 1) break;
    }
    if (best < 0) break;
    l.push(best);
    i = best;
  }
  return l;
}
/** Nächste Frontzelle zu einem Punkt. Zieht die Front weiter, wandern so die Enden des Abschnitts mit. */
export function naechste(front: readonly number[], punkt: number, km: (a: number, b: number) => number): number {
  let best = -1;
  let min = Infinity;
  for (const i of front) {
    const d = i === punkt ? -1 : km(i, punkt);
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return best;
}
