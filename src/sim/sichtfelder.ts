/** Aufbau der Brigadenzeilen in der Ansicht. Eigene Datei, damit der Browser dafür nicht die ganze Simulation lädt. */

/**
 * Eigene Brigade als Zeile, Anteile in Prozent:
 * Ort, nächste Zelle, letztes Ziel (je -1), Armee, Vorlage, Soldaten, Ausrüstung, Fahrzeuge, Panzer, Geschütze, Granaten,
 * Kampffähigkeit, Stellung, Vorrat, Nachschub, Lage (0 normal, 1 Rückzug, 2 auf See), Art, bereit ab, von Hand, im Gefecht
 */
export type Truppe = number[];
export const T = {
  ort: 0,
  naechste: 1,
  ziel: 2,
  armee: 3,
  vorlage: 4,
  menschen: 5,
  ausruestung: 6,
  fahrzeuge: 7,
  panzer: 8,
  geschuetze: 9,
  granaten: 10,
  orga: 11,
  grab: 12,
  vorrat: 13,
  versorgt: 14,
  lage: 15,
  art: 16,
  bereit: 17,
  hand: 18,
  kampf: 19,
} as const;
