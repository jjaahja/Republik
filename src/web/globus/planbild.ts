/** Schlachtplan auf der Karte: Frontstreifen je Armee, gezeichnete Linien mit Fortschritt, Griffe zum Ziehen. */
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../../shared/karte.ts";
import { punkt, type Rgb } from "./netz.ts";
import { GUT, SCHLECHT } from "./zeichen.ts";

export interface Streifeneingabe {
  armee: number;
  name: string;
  farbe: string;
  zellen: readonly number[];
  gewaehlt: boolean;
  /** Steht in dieser Nachbarzelle der Gegner? */
  gegen: (zelle: number) => boolean;
  /** Bewegung an diesem Stück: 1 vorwärts, -1 zurück, 0 ruhig */
  lage: (hier: number, dort: number) => number;
}
export interface Linieneingabe {
  /** entwurf und keil: gerade gezeichnet, noch nicht übernommen */
  art: "angriff" | "rueckfall" | "entwurf" | "keil";
  farbe: string;
  gewaehlt: boolean;
  zellen: readonly number[];
  /** Je Zelle: schon in unserer Hand */
  genommen: readonly boolean[];
  text: string;
}
export interface Fronteingabe {
  zellen: readonly number[];
  gegen: (zelle: number) => boolean;
  krieg: boolean;
  gewaehlt: boolean;
}
/** Geplanter Einsatz von Luftwaffe, Fernwaffen oder Flotte */
export interface Planzeichen {
  ort: readonly [number, number];
  /** Fernschlag: Fadenkreuz am Ziel, sonst nur das Schild */
  ziel: boolean;
  /** Das Schild steht neben dem Punkt und lässt ihn frei */
  neben?: boolean;
  farbe: string;
  text: string;
  gewaehlt: boolean;
}
/** Griff, der sich ziehen lässt */
export interface Griffzeichen {
  zelle: number;
  /** ende und grenze sitzen auf der Frontlinie, die anderen frei auf ihrer Zelle. rand: Ende einer gezeichneten Linie */
  art: "ende" | "grenze" | "ziel" | "treff" | "linie" | "rand";
  gewaehlt?: boolean;
  /** Gerade nicht zu sehen */
  weg?: boolean;
  /** Armeen, zwischen denen die Grenze liegt */
  armeen?: readonly [number, number];
}
/** Stück Front in einer Farbe mit einer kurzen Angabe in der Mitte */
export interface Stufeneingabe {
  zellen: readonly number[];
  gegen: (zelle: number) => boolean;
  farbe: string;
  text: string;
}
export interface Eingabe {
  streifen: Streifeneingabe[];
  linien: Linieneingabe[];
  griffe: Griffzeichen[];
  /** Aussicht je Stück Front */
  stufen?: Stufeneingabe[];
  /** Wählbare Fronten, solange man eine sucht */
  fronten: Fronteingabe[];
  zeichen: Planzeichen[];
}
type Kante = readonly [Rgb, Rgb, number];
type Punkt = { x: number; y: number };
export interface Planform {
  streifen: { e: Streifeneingabe; kanten: Kante[]; mitte: Rgb }[];
  linien: { e: Linieneingabe; punkte: Rgb[]; bruch: boolean[]; mitte: Rgb }[];
  griffe: { e: Griffzeichen; p: Rgb }[];
  stufen: { e: Stufeneingabe; kanten: Kante[]; mitte: Rgb }[];
  fronten: { e: Fronteingabe; kanten: Kante[] }[];
  zeichen: { e: Planzeichen; p: Rgb }[];
}
export const LEERER_PLAN: Eingabe = { streifen: [], linien: [], griffe: [], fronten: [], zeichen: [] };
const TINTE = "#0b2a39";
const SCHRIFT = '"Archivo Variable", sans-serif';
export const SCHILDHOCH = 20;
/** So weit neben einem Griff darf man noch zugreifen, in Bildpunkten */
export const GRIFFWEITE = 28;

