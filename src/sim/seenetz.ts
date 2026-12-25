/** Was sich aus der Karte einmal über das Meer ausrechnen lässt: Wege zwischen Seezonen, Häfen, Küsten. Hängt nie vom Spielstand ab. */
import type { SpielConfig } from "../../spiel.config.ts";
import { breite, KEIN_NACHBAR, KEINE_SEE, type Karte, laenge } from "../shared/karte.ts";

export interface Wegfeld {
  kosten: Float64Array;
  /** Vorige Zone Richtung Quelle, -1 an der Quelle */
  vor: Int16Array;
}
export class Seenetz {
  readonly k: Karte;
  /** Je Zone: Nachbar, Kilometer, Engstelle oder -1 */
  readonly wege: readonly (readonly [number, number, number])[][];
  readonly n: number;
  /** Dieselben Wege hintereinander: Zone z hat die Einträge ab[z] bis ab[z + 1] */
  private readonly ab: Uint32Array;
  private readonly nachbar: Uint16Array;
  private readonly strecke: Float64Array;
  private readonly enge_: Int16Array;
  /** Zellen mit Hafen, die an einer Seezone liegen */
  readonly haefen: number[];
  /** Alle Zellen an einer Seezone */
  readonly kueste: number[] = [];
  /** So viel Kampfkraft braucht es, um eine Zone zu überwachen */
  readonly bedarf: Float64Array;
  /** Handelsräume: Zone und Gewicht */
  readonly raeume: { zone: number; gewicht: number; feld: Wegfeld }[];
  /** Engstellen mit Vertrag, siehe Konfiguration */
  readonly vertrag: Uint8Array;
  /** Staaten, zu denen beim Start der Karte eine Straße oder Bahn führt. Nur dort kommt Ware über Land. */
  readonly nachbarstaaten: Set<number>[];
  private luft = new Map<number, number[]>();
  private weit: number;

  constructor(k: Karte, c: SpielConfig) {
    this.k = k;
    this.n = k.seezonen.length;
    this.weit = c.see.fliegerKm;
    this.wege = k.seezonen.map((z) => z.wege);
    const alle = this.wege.flat();
    this.ab = new Uint32Array(this.n + 1);
    this.wege.forEach((w, z) => {
      this.ab[z + 1] = (this.ab[z] as number) + w.length;
    });
    this.nachbar = Uint16Array.from(alle, (x) => x[0]);
    this.strecke = Float64Array.from(alle, (x) => x[1]);
    this.enge_ = Int16Array.from(alle, (x) => x[2]);
    for (let i = 0; i < k.n; i++) if (k.seezone[i] !== KEINE_SEE) this.kueste.push(i);
    this.haefen = this.kueste.filter((i) => (k.anlagen[i] as number) & 1);
    this.bedarf = Float64Array.from(k.seezonen, (z) => c.see.flaeche * Math.max(0.35, Math.sqrt(z.gross / 200)));
    const suche = (name: string, liste: readonly { name: string }[]) => {
      const i = liste.findIndex((x) => x.name === name);
      if (i < 0) throw new Error(`Konfiguration see: „${name}“ gibt es auf der Karte nicht.`);
      return i;
    };
    this.raeume = c.see.handelsraeume.map(([name, gewicht]) => {
      const zone = suche(name, k.seezonen);
      return { zone, gewicht, feld: this.feld([[zone, 0]], (km) => km) };
    });
    this.vertrag = new Uint8Array(k.engen.length);
    for (const name of c.see.engenMitVertrag) this.vertrag[suche(name, k.engen)] = 1;
    this.nachbarstaaten = k.staaten.map(() => new Set<number>());
    for (let e = 0; e < k.nachbarn.length; e++) {
      const m = k.nachbarn[e] as number;
      if (m === KEIN_NACHBAR) continue;
      const a = k.kontrolle[Math.floor(e / 6)] as number;
      const b = k.kontrolle[m] as number;
      const i = Math.floor(e / 6);
      const weg = ((k.strasse[i] as number) | (k.fern[i] as number) | (k.schiene[i] as number)) & (1 << (e % 6));
      if (a !== b && weg) this.nachbarstaaten[a]?.add(b);
    }
  }
  /** Günstigste Wege ab mehreren Quellen. `preis` liefert die Kosten einer Fahrt, Infinity sperrt sie. */
  feld(quellen: readonly (readonly [number, number])[], preis: (km: number, von: number, nach: number, enge: number) => number): Wegfeld {
    const { n, ab, nachbar, strecke, enge_ } = this;
    const kosten = new Float64Array(n).fill(Infinity);
    const vor = new Int16Array(n).fill(-1);
    const fertig = new Uint8Array(n);
    const offen: number[] = [];
    for (const [z, x] of quellen)
      if (x < (kosten[z] as number)) {
        if (kosten[z] === Infinity) offen.push(z);
        kosten[z] = x;
      }
    while (offen.length) {
      let j = 0;
      let min = kosten[offen[0] as number] as number;
      for (let i = 1; i < offen.length; i++) {
        const x = kosten[offen[i] as number] as number;
        if (x < min) {
          min = x;
          j = i;
        }
      }
      const z = offen[j] as number;
      offen[j] = offen[offen.length - 1] as number;
      offen.pop();
      fertig[z] = 1;
      for (let e = ab[z] as number, ende = ab[z + 1] as number; e < ende; e++) {
        const m = nachbar[e] as number;
        if (fertig[m]) continue;
        const x = min + preis(strecke[e] as number, z, m, enge_[e] as number);
        if (x >= (kosten[m] as number)) continue;
        if (kosten[m] === Infinity) offen.push(m);
        kosten[m] = x;
        vor[m] = z;
      }
    }
    return { kosten, vor };
  }
  /** Zonen von `z` bis zur Quelle des Felds, beide eingeschlossen */
  spur(f: Wegfeld, z: number): number[] {
    const w: number[] = [];
    if (f.kosten[z] !== Infinity) for (let i = z; i >= 0; i = f.vor[i] as number) w.push(i);
    return w;
  }
  km(von: number, nach: number): number {
    return this.wege[von]?.find((x) => x[0] === nach)?.[1] ?? 0;
  }
  enge(von: number, nach: number): number {
    return this.wege[von]?.find((x) => x[0] === nach)?.[2] ?? -1;
  }
  /** Seezonen in Reichweite der Flugzeuge eines Orts */
  zonenAb(ort: number): number[] {
    let l = this.luft.get(ort);
    if (!l) {
      const rad = Math.PI / 180;
      const b = breite(this.k, ort) * rad;
      const o = laenge(this.k, ort) * rad;
      l = this.k.seezonen.flatMap((z, i) => {
        const y = z.mitte[0] * rad;
        const cos = Math.sin(b) * Math.sin(y) + Math.cos(b) * Math.cos(y) * Math.cos(o - z.mitte[1] * rad);
        const km = 6371 * Math.acos(Math.max(-1, Math.min(1, cos)));
        return km <= this.weit + 0.5 * Math.sqrt((z.gross * 1000) / Math.PI) ? [i] : [];
      });
      this.luft.set(ort, l);
    }
    return l;
  }
}
