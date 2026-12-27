/** Verkehr über See: Engstellen, sichere Wege, Handel, Truppentransporte. */
import { KEINE_SEE } from "../shared/karte.ts";
import { grenze, r4 } from "./basis.ts";
import { type Lage, OFFEN } from "./lage.ts";
import type { Wegfeld } from "./seenetz.ts";
import { AUF_SEE, type Brigade, Z_HAFEN } from "./zustand.ts";

/** Welche Engstellen sind für diesen Staat zu? */
export function gesperrteEngen(l: Lage, s: number, kriegsschiff: boolean): Uint8Array {
  const { k, see } = l.r;
  const zu = new Uint8Array(k.engen.length);
  if (!l.imKrieg[s]) return zu;
  k.engen.forEach((e, i) => {
    const herren = e.ufer.map((u) => l.z.besitz[u] as number);
    const sperrt = (h: number) => l.verfeindet(s, h) && l.staat(h).sperren;
    // Durch einen Kanal kommt niemand gegen den Willen des Besitzers. Eine Meerenge muss der Feind auf beiden Seiten halten.
    if (e.kanal ? herren.some(sperrt) : herren.every(sperrt)) zu[i] = 1;
    else if (kriegsschiff && see.vertrag[i] && herren.every((h) => h !== s && !l.imKrieg[h])) zu[i] = 1;
  });
  return zu;
}
/** Anteil des Verkehrs eines Staats, der in einer Zone verloren geht oder umkehrt */
export function verlustIn(l: Lage, s: number, zone: number): number {
  const gefahr = (l.z.gefahr[zone] ?? 0) / 100;
  return 1 - (1 - l.sperre(s, zone)) * (1 - gefahr * l.r.c.see.gefahrVerlust);
}
/** Je mehr Gefahr, desto länger darf der Umweg sein */
function scheu(l: Lage, s: number, zone: number): number {
  return Math.max(l.sperre(s, zone), (l.z.gefahr[zone] ?? 0) / 100);
}
/**
 * Wegfelder gelten, bis der Seekrieg die Lage neu bewertet oder eine Engstelle öffnet oder schließt.
 * `seekrieg` legt dafür jedes Mal ein neues `z.see` an, daran hängt dieser Speicher. Er ändert nie ein Ergebnis.
 */
const felder = new WeakMap<object, Map<string, unknown>>();
export function gemerkt<T>(l: Lage, key: string, rechne: () => T): T {
  let m = felder.get(l.z.see);
  if (!m) felder.set(l.z.see, (m = new Map()));
  let f = m.get(key) as T | undefined;
  if (f === undefined) m.set(key, (f = rechne()));
  return f;
}
const wer = (l: Lage, s: number) => (l.aufSeeBetroffen(s) ? s : "");
/** Wegfeld für Handels- und Transportschiffe eines Staats */
function handelsfeld(l: Lage, s: number, quellen: readonly number[]): Wegfeld {
  const { see, c } = l.r;
  const zu = gesperrteEngen(l, s, false);
  return gemerkt(l, `h${wer(l, s)}:${zu.join("")}:${quellen.join()}`, () => {
    const angst = Float64Array.from({ length: see.n }, (_, z) => scheu(l, s, z) * c.see.meiden);
    return see.feld(
      quellen.map((z) => [z, 400 * (angst[z] as number)]),
      (km, von, nach, e) => (e >= 0 && zu[e] ? Infinity : km * (1 + ((angst[von] as number) + (angst[nach] as number)) / 2)),
    );
  });
}
const ueberlebt = (l: Lage, s: number, weg: readonly number[]) => weg.reduce((x, z) => x * (1 - verlustIn(l, s, z)), 1);

/** Anteil der Schiffe, der aus der weiten Welt bis in jede Seezone durchkommt */
export function seeanteil(l: Lage, s: number, zone: number): number {
  return zone === KEINE_SEE ? 0 : (seeanteile(l, s)[zone] as number);
}
/** Dasselbe für alle Seezonen auf einmal */
export function seeanteile(l: Lage, s: number): Float64Array {
  const { see } = l.r;
  return gemerkt(l, `a${wer(l, s)}:${gesperrteEngen(l, s, false).join("")}`, () => {
    const feld = handelsfeld(
      l,
      s,
      see.raeume.map((x) => x.zone),
    );
    const heil = Float64Array.from({ length: see.n }, (_, z) => 1 - verlustIn(l, s, z));
    return Float64Array.from({ length: see.n }, (_, z) => {
      if (feld.kosten[z] === Infinity) return 0;
      let x = 1;
      for (let i = z; i >= 0; i = feld.vor[i] as number) x *= heil[i] as number;
      return x;
    });
  });
}

