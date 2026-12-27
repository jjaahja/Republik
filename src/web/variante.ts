/**
 * Variante: eine Kopie des Plans, die nur in diesem Browser liegt. Befehle an sie laufen durch dieselben Regeln wie auf dem Server,
 * auf einem Nachbau der eigenen Ansicht. Erst „Diese Variante nehmen“ schickt sie ab.
 */
import { useSyncExternalStore } from "react";
import type { Aktion, Planstand } from "../shared/aktionen.ts";
import type { Karte } from "../shared/karte.ts";
import { offen } from "../shared/operationen.ts";
import { NEHMEN, UMGEHEN } from "../shared/umgang.ts";
import type { Ansicht, Operationssicht } from "../sim/index.ts";
import { hatPlan } from "./plan.ts";
import { mitStaenden, planbefehle, standVon, zielgrund } from "./planung.ts";
import { wo } from "./lage.ts";

type Bild = { k: Karte; a: Ansicht; seiten: Uint8Array };
export interface Variante {
  /** Wem sie gehört. Wer den Staat wechselt, hat keine mehr. */
  wer: string;
  /** Operation, deren Phasen dazugehören, 0 ohne */
  operation: number;
  /** Pläne der kopierten Armeen und aller, die hier geändert wurden */
  staende: Planstand[];
  /** Änderungen an den Phasen, in ihrer Reihenfolge */
  befehle: Aktion[];
  /** So stünden die Phasen danach */
  phasen: Operationssicht["phasen"] | null;
  /** Phasen im echten Plan, als die Variante entstand */
  vorher: string;
  /** Anteil der Vorbereitung, der nach dem Wechsel bliebe, je Armee */
  bleibt: Record<number, number>;
  /** Spielstunde, in der sie entstand */
  stunde: number;
}
const ERLAUBT = new Set<Aktion["typ"]>([
  "plan.setzen",
  "plan.linie",
  "plan.stand",
  "plan.zange",
  "plan.rueckfall",
  "operation.zuteilen",
  "operation.beginn",
]);
const gleich = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
const phasenbild = (a: Pick<Ansicht, "operationen">, operation: number) =>
  JSON.stringify(a.operationen[operation]?.phasen.map((p) => [p.armeen, p.beginn]) ?? null);

/** Kopiert den Plan dieser Armeen, mit ihrer Operation auch den aller anderen darin */
export function kopiere(a: Ansicht, armeen: readonly number[], operation: number): Variante | null {
  const o = a.operationen[operation];
  const mit = o && offen(o) && o.phasen.some((p) => p.armeen.some((n) => armeen.includes(n)));
  const wer = [...new Set([...armeen, ...(mit ? o.phasen.flatMap((p) => p.armeen) : [])])];
  const staende = wer.flatMap((n) => standVon(a, n) ?? []);
  if (!wer.some((n) => a.armeen[n] && hatPlan(a.armeen[n]))) return null;
  return {
    wer: `${a.ich.id}/${a.ich.staat}`,
    operation: mit ? operation : 0,
    staende,
    befehle: [],
    phasen: null,
    vorher: phasenbild(a, mit ? operation : 0),
    bleibt: {},
    stunde: a.zeit.stunde,
  };
}
export interface Pruefung {
  befehle: Aktion[];
  /** Was sich seitdem geändert hat und darum aus der Variante fällt */
  weg: string[];
}
/** Die Befehle, die aus dem heutigen Plan die Variante machen. Prüft dabei jedes Ziel neu. */
export function pruefe(s: Bild, v: Variante): Pruefung {
  const weg: string[] = [];
  const staende: Planstand[] = [];
  for (const p of v.staende) {
    const x = s.a.armeen[p.armee];
    const jetzt = standVon(s.a, p.armee);
    if (!x || !jetzt) {
      weg.push(x ? `${x.name} lässt sich gerade nicht umplanen.` : "Eine Armee aus der Variante gibt es nicht mehr.");
      continue;
    }
    const alt = new Set(p.ziele.filter((z) => zielgrund(s, z, [p.armee])));
    for (const z of alt) weg.push(`${x.name}: ${wo(s.k, z)} fällt weg. ${zielgrund(s, z, [p.armee])}`);
    const ziele = p.ziele.filter((z) => !alt.has(z));
    const neu: Planstand = {
      ...p,
      ziele,
      linien: p.linien.filter(([z]) => !alt.has(z)),
      umgang: p.umgang
        .map(([z, u]) => [z, u === UMGEHEN && z === ziele.at(-1) ? NEHMEN : u] as [number, number])
        .filter(([z, u]) => !alt.has(z) && u !== NEHMEN),
    };
    if (!gleich(neu, jetzt)) staende.push(neu);
  }
  const phasen = v.befehle.length > 0 && phasenbild(s.a, v.operation) === v.vorher;
  if (v.befehle.length && !phasen)
    weg.push("Die Phasen der Operation haben sich inzwischen geändert. Die Variante übernimmt nur ihre Ziele und Linien.");
  return { befehle: [...(staende.length ? planbefehle(staende) : []), ...(phasen ? v.befehle : [])], weg };
}
/** Die Ansicht, als gälte die Variante schon */
export function mitVariante(a: Ansicht, v: Variante): Ansicht {
  const neu = mitStaenden(a, v.staende);
  const armeen = { ...neu.armeen };
  for (const [n, teil] of Object.entries(v.bleibt)) if (armeen[n]) armeen[n] = { ...armeen[n], plan: armeen[n].plan * teil };
  const o = a.operationen[v.operation];
  const phasen = o && v.phasen && phasenbild(a, v.operation) === v.vorher ? { ...o, phasen: v.phasen } : o;
  return { ...neu, armeen, operationen: phasen ? { ...a.operationen, [v.operation]: phasen } : a.operationen };
}
/** Was nach dem Befehl gilt. `danach` ist die Ansicht des Nachbaus. */
export function uebernimm(a: Ansicht, v: Variante, aktion: Aktion, danach: Ansicht): Variante {
  const dabei = new Set(v.staende.map((x) => x.armee));
  const staende: Planstand[] = [];
  const bleibt: Variante["bleibt"] = {};
  for (const [n, x] of Object.entries(danach.armeen)) {
    const nr = Number(n);
    const neu = standVon(danach, nr);
    if (!neu || !a.armeen[nr]) continue;
    const alt = standVon(a, nr);
    if (!dabei.has(nr) && gleich(neu, alt)) continue;
    staende.push(neu);
    if (!gleich(neu, alt)) bleibt[nr] = Math.min(1, x.plan / Math.max(1e-6, a.armeen[nr].plan));
  }
  const phase = aktion.typ.startsWith("operation.");
  return {
    ...v,
    staende,
    bleibt,
    befehle: phase ? [...v.befehle, aktion] : v.befehle,
    phasen: phase ? (danach.operationen[v.operation]?.phasen ?? null) : v.phasen,
  };
}
export const NUR_PLAN = "In der Variante änderst du nur Ziele, Linien und Phasen. Alles andere gilt für beide Fassungen.";
/** Warum dieser Befehl in der Variante nicht geht, leer wenn doch */
export function gesperrt(v: Variante, x: Aktion): string {
  if (x.typ === "operation.neu") return "Lege die Phasen zuerst in deinem Plan an und kopiere ihn dann.";
  if (!ERLAUBT.has(x.typ)) return NUR_PLAN;
  if ("operation" in x && x.operation !== v.operation) return "Die Variante gehört zu einer anderen Operation.";
  return "";
}

