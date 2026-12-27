/** Friedensverträge: prüfen, vollziehen und aus Sicht eines Staats bewerten. */
import { istHauptregion, regionZellen, type Vertrag, wirkung } from "../shared/vertrag.ts";
import { grenze, Spielfehler } from "./basis.ts";
import { aufzaehlung, beendeKrieg, holeHeim, kriegGegen, paar, ruheBis, streicheBuendnisse, verkuende } from "./diplomatie.ts";
import type { Lage } from "./lage.ts";
import { kampfkraft } from "./lage.ts";
import type { Krieg } from "./zustand.ts";

/** Beide Lager eines Friedens. Nach einer Waffenruhe verhandelt jeder nur noch für sich. */
export function lager(l: Lage, von: number, an: number): { w: Krieg | undefined; a: Set<number>; b: Set<number> } {
  const w = kriegGegen(l, von, an);
  if (!w) return { w, a: new Set([von]), b: new Set([an]) };
  return w.a.includes(von) ? { w, a: new Set(w.a), b: new Set(w.b) } : { w, a: new Set(w.b), b: new Set(w.a) };
}
const gesperrt = (l: Lage) => l.besetzt().flatMap((x) => x.zellen);
export function aenderung(l: Lage, von: number, an: number, v: Vertrag, besetzt = gesperrt(l)) {
  const { a, b } = lager(l, von, an);
  return wirkung(
    l.r.k,
    (i) => l.z.besitz[i] as number,
    (i) => l.z.recht[i] as number,
    besetzt,
    a,
    b,
    v,
  );
}
/** Liegt zwischen beiden nach einer Waffenruhe noch etwas offen? */
export const offen = (l: Lage, a: number, b: number) =>
  ruheBis(l, a, b) > l.z.stunde &&
  !l.z.frieden.some((f) => paar(f.a, f.b, a, b) && f.vertrag.land < 2 && f.stunde + f.vertrag.ruhe * 24 > l.z.stunde);

export function pruefeVertrag(l: Lage, von: number, an: number, v: Vertrag) {
  const { z } = l;
  const { k } = l.r;
  const c = l.r.c.frieden;
  const { w, a, b } = lager(l, von, an);
  if (w) {
    if (![w.angreifer, w.verteidiger].includes(von) || ![w.angreifer, w.verteidiger].includes(an))
      throw new Spielfehler(`Über diesen Krieg verhandeln nur ${l.name(w.angreifer)} und ${l.name(w.verteidiger)}.`);
  } else if (!offen(l, von, an)) throw new Spielfehler(`Mit ${l.name(an)} gibt es keinen Krieg zu beenden.`);
  if (v.regionen.length > c.regionenHoechstens)
    throw new Spielfehler(`Höchstens ${c.regionenHoechstens} Regionen lassen sich einzeln regeln.`);
  if (new Set(v.regionen.map((x) => x[0])).size !== v.regionen.length) throw new Spielfehler("Jede Region darf nur einmal vorkommen.");
  for (const [r, s] of v.regionen) {
    const re = k.regionen[r];
    if (!re) throw new Spielfehler("Diese Region gibt es nicht.");
    if (s !== von && s !== an) throw new Spielfehler("Land kann nur an einen der beiden Staaten gehen.");
    const zellen = regionZellen(k, r).filter((i) => {
      const [x, y] = [z.besitz[i] as number, z.recht[i] as number];
      return (a.has(x) || b.has(x)) && (a.has(y) || b.has(y));
    });
    if (!zellen.length) throw new Spielfehler(`Über ${re.name} können die beiden Staaten nicht verfügen.`);
    for (const i of zellen)
      if (z.recht[i] !== s && istHauptregion(k, r, z.recht[i] as number))
        throw new Spielfehler("Die Hauptstadt lässt sich nicht abtreten.");
  }
  if (v.anteil && v.zahlt !== von && v.zahlt !== an) throw new Spielfehler("Legt fest, wer die Reparationen liefert.");
  if (v.anteil > c.anteilHoechstens) throw new Spielfehler(`Reparationen betragen höchstens ${c.anteilHoechstens} % der Rüstung.`);
  if (v.tage > c.tageHoechstens) throw new Spielfehler(`Reparationen laufen höchstens ${c.tageHoechstens} Tage.`);
  if (v.neutral !== -1 && v.neutral !== von && v.neutral !== an) throw new Spielfehler("Neutral werden kann nur einer der beiden Staaten.");
  if (v.ruhe < c.ruheMindestens || v.ruhe > c.ruheHoechstens)
    throw new Spielfehler(`Der Frieden gilt mindestens ${c.ruheMindestens} und höchstens ${c.ruheHoechstens} Tage.`);
}

