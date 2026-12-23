/** Rechnet aus der Karte, was der Globus zeichnet: geglättete Ecken, Grenzen, Farben, Verkehrswege. */
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../../shared/karte.ts";

export interface Strecken {
  von: Int16Array;
  nach: Int16Array;
  art: Uint8Array;
  n: number;
}
export type Rgb = [number, number, number];

export const punkt = (b: number, l: number): Rgb => {
  const y = (b * Math.PI) / 180;
  const x = (l * Math.PI) / 180;
  return [Math.cos(y) * Math.sin(x), Math.sin(y), Math.cos(y) * Math.cos(x)];
};

/** Besucht jede Kante zwischen zwei Landzellen einmal: Zellen a und b, Ecken v und w. */
function kanten(k: Karte, f: (a: number, b: number, v: number, w: number) => void) {
  for (let i = 0; i < k.n; i++)
    for (let e = 0; e < 6; e++) {
      const n = k.nachbarn[i * 6 + e] as number;
      if (n === KEIN_NACHBAR || n < i) continue;
      f(i, n, k.zellEcken[i * 6 + e] as number, k.zellEcken[i * 6 + ((e + 1) % 6)] as number);
    }
}

/**
 * Sechseckgrenzen wären gezackt. Jede Ecke, durch die genau eine Grenze läuft, rückt deshalb zur Mitte
 * ihrer beiden Nachbarn auf der Grenze. Zellen und Grenzlinien benutzen dieselben Ecken und passen immer zusammen.
 */
export function glaetteEcken(k: Karte, kontrolle: Uint8Array): Int16Array {
  const n = k.ecken.length / 3;
  let p = Float32Array.from(k.ecken);
  const staat = new Int32Array(n * 3).fill(-1);
  const region = new Int32Array(n * 3).fill(-1);
  const merke = (f: Int32Array, v: number, w: number) => {
    for (const [x, y] of [
      [v, w],
      [w, v],
    ] as const)
      for (let i = x * 3; i < x * 3 + 3; i++)
        if (f[i] === -1) {
          f[i] = y;
          break;
        }
  };
  kanten(k, (a, b, v, w) => {
    if (kontrolle[a] !== kontrolle[b]) merke(staat, v, w);
    if (k.region[a] !== k.region[b]) merke(region, v, w);
  });
  for (let r = 0; r < 3; r++) {
    const q = p.slice();
    for (let v = 0; v < n; v++) {
      const f = staat[v * 3] !== -1 ? staat : region;
      const a = f[v * 3] as number;
      const b = f[v * 3 + 1] as number;
      if (a < 0 || b < 0 || f[v * 3 + 2] !== -1) continue;
      for (let i = 0; i < 3; i++)
        q[v * 3 + i] = 0.4 * (p[v * 3 + i] as number) + 0.3 * ((p[a * 3 + i] as number) + (p[b * 3 + i] as number));
    }
    p = q;
  }
  return Int16Array.from(p);
}

