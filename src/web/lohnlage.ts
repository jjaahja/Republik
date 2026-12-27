/**
 * Wo lohnt ein Angriff? Aussicht je Stück Front und Ziele mit ihrem Grund, nur aus dem, was die eigene Aufklärung kennt.
 * Rechnet in kleinen Schritten, damit die Karte flüssig bleibt.
 */
import { useEffect, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Aussicht } from "../shared/aussicht.ts";
import { breite, KEIN_NACHBAR, laenge } from "../shared/karte.ts";
import { aussichtVon } from "./aussicht.ts";
import { type Lagebild, waehleFront } from "./frontlage.ts";
import type { Planzeichen, Stufeneingabe } from "./globus/planbild.ts";
import { FEIND, netzVon, wo, zielbild, zieleVon, zielorteVon } from "./lage.ts";
import type { Ansicht } from "../sim/index.ts";

type Bild = Lagebild & { a: Ansicht };
/** Ein Stück Front */
export interface Stueck {
  armee: number;
  zellen: number[];
  gegner: number;
  /** Bis hierhin gilt die Aussicht */
  ziel: number;
  aussicht: Aussicht;
  /** Ist davor überhaupt jemand gemeldet? */
  gemeldet: boolean;
}
export interface Lohnziel {
  zelle: number;
  armee: number;
  gruende: string[];
  km: number;
  brigaden: number;
  soldaten: number;
  aussicht: Aussicht;
  wert: number;
}
export interface Lohnlage {
  stuecke: Stueck[];
  ziele: Lohnziel[];
  fertig: boolean;
}
export const LEER: Lohnlage = { stuecke: [], ziele: [], fertig: false };
const nachbarn = (s: Bild, i: number) => [...s.k.nachbarn.subarray(i * 6, i * 6 + 6)].filter((m) => m !== KEIN_NACHBAR);
type Umriss = { k: Bild["k"]; a: Pick<Ansicht, "besitz"> };
const besitz = (s: Umriss, i: number) => s.a.besitz[i] ?? (s.k.kontrolle[i] as number);
const gemeldetBei = (s: Bild) => {
  const l = new Map<number, number>();
  for (const [i, wer, brigaden] of Object.values(s.a.fremde))
    if (s.seiten[wer] === FEIND || besitz(s, i) === wer) l.set(i, (l.get(i) ?? 0) + brigaden);
  return l;
};
/** Zelle, die so tief hinter der Front liegt, dem Stück am nächsten. Bei schmalem Land weniger tief, -1: kein Gegner davor */
function dahinter(s: Bild, zellen: readonly number[], gegner: number): number {
  const n = netzVon(s.k);
  const da = new Set(zellen);
  let rand = zellen;
  let ziel = -1;
  for (let t = 0; t < spiel.lohnt.tiefeZellen; t++) {
    const neu = new Set<number>();
    for (const i of rand) for (const m of nachbarn(s, i)) if (!da.has(m) && besitz(s, m) === gegner) neu.add(m);
    if (!neu.size) break;
    for (const m of neu) da.add(m);
    rand = [...neu];
    const weit = (m: number) => zellen.reduce((x, i) => x + n.km(i, m), 0);
    ziel = rand.reduce((x, y) => (weit(y) < weit(x) ? y : x));
  }
  return ziel;
}
/** Abschnitt jeder Armee der Länge nach. Wer keine gezogene Front hat, bekommt die Zellen, denen sein Standort am nächsten liegt. */
function abschnitte(s: Bild, armeen: readonly number[]): { armee: number; gegner: number; zellen: number[] }[] {
  const { a, k } = s;
  const fest = Object.values(a.fronten);
  const l = armeen.flatMap((armee) =>
    fest.map((f) => ({ armee, gegner: f.gegner, zellen: f.zellen.filter((_, i) => f.wer[i] === armee) })).filter((x) => x.zellen.length),
  );
  const n = netzVon(k);
  const frei = Object.entries(a.armeen).filter(([id, x]) => x.auftrag === "front" && !fest.some((f) => f.wer.includes(Number(id))));
  for (const [id, x] of frei) {
    if (!armeen.includes(Number(id))) continue;
    const w = waehleFront(s, [x.anker]);
    const zellen = w?.zellen.filter((i) => {
      const km = n.km(i, x.anker);
      return km < spiel.armee.kmVonFrontAnker && frei.every(([, y]) => n.km(i, y.anker) >= km);
    });
    if (w && zellen?.length) l.push({ armee: Number(id), gegner: w.gegner, zellen });
  }
  return l;
}
/** Zerlegt die Abschnitte in gleich lange Stücke */
function stuecke(s: Bild, armeen: readonly number[]): Omit<Stueck, "aussicht" | "gemeldet">[] {
  const l: Omit<Stueck, "aussicht" | "gemeldet">[] = [];
  for (const { armee, gegner: gegen, zellen } of abschnitte(s, armeen)) {
    const teile = Math.max(1, Math.round(zellen.length / spiel.lohnt.stueckZellen));
    for (let t = 0; t < teile; t++) {
      const teil = zellen.slice(Math.floor((t * zellen.length) / teile), Math.floor(((t + 1) * zellen.length) / teile));
      // Bei einer Front gegen alle Feinde zählt der häufigste Nachbar
      const zahl = new Map<number, number>();
      for (const i of teil)
        for (const m of nachbarn(s, i)) {
          const wer = besitz(s, m);
          if (wer === gegen || (gegen < 0 && s.seiten[wer] === FEIND)) zahl.set(wer, (zahl.get(wer) ?? 0) + 1);
        }
      const gegner = [...zahl].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0]?.[0];
      const ziel = gegner === undefined ? -1 : dahinter(s, teil, gegner);
      if (gegner !== undefined && ziel >= 0) l.push({ armee, zellen: teil, gegner, ziel });
    }
  }
  return l;
}
/** Gemeldete Brigaden, die dieser Vorstoß vom Hinterland abschnitte */
export function abgeschnitten(s: Bild, weg: readonly number[], da: ReadonlyMap<number, number>): number {
  const zu = new Set(weg);
  const fertig = new Set<number>();
  let n = 0;
  for (const i of weg)
    for (const start of nachbarn(s, i)) {
      if (zu.has(start) || fertig.has(start) || s.seiten[besitz(s, start)] !== FEIND) continue;
      const insel = new Set([start]);
      let offen = false;
      for (const x of insel) {
        fertig.add(x);
        if (insel.size > spiel.nachschub.kesselZellen || s.k.staaten[besitz(s, x)]?.haupt === x) {
          offen = true;
          break;
        }
        for (const m of nachbarn(s, x)) if (!zu.has(m) && s.seiten[besitz(s, m)] === FEIND) insel.add(m);
      }
      if (!offen) for (const x of insel) n += da.get(x) ?? 0;
    }
  return n;
}
/** Rechnet Schritt für Schritt und gibt jedes Mal den Stand bisher zurück */
export function* rechneLohnlage(s: Bild, armeen: readonly number[]): Generator<Lohnlage, Lohnlage> {
  const { k, a } = s;
  const c = spiel.lohnt;
  const n = netzVon(k);
  const da = gemeldetBei(s);
  let stand: Lohnlage = { stuecke: [], ziele: [], fertig: false };
  const teile = stuecke(s, armeen);
  for (const t of teile) {
    const aussicht = aussichtVon(s, [t.armee], [t.ziel], null, {});
    const gemeldet = t.zellen.some((i) => nachbarn(s, i).some((m) => da.has(m)));
    if (aussicht) stand = { ...stand, stuecke: [...stand.stuecke, { ...t, aussicht, gemeldet }] };
    yield stand;
  }
  // Jeder Ort gehört der Armee, deren Front am nächsten liegt
  const nah = (i: number) => {
    let best: readonly [km: number, armee: number, von: number] = [Infinity, 0, -1];
    for (const t of teile) for (const f of t.zellen) if (n.km(f, i) < best[0]) best = [n.km(f, i), t.armee, f];
    return best;
  };
  const schon = new Set(armeen.flatMap((x) => (a.armeen[x] ? zieleVon(a.armeen[x]) : [])));
  // Ein Ziel übernimmt die ganze Gruppe, soweit sie an der Front steht
  const vorn = [...new Set(teile.map((t) => t.armee))];
  const gegner = new Set(teile.map((t) => t.gegner));
  const orte = new Set([...zielorteVon(k), ...k.haefen.keys()]);
  const knoten = (i: number) => {
    let l = 0;
    for (let e = i * 6; e < i * 6 + 6; e++) if (n.bahn[e]) l++;
    return l >= c.knotenAb;
  };
  const anker = armeen.flatMap((x) => a.armeen[x]?.anker ?? []);
  for (let i = 0; i < k.n; i++) if (gegner.has(besitz(s, i)) && anker.some((x) => n.km(x, i) < 2 * c.weitKm) && knoten(i)) orte.add(i);
  const wahl: { zelle: number; armee: number; von: number; gruende: string[]; punkte: number }[] = [];
  for (const i of orte) {
    if (schon.has(i) || !gegner.has(besitz(s, i))) continue;
    const [km, armee, von] = nah(i);
    if (km > c.weitKm) continue;
    const gruende: string[] = [];
    let punkte = 0;
    const g = (ja: boolean, name: string, wert: number) => {
      if (!ja) return;
      gruende.push(name);
      punkte += wert;
    };
    const gross = (k.bev[i] as number) >= c.grossstadtAb;
    g(k.staaten[besitz(s, i)]?.haupt === i, "Hauptstadt", c.gewichte.hauptstadt);
    g(gross, "Großstadt", c.gewichte.grossstadt);
    g(n.depots.includes(i), "Depot", c.gewichte.depot);
    g(knoten(i), "Bahnknoten", c.gewichte.bahnknoten);
    g(k.haefen.has(i), "Hafen", c.gewichte.hafen);
    // Ein Kessel zeigt sich erst mit dem Weg, darum kommen auch schlichte Orte in die engere Wahl
    wahl.push({ zelle: i, armee, von, gruende, punkte: (punkte + 1) / (60 + km) });
  }
  wahl.sort((x, y) => y.punkte - x.punkte || x.zelle - y.zelle);
  yield stand;
  const ziele: Lohnziel[] = [];
  for (const x of wahl.slice(0, c.geprueft)) {
    const bild = zielbild(k, a, s.seiten, x.von, x.zelle);
    // Luftlinie nah, über Land aber weit außen herum: kein Ziel für diese Gruppe
    const aussicht =
      bild && bild.km < c.weitKm * 1.3 && aussichtVon(s, [x.armee, ...vorn.filter((y) => y !== x.armee)], [x.zelle], null, {});
    if (bild && aussicht) {
      const zu = abgeschnitten(s, bild.weg, da);
      const gruende = zu ? [...x.gruende, `Kessel möglich, darin etwa ${zu} ${zu === 1 ? "Brigade" : "Brigaden"}`] : x.gruende;
      const punkte = x.punkte * (60 + bild.km) - 1 + (zu ? c.gewichte.kessel : 0);
      if (gruende.length)
        ziele.push({
          ...x,
          gruende,
          km: bild.km,
          brigaden: bild.brigaden,
          soldaten: bild.soldaten,
          aussicht,
          wert: punkte * aussicht.mitte,
        });
    }
    const namen = new Set<string>();
    stand = {
      ...stand,
      ziele: ziele
        .sort((p, q) => q.wert - p.wert || p.zelle - q.zelle)
        .filter((p) => !namen.has(wo(k, p.zelle)) && namen.add(wo(k, p.zelle)))
        .slice(0, c.gezeigt),
    };
    yield stand;
  }
  return { ...stand, fertig: true };
}
/** Dunkel heißt schlecht, hell heißt gut. Die Zahl steht immer daneben. */
export const LOHNSTUFEN = [
  { ab: 0, farbe: "#4b3a12", name: "unter 15 %" },
  { ab: 0.15, farbe: "#92700f", name: "15 bis 35 %" },
  { ab: 0.35, farbe: "#d9a51b", name: "35 bis 55 %" },
  { ab: 0.55, farbe: "#ffe672", name: "über 55 %" },
] as const;
const farbe = (p: number) => LOHNSTUFEN.findLast((x) => p >= x.ab)?.farbe ?? LOHNSTUFEN[0].farbe;
export const prozentText = (x: Aussicht) => `${Math.round(x.mitte * 100)} %`;
export const stufenVon = (s: Umriss, l: Lohnlage): Stufeneingabe[] =>
  l.stuecke.map((x) => ({
    zellen: x.zellen,
    gegen: (i) => besitz(s, i) === x.gegner,
    farbe: farbe(x.aussicht.mitte),
    text: prozentText(x.aussicht) + (x.gemeldet ? "" : " ?"),
  }));

