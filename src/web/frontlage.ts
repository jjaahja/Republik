/** Fronten und Schlachtpläne für Karte und Tafeln: Front wählen, Linien zeichnen, Fortschritt ablesen. Reine Funktionen ohne React. */
import { frontstueck, kette, naechste, reihe, stuecke } from "../shared/abschnitt.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";
import { phaseVon } from "../shared/operationen.ts";
import { spiel } from "../../spiel.config.ts";
import type { Ansicht } from "../sim/index.ts";
import { G } from "../sim/sichtfelder.ts";
import { type Bewegung, PARTNERFARBE, punkt, type Rgb } from "./globus/netz.ts";
import type { Eingabe, Linieneingabe, Planzeichen } from "./globus/planbild.ts";
import { FEIND, FREUND, ICH, netzVon, zieleVon } from "./lage.ts";
import type { Modus } from "./steuerung.ts";

export interface Lagebild {
  k: Karte;
  a: Pick<Ansicht, "besitz" | "armeen" | "fronten" | "linien" | "bewegt" | "zeit" | "welt"> &
    Partial<Pick<Ansicht, "operationen" | "partner">>;
  seiten: Uint8Array;
}
/** Eine eigene Front zu einem Gegner oder Nachbarn. Bei mehreren Feinden gibt es dazu eine gegen alle zugleich (-1). */
export interface EigeneFront {
  gegner: number;
  krieg: boolean;
  zellen: number[];
}
const wem = (s: Lagebild, i: number) => s.a.besitz[i] ?? (s.k.kontrolle[i] as number);
const km = (k: Karte) => (x: number, y: number) => netzVon(k).km(x, y);

let zuletzt: { k: Karte; besitz: object; seiten: Uint8Array; l: EigeneFront[] } | null = null;
/** Alle eigenen Fronten: im Krieg die zu jedem Feind, dazu jede Grenze zu einem neutralen Nachbarn */
export function eigeneFronten(s: Lagebild): EigeneFront[] {
  const { k, a, seiten } = s;
  if (zuletzt && zuletzt.k === k && zuletzt.besitz === a.besitz && zuletzt.seiten === seiten) return zuletzt.l;
  const m = new Map<number, number[]>();
  // Ein Verbündeter zählt nur, wenn er mit dem Gegner selbst im Krieg liegt
  const kaempft = (x: number, y: number) =>
    a.welt.kriege.some((q) => (q.a.includes(x) && q.b.includes(y)) || (q.b.includes(x) && q.a.includes(y)));
  for (let i = 0; i < k.n; i++) {
    const wer = wem(s, i);
    const w = seiten[wer];
    if (w !== ICH && w !== FREUND) continue;
    const da = new Set<number>();
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const n = k.nachbarn[e] as number;
      if (n === KEIN_NACHBAR) continue;
      const x = wem(s, n);
      if (seiten[x] === FEIND) {
        if (w === ICH || da.has(x) || kaempft(wer, x)) da.add(-1).add(x);
      } else if (w === ICH && seiten[x] !== ICH && seiten[x] !== FREUND) da.add(x);
    }
    for (const g of da) m.set(g, [...(m.get(g) ?? []), i]);
  }
  const krieg = (g: number) => g < 0 || seiten[g] === FEIND;
  if ([...m.keys()].filter((g) => g >= 0 && krieg(g)).length < 2) m.delete(-1);
  const l = [...m].map(([gegner, zellen]) => ({ gegner, krieg: krieg(gegner), zellen })).sort((x, y) => x.gegner - y.gegner);
  zuletzt = { k, besitz: a.besitz, seiten, l };
  return l;
}
/**
 * Wohin sich die Front bewegt. Der jüngste Wechsel an dieser Stelle zählt. Hat dort niemand etwas genommen,
 * entscheidet ein klares Gefecht: Unser Angriff läuft gut oder unsere Verteidigung schlecht.
 */
