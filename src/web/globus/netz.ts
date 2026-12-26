/** Rechnet aus der Karte, was der Globus zeichnet: geglättete Ecken, Grenzen, Farben, Verkehrswege. */
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../../shared/karte.ts";

export interface Strecken {
  von: Int16Array;
  nach: Int16Array;
  art: Uint8Array;
  n: number;
}
export type Rgb = [number, number, number];
/** Wie ein Staat zum eigenen steht */
export const NEUTRAL = 0;
export const ICH = 1;
export const FREUND = 2;
/** Verbündete in gemeinsamen Operationen, passend zum Grün ihrer Zeichen */
export const PARTNERFARBE = "#0c6e52";
export const FEIND = 3;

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

const RUNDEN = 3;
/**
 * Sechseckgrenzen wären gezackt. Jede Ecke, durch die genau eine Grenze läuft, rückt deshalb zur Mitte
 * ihrer beiden Nachbarn auf der Grenze. Zellen und Grenzlinien benutzen dieselben Ecken und passen immer zusammen.
 * Wechselt eine Zelle den Besitzer, wird nur die Umgebung neu geglättet.
 */
export class Umrisse {
  /** Geglättete Ecken, je drei Zahlen */
  readonly ecken: Int16Array;
  private staat: Int32Array;
  private region: Int32Array;
  private k: Karte;
  private besitz: Uint8Array;
  private hilf: Float32Array;
  private neu: Float32Array;

