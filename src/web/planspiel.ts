/**
 * Planspiel in der Oberfläche: startet die Läufe im Hintergrund, sammelt die Ergebnisse und fasst sie zusammen.
 * Die Simulation selbst lädt erst beim ersten Durchspielen.
 */
import { useSyncExternalStore } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Karte } from "../shared/karte.ts";
import { NEHMEN, UMGANG } from "../shared/umgang.ts";
import { ENDE, geltend, type Vorgabe } from "../shared/vorgaben.ts";
import { AUSGEFALLEN, E_SCHLAG, P_BEFEHL, P_STUNDEN, P_ZIELE } from "../shared/operationen.ts";
import type { Ansicht, ArmeeSicht, Operationssicht, Partnersicht } from "../sim/index.ts";
import { einsatzName, einsatzText } from "./einsatzlage.ts";
import { wo } from "./lage.ts";

export interface Lauf {
  /** Zellen, die die Seite wechseln, dazu als Bits die Tage, an denen das so ist */
  gewonnen: [number, number][];
  verloren: [number, number][];
  /** Genommene Ziele in Prozent (-1: ohne eigenes Ziel) und nach wie vielen Tagen alle fielen, sonst -1 */
  phasen: { stand: number; tag: number; begonnen: boolean }[];
  /** Eigene Gefallene */
  verluste: number;
  /** Phase und das Ziel, das am Ende noch offen war */
  offen: [number, number][];
}
export interface Auftrag {
  k: Karte;
  a: Ansicht;
  /** 0: die Operation, die mit `aktionen` entsteht */
  operation: number;
  /** Befehle, die vor dem ersten Spieltag ausgeführt werden */
  aktionen?: Aktion[];
  laeufe: number[];
}
/** Stand eines Plans, um zwei Fassungen zu vergleichen */
interface Planbild {
  phasen: { beginn: [number, number]; armeen: number[] }[];
  armeen: Record<
    number,
    {
      name: string;
      feuer: number;
      /** Wohin das Vorbereitungsfeuer und ein laufender Feuerbefehl gehen, leer: keine feste Stelle */
      feuerort: string;
      befehl: string;
      haltung: number;
      art: number;
      ziele: number[];
      linien: string;
      /** Orte, die eingeschlossen oder umgangen werden */
      umgang: [ort: string, wie: number][];
      /** Was für das Gefecht gilt, eigene Vorgabe oder die der Gruppe */
      vorgabe: Vorgabe | null;
    }
  >;
  /** Einsätze von Luftwaffe, Fernwaffen und Flotte nach ihrer Nummer */
  einsaetze: Record<number, { name: string; phase: number; nach: number; text: string; wer: string; schlag: boolean }>;
}
export interface Fassung {
  fuer: string;
  stunde: number;
  plan: Planbild;
  laeufe: Lauf[];
  /** Fehlt etwas, war das Gerät überfordert oder die Simulation ließ sich nicht laden */
  fehler: boolean;
  fertig: boolean;
}
interface Ablage {
  /** Neueste zuerst, höchstens zwei */
  fassungen: Record<number, readonly Fassung[]>;
  /** Tag und Fassung auf der Karte. Leer: keine Schattierung */
  karte: { operation: number; tag: number; fassung: number } | null;
}

let ablage: Ablage = { fassungen: {}, karte: null };
const hoerer = new Set<() => void>();
const setze = (x: Partial<Ablage>) => {
  ablage = { ...ablage, ...x };
  for (const h of hoerer) h();
};
const melde = (h: () => void) => {
  hoerer.add(h);
  return () => {
    hoerer.delete(h);
  };
};
export const usePlanspiel = () => useSyncExternalStore(melde, () => ablage);
export const zeigeAufKarte = (karte: Ablage["karte"]) => setze({ karte });

