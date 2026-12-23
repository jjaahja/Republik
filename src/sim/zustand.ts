/** Der Spielstand: Aufbau, Packen für den Speicher, Migration. Kennt keine Regeln. */
import { Spielfehler } from "./basis.ts";

export const SCHEMA = 2;
/** Reihenfolge des Materials überall: Ausrüstung (je Soldat eine), Fahrzeuge, Panzer, Geschütze, Granaten */
export const MATERIAL = ["Ausrüstung", "Fahrzeuge", "Panzer", "Geschütze", "Granaten"] as const;
export const AUSR = 0;
export const FZG = 1;
export const PZ = 2;
export const GES = 3;
export const GRA = 4;
export type Material = [number, number, number, number, number];
export const leer = (): Material => [0, 0, 0, 0, 0];
/** Bataillone: Infanterie, mechanisiert, Panzer, Artillerie, Aufklärung */
export type Bataillone = [number, number, number, number, number];

export interface Spieler {
  id: string;
  name: string;
  /** Kürzel des geführten Staats */
  staat: string | null;
  /** Zuletzt ausgeführte Aktions-IDs, damit jede nur einmal wirkt */
  aktionen: string[];
}
export interface Vorlage {
  id: number;
  name: string;
  bat: Bataillone;
}
export const NORMAL = 0;
export const RUECKZUG = 1;
export const AUF_SEE = 2;
export interface Brigade {
  id: number;
  staat: number;
  /** 0 = keiner Armee zugeteilt */
  armee: number;
  vorlage: number;
  ort: number;
  /** Zugewiesene Zelle oder -1 */
  posten: number;
  /** Zellen bis zum Ziel. Die nächste kann auch eine umkämpfte Feindzelle sein. */
  weg: number[];
  /** Anteil des Wegs zur nächsten Zelle, auf See: verbleibende Stunden */
  fort: number;
  menschen: number;
  mat: Material;
  /** Kampffähigkeit 0 bis 1 */
  orga: number;
  /** Stellung 0 bis 1 */
  grab: number;
  /** Treibstoff und Verpflegung 0 bis 1 */
  vorrat: number;
  /** Zuletzt angekommener Anteil des Bedarfs */
  versorgt: number;
  /** Spielstunde, ab der die Ausbildung fertig ist */
  bereit: number;
  lage: number;
  /** 1 = von Hand geführt, der General lässt sie in Ruhe */
  hand: number;
  /** Spielstunde des letzten Gefechts oder -1 */
  kampf: number;
}
export type Auftrag = "reserve" | "front" | "linie";
export interface Armee {
  id: number;
  staat: number;
  name: string;
  auftrag: Auftrag;
  /** Um diese Zelle herum wird der Auftrag ausgeführt */
  anker: number;
  /** Front gegen diesen Staat, -1 = gegen alle Feinde */
  gegner: number;
  /** Rückfalllinie: so viele Zellen hinter der Front */
  abstand: number;
  /** Angriffsziel oder -1 */
  ziel: number;
  /** Angriff läuft */
  los: boolean;
  /** Vorbereitung 0 bis 1 */
  plan: number;
  /** 0 vorsichtig, 1 normal, 2 entschlossen */
  haltung: number;
}
export interface Bilanz {
  anfang: Material;
  produziert: Material;
  verbraucht: Material;
  verloren: Material;
}
export interface StaatLage {
  /** Ausgebildete Reserve */
  reserve: number;
  /** Rekruten: Tag der Fertigstellung und Zahl */
  ausbildung: [number, number][];
  lager: Material;
  bilanz: Bilanz;
  linien: Material;
  anlauf: Material;
  /** Angefangene Stücke */
  rest: Material;
  /** Lage der Kriegswirtschaft 0 bis 1 */
  wirtschaft: number;
  aushebung: number;
  /** Rüstung und Aushebung regelt der Stab */
  stab: boolean;
  /** Die KI führt den Staat, obwohl jemand ihn übernommen hat */
  vertretung: boolean;
  vorlagen: Vorlage[];
  gefallen: number;
  /** Truppe beim Start, Maßstab für die Wertung */
  anfangstruppe: number;
  /** Alte Sichtungen fremder Truppen: Zelle zu Stunde, Staat, geschätzte Brigaden, geschätzte Soldaten */
  sichtungen: Record<string, [number, number, number, number]>;
  meldungen: Meldung[];
  kapituliert: boolean;
}
export interface Meldung {
  id: number;
  stunde: number;
  art: "krieg" | "kampf" | "diplomatie" | "ruestung";
  text: string;
  zelle: number;
}
export interface Krieg {
  id: number;
  seit: number;
  /** Hauptgegner. Nur sie verhandeln. */
  angreifer: number;
  verteidiger: number;
  a: number[];
  b: number[];
  /** Zellen, die seit Tagesbeginn den Besitzer wechselten, geglättet */
  bewegung: number;
}
export interface Ultimatum {
  von: number;
  an: number;
  /** Spielstunde, in der der Krieg beginnt */
  ab: number;
}
export interface Angebot {
  id: number;
  art: "pakt" | "durchmarsch" | "waffenruhe";
  von: number;
  an: number;
  bis: number;
}
export type Spielart = "dauerwelt" | "spielabend";
export interface Zustand {
  version: number;
  art: Spielart;
  seed: number;
  /** Stand des Zufallsgenerators */
  zufall: number;
  /** Erster Spieltag, JJJJ-MM-TT */
  start: string;
  /** Vergangene Spielstunden */
  stunde: number;
  /** In dieser Spielstunde wird gewertet */
  ende: number;
  zaehler: number;
  spieler: Record<string, Spieler>;
  /** Staat, der eine Zelle beherrscht */
  besitz: Uint8Array;
  /** Ausgebaute Stellungen je Zelle, 0 bis 100 */
  bau: Uint8Array;
  staaten: StaatLage[];
  brigaden: Brigade[];
  armeen: Armee[];
  kriege: Krieg[];
  ultimaten: Ultimatum[];
  /** Paare mit gegenseitiger Beistandspflicht, dritte Zahl: gekündigt zum (0 = ungekündigt) */
  pakte: [number, number, number][];
  /** Wer wem Durchmarsch gewährt */
  durchmarsch: [number, number][];
  /** Nach einer Waffenruhe geschützte Paare bis zur Spielstunde */
  ruhe: [number, number, number][];
  angebote: Angebot[];
}

