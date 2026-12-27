/** Einziger Weg, auf dem Spieldaten den Server verlassen. Was hier nicht steht, sieht niemand. */
import { offen, type Operation } from "../shared/operationen.ts";
import type { Bericht } from "../shared/regeln.ts";
import type { Vorgabe } from "../shared/vorgaben.ts";
import { type DienstSicht, dienstsicht } from "./dienstsicht.ts";
import { fernbild } from "./dienste.ts";
import { artVon, sichtfeld, sichtungen } from "./aufklaerung.ts";
import { gezeigterStand } from "./kifeuer.ts";
import { aussichtPlan, gueteBekannt } from "./einschaetzung.ts";
import { einblick } from "./unternehmen.ts";
import { bekannteZellen } from "./kessel.ts";
import { Spielfehler, streu } from "./basis.ts";
import { aufstellbar } from "./befehle.ts";
import { FEIND, type Lage } from "./lage.ts";
import { stadtstand } from "./kampfweise.ts";
import { sollVon } from "./nachschub.ts";
import { bedarf, einkauf, fest, forschungstage, heeresmangel, N_FELD, raffinerieausfall, sperren, stromausfall } from "./industrie.ts";
import { dichte, strebt } from "./besatzung.ts";
import { gruende, type Gruende } from "./rueckhalt.ts";
import { produktion, rekruten, ruestungProTag } from "./ruestung.ts";
import { type FlotteSicht, type FremdeFlotte, type SeeSicht, seesicht } from "./seesicht.ts";
import type { Kampf, Truppe } from "./sichtfelder.ts";
import { trageVerlaeufeEin, type Verlaufsicht } from "./verlaufsicht.ts";
import { type Stand, werte } from "./wertung.ts";
import {
  AUF_SEE,
  type Angebot,
  type Antrag,
  type Bund,
  type Drohung,
  type Friede,
  type Armee,
  type Front,
  type Gefecht,
  type Geschwader,
  JET,
  type Kessel,
  type Krieg,
  leer,
  type Material,
  type Meldung,
  MITTEL,
  type Schlag,
  type Stellung,
  type Lieferung,
  type Ultimatum,
  type Vorlage,
  type Vorrat,
} from "./zustand.ts";

/** Fremde Truppen je Zelle und Staat: Zelle, Staat, Brigaden, Soldaten, Art, gesehen in Spielstunde, Quelle (1 Satellit, 2 Netz). Verbündete genau, alle anderen geschätzt. */
export type Fremde = [number, number, number, number, number, number, number?];

