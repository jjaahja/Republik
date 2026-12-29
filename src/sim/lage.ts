/**
 * Abgeleitete Übersicht über einen Spielstand: Wer steht wo, wer ist wem Feind, was ist ein Staat wert.
 * Alles hier lässt sich jederzeit neu aus dem Zustand berechnen und wird nie gespeichert.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import { KEIN_NACHBAR, type Karte } from "../shared/karte.ts";
import { SATELLITEN } from "../shared/atommaechte.ts";
import { BLOECKE, VERTRAEGE } from "../shared/politik.ts";
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { baueGebiet, type Gebiet, Netz } from "./netz.ts";
import { Seenetz } from "./seenetz.ts";
import { type Soll, soll } from "./soll.ts";
import {
  AUF_SEE,
  type Armee,
  type Bataillone,
  type Brigade,
  FZG,
  GES,
  GRA,
  leer,
  type Meldung,
  PZ,
  type StaatLage,
  type Zustand,
} from "./zustand.ts";

export { type Soll, soll };

/** Zugang eines Staats zum Gebiet eines anderen */
export const GESPERRT = 0;
export const OFFEN = 1;
export const FEIND = 2;

/** Was über alle Spielstände gleich bleibt */
export interface Rahmen {
  c: SpielConfig;
  k: Karte;
  netz: Netz;
  see: Seenetz;
  heere: Record<string, Streitkraft>;
  /** Kürzel zu Nummer */
  nr: Map<string, number>;
  /** Spielstunde am Tag, in der ein Staat seine Tagesarbeit macht. Nach Aufwand verteilt, damit keine Stunde viel teurer ist als die anderen. */
  takt: Uint8Array;
  /** Wirtschaftsleistung je Zelle in Millionen US-Dollar */
  wert: Float64Array;
  startWert: Float64Array;
  /** Was jeder Staat an unbestrittenem Land hat, solange sich nichts ändert */
  grund: { bev: Float64Array; wert: Float64Array; zellen: Int32Array };
  startBev: Float64Array;
  /** Zellen mit Flughafen */
  flugplaetze: number[];
  istFlugplatz: Uint8Array;
  /** 1 für jede Zelle mit Depot */
  istDepot: Uint8Array;
  /** Aufklärungssatelliten je Staat zu Spielbeginn */
  satelliten: readonly number[];
  /** Rechtmäßiger Staat je Zelle zu Spielbeginn */
  recht: Uint8Array;
  /** Was die letzte Spielstunde über das Gebiet ausgerechnet hat, samt dem Stand, zu dem es gilt */
  land: { land: Land; besitz: Uint8Array; recht: Uint8Array; zugang: Uint8Array } | null;
  /** Handelssperren als Tafel Staat mal Staat, je Liste einmal berechnet. Wer Sanktionen ändert, legt eine neue Liste an. */
  sperren: WeakMap<object, Uint8Array>;
}
/** Wer wo marschieren darf: `marsch` offenes Land mit Bahn, `angriff` auch Feindesland, `gast` offenes Land, `daheim` nur eigenes */
export type Gebietsart = "marsch" | "angriff" | "gast" | "daheim";
/** Alles, was nur davon abhängt, wem welche Zelle gehört und wer wem Feind ist. Das ändert sich selten, darum gilt es über Ticks hinweg. */
/** Besetztes Land einer Region und wer das meiste davon hält */
export interface Besetzt {
  region: number;
  zellen: number[];
  bev: number;
  herr: number;
}
/** So viel vom Wert besetzten Landes nutzt der Besatzer */
export const ertrag = (c: SpielConfig, verwaltung: number, widerstand: number) =>
  (c.besatzung.ertrag[verwaltung] ?? 0) * (1 - (c.besatzung.ertragBremse * widerstand) / 100);
