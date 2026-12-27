/**
 * Was sich aus der Karte einmal ausrechnen lässt: Marschzeiten, Depots, Häfen und schnelle Wegfelder.
 * Hängt nur von Karte und Konfiguration ab, nie vom Spielstand.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";

const ZELLE_KM = 42;
/** Wegkosten sind ganze Zehntelstunden, höchstens so viele je Schritt. Muss eine Zweierpotenz sein. */
const FAECHER = 1024;
/** So weit reicht ein Lauf höchstens, in Zehntelstunden. Zweierpotenz, damit die Fächer aller Läufe gleich liegen. */
const SPANNE = 2 ** 20;
const OBEN = 4095 * SPANNE;

/** Wo ein Wegfeld hindarf, je Zelle: 0 gesperrt, 1 Straße, 2 auch Bahn */
export type Gebiet = Uint8Array;
/** Rechnet mit gesperrten Zellen. Das Gebiet ist gemerkt und gilt für viele, darum steht danach wieder alles, wie es war. */
export function ohneZellen<T>(g: Gebiet, zu: readonly number[], rechne: (g: Gebiet) => T): T {
  const alt = zu.map((i) => g[i] as number);
  for (const i of zu) g[i] = 0;
  const x = rechne(g);
  zu.forEach((i, j) => {
    g[i] = alt[j] as number;
  });
  return x;
}
/** Rechte je Staat (0 gesperrt). Ohne `front` (1 je Zelle direkt am Feind) fährt keine Bahn, sonst nur in Land, das noch seinem alten Staat gehört. */
export function baueGebiet(k: Karte, recht: ArrayLike<number>, besitz: Uint8Array, front: Uint8Array | null): Gebiet {
  const g = new Uint8Array(k.n);
  const { kontrolle } = k;
  for (let i = 0; i < k.n; i++) {
    const s = besitz[i] as number;
    if (recht[s]) g[i] = front !== null && front[i] === 0 && s === kontrolle[i] ? 2 : 1;
  }
  return g;
}
export interface Ende {
  ziele?: Iterable<number>;
  bis?: (i: number) => boolean;
  hoechstens?: number;
  /** Setzt das letzte Feld mit neuen Quellen fort. Nur für Gebiete, die das letzte Feld nicht berührt hat. */
  weiter?: boolean;
}

export class Netz {
  readonly k: Karte;
  readonly c: SpielConfig;
  readonly n: number;
  readonly nb: Uint32Array;
  /** Nummer der zusammenhängenden Landmasse je Zelle */
  readonly landmasse: Int32Array;
  /** Marschzeit über jede Kante in Zehntelstunden, normale Straße bis querfeldein */
  readonly marsch: Uint16Array;
  /** Dieselbe Kante mit der Bahn, 0 = keine Bahn */
  readonly bahn: Uint16Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  /** Städte, die als Depot taugen, mit Einwohnern */
  readonly depots: number[] = [];
  readonly haefen: number[] = [];
  /** Nachschubkapazität je Zelle in Tonnen am Tag */
  readonly tonnen: Float32Array;
  /** Ein Ortsname in der Nähe, für Meldungen */
  private orte: { z: number; name: string }[] = [];

  /** Kosten je Zelle plus `basis` des Laufs. Jeder Lauf beginnt tiefer als der vorige, alte Einträge sind darum immer zu groß. */
  private kosten: Uint32Array;
  /** Je Zelle sechs Paare: Nachbar, darunter Marschzeit und Zeit mit der Bahn in einer Zahl. Liegt dicht beieinander, das spart bei der Wegsuche. */
  private kanten: Uint32Array;
  private basis = OBEN;
  private eltern: Uint32Array;
  private gesucht: Uint32Array;
  private laufNr = 0;
  /** Die Zellen des letzten Feldes in der Reihenfolge ihrer Entfernung, gültig sind die ersten `anzahl` */
  readonly reihe: Uint32Array;
  anzahl = 0;
  /** Je Kostenfach eine Warteschlange als verkettete Liste. Jede Kante reiht eine Zelle höchstens einmal ein. */
  private erster = new Int32Array(FAECHER);
  private letzter = new Int32Array(FAECHER);
  private eintrag: Uint32Array;
  private danach: Int32Array;

