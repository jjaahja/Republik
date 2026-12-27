/** Angriffspläne: Etappen, Vorbereitung, Feuer, Zeitplan. Wer wo steht und angreift, entscheidet danach der General in front.ts. */
import { ANGEHALTEN, ERREICHT, TEILT_NEU } from "../shared/regeln.ts";
import { EINSCHLIESSEN, gesperrt, ringUm, UMGEHEN, vorbei } from "../shared/umgang.ts";
import { PLANER } from "../shared/generaele.ts";
import { grenze, r4 } from "./basis.ts";
import { beginneBericht, schliesseBericht } from "./bericht.ts";
import { schlageVor } from "./fernwaffen.ts";
import { alarmiere, V_FEUER } from "./kilage.ts";
import { entsetzeWeiter, raeumeWeiter } from "./kessel.ts";
import { etappenstand, rueckeZielNach, verteileNeu } from "./frontlinie.ts";
import { eigenschaft } from "./generaele.ts";
import { ausgeruht, haushalte } from "./vorgaben.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { type Armee, AUF_SEE, type Brigade, FESSELN, LANDUNG, NACH_ARMEE, NACH_VORBEREITUNG, ohneAngriff } from "./zustand.ts";

/** Streicht den Angriff. Art, Abschnitt und Startbedingung bleiben für den nächsten Plan. */
export const streiche = (a: Armee) => void Object.assign(a, ohneAngriff());
/** Hat diese Armee etwas, womit sie losschlagen kann? Zum Fesseln genügt die Front selbst. */
export const hatPlan = (a: Armee) =>
  a.art === LANDUNG ? a.auftrag === "reserve" && a.ziel >= 0 : a.auftrag === "front" && (a.ziel >= 0 || a.art === FESSELN);

/** Hält den laufenden Angriff an. Truppen im Vormarsch bleiben stehen. */
export function halteAn(l: Lage, a: Armee) {
  a.los = false;
  for (const b of l.jeArmee.get(a.id) ?? [])
    if (!b.hand && b.lage !== AUF_SEE && b.weg.length && l.darf(a.staat, b.weg[0] as number) === FEIND) {
      b.weg = [];
      b.fort = 0;
    }
}
/** Bricht die laufende Operation auf Befehl ab. Der Plan bleibt. */
export function stoppe(l: Lage, a: Armee) {
  halteAn(l, a);
  Object.assign(a, { ab: -1, feuerBis: -1, pause: false });
  schliesseBericht(l, a, ANGEHALTEN);
  // Diese Aufträge setzen Ziel und Beginn selbst und liefen sonst in der nächsten Stunde weiter
  if (a.raeumt || a.entsetzt) streiche(a);
}
/** Mittlere Kampffähigkeit der Brigaden, die der General führt */
export function mittlereOrga(br: readonly Brigade[]): number {
  let n = 0;
  let s = 0;
  for (const b of br) {
    if (b.hand || b.lage === AUF_SEE || b.menschen <= 0) continue;
    n++;
    s += b.orga;
  }
  return n ? s / n : 1;
}
const kriegsziel = (l: Lage, a: Armee) =>
  a.art === FESSELN
    ? l.front(a.staat, a.gegner).length > 0 && (a.gegner < 0 || l.verfeindet(a.staat, a.gegner))
    : l.darf(a.staat, a.ziel) === FEIND;

