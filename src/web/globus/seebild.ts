/** Zeichen für den Krieg auf See: Flotten, Handelswege, Engstellen, Brückenköpfe, versenkte Schiffe. */
import { GRUND, pfad, rahmen, TINTE } from "./marken.ts";
import { FEIND, type Rgb } from "./netz.ts";

export interface Schiffe {
  /** Mitte der Seezone oder Ort des Hafens */
  p: Rgb;
  zone: number;
  /** Hafenzelle oder -1 auf See */
  hafen: number;
  seite: number;
  staat: number;
  zahl: number;
  /** Eigene Flotten an diesem Ort */
  ids: number[];
  geschaetzt: boolean;
}
export interface Handelsweg {
  punkte: Rgb[];
  /** Anteil am Seehandel, 0 bis 1 */
  anteil: number;
  /** So viel kommt an, 0 bis 1 */
  an: number;
}
export interface Engstelle {
  p: Rgb;
  name: string;
  /** 0 frei, 1 für uns gesperrt, 2 nur für unsere Kriegsschiffe gesperrt */
  stand: number;
}
export interface Versenkt {
  zone: number;
  /** Unser Verlust, sonst der des Gegners */
  unser: boolean;
  zahl: number;
  /** 0 frisch bis 1 fast vergessen */
  alter: number;
}
export interface Seebild {
  /** Je Seezone unser Vorteil von -100 bis 100, RUHIG = kein Seekrieg */
  lage: Int16Array;
  /** Hervorgehobene Zone oder -1 */
  zone: number;
  schiffe: Schiffe[];
  wege: Handelsweg[];
  engen: Engstelle[];
  koepfe: Rgb[];
  versenkt: Versenkt[];
  /** Kurs der gewählten Flotte */
  kurs: Rgb[];
}
export const RUHIG = 999;
/** Ein Zeichen auf dem Bildschirm, bei Enge für mehrere Flotten derselben Seite */
export interface SchiffeDa extends Schiffe {
  x: number;
  y: number;
  b: number;
}
export const SCHIFFHOCH = 22;
const text = (x: Pick<Schiffe, "zahl" | "geschaetzt">) => `${x.geschaetzt ? "~" : ""}${x.zahl}`;
const breite = (x: Pick<Schiffe, "zahl" | "geschaetzt" | "seite">) => 32 + text(x).length * 8 + (x.seite === FEIND ? 10 : 0);

