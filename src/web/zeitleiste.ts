/** Zeitleiste einer Operation: Wann beginnt welche Phase, wie lange braucht welche Armee, was ist schon geschehen? Reine Rechnung. */
import { spiel } from "../../spiel.config.ts";
import {
  AUSGEFALLEN,
  beginntUm,
  E_SCHLAG,
  type Einsatz,
  LAEUFT as IM_EINSATZ,
  type Operation,
  P_BEFEHL,
  P_START,
  P_STUNDEN,
  P_ZIELE,
  VORBEI,
  WARTET,
} from "../shared/operationen.ts";
import { ERREICHT, LAEUFT } from "../shared/regeln.ts";
import type { ArmeeSicht, Partnersicht } from "../sim/index.ts";

/** Eigene Armee oder die eines Verbündeten: Beide tragen, was die Leiste braucht */
type Einheit = Pick<ArmeeSicht, keyof Partnersicht & keyof ArmeeSicht>;
interface Verlauf {
  armee: number;
  seit: number;
  bis: number;
  ende: number;
  aussicht: readonly number[];
}
interface Bild {
  zeit: { stunde: number };
  armeen: Readonly<Record<string, Einheit>>;
  berichte: Readonly<Record<string, Verlauf>>;
}
/** Alle Zeiten als Spielstunde */
export interface Zeile {
  armee: number;
  phase: number;
  /** ohne: kein Angriffsplan. fesselt: greift an, bis die Operation endet. ungewiss: Dauer lässt sich nicht schätzen */
  art: "angriff" | "fesselt" | "ungewiss" | "ohne";
  /** Beginn des Vorbereitungsfeuers oder des Angriffs, wenn keins geplant ist */
  feuer: number;
  von: number;
  /** Erwartetes Ende: frühestens, spätestens */
  frueh: number;
  spaet: number;
  /** Was wirklich geschah: Beginn, Ende oder jetzt, genommene Ziele von 0 bis 1 */
  echt: { von: number; bis: number; stand: number; fertig: boolean } | null;
  /** Verspätung gegenüber der Erwartung in Stunden, 0 im Plan */
  hinten: number;
  /** Stunden nach dem Beginn der Phase, wenn die Armee nach der Uhr beginnt, sonst null */
  versatz: number | null;
  /** Landung: Ende des Sammelns im Hafen und Ankunft am Strand. Ist sie schon auf See, spätestens. */
  strand: { see: number; land: number; aufSee: boolean } | null;
}
/** Einsatz von Luftwaffe, Fernwaffen oder Flotte unter den Armeen einer Phase */
export interface Einsatzzeile {
  phase: number;
  e: Einsatz;
  /** Beginn des Auftrags, beim Fernschlag der Startbefehl */
  von: number;
  /** Wirkt ab hier: Einschlag, Ankunft der Flotte, sonst wie von */
  da: number;
  bis: number;
  /** So viele Stunden schlägt es später ein als geplant, weil Vorbereitung und Flug nicht eher reichen */
  spaeter: number;
}
export interface Phasenband {
  von: number;
  frueh: number;
  spaet: number;
  /** Der Beginn steht noch nicht fest, weil er von der vorigen Phase oder einem Befehl abhängt */
  geschaetzt: boolean;
}
export interface Zeitleiste {
  von: number;
  bis: number;
  start: number;
  phasen: Phasenband[];
  zeilen: Zeile[];
  einsaetze: Einsatzzeile[];
}
/** Beim Ziehen: So sähe es mit diesen Stunden aus */
export type Verschiebung = { phase: number; stunden: number } | { armee: number; stunden: number } | { einsatz: number; stunden: number };
/** Was nur die Karte weiß: Vorlauf eines Fernschlags oder Anfahrt einer Flotte, und wie lange eine Landung braucht */
export interface Wege {
  vorlauf: (e: Einsatz) => number;
  strand: (armee: number) => { sammeln: number; uebersetzen: number; aufSee: boolean } | null;
}
const OHNE_WEGE: Wege = { vorlauf: () => 0, strand: () => null };

const [SOFORT, NACH_STUNDEN, NACH_VORBEREITUNG, NACH_ARMEE] = [0, 1, 2, 3];
const FESSELN = 3;
const plant = (x: Einheit) =>
  x.art === 4 ? x.auftrag === "reserve" && x.ziel >= 0 : x.auftrag === "front" && (x.ziel >= 0 || x.art === FESSELN);

/** Teil der Ziele, den eine Armee hat. Bei Linien zählt, was davon schon genommen ist. */
export function anteilVon(a: Pick<Bild, "armeen">, id: number, linie = 0): number {
  const x = a.armeen[id];
  if (!x) return 0;
  if (x.fertig >= 0) return 1;
  return x.ziel < 0 ? 0 : (x.erreicht + linie) / (x.erreicht + 1 + x.etappen.length);
}

/**
 * dauer: erwartete Tage bis zum letzten Ziel einer Armee, leer, wenn sie sich nicht schätzen lässt.
 * linie: Teil der laufenden Etappe, der schon genommen ist.
 */
