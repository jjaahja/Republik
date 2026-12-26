/** Feuer zusammenziehen für die Oberfläche: Welche Artillerie reicht hin, was kostet es, was läuft gerade. Ohne React. */
import { spiel } from "../../spiel.config.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";
import { geltend } from "../shared/vorgaben.ts";
import type { Ansicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import type { Planzeichen } from "./globus/planbild.ts";
import { besitzVon, FEIND, FREUND, ICH } from "./lage.ts";
import type { Tafel } from "./steuerung.ts";

interface Bild {
  k: Karte;
  a: Pick<Ansicht, "truppen" | "armeen" | "gruppen" | "fuehrung" | "gefechte" | "besitz" | "zeit">;
  seiten: Uint8Array;
}
/** Zellen in Reichweite des Ziels mit ihrer Entfernung, dieselbe Regel wie auf dem Server */
export function reichweite(k: Karte, ziel: number): Map<number, number> {
  const n = new Map([[ziel, 0]]);
  for (let ring = 1; ring <= spiel.feuer.reichweite; ring++)
    for (const [i, r] of [...n])
      if (r === ring - 1)
        for (let e = i * 6; e < i * 6 + 6; e++) {
          const x = k.nachbarn[e] as number;
          if (x !== KEIN_NACHBAR && !n.has(x)) n.set(x, ring);
        }
  return n;
}
/** Darf dorthin geschossen werden? Auf den Gegner immer, auf eigenem Gebiet nur in ein Gefecht hinein */
export function beschiessbar({ k, a, seiten }: Bild, zelle: number): boolean {
  const s = seiten[besitzVon(k, a, zelle)];
  return s === FEIND || ((s === ICH || s === FREUND) && zelle in a.gefechte);
}
export interface Batteriestand {
  id: number;
  name: string;
  /** Geschütze, die hinreichen und frei sind */
  rohre: number;
  /** Geschütze von Brigaden, die gerade selbst kämpfen */
  gebunden: number;
  /** Schuss je Stunde */
  jeStunde: number;
  /** Granaten über der Reserve und insgesamt */
  frei: number;
  granaten: number;
}
/** Teil der Granaten, den die Armee bei einem Feuerbefehl liegen lässt */
export function reserveVon(a: Pick<Bild["a"], "armeen" | "gruppen" | "fuehrung">, id: number): number {
  const v = a.fuehrung[id]?.vorgabe;
  const x = v ? geltend(v, a.gruppen.find((g) => g.id === a.armeen[id]?.gruppe)?.vorgabe).granaten : -1;
  return x < 0 ? spiel.feuer.reserve : x / 100;
}
/** Eigene Armeen, deren Artillerie hinreicht, die stärksten zuerst */
export function batterienUm({ k, a }: Bild, ziel: number): Batteriestand[] {
  const um = reichweite(k, ziel);
  const l = new Map<number, Batteriestand>();
  for (const t of Object.values(a.truppen)) {
    const ring = um.get(t[T.ort] as number);
    const id = t[T.armee] as number;
    const x = a.armeen[id];
    if (ring === undefined || !x || t[T.lage] !== 0 || t[T.bereit]) continue;
    const rohre = t[T.geschuetze] as number;
    if (!rohre) continue;
    const y = l.get(id) ?? { id, name: x.name, rohre: 0, gebunden: 0, jeStunde: 0, frei: 0, granaten: 0 };
    l.set(id, y);
    if (t[T.kampf]) {
      y.gebunden += rohre;
      continue;
    }
    const voll = rohre * spiel.kampf.granatenJeGeschuetz;
    const da = t[T.granaten] as number;
    y.rohre += rohre;
    y.jeStunde += rohre * spiel.angriff.feuerGranaten * (ring > 1 ? spiel.feuer.anteilFern : 1);
    y.granaten += da;
    y.frei += Math.max(0, da - voll * reserveVon(a, id));
  }
  return [...l.values()].sort((x, y) => y.jeStunde - x.jeStunde || x.id - y.id);
}
/** Geschätzter Verbrauch über die Dauer, Nachschub nicht eingerechnet */
export const verbrauch = (l: readonly Batteriestand[], stunden: number) =>
  l.reduce((m, x) => m + Math.min(x.frei, x.jeStunde * stunden), 0);

/** Laufendes Feuer je Zelle: Armeen und die späteste Stunde */
export function laufendesFeuer(a: Pick<Ansicht, "armeen">): Map<number, { armeen: number[]; bis: number }> {
  const l = new Map<number, { armeen: number[]; bis: number }>();
  for (const [n, x] of Object.entries(a.armeen)) {
    if (x.feuerziel < 0) continue;
    const y = l.get(x.feuerziel) ?? { armeen: [], bis: 0 };
    y.armeen.push(Number(n));
    y.bis = Math.max(y.bis, x.feuerende);
    l.set(x.feuerziel, y);
  }
  return l;
}
const FARBE = "#8a3b12";
/** Zeichen auf der Karte: laufendes Feuer immer, geplantes Vorbereitungsfeuer nur bei gewählten Armeen */
export function feuerzeichen(
  k: Karte,
  a: Pick<Ansicht, "armeen" | "zeit">,
  gewaehlt: ReadonlySet<number>,
  tafel: Tafel | null,
): Planzeichen[] {
  const l: Planzeichen[] = [];
  const setze = (z: number, text: string, wahl: boolean) =>
    l.push({ ort: [breite(k, z), laenge(k, z)], ziel: true, farbe: FARBE, text, gewaehlt: wahl });
  const offen = tafel?.art === "feuer" ? tafel.zelle : -1;
  const da = laufendesFeuer(a);
  for (const [z, { armeen, bis }] of da) {
    const wer = armeen.length === 1 ? `${a.armeen[armeen[0] as number]?.name} feuert` : `${armeen.length} Armeen feuern`;
    setze(z, `${wer}, noch ${Math.max(1, bis - a.zeit.stunde)} Std.`, z === offen || armeen.some((n) => gewaehlt.has(n)));
  }
  if (offen >= 0 && !da.has(offen)) setze(offen, "Ziel des Feuers", true);
  for (const n of gewaehlt) {
    const x = a.armeen[n];
    if (x && x.feuerort >= 0 && x.feuer > 0 && !x.los && !da.has(x.feuerort)) setze(x.feuerort, "Vorbereitungsfeuer", true);
  }
  return l;
}
