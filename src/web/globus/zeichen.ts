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
  /** Greifen wir an, oder der Gegner? */
  angriff: boolean;
  /** Richtung des Angriffs als kurzer Schritt auf der Kugel */
  richtung: Rgb;
  /** Eigene Armee, die dort vor allem kämpft, 0 ohne */
  armee: number;
  name: string;
  farbe: string;
}
export interface Gefechtsgruppe extends Gefechtszeichen {
  zahl: number;
}
/** Ab so vielen Kilometern je Rasterfeld ist die Karte so weit weg, dass jede Armee nur noch einen Punkt bekommt */
const JE_ARMEE_KM = 120;
/** Eine Zelle, die gerade den Besitzer gewechselt hat */
export interface Wechsel {
  p: Rgb;
  zelle: number;
  gewonnen: boolean;
  /** 0 frisch bis 1 fast vergessen */
  alter: number;
}
export interface Weg {
  punkte: Rgb[];
  art: "marsch" | "angriff" | "stuetzen";
  /** Noch kein Befehl, nur die Vorschau darauf */
  vorschau?: boolean;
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
  if (km > JE_ARMEE_KM) {
    for (const g of l) {
      const key = g.gewaehlt || !g.armee ? `z${g.zelle}` : `a${g.armee}`;
      m.set(key, [...(m.get(key) ?? []), g]);
    }
    // Was dann noch aufeinanderläge, wird ein gemeinsamer Punkt
    const enge = Math.cos(km / 6371);
    const fertig: Gefechtsgruppe[] = [];
    for (const x of [...m.values()].map(fasseZusammen).sort((p, q) => q.brigaden - p.brigaden)) {
      const i = fertig.findIndex((y) => y.p[0] * x.p[0] + y.p[1] * x.p[1] + y.p[2] * x.p[2] > enge && !x.gewaehlt && !y.gewaehlt);
      const da = fertig[i];
      if (da) fertig[i] = { ...fasseZusammen([da, x]), zahl: da.zahl + x.zahl };
      else fertig.push(x);
    }
    return fertig;
  }
  for (const g of l) {
    const b = Math.asin(Math.max(-1, Math.min(1, g.p[1]))) / RAD;
    const reihe = Math.floor(b / grad);
    const spalte = Math.floor(((Math.atan2(g.p[0], g.p[2]) / RAD) * Math.max(0.05, Math.cos((reihe + 0.5) * grad * RAD))) / grad);
    const key = km > 45 && !g.gewaehlt ? `${reihe}/${spalte}` : `z${g.zelle}`;
    const da = m.get(key);
    if (da) da.push(g);
    else m.set(key, [g]);
  }
  return [...m.values()].map(fasseZusammen);
}
function fasseZusammen(x: readonly Gefechtszeichen[]): Gefechtsgruppe {
  const n = x.reduce((s, g) => s + g.brigaden, 0) || 1;
  const s = [0, 1, 2].map((i) => x.reduce((y, g) => y + (g.p[i] as number) * g.brigaden, 0)) as Rgb;
  const len = Math.hypot(...s) || 1;
  const gross = x.reduce((a, b) => (b.brigaden > a.brigaden ? b : a));
  // Der Punkt bleibt auf der Front: beim Gefecht, das der Mitte am nächsten liegt
  const nah = (g: Gefechtszeichen) => (g.p[0] * s[0] + g.p[1] * s[1] + g.p[2] * s[2]) / len;
  const wir = x.reduce((y, g) => y + (g.angriff ? g.brigaden : -g.brigaden), 0) >= 0;
  const dabei = x.filter((g) => g.angriff === wir);
  return {
    p: x.reduce((a, b) => (nah(b) > nah(a) ? b : a)).p,
    angriff: wir,
    richtung: [0, 1, 2].map((i) => dabei.reduce((y, g) => y + (g.richtung[i] as number) * g.brigaden, 0)) as Rgb,
    zelle: gross.zelle,
    stand: Math.round(x.reduce((y, g) => y + g.stand * g.brigaden, 0) / n),
    trend: Math.sign(Math.round(x.reduce((y, g) => y + g.trend * g.brigaden, 0) / n)),
    brigaden: n,
    gewaehlt: gross.gewaehlt,
    ...(x.every((g) => g.armee === gross.armee)
      ? { armee: gross.armee, name: gross.name, farbe: gross.farbe }
      : { armee: 0, name: "", farbe: "" }),
    zahl: x.length,
  };
}
/** Größer, je mehr Brigaden dort kämpfen */
export const radius = (g: Pick<Gefechtsgruppe, "brigaden">) => Math.min(17, 10 + Math.sqrt(g.brigaden));

/**
 * Runder Punkt mit der Aussicht als Zahl und Ring. Die Spitze zeigt, wohin angegriffen wird: blau wir, rot der Gegner.
 * Ein kleines Dreieck oben links zeigt, wohin es kippt.
 */
