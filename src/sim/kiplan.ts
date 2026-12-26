/**
 * Die KI plant große Angriffe als Operation in Phasen: Nachbarn binden den Gegner, der Schwerpunkt stößt durch, eine weitere Armee
 * verbreitert die Bresche. Luftwaffe und Fernwaffen helfen an derselben Stelle. Alles läuft über dieselben Befehle und Prüfungen
 * wie bei Menschen, und sie rechnet nur mit dem, was ihre Aufklärung meldet.
 */
import type { Aktion } from "../shared/aktionen.ts";
import { E_LUFT, E_SCHLAG, offen, type Operation, P_STUNDEN, P_ZIELE } from "../shared/operationen.ts";
import { gewarnt } from "./abschreckung.ts";
import { Spielfehler } from "./basis.ts";
import { zoneVon } from "./einsatz.ts";
import { vorgemerkt } from "./einsatzbuch.ts";
import { angriffsweg, aussichtFuer, gemeldet } from "./einschaetzung.ts";
import { istZiel, startplaetze, startplatz } from "./fernwaffen.ts";
import { angriffAb, kraefte, mensch, schone, waehleZiel } from "./kioperation.ts";
import { FEIND, type Lage } from "./lage.ts";
import { reicht } from "./luft.ts";
import { mittlereOrga, streiche } from "./operation.ts";
import { operationsbefehl } from "./unternehmen.ts";
import {
  AUSGEWOGEN,
  type Armee,
  DROHNE,
  FESSELN,
  HUB,
  JET,
  SOFORT,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  Z_BAHN,
  Z_DEPOT,
  Z_FLUGPLATZ,
} from "./zustand.ts";

type Operationsaktion = Extract<Aktion, { typ: `operation.${string}` }>;
/** Führt einen Befehl aus, der auch scheitern darf */
function versuche(l: Lage, s: number, a: Operationsaktion): boolean {
  try {
    operationsbefehl(l, s, a);
    return true;
  } catch (e) {
    if (e instanceof Spielfehler) return false;
    throw e;
  }
}
const eigene = (l: Lage, s: number) => l.z.operationen.filter((o) => o.staat === s);
const armeenVon = (l: Lage, o: Operation) => o.phasen.flatMap((p) => p.armeen.flatMap((id) => l.armeen.get(id) ?? []));
/** Was nur für die Operation galt, gilt danach nicht weiter */
function gibFrei(armeen: readonly Armee[]) {
  for (const a of armeen) {
    streiche(a);
    Object.assign(a, { art: AUSGEWOGEN, feuer: 0, start: [SOFORT, 0, 0] });
  }
}

/** Täglich: eigene Operationen starten, in Gang halten oder abbrechen. Vor allen anderen Entscheidungen an der Front. */
export function fuehreEigene(l: Lage, s: number) {
  if (!l.r.c.ki.plantOperationen || mensch(l, s)) return;
  const { ki } = l.r.c;
  const t = l.z.stunde;
  for (const o of eigene(l, s)) {
    const da = armeenVon(l, o);
    const haupt = da.find((a) => a.art !== FESSELN);
    const nr = o.phasen.findIndex((p) => haupt && p.armeen.includes(haupt.id));
    const phase = o.phasen[nr];
    if (!offen(o) || !haupt || !phase || gewarnt(l, s) >= 0 || !lohnt(l, o, haupt, phase.steckt)) {
      if (offen(o)) versuche(l, s, { typ: "operation.ende", operation: o.id });
      gibFrei(da);
      // Nachlesen muss sie hier niemand
      l.z.operationen = l.z.operationen.filter((x) => x !== o);
      continue;
    }
    if (o.seit < 0) {
      if (haupt.plan >= ki.operationVorbereitung && mittlereOrga(l.jeArmee.get(haupt.id) ?? []) >= 0.8)
        versuche(l, s, { typ: "operation.start", operation: o.id, in: ki.operationVorlauf });
      continue;
    }
    if (o.seit <= t) for (const p of o.phasen) for (const a of p.armeen.flatMap((id) => l.armeen.get(id) ?? [])) schone(l, o, p, a);
  }
}
/** Ist sie noch aussichtsreich? Vor dem Start gilt fast dieselbe Übermacht wie für den Entschluss, danach hält sie länger durch. */
function lohnt(l: Lage, o: Operation, haupt: Armee, steckt: number): boolean {
  const { ki } = l.r.c;
  const t = l.z.stunde;
  if (steckt >= 0 && t - steckt > ki.operationSteckt * 24) return false;
  if (o.seit >= 0 && t - o.seit > ki.operationTage * 24) return false;
  const { q } = kraefte(l, haupt);
  return q >= angriffAb(l, o.staat) * (o.seit < 0 || o.seit > t ? 0.8 : 0.5);
}

