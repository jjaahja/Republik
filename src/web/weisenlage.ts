/** Was die Angriffsweisen in einem laufenden Gefecht bringen würden, nur aus der eigenen Ansicht gerechnet. */
import { spiel } from "../../spiel.config.ts";
import {
  ANGRIFFSWEISEN,
  BREITE_FRONT,
  FEUERWALZE,
  type Lagebild,
  offenheit,
  ohneVorgabe,
  PANZERKEIL,
  STOSSTRUPPS,
  type Wirkung,
  wirkung,
} from "../shared/angriffsweise.ts";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht, Kampf } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";

const STADT = 4;
export const WEISEN = [BREITE_FRONT, STOSSTRUPPS, FEUERWALZE, PANZERKEIL] as const;
export interface Weisenwahl {
  weise: number;
  name: string;
  /** Kampfkraft gegenüber der breiten Front in Prozent, gerundet auf 5 */
  prozent: number;
  gut: string[];
  schlecht: string[];
  /** Was sie unabhängig von der Lage ändert */
  dazu: string[];
}
export interface Weisenlage {
  /** Eigene Armeen, die hier angreifen */
  armeen: number[];
  /** Vorgabe nur für dieses Gefecht oder die der Armee. -1, wenn sie sich unterscheiden, 0 = der General wählt */
  vorgabe: number;
  wahl: Weisenwahl[];
  /** Was wir nicht wissen und das Ergebnis drehen könnte */
  unbekannt: string[];
}
const w = (g: Kampf, f: number) => g[f] as number;
const anteil = (x: number) => Math.min(1, Math.max(0, x));

/** null, wenn wir dort nicht mit eigenen Armeen angreifen */
export function weisenlage(k: Karte, a: Pick<Ansicht, "gefechte" | "truppen" | "armeen">, zelle: number): Weisenlage | null {
  const g = a.gefechte[zelle];
  const c = spiel;
  if (!c.angriffsweise.wirken || !g || w(g, G.angriff) !== 1) return null;
  const da = Object.values(a.truppen).filter((t) => t[T.naechste] === zelle && t[T.lage] === 0 && a.armeen[t[T.armee] as number]);
  const armeen = [...new Set(da.map((t) => t[T.armee] as number))].sort((x, y) => x - y);
  if (!armeen.length) return null;
  const vorgaben = armeen.map((n) => (a.armeen[n]?.weiseBei[zelle] ?? a.armeen[n]?.weise) || ohneVorgabe(c));
  // Dieselbe Rechnung wie im Gefecht, nur mit gerundeten Zahlen und ohne das, was wir nicht wissen
  let [menschen, hart, granaten, brauch] = [0, 0, 0, 0];
  for (const t of da) {
    const n = t[T.menschen] as number;
    const f = (t[T.fahrzeuge] as number) + (t[T.panzer] as number);
    menschen += n;
    hart += (f / (f + n / 25 + 1)) * n;
    granaten += t[T.granaten] as number;
    brauch += (t[T.geschuetze] as number) * c.kampf.granatenKampf * c.angriffsweise.feuerwalze.granaten * 24;
  }
  const gelaende = k.gelaende[zelle] as number;
  const bild: Lagebild = {
    offen: offenheit(c, gelaende),
    grab: w(g, G.deckung) / 100,
    dichte: w(g, G.dichte) / 100,
    ausweicht: Math.max(0, w(g, G.ausweicht)) / 100,
    drohnen: Math.max(0, w(g, G.drohnen)),
    panzer: anteil(hart / Math.max(1, menschen) / c.angriffsweise.panzerVoll),
    granaten: brauch ? anteil(granaten / brauch) : 0,
  };
  const wahl = WEISEN.map((weise) => {
    const x = wirkung(c, weise, bild);
    const haus = weise === STOSSTRUPPS && gelaende === STADT && c.haeuserkampf.wirken ? c.haeuserkampf.stosstrupps : 0;
    const spuerbar = x.gruende.filter(([, y]) => Math.abs(y) >= 0.03);
    return {
      weise,
      name: ANGRIFFSWEISEN[weise] as string,
      prozent: Math.round((x.kraft * (1 + haus) - 1) * 20) * 5,
      gut: [...spuerbar.filter(([, y]) => y > 0).map(([n]) => n), ...(haus ? ["Häuserkampf"] : [])],
      schlecht: spuerbar.filter(([, y]) => y < 0).map(([n]) => n),
      dazu: nebenbei(x),
    };
  });
  const unbekannt = [
    ...(w(g, G.ausweicht) < 0 ? ["ob der Gegner ausweicht"] : []),
    ...(w(g, G.drohnen) < 0 ? ["ob er Frontdrohnen hat"] : []),
  ];
  return { armeen, vorgabe: vorgaben.every((x) => x === vorgaben[0]) ? (vorgaben[0] as number) : -1, wahl, unbekannt };
}

/** Nebenwirkungen einer Angriffsweise in Worten */
export function nebenbei(x: Wirkung): string[] {
  const l: string[] = [];
  const pro = (v: number) => `${Math.round(Math.abs(v - 1) * 100)} %`;
  if (x.verlust !== 1) l.push(`${pro(x.verlust)} ${x.verlust < 1 ? "weniger" : "mehr"} eigene Verluste`);
  if (x.takt !== 1) l.push(x.takt < 1 ? "das Gefecht dauert länger" : "das Gefecht entscheidet sich schneller");
  if (x.vormarsch !== 1) l.push(x.vormarsch < 1 ? "stößt langsam nach" : "stößt schnell nach");
  if (x.granaten !== 1) l.push(`${x.granaten.toLocaleString("de-DE")}-mal so viele Granaten`);
  if (x.plan < 1) l.push("kündigt sich an, die Vorbereitung zählt weniger");
  if (x.fahrzeuge > 1) l.push("verliert mehr Fahrzeuge an Drohnen");
  return l;
}
export const mitVorzeichen = (p: number) => (p > 0 ? `+${p} %` : p < 0 ? `−${-p} %` : "±0 %");
