/** Kleinste Bausteine der Simulation. */

/** Verständliche Ablehnung für Spielende. Alles andere gilt als Programmfehler. */
export class Spielfehler extends Error {}

/** Zufall aus dem Spielstand (Mulberry32), immer wiederholbar */
export function zufall(z: { zufall: number }): number {
  z.zufall = (z.zufall + 0x6d2b79f5) >>> 0;
  let t = Math.imul(z.zufall ^ (z.zufall >>> 15), z.zufall | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Rundet auf ganze Stücke, im Mittel genau: 2,3 wird in drei von zehn Fällen zu 3 */
export const ganz = (z: { zufall: number }, x: number): number => {
  const u = Math.floor(x);
  return x > u && zufall(z) < x - u ? u + 1 : u;
};
/** Feste Streuung zwischen 0 und 1 aus Zahlen, ohne den Zufall des Spielstands zu verbrauchen */
export function streu(a: number, b: number, c = 0): number {
  let t = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f);
  t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d);
  t ^= t >>> 13;
  return (t >>> 0) / 4294967296;
}
export const grenze = (x: number, min: number, max: number) => (x < min ? min : Math.min(x, max));
/** Vier Nachkommastellen genügen und halten den Spielstand klein */
export const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
export const zahlText = (x: number) => Math.round(x).toLocaleString("de-DE");
