/** Was mit einem Angriffsziel geschehen soll. Oberfläche und Simulation lesen dieselben Regeln. */
import { KEIN_NACHBAR } from "./karte.ts";

/** Der Ort wird angegriffen und besetzt */
export const NEHMEN = 0;
/** Die Armee greift den Ort nicht an, sondern nimmt alles ringsum */
export const EINSCHLIESSEN = 1;
/** Der Weg zum nächsten Ziel führt außen herum, der Ort bleibt für andere liegen */
export const UMGEHEN = 2;
export const UMGANG = [
  { name: "Nehmen", text: "Angreifen und besetzen." },
  { name: "Einschließen", text: "Nicht angreifen, sondern ringsum alles nehmen. Wer drin ist, bekommt keinen Nachschub mehr." },
  { name: "Umgehen", text: "Außen herum zum nächsten Ziel. Der Ort bleibt dem Gegner, bis eine andere Armee ihn nimmt." },
] as const;

export interface Zielplan {
  ziel: number;
  etappen: readonly number[];
  linien: Readonly<Record<string, readonly number[]>>;
  umgang: Readonly<Record<string, number>>;
}
/** Nachbarzellen an Land */
const rund = (nb: ArrayLike<number>, i: number) => {
  const l: number[] = [];
  for (let e = i * 6; e < i * 6 + 6; e++) if (nb[e] !== KEIN_NACHBAR) l.push(nb[e] as number);
  return l;
};
/** Orte, die diese Armee nicht betritt. Ein eingeschlossener Ort ohne Verteidiger wird einfach besetzt. */
export const gesperrt = (x: Zielplan, feindlich: (i: number) => boolean, besetzt: (i: number) => boolean): number[] =>
  Object.entries(x.umgang).flatMap(([n, u]) =>
    feindlich(Number(n)) && (u === UMGEHEN || (u === EINSCHLIESSEN && besetzt(Number(n)))) ? [Number(n)] : [],
  );
/** Zellen rund um ein Ziel, die noch dem Gegner gehören */
export const ringUm = (nb: ArrayLike<number>, ziel: number, feindlich: (i: number) => boolean, ohne: readonly number[]): number[] =>
  rund(nb, ziel).filter((m) => feindlich(m) && !ohne.includes(m));
/** Ist der größere Teil der Nachbarn schon in unserer Hand? Dann ist die Armee an dem Ort vorbei. */
export const vorbei = (nb: ArrayLike<number>, ziel: number, feindlich: (i: number) => boolean): boolean => {
  const l = rund(nb, ziel);
  return l.filter((m) => !feindlich(m)).length * 2 >= l.length;
};
/** Führt der Weg an einem Ort vorbei, bevor etwas genommen oder eingeschlossen wird, für das die Aussicht gilt? */
export function umgeht(x: Pick<Zielplan, "ziel" | "etappen" | "umgang">): boolean {
  for (const z of [x.ziel, ...x.etappen]) {
    if (x.umgang[z] === UMGEHEN) return true;
    if (x.umgang[z] === EINSCHLIESSEN) return false;
  }
  return false;
}
/** Orte, durch die der Weg führt, dazu die Zellen eines Rings um das erste Ziel, falls es eingeschlossen wird. `weit` misst vom eigenen Abschnitt. */
export function wegpunkte(
  nb: ArrayLike<number>,
  x: Zielplan,
  feindlich: (i: number) => boolean,
  zu: readonly number[],
  weit: (i: number) => number,
): { ziele: number[]; ring: number[] } {
  let ring: number[] = [];
  const ziele: number[] = [];
  for (const z of [x.ziel, ...x.etappen]) {
    if (x.umgang[z] === UMGEHEN) continue;
    if (!zu.includes(z)) {
      ziele.push(z);
      continue;
    }
    // Eingeschlossen ist ein Ort erst, wenn auch die Rückseite genommen ist
    const l = ringUm(nb, z, feindlich, zu);
    if (!l.length) continue;
    if (!ziele.length) ring = l;
    ziele.push(l.reduce((p, q) => (weit(q) > weit(p) ? q : p)));
  }
  return { ziele, ring };
}
/** Worauf die Armee gerade zugeht. Umgangene Orte zählen nicht, dann gilt schon das nächste Ziel. */
export function naechsteZellen(nb: ArrayLike<number>, x: Zielplan, feindlich: (i: number) => boolean, zu: readonly number[]): number[] {
  for (const z of [x.ziel, ...x.etappen]) {
    if (x.umgang[z] === UMGEHEN) continue;
    const l = zu.includes(z) ? ringUm(nb, z, feindlich, zu) : (x.linien[z] ?? [z]).filter(feindlich);
    if (l.length) return [...l];
  }
  return [];
}