export function vollziehe(l: Lage, von: number, an: number, v: Vertrag) {
  const { z } = l;
  const { w, a, b } = lager(l, von, an);
  const neu = aenderung(l, von, an, v);
  const recht = z.recht.slice();
  let zuVon = 0;
  let zuAn = 0;
  for (const [i, besitzer, wer] of neu) {
    if (z.besitz[i] !== besitzer) {
      z.besitz[i] = besitzer;
      if (a.has(besitzer)) zuVon++;
      else zuAn++;
    } else if (recht[i] !== wer) {
      if (a.has(wer)) zuVon++;
      else zuAn++;
    }
    recht[i] = wer;
  }
  z.recht = recht;
  l.landVeraltet();
  const besetzt = new Set(neu.map((x) => l.r.k.region[x[0]] as number));
  z.widerstand = Object.fromEntries(Object.entries(z.widerstand).filter(([r]) => !besetzt.has(Number(r))));
  z.bewegt = z.bewegt.filter((x) => z.besitz[x[0]] !== x[2]);
  if (v.anteil && v.tage) {
    z.reparationen = z.reparationen.filter((x) => !paar(x[0], x[1], von, an));
    z.reparationen.push([v.zahlt, v.zahlt === von ? an : von, v.anteil, z.stunde + v.tage * 24]);
  }
  if (v.handel) z.sanktionen = z.sanktionen.filter((x) => !((a.has(x[0]) && b.has(x[1])) || (b.has(x[0]) && a.has(x[1]))));
  if (v.neutral >= 0) {
    z.neutral = [...z.neutral.filter((x) => x[0] !== v.neutral), [v.neutral, z.stunde + v.ruhe * 24]];
    streicheBuendnisse(l, v.neutral);
  }
  z.frieden = [
    ...z.frieden,
    { id: ++z.zaehler, stunde: z.stunde, a: von, b: an, zellen: [zuVon, zuAn] as [number, number], vertrag: v },
  ].slice(-40);
  const teile = [
    zuVon ? `${l.name(von)} erhält Land` : "",
    zuAn ? `${l.name(an)} erhält Land` : "",
    v.land === 2 ? "der Status besetzter Gebiete bleibt offen" : "",
    v.anteil && v.tage ? `${l.name(v.zahlt)} leistet Reparationen` : "",
    v.neutral >= 0 ? `${l.name(v.neutral)} wird neutral` : "",
  ].filter(Boolean);
  const text = `Friedensvertrag zwischen ${l.name(von)} und ${l.name(an)}${teile.length ? `: ${aufzaehlung(teile)}` : ""}.`;
  if (w) beendeKrieg(l, w, text, v.ruhe);
  else {
    z.ruhe = [...z.ruhe.filter((r) => !paar(r[0], r[1], von, an)), [von, an, z.stunde + v.ruhe * 24]];
    l.beziehungen();
    l.frontVeraltet();
    holeHeim(l);
    verkuende(l, text, [von, an]);
  }
}

/** Was ein Staat gewänne oder verlöre, in Prozent der Wirtschaft des kleineren der beiden zu Spielbeginn */
export function wert(l: Lage, s: number, von: number, an: number, v: Vertrag, neu = aenderung(l, von, an, v)): number {
  const { z, r } = l;
  const c = r.c.frieden;
  const start = Math.max(1, r.startWert[s] as number);
  // Maßstab ist der kleinere der beiden Staaten: Auch ein großer gibt erobertes Land nicht für nichts zurück
  const masstab = Math.max(1, Math.min(start, r.startWert[s === von ? an : von] as number));
  const punkt = (besitz: number, recht: number) => (besitz === s ? (recht === s ? 1 : 1 - c.titel) : recht === s ? c.anspruch : 0);
  let x = 0;
  for (const [i, besitzer, recht] of neu)
    x += (punkt(besitzer, recht) - punkt(z.besitz[i] as number, z.recht[i] as number)) * (r.wert[i] as number);
  let p = (100 * x) / masstab;
  if (v.anteil && v.tage) {
    const laenge = ((v.anteil / 100) * Math.min(v.tage, 730)) / 365;
    const groesse = v.zahlt === s ? 1 : Math.min(2, (r.startWert[v.zahlt] as number) / start);
    p += (v.zahlt === s ? -1 : 1) * c.reparationen * laenge * groesse;
  }
  if (v.neutral === s) p -= c.neutralitaet;
  else if (v.neutral >= 0) p += c.neutralitaet / 3;
  return p;
}
/** Kräfteverhältnis zweier Lager, 0.5 = gleich stark */
function kraefte(l: Lage, a: ReadonlySet<number>, b: ReadonlySet<number>): number {
  const summe = (m: ReadonlySet<number>) => {
    let x = 1;
    for (const s of m) for (const y of l.jeStaat[s] ?? []) if (l.imKrieg[s]) x += kampfkraft(l, y);
    return x;
  };
  const x = summe(a);
  return x / (x + summe(b));
}
/**
 * Wie nah ein Staat der Kapitulation ist, von 0 bis 1: verlorene Einwohner und das Tempo der letzten Tage,
 * hochgerechnet auf `trendTage`. Wer nichts verliert oder die besseren Kräfte hat, dem droht nichts.
 */