/** Fasst zusammen, was sich überdecken würde. In einer Zone stehen die Seiten untereinander, wir zuerst. */
export function stelleSchiffe(l: readonly Schiffe[], ort: (p: Rgb) => { x: number; y: number } | null): SchiffeDa[] {
  const da: SchiffeDa[] = [];
  for (const x of l) {
    const o = ort(x.p);
    if (!o) continue;
    const b = breite(x);
    const eng = (y: SchiffeDa, py: number) => Math.abs(y.x - o.x) < (y.b + b) / 2 && Math.abs(y.y - py) < SCHIFFHOCH + 1;
    const nah = da.find((y) => y.seite === x.seite && y.hafen < 0 === x.hafen < 0 && eng(y, o.y));
    if (nah) {
      nah.zahl += x.zahl;
      nah.ids = [...nah.ids, ...x.ids];
      nah.geschaetzt ||= x.geschaetzt;
      nah.b = breite(nah);
      continue;
    }
    let { y } = o;
    for (let n = 0; n < 6 && da.some((z) => eng(z, y)); n++) y += SCHIFFHOCH + 2;
    da.push({ ...x, x: o.x, y, b });
  }
  return da;
}
/** Kriegsschiff von der Seite, in einem Feld von 18 mal 16 Punkten */
const FORM = pfad("M1 10H17L14.6 14H3.4ZM5 9V6.4H7.4V3H9.2V1.4H10.2V5H12V9Z");
export function zeichneSchiffe(s: CanvasRenderingContext2D, x: SchiffeDa, gewaehlt: boolean) {
  const feind = x.seite === FEIND;
  s.save();
  s.translate(x.x - x.b / 2, x.y - SCHIFFHOCH / 2);
  rahmen(s, 0, 0, x.b, SCHIFFHOCH, feind);
  if (gewaehlt) {
    s.lineWidth = 6;
    s.strokeStyle = "#ffffff";
    s.stroke();
  }
  s.fillStyle = GRUND[x.seite] ?? "#ffffff";
  s.fill();
  s.strokeStyle = TINTE;
  s.lineWidth = 1.6;
  s.stroke();
  const links = feind ? 8 : 4;
  s.fillStyle = TINTE;
  s.save();
  s.translate(links, 3);
  s.fill(FORM());
  s.restore();
  s.font = '700 13px "Archivo Variable", sans-serif';
  s.textAlign = "left";
  s.textBaseline = "middle";
  s.fillText(text(x), links + 21, SCHIFFHOCH / 2 + 0.5);
  s.restore();
}
type Bild = { x: number; y: number } | null;
function linie(s: CanvasRenderingContext2D, p: readonly Bild[]) {
  s.beginPath();
  let an = false;
  for (const q of p) {
    if (!q) an = false;
    else if (an) s.lineTo(q.x, q.y);
    else {
      s.moveTo(q.x, q.y);
      an = true;
    }
  }
  s.stroke();
}
/** Je breiter, desto mehr Handel. Was aufgehalten wird, ist rot und gestrichelt. */
export function zeichneHandel(s: CanvasRenderingContext2D, w: Handelsweg, p: readonly Bild[]) {
  const breit = 1.6 + 5 * Math.sqrt(w.anteil);
  s.lineCap = "round";
  s.lineJoin = "round";
  s.lineWidth = breit + 2;
  s.strokeStyle = "rgb(6 26 38 / 0.45)";
  linie(s, p);
  s.lineWidth = breit;
  s.strokeStyle = w.an >= 0.75 ? "#a9ecd2" : w.an >= 0.4 ? "#f6c667" : "#ff8f75";
  if (w.an < 0.75) s.setLineDash([breit * 2, breit * 2]);
  linie(s, p);
  s.setLineDash([]);
  s.lineCap = "butt";
}
export function zeichneKurs(s: CanvasRenderingContext2D, p: readonly Bild[]) {
  s.lineCap = "round";
  s.lineJoin = "round";
  s.lineWidth = 2.4;
  s.strokeStyle = "#ffffff";
  s.setLineDash([1, 6]);
  linie(s, p);
  s.setLineDash([]);
  s.lineCap = "butt";
  const ende = p.at(-1);
  if (!ende) return;
  s.beginPath();
  s.arc(ende.x, ende.y, 5, 0, 7);
  s.stroke();
}
/** Frei: offener Ring. Gesperrt: gefüllter Ring mit Balken, wie das Verkehrszeichen. Halb gesperrt: nur der Rand ist farbig. */
export function zeichneEnge(s: CanvasRenderingContext2D, e: Engstelle, x: number, y: number, mitName: boolean) {
  s.beginPath();
  s.arc(x, y, 6.5, 0, 7);
  s.fillStyle = e.stand === 1 ? "#d23b2f" : "rgb(6 26 38 / 0.85)";
  s.fill();
  s.lineWidth = 2;
  s.strokeStyle = e.stand === 2 ? "#f6c667" : "#ffffff";
  s.stroke();
  if (e.stand) {
    s.beginPath();
    s.moveTo(x - 3.4, y);
    s.lineTo(x + 3.4, y);
    s.stroke();
  }
  if (!mitName) return;
  s.font = '600 12px "Archivo Variable", sans-serif';
  s.textAlign = "left";
  s.textBaseline = "middle";
  s.lineWidth = 3;
  s.strokeStyle = "rgb(6 26 38 / 0.8)";
  s.strokeText(e.name, x + 11, y + 0.5);
  s.fillStyle = "#ffffff";
  s.fillText(e.name, x + 11, y + 0.5);
}
/** Fähnchen auf einem gehaltenen Strand */
export function zeichneKopf(s: CanvasRenderingContext2D, x: number, y: number) {
  s.beginPath();
  s.moveTo(x, y);
  s.lineTo(x, y - 17);
  s.lineTo(x + 12, y - 12.5);
  s.lineTo(x, y - 8);
  s.lineJoin = "round";
  s.lineWidth = 4;
  s.strokeStyle = TINTE;
  s.stroke();
  s.fillStyle = "#7fd2fb";
  s.fill();
  s.lineWidth = 1.6;
  s.strokeStyle = "#ffffff";
  s.stroke();
}
/** Versenkte Schiffe: Kreuz, unsere rot, feindliche hell */
export function zeichneVersenkt(s: CanvasRenderingContext2D, v: Versenkt, x: number, y: number, r: number) {
  s.globalAlpha = 1 - 0.65 * v.alter;
  const kreuz = () => {
    s.beginPath();
    s.moveTo(x - r, y - r);
    s.lineTo(x + r, y + r);
    s.moveTo(x + r, y - r);
    s.lineTo(x - r, y + r);
    s.stroke();
  };
  s.lineCap = "round";
  s.lineWidth = r * 0.55 + 3;
  s.strokeStyle = v.unser ? "#ffffff" : TINTE;
  kreuz();
  s.lineWidth = r * 0.55;
  s.strokeStyle = v.unser ? "#d23b2f" : "#fff1b8";
  kreuz();
  s.lineCap = "butt";
  if (v.zahl > 1 && r > 5) {
    s.font = '700 12px "Archivo Variable", sans-serif';
    s.textAlign = "left";
    s.textBaseline = "middle";
    s.lineWidth = 3;
    s.strokeStyle = "rgb(6 26 38 / 0.8)";
    s.strokeText(String(v.zahl), x + r + 4, y);
    s.fillStyle = "#ffffff";
    s.fillText(String(v.zahl), x + r + 4, y);
  }
  s.globalAlpha = 1;
}
