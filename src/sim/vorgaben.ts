/** Vorgaben je Armeegruppe und Armee: wann abgelöst wird, was ein Angriff kosten darf und wie viele Granaten liegen bleiben. */
import { ANGEHALTEN } from "../shared/regeln.ts";
import { ENDE, geltend, type Vorgabe } from "../shared/vorgaben.ts";
import { vonHand } from "./befehle.ts";
import type { Lage } from "./lage.ts";
import { halteAn, stoppe } from "./operation.ts";
import { type Armee, AUF_SEE, type Brigade, GES, GRA } from "./zustand.ts";

/** Was für diese Armee gilt, -1 = nichts vorgegeben */
export const gilt = (l: Lage, a: Armee): Vorgabe =>
  geltend(a.vorgabe, a.gruppe ? l.z.gruppen.find((g) => g.id === a.gruppe)?.vorgabe : undefined);

/** Kampffähigkeit, unter der eine Brigade hinter die Front geht */
export function abloesenAb(l: Lage, a: Armee): number {
  const x = gilt(l, a).abloesen;
  return x < 0 ? l.r.c.armee.abloesenUnter : x / 100;
}
/** Granaten, die eine Brigade zurückhält. Ohne Vorgabe gilt `sonst`. */
export function rueckhalt(l: Lage, a: Armee | undefined, b: Brigade, sonst = 0): number {
  const x = a ? gilt(l, a).granaten : -1;
  return Math.ceil((x < 0 ? sonst : x / 100) * b.mat[GES] * l.r.c.kampf.granatenJeGeschuetz);
}
export const ueberReserve = (l: Lage, a: Armee | undefined, b: Brigade, sonst = 0) => b.mat[GRA] > rueckhalt(l, a, b, sonst);

/** Zählt mit, was der laufende Angriff kostet, und hält ihn an der Verlustgrenze an. Stündlich, für die KI nur mit Grenze. */
export function haushalte(l: Lage, a: Armee) {
  if (!a.los) {
    if (!a.pause && a.anlauf[0]) a.anlauf = [0, 0];
    return;
  }
  if (!a.anlauf[0]) {
    if (gilt(l, a).verluste <= 0 && !vonHand(l, a.staat)) return;
    let n = 0;
    for (const b of l.jeArmee.get(a.id) ?? []) if (b.lage !== AUF_SEE) n += b.menschen;
    a.anlauf = [n, 0];
    a.ruhtBis = -1;
  }
  const { verluste, dann } = gilt(l, a);
  const [anfang, weg] = a.anlauf;
  if (verluste <= 0 || weg * 100 < anfang * verluste) return;
  const text = `${a.name}: ${verluste} % Verluste erreicht.`;
  if (dann === ENDE) {
    stoppe(l, a);
    l.melde(a.staat, "kampf", `${text} Der Angriff ist beendet.`, a.anker);
    const bericht = l.z.berichte.findLast((x) => x.armee === a.id && x.bis === l.z.stunde && x.ende === ANGEHALTEN);
    const meldung = l.staat(a.staat).meldungen.at(-1);
    if (bericht && meldung) meldung.bericht = bericht.id;
  } else {
    halteAn(l, a);
    a.pause = true;
    a.ruhtBis = l.z.stunde + l.r.c.angriff.verlustPause;
    l.melde(a.staat, "kampf", `${text} Der Angriff macht Pause.`, a.anker);
  }
}
/** Darf der Angriff nach der Pause weitergehen? Dann beginnt die Rechnung von vorn. */
export function ausgeruht(l: Lage, a: Armee): boolean {
  if (a.ruhtBis > l.z.stunde) return false;
  if (a.ruhtBis >= 0) Object.assign(a, { ruhtBis: -1, anlauf: [0, 0] });
  return true;
}