export interface HeerSicht {
  reserve: number;
  ausbildung: [number, number][];
  lager: Vorrat;
  /** Sollbestand aller Brigaden, dazu was die Truppe hat */
  soll: Material;
  truppe: Material;
  menschen: number;
  menschenSoll: number;
  linien: Vorrat;
  anlauf: Vorrat;
  proTag: Vorrat;
  etatProTag: number;
  wirtschaft: number;
  aushebung: number;
  rekrutenProTag: number;
  stab: boolean;
  vertretung: boolean;
  vorlagen: Vorlage[];
  aufstellbar: number;
  gefallen: number;
  verloren: Vorrat;
  verbraucht: Vorrat;
  kapituliert: boolean;
  /** Rückhalt im Land, 0 bis 100, und was ihn seit gestern verändert */
  rueckhalt: number;
  gruende: Gruende;
  verwaltung: number;
}
/** Besetzte Region: wer sie hält, wem sie gehört, Einwohner, Widerstand in Prozent, dazu nur für eigene: wohin er strebt und Soldaten je 1.000 Einwohner */
export type Besatzung = [number, number, number, number, number, number];
export interface IndustrieSicht {
  mobil: number;
  leistung: number;
  verschleiss: number;
  /** Öl, Stahl, Chips. Vorrat in Tagen, der Rest in Prozent: eigener Anteil am Bedarf, gedeckter Bedarf, fehlend, davon für Truppe und Rüstung */
  vorrat: number[];
  eigen: number[];
  zufuhr: number[];
  mangel: number[];
  heer: number[];
  /** So viel Prozent des Fehlenden, die wir gerade einkaufen können */
  kauf: number[];
  /** Ausfall in Prozent */
  strom: number;
  raffinerien: number;
  werkstatt: number[];
  forschung: { feld: number; anteil: number; stand: number[]; tage: number[] };
  lieferungen: Lieferung[];
}
/** Fremde Luftwaffe und Flugabwehr an einem Ort: Zelle, Staat, Kampfflugzeuge, Hubschrauber, Batterien mittel und weit */
export type FremdeLuft = [number, number, number, number, number, number];
export type GeschwaderSicht = Omit<Geschwader, "id" | "staat">;
export type StellungSicht = Omit<Stellung, "id" | "staat">;
export interface LuftSicht {
  luftstab: boolean;
  fernstab: boolean;
  feuer: number;
  /** Gegen uns gestartet und davon abgefangen, je Drohnen, Marschflugkörper, ballistische Raketen */
  abwehr: number[];
  /** Von uns gestartet und davon durchgekommen */
  fern: number[];
  ursache: number[];
}
/** Kessel, soweit wir ihn kennen. Vorrat in Prozent, Ausbruch und Sammelzeit nur bei eigenen Truppen, sonst -1. */
export interface KesselSicht {
  staat: number;
  seit: number;
  zellen: number[];
  brigaden: number;
  soldaten: number;
  vorrat: number;
  ausbruch: boolean;
  sammeln: number;
}
/** Gezeichnete Linien stehen getrennt in `linien`: Die Vorbereitung ändert sich stündlich, die Linien selten */
export type ArmeeSicht = Omit<Armee, "staat" | "id" | "linien" | "rueckfall" | "regeln" | "general" | "vorgabe" | "lauf">;
/** Wer eine Armee führt und was sie von selbst tut. Ändert sich selten, deshalb getrennt. */
export type Fuehrungssicht = Pick<Armee, "regeln" | "general" | "vorgabe">;
export type Operationssicht = Omit<Operation, "id">;
/** Armee eines Verbündeten in einer gemeinsamen Operation: ihr Plan und wie weit sie ist, nicht mehr */
export type Partnersicht = Pick<
  Armee,
  | "staat"
  | "name"
  | "auftrag"
  | "art"
  | "anker"
  | "ziel"
  | "etappen"
  | "erreicht"
  | "start"
  | "feuer"
  | "feuerBis"
  | "ab"
  | "los"
  | "pause"
  | "plan"
  | "fertig"
  | "linien"
  | "umgang"