const einheit = (a: Pick<Ansicht, "armeen" | "partner">, n: number): ArmeeSicht | Partnersicht | undefined => a.armeen[n] ?? a.partner[n];
export type Planlage = Pick<Ansicht, "armeen" | "partner" | "linien" | "fuehrung" | "gruppen">;
export function planbild(k: Karte, o: Pick<Operationssicht, "phasen">, a: Planlage): Planbild {
  const armeen: Planbild["armeen"] = {};
  const einsaetze: Planbild["einsaetze"] = {};
  o.phasen.forEach((p, phase) => {
    for (const e of p.einsaetze) {
      if (e.stand === AUSGEFALLEN) continue;
      const { art, nach, wer } = e;
      einsaetze[e.id] = { name: einsatzName({ k, a }, e), phase, nach, text: einsatzText(e), wer: wer.join(), schlag: art === E_SCHLAG };
    }
  });
  for (const n of o.phasen.flatMap((p) => p.armeen)) {
    const x = einheit(a, n);
    if (!x) continue;
    const linien = a.linien[n]?.linien ?? (a.partner[n]?.linien || {});
    const eigen = a.armeen[n];
    const gruppe = a.gruppen.find((g) => g.id === eigen?.gruppe)?.vorgabe;
    const vorgabe = a.fuehrung[n]?.vorgabe;
    armeen[n] = {
      name: x.name,
      feuer: x.feuer,
      feuerort: eigen && x.feuer > 0 && eigen.feuerort >= 0 ? wo(k, eigen.feuerort) : "",
      befehl: eigen && eigen.feuerziel >= 0 ? wo(k, eigen.feuerziel) : "",
      vorgabe: vorgabe ? geltend(vorgabe, gruppe) : null,
      haltung: "haltung" in x ? x.haltung : 1,
      art: x.art,
      ziele: x.ziel < 0 ? [] : [x.ziel, ...x.etappen],
      linien: Object.values(linien)
        .map((l) => l.join())
        .join("/"),
      umgang: Object.entries(x.umgang).map(([z, u]) => [wo(k, Number(z)), u]),
    };
  }
  return { phasen: o.phasen.map((p) => ({ beginn: p.beginn, armeen: p.armeen })), armeen, einsaetze };
}

