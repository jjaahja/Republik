/** Im laufenden Gefecht eingreifen: Wer kämpft dort, wer kann helfen, wer gehört abgelöst? Reine Funktionen ohne React. */
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { kmZwischen } from "./lage.ts";

/** So weit darf Hilfe entfernt sein */
const HILFE_KM = 200;
/** Ab dieser Kampffähigkeit gilt eine Brigade als frisch, darunter gehört sie abgelöst */
const FRISCH = 60;
const MUEDE = 45;
const HOECHSTENS = 3;

export interface Eingriff {
  angriff: boolean;
  /** Eigene Brigaden im Gefecht */
  unsere: number[];
  /** Dorthin geht Verstärkung zuerst: die eigene Seite des Gefechts */
  treff: number;
  /** Ausgeruhte Brigaden in der Nähe, die gerade nichts von Hand tun */
  frei: number[];
  /** Frische Brigaden je Stellung, aus der erschöpfte zurückgehen */
  abloesung: { ort: number; brigaden: number[] }[];
}
export function eingriffVon(k: Karte, a: Pick<Ansicht, "gefechte" | "truppen">, zelle: number): Eingriff | null {
  const g = a.gefechte[zelle];
  if (!g) return null;
  const angriff = g[G.angriff] === 1;
  const alle = Object.entries(a.truppen).map(([n, t]) => [Number(n), t] as const);
  const dabei = alle.filter(([, t]) => t[T.lage] === 0 && (angriff ? t[T.naechste] === zelle : t[T.ort] === zelle));
  const unsere = dabei.map(([n]) => n);
  const treff = angriff ? (g[G.von] as number) : zelle;
  const frei = alle
    .filter(
      ([n, t]) => !unsere.includes(n) && !t[T.kampf] && !t[T.hand] && !t[T.bereit] && t[T.lage] === 0 && (t[T.orga] as number) >= FRISCH,
    )
    .map(([n, t]) => [n, kmZwischen(k, treff, t[T.ort] as number)] as const)
    .filter(([, km]) => km < HILFE_KM)
    .sort((x, y) => x[1] - y[1])
    .slice(0, HOECHSTENS)
    .map(([n]) => n);
  const orte = new Map<number, number[]>();
  dabei
    .filter(([, t]) => (t[T.orga] as number) < MUEDE)
    .sort(([, x], [, y]) => (x[T.orga] as number) - (y[T.orga] as number))
    .slice(0, frei.length)
    .forEach(([, t], i) => {
      const ort = t[T.ort] as number;
      orte.set(ort, [...(orte.get(ort) ?? []), frei[i] as number]);
    });
  return { angriff, unsere, treff, frei, abloesung: [...orte].map(([ort, brigaden]) => ({ ort, brigaden })) };
}