export interface Route {
  weg: number[];
  km: number;
  /** Anteil, der durchkommt */
  sicher: number;
}
/** Seeweg für Truppen zwischen zwei Küstenzellen */
export function seeroute(l: Lage, s: number, von: number, nach: number): Route | null {
  const { k, see } = l.r;
  const a = k.seezone[von] as number;
  const b = k.seezone[nach] as number;
  if (a === KEINE_SEE || b === KEINE_SEE) return null;
  const weg = see.spur(handelsfeld(l, s, [b]), a);
  if (!weg.length) return null;
  let km = weg.length === 1 ? l.r.netz.km(von, nach) * 1.3 : 0;
  for (let i = 1; i < weg.length; i++) km += see.km(weg[i - 1] as number, weg[i] as number);
  return { weg, km, sicher: ueberlebt(l, s, weg) };
}
/** Brigade geht an Bord. Unterwegs nennt `weg` die Seezonen, `fort` die Stunden bis zur nächsten. */
export function schiffeEin(l: Lage, b: Brigade, r: Route, ziel: number, befehl: number) {
  const { c, see } = l.r;
  if (b.lage !== AUF_SEE) l.nimm(l.z.brigaden.indexOf(b));
  b.lage = AUF_SEE;
  b.ort = ziel;
  b.weg = [...r.weg];
  const erste = r.weg.length > 1 ? see.km(r.weg[0] as number, r.weg[1] as number) : r.km;
  b.fort = Math.ceil(c.bewegung.seeLadenStunden + erste / c.see.kmJeStunde);
  b.posten = -1;
  b.grab = 0;
  b.befehl = befehl;
}
/** Truppe auf See: nächste Seezone. Wahr, wenn sie am Ziel ist. */
export function fahreWeiter(l: Lage, b: Brigade): boolean {
  if (b.weg.length < 2) return true;
  const { c, see } = l.r;
  b.weg.shift();
  b.fort = b.weg.length > 1 ? Math.ceil(see.km(b.weg[0] as number, b.weg[1] as number) / c.see.kmJeStunde) : c.see.landungStunden;
  return false;
}
/** Das Ziel ist verloren: zurück in den nächsten offenen Hafen. Falsch, wenn es keinen gibt. */
export function kehreUm(l: Lage, b: Brigade): boolean {
  const { k, see, c } = l.r;
  const hier = b.weg[0] ?? (k.seezone[b.ort] as number);
  if (hier === KEINE_SEE || hier === undefined) return false;
  const feld = handelsfeld(l, b.staat, [hier]);
  let best = -1;
  let min = Infinity;
  for (const h of see.haefen) {
    const x = feld.kosten[k.seezone[h] as number] as number;
    if (x < min && l.darf(b.staat, h) === OFFEN) {
      min = x;
      best = h;
    }
  }
  if (best < 0) return false;
  b.ort = best;
  b.weg = see.spur(feld, k.seezone[best] as number).reverse();
  b.fort = b.weg.length > 1 ? Math.ceil(see.km(b.weg[0] as number, b.weg[1] as number) / c.see.kmJeStunde) : 24;
  b.befehl = 0;
  return true;
}