function strecken(l: number[], art: number[], p: Int16Array): Strecken {
  const n = art.length;
  const s: Strecken = { von: new Int16Array(n * 3), nach: new Int16Array(n * 3), art: Uint8Array.from(art), n };
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) {
      s.von[i * 3 + c] = p[(l[i * 2] as number) * 3 + c] as number;
      s.nach[i * 3 + c] = p[(l[i * 2 + 1] as number) * 3 + c] as number;
    }
  return s;
}
/** Art 0: Regionsgrenze, 1: Staatsgrenze */
export function grenzen(k: Karte, kontrolle: Uint8Array, p: Int16Array): Strecken {
  const l: number[] = [];
  const art: number[] = [];
  const staat: number[] = [];
  kanten(k, (a, b, v, w) => {
    if (kontrolle[a] !== kontrolle[b]) staat.push(v, w);
    else if (k.region[a] !== k.region[b]) {
      l.push(v, w);
      art.push(0);
    }
  });
  for (let i = 0; i < staat.length; i += 2) art.push(1);
  return strecken(l.concat(staat), art, p);
}
/** Umriss einer Zellmenge */
export function umriss(k: Karte, zellen: (i: number) => boolean, liste: number[], art: number, p: Int16Array, mitKueste = false): Strecken {
  const l: number[] = [];
  const a: number[] = [];
  for (const i of liste)
    for (let e = 0; e < 6; e++) {
      const n = k.nachbarn[i * 6 + e] as number;
      const v = k.zellEcken[i * 6 + e] as number;
      const w = k.zellEcken[i * 6 + ((e + 1) % 6)] as number;
      // Küsten zeichnet das Relief, dort wäre der Zellrand nur eine Zacke im Meer
      if (v === w || (n === KEIN_NACHBAR ? !mitKueste : zellen(n))) continue;
      l.push(v, w);
      a.push(art);
    }
  return strecken(l, a, p);
}
/** Art 0: Straße, 1: Fernstraße, 2: Schiene */
export function verkehr(k: Karte): Strecken {
  let m = new Float32Array(k.n * 3);
  for (let i = 0; i < k.n; i++) m.set(punkt(breite(k, i), laenge(k, i)), i * 3);
  // Wege laufen von Zellmitte zu Zellmitte. Damit sie nicht im Zickzack springen, rückt jeder Knoten zur Mitte seiner Nachbarn.
  for (let r = 0; r < 2; r++) {
    const q = m.slice();
    for (let i = 0; i < k.n; i++) {
      const alle = (k.strasse[i] as number) | (k.schiene[i] as number);
      let z = 0;
      const s = [0, 0, 0];
      for (let e = 0; e < 6; e++) {
        if (!(alle & (1 << e))) continue;
        const n = k.nachbarn[i * 6 + e] as number;
        for (let c = 0; c < 3; c++) s[c] = (s[c] as number) + (m[n * 3 + c] as number);
        z++;
      }
      if (z > 1) for (let c = 0; c < 3; c++) q[i * 3 + c] = 0.45 * (m[i * 3 + c] as number) + (0.55 * (s[c] as number)) / z;
    }
    m = q;
  }
  const mitten = Int16Array.from(m, (x) => Math.round(x * 32767));
  const l: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < k.n; i++)
    for (let e = 0; e < 6; e++) {
      const n = k.nachbarn[i * 6 + e] as number;
      if (n === KEIN_NACHBAR || n < i) continue;
      if ((k.fern[i] as number) & (1 << e)) l[1].push(i, n);
      else if ((k.strasse[i] as number) & (1 << e)) l[0].push(i, n);
      if ((k.schiene[i] as number) & (1 << e)) l[2].push(i, n);
    }
  const art = l.flatMap((x, a) => new Array<number>(x.length / 2).fill(a));
  return strecken(l.flat(), art, mitten);
}

// ---------- Farben ----------

