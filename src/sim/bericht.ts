/** Buch über laufende Operationen: Gelände, Verluste und was in den Gefechten den Ausschlag gab. Nur für Staaten, die ein Mensch führt. */
import { type ANGEHALTEN, BEENDET, type Bericht, ERREICHT, FAKTOREN } from "../shared/regeln.ts";
import { offen } from "../shared/operationen.ts";
import { r4 } from "./basis.ts";
import { vonHand } from "./befehle.ts";
import { aussichtPlan } from "./einschaetzung.ts";
import type { Lage } from "./lage.ts";
import type { Armee } from "./zustand.ts";

/** Der Angriff beginnt: Ab jetzt wird mitgeschrieben. Nach einer Pause geht der alte Bericht weiter. */
export function beginneBericht(l: Lage, a: Armee) {
  if (a.lauf || a.ziel < 0 || !vonHand(l, a.staat)) return;
  const x = aussichtPlan(l, a);
  a.lauf = {
    id: ++l.z.zaehler,
    staat: a.staat,
    armee: a.id,
    name: a.name,
    ziel: a.etappen.at(-1) ?? a.ziel,
    linie: a.linien[a.etappen.at(-1) ?? a.ziel] !== undefined,
    seit: l.z.stunde,
    bis: -1,
    ende: 0,
    etappen: a.erreicht + 1 + a.etappen.length,
    geschafft: a.erreicht,
    plus: 0,
    minus: 0,
    wir: 0,
    sie: 0,
    aussicht: x ? [Math.round(x.von * 100), Math.round(x.bis * 100), x.tage[0], x.tage[1]] : [],
    stunden: 0,
    faktoren: FAKTOREN.map(() => 0),
  };
}
/** Legt den Bericht ab und liefert seine Nummer, 0 ohne Bericht */
export function schliesseBericht(l: Lage, a: Armee, ende: typeof ERREICHT | typeof ANGEHALTEN | typeof BEENDET): number {
  const x = a.lauf;
  if (!x) return 0;
  a.lauf = null;
  const { z } = l;
  // Wer gleich wieder abbricht, hat nichts zu berichten
  if (!x.stunden && !x.plus && ende !== ERREICHT) return 0;
  const fertig: Bericht = { ...x, name: a.name, bis: z.stunde, ende, geschafft: a.erreicht, etappen: Math.max(x.etappen, a.erreicht) };
  const eigene = z.berichte.filter((y) => y.staat === a.staat);
  const alt = eigene.slice(0, Math.max(0, eigene.length + 1 - l.r.c.grenzen.berichteJeStaat));
  z.berichte = [...z.berichte.filter((y) => !alt.includes(y)), fertig];
  const o = z.operationen.find((y) => offen(y) && y.phasen.some((p) => p.armeen.includes(a.id)));
  if (o) o.summe = [o.summe[0] + x.plus, o.summe[1] + x.minus, o.summe[2] + x.wir, o.summe[3] + x.sie];
  return x.id;
}
/** Täglich: Operationen, die ohne Befehl endeten, etwa durch Frieden oder eine neue Aufgabe */
export function schliesseBerichte(l: Lage) {
  for (const a of l.z.armeen)
    if (a.lauf) {
      a.lauf.geschafft = a.erreicht;
      a.lauf.etappen = Math.max(a.lauf.etappen, a.erreicht + (a.ziel >= 0 ? 1 : 0) + a.etappen.length);
      if (!a.los && !a.pause && a.ab < 0) schliesseBericht(l, a, BEENDET);
    }
}
/** Verluste, die eine Armee dem Gegner zufügt */
export function trifft(l: Lage, armee: number, soldaten: number) {
  const x = l.armeen.get(armee)?.lauf;
  if (x) x.sie = r4(x.sie + soldaten);
}
