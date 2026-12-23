/** Nachrichten vom Server an den Browser. */
import type { Ansicht } from "../sim/index.ts";

export interface ServerStand {
  bau: string;
  admin: boolean;
  pausiert: boolean;
  /** Die Partie holt nach einem Ausfall Zeit nach. */
  aufholen: boolean;
  online: string[];
  /** Echte Millisekunden je Spielstunde */
  msProStunde: number;
  /** Echte Millisekunden bis zur nächsten Spielstunde, beim Absenden gemessen */
  bisNaechste: number;
}
export interface ChatZeile {
  id: number;
  zeit: number;
  von: string;
  name: string;
  an: string | null;
  text: string;
}
export type Ausgang =
  | { t: "stand"; voll: boolean; server: ServerStand; d: Partial<Ansicht> }
  | { t: "antwort"; id: string; ok: boolean; text: string | null }
  | { t: "chat"; voll: boolean; zeilen: ChatZeile[] };

export interface StatusAntwort {
  bau: string;
  partie: boolean;
  spieler: { id: string; name: string; admin: boolean } | null;
}
export interface AdminStatus {
  einladung: string;
  pausiert: boolean;
  /** Spieltage je echter Stunde */
  tempo: number;
  tempoStandard: number;
  rueckstandStunden: number;
  zustandKb: number;
  dbKb: number;
  zeilenHeute: number;
  zeilenLimit: number;
  zeilenWarnung: boolean;
  letzterFehler: string | null;
  sicherungen: { tag: string; kb: number }[];
}
