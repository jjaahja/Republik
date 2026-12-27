/** Angriffsweise, Häuserkampf und Erfahrung im Gefecht. Jedes der drei lässt sich in der Konfiguration abschalten. */
import {
  abschnitte,
  BREITE_FRONT,
  offenheit,
  STOSSTRUPPS,
  wahlDesGenerals,
  WEISE_FREI,
  type Wirkung,
  wirkung,
} from "../shared/angriffsweise.ts";
import { grenze, r4 } from "./basis.ts";
import { haerte, type Lage } from "./lage.ts";
import { weichtAus } from "./verteidigung.ts";
import { rueckhalt } from "./vorgaben.ts";
import { type Brigade, DROHNENBAT, FRONTDROHNE, GES, GRA, RUECKZUG } from "./zustand.ts";

const STADT = 4;

export interface Weisen {
  je: Map<number, { weise: number; w: Wirkung }>;
  dichte: number;
  ausweicht: number;
  drohnen: boolean;
}
/** Womit jede beteiligte Armee angreift und was es ihr hier bringt. null, wenn abgeschaltet. */
export function weisen(
  l: Lage,
  m: number,
  an: number[],
  ab: number[],
  platz: number,
  breite: (b: Brigade) => number,
  deckung: (b: Brigade) => number,
): Weisen | null {
  const { c, k } = l.r;
  if (!c.angriffsweise.wirken) return null;
  const br = (n: number[]) => n.map((nr) => l.z.brigaden[nr] as Brigade);
  const gegner = br(ab).filter((b) => b.lage !== RUECKZUG);
  const teil = (f: (b: Brigade) => number) => (gegner.length ? gegner.reduce((n, b) => n + f(b), 0) / gegner.length : 0);
  const dichte = grenze(gegner.reduce((n, b) => n + breite(b), 0) / Math.max(1, platz), 0, 1);
  const ausweicht = teil((b) => (weichtAus(l, b) ? 1 : 0));
  const drohnen = gegner.some((b) => l.bat(b)[DROHNENBAT] > 0 && l.staat(b.staat).lager[FRONTDROHNE] > 0);
  const grab = teil(deckung);
  const jeArmee = new Map<number, Brigade[]>();
  for (const b of br(an)) {
    const x = jeArmee.get(b.armee);
    if (x) x.push(b);
    else jeArmee.set(b.armee, [b]);
  }
  const je: Weisen["je"] = new Map();
  for (const [id, truppe] of jeArmee) {
    const a = l.armeen.get(id);
    let menschen = 0;
    let hart = 0;
    let da = 0;
    let will = 0;
    for (const b of truppe) {
      menschen += b.menschen;
      hart += haerte(b) * b.menschen;
      da += Math.max(0, b.mat[GRA] - rueckhalt(l, a, b));
      will += b.mat[GES] * c.kampf.granatenKampf * c.angriffsweise.feuerwalze.granaten * 24;
    }
    const bild = {
      offen: offenheit(c, k.gelaende[m] as number),
      ...{ grab, dichte, ausweicht, drohnen: drohnen ? 1 : 0 },
      panzer: grenze(hart / Math.max(1, menschen) / c.angriffsweise.panzerVoll, 0, 1),
      granaten: will ? grenze(da / will, 0, 1) : 0,
    };
    const vorgabe = a ? (a.weiseBei[m] ?? a.weise) : BREITE_FRONT;
    const weise = vorgabe === WEISE_FREI ? wahlDesGenerals(c, bild, c.haeuserkampf.wirken && k.gelaende[m] === STADT) : vorgabe;
    if (a) a.weiseGilt = weise;
    je.set(id, { weise, w: wirkung(c, weise, bild) });
  }
  return { je, dichte, ausweicht, drohnen };
}
/** Tempo in unverteidigtes Feindgebiet: Kurz nach einem Gefecht zählt noch, wie die Armee dort angegriffen hat */
export function vormarsch(l: Lage, b: Brigade): number {
  const { angriffsweise: w } = l.r.c;
  if (!w.wirken || b.kampf < 0 || l.z.stunde - b.kampf > w.nachstossStunden) return 1;
  const g = l.armeen.get(b.armee)?.weiseGilt ?? BREITE_FRONT;
  return g === STOSSTRUPPS ? w.stosstrupps.vormarsch : g > STOSSTRUPPS + 1 ? w.panzerkeil.vormarsch : 1;
}