export function zeichneGefecht(s: CanvasRenderingContext2D, g: Gefechtsgruppe, x: number, y: number, winkel: number | null) {
  const r = radius(g);
  const farbe = gefechtsfarbe(g.stand);
  if (g.gewaehlt) {
    s.beginPath();
    s.arc(x, y, r + 5, 0, 7);
    s.fillStyle = "#ffffff";
    s.fill();
  }
  if (winkel !== null) {
    s.save();
    s.translate(x, y);
    s.rotate(winkel);
    s.beginPath();
    s.moveTo(r - 2, -7);
    s.lineTo(r + 8, 0);
    s.lineTo(r - 2, 7);
    s.closePath();
    s.fillStyle = g.angriff ? "#0b5f92" : SCHLECHT;
    s.strokeStyle = "#ffffff";
    s.lineWidth = 2.5;
    s.lineJoin = "round";
    s.stroke();
    s.fill();
    s.restore();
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
  if (g.trend) {
    const [u, v, oben] = [x - r * 0.8, y - r * 0.8, g.trend > 0 ? -1 : 1];
    s.beginPath();
    s.moveTo(u - 5, v - oben * 3.5);
    s.lineTo(u, v + oben * 4.5);
    s.lineTo(u + 5, v - oben * 3.5);
    s.closePath();
    s.fillStyle = g.trend > 0 ? GUT : SCHLECHT;
    s.strokeStyle = "#ffffff";
    s.lineWidth = 2.5;
    s.stroke();
    s.fill();
  }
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
/** Wer dort kämpft, klein unter dem Punkt */
export const namensbreite = (s: CanvasRenderingContext2D, g: Pick<Gefechtsgruppe, "name">) => {
  s.font = NAMENSCHRIFT;
  return s.measureText(g.name).width + 19;
};
const NAMENSCHRIFT = '650 10.5px "Archivo Variable", sans-serif';
export function zeichneKaempfer(s: CanvasRenderingContext2D, g: Pick<Gefechtsgruppe, "name" | "farbe">, x: number, y: number, b: number) {
  s.beginPath();
  s.roundRect(x - b / 2, y - 7.5, b, 15, 4);
  s.fillStyle = "rgb(255 255 255 / 0.92)";
  s.fill();
  s.beginPath();
  s.arc(x - b / 2 + 7.5, y, 3.2, 0, 7);
  s.fillStyle = g.farbe;
  s.fill();
  s.fillStyle = TINTE;
  s.font = NAMENSCHRIFT;
  s.textAlign = "left";
  s.textBaseline = "middle";
  s.fillText(g.name, x - b / 2 + 14, y + 0.5);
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
/** Kleine Winkel quer zur Front zeigen, wohin sie wandert, auch ohne Farbe lesbar */
export function zeichneSchub(s: CanvasRenderingContext2D, x: number, y: number, winkel: number, vor: boolean) {
  s.save();
  s.translate(x, y);
  s.rotate(winkel);
  s.beginPath();
  s.moveTo(3, -5);
  s.lineTo(9, 0);
  s.lineTo(3, 5);
  s.lineCap = s.lineJoin = "round";
  s.strokeStyle = "#ffffff";
  s.lineWidth = 5.5;
  s.stroke();
  s.strokeStyle = vor ? GUT : SCHLECHT;
  s.lineWidth = 2.8;
  s.stroke();
  s.restore();
}
/** Gewonnenes Gelände grün, verlorenes rot schraffiert */
export function zeichneGelaende(
  s: CanvasRenderingContext2D,
  l: readonly { gewonnen: boolean; ecken: ({ x: number; y: number } | null)[] }[],
) {
  for (const gewonnen of [true, false]) {
    s.beginPath();
    for (const f of l) {
      if (f.gewonnen !== gewonnen || f.ecken.includes(null)) continue;
      f.ecken.forEach((p, i) => {
        if (p) i ? s.lineTo(p.x, p.y) : s.moveTo(p.x, p.y);
      });
      s.closePath();
    }
    s.fillStyle = gewonnen ? "rgb(47 209 131 / 0.5)" : (schraffur(s) ?? "rgb(210 59 47 / 0.5)");
    s.fill();
  }
}
let muster: CanvasPattern | null = null;
function schraffur(s: CanvasRenderingContext2D) {
  if (muster) return muster;
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const m = c.getContext("2d");
  if (!m) return null;
  m.fillStyle = "rgb(210 59 47 / 0.35)";
  m.fillRect(0, 0, 8, 8);
  m.strokeStyle = "#a31f16";
  m.lineWidth = 2;
  for (const x of [-8, 0, 8]) {
    m.beginPath();
    m.moveTo(x, 8);
    m.lineTo(x + 8, 0);
    m.stroke();
  }
  muster = s.createPattern(c, "repeat");
  return muster;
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
  // Was noch kein Befehl ist, steht auf Gelb statt auf Weiß
  s.strokeStyle = w.vorschau ? "#ffd34d" : "rgb(255 255 255 / 0.9)";
  s.lineWidth = w.vorschau ? 6.5 : 5;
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
export const mitte = (a: readonly [number, number], b: readonly [number, number]): Rgb => mitteVon(punkt(...a), punkt(...b));
export const mitteVon = (p: Rgb, q: Rgb): Rgb => {
  const s = [p[0] + q[0], p[1] + q[1], p[2] + q[2]] as Rgb;
  const l = Math.hypot(...s) || 1;
  return [s[0] / l, s[1] / l, s[2] / l];
};
