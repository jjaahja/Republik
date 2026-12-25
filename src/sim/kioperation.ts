/** Wie die KI Kräfte bündelt: Schwerpunkt, Eingreifreserve, Zange, Kessel. Bündelung und Reserve gehören zusammen, sonst reißt die eigene Front. */
import { ANGRIFF } from "../shared/generaele.ts";
import { Spielfehler } from "./basis.ts";
import { tausche } from "./generaele.ts";
import { entsetze, kesselOrt, kmZurFront, raeume, starteAusbruch } from "./kessel.ts";
import { FEIND, type Lage } from "./lage.ts";
import { streiche } from "./operation.ts";
import { entbehrlich } from "./schwerpunkt.ts";
import { type Armee, AUF_SEE, type Gruppe, type Kessel } from "./zustand.ts";
import { planeZange } from "./zange.ts";

const NAME = "Schwerpunkt";
/** Gehört der Staat jemandem, auch wenn ihn gerade die KI vertritt? Gruppen, Generäle und Verteidigungsart findet der dann unverändert wieder. */
export const mensch = (l: Lage, s: number) => Object.values(l.z.spieler).some((x) => x.staat === l.r.k.staaten[s]?.id);

export interface Kraefte {
  /** Geschätzte Überlegenheit rund um den Ankerpunkt */
  q: number;
  wir: number;
  sie: number;
  /** Zellen mit gemeldetem Feind */
  felder: number;
}
/** Kräfte im Umkreis einer Armee. Vom Gegner zählt nur, was die Aufklärung meldet, nie der wahre Bestand. */
export function kraefte(l: Lage, a: Armee): Kraefte {
  const { c, netz } = l.r;
  let wir = 0;
  for (const b of l.jeStaat[a.staat] ?? []) {
    if (b.lage === AUF_SEE || l.tot.has(b) || netz.km(b.ort, a.anker) > c.armee.kmVonFrontAnker) continue;
    wir += b.menschen * (0.5 + 0.5 * b.vorrat) * (1 + (b.mat[2] + b.mat[1] / 3) / 100);
  }
  let sie = 0;
  let guete = 0;
  let felder = 0;
  for (const [i, x] of Object.entries(l.staat(a.staat).sichtungen)) {
    if (!l.verfeindet(a.staat, x[1]) || netz.km(Number(i), a.anker) > c.armee.kmVonFrontAnker) continue;
    sie += x[3];
    guete += l.guete(x[1]) * x[3];
    felder++;
  }
  const g = sie ? guete / sie : 50;
  const q =
    (wir * (1 + (c.kampf.gueteAnteil * (l.guete(a.staat) - 50)) / 100)) /
    Math.max(4000, sie * 1.15 * (1 + (c.kampf.gueteAnteil * (g - 50)) / 100));
  return { q, wir, sie, felder };
}
/** Ab dieser Überlegenheit greift die KI an. Wer den Krieg begann, wagt mehr. */
export function angriffAb(l: Lage, s: number): number {
  const { ki } = l.r.c;
  return ki.angriffAb * (l.z.kriege.some((w) => w.a.includes(s)) ? ki.eiferAngreifer : 1);
}

/**
 * Lohnt sich ein Schwerpunkt? Gewählt wird die Armee, die mit allem, was die anderen entbehren können, am klarsten überlegen wäre.
 * Einmal gewählt, bleibt er mindestens bis zur nächsten Prüfung.
 */