let lauft: (() => void) | null = null;
/** Hört auf zu rechnen. Was fertig ist, bleibt stehen. */
export function brichAb() {
  lauft?.();
  lauft = null;
}
/** Spielt die Operation im Hintergrund durch. Jeder fertige Lauf erscheint sofort im Ergebnis. */
export function spieleDurch(k: Karte, a: Ansicht, operation: number) {
  brichAb();
  const o = a.operationen[operation];
  if (!o) return;
  const plan = planbild(k, o, a);
  const fuer = JSON.stringify(plan);
  // Derselbe Plan noch einmal ersetzt seine alte Fassung, ein geänderter tritt daneben
  const andere = (ablage.fassungen[operation] ?? []).filter((x) => x.fuer !== fuer && x.laeufe.length);
  setze({ karte: { operation, tag: Math.min(7, spiel.planspiel.tage), fassung: 0 } });
  starte({ k, a, operation }, plan, (f) => {
    if (f) setze({ fassungen: { ...ablage.fassungen, [operation]: [f, ...andere].slice(0, 2) } });
    else setze({ fassungen: { ...ablage.fassungen, [operation]: andere }, karte: null });
  });
}
/** Unter dieser Nummer liegen Variante und Plan nebeneinander, in dieser Reihenfolge */
export const VERGLEICH = -1;
/** Was sich vergleichen lässt: die Ansicht mit dem Plan darin und die Befehle, die dorthin führen */
export interface Seite {
  bild: Planlage;
  operation: Pick<Operationssicht, "phasen">;
  aktionen: Aktion[];
}
/** Spielt Plan und Variante nacheinander durch, mit denselben Annahmen über den Gegner */
export function vergleiche(k: Karte, a: Ansicht, nummer: number, variante: Seite, plan: Seite) {
  brichAb();
  const leer = (s: Seite): Fassung => {
    const bild = planbild(k, s.operation, s.bild);
    return { fuer: JSON.stringify(bild), stunde: a.zeit.stunde, plan: bild, laeufe: [], fehler: false, fertig: false };
  };
  let l = [leer(variante), leer(plan)] as [Fassung, Fassung];
  setze({
    fassungen: { ...ablage.fassungen, [VERGLEICH]: l },
    karte: { operation: VERGLEICH, tag: Math.min(7, spiel.planspiel.tage), fassung: 0 },
  });
  const nimm = (i: 0 | 1, s: Seite, danach?: () => void) =>
    starte(
      { k, a, operation: nummer, aktionen: s.aktionen },
      l[i].plan,
      (f) => {
        if (!f) return vergissVergleich();
        l = i ? [l[0], f] : [f, l[1]];
        setze({ fassungen: { ...ablage.fassungen, [VERGLEICH]: l } });
      },
      danach,
    );
  nimm(1, plan, () => nimm(0, variante));
}
export function vergissVergleich() {
  const { [VERGLEICH]: _, ...fassungen } = ablage.fassungen;
  setze({ fassungen, karte: ablage.karte?.operation === VERGLEICH ? null : ablage.karte });
}
/** Rechnet alle Läufe eines Auftrags. `neu` bekommt jeden Zwischenstand, null heißt: abgebrochen, bevor es ein Ergebnis gab. */
function starte(auftrag: Omit<Auftrag, "laeufe">, plan: Planbild, neu: (f: Fassung | null) => void, danach?: () => void) {
  let f: Fassung = { fuer: JSON.stringify(plan), stunde: auftrag.a.zeit.stunde, plan, laeufe: [], fehler: false, fertig: false };
  const melde = (x: Partial<Fassung>) => {
    f = { ...f, ...x };
    neu(f);
  };
  melde({});
  const alle = Array.from({ length: spiel.planspiel.laeufe }, (_, i) => i);
  const kerne = navigator.hardwareConcurrency || 2;
  const zahl = Math.min(4, Math.max(1, Math.floor(kerne / 2)));
  const werker: Worker[] = [];
  let aus = false;
  lauft = () => {
    aus = true;
    for (const w of werker) w.terminate();
    if (f.fertig) return;
    if (f.laeufe.length) melde({ fertig: true });
    else neu(null);
  };
  const da = (l: Lauf) => {
    if (aus) return;
    const laeufe = [...f.laeufe, l];
    melde({ laeufe, fertig: laeufe.length >= alle.length });
    if (!f.fertig) return;
    brichAb();
    danach?.();
  };
  /** Ohne Hintergrundrechnung geht es hier weiter, in kleinen Schritten */
  const hier = async () => {
    for (const w of werker) w.terminate();
    if (aus) return;
    melde({ laeufe: [] });
    try {
      const { rechneHier } = await import("../probe/planspielwerk.ts");
      for (const nr of alle) {
        const l = await rechneHier({ ...auftrag, laeufe: [] }, nr, () => aus);
        if (!l) return;
        da(l);
      }
    } catch (e) {
      console.error(e);
      if (!aus) melde({ fehler: true, fertig: true });
    }
  };
  let umgestiegen = false;
  const steigeUm = () => {
    if (umgestiegen || aus) return;
    umgestiegen = true;
    void hier();
  };
  try {
    for (let i = 0; i < zahl; i++) {
      const w = new Worker(new URL("../probe/planspielwerker.ts", import.meta.url), { type: "module" });
      werker.push(w);
      w.onmessage = (e: MessageEvent<Lauf>) => da(e.data);
      w.onerror = steigeUm;
      w.postMessage({ ...auftrag, laeufe: alle.filter((n) => n % zahl === i) } satisfies Auftrag);
    }
  } catch {
    steigeUm();
  }
}

// ---------- Zusammenfassen ----------

const HALTUNG = ["vorsichtig", "normal", "entschlossen"];
const ART = ["ausgewogen", "Durchbruch", "breit", "fesseln", "Landung"];
const beginn = ([art, wert]: readonly [number, number]) =>
  art === P_ZIELE
    ? `bei ${wert} % der Ziele`
    : art === P_BEFEHL
      ? "auf Befehl"
      : `${wert} Stunden ${art === P_STUNDEN ? "nach der vorigen" : "nach dem Start"}`;
const stunde = (e: { schlag: boolean; phase: number; nach: number }) =>
  `${e.schlag ? "Einschlag" : "Beginn"} ${e.nach} Stunden nach dem Beginn von Phase ${e.phase + 1}`;
