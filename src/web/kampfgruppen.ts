/** Eigene Kampfgruppen: gemerkte Auswahlen, nur in diesem Browser. Strg und Zahl merkt, Alt und Zahl ruft auf. */
import { useCallback, useState } from "react";
import type { Ansicht } from "../sim/index.ts";
import { gleich } from "./armeeleiste.ts";

export const PLAETZE = 9;
/** Platz 1 bis 9 und die Nummern der Brigaden */
export type Kampfgruppen = Readonly<Record<number, readonly number[]>>;

/** Liest einen gespeicherten Stand. Was nicht passt, fällt weg. */
export function leseGruppen(text: string | null): Kampfgruppen {
  let x: unknown;
  try {
    x = JSON.parse(text ?? "");
  } catch {
    return {};
  }
  if (typeof x !== "object" || x === null) return {};
  const m: Record<number, number[]> = {};
  for (const [nr, ids] of Object.entries(x)) {
    const n = Number(nr);
    if (n >= 1 && n <= PLAETZE && Array.isArray(ids) && ids.length && ids.every((i) => Number.isSafeInteger(i))) m[n] = ids;
  }
  return m;
}
/** Nur Brigaden, die es noch gibt. Leere Gruppen fehlen. */
export const lebende = (g: Kampfgruppen, a: Pick<Ansicht, "truppen">): [nr: number, ids: number[]][] =>
  Object.entries(g).flatMap(([nr, ids]) => {
    const da = ids.filter((n) => a.truppen[n]);
    return da.length ? [[Number(nr), da] as [number, number[]]] : [];
  });
/** Unter welcher Zahl genau diese Brigaden gemerkt sind, sonst 0 */
export const nummerVon = (l: readonly (readonly [number, readonly number[]])[], ids: readonly number[]) =>
  l.find(([, x]) => gleich(x, ids))?.[0] ?? 0;
/** Nächster freier Platz, sonst 0 */
export function freierPlatz(l: readonly (readonly [number, unknown])[]): number {
  const da = new Set(l.map(([n]) => n));
  for (let n = 1; n <= PLAETZE; n++) if (!da.has(n)) return n;
  return 0;
}
export function useKampfgruppen(partie: string, staat: string | null) {
  const schluessel = `kampfgruppen:${partie}:${staat ?? ""}`;
  const [stand, setze] = useState<{ schluessel: string; g: Kampfgruppen } | null>(null);
  let g = stand?.schluessel === schluessel ? stand.g : null;
  if (!g) {
    let text: string | null = null;
    try {
      text = localStorage.getItem(schluessel);
    } catch {
      // Ohne Speicher gelten sie für diesen Besuch
    }
    g = leseGruppen(text);
    setze({ schluessel, g });
  }
  const da = g;
  /** Ohne Brigaden wird der Platz frei */
  const merke = useCallback(
    (nr: number, ids: readonly number[]) => {
      const { [nr]: _, ...rest } = da;
      const neu: Kampfgruppen = ids.length ? { ...rest, [nr]: [...ids] } : rest;
      setze({ schluessel, g: neu });
      try {
        localStorage.setItem(schluessel, JSON.stringify(neu));
      } catch {
        // siehe oben
      }
    },
    [da, schluessel],
  );
  return [g, merke] as const;
}
