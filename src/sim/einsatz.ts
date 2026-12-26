/**
 * Einsätze von Luftwaffe, Fernwaffen und Flotte in einer Operation: Sie beginnen mit ihrer Phase oder einige Stunden später und geben die
 * Verbände danach zurück. Es gilt immer Hand vor Operation vor Stab.
 */
import type { Aktion } from "../shared/aktionen.ts";
import {
  AUSGEFALLEN,
  beginntUm,
  E_LUFT,
  E_SCHLAG,
  E_SEE,
  type Einsatz,
  LAEUFT,
  type Operation,
  offen,
  type Phase,
  VORBEI,
  WARTET,
} from "../shared/operationen.ts";
import { siehtStellung } from "./aufklaerung.ts";
import { Spielfehler } from "./basis.ts";
import { VOM_STAB, VON_OPERATION } from "./einsatzbuch.ts";
import { istZiel, type Salve, starte, startplatz, WAFFEN } from "./fernwaffen.ts";
import type { Lage } from "./lage.ts";
import { reicht } from "./luft.ts";
import { pruefeLuftziel, pruefeSchlagziel } from "./luftbefehle.ts";
import { fahrt, istTauchflotte, schicke, seename } from "./see.ts";
import { pruefeSeeauftrag } from "./seebefehle.ts";
import { zahlSchiffe } from "./seestart.ts";
import {
  type Armee,
  BEREIT,
  DROHNE,
  type Flotte,
  type Geschwader,
  HUB,
  IM_HAFEN,
  LANDUNG,
  UJAGD,
  UNTERSTUETZUNG,
  Z_ABWEHR,
} from "./zustand.ts";

const LUFTNAME = ["", "Luftüberlegenheit", "Luftunterstützung", "Schläge im Hinterland", "Schutz"] as const;
const SEENAME = ["", "Seeherrschaft", "Geleit", "Blockade", "U-Jagd", "Deckung"] as const;

const geschwaderVon = (l: Lage, e: Einsatz) => l.z.geschwader.filter((g) => g.staat === e.staat && e.wer.includes(g.id));
const flottenVon = (l: Lage, e: Einsatz) => l.z.flotten.filter((f) => f.staat === e.staat && e.wer.includes(f.id));
const verbaende = (l: Lage, e: Einsatz): (Geschwader | Flotte)[] => (e.art === E_LUFT ? geschwaderVon(l, e) : flottenVon(l, e));
const zone = (l: Lage, e: Einsatz) => (e.art === E_LUFT ? (l.r.k.zonen[e.zone]?.name ?? "Luftraum") : seename(l, e.zone));
const melde = (l: Lage, o: Operation, e: Einsatz, text: string) =>
  l.melde(e.staat, e.art === E_SEE ? "see" : "luft", `${o.name}: ${text}`, e.ziel >= 0 ? e.ziel : -1);

/** Wo eine Armee kämpft: die Luftzone mit den meisten Brigaden, Gefechte zählen dreifach. Bei einer Landung die Küste. */
export function zoneVon(l: Lage, a: Armee): number {
  const { zone } = l.r.k;
  if (a.art === LANDUNG && a.ziel >= 0) return zone[a.ziel] as number;
  const je = new Map<number, number>();
  for (const b of l.jeArmee.get(a.id) ?? []) {
    if (b.menschen <= 0) continue;
    const z = zone[b.ort] as number;
    je.set(z, (je.get(z) ?? 0) + (b.kampf >= l.z.stunde - 24 ? 3 : 1));
  }
  let best = a.anker >= 0 ? (zone[a.anker] as number) : -1;
  let max = je.get(best) ?? 0;
  for (const [z, n] of je)
    if (n > max || (n === max && z < best)) {
      best = z;
      max = n;
    }
  return best;
}
const kannLuft = (l: Lage, g: Geschwader, e: Einsatz) => reicht(l, g, e.zone) && (g.art !== HUB || e.auftrag === UNTERSTUETZUNG);
const kannSee = (l: Lage, f: Flotte, e: Einsatz) =>
  zahlSchiffe(f.schiffe) > 0 && !(e.auftrag === UJAGD && istTauchflotte(f)) && fahrt(l, f, e.zone) !== null;

