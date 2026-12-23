/** Bots spielen nur mit dem, was ein Mensch auch sieht (viewFor), und nur über applyAction. */
import type { SpielConfig } from "../spiel.config.ts";
import type { Aktion } from "../src/shared/aktionen.ts";
import { type Ansicht, erstelleSim, pruefeBilanz, type Sim, Spielfehler, type Zustand } from "../src/sim/index.ts";
import { BRANCHEN } from "../src/sim/typen.ts";

export interface BotArt {
  name: string;
  /** Spielrunden pro echtem Tag */
  runden: number;
  /** spielt fast nur mit Automatik */
  passiv?: boolean;
  herkunft?: "erbe" | "oekonom";
}
export const NORMAL: BotArt = { name: "normal", runden: 12 };
export const EIFRIG: BotArt = { name: "eifrig", runden: 120 };
export const PASSIV: BotArt = { name: "passiv", runden: 1, passiv: true };

function zufallsquelle(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Lauf {
  z: Zustand;
  sim: Sim;
  bots: { id: string; art: BotArt }[];
  aktionen: number;
  fehler: Map<string, number>;
  bilanzfehler: string[];
  reihe: Punkt[];
}
export interface Punkt {
  tag: number;
  preise: number[];
  preisniveau: number;
  beschaeftigung: number;
  lohn: number;
  gini: number;
  groessterAnteil: number;
  pleiten: number;
  gruendungen: number;
  aufgaben: number;
  unbedient: number[];
  vermoegen: number[];
  firmen: number;
  marktanteilMax: number;
}
export const gini = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b);
  const summe = s.reduce((a, y) => a + y, 0);
  if (summe <= 0) return 0;
  return (2 * s.reduce((a, y, i) => a + (i + 1) * y, 0)) / (s.length * summe) - (s.length + 1) / s.length;
};

function spieleRunde(l: Lauf, id: string, art: BotArt, rnd: () => number) {
  const { z, sim } = l;
  const tu = (a: Aktion) => {
    l.aktionen++;
    try {
      sim.applyAction(z, id, a);
      return true;
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
      l.fehler.set(e.message, (l.fehler.get(e.message) ?? 0) + 1);
      return false;
    }
  };
  const v = sim.viewFor(z, id) as Ansicht;
  const f = v.firma;
  if (!f) {
    tu({ typ: "gruenden", name: `Bot ${id} ${Math.floor(rnd() * 1e6)}`, branche: BRANCHEN[Math.floor(rnd() * 4)] ?? "nahrung" });
    if (art.passiv) tu({ typ: "automatik", preis: true });
    return;
  }
  const luft = f.kasse - f.raten.loehne * 0.6;
  if (art.passiv) {
    const x = f.bauart[0];
    if (x && luft > x.kosten * 1.5 && f.bauten.length < 3)
      tu({ typ: "bauen", art: "maschine", anzahl: Math.min(20, Math.floor((luft * 0.5) / x.kosten)) || 1 });
    return;
  }
  // Preis: Aufschlag auf Grenzkosten, dazu Lagerstand
  const reichweite = f.raten.nachfrage > 0 ? f.lager / f.raten.nachfrage : 1;
  const e = v.regeln.branchen[f.branche].reaktion === "sehr stark" ? 7 : v.regeln.branchen[f.branche].reaktion === "stark" ? 5 : 3.5;
  let p = (f.grenzkosten * e) / (e - 1);
  p *= f.verlass < 0.9 ? 1 + 0.5 * (1 - f.verlass) : reichweite > 0.25 ? 0.95 : 1;
  const verpflichtet = f.lieferungen.reduce((a, x) => a + x.rest, 0) / Math.max(1, f.raten.kapazitaet);
  const neu = Math.max(1, Math.round(f.preis + Math.max(-0.12, Math.min(0.12, p / f.preis - 1)) * f.preis));
  if (Math.abs(neu / f.preis - 1) > 0.01) tu({ typ: "preis", preis: neu });

  for (const a of f.anfragen) {
    if (verpflichtet > 0.15) break;
    if (a.gebot > f.grenzkosten * 1.12 || (a.letztesAngebot && a.gebot > f.grenzkosten * 1.03)) tu({ typ: "anfrageAnnehmen", id: a.id });
    else if (a.gebot < f.grenzkosten * 0.7) tu({ typ: "anfrageAblehnen", id: a.id });
    else tu({ typ: "anfrageGegenangebot", id: a.id, preis: Math.round(Math.max(a.gebot * 1.12, f.grenzkosten * 1.05)) });
  }
  for (const a of v.ausschreibungen)
    if (
      verpflichtet < 0.15 &&
      a.branche === f.branche &&
      !a.gebot?.eigen &&
      a.naechstes > f.grenzkosten * 1.06 &&
      a.menge < f.raten.kapazitaet * 0.25
    )
      tu({ typ: "bieten", id: a.id, preis: Math.max(Math.round(f.grenzkosten * 1.06), Math.round(a.naechstes * 0.98)) });
  for (const a of v.angebote)
    if (!a.eigen && a.will.geld > 0 && a.will.geld < f.kasse * 0.1 && rnd() < 0.3) tu({ typ: "angebotAnnehmen", id: a.id });

  if (f.kredit.rahmen > 500_000 && luft < f.raten.loehne * 3 && f.raten.gewinn > f.kredit.tilgung * 1.5)
    tu({ typ: "kreditAufnehmen", betrag: f.kredit.rahmen });
  const m = f.bauart[0];
  const nutzen = f.maschinen < (f.personal + 4) * 10;
  if (m && nutzen && f.bauten.length < 3) {
    const n = Math.min(30, Math.floor((luft * 0.5) / m.kosten));
    if (n >= 1) tu({ typ: "bauen", art: "maschine", anzahl: n });
  }
  if (!f.forschung) {
    const x = f.forschungsangebot[rnd() < 0.5 ? 0 : 1];
    if (x && x.kosten < luft * 0.3 && x.kosten < f.raten.loehne) tu({ typ: "forschen", art: x.art });
  }
  if (f.marke < 1.5 && f.werbung.kampagnen < 1 && f.werbung.vorschlag < luft * 0.15)
    tu({ typ: "werben", betrag: Math.max(100, f.werbung.vorschlag) });
  // Handel: ab und zu Ware anbieten, wenn viel da ist
  if (rnd() < 0.05 && f.lager > f.raten.nachfrage * 0.3 && v.leute.length > 1) {
    const menge = Math.floor(f.lager * 0.1);
    if (menge > 0)
      tu({
        typ: "angebot",
        an: null,
        gibt: { geld: 0, gueter: { [f.branche]: menge }, anteil: null },
        will: { geld: Math.max(1, Math.round(menge * f.preis * 0.9)), gueter: {}, anteil: null },
        notiz: "",
        bezug: null,
      });
  }
  // Überschuss: privat entnehmen und wohnen
  if (f.kasse > f.raten.loehne * 6 + 2_000_000) tu({ typ: "entnehmen", betrag: Math.floor((f.kasse - f.raten.loehne * 5) * 0.5) });
  const w = v.ich.wohnungen[v.ich.wohnung + 1];
  if (w && v.ich.privat > w.preis * 2) tu({ typ: "wohnung", stufe: v.ich.wohnung + 1 });
}

