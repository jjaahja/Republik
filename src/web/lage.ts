/** Übersetzt die eigene Sicht in das, was Karte und Tafeln brauchen. Reine Funktionen ohne React. */
import { spiel } from "../../spiel.config.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";
import type { Ansicht, Truppe } from "../sim/index.ts";
import { Netz } from "../sim/netz.ts";
import { T } from "../sim/sichtfelder.ts";
import type { Pfeil, Trupp } from "./globus/marken.ts";
import { FEIND, FREUND, ICH, NEUTRAL, punkt, type Rgb, VERSORGUNG } from "./globus/netz.ts";

export { FEIND, FREUND, ICH, NEUTRAL };

const nummern = new WeakMap<Karte, Map<string, number>>();
export function staatNr(k: Karte, id: string | null): number {
  if (id === null) return -1;
  let m = nummern.get(k);
  if (!m) {
    m = new Map(k.staaten.map((s, i) => [s.id, i]));
    nummern.set(k, m);
  }
  return m.get(id) ?? -1;
}
export const nameVon = (k: Karte, nr: number) => k.staaten[nr]?.name ?? "?";
export const besitzVon = (k: Karte, a: Ansicht, zelle: number) => a.besitz[zelle] ?? (k.kontrolle[zelle] as number);

/** Je Staat: 0 neutral, 1 ich, 2 Freund, 3 Feind. Dieselbe Regel wie in der Simulation. */
export function seitenVon(k: Karte, a: Pick<Ansicht, "ich" | "welt">): Uint8Array {
  const s = new Uint8Array(k.staaten.length);
  const ich = staatNr(k, a.ich.staat);
  if (ich < 0) return s;
  for (const [x, y] of a.welt.pakte) {
    if (x === ich) s[y] = FREUND;
    if (y === ich) s[x] = FREUND;
  }
  for (const w of a.welt.kriege)
    for (const [wir, sie] of [
      [w.a, w.b],
      [w.b, w.a],
    ] as const)
      if (wir.includes(ich)) for (const x of wir) s[x] = FREUND;
      else if (sie.includes(ich)) for (const x of wir) s[x] = FEIND;
  // Feindschaft geht vor, wenn jemand in zwei Kriegen auf verschiedenen Seiten steht
  for (const w of a.welt.kriege) {
    if (w.a.includes(ich)) for (const x of w.b) s[x] = FEIND;
    if (w.b.includes(ich)) for (const x of w.a) s[x] = FEIND;
  }
  s[ich] = ICH;
  return s;
}
export function truppsVon(a: Pick<Ansicht, "truppen" | "fremde" | "zeit">, seiten: Uint8Array): Trupp[] {
  const ich = seiten.indexOf(ICH);
  const l: Trupp[] = [];
  for (const t of Object.values(a.truppen)) {
    if (t[T.lage] === 2) continue;
    l.push({
      zelle: t[T.ort] as number,
      staat: ich,
      seite: ICH,
      brigaden: 1,
      soldaten: t[T.menschen] as number,
      art: t[T.art] as number,
      orga: t[T.orga] as number,
      armee: t[T.armee] as number,
      kampf: t[T.kampf] === 1,
      geschaetzt: false,
      alter: 0,
    });
  }
  for (const [zelle, staat, brigaden, soldaten, art, gesehen] of Object.values(a.fremde))
    l.push({
      zelle,
      staat,
      seite: seiten[staat] ?? NEUTRAL,
      brigaden,
      soldaten,
      art,
      orga: -1,
      armee: 0,
      kampf: false,
      geschaetzt: seiten[staat] !== FREUND,
      alter: Math.max(0, Math.floor((a.zeit.stunde - gesehen) / 24)),
    });
  return l;
}
const stelle = (k: Karte, i: number) => punkt(breite(k, i), laenge(k, i));
/** Angriffspfeile der eigenen Armeen, vom Schwerpunkt der vorderen Hälfte zum Ziel */
export function pfeileVon(k: Karte, a: Pick<Ansicht, "truppen" | "armeen">, gewaehlt: number): Pfeil[] {
  const orte = new Map<number, Rgb[]>();
  for (const t of Object.values(a.truppen)) {
    const n = t[T.armee] as number;
    if (!n || (a.armeen[n]?.ziel ?? -1) < 0 || t[T.lage] === 2) continue;
    orte.set(n, [...(orte.get(n) ?? []), stelle(k, t[T.ort] as number)]);
  }
  return [...orte].flatMap(([n, l]) => {
    const x = a.armeen[n];
    if (!x) return [];
    const nach = stelle(k, x.ziel);
    const nah = (p: Rgb) => p[0] * nach[0] + p[1] * nach[1] + p[2] * nach[2];
    const vorn = l.sort((p, q) => nah(q) - nah(p)).slice(0, Math.ceil(l.length / 2));
    const s = [0, 1, 2].map((i) => vorn.reduce((y, p) => y + (p[i] as number), 0)) as Rgb;
    const len = Math.hypot(...s) || 1;
    return [{ von: [s[0] / len, s[1] / len, s[2] / len] as Rgb, nach, plan: x.plan, los: x.los, gewaehlt: n === gewaehlt }];
  });
}
/** Nächste Stadt, wenn sie nah genug liegt, sonst die Region */
export function wo(k: Karte, i: number): string {
  if (i < 0) return "unbekannt";
  const p = stelle(k, i);
  let best = "";
  let min = (45 / 6371) ** 2;
  for (const o of k.orte) {
    if (Math.abs(o.b - breite(k, i)) > 1) continue;
    const q = punkt(o.b, o.l);
    const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    if (d < min) {
      min = d;
      best = o.name;
    }
  }
  return best || (k.regionen[k.region[i] as number]?.name ?? "unbekannt");
}

