import { createContext, useContext } from "react";
import type { ServerStand } from "../shared/nachrichten.ts";
import type { Ansicht } from "../sim/index.ts";

export type Bereich = "leben" | "wirtschaft" | "leute" | "zeitung";
export type FirmenReiter = "firma" | "personal" | "ausbau" | "geld" | "markt" | "auftraege";
export type LeuteReiter = "spieler" | "handel" | "chat";
export type Paket = Ansicht["angebote"][number]["gibt"];
export interface AngebotsEntwurf {
  an: string | null;
  gibt: Paket;
  will: Paket;
  bezug: string | null;
}
export type Fenster =
  | { art: "firma"; id: string }
  | { art: "spieler"; id: string }
  | { art: "einstellungen" }
  | { art: "angebot"; entwurf: AngebotsEntwurf }
  | { art: "erklaerung"; was: string };

export interface Griff {
  a: Ansicht;
  server: ServerStand;
  geh(b: Bereich | null, reiter?: FirmenReiter | LeuteReiter, partner?: string): void;
  zeig(f: Fenster | null): void;
  flieg(id: string): void;
  firmenReiter: FirmenReiter;
  leuteReiter: LeuteReiter;
  chatPartner: string | null;
  ruhig: boolean;
  setzeRuhig(x: boolean): void;
  /** Stand beim letzten Besuch, für „Was ist passiert“ */
  damals: Ansicht["ich"]["stand"];
}
export const Kontext = createContext<Griff | null>(null);
export function useSpiel(): Griff {
  const k = useContext(Kontext);
  if (!k) throw new Error("Kontext fehlt");
  return k;
}
export const BRANCHEN = ["nahrung", "energie", "technik", "luxus"] as const;
export type Branche = (typeof BRANCHEN)[number];
/** Gleiche Farben wie die Gebäude in der Stadt */
export const FARBE: Record<Branche, string> = { nahrung: "#cc7a00", energie: "#2272cc", technik: "#1f9e77", luxus: "#a83279" };
export const leeresPaket = (): Paket => ({ geld: 0, gueter: {}, anteil: null });
