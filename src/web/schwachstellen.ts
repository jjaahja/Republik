/**
 * Wo der Gegner schwach steht und welche eigenen Brigaden das sofort nutzen können, dazu, wen man danach an seinen General zurückgibt.
 * Rechnet nur mit der eigenen Ansicht. Auch der nachgebildete Spieler in scripts/spieler.ts entscheidet hiermit.
 */
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { KEIN_NACHBAR, type Karte } from "../shared/karte.ts";
import type { Ansicht, Truppe } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { FEIND, ICH, netzVon } from "./lage.ts";

interface Bild {
  k: Karte;
  a: Pick<Ansicht, "truppen" | "fremde" | "besitz" | "gefechte" | "verlaeufe" | "zeit" | "armeen" | "ausbau">;
  seiten: Uint8Array;
}
export interface Schwachstelle {
  zelle: number;
  gegner: number;
  /** Gemeldete Soldaten, 0 = niemand */
  soldaten: number;
  /** Unsere Kraft geteilt durch das, was dort nach Meldung, Gelände und Stellungen dagegensteht */
  uebermacht: number;
  /** Sie greifen an und rücken ein */
  vorn: number[];
  /** Sie helfen aus ihrer Zelle heraus */
  helfer: number[];
  /** Aus so vielen Zellen kommt der Angriff */
  seiten: number;
}
type Eigene = readonly [number, Truppe];

const w = (t: Truppe, f: number) => t[f] as number;
const kraft = ([, t]: Eigene) =>
  w(t, T.menschen) * (w(t, T.orga) / 100) * (0.5 + w(t, T.vorrat) / 200) * (1 + (w(t, T.fahrzeuge) / 3 + w(t, T.panzer)) / 100);
const summe = (l: readonly Eigene[]) => l.reduce((n, x) => n + kraft(x), 0);

/** Die lohnendsten zuerst. Jede Brigade ist höchstens an einer Stelle eingeplant. */
export function schwachstellen(
  { k, a, seiten }: Bild,
  hoechstens = Number.POSITIVE_INFINITY,
  ohne: (zelle: number) => boolean = () => false,
): Schwachstelle[] {
  const {
    schwachAb,
    schwachStellung,
    schwachFestung,
    schwachOrga,
    schwachVorrat,
    schwachUnbekannt,
    schwachZugleich,
    schwachJeSeite,
    schwachRuhe,
  } = spiel.vorschlaege;
  if (!schwachAb) return [];
  const netz = netzVon(k);
  const nachbarn = (i: number) => [...k.nachbarn.subarray(i * 6, i * 6 + 6)].filter((m) => m !== KEIN_NACHBAR);
  const besitzer = (i: number) => a.besitz[i] ?? (k.kontrolle[i] as number);
  const seite = (i: number) => seiten[besitzer(i)];
  const da = new Map<number, number>();
  for (const [i, staat, , soldaten] of Object.values(a.fremde)) if (seiten[staat] === FEIND) da.set(i, (da.get(i) ?? 0) + soldaten);

  const frei = new Map<number, Eigene[]>();
  // Wo wir schon angreifen, wohin jemand von Hand unterwegs ist und wo wir vor Kurzem gescheitert sind, wird nichts vorgeschlagen
  const erledigt = new Set<number>();
  for (const [n, t] of Object.entries(a.truppen)) {
    if (t[T.hand]) {
      if (w(t, T.ziel) >= 0) erledigt.add(w(t, T.ziel));
      // Wer schon kämpft, bleibt bei seinem General
    } else if (!t[T.lage] && !t[T.kampf] && !t[T.bereit] && w(t, T.menschen) > 0)
      frei.set(w(t, T.ort), [...(frei.get(w(t, T.ort)) ?? []), [Number(n), t]]);
  }
  // Wer viele kleine Angriffe zugleich führt, verzettelt sich
  const laufen = [...erledigt].filter((i) => seite(i) === FEIND).length;
  const neue = Math.min(hoechstens, schwachZugleich - laufen);
  for (const [i, g] of Object.entries(a.gefechte)) if (g[G.angriff] === 1) erledigt.add(Number(i));
  for (const x of Object.values(a.verlaeufe))
    if (x.angriff && !x.genommen && x.bis >= 0 && a.zeit.stunde - x.bis < schwachRuhe * 24) erledigt.add(x.zelle);

  const pruefe = (m: number) => {
    const soldaten = da.get(m) ?? 0;
    const orte = nachbarn(m);
    const von = orte.map((ort) => {
      const dort = frei.get(ort) ?? [];
      // Wo wir selbst angegriffen werden, bleibt jeder, und wo sonst ein Gegner danebensteht, mindestens eine Brigade
      if (a.gefechte[ort] || netz.kante(ort, m) < 0) return [];
      const bleibt = nachbarn(ort).some((x) => x !== m && seite(x) === FEIND && da.has(x)) ? 1 : 0;
      return dort
        .filter(([, t]) => w(t, T.orga) >= schwachOrga * 100 && w(t, T.vorrat) >= schwachVorrat * 100)
        .sort((x, y) => kraft(y) - kraft(x) || x[0] - y[0])
        .slice(0, Math.min(schwachJeSeite, Math.max(0, dort.length - bleibt)));
    });
    const bau = ausgebaut(orte);
    const schutz =
      (spiel.kampf.gelaende[k.gelaende[m] as number] as number) * (1 + spiel.kampf.eingrabenBonus * Math.min(1, schwachStellung + bau));
    if (soldaten && bau > schwachFestung) return { soldaten, von, uebermacht: 0 };
    return { soldaten, von, uebermacht: von.reduce((n, l) => n + summe(l), 0) / ((soldaten + schwachUnbekannt) * schutz) };
  };
  // Wo wir seit Langem ausbauen, hat es der Gegner gegenüber wohl auch getan
  const ausgebaut = (orte: readonly number[]) => {
    const unsere = orte.filter((o) => seite(o) === ICH);
    return unsere.reduce((n, o) => n + (a.ausbau[o] ?? 0), 0) / 100 / Math.max(1, unsere.length);
  };
  const wert = (m: number) => 1 + (netz.depots.includes(m) ? 1 : 0) + 0.3 * nachbarn(m).filter((x) => seite(x) === ICH).length;
  const reihe = [...new Set([...frei.keys()].flatMap(nachbarn))]
    .filter((m) => seite(m) === FEIND && !erledigt.has(m) && !ohne(m))
    .map((m) => [pruefe(m).uebermacht, m] as const)
    .filter(([q]) => q > schwachAb)
    .sort((x, y) => Math.min(y[0], 4) * wert(y[1]) - Math.min(x[0], 4) * wert(x[1]) || x[1] - y[1]);
  const l: Schwachstelle[] = [];
  for (const [, zelle] of reihe) {
    if (l.length >= neue) break;
    // Wer oben in der Liste schon eingeplant ist, fehlt hier
    const { soldaten, von, uebermacht } = pruefe(zelle);
    if (uebermacht <= schwachAb) continue;
    const staerkste = von.reduce((x, y) => (summe(y) > summe(x) ? y : x));
    // In eine Lücke genügt eine Brigade. Sonst rückt die stärkste Seite nach, und die anderen helfen von dort, wo sie stehen.
    const vorn = soldaten ? staerkste : staerkste.slice(0, 1);
    const helfer = soldaten ? von.filter((x) => x !== staerkste).flat() : [];
    const alle = new Set([...vorn, ...helfer]);
    l.push({
      ...{ zelle, gegner: besitzer(zelle), soldaten, uebermacht },
      ...{ vorn: vorn.map(([n]) => n), helfer: helfer.map(([n]) => n) },
      seiten: new Set([...alle].map(([, t]) => t[T.ort])).size,
    });
    for (const [ort, dort] of frei)
      frei.set(
        ort,
        dort.filter((x) => !alle.has(x)),
      );
  }
  return l;
}

