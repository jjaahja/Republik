/** Was Karte und Tafeln über Luftwaffe, Flugabwehr und Fernwaffen wissen müssen. Reine Funktionen ohne React. */
import { spiel } from "../../spiel.config.ts";
import { breite, type Karte, laenge } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import {
  BEREIT,
  HUB,
  JET,
  MITTEL,
  SCHLAEGE,
  SCHUTZ,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  Z_ABWEHR,
  Z_BAHN,
  Z_DEPOT,
  Z_FLUGPLATZ,
  Z_HAFEN,
  Z_RAFFINERIE,
  Z_RUESTUNG,
  Z_STROM,
} from "../sim/zustand.ts";
import { bahn, type Kreis, type Luftbild, OHNE, type Platz } from "./globus/luftbild.ts";
import { punkt } from "./globus/netz.ts";
import { besitzVon, depotsVon, FEIND, FREUND, ICH, kmZwischen } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";

export type Geschwader = Ansicht["geschwader"][string];
type S = Pick<Steuerung, "k" | "a" | "seiten">;
export const AUFTRAEGE = [
  [BEREIT, "Bereitschaft", "Sie fliegen nicht und schonen Maschinen und Besatzungen."],
  [
    UEBERLEGENHEIT,
    "Überlegenheit",
    "Sie kämpfen um den Himmel. Wer ihn beherrscht, hat Vorteile in jedem Gefecht, beim Marsch und beim Nachschub.",
  ],
  [UNTERSTUETZUNG, "Unterstützung", "Sie greifen Truppen an der Front an. Über dichter Flugabwehr kostet das Maschinen."],
  [SCHLAEGE, "Schläge", "Sie greifen Depots, Bahn und Flugplätze hinter der Front an."],
  [SCHUTZ, "Schutz", "Sie fangen Drohnen und Marschflugkörper über der Zone ab und verwehren dem Gegner den Himmel."],
] as const;
export const ZIELARTEN = ["Depot", "Bahn", "Flugplatz", "Rüstungsbetriebe", "Luftabwehr", "Hafen", "Kraftwerke", "Raffinerie"] as const;
export const ZIELTEXT = [
  "Weniger Nachschub für alle Truppen, die von hier leben. Ein Teil des Lagers verbrennt.",
  "Weniger Nachschub über diese Strecke. Ist schnell geflickt.",
  "Weniger Einsätze von hier. Abgestellte Flugzeuge gehen verloren.",
  "Weniger Rüstung. Die Reparatur dauert lange.",
  "Zerstört Batterien und öffnet den Himmel.",
  "Trifft Kriegsschiffe am Kai und in der Werft. Über den Hafen kommen weniger Handel und Nachschub.",
  "Weniger Strom für Betriebe im ganzen Land. Bis zu einem Viertel Ausfall gleicht die Reserve aus.",
  "Weniger Treibstoff. Fehlt er, stockt der Nachschub und Flugzeuge bleiben am Boden.",
] as const;
export const WAFFEN = ["Angriffsdrohnen", "Marschflugkörper", "Ballistische Raketen"] as const;
export const maschinen = (art: number, n: number) =>
  art === HUB ? (n === 1 ? "1 Hubschrauber" : `${n} Hubschrauber`) : n === 1 ? "1 Flugzeug" : `${n} Flugzeuge`;
export const geschwaderText = (n: number) => (n === 1 ? "1 Geschwader" : `${n} Geschwader`);
export const batterien = (n: number) => (n === 1 ? "1 Batterie" : `${n} Batterien`);

export const radius = (art: number) => spiel.luft.reichweite[art - JET] as number;
export const reicht = (k: Karte, g: Pick<Geschwader, "ort" | "art">, zone: number) =>
  kmZwischen(k, g.ort, k.zonen[zone]?.mitte ?? g.ort) <= radius(g.art);
export const eigeneGeschwader = (a: Pick<Ansicht, "geschwader">) =>
  Object.entries(a.geschwader).map(([n, g]) => [Number(n), g] as [number, Geschwader]);

/** Wie es am Himmel steht, in Worten */
export const himmelText = (x: number) =>
  x >= 50
    ? "Der Himmel gehört uns"
    : x >= 15
      ? "Wir sind im Vorteil"
      : x > -15
        ? "Umkämpft"
        : x > -50
          ? "Der Gegner ist im Vorteil"
          : "Der Himmel gehört dem Gegner";