/** Zwischen Häusern helfen Panzer wenig, Stoßtrupps viel */
export function imHaeuserkampf(l: Lage, b: Brigade, m: number, weise: number | undefined): number {
  const { c, k } = l.r;
  const h = c.haeuserkampf;
  if (!h.wirken || k.gelaende[m] !== STADT) return 1;
  return (1 - h.panzer * grenze(haerte(b) / c.angriffsweise.panzerVoll, 0, 1)) * (weise === STOSSTRUPPS ? 1 + h.stosstrupps : 1);
}
/** In einer Großstadt lebt die Truppe auch von dem, was dort lagert */
export const ausStadtlagern = (l: Lage, b: Brigade): number =>
  l.r.c.haeuserkampf.wirken && l.r.k.gelaende[b.ort] === STADT ? l.r.c.haeuserkampf.vorrat : 1;
/** Verlorene und alle Abschnitte einer Großstadt, [0, 0] anderswo */
export function stadtstand(l: Lage, m: number): [number, number] {
  const { c, k } = l.r;
  if (!c.haeuserkampf.wirken || k.gelaende[m] !== STADT) return [0, 0];
  return [l.z.staedte.find((x) => x.zelle === m)?.weg ?? 0, abschnitte(c, k.bev[m] as number)];
}
/**
 * Statt zu weichen, ziehen sich die Verteidiger in den nächsten Abschnitt der Stadt zurück und sammeln sich dort.
 * Ohne Nachschub gelingt das kaum: Wer eine Stadt einschließt, verkürzt den Kampf.
 */
export function haeltAbschnitt(l: Lage, b: Brigade, m: number): boolean {
  const { z } = l;
  const [weg, alle] = stadtstand(l, m);
  if (weg >= alle || b.lage === RUECKZUG) return false;
  let s = z.staedte.find((x) => x.zelle === m);
  if (!s) z.staedte.push((s = { zelle: m, weg: 0, zuletzt: z.stunde }));
  s.weg++;
  s.zuletzt = z.stunde;
  for (let i = l.kopf[m] as number; i >= 0; i = l.naechste[i] as number) {
    const x = z.brigaden[i] as Brigade;
    if (x.lage === RUECKZUG || l.verfeindet(x.staat, b.staat)) continue;
    x.orga = r4(Math.min(1, x.orga + l.r.c.haeuserkampf.erholt * x.vorrat));
  }
  return true;
}
/** Wer eine umkämpfte Stadt nimmt, muss sie erst sichern: Alle Abschnitte zählen zunächst als verloren */
export function nimmStadt(l: Lage, m: number) {
  const { z } = l;
  const s = z.staedte.find((x) => x.zelle === m);
  if (s) Object.assign(s, { weg: stadtstand(l, m)[1], zuletzt: z.stunde });
}
/** Einmal am Tag: Ohne Kampf kommen verlorene Abschnitte nach und nach zurück. Vorgaben für beendete Gefechte entfallen. */
export function stadttag(l: Lage) {
  const { z } = l;
  const { zurueckStunden } = l.r.c.haeuserkampf;
  const kampf = new Set(z.gefechte.map((g) => g.zelle));
  if (z.staedte.length) {
    for (const s of z.staedte) {
      if (kampf.has(s.zelle)) s.zuletzt = Math.max(s.zuletzt, z.stunde - 1);
      else if (z.stunde - s.zuletzt >= zurueckStunden) [s.weg, s.zuletzt] = [s.weg - 1, z.stunde];
    }
    z.staedte = z.staedte.filter((s) => s.weg > 0);
  }
  for (const a of z.armeen) for (const m of Object.keys(a.weiseBei)) if (!kampf.has(Number(m))) delete a.weiseBei[m];
}

/** Erfahrene Brigaden kämpfen besser, mittlere wie bisher */
export const geuebt = (l: Lage, b: Brigade): number => {
  const { erfahrung: e } = l.r.c;
  return e.wirken ? 1 + e.wirkung * (b.erf - 0.5) * 2 : 1;
};
export function sammelt(l: Lage, b: Brigade) {
  const { erfahrung: e } = l.r.c;
  if (e.wirken) b.erf = r4(b.erf + (1 - b.erf) * e.lernenJeStunde);
}
/** Ersatz aus der Reserve verdünnt, was die Truppe gelernt hat */
export function verduenne(l: Lage, b: Brigade, neue: number) {
  const { erfahrung: e } = l.r.c;
  if (e.wirken && neue > 0) b.erf = r4((b.erf * b.menschen + e.neue * neue) / Math.max(1, b.menschen + neue));
}