  constructor(k: Karte, besitz: Uint8Array) {
    this.k = k;
    this.besitz = besitz;
    this.staat = new Int32Array(k.ecken.length).fill(-1);
    this.region = new Int32Array(k.ecken.length).fill(-1);
    kanten(k, (a, b, v, w) => {
      if (besitz[a] !== besitz[b]) {
        merke(this.staat, v, w);
        merke(this.staat, w, v);
      }
      if (k.region[a] !== k.region[b]) {
        merke(this.region, v, w);
        merke(this.region, w, v);
      }
    });
    this.hilf = Float32Array.from(k.ecken);
    this.neu = this.hilf.slice();
    const alle = Uint32Array.from({ length: k.ecken.length / 3 }, (_, i) => i);
    this.glaette(alle);
    this.ecken = Int16Array.from(this.hilf);
  }
  /** Rechnet drei Runden für die genannten Ecken, Ergebnis steht in `hilf` */
  private glaette(l: Iterable<number> & { length?: number }) {
    const { staat, region, neu } = this;
    for (let r = 0; r < RUNDEN; r++) {
      const p = this.hilf;
      for (const v of l) {
        const f = staat[v * 3] !== -1 ? staat : region;
        const a = f[v * 3] as number;
        const b = f[v * 3 + 1] as number;
        const fest = a < 0 || b < 0 || f[v * 3 + 2] !== -1;
        for (let i = 0; i < 3; i++)
          neu[v * 3 + i] = fest
            ? (p[v * 3 + i] as number)
            : 0.4 * (p[v * 3 + i] as number) + 0.3 * ((p[a * 3 + i] as number) + (p[b * 3 + i] as number));
      }
      for (const v of l) for (let i = v * 3; i < v * 3 + 3; i++) p[i] = neu[i] as number;
    }
  }
  /** Nach Besitzwechseln aufrufen. Liefert alle Zellen, deren Ecken sich bewegt haben können. */
  aendere(zellen: readonly number[]): number[] {
    const { k, besitz, staat, hilf } = this;
    const ring = (von: Iterable<number>, tiefe: number) => {
      const da = new Set(von);
      let rand = [...da];
      for (let t = 0; t < tiefe; t++) {
        const n: number[] = [];
        for (const i of rand)
          for (let e = i * 6; e < i * 6 + 6; e++) {
            const m = k.nachbarn[e] as number;
            if (m === KEIN_NACHBAR || da.has(m)) continue;
            da.add(m);
            n.push(m);
          }
        rand = n;
      }
      return da;
    };
    const eckenVon = (l: Iterable<number>) => {
      const s = new Set<number>();
      for (const i of l) for (let e = i * 6; e < i * 6 + 6; e++) s.add(k.zellEcken[e] as number);
      return s;
    };
    const kern = eckenVon(zellen);
    for (const v of kern) staat.fill(-1, v * 3, v * 3 + 3);
    const nah = ring(zellen, 1);
    for (const i of nah)
      for (let e = 0; e < 6; e++) {
        const m = k.nachbarn[i * 6 + e] as number;
        if (m === KEIN_NACHBAR || besitz[i] === besitz[m] || (m < i && nah.has(m))) continue;
        const v = k.zellEcken[i * 6 + e] as number;
        const w = k.zellEcken[i * 6 + ((e + 1) % 6)] as number;
        if (kern.has(v)) merke(staat, v, w);
        if (kern.has(w)) merke(staat, w, v);
      }
    // Eine Änderung wirkt je Runde eine Ecke weit. Der Rand der Umgebung rechnet falsch und wird nicht übernommen.
    const innen = ring(nah, 2);
    const weit = eckenVon(ring(innen, 3));
    for (const v of weit) for (let i = v * 3; i < v * 3 + 3; i++) hilf[i] = k.ecken[i] as number;
    this.glaette(weit);
    for (const v of eckenVon(innen)) for (let i = v * 3; i < v * 3 + 3; i++) this.ecken[i] = hilf[i] as number;
    return [...innen];
  }
}
/** Trägt eine Nachbarecke auf der Grenze ein, höchstens drei je Ecke */
function merke(f: Int32Array, v: number, w: number) {
  for (let i = v * 3; i < v * 3 + 3; i++)
    if (f[i] === -1 || f[i] === w) {
      f[i] = w;
      return;
    }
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
/** Stück Front: unsere Zelle, die des Gegners, zwei Ecken */
export type Frontkante = readonly [hier: number, dort: number, v: number, w: number];
/** Wohin sich die Front an dieser Stelle bewegt: 1 vorwärts, -1 zurück, 0 ruhig */
export type Bewegung = (hier: number, dort: number) => -1 | 0 | 1;
/** Kanten zwischen uns und dem Gegner */
export function frontkanten(k: Karte, besitz: Uint8Array, seite: (staat: number) => number): Frontkante[] {
  const l: Frontkante[] = [];
  kanten(k, (a, b, v, w) => {
    if (besitz[a] === besitz[b]) return;
    const x = seite(besitz[a] as number);
    const y = seite(besitz[b] as number);
    if (y === FEIND && (x === ICH || x === FREUND)) l.push([a, b, v, w]);
    else if (x === FEIND && (y === ICH || y === FREUND)) l.push([b, a, v, w]);
  });
  return l;
}
/** Art 0: dunkler Saum, 1: ruhig, 2: Wir rücken vor, 3: Wir weichen */
export function frontlinien(l: readonly Frontkante[], lage: Bewegung, p: Int16Array): Strecken {
  const ecken = l.flatMap(([, , v, w]) => [v, w]);
  const art = l.map(([hier, dort]) => [1, 2, 3].at(lage(hier, dort)) as number);
  // -1 trifft den letzten Eintrag, 0 den ersten
  return strecken(ecken.concat(ecken), [...new Array<number>(l.length).fill(0), ...art], p);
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
/** Ruhige Erdtöne. Blau fehlt mit Absicht, es gehört dem eigenen Staat. Nachbarn bekommen nie dieselbe Farbe. */
const ATLAS = ["#d9b98a", "#c7a07f", "#a9b98c", "#b79ab4", "#d6cba0", "#8fa88f", "#c9b0a6", "#a89a86"].map(hex);
/** Lagekarten zeigen eigene Kräfte blau, Verbündete verwandt, Feinde rot. Reihenfolge: neutral, ich, Freund, Feind */
export const SEITENFARBE = ["#d6cba0", "#55a9d4", "#8fcfc6", "#d8705a"].map(hex);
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
  flachland: "#c9cf96",
  huegel: "#c2a877",
  gebirge: "#94796a",
  wald: "#5f9270",
  stadt: "#d9614c",
  wueste: "#ecd3a0",
  sumpf: "#5fa39c",
  tundra: "#b4bcae",
  eis: "#f1f7f9",
};
/** Einwohner je Zelle als Stadtlichter: je dichter, desto heller. Eine Zelle misst rund 1.770 km². */
export const DICHTE: { ab: number; farbe: string; text: string }[] = [
  { ab: 0, farbe: "#1c3a46", text: "unter 1" },
  { ab: 1, farbe: "#364a49", text: "1 bis 10" },
  { ab: 10, farbe: "#6b6047", text: "10 bis 50" },
  { ab: 50, farbe: "#ac8044", text: "50 bis 200" },
  { ab: 200, farbe: "#ecb455", text: "200 bis 1.000" },
  { ab: 1000, farbe: "#fff3cf", text: "über 1.000" },
];
export const NACHTLAND = hex("#21404c");
export const ZELLE_KM2 = 1770;
export const dichteStufe = (menschen: number) => {
  const d = menschen / ZELLE_KM2;
  let s = 0;
  while (s + 1 < DICHTE.length && d >= (DICHTE[s + 1]?.ab ?? 0)) s++;
  return s;
};
export const farbeVon = hex;
/** So viel vom Bedarf kommt an. Hell heißt gut versorgt. */
export const VERSORGUNG: { ab: number; farbe: string; text: string }[] = [
  { ab: 0, farbe: "#7a2f35", text: "unter 20 %" },
  { ab: 0.2, farbe: "#a8573a", text: "20 bis 40 %" },
  { ab: 0.4, farbe: "#b98a45", text: "40 bis 60 %" },
  { ab: 0.6, farbe: "#8fa968", text: "60 bis 80 %" },
  { ab: 0.8, farbe: "#bfe6c0", text: "über 80 %" },
];

/** Planspiel: 1 bis 4 gewonnen, 5 bis 8 verloren, jeweils von selten bis fast immer */
export const VORHERSAGE = ["#ddd6ef", "#ac9ad8", "#7859b8", "#46298a", "#efd3a8", "#dda45f", "#b56a2a", "#7a3c10"];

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
  const kraft = (d: number) => 0.72 + 0.28 * Math.exp(-d / 1.8);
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

// ---------- Ländernamen ----------

/** Ein Name, der gebogen durch sein Land läuft. Alle Maße in Erdradien. */
export interface Schriftzug {
  /** Höhe der Schrift */
  hoch: number;
  mitte: Rgb;
  /** Kleines Stück neben der Mitte in Schreibrichtung, misst den Maßstab */
  neben: Rgb;
  /** Je Buchstabe Ort und ein Punkt etwas weiter in Schreibrichtung */
  buchstaben: { z: string; p: Rgb; q: Rgb }[];
}
const ZELLFLAECHE = ZELLE_KM2 / 6371 ** 2;
export const SCHRIFTPROBE = 100;
/**
 * Legt einen Namen in die Form seines Lands: Hauptachse der Zellen als Richtung, eine Parabel als Biegung,
 * die Dicke des Lands als Schriftgröße. `messe` liefert die Breite eines Buchstabens bei 100 Punkt.
 */
export function schriftzug(k: Karte, zellen: number[], name: string, messe: (z: string) => number): Schriftzug | null {
  if (!zellen.length) return null;
  const orte = zellen.map((i) => punkt(breite(k, i), laenge(k, i)));
  const c = [0, 1, 2].map((a) => orte.reduce((s, p) => s + (p[a] as number), 0)) as Rgb;
  const lc = Math.hypot(...c);
  for (let a = 0; a < 3; a++) c[a] = (c[a] as number) / lc;
  const le = Math.hypot(c[2], c[0]) || 1;
  const ost: Rgb = [c[2] / le, 0, -c[0] / le];
  const nord: Rgb = [c[1] * ost[2], c[2] * ost[0] - c[0] * ost[2], -c[1] * ost[0]];
  const mal = (a: Rgb, b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const xy = orte.map((p) => {
    const t = Math.max(0.2, mal(p, c));
    return [mal(p, ost) / t, mal(p, nord) / t] as const;
  });
  let xx = 0;
  let yy = 0;
  let xyS = 0;
  for (const [x, y] of xy) {
    xx += x * x;
    yy += y * y;
    xyS += x * y;
  }
  // Rundliche Länder bleiben waagerecht, längliche geben die Richtung vor
  const gestreckt = Math.hypot(xx - yy, 2 * xyS) / (xx + yy + 1e-12);
  const w = Math.max(-1.25, Math.min(1.25, 0.5 * Math.atan2(2 * xyS, xx - yy) * Math.min(1, Math.max(0, (gestreckt - 0.15) / 0.3))));
  const cos = Math.cos(w);
  const sin = Math.sin(w);
  const uv = xy.map(([x, y]) => [x * cos + y * sin, y * cos - x * sin] as const).sort((a, b) => a[0] - b[0]);
  const n = uv.length;
  const halbe = Math.sqrt(ZELLFLAECHE) / 2;
  const u0 = (uv[Math.floor(n * 0.04)]?.[0] ?? 0) - halbe;
  const u1 = (uv[Math.min(n - 1, Math.floor(n * 0.96))]?.[0] ?? 0) + halbe;
  const um = (u0 + u1) / 2;
  const lang = (u1 - u0) * 0.88;
  // Ausgleichsparabel v = a + b t + c t², t ab der Mitte
  const S = [0, 0, 0, 0, 0];
  const T = [0, 0, 0];
  for (const [u, v] of uv) {
    const t = (u - um) / lang;
    for (let i = 0; i < 5; i++) S[i] = (S[i] as number) + t ** i;
    for (let i = 0; i < 3; i++) T[i] = (T[i] as number) + v * t ** i;
  }
  const [s0, s1, s2, s3, s4] = S as [number, number, number, number, number];
  const [t0, t1, t2] = T as [number, number, number];
  const det = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
  let a = t0 / s0;
  let b = 0;
  let q = 0;
  if (n > 12 && Math.abs(det) > 1e-9) {
    a = (t0 * (s2 * s4 - s3 * s3) - s1 * (t1 * s4 - s3 * t2) + s2 * (t1 * s3 - s2 * t2)) / det;
    b = (s0 * (t1 * s4 - s3 * t2) - t0 * (s1 * s4 - s3 * s2) + s2 * (s1 * t2 - t1 * s2)) / det;
    q = (s0 * (s2 * t2 - t1 * s3) - s1 * (s1 * t2 - t1 * s2) + t0 * (s1 * s3 - s2 * s2)) / det;
    const biegung = Math.max(-0.38, Math.min(0.38, q / lang)) * lang;
    a += (q - biegung) / 12;
    q = biegung;
    b = Math.max(-0.3, Math.min(0.3, b / lang)) * lang;
  }
  // Dicke quer zur Schrift: Fläche je Abschnitt, das dünne Drittel zählt
  const faecher = new Array<number>(9).fill(0);
  for (const [u] of uv) {
    const f = Math.floor(((u - um) / lang + 0.5) * 9);
    if (f >= 0 && f < 9) faecher[f] = (faecher[f] as number) + 1;
  }
  const dick = ((faecher.sort((x, y) => x - y)[3] as number) * ZELLFLAECHE) / (lang / 9);

  const gross = name.toLocaleUpperCase("de");
  const woerter = gross.split(" ");
  let zeilen = [gross];
  let hoch = 0;
  const breit = (t: string) => [...t].reduce((s, z) => s + messe(z) / SCHRIFTPROBE + 0.06, 0);
  for (let m = 1; m < 2 ** (woerter.length - 1) + 1 && woerter.length < 7; m++) {
    const v: string[] = [woerter[0] as string];
    for (let i = 1; i < woerter.length; i++)
      if ((m - 1) & (1 << (i - 1))) v.push(woerter[i] as string);
      else v[v.length - 1] += ` ${woerter[i]}`;
    if (v.length > 3) continue;
    const h = Math.min(lang / Math.max(...v.map(breit)), (Math.max(dick, halbe * 1.6) * 0.62) / (v.length * 1.15), 0.075);
    if (h > hoch * 1.12) {
      hoch = h;
      zeilen = v;
    }
  }
  const aufKugel = (t: number, quer: number): Rgb => {
    const u = um + t * lang;
    const v = a + b * t + q * t * t + quer;
    const x = u * cos - v * sin;
    const y = u * sin + v * cos;
    const p = [0, 1, 2].map((i) => (c[i] as number) + (ost[i] as number) * x + (nord[i] as number) * y) as Rgb;
    const l = Math.hypot(...p);
    return [p[0] / l, p[1] / l, p[2] / l];
  };
  const buchstaben: Schriftzug["buchstaben"] = [];
  zeilen.forEach((zeile, nr) => {
    const l = [...zeile];
    const w = l.map((z) => (messe(z) / SCHRIFTPROBE) * hoch);
    const summe = w.reduce((x, y) => x + y, 0);
    // Sperren, bis der Name das Land füllt, aber nie so weit, dass er auseinanderfällt
    const luft = Math.max(0.04 * hoch, Math.min(0.75 * hoch, (lang * 0.92 - summe) / Math.max(1, l.length - 1)));
    let t = -(summe + luft * (l.length - 1)) / 2;
    const quer = ((zeilen.length - 1) / 2 - nr) * hoch * 1.2;
    l.forEach((z, i) => {
      const m = (t + (w[i] as number) / 2) / lang;
      if (z !== " ") buchstaben.push({ z, p: aufKugel(m, quer), q: aufKugel(m + hoch / lang / 2, quer) });
      t += (w[i] as number) + luft;
    });
  });
  return { hoch, mitte: aufKugel(0, 0), neben: aufKugel(0.01 / lang, 0), buchstaben };
}
