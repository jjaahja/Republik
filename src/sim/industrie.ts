/** Industrie: Rohstoffe, Strom, Handel, Sanktionen, Mobilmachung, Forschung, Werkstätten und Waffenlieferungen. Einmal am Tag je Staat. */
import { CHIPS, type Dreier, FORSCHUNG, OEL, rohstoffe, SANKTIONEN, STAHL } from "../shared/rohstoffe.ts";
import { ganz, grenze, r4, Spielfehler } from "./basis.ts";
import type { Lage, Rahmen } from "./lage.ts";
import { einfuhranteil } from "./seewege.ts";
import { FZG, GUETER, lieferbar, N_GUT, S_HANDEL, S_STROM, type StaatLage, Z_RAFFINERIE, Z_STROM, type Zustand } from "./zustand.ts";

/** Forschungsfelder */
export const FERTIGUNG = 0;
export const WERKSTOFFE = 1;
export const WARTUNG = 2;
export const HEERESTECHNIK = 3;
export const LUFTABWEHR = 4;
export const DROHNENTECHNIK = 5;
export const N_FELD = 6;

interface Fest {
  herstellung: Dreier[];
  verbrauch: Dreier[];
  /** Überschuss aller Staaten im Frieden */
  welt: Dreier;
  /** Wer etwas verkauft */
  verkaeufer: number[];
  raffinerien: number[][];
  istRaffinerie: Uint8Array;
  bip: number;
}
const feste = new WeakMap<Rahmen, Fest>();
/** Was über die ganze Partie gleich bleibt */
export function fest(r: Rahmen): Fest {
  let f = feste.get(r);
  if (f) return f;
  const { k, netz } = r;
  const x = k.staaten.map((s) => rohstoffe(s.id, s.bip));
  const welt: Dreier = [0, 0, 0];
  const verkaeufer: number[] = [];
  x.forEach((y, s) => {
    let verkauft = false;
    for (let g = 0; g < 3; g++) {
      const mehr = (y.herstellung[g] as number) - (y.verbrauch[g] as number);
      if (mehr <= 0) continue;
      welt[g] = (welt[g] as number) + mehr;
      verkauft = true;
    }
    if (verkauft) verkaeufer.push(s);
  });
  const istRaffinerie = new Uint8Array(k.n);
  // Standorte sind Spielgrößen: die größten Städte nach der ersten, mehr davon, je mehr Öl ein Staat verarbeitet
  const raffinerien = x.map((y, s) => {
    const menge = Math.max(y.herstellung[OEL], y.verbrauch[OEL]);
    if (menge < r.c.industrie.raffinerieAb) return [];
    const orte = netz.depots.filter((d) => k.kontrolle[d] === s).sort((a, b) => (k.bev[b] as number) - (k.bev[a] as number) || a - b);
    const n = grenze(Math.round(Math.sqrt(menge / r.c.industrie.raffinerieAb)), 1, 14);
    const l = orte.length > 1 ? orte.slice(1, 1 + n) : orte;
    for (const d of l) istRaffinerie[d] = 1;
    return l;
  });
  f = {
    herstellung: x.map((y) => y.herstellung),
    verbrauch: x.map((y) => y.verbrauch),
    welt,
    verkaeufer,
    raffinerien,
    istRaffinerie,
    bip: k.staaten.reduce((a, s) => a + s.bip, 0),
  };
  feste.set(r, f);
  return f;
}
export const stufe = (l: Lage, s: number, feld: number) => Math.floor(l.staat(s).forschung.stand[feld] ?? 0);