const einheit = (p: readonly number[]): Rgb => {
  const n = Math.hypot(p[0] as number, p[1] as number, p[2] as number) || 1;
  return [(p[0] as number) / n, (p[1] as number) / n, (p[2] as number) / n];
};
const summe = (l: readonly Rgb[]): Rgb => einheit([0, 1, 2].map((c) => l.reduce((s, p) => s + (p[c] as number), 0)));
const naehe = (p: Rgb, q: Rgb) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
/** Der Punkt der Reihe, der ihrer Mitte am nächsten liegt */
const mitteVon = (l: readonly Rgb[]): Rgb => {
  const m = summe(l);
  return l.reduce((best, p) => (naehe(p, m) > naehe(best, m) ? p : best), l[0] ?? [0, 0, 1]);
};
/** Glättet die Zacken des Zellnetzes, ohne die Enden zu bewegen */
function glatt(l: Rgb[], bruch: readonly boolean[]): Rgb[] {
  let p = l;
  for (let n = 0; n < 2; n++)
    p = p.map((x, i) =>
      !i || i === p.length - 1 || bruch[i] || bruch[i + 1]
        ? x
        : einheit([0, 1, 2].map((c) => ((p[i - 1] as Rgb)[c] as number) + 2 * (x[c] as number) + ((p[i + 1] as Rgb)[c] as number))),
    );
  return p;
}
/** Rechnet Zellen in Punkte auf der Kugel um, einmal je Änderung statt je Bild */
export function formePlan(k: Karte, ecken: ArrayLike<number>, e: Eingabe): Planform {
  const ecke = (v: number) => einheit([ecken[v * 3] as number, ecken[v * 3 + 1] as number, ecken[v * 3 + 2] as number]);
  const ort = (i: number) => punkt(breite(k, i), laenge(k, i));
  const rand = (x: { zellen: readonly number[]; gegen: (i: number) => boolean }, lage?: (a: number, b: number) => number) => {
    const l: Kante[] = [];
    for (const i of x.zellen)
      for (let j = 0; j < 6; j++) {
        const m = k.nachbarn[i * 6 + j] as number;
        if (m === KEIN_NACHBAR || !x.gegen(m)) continue;
        const [v, w] = [k.zellEcken[i * 6 + j] as number, k.zellEcken[i * 6 + ((j + 1) % 6)] as number];
        if (v !== w) l.push([ecke(v), ecke(w), lage?.(i, m) ?? 0]);
      }
    return l;
  };
  const streifen = e.streifen
    .map((x) => {
      const kanten = rand(x, x.lage);
      return { e: x, kanten, mitte: mitteVon(kanten.map((q) => q[0])) };
    })
    .filter((x) => x.kanten.length)
    // Gewählte zuletzt, damit sie oben liegen
    .sort((x, y) => Number(x.e.gewaehlt) - Number(y.e.gewaehlt));
  const fronten = e.fronten.map((x) => ({ e: x, kanten: rand(x) }));
  // Griffe sitzen auf der Frontlinie: am äußeren Ende des Stücks oder dort, wo sich zwei Armeen berühren
  const ecken2 = (l: readonly { kanten: Kante[] }[]) => l.flatMap((f) => f.kanten.flatMap((q) => [q[0], q[1]]));
  const wahl = fronten.filter((f) => f.e.gewaehlt);
  const auf = ({ zelle: i, armeen }: Griffzeichen, nr: number): Rgb => {
    const p = ort(i);
    const alle = ecken2(wahl.length ? wahl : streifen);
    const nah = alle.filter((q) => naehe(p, q) > Math.cos(45 / 6371));
    const andere = e.griffe[1 - nr];
    if (wahl.length && andere !== undefined) {
      const o = ort(andere.zelle);
      return nah.reduce((best, q) => (naehe(o, q) < naehe(o, best) ? q : best), nah[0] ?? p);
    }
    const beide = streifen.filter((f) => (armeen ? armeen.includes(f.e.armee) : f.e.gewaehlt)).map((f) => ecken2([f]));
    const grenze = nah.find((q) => beide.length > 1 && beide.every((l) => l.some((r) => naehe(q, r) > 1 - 1e-12)));
    return grenze ?? alle.reduce((best, q) => (naehe(p, q) > naehe(p, best) ? q : best), alle[0] ?? p);
  };
  return {
    streifen,
    linien: e.linien
      .map((x) => {
        const roh = x.zellen.map(ort);
        // Über 150 km Abstand liegt Wasser dazwischen: Dort setzt die Linie ab
        const bruch = roh.map((p, i) => i > 0 && naehe(p, roh[i - 1] as Rgb) < Math.cos(150 / 6371));
        return { e: x, punkte: glatt(roh, bruch), bruch, mitte: mitteVon(roh) };
      })
      .sort((x, y) => Number(x.e.gewaehlt) - Number(y.e.gewaehlt)),
    griffe: e.griffe.map((x, nr) => ({ e: x, p: x.art === "ende" || x.art === "grenze" ? auf(x, nr) : ort(x.zelle) })),
    stufen: (e.stufen ?? []).map((x) => {
      const kanten = rand(x);
      return { e: x, kanten, mitte: mitteVon(kanten.map((q) => q[0])) };
    }),
    fronten,
    zeichen: e.zeichen.map((x) => ({ e: x, p: punkt(...x.ort) })),
  };
}

