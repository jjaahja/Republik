/** Zeichen für den Verlauf des Kriegs: Gefechte, Geländewechsel, Wege einzelner Verbände, Etappen. */
import { punkt, type Rgb } from "./netz.ts";

/** Ein Gefecht an der Kante zwischen Angreifer und umkämpfter Zelle */
export interface Gefechtszeichen {
  p: Rgb;
  zelle: number;
  /** Aussicht für uns, 0 bis 100 */
  stand: number;
  /** -1 wird schlechter, 1 wird besser */
  trend: number;
  brigaden: number;
  gewaehlt: boolean;
}
export interface Gefechtsgruppe extends Gefechtszeichen {
  zahl: number;
}
/** Eine Zelle, die gerade den Besitzer gewechselt hat */
export interface Wechsel {
  p: Rgb;
  gewonnen: boolean;
  /** 0 frisch bis 1 fast vergessen */
  alter: number;
}
export interface Weg {
  punkte: Rgb[];
  art: "marsch" | "angriff" | "stuetzen";
}

const TINTE = "#0b2a39";
const RAD = Math.PI / 180;
export const GUT = "#17794b";
export const OFFEN = "#f2c14e";
export const SCHLECHT = "#b3261e";
/** Ab hier gilt ein Gefecht als gut oder schlecht, dazwischen ist es offen */
export const gefechtsfarbe = (stand: number) => (stand >= 55 ? GUT : stand <= 45 ? SCHLECHT : OFFEN);

/** Fasst Gefechte zusammen, die näher als `km` beieinander liegen. Die Aussicht zählt nach eingesetzten Brigaden. */
export function sammle(l: readonly Gefechtszeichen[], km: number): Gefechtsgruppe[] {
  const grad = km / 111;
  const m = new Map<string, Gefechtszeichen[]>();
  for (const g of l) {
    const b = Math.asin(Math.max(-1, Math.min(1, g.p[1]))) / RAD;
    const reihe = Math.floor(b / grad);
    const spalte = Math.floor(((Math.atan2(g.p[0], g.p[2]) / RAD) * Math.max(0.05, Math.cos((reihe + 0.5) * grad * RAD))) / grad);
    const key = km > 45 && !g.gewaehlt ? `${reihe}/${spalte}` : `z${g.zelle}`;
    const da = m.get(key);
    if (da) da.push(g);
    else m.set(key, [g]);
  }
  return [...m.values()].map((x) => {
    const n = x.reduce((s, g) => s + g.brigaden, 0) || 1;
    const s = [0, 1, 2].map((i) => x.reduce((y, g) => y + (g.p[i] as number) * g.brigaden, 0)) as Rgb;
    const len = Math.hypot(...s) || 1;
    const gross = x.reduce((a, b) => (b.brigaden > a.brigaden ? b : a));
    return {
      p: [s[0] / len, s[1] / len, s[2] / len] as Rgb,
      zelle: gross.zelle,
      stand: Math.round(x.reduce((y, g) => y + g.stand * g.brigaden, 0) / n),
      trend: Math.sign(Math.round(x.reduce((y, g) => y + g.trend * g.brigaden, 0) / n)),
      brigaden: n,
      gewaehlt: gross.gewaehlt,
      zahl: x.length,
    };
  });
}
export const radius = (g: Gefechtsgruppe) => (g.zahl > 1 ? 14 : 12);