/** Vorbereitung und Verbrauch des Planungsbonus, erreichte Etappen, Beginn nach Plan. Stündlich für jede Armee. */
export function plane(l: Lage, a: Armee) {
  if (a.raeumt && !raeumeWeiter(l, a)) return;
  if (a.entsetzt && !entsetzeWeiter(l, a)) return;
  if (a.ziel < 0 && a.art !== FESSELN) return;
  if (!hatPlan(a)) return;
  const { c, netz } = l.r;
  if (a.ziel >= 0 && genommen(l, a, a.ziel) && !erreiche(l, a)) return;
  if (a.ziel >= 0) rueckeZielNach(l, a);
  if (a.ab >= 0) warte(l, a);
  haushalte(l, a);
  if (a.los && a.abbruch > 0 && mittlereOrga(l.jeArmee.get(a.id) ?? []) * 100 < a.abbruch) {
    halteAn(l, a);
    a.pause = true;
    l.melde(a.staat, "kampf", `${a.name}: Angriff angehalten, die Truppe ist erschöpft.`, a.anker);
  } else if (a.pause && mittlereOrga(l.jeArmee.get(a.id) ?? []) >= c.angriff.weiterAbOrga && ausgeruht(l, a)) {
    a.pause = false;
    a.los = true;
    l.melde(a.staat, "kampf", `${a.name}: Der Angriff geht weiter${a.ziel >= 0 ? `, Richtung ${netz.ortsname(a.ziel)}` : ""}.`, a.anker);
  }
  a.plan = r4(
    a.los
      ? Math.max(0, a.plan - c.armee.planVerfallJeStunde)
      : Math.min(1, a.plan + (1 + eigenschaft(l, a.id, PLANER)) / c.armee.planStunden),
  );
}
/** Stehen in dieser Zelle Truppen des Gegners? */
export function verteidigt(l: Lage, staat: number, i: number): boolean {
  for (let j = l.kopf[i] as number; j >= 0; j = l.naechste[j] as number)
    if (l.verfeindet(staat, (l.z.brigaden[j] as Brigade).staat)) return true;
  return false;
}
/** Orte, um die diese Armee einen Bogen macht */
export const meidet = (l: Lage, a: Armee): number[] =>
  gesperrt(
    a,
    (i) => l.darf(a.staat, i) === FEIND,
    (i) => verteidigt(l, a.staat, i),
  );
