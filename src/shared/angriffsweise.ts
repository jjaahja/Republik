/** Wie angegriffen wird und was das in einer Lage bringt. Simulation und Oberfläche rechnen mit derselben Funktion, ohne Zufall. */
import type { SpielConfig } from "../../spiel.config.ts";

/** Ohne Vorgabe wählt der General. Schaltet die Konfiguration das ab, gilt breite Front, in Großstädten Stoßtrupps. */
export const WEISE_FREI = 0;
export const BREITE_FRONT = 1;
export const STOSSTRUPPS = 2;
export const FEUERWALZE = 3;
export const PANZERKEIL = 4;
export const ANGRIFFSWEISEN = ["Nach Lage", "Auf breiter Front", "Stoßtrupps", "Feuerwalze", "Panzerkeil"] as const;

/** Worauf es ankommt, alles von 0 bis 1 */
export interface Lagebild {
  /** Offenes Gelände, 0 = Stadt oder Gebirge */
  offen: number;
  /** Deckung des Verteidigers */
  grab: number;
  /** Wie dicht die Stellung besetzt ist */
  dichte: number;
  /** Teil der Verteidiger, der beweglich oder hinhaltend kämpft */
  ausweicht: number;
  /** Hat der Verteidiger Frontdrohnen? */
  drohnen: number;
  /** Panzer und Schützenpanzer des Angreifers */
  panzer: number;
  /** Reichen seine Granaten für einen Tag Feuerwalze? */
  granaten: number;
}
export interface Wirkung {
  /** Kampfkraft, eigene Verluste, Tempo des Gefechts, Vorstoß in freies Gelände: Vielfaches der breiten Front */
  kraft: number;
  verlust: number;
  takt: number;
  vormarsch: number;
  /** Verluste an Fahrzeugen, Verbrauch an Granaten, Wert der Vorbereitung: ebenso */
  fahrzeuge: number;
  granaten: number;
  plan: number;
  /** Was die Kampfkraft hebt oder senkt */
  gruende: [string, number][];
}

export function offenheit(c: SpielConfig, gelaende: number): number {
  return c.angriffsweise.offen[gelaende] as number;
}

export function wirkung(c: SpielConfig, weise: number, x: Lagebild): Wirkung {
  const { stosstrupps: s, feuerwalze: f, panzerkeil: p } = c.angriffsweise;
  const w: Wirkung = { kraft: 1, verlust: 1, takt: 1, vormarsch: 1, fahrzeuge: 1, granaten: 1, plan: 1, gruende: [] };
  if (weise === STOSSTRUPPS) {
    Object.assign(w, { kraft: s.grund, verlust: s.verlust, takt: s.takt, vormarsch: s.vormarsch });
    w.gruende = [
      ["Stellungen", s.stellung * x.grab],
      ["schwieriges Gelände", s.gelaende * (1 - x.offen)],
    ];
  } else if (weise === FEUERWALZE) {
    Object.assign(w, { kraft: f.grund, granaten: f.granaten, plan: f.plan });
    w.gruende = [
      ["dicht besetzte Stellungen", f.stellung * x.granaten * x.dichte * (0.4 + 0.6 * x.grab)],
      ["der Gegner weicht aus", -f.ausweichen * x.ausweicht],
      ["zu wenige Granaten", -f.mangel * (1 - x.granaten)],
    ];
  } else if (weise === PANZERKEIL) {
    Object.assign(w, { kraft: p.grund, takt: p.takt, vormarsch: p.vormarsch, fahrzeuge: 1 + (p.fahrzeuge - 1) * x.drohnen });
    w.gruende = [
      ["offenes Gelände, dünne Linie", p.offen * x.panzer * x.offen * (1 - x.dichte)],
      ["schwieriges Gelände", -p.gelaende * (1 - x.offen)],
      ["Frontdrohnen", -p.drohnen * x.drohnen],
      ["zu wenige Panzer", -p.mangel * (1 - x.panzer)],
    ];
  }
  for (const [, y] of w.gruende) w.kraft += y;
  w.kraft = Math.max(0.3, w.kraft);
  return w;
}

/** Der General kennt Gelände, eigene Truppe und die Zahl der Gegner. Gräben, Drohnen und Taktik des Gegners schätzt er nur. Je dünner die Linie, desto mehr zählt für ihn das Tempo. */
export function wahlDesGenerals(c: SpielConfig, x: Lagebild, stadt = false): number {
  const { general } = c.angriffsweise;
  if (!general.waehlt) return stadt && general.stadt ? STOSSTRUPPS : BREITE_FRONT;
  const ahnung = { ...x, grab: general.grab, ausweicht: 0, drohnen: 0 };
  let best = BREITE_FRONT;
  let wert = 1 + general.mehrAls;
  for (const w of [STOSSTRUPPS, FEUERWALZE, PANZERKEIL]) {
    const { kraft, vormarsch } = wirkung(c, w, ahnung);
    const haus = stadt && w === STOSSTRUPPS && c.haeuserkampf.wirken ? 1 + c.haeuserkampf.stosstrupps : 1;
    const nutzen = kraft * haus * vormarsch ** (general.tempo * (1 - x.dichte));
    if (nutzen > wert) [best, wert] = [w, nutzen];
  }
  return best;
}

/** So viele Abschnitte hat eine Großstadt */
export const abschnitte = (c: SpielConfig, einwohner: number): number => {
  const { einwohnerJeAbschnitt, abschnitte: a } = c.haeuserkampf;
  return Math.max(a[0] as number, Math.min(a[1] as number, Math.round(einwohner / einwohnerJeAbschnitt)));
};

export const ERFAHRUNG = ["Neulinge", "geübt", "erfahren", "Veteranen"] as const;
/** Stufe 0 bis 3 */
export const erfahrungsstufe = (c: SpielConfig, erf: number): number => c.erfahrung.stufen.filter((x) => erf >= x).length;