/** Ein Angriff aus mehreren Zellen: Die einen rücken ein, die anderen helfen von dort, wo sie stehen */
export const angriffAuf = (zelle: number, vorn: readonly number[], helfer: readonly number[]): Aktion[] => [
  ...(vorn.length ? [{ typ: "brigade.marsch" as const, brigaden: [...vorn], ziel: zelle }] : []),
  ...(helfer.length ? [{ typ: "brigade.stuetzen" as const, brigaden: [...helfer], ziel: zelle }] : []),
];

export interface Rueckgabe {
  /** Angriffe von Hand, die nicht vorankommen: Zelle, angezeigte Aussicht in Prozent, Brigaden */
  abbrechen: { zelle: number; stand: number; brigaden: number[] }[];
  /** Von Hand geführt, aber ohne Auftrag oder zu erschöpft für ihren */
  fertig: number[];
}
export function rueckgabe({ a }: Pick<Bild, "a">): Rueckgabe {
  const { abbruchUnter, abbruchNach, abbruchOrga } = spiel.vorschlaege;
  const abbrechen = new Map<number, { zelle: number; stand: number; brigaden: number[] }>();
  const fertig: number[] = [];
  for (const [n, t] of Object.entries(a.truppen)) {
    // Ohne Armee gibt es keinen General, und wer halten soll, wartet nicht auf neue Befehle
    if (!t[T.hand] || t[T.lage] || t[T.befehl] === 2 || !a.armeen[w(t, T.armee)]) continue;
    // Wer noch auf dem Weg dorthin ist, gehört dazu
    const zelle = a.gefechte[w(t, T.naechste)] ? w(t, T.naechste) : w(t, T.ziel);
    const g = a.gefechte[zelle];
    if (g && g[G.angriff] === 1 && (g[G.stand] as number) < abbruchUnter && a.zeit.stunde - (g[G.seit] as number) >= abbruchNach) {
      const x = abbrechen.get(zelle) ?? { zelle, stand: g[G.stand] as number, brigaden: [] };
      x.brigaden.push(Number(n));
      abbrechen.set(zelle, x);
    } else if ((w(t, T.ziel) < 0 && !t[T.kampf]) || (g && w(t, T.orga) < abbruchOrga * 100)) fertig.push(Number(n));
  }
  return { abbrechen: [...abbrechen.values()], fertig };
}