/** Gibt Verbände an den zurück, der sie vorher führte: den Stab oder den Spieler mit seinem alten Auftrag */
function gibZurueck(l: Lage, e: Einsatz) {
  const stab = e.art === E_LUFT ? l.staat(e.staat).luftstab : l.staat(e.staat).seestab;
  for (const x of verbaende(l, e)) {
    if (x.hand !== VON_OPERATION) continue;
    const v = e.vorher?.find((y) => y[0] === x.id);
    x.hand = v?.[1] ?? VOM_STAB;
    // Der Stab teilt sie bei seiner nächsten Besprechung selbst ein
    if (!v || (x.hand === VOM_STAB && stab)) continue;
    if (e.art === E_LUFT) {
      const g = x as Geschwader;
      Object.assign(
        g,
        v[3] >= 0 && reicht(l, g, v[3]) ? { auftrag: v[2], zone: v[3], ziel: v[4] } : { auftrag: BEREIT, zone: -1, ziel: -1 },
      );
    } else if (v[2] <= IM_HAFEN || !schicke(l, x as Flotte, v[2], v[4])) schicke(l, x as Flotte, IM_HAFEN, -1);
  }
  e.vorher = [];
}
/** Ein Einsatz ist vorbei. Was schon fliegt, fliegt weiter. */
export function schliesse(l: Lage, e: Einsatz) {
  if (e.stand === WARTET) e.stand = AUSGEFALLEN;
  if (e.stand !== LAEUFT || e.art === E_SCHLAG) return;
  gibZurueck(l, e);
  e.stand = VORBEI;
}
/** Beim Anhalten bleiben die Flugzeuge am Boden. Schiffe halten ihre Seezone, ein Rückzug kostete Tage. */
export function halteEinsaetze(l: Lage, p: Phase) {
  for (const e of p.einsaetze)
    if (e.art === E_LUFT && e.stand === LAEUFT)
      for (const g of geschwaderVon(l, e)) if (g.hand === VON_OPERATION) Object.assign(g, { auftrag: BEREIT, zone: -1, ziel: -1 });
}
/** Übernimmt Verbände. Führt sie schon ein anderer Einsatz, endet er für sie, und dessen Merkzettel geht mit über. */
function uebernimm(l: Lage, e: Einsatz, da: readonly (Geschwader | Flotte)[]) {
  for (const x of da) {
    let alt: NonNullable<Einsatz["vorher"]>[number] | undefined;
    if (x.hand === VON_OPERATION)
      for (const o of l.z.operationen)
        for (const p of o.phasen)
          for (const y of p.einsaetze) {
            if (y === e || y.art !== e.art || y.stand !== LAEUFT || !y.wer.includes(x.id)) continue;
            alt = y.vorher?.find((v) => v[0] === x.id);
            nimmHeraus(y, [x.id]);
          }
    e.vorher = [...(e.vorher ?? []), alt ?? [x.id, x.hand, x.auftrag, x.zone, x.ziel]];
    x.hand = VON_OPERATION;
  }
}
function nimmHeraus(e: Einsatz, ids: readonly number[]) {
  e.wer = e.wer.filter((id) => !ids.includes(id));
  e.vorher = e.vorher?.filter((v) => !ids.includes(v[0]));
  if (!e.wer.length && e.art !== E_SCHLAG) e.stand = e.stand === LAEUFT ? VORBEI : e.stand === WARTET ? AUSGEFALLEN : e.stand;
}

