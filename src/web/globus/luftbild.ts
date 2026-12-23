/** Zeichen für den Krieg in der Luft: Flugplätze, Schutzkreise, Flugbahnen, Einschläge, Lufthoheit je Zone. */
import { GRUND, rahmen, TINTE } from "./marken.ts";
import { FEIND, FREUND, ICH, punkt, type Rgb } from "./netz.ts";

export interface Platz {
  p: Rgb;
  zelle: number;
  seite: number;
  jets: number;
  hubs: number;
  /** Eigene Geschwader an diesem Ort */
  ids: number[];
  geschaetzt: boolean;
}
export interface Kreis {
  mitte: readonly [number, number];
  km: number;
  /** abwehr: so weit schützt eine Stellung, radius: so weit reicht ein Geschwader oder eine Waffe */
  art: "abwehr" | "radius";
  seite: number;
}
export interface Flug {
  punkte: Rgb[];
  /** Zurückgelegter Teil des Wegs, 0 bis 1 */
  anteil: number;
}
export interface Einschlag {
  p: Rgb;
  /** Unser Angriff auf den Feind, sonst seiner auf uns */
  unser: boolean;
  /** Etwas kam durch, sonst wurde alles abgefangen */
  getroffen: boolean;
  /** 0 frisch bis 1 fast vergessen */
  alter: number;
}
export interface Luftbild {
  /** Je Zone unser Vorteil von -100 bis 100, OHNE = kein Luftkrieg */
  himmel: Int16Array;
  /** Hervorgehobene Zone oder -1 */
  zone: number;
  plaetze: Platz[];
  kreise: Kreis[];
  fluege: Flug[];
  einschlaege: Einschlag[];
}
export const OHNE = 999;
/** Ein Zeichen auf dem Bildschirm, bei Enge für mehrere Plätze */
export interface PlatzDa extends Platz {
  x: number;
  y: number;
  b: number;
}
const RAD = Math.PI / 180;
export const PLATZHOCH = 22;
const SINNBILD = 22;
const TON = { [ICH]: "#7fd2fb", [FREUND]: "#a5e6dc", [FEIND]: "#ff9d85" } as Record<number, string>;
const text = (x: Pick<Platz, "jets" | "hubs" | "geschaetzt">) => `${x.geschaetzt ? "~" : ""}${x.jets + x.hubs}`;
const breite = (x: Pick<Platz, "jets" | "hubs" | "geschaetzt" | "seite">) =>
  SINNBILD + 8 + text(x).length * 8 + (x.seite === FEIND ? 10 : 0);