const VORGABEN = [
  ["abloesen", "Ablösen unter"],
  ["verluste", "Verlustgrenze"],
  ["dann", "an der Verlustgrenze"],
  ["granaten", "Granatenreserve"],
] as const;
const stufe = (f: keyof Vorgabe, x: number) =>
  f === "dann" ? (x === ENDE ? "Angriff beenden" : "Pause machen") : x < 0 ? "wie üblich" : f === "verluste" && !x ? "keine" : `${x} %`;
/** Was sich zwischen zwei Fassungen eines Plans geändert hat, in kurzen Sätzen */
export function unterschiede(alt: Planbild, neu: Planbild): string[] {
  const l: string[] = [];
  neu.phasen.forEach((p, i) => {
    const q = alt.phasen[i];
    if (i && q && (q.beginn[0] !== p.beginn[0] || q.beginn[1] !== p.beginn[1]))
      l.push(`Phase ${i + 1} beginnt ${beginn(p.beginn)}, vorher ${beginn(q.beginn)}.`);
  });
  const phase = (x: Planbild, n: string) => x.phasen.findIndex((p) => p.armeen.includes(Number(n))) + 1;
  for (const [n, y] of Object.entries(neu.armeen)) {
    const x = alt.armeen[Number(n)];
    const [vor, jetzt] = [phase(alt, n), phase(neu, n)];
    if (!x) {
      l.push(`${y.name} ist neu dabei.`);
      continue;
    }
    if (vor !== jetzt) l.push(`${y.name} greift in Phase ${jetzt} an, vorher in Phase ${vor}.`);
    if (x.feuer !== y.feuer) l.push(`${y.name}: ${y.feuer} Stunden Vorbereitungsfeuer, vorher ${x.feuer}.`);
    if (x.feuerort !== y.feuerort)
      l.push(`${y.name}: Vorbereitungsfeuer auf ${y.feuerort || "die ganze Front"}, vorher auf ${x.feuerort || "die ganze Front"}.`);
    if (x.befehl !== y.befehl) l.push(y.befehl ? `${y.name}: Feuer auf ${y.befehl}.` : `${y.name}: kein Feuer mehr auf ${x.befehl}.`);
    if (x.vorgabe && y.vorgabe)
      for (const [f, name] of VORGABEN) {
        const [vorher, nun] = [x.vorgabe[f], y.vorgabe[f]];
        if (vorher !== nun) l.push(`${y.name}: ${name} ${stufe(f, nun)}, vorher ${stufe(f, vorher)}.`);
      }
    if (x.haltung !== y.haltung) l.push(`${y.name}: Haltung ${HALTUNG[y.haltung]}, vorher ${HALTUNG[x.haltung]}.`);
    if (x.art !== y.art) l.push(`${y.name}: Angriffsart ${ART[y.art]}, vorher ${ART[x.art]}.`);
    if (x.ziele.join() !== y.ziele.join() || x.linien !== y.linien) l.push(`${y.name} hat andere Ziele.`);
    for (const ort of new Set([...x.umgang, ...y.umgang].map(([o]) => o))) {
      const [vorher, nun] = [x, y].map((q) => q.umgang.find(([o]) => o === ort)?.[1] ?? NEHMEN) as [number, number];
      if (vorher !== nun) l.push(`${y.name}: ${ort} ${UMGANG[nun]?.name.toLowerCase()}, vorher ${UMGANG[vorher]?.name.toLowerCase()}.`);
    }
  }
  for (const [n, x] of Object.entries(alt.armeen)) if (!neu.armeen[Number(n)]) l.push(`${x.name} ist nicht mehr dabei.`);
  for (const [n, y] of Object.entries(neu.einsaetze)) {
    const x = alt.einsaetze[Number(n)];
    if (!x) l.push(`Mit ${y.name} in Phase ${y.phase + 1}, vorher ohne.`);
    else {
      if (x.name !== y.name) l.push(`${y.name} statt ${x.name}.`);
      if (x.phase !== y.phase || x.nach !== y.nach)
        l.push(`${y.name}: ${stunde(y)}, vorher ${x.phase === y.phase ? `nach ${x.nach} Stunden` : stunde(x)}.`);
      if (x.text !== y.text) l.push(`${y.name}: ${y.text}, vorher ${x.text}.`);
      else if (x.wer !== y.wer) l.push(`${y.name}: andere ${y.text.includes("Flotte") ? "Flotten" : "Geschwader"}.`);
    }
  }
  for (const [n, x] of Object.entries(alt.einsaetze)) if (!neu.einsaetze[Number(n)]) l.push(`Ohne ${x.name}.`);
  return l;
}