/** Orte mit Flughafen, dazu Städte, wenn ein Staat keinen Flughafen hat oder nur Hubschrauber landen sollen */
export function flugplaetzeVon({ k, a }: S, staat: number, auchStaedte = false): number[] {
  const mein = (i: number) => besitzVon(k, a, i) === staat;
  const l: number[] = [];
  for (let i = 0; i < k.n; i++) if ((k.anlagen[i] as number) & 2 && mein(i)) l.push(i);
  if (l.length && !auchStaedte) return l;
  return [...new Set([...l, ...depotsVon(k).filter(mein)])];
}
/** Was beim Antippen gemeint war: der nächste passende Ort im Umkreis, sonst die Zelle selbst */
export function naechster(k: Karte, zelle: number, orte: Iterable<number>, km = 70): number {
  let best = zelle;
  let min = km;
  for (const i of orte) {
    const d = kmZwischen(k, i, zelle);
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return best;
}
/** Geplant wird auch gegen Staaten, mit denen der Krieg erst bevorsteht, nie gegen eigenes oder verbündetes Land */
const ziel =
  ({ k, a, seiten }: S, geplant: boolean) =>
  (i: number) => {
    const x = seiten[besitzVon(k, a, i)];
    return geplant ? x !== ICH && x !== FREUND : x === FEIND;
  };
/** Feindliche Städte, Flughäfen, Häfen und entdeckte Stellungen */
export function* zielorte(s: S, geplant = false): Generator<number> {
  const { k, a } = s;
  const feind = ziel(s, geplant);
  for (const i of depotsVon(k)) if (feind(i)) yield i;
  for (let i = 0; i < k.n; i++) if ((k.anlagen[i] as number) & 3 && feind(i)) yield i;
  for (const x of Object.values(a.fremdeLuft)) if (x[4] + x[5] > 0 && feind(x[0])) yield x[0];
}
/** Nächster eigener Ort, von dem aus Fernwaffen starten, und die Entfernung. Dieselbe Regel wie in der Simulation. */
export function startplatz(s: S, ziel: number): { von: number; km: number } {
  const ich = s.seiten.indexOf(ICH);
  let von = -1;
  let km = Infinity;
  const pruefe = (i: number) => {
    if (besitzVon(s.k, s.a, i) !== ich) return;
    const d = kmZwischen(s.k, i, ziel);
    if (d < km) {
      km = d;
      von = i;
    }
  };
  for (const i of depotsVon(s.k)) pruefe(i);
  for (let i = 0; i < s.k.n; i++) if ((s.k.anlagen[i] as number) & 2) pruefe(i);
  return { von, km };
}
/** Was es an diesem feindlichen Ort zu treffen gibt, soweit wir es wissen */
export function zielartenVon(s: S, zelle: number, geplant = false): number[] {
  const { k, a } = s;
  const gilt = ziel(s, geplant);
  if (!gilt(zelle)) return [];
  const depot = depotsVon(k).includes(zelle);
  const l: number[] = [];
  if (depot) l.push(Z_DEPOT);
  if (k.schiene[zelle]) l.push(Z_BAHN);
  if ((k.anlagen[zelle] as number) & 2) l.push(Z_FLUGPLATZ);
  if (depot) l.push(Z_RUESTUNG, Z_STROM);
  if (a.welt.raffinerien.includes(zelle)) l.push(Z_RAFFINERIE);
  if ((k.anlagen[zelle] as number) & 1) l.push(Z_HAFEN);
  if (Object.values(a.fremdeLuft).some((x) => x[0] === zelle && x[4] + x[5] > 0 && (geplant || s.seiten[x[1]] === FEIND))) l.push(Z_ABWEHR);
  return l;
}
/** Bekannte feindliche Batterien, die diesen Ort schützen */
export function schutzUm({ k, a, seiten }: S, zelle: number): number {
  const [mittel, weit] = spiel.fern.reichweiteAbwehr as [number, number];
  let n = 0;
  for (const [ort, staat, , , m, w] of Object.values(a.fremdeLuft)) {
    if (seiten[staat] !== FEIND) continue;
    const km = kmZwischen(k, ort, zelle);
    if (km <= mittel) n += m;
    if (km <= weit) n += w;
  }
  return n;
}
/** Anteil, der bisher durchkam, je Waffe. Null ohne Erfahrung. */
export const quoten = (fern: readonly number[]) => [0, 1, 2].map((i) => (fern[i] ? (fern[i + 3] as number) / fern[i] : null));

/** Lohnende Ziele für Fernschläge: bekannte Flugabwehr und Flugplätze, dann große Städte in Reichweite */
export function schlagziele(s: S): { zelle: number; art: number; km: number }[] {
  const { k, a, seiten } = s;
  const ich = seiten.indexOf(ICH);
  const starts = [...depotsVon(k), ...flugplaetzeVon(s, ich)].filter((i) => besitzVon(k, a, i) === ich);
  const km = (i: number) => starts.reduce((m, x) => Math.min(m, kmZwischen(k, x, i)), Infinity);
  const weit = Math.max(...spiel.fern.reichweite);
  const l = new Map<number, { zelle: number; art: number; km: number; wert: number }>();
  const nimm = (zelle: number, art: number, wert: number) => {
    if (l.has(zelle)) return;
    const d = km(zelle);
    if (d <= weit) l.set(zelle, { zelle, art, km: d, wert: wert / (250 + d) });
  };
  for (const [ort, staat, jets, , mittel, fern] of Object.values(a.fremdeLuft)) {
    if (seiten[staat] !== FEIND || seiten[besitzVon(k, a, ort)] !== FEIND) continue;
    if (jets > 20 && (k.anlagen[ort] as number) & 2) nimm(ort, Z_FLUGPLATZ, jets * 25);
    else if (mittel + fern > 0) nimm(ort, Z_ABWEHR, (mittel + 2 * fern) * 200);
  }
  const raffinerien = new Set(a.welt.raffinerien);
  for (const d of depotsVon(k))
    if (seiten[besitzVon(k, a, d)] === FEIND) nimm(d, raffinerien.has(d) ? Z_RAFFINERIE : Z_DEPOT, Math.sqrt(k.bev[d] as number));
  return [...l.values()].sort((x, y) => y.wert - x.wert).slice(0, 6);
}

const an = (k: Karte, i: number) => punkt(breite(k, i), laenge(k, i));
/** Alles, was die Karte vom Luftkrieg zeichnet. `kreis` ist die Reichweite, um die es gerade geht. */
export function luftbildVon(
  k: Karte,
  a: Pick<Ansicht, "geschwader" | "stellungen" | "fremdeLuft" | "schlaege" | "himmel" | "einschlaege" | "zeit">,
  seiten: Uint8Array,
  zone: number,
  kreis: { ort: number; km: number } | null,
): Luftbild {
  const himmel = new Int16Array(k.zonen.length).fill(OHNE);
  for (const [z, x] of Object.entries(a.himmel)) himmel[Number(z)] = x;
  const plaetze = new Map<string, Platz>();
  const kreise: Kreis[] = [];
  const platz = (zelle: number, seite: number, jets: number, hubs: number, id: number) => {
    const key = `${zelle}:${seite}`;
    let x = plaetze.get(key);
    if (!x) plaetze.set(key, (x = { p: an(k, zelle), zelle, seite, jets: 0, hubs: 0, ids: [], geschaetzt: seite > FREUND }));
    x.jets += jets;
    x.hubs += hubs;
    if (id) x.ids.push(id);
  };
  const [mittel, weit] = spiel.fern.reichweiteAbwehr as [number, number];
  const schutz = new Set<string>();
  const decke = (ort: number, seite: number, km: number) => {
    const key = `${ort}:${seite}:${km}`;
    if (schutz.has(key)) return;
    schutz.add(key);
    kreise.push({ mitte: [breite(k, ort), laenge(k, ort)], km, art: "abwehr", seite });
  };
  for (const [n, g] of eigeneGeschwader(a))
    platz(g.ort, ICH, g.art === JET ? g.zahl + g.kaputt : 0, g.art === HUB ? g.zahl + g.kaputt : 0, n);
  for (const x of Object.values(a.stellungen)) decke(x.ort, ICH, x.art === MITTEL ? mittel : weit);
  for (const [ort, staat, jets, hubs, m, w] of Object.values(a.fremdeLuft)) {
    const seite = seiten[staat] as number;
    if (jets + hubs) platz(ort, seite, jets, hubs, 0);
    if (m) decke(ort, seite, mittel);
    if (w) decke(ort, seite, weit);
  }
  if (kreis) kreise.push({ mitte: [breite(k, kreis.ort), laenge(k, kreis.ort)], km: kreis.km, art: "radius", seite: ICH });
  const jetzt = a.zeit.stunde;
  // Mehrere Einschläge an einem Ort: Der jüngste zählt, ein Treffer schlägt einen abgefangenen
  const orte = new Map<number, number[]>();
  for (const x of Object.values(a.einschlaege)) {
    const da = orte.get(x[0] as number);
    if (!da || Number((x[4] as number) > 0) - Number((da[4] as number) > 0) > 0 || (x[1] as number) > (da[1] as number))
      orte.set(x[0] as number, x);
  }
  return {
    himmel,
    zone,
    plaetze: [...plaetze.values()].sort((x, y) => y.jets + y.hubs - x.jets - x.hubs),
    kreise,
    fluege: a.schlaege.map((x) => ({
      punkte: bahn(an(k, x.von), an(k, x.ziel)),
      anteil: Math.min(1, Math.max(0, (jetzt - x.ab) / Math.max(1, x.an - x.ab))),
    })),
    einschlaege: [...orte.values()].map((x) => ({
      p: an(k, x[0] as number),
      unser: seiten[x[2] as number] === ICH || seiten[x[2] as number] === FREUND,
      getroffen: (x[4] as number) > 0,
      alter: Math.min(1, (jetzt - (x[1] as number)) / spiel.fern.einschlagStunden),
    })),
  };
}