export function bewegungVon(a: Pick<Ansicht, "bewegt" | "gefechte" | "zeit">, stunden: number): Bewegung {
  const seit = (i: number) => {
    const x = a.bewegt[i];
    return x && a.zeit.stunde - x[0] <= stunden ? x[0] : -1;
  };
  return (hier, dort) => {
    const [plus, minus] = [seit(hier), seit(dort)];
    if (plus >= 0 || minus >= 0) return plus > minus ? 1 : -1;
    const [vor, ab] = [a.gefechte[dort], a.gefechte[hier]];
    const gut = vor?.[G.angriff] === 1 && (vor[G.stand] as number) >= 55;
    const schlecht = ab?.[G.angriff] === 0 && (ab[G.stand] as number) <= 45;
    return gut === schlecht ? 0 : gut ? 1 : -1;
  };
}
/** Welche Front ist gemeint? Ein Tipp ins Land des Gegners meint die Front zu ihm, sonst zählt die nächste. */
function gemeint(s: Lagebild, punkte: readonly number[]): EigeneFront | null {
  const l = eigeneFronten(s);
  const erster = punkte[0];
  if (erster === undefined || !l.length) return null;
  const x = wem(s, erster);
  const dort = punkte.length === 1 && l.find((f) => f.gegner === x);
  if (dort) return dort;
  const d = km(s.k);
  let best: EigeneFront | null = null;
  let min = Infinity;
  // Beim Entlangfahren zählt die ganze Spur, damit eine Ecke mit einer anderen Grenze nicht stört
  const probe = punkte.filter((_, i) => i % Math.ceil(punkte.length / 12) === 0);
  for (const f of l) {
    if (f.gegner < 0 && punkte.length === 1) continue;
    const schnitt = probe.reduce((y, p) => y + d(naechste(f.zellen, p, d), p), 0) / probe.length;
    // Feinde gehen vor. Alle zugleich nur, wenn die Spur wirklich an mehreren entlangführt
    const weit = f.gegner < 0 ? schnitt + 40 : f.krieg ? schnitt : schnitt + 60;
    if (weit < min) {
      min = weit;
      best = f;
    }
  }
  return best;
}
/** Verbündete halten ihre Front selbst, außer man zeigt ausdrücklich in ihr Land. Dieselbe Regel wie in der Simulation. */
function ohneFreunde(s: Lagebild, f: EigeneFront, punkte: readonly number[]): number[] {
  const eigene = f.zellen.filter((i) => s.seiten[wem(s, i)] === ICH);
  return eigene.length && !punkte.some((p) => s.seiten[wem(s, p)] === FREUND) ? eigene : f.zellen;
}
export interface Frontwahl {
  gegner: number;
  /** Zellen der Länge nach */
  zellen: number[];
}
/** Ein Punkt nimmt das ganze Stück Front, mehrere das Stück dazwischen. null, wenn dort keine Front ist. */
export function waehleFront(s: Lagebild, punkte: readonly number[]): Frontwahl | null {
  const f = gemeint(s, punkte);
  if (!f) return null;
  const d = km(s.k);
  const zellen = ohneFreunde(s, f, punkte);
  const nah = punkte.filter((p) => d(naechste(zellen, p, d), p) <= spiel.angriff.abschnittFangKm);
  // Tippt jemand tief ins Nachbarland, etwa auf die Hauptstadt, gilt die Grenze zu ihm
  const anker = nah.length ? nah : punkte.length === 1 ? [naechste(zellen, punkte[0] as number, d)] : [];
  if (!anker.length) return null;
  return { gegner: f.gegner, zellen: reihe(s.k.nachbarn, frontstueck(s.k.nachbarn, zellen, anker, d), d) };
}
/** Dieselbe Stelle gegen alle Feinde zugleich oder nur gegen den nächsten */
export function gegenAlle(s: Lagebild, w: Frontwahl, alle: boolean): Frontwahl {
  const mitte = w.zellen[Math.floor(w.zellen.length / 2)] as number;
  const f = alle && eigeneFronten(s).find((x) => x.gegner < 0);
  if (!f) return waehleFront(s, [mitte]) ?? w;
  const d = km(s.k);
  const zellen = ohneFreunde(s, f, [mitte]);
  return { gegner: -1, zellen: reihe(s.k.nachbarn, frontstueck(s.k.nachbarn, zellen, [mitte], d), d) };
}
/** Ein Ende der gewählten Front auf eine andere Zelle ziehen */
export function verschiebeEnde(s: Lagebild, w: Frontwahl, vorn: boolean, zelle: number): Frontwahl {
  const f = eigeneFronten(s).find((x) => x.gegner === w.gegner);
  if (!f || !w.zellen.length) return w;
  const d = km(s.k);
  const fest = (vorn ? w.zellen.at(-1) : w.zellen[0]) as number;
  const zellen = ohneFreunde(s, f, w.zellen);
  const stueck = reihe(s.k.nachbarn, stuecke(s.k.nachbarn, zellen).find((x) => x.includes(fest)) ?? zellen, d);
  const [i, j] = [stueck.indexOf(fest), stueck.indexOf(naechste(stueck, zelle, d))];
  if (i < 0 || j < 0) return w;
  const teil = stueck.slice(Math.min(i, j), Math.max(i, j) + 1);
  // Der gezogene Griff bleibt an seinem Ende der Liste
  if (vorn ? teil[0] === fest && teil.length > 1 : teil.at(-1) === fest && teil.length > 1) teil.reverse();
  return { gegner: w.gegner, zellen: teil };
}
/** Punkte für den Befehl: dicht genug, damit der Server dasselbe Stück findet */
export function stuetzpunkte(zellen: readonly number[]): number[] {
  const schritt = Math.max(1, Math.ceil(zellen.length / 100), zellen.length > 6 ? 3 : 1);
  const l = zellen.filter((_, i) => i % schritt === 0);
  const ende = zellen.at(-1);
  if (ende !== undefined && l.at(-1) !== ende) l.push(ende);
  return l;
}
/** Länge einer Zellenreihe in Kilometern, Sprünge übers Wasser zählen nicht */
export function laengeVon(k: Karte, zellen: readonly number[]): number {
  const d = km(k);
  let n = 0;
  // Jede zweite Zelle, damit die Zacken des Netzes nicht mitzählen
  const l = stuetzreihe(zellen);
  for (let i = 1; i < l.length; i++) {
    const x = d(l[i - 1] as number, l[i] as number);
    if (x < 220) n += x;
  }
  return n;
}
const stuetzreihe = (z: readonly number[]) => z.filter((_, i) => i % 2 === 0 || i === z.length - 1);

