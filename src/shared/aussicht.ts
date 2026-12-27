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
  /** Zellen der Angriffslinie dieser Armee, leer oder weg bei einem einzelnen Ziel */
  linie?: readonly number[];
  /** Der Weg führt an einem Ort vorbei, der umgangen wird */
  umgeht?: boolean;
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
  /** Eigene Soldaten ohne jede Gewichtung */
  mann: number;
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
  /** Zellen der Angriffslinie, 0 bei einem einzelnen Ziel, und die Gegner, die dort gemeldet sind */
  linie: number;
  streifen: number;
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
    mann: alle,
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
    linie: f.linie?.length ?? 0,
    streifen: f.linie?.reduce((n, i) => n + (f.feind.get(i) ?? 0), 0) ?? 0,
  };
}

export interface Aussicht {
  /** Gilt für eine gezeichnete Linie, nicht für einen einzelnen Ort */
  linie: boolean;
  /** Wahrscheinlichkeit, dass das Ziel in `aussicht.tage` fällt */
  mitte: number;
  /** Ehrliche Spanne darum: je weniger die Aufklärung weiß, desto breiter */
  von: number;
  bis: number;
  /** Tage bis zum Ziel, wenn es gelingt. In der Hälfte der Fälle liegt der wahre Wert dazwischen. */
  tage: [number, number];
  /** Eigene Verluste in Soldaten bis zum Ziel oder nach `aussicht.tage`, ebenso für die Hälfte der Fälle */
  verluste: [number, number];
  /** Was am stärksten dafür (true) oder dagegen (false) spricht */
  gruende: [string, boolean][];
}
const sigma = (x: number) => 1 / (1 + Math.exp(-x));
const zwischen = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function rechne(c: SpielConfig, m: Merkmale, f: Pick<Frage, "plan" | "haltung" | "art" | "umgeht">): Aussicht {
  const g = c.aussicht.gewichte;
  const li = c.aussicht.linie as [number, number, number, number, number, number];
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
    (f.art === 1 ? g.durchbruch : f.art === 2 ? g.breit : 0) +
    (f.umgeht ? g.umgeht : 0) +
    (m.linie > 1
      ? li[0] + li[1] * Math.log(m.linie) + li[2] * Math.log(w / (4000 + m.streifen)) + li[3] * Math.log(Math.max(1, m.zellen))
      : 0);
  const halb = c.aussicht.spanne + c.aussicht.spanneUnbekannt * (1 - m.bekannt);
  const r = (p: number) => Math.round(p * 20) / 20;
  type Fuenf = [number, number, number, number, number];
  const d = c.aussicht.dauer as Fuenf;
  const v = c.aussicht.verluste as Fuenf;
  const lang = Math.log(Math.max(1, m.zellen));
  const anteil = (m.linie > 1 ? li[5] : 1) * Math.exp(v[0] + v[1] * lang + v[2] * Math.log(w / (8000 + m.umkreis)) + v[3] * (m.vorrat - 1));
  const dauer = (m.linie > 1 ? li[4] : 1) * Math.exp(d[0] + d[1] * lang + d[2] * Math.log(w / (2000 + m.tor)) + d[3] * (m.vorrat - 1));
  const grob = (n: number) => {
    const s = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(1, n))));
    return Math.round((n / s) * 2) * (s / 2);
  };
  return {
    linie: m.linie > 1,
    mitte: sigma(x),
    von: zwischen(r(sigma(x - halb)), 0, 0.95),
    bis: zwischen(r(sigma(x + halb)), 0.05, 1),
    tage: [zwischen(Math.round(dauer / d[4]), 1, c.aussicht.tage), zwischen(Math.round(dauer * d[4]), 2, c.aussicht.tage)],
    verluste: [grob((m.mann * anteil) / v[4]), grob(m.mann * Math.min(0.9, anteil * v[4]))],
    gruende: gruende(m, f.plan),
  };
}
const mal = (x: number) => x.toFixed(1).replace(".", ",");
function gruende(m: Merkmale, plan: number): [string, boolean][] {
  const l: [string, boolean][] = [];
  const q = m.wir / Math.max(1, m.tor);
  if (!m.tor) l.push(["An der Einbruchstelle ist niemand gesichtet", true]);
  else if (q >= 1) l.push([`Vorne ${q >= 1.5 ? "etwa" : "nur"} ${mal(q)}-fache Übermacht`, q >= 1.5]);
  else l.push([`Vorne nur ${mal(q)}-mal so stark wie der Gegner`, false]);
  if (m.linie >= 8) l.push([`Breite Linie, ${m.linie} Zellen für eine Armee`, false]);
  if (m.umkreis > m.wir * 1.5) l.push(["Im weiten Umkreis stehen viele Gegner, die eingreifen können", false]);
  if (m.zellen >= 4) l.push([`Weiter Weg durch Feindesland, ${m.zellen} Zellen`, false]);
  else if (m.zellen <= 1) l.push(["Das Ziel liegt direkt vor der Front", true]);
  if (m.fluss) l.push(["Der erste Schritt führt über einen großen Fluss", false]);
  if (m.gelaende >= 1.25) l.push(["Das Gelände hilft dem Verteidiger", false]);
  if (m.vorrat < 0.6) l.push(["Der eigene Vorrat ist knapp", false]);
  if (m.orga < 0.7) l.push(["Die Truppe ist erschöpft", false]);
  if (plan < 0.5) l.push(["Noch kaum vorbereitet", false]);
  if (m.bekannt < 0.5) l.push(["Über den Weg ist wenig bekannt, die Schätzung ist unsicher", false]);
  return l.slice(0, 5);
}
export const aussicht = (c: SpielConfig, k: Karte, f: Frage): Aussicht => rechne(c, merkmale(c, k, f), f);

/** Was über einen Angriff von Hand auf die Zelle nebenan bekannt ist */
export interface Handmerkmale extends Merkmale {
  /** Stunden, bis die Letzten vor dem Ziel stehen */
  anmarsch: number;
}
export interface Handaussicht {
  /** Wahrscheinlichkeit, dass die Zelle binnen `aussicht.hand.tage` fällt */
  mitte: number;
  von: number;
  bis: number;
}
/** Aussicht einzelner Brigaden auf eine Zelle vor ihnen. Eigene Gewichte, geeicht mit scripts/truppen.ts */
export function handaussicht(c: SpielConfig, m: Handmerkmale): Handaussicht {
  const g = c.aussicht.hand;
  const w = Math.log(Math.max(500, m.wir));
  const x =
    g.grund +
    g.tor * (w - Math.log(2000 + m.tor)) +
    g.umkreis * (w - Math.log(8000 + m.umkreis)) +
    g.gelaende * (m.gelaende - 1) +
    g.fluss * m.fluss +
    g.vorrat * (m.vorrat - 1) +
    g.unbekannt * (1 - m.bekannt) +
    g.anmarsch * Math.min(g.tage, m.anmarsch / 24);
  const halb = c.aussicht.spanne + c.aussicht.spanneUnbekannt * (1 - m.bekannt);
  const r = (p: number) => Math.round(p * 20) / 20;
  return { mitte: sigma(x), von: zwischen(r(sigma(x - halb)), 0, 0.95), bis: zwischen(r(sigma(x + halb)), 0.05, 1) };
}