export const industrieVorgaben = (r: Rahmen, krieg: boolean) => ({
  mobil: krieg ? 2 : 0,
  leistung: 1,
  verschleiss: 0,
  vorrat: [...r.c.industrie.vorratTage] as Dreier,
  foerderung: [0, 0, 0] as Dreier,
  zufuhr: [1, 1, 1] as Dreier,
  mangel: [0, 0, 0] as Dreier,
  werkstatt: [0, 0, 0] as Dreier,
  forschung: { feld: FERTIGUNG, anteil: 1, stand: new Array(N_FELD).fill(0) as number[] },
});
export function startSanktionen(r: Rahmen): Zustand["sanktionen"] {
  const m = new Map<string, [number, number, number, number]>();
  for (const { von, gegen, stufe } of SANKTIONEN)
    for (const x of von) {
      const [a, b] = [r.nr.get(x), r.nr.get(gegen)];
      if (a !== undefined && b !== undefined && a !== b) m.set(`${a}/${b}`, [a, b, Math.max(stufe, m.get(`${a}/${b}`)?.[2] ?? 0), 0]);
    }
  return [...m.values()];
}
/** Spielstände von vor der Industrie */
export function hebeIndustrie(r: Rahmen, z: Zustand) {
  z.version = 7;
  z.lieferungen = [];
  z.sanktionen = startSanktionen(r);
  const krieg = new Set(z.kriege.flatMap((w) => [...w.a, ...w.b]));
  z.staaten.forEach((st, s) => {
    Object.assign(st, industrieVorgaben(r, krieg.has(s)));
    st.bilanz.geliefert = new Array(N_GUT).fill(0) as unknown as StaatLage["bilanz"]["geliefert"];
  });
}

/** Ausfall der Kraftwerke, 0 bis 1, vor Abzug der Reserve. Jede Großstadt zählt nach ihrer Größe. */
export function stromausfall(l: Lage, s: number): number {
  const { z } = l;
  let aus = 0;
  for (const i in z.schaeden)
    if (z.besitz[Number(i)] === s) aus += ((l.r.k.bev[Number(i)] as number) * ((z.schaeden[i] as number[])[Z_STROM] ?? 0)) / 100;
  const cyber = l.stoerung(s, S_STROM);
  if (!aus) return cyber;
  let summe = 0;
  for (const d of l.r.netz.depots) if (z.besitz[d] === s) summe += l.r.k.bev[d] as number;
  return summe ? 1 - (1 - grenze(aus / summe, 0, 1)) * (1 - cyber) : cyber;
}
/** Ausfall der Raffinerien, 0 bis 1, vor Abzug der Reserve. Besetzte Anlagen fehlen ganz. */
export function raffinerieausfall(l: Lage, s: number): number {
  const orte = fest(l.r).raffinerien[s] as number[];
  if (!orte.length) return 0;
  return orte.reduce((a, d) => a + (l.z.besitz[d] === s ? (l.z.schaeden[d]?.[Z_RAFFINERIE] ?? 0) / 100 : 1), 0) / orte.length;
}
const nachReserve = (x: number, reserve: number) => Math.max(0, (x - reserve) / (1 - reserve));
export const strommangel = (l: Lage, s: number) => nachReserve(stromausfall(l, s), l.r.c.industrie.stromReserve);

