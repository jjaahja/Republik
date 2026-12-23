/** Streitkräfte eines Staats zum Start. Gebaut von scripts/karte/streitkraefte.ts, überwiegend Schätzung. */
export interface Streitkraft {
  /** Brigaden: leicht, mechanisiert, gepanzert */
  brigaden: [number, number, number];
  /** Ausbildung, Führung und Technik, 0 bis 100 */
  guete: number;
  /** Militärausgaben in Millionen US-Dollar je Jahr */
  etat: number;
  /** Artilleriegranaten im Vorrat */
  granaten: number;
  /**
   * Kampfflugzeuge, Kampfhubschrauber, Flugabwehr nah, mittel und weit, Angriffsdrohnen, Marschflugkörper, ballistische Raketen,
   * Frontdrohnen
   */
  luft: [number, number, number, number, number, number, number, number, number];
  /** Flugzeugträger, große Kampfschiffe, Korvetten und Boote, U-Boote, Landungsschiffe, Seedrohnen, Seezielraketen */
  see: [number, number, number, number, number, number, number];
  /** Anteil von Rüstung und Versorgung, der an Einfuhr über See hängt, in Prozent */
  einfuhr: number;
  /** Soldaten aller Teilstreitkräfte laut Weltbank */
  soldaten: number;
  /** Jahr des Weltbankwerts oder null, wenn geschätzt */
  stand: number | null;
  /** Geschätzte Unsicherheit der Brigadenzahl in Prozent */
  unsicher: number;
}
