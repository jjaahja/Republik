/** Gemeinsame Typen der Tafeln: was offen ist, was gerade auf der Karte gewählt wird, was Tafeln auslösen dürfen. */
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";

export type Tafel =
  | { art: "ort"; zelle: number }
  | { art: "armee"; id: number }
  | { art: "gruppe"; id: number }
  /** Einzelne Brigaden, von Hand geführt */
  | { art: "auswahl"; ids: number[] }
  | { art: "gefecht"; zelle: number }
  | { art: "plan"; armeen: number[] }
  | { art: "heer" }
  | { art: "ruestung" }
  | { art: "aussen" }
  | { art: "meldungen" };
/** Der nächste Fingertipp auf die Karte beantwortet diese Frage. Danach erscheint wieder die offene Tafel. */
export type Modus =
  | { art: "front" | "linie" | "reserve"; armeen: number[] }
  /** Zwei Tipper: Anfang und Ende eines Frontabschnitts */
  | { art: "abschnitt"; armeen: number[]; von: number | null }
  | { art: "ziel"; armeen: number[]; vorschau: number | null }
  | { art: "marsch"; brigaden: number[]; dann: boolean }
  | { art: "stuetzen"; brigaden: number[] }
  | { art: "waehlen"; ids: number[] };

export interface Steuerung {
  k: Karte;
  a: Ansicht;
  /** Je Staat: 0 neutral, 1 ich, 2 Freund, 3 Feind */
  seiten: Uint8Array;
  oeffne: (t: Tafel | null) => void;
  frage: (m: Modus) => void;
  /** Karte zu einer Zelle bewegen */
  zeige: (zelle: number) => void;
  zeigeStaat: (staat: number) => void;
}
/** Eigene Armeen, um die es gerade geht */
export function armeenIm(tafel: Tafel | null, modus: Modus | null, a: Pick<Ansicht, "armeen">): number[] {
  if (modus && "armeen" in modus) return modus.armeen;
  if (modus || !tafel) return [];
  if (tafel.art === "armee") return tafel.id ? [tafel.id] : [];
  if (tafel.art === "plan") return tafel.armeen;
  if (tafel.art === "gruppe")
    return Object.entries(a.armeen)
      .filter(([, x]) => x.gruppe === tafel.id)
      .map(([n]) => Number(n));
  return [];
}
/** Eigene Brigaden, die auf der Karte hervortreten */
export function brigadenIm(tafel: Tafel | null, modus: Modus | null, a: Pick<Ansicht, "armeen" | "truppen">): ReadonlySet<number> {
  if (modus?.art === "waehlen") return new Set(modus.ids);
  if (modus && "brigaden" in modus) return new Set(modus.brigaden);
  if (!modus && tafel?.art === "auswahl") return new Set(tafel.ids);
  const l = new Set(armeenIm(tafel, modus, a));
  if (!l.size) return new Set();
  return new Set(
    Object.entries(a.truppen)
      .filter(([, t]) => l.has(t[T.armee] as number))
      .map(([n]) => Number(n)),
  );
}