/** Wie gut kommt Ware in dieses Land hinein und heraus, 0 bis 1? */
export function offenheit(l: Lage, s: number): number {
  const land = l.landweg(s);
  const frei = 1 - l.stoerung(s, S_HANDEL);
  if (!einfuhranteil(l, s)) return land ? frei : 0;
  return frei * Math.max(l.staat(s).einfuhr, land ? l.r.c.industrie.landweg : 0);
}
/** Gegenüber wem ist der Handel gesperrt? 0 offen, 1 nur Technik, 2 alles */
export function sperren(l: Lage, s: number): Uint8Array {
  const x = new Uint8Array(l.S);
  for (let t = 0; t < l.S; t++) x[t] = l.verfeindet(s, t) || l.staat(t).kapituliert ? 2 : l.handelssperre(s, t);
  return x;
}
const start = new WeakMap<Rahmen, Float64Array>();
/** Welcher Teil der Weltwirtschaft ist für diesen Staat gesperrt? */
function gesperrt(l: Lage, x: Uint8Array): number {
  let summe = 0;
  for (let t = 0; t < l.S; t++) if (x[t] === 2) summe += l.r.k.staaten[t]?.bip ?? 0;
  return summe / fest(l.r).bip;
}
/** Sanktionen und Kriege vom Spielbeginn stecken schon im Militäretat, nur Neues zählt */
function anfangs(l: Lage, s: number): number {
  let m = start.get(l.r);
  if (!m) {
    m = new Float64Array(l.S);
    for (const [a, b, wie] of startSanktionen(l.r)) {
      if (wie < 2) continue;
      m[a] = (m[a] as number) + (l.r.k.staaten[b]?.bip ?? 0) / fest(l.r).bip;
      m[b] = (m[b] as number) + (l.r.k.staaten[a]?.bip ?? 0) / fest(l.r).bip;
    }
    start.set(l.r, m);
  }
  return m[s] as number;
}
/** Welcher Teil dessen, was fehlt, lässt sich einkaufen? */
export function einkauf(l: Lage, s: number, zu: Uint8Array): Dreier {
  const c = l.r.c.industrie;
  const f = fest(l.r);
  const hier = offenheit(l, s);
  const da: Dreier = [0, 0, 0];
  for (const e of f.verkaeufer) {
    if (e === s || zu[e] === 2) continue;
    const st = l.staat(e);
    const weg = offenheit(l, e);
    for (let g = 0; g < 3; g++) {
      if (g === CHIPS && zu[e]) continue;
      const mehr = (st.foerderung[g] as number) - (f.verbrauch[e]?.[g] as number) * st.leistung;
      if (mehr > 0) da[g] = (da[g] as number) + mehr * weg;
    }
  }
  return da.map((x, g) => {
    const direkt = Math.min(1, (x / (f.welt[g] as number)) * c.umlenkung);
    return r4((direkt + (1 - direkt) * (c.schleichhandel[g] as number)) * hier);
  }) as Dreier;
}
/** Teil des üblichen Verbrauchs, den dieser Staat gerade braucht */
export function bedarf(l: Lage, s: number, g: number): number {
  const c = l.r.c.industrie;
  const st = l.staat(s);
  const sparsam = g === OEL ? 1 : 1 - c.werkstoffeSparen * stufe(l, s, WERKSTOFFE);
  return (st.leistung + (c.kriegsbedarf[g] as number) * st.wirtschaft) * sparsam;
}
/** Setzt die Förderung, ohne Vorräte anzufassen. Beim Start und einmal am Tag. */
export function foerdere(l: Lage, s: number) {
  const c = l.r.c.industrie;
  const st = l.staat(s);
  const f = fest(l.r);
  const anfang = l.r.startWert[s] as number;
  const land = st.kapituliert ? 0 : anfang > 0 ? grenze((l.zaehlung().wert[s] as number) / anfang, 0, 1) : 1;
  const strom = 1 - c.stromWirkung * strommangel(l, s);
  const oel = 1 - nachReserve(raffinerieausfall(l, s), c.raffinerieReserve);
  st.foerderung = (f.herstellung[s] as Dreier).map((x, g) => r4(x * land * (g === OEL ? oel : strom))) as Dreier;
}
/** Fehlendes für Truppe und Rüstung, nachdem die Bevölkerung gespart hat, 0 bis 1 */
export function heeresmangel(l: Lage, s: number, g: number): number {
  const st = l.staat(s);
  const spart = l.r.c.industrie.zivilSparen[st.mobil] ?? 0;
  return Math.max(0, ((st.mangel[g] as number) - spart) / (1 - spart));
}
/** So viel leisten Fahrzeuge, Flugzeuge und Nachschub noch, wenn Treibstoff fehlt */
export const treibstoff = (l: Lage, s: number) => 1 - l.r.c.industrie.oelWirkung * heeresmangel(l, s, OEL);
/** Rohstoffmangel bremst jede Linie nach ihrem Bedarf an Stahl und Chips */
export function stoffbremse(l: Lage, s: number, gut: number): number {
  const c = l.r.c.industrie;
  return (1 - (c.stahlAnteil[gut] as number) * heeresmangel(l, s, STAHL)) * (1 - (c.chipAnteil[gut] as number) * heeresmangel(l, s, CHIPS));
}

