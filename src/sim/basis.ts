import type { SpielConfig } from "../../spiel.config.ts";
import { BRANCHEN, type Branche, type Firma, type Grund, type JeBranche, Spielfehler, type Zustand } from "./typen.ts";

export type C = SpielConfig;

// ---------- Zufall ----------

/** Mulberry32. Der Zustand liegt in der Welt, deshalb ist jeder Lauf wiederholbar. */
function ziehe(rng: number): number {
  let t = rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function zufall(z: Zustand): number {
  z.rng = (z.rng + 0x6d2b79f5) >>> 0;
  return ziehe(z.rng);
}
export const zwischen = (z: Zustand, a: number, b: number) => a + (b - a) * zufall(z);
export const wahl = <T>(z: Zustand, l: readonly T[]): T => l[Math.floor(zufall(z) * l.length)] as T;
/**
 * Rundet erwartungstreu auf eine ganze Zahl. Eigener Zufallsstrom, damit Rundungen
 * den Ausgang von Verhandlungen und Ereignissen nicht verschieben.
 */
export function runde(z: Zustand, x: number): number {
  z.rngRundung = (z.rngRundung + 0x6d2b79f5) >>> 0;
  return Math.floor(x + ziehe(z.rngRundung));
}
export function normal(z: Zustand): number {
  return Math.sqrt(-2 * Math.log(1 - zufall(z))) * Math.cos(2 * Math.PI * zufall(z));
}
export const neueId = (z: Zustand, praefix: string) => `${praefix}${++z.zaehler}`;
export const grenze = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

// ---------- Konten ----------

export const ZB = "zentralbank";
export const FB = "foerderbank";
export const STAAT = "staat";
export const TREUHAND = "treuhand";
export const VERRECHNUNG = "verrechnung";
export const gruppenkonto = (i: number) => `h${i}`;
export const firmenkonto = (id: string) => `f:${id}`;
export const privatkonto = (id: string) => `s:${id}`;
const EMITTENTEN = new Set([ZB, FB]);

export const saldo = (z: Zustand, k: string) => z.konten[k] ?? 0;

/**
 * Einzige Stelle, an der Geld bewegt wird. Bucht höchstens, was da ist, und gibt den gebuchten
 * Betrag zurück. Nur Zentralbank und Förderbank dürfen ins Minus.
 */
export function buche(z: Zustand, von: string, an: string, betrag: number, grund: Grund): number {
  let x = Math.floor(betrag);
  if (!Number.isFinite(x)) throw new Error(`Ungültiger Betrag ${betrag} von ${von} an ${an}`);
  if (!EMITTENTEN.has(von)) x = Math.min(x, saldo(z, von));
  if (x <= 0 || von === an) return 0;
  z.konten[von] = saldo(z, von) - x;
  z.konten[an] = saldo(z, an) + x;
  if (von.startsWith("f:")) stroeme(z.firmen[von.slice(2)], grund, -x);
  if (an.startsWith("f:")) stroeme(z.firmen[an.slice(2)], grund, x);
  if (an.length === 2 && an[0] === "h") (z.gruppen[Number(an[1])] as { zufluss: number }).zufluss += x;
  return x;
}
function stroeme(f: Firma | undefined, grund: Grund, x: number) {
  if (f) f.strom[grund] = (f.strom[grund] ?? 0) + x;
}
/** Bucht alles oder nichts. */
export function bucheGanz(z: Zustand, von: string, an: string, betrag: number, grund: Grund) {
  if (!EMITTENTEN.has(von) && saldo(z, von) < betrag) throw new Spielfehler("Dafür reicht das Geld nicht.");
  buche(z, von, an, betrag, grund);
}
/** Verteilt einen Betrag nach Gewichten, ohne einen Groschen zu verlieren. */
export function verteile(z: Zustand, von: string, ziele: [string, number][], betrag: number, grund: Grund): number {
  const summe = ziele.reduce((a, t) => a + t[1], 0);
  if (summe <= 0) return 0;
  const ganz = Math.min(Math.floor(betrag), EMITTENTEN.has(von) ? Number.POSITIVE_INFINITY : saldo(z, von));
  let rest = ganz;
  let gewicht = summe;
  for (const [an, g] of ziele) {
    if (rest <= 0) break;
    const x = gewicht <= g ? rest : Math.floor((rest * g) / gewicht);
    rest -= buche(z, von, an, x, grund);
    gewicht -= g;
  }
  return ganz - rest;
}

/** Fehlerliste der Geldprüfung. Leer heißt: alles geht exakt auf. */
export function pruefeBilanz(z: Zustand): string[] {
  const f: string[] = [];
  let summe = 0;
  for (const [k, x] of Object.entries(z.konten)) {
    if (!Number.isSafeInteger(x)) f.push(`Konto ${k} ist keine ganze Zahl: ${x}`);
    if (x < 0 && !EMITTENTEN.has(k)) f.push(`Konto ${k} ist negativ: ${x}`);
    summe += x;
  }
  if (summe !== 0) f.push(`Summe aller Konten ist ${summe} statt 0`);
  if (saldo(z, VERRECHNUNG) !== 0) f.push("Verrechnungskonto ist nicht leer");
  const kredite = Object.values(z.firmen).reduce((a, x) => a + x.kredit.rest, 0);
  if (-saldo(z, FB) !== kredite + z.abgeschrieben) f.push("Förderbank passt nicht zu den offenen Krediten");
  const treuhand = Object.values(z.angebote).reduce((a, x) => a + x.gibt.geld, 0);
  if (saldo(z, TREUHAND) !== treuhand) f.push("Treuhand passt nicht zu den offenen Angeboten");
  return f;
}
export const geldmenge = (z: Zustand) => -(saldo(z, ZB) + saldo(z, FB));

// ---------- Zeit ----------

export const MINUTE = 60_000;
export const STUNDE = 60 * MINUTE;
export const TAG = 24 * STUNDE;
export const monateProMs = (z: Zustand, c: C) => (z.tempo ?? c.zeit.spielmonateProTag) / TAG;
export const tickMs = (c: C) => c.zeit.tickMinuten * MINUTE;

// ---------- Abgeleitete Größen ----------

export const jeBranche = <T>(f: (b: Branche) => T): JeBranche<T> =>
  Object.fromEntries(BRANCHEN.map((b) => [b, f(b)])) as JeBranche<T>;
export const alleFirmen = (z: Zustand): Firma[] => Object.values(z.firmen);
export const firmenIn = (z: Zustand, b: Branche) => alleFirmen(z).filter((f) => f.branche === b);
export const beschaeftigteGesamt = (z: Zustand) => alleFirmen(z).reduce((a, f) => a + f.personal, 0);
export const bevoelkerung = (z: Zustand) => z.gruppen.reduce((a, g) => a + g.zahl, 0);
export const arbeitslosenquote = (z: Zustand) => {
  const n = bevoelkerung(z);
  return n > 0 ? Math.max(0, 1 - beschaeftigteGesamt(z) / n) : 0;
};
/** Verbraucherpreise gegenüber dem Start der Welt. */
export function preisniveau(z: Zustand, c: C): number {
  let s = 0;
  let g = 0;
  for (const b of BRANCHEN) {
    s += c.branchen[b].ausgabenanteil * (z.markt[b].preis / z.basis.preise[b]);
    g += c.branchen[b].ausgabenanteil;
  }
  return s / g;
}
/** Rechnet einen Betrag aus der Konfiguration (Taler) in heutige Groschen um. */
export const heute = (z: Zustand, c: C, taler: number) => Math.round(taler * 100 * preisniveau(z, c));

/** Arbeitskraft. Wer eine eigene Firma führt, packt selbst mit an. */
export const arbeit = (f: Firma) => f.personal + (f.besitzer ? 1 : 0);
export function kapazitaet(z: Zustand, f: Firma, l = arbeit(f)): number {
  const { alpha, ausstoss } = z.basis;
  return ausstoss[f.branche] * f.verfahren * Math.max(f.maschinen, 0.5) ** alpha * l ** (1 - alpha);
}
/** Arbeitskraft, die für eine Monatsmenge nötig ist. */
export function noetigeArbeit(z: Zustand, f: Firma, menge: number): number {
  const { alpha, ausstoss } = z.basis;
  return (
    (Math.max(menge, 0) / (ausstoss[f.branche] * f.verfahren * Math.max(f.maschinen, 0.5) ** alpha)) ** (1 / (1 - alpha))
  );
}
export function grenzkosten(z: Zustand, c: C, f: Firma, menge: number): number {
  const q = Math.max(menge, 1e-6);
  const l = Math.max(noetigeArbeit(z, f, q), 1e-6);
  return (f.lohn * l) / ((1 - z.basis.alpha) * q) + c.branchen[f.branche].energieProStueck * z.markt.energie.preis;
}
export function lagerplatz(z: Zustand, c: C, f: Firma): number {
  const einheiten = f.maschinen + f.lagerhallen * c.bauen.lagerWirktWieMaschinen;
  const jeMaschine = (z.basis.ausstoss[f.branche] * z.basis.ausstattung ** z.basis.alpha) / z.basis.ausstattung;
  return c.produktion.lagerMonate * jeMaschine * einheiten;
}
/** Geld für die nächsten zwei Monatslöhne. */
export const reserveLohn = (f: Firma) => f.personal * f.lohn * 2;
export const maschinenpreis = (z: Zustand, c: C) => c.bauen.maschineTechnik * z.markt.technik.preis;

export function eigenkapital(z: Zustand, c: C, f: Firma, tiefe = 3): number {
  let w = saldo(z, firmenkonto(f.id)) - f.kredit.rest;
  w += f.maschinen * maschinenpreis(z, c) * 0.7;
  w += f.lager * Math.min(f.preis, z.markt[f.branche].preis) * 0.6;
  for (const b of BRANCHEN) w += f.vorrat[b] * z.markt[b].preis * 0.6;
  if (tiefe > 0)
    for (const a of alleFirmen(z)) {
      const bp = a.anteile[f.id];
      if (bp) w += (Math.max(0, eigenkapital(z, c, a, tiefe - 1)) * bp) / 10000;
    }
  return w;
}
export const fremdanteil = (f: Firma) => Object.values(f.anteile).reduce((a, x) => a + x, 0);
export function vermoegen(z: Zustand, c: C, spielerId: string): number {
  const s = z.spieler[spielerId];
  if (!s) return 0;
  const f = s.firma ? z.firmen[s.firma] : undefined;
  const firma = f ? (Math.max(0, eigenkapital(z, c, f)) * (10000 - fremdanteil(f))) / 10000 : 0;
  const wohnen = heute(z, c, c.wohnen[s.wohnung]?.preisTaler ?? 0) * 0.8;
  return Math.round(saldo(z, privatkonto(s.id)) + firma + wohnen);
}

// ---------- Meldungen ----------

export function nachricht(z: Zustand, art: string, text: string) {
  z.nachrichten.push({ id: ++z.zaehler, zeit: z.jetzt, art, text });
  if (z.nachrichten.length > 80) z.nachrichten.splice(0, z.nachrichten.length - 80);
}
export function melde(z: Zustand, spielerId: string | null, art: string, text: string) {
  const s = spielerId ? z.spieler[spielerId] : undefined;
  if (!s) return;
  s.meldungen.push({ id: ++z.zaehler, zeit: z.jetzt, art, text });
  if (s.meldungen.length > 40) s.meldungen.splice(0, s.meldungen.length - 40);
}
export function aendereRuf(z: Zustand, spielerId: string | null, um: number) {
  const s = spielerId ? z.spieler[spielerId] : undefined;
  if (s) s.ruf = grenze(s.ruf + um, 0, 100);
}
const zahlFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const preisFormat = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const alsZahl = (x: number) => zahlFormat.format(x);
export const alsGeld = (groschen: number, c: C) =>
  `${Math.abs(groschen) >= 100_000 ? zahlFormat.format(groschen / 100) : preisFormat.format(groschen / 100)} ${c.land.waehrungKurz}`;
export const alsMenge = (menge: number, b: Branche, c: C) =>
  `${alsZahl(menge)} ${Math.round(menge) === 1 ? c.branchen[b].einheit : c.branchen[b].mehrzahl}`;
export const leererZaehler = () => ({
  eingestellt: 0,
  gekuendigt: 0,
  entlassen: 0,
  produziert: 0,
  verkauft: 0,
  verdorben: 0,
  nichtBedient: 0,
});