interface Ablage {
  v: Variante | null;
  davor: number;
  danach: number;
}
class Variantenablage {
  stand: Ablage = { v: null, davor: 0, danach: 0 };
  private davor: Variante[] = [];
  private danach: Variante[] = [];
  private hoerer = new Set<() => void>();
  abonniere = (f: () => void) => {
    this.hoerer.add(f);
    return () => void this.hoerer.delete(f);
  };
  private setze(v: Variante | null) {
    this.stand = { v, davor: this.davor.length, danach: this.danach.length };
    for (const h of this.hoerer) h();
  }
  /** Neu anlegen oder verwerfen */
  lege(v: Variante | null) {
    this.davor = [];
    this.danach = [];
    this.setze(v);
  }
  aendere(v: Variante) {
    if (this.stand.v) this.davor.push(this.stand.v);
    this.danach = [];
    this.setze(v);
  }
  zurueck = () => this.gehe(this.davor, this.danach);
  vor = () => this.gehe(this.danach, this.davor);
  private gehe(von: Variante[], nach: Variante[]) {
    const v = von.pop();
    if (!v || !this.stand.v) return;
    nach.push(this.stand.v);
    this.setze(v);
  }
}
export const variante = new Variantenablage();
export const useVariante = () => useSyncExternalStore(variante.abonniere, () => variante.stand);
/** Die Variante dieses Spielers, wenn es eine gibt */
export const meine = (v: Variante | null, a: Pick<Ansicht, "ich">) => (v?.wer === `${a.ich.id}/${a.ich.staat}` ? v : null);

/** Führt einen Befehl an der Variante aus statt auf dem Server */
export async function befiehl(s: Bild, aktion: Aktion): Promise<{ ok: boolean; text: string | null }> {
  const { v } = variante.stand;
  if (!v) return { ok: false, text: null };
  const grund = gesperrt(v, aktion);
  if (grund) return { ok: false, text: grund };
  try {
    const { wendeAn } = await import("../probe/planspielwerk.ts");
    // Die Regeln prüfen gegen den Stand der Variante, also zuerst alles bisherige
    const r = wendeAn(s.k, s.a, [...pruefe(s, v).befehle, aktion]);
    if (typeof r === "string") return { ok: false, text: r };
    if (variante.stand.v === v) variante.aendere(uebernimm(s.a, v, aktion, r));
    return { ok: true, text: null };
  } catch (e) {
    console.error(e);
    return { ok: false, text: "Die Regeln für die Variante ließen sich nicht laden. Lade die Seite neu und versuche es noch einmal." };
  }
}
