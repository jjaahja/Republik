/** Wenn-dann-Befehle einer Armee und was sie nach ihrem letzten Ziel tut. Server und Oberfläche lesen dieselben Nummern. */
export interface Regel {
  /** Auslöser, Wert (Etappe, Zellen oder Prozent) und Armee, um die es geht */
  wenn: [number, number, number];
  /** Folge und Armee, die sie betrifft */
  dann: [number, number];
  /** Spielstunde, in der sie ausgelöst hat, sonst -1. Jede Regel gilt nur einmal. */
  seit: number;
}
/** Auslöser */
export const W_ETAPPE = 0;
export const W_ARMEE = 1;
export const W_EINBRUCH = 2;
export const W_MUEDE = 3;
export const W_KESSEL = 4;
/** Folgen */
export const D_ANGREIFEN = 0;
export const D_HALTEN = 1;
export const D_ZURUECK = 2;
export const D_RESERVE = 3;
export const D_SCHWERPUNKT = 4;

/** Nach dem letzten Ziel */
export const HAELT = 0;
export const TEILT_NEU = 1;
export const WEITER = 2;

/** Art der Verteidigung */
export const NACH_LAGE = 0;
export const STARR = 1;
export const BEWEGLICH = 2;
export const HINHALTEND = 3;

/** Was in einer Operation wirkte, der Reihe nach wie `Bericht.faktoren` */
export const FAKTOREN = [
  "Stärke der Truppen",
  "Vorbereitung",
  "Gelände",
  "Stellungen des Gegners",
  "Angriff über Flüsse",
  "Luftüberlegenheit",
  "Aufklärung",
  "Frontdrohnen des Gegners",
  "Führung",
  "Angriffsweise",
] as const;
/** Wie eine Operation endete */
export const LAEUFT = 0;
export const ERREICHT = 1;
export const ANGEHALTEN = 2;
export const BEENDET = 3;
export interface Bericht {
  id: number;
  staat: number;
  armee: number;
  name: string;
  /** Erstes und letztes Ziel */
  ziel: number;
  /** Stimmt für eine gezeichnete Linie */
  linie: boolean;
  seit: number;
  /** -1, solange sie läuft */
  bis: number;
  ende: number;
  etappen: number;
  geschafft: number;
  /** Genommene und verlorene Zellen */
  plus: number;
  minus: number;
  /** Eigene Verluste und die, die sie dem Gegner zugefügt hat */
  wir: number;
  sie: number;
  /** Aussicht beim Beginn in Prozent: von, bis und Tage. Leer, wenn sie nicht zu rechnen war. */
  aussicht: number[];
  /** Gefechtsstunden und die Summe der Wirkung je Faktor, logarithmisch. In der Ansicht der Mittelwert je Stunde. Größer als null half, kleiner schadete. */
  stunden: number;
  faktoren: number[];
}