/** Gezeichnete Züge als eine Zellenkette */
export const linieAus = (k: Karte, zuege: readonly (readonly number[])[]) => kette(k.nachbarn, zuege.flat(), km(k));
/** Zellen davon, die als Ziel zählen */
export const beimGegner = (s: Lagebild, zellen: readonly number[], armeen: readonly number[]) =>
  zellen.filter((i) => {
    const x = wem(s, i);
    return s.seiten[x] === FEIND || armeen.some((n) => s.a.armeen[n]?.gegner === x);
  });
/** Zellen davon, in denen die eigene Truppe stehen darf */
export const beiUns = (s: Lagebild, zellen: readonly number[]) =>
  zellen.filter((i) => s.seiten[wem(s, i)] === ICH || s.seiten[wem(s, i)] === FREUND);

/** Ein gezeichneter Keil als wenige Ziele hintereinander: das Ende und die stärksten Biegungen */
export function keilziele(s: Lagebild, weg: readonly number[], hoechstens: number): number[] {
  const l = weg;
  if (l.length < 2) return [...l];
  const p = l.map((i) => ortVon(s.k, i));
  const halten = new Set([l.length - 1]);
  while (halten.size < hoechstens) {
    // Die Stelle, die am weitesten neben der bisherigen Linie liegt
    const punkte = [0, ...[...halten].sort((x, y) => x - y)];
    let best = { i: -1, d: 60 / 6371 };
    for (let j = 1; j < punkte.length; j++) {
      const [von, bis] = [punkte[j - 1] as number, punkte[j] as number];
      for (let i = von + 1; i < bis; i++) {
        const d = neben(p[i] as Rgb, p[von] as Rgb, p[bis] as Rgb);
        if (d > best.d) best = { i, d };
      }
    }
    if (best.i < 0) break;
    halten.add(best.i);
  }
  return [...halten].sort((x, y) => x - y).map((i) => l[i] as number);
}
const ortVon = (k: Karte, i: number) => punkt(breite(k, i), laenge(k, i));
/** Abstand eines Punkts von der Strecke zwischen zwei anderen */
function neben(p: Rgb, a: Rgb, b: Rgb): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const;
  const l = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l));
  return Math.hypot(ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]);
}