export function zeitleiste(
  o: Pick<Operation, "phasen" | "seit" | "bis" | "steckt">,
  a: Bild,
  dauer: (armee: number) => readonly [number, number] | null,
  linie: (armee: number) => number = () => 0,
  neu?: Verschiebung,
  wege: Wege = OHNE_WEGE,
): Zeitleiste {
  const jetzt = o.bis >= 0 ? o.bis : a.zeit.stunde;
  const start = o.seit >= 0 ? o.seit : jetzt;
  const phasen: Phasenband[] = [];
  const zeilen: Zeile[] = [];
  const berichte = Object.values(a.berichte).sort((x, y) => x.seit - y.seit);
  o.phasen.forEach((p, nr) => {
    const vor = phasen[nr - 1];
    const wert = neu && "phase" in neu && neu.phase === nr ? neu.stunden : p.beginn[1];
    const art = p.beginn[0];
    let von = p.ab;
    if (von < 0) {
      if (!nr || !vor) von = start;
      else if (art === P_START) von = start + wert;
      else if (art === P_STUNDEN) von = vor.von + wert;
      else if (art === P_ZIELE) von = vor.von + ((vor.frueh + vor.spaet) / 2 - vor.von) * (wert / 100);
      else von = vor.spaet;
      von = Math.max(jetzt, Math.round(von));
    }
    const geschaetzt = p.ab < 0 && nr > 0 && (art === P_ZIELE || art === P_BEFEHL || !!vor?.geschaetzt);
    const l = p.armeen.flatMap((id): Zeile[] => {
      const x = a.armeen[id];
      if (!x) return [];
      const verschoben = neu && "armee" in neu && neu.armee === id ? neu.stunden : null;
      const versatz = verschoben ?? (x.start[0] === SOFORT ? 0 : x.start[0] === NACH_STUNDEN ? x.start[1] : null);
      const bericht = p.ab >= 0 ? berichte.findLast((b) => b.armee === id && (b.ende === LAEUFT || b.seit >= p.ab)) : undefined;
      const fertig = x.fertig >= 0 && p.ab >= 0;
      const zeile = { armee: id, phase: nr, versatz, hinten: 0, echt: null, strand: null };
      if (!bericht && !fertig && !plant(x)) return [{ ...zeile, art: "ohne", feuer: von, von, frueh: von, spaet: von }];
      let beginn = von + (versatz ?? 0);
      if (versatz === null && x.start[0] === NACH_VORBEREITUNG)
        beginn = Math.max(von, jetzt + Math.ceil(Math.max(0, x.start[1] / 100 - x.plan) * spiel.armee.planStunden));
      if (versatz === null && x.start[0] === NACH_ARMEE) {
        const wer = zeilen.find((y) => y.armee === x.start[2]);
        const n = 1 + (a.armeen[x.start[2]]?.etappen.length ?? 0);
        if (wer) beginn = Math.max(von, Math.round(wer.von + ((wer.frueh + wer.spaet) / 2 - wer.von) * Math.min(1, x.start[1] / n)));
      }
      const feuer = beginn;
      beginn += x.feuer;
      if (bericht) beginn = bericht.seit;
      else if (x.feuerBis >= 0) beginn = x.feuerBis;
      else if (p.ab >= 0 && !x.los) beginn = Math.max(jetzt, beginn);
      const [, , fruehTage, spaetTage] = bericht?.aussicht ?? [];
      const tage =
        fruehTage !== undefined && spaetTage !== undefined ? ([fruehTage, spaetTage] as const) : fertig || x.ziel < 0 ? null : dauer(id);
      const echtBis = fertig ? x.fertig : bericht && bericht.ende !== LAEUFT ? bericht.bis : jetzt;
      const echt =
        bericht || fertig
          ? {
              von: beginn,
              bis: Math.max(beginn, echtBis),
              stand: fertig || bericht?.ende === ERREICHT ? 1 : anteilVon(a, id, linie(id)),
              fertig: fertig || bericht?.ende === ERREICHT,
            }
          : null;
      const w = tage || fertig ? null : wege.strand(id);
      const see = w && Math.max(echt ? jetzt : beginn, beginn) + (w.aufSee ? 0 : w.sammeln);
      const strand = w && see !== null ? { see, land: see + w.uebersetzen, aufSee: w.aufSee } : null;
      const spaet = tage ? beginn + tage[1] * 24 : (strand?.land ?? echt?.bis ?? beginn);
      return [
        {
          ...zeile,
          art: tage || fertig ? "angriff" : x.art === FESSELN && x.ziel < 0 ? "fesselt" : "ungewiss",
          feuer: bericht ? beginn - x.feuer : Math.min(feuer, beginn),
          von: beginn,
          frueh: tage ? beginn + tage[0] * 24 : spaet,
          spaet,
          echt,
          strand,
          hinten: echt && !echt.fertig && tage ? Math.max(0, jetzt - spaet) : 0,
        },
      ];
    });
    const mit = l.filter((z) => z.art === "angriff" || z.strand);
    // Ohne Armeen mit Ziel zählt der letzte Fernschlag
    const schlaege = p.einsaetze.filter((e) => e.art === E_SCHLAG && e.stand !== AUSGEFALLEN).map((e) => von + e.nach);
    const ende = (f: (z: Zeile) => number) => (mit.length ? Math.max(...mit.map(f)) : Math.max(von + 24, ...schlaege));
    const nochOffen = mit.some((z) => !z.echt?.fertig);
    phasen.push({
      von,
      frueh: nochOffen ? ende((z) => (z.echt?.fertig ? z.echt.bis : z.frueh)) : ende((z) => z.echt?.bis ?? z.frueh),
      // Wer schon über der Zeit ist, braucht mindestens noch bis jetzt
      spaet: nochOffen
        ? Math.max(
            ende((z) => (z.echt?.fertig ? z.echt.bis : z.spaet)),
            p.ab >= 0 ? jetzt : 0,
          )
        : ende((z) => z.echt?.bis ?? z.spaet),
      geschaetzt,
    });
    zeilen.push(...l);
  });
  const einsaetze = o.phasen.flatMap((p, nr) =>
    p.einsaetze.map((e) => einsatzzeile(o, nr, e, phasen[nr] as Phasenband, start, jetzt, wege, neu)),
  );
  const von = Math.min(start, ...zeilen.map((z) => z.feuer), ...phasen.map((p) => p.von), ...einsaetze.map((z) => z.von));
  const letztes = Math.max(jetzt, von + 72, ...[...zeilen, ...phasen].map((z) => z.spaet), ...einsaetze.map((z) => z.da));
  // Ohne Ziele in ihrer Phase bleiben auch Geschwader und Flotten bis zum Schluss
  for (const z of einsaetze) {
    const endet = zeilen.some((x) => x.phase === z.phase && x.art === "angriff");
    if (z.bis < 0) z.bis = Math.max(z.da, endet ? (phasen[z.phase]?.spaet ?? 0) : letztes);
  }
  // Gefesselt wird, bis alles vorbei ist
  for (const z of zeilen) if (z.art === "fesselt") z.frueh = z.spaet = z.echt?.fertig ? z.spaet : Math.max(letztes, z.von);
  return { von, bis: letztes + (letztes - von) * 0.03, start, phasen, zeilen, einsaetze };
}
/** bis ist -1, solange das Ende von der Phase abhängt */
function einsatzzeile(
  o: Pick<Operation, "phasen" | "seit" | "steckt">,
  nr: number,
  e: Einsatz,
  band: Phasenband,
  start: number,
  jetzt: number,
  wege: Wege,
  neu?: Verschiebung,
): Einsatzzeile {
  const p = o.phasen[nr] as Operation["phasen"][number];
  const zeile = { phase: nr, e, spaeter: 0 };
  const nach = neu && "einsatz" in neu && neu.einsatz === e.id ? neu.stunden : e.nach;
  const vorlauf = e.stand === WARTET || e.stand === IM_EINSATZ ? wege.vorlauf(e) : 0;
  if (e.stand === AUSGEFALLEN) {
    const um = e.ab >= 0 ? e.ab : band.von + nach;
    return { ...zeile, von: um, da: um, bis: um };
  }
  if (e.art === E_SCHLAG) {
    if (e.stand !== WARTET) return { ...zeile, von: e.stand === IM_EINSATZ ? Math.min(jetzt, e.ab - vorlauf) : e.ab, da: e.ab, bis: e.ab };
    // Steht der Beginn der Phase nicht fest, starten die Waffen erst mit ihr
    const fest = beginntUm({ phasen: o.phasen, steckt: o.steckt, seit: o.seit < 0 ? start : o.seit }, nr) >= 0;
    const da = Math.max(band.von + nach, (fest ? jetzt : band.von) + vorlauf);
    return { ...zeile, von: da - vorlauf, da, bis: da, spaeter: da - band.von - nach };
  }
  if (e.stand === VORBEI) return { ...zeile, von: e.ab, da: e.ab, bis: Math.max(e.ab, p.fertig >= 0 ? p.fertig : jetzt) };
  if (e.stand === IM_EINSATZ) return { ...zeile, von: e.ab, da: vorlauf ? jetzt + vorlauf : e.ab, bis: -1 };
  const von = Math.max(band.von + nach, p.ab >= 0 ? jetzt : 0);
  return { ...zeile, von, da: von + vorlauf, bis: -1 };
}
/** Teilstriche: höchstens so viele, in ganzen Tagen */
export function striche(z: Pick<Zeitleiste, "von" | "bis">, hoechstens: number): number[] {
  const tage = (z.bis - z.von) / 24;
  const schritt = [1, 2, 3, 5, 7, 10, 14, 21, 30, 60].find((n) => tage / n <= hoechstens) ?? 90;
  const l: number[] = [];
  for (let t = z.von; t < z.bis; t += schritt * 24) l.push(t);
  return l;
}