const BRIGADENFELDER = [
  "id",
  "staat",
  "armee",
  "vorlage",
  "ort",
  "posten",
  "weg",
  "fort",
  "menschen",
  "mat",
  "orga",
  "grab",
  "vorrat",
  "versorgt",
  "bereit",
  "lage",
  "hand",
  "kampf",
] as const satisfies readonly (keyof Brigade)[];

/** Brigaden als Zeilen ohne Feldnamen, Besitz als Unterschied zum Kartenstart. Rund ein Drittel der Größe. */
export function packe(z: Zustand, start: Uint8Array): string {
  const besitz: number[] = [];
  for (let i = 0; i < start.length; i++) if (z.besitz[i] !== start[i]) besitz.push(i, z.besitz[i] as number);
  const bau: number[] = [];
  for (let i = 0; i < start.length; i++) if (z.bau[i]) bau.push(i, z.bau[i] as number);
  return JSON.stringify({ ...z, besitz, bau, brigaden: z.brigaden.map((b) => BRIGADENFELDER.map((f) => b[f])) });
}
/** Bringt alte Spielstände auf den heutigen Aufbau. Jede Änderung an `Zustand` braucht hier einen Schritt. */
export function entpacke(roh: unknown, start: Uint8Array, hebe1: (alt: Alt1) => Zustand): Zustand {
  const z = roh as Zustand & { besitz: unknown; brigaden: unknown };
  if (!z || typeof z !== "object" || !Number.isInteger(z.version) || !Number.isInteger(z.stunde) || !z.spieler)
    throw new Spielfehler("Das ist kein Spielstand von Weltlage.");
  if (z.version > SCHEMA) throw new Spielfehler("Dieser Spielstand stammt aus einer neueren Version.");
  if (z.version === 1) return hebe1(roh as Alt1);
  const besitz = Uint8Array.from(start);
  const l = z.besitz as unknown as number[];
  for (let i = 0; i < l.length; i += 2) besitz[l[i] as number] = l[i + 1] as number;
  const bau = new Uint8Array(start.length);
  const v = z.bau as unknown as number[];
  for (let i = 0; i < v.length; i += 2) bau[v[i] as number] = v[i + 1] as number;
  const brigaden = (z.brigaden as unknown as unknown[][]).map(
    (w) => Object.fromEntries(BRIGADENFELDER.map((f, i) => [f, w[i]])) as unknown as Brigade,
  );
  return { ...z, besitz, bau, brigaden };
}
/** Spielstand aus Phase 0: nur Uhr und Spieler */
export interface Alt1 {
  version: number;
  seed: number;
  start: string;
  stunde: number;
  zaehler: number;
  spieler: Record<string, Spieler>;
}