> & {
  /** Erwartete Tage bis zum letzten Ziel nach der Rechnung ihres Stabs, leer, wenn sie sich nicht schätzen lässt */
  tage: number[];
  /** Laufender oder letzter Angriff, sonst null */
  bericht: Pick<Bericht, "seit" | "bis" | "ende" | "aussicht"> | null;
};
export type Berichtsicht = Omit<Bericht, "staat" | "id">;
export type Liniensicht = Pick<Armee, "linien" | "rueckfall">;
export type Frontsicht = Pick<Front, "gegner" | "armeen" | "zellen" | "wer" | "fest">;
export interface Ansicht {
  zeit: { start: string; stunde: number; ende: number; art: string };
  ich: { id: string; name: string; staat: string | null };
  spieler: { id: string; name: string; staat: string | null; punkte: number | null }[];
  /** Zellen, die nicht mehr ihrem Staat vom Kartenstart gehören */
  besitz: Record<string, number>;
  /** Zellen, die durch Verträge einem anderen Staat gehören als zu Beginn */
  recht: Record<string, number>;
  besatzung: Record<string, Besatzung>;
  truppen: Record<string, Truppe>;
  fremde: Record<string, Fremde>;
  /** Ganzer Weg der von Hand geführten Brigaden, wenn er länger als ein Schritt ist */
  wege: Record<string, number[]>;
  armeen: Record<string, ArmeeSicht>;
  /** Nur Armeen mit gezeichneten Angriffslinien oder Rückfalllinie */
  linien: Record<string, Liniensicht>;
  fronten: Record<string, Frontsicht>;
  fuehrung: Record<string, Fuehrungssicht>;
  /** Laufende und abgeschlossene Operationen */
  berichte: Record<string, Berichtsicht>;
  /** Geplante, laufende und beendete Operationen, die wir führen oder zu denen uns ein Verbündeter eingeladen hat */
  operationen: Record<string, Operationssicht>;
  /** Fremde Armeen in diesen Operationen */
  partner: Record<string, Partnersicht>;
  /** schwer: Armee im Schwerpunkt oder 0, stufe: wie stark die anderen abgeben */
  gruppen: { id: number; name: string; schwer: number; stufe: number; vorgabe: Vorgabe }[];
  kessel: Record<string, KesselSicht>;
  /** Güte der eigenen Truppe und grob die der Gegner, 0 bis 100 */
  guete: Record<string, number>;
  /** Laufende Gefechte mit eigener oder verbündeter Beteiligung, je Zelle */
  gefechte: Record<string, Kampf>;
  /** Verlauf laufender und beendeter Gefechte, ohne die Kurve */
  verlaeufe: Record<string, Verlaufsicht>;
  /** Kurven in Stücken, Schlüssel „Verlauf.Stück“: abwechselnd Stunde seit Beginn und unsere Aussicht in Prozent */
  kurven: Record<string, number[]>;
  /** Jüngste Gebietswechsel in unseren Kriegen: Spielstunde, vorheriger Besitzer, eigene Armee oder 0 */
  bewegt: Record<string, [number, number, number]>;
  /** Wie weit unsere Stellungen in eigenen Zellen am Gegner ausgebaut sind, in Prozent, auf Zwanziger gerundet */
  ausbau: Record<string, number>;
  heer: HeerSicht | null;
  industrie: IndustrieSicht | null;
  luft: LuftSicht | null;
  geschwader: Record<string, GeschwaderSicht>;
  stellungen: Record<string, StellungSicht>;
  fremdeLuft: Record<string, FremdeLuft>;
  /** Eigene Fernschläge, die noch nicht angekommen sind */
  schlaege: Omit<Schlag, "staat">[];
  /** Unser Vorteil in der Luft je Zone, -100 bis 100 */
  himmel: Record<string, number>;
  /** Schäden in Prozent je Zelle: Depot, Bahn, Flugplatz, Rüstungsbetriebe, ab dem sechsten Platz der Hafen. Beim Gegner auf Zehner geschätzt. */
  schaeden: Record<string, number[]>;
  /** Jüngste Einschläge: Zelle, Spielstunde, Angreifer, gestartet, durchgekommen, Zielart */
  einschlaege: Record<string, number[]>;
  see: SeeSicht | null;
  flotten: Record<string, FlotteSicht>;
  fremdeFlotten: Record<string, FremdeFlotte>;
  /** Je Seezone: unser Vorteil von -100 bis 100, der Anteil unseres Verkehrs, den der Feind aufhält, die Gefahr für alle, in Prozent */
  meer: Record<string, [number, number, number]>;
  /** Jüngste Versenkungen, an denen wir oder Verbündete beteiligt waren: Seezone, Spielstunde, Staat, Klasse, Zahl */
  versenkungen: Record<string, [number, number, number, number, number]>;
  welt: {
    kriege: Omit<Krieg, "bewegung">[];
    pakte: [number, number, number][];
    buende: Bund[];
    antraege: Antrag[];
    reparationen: [number, number, number, number][];
    neutral: [number, number][];
    frieden: Friede[];
    /** Rückhalt in Staaten, in denen er bröckelt: 1 angespannt, 2 schwach, 3 gebrochen */
    stimmung: [number, number][];
    ultimaten: Ultimatum[];
    ruhe: [number, number, number][];
    kapituliert: number[];
    /** Handelssperren: wer, gegen wen, 1 nur Technik oder 2 alles */
    sanktionen: [number, number, number][];
    /** Zellen mit Raffinerie */
    raffinerien: number[];
    /** Gibt es in dieser Partie Atomwaffen? */
    atom: boolean;
    drohungen: Drohung[];
    /** Zelle, Spielstunde, Angreifer, Ziel */
    atomschlaege: [number, number, number, number][];
    ausgang: "" | "atomkrieg";
  };
  /** Nur, was den eigenen Staat betrifft */
  durchmarsch: { wir: number[]; uns: number[] };
  angebote: Angebot[];
  dienste: DienstSicht | null;
  /** Gegen wen wir einen Gegenschlag führen könnten und bis wann */
  vergeltung: { an: number; bis: number }[];
  meldungen: Record<string, Meldung>;
  wertung: Stand[];
}

const p = (x: number) => Math.round(x * 100);
const runde = (x: number, auf: number) => Math.round(x / auf) * auf;