function folge(l: Lage, e: Einsatz): boolean {
  const a = e.folgt ? l.armeen.get(e.folgt) : undefined;
  if (!a) return false;
  const neu = zoneVon(l, a);
  if (neu < 0 || neu === e.zone) return false;
  e.zone = neu;
  return true;
}
/** Hält die Geschwader und Flotten auf ihrem Auftrag, auch nach einer Verlegung oder Umkehr */
function fuehreWeiter(l: Lage, o: Operation, e: Einsatz) {
  const alle = verbaende(l, e);
  // Ein Befehl von Hand, eine Freigabe oder der Verlust nimmt sie heraus
  const weg = e.wer.filter((id) => !alle.some((x) => x.id === id && x.hand === VON_OPERATION));
  if (weg.length) nimmHeraus(e, weg);
  if (e.stand !== LAEUFT) return;
  const { stunde } = l.z;
  if (e.art === E_LUFT) {
    const wechselt = stunde % l.r.c.luft.alleStunden === 0 && folge(l, e);
    const da = geschwaderVon(l, e);
    let n = 0;
    for (const g of da) {
      if (!kannLuft(l, g, e)) {
        // Wer der Armee nicht mehr folgen kann, fliegt nirgendwo mehr sinnvoll
        if (g.auftrag !== BEREIT && g.zone !== e.zone) Object.assign(g, { auftrag: BEREIT, zone: -1, ziel: -1 });
        continue;
      }
      n++;
      Object.assign(g, { auftrag: e.auftrag, zone: e.zone, ziel: e.ziel });
    }
    if (wechselt && n < da.length)
      melde(
        l,
        o,
        e,
        `${zone(l, e)} liegt für ${n ? `${da.length - n} von ${da.length} Geschwadern` : "alle Geschwader"} außer Reichweite.`,
      );
  } else if (stunde % 24 === 0)
    for (const f of flottenVon(l, e))
      if ((f.auftrag !== e.auftrag || f.ziel !== e.zone) && kannSee(l, f, e)) schicke(l, f, e.auftrag, e.zone);
}