/** Woher der Bedarf an einem Rohstoff gedeckt wird, in Anteilen des üblichen Verbrauchs */
function deckung(l: Lage, s: number, g: number, kauf: Dreier): { brauch: number; offen: number } {
  const c = l.r.c.industrie;
  const brauch = bedarf(l, s, g);
  const eigen = (l.staat(s).foerderung[g] as number) / (fest(l.r).verbrauch[s]?.[g] as number);
  // Ohne eigene Raffinerien muss die Einfuhr als fertiger Kraftstoff kommen
  const verarbeitet = g === OEL ? 1 - (1 - c.kraftstoffEinfuhr) * nachReserve(raffinerieausfall(l, s), c.raffinerieReserve) : 1;
  const fehlt = Math.max(0, brauch - eigen);
  const offen = fehlt * (1 - (kauf[g] as number) * verarbeitet);
  l.staat(s).zufuhr[g] = r4(1 - offen / brauch);
  return { brauch, offen };
}
/** Beim Start, sobald die Förderung aller Staaten feststeht */
export function ersteZufuhr(l: Lage, s: number) {
  const kauf = einkauf(l, s, sperren(l, s));
  for (let g = 0; g < 3; g++) deckung(l, s, g, kauf);
}

const NAME = ["Treibstoff", "Stahl", "Chips"] as const;
/** Der tägliche Haushalt der Industrie */
export function industrietag(l: Lage, s: number) {
  const { z } = l;
  const c = l.r.c.industrie;
  const st = l.staat(s);
  foerdere(l, s);
  if (st.kapituliert) return;
  const zu = sperren(l, s);
  const kauf = einkauf(l, s, zu);
  for (let g = 0; g < 3; g++) {
    const { brauch, offen } = deckung(l, s, g, kauf);
    const lager = st.vorrat[g] as number;
    const aus = Math.min(lager, offen);
    const vorher = st.mangel[g] as number;
    st.mangel[g] = r4((offen - aus) / brauch);
    const voll = c.vorratTage[g] as number;
    st.vorrat[g] = r4(offen > 0.01 ? lager - aus : Math.min(voll, lager + c.auffuellen));
    if ((st.mangel[g] as number) > 0.1 && vorher <= 0.1)
      l.melde(s, "ruestung", `${NAME[g]} wird knapp: Die Vorräte sind leer, ${Math.round((st.mangel[g] as number) * 100)} % fehlen.`);
  }
  st.verschleiss = r4(grenze(st.verschleiss + (c.verschleiss[st.mobil] ?? 0), 0, c.verschleissHoechstens));
  const m = st.mangel;
  const ziel =
    (1 - c.stromWirkung * strommangel(l, s)) *
    (1 - m.reduce((a, x, g) => a + x * (c.mangelWirkung[g] as number), 0)) *
    (1 - st.verschleiss) *
    (1 - c.handelsverlust * (gesperrt(l, zu) - anfangs(l, s)));
  st.leistung = r4(grenze(st.leistung + (ziel - st.leistung) / c.traege, 0.1, 1.2));
  werkstatt(l, s);
  forsche(l, s);
  if (z.lieferungen.length) nimmAn(l, s);
}