export interface ArmeeWerte {
  brigaden: [number, Truppe][];
  soldaten: number;
  orga: number;
  grab: number;
  versorgt: number;
  kampf: number;
  mitte: number;
}
/** Kennzahlen einer Armee, 0 = Brigaden ohne Armee */
export function armeeWerte(a: Pick<Ansicht, "truppen">, id: number): ArmeeWerte {
  const l = Object.entries(a.truppen)
    .filter(([, t]) => t[T.armee] === id)
    .map(([n, t]) => [Number(n), t] as [number, Truppe]);
  const mittel = (f: number) => (l.length ? l.reduce((s, [, t]) => s + (t[f] as number), 0) / l.length / 100 : 0);
  const zellen = new Map<number, number>();
  for (const [, t] of l) zellen.set(t[T.ort] as number, (zellen.get(t[T.ort] as number) ?? 0) + 1);
  return {
    brigaden: l,
    soldaten: l.reduce((s, [, t]) => s + (t[T.menschen] as number), 0),
    orga: mittel(T.orga),
    grab: mittel(T.grab),
    versorgt: mittel(T.versorgt),
    kampf: l.filter(([, t]) => t[T.kampf]).length,
    mitte: [...zellen].reduce((x, y) => (y[1] > x[1] ? y : x), [-1, 0])[0],
  };
}
/** Wie viele Brigaden wo gemeldet sind, von einem Staat */
export function gemeldet(a: Pick<Ansicht, "fremde">, staat: number) {
  const l = Object.values(a.fremde).filter((x) => x[1] === staat);
  return { brigaden: l.reduce((s, x) => s + x[2], 0), soldaten: l.reduce((s, x) => s + x[3], 0) };
}

let netz: { k: Karte; n: Netz } | null = null;
/**
 * Wie viel Nachschub ein Ort nach der Entfernung zu den Depots höchstens bekäme, als Stufe je Zelle.
 * Überlastete Strecken und Kessel kennt nur der Server, sie stecken in den Werten der Brigaden.
 */
export function versorgungVon(k: Karte, a: Pick<Ansicht, "besitz" | "durchmarsch">, seiten: Uint8Array): Uint8Array {
  if (netz?.k !== k) netz = { k, n: new Netz(k, spiel) };
  const { n } = netz;
  const offen = seiten.map((s) => (s === ICH || s === FREUND ? 1 : 0));
  for (const x of a.durchmarsch.wir) offen[x] = 1;
  const besitz = k.kontrolle.slice();
  for (const [i, s] of Object.entries(a.besitz)) besitz[Number(i)] = s;
  const front = new Uint8Array(k.n);
  for (let e = 0; e < k.n * 6; e++) {
    const m = k.nachbarn[e] as number;
    if (m !== KEIN_NACHBAR && seiten[besitz[m] as number] === FEIND) front[Math.floor(e / 6)] = 1;
  }
  const reihe: number[] = [];
  n.feld(
    n.depots.filter((d) => offen[besitz[d] as number]),
    { recht: offen, besitz, front },
    {},
    reihe,
  );
  const v = new Uint8Array(k.n);
  for (const i of reihe) {
    const anteil = Math.exp((-n.dauer(i) / 10 / spiel.nachschub.reichweite) * Math.log(3));
    let s = 0;
    while (s + 1 < VERSORGUNG.length && anteil >= (VERSORGUNG[s + 1]?.ab ?? 2)) s++;
    v[i] = s + 1;
  }
  return v;
}
