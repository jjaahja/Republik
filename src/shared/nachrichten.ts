/** Nachrichten vom Server an den Browser. */
import type { Ansicht } from "../sim/index.ts";

export interface ServerStand {
  bau: string;
  admin: boolean;
  pausiert: boolean;
  /** Die Welt holt nach einem Ausfall Zeit nach. */
  aufholen: boolean;
  online: string[];
  /** Serveruhr in echter Zeit minus Spielzeit */
  versatz: number;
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
  | { t: "stand"; voll: boolean; uhr: number; server: ServerStand; d: Partial<Ansicht> }
  | { t: "antwort"; id: string; ok: boolean; text: string | null }
  | { t: "chat"; voll: boolean; zeilen: ChatZeile[] }
  | { t: "kosten"; art: string; anzahl: number; kosten: number; technik: number; dauer: number }
  | { t: "raus"; grund: string };

export interface StatusAntwort {
  bau: string;
  welt: boolean;
  spieler: { id: string; name: string; admin: boolean } | null;
  land: string;
  waehrung: string;
  /** Taler */
  startkapital: number;
  erbeZusatz: number;
  oekonomFehler: number;
}
export interface AdminStatus {
  einladung: string;
  pausiert: boolean;
  tempo: number;
  tempoStandard: number;
  tick: number;
  rueckstandTicks: number;
  zustandKb: number;
  dbKb: number;
  zeilenHeute: number;
  zeilenLimit: number;
  zeilenWarnung: boolean;
  letzterFehler: string | null;
  sicherungen: { tag: string; kb: number }[];
  spieler: { id: string; name: string; firma: string | null; zuletztAktiv: number; online: boolean }[];
}