export function spiele(
  config: SpielConfig,
  o: { bots: BotArt[]; tage: number; seed: number; jedenTickPruefen?: boolean; nachTick?: (l: Lauf) => void },
): Lauf {
  const sim = erstelleSim(config);
  const start = Date.UTC(2027, 0, 1);
  const z = sim.neueWelt({ seed: o.seed, jetzt: start, erwarteteSpieler: o.bots.length });
  const rnd = zufallsquelle(o.seed + 99);
  const l: Lauf = { z, sim, bots: [], aktionen: 0, fehler: new Map(), bilanzfehler: [], reihe: [] };
  o.bots.forEach((art, i) => {
    const id = sim.applySystem(z, { typ: "beitreten", name: `Bot ${i + 1}`, herkunft: art.herkunft ?? "oekonom" }) as string;
    l.bots.push({ id, art });
    sim.applyAction(z, id, { typ: "gruenden", name: `Betrieb ${i + 1}`, branche: BRANCHEN[i % 4] ?? "nahrung" });
    if (art.passiv) sim.applyAction(z, id, { typ: "automatik", preis: true });
  });
  const tickMs = config.zeit.tickMinuten * 60_000;
  const ticks = Math.round((o.tage * 86_400_000) / tickMs);
  const proTag = 86_400_000 / tickMs;
  for (let t = 1; t <= ticks; t++) {
    const online = new Set(l.bots.map((b) => b.id));
    sim.tick(z, tickMs, online);
    for (const b of l.bots) if (rnd() < b.art.runden / proTag) spieleRunde(l, b.id, b.art, rnd);
    if (o.jedenTickPruefen !== false && l.bilanzfehler.length < 5) {
      const f = pruefeBilanz(z);
      if (f.length) l.bilanzfehler.push(`Tick ${t}: ${f.join("; ")}`);
    }
    o.nachTick?.(l);
    if (t % proTag === 0) l.reihe.push(messpunkt(l, t / proTag));
  }
  return l;
}
export function messpunkt(l: Lauf, tag: number): Punkt {
  const { z } = l;
  const firmen = Object.values(z.firmen);
  const n = z.gruppen.reduce((a, g) => a + g.zahl, 0);
  const w = l.bots.map((b) => l.sim.viewFor(z, b.id)?.ich.vermoegen ?? 0);
  const summe = w.reduce((a, x) => a + x, 0);
  const niveau = l.sim.viewFor(z, l.bots[0]?.id ?? "")?.land.preisniveau ?? 0;
  return {
    tag,
    preise: BRANCHEN.map((b) => z.markt[b].preis / z.basis.preise[b]),
    preisniveau: niveau,
    beschaeftigung: firmen.reduce((a, f) => a + f.personal, 0) / n,
    lohn: z.lohnschnitt / z.basis.lohn,
    gini: gini(w),
    groessterAnteil: summe > 0 ? Math.max(...w) / summe : 0,
    pleiten: z.pleiten,
    gruendungen: z.gruendungen,
    aufgaben: z.aufgaben,
    unbedient: BRANCHEN.map((b) => z.markt[b].unbedient),
    vermoegen: w.map((x) => x / 100),
    firmen: firmen.length,
    marktanteilMax: Math.max(...firmen.filter((f) => f.besitzer).map((f) => f.erwartet / Math.max(1, z.markt[f.branche].nachfrage)), 0),
  };
}