/** Neue Operation, wenn der Schwerpunkt stark genug ist und genug Armeen daneben stehen. Höchstens eine zugleich. */
export function planeOperation(l: Lage, s: number, an: readonly Armee[], schwer: Armee | undefined) {
  const { ki, armee } = l.r.c;
  const { netz } = l.r;
  if (!ki.plantOperationen || !schwer || mensch(l, s) || gewarnt(l, s) >= 0 || eigene(l, s).some(offen)) return;
  const zahl = (a: Armee) => l.jeArmee.get(a.id)?.length ?? 0;
  const orga = (a: Armee) => mittlereOrga(l.jeArmee.get(a.id) ?? []);
  const frei = an.filter((a) => a.auftrag === "front" && !a.los && !a.pause && !a.raeumt && !a.entsetzt && !a.zange && zahl(a) >= 3);
  if (frei.length < ki.operationArmeen || !frei.includes(schwer)) return;
  const ab = angriffAb(l, s);
  const vorne = (l.jeArmee.get(schwer.id) ?? []).filter((b) => netz.km(b.ort, schwer.anker) <= armee.kmVonFrontAnker * 1.2).length;
  if (kraefte(l, schwer).q < ab || orga(schwer) < 0.8 || vorne < zahl(schwer) * 0.6) return;
  const ziel = schwer.ziel >= 0 && l.darf(s, schwer.ziel) === FEIND ? schwer.ziel : waehleZiel(l, schwer);
  if (ziel < 0) return;
  const aussicht = aussichtFuer(l, schwer, ziel, gemeldet(l, s));
  if (!aussicht || aussicht.mitte < ki.operationAb) return;
  const weg = angriffsweg(l, schwer, ziel).slice(1);
  const erste = weg.find((i) => l.darf(s, i) === FEIND);
  if (erste === undefined) return;

  const daneben = frei
    .filter((a) => a !== schwer && netz.km(a.anker, schwer.anker) <= ki.operationKm)
    .sort((x, y) => netz.km(x.anker, schwer.anker) - netz.km(y.anker, schwer.anker) || x.id - y.id);
  // Wer selbst stark genug ist, verbreitert später die Bresche oder greift für sich an. Wer das nicht ist, bindet den Gegner,
  // solange er es sich leisten kann.
  const schwach = (q: number) => q >= ki.fesselnAb && q < ab;
  const zweite = daneben.find((a) => kraefte(l, a).q >= ab);
  const zweitesZiel = zweite ? waehleZiel(l, zweite, [ziel]) : -1;
  const folgt = zweite && zweitesZiel >= 0 ? zweite : undefined;
  const binden = daneben.filter((a) => a !== folgt && orga(a) >= 0.7 && schwach(kraefte(l, a).q)).slice(0, ki.fesselnArmeen);
  if (!binden.length && !folgt) return;

  // Nach dem halben Weg gilt die Bresche als geschlagen
  const halb = weg.length > 3 ? (weg[Math.floor(weg.length / 2)] as number) : -1;
  const plaene = schwer.ziel === ziel ? schwer.plan : 0;
  const alle = [schwer, ...binden, ...(folgt ? [folgt] : [])];
  gibFrei(alle);
  Object.assign(schwer, { ziel: halb >= 0 && l.darf(s, halb) === FEIND ? halb : ziel, haltung: 1, luft: true, plan: plaene });
  if (schwer.ziel !== ziel) schwer.etappen = [ziel];
  if (ki.operationFeuer) Object.assign(schwer, { feuer: ki.operationFeuer, feuerort: erste });
  for (const a of binden) Object.assign(a, { art: FESSELN, haltung: 0 });
  if (folgt) Object.assign(folgt, { ziel: zweitesZiel, haltung: 1, luft: true });

  const phasen = [binden, [schwer], folgt ? [folgt] : []].filter((x) => x.length).map((x) => x.map((a) => a.id));
  const ort = netz.ortsname(ziel);
  const name = ort.length <= 12 ? `Vorstoß auf ${ort}` : ort.slice(0, 24);
  if (!versuche(l, s, { typ: "operation.neu", name, phasen })) return gibFrei(alle);
  const o = l.z.operationen.at(-1) as Operation;
  const nr = binden.length ? 1 : 0;
  if (nr) versuche(l, s, { typ: "operation.beginn", operation: o.id, phase: 1, beginn: [P_STUNDEN, ki.fesselnStunden] });
  if (folgt)
    versuche(l, s, {
      typ: "operation.beginn",
      operation: o.id,
      phase: nr + 1,
      beginn: [P_ZIELE, schwer.etappen.length ? 50 : 100],
    });
  planeLuft(l, s, o, nr, schwer);
  planeFernschlaege(l, s, o, nr, ziel);
}