/** Fasst zusammen, was sich auf dem Bildschirm überdecken würde. Große Plätze bleiben an ihrem Ort. */
export function stelle(l: readonly Platz[], ort: (p: Rgb) => { x: number; y: number } | null): PlatzDa[] {
  const da: PlatzDa[] = [];
  for (const x of l) {
    const o = ort(x.p);
    if (!o) continue;
    const b = breite(x);
    const nah = da.find((y) => y.seite === x.seite && Math.abs(y.x - o.x) < (y.b + b) / 2 && Math.abs(y.y - o.y) < PLATZHOCH);
    if (!nah) {
      da.push({ ...x, ...o, b });
      continue;
    }
    nah.jets += x.jets;
    nah.hubs += x.hubs;
    nah.ids = [...nah.ids, ...x.ids];
    nah.b = breite(nah);
  }
  return da;
}
/** Kampfflugzeug von oben, Nase nach oben, in einem Feld von 16 Punkten */
const JETFORM = new Path2D("M8 1 9.2 5.6 15 10.4V12L9.3 10.6 9 13 11 14.6V15.4L8 14.7 5 15.4V14.6L7 13 6.7 10.6 1 12V10.4L6.8 5.6Z");
/** Rotor und Rumpf eines Hubschraubers */
const HUBFORM = new Path2D("M7 4.6H9V9L8.7 15H7.3L7 9ZM1.6 1.6 2.6.8 14.4 11.2 13.4 12.2ZM14.4 1.6 13.4.8 1.6 11.2 2.6 12.2Z");
export function zeichnePlatz(s: CanvasRenderingContext2D, x: PlatzDa) {
  const feind = x.seite === FEIND;
  s.save();
  s.translate(x.x - x.b / 2, x.y - PLATZHOCH / 2);
  rahmen(s, 0, 0, x.b, PLATZHOCH, feind);
  s.fillStyle = GRUND[x.seite] ?? "#ffffff";
  s.fill();
  s.strokeStyle = TINTE;
  s.lineWidth = 1.6;
  s.stroke();
  const links = feind ? 8 : 4;
  s.fillStyle = TINTE;
  s.save();
  s.translate(links, 3);
  s.fill(x.jets ? JETFORM : HUBFORM);
  s.restore();
  s.font = '700 13px "Archivo Variable", sans-serif';
  s.textAlign = "left";
  s.textBaseline = "middle";
  s.fillText(text(x), links + 18, PLATZHOCH / 2 + 0.5);
  s.restore();
}
/** Punkte eines Kreises auf der Kugel */
export function ring([b, l]: readonly [number, number], km: number, n = 48): Rgb[] {
  const d = km / 6371;
  const sb = Math.sin(b * RAD);
  const cb = Math.cos(b * RAD);
  return Array.from({ length: n + 1 }, (_, i) => {
    const w = (i / n) * Math.PI * 2;
    const y = sb * Math.cos(d) + cb * Math.sin(d) * Math.cos(w);
    const x = Math.atan2(Math.sin(w) * Math.sin(d) * cb, Math.cos(d) - sb * y);
    return punkt(Math.asin(Math.max(-1, Math.min(1, y))) / RAD, l + x / RAD);
  });
}
/** Punkte auf dem kürzesten Weg */
export function bahn(p: Rgb, q: Rgb, n = 24): Rgb[] {
  const w = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  if (w < 1e-6) return [p, q];
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.sin((1 - i / n) * w) / Math.sin(w);
    const b = Math.sin((i / n) * w) / Math.sin(w);
    return [p[0] * a + q[0] * b, p[1] * a + q[1] * b, p[2] * a + q[2] * b] as Rgb;
  });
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
}
export function zeichneKreis(s: CanvasRenderingContext2D, k: Kreis, p: readonly Bild[]) {
  const ton = TON[k.seite] ?? "#ffffff";
  linie(s, p);
  if (k.art === "abwehr" && p.every(Boolean)) {
    s.globalAlpha = 0.07;
    s.fillStyle = ton;
    s.fill();
  }
  s.globalAlpha = k.art === "radius" ? 1 : 0.6;
  s.strokeStyle = k.art === "radius" ? "#ffffff" : ton;
  s.lineWidth = k.art === "radius" ? 1.8 : 1.2;
  // Feindliche Kreise gestrichelt, damit man sie auch ohne Farbe unterscheidet
  s.setLineDash(k.art === "radius" ? [2, 5] : k.seite === FEIND ? [6, 4] : []);
  s.stroke();
  s.setLineDash([]);
  s.globalAlpha = 1;
}
export function zeichneFlug(s: CanvasRenderingContext2D, f: Flug, p: readonly Bild[]) {
  s.lineCap = "round";
  linie(s, p);
  s.setLineDash([1, 6]);
  s.lineWidth = 4.5;
  s.strokeStyle = "rgb(11 42 57 / 0.55)";
  s.stroke();
  s.lineWidth = 2.4;
  s.strokeStyle = "#ffffff";
  s.stroke();
  s.setLineDash([]);
  const bis = Math.round(f.anteil * (p.length - 1));
  if (bis > 0) {
    linie(s, p.slice(0, bis + 1));
    s.strokeStyle = "#7fd2fb";
    s.stroke();
  }
  s.lineCap = "butt";
  const kopf = p[bis];
  if (!kopf) return;
  s.beginPath();
  s.arc(kopf.x, kopf.y, 4.5, 0, 7);
  s.fillStyle = "#ffffff";
  s.strokeStyle = TINTE;
  s.lineWidth = 1.6;
  s.fill();
  s.stroke();
}
/** Treffer als Zackenstern, vollständig abgefangene Angriffe als leerer Ring. Unsere hell, feindliche rot. */
export function zeichneEinschlag(s: CanvasRenderingContext2D, e: Einschlag, x: number, y: number, r: number) {
  s.globalAlpha = 1 - 0.65 * e.alter;
  s.beginPath();
  if (e.getroffen)
    for (let i = 0; i <= 16; i++) {
      const w = (i / 16) * Math.PI * 2;
      const l = i % 2 ? r * 0.48 : r;
      s.lineTo(x + Math.cos(w) * l, y + Math.sin(w) * l);
    }
  else s.arc(x, y, r * 0.7, 0, 7);
  s.lineWidth = 2;
  s.strokeStyle = e.unser ? TINTE : "#ffffff";
  s.stroke();
  if (e.getroffen) {
    s.fillStyle = e.unser ? "#fff1b8" : "#d23b2f";
    s.fill();
  } else {
    s.lineWidth = 1.2;
    s.strokeStyle = e.unser ? "#fff1b8" : "#d23b2f";
    s.stroke();
  }
  s.globalAlpha = 1;
}
/** Zahl in der Mitte einer Zone, damit die Lage nicht nur an der Farbe hängt */
export function zeichneHimmel(s: CanvasRenderingContext2D, x: number, y: number, wert: number, gewaehlt: boolean) {
  const t = wert > 0 ? `+${wert}` : String(wert);
  s.font = '700 14px "Archivo Variable", sans-serif';
  s.textAlign = "center";
  s.textBaseline = "middle";
  const b = s.measureText(t).width + 14;
  s.beginPath();
  s.roundRect(x - b / 2, y - 11, b, 22, 11);
  s.fillStyle = gewaehlt ? "#ffffff" : "rgb(10 34 46 / 0.78)";
  s.fill();
  s.fillStyle = gewaehlt ? TINTE : "#ffffff";
  s.fillText(t, x, y + 0.5);
}
