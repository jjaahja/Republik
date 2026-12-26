/** Verlauf je Gefecht: wie es stand und welche gemessenen Gründe es wendeten. Nur für Gefechte, an denen ein Mensch beteiligt ist. */
import {
  AUFKLAERUNG,
  BRIGADEN,
  DROHNEN,
  FEUER,
  GRANATEN,
  GRUENDE,
  KENNT,
  KIPPT,
  KRAFT,
  LUFT,
  PLAN,
  STELLUNG,
  VORRAT,
} from "../shared/gefecht.ts";
import { r4 } from "./basis.ts";
import { vonHand } from "./befehle.ts";
import type { Lage } from "./lage.ts";
import type { Gefecht, Gefechtsbuch } from "./zustand.ts";

/** Was eine Gefechtsstunde für das Buch liefert, jeweils Angreifer und Verteidiger */
export interface Messung {
  /** Logarithmen der Zuschläge auf die Wirkung des Angreifers */
  plan: number;
  stellung: number;
  luft: number;
  aufklaerung: number;
  drohnen: number;
  /** Vorbereitung und Deckung, 0 bis 1 */
  planung: number;
  deckung: number;
  /** Teil der gewünschten Granaten, der da war, und was der Rest an Feuer kostete */
  granaten: [number, number];
  feuerkraft: [number, number];
  vorrat: [number, number];
  /** Brigaden vor Ort und ihre mittlere Kampffähigkeit */
  brigaden: [number, number];
  orga: [number, number];
  armeen: number[];
}
const prozent = (x: number) => Math.round(x * 100);

/** Messwerte als Beiträge: Mehr davon hilft dem Angreifer */
function beitraege(l: Lage, x: Messung, feuer: (seite: 0 | 1) => boolean): number[] {
  const { kampf } = l.r.c;
  const vorrat = (v: number) => Math.log(kampf.erschoepftAnteil + (1 - kampf.erschoepftAnteil) * v + 0.001);
  const kraft = (o: number) => Math.log(Math.max(0.02, o - kampf.rueckzugOrga));
  const w: number[] = [];
  w[PLAN] = x.plan;
  w[STELLUNG] = x.stellung;
  w[LUFT] = x.luft;
  w[AUFKLAERUNG] = x.aufklaerung;
  w[DROHNEN] = x.drohnen;
  const paar = (i: number, f: (seite: 0 | 1) => number) => {
    w[i] = f(0);
    w[i + 1] = -f(1);
  };
  paar(GRANATEN, (i) => x.feuerkraft[i]);
  paar(VORRAT, (i) => vorrat(x.vorrat[i]));
  paar(BRIGADEN, (i) => Math.log(Math.max(1, x.brigaden[i])));
  paar(KRAFT, (i) => kraft(x.orga[i]));
  paar(FEUER, (i) => (feuer(i) ? 1 : 0));
  return w.map(r4);
}
/** Der Wert, den die betroffene Seite dazu sieht */
function wert(x: Messung, i: number): number {
  const s = ((i - GRANATEN) & 1) as 0 | 1;
  if (i === PLAN) return prozent(x.planung);
  if (i === STELLUNG) return prozent(x.deckung);
  if (i < GRANATEN) return -1;
  if (i < VORRAT) return prozent(x.granaten[s]);
  if (i < BRIGADEN) return prozent(x.vorrat[s]);
  if (i < KRAFT) return x.brigaden[s];
  if (i < FEUER) return prozent(x.orga[s]);
  return -1;
}

