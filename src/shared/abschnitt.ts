/** Geometrie der Fronten und gezeichneten Linien auf dem Zellnetz. Simulation und Oberfläche rechnen gleich. */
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

/** Zusammenhängende Stücke einer Zellmenge, Lücken von einer Zelle zählen als verbunden */
export function stuecke(nachbarn: ArrayLike<number>, zellen: readonly number[]): number[][] {
  const offen = new Set(zellen);
  const l: number[][] = [];
  for (const i of zellen) {
    if (!offen.has(i)) continue;
    const da = [...entlang(nachbarn, offen, i).keys()];
    for (const x of da) offen.delete(x);
    l.push(da);
  }
  return l;
}
/** Weitestes Ende von einer Zelle aus */
function ende(weit: ReadonlyMap<number, number>): number {
  let best = -1;
  let max = -1;
  for (const [i, d] of weit)
    if (d > max || (d === max && i < best)) {
      max = d;
      best = i;
    }
  return best;
}
/** Ein Stück der Länge nach geordnet, von einem Ende zum anderen. Ein Ring wird einmal rundherum gelaufen. */
function ordneStueck(nachbarn: ArrayLike<number>, zellen: readonly number[]): number[] {
  if (zellen.length < 3) return [...zellen].sort((x, y) => x - y);
  const da = new Set(zellen);
  const a = ende(entlang(nachbarn, da, Math.min(...zellen)));
  const weit = entlang(nachbarn, da, a);
  const b = ende(weit);
  const pfad = frontlinie(nachbarn, zellen, a, b).reverse();
  const platz = new Map(pfad.map((i, j) => [i, j]));
  // Was neben dem Pfad liegt, gehört zu dessen nächster Zelle
  const haenge = (von: readonly number[]) => {
    const neu: number[] = [];
    for (const i of von)
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nachbarn[e] as number;
        if (m === KEIN_NACHBAR || !da.has(m) || platz.has(m)) continue;
        platz.set(m, (platz.get(i) as number) + 0.01);
        neu.push(m);
      }
    return neu;
  };
  haenge(pfad);
  for (const s of stuecke(
    nachbarn,
    zellen.filter((i) => !platz.has(i)),
  )) {
    let [min, max, nah] = [Infinity, -1, 0];
    for (const i of s)
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nachbarn[e] as number;
        if (m === KEIN_NACHBAR) continue;
        for (let f = m * 6 - 1; f < m * 6 + 6; f++) {
          const p = platz.get(f < m * 6 ? m : (nachbarn[f] as number));
          if (p === undefined || p >= pfad.length) continue;
          if (p > max) max = p;
          if (p < min) [min, nah] = [p, i];
        }
      }
    // Berührt das Stück beide Enden, ist die Front ein Ring: Es kommt auf dem Rückweg dran
    const ring = s.length > 3 && max - min > pfad.length * 0.6;
    const tief = entlang(nachbarn, new Set(s), nah || (s[0] as number));
    for (const i of s)
      platz.set(i, ring ? pfad.length * 2 - (weit.get(i) as number) : (max < 0 ? pfad.length : min) + 0.02 + (tief.get(i) ?? 0) / 1000);
  }
  return [...zellen].sort((x, y) => (platz.get(x) as number) - (platz.get(y) as number) || x - y);
}
/** Alle Zellen der Länge nach, Stück an Stück. So lässt sich eine Front in zusammenhängende Teile schneiden. */
export function reihe(nachbarn: ArrayLike<number>, zellen: readonly number[], km: (a: number, b: number) => number): number[] {
  const offen = stuecke(nachbarn, zellen).map((s) => ordneStueck(nachbarn, s));
  const l = offen.shift() ?? [];
  while (offen.length) {
    // Das nächste Stück schließt an dem Ende an, das am nächsten liegt
    let best = { km: Infinity, j: 0, vorn: false, um: false };
    offen.forEach((s, j) => {
      const [p, q] = [s[0] as number, s.at(-1) as number];
      const [v, h] = [l[0] as number, l.at(-1) as number];
      for (const [d, vorn, um] of [
        [km(h, p), false, false],
        [km(h, q), false, true],
        [km(v, q), true, false],
        [km(v, p), true, true],
      ] as const)
        if (d < best.km) best = { km: d, j, vorn, um };
    });
    const s = offen.splice(best.j, 1)[0] as number[];
    if (best.um) s.reverse();
    if (best.vorn) l.unshift(...s);
    else l.push(...s);
  }
  return l;
}
/** Verbindet gezeichnete Punkte zu einer Zellenkette. Wasser dazwischen wird übersprungen. */
export function kette(nachbarn: ArrayLike<number>, punkte: readonly number[], km: (a: number, b: number) => number): number[] {
  const da = new Set<number>();
  punkte.forEach((ziel, j) => {
    let i = j ? (punkte[j - 1] as number) : ziel;
    da.add(i);
    while (i !== ziel) {
      let best = -1;
      let min = km(i, ziel);
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nachbarn[e] as number;
        if (m === KEIN_NACHBAR) continue;
        const d = m === ziel ? -1 : km(m, ziel);
        if (d < min) {
          min = d;
          best = m;
        }
      }
      i = best < 0 ? ziel : best;
      da.add(i);
    }
  });
  return [...da];
}
/** Frontzellen entlang gezeichneter Punkte. Ein Punkt meint das ganze zusammenhängende Stück. */
export function frontstueck(
  nachbarn: ArrayLike<number>,
  front: readonly number[],
  punkte: readonly number[],
  km: (a: number, b: number) => number,
): number[] {
  const an = [...new Set(punkte.map((p) => naechste(front, p, km)))].filter((i) => i >= 0);
  if (an.length < 2) return an.length ? (stuecke(nachbarn, front).find((s) => s.includes(an[0] as number)) ?? []) : [];
  const da = new Set<number>();
  an.forEach((p, j) => {
    if (!j) return;
    const teil = abschnitt(nachbarn, front, an[j - 1] as number, p);
    for (const i of teil.length ? teil : [an[j - 1] as number, p]) da.add(i);
  });
  return [...da];
}
/** Teilt eine geordnete Reihe lückenlos nach Gewicht. Liefert je Zelle die Nummer des Teils, jeder bekommt mindestens eine. */
export function schneide(laenge: number, gewichte: readonly number[]): number[] {
  const n = gewichte.length;
  const summe = gewichte.reduce((s, x) => s + x, 0) || 1;
  const l: number[] = [];
  let bisher = 0;
  gewichte.forEach((g, j) => {
    bisher += g;
    const bis = Math.max(l.length + 1, Math.min(laenge - (n - 1 - j), Math.round((bisher / summe) * laenge)));
    while (l.length < bis && l.length < laenge) l.push(j);
  });
  return l;
}