export const BUCHSTABEN = "ABCDEFGHIJKLMNOPQRST";
export const zielzeichen = (s: Pick<Bild, "k">, l: Lohnlage): Planzeichen[] =>
  l.ziele.map((x, i) => ({
    ort: [breite(s.k, x.zelle), laenge(s.k, x.zelle)],
    ziel: false,
    farbe: farbe(x.aussicht.mitte),
    text: `${BUCHSTABEN[i]} ${wo(s.k, x.zelle)}, ${prozentText(x.aussicht)}`,
    gewaehlt: true,
  }));

/** Rechnet höchstens so lange am Stück, in Millisekunden */
const HAPPEN = 6;
/** Rechnet neu, wenn sich das Gelände, die Wahl oder der Tag ändert */
export function useLohnlage(s: Bild | null, armeen: readonly number[]): Lohnlage {
  const [stand, setze] = useState(LEER);
  const wer = armeen.map((n) => `${n}/${s ? zieleVon(s.a.armeen[n] ?? { ziel: -1, etappen: [] }).join() : ""}`).join("|");
  const tag = s ? Math.floor(s.a.zeit.stunde / 24) : 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Truppen bewegen sich stündlich, einmal am Tag genügt
  useEffect(() => {
    if (!s) {
      setze(LEER);
      return;
    }
    const lauf = rechneLohnlage(s, armeen);
    let t = 0;
    const weiter = () => {
      const bis = performance.now() + HAPPEN;
      let r = lauf.next();
      while (!r.done && performance.now() < bis) r = lauf.next();
      setze(r.value);
      if (!r.done) t = window.setTimeout(weiter);
    };
    setze(LEER);
    t = window.setTimeout(weiter);
    return () => clearTimeout(t);
  }, [!s, s?.k, s?.a.besitz, s?.seiten, wer, tag]);
  return stand;
}