const teil = (l: readonly number[], t: number) => {
  const s = [...l].sort((x, y) => x - y);
  return s[Math.round(t * (s.length - 1))] as number;
};
export interface Zusammenfassung {
  laeufe: number;
  /** Je Phase: wie oft sie überhaupt begann, wie oft alle Ziele fielen (-1 ohne eigenes Ziel), Spanne der Tage dafür, häufigster Ort, an dem es nicht weiterging */
  phasen: { beginnt: number; gelingt: number; tage: [number, number] | null; stecktVor: [number, number] | null }[];
  /** Eigene Gefallene. Die Läufe streuen weniger als die Wirklichkeit, deshalb ist die Spanne um einen gemessenen Faktor weiter */
  verluste: [number, number];
  /** Gewonnene minus verlorene Zellen am letzten Tag, dieselbe Spanne */
  gelaende: [number, number];
}
/** `ort` fasst Zellen zusammen, die für den Spieler derselbe Ort sind */
export function fasse(laeufe: readonly Lauf[], tage: number, ort: (zelle: number) => string | number = (x) => x): Zusammenfassung {
  const spanne = (l: readonly number[]): [number, number] => [teil(l, 0.1), teil(l, 0.9)];
  const [unten, oben] = spanne(laeufe.map((l) => l.verluste));
  const am = (l: Lauf["gewonnen"], tag: number) => l.filter(([, b]) => b & (1 << tag)).length;
  return {
    laeufe: laeufe.length,
    phasen: (laeufe[0]?.phasen ?? []).map((_, i) => {
      const alle = laeufe.map((l) => l.phasen[i]).filter((x) => x !== undefined);
      const ohne = alle.every((x) => x.stand < 0);
      const fertig = alle.filter((x) => x.stand === 100);
      const orte = new Map<string | number, [number, number]>();
      for (const l of laeufe)
        for (const [was, zelle] of new Map(l.offen.filter(([p]) => p === i).map(([, z]) => [ort(z), z]))) {
          const x = orte.get(was);
          orte.set(was, [zelle, (x?.[1] ?? 0) + 1]);
        }
      const vor = [...orte.values()].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0];
      return {
        beginnt: alle.filter((x) => x.begonnen).length,
        gelingt: ohne ? -1 : fertig.length,
        tage: fertig.length ? spanne(fertig.map((x) => Math.max(0, x.tag))) : null,
        stecktVor: vor ?? null,
      };
    }),
    verluste: [unten / spiel.planspiel.verlustSpanne, oben * spiel.planspiel.verlustSpanne],
    gelaende: spanne(laeufe.map((l) => am(l.gewonnen, tage - 1) - am(l.verloren, tage - 1))),
  };
}
/** Stufen der Schattierung: So oft fällt eine Zelle mindestens */
export const STUFEN = [0.1, 0.35, 0.65, 0.9] as const;
/** Je Zelle 0 = unverändert, 1 bis 4 = gewonnen, 5 bis 8 = verloren, jeweils nach STUFEN */
export function schattierung(laeufe: readonly Lauf[], tag: number, n: number): Uint8Array {
  const f = new Uint8Array(n);
  if (!laeufe.length) return f;
  for (const [was, ab] of [
    ["gewonnen", 0],
    ["verloren", 4],
  ] as const) {
    const oft = new Map<number, number>();
    for (const l of laeufe) for (const [i, b] of l[was]) if (b & (1 << (tag - 1))) oft.set(i, (oft.get(i) ?? 0) + 1);
    for (const [i, x] of oft) {
      const stufe = STUFEN.findLastIndex((s) => x / laeufe.length >= s);
      if (stufe >= 0) f[i] = ab + stufe + 1;
    }
  }
  return f;
}