type Ort = (p: Rgb) => Punkt | null;
function kantenweg(s: CanvasRenderingContext2D, l: readonly Kante[], ort: Ort, lage?: number) {
  s.beginPath();
  for (const [a, b, x] of l) {
    if (lage !== undefined && x !== lage) continue;
    const [p, q] = [ort(a), ort(b)];
    if (!p || !q) continue;
    s.moveTo(p.x, p.y);
    s.lineTo(q.x, q.y);
  }
}
/** Streifen entlang der Front. Die Mitte zeigt grün, wo es vorwärts geht, und rot gestrichelt, wo Boden verloren ging. */
export function zeichneStreifen(s: CanvasRenderingContext2D, f: Planform["streifen"][number], ort: Ort, fern: number) {
  const b = (f.e.gewaehlt ? 11 : 8) * fern;
  s.lineCap = s.lineJoin = "round";
  kantenweg(s, f.kanten, ort);
  s.strokeStyle = "#ffffff";
  s.lineWidth = b + (f.e.gewaehlt ? 5 : 3);
  s.stroke();
  s.strokeStyle = f.e.farbe;
  s.lineWidth = b;
  s.stroke();
  for (const [lage, farbe] of [
    [1, "#7df0b4"],
    [-1, "#ffb3a6"],
  ] as const) {
    if (!f.kanten.some((x) => x[2] === lage)) continue;
    kantenweg(s, f.kanten, ort, lage);
    s.strokeStyle = lage > 0 ? GUT : SCHLECHT;
    s.lineWidth = b;
    s.stroke();
    s.strokeStyle = farbe;
    s.lineWidth = Math.max(1.5, b * 0.32);
    if (lage < 0) s.setLineDash([2, b * 0.9]);
    s.stroke();
    s.setLineDash([]);
  }
  s.lineCap = "butt";
}
/** Wählbare Fronten leuchten, die gewählte liegt kräftig darüber */
export function zeichneFront(s: CanvasRenderingContext2D, f: Planform["fronten"][number], ort: Ort) {
  s.lineCap = s.lineJoin = "round";
  kantenweg(s, f.kanten, ort);
  if (f.e.gewaehlt) {
    s.strokeStyle = TINTE;
    s.lineWidth = 15;
    s.stroke();
    s.strokeStyle = "#ffd34d";
    s.lineWidth = 9;
    s.stroke();
  } else {
    s.strokeStyle = f.e.krieg ? "rgb(255 211 77 / 0.45)" : "rgb(255 255 255 / 0.4)";
    s.lineWidth = 16;
    s.stroke();
    s.strokeStyle = f.e.krieg ? "#fff4cf" : "#ffffff";
    s.lineWidth = f.e.krieg ? 5 : 3;
    s.stroke();
  }
  s.lineCap = "butt";
}
function linienweg(s: CanvasRenderingContext2D, p: readonly (Punkt | null)[], bruch: readonly boolean[], nur?: (i: number) => boolean) {
  s.beginPath();
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    if (!b) continue;
    // Eine einzelne Zelle wird ein Punkt
    if (p.length === 1) {
      s.moveTo(b.x, b.y);
      s.lineTo(b.x + 0.1, b.y);
    }
    if (!a || bruch[i] || (nur && !nur(i))) continue;
    s.moveTo(a.x, a.y);
    s.lineTo(b.x, b.y);
  }
}
/** Gezeichnete Linie. Beim Angriff: offen gestrichelt, genommen durchgezogen und grün. */
export function zeichneLinie(s: CanvasRenderingContext2D, f: Planform["linien"][number], ort: Ort) {
  let p = f.punkte.map(ort);
  // Ein Streifen aus einer einzigen Zelle bleibt als kurzes Stück sichtbar
  const einer = p.length === 1 && p[0];
  if (einer) p = [-7, 7].map((x) => ({ ...einer, x: einer.x + x }));
  const { art, gewaehlt, farbe, genommen } = f.e;
  s.globalAlpha = gewaehlt ? 1 : 0.72;
  s.lineCap = s.lineJoin = "round";
  linienweg(s, p, f.bruch);
  s.strokeStyle = "#ffffff";
  s.lineWidth = gewaehlt ? 10 : 7;
  s.stroke();
  s.strokeStyle = farbe;
  if (art === "rueckfall") {
    // Doppelte Linie wie ein ausgebauter Graben
    s.lineWidth = gewaehlt ? 7 : 5;
    s.stroke();
    s.strokeStyle = "#ffffff";
    s.lineWidth = 2;
    s.setLineDash([1, 6]);
    s.stroke();
  } else {
    s.lineWidth = gewaehlt ? 5 : 3.5;
    if (art === "angriff") {
      s.setLineDash([9, 8]);
      s.stroke();
      s.setLineDash([]);
      linienweg(s, p, f.bruch, (i) => !!genommen[i] && !!genommen[i - 1]);
      s.strokeStyle = GUT;
      s.lineWidth = gewaehlt ? 6 : 4.5;
      s.stroke();
    } else s.stroke();
  }
  s.setLineDash([]);
  s.lineCap = "butt";
  s.globalAlpha = 1;
  const [ende, davor] = [p.at(-1), p.at(-2)];
  if (art === "keil" && ende && davor) {
    // Spitze in Zeichenrichtung
    const w = Math.atan2(ende.y - davor.y, ende.x - davor.x);
    s.beginPath();
    for (const [weit, um] of [
      [16, 0],
      [14, 2.4],
      [14, -2.4],
    ] as const)
      s.lineTo(ende.x + Math.cos(w + um) * weit, ende.y + Math.sin(w + um) * weit);
    s.closePath();
    s.fillStyle = farbe;
    s.strokeStyle = "#ffffff";
    s.lineWidth = 2.5;
    s.stroke();
    s.fill();
  }
}
/** Fadenkreuz am Ziel eines geplanten Fernschlags */
export function zeichneFadenkreuz(s: CanvasRenderingContext2D, x: number, y: number, r: number, farbe: string, gewaehlt: boolean) {
  s.beginPath();
  s.arc(x, y, r, 0, 7);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    s.moveTo(x + dx * r * 0.45, y + dy * r * 0.45);
    s.lineTo(x + dx * r * 1.5, y + dy * r * 1.5);
  }
  s.strokeStyle = TINTE;
  s.lineWidth = gewaehlt ? 6 : 4.5;
  s.stroke();
  s.strokeStyle = gewaehlt ? "#ffffff" : farbe;
  s.lineWidth = gewaehlt ? 3 : 2;
  s.stroke();
}
/** Schild mit Farbfeld: Name einer Armee oder Fortschritt einer Linie */
export function schildbreite(s: CanvasRenderingContext2D, text: string): number {
  s.font = `650 11.5px ${SCHRIFT}`;
  return s.measureText(text).width + 24;
}
export function zeichneSchild(s: CanvasRenderingContext2D, text: string, farbe: string, x: number, y: number, b: number) {
  s.beginPath();
  s.roundRect(x - b / 2, y - SCHILDHOCH / 2, b, SCHILDHOCH, 5);
  s.fillStyle = "#ffffff";
  s.strokeStyle = TINTE;
  s.lineWidth = 1.4;
  s.fill();
  s.stroke();
  s.beginPath();
  s.arc(x - b / 2 + 10, y, 4, 0, 7);
  s.fillStyle = farbe;
  s.fill();
  s.fillStyle = TINTE;
  s.font = `650 11.5px ${SCHRIFT}`;
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillText(text, x + 6, y + 0.5);
}
/** Aussicht je Stück Front: breites Band in der Farbe der Stufe */
export function zeichneStufe(s: CanvasRenderingContext2D, f: Planform["stufen"][number], ort: Ort) {
  s.lineCap = s.lineJoin = "round";
  kantenweg(s, f.kanten, ort);
  s.strokeStyle = TINTE;
  s.lineWidth = 17;
  s.stroke();
  s.strokeStyle = f.e.farbe;
  s.lineWidth = 12;
  s.stroke();
  s.lineCap = "butt";
}
/** `gross` für Finger */
export function zeichneGriff(s: CanvasRenderingContext2D, x: number, y: number, an: boolean, e: Griffzeichen, gross: boolean) {
  const m = (gross ? 1.35 : 1) * (e.art === "rand" ? 0.8 : 1);
  const r = (an ? 16 : 13) * m;
  s.beginPath();
  s.arc(x, y, r, 0, 7);
  s.fillStyle = an || e.gewaehlt ? "#ffd34d" : "#ffffff";
  s.strokeStyle = TINTE;
  s.lineWidth = 3;
  s.shadowColor = "rgb(4 20 29 / 0.45)";
  s.shadowBlur = 8;
  s.fill();
  s.shadowColor = "transparent";
  s.stroke();
  s.beginPath();
  s.lineWidth = 2;
  if (e.art === "ende" || e.art === "grenze") {
    // Zwei Pfeile: lässt sich an der Front entlang ziehen
    for (const q of [-1, 1]) {
      s.moveTo(x + q * 3 * m, y - 4 * m);
      s.lineTo(x + q * 7 * m, y);
      s.lineTo(x + q * 3 * m, y + 4 * m);
    }
  } else if (e.art === "rand") {
    s.arc(x, y, 3 * m, 0, 7);
  } else {
    // Vier Pfeile: lässt sich überallhin ziehen
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      s.moveTo(x + dx * 2 * m, y + dy * 2 * m);
      s.lineTo(x + dx * 8 * m, y + dy * 8 * m);
      s.moveTo(x + (dx * 5 - dy * 2.6) * m, y + (dy * 5 - dx * 2.6) * m);
      s.lineTo(x + dx * 8 * m, y + dy * 8 * m);
      s.lineTo(x + (dx * 5 + dy * 2.6) * m, y + (dy * 5 + dx * 2.6) * m);
    }
    if (e.art === "treff") {
      s.moveTo(x + 2.5 * m, y);
      s.arc(x, y, 2.5 * m, 0, 7);
    }
  }
  s.stroke();
}
/** Spur des Fingers, solange er zeichnet */
export function zeichneSpur(s: CanvasRenderingContext2D, p: readonly (Punkt | null)[]) {
  s.lineCap = s.lineJoin = "round";
  linienweg(s, p, []);
  s.strokeStyle = "#ffffff";
  s.lineWidth = 9;
  s.stroke();
  s.strokeStyle = TINTE;
  s.lineWidth = 4;
  s.stroke();
  s.lineCap = "butt";
}