export function untergang(l: Lage, s: number, gegner: number): number {
  const { z, r } = l;
  const start = Math.max(1, r.startBev[s] as number);
  const fenster = Math.max(48, r.c.angriff.gelaendeStunden);
  const { a, b } = lager(l, s, gegner);
  let neu = 0;
  for (const [i, stunde, vorher] of z.bewegt)
    if (z.recht[i] === s && a.has(vorher) && b.has(z.besitz[i] as number) && stunde > z.stunde - fenster) neu += r.k.bev[i] as number;
  const weg = Math.max(0, 1 - (l.zaehlung().bev[s] as number) / start);
  const bald = (neu / start) * (r.c.ki.trendTage / (fenster / 24));
  const droht = grenze((weg + bald) / r.c.kampf.kapitulationAnteil, 0, 1);
  return droht && kraefte(l, a, b) < 0.5 ? droht : 0;
}
/** So viele Punkte gäbe ein Staat gerade für den Frieden her. Negativ: Er verspricht sich vom Krieg mehr. */
export function friedenswert(l: Lage, s: number, gegner: number): number {
  const { z } = l;
  const c = l.r.c.frieden;
  const st = l.staat(s);
  const { a, b } = lager(l, s, gegner);
  let zug = 0;
  for (const [i, , vorher] of l.frisch()) {
    const jetzt = z.besitz[i] as number;
    if (a.has(jetzt) && b.has(vorher)) zug++;
    else if (b.has(jetzt) && a.has(vorher)) zug--;
  }
  const laeuft = grenze(zug / 12, -1, 1);
  const staerke = l.imKrieg[s] ? (kraefte(l, a, b) - 0.5) * 2 : 0;
  return (
    c.grundwunsch +
    (c.muedigkeit * Math.max(0, l.r.c.rueckhalt.grund - st.rueckhalt)) / 100 -
    c.lage * (laeuft + 0.5 * staerke) +
    c.untergang * untergang(l, s, gegner)
  );
}
export const nimmtAn = (l: Lage, s: number, von: number, an: number, v: Vertrag) =>
  wert(l, s, von, an, v) + friedenswert(l, s, s === von ? an : von) >= 0;

/** Der beste Vertrag für `s`, den auch die andere Seite annähme, oder null */
export function entwurf(l: Lage, s: number, gegner: number): Vertrag | null {
  const c = l.r.c.frieden;
  const basis: Vertrag = {
    land: 1,
    regionen: [],
    zahlt: -1,
    anteil: 0,
    tage: 0,
    neutral: -1,
    handel: true,
    ruhe: grenze(730, c.ruheMindestens, c.ruheHoechstens),
  };
  const anteil = Math.min(20, c.anteilHoechstens);
  const tage = Math.min(365, c.tageHoechstens);
  const wir = friedenswert(l, s, gegner);
  const sie = friedenswert(l, gegner, s);
  // Reparationen und Neutralität gesteht nur zu, wer den Frieden nötiger hat
  const schwach = wir > sie ? s : gegner;
  const besetzt = gesperrt(l);
  let best: Vertrag | null = null;
  let hoch = -Infinity;
  for (const land of [0, 1, 2]) {
    const neu = aenderung(l, s, gegner, { ...basis, land }, besetzt);
    for (const zahlt of [-1, schwach])
      for (const neutral of [-1, schwach]) {
        const v = { ...basis, land, zahlt, anteil: zahlt < 0 ? 0 : anteil, tage: zahlt < 0 ? 0 : tage, neutral };
        const mein = wert(l, s, s, gegner, v, neu);
        if (mein + wir < 0 || wert(l, gegner, s, gegner, v, neu) + sie < 0) continue;
        // Ein geklärter Status ist etwas wert, sonst bliebe jeder Krieg offen
        const x = mein + (land === 2 ? -0.5 : 0);
        if (x > hoch) {
          hoch = x;
          best = v;
        }
      }
  }
  return best;
}