/** Unser Bild von einem Gefecht. Der Gegner erscheint geschätzt, seine Vorbereitung und Versorgung gar nicht. */
function kampf(l: Lage, ich: number, g: Gefecht, angriff: boolean): Kampf {
  const f = 1 + (streu(g.zelle, ich, g.seit) - 0.5) * 2 * l.r.c.aufklaerung.fehlerNah;
  const weg = angriff ? g.stand - g.mittel : g.mittel - g.stand;
  return [
    g.von,
    angriff ? 1 : 0,
    (angriff ? g.d : g.a)[0] as number,
    gezeigterStand(g, angriff),
    weg > 0.03 ? 1 : weg < -0.03 ? -1 : 0,
    g.seit,
    angriff ? g.brA : g.brD,
    angriff ? g.imA : g.imD,
    Math.max(1, Math.round((angriff ? g.brD : g.brA) * f)),
    runde(angriff ? g.verlustA : g.verlustD, 10),
    runde((angriff ? g.verlustD : g.verlustA) * f, 50),
    runde(p(angriff ? g.q : 1 / Math.max(0.01, g.q)), 10),
    angriff ? runde(p(g.grab), 10) : p(g.grab),
    angriff ? p(g.plan) : -1,
    p(g.fluss),
    (angriff ? g.aufA : g.aufD) ? 1 : 0,
    (angriff ? g.aufD : g.aufA) ? 1 : 0,
    p(angriff ? g.vorratA : g.vorratD),
    g.richtungen,
    // Womit der Gegner angreift und wie er sich wehrt, erkennt nur, wer selbst Aufklärer im Gefecht hat
    angriff || g.aufD ? g.weise : -1,
    angriff || g.aufD ? p(g.nutzen) : -1,
    runde(p(g.dichte), 10),
    angriff && !g.aufA ? -1 : runde(p(g.ausweicht), 10),
    angriff && !g.aufA ? -1 : g.drohnen ? 1 : 0,
    ...stadtstand(l, g.zelle),
  ];
}

/** Verbündete sagen, wie viele es sind. Beim Gegner zählt nur, was gesichtet ist. */
const berichtsicht = ({ staat: _s, id: _i, ...x }: Bericht): Berichtsicht => ({
  ...x,
  sie: Math.round(x.sie),
  faktoren: x.faktoren.map((f) => Math.round((f / Math.max(1, x.stunden)) * 100) / 100),
});
/** Schätzungen der Verbündeten, höchstens einmal am Tag und bei neuem Plan gerechnet. Nur ein Zwischenspeicher, kein Teil des Spielstands. */
const geschaetzt = new WeakMap<object, Map<number, { fuer: string; tage: number[] }>>();
function partnersicht(l: Lage, x: Armee): Partnersicht {
  const { staat, name, auftrag, art, anker, ziel, etappen, erreicht, start, feuer, feuerBis, ab, los, pause, fertig, linien, umgang } = x;
  let m = geschaetzt.get(l.r);
  if (!m) geschaetzt.set(l.r, (m = new Map()));
  const fuer = [l.z.seed, Math.floor(l.z.stunde / 24), art, x.haltung, ziel, ...etappen].join();
  let y = m.get(x.id);
  if (y?.fuer !== fuer) {
    const w = aussichtPlan(l, x);
    // Für Linien ist nur die erste Etappe geeicht, die weiteren zählen gleich lang
    const mal = linien[ziel] ? 1 + etappen.length : 1;
    m.set(x.id, (y = { fuer, tage: w ? w.tage.map((t) => t * mal) : [] }));
  }
  const b = x.lauf ?? l.z.berichte.findLast((z) => z.armee === x.id);
  return {
    ...{ staat, name, auftrag, art, anker, ziel, etappen, erreicht, start, feuer, feuerBis, ab, los, pause, fertig, linien, umgang },
    plan: Math.round(x.plan * 50) / 50,
    tage: y.tage,
    bericht: b ? { seit: b.seit, bis: b.bis, ende: b.ende, aussicht: b.aussicht } : null,
  };
}
function kesselsicht(l: Lage, ich: number, x: Kessel, zellen: number[]): KesselSicht {
  const a: KesselSicht = { staat: x.staat, seit: x.seit, zellen, brigaden: 0, soldaten: 0, vorrat: -1, ausbruch: false, sammeln: -1 };
  if (!l.freund[ich * l.S + x.staat]) {
    for (const i of zellen) {
      const s = l.staat(ich).sichtungen[i];
      a.brigaden += s?.[2] ?? 0;
      a.soldaten += s?.[3] ?? 0;
    }
    return a;
  }
  const da = new Set(zellen);
  let vorrat = 0;
  for (const b of l.jeStaat[x.staat] ?? []) {
    if (!da.has(b.ort) || b.menschen <= 0) continue;
    a.brigaden++;
    a.soldaten += b.menschen;
    vorrat += b.vorrat;
  }
  if (x.staat === ich) Object.assign(a, { vorrat: p(vorrat / Math.max(1, a.brigaden)), ausbruch: x.ausbruch, sammeln: x.sammeln });
  return a;
}

