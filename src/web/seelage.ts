/** Was Karte und Tafeln über Flotten, Seezonen und Seehandel wissen müssen. Reine Funktionen ohne React. */
import { spiel } from "../../spiel.config.ts";
import { breite, type Karte, KEINE_SEE, laenge } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { BLOCKADE, DECKUNG, GELEIT, HERRSCHAFT, IM_HAFEN, LANDER, TRAEGER, UJAGD } from "../sim/zustand.ts";
import { bahn } from "./globus/luftbild.ts";
import { punkt, type Rgb } from "./globus/netz.ts";
import { RUHIG, type Schiffe, type Seebild } from "./globus/seebild.ts";
import { besitzVon, depotsVon, FEIND, FREUND, ICH, kmZwischen, wo } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";

export type Flotte = Ansicht["flotten"][string];
type S = Pick<Steuerung, "k" | "a" | "seiten">;
export const SEEAUFTRAEGE = [
  [HERRSCHAFT, "Seeherrschaft", "Sie suchen das Gefecht. Wer eine Seezone beherrscht, schützt den eigenen Verkehr und kann dort landen."],
  [BLOCKADE, "Blockade", "Sie halten feindliche Handelsschiffe und Transporte auf. Dem Gegner fehlen Einfuhr und Nachschub."],
  [GELEIT, "Geleit", "Sie begleiten Handelsschiffe und Truppentransporte und meiden den Kampf."],
  [UJAGD, "U-Jagd", "Sie suchen feindliche U-Boote. U-Boote selbst können das nicht."],
  [DECKUNG, "Landung decken", "Sie sichern Landungstruppen und beschießen den Strand. Das hilft beim Sturm auf die Küste."],
] as const;
export const KLASSEN = [
  ["Flugzeugträger", "Flugzeugträger"],
  ["Kampfschiff", "Kampfschiffe"],
  ["Korvette oder Boot", "Korvetten und Boote"],
  ["U-Boot", "U-Boote"],
  ["Landungsschiff", "Landungsschiffe"],
] as const;
/** Platz der U-Boote und der Landungsschiffe unter den Klassen */
export const TAUCH = 3;
export const LANDEND = LANDER - TRAEGER;
export const summe = (l: readonly number[]) => l.reduce((x, y) => x + y, 0);
export const schiffe = (n: number) => (n === 1 ? "1 Schiff" : `${n} Schiffe`);
export const flottenText = (n: number) => (n === 1 ? "1 Flotte" : `${n} Flotten`);
export const seename = (k: Karte, zone: number) => k.seezonen[zone]?.name ?? "See";
export const eigeneFlotten = (a: Pick<Ansicht, "flotten">) => Object.entries(a.flotten).map(([n, f]) => [Number(n), f] as [number, Flotte]);
/** Schiffe je Klasse in Worten: „2 Kampfschiffe, 5 Boote“ */
export const klassenText = (l: readonly number[]) => l.flatMap((n, i) => (n ? [`${n} ${KLASSEN[i]?.[n === 1 ? 0 : 1]}`] : [])).join(", ");
/** Anteil der Bordabwehr, der noch da ist. Null, wenn die Schiffe keine haben. */
export function bordstand(f: Pick<Flotte, "schiffe" | "bord">): number | null {
  const voll = f.schiffe.reduce((x, n, i) => x + n * (spiel.see.bord[i] as number), 0);
  return voll ? Math.min(1, f.bord / voll) : null;
}
export const nurTaucher = (f: Flotte) => summe(f.schiffe) + summe(f.dock) === (f.schiffe[TAUCH] as number) + (f.dock[TAUCH] as number);

/** Wie es auf See steht, in Worten */
export const seeText = (x: number) =>
  x >= 50
    ? "Wir beherrschen diese See"
    : x >= 15
      ? "Wir sind im Vorteil"
      : x > -15
        ? "Umkämpft"
        : x > -50
          ? "Der Gegner ist im Vorteil"
          : "Der Gegner beherrscht diese See";
/** Fahrzeit in Worten, ab zwei Tagen in Tagen */
export const fahrzeit = (km: number) => {
  const h = Math.max(6, Math.ceil(km / spiel.see.kmJeStunde));
  return h < 48 ? `${h} Stunden` : `${Math.round(h / 24)} Tage`;
};