/** Beschädigtes Gerät kehrt ins Lager zurück, ein Teil bleibt Schrott */
function werkstatt(l: Lage, s: number) {
  const c = l.r.c.industrie;
  const st = l.staat(s);
  const n = stufe(l, s, WARTUNG);
  for (let i = 0; i < 3; i++) {
    const da = st.werkstatt[i] as number;
    if (!da) continue;
    const fertig = Math.min(da, ganz(l.z, (da / c.werkstattTage) * (1 + c.wartungJeStufe * n) * (1 - 0.7 * heeresmangel(l, s, STAHL))));
    const schrott = Math.min(fertig, ganz(l.z, fertig * c.schrott * (1 - c.wartungJeStufe * n)));
    st.werkstatt[i] = da - fertig;
    const gut = FZG + i;
    st.lager[gut] = (st.lager[gut] as number) + fertig - schrott;
    st.bilanz.verloren[gut] = (st.bilanz.verloren[gut] as number) + schrott;
  }
}
/** Tage bis zur nächsten Stufe eines Felds bei heutigem Einsatz, Infinity ohne Forschung */
export function forschungstage(l: Lage, s: number, feld: number): number {
  const c = l.r.c.industrie;
  const st = l.staat(s);
  const tempo = c.forschungTempo[st.forschung.anteil] ?? 0;
  const land = l.r.k.staaten[s];
  if (!tempo || !land) return Infinity;
  const groesse = grenze(0.4 + 0.15 * Math.log10(Math.max(1, land.bip / 1000)), 0.4, 1);
  return (
    ((c.forschungTage * (1 + Math.floor(st.forschung.stand[feld] ?? 0))) / (tempo * groesse * st.leistung)) *
    (70 / Math.max(20, l.guete(s)))
  );
}
function forsche(l: Lage, s: number) {
  const c = l.r.c.industrie;
  const { forschung } = l.staat(s);
  const { feld, stand } = forschung;
  const alt = stand[feld] ?? 0;
  if (alt >= c.forschungStufen) return;
  const tage = forschungstage(l, s, feld);
  if (tage === Infinity) return;
  // Mehr Stellen als sonst, weil ein Tag nur wenige Tausendstel bringt
  const neu = Math.round(Math.min(Math.floor(alt) + 1, alt + 1 / tage) * 1e6) / 1e6;
  stand[feld] = neu;
  if (Math.floor(neu) > Math.floor(alt)) l.melde(s, "ruestung", `Forschung abgeschlossen: ${FORSCHUNG[feld]}, Stufe ${Math.floor(neu)}.`);
}

export function liefere(l: Lage, von: number, an: number, gut: number, zahl: number) {
  const { z } = l;
  const st = l.staat(von);
  if (an >= l.S || an === von) throw new Spielfehler("Diesen Staat gibt es nicht.");
  if (l.verfeindet(von, an)) throw new Spielfehler("An Kriegsgegner wird nichts geliefert.");
  if (l.staat(an).kapituliert) throw new Spielfehler(`${l.name(an)} hat kapituliert.`);
  if (!lieferbar(gut)) throw new Spielfehler("Das lässt sich nicht liefern.");
  if ((st.lager[gut] as number) < zahl) throw new Spielfehler(`So viel liegt nicht im Lager: ${GUETER[gut]}.`);
  if (z.lieferungen.filter((x) => x.von === von).length >= l.r.c.grenzen.lieferungenJeStaat)
    throw new Spielfehler("Es sind schon zu viele Lieferungen unterwegs.");
  if (!wegOffen(l, von, an)) throw new Spielfehler(`Zu ${l.name(an)} führt gerade kein sicherer Weg.`);
  st.lager[gut] = (st.lager[gut] as number) - zahl;
  st.bilanz.geliefert[gut] = (st.bilanz.geliefert[gut] as number) - zahl;
  const b = l.staat(an).bilanz.geliefert;
  b[gut] = (b[gut] as number) + zahl;
  z.lieferungen.push({ id: ++z.zaehler, von, an, gut, zahl, da: z.stunde + l.r.c.industrie.lieferTage * 24 });
  l.melde(an, "ruestung", `${l.name(von)} schickt euch ${zahl.toLocaleString("de-DE")} ${GUETER[gut]}.`);
}
const wegOffen = (l: Lage, a: number, b: number) =>
  l.r.see.nachbarstaaten[a]?.has(b) || offenheit(l, a) * offenheit(l, b) >= l.r.c.industrie.lieferungAb;