export function sicht(l: Lage, id: string): Ansicht {
  const { z } = l;
  const { nr } = l.r;
  const s = z.spieler[id];
  if (!s) throw new Spielfehler("Unbekannter Spieler.");
  const ich = s.staat === null ? -1 : (nr.get(s.staat) ?? -1);
  const vorbei = z.stunde >= z.ende;

  const gefuehrt = new Map<number, Stand>();
  for (const x of Object.values(z.spieler)) {
    const n = x.staat === null ? undefined : nr.get(x.staat);
    if (n !== undefined && !gefuehrt.has(n)) gefuehrt.set(n, werte(l, n, vorbei || n === ich));
  }
  const a: Ansicht = {
    zeit: { start: z.start, stunde: z.stunde, ende: z.ende, art: z.art },
    ich: { id: s.id, name: s.name, staat: s.staat },
    spieler: Object.values(z.spieler).map((x) => ({
      id: x.id,
      name: x.name,
      staat: x.staat,
      punkte: x.staat === null ? null : (gefuehrt.get(nr.get(x.staat) ?? -1)?.punkte ?? null),
    })),
    besitz: l.gewechselt(),
    recht: l.abgetreten(),
    besatzung: besatzung(l, ich),
    truppen: {},
    wege: {},
    fremde: {},
    armeen: {},
    linien: {},
    fronten: {},
    fuehrung: {},
    berichte: {},
    operationen: {},
    partner: {},
    gruppen: [],
    kessel: {},
    guete: {},
    gefechte: {},
    verlaeufe: {},
    kurven: {},
    bewegt: {},
    ausbau: {},
    heer: null,
    industrie: null,
    luft: null,
    geschwader: {},
    stellungen: {},
    fremdeLuft: {},
    schlaege: [],
    himmel: {},
    schaeden: {},
    einschlaege: {},
    see: null,
    flotten: {},
    fremdeFlotten: {},
    meer: {},
    versenkungen: {},
    welt: {
      kriege: z.kriege.map(({ bewegung: _, ...w }) => w),
      pakte: z.pakte,
      buende: z.buende,
      antraege: z.antraege,
      reparationen: z.reparationen,
      neutral: z.neutral,
      frieden: z.frieden,
      stimmung: z.staaten.flatMap((x, i) => {
        const stufe = x.kapituliert ? 0 : x.rueckhalt < 25 ? 3 : x.rueckhalt < l.r.c.rueckhalt.voll ? 2 : x.rueckhalt < 60 ? 1 : 0;
        return stufe ? [[i, stufe] as [number, number]] : [];
      }),
      ultimaten: z.ultimaten,
      ruhe: z.ruhe,
      kapituliert: z.staaten.flatMap((x, i) => (x.kapituliert ? [i] : [])),
      sanktionen: z.sanktionen.map(([x, y, wie]) => [x, y, wie]),
      raffinerien: fest(l.r).raffinerien.flat(),
      atom: z.atom,
      drohungen: z.drohungen,
      atomschlaege: z.atomschlaege,
      ausgang: z.ausgang,
    },
    durchmarsch: { wir: [], uns: [] },
    angebote: [],
    dienste: null,
    vergeltung: [],
    meldungen: {},
    wertung: [...gefuehrt.values()].sort((x, y) => y.punkte - x.punkte || x.staat - y.staat),
  };
  if (ich < 0) return a;

  const st = l.staat(ich);
  a.durchmarsch = {
    wir: z.durchmarsch.filter((x) => x[1] === ich).map((x) => x[0]),
    uns: z.durchmarsch.filter((x) => x[0] === ich).map((x) => x[1]),
  };
  a.angebote = z.angebote.filter((x) => x.von === ich || x.an === ich);
  a.dienste = dienstsicht(l, ich);
  a.vergeltung = z.vergeltung.filter((x) => x.von === ich).map(({ an, bis }) => ({ an, bis }));
  for (const m of st.meldungen) a.meldungen[m.id] = m;
  for (const x of z.armeen)
    if (x.staat === ich) {
      const { staat: _s, id: nummer, linien, rueckfall, regeln, general, vorgabe, lauf, ...rest } = x;
      a.fuehrung[nummer] = { regeln, general: { ...general, erf: Math.round(general.erf * 100) / 100 }, vorgabe };
      if (lauf) a.berichte[lauf.id] = berichtsicht(lauf);
      if (rueckfall.length || Object.keys(linien).length) a.linien[nummer] = { linien, rueckfall };
      // Nur in ganzen Prozent, sonst ginge jede Armee im Angriff mit jeder Sendung neu hinaus
      const [anfang, weg] = rest.anlauf;
      const anlauf: [number, number] = [anfang, Math.round((Math.floor((weg * 100) / Math.max(1, anfang)) * anfang) / 100)];
      a.armeen[nummer] = { ...rest, anlauf, plan: Math.round(rest.plan * 50) / 50 };
    }
  for (const x of z.berichte) if (x.staat === ich) a.berichte[x.id] = berichtsicht(x);
  for (const { id: nummer, staat, gegner, armeen, zellen, wer, fest } of z.fronten)
    if (staat === ich) a.fronten[nummer] = { gegner, armeen, zellen, wer, fest };
  a.gruppen = z.gruppen.filter((g) => g.staat === ich).map(({ staat: _s, ...g }) => g);
  for (const o of z.operationen) {
    const x = einblick(l, o, ich);
    if (!x) continue;
    const { id: nummer, phasen, ...rest } = x;
    a.operationen[nummer] = {
      ...rest,
      phasen: phasen.map((p) => ({ ...p, einsaetze: p.einsaetze.map(({ vorher: _, ...e }) => e) })),
    };
    if (!offen(x)) continue;
    for (const n of x.phasen.flatMap((p) => p.armeen)) {
      const y = l.armeen.get(n);
      if (y && y.staat !== ich) a.partner[n] = partnersicht(l, y);
    }
  }
  for (const x of z.kessel) {
    const zellen = bekannteZellen(l, ich, x);
    if (zellen.length) a.kessel[x.id] = kesselsicht(l, ich, x, zellen);
  }
  for (let i = 0; i < l.S; i++) if (i === ich || l.verfeindet(ich, i)) a.guete[i] = gueteBekannt(l, ich, i);
  const freund = (s: number) => l.freund[ich * l.S + s] === 1;
  for (const g of z.gefechte) {
    const angriff = g.a.some(freund);
    if (angriff || g.d.some(freund)) a.gefechte[g.zelle] = kampf(l, ich, g, angriff);
  }
  trageVerlaeufeEin(l, ich, a);
  const eigene = new Set(z.armeen.filter((x) => x.staat === ich).map((x) => x.id));
  for (const [i, stunde, vorher, armee] of z.bewegt) {
    if (freund(vorher) || freund(z.besitz[i] as number)) a.bewegt[i] = [stunde, vorher, eigene.has(armee) ? armee : 0];
  }

  if (l.imKrieg[ich]) {
    const maske = l.frontmaske();
    for (let i = 0; i < maske.length; i++)
      if (maske[i] && z.besitz[i] === ich && (z.bau[i] as number) >= 10) a.ausbau[i] = runde(z.bau[i] as number, 20);
  }

  const will = leer();
  const hat = leer();
  let menschen = 0;
  let menschenSoll = 0;
  for (const b of l.jeStaat[ich] ?? []) {
    const w = sollVon(l, b);
    menschen += b.menschen;
    menschenSoll += w.menschen;
    for (let i = 0; i < 5; i++) {
      will[i] = (will[i] as number) + (w.mat[i] as number);
      hat[i] = (hat[i] as number) + (b.mat[i] as number);
    }
    a.truppen[b.id] = [
      b.ort,
      b.lage === AUF_SEE ? -1 : (b.weg[0] ?? -1),
      b.lage === AUF_SEE ? b.ort : (b.weg.at(-1) ?? -1),
      b.armee,
      b.vorlage,
      b.menschen,
      ...b.mat,
      p(b.orga),
      p(b.grab),
      p(b.vorrat),
      p(b.versorgt),
      b.lage,
      artVon(b),
      b.bereit > z.stunde ? b.bereit : 0,
      b.hand,
      b.kampf === z.stunde && z.stunde > 0 ? 1 : 0,
      b.befehl,
      b.fort > 0 && b.lage !== AUF_SEE && b.weg.length && l.darf(ich, b.weg[0] as number) === FEIND ? runde(p(b.fort), 10) : 0,
      runde(p(b.erf), 5),
      b.weg.length ? b.warte : 0,
      b.weg.length && b.takt ? 1 : 0,
    ];
    if (b.hand && b.lage !== AUF_SEE && b.weg.length > 1) a.wege[b.id] = b.weg;
  }
  a.heer = {
    reserve: st.reserve,
    ausbildung: st.ausbildung,
    lager: st.lager,
    soll: will,
    truppe: hat,
    menschen,
    menschenSoll,
    linien: st.linien,
    anlauf: st.anlauf,
    proTag: produktion(l, ich).map((x) => Math.round(x * 100) / 100) as Vorrat,
    etatProTag: Math.round(ruestungProTag(l, ich) * 100) / 100,
    wirtschaft: st.wirtschaft,
    aushebung: st.aushebung,
    rekrutenProTag: rekruten(l, ich),
    stab: st.stab,
    vertretung: st.vertretung,
    vorlagen: st.vorlagen,
    aufstellbar: aufstellbar(l, ich),
    gefallen: st.gefallen,
    verloren: st.bilanz.verloren,
    verbraucht: st.bilanz.verbraucht,
    kapituliert: st.kapituliert,
    rueckhalt: Math.round(st.rueckhalt * 10) / 10,
    gruende: gruende(l, ich),
    verwaltung: st.verwaltung,
  };

  const drei = [0, 1, 2] as const;
  a.industrie = {
    mobil: st.mobil,
    leistung: st.leistung,
    verschleiss: st.verschleiss,
    vorrat: st.vorrat.map((x) => Math.round(x)),
    eigen: drei.map((g) => p(Math.min(9, st.foerderung[g] / (fest(l.r).verbrauch[ich]?.[g] ?? 1) / bedarf(l, ich, g)))),
    zufuhr: st.zufuhr.map(p),
    mangel: st.mangel.map(p),
    heer: drei.map((g) => p(heeresmangel(l, ich, g))),
    kauf: einkauf(l, ich, sperren(l, ich)).map(p),
    strom: p(stromausfall(l, ich)),
    raffinerien: p(raffinerieausfall(l, ich)),
    werkstatt: st.werkstatt,
    forschung: {
      ...st.forschung,
      stand: st.forschung.stand.map((x) => Math.round(x * 1000) / 1000),
      tage: Array.from({ length: N_FELD }, (_, i) => {
        const t = forschungstage(l, ich, i) * (1 - ((st.forschung.stand[i] as number) % 1));
        return Number.isFinite(t) ? Math.ceil(t) : -1;
      }),
    },
    lieferungen: z.lieferungen.filter((x) => x.von === ich || x.an === ich),
  };
  const feld = sichtfeld(l, ich);
  for (const [i, x] of Object.entries(st.sichtungen))
    if (!feld[Number(i)])
      a.fremde[`${i}:${x[1]}`] = x[4] ? [Number(i), x[1], x[2], x[3], 0, x[0], x[4]] : [Number(i), x[1], x[2], x[3], 0, x[0]];
  // Netze berichten auch aus Staaten, mit denen wir nicht im Krieg sind
  for (const x of fernbild(l, ich, feld, true)) a.fremde[`${x[0]}:${x[1]}`] = [x[0], x[1], x[2], x[3], 0, z.stunde - (z.stunde % 24), 2];
  for (const x of sichtungen(l, ich, feld)) a.fremde[`${x[0]}:${x[1]}`] = [...x, z.stunde - (z.stunde % 24)];
  luftlage(l, a, ich, feld);
  seesicht(l, a, ich, (i) => feld[i] !== 0 || l.vorteil(ich, i) > l.r.c.aufklaerung.luftbildAb);
  // Verbündete teilen ihr Lagebild
  for (const b of z.brigaden) {
    if (b.staat === ich || !l.freund[ich * l.S + b.staat] || b.lage === AUF_SEE || b.menschen <= 0) continue;
    const key = `${b.ort}:${b.staat}`;
    let x = a.fremde[key];
    if (!x) a.fremde[key] = x = [b.ort, b.staat, 0, 0, 0, z.stunde - (z.stunde % 24)];
    x[2]++;
    x[3] += b.menschen;
    x[4] = Math.max(x[4], artVon(b));
  }
  return a;
}

