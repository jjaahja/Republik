/**
 * Startdaten zu Atomwaffen und Aufklärungssatelliten, Stand Januar 2026. Quellen und Unsicherheit: docs/DATEN.md
 */

/** Sprengköpfe in Militärbeständen nach SIPRI, für die USA gerundet. Alle Zahlen sind Schätzungen. */
export const SPRENGKOEPFE: Readonly<Record<string, number>> = {
  RUS: 4400,
  USA: 3700,
  CHN: 620,
  FRA: 290,
  GBR: 225,
  IND: 190,
  PAK: 170,
  ISR: 90,
  PRK: 60,
};
/** Satelliten, die der Aufklärung dienen. Belegt sind nur die Größenordnungen für USA, China und Russland, der Rest ist eigene Schätzung. */
export const SATELLITEN: Readonly<Record<string, number>> = {
  USA: 640,
  CHN: 510,
  RUS: 25,
  IND: 15,
  JPN: 12,
  FRA: 8,
  DEU: 8,
  ISR: 8,
  ITA: 6,
  KOR: 6,
  TUR: 4,
  ARE: 3,
  ESP: 2,
  GBR: 2,
  BRA: 2,
  IRN: 2,
};
/** Diese vier haben schon einen Satelliten abgeschossen */
export const SATELLITENABWEHR: readonly string[] = ["USA", "RUS", "CHN", "IND"];

/** Stufen der Eskalationsleiter */
export const STUFEN = ["Normal", "Warnung", "Bereitschaft", "Letzte Warnung", "Einsatz"] as const;
/** Was die Gegenseite tun soll */
export const BEDINGUNGEN = ["Beendet den Krieg", "Zieht euch aus unserem Land zurück", "Stellt den Vormarsch ein"] as const;
/** Ziele eines Cyberangriffs */
export const CYBERZIELE = ["Strom", "Aufklärung", "Handel"] as const;