/** Seewege von einer Zone aus. Kriegsschiffe hält auch eine Engstelle auf, die nur für sie gesperrt ist. */
export function seewege(k: Karte, engen: readonly number[], von: number, kriegsschiff: boolean): Float64Array {
  const km = new Float64Array(k.seezonen.length).fill(Infinity);
  if (!k.seezonen[von]) return km;
  km[von] = 0;
  const offen = new Set([von]);
  while (offen.size) {
    let z = -1;
    for (const x of offen) if (z < 0 || (km[x] as number) < (km[z] as number)) z = x;
    offen.delete(z);
    for (const [n, weit, enge] of k.seezonen[z]?.wege ?? []) {
      const zu = enge >= 0 ? engen[enge] : 0;
      if (zu === 1 || (zu === 2 && kriegsschiff)) continue;
      const d = (km[z] as number) + weit;
      if (d < (km[n] as number)) {
        km[n] = d;
        offen.add(n);
      }
    }
  }
  return km;
}
export const istHafen = (k: Karte, i: number) => ((k.anlagen[i] as number) & 1) === 1 && k.seezone[i] !== KEINE_SEE;
/** Eigene Häfen, auf Wunsch auch die der Verbündeten */
export function haefenVon({ k, a, seiten }: S, auchFreunde: boolean): number[] {
  const l: number[] = [];
  for (let i = 0; i < k.n; i++) {
    if (!istHafen(k, i)) continue;
    const x = seiten[besitzVon(k, a, i)];
    if (x === ICH || (auchFreunde && x === FREUND)) l.push(i);
  }
  return l;
}
export interface Landungsbild {
  /** Kürzester Seeweg von einem eigenen Hafen, null ohne freien Weg */
  hafen: number;
  km: number;
  zone: number;
  /** Ziel hat einen Hafen, darüber kommt mehr Nachschub */
  amHafen: boolean;
  brigaden: number;
  soldaten: number;
}
/** Was eine Landung an dieser Küste erwartet, soweit wir es wissen. Null, wenn dort keine Küste ist oder kein Seeweg hinführt. */
export function landungsbild(s: S, ziel: number, nahe: number): Landungsbild | null {
  const { k, a, seiten } = s;
  const zone = k.seezone[ziel] as number;
  if (zone === KEINE_SEE || !a.see) return null;
  const weit = seewege(k, a.see.engen, zone, false);
  let hafen = -1;
  let km = Infinity;
  let min = Infinity;
  // Wie der Stab wählt: kurzer Seeweg und ein Hafen nahe bei der Armee
  for (const h of haefenVon(s, true)) {
    const z = k.seezone[h] as number;
    const d = z === zone ? kmZwischen(k, h, ziel) * 1.3 : (weit[z] as number);
    const w = d + kmZwischen(k, h, nahe) * 0.5;
    if (w < min) {
      min = w;
      km = d;
      hafen = h;
    }
  }
  if (hafen < 0) return null;
  const nah = Object.values(a.fremde).filter((x) => seiten[x[1]] === FEIND && kmZwischen(k, x[0], ziel) < 120);
  return {
    hafen,
    km,
    zone,
    amHafen: istHafen(k, ziel),
    brigaden: nah.reduce((n, x) => n + x[2], 0),
    soldaten: nah.reduce((n, x) => n + x[3], 0),
  };
}
/** Feindliche Küstenstädte, die über See erreichbar sind: groß und nah zuerst */
export function landeziele(s: S): { zelle: number; km: number }[] {
  const { k, a, seiten } = s;
  if (!a.see) return [];
  const ich = seiten.indexOf(ICH);
  // Auch wem ein Ultimatum von uns läuft, dort lässt sich schon planen
  const gegner = new Set(a.welt.ultimaten.filter((u) => u.von === ich).map((u) => u.an));
  seiten.forEach((x, nr) => {
    if (x === FEIND) gegner.add(nr);
  });
  if (!gegner.size) return [];
  const felder = new Map<number, Float64Array>();
  for (const h of haefenVon(s, true)) {
    const z = k.seezone[h] as number;
    if (!felder.has(z)) felder.set(z, seewege(k, a.see.engen, z, false));
  }
  if (!felder.size) return [];
  const namen = new Set<string>();
  const l: { zelle: number; km: number; wert: number }[] = [];
  for (const zelle of new Set([...depotsVon(k), ...Array.from({ length: k.n }, (_, i) => i).filter((i) => istHafen(k, i))])) {
    if (k.seezone[zelle] === KEINE_SEE || !gegner.has(besitzVon(k, a, zelle))) continue;
    let km = Infinity;
    for (const f of felder.values()) km = Math.min(km, f[k.seezone[zelle] as number] as number);
    if (km < 8000) l.push({ zelle, km, wert: Math.sqrt((k.bev[zelle] as number) + 2e4) / (400 + km) });
  }
  return l
    .sort((x, y) => y.wert - x.wert)
    .slice(0, 20)
    .filter((x) => !namen.has(wo(k, x.zelle)) && namen.add(wo(k, x.zelle)))
    .slice(0, 5);
}
const mitte = (k: Karte, zone: number): Rgb => punkt(...(k.seezonen[zone]?.mitte ?? [0, 0]));
/** Zwei Zonen verbinden, durch eine Engstelle, falls eine dazwischen liegt */
function strecke(k: Karte, x: number, y: number): Rgb[] {
  const enge = k.seezonen[x]?.wege.find((w) => w[0] === y)?.[2] ?? -1;
  const e = k.engen[enge];
  if (!e) return bahn(mitte(k, x), mitte(k, y), 12);
  return [...bahn(mitte(k, x), punkt(...e.ort), 8), ...bahn(punkt(...e.ort), mitte(k, y), 8).slice(1)];
}
const kursVon = (k: Karte, weg: readonly number[]) => weg.slice(1).flatMap((z, i) => strecke(k, weg[i] as number, z));