/** Schreibt eine Stunde mit */
export function schreibe(l: Lage, g: Gefecht, x: Messung) {
  const { z } = l;
  const w = l.r.c.verlauf;
  // Das Feuer der letzten Stunde wirkt in dieser
  const jetzt = beitraege(l, x, (i) => g.buch?.feuer[i] === z.stunde - 1);
  if (!g.buch)
    g.buch = {
      id: ++z.zaehler,
      raster: 1,
      punkte: [],
      merk: jetzt,
      anfang: jetzt,
      seite: 0,
      wende: [],
      feuer: [-1, -1],
      armeen: [],
    };
  const b = g.buch;
  for (const n of x.armeen) if (n && !b.armeen.includes(n)) b.armeen.push(n);
  const zuletzt = b.punkte.at(-1);
  if (!zuletzt || z.stunde - zuletzt[0] >= b.raster) {
    b.punkte.push([z.stunde, prozent(g.stand)]);
    // Wird es lang, bleibt jeder zweite Punkt: So deckt die Kurve immer das ganze Gefecht ab
    if (b.punkte.length > w.punkte) {
      b.punkte = b.punkte.filter((_, i) => i % 2 === 0);
      b.raster *= 2;
    }
  }
  if ((z.stunde - g.seit) % w.alleStunden === 0)
    for (let i = 0; i < GRUENDE; i++) {
      const d = (jetzt[i] as number) - (b.merk[i] as number);
      if (Math.abs(d) < (w.schwelle[i] as number)) continue;
      b.merk = b.merk.map((y, j) => (j === i ? (jetzt[i] as number) : y));
      const kennt = KENNT[i] as number;
      const v = wert(x, i);
      // Zahlen über die andere Seite erfährt niemand, nur dass sich etwas geändert hat
      const eigen = i < GRANATEN ? kennt : (i - GRANATEN) & 1 ? 2 : 1;
      merke(b, w.wendepunkte, [z.stunde, i, d > 0 ? 1 : -1, eigen & 1 ? v : -1, eigen & 2 ? v : -1]);
    }
  const seite = g.mittel >= 0.5 + w.kippt ? 1 : g.mittel <= 0.5 - w.kippt ? -1 : 0;
  if (!seite || seite === b.seite) return;
  if (b.seite) {
    // Was hat sich seit dem letzten Umschwung am stärksten in diese Richtung bewegt?
    const grund = (wer: 1 | 2) => {
      let best = -1;
      let max: number = w.kipptGrund;
      for (let i = 0; i < FEUER; i++) {
        const d = ((jetzt[i] as number) - (b.anfang[i] as number)) * seite;
        if (d >= max && (KENNT[i] as number) & wer) {
          max = d;
          best = i;
        }
      }
      return best;
    };
    merke(b, w.wendepunkte, [z.stunde, KIPPT, seite, grund(1), grund(2)]);
  }
  b.seite = seite;
  b.anfang = jetzt;
}
function merke(b: Gefechtsbuch, hoechstens: number, x: Gefechtsbuch["wende"][number]) {
  b.wende = [...b.wende, x];
  if (b.wende.length <= hoechstens) return;
  // Umschwünge bleiben am längsten stehen
  const i = b.wende.findIndex((y) => y[1] !== KIPPT);
  b.wende = b.wende.filter((_, j) => j !== Math.max(0, i));
}

/** Das Gefecht ist vorbei: Der Verlauf bleibt nachlesbar, je Mensch nur die jüngsten */
export function schliesseBuch(l: Lage, g: Gefecht, genommen: boolean) {
  const b = g.buch;
  if (!b) return;
  const { z } = l;
  const { verlauf, grenzen } = l.r.c;
  if (!genommen && g.zuletzt - g.seit < verlauf.abStunden) return;
  const { zelle, von, seit, a, d, verlustA, verlustD } = g;
  const punkte = b.punkte.at(-1)?.[0] === g.zuletzt ? b.punkte : [...b.punkte, [g.zuletzt, prozent(g.stand)] as [number, number]];
  const { id, wende, armeen } = b;
  z.verlaeufe = [...z.verlaeufe, { id, zelle, von, seit, bis: z.stunde, a, d, genommen, verlustA, verlustD, punkte, wende, armeen }];
  const zahl = new Map<number, number>();
  const bleibt = new Set<number>();
  for (const x of [...z.verlaeufe].reverse())
    for (const s of [...x.a, ...x.d]) {
      const n = zahl.get(s) ?? 0;
      if (n >= grenzen.gefechteJeStaat || !vonHand(l, s)) continue;
      zahl.set(s, n + 1);
      bleibt.add(x.id);
    }
  if (bleibt.size < z.verlaeufe.length) z.verlaeufe = z.verlaeufe.filter((x) => bleibt.has(x.id));
}
