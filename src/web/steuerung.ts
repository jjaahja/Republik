/** Gemeinsame Typen der Tafeln: was offen ist, was gerade auf der Karte gewählt wird, was Tafeln auslösen dürfen. */
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";

export type Tafel =
  | { art: "ort"; zelle: number }
  | { art: "armee"; id: number }
  | { art: "heer" }
  | { art: "ruestung" }
  | { art: "aussen" }
  | { art: "meldungen" };
/** Der nächste Fingertipp auf die Karte beantwortet diese Frage */
export type Modus = { art: "front" | "linie" | "reserve" | "ziel"; armee: number } | { art: "marsch"; brigaden: number[]; armee: number };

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