export interface Etappenstand {
  ziel: number;
  /** Zellen des Streifens oder null bei einem Punktziel */
  linie: number[] | null;
  /** Anteil in unserer Hand, 0 bis 1 */
  genommen: number;
}
/** Etappen einer Armee mit dem Stand jeder Linie */
export function etappenVon(s: Lagebild, id: number): Etappenstand[] {
  const x = s.a.armeen[id];
  if (!x) return [];
  const { linien = {} } = s.a.linien[id] ?? {};
  return zieleVon(x).map((ziel) => {
    const linie = linien[ziel] ?? null;
    return { ziel, linie, genommen: linie ? beiUns(s, linie).length / linie.length : 0 };
  });
}
/** Farbe je Armee. Sie hängt an der Armee, nicht an ihrem Platz, damit sie beim Verschieben gleich bleibt. */
export const ARMEEFARBEN = ["#5233c0", "#bd5600", "#4c7a00", "#c42a6a", "#1f66d0", "#8a2a9c"] as const;
export const farbeVonArmee = (a: Pick<Ansicht, "armeen">, id: number): string => {
  const i = Object.keys(a.armeen)
    .map(Number)
    .sort((x, y) => x - y)
    .indexOf(id);
  return ARMEEFARBEN[Math.max(0, i) % ARMEEFARBEN.length] as string;
};
/** Armeen in einer Front, die an die genannte grenzen */
export function nachbarnAn(s: Lagebild, id: number): number[] {
  const f = s.a.fronten[s.a.armeen[id]?.front ?? 0];
  if (!f) return [];
  const wer = new Map(f.zellen.map((z, i) => [z, f.wer[i] as number]));
  const da = new Set<number>();
  for (const [z, w] of wer)
    if (w === id)
      for (let e = z * 6; e < z * 6 + 6; e++) {
        const x = wer.get(s.k.nachbarn[e] as number);
        if (x && x !== id) da.add(x);
      }
  return [...da].filter((x) => s.a.armeen[x]);
}
/** Zelle, an der sich zwei Armeen berühren, -1 ohne */
export function grenzeZwischen(s: Lagebild, x: number, y: number): number {
  const f = s.a.fronten[s.a.armeen[x]?.front ?? 0];
  if (!f) return -1;
  const wer = new Map(f.zellen.map((z, i) => [z, f.wer[i] as number]));
  for (const [z, w] of wer) if (w === x) for (let e = z * 6; e < z * 6 + 6; e++) if (wer.get(s.k.nachbarn[e] as number) === y) return z;
  return -1;
}