  constructor(k: Karte, c: SpielConfig) {
    this.k = k;
    this.c = c;
    const n = (this.n = k.n);
    this.nb = k.nachbarn;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const b = (breite(k, i) * Math.PI) / 180;
      const l = (laenge(k, i) * Math.PI) / 180;
      this.x[i] = Math.cos(b) * Math.cos(l);
      this.y[i] = Math.cos(b) * Math.sin(l);
      this.z[i] = Math.sin(b);
    }
    const w = c.bewegung;
    const s = c.nachschub;
    this.marsch = new Uint16Array(n * 6);
    this.bahn = new Uint16Array(n * 6);
    this.tonnen = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.tonnen[i] = k.schiene[i] ? s.bahnTonnen : k.fern[i] ? s.fernTonnen : k.strasse[i] ? s.strasseTonnen : s.querfeldeinTonnen;
      for (let e = 0; e < 6; e++) {
        const m = this.nb[i * 6 + e] as number;
        if (m === KEIN_NACHBAR) continue;
        const bit = 1 << e;
        const g = w.gelaende[k.gelaende[m] as number] as number;
        const art = (k.fern[i] as number) & bit ? w.fernFaktor : (k.strasse[i] as number) & bit ? 1 : w.querfeldein;
        const fluss = (k.fluss[i] as number) & bit ? w.flussStunden : 0;
        const grund = ZELLE_KM / w.kmJeStundeStrasse;
        this.marsch[i * 6 + e] = Math.min(FAECHER - 1, Math.max(1, Math.round((grund / (art * g) + fluss) * 10)));
        if ((k.schiene[i] as number) & bit) this.bahn[i * 6 + e] = Math.max(1, Math.round((grund / w.bahnFaktor) * 10));
      }
      if ((k.anlagen[i] as number) & 1) this.haefen.push(i);
    }
    this.landmasse = new Int32Array(n).fill(-1);
    for (let i = 0, nr = 0; i < n; i++) {
      if (this.landmasse[i] !== -1) continue;
      this.landmasse[i] = nr;
      const da = [i];
      for (let j = da.pop(); j !== undefined; j = da.pop())
        for (let e = j * 6; e < j * 6 + 6; e++) {
          const m = k.nachbarn[e] as number;
          if (m === KEIN_NACHBAR || this.landmasse[m] !== -1) continue;
          this.landmasse[m] = nr;
          da.push(m);
        }
      nr++;
    }
    this.kanten = new Uint32Array(n * 12);
    for (let e = 0; e < n * 6; e++) {
      const m = k.nachbarn[e] as number;
      const zu = this.marsch[e] as number;
      const bahn = this.bahn[e] as number;
      // Wo kein Nachbar ist, steht die Zelle n: Sie kostet nie etwas und wird deshalb nie besser
      this.kanten[e * 2] = m === KEIN_NACHBAR ? n : m;
      this.kanten[e * 2 + 1] = zu | ((bahn !== 0 && bahn < zu ? bahn : zu) << 16);
    }
    this.kosten = new Uint32Array(n + 1).fill(OBEN);
    this.kosten[n] = 0;
    this.eltern = new Uint32Array(n);
    this.gesucht = new Uint32Array(n);
    this.reihe = new Uint32Array(n);
    this.eintrag = new Uint32Array(n * 7 + 1);
    this.danach = new Int32Array(n * 7 + 1);

    // Orte den Zellen zuordnen, über ein grobes Gradnetz
    const raster = new Map<number, number[]>();
    const fach = (b: number, l: number) => Math.floor(b + 90) * 400 + Math.floor(l + 180);
    for (let i = 0; i < n; i++) {
      const f = fach(breite(k, i), laenge(k, i));
      const e = raster.get(f);
      if (e) e.push(i);
      else raster.set(f, [i]);
    }
    const da = new Set<number>();
    for (const o of k.orte) {
      let best = -1;
      let min = 1e9;
      const b = (o.b * Math.PI) / 180;
      const l = (o.l * Math.PI) / 180;
      const px = Math.cos(b) * Math.cos(l);
      const py = Math.cos(b) * Math.sin(l);
      const pz = Math.sin(b);
      for (let y = -1; y <= 1; y++)
        for (let x = -2; x <= 2; x++)
          for (const i of raster.get(fach(o.b + y, o.l + x)) ?? []) {
            const d = (px - (this.x[i] as number)) ** 2 + (py - (this.y[i] as number)) ** 2 + (pz - (this.z[i] as number)) ** 2;
            if (d < min) {
              min = d;
              best = i;
            }
          }
      if (best < 0) continue;
      this.orte.push({ z: best, name: o.name });
      if ((o.haupt || o.bev >= s.depotAb) && !da.has(best)) {
        da.add(best);
        this.depots.push(best);
      }
    }
    for (const st of k.staaten)
      if (st.haupt >= 0 && !da.has(st.haupt)) {
        da.add(st.haupt);
        this.depots.push(st.haupt);
      }
    this.depots.sort((a, b) => a - b);
  }

  /** Sehnenabstand zum Quadrat: ordnet wie `km`, kostet aber viel weniger. Für die Suche nach dem Nächsten. */
  nah(a: number, b: number): number {
    const x = (this.x[a] as number) - (this.x[b] as number);
    const y = (this.y[a] as number) - (this.y[b] as number);
    const z = (this.z[a] as number) - (this.z[b] as number);
    return x * x + y * y + z * z;
  }
  /** Abstand zweier Zellen in Kilometern, Luftlinie */
  km(a: number, b: number): number {
    const d = Math.sqrt(
      ((this.x[a] as number) - (this.x[b] as number)) ** 2 +
        ((this.y[a] as number) - (this.y[b] as number)) ** 2 +
        ((this.z[a] as number) - (this.z[b] as number)) ** 2,
    );
    return 2 * 6371 * Math.asin(Math.min(1, d / 2));
  }
  ortsname(z: number): string {
    let best = "";
    let min = 1e9;
    for (const o of this.orte) {
      const d = this.km(z, o.z);
      if (d < min) {
        min = d;
        best = o.name;
      }
    }
    return min < 35 ? best : (this.k.haefen.get(z) ?? `der Gegend von ${best}`);
  }
  /** Name eines Hafens: der nächste Ort im selben Land, auch wenn jenseits der Grenze einer näher liegt */
  hafenname(h: number): string {
    const eigen = this.k.haefen.get(h);
    if (eigen) return eigen;
    let best = "";
    let min = 1e9;
    for (const o of this.orte) {
      if (this.k.kontrolle[o.z] !== this.k.kontrolle[h]) continue;
      const d = this.km(h, o.z);
      if (d < min) {
        min = d;
        best = o.name;
      }
    }
    return min < 250 ? best : (this.k.regionen[this.k.region[h] as number]?.name ?? best);
  }
  kante(i: number, m: number): number {
    for (let e = 0; e < 6; e++) if (this.nb[i * 6 + e] === m) return e;
    return -1;
  }

  /**
   * Wegfeld ab mehreren Quellen. Endet, sobald alle `ziele` erreicht sind, `bis` zutrifft oder der nächste Schritt länger
   * als `hoechstens` Zehntelstunden dauert. Danach liefern `dauer` und `zurueck` Ergebnisse bis zum nächsten Aufruf.
   */
  feld(quellen: readonly number[], g: Gebiet, o: Ende): number {
    const { reihe, kosten, eltern, erster, letzter, eintrag, danach, kanten, gesucht } = this;
    if (!o.weiter) {
      this.anzahl = 0;
      this.laufNr++;
      if (this.basis === 0) {
        this.basis = OBEN;
        kosten.fill(OBEN);
        kosten[this.n] = 0;
      }
      this.basis -= SPANNE;
    }
    const nr = this.laufNr;
    const { basis } = this;
    const oben = basis + SPANNE;
    const { bis } = o;
    const grenze = basis + (o.hoechstens ?? SPANNE);
    let fehlen = o.ziele ? 0 : -1;
    for (const i of o.ziele ?? [])
      if (gesucht[i] !== nr && !(o.weiter && (kosten[i] as number) < oben)) {
        gesucht[i] = nr;
        fehlen++;
      }
    erster.fill(-1);
    let platz = 0;
    let offen = 0;
    let { anzahl } = this;
    for (const q of quellen) {
      if ((kosten[q] as number) < oben) continue;
      kosten[q] = basis;
      eltern[q] = KEIN_NACHBAR;
      eintrag[platz] = q;
      danach[platz] = -1;
      if (platz) danach[platz - 1] = platz;
      else erster[0] = 0;
      letzter[0] = platz++;
      offen++;
    }
    for (let d = basis; offen > 0; d++) {
      const f = d & (FAECHER - 1);
      for (let j = erster[f] as number; j >= 0; j = danach[j] as number) {
        const i = eintrag[j] as number;
        offen--;
        if (kosten[i] !== d) continue;
        reihe[anzahl++] = i;
        if (gesucht[i] === nr) {
          gesucht[i] = 0;
          if (--fehlen === 0) {
            this.anzahl = anzahl;
            return i;
          }
        }
        if (d > grenze || bis?.(i)) {
          this.anzahl = anzahl;
          return i;
        }
        const zug = g[i] === 2;
        for (let e = i * 12, ende = e + 12; e < ende; e += 2) {
          const m = kanten[e] as number;
          // Jeder Schritt kostet mindestens eins: Was schon so nah liegt, wird nicht besser
          const bisher = kosten[m] as number;
          if (bisher <= d + 1) continue;
          const gm = g[m];
          if (gm === 0) continue;
          const beide = kanten[e + 1] as number;
          const x = d + (zug && gm === 2 ? beide >>> 16 : beide & 0xffff);
          if (x >= bisher) continue;
          kosten[m] = x;
          eltern[m] = i;
          const y = x & (FAECHER - 1);
          eintrag[platz] = m;
          danach[platz] = -1;
          if (erster[y] === -1) erster[y] = platz;
          else danach[letzter[y] as number] = platz;
          letzter[y] = platz++;
          offen++;
        }
      }
      erster[f] = -1;
    }
    this.anzahl = anzahl;
    return -1;
  }
  /** Zehntelstunden bis zur nächsten Quelle des letzten Feldes, -1 = nicht erreicht */
  dauer(i: number): number {
    const d = (this.kosten[i] as number) - this.basis;
    return d < SPANNE ? d : -1;
  }
  /** Weg von `i` zur Quelle des letzten Feldes, ohne `i` selbst */
  zurueck(i: number): number[] {
    const w: number[] = [];
    if (this.dauer(i) < 0) return w;
    for (let x = this.eltern[i] as number; x !== KEIN_NACHBAR; x = this.eltern[x] as number) w.push(x);
    return w;
  }
  vorgaenger(i: number): number {
    return this.eltern[i] as number;
  }
}