function falleAus(l: Lage, o: Operation, e: Einsatz, warum: string) {
  e.stand = AUSGEFALLEN;
  e.ab = l.z.stunde;
  melde(l, o, e, warum);
}
function beginneEinsatz(l: Lage, o: Operation, e: Einsatz) {
  folge(l, e);
  const luft = e.art === E_LUFT;
  const name = `${(luft ? LUFTNAME : SEENAME)[e.auftrag] ?? "Einsatz"} ${luft ? "über" : "in"} ${zone(l, e)}`;
  const da = verbaende(l, e).filter((x) => (luft ? kannLuft(l, x as Geschwader, e) : kannSee(l, x as Flotte, e)));
  if (!da.length)
    return falleAus(l, o, e, `${name} fällt aus. ${luft ? "Kein Geschwader reicht so weit." : "Keine Flotte kommt dorthin."}`);
  const fehlt = e.wer.length - da.length;
  e.wer = da.map((x) => x.id);
  uebernimm(l, e, da);
  Object.assign(e, { stand: LAEUFT, ab: l.z.stunde });
  for (const x of da)
    if (luft) Object.assign(x, { auftrag: e.auftrag, zone: e.zone, ziel: e.ziel });
    else schicke(l, x as Flotte, e.auftrag, e.zone);
  const wer = luft ? (da.length === 1 ? "Geschwader" : "Geschwadern") : da.length === 1 ? "Flotte" : "Flotten";
  melde(l, o, e, `${name} beginnt mit ${da.length} ${wer}.${fehlt ? ` ${fehlt} ${fehlt === 1 ? "fehlt" : "fehlen"}.` : ""}`);
}
/** Stunden vom Startbefehl bis zum Einschlag, nach der langsamsten Waffe */
export function schlagdauer(l: Lage, s: number, ziel: number, n: readonly number[]): number {
  const c = l.r.c.fern;
  const [, km] = startplatz(l, s, ziel);
  let dauer = 0;
  n.forEach((x, i) => {
    if (x && km <= (c.reichweite[i] as number)) dauer = Math.max(dauer, km / (c.kmJeStunde[i] as number));
  });
  return c.vorbereitungStunden + Math.max(1, Math.ceil(dauer));
}
function schlage(l: Lage, o: Operation, e: Einsatz) {
  const ort = l.r.netz.ortsname(e.ziel);
  if (!l.verfeindet(e.staat, l.z.besitz[e.ziel] as number))
    return falleAus(l, o, e, `Der Fernschlag auf ${ort} fällt aus. Dort steht kein Feind mehr.`);
  if (e.auftrag === Z_ABWEHR ? !siehtStellung(l, e.staat, e.ziel) : !istZiel(l, e.ziel, e.auftrag))
    return falleAus(l, o, e, `Der Fernschlag auf ${ort} fällt aus. Dort ist kein Ziel dieser Art mehr bekannt.`);
  const x = starte(l, e.staat, e.ziel, e.auftrag, [...e.n] as Salve);
  if (!x) {
    const leer = e.n.every((n, i) => !n || !l.staat(e.staat).lager[DROHNE + i]);
    return falleAus(l, o, e, `Der Fernschlag auf ${ort} fällt aus. ${leer ? "Das Lager ist leer." : "Das Ziel liegt außer Reichweite."}`);
  }
  x.einsatz = e.id;
  Object.assign(e, { stand: LAEUFT, ab: x.an, bilanz: [x.n[0] + x.n[1] + x.n[2], 0] });
  const fehlt = e.n.flatMap((n, i) => (n > (x.n[i] as number) ? [`${n - (x.n[i] as number)} ${WAFFEN[i]}`] : []));
  melde(
    l,
    o,
    e,
    `Fernschlag auf ${ort} gestartet, Einschlag in ${x.an - l.z.stunde} Stunden.${fehlt.length ? ` Es fehlten ${fehlt.join(" und ")}.` : ""}`,
  );
}
/** Stündlich für jede laufende oder bald beginnende Operation, nachdem ihre Phasen begonnen haben */
export function fuehreEinsaetze(l: Lage, o: Operation) {
  const { stunde } = l.z;
  o.phasen.forEach((p, nr) => {
    if (!p.einsaetze.length || p.halt >= 0) return;
    const um = beginntUm(o, nr);
    for (const e of p.einsaetze) {
      if (e.stand === WARTET && um >= 0) {
        if (e.art === E_SCHLAG) {
          if (stunde >= um + e.nach - schlagdauer(l, e.staat, e.ziel, e.n)) schlage(l, o, e);
        } else if (p.fertig >= 0) schliesse(l, e);
        else if (p.ab >= 0 && stunde >= um + e.nach) beginneEinsatz(l, o, e);
      } else if (e.stand === LAEUFT && e.art !== E_SCHLAG) {
        if (p.fertig >= 0) schliesse(l, e);
        else fuehreWeiter(l, o, e);
      }
    }
  });
}
/** Verbände, die es nicht mehr gibt, und Armeen, denen niemand mehr folgen kann, fallen aus der Planung */
export function pflegeEinsaetze(l: Lage, p: Phase) {
  for (const e of p.einsaetze) {
    if (e.folgt && !l.armeen.has(e.folgt)) e.folgt = 0;
    if (e.stand !== WARTET || e.art === E_SCHLAG) continue;
    const da = new Set(verbaende(l, e).map((x) => x.id));
    if (e.wer.some((id) => !da.has(id))) e.wer = e.wer.filter((id) => da.has(id));
  }
  if (p.einsaetze.some((e) => e.stand === WARTET && e.art !== E_SCHLAG && !e.wer.length))
    p.einsaetze = p.einsaetze.filter((e) => e.stand !== WARTET || e.art === E_SCHLAG || e.wer.length);
}