/** Besetzte Gebiete sind allen bekannt. Wie stark der Widerstand ist, wissen nur Besatzer und rechtmäßiger Staat genau. */
function besatzung(l: Lage, ich: number): Record<string, Besatzung> {
  const { z } = l;
  const a: Record<string, Besatzung> = {};
  const da = l.besetzt();
  const soldaten = da.some((x) => x.herr === ich) ? dichte(l) : null;
  for (const x of da) {
    const recht = z.recht[x.zellen[0] as number] as number;
    const w = z.widerstand[x.region] ?? l.r.c.besatzung.start;
    const n = soldaten?.get(x.region) ?? 0;
    const mein = x.herr === ich;
    a[x.region] = [
      x.herr,
      recht,
      Math.round(x.bev),
      mein || recht === ich ? Math.round(w) : runde(w, 25),
      mein ? Math.round(strebt(l, x, n)) : -1,
      mein ? Math.round(n * 10) / 10 : -1,
    ];
  }
  return a;
}
function luftlage(l: Lage, a: Ansicht, ich: number, feld: Uint8Array) {
  const { z } = l;
  const st = l.staat(ich);
  const { luftbildAb, fehlerNah } = l.r.c.aufklaerung;
  const freund = (s: number) => l.freund[ich * l.S + s] === 1;
  const bekannt = (i: number) => feld[i] !== 0 || l.vorteil(ich, i) > luftbildAb;
  const { luftstab, fernstab, feuer, abwehr, fern, ursache } = st;
  a.luft = { luftstab, fernstab, feuer, abwehr, fern, ursache };
  const tag = Math.floor(z.stunde / 24);
  /** Verbündete genau, alle anderen geschätzt und nur, wo jemand hinsieht */
  const fremd = (ort: number, staat: number, art: number, n: number) => {
    const x = (a.fremdeLuft[`${ort}:${staat}`] ??= [ort, staat, 0, 0, 0, 0]);
    x[art] = (x[art] as number) + n;
  };
  for (const { id, staat, ...g } of z.geschwader) {
    if (staat === ich) a.geschwader[id] = g;
    else if (freund(staat)) fremd(g.ort, staat, g.art === JET ? 2 : 3, g.zahl + g.kaputt);
    else if (bekannt(g.ort)) {
      const f = 1 + (streu(id, ich, tag) - 0.5) * 4 * fehlerNah;
      fremd(g.ort, staat, g.art === JET ? 2 : 3, Math.max(5, runde((g.zahl + g.kaputt) * f, 5)));
    }
  }
  for (const { id, staat, ...x } of z.stellungen) {
    if (staat === ich) a.stellungen[id] = x;
    else if (freund(staat) || bekannt(x.ort)) fremd(x.ort, staat, x.art === MITTEL ? 4 : 5, x.zahl);
  }
  a.schlaege = z.schlaege.filter((x) => x.staat === ich).map(({ staat: _, ...x }) => x);
  for (const [zone, da] of Object.entries(z.himmel)) {
    const x = da.find((y) => y[0] === ich);
    if (x) a.himmel[zone] = x[1];
  }
  const getroffen = new Set<number>();
  for (const x of z.einschlaege) {
    const wir = freund(x[2]);
    if (!wir && !freund(z.besitz[x[0]] as number)) continue;
    if (wir) getroffen.add(x[0]);
    a.einschlaege[`${x[0]}:${x[1]}:${x[2]}:${x[5]}`] = x;
  }
  for (const [i, x] of Object.entries(z.schaeden)) {
    const zelle = Number(i);
    if (freund(z.besitz[zelle] as number)) a.schaeden[i] = x.map((y) => Math.round(y));
    else if (getroffen.has(zelle) || bekannt(zelle)) a.schaeden[i] = x.map((y) => runde(y, 10));
  }
}
