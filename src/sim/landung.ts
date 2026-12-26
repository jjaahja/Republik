/** Landungen an feindlichen Küsten: sammeln im Hafen, übersetzen, Brückenkopf bilden. Der Kampf am Strand steht in kampf.ts. */
import { KEINE_SEE } from "../shared/karte.ts";
import { setzeWeg } from "./front.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { marschrecht } from "./front.ts";
import { type Route, schiffeEin, seeroute } from "./seewege.ts";
import { type Armee, AUF_SEE, type Brigade, LANDEN, LANDER, NORMAL, TRAEGER } from "./zustand.ts";

/** So viele Brigaden können die einsatzbereiten Landungsschiffe noch aufnehmen. `alle` zählt auch die in der Werft und auf See. */
export function landungsplatz(l: Lage, s: number, alle = false): number {
  let schiffe = 0;
  const i = LANDER - TRAEGER;
  for (const f of l.z.flotten) if (f.staat === s) schiffe += (f.schiffe[i] as number) + (alle ? (f.dock[i] as number) : 0);
  if (alle) return Math.floor(schiffe / l.r.c.see.landerJeBrigade);
  let unterwegs = 0;
  for (const b of l.jeStaat[s] ?? []) if (b.lage === AUF_SEE && b.befehl === LANDEN) unterwegs++;
  return Math.max(0, Math.floor(schiffe / l.r.c.see.landerJeBrigade) - unterwegs);
}
/** Eigener Hafen, von dem der kürzeste sichere Weg vor diese Küste führt */
export function waehleHafen(l: Lage, s: number, ziel: number, nahe: number): { hafen: number; route: Route } | null {
  const { k, see, netz } = l.r;
  if (k.seezone[ziel] === KEINE_SEE) return null;
  let best: { hafen: number; route: Route } | null = null;
  let min = Infinity;
  const jeZone = new Map<number, number>();
  for (const h of see.haefen) {
    if (l.darf(s, h) !== OFFEN) continue;
    const z = k.seezone[h] as number;
    const alt = jeZone.get(z);
    if (alt === undefined || netz.km(h, nahe) < netz.km(alt, nahe)) jeZone.set(z, h);
  }
  for (const h of jeZone.values()) {
    const route = seeroute(l, s, h, ziel);
    if (!route) continue;
    const w = (route.km + netz.km(h, nahe) * 0.5) / Math.max(0.05, route.sicher);
    if (w < min) {
      min = w;
      best = { hafen: h, route };
    }
  }
  return best;
}
/** Darf die Armee schon übersetzen? Auf Wunsch wartet sie, bis die eigene Seite vor der Küste die Oberhand hat. */
const beherrscht = (l: Lage, a: Armee) =>
  !a.erstSee || l.seevorteil(a.staat, l.r.k.seezone[a.ziel] as number) >= l.r.c.see.landungAbVorteil;
/** Eine Armee mit Landeauftrag: Wer im Hafen steht, geht an Bord, die anderen marschieren dorthin. */
export function ordneLandung(l: Lage, a: Armee, br: Brigade[]) {
  const { netz } = l.r;
  const an = waehleHafen(l, a.staat, a.ziel, a.anker);
  if (!an) return;
  a.anker = an.hafen;
  const bereit = br.filter((b) => b.lage === NORMAL && b.orga >= 0.6 && b.vorrat >= 0.5);
  const da = bereit.filter((b) => b.ort === an.hafen);
  const platz = landungsplatz(l, a.staat);
  // Nicht tröpfchenweise landen: erst los, wenn die erste Welle beisammen ist
  const welle = Math.min(platz, bereit.length);
  if (platz > 0 && beherrscht(l, a) && da.length >= Math.max(1, Math.ceil(welle * 0.8))) {
    for (const b of da.slice(0, platz)) schiffeEin(l, b, an.route, a.ziel, LANDEN);
    l.melde(a.staat, "see", `${a.name}: Die Landungstruppen sind auf dem Weg nach ${netz.ortsname(a.ziel)}.`, a.ziel);
  }
  netz.feld([an.hafen], marschrecht(l, a.staat), { ziele: br.map((b) => b.ort) });
  for (const b of br) if (b.lage === NORMAL && b.ort !== an.hafen && netz.dauer(b.ort) > 0) setzeWeg(b, netz.zurueck(b.ort));
}
/** Strand oder Hafen in feindlicher Hand, an dem man landen kann */
export const istStrand = (l: Lage, i: number) => l.r.k.seezone[i] !== KEINE_SEE;

/** Täglich: Brückenköpfe, die verloren sind oder Anschluss an das Netz gefunden haben, zählen nicht mehr. */
export function pflegeKoepfe(l: Lage, angebunden: (staat: number) => number[]) {
  const { z } = l;
  if (!z.koepfe.length) return;
  z.koepfe = z.koepfe.filter(([s, i]) => {
    if (l.staat(s).kapituliert || l.darf(s, i) !== OFFEN) return false;
    const { netz } = l.r;
    netz.feld(angebunden(s), marschrecht(l, s), { ziele: [i] });
    return netz.dauer(i) < 0;
  });
}
