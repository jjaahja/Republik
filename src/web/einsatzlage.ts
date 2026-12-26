/** Einsätze von Luftwaffe, Fernwaffen und Flotte in einer Operation: Dauer, Worte, Warnungen, Zeichen auf der Karte. Reine Rechnung. */
import { spiel } from "../../spiel.config.ts";
import { breite, laenge } from "../shared/karte.ts";
import { AUSGEFALLEN, beginntUm, E_LUFT, E_SCHLAG, E_SEE, type Einsatz, LAEUFT, offen, VORBEI, WARTET } from "../shared/operationen.ts";
import type { Ansicht, Operationssicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import { BEREIT, DECKUNG, DROHNE, HERRSCHAFT, HUB, UJAGD, UNTERSTUETZUNG } from "../sim/zustand.ts";
import type { Planzeichen } from "./globus/planbild.ts";
import { kmZwischen, wo, zieleVon } from "./lage.ts";
import { AUFTRAEGE, eigeneGeschwader, type Geschwader, reicht, startplatz, WAFFEN, ZIELARTEN } from "./luftlage.ts";
import { landet } from "./plan.ts";
import { eigeneFlotten, type Flotte, landungsbild, nurTaucher, SEEAUFTRAEGE, seename, seewege, summe } from "./seelage.ts";
import type { Steuerung, Tafel } from "./steuerung.ts";

type S = Pick<Steuerung, "k" | "a" | "seiten">;
/** Was man an einem Einsatz einstellt */
export type Entwurf = Pick<Einsatz, "art" | "nach" | "auftrag" | "zone" | "ziel" | "folgt"> & {
  wer: readonly number[];
  n: readonly [number, number, number];
};
export const leererEinsatz = (x: Partial<Entwurf> & Pick<Entwurf, "art" | "auftrag">): Entwurf => ({
  nach: 0,
  wer: [],
  zone: -1,
  ziel: -1,
  folgt: 0,
  n: [0, 0, 0],
  ...x,
});
/** Lässt sich daran noch etwas ändern? Ein fliegender Schlag nicht mehr. */
export const aenderbar = (e: Pick<Einsatz, "art" | "stand">) => e.stand === WARTET || (e.stand === LAEUFT && e.art !== E_SCHLAG);

// ---------- Worte ----------

export const auftragText = (e: Pick<Einsatz, "art" | "auftrag">) =>
  (e.art === E_LUFT ? AUFTRAEGE : SEEAUFTRAEGE).find((x) => x[0] === e.auftrag)?.[1] ?? "";
/** „Fernschlag auf Donezk“, „Unterstützung für 2. Armee“, „Blockade, Schwarzes Meer“ */
export function einsatzName(
  { k, a }: { k: S["k"]; a: Pick<Ansicht, "armeen" | "partner"> },
  e: Pick<Einsatz, "art" | "auftrag" | "zone" | "ziel" | "folgt">,
): string {
  if (e.art === E_SCHLAG) return `Fernschlag auf ${wo(k, e.ziel)}`;
  if (e.art === E_SEE) return `${auftragText(e)}, ${seename(k, e.zone)}`;
  const armee = e.folgt ? (a.armeen[e.folgt] ?? a.partner[e.folgt])?.name : undefined;
  if (armee) return `${auftragText(e)} für ${armee}`;
  return e.ziel >= 0 ? `${auftragText(e)} auf ${wo(k, e.ziel)}` : `${auftragText(e)}, ${k.zonen[e.zone]?.name ?? ""}`;
}
/** Waffe mitten im Satz */
export const waffe = (i: number) => (i === 2 ? "ballistische Raketen" : (WAFFEN[i] as string));
export const waffenText = (n: readonly number[]) => n.flatMap((x, i) => (x ? [`${x} ${waffe(i)}`] : [])).join(", ");
export function einsatzText(e: Pick<Einsatz, "art" | "auftrag" | "wer" | "n">): string {
  if (e.art === E_SCHLAG) return `${ZIELARTEN[e.auftrag]}: ${waffenText(e.n)}`;
  const n = e.wer.length;
  return e.art === E_LUFT ? `${n} Geschwader` : n === 1 ? "1 Flotte" : `${n} Flotten`;
}
/** Was dabei herauskam. Leer, solange nichts zu berichten ist. */
export function ergebnis(e: Pick<Einsatz, "art" | "stand" | "bilanz">): string {
  const [x, y] = e.bilanz;
  if (e.stand === AUSGEFALLEN) return "ausgefallen";
  if (e.stand === WARTET) return "";
  if (e.art === E_SCHLAG) return e.stand !== VORBEI ? "" : y ? `${y} von ${x} am Ziel` : `alle ${x} abgefangen`;
  if (x)
    return e.art === E_LUFT ? `${x} ${x === 1 ? "Flugzeug" : "Flugzeuge"} verloren` : `${x} ${x === 1 ? "Schiff" : "Schiffe"} verloren`;
  return e.stand === VORBEI ? "ohne Verluste" : "";
}
/** Wer Geschwader oder Flotte gerade führt. 2 heißt: eine Operation, siehe einsatzbuch.ts */
export function gefuehrt(a: Pick<Ansicht, "operationen">, art: number, id: number, hand: number): string {
  if (!hand) return "vom Stab";
  if (hand === 1) return "von dir";
  const o = Object.values(a.operationen).find((x) =>
    x.phasen.some((p) => p.einsaetze.some((e) => e.art === art && e.stand === LAEUFT && e.wer.includes(id))),
  );
  return o ? `von der Operation ${o.name}` : "von einer Operation";
}
/** Zusatz in Listen, leer beim Stab */
export const gefuehrtKurz = (a: Pick<Ansicht, "operationen">, art: number, id: number, hand: number) =>
  hand ? `. ${hand === 1 ? "Von dir geführt" : `Geführt ${gefuehrt(a, art, id, hand)}`}` : "";

// ---------- Dauer ----------

/** Stunden vom Startbefehl bis zum Einschlag und die Entfernung. Dieselbe Rechnung wie in der Simulation. */
export function schlagzeit(s: S, ziel: number, n: readonly number[]): { stunden: number; km: number } {
  const c = spiel.fern;
  const { km } = startplatz(s, ziel);
  let dauer = 0;
  n.forEach((x, i) => {
    if (x && km <= (c.reichweite[i] as number)) dauer = Math.max(dauer, km / (c.kmJeStunde[i] as number));
  });
  return { stunden: c.vorbereitungStunden + Math.max(1, Math.ceil(dauer)), km };
}
export const kannFliegen = (s: Pick<S, "k">, g: Pick<Geschwader, "ort" | "art">, auftrag: number, zone: number) =>
  reicht(s.k, g, zone) && (g.art !== HUB || auftrag === UNTERSTUETZUNG);
/** Seeweg einer Flotte in eine Seezone in Kilometern, unendlich ohne freien Weg oder ohne einsatzbereite Schiffe */
export function seewegKm({ k, a }: Pick<S, "k" | "a">, l: readonly Flotte[], zone: number, auftrag: number): number[] {
  const weit = seewege(k, a.see?.engen ?? [], zone, true);
  return l.map((f) =>
    summe(f.schiffe) && !(auftrag === UJAGD && nurTaucher(f))
      ? (weit[f.zone >= 0 ? f.zone : (k.seezone[f.hafen] as number)] as number)
      : Infinity,
  );
}
/** Stunden, bis die letzte Flotte in ihrer Seezone ist. Der kürzeste Weg, die Simulation umfährt gefährliche Zonen. */
export function anfahrt(s: Pick<S, "k" | "a">, e: Pick<Einsatz, "wer" | "zone" | "auftrag">): number {
  const l = e.wer.flatMap((n) => s.a.flotten[n] ?? []);
  const km = seewegKm(s, l, e.zone, e.auftrag).filter(Number.isFinite);
  return km.length ? Math.ceil(Math.max(...km) / spiel.see.kmJeStunde) : 0;
}
export interface Strandzeit {
  /** Stunden, bis die Truppe am Hafen beisammen ist, dann mit Laden und Überfahrt bis zum Strand */
  sammeln: number;
  uebersetzen: number;
  aufSee: boolean;
}
/** Erwarteter Ablauf einer Landung. Null, wenn keine Landung geplant ist oder schon Truppen an Land stehen. */
export function strandzeit(s: S, armee: number): Strandzeit | null {
  const x = s.a.armeen[armee];
  if (!x || !landet(x) || x.erreicht > 0) return null;
  const b = landungsbild(s, x.ziel, x.anker);
  if (!b) return null;
  const da = Object.values(s.a.truppen).filter((t) => t[T.armee] === armee);
  const an = da.filter((t) => t[T.lage] !== 2);
  const km = Math.max(0, ...an.map((t) => kmZwischen(s.k, t[T.ort] as number, b.hafen)));
  return {
    // Luftlinie mit Umweg, im eigenen Hinterland rollt ein Teil mit der Bahn
    sammeln: Math.ceil((km * 1.3) / (spiel.bewegung.kmJeStundeStrasse * spiel.bewegung.fernFaktor)),
    uebersetzen: Math.ceil(spiel.bewegung.seeLadenStunden + b.km / spiel.see.kmJeStunde + spiel.see.landungStunden),
    aufSee: an.length < da.length,
  };
}
/** Luftzone, in der eine Armee kämpft: wo die meisten Brigaden stehen, Gefechte zählen dreifach. Bei einer Landung die Küste. */
export function luftzoneVon({ k, a }: Pick<S, "k" | "a">, armee: number): number {
  const x = a.armeen[armee];
  if (!x) return -1;
  if (landet(x)) return k.zone[x.ziel] as number;
  const je = new Map<number, number>();
  for (const t of Object.values(a.truppen)) {
    if (t[T.armee] !== armee || t[T.lage] === 2) continue;
    const z = k.zone[t[T.ort] as number] as number;
    je.set(z, (je.get(z) ?? 0) + (t[T.kampf] ? 3 : 1));
  }
  let best = x.anker >= 0 ? (k.zone[x.anker] as number) : -1;
  for (const [z, n] of je) if (n > (je.get(best) ?? 0)) best = z;
  return best;
}

// ---------- Auswahl für das Formular ----------

/** Geschwader für einen Auftrag: erst freie, dann nahe. Wer schon in einem Einsatz dieser Phase steht, kommt zuletzt. */
export function geschwaderFuer(s: S, auftrag: number, zone: number, besetzt: ReadonlySet<number>): [number, Geschwader][] {
  const mitte = s.k.zonen[zone]?.mitte;
  if (mitte === undefined) return [];
  const rang = ([n, g]: [number, Geschwader]) => (besetzt.has(n) ? 4 : 0) + (g.hand ? 2 : 0) + (g.auftrag === BEREIT ? 0 : 1);
  return eigeneGeschwader(s.a)
    .filter(([, g]) => kannFliegen(s, g, auftrag, zone))
    .sort((x, y) => rang(x) - rang(y) || kmZwischen(s.k, x[1].ort, mitte) - kmZwischen(s.k, y[1].ort, mitte) || x[0] - y[0]);
}
export function flottenFuer(s: S, auftrag: number, zone: number): { id: number; f: Flotte; km: number }[] {
  const l = eigeneFlotten(s.a);
  const km = seewegKm(
    s,
    l.map(([, f]) => f),
    zone,
    auftrag,
  );
  return l
    .map(([id, f], i) => ({ id, f, km: km[i] as number }))
    .filter((x) => x.km < Infinity)
    .sort((x, y) => x.km - y.km || x.id - y.id);
}
/** Verbände, die in dieser Phase schon in einem anderen Einsatz stehen */
export const besetztIn = (o: Operationssicht, phase: number, art: number, ohne: number) =>
  new Set((o.phasen[phase]?.einsaetze ?? []).flatMap((e) => (e.art === art && e.id !== ohne ? e.wer : [])));
/** Luftzonen, um die es in dieser Operation geht: Ziele und Standorte ihrer Armeen, dann Zonen, in denen gekämpft wird */
export function luftzonenFuer(s: S, o: Operationssicht, auch: number): number[] {
  const l = new Set<number>(auch >= 0 ? [auch] : []);
  for (const n of o.phasen.flatMap((p) => p.armeen)) {
    const x = s.a.armeen[n] ?? s.a.partner[n];
    if (x) for (const z of zieleVon(x)) l.add(s.k.zone[z] as number);
    const hier = luftzoneVon(s, n);
    if (hier >= 0) l.add(hier);
  }
  for (const z of Object.keys(s.a.himmel)) l.add(Number(z));
  return [...l].filter((z) => s.k.zonen[z]).slice(0, 20);
}
export function seezonenFuer(s: S, o: Operationssicht, auch: number): number[] {
  const l = new Set<number>(auch >= 0 ? [auch] : []);
  for (const n of o.phasen.flatMap((p) => p.armeen)) {
    const x = s.a.armeen[n] ?? s.a.partner[n];
    if (x && landet(x)) l.add(s.k.seezone[x.ziel] as number);
  }
  for (const z of Object.keys(s.a.meer)) l.add(Number(z));
  for (const [, f] of eigeneFlotten(s.a)) l.add(f.zone >= 0 ? f.zone : (s.k.seezone[f.hafen] as number));
  return [...l].filter((z) => s.k.seezonen[z]).slice(0, 20);
}
/** Was im Lager liegt und in keinem anderen Einsatz schon verplant ist */
export function freieWaffen(a: Pick<Ansicht, "heer" | "operationen">, ich: number, ohne = 0): number[] {
  return WAFFEN.map((_, i) => {
    let n = a.heer?.lager[DROHNE + i] ?? 0;
    for (const e of geplanteSchlaege(a, ich)) if (e.id !== ohne) n -= e.n[i] as number;
    return Math.max(0, n);
  });
}
const geplanteSchlaege = (a: Pick<Ansicht, "operationen">, ich: number) =>
  Object.values(a.operationen)
    .filter(offen)
    .flatMap((o) => o.phasen.flatMap((p) => p.einsaetze.filter((e) => e.staat === ich && e.art === E_SCHLAG && e.stand === WARTET)));

// ---------- Warnungen ----------

/** Was an einem Einsatz nicht aufgeht, bevor er beginnt. Auch für einen Entwurf, der noch nicht eingeplant ist. */
export function einsatzWarnungen(s: S, o: Operationssicht, nr: number, e: Entwurf, id: number, ich: number): string[] {
  const l: string[] = [];
  const { k, a } = s;
  if (e.art === E_SCHLAG) {
    if (e.ziel < 0 || !e.n.some((x) => x)) return l;
    const { stunden, km } = schlagzeit(s, e.ziel, e.n);
    const weit = e.n.flatMap((x, i) => (x && km > (spiel.fern.reichweite[i] as number) ? [waffe(i)] : []));
    if (weit.length) l.push(`Zu weit für ${weit.join(" und ")}: ${Math.round(km)} km.`);
    // Frühere Schläge bedienen sich zuerst
    let davor = true;
    let lager = WAFFEN.map((_, i) => a.heer?.lager[DROHNE + i] ?? 0);
    for (const x of geplanteSchlaege(a, ich)) {
      if (x.id === id) davor = false;
      else if (davor || !id) lager = lager.map((n, i) => Math.max(0, n - (x.n[i] as number)));
    }
    const fehlt = e.n.flatMap((x, i) => (x > (lager[i] as number) ? [`${x - (lager[i] as number)} ${waffe(i)}`] : []));
    if (fehlt.length) l.push(`Es fehlen ${fehlt.join(" und ")}. Was bis dahin nicht im Lager liegt, fliegt nicht mit.`);
    // Vor dem Start gilt der früheste Fall: Die Operation beginnt sofort
    const wartend = o.seit < 0;
    const um = beginntUm(wartend ? { ...o, seit: a.zeit.stunde } : o, nr);
    const bleibt = um < 0 ? e.nach : um + e.nach - a.zeit.stunde;
    if (bleibt < stunden)
      l.push(
        um < 0
          ? `Vorbereitung und Flug dauern ${stunden} Stunden und beginnen erst mit der Phase.`
          : wartend
            ? `Vorbereitung und Flug dauern ${stunden} Stunden. Beginnt ihr sofort, schlägt es ${stunden - bleibt} Stunden später ein.`
            : `Vorbereitung und Flug dauern ${stunden} Stunden, es schlägt ${stunden - bleibt} Stunden später ein.`,
      );
    return l;
  }
  if (e.art === E_LUFT) {
    const zone = e.folgt && a.armeen[e.folgt] ? luftzoneVon(s, e.folgt) : e.zone;
    if (!k.zonen[zone]) return l;
    const da = e.wer.flatMap((n) => a.geschwader[n] ?? []);
    const weg = da.filter((g) => !kannFliegen(s, g, e.auftrag, zone)).length;
    if (weg)
      l.push(
        weg === da.length
          ? `Kein gewähltes Geschwader reicht bis ${k.zonen[zone]?.name}.`
          : `${weg} von ${da.length} Geschwadern reichen nicht bis ${k.zonen[zone]?.name}.`,
      );
    return l;
  }
  if (!k.seezonen[e.zone]) return l;
  const da = e.wer.flatMap((n) => a.flotten[n] ?? []);
  const zu = seewegKm(s, da, e.zone, e.auftrag).filter((x) => x === Infinity).length;
  if (zu)
    l.push(
      zu === da.length
        ? `Keine gewählte Flotte kommt nach ${seename(k, e.zone)}. Der Seeweg ist gesperrt oder die Schiffe liegen in der Werft.`
        : `${zu} von ${da.length} Flotten kommen nicht nach ${seename(k, e.zone)}.`,
    );
  return l;
}
/** Landungen dieser Phase, denen der Seeweg oder die Seeherrschaft fehlt */
export function landungsWarnungen(s: S, o: Operationssicht, nr: number): { armee: number; text: string }[] {
  const { k, a } = s;
  return (o.phasen[nr]?.armeen ?? []).flatMap((n) => {
    const x = a.armeen[n];
    if (!x || !landet(x) || x.los || x.fertig >= 0) return [];
    const wer = `${x.name}, Landung bei ${wo(k, x.ziel)}`;
    const b = landungsbild(s, x.ziel, x.anker);
    if (!b) return { armee: n, text: `${wer}: Kein freier Seeweg führt dorthin.` };
    const vorteil = a.meer[b.zone]?.[0] ?? 0;
    if (vorteil >= spiel.see.landungAbVorteil * 100) return [];
    const flotte = o.phasen
      .slice(0, nr + 1)
      .some((p) =>
        p.einsaetze.some(
          (e) => e.art === E_SEE && e.stand < VORBEI && e.zone === b.zone && (e.auftrag === HERRSCHAFT || e.auftrag === DECKUNG),
        ),
      );
    if (flotte) return [];
    return {
      armee: n,
      text: x.erstSee
        ? `${wer}: Sie wartet auf die Seeherrschaft in ${seename(k, b.zone)}, aber dafür ist keine Flotte eingeplant.`
        : `${wer}: Ihr beherrscht ${seename(k, b.zone)} nicht. Plane eine Flotte ein oder lass sie auf die Seeherrschaft warten.`,
    };
  });
}
/** Alles, was vor dem Start einer Operation auffällt */
export function warnungen(s: S, o: Operationssicht, ich: number): string[] {
  return o.phasen.flatMap((p, nr) => [
    ...landungsWarnungen(s, o, nr).map((x) => x.text),
    ...p.einsaetze.flatMap((e) =>
      e.staat === ich && e.stand === WARTET ? einsatzWarnungen(s, o, nr, e, e.id, ich).map((x) => `${einsatzName(s, e)}: ${x}`) : [],
    ),
  ]);
}

// ---------- Karte ----------

const FARBE = ["#7fd2fb", "#ffb547", "#7f9cff"] as const;
/** Geplante und laufende Einsätze auf der Karte, dazu der Entwurf in der offenen Tafel */
export function planzeichen({ k, a }: { k: S["k"]; a: Pick<Ansicht, "operationen"> }, tafel: Tafel | null, ebene: string): Planzeichen[] {
  const l: Planzeichen[] = [];
  const entwurf = tafel?.art === "einsatz" ? tafel : null;
  const offene = entwurf?.operation ?? (tafel?.art === "operation" ? tafel.id : 0);
  const phase = entwurf?.phase ?? (tafel?.art === "operation" ? (tafel.phase ?? -1) : -1);
  const nimm = (e: Pick<Einsatz, "art" | "ziel" | "zone" | "auftrag">, nr: number, gewaehlt: boolean) => {
    const z = e.art === E_SCHLAG || (e.art === E_LUFT && e.ziel >= 0) ? e.ziel : e.art === E_LUFT ? (k.zonen[e.zone]?.mitte ?? -1) : -1;
    const ort = e.art === E_SEE ? k.seezonen[e.zone]?.mitte : z >= 0 ? ([breite(k, z), laenge(k, z)] as const) : undefined;
    if (!ort) return;
    const text = `Phase ${nr + 1}: ${e.art === E_SCHLAG ? "Fernschlag" : auftragText(e)}`;
    l.push({ ort, ziel: e.art === E_SCHLAG, farbe: FARBE[e.art] ?? FARBE[0], text, gewaehlt });
  };
  for (const [n, o] of Object.entries(a.operationen)) {
    if (!offen(o)) continue;
    const hier = offene === Number(n);
    o.phasen.forEach((p, nr) => {
      for (const e of p.einsaetze) {
        if (e.stand >= VORBEI || e.id === entwurf?.einsatz) continue;
        // Ohne offene Operation steht jedes Zeichen nur auf seiner eigenen Karte
        if (hier || ebene === (e.art === E_SEE ? "see" : "luft")) nimm(e, nr, hier && !entwurf && (phase < 0 || phase === nr));
      }
    });
  }
  if (entwurf) nimm(entwurf.entwurf, entwurf.phase, true);
  return l;
}
