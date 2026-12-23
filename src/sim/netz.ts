/**
 * Was sich aus der Karte einmal ausrechnen lässt: Marschzeiten, Depots, Häfen und schnelle Wegfelder.
 * Hängt nur von Karte und Konfiguration ab, nie vom Spielstand.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";

const ZELLE_KM = 42;
/** Wegkosten sind ganze Zehntelstunden, höchstens so viele je Schritt */
const FAECHER = 1024;

/** Wo ein Wegfeld hindarf. Ohne `front` fährt keine Bahn. */
export interface Gebiet {
  /** Je Staat: 0 gesperrt */
  recht: Uint8Array;
  besitz: Uint8Array;
  /** 1 je Zelle direkt an der Front */
  front: Uint8Array | null;
}
export interface Ende {
  ziele?: Iterable<number>;
  bis?: (i: number) => boolean;
  hoechstens?: number;
}

export class Netz {
  readonly k: Karte;
  readonly c: SpielConfig;
  readonly n: number;
  readonly nb: Uint32Array;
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

  private kosten: Uint32Array;
  private eltern: Uint32Array;
  private lauf: Uint32Array;
  private gesucht: Uint32Array;
  private laufNr = 0;
  private fach: number[][] = Array.from({ length: FAECHER }, () => []);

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
    this.kosten = new Uint32Array(n);
    this.eltern = new Uint32Array(n);
    this.lauf = new Uint32Array(n);
    this.gesucht = new Uint32Array(n);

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
    return min < 35 ? best : `der Gegend von ${best}`;
  }
  kante(i: number, m: number): number {
    for (let e = 0; e < 6; e++) if (this.nb[i * 6 + e] === m) return e;
    return -1;
  }

  /**
   * Wegfeld ab mehreren Quellen. Endet, sobald alle `ziele` erreicht sind, `bis` zutrifft oder der nächste Schritt länger
   * als `hoechstens` Zehntelstunden dauert. Danach liefern `dauer` und `zurueck` Ergebnisse bis zum nächsten Aufruf.
   */
  feld(quellen: readonly number[], g: Gebiet, o: Ende, reihe: number[] | null = null): number {
    const nr = ++this.laufNr;
    const { kosten, eltern, lauf, fach, nb, marsch, bahn, gesucht } = this;
    const { recht, besitz, front } = g;
    const { kontrolle } = this.k;
    const { bis } = o;
    const hoechstens = o.hoechstens ?? Infinity;
    let fehlen = o.ziele ? 0 : -1;
    for (const i of o.ziele ?? [])
      if (gesucht[i] !== nr) {
        gesucht[i] = nr;
        fehlen++;
      }
    for (const f of fach) f.length = 0;
    let offen = 0;
    for (const q of quellen) {
      if (lauf[q] === nr) continue;
      lauf[q] = nr;
      kosten[q] = 0;
      eltern[q] = KEIN_NACHBAR;
      (fach[0] as number[]).push(q);
      offen++;
    }
    for (let d = 0; offen > 0; d++) {
      const f = fach[d % FAECHER] as number[];
      for (let j = 0; j < f.length; j++) {
        const i = f[j] as number;
        offen--;
        if (kosten[i] !== d) continue;
        if (reihe) reihe.push(i);
        if (gesucht[i] === nr) {
          gesucht[i] = 0;
          if (--fehlen === 0) return i;
        }
        if (d > hoechstens || bis?.(i)) return i;
        const b = besitz[i] as number;
        // Die Bahn fährt nicht durch besetztes Land und nicht bis an die Front
        const zug = front !== null && recht[b] !== 0 && front[i] === 0 && b === kontrolle[i];
        for (let e = i * 6; e < i * 6 + 6; e++) {
          const m = nb[e] as number;
          if (m === KEIN_NACHBAR) continue;
          const bm = besitz[m] as number;
          if (recht[bm] === 0) continue;
          let x = marsch[e] as number;
          if (zug) {
            const schnell = bahn[e] as number;
            if (schnell !== 0 && schnell < x && front[m] === 0 && bm === kontrolle[m]) x = schnell;
          }
          x += d;
          if (lauf[m] === nr && x >= (kosten[m] as number)) continue;
          lauf[m] = nr;
          kosten[m] = x;
          eltern[m] = i;
          (fach[x % FAECHER] as number[]).push(m);
          offen++;
        }
      }
      f.length = 0;
    }
    return -1;
  }
  /** Zehntelstunden bis zur nächsten Quelle des letzten Feldes, -1 = nicht erreicht */
  dauer(i: number): number {
    return this.lauf[i] === this.laufNr ? (this.kosten[i] as number) : -1;
  }
  /** Weg von `i` zur Quelle des letzten Feldes, ohne `i` selbst */
  zurueck(i: number): number[] {
    const w: number[] = [];
    if (this.lauf[i] !== this.laufNr) return w;
    for (let x = this.eltern[i] as number; x !== KEIN_NACHBAR; x = this.eltern[x] as number) w.push(x);
    return w;
  }
  vorgaenger(i: number): number {
    return this.eltern[i] as number;
  }
}
