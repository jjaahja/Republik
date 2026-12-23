/** Nachrichten vom Server an den Browser. */
import type { Ansicht, Spielart } from "../sim/index.ts";
import type { Weg } from "./teilsendung.ts";

export interface ServerStand {
  bau: string;
  /** Name der Partie */
  partie: string;
  admin: boolean;
  pausiert: boolean;
  /** Die Partie holt nach einem Ausfall Zeit nach. */
  aufholen: boolean;
  online: string[];
  /** Echte Millisekunden je Spielstunde */
  msProStunde: number;
  /** Echte Millisekunden bis zur nächsten Spielstunde, beim Absenden gemessen */
  bisNaechste: number;
  /** Nur am Spielabend: Wer welches Tempo möchte. Das langsamste gilt, 0 = Pause. */
  abend: { stufe: number; stufen: number[]; wunsch: Record<string, number> } | null;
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
  | { t: "stand"; voll: boolean; server: ServerStand; d: Partial<Ansicht>; weg?: Weg }
  | { t: "antwort"; id: string; ok: boolean; text: string | null }
  | { t: "chat"; voll: boolean; zeilen: ChatZeile[] };

export interface PartieInfo {
  id: string;
  name: string;
  art: Spielart;
  /** Leitet dieses Konto die Partie? */
  leitung: boolean;
  seit: number;
}
export interface StatusAntwort {
  bau: string;
  /** Gibt es überhaupt schon ein Konto auf diesem Server? */
  eingerichtet: boolean;
  konto: { name: string } | null;
  partien: PartieInfo[];
}
export interface AdminStatus {
  einladung: string;
  art: Spielart;
  pausiert: boolean;
  /** Spieltage je echter Stunde, nur Dauerwelt */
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