export function waehleSchwerpunkt(l: Lage, s: number, an: readonly Armee[]): Armee | undefined {
  const { ki, operation } = l.r.c;
  let g = l.z.gruppen.find((x) => x.staat === s && x.name === NAME);
  if (!ki.buendelt || an.length < 2 || mensch(l, s)) {
    if (g) g.schwer = 0;
    return undefined;
  }
  const jetzt = g && an.find((a) => a.id === g?.schwer);
  const pruefen = (Math.floor(l.z.stunde / 24) + s) % ki.schwerpunktTage === 0;
  if (jetzt && (jetzt.los || !pruefen)) return einteile(g as Gruppe, an, jetzt);
  if (!jetzt && !pruefen) return undefined;
  const frei = entbehrlich(l, s, an);
  const zahl = an.map((a) => l.jeArmee.get(a.id)?.length ?? 0);
  const alle = zahl.reduce((x, y) => x + y, 0);
  const soll = Math.ceil(alle * (operation.anteil[ki.schwerpunktStufe] as number));
  let best: Armee | undefined;
  let wert = angriffAb(l, s) * ki.schwerpunktAb;
  an.forEach((a, j) => {
    const x = kraefte(l, a);
    const andere = frei.reduce((n, f, i) => n + (i === j ? 0 : f), 0);
    const dazu = Math.max(0, Math.min(andere, soll - (zahl[j] as number)));
    const je = x.wir / Math.max(1, zahl[j] as number);
    const q = x.wir ? (x.q * (x.wir + dazu * Math.min(je, 6000))) / x.wir : 0;
    if (q > wert) {
      wert = q;
      best = a;
    }
  });
  if (!best) {
    if (g) g.schwer = 0;
    return undefined;
  }
  if (!g) {
    if (l.z.gruppen.filter((x) => x.staat === s).length >= l.r.c.grenzen.gruppenJeStaat) return undefined;
    g = { id: ++l.z.zaehler, staat: s, name: NAME, schwer: 0, stufe: 0 };
    l.z.gruppen.push(g);
  }
  if (ki.tauschtGeneraele && g.schwer !== best.id) holeAngreifer(l, best);
  Object.assign(g, { schwer: best.id, stufe: ki.schwerpunktStufe });
  return einteile(g, an, best);
}
/** Den Schwerpunkt führt, wer angreifen kann. Getauscht wird nur mit Armeen, die gerade nicht angreifen. */
function holeAngreifer(l: Lage, a: Armee) {
  if (a.los || a.general.eigen.includes(ANGRIFF)) return;
  const besser = l.z.armeen
    .filter((x) => x.staat === a.staat && !x.los && x.general.ab <= l.z.stunde && x.general.eigen.includes(ANGRIFF))
    .sort((x, y) => y.general.erf - x.general.erf || x.id - y.id)[0];
  if (besser) tausche(l, a, besser);
}
function einteile(g: Gruppe, an: readonly Armee[], schwer: Armee): Armee {
  for (const a of an) a.gruppe = g.id;
  return schwer;
}

/** Hinter dem gefährdetsten Abschnitt steht eine Armee bereit, sobald genug andere die Front halten */
export function stelleReserve(l: Lage, s: number, front: readonly number[], an: Armee[], schwer: Armee | undefined): Armee[] {
  const { ki, armee } = l.r.c;
  const { netz } = l.r;
  let reserve = l.z.armeen.find((a) => a.staat === s && a.auftrag === "eingreif" && (l.jeArmee.get(a.id)?.length ?? 0) > 0);
  if (!ki.haeltReserve || an.length + (reserve ? 1 : 0) < ki.reserveAbArmeen) {
    if (reserve && !ki.haeltReserve) reserve.auftrag = "front";
    return an;
  }
  if (!reserve) {
    const zahl = (a: Armee) => l.jeArmee.get(a.id)?.length ?? 0;
    const frei = an.filter((a) => a !== schwer && !a.los && !a.raeumt && !a.entsetzt && zahl(a) >= 3);
    if (!frei.length) return an;
    reserve = frei.reduce((p, q) => (zahl(q) < zahl(p) ? q : p));
    streiche(reserve);
    Object.assign(reserve, { auftrag: "eingreif", gegner: -1 });
    for (const b of l.jeArmee.get(reserve.id) ?? []) b.posten = -1;
  }
  // Wo steht dem Gegner am wenigsten gegenüber? Nur wöchentlich umstellen, sonst ist die Reserve dauernd unterwegs
  if ((Math.floor(l.z.stunde / 24) + s) % 7 === 0 || !front.some((i) => netz.km(i, (reserve as Armee).anker) < armee.kmVonFrontAnker)) {
    let best = -1;
    let not = -1;
    for (const a of an) {
      if (a === reserve) continue;
      const x = kraefte(l, a);
      const w = x.sie / Math.max(2000, x.wir);
      if (w > not) {
        not = w;
        best = a.anker;
      }
    }
    if (best >= 0) reserve.anker = best;
  }
  return an.filter((a) => a !== reserve);
}

