/** Verlauf eines Gefechts: Gründe, aus denen es sich wendet, und wer sie kennen darf. */

/** Gründe der Reihe nach wie die Messwerte in `gefechtsbuch.ts` */
export const PLAN = 0;
export const STELLUNG = 1;
export const LUFT = 2;
export const AUFKLAERUNG = 3;
export const DROHNEN = 4;
/** Ab hier steht jeder Grund zweimal: erst für den Angreifer, dann für den Verteidiger */
export const GRANATEN = 5;
export const VORRAT = 7;
export const BRIGADEN = 9;
export const KRAFT = 11;
export const FEUER = 13;
export const GRUENDE = 15;
/** Das Gefecht kippt. Der Wert nennt den stärksten Grund, den diese Seite kennt. */
export const KIPPT = 15;

/** Nur Angreifer (1), nur Verteidiger (2) oder beide (3) erfahren davon */
export const KENNT: readonly number[] = [1, 3, 3, 3, 3, 1, 2, 1, 2, 3, 3, 1, 2, 3, 3, 3];
/**
 * Wendepunkt: Spielstunde, Grund, Richtung (1 hilft dem Angreifer, -1 dem Verteidiger), Wert für den Angreifer, Wert für den
 * Verteidiger. -1 heißt: Diese Seite kennt den Wert nicht.
 */
export type Wende = [number, number, number, number, number];
/** Aus Sicht einer Seite: Stunde, Grund, Richtung (1 hilft uns), Wert, betrifft uns selbst (1) oder den Gegner (0) */
export type Wendesicht = [number, number, number, number, number];
