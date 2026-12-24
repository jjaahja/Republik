/** Kessel auf der Karte: schraffierte Fläche mit festem Rand und ein Schild zum Antippen. */
import type { Karte } from "../../shared/karte.ts";
import type { Rgb } from "./netz.ts";

export interface Kesselzeichen {
  id: number;
  zellen: readonly number[];
  /** Eigene oder verbündete Truppen sitzen fest */
  unser: boolean;
  brigaden: number;
  gewaehlt: boolean;
}
type Punkt = { x: number; y: number };
const TINTE = "#0b2a39";
const NOT = "#b3261e";
const FANG = "#0b5f92";
export const KESSELHOCH = 26;

export interface Kesselform {
  zeichen: Kesselzeichen;
  mitte: Rgb;
  flaechen: Rgb[][];
  rand: [Rgb, Rgb][];
}
/** Zellränder einmal in Punkte auf der Kugel umrechnen */
export function formeKessel(k: Karte, ecken: ArrayLike<number>, l: readonly Kesselzeichen[]): Kesselform[] {
  const p = (v: number): Rgb => {
    const q = [ecken[v * 3] as number, ecken[v * 3 + 1] as number, ecken[v * 3 + 2] as number] as Rgb;
    const n = Math.hypot(...q) || 1;
    return [q[0] / n, q[1] / n, q[2] / n];
  };
  return l.map((zeichen) => {
    const da = new Set(zeichen.zellen);
    const flaechen: Rgb[][] = [];
    const rand: [Rgb, Rgb][] = [];
    const s: Rgb = [0, 0, 0];
    for (const i of zeichen.zellen) {
      const f: Rgb[] = [];
      for (let e = 0; e < 6; e++) {
        const v = k.zellEcken[i * 6 + e] as number;
        const w = k.zellEcken[i * 6 + ((e + 1) % 6)] as number;
        const q = p(v);
        f.push(q);
        for (let c = 0; c < 3; c++) s[c] = (s[c] as number) + (q[c] as number);
        if (v !== w && !da.has(k.nachbarn[i * 6 + e] as number)) rand.push([q, p(w)]);
      }
      flaechen.push(f);
    }
    const n = Math.hypot(...s) || 1;
    return { zeichen, mitte: [s[0] / n, s[1] / n, s[2] / n], flaechen, rand };
  });
}

let muster: { art: string; m: CanvasPattern | null }[] = [];
/** Schräge Striche, damit die Fläche auch ohne Farbe auffällt */
function schraffur(s: CanvasRenderingContext2D, farbe: string): CanvasPattern | string {
  const da = muster.find((x) => x.art === farbe);
  if (da?.m) return da.m;
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const t = c.getContext("2d") as CanvasRenderingContext2D;
  t.strokeStyle = farbe;
  t.lineWidth = 3;
  t.globalAlpha = 0.55;
  t.beginPath();
  for (const x of [-16, 0, 16]) {
    t.moveTo(x, 16);
    t.lineTo(x + 16, 0);
  }
  t.stroke();
  const m = s.createPattern(c, "repeat");
  muster = [...muster.filter((x) => x.art !== farbe), { art: farbe, m }];
  return m ?? farbe;
}
export function zeichneKesselflaeche(s: CanvasRenderingContext2D, f: Kesselform, ort: (p: Rgb) => Punkt | null) {
  const farbe = f.zeichen.unser ? NOT : FANG;
  s.beginPath();
  for (const zelle of f.flaechen) {
    const q = zelle.map(ort);
    if (q.some((x) => !x)) continue;
    q.forEach((x, i) => {
      if (i) s.lineTo((x as Punkt).x, (x as Punkt).y);
      else s.moveTo((x as Punkt).x, (x as Punkt).y);
    });
    s.closePath();
  }
  s.fillStyle = schraffur(s, farbe);
  s.fill();
  s.beginPath();
  for (const [a, b] of f.rand) {
    const [x, y] = [ort(a), ort(b)];
    if (!x || !y) continue;
    s.moveTo(x.x, x.y);
    s.lineTo(y.x, y.y);
  }
  s.lineCap = "round";
  s.strokeStyle = "#ffffff";
  s.lineWidth = f.zeichen.gewaehlt ? 8 : 6;
  s.stroke();
  s.strokeStyle = farbe;
  s.lineWidth = f.zeichen.gewaehlt ? 4 : 3;
  s.stroke();
  s.lineCap = "butt";
}
export const kesseltext = (z: Kesselzeichen) => `Kessel ${z.unser ? "" : "~"}${z.brigaden}`;
export function zeichneKesselschild(s: CanvasRenderingContext2D, z: Kesselzeichen, x: number, y: number, b: number) {
  s.beginPath();
  s.roundRect(x - b / 2, y - KESSELHOCH / 2, b, KESSELHOCH, 6);
  s.fillStyle = z.unser ? NOT : FANG;
  s.strokeStyle = z.gewaehlt ? "#ffffff" : TINTE;
  s.lineWidth = z.gewaehlt ? 3 : 1.6;
  s.fill();
  s.stroke();
  s.fillStyle = "#ffffff";
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.font = '700 12.5px "Archivo Variable", sans-serif';
  s.fillText(kesseltext(z), x, y + 0.5);
}