/** Zweite Armee für eine Zange: steht weit genug daneben, ist selbst stark genug und erreicht dasselbe Ziel */
export function sucheZange(l: Lage, a: Armee, ziel: number): boolean {
  const { ki, operation } = l.r.c;
  const { netz } = l.r;
  if (!ki.zange || netz.km(a.anker, ziel) > ki.zangeKm) return false;
  const ab = angriffAb(l, a.staat) * ki.zangeAb;
  if (kraefte(l, a).q < ab) return false;
  for (const b of l.z.armeen) {
    if (b === a || b.staat !== a.staat || b.auftrag !== "front" || b.los || b.zange || b.raeumt || b.entsetzt) continue;
    const km = netz.km(a.anker, b.anker);
    if (km < operation.zangeAbstandKm || km > ki.zangeKm || netz.km(b.anker, ziel) > ki.zangeKm || kraefte(l, b).q < ab) continue;
    try {
      planeZange(l, a, b, ziel);
    } catch (e) {
      if (e instanceof Spielfehler) continue;
      throw e;
    }
    for (const x of [a, b]) Object.assign(x, { plan: 0, haltung: 1, luft: true });
    return true;
  }
  return false;
}

/** Die nächste Armee stößt den Eingeschlossenen entgegen, wenn sie dafür stark genug ist. Lieber der Schwerpunkt als gar keine. */
function schickeEntsatz(l: Lage, an: readonly Armee[], x: Kessel) {
  const { ki, armee } = l.r.c;
  const { netz } = l.r;
  const drin = new Set(x.zellen);
  const mitte = x.zellen[Math.floor(x.zellen.length / 2)] as number;
  const ab = angriffAb(l, x.staat) * ki.entsatzAb;
  const a = an
    .filter((y) => !y.raeumt && !y.entsetzt && !y.zange && !drin.has(y.anker) && netz.km(y.anker, mitte) < armee.kmVonFrontAnker)
    .filter((y) => (l.jeArmee.get(y.id) ?? []).some((b) => !drin.has(b.ort)) && kraefte(l, y).q >= ab)
    .sort((p, q) => netz.km(p.anker, mitte) - netz.km(q.anker, mitte) || p.id - q.id)[0];
  if (!a) return;
  entsetze(l, a, x);
  l.melde(x.staat, "kampf", `${a.name} stößt zum Kessel bei ${kesselOrt(l, x)} durch.`, a.anker);
}

/** Eigene Kessel: ausbrechen, solange es geht. Fremde: räumen, wenn die Kräfte daneben reichen, sonst aushungern. */
export function fuehreKessel(l: Lage, s: number, an: readonly Armee[], schwer: Armee | undefined) {
  const { ki, armee } = l.r.c;
  const { netz } = l.r;
  for (const x of l.z.kessel) {
    if (x.staat === s) {
      const km = kmZurFront(l, x);
      if (km <= ki.entsatzBisKm && !an.some((a) => a.entsetzt === x.id)) schickeEntsatz(l, an, x);
      if (x.ausbruch || km > ki.ausbruchBisKm) continue;
      starteAusbruch(l, x);
      l.melde(s, "kampf", `Der Ausbruch aus dem Kessel bei ${kesselOrt(l, x)} beginnt.`, x.zellen[0]);
      continue;
    }
    if (!l.verfeindet(s, x.staat) || an.some((a) => a.raeumt === x.id) || !x.zellen.some((i) => l.darf(s, i) === FEIND)) continue;
    const mitte = x.zellen[Math.floor(x.zellen.length / 2)] as number;
    let drin = 0;
    for (const i of x.zellen) drin += l.staat(s).sichtungen[i]?.[3] ?? 0;
    const frei = an.filter((a) => a !== schwer && !a.los && !a.raeumt && !a.entsetzt && netz.km(a.anker, mitte) < armee.kmVonFrontAnker);
    if (!frei.length) continue;
    const a = frei.reduce((p, q) => (netz.km(q.anker, mitte) < netz.km(p.anker, mitte) ? q : p));
    const da = (l.jeArmee.get(a.id) ?? []).reduce((n, b) => n + b.menschen, 0);
    if (da >= drin * ki.raeumenAb) raeume(l, a, x);
  }
}
