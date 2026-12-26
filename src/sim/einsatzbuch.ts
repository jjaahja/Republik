/** Was sich aus den Einsätzen der Operationen ablesen und in ihnen festhalten lässt. Ohne weitere Abhängigkeiten, damit Luft und See es nutzen können. */
import { E_SCHLAG, type Einsatz, LAEUFT, offen, VORBEI, WARTET } from "../shared/operationen.ts";
import type { Lage } from "./lage.ts";

/** Wer Geschwader und Flotten führt */
export const VOM_STAB = 0;
export const VON_HAND = 1;
export const VON_OPERATION = 2;

/** Drohnen, Marschflugkörper und Raketen, die für noch nicht gestartete Fernschläge eingeplant sind */
export function vorgemerkt(l: Lage, s: number): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  for (const o of l.z.operationen)
    if (offen(o))
      for (const p of o.phasen)
        for (const e of p.einsaetze)
          if (e.staat === s && e.art === E_SCHLAG && e.stand === WARTET) for (const i of [0, 1, 2] as const) n[i] += e.n[i];
  return n;
}
/** Verlorene Flugzeuge oder Schiffe zählen für den Einsatz, der sie gerade führt */
export function bucheVerlust(l: Lage, art: number, wer: { id: number; staat: number; hand: number }, zahl: number) {
  if (wer.hand !== VON_OPERATION || !zahl) return;
  for (const o of l.z.operationen)
    if (offen(o))
      for (const p of o.phasen)
        for (const e of p.einsaetze)
          if (e.art === art && e.stand === LAEUFT && e.staat === wer.staat && e.wer.includes(wer.id)) {
            e.bilanz = [e.bilanz[0] + zahl, 0];
            return;
          }
}
/** Hält fest, wie viele Waffen eines geplanten Fernschlags durchkamen. Auch die Operation kann inzwischen beendet sein. */
export function bucheEinschlag(l: Lage, einsatz: number, durch: number) {
  const da = (e: Einsatz) => e.id === einsatz;
  for (const o of l.z.operationen)
    for (const p of o.phasen) {
      const e = p.einsaetze.find(da);
      if (!e) continue;
      e.stand = VORBEI;
      e.bilanz = [e.bilanz[0], durch];
      return;
    }
}
