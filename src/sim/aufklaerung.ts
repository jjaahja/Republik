/** Wer sieht was? Verbündete teilen ihr Lagebild. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { streu } from "./basis.ts";
import { fernbild } from "./dienste.ts";
import type { Lage } from "./lage.ts";
import { AUF_SEE, type Brigade, FZG, PZ, S_AUFKLAERUNG, STOERBAT } from "./zustand.ts";

let restfeld = new Int8Array(0);
/** Entfernung zur nächsten eigenen Beobachtung je Zelle plus eins, 0 = nicht einsehbar */
export function sichtfeld(l: Lage, staat: number): Uint8Array {
  const { k, c } = l.r;
  const nb = k.nachbarn;
  const f = new Uint8Array(k.n);
  const weit = c.aufklaerung;
  // Rest der Sichtweite je Zelle: In jeder Runde breiten sich die mit der größten Reichweite zuerst aus
  if (restfeld.length !== k.n) restfeld = new Int8Array(k.n);
  const rest = restfeld.fill(-1);
  let ring: number[] = [];
  const mitAufkl = new Map<number, boolean>();
  for (let s = 0; s < l.S; s++) {
    if (!l.freund[staat * l.S + s]) continue;
    for (const v of l.staat(s).vorlagen) mitAufkl.set(s * 1e6 + v.id, v.bat[4] > 0);
    for (const b of l.jeStaat[s] ?? []) {
      if (b.lage === AUF_SEE || b.menschen <= 0) continue;
      const w = mitAufkl.get(s * 1e6 + b.vorlage) ? weit.mitAufklaerern : weit.grund;
      if ((rest[b.ort] as number) >= w) continue;
      if (rest[b.ort] === -1) ring.push(b.ort);
      rest[b.ort] = w;
      f[b.ort] = 1;
    }
  }
  for (let d = 2; ring.length; d++) {
    const neu: number[] = [];
    for (const i of ring) {
      const w = rest[i] as number;
      if (w <= 0) continue;
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nb[e] as number;
        if (m === KEIN_NACHBAR || (rest[m] as number) >= w - 1) continue;
        if (!f[m]) f[m] = d;
        rest[m] = w - 1;
        neu.push(m);
      }
    }
    ring = neu;
  }
  return f;
}
/** Zelle, Staat, Brigaden, Soldaten, Art (0 leicht, 1 mechanisiert, 2 gepanzert) */
export type Sichtung = [number, number, number, number, number];
export const artVon = (b: Brigade) => (b.mat[PZ] > 40 ? 2 : b.mat[FZG] > 60 ? 1 : 0);

/** Fremde Truppen im Sichtfeld, geschätzt. Eigene und verbündete gehören nicht dazu. */
export function sichtungen(l: Lage, staat: number, feld: Uint8Array): Sichtung[] {
  const { c } = l.r;
  const tag = Math.floor(l.z.stunde / 24);
  const m = new Map<number, Sichtung & { length: 5 }>();
  const stapel = new Map<number, number[]>();
  /** Hier stören Trupps die Aufklärung */
  const gestoert = new Set<number>();
  for (const b of l.z.brigaden) {
    if (b.lage === AUF_SEE || b.menschen <= 0 || !feld[b.ort] || l.freund[staat * l.S + b.staat]) continue;
    const key = b.ort * 256 + b.staat;
    let x = m.get(key);
    if (!x) {
      m.set(key, (x = [b.ort, b.staat, 0, 0, 0]));
      stapel.set(key, [0, 0, 0]);
    }
    x[2]++;
    x[3] += b.menschen;
    if (l.bat(b)[STOERBAT]) gestoert.add(key);
    const a = stapel.get(key) as number[];
    a[artVon(b)] = (a[artVon(b)] as number) + 1;
  }
  const cyber = l.stoerung(staat, S_AUFKLAERUNG) * c.dienste.cyberFehler;
  for (const [key, x] of m) {
    const fern = (feld[x[0]] as number) > 2;
    const { fehlerFern, fehlerNah, fehlerStoerung } = c.aufklaerung;
    const fehler = (fern ? fehlerFern : fehlerNah) + (gestoert.has(key) ? fehlerStoerung : 0) + cyber;
    const f = Math.max(0.2, 1 + (streu(key, staat, tag) - 0.5) * 2 * fehler);
    const a = stapel.get(key) as number[];
    x[2] = Math.max(1, Math.round(x[2] * f));
    x[3] = Math.round((x[3] * f) / 500) * 500;
    x[4] = a.indexOf(Math.max(...a));
  }
  return [...m.values()].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}
/** Merkt sich, was gerade zu sehen ist, und vergisst Altes */
export function merke(l: Lage, staat: number) {
  const s = l.staat(staat);
  const feld = sichtfeld(l, staat);
  const { stunde } = l.z;
  const neu: typeof s.sichtungen = {};
  for (const [i, x] of Object.entries(s.sichtungen))
    if (stunde - x[0] < l.r.c.aufklaerung.behalten && !feld[Number(i)] && l.verfeindet(staat, x[1])) neu[i] = x;
  for (const x of sichtungen(l, staat, feld)) if (l.verfeindet(staat, x[1])) neu[x[0]] = [stunde, x[1], x[2], x[3]];
  // Netze und Satelliten sehen weiter, aber nie besser als die eigene Truppe
  for (const x of fernbild(l, staat, feld)) if (l.verfeindet(staat, x[1])) neu[x[0]] = [stunde, x[1], x[2], x[3], x[4]];
  s.sichtungen = neu;
}

/** Kennt dieser Staat die Flugabwehr an einem Ort? Radar verrät sich, wo eigene Flugzeuge den Himmel mitbestimmen, sonst muss sie jemand sehen. */
export function siehtStellung(l: Lage, staat: number, ort: number, feld = sichtfeld(l, staat)): boolean {
  if (!l.z.stellungen.some((x) => x.ort === ort && !l.freund[staat * l.S + x.staat])) return false;
  return feld[ort] !== 0 || l.vorteil(staat, ort) > l.r.c.aufklaerung.luftbildAb;
}
