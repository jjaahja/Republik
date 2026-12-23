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
  /** Soldaten aller Teilstreitkräfte laut Weltbank */
  soldaten: number;
  /** Jahr des Weltbankwerts oder null, wenn geschätzt */
  stand: number | null;
  /** Geschätzte Unsicherheit der Brigadenzahl in Prozent */
  unsicher: number;
}