export const START_VERWALTUNG = 1;
class Land {
  fronten: number[] | null = null;
  maske: Uint8Array | null = null;
  wechsel: Record<string, number> | null = null;
  frontVon = new Map<number, readonly number[]>();
  zahlen: { bev: Float64Array; wert: Float64Array; zellen: Int32Array; gilt: object } | null = null;
  besetzt: Besetzt[] | null = null;
  abgetreten: { w: Record<string, number>; gilt: object } | null = null;
  unruhe: { m: Float32Array; gilt: object } | null = null;
  gebiete = new Map<string, Marschgebiet>();
  /** Von vor der letzten Änderung an Kriegen oder Bündnissen, beim selben Besitz aller Zellen. Für die meisten Staaten gilt das weiter. */
  vorher: { gebiete: Map<string, Marschgebiet>; maske: Uint8Array | null } | null = null;
  /** Zellen, an denen sich die Frontmaske seitdem unterscheidet */
  andereFront: number[] | null = null;
}
interface Marschgebiet {
  staat: number;
  art: Gebietsart;
  g: Gebiet;
  /** Rechte je Staat, mit denen es gebaut wurde */
  recht: Uint8Array;
  /** Gleiche Nummer, gleicher Inhalt */
  stand: number;
}
let staende = 0;
/** Neue Übersicht nach geänderten Beziehungen. Gebaute Gebiete bleiben als Vorlage erhalten. */
function neuesLand(alt: Land): Land {
  const land = new Land();
  land.vorher = alt.gebiete.size ? { gebiete: alt.gebiete, maske: alt.maske } : alt.vorher;
  return land;
}
/** So viele Gebiete bleiben von einer Spielstunde zur nächsten liegen, je rund 80 KB. Ein Durable Object hat nur 128 MB. */
const GEBIETE_BEHALTEN = 128;
/** Vergisst die am längsten nicht gebrauchten Gebiete. Nur zwischen zwei Spielstunden, dann rechnet niemand mehr damit. */
function kuerze(m: Map<string, Marschgebiet>, behalten: number) {
  let zuviel = m.size - behalten;
  for (const x of m.keys()) {
    if (zuviel-- <= 0) return;
    m.delete(x);
  }
}
function gleich(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  // Vier Zellen auf einmal vergleichen
  const vier = (a.byteOffset | b.byteOffset) & 3 ? 0 : a.length >> 2;
  const x = new Uint32Array(a.buffer, vier ? a.byteOffset : 0, vier);
  const y = new Uint32Array(b.buffer, vier ? b.byteOffset : 0, vier);
  for (let i = 0; i < vier; i++) if (x[i] !== y[i]) return false;
  for (let i = vier * 4; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
/** Grobe Schätzung des Aufwands in Millisekunden, gemessen mit scripts/belastung.ts. Versorgung hängt am Gebiet aller Verbündeten. */
function verteileTakt(c: SpielConfig, k: Karte, heere: Record<string, Streitkraft>, depots: readonly number[]): Uint8Array {
  const S = k.staaten.length;
  const je = new Float64Array(S);
  for (const d of depots) je[k.kontrolle[d] as number] = (je[k.kontrolle[d] as number] as number) + 1;
  const last = k.staaten.map((x, s) => {
    const heer = heere[x.id];
    const brigaden = heer ? heer.brigaden[0] + heer.brigaden[1] + heer.brigaden[2] : 0;
    const freunde = new Set([
      ...BLOECKE.filter((b) => b.staaten.includes(x.id)).flatMap((b) => b.staaten),
      ...VERTRAEGE.filter((v) => v.includes(x.id)).flat(),
      x.id,
    ]);
    const gebiet = k.staaten.reduce((a, y, i) => (freunde.has(y.id) ? a + (je[i] as number) : a), 0);
    return { s, versorgen: 0.2 + 0.008 * gebiet + 0.01 * brigaden, tag: 0.3 + 0.02 * brigaden + 0.002 * (heer?.luft[0] ?? 0) };
  });
  const n = c.nachschub.alleStunden;
  const takt = new Uint8Array(S);
  // Luftkrieg und Tagesabschluss laufen in den vollen Stunden, der Seekrieg eine Stunde davor
  const versorgung: number[] = Array.from({ length: n }, (_, f) => (f === 0 ? 6 : f === 1 ? 1 : 0));
  const stunden: number[] = Array.from({ length: 24 }, (_, f) => (f === 0 ? 4 : 0));
  const leichteste = (l: number[], geht: (f: number) => boolean) =>
    l.reduce((a, x, f) => (geht(f) && (a < 0 || x < (l[a] as number)) ? f : a), -1);
  for (const x of last.sort((a, b) => b.versorgen + b.tag - a.versorgen - a.tag || a.s - b.s)) {
    const v = leichteste(versorgung, () => true);
    versorgung[v] = (versorgung[v] as number) + x.versorgen;
    const t = leichteste(stunden, (f) => f % n === v);
    stunden[t] = (stunden[t] as number) + x.tag;
    takt[x.s] = t;
  }
  return takt;
}
export function baueRahmen(c: SpielConfig, k: Karte, heere: Record<string, Streitkraft>): Rahmen {
  const S = k.staaten.length;
  const wert = new Float64Array(k.n);
  const startWert = new Float64Array(S);
  const startBev = new Float64Array(S);
  const grund = { bev: new Float64Array(S), wert: new Float64Array(S), zellen: new Int32Array(S) };
  const recht = Uint8Array.from(k.region, (r, i) => k.regionen[r]?.staat ?? (k.kontrolle[i] as number));
  for (let i = 0; i < k.n; i++) {
    const r = k.regionen[k.region[i] as number];
    if (r && r.bev > 0) wert[i] = (r.bip * (k.bev[i] as number)) / r.bev;
    const s = k.kontrolle[i] as number;
    const f = recht[i] === s ? 1 : ertrag(c, START_VERWALTUNG, c.besatzung.start);
    startWert[s] = (startWert[s] as number) + (wert[i] as number) * f;
    startBev[s] = (startBev[s] as number) + (k.bev[i] as number) * f;
    if (recht[i] !== s) continue;
    grund.wert[s] = (grund.wert[s] as number) + (wert[i] as number);
    grund.bev[s] = (grund.bev[s] as number) + (k.bev[i] as number);
    grund.zellen[s] = (grund.zellen[s] as number) + 1;
  }
  const istFlugplatz = Uint8Array.from(k.anlagen, (x) => (x >> 1) & 1);
  const flugplaetze = [...istFlugplatz.keys()].filter((i) => istFlugplatz[i]);
  const netz = new Netz(k, c);
  const istDepot = new Uint8Array(k.n);
  for (const d of netz.depots) istDepot[d] = 1;
  return {
    c,
    k,
    netz,
    see: new Seenetz(k, c),
    heere,
    flugplaetze,
    istFlugplatz,
    istDepot,
    recht,
    satelliten: k.staaten.map((s) => SATELLITEN[s.id] ?? 0),
    nr: new Map(k.staaten.map((s, i) => [s.id, i])),
    takt: verteileTakt(c, k, heere, netz.depots),
    wert,
    startWert,
    startBev,
    grund,
    land: null,
    sperren: new WeakMap(),
  };
}

export class Lage {
  readonly r: Rahmen;
  readonly z: Zustand;
  readonly S: number;
  /** Zugang[a * S + b]: was Staat a im Gebiet von b darf */
  readonly zugang: Uint8Array;
  /** 1, wenn beide im selben Krieg auf einer Seite stehen oder einen Pakt haben */
  readonly freund: Uint8Array;
  readonly imKrieg: Uint8Array;
  /** Verkettete Liste der Brigaden je Zelle, Nummern in z.brigaden */
  readonly kopf: Int32Array;
  naechste: Int32Array;
  /** Was der Rückhalt im Land von der Kampfkraft übrig lässt, je Staat */
  readonly moral: Float64Array;
  readonly armeen = new Map<number, Armee>();
  readonly jeStaat: Brigade[][];
  readonly jeArmee = new Map<number, Brigade[]>();
  /** In dieser Spielstunde vernichtet oder aufgelöst */
  readonly tot = new Set<Brigade>();
  private land = new Land();

  constructor(r: Rahmen, z: Zustand) {
    this.r = r;
    this.z = z;
    const S = (this.S = r.k.staaten.length);
    this.zugang = new Uint8Array(S * S);
    this.freund = new Uint8Array(S * S);
    this.imKrieg = new Uint8Array(S);
    this.beziehungen();
    const { voll, wirkung } = r.c.rueckhalt;
    this.moral = Float64Array.from(z.staaten, (st) => 1 - (wirkung[2] as number) * (1 - Math.min(1, st.rueckhalt / voll)));
    const alt = r.land;
    if (alt && alt.recht === z.recht && gleich(alt.besitz, z.besitz) && gleich(alt.zugang, this.zugang)) {
      this.land = alt.land;
      r.land = null;
    } else if (alt && gleich(alt.besitz, z.besitz)) this.land = neuesLand(alt.land);
    this.kopf = new Int32Array(r.k.n).fill(-1);
    this.naechste = new Int32Array(z.brigaden.length + 64).fill(-1);
    this.jeStaat = Array.from({ length: S }, () => []);
    for (const a of z.armeen) {
      this.armeen.set(a.id, a);
      this.jeArmee.set(a.id, []);
    }
    for (let i = z.brigaden.length - 1; i >= 0; i--) {
      const b = z.brigaden[i] as Brigade;
      if (b.lage !== AUF_SEE) {
        this.naechste[i] = this.kopf[b.ort] as number;
        this.kopf[b.ort] = i;
      }
    }
    for (const b of z.brigaden) {
      this.jeStaat[b.staat]?.push(b);
      this.jeArmee.get(b.armee)?.push(b);
    }
  }
  /** Nach jeder Änderung an Kriegen, Pakten oder Durchmarsch neu aufrufen */
  beziehungen() {
    const { S, zugang, freund, z, imKrieg } = this;
    this.land = neuesLand(this.land);
    zugang.fill(GESPERRT);
    freund.fill(0);
    imKrieg.fill(0);
    for (let i = 0; i < S; i++) zugang[i * S + i] = freund[i * S + i] = 1;
    for (const [von, an] of z.durchmarsch) zugang[an * S + von] = OFFEN;
    const nah = (a: number, b: number) => {
      zugang[a * S + b] = zugang[b * S + a] = OFFEN;
      freund[a * S + b] = freund[b * S + a] = 1;
    };
    for (const [a, b] of z.pakte) nah(a, b);
    for (const { mitglieder: m } of z.buende)
      for (let i = 0; i < m.length; i++) for (let j = 0; j < i; j++) nah(m[i] as number, m[j] as number);
    for (const w of z.kriege) {
      for (const l of [w.a, w.b])
        for (const x of l) {
          imKrieg[x] = 1;
          for (const y of l) if (x < y) nah(x, y);
        }
    }
    for (const w of z.kriege)
      for (const x of w.a)
        for (const y of w.b) {
          zugang[x * S + y] = zugang[y * S + x] = FEIND;
          freund[x * S + y] = freund[y * S + x] = 0;
        }
  }
  /** Hebt das Ausgerechnete für die nächste Spielstunde auf */
  bewahre() {
    kuerze(this.land.gebiete, GEBIETE_BEHALTEN);
    if (this.land.vorher) kuerze(this.land.vorher.gebiete, Math.max(0, GEBIETE_BEHALTEN - this.land.gebiete.size));
    this.r.land = { land: this.land, besitz: this.z.besitz.slice(), recht: this.z.recht, zugang: this.zugang.slice() };
  }
  darf(staat: number, zelle: number): number {
    return this.zugang[staat * this.S + (this.z.besitz[zelle] as number)] as number;
  }
  verfeindet(a: number, b: number): boolean {
    return this.zugang[a * this.S + b] === FEIND;
  }
  staat(i: number): StaatLage {
    return this.z.staaten[i] as StaatLage;
  }
  name(i: number): string {
    return this.r.k.staaten[i]?.name ?? "?";
  }
  guete(staat: number): number {
    return this.r.heere[this.r.k.staaten[staat]?.id ?? ""]?.guete ?? 40;
  }
  /** Brigaden in einer Zelle in fester Reihenfolge */
  *in(zelle: number): Generator<Brigade> {
    for (let i = this.kopf[zelle] as number; i >= 0; i = this.naechste[i] as number) yield this.z.brigaden[i] as Brigade;
  }
  /** Steht hier ein Feind von `staat`? */
  feindIn(staat: number, zelle: number): boolean {
    for (let i = this.kopf[zelle] as number; i >= 0; i = this.naechste[i] as number)
      if (this.zugang[staat * this.S + (this.z.brigaden[i] as Brigade).staat] === FEIND) return true;
    return false;
  }
  versetze(nr: number, nach: number) {
    const b = this.z.brigaden[nr] as Brigade;
    this.nimm(nr);
    b.ort = nach;
    this.naechste[nr] = this.kopf[nach] as number;
    this.kopf[nach] = nr;
  }
  /** Brigade verlässt die Karte, etwa auf ein Schiff */
  nimm(nr: number) {
    const b = this.z.brigaden[nr] as Brigade;
    if (this.kopf[b.ort] === nr) this.kopf[b.ort] = this.naechste[nr] as number;
    else
      for (let i = this.kopf[b.ort] as number; i >= 0; i = this.naechste[i] as number)
        if (this.naechste[i] === nr) {
          this.naechste[i] = this.naechste[nr] as number;
          break;
        }
    this.naechste[nr] = -1;
  }
  /** Rechte eines Staats im Gebiet jedes anderen */
  rechte(staat: number): Uint8Array {
    return this.zugang.subarray(staat * this.S, (staat + 1) * this.S);
  }
  private istFront(i: number): number {
    const { besitz } = this.z;
    const { nachbarn: nb } = this.r.k;
    const s = besitz[i] as number;
    if (!this.imKrieg[s]) return 0;
    const reihe = s * this.S;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m !== KEIN_NACHBAR && this.zugang[reihe + (besitz[m] as number)] === FEIND) return 1;
    }
    return 0;
  }
  /** 1 für jede Zelle, neben der Feindesland liegt */
  frontmaske(): Uint8Array {
    if (this.land.maske) return this.land.maske;
    const { S, zugang, imKrieg } = this;
    const { besitz } = this.z;
    const { nachbarn: nb, n } = this.r.k;
    const maske = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const s = besitz[i] as number;
      if (imKrieg[s] === 0) continue;
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nb[e] as number;
        if (m === KEIN_NACHBAR) continue;
        const x = besitz[m] as number;
        // Im Landesinneren gehören fast alle Nachbarn demselben Staat
        if (x !== s && zugang[s * S + x] === FEIND) {
          maske[i] = 1;
          break;
        }
      }
    }
    return (this.land.maske = maske);
  }
  /** Dieselben Zellen als Liste */
  frontzellen(): number[] {
    if (this.land.fronten) return this.land.fronten;
    const l: number[] = [];
    const m = this.frontmaske();
    for (let i = 0; i < m.length; i++) if (m[i]) l.push(i);
    return (this.land.fronten = l);
  }
  /** Nach Änderungen an Kriegen */
  frontVeraltet() {
    this.land = neuesLand(this.land);
  }
  /** Nachdem viele Zellen auf einmal den Besitzer gewechselt haben, an `erobere` vorbei */
  landVeraltet() {
    this.land = new Land();
  }
  /** Marschgebiet eines Staats für die Wegsuche */
  gebiet(staat: number, art: Gebietsart): Gebiet {
    return this.marschgebiet(staat, art).g;
  }
  marschgebiet(staat: number, art: Gebietsart): Readonly<Marschgebiet> {
    const { gebiete } = this.land;
    const schluessel = art + staat;
    let x = gebiete.get(schluessel);
    if (!x) {
      const { S } = this;
      const recht = new Uint8Array(S);
      for (let s = 0; s < S; s++) recht[s] = this.erlaubt(staat, art, s);
      // Vorher merken: gebietVonVorher verbraucht die Vorlage
      const alt = this.land.vorher?.gebiete.get(schluessel);
      const g = this.gebietVonVorher(schluessel, art, recht);
      x = {
        staat,
        art,
        g: g ?? baueGebiet(this.r.k, recht, this.z.besitz, art === "marsch" ? this.frontmaske() : null),
        recht,
        stand: g && art !== "marsch" && alt ? alt.stand : ++staende,
      };
    } else gebiete.delete(schluessel);
    // Zuletzt gebraucht heißt: steht hinten
    gebiete.set(schluessel, x);
    return x;
  }
  /** Dürfte ein Staat vorher dasselbe betreten, ändern sich höchstens die Zellen an neuen oder erloschenen Fronten */
  private gebietVonVorher(schluessel: string, art: Gebietsart, recht: Uint8Array): Gebiet | null {
    const { land } = this;
    const alt = land.vorher?.gebiete.get(schluessel);
    // Die Vorlage wird nur einmal gebraucht. Bliebe sie liegen, wäre jedes Gebiet doppelt da.
    land.vorher?.gebiete.delete(schluessel);
    if (!alt || !recht.every((x, s) => x === alt.recht[s])) return null;
    const g = alt.g.slice();
    if (art !== "marsch") return g;
    const maske = this.frontmaske();
    const vorher = land.vorher?.maske;
    if (!vorher) return null;
    if (!land.andereFront) {
      land.andereFront = [];
      for (let i = 0; i < maske.length; i++) if (maske[i] !== vorher[i]) land.andereFront.push(i);
    }
    const { kontrolle } = this.r.k;
    for (const i of land.andereFront) {
      const s = this.z.besitz[i] as number;
      if (recht[s]) g[i] = maske[i] === 0 && s === kontrolle[i] ? 2 : 1;
    }
    return g;
  }
  private erlaubt(staat: number, art: Gebietsart, s: number): number {
    const x = this.zugang[staat * this.S + s] as number;
    return art === "daheim" ? (s === staat ? 1 : 0) : art === "angriff" ? (x ? 1 : 0) : x === OFFEN ? 1 : 0;
  }
  /** Alle Zellen, die jemand anderes beherrscht als zu Beginn. Für jeden Spieler gleich. */
  gewechselt(): Record<string, number> {
    if (this.land.wechsel) return this.land.wechsel;
    const { kontrolle } = this.r.k;
    const { besitz } = this.z;
    const w: Record<string, number> = {};
    for (let i = 0; i < besitz.length; i++) if (besitz[i] !== kontrolle[i]) w[i] = besitz[i] as number;
    return (this.land.wechsel = w);
  }
  /** Zellen, die durch Verträge einem anderen Staat gehören als zu Beginn */
  abgetreten(): Record<string, number> {
    const alt = this.r.recht;
    const { recht } = this.z;
    if (this.land.abgetreten?.gilt === recht) return this.land.abgetreten.w;
    const w: Record<string, number> = {};
    for (let i = 0; i < alt.length; i++) if (recht[i] !== alt[i]) w[i] = recht[i] as number;
    this.land.abgetreten = { w, gilt: recht };
    return w;
  }
  /** Eine Zelle wechselt den Besitzer */
  erobere(i: number, neu: number) {
    this.z.besitz[i] = neu;
    const { land } = this;
    if (this.r.land?.land === land) this.r.land = null;
    land.vorher = null;
    land.fronten = land.zahlen = land.wechsel = land.besetzt = land.unruhe = null;
    land.frontVon = new Map();
    if (!land.maske) {
      land.gebiete.clear();
      return;
    }
    const { nachbarn, kontrolle } = this.r.k;
    const { besitz } = this.z;
    const ort = [i];
    for (let e = i * 6; e < i * 6 + 6; e++) if (nachbarn[e] !== KEIN_NACHBAR) ort.push(nachbarn[e] as number);
    // Neue Maske: Wer die alte schon benutzt, rechnet mit dem Stand vom Beginn seines Schritts zu Ende
    const maske = land.maske.slice();
    for (const m of ort) maske[m] = this.istFront(m);
    land.maske = maske;
    for (const x of land.gebiete.values()) {
      const { staat, art, g } = x;
      for (const m of ort) {
        const s = besitz[m] as number;
        const neu = !this.erlaubt(staat, art, s) ? 0 : art === "marsch" && maske[m] === 0 && s === kontrolle[m] ? 2 : 1;
        if (g[m] === neu) continue;
        g[m] = neu;
        x.stand = ++staende;
      }
    }
  }
  private himmel: Map<number, number> | null = null;
  /** Vorteil in der Luft über einer Zelle, -1 (Feind beherrscht den Himmel) bis 1 */
  vorteil(staat: number, zelle: number): number {
    if (!this.himmel) {
      this.himmel = new Map();
      for (const z in this.z.himmel)
        for (const [s, x] of this.z.himmel[z] as [number, number][]) this.himmel.set(Number(z) * 256 + s, x / 100);
    }
    return this.himmel.size ? (this.himmel.get((this.r.k.zone[zelle] as number) * 256 + staat) ?? 0) : 0;
  }
  himmelNeu() {
    this.himmel = null;
  }
  private seen: Map<number, [number, number]> | null = null;
  private meer(staat: number, zone: number): [number, number] | undefined {
    if (!this.seen) {
      this.seen = new Map();
      for (const z in this.z.see)
        for (const [s, v, p] of this.z.see[z] as [number, number, number][]) this.seen.set(Number(z) * 256 + s, [v / 100, p / 100]);
    }
    return this.seen.get(zone * 256 + staat);
  }
  /** Vorteil in einer Seezone, -1 bis 1 */
  seevorteil(staat: number, zone: number): number {
    return this.meer(staat, zone)?.[0] ?? 0;
  }
  /** Teil des eigenen Verkehrs, den der Feind in einer Seezone aufhält, 0 bis 1 */
  sperre(staat: number, zone: number): number {
    return this.meer(staat, zone)?.[1] ?? 0;
  }
  /** Betrifft die Lage zur See diesen Staat? Alle anderen haben überall dieselben Seewege. */
  aufSeeBetroffen(staat: number): boolean {
    if (!this.betroffen) {
      this.betroffen = new Uint8Array(this.S);
      for (const z in this.z.see) for (const [s] of this.z.see[z] as [number, number, number][]) this.betroffen[s] = 1;
    }
    return this.betroffen[staat] === 1;
  }
  private betroffen: Uint8Array | null = null;
  seeNeu() {
    this.seen = null;
    this.betroffen = null;
  }
  private bats = new Map<number, Bataillone>();
  /** Bataillone der Vorlage einer Brigade */
  bat(b: Brigade): Bataillone {
    const key = b.staat * 1e6 + b.vorlage;
    let x = this.bats.get(key);
    if (!x) {
      x = this.staat(b.staat).vorlagen.find((v) => v.id === b.vorlage)?.bat ?? [1, 0, 0, 0, 0, 0, 0];
      this.bats.set(key, x);
    }
    return x;
  }
  /** Einwohner, Wirtschaftsleistung und Zellen, die jeder Staat gerade beherrscht */
  zaehlung() {
    const { besitz, recht, widerstand } = this.z;
    if (this.land.zahlen?.gilt === widerstand) return this.land.zahlen;
    const { k, c, wert: w, grund, recht: alt } = this.r;
    const { bev: einwohner, kontrolle, n } = k;
    const bev = grund.bev.slice();
    const wert = grund.wert.slice();
    const zellen = grund.zellen.slice();
    // Nur wo sich seit dem Kartenstart etwas geändert hat oder Land besetzt ist, muss gerechnet werden
    for (let i = 0; i < n; i++) {
      const s = besitz[i] as number;
      const erst = kontrolle[i] as number;
      if (s === erst && recht[i] === s && alt[i] === s) continue;
      if (alt[i] === erst) {
        bev[erst] = (bev[erst] as number) - (einwohner[i] as number);
        wert[erst] = (wert[erst] as number) - (w[i] as number);
        zellen[erst] = (zellen[erst] as number) - 1;
      }
      // Besetztes Land nützt nur zum Teil
      const f = recht[i] === s ? 1 : ertrag(c, this.staat(s).verwaltung, widerstand[k.region[i] as number] ?? c.besatzung.start);
      bev[s] = (bev[s] as number) + (einwohner[i] as number) * f;
      wert[s] = (wert[s] as number) + (w[i] as number) * f;
      zellen[s] = (zellen[s] as number) + 1;
    }
    // Zerstörte Städte zählen für niemanden mehr viel
    for (const i of this.z.verwuestet) {
      const s = besitz[i] as number;
      const f =
        (recht[i] === s ? 1 : ertrag(c, this.staat(s).verwaltung, widerstand[k.region[i] as number] ?? c.besatzung.start)) *
        c.abschreckung.verwuestung;
      bev[s] = (bev[s] as number) - (einwohner[i] as number) * f;
      wert[s] = (wert[s] as number) - (w[i] as number) * f;
    }
    return (this.land.zahlen = { bev, wert, zellen, gilt: widerstand });
  }
  /** Besetztes Land nach Regionen, in fester Reihenfolge */
  besetzt(): readonly Besetzt[] {
    if (this.land.besetzt) return this.land.besetzt;
    const { k } = this.r;
    const { besitz, recht } = this.z;
    const m = new Map<number, Besetzt>();
    for (let i = 0; i < k.n; i++) {
      if (besitz[i] === recht[i]) continue;
      const region = k.region[i] as number;
      let x = m.get(region);
      if (!x) {
        x = { region, zellen: [], bev: 0, herr: -1 };
        m.set(region, x);
      }
      x.zellen.push(i);
      x.bev += k.bev[i] as number;
    }
    for (const x of m.values()) {
      const zahl = new Map<number, number>();
      for (const i of x.zellen) zahl.set(besitz[i] as number, (zahl.get(besitz[i] as number) ?? 0) + 1);
      x.herr = [...zahl].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? -1;
    }
    return (this.land.besetzt = [...m.values()].sort((a, b) => a.region - b.region));
  }
  /** Widerstand je besetzter Zelle, 0 bis 1 */
  unruhe(): Float32Array {
    const { widerstand } = this.z;
    if (this.land.unruhe?.gilt === widerstand) return this.land.unruhe.m;
    const m = new Float32Array(this.r.k.n);
    for (const x of this.besetzt()) for (const i of x.zellen) m[i] = (widerstand[x.region] ?? this.r.c.besatzung.start) / 100;
    this.land.unruhe = { m, gilt: widerstand };
    return m;
  }
  /** Handelssperre zwischen zwei Staaten, egal wer sie verhängt hat: 0 keine, 1 nur Technik, 2 alles */
  handelssperre(a: number, b: number): number {
    const { sanktionen } = this.z;
    let m = this.r.sperren.get(sanktionen);
    if (!m) {
      m = new Uint8Array(this.S * this.S);
      for (const [x, y, wie] of sanktionen) for (const i of [x * this.S + y, y * this.S + x]) if (wie > (m[i] as number)) m[i] = wie;
      this.r.sperren.set(sanktionen, m);
    }
    return m[a * this.S + b] as number;
  }
  /** Kommt Ware über Land herein? Dazu braucht es einen Nachbarn mit Straße, mit dem weder Krieg noch Handelssperre herrscht. */
  landweg(s: number): boolean {
    for (const n of this.r.see.nachbarstaaten[s] ?? [])
      if (this.zugang[s * this.S + n] !== FEIND && !this.staat(n).kapituliert && this.handelssperre(s, n) < 2) return true;
    return false;
  }
  /** Stärkste laufende Störung dieser Art, 0 bis 1 */
  stoerung(staat: number, art: number): number {
    let x = 0;
    for (const y of this.z.stoerungen) if (y.an === staat && y.art === art && y.bis > this.z.stunde && y.kraft > x) x = y.kraft;
    return x;
  }
  melde(staat: number, art: Meldung["art"], text: string, zelle = -1) {
    const m = this.staat(staat).meldungen;
    m.push({ id: ++this.z.zaehler, stunde: this.z.stunde, art, text, zelle });
    const zuviel = m.length - this.r.c.grenzen.meldungenJeStaat;
    if (zuviel > 0) m.splice(0, zuviel);
  }
  /** Brigade geht verloren. Aus der Liste fällt sie am Ende der Spielstunde. */
  vernichte(nr: number, gefangen = false) {
    const b = this.z.brigaden[nr] as Brigade;
    if (this.tot.has(b)) return;
    const s = this.staat(b.staat);
    for (let i = 0; i < 5; i++) s.bilanz.verloren[i] = (s.bilanz.verloren[i] as number) + (b.mat[i] as number);
    s.gefallen += b.menschen;
    if (gefangen) s.gefangen += b.menschen;
    const armee = this.armeen.get(b.armee);
    if (armee?.anlauf[0]) armee.anlauf[1] += b.menschen;
    if (b.lage !== AUF_SEE) this.nimm(nr);
    b.mat = leer();
    b.menschen = 0;
    b.weg = [];
    this.tot.add(b);
  }
  /** Gebietswechsel, die für Entscheidungen noch zählen. Die Karte zeigt sie länger. */
  frisch(): Zustand["bewegt"] {
    const { gelaendeStunden, rueckblickStunden } = this.r.c.angriff;
    if (rueckblickStunden <= gelaendeStunden) return this.z.bewegt;
    return this.z.bewegt.filter((x) => this.z.stunde - x[1] < gelaendeStunden);
  }
  /** Neue Brigade ohne Leute und Gerät. Ersatz füllt sie auf. */
  gruende(staat: number, vorlage: number, armee: number, ort: number, bereit: number): Brigade {
    const b: Brigade = {
      id: ++this.z.zaehler,
      staat,
      armee,
      vorlage,
      ort,
      posten: -1,
      weg: [],
      fort: 0,
      menschen: 0,
      mat: leer(),
      orga: 0.5,
      grab: 0,
      vorrat: 1,
      versorgt: 1,
      bereit,
      lage: 0,
      hand: 0,
      kampf: -1,
      befehl: 0,
      erf: this.r.c.erfahrung.neue,
      takt: 0,
      warte: 0,
    };
    const nr = this.z.brigaden.push(b) - 1;
    if (nr >= this.naechste.length) {
      const mehr = new Int32Array(this.naechste.length * 2 + 64).fill(-1);
      mehr.set(this.naechste);
      this.naechste = mehr;
    }
    this.naechste[nr] = this.kopf[ort] as number;
    this.kopf[ort] = nr;
    this.jeStaat[staat]?.push(b);
    this.jeArmee.get(armee)?.push(b);
    return b;
  }
  raeumeAuf() {
    if (this.tot.size) this.z.brigaden = this.z.brigaden.filter((b) => !this.tot.has(b));
  }
  /** Zellen, die `staat` betreten darf und neben denen Land von `gegner` liegt (-1 = irgendein Feind) */
  front(staat: number, gegner: number): readonly number[] {
    const schluessel = staat * 1000 + gegner + 1;
    let f = this.land.frontVon.get(schluessel);
    if (!f) {
      f = this.sucheFront(staat, gegner);
      this.land.frontVon.set(schluessel, f);
    }
    return f;
  }
  private sucheFront(staat: number, gegner: number): number[] {
    const { nachbarn: nb, n } = this.r.k;
    const { besitz } = this.z;
    if (gegner < 0 || this.verfeindet(staat, gegner))
      return this.frontzellen().filter((i) => {
        if (this.darf(staat, i) !== OFFEN) return false;
        for (let e = i * 6; e < i * 6 + 6; e++) {
          const m = nb[e] as number;
          if (m === KEIN_NACHBAR) continue;
          const x = besitz[m] as number;
          if (gegner < 0 ? this.verfeindet(staat, x) : x === gegner) return true;
        }
        return false;
      });
    const l: number[] = [];
    for (let i = 0; i < n; i++) {
      if (besitz[i] !== staat) continue;
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nb[e] as number;
        if (m !== KEIN_NACHBAR && besitz[m] === gegner) {
          l.push(i);
          break;
        }
      }
    }
    return l;
  }
}

