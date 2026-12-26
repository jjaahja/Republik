/**
 * Was die KI aus erkennbaren Vorbereitungen des Gegners schließt. Sie kennt nur, was auch ein Mensch an ihrer Stelle wüsste:
 * gemeldete Truppen vor der eigenen Front, die Warnung vor schwerem Artilleriefeuer und Pläne, die ein eigenes Agentennetz verrät.
 */
import { vonHand } from "./befehle.ts";
import { verratenePlaene } from "./dienstsicht.ts";
import { kraefte } from "./kioperation.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { gegenueber } from "./schwerpunkt.ts";
import type { Armee } from "./zustand.ts";

/** Woran sie es merkt. Je höher, desto sicherer und desto näher steht der Angriff bevor. */
export const V_AUFMARSCH = 0;
export const V_PLAN = 1;
export const V_FEUER = 2;

const naechste = (l: Lage, front: readonly number[], ort: number) =>
  front.reduce((p, q) => (l.r.netz.km(q, ort) < l.r.netz.km(p, ort) ? q : p));

/** Merkt sich, wo sie mit einem Angriff rechnet. Dieselbe Stelle zählt nur einmal. */
export function alarmiere(l: Lage, s: number, zelle: number, art: number) {
  const { ki } = l.r.c;
  const st = l.staat(s);
  if (!ki.deutet || st.kapituliert || vonHand(l, s)) return;
  const da = st.alarme.find((x) => l.r.netz.km(x[0], zelle) < ki.alarmKm / 2);
  if (da) {
    // Ein unsicheres Zeichen verlängert den Alarm, ein sicheres verlegt ihn
    if (art >= da[2]) Object.assign(da, [zelle, l.z.stunde, art]);
    else da[1] = l.z.stunde;
  } else st.alarme.push([zelle, l.z.stunde, art]);
  // Trommelfeuer dauert nur Stunden: Die Reserve wartet nicht bis zur nächsten Besprechung
  if (art !== V_FEUER) return;
  const reserve = eingreifreserve(l, s);
  if (reserve) reserve.anker = zelle;
}
export const eingreifreserve = (l: Lage, s: number): Armee | undefined =>
  l.z.armeen.find((a) => a.staat === s && a.auftrag === "eingreif" && (l.jeArmee.get(a.id)?.length ?? 0) > 0);

/** Einmal am Spieltag: Wächst irgendwo der Aufmarsch, verrät ein Netz einen Plan, ist ein alter Alarm überholt? */
export function deute(l: Lage, s: number, front: readonly number[], an: readonly Armee[]) {
  const { ki, armee, dienste } = l.r.c;
  const { netz } = l.r;
  const st = l.staat(s);
  if (!ki.deutet || !front.length) {
    if (st.alarme.length) st.alarme = [];
    return;
  }
  st.alarme = st.alarme.filter((x) => l.z.stunde - x[1] < ki.alarmTage * 24 && l.darf(s, x[0]) === OFFEN);
  const ruhe: typeof st.ruhe = {};
  const stand = an.map((a) => {
    const alt = st.ruhe[a.id];
    // Ein neuer Abschnitt braucht erst einen Maßstab
    return { a, sie: kraefte(l, a).sie, alt: alt && netz.km(alt[1], a.anker) <= ki.alarmKm ? alt[0] : -1 };
  });
  // Wächst der Gegner überall, etwa zu Beginn eines Kriegs, verrät das keinen Ort
  const da = stand.filter((x) => x.alt >= 0);
  const summe = (f: (x: (typeof stand)[number]) => number) => da.reduce((n, x) => n + f(x), 0);
  const ueberall = Math.max(
    1,
    summe((x) => x.sie) /
      Math.max(
        1,
        summe((x) => x.alt),
      ),
  );
  for (const { a, sie, alt } of stand) {
    if (alt < 0) {
      ruhe[a.id] = [sie, a.anker];
      continue;
    }
    const sonst = alt * ueberall;
    if (da.length > 1 && sie > sonst * ki.alarmWachstum && sie - sonst >= ki.alarmSoldaten) {
      let ort = a.anker;
      let max = 0;
      for (const i of front) {
        if (netz.km(i, a.anker) > armee.kmVonFrontAnker) continue;
        const n = gegenueber(l, s, i);
        if (n > max) [ort, max] = [i, n];
      }
      alarmiere(l, s, ort, V_AUFMARSCH);
    }
    ruhe[a.id] = [Math.round(alt + (sie - alt) / ki.alarmGewoehnung), a.anker];
  }
  st.ruhe = ruhe;
  for (const x of l.z.netze) {
    if (x.staat !== s || !l.verfeindet(s, x.in) || x.staerke < (dienste.bildAb[2] as number)) continue;
    for (const [ziel] of verratenePlaene(l, x)) {
      if (l.darf(s, ziel) !== OFFEN) continue;
      const ort = naechste(l, front, ziel);
      if (netz.km(ort, ziel) <= armee.kmVonFrontAnker) alarmiere(l, s, ort, V_PLAN);
    }
  }
}

/** Wohin gehört die Reserve? Sichere Zeichen zählen mehr, ebenso Stellen, an denen wenig steht. -1 ohne Alarm. */
export function bedroht(l: Lage, s: number, front: readonly number[], an: readonly Armee[], jetzt: number): number {
  const { netz } = l.r;
  const { alarme } = l.staat(s);
  if (!alarme.length || !an.length || !front.length) return -1;
  let best = -1;
  let wert = 0;
  for (const [zelle, , art] of alarme) {
    const a = an.reduce((p, q) => (netz.km(q.anker, zelle) < netz.km(p.anker, zelle) ? q : p));
    const x = kraefte(l, a);
    // Wer schon dort steht, bleibt, solange es anderswo nicht deutlich enger wird
    const w = ((1 + art) * x.sie * (netz.km(zelle, jetzt) < l.r.c.ki.alarmKm ? 1.5 : 1)) / Math.max(2000, x.wir);
    if (w > wert) [best, wert] = [zelle, w];
  }
  return best < 0 ? -1 : naechste(l, front, best);
}
/** So viel mehr zählt eine Frontzelle, in deren Nähe ein Angriff erwartet wird */
export function gewichtung(l: Lage, s: number): (zelle: number) => number {
  const { ki } = l.r.c;
  const { alarme } = l.staat(s);
  if (!alarme.length) return () => 1;
  return (i) => (alarme.some((x) => l.r.netz.km(x[0], i) < ki.alarmKm) ? ki.alarmGewicht : 1);
}