/** Alles, was vom Schlachtplan auf der Karte steht */
export function planVon(
  s: Lagebild,
  gewaehlt: ReadonlySet<number>,
  modus: Modus | null,
  zeichen: Planzeichen[] = [],
  lage: Bewegung = () => 0,
  /** Planungsansicht: Farbe je Armeegruppe, leer für ausgeblendete */
  farbe: (armee: number) => string = (id) => farbeVonArmee(s.a, id),
): Eingabe {
  const { a } = s;
  const e: Eingabe = { streifen: [], linien: [], griffe: [], fronten: [], zeichen };
  const phase = (id: number) => phaseVon(a.operationen ?? {}, id);
  for (const f of Object.values(a.fronten))
    for (const id of f.armeen) {
      const x = a.armeen[id];
      if (!x || !farbe(id) || (x.auftrag !== "front" && x.auftrag !== "linie")) continue;
      const zellen = f.zellen.filter((_, i) => f.wer[i] === id);
      if (!zellen.length) continue;
      e.streifen.push({
        armee: id,
        name: phase(id) ? `${x.name}, Phase ${phase(id)}` : x.name,
        farbe: farbe(id),
        zellen,
        gewaehlt: gewaehlt.has(id),
        gegen: (i) => feind(s, f.gegner, i),
        lage,
      });
    }
  for (const [n, l] of Object.entries(a.linien)) {
    const id = Number(n);
    const x = a.armeen[id];
    if (!x || !farbe(id)) continue;
    const gemeinsam = { farbe: farbe(id), gewaehlt: gewaehlt.has(id) };
    const etappen = etappenVon(s, id);
    etappen.forEach(({ linie, genommen }, i) => {
      if (!linie) return;
      const da = new Set(beiUns(s, linie));
      e.linien.push({
        ...gemeinsam,
        art: "angriff",
        zellen: linie,
        genommen: linie.map((z) => da.has(z)),
        text: `${phase(id) ? `Phase ${phase(id)}, ` : ""}${etappen.length > 1 ? `${x.erreicht + i + 1}: ` : ""}${Math.round(genommen * 100)} %`,
      });
    });
    if (l.rueckfall.length && (gemeinsam.gewaehlt || x.auftrag === "linie"))
      e.linien.push({ ...gemeinsam, art: "rueckfall", zellen: l.rueckfall, genommen: [], text: "Rückfalllinie" });
  }
  for (const [n, x] of Object.entries(a.partner ?? {}))
    zieleVon(x).forEach((z, i) => {
      const zellen = x.linien[z];
      if (!zellen) return;
      const da = new Set(beiUns(s, zellen));
      e.linien.push({
        farbe: PARTNERFARBE,
        gewaehlt: gewaehlt.has(Number(n)),
        art: "angriff",
        zellen,
        genommen: zellen.map((y) => da.has(y)),
        text: `${x.name}, Phase ${phase(Number(n))}, ${x.etappen.length ? `${x.erreicht + i + 1}: ` : ""}${Math.round((da.size / zellen.length) * 100)} %`,
      });
    });
  if (modus) entwurf(s, modus, e);
  return e;
}
/** Was gerade gewählt oder gezeichnet wird */
function entwurf(s: Lagebild, m: Modus, e: Eingabe) {
  const linie = (x: Partial<Linieneingabe> & Pick<Linieneingabe, "art" | "zellen">) =>
    e.linien.push({ farbe: "#0b2a39", gewaehlt: true, genommen: [], text: "", ...x });
  if (m.art === "front") {
    e.fronten = eigeneFronten(s)
      .filter((f) => f.gegner >= 0)
      .map((f) => ({ gegen: (i: number) => feind(s, f.gegner, i), zellen: f.zellen, krieg: f.krieg, gewaehlt: false }));
    if (m.wahl) {
      const { zellen, gegner } = m.wahl;
      e.fronten.push({ zellen, gegen: (i) => feind(s, gegner, i), krieg: true, gewaehlt: true });
      e.griffe = zellen.length > 1 ? [zellen[0], zellen.at(-1)].map((zelle) => ({ zelle: zelle as number, art: "ende" })) : [];
    }
  } else if (m.art === "grenze") {
    const z = m.zelle ?? grenzeZwischen(s, ...m.armeen);
    if (z >= 0) e.griffe = [{ zelle: z, art: "grenze", armeen: m.armeen }];
  } else if (m.art === "zeichnen") {
    const zellen = linieAus(s.k, m.zuege);
    const gilt = m.was === "rueckfall" ? beiUns(s, zellen) : beimGegner(s, zellen, m.armeen);
    // Was außerhalb liegt, bleibt blass: Es zählt nicht zum Plan
    if (gilt.length < zellen.length) linie({ art: "entwurf", zellen, farbe: "#8aa3ab", gewaehlt: false });
    if (gilt.length) linie({ art: m.was === "keil" ? "keil" : m.was === "linie" ? "entwurf" : "rueckfall", zellen: gilt });
  }
}
const feind = (s: Lagebild, gegner: number, i: number) => {
  const x = wem(s, i);
  return gegner < 0 ? s.seiten[x] === FEIND : x === gegner;
};