const hex = (h: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as Rgb;
/** Klassische Atlasfarben. Nachbarstaaten bekommen nie dieselbe. */
const ATLAS = ["#e9a3a0", "#f0cf7a", "#a9cf8e", "#a7b7e2", "#eab183", "#8fcfc0", "#cda6d6", "#d3d27c"].map(hex);
export function staatsfarben(k: Karte): Rgb[] {
  const nb = k.staaten.map(() => new Set<number>());
  const zahl = new Array<number>(k.staaten.length).fill(0);
  kanten(k, (a, b) => {
    const x = k.kontrolle[a] as number;
    const y = k.kontrolle[b] as number;
    if (x !== y) {
      nb[x]?.add(y);
      nb[y]?.add(x);
    }
  });
  for (const s of k.kontrolle) zahl[s] = (zahl[s] ?? 0) + 1;
  const wahl = new Array<number>(k.staaten.length).fill(-1);
  const benutzt = ATLAS.map(() => 0);
  const reihe = k.staaten.map((_, i) => i).sort((a, b) => (zahl[b] ?? 0) - (zahl[a] ?? 0));
  for (const s of reihe) {
    const weg = new Set([...(nb[s] ?? [])].map((x) => wahl[x]));
    const frei = ATLAS.map((_, i) => i).filter((i) => !weg.has(i));
    const f = (frei.length ? frei : [0]).sort((a, b) => (benutzt[a] ?? 0) - (benutzt[b] ?? 0))[0] as number;
    wahl[s] = f;
    benutzt[f] = (benutzt[f] ?? 0) + 1;
  }
  return wahl.map((w) => ATLAS[w] as Rgb);
}
export const GELAENDEFARBE: Record<string, string> = {
  flachland: "#dbe3a4",
  huegel: "#d3b483",
  gebirge: "#a3806b",
  wald: "#7fae78",
  stadt: "#cf5b4a",
  wueste: "#f3dc9b",
  sumpf: "#7fb7ae",
  tundra: "#c3c6b4",
  eis: "#eef6fa",
};
/** Einwohner je Zelle, eine Farbe von hell nach dunkel. Eine Zelle misst rund 1.770 km². */
export const DICHTE: { ab: number; farbe: string; text: string }[] = [
  { ab: 0, farbe: "#f7f6f2", text: "unter 1" },
  { ab: 1, farbe: "#eedfe6", text: "1 bis 10" },
  { ab: 10, farbe: "#dcb7c9", text: "10 bis 50" },
  { ab: 50, farbe: "#c086a5", text: "50 bis 200" },
  { ab: 200, farbe: "#97507a", text: "200 bis 1.000" },
  { ab: 1000, farbe: "#5e2350", text: "über 1.000" },
];
export const ZELLE_KM2 = 1770;
export const dichteStufe = (menschen: number) => {
  const d = menschen / ZELLE_KM2;
  let s = 0;
  while (s + 1 < DICHTE.length && d >= (DICHTE[s + 1]?.ab ?? 0)) s++;
  return s;
};
export const farbeVon = hex;

/** Kräftig an der Staatsgrenze, zart im Landesinneren: Abstand zur Grenze je Zelle, an den Ecken gemittelt. */
export function grenzsaum(k: Karte, kontrolle: Uint8Array): Uint8Array {
  const abstand = new Uint8Array(k.n).fill(255);
  let rand: number[] = [];
  kanten(k, (a, b) => {
    if (kontrolle[a] === kontrolle[b]) return;
    for (const x of [a, b])
      if (abstand[x]) {
        abstand[x] = 0;
        rand.push(x);
      }
  });
  for (let d = 1; rand.length && d < 12; d++) {
    const neu: number[] = [];
    for (const i of rand)
      for (let e = 0; e < 6; e++) {
        const n = k.nachbarn[i * 6 + e] as number;
        if (n !== KEIN_NACHBAR && abstand[n] === 255) {
          abstand[n] = d;
          neu.push(n);
        }
      }
    rand = neu;
  }
  const kraft = (d: number) => 0.62 + 0.38 * Math.exp(-d / 1.6);
  const summe = new Float32Array(k.ecken.length / 3);
  const zahl = new Uint8Array(k.ecken.length / 3);
  for (let i = 0; i < k.n; i++)
    for (let e = 0; e < 6; e++) {
      const v = k.zellEcken[i * 6 + e] as number;
      summe[v] = (summe[v] as number) + kraft(abstand[i] as number);
      zahl[v] = (zahl[v] as number) + 1;
    }
  const mittel = (v: number, sonst: number) => (zahl[v] ? (summe[v] as number) / (zahl[v] as number) : sonst);
  const r = new Uint8Array(k.zellEcken.length + k.randEcken.length);
  for (let i = 0; i < k.zellEcken.length; i++) r[i] = Math.round(255 * mittel(k.zellEcken[i] as number, 0.6));
  for (let i = 0; i < k.randEcken.length; i++)
    r[k.zellEcken.length + i] = Math.round(
      255 * mittel(k.randEcken[i] as number, kraft(abstand[k.randZelle[Math.floor(i / 6)] as number] as number)),
    );
  return r;
}