const leer = { einsatz: 0, nach: 0, zone: -1, ziel: -1, folgt: 0, wer: [] as number[], n: [0, 0, 0] as [number, number, number] };
/** Ein Teil der Geschwader, die hinreichen: Hubschrauber und Jets begleiten den Stoß, die übrigen Jets halten den Himmel frei */
function planeLuft(l: Lage, s: number, o: Operation, phase: number, haupt: Armee) {
  const { ki } = l.r.c;
  const zone = zoneVon(l, haupt);
  if (zone < 0) return;
  const da = l.z.geschwader
    .filter((g) => g.staat === s && !g.hand && g.zahl > 0 && reicht(l, g, zone))
    .sort((x, y) => y.zahl - x.zahl || x.id - y.id);
  const teil = (art: number) => {
    const alle = da.filter((g) => g.art === art);
    return alle.slice(0, Math.ceil(alle.length * ki.operationLuft));
  };
  const jets = teil(JET);
  // Fehlt der Vorteil am Himmel, kommt er zuerst
  const hoheit = jets.slice(0, Math.ceil(jets.length * (l.vorteil(s, haupt.anker) < 0.2 ? 0.6 : 0.3)));
  const boden = [...jets.slice(hoheit.length), ...teil(HUB)];
  const setze = (wer: typeof da, auftrag: number, nr: number, folgt: number) =>
    wer.length &&
    versuche(l, s, {
      ...{ typ: "operation.einsatz", operation: o.id, ...leer, phase: nr, art: E_LUFT, auftrag, zone, folgt },
      wer: wer.map((g) => g.id),
    });
  setze(hoheit, UEBERLEGENHEIT, 0, 0);
  setze(boden, UNTERSTUETZUNG, phase, haupt.id);
}
/** Schläge auf das, was dem Gegner hinter der Einbruchstelle Nachschub bringt. Einschlag, wenn der Hauptstoß beginnt. */
function planeFernschlaege(l: Lage, s: number, o: Operation, phase: number, ziel: number) {
  const { z, r } = l;
  const { ki, fern } = r.c;
  const st = l.staat(s);
  const geplant = vorgemerkt(l, s);
  const vorrat = [0, 1, 2].map((i) =>
    Math.floor(Math.max(0, (st.lager[DROHNE + i] as number) - (geplant[i] as number)) * ki.operationFern),
  ) as [number, number, number];
  if (vorrat[0] < 8 && vorrat[1] + vorrat[2] < 1) return;
  const plaetze = startplaetze(l, s);
  const orte = [...new Set([...r.netz.depots, ...r.flugplaetze])]
    .filter((d) => d !== ziel && r.netz.km(d, ziel) <= ki.operationFernKm && l.verfeindet(s, z.besitz[d] as number))
    .flatMap((d) =>
      [Z_DEPOT, Z_FLUGPLATZ, Z_BAHN]
        .filter((art) => istZiel(l, d, art) && (z.schaeden[d]?.[art] ?? 0) < 50)
        .slice(0, 1)
        .map((art) => ({ d, art, km: r.netz.km(d, ziel) })),
    )
    .sort((x, y) => x.km - y.km || x.d - y.d)
    .slice(0, ki.operationZiele);
  orte.forEach(({ d, art }, j) => {
    const [, weit] = startplatz(l, s, d, plaetze);
    const n = vorrat.map((x, i) =>
      weit <= (fern.reichweite[i] as number) ? Math.min(Math.floor(x / (orte.length - j)), fern.hoechstensJeSchlag[i] as number) : 0,
    ) as [number, number, number];
    if (!n.some((x) => x > 0)) return;
    if (versuche(l, s, { ...{ typ: "operation.einsatz", operation: o.id, ...leer, phase, art: E_SCHLAG, auftrag: art, ziel: d }, n }))
      n.forEach((x, i) => {
        vorrat[i] = (vorrat[i] as number) - x;
      });
  });
}
