/**
 * Aussicht eines Angriffs: Wie wahrscheinlich fällt das Ziel binnen einiger Wochen? Oberfläche und KI rechnen mit derselben Funktion,
 * und nur mit dem, was die eigene Aufklärung kennt. Die Gewichte stammen aus simulierten Angriffen (scripts/aussicht.ts).
 */
import type { SpielConfig } from "../../spiel.config.ts";
import { KEIN_NACHBAR, type Karte } from "./karte.ts";

/** Eigene Brigade, soweit sie für die Rechnung zählt */
export interface Angreifer {
  ort: number;
  menschen: number;
  vorrat: number;
  orga: number;
  fahrzeuge: number;
  panzer: number;
}
export interface Frage {
  /** Eigene Zelle vor dem Angriff und danach alle Zellen bis zum Ziel */
  weg: readonly number[];
  truppe: readonly Angreifer[];
  /** Gemeldete feindliche Soldaten je Zelle */
  feind: ReadonlyMap<number, number>;
  /** Hält der Gegner diese Zelle? */
  feindlich: (zelle: number) => boolean;
  /** Vorbereitung beim Angriffsbeginn, 0 bis 1 */
  plan: number;
  /** Haltung 0 bis 2 und Angriffsart */
  haltung: number;
  art: number;
  /** Güte beider Heere, 0 bis 100 */
  guete: number;
  gueteFeind: number;
  km: (a: number, b: number) => number;
}
export interface Merkmale {
  wir: number;
  /** Gemeldet an der Einbruchstelle, am Weg und im weiten Umkreis */
  tor: number;
  weg: number;
  umkreis: number;
  zellen: number;
  gelaende: number;
  fluss: number;
  orga: number;
  vorrat: number;
  /** Teil des Wegs, zu dem es Meldungen gibt */
  bekannt: number;
}

const kraft = (t: Angreifer) => t.menschen * (0.5 + 0.5 * t.vorrat) * (1 + (t.panzer + t.fahrzeuge / 3) / 100);

export function merkmale(c: SpielConfig, k: Karte, f: Frage): Merkmale {
  const nb = k.nachbarn;
  const feind = f.weg.filter((i) => f.feindlich(i));
  const kern = new Set(feind);
  const rand = new Set<number>();
  for (const i of feind)
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m !== KEIN_NACHBAR && !kern.has(m) && f.feindlich(m)) rand.add(m);
    }
  const schwer = (i: number) => c.kampf.gelaende[k.gelaende[i] as number] as number;
  const am = feind[0] ?? (f.weg.at(-1) as number);
  let tor = (f.feind.get(am) ?? 0) * schwer(am);
  let weg = 0;
  let bekannt = 0;
  for (const i of kern) {
    weg += f.feind.get(i) ?? 0;
    if (f.feind.has(i)) bekannt++;
  }
  for (const i of rand) weg += 0.5 * (f.feind.get(i) ?? 0);
  for (let e = am * 6; e < am * 6 + 6; e++) {
    const m = nb[e] as number;
    if (m !== KEIN_NACHBAR && f.feindlich(m)) tor += 0.25 * (f.feind.get(m) ?? 0) * schwer(m);
  }
  let umkreis = 0;
  for (const [i, n] of f.feind) if (f.km(i, am) < c.armee.kmVonFrontAnker) umkreis += n;
  const alle = f.truppe.reduce((n, t) => n + t.menschen, 0) || 1;
  const vor = f.weg[Math.max(0, f.weg.indexOf(am) - 1)] as number;
  let fluss = 0;
  for (let e = 0; e < 6; e++) if (nb[vor * 6 + e] === am && (k.fluss[vor] as number) & (1 << e)) fluss = 1;
  return {
    wir: f.truppe.reduce((n, t) => n + kraft(t), 0) * (1 + (c.kampf.gueteAnteil * (f.guete - f.gueteFeind)) / 100),
    tor,
    weg,
    umkreis,
    zellen: feind.length,
    gelaende: feind.reduce((n, i) => n + schwer(i), 0) / Math.max(1, feind.length),
    fluss,
    orga: f.truppe.reduce((n, t) => n + t.orga * t.menschen, 0) / alle,
    vorrat: f.truppe.reduce((n, t) => n + t.vorrat * t.menschen, 0) / alle,
    bekannt: bekannt / Math.max(1, feind.length),
  };
}

export interface Aussicht {
  /** Wahrscheinlichkeit, dass das Ziel in `aussicht.tage` fällt */
  mitte: number;
  /** Ehrliche Spanne darum: je weniger die Aufklärung weiß, desto breiter */
  von: number;
  bis: number;
  m: Merkmale;
}
const sigma = (x: number) => 1 / (1 + Math.exp(-x));
const zwischen = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function rechne(c: SpielConfig, m: Merkmale, f: Pick<Frage, "plan" | "haltung" | "art">): Aussicht {
  const g = c.aussicht.gewichte;
  const w = Math.max(500, m.wir);
  const x =
    g.grund +
    g.tor * Math.log(w / (2000 + m.tor)) +
    g.weg * Math.log(w / (4000 + m.weg)) +
    g.umkreis * Math.log(w / (8000 + m.umkreis)) +
    g.zellen * Math.log(Math.max(1, m.zellen)) +
    g.gelaende * (m.gelaende - 1) +
    g.fluss * m.fluss +
    g.plan * f.plan +
    g.orga * (m.orga - 1) +
    g.vorrat * (m.vorrat - 1) +
    g.unbekannt * (1 - m.bekannt) +
    (f.haltung === 0 ? g.vorsichtig : f.haltung === 2 ? g.entschlossen : 0) +
    (f.art === 1 ? g.durchbruch : f.art === 2 ? g.breit : 0);
  const halb = c.aussicht.spanne + c.aussicht.spanneUnbekannt * (1 - m.bekannt);
  const r = (p: number) => Math.round(p * 20) / 20;
  return { mitte: sigma(x), von: zwischen(r(sigma(x - halb)), 0, 0.95), bis: zwischen(r(sigma(x + halb)), 0.05, 1), m };
}
export const aussicht = (c: SpielConfig, k: Karte, f: Frage): Aussicht => rechne(c, merkmale(c, k, f), f);