type Einsatzaktion = Extract<Aktion, { typ: "operation.einsatz" | "operation.einsatzweg" }>;
export function einsatzbefehl(l: Lage, ich: number, o: Operation, a: Einsatzaktion): string | undefined {
  const { c } = l.r;
  const wo = o.phasen.find((p) => p.einsaetze.some((e) => e.id === a.einsatz && e.staat === ich));
  const alt = wo?.einsaetze.find((e) => e.id === a.einsatz);
  if (a.einsatz && !alt) throw new Spielfehler("Diesen Einsatz gibt es nicht mehr.");
  if (a.typ === "operation.einsatzweg") {
    if (!wo || !alt) throw new Spielfehler("Diesen Einsatz gibt es nicht mehr.");
    const fliegt = alt.art === E_SCHLAG && alt.stand === LAEUFT;
    if (fliegt) throw new Spielfehler("Dieser Schlag ist schon unterwegs.");
    schliesse(l, alt);
    wo.einsaetze = wo.einsaetze.filter((e) => e !== alt);
    return;
  }
  const p = o.phasen[a.phase];
  if (!p) throw new Spielfehler("Diese Phase gibt es nicht mehr.");
  if (alt && (alt.stand > LAEUFT || (alt.art === E_SCHLAG && alt.stand === LAEUFT)))
    throw new Spielfehler("Dieser Einsatz lässt sich nicht mehr ändern.");
  if (p.einsaetze.filter((e) => e.staat === ich && e !== alt).length >= c.grenzen.einsaetzeJePhase)
    throw new Spielfehler(`Mehr als ${c.grenzen.einsaetzeJePhase} Einsätze je Phase sind nicht möglich.`);
  const e: Einsatz = {
    id: 0,
    staat: ich,
    art: a.art,
    nach: a.nach,
    wer: [],
    auftrag: a.auftrag,
    zone: a.zone,
    ziel: a.ziel,
    folgt: 0,
    n: [0, 0, 0],
    stand: WARTET,
    ab: -1,
    bilanz: [0, 0],
    vorher: [],
  };
  if (a.art === E_SCHLAG) {
    pruefeSchlagziel(l, ich, a.ziel, a.auftrag, a.n, true);
    e.zone = -1;
    e.n = [...a.n];
  } else {
    const da =
      a.art === E_LUFT
        ? l.z.geschwader.filter((g) => g.staat === ich && a.wer.includes(g.id))
        : l.z.flotten.filter((f) => f.staat === ich && a.wer.includes(f.id));
    if (!da.length) throw new Spielfehler(a.art === E_LUFT ? "Wähle mindestens ein Geschwader." : "Wähle mindestens eine Flotte.");
    e.wer = da.map((x) => x.id);
    if (a.art === E_LUFT) {
      if (a.folgt) {
        const x = l.armeen.get(a.folgt);
        if (a.auftrag !== UNTERSTUETZUNG) throw new Spielfehler("Einer Armee folgt nur die Luftunterstützung.");
        if (!x || !o.phasen.some((y) => y.armeen.includes(a.folgt))) throw new Spielfehler("Diese Armee gehört nicht zur Operation.");
        e.folgt = a.folgt;
        e.zone = zoneVon(l, x);
      }
      if (a.auftrag === BEREIT || !LUFTNAME[a.auftrag]) throw new Spielfehler("Wähle einen Auftrag.");
      pruefeLuftziel(l, ich, da as Geschwader[], a.auftrag, e.zone, a.ziel);
    } else {
      if (a.auftrag === IM_HAFEN || !SEENAME[a.auftrag]) throw new Spielfehler("Wähle einen Auftrag.");
      e.ziel = -1;
      pruefeSeeauftrag(l, da as Flotte[], a.auftrag, a.zone);
    }
    // Ein Verband steht nur in einer Operation, darin aber gern in mehreren Phasen nacheinander
    for (const x of l.z.operationen)
      if (x !== o && offen(x))
        for (const y of x.phasen)
          for (const f of y.einsaetze)
            if (f.art === e.art && f.staat === ich && f.wer.some((id) => e.wer.includes(id))) {
              if (f.stand === LAEUFT) throw new Spielfehler(`Dort sind Verbände dabei, die gerade in ${x.name} im Einsatz stehen.`);
              if (f.stand === WARTET) nimmHeraus(f, e.wer);
            }
  }
  if (alt && wo) {
    schliesse(l, alt);
    wo.einsaetze = wo.einsaetze.filter((x) => x !== alt);
  }
  e.id = alt?.id ?? ++l.z.zaehler;
  p.einsaetze = [...p.einsaetze, e];
  if (a.art !== E_SCHLAG) return;
  const weit = startplatz(l, ich, a.ziel)[1];
  const zuWeit = a.n.flatMap((x, i) => (x && weit > (c.fern.reichweite[i] as number) ? [WAFFEN[i] as string] : []));
  return zuWeit.length ? `Eingeplant, aber zu weit für ${zuWeit.join(" und ")}: ${Math.round(weit)} km.` : undefined;
}
