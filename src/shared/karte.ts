/** Aufbau der Spielkarte. Gebaut von scripts/karte, gelesen von Server, Browser und Tests. */

export interface Staat {
  /** Kürzel aus drei Buchstaben */
  id: string;
  name: string;
  bev: number;
  bevJahr: number;
  /** Wirtschaftsleistung in Millionen US-Dollar */
  bip: number;
  bipJahr: number;
  /** Zelle der Hauptstadt oder -1 */
  haupt: number;
  /** Breite und Länge für die Beschriftung */
  mitte: [number, number];
}
export interface Region {
  name: string;
  /** Wem sie völkerrechtlich überwiegend zugerechnet wird. Wer sie beherrscht, steht je Zelle in `kontrolle`. */
  staat: number;
  bev: number;
  /** Geschätzt: Anteil am Staat nach Einwohnern */
  bip: number;
}
export interface Ort {
  name: string;
  b: number;
  l: number;
  bev: number;
  haupt: boolean;
}
/** Luftzone: großer Raum um eine Stadt, nach der er heißt */
export interface Zone {
  name: string;
  /** Zelle in der Mitte */
  mitte: number;
}
/** Seezone: Teil eines Meeres, benannt nach ihm und einem Ort in der Nähe */
export interface Seezone {
  name: string;
  /** Breite und Länge der Mitte */
  mitte: [number, number];
  /** Fläche in tausend Quadratkilometern */
  gross: number;
  /** Nachbarzonen: Nummer, Seeweg in Kilometern von Mitte zu Mitte, Nummer der Engstelle oder -1 */
  wege: [number, number, number][];
}
/** Engstelle zwischen zwei Seezonen. Wer ein Ufer beherrscht, kann sie sperren. */
export interface Enge {
  name: string;
  kanal: boolean;
  ort: [number, number];
  /** Landzellen an den Ufern */
  ufer: number[];
}
export const KEINE_SEE = 255;
export const GELAENDE = [
  { id: "flachland", name: "Flachland" },
  { id: "huegel", name: "Hügelland" },
  { id: "gebirge", name: "Gebirge" },
  { id: "wald", name: "Wald" },
  { id: "stadt", name: "Großstadt" },
  { id: "wueste", name: "Wüste" },
  { id: "sumpf", name: "Sumpf" },
  { id: "tundra", name: "Tundra" },
  { id: "eis", name: "Eis" },
] as const;

export const KEIN_NACHBAR = 0xffffffff;
/**
 * Felder der Binärdatei in dieser Reihenfolge, jedes auf 4 Byte ausgerichtet.
 * strasse, fern, schiene und fluss haben ein Bit je Kante, passend zu `nachbarn`. anlagen: 1 Hafen, 2 Flughafen.
 */
export const FELDER = [
  ["breite", Int16Array],
  ["laenge", Int16Array],
  ["ecken", Int16Array],
  ["zellEcken", Uint32Array],
  ["nachbarn", Uint32Array],
  // Küstenzellen mit sehr wenig Land gehören nicht zum Spiel. Die Karte färbt sie wie die angegebene Nachbarzelle.
  ["randEcken", Uint32Array],
  ["randZelle", Uint32Array],
  ["bev", Uint32Array],
  ["region", Uint16Array],
  ["hoehe", Int16Array],
  ["kontrolle", Uint8Array],
  ["gelaende", Uint8Array],
  ["strasse", Uint8Array],
  ["fern", Uint8Array],
  ["schiene", Uint8Array],
  ["fluss", Uint8Array],
  ["anlagen", Uint8Array],
  /** Nummer der Luftzone in `zonen` */
  ["zone", Uint16Array],
  /** Nummer der Seezone für Küsten und Häfen, sonst KEINE_SEE */
  ["seezone", Uint8Array],
] as const;
type Feld = (typeof FELDER)[number];
export type Zellen = { [F in Feld as F[0]]: InstanceType<F[1]> };

export interface WeltDatei {
  version: number;
  n: number;
  /** Feldname zu Byteposition und Länge in Elementen */
  lage: Record<Feld[0], [number, number]>;
  staaten: Staat[];
  regionen: Region[];
  orte: Ort[];
  zonen: Zone[];
  seezonen: Seezone[];
  engen: Enge[];
  /** Namen der Seehäfen: Zelle und Ort */
  haefen?: [number, string][];
}
export interface Karte extends Zellen {
  n: number;
  staaten: Staat[];
  regionen: Region[];
  orte: Ort[];
  zonen: Zone[];
  seezonen: Seezone[];
  engen: Enge[];
  haefen: Map<number, string>;
}
/** Legt Ansichten auf den ausgepackten Puffer. Nur einmal je Puffer aufrufen. */
export function oeffneKarte(w: WeltDatei, puffer: ArrayBuffer): Karte {
  if (w.version !== 3) throw new Error(`Unbekannte Kartenversion ${w.version}`);
  const z = Object.fromEntries(FELDER.map(([name, Art]) => [name, new Art(puffer, ...w.lage[name])])) as unknown as Zellen;
  // Diese beiden stehen als Unterschied zum Wert sechs Stellen davor in der Datei
  for (const f of [z.zellEcken, z.nachbarn]) for (let i = 6; i < f.length; i++) f[i] = (f[i] as number) + (f[i - 6] as number);
  return {
    ...z,
    n: w.n,
    staaten: w.staaten,
    regionen: w.regionen,
    orte: w.orte,
    zonen: w.zonen,
    seezonen: w.seezonen,
    engen: w.engen,
    haefen: new Map(w.haefen),
  };
}
export const breite = (k: Karte, i: number) => ((k.breite[i] as number) / 32767) * 90;
export const laenge = (k: Karte, i: number) => ((k.laenge[i] as number) / 32767) * 180;