/** Ein Punkt ist genommen, sobald er uns gehört, eine Linie ab dem eingestellten Teil. Eingeschlossen heißt: ringsum ist nichts mehr feindlich. */
function genommen(l: Lage, a: Armee, ziel: number): boolean {
  if (a.linien[ziel]) return etappenstand(l, a, ziel) >= l.r.c.front.linieGenommen;
  if (l.darf(a.staat, ziel) === OFFEN) return true;
  const u = a.umgang[ziel];
  if (!u) return false;
  const feind = (i: number) => l.darf(a.staat, i) === FEIND;
  const nb = l.r.k.nachbarn;
  if (u === EINSCHLIESSEN) return feind(ziel) && verteidigt(l, a.staat, ziel) && !ringUm(nb, ziel, feind, meidet(l, a)).length;
  return vorbei(nb, ziel, feind) || a.etappen.slice(a.etappen.indexOf(ziel) + 1).some((i) => l.darf(a.staat, i) === OFFEN);
}
/** Ziel genommen: nächste Etappe. Falsch, wenn es keine mehr gibt. */
function erreiche(l: Lage, a: Armee): boolean {
  const ort = l.r.netz.ortsname(a.ziel);
  const hier = a.ziel;
  a.erreicht++;
  const linie = a.linien[hier] !== undefined;
  const u = l.darf(a.staat, hier) === OFFEN ? 0 : a.umgang[hier];
  while (a.etappen.length && genommen(l, a, a.etappen[0] as number)) {
    a.etappen.shift();
    a.erreicht++;
  }
  const naechste = a.etappen.shift();
  // Der Brückenkopf steht: Ab hier kämpft die Armee an Land weiter
  if (a.art === LANDUNG) Object.assign(a, { art: 0, auftrag: "front", gegner: -1, anker: hier, front: 0 });
  if (naechste === undefined) {
    // Der andere Arm der Zange kommt in derselben Stunde selbst hier vorbei
    l.melde(
      a.staat,
      "kampf",
      `${a.name}: ${u ? `${ort} ist eingeschlossen` : a.zange ? `Treffpunkt ${ort} erreicht` : linie ? `Angriffslinie bei ${ort} erreicht` : `Angriffsziel ${ort} erreicht`}.`,
      hier,
    );
    const bericht = schliesseBericht(l, a, ERREICHT);
    const meldung = l.staat(a.staat).meldungen.at(-1);
    if (bericht && meldung) meldung.bericht = bericht;
    streiche(a);
    a.fertig = l.z.stunde;
    if (a.danach === TEILT_NEU) verteileNeu(l, a, hier);
    return false;
  }
  a.ziel = naechste;
  a.linien = Object.fromEntries([a.ziel, ...a.etappen].flatMap((i) => (a.linien[i] ? [[i, a.linien[i]]] : [])));
  const sammelt = a.sammeln && a.los;
  l.melde(
    a.staat,
    "kampf",
    `${a.name}: ${u === EINSCHLIESSEN ? `${ort} ist eingeschlossen` : u === UMGEHEN ? `${ort} ist umgangen` : `Etappe ${ort} erreicht`}. ${sammelt ? "Die Armee sammelt sich" : "Weiter"} Richtung ${l.r.netz.ortsname(naechste)}.`,
    hier,
  );
  if (sammelt) {
    halteAn(l, a);
    a.pause = true;
  }
  return true;
}
/** Die Operation läuft, aber diese Armee ist noch nicht dran */
function warte(l: Lage, a: Armee) {
  const { z } = l;
  if (a.feuerBis >= 0) {
    if (z.stunde < a.feuerBis) return;
  } else {
    if (z.stunde < a.ab || !kriegsziel(l, a)) return;
    const [art, wert, wer] = a.start;
    if (art === NACH_VORBEREITUNG && a.plan * 100 < wert) return;
    // Gibt es die andere Armee nicht mehr, wartet niemand ewig auf sie
    if (art === NACH_ARMEE && (l.armeen.get(wer)?.erreicht ?? Infinity) < wert) return;
    if (a.schlag) schlageVor(l, a);
    if (a.feuer > 0) {
      a.feuerBis = z.stunde + a.feuer;
      l.melde(a.staat, "kampf", `${a.name} eröffnet das Vorbereitungsfeuer, ${a.feuer} Stunden.`, a.anker);
      if (a.feuerort >= 0) warneVor(l, a.feuerort);
      else warne(l, a);
      return;
    }
  }
  a.ab = -1;
  a.feuerBis = -1;
  a.los = true;
  beginneBericht(l, a);
  l.melde(a.staat, "kampf", `${a.name} greift an${a.ziel >= 0 ? `, Ziel ${l.r.netz.ortsname(a.ziel)}` : ""}.`, a.anker);
}
/** Trommelfeuer bleibt niemandem verborgen: Der Gegner weiß, wo es gleich losgeht */
function warne(l: Lage, a: Armee) {
  const nb = l.r.k.nachbarn;
  const wer = new Set<number>();
  for (let e = a.anker * 6; e < a.anker * 6 + 6; e++) {
    const m = nb[e] as number;
    if (m < l.r.k.n && l.darf(a.staat, m) === FEIND) wer.add(l.z.besitz[m] as number);
  }
  for (const s of wer) {
    l.melde(s, "kampf", `Schweres Artilleriefeuer bei ${l.r.netz.ortsname(a.anker)}. Dort steht ein Angriff bevor.`, a.anker);
    alarmiere(l, s, a.anker, V_FEUER);
  }
}

/** Dasselbe für Feuer auf eine gewählte Stelle. Wer dort schon gewarnt ist, bekommt nicht jedes Mal eine neue Meldung. */
export function warneVor(l: Lage, m: number) {
  const s = l.z.besitz[m] as number;
  const seit = l.z.stunde - l.r.c.feuer.warnpause;
  if (l.staat(s).meldungen.some((x) => x.zelle === m && x.stunde > seit && x.text.startsWith("Schweres Artilleriefeuer"))) return;
  l.melde(s, "kampf", `Schweres Artilleriefeuer bei ${l.r.netz.ortsname(m)}. Dort steht ein Angriff bevor.`, m);
  alarmiere(l, s, m, V_FEUER);
}

/** Wirkung des Vorbereitungsfeuers auf Truppe und Stellung */
export function zermuerbe(l: Lage, b: Brigade, granaten: number) {
  const w = l.r.c.angriff;
  b.orga = r4(Math.max(w.feuerOrgaRest, b.orga - granaten * w.feuerOrga));
  b.grab = r4(b.grab * grenze(1 - granaten * w.feuerStellung, 0, 1));
}