/** Alles, was die Karte vom Seekrieg zeichnet. `gewaehlt` sind die Flotten, um die es gerade geht. */
export function seebildVon(
  k: Karte,
  a: Pick<Ansicht, "see" | "flotten" | "fremdeFlotten" | "meer" | "versenkungen" | "zeit">,
  seiten: Uint8Array,
  zone: number,
  gewaehlt: readonly number[],
): Seebild {
  const lage = new Int16Array(k.seezonen.length).fill(RUHIG);
  // Ohne eigenen Anteil kämpfen dort andere, das ist nicht unsere Lage
  for (const [z, x] of Object.entries(a.meer)) if (x[0] || x[1]) lage[Number(z)] = x[0];
  const orte = new Map<string, Schiffe>();
  const dazu = (z: number, hafen: number, seite: number, staat: number, zahl: number, id: number) => {
    if (!zahl) return;
    const key = `${hafen < 0 ? z : `h${hafen}`}:${seite}`;
    let x = orte.get(key);
    if (!x) {
      const p = hafen < 0 ? mitte(k, z) : punkt(breite(k, hafen), laenge(k, hafen));
      orte.set(key, (x = { p, zone: z, hafen, seite, staat, zahl: 0, ids: [], geschaetzt: seite !== ICH && seite !== FREUND }));
    }
    x.zahl += zahl;
    if (id) x.ids.push(id);
  };
  for (const [n, f] of eigeneFlotten(a)) {
    const imHafen = f.zone < 0;
    dazu(imHafen ? (k.seezone[f.hafen] as number) : f.zone, imHafen ? f.hafen : -1, ICH, seiten.indexOf(ICH), summe(f.schiffe), n);
    // Schiffe in der Werft bleiben im Hafen, auch wenn die Flotte auf See ist
    dazu(k.seezone[f.hafen] as number, f.hafen, ICH, seiten.indexOf(ICH), summe(f.dock), n);
  }
  for (const [z, hafen, staat, ...n] of Object.values(a.fremdeFlotten)) dazu(z, hafen, seiten[staat] as number, staat, summe(n), 0);

  // Handelswege, die ein Stück gemeinsam haben, werden dort zu einem breiteren
  const stuecke = new Map<string, { x: number; y: number; anteil: number; an: number }>();
  for (const [weg, anteil, an] of a.see?.wege ?? [])
    for (let i = 1; i < weg.length; i++) {
      const [x, y] = [weg[i - 1] as number, weg[i] as number];
      const key = x < y ? `${x}:${y}` : `${y}:${x}`;
      const e = stuecke.get(key);
      if (e) {
        e.anteil += anteil / 100;
        e.an += (anteil * an) / 1e4;
      } else stuecke.set(key, { x, y, anteil: anteil / 100, an: (anteil * an) / 1e4 });
    }
  const f = gewaehlt.length === 1 ? a.flotten[gewaehlt[0] as number] : undefined;
  const jetzt = a.zeit.stunde;
  return {
    lage,
    zone,
    // Eigene zuerst, damit sie in ihrer Zone oben stehen, dann große vor kleinen
    schiffe: [...orte.values()].sort((x, y) => (x.seite || 9) - (y.seite || 9) || y.zahl - x.zahl),
    wege: [...stuecke.values()].map((x) => ({
      punkte: strecke(k, x.x, x.y),
      anteil: Math.min(1, x.anteil),
      an: x.anteil ? x.an / x.anteil : 1,
    })),
    engen: k.engen.map((e, i) => ({ p: punkt(...e.ort), name: e.name, stand: a.see?.engen[i] ?? 0 })),
    koepfe: (a.see?.koepfe ?? []).map((i) => punkt(breite(k, i), laenge(k, i))),
    versenkt: Object.values(a.versenkungen).map((x) => ({
      zone: x[0] as number,
      unser: seiten[x[2] as number] === ICH || seiten[x[2] as number] === FREUND,
      zahl: x[4] as number,
      alter: Math.min(1, (jetzt - (x[1] as number)) / Math.max(1, spiel.see.meldenStunden)),
    })),
    kurs: f && f.zone >= 0 && f.weg.length ? kursVon(k, [f.zone, ...f.weg]) : [],
  };
}
/** Was eine Flotte gerade tut */
export function flottenlage(k: Karte, f: Flotte): string {
  const auftrag = SEEAUFTRAEGE.find((x) => x[0] === f.auftrag)?.[1] ?? "";
  if (f.zone < 0 && f.weg.length) return `Läuft aus nach ${seename(k, f.ziel)}, dann ${auftrag}`;
  if (f.zone < 0) return summe(f.schiffe) ? `Im Hafen, ${wo(k, f.hafen)}` : `In der Werft, ${wo(k, f.hafen)}`;
  if (f.auftrag === IM_HAFEN) return `Auf dem Rückweg nach ${wo(k, f.hafen)}, jetzt ${seename(k, f.zone)}`;
  if (f.weg.length) return `Unterwegs nach ${seename(k, f.ziel)}, dann ${auftrag}`;
  return `${auftrag}, ${seename(k, f.zone)}`;
}