/** Angekommen wird, sobald der Weg offen ist. Bis dahin wartet die Ware. */
function nimmAn(l: Lage, s: number) {
  const { z } = l;
  const da = z.lieferungen.filter((x) => x.an === s && x.da <= z.stunde && wegOffen(l, x.von, s));
  if (!da.length) return;
  const st = l.staat(s);
  for (const x of da) {
    st.lager[x.gut] = (st.lager[x.gut] as number) + x.zahl;
    l.melde(s, "ruestung", `Lieferung aus ${l.name(x.von)} angekommen: ${x.zahl.toLocaleString("de-DE")} ${GUETER[x.gut]}.`);
  }
  z.lieferungen = z.lieferungen.filter((x) => !da.includes(x));
}
export function sanktioniere(l: Lage, von: number, gegen: number, wie: number, stab = 0) {
  const { z } = l;
  const alt = z.sanktionen.find((x) => x[0] === von && x[1] === gegen);
  if ((alt?.[2] ?? 0) === wie) return;
  z.sanktionen = z.sanktionen.filter((x) => x !== alt);
  if (wie) z.sanktionen = [...z.sanktionen, [von, gegen, wie, stab]];
  const text = wie === 2 ? "bricht den Handel ab" : wie === 1 ? "verkauft keine Technik mehr" : "hebt die Sanktionen auf";
  l.melde(gegen, "diplomatie", `${l.name(von)}: ${text}.`);
  if (stab) l.melde(von, "diplomatie", `Sanktionen gegen ${l.name(gegen)}: ${text}.`);
}

/** Der Stab wählt Mobilmachung und Forschung, die KI auch Sanktionen gegen Angreifer ihrer Verbündeten */
export function industriestab(l: Lage, s: number, mensch: boolean) {
  const { z } = l;
  const st = l.staat(s);
  if (st.kapituliert) return;
  if (st.stab || !mensch) {
    const krieg = l.imKrieg[s] === 1;
    const anfang = l.r.startWert[s] as number;
    const verloren = anfang > 0 ? 1 - (l.zaehlung().wert[s] as number) / anfang : 0;
    const droht = z.ultimaten.some((u) => u.an === s || u.von === s);
    st.mobil = krieg ? (verloren > l.r.c.ki.totalAb ? 3 : 2) : droht ? 1 : 0;
    const f = st.forschung;
    const wunsch = krieg
      ? (st.mangel[CHIPS] as number) + (st.mangel[STAHL] as number) > 0.1
        ? [WERKSTOFFE, DROHNENTECHNIK, LUFTABWEHR]
        : [DROHNENTECHNIK, LUFTABWEHR, WARTUNG, HEERESTECHNIK, FERTIGUNG]
      : [FERTIGUNG, HEERESTECHNIK, LUFTABWEHR, WARTUNG, DROHNENTECHNIK, WERKSTOFFE];
    // Erst eine Stufe zu Ende bringen, dann das Feld wechseln
    if ((f.stand[f.feld] as number) % 1 === 0)
      f.feld = wunsch.reduce((a, x) => (Math.floor(f.stand[x] as number) < Math.floor(f.stand[a] as number) ? x : a), wunsch[0] as number);
  }
  if (mensch || (Math.floor(z.stunde / 24) + s) % 7) return;
  for (const w of z.kriege) {
    if (w.a.includes(s) || w.b.includes(s) || l.freund[s * l.S + w.angreifer]) continue;
    if (w.b.some((x) => l.freund[s * l.S + x]) && !z.sanktionen.some((x) => x[0] === s && x[1] === w.angreifer))
      sanktioniere(l, s, w.angreifer, 2, 1);
  }
  // Was der Stab verhängt hat, hebt er nach dem Krieg wieder auf
  for (const [a, b, , stab] of z.sanktionen) if (a === s && stab && !z.kriege.some((w) => w.angreifer === b)) sanktioniere(l, s, b, 0, 1);
}
