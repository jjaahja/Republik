/**
 * Rohstoffe je Staat, gerundete eigene Schätzungen aus allgemein bekannten Größenordnungen, Stand etwa 2024.
 * Wer hier fehlt, verbraucht nach seiner Wirtschaftsleistung und stellt nichts her. Schwächen: docs/DATEN.md
 */
export const STOFFE = ["Öl", "Stahl", "Chips"] as const;
export const OEL = 0;
export const STAHL = 1;
export const CHIPS = 2;
/** Einheit je Rohstoff */
export const EINHEIT = ["Tausend Barrel am Tag", "Millionen Tonnen im Jahr", "Milliarden US-Dollar im Jahr"] as const;
/** Forschungsfelder, Reihenfolge wie im Spielstand */
export const FORSCHUNG = ["Fertigung", "Werkstoffe", "Instandsetzung", "Heerestechnik", "Luftabwehr", "Drohnentechnik"] as const;
export type Dreier = [number, number, number];
/** Verbrauch je Milliarde US-Dollar Wirtschaftsleistung, wenn nichts anderes bekannt ist */
export const JE_MILLIARDE: Dreier = [0.95, 0.017, 0.0055];

/** Öl: Förderung und Verbrauch. Stahl: Herstellung und Verbrauch. Chips: Herstellung und Verbrauch. 0 beim Verbrauch heißt: nach Wirtschaftsleistung */
const TABELLE: Record<string, [number, number, number, number, number, number]> = {
  USA: [13200, 19000, 80, 95, 85, 75],
  CHN: [4250, 16200, 1005, 890, 75, 185],
  RUS: [9500, 3700, 71, 44, 0.6, 4],
  IND: [600, 5500, 149, 148, 0.5, 22],
  JPN: [5, 3300, 84, 53, 48, 42],
  KOR: [0, 2800, 64, 47, 105, 32],
  DEU: [35, 2050, 37, 30, 16, 20],
  TWN: [0, 950, 19, 18, 165, 28],
  TUR: [130, 1150, 37, 38, 0.2, 5],
  BRA: [3400, 2600, 34, 26, 0.3, 8],
  IRN: [4000, 1900, 31, 21, 0, 1],
  UKR: [40, 200, 7.6, 4, 0, 0.7],
  ITA: [90, 1200, 20, 23, 3, 7],
  VNM: [170, 600, 22, 24, 1, 12],
  MEX: [1850, 1750, 14, 28, 0.5, 14],
  IDN: [580, 1650, 17, 18, 0.2, 5],
  FRA: [10, 1500, 11, 12, 8, 8],
  ESP: [0, 1300, 12, 12, 0.3, 4],
  CAN: [4800, 2350, 12, 14, 0.5, 6],
  GBR: [600, 1350, 4, 9, 2, 8],
  POL: [20, 720, 7, 13, 0.3, 4],
  SAU: [9200, 3700, 10, 15, 0, 2],
  ARE: [3300, 1050, 3.7, 9, 0.1, 2],
  IRQ: [4300, 850, 1, 5, 0, 0.5],
  KWT: [2450, 450, 1.3, 2, 0, 0.3],
  QAT: [1300, 320, 1, 1.5, 0, 0.3],
  OMN: [990, 220, 3, 3, 0, 0.2],
  BHR: [190, 70, 1.2, 1, 0, 0.1],
  KAZ: [1850, 400, 4, 4, 0, 0.4],
  AZE: [580, 120, 0.3, 1, 0, 0.1],
  TKM: [220, 150, 0.2, 1, 0, 0.1],
  NOR: [1800, 210, 0.6, 1.5, 0, 0.7],
  DZA: [1100, 430, 4, 5, 0, 0.3],
  LBY: [1200, 220, 0.5, 1, 0, 0.1],
  NGA: [1450, 500, 1, 3, 0, 0.4],
  AGO: [1130, 140, 0.4, 0.6, 0, 0.1],
  EGY: [560, 750, 11, 10, 0, 0.7],
  VEN: [870, 330, 0.2, 0.5, 0, 0.2],
  COL: [770, 400, 1.4, 3.6, 0, 0.6],
  ECU: [470, 260, 0.6, 0.9, 0, 0.2],
  ARG: [700, 700, 4, 4, 0, 1],
  GUY: [600, 20, 0, 0.1, 0, 0],
  GAB: [220, 25, 0, 0.1, 0, 0],
  COG: [260, 20, 0, 0.1, 0, 0],
  TCD: [130, 10, 0, 0.1, 0, 0],
  SSD: [110, 10, 0, 0, 0, 0],
  GNQ: [60, 10, 0, 0, 0, 0],
  GHA: [130, 110, 0.4, 1, 0, 0.1],
  BRN: [90, 20, 1.5, 0.3, 0, 0],
  MYS: [500, 850, 9, 8, 55, 14],
  SGP: [0, 1300, 0.5, 3, 40, 12],
  THA: [380, 1250, 5, 16, 6, 8],
  PHL: [10, 480, 1.5, 10, 6, 5],
  AUS: [330, 1100, 5, 6, 0.1, 4],
  PAK: [80, 450, 5, 9, 0, 0.6],
  PRK: [0, 18, 1.5, 1.5, 0, 0.05],
  NLD: [10, 850, 6, 4, 14, 6],
  BEL: [0, 600, 7, 4, 2, 2],
  AUT: [10, 230, 7, 4, 5, 2],
  CZE: [2, 210, 2.5, 6, 1, 3],
  SVK: [0, 85, 4, 2.5, 0, 1.5],
  SWE: [0, 280, 4, 4, 0.6, 2],
  FIN: [0, 170, 3.5, 2, 0.3, 1],
  ROU: [60, 210, 2, 5, 0.2, 1],
  HUN: [18, 170, 0.5, 2, 0.6, 3],
  ISR: [5, 240, 0.3, 3, 8, 3],
  IRL: [0, 160, 0, 0.6, 9, 4],
  BLR: [35, 140, 2.4, 2, 0.1, 0.4],
  SRB: [15, 85, 1.5, 1.5, 0, 0.2],
  LUX: [0, 55, 2, 0.6, 0, 0.3],
  ZAF: [5, 560, 5, 4.5, 0, 1],
  SYR: [95, 110, 0, 0.3, 0, 0],
  YEM: [20, 60, 0, 0.2, 0, 0],
  SDN: [40, 90, 0, 0.3, 0, 0],
};
/** Herstellung und Verbrauch eines Staats */
export function rohstoffe(id: string, bip: number): { herstellung: Dreier; verbrauch: Dreier } {
  const t = TABELLE[id];
  const mrd = bip / 1000;
  const verbrauch = JE_MILLIARDE.map((x, i) => t?.[i * 2 + 1] || Math.max(0.001, x * mrd)) as Dreier;
  return { herstellung: [t?.[0] ?? 0, t?.[2] ?? 0, t?.[4] ?? 0], verbrauch };
}
/** Sanktionen am 1. Januar 2026, stark vereinfacht: wer, gegen wen, 1 = nur Technik, 2 = gesamter Handel */
const WESTEN =
  "AUS AUT BEL BGR CAN CHE CZE DEU DNK ESP EST FIN FRA GBR GRC HRV IRL ISL ITA JPN KOR LTU LUX LVA NLD NOR NZL POL PRT ROU SGP SVK SVN SWE TWN UKR USA".split(
    " ",
  );
export const SANKTIONEN: readonly { von: readonly string[]; gegen: string; stufe: 1 | 2 }[] = [
  { von: WESTEN, gegen: "RUS", stufe: 2 },
  { von: WESTEN, gegen: "BLR", stufe: 1 },
  { von: WESTEN, gegen: "PRK", stufe: 2 },
  { von: WESTEN, gegen: "IRN", stufe: 1 },
  { von: ["USA", "ISR"], gegen: "IRN", stufe: 2 },
  { von: ["USA", "NLD", "JPN"], gegen: "CHN", stufe: 1 },
];