/** Runder Punkt mit der Aussicht als Zahl und Ring. Der Winkel oben oder unten zeigt, wohin es kippt. */
export function zeichneGefecht(s: CanvasRenderingContext2D, g: Gefechtsgruppe, x: number, y: number) {
  const r = radius(g);
  const farbe = gefechtsfarbe(g.stand);
  if (g.gewaehlt) {
    s.beginPath();
    s.arc(x, y, r + 5, 0, 7);
    s.fillStyle = "#ffffff";
    s.fill();
  }
  if (g.trend) {
    const oben = g.trend > 0 ? -1 : 1;
    s.beginPath();
    s.moveTo(x - 6, y + oben * (r + 1));
    s.lineTo(x, y + oben * (r + 8));
    s.lineTo(x + 6, y + oben * (r + 1));
    s.closePath();
    s.fillStyle = g.trend > 0 ? GUT : SCHLECHT;
    s.strokeStyle = "#ffffff";
    s.lineWidth = 2;
    s.stroke();
    s.fill();
  }
  s.beginPath();
  s.arc(x, y, r, 0, 7);
  s.fillStyle = TINTE;
  s.fill();
  // Ring: unser Anteil grün, ihrer rot, Beginn oben
  const teil = (Math.PI * 2 * g.stand) / 100;
  s.lineWidth = 3;
  s.beginPath();
  s.arc(x, y, r - 1.5, -Math.PI / 2 + teil, Math.PI * 1.5);
  s.strokeStyle = "#ff8f7d";
  s.stroke();
  s.beginPath();
  s.arc(x, y, r - 1.5, -Math.PI / 2, -Math.PI / 2 + teil);
  s.strokeStyle = "#54d999";
  s.stroke();
  s.beginPath();
  s.arc(x, y, r - 3.5, 0, 7);
  s.fillStyle = farbe;
  s.fill();
  s.fillStyle = farbe === OFFEN ? TINTE : "#ffffff";
  s.font = `700 ${g.zahl > 1 ? 12 : 11}px "Archivo Variable", sans-serif`;
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillText(String(g.stand), x, y + 0.5);
  if (g.zahl > 1) {
    const text = String(g.zahl);
    const b = 9 + text.length * 6;
    s.beginPath();
    s.roundRect(x + r * 0.45, y - r - 4, b, 14, 7);
    s.fillStyle = "#ffffff";
    s.fill();
    s.fillStyle = TINTE;
    s.font = '700 10px "Archivo Variable", sans-serif';
    s.fillText(text, x + r * 0.45 + b / 2, y - r + 3.5);
  }
}
/** Gewonnenes Gelände als grüner Punkt, verlorenes als rote Raute */
export function zeichneWechsel(s: CanvasRenderingContext2D, w: Wechsel, x: number, y: number, r: number) {
  s.globalAlpha = 1 - 0.6 * w.alter;
  s.beginPath();
  if (w.gewonnen) s.arc(x, y, r, 0, 7);
  else {
    const q = r * 1.3;
    s.moveTo(x, y - q);
    s.lineTo(x + q, y);
    s.lineTo(x, y + q);
    s.lineTo(x - q, y);
    s.closePath();
  }
  s.lineWidth = 2;
  s.strokeStyle = "#ffffff";
  s.stroke();
  s.fillStyle = w.gewonnen ? "#1f9d62" : "#d23b2f";
  s.fill();
  s.globalAlpha = 1;
}
/** Atomar zerstörte Stadt: das genormte Warnzeichen für Strahlung */
export function zeichneAtomschlag(s: CanvasRenderingContext2D, x: number, y: number, r: number) {
  s.beginPath();
  s.arc(x, y, r, 0, 7);
  s.fillStyle = "#f6c667";
  s.fill();
  s.lineWidth = 2;
  s.strokeStyle = TINTE;
  s.stroke();
  s.fillStyle = TINTE;
  for (let i = 0; i < 3; i++) {
    const w = -Math.PI / 2 + Math.PI / 3 + (i * 2 * Math.PI) / 3;
    s.beginPath();
    s.arc(x, y, r * 0.8, w - Math.PI / 6, w + Math.PI / 6);
    s.arc(x, y, r * 0.3, w + Math.PI / 6, w - Math.PI / 6, true);
    s.fill();
  }
  s.beginPath();
  s.arc(x, y, r * 0.18, 0, 7);
  s.fill();
}
const WEGFARBE = { marsch: "#0b5f92", angriff: "#b3261e", stuetzen: "#8a5a00" };
/** Weg eines Verbands. Lücken entstehen, wo der Weg hinter dem Horizont liegt. */
export function zeichneWeg(s: CanvasRenderingContext2D, w: Weg, p: ({ x: number; y: number } | null)[]) {
  const linie = () => {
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
  };
  s.lineJoin = "round";
  s.lineCap = "round";
  s.strokeStyle = "rgb(255 255 255 / 0.9)";
  s.lineWidth = 5;
  linie();
  s.strokeStyle = WEGFARBE[w.art];
  s.lineWidth = 2.4;
  if (w.art === "stuetzen") s.setLineDash([2, 6]);
  else s.setLineDash([9, 5]);
  linie();
  s.setLineDash([]);
  s.lineCap = "butt";
  const ende = p.at(-1);
  if (!ende) return;
  s.beginPath();
  s.arc(ende.x, ende.y, 5, 0, 7);
  s.fillStyle = WEGFARBE[w.art];
  s.strokeStyle = "#ffffff";
  s.lineWidth = 2;
  s.stroke();
  s.fill();
}
/** Phase einer Operation auf dem Pfeil. Eckig und dunkel, damit sie niemand mit einer Etappe verwechselt. */
export function zeichnePhase(s: CanvasRenderingContext2D, x: number, y: number, nr: number, gewaehlt: boolean) {
  s.beginPath();
  s.roundRect(x - 11, y - 10, 22, 20, 4);
  s.fillStyle = TINTE;
  s.strokeStyle = gewaehlt ? "#ffd34d" : "#ffffff";
  s.lineWidth = gewaehlt ? 2.5 : 1.6;
  s.fill();
  s.stroke();
  s.fillStyle = "#ffffff";
  s.font = '700 12px "Archivo Variable", sans-serif';
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillText(`P${nr}`, x, y + 0.5);
}
/** Nummer einer Etappe am Ende des Pfeils */
export function zeichneEtappe(s: CanvasRenderingContext2D, x: number, y: number, nr: number, gewaehlt: boolean) {
  s.beginPath();
  s.arc(x, y, 9, 0, 7);
  s.fillStyle = gewaehlt ? "#ffffff" : "#c4ebff";
  s.strokeStyle = TINTE;
  s.lineWidth = 1.6;
  s.fill();
  s.stroke();
  s.fillStyle = TINTE;
  s.font = '700 12px "Archivo Variable", sans-serif';
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillText(String(nr), x, y + 0.5);
}
export const mitte = (a: readonly [number, number], b: readonly [number, number]): Rgb => {
  const [p, q] = [punkt(...a), punkt(...b)];
  const s = [p[0] + q[0], p[1] + q[1], p[2] + q[2]] as Rgb;
  const l = Math.hypot(...s) || 1;
  return [s[0] / l, s[1] / l, s[2] / l];
};
