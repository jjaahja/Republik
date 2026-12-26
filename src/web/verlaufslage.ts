/** Verlauf eines Gefechts für die Oberfläche: Kurve, Wendepunkte in Worten, passendes Gefecht zu Ort und Zeit. Ohne React. */
import {
  AUFKLAERUNG,
  BRIGADEN,
  DROHNEN,
  FEUER,
  GRANATEN,
  KIPPT,
  KRAFT,
  LUFT,
  PLAN,
  STELLUNG,
  VORRAT,
  type Wendesicht,
} from "../shared/gefecht.ts";
import type { Ansicht, Verlaufsicht } from "../sim/index.ts";

type A = Pick<Ansicht, "verlaeufe" | "kurven">;
/** Punkte der Kurve: Stunden seit Beginn, Stand in Prozent für uns */
export function kurveVon(a: A, id: number): [number, number][] {
  const l: [number, number][] = [];
  for (let i = 0; ; i++) {
    const s = a.kurven[`${id}.${i}`];
    if (!s) return l;
    for (let j = 0; j + 1 < s.length; j += 2) l.push([s[j] as number, s[j + 1] as number]);
  }
}
/** Stand zu einer Stunde, zwischen zwei Punkten geradlinig */
export function standBei(kurve: readonly (readonly [number, number])[], stunde: number): number {
  const i = kurve.findIndex(([t]) => t >= stunde);
  const [hier, davor] = [kurve[i], kurve[i - 1]];
  if (!hier) return kurve.at(-1)?.[1] ?? 50;
  if (!davor) return hier[1];
  return davor[1] + ((hier[1] - davor[1]) * (stunde - davor[0])) / Math.max(1, hier[0] - davor[0]);
}
/** Das laufende Gefecht um eine Zelle, sonst das jüngste dort. Mit Stunde: das, zu dem sie gehört. 0 = keins. */
export function gefechtBei(a: Pick<A, "verlaeufe">, zelle: number, stunde?: number): number {
  let best = 0;
  let bis = -1;
  for (const [n, x] of Object.entries(a.verlaeufe)) {
    if (x.zelle !== zelle) continue;
    const ende = x.bis < 0 ? Number.POSITIVE_INFINITY : x.bis;
    if (stunde !== undefined && (stunde < x.seit - 1 || stunde > ende + 1)) continue;
    if (ende > bis) [best, bis] = [Number(n), ende];
  }
  return best;
}
/** So weit vorn gilt ein Angriff, der ohne Ergebnis endet, als abgebrochen und nicht als gescheitert */
const VORN = 55;
/** Wie ein beendetes Gefecht ausging: Satz, ein Wort und ob es für uns gut war. stand: letzter Punkt der Kurve */
export function ausgang(x: Pick<Verlaufsicht, "angriff" | "genommen">, stand: number): [string, string, boolean | null] {
  if (!x.angriff)
    return x.genommen ? ["Der Gegner hat die Stelle genommen", "verloren", false] : ["Wir haben die Stelle gehalten", "gehalten", true];
  if (x.genommen) return ["Wir haben die Stelle genommen", "genommen", true];
  if (stand >= VORN) return ["Unser Angriff endete, als wir vorn lagen", "abgebrochen", null];
  return ["Unser Angriff kam nicht durch", "gescheitert", false];
}

const DURCH: Readonly<Record<number, string>> = {
  [PLAN]: "die Vorbereitung",
  [STELLUNG]: "die Stellungen",
  [LUFT]: "die Luftlage",
  [AUFKLAERUNG]: "die Aufklärung",
  [DROHNEN]: "die Frontdrohnen",
  [GRANATEN]: "die Granaten",
  [VORRAT]: "den Vorrat",
  [BRIGADEN]: "die Zahl der Truppen",
  [KRAFT]: "die Kampffähigkeit",
};
const brigaden = (n: number) => (n === 1 ? "eine Brigade" : `${n} Brigaden`);
/** Wendepunkt in Worten, nur was gemessen ist und was unsere Seite wissen darf */
export function wendetext([, grund, richtung, wert, eigen]: Wendesicht): string {
  const gut = richtung > 0;
  switch (grund) {
    case PLAN:
      return gut
        ? `Vorbereitung wirkt wieder zu ${wert} %`
        : wert < 15
          ? "Vorbereitung aufgebraucht"
          : `Vorbereitung wirkt nur noch zu ${wert} %`;
    case STELLUNG:
      return eigen
        ? gut
          ? `Unsere Stellungen stehen zu ${wert} %`
          : `Unsere Stellungen leiden, noch ${wert} %`
        : gut
          ? `Stellungen des Gegners leiden, noch etwa ${wert} %`
          : `Der Gegner gräbt sich ein, etwa ${wert} %`;
    case LUFT:
      return gut ? "Luftlage wird besser für uns" : "Luftlage wird schlechter für uns";
    case AUFKLAERUNG:
      return gut ? "Aufklärung verschiebt sich zu uns" : "Aufklärung verschiebt sich zum Gegner";
    case DROHNEN:
      return gut ? "Mehr Wirkung durch Frontdrohnen als der Gegner" : "Der Gegner bekommt mehr Wirkung aus Frontdrohnen";
    case GRANATEN:
      return gut ? `Granaten kommen wieder an, ${wert} % des Bedarfs` : `Granaten knapp, ${wert} % des Bedarfs`;
    case VORRAT:
      return gut ? `Vorrat aufgefüllt, ${wert} %` : `Vorrat knapp, ${wert} %`;
    case BRIGADEN:
      if (eigen) return gut ? `Verstärkung für uns, jetzt ${brigaden(wert)}` : `Weniger eigene Truppen, noch ${brigaden(wert)}`;
      return gut ? "Der Gegner hat weniger Truppen hier" : "Der Gegner bekommt Verstärkung";
    case KRAFT:
      return gut ? `Frischere Truppen, Kampffähigkeit ${wert} %` : `Kampffähigkeit fällt auf ${wert} %`;
    case FEUER:
      if (eigen) return gut ? "Unsere Artillerie zieht ihr Feuer hier zusammen" : "Unser zusammengezogenes Feuer endet";
      return gut ? "Das zusammengezogene Feuer des Gegners endet" : "Der Gegner zieht sein Feuer hier zusammen";
    case KIPPT: {
      const durch = wert >= 0 ? DURCH[wert] : undefined;
      return `${gut ? "Es wendet sich zu uns" : "Es wendet sich gegen uns"}${durch ? `, vor allem durch ${durch}` : ""}`;
    }
  }
  return "";
}