export interface Feuer {
  weich: number;
  hart: number;
}
/** Feuerkraft einer Brigade gegen Menschen und gegen Fahrzeuge, vor allen Zuschlägen */
export function feuer(c: SpielConfig, b: Brigade, granatenAnteil: number): Feuer {
  const k = c.kampf;
  const f = (i: 0 | 1) =>
    b.menschen * (k.feuerMensch[i] as number) +
    b.mat[FZG] * (k.feuerFahrzeug[i] as number) +
    b.mat[PZ] * (k.feuerPanzer[i] as number) +
    b.mat[GES] * (k.feuerGeschuetz[i] as number) * granatenAnteil;
  return { weich: f(0), hart: f(1) };
}
/** Wie sehr eine Brigade aus gepanzerten Zielen besteht, 0 bis 1 */
export const haerte = (b: Brigade) => {
  const f = b.mat[FZG] + b.mat[PZ];
  return f / (f + b.menschen / 25 + 1);
};
/** Zuschläge, die für Angriff und Abwehr gleich gelten */
export function zustand(l: Lage, b: Brigade): number {
  const k = l.r.c.kampf;
  return (
    (k.erschoepftAnteil + (1 - k.erschoepftAnteil) * b.vorrat) *
    (1 - k.orgaWirkung + k.orgaWirkung * b.orga) *
    Math.max(0.1, 1 + (k.gueteAnteil * (l.guete(b.staat) - 50)) / 100) *
    (l.moral[b.staat] as number)
  );
}
/** Grobe Kampfkraft für Vergleiche und Schätzungen */
export function kampfkraft(l: Lage, b: Brigade): number {
  const g = b.mat[GES] ? Math.min(1, b.mat[GRA] / (b.mat[GES] * 20)) : 0;
  const f = feuer(l.r.c, b, g);
  return (f.weich * 0.85 + f.hart * 0.15) * zustand(l, b);
}