/** Ein Handelsweg: Seezonen vom eigenen Hafen zum Handelsraum, Gewicht und was davon ankommt */
export interface Handelsweg {
  weg: number[];
  gewicht: number;
  an: number;
}
const grundwege = new WeakMap<object, Map<number, { km: number; weg: number[] }[]>>();
/** Kürzeste Wege in Friedenszeiten vom Land dieses Staats zu allen Handelsräumen */
function ueblich(l: Lage, s: number): { km: number; weg: number[] }[] {
  const { see, k } = l.r;
  let m = grundwege.get(see);
  if (!m) grundwege.set(see, (m = new Map()));
  let x = m.get(s);
  if (!x) {
    const zonen = [...new Set(see.haefen.filter((h) => k.kontrolle[h] === s).map((h) => k.seezone[h] as number))];
    x = see.raeume.map((r) => {
      let best = -1;
      for (const z of zonen) if (best < 0 || (r.feld.kosten[z] as number) < (r.feld.kosten[best] as number)) best = z;
      return best < 0 ? { km: Infinity, weg: [] } : { km: r.feld.kosten[best] as number, weg: see.spur(r.feld, best) };
    });
    m.set(s, x);
  }
  return x;
}
/** Wie viel Umschlag ist den Häfen noch möglich, 1 = alles? */
function hafenkraft(l: Lage, s: number): number {
  const { see, k } = l.r;
  let alle = 0;
  let da = 0;
  for (const h of see.haefen) {
    if (k.kontrolle[h] !== s) continue;
    const w = 1 + Math.sqrt((k.bev[h] as number) / 1e5);
    alle += w;
    if (l.z.besitz[h] === s) da += w * (1 - (l.z.schaeden[h]?.[Z_HAFEN] ?? 0) / 100);
  }
  return alle ? Math.min(1, (da / alle) * l.r.c.see.hafenReserve) : 0;
}
/** Heutige Handelswege eines Staats, dazu der Anteil des üblichen Seehandels, der noch ankommt */
export function handel(l: Lage, s: number): { anteil: number; wege: Handelsweg[] } {
  const { see, k, c } = l.r;
  const normal = ueblich(l, s);
  const zonen = [...new Set(see.haefen.filter((h) => l.z.besitz[h] === s).map((h) => k.seezone[h] as number))];
  const wege: Handelsweg[] = [];
  let alle = 0;
  let an = 0;
  const feld = zonen.length ? handelsfeld(l, s, zonen) : null;
  see.raeume.forEach((r, i) => {
    const km = normal[i]?.km ?? Infinity;
    if (km === Infinity) return;
    const gewicht = r.gewicht * Math.exp(-km / c.see.handelKm);
    alle += gewicht;
    const weg = feld ? see.spur(feld, r.zone).reverse() : [];
    if (!weg.length) return;
    let jetzt = 0;
    for (let j = 1; j < weg.length; j++) jetzt += see.km(weg[j - 1] as number, weg[j] as number);
    const x = ueberlebt(l, s, weg) * Math.min(1, (km + c.see.hafenKm) / (jetzt + c.see.hafenKm));
    an += gewicht * x;
    wege.push({ weg, gewicht, an: x });
  });
  return { anteil: alle ? (an / alle) * hafenkraft(l, s) : 1, wege };
}

/** Anteil der Einfuhr eines Staats, der über See kommt, 0 bis 1 */
export const einfuhranteil = (l: Lage, s: number) => (l.r.heere[l.r.k.staaten[s]?.id ?? ""]?.einfuhr ?? 0) / 100;
/** So viel seiner Einfuhr fehlt einem Staat gerade, gemessen an seiner ganzen Rüstung, 0 bis 1 */
export function einfuhrausfall(l: Lage, s: number): number {
  const x = einfuhranteil(l, s) * (1 - l.staat(s).einfuhr);
  if (x <= 0) return 0;
  return x * (l.landweg(s) ? 1 - l.r.c.see.landErsatz : 1);
}
/** Einmal am Tag je Staat: Was kommt über See an, und was fährt durch welche Engstelle? */
export function handelstag(l: Lage, s: number) {
  const { see, k, c } = l.r;
  const st = l.staat(s);
  const anteil = einfuhranteil(l, s);
  if (!anteil) return;
  const { anteil: an, wege } = handel(l, s);
  st.handel = r4(an);
  st.einfuhr = r4(grenze(st.einfuhr + (an - st.einfuhr) / c.see.einfuhrTage, 0, 1));
  const menge = (k.staaten[s]?.bip ?? 0) * anteil;
  const [soll, ist] = l.z.zaehlung;
  const zaehle = (wo: number[], weg: readonly number[], x: number) => {
    for (let i = 1; i < weg.length; i++) {
      const e = see.enge(weg[i - 1] as number, weg[i] as number);
      if (e >= 0) wo[e] = (wo[e] as number) + x;
    }
  };
  ueblich(l, s).forEach((x, i) => {
    if (x.km !== Infinity) zaehle(soll, x.weg, menge * (see.raeume[i]?.gewicht ?? 0) * Math.exp(-x.km / c.see.handelKm));
  });
  for (const x of wege) zaehle(ist, x.weg, menge * x.gewicht * x.an);
}
/** Einmal am Tag: Verkehr der Engstellen festhalten */
export function zaehleDurchfahrt(l: Lage) {
  const { z } = l;
  const [soll, ist] = z.zaehlung;
  z.durchfahrt = soll.map((x, i) => (x > 0 ? Math.round((100 * (ist[i] as number)) / x) : 100));
  z.zaehlung = [soll.map(() => 0), soll.map(() => 0)];
}
