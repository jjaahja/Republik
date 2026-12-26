/**
 * Der Seekrieg. Flotten fahren von Seezone zu Seezone, alle paar Stunden wird je Zone gerechnet:
 * Wer beherrscht sie, wie viel feindlichen Verkehr hält er auf, wer findet wen und schießt?
 */
import { ganz, r4, streu, zufall } from "./basis.ts";
import { E_SEE } from "../shared/operationen.ts";
import { bucheVerlust } from "./einsatzbuch.ts";
import { verliere } from "./fernwaffen.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { bordVoll, flottenhaefen, KLASSEN, neueFlotte, zahlSchiffe } from "./seestart.ts";
import { gemerkt, gesperrteEngen } from "./seewege.ts";
import {
  AUF_SEE,
  BORDRAKETE,
  BLOCKADE,
  type Flotte,
  IM_HAFEN,
  JET,
  LANDER,
  type Schiffe,
  SEEDROHNE,
  SEERAKETE,
  TRAEGER,
} from "./zustand.ts";

/** Platz der U-Boote unter den Schiffsklassen */
const U = 3;
export const SCHIFFE = ["Flugzeugträger", "Kampfschiff", "Boot", "U-Boot", "Landungsschiff"] as const;
export const seename = (l: Lage, zone: number) => l.r.k.seezonen[zone]?.name ?? "See";
export const istTauchflotte = (f: Flotte) =>
  f.schiffe[U] + f.dock[U] > 0 && f.schiffe[U] + f.dock[U] === zahlSchiffe(f.schiffe) + zahlSchiffe(f.dock);

function guete(l: Lage, s: number): number {
  return Math.max(0.2, 1 + (l.r.c.see.guete * (l.guete(s) - 50)) / 100);
}
/** Kampfkraft der einsatzbereiten Schiffe. Ohne Bordabwehr hält sich eine Flotte zurück. */
export function kraft(l: Lage, f: Flotte): number {
  const c = l.r.c.see;
  const voll = bordVoll(l, f);
  const x = f.schiffe.reduce((a, n, i) => a + n * (c.kraft[i] as number), 0);
  return x * guete(l, f.staat) * (voll ? 0.4 + 0.6 * Math.min(1, f.bord / voll) : 1);
}
export const einsatzbereit = (l: Lage, f: Flotte) => {
  const voll = bordVoll(l, f);
  return zahlSchiffe(f.schiffe) > 0 && (!voll || f.bord / voll > 0.3);
};

/** Kampfkraft der Küstenraketen, die ein Staat in Zonen vor seiner Küste hat */
export function kuestenkraft(l: Lage, s: number): number {
  const c = l.r.c.see;
  return c.kuestenKraft * guete(l, s) * Math.min(1, l.staat(s).lager[SEERAKETE] / c.kuestenVorrat);
}
/** Welche Staaten im Krieg halten Küste an welcher Seezone? Wird erst nach den Gefechten der Stunde gebraucht und gilt dann bis zu ihrem Ende. */
const gemerkteKuesten = new WeakMap<Lage, { krieg: string; m: Map<number, Set<number>> }>();
export function kuesten(l: Lage): Map<number, Set<number>> {
  const { see, k } = l.r;
  const krieg = l.imKrieg.join("");
  const alt = gemerkteKuesten.get(l);
  if (alt?.krieg === krieg) return alt.m;
  const m = new Map<number, Set<number>>();
  gemerkteKuesten.set(l, { krieg, m });
  for (const i of see.kueste) {
    const s = l.z.besitz[i] as number;
    if (!l.imKrieg[s]) continue;
    const z = k.seezone[i] as number;
    const x = m.get(z);
    if (x) x.add(s);
    else m.set(z, new Set([s]));
  }
  return m;
}
/** Einsatzbereite Kampfflugzeuge je Seezone, die gegen Schiffe fliegen */
export function seeflieger(l: Lage, nur?: number): Map<number, Map<number, number>> {
  const c = l.r.c.see;
  const m = new Map<number, Map<number, number>>();
  for (const g of l.z.geschwader) {
    if (g.art !== JET || !g.zahl || !l.imKrieg[g.staat] || g.bis > l.z.stunde || (nur !== undefined && g.staat !== nur)) continue;
    for (const z of l.r.see.zonenAb(g.ort)) {
      let x = m.get(z);
      if (!x) m.set(z, (x = new Map()));
      x.set(g.staat, (x.get(g.staat) ?? 0) + g.zahl * c.fliegerAnteil);
    }
  }
  return m;
}

/** Weg einer Flotte zu einer Zone, ohne die eigene Lage. Null, wenn keiner frei ist. */
export function fahrt(l: Lage, f: Flotte, ziel: number): { weg: number[]; km: number } | null {
  const { see, k } = l.r;
  const von = f.zone >= 0 ? f.zone : (k.seezone[f.hafen] as number);
  if (!see.wege[von]) return null;
  const zu = gesperrteEngen(l, f.staat, true);
  const feld = gemerkt(l, `f${f.staat}:${zu.join("")}:${ziel}`, () =>
    see.feld([[ziel, 0]], (km, a, b, e) =>
      e >= 0 && zu[e] ? Infinity : km * (1 + 2 * Math.max(0, -l.seevorteil(f.staat, a), -l.seevorteil(f.staat, b))),
    ),
  );
  const weg = see.spur(feld, von);
  if (!weg.length) return null;
  let km = 0;
  for (let i = 1; i < weg.length; i++) km += see.km(weg[i - 1] as number, weg[i] as number);
  if (f.zone >= 0) weg.shift();
  return { weg, km };
}
/** Schickt eine Flotte los. Falsch, wenn es keinen Weg gibt. */
export function schicke(l: Lage, f: Flotte, auftrag: number, ziel: number): boolean {
  if (auftrag === IM_HAFEN) ziel = l.r.k.seezone[f.hafen] as number;
  if (f.auftrag === auftrag && f.ziel === (auftrag === IM_HAFEN ? -1 : ziel) && (f.weg.length || f.zone === ziel || auftrag === IM_HAFEN))
    return true;
  const liegt = auftrag === IM_HAFEN && f.zone < 0;
  const w = liegt ? { weg: [], km: 0 } : fahrt(l, f, ziel);
  if (!w) return false;
  // Wer gerade zwischen zwei Zonen ist, fährt erst dort an
  const neu = f.weg[0] !== w.weg[0];
  f.auftrag = auftrag;
  f.ziel = auftrag === IM_HAFEN ? -1 : ziel;
  f.weg = w.weg;
  if (neu && w.weg.length) f.rest = f.zone < 0 ? 6 : stunden(l, f.zone, w.weg[0] as number);
  if (!w.weg.length && auftrag === IM_HAFEN && f.zone >= 0) f.rest = 6;
  return true;
}
const stunden = (l: Lage, von: number, nach: number) => Math.max(1, Math.ceil(l.r.see.km(von, nach) / l.r.c.see.kmJeStunde));

/** Stündlich: Flotten fahren */
export function fahreFlotten(l: Lage) {
  const { see } = l.r;
  for (const f of l.z.flotten) {
    if (!f.weg.length) {
      if (f.auftrag === IM_HAFEN && f.zone >= 0 && --f.rest <= 0) f.zone = -1;
      continue;
    }
    if (--f.rest > 0) continue;
    const naechste = f.weg[0] as number;
    if (f.zone >= 0) {
      const e = see.enge(f.zone, naechste);
      if (e >= 0 && gesperrteEngen(l, f.staat, true)[e]) {
        const { auftrag, ziel } = f;
        f.weg = [];
        f.auftrag = -1;
        const w = schicke(l, f, auftrag, ziel);
        if (!w) {
          l.melde(f.staat, "see", `${f.name}: Die Durchfahrt ist gesperrt.`);
          if (!schicke(l, f, IM_HAFEN, -1)) Object.assign(f, { auftrag: IM_HAFEN, ziel: -1, weg: [], rest: 24 });
        }
        continue;
      }
    }
    f.zone = naechste;
    f.weg.shift();
    if (f.weg.length) f.rest = stunden(l, f.zone, f.weg[0] as number);
    else if (f.auftrag === IM_HAFEN) f.rest = 6;
  }
}

interface Partei {
  staat: number;
  flotten: Flotte[];
  /** Kampfkraft über Wasser, unter Wasser, an der Küste, aus der Luft */
  ueber: number;
  tauch: number;
  kueste: number;
  luft: number;
  maschinen: number;
  sperr: number;
  schutz: number;
  eifer: number;
  jagd: number;
}
/** Lage in allen umkämpften Zonen, ohne etwas zu verändern */
function parteien(l: Lage): Map<number, Partei[]> {
  const { z, r } = l;
  const c = r.c.see;
  const m = new Map<number, Map<number, Partei>>();
  const hole = (zone: number, staat: number) => {
    let x = m.get(zone);
    if (!x) m.set(zone, (x = new Map()));
    let p = x.get(staat);
    if (!p) {
      p = { staat, flotten: [], ueber: 0, tauch: 0, kueste: 0, luft: 0, maschinen: 0, sperr: 0, schutz: 0, eifer: 0, jagd: 0 };
      x.set(staat, p);
    }
    return p;
  };
  for (const f of z.flotten) {
    if (f.zone < 0 || !l.imKrieg[f.staat] || !zahlSchiffe(f.schiffe)) continue;
    const p = hole(f.zone, f.staat);
    p.flotten.push(f);
    const k = kraft(l, f);
    // Auf dem Weg wirkt eine Flotte wie im Geleit
    const auftrag = f.weg.length || f.auftrag === IM_HAFEN ? 2 : f.auftrag;
    if (istTauchflotte(f)) p.tauch += k;
    else p.ueber += k;
    // Ein Boot kann kein Handelsschiff anhalten und durchsuchen. Wer nicht auf alles schießt, hält damit wenig auf.
    const getaucht = istTauchflotte(f) && !l.staat(f.staat).kaper ? c.ubootSperre : 1;
    p.sperr += k * (c.sperrkraft[auftrag] as number) * getaucht;
    p.schutz += k * (c.schutzkraft[auftrag] as number) * (istTauchflotte(f) ? 0.2 : 1);
    p.eifer = Math.max(p.eifer, c.eifer[auftrag] as number);
    p.jagd +=
      f.schiffe.reduce((a, n, i) => a + n * (c.jagd[i] as number), 0) * guete(l, f.staat) * (auftrag === 4 ? 2.5 : auftrag === 2 ? 1.2 : 1);
  }
  for (const [zone, wer] of kuesten(l))
    for (const s of wer) {
      const k = kuestenkraft(l, s);
      if (k < 0.1) continue;
      const p = hole(zone, s);
      p.kueste = k;
      // Vor der eigenen Küste schützen die Batterien auch den eigenen Verkehr
      p.schutz += k;
      if (l.staat(s).kaper) p.sperr += k;
    }
  const strittig = [...m].filter(([, x]) => [...x.keys()].some((a) => [...x.keys()].some((b) => l.verfeindet(a, b))));
  const flieger = seeflieger(l);
  const teiler = new Map<number, number>();
  for (const [zone] of strittig) for (const s of flieger.get(zone)?.keys() ?? []) teiler.set(s, (teiler.get(s) ?? 0) + 1);
  for (const [zone, x] of strittig)
    for (const [s, n] of flieger.get(zone) ?? []) {
      if (![...x.keys()].some((b) => l.verfeindet(s, b))) continue;
      const p = hole(zone, s);
      p.maschinen = n / Math.min(3, teiler.get(s) ?? 1);
      p.luft = p.maschinen * c.fliegerKraft * guete(l, s);
      p.schutz += p.luft * 0.5;
      p.sperr += l.staat(s).kaper ? p.luft : 0;
    }
  return new Map([...m].sort((a, b) => a[0] - b[0]).map(([zone, x]) => [zone, [...x.values()].sort((a, b) => a.staat - b.staat)]));
}

/** Rechnet Vorteil, Sperre und Gefahr je Zone neu aus. `neu` = 1 übernimmt sie sofort, sonst nähern sie sich an. */
export function seelage(l: Lage, neu = l.r.c.see.traegheit, da = parteien(l)): Map<number, Partei[]> {
  const { z, r } = l;
  const c = r.c.see;
  const krieg = [...l.imKrieg.keys()].filter((s) => l.imKrieg[s]);
  const alt = z.see;
  const gefahr: Record<string, number> = {};
  z.see = {};
  for (const zone of new Set([...da.keys(), ...Object.keys(alt).map(Number), ...Object.keys(z.gefahr).map(Number)])) {
    const hier = da.get(zone) ?? [];
    const bedarf = r.see.bedarf[zone] as number;
    const zeilen: [number, number, number][] = [];
    let schlimmste = 0;
    for (const s of krieg) {
      let wir = 0;
      let sie = 0;
      let sperr = 0;
      let schutz = 0;
      for (const p of hier) {
        const k = p.ueber + p.kueste + p.luft + p.tauch * 0.3;
        if (l.freund[s * l.S + p.staat]) {
          wir += k;
          schutz += p.schutz;
        } else if (l.verfeindet(s, p.staat)) {
          sie += k;
          sperr += p.sperr;
        }
      }
      const v = wir + sie ? (wir - sie) / (wir + sie + bedarf * 0.3) : 0;
      const p = sperr ? c.sperreHoechstens * (1 - Math.exp((-1.5 * sperr) / bedarf)) * (sperr / (sperr + schutz)) : 0;
      schlimmste = Math.max(schlimmste, p);
      const vorher = alt[zone]?.find((x) => x[0] === s);
      const nv = Math.round((vorher?.[1] ?? 0) * (1 - neu) + v * 100 * neu);
      const np = Math.round((vorher?.[2] ?? 0) * (1 - neu) + p * 100 * neu);
      if (nv || np) zeilen.push([s, nv, np]);
    }
    if (zeilen.length) z.see[zone] = zeilen;
    // Handelsschiffe Unbeteiligter meiden Seegebiete, in denen geschossen wird
    const g = Math.max(kaper(l, hier), schlimmste * 0.2);
    const ng = Math.round((z.gefahr[zone] ?? 0) * (1 - neu * 0.5) + g * 100 * neu * 0.5);
    if (ng) gefahr[zone] = ng;
  }
  z.gefahr = gefahr;
  l.seeNeu();
  return da;
}
/** Beschuss von Handelsschiffen aller Flaggen: verbraucht Munition und liefert die Gefahr, 0 bis 1 */
function kaper(l: Lage, hier: readonly Partei[]): number {
  const { z } = l;
  const c = l.r.c.see;
  let g = 0;
  for (const p of hier) {
    const st = l.staat(p.staat);
    if (!st.kaper || (!p.kueste && !p.flotten.some((f) => f.auftrag === BLOCKADE && !f.weg.length))) continue;
    const gut = st.lager[SEERAKETE] >= st.lager[SEEDROHNE] ? SEERAKETE : SEEDROHNE;
    if (!st.lager[gut]) continue;
    const n = Math.min(st.lager[gut], ganz(z, c.kaperMunition));
    st.lager[gut] -= n;
    st.bilanz.verbraucht[gut] += n;
    let schutz = 0;
    for (const x of hier) if (l.verfeindet(p.staat, x.staat)) schutz += x.schutz;
    const wir = p.kueste + p.ueber + p.luft;
    g = Math.max(g, (c.kaperWirkung * wir) / (wir + schutz * 0.4));
  }
  return g;
}

/** Alle paar Stunden: Lage neu bewerten, dann finden sich Gegner und schießen */
export function seekrieg(l: Lage) {
  const { z, r } = l;
  const c = r.c.see;
  if (!l.imKrieg.includes(1)) {
    if (Object.keys(z.see).length || Object.keys(z.gefahr).length) {
      z.see = {};
      z.gefahr = {};
      l.seeNeu();
    }
    return;
  }
  const da = seelage(l);
  for (const [zone, hier] of da) {
    const bedarf = r.see.bedarf[zone] as number;
    for (const p of hier) {
      const feinde = hier.filter((x) => l.verfeindet(p.staat, x.staat));
      const ziele = feinde.flatMap((x) => x.flotten.filter((f) => !istTauchflotte(f)));
      const taucher = feinde.flatMap((x) => x.flotten.filter(istTauchflotte));
      const sicht = 1 - Math.exp((-1.5 * (p.ueber + p.kueste + p.luft)) / bedarf);
      if (ziele.length) {
        const ziel = waehle(l, ziele);
        let salve = 0;
        const los = (faktor: number) => zufall(z) < c.begegnung * sicht * faktor;
        if (p.kueste && los(1)) salve += c.kuestenSalve * Math.min(1, l.staat(p.staat).lager[SEERAKETE] / c.kuestenVorrat);
        if (p.maschinen && los(1)) salve += p.maschinen * c.fliegerSalve;
        if (p.ueber && los(p.eifer))
          for (const f of p.flotten) salve += f.schiffe.reduce((a, n, i) => a + n * (c.salve[i] as number), 0) * (0.5 + zufall(z));
        if (salve && ziel) raketen(l, p.staat, ziel, ganz(z, salve), zone);
        torpedos(l, p, ziele, feinde, zone, bedarf);
      }
      if (taucher.length) jage(l, p, taucher, zone, bedarf);
    }
  }
  drohnen(l, da);
  transporte(l);
  z.flotten = z.flotten.filter((f) => zahlSchiffe(f.schiffe) + zahlSchiffe(f.dock) > 0);
}
/** Große Verbände fallen eher auf */
function waehle(l: Lage, ziele: readonly Flotte[]): Flotte | undefined {
  const g = ziele.map((f) => f.schiffe.reduce((a, n, i) => a + n * (l.r.c.see.groesse[i] as number), 0));
  let los = zufall(l.z) * g.reduce((a, x) => a + x, 0);
  return ziele.find((_, i) => (los -= g[i] as number) <= 0 && (g[i] as number) > 0);
}
/** Seezielraketen gegen die Bordabwehr einer Flotte */
function raketen(l: Lage, s: number, f: Flotte, wunsch: number, zone: number) {
  const { z } = l;
  const c = l.r.c.see;
  const st = l.staat(s);
  const n = Math.min(wunsch, st.lager[SEERAKETE]);
  if (n < 1) return;
  st.lager[SEERAKETE] -= n;
  st.bilanz.verbraucht[SEERAKETE] += n;
  const kanaele = f.schiffe.reduce((a, x, i) => a + x * (c.kanaele[i] as number), 0);
  const beschossen = Math.min(n, Math.floor(kanaele), Math.floor(f.bord / c.bordJeZiel));
  if (beschossen > 0) {
    const m = Math.min(f.bord, Math.ceil(beschossen * c.bordJeZiel));
    f.bord -= m;
    l.staat(f.staat).bilanz.verbraucht[BORDRAKETE] += m;
  }
  const weg = ganz(z, Math.max(0, beschossen) * c.bordQuote * (0.6 + l.guete(f.staat) / 250));
  triff(l, f, ganz(z, Math.max(0, n - weg) * c.treffer), s, zone);
}
/** Verteilt Treffer auf die Schiffe einer Flotte. Wer nicht sinkt, muss in die Werft. */
export function triff(l: Lage, f: Flotte, treffer: number, taeter: number, zone: number, wo: "see" | "tiefe" | "hafen" = "see") {
  const { z } = l;
  const c = l.r.c.see;
  const imDock = wo === "hafen";
  const verloren = [0, 0, 0, 0, 0];
  let beschaedigt = 0;
  for (let t = 0; t < treffer; t++) {
    const da = (i: number) => (f.schiffe[i] as number) + (imDock ? (f.dock[i] as number) : 0);
    // Getauchte Boote trifft nur, wer sie jagt. Im Hafen liegen auch sie offen.
    const g = [0, 1, 2, 3, 4].map((i) => da(i) * (i === U ? (wo === "see" ? 0 : 1) : wo === "tiefe" ? 0 : (c.groesse[i] as number)));
    const summe = g.reduce((a, x) => a + x, 0);
    if (!summe) break;
    let los = zufall(z) * summe;
    let i = g.findIndex((x) => x > 0 && (los -= x) <= 0);
    if (i < 0) i = g.findIndex((x) => x > 0);
    const liegt = zufall(z) * da(i) < (f.schiffe[i] as number) ? f.schiffe : f.dock;
    if (zufall(z) < (c.sinkt[i] as number)) {
      liegt[i] = (liegt[i] as number) - 1;
      verloren[i] = (verloren[i] as number) + 1;
      verliere(l, f.staat, TRAEGER + i, 1);
      l.staat(taeter).versenkt[i] = (l.staat(taeter).versenkt[i] as number) + 1;
      z.versenkungen.push([zone, z.stunde, f.staat, i, taeter]);
    } else {
      beschaedigt++;
      if (liegt === f.schiffe) {
        f.schiffe[i] = (f.schiffe[i] as number) - 1;
        f.dock[i] = (f.dock[i] as number) + 1;
      }
    }
  }
  begrenzeBord(l, f);
  const n = zahlSchiffe(verloren);
  bucheVerlust(l, E_SEE, f, n);
  if (!n && !beschaedigt) return;
  const was = verloren.flatMap((x, i) => (x ? [x === 1 ? `ein ${SCHIFFE[i]}` : `${x} × ${SCHIFFE[i]}`] : [])).join(", ");
  const ort = seename(l, zone);
  const teile = [n ? `verloren: ${was}` : "", beschaedigt ? `beschädigt: ${beschaedigt}` : ""].filter(Boolean).join(", ");
  l.melde(f.staat, "see", `${f.name}, ${ort}: Angriff durch ${l.name(taeter)}, ${teile}.`, f.hafen);
  if (n) l.melde(taeter, "see", `${ort}: Schiffe von ${l.name(f.staat)} versenkt, ${was}.`, -1);
}
/** Was über die Startschächte hinausgeht, liegt wieder im Lager */
function begrenzeBord(l: Lage, f: Flotte) {
  const zuviel = f.bord - bordVoll(l, f);
  if (zuviel <= 0) return;
  // Auf versenkten Schiffen ist die Munition verloren, die der beschädigten kommt mit in den Hafen. Einfach gerechnet: alles weg.
  f.bord -= zuviel;
  verliere(l, f.staat, BORDRAKETE, zuviel);
}
/** U-Boote greifen an, solange die Überwachung lückenhaft ist */
function torpedos(l: Lage, p: Partei, ziele: readonly Flotte[], feinde: readonly Partei[], zone: number, bedarf: number) {
  const { z } = l;
  const c = l.r.c.see;
  const boote = p.flotten.reduce((a, f) => a + f.schiffe[U], 0);
  if (!boote) return;
  const wache = 1 - Math.exp((-2 * feinde.reduce((a, x) => a + x.jagd, 0)) / bedarf);
  const n = ganz(z, boote * c.torpedo * p.eifer * (1 - wache * 0.8) * guete(l, p.staat));
  const ziel = n ? waehle(l, ziele) : undefined;
  if (!ziel) return;
  for (const f of p.flotten) if (f.schiffe[U]) f.bekannt = z.stunde + c.ubootBekannt;
  triff(l, ziel, n, p.staat, zone);
}
function jage(l: Lage, p: Partei, taucher: readonly Flotte[], zone: number, bedarf: number) {
  const { z } = l;
  const c = l.r.c.see;
  const wache = 1 - Math.exp((-2 * p.jagd) / bedarf);
  if (wache < 0.02) return;
  for (const f of taucher) {
    if (zufall(z) < wache * 0.15) f.bekannt = Math.max(f.bekannt, z.stunde + c.ubootBekannt);
    const n = Math.min(f.schiffe[U], ganz(z, f.schiffe[U] * c.ubootVerlust * wache * (0.5 + guete(l, p.staat) / 2)));
    if (n) {
      f.bekannt = z.stunde + c.ubootBekannt;
      triff(l, f, n, p.staat, zone, "tiefe");
    }
  }
}
/** Seedrohnen fahren von der eigenen Küste in diese und die Nachbarzonen, auch in Häfen */
function drohnen(l: Lage, da: Map<number, Partei[]>) {
  const { z, r } = l;
  const c = r.c.see;
  const kueste = new Map<number, Set<number>>();
  for (const [zone, wer] of kuesten(l)) for (const s of wer) kueste.set(s, (kueste.get(s) ?? new Set()).add(zone));
  for (const [s, zonen] of kueste) {
    const st = l.staat(s);
    if (!st.lager[SEEDROHNE]) continue;
    const nah = new Set(zonen);
    for (const zone of zonen) for (const [m] of r.see.wege[zone] ?? []) if ((r.k.seezonen[m]?.gross ?? 1e9) < 600) nah.add(m);
    for (const zone of nah) {
      const see = (da.get(zone) ?? []).filter((x) => l.verfeindet(s, x.staat)).flatMap((x) => x.flotten.filter((f) => !istTauchflotte(f)));
      const hafen = z.flotten.filter((f) => f.zone < 0 && l.verfeindet(s, f.staat) && r.k.seezone[f.hafen] === zone);
      const ziel = see.length ? waehle(l, see) : hafen[Math.floor(streu(s, zone, z.stunde) * hafen.length)];
      if (!ziel) continue;
      const n = Math.min(st.lager[SEEDROHNE], ganz(z, c.drohnenJeRunde * Math.min(1, st.lager[SEEDROHNE] / 60)));
      if (!n) continue;
      st.lager[SEEDROHNE] -= n;
      st.bilanz.verbraucht[SEEDROHNE] += n;
      triff(l, ziel, ganz(z, n * c.drohnenTreffer * (see.length ? 1 : c.drohnenHafen)), s, zone, see.length ? "see" : "hafen");
    }
  }
}
/** Truppentransporte in feindlich beherrschter See */
function transporte(l: Lage) {
  const { z, r } = l;
  const c = r.c.see;
  z.brigaden.forEach((b, nr) => {
    if (b.lage !== AUF_SEE || !b.weg.length || l.tot.has(b)) return;
    const zone = b.weg[0] as number;
    const p = l.sperre(b.staat, zone);
    if (!p || zufall(z) >= p * c.transportVerlust) return;
    const teil = zufall(z) * 2 * c.transportSchaden;
    if (teil > 0.75) {
      l.melde(b.staat, "see", `${seename(l, zone)}: Transporter versenkt, eine Brigade ist verloren.`);
      l.vernichte(nr);
      return;
    }
    const st = l.staat(b.staat);
    const m = Math.round(b.menschen * teil);
    b.menschen -= m;
    st.gefallen += m;
    for (let i = 0; i < 5; i++) {
      const x = Math.min(b.mat[i] as number, Math.round((b.mat[i] as number) * teil));
      b.mat[i] = (b.mat[i] as number) - x;
      verliere(l, b.staat, i, x);
    }
    b.orga = r4(b.orga * (1 - teil * 0.5));
    l.melde(b.staat, "see", `${seename(l, zone)}: Transporter getroffen, ${m} Soldaten sind gefallen.`);
  });
}

/** Einmal am Tag: Werft, Munition, neue Schiffe, verlorene Häfen */
export function pflegeFlotten(l: Lage, s: number) {
  const { z, r } = l;
  const c = r.c.see;
  const st = l.staat(s);
  const eigene = z.flotten.filter((f) => f.staat === s);
  for (const f of eigene) {
    if (l.darf(s, f.hafen) !== OFFEN && !weicheAus(l, f)) continue;
    for (let i = 0; i < KLASSEN; i++) {
      if (!f.dock[i]) continue;
      const n = Math.min(f.dock[i] as number, ganz(z, (f.dock[i] as number) / (c.reparaturTage[i] as number)));
      f.dock[i] = (f.dock[i] as number) - n;
      f.schiffe[i] = (f.schiffe[i] as number) + n;
    }
    const voll = bordVoll(l, f);
    if (f.bord < voll) {
      const n = Math.min(st.lager[BORDRAKETE], Math.ceil(Math.min(voll - f.bord, voll * (f.zone < 0 ? c.nachladenHafen : c.nachladenSee))));
      f.bord += n;
      st.lager[BORDRAKETE] -= n;
    }
  }
  stelleInDienst(l, s, eigene);
  z.flotten = z.flotten.filter((f) => zahlSchiffe(f.schiffe) + zahlSchiffe(f.dock) > 0);
}
/** Der Heimathafen ist verloren: Was in der Werft lag, ist weg, der Rest sucht den nächsten eigenen Hafen. */
function weicheAus(l: Lage, f: Flotte): boolean {
  const { k, see } = l.r;
  for (let i = 0; i < KLASSEN; i++) {
    verliere(l, f.staat, TRAEGER + i, f.dock[i] as number);
    f.dock[i] = 0;
  }
  const von = f.zone >= 0 ? f.zone : (k.seezone[f.hafen] as number);
  const zu = gesperrteEngen(l, f.staat, true);
  const feld = see.feld([[von, 0]], (km, _a, _b, e) => (e >= 0 && zu[e] ? Infinity : km));
  let best = -1;
  let min = Infinity;
  for (const h of flottenhaefen(l, f.staat)) {
    const x = feld.kosten[k.seezone[h] as number] as number;
    if (x < min) {
      min = x;
      best = h;
    }
  }
  if (best < 0) {
    l.melde(f.staat, "see", `${f.name}: Der letzte Hafen ist verloren, die Schiffe sind versenkt oder festgesetzt.`);
    streicheFlotte(l, f);
    return false;
  }
  if (f.zone < 0) f.zone = von;
  f.hafen = best;
  f.weg = [];
  f.auftrag = -1;
  schicke(l, f, IM_HAFEN, -1);
  l.melde(f.staat, "see", `${f.name} verlegt nach ${l.r.netz.ortsname(best)}.`, best);
  return true;
}
/** Alle Schiffe einer Flotte gehen verloren */
export function streicheFlotte(l: Lage, f: Flotte) {
  for (let i = 0; i < KLASSEN; i++) {
    verliere(l, f.staat, TRAEGER + i, (f.schiffe[i] as number) + (f.dock[i] as number));
    f.schiffe[i] = 0;
    f.dock[i] = 0;
  }
  verliere(l, f.staat, BORDRAKETE, f.bord);
  f.bord = 0;
}
/** Neue Schiffe aus den Werften kommen zur kleinsten passenden Flotte im Hafen */
function stelleInDienst(l: Lage, s: number, eigene: Flotte[]) {
  const st = l.staat(s);
  for (let gut = TRAEGER; gut <= LANDER; gut++) {
    const n = st.lager[gut] as number;
    if (!n) continue;
    const i = gut - TRAEGER;
    const passt = eigene
      .filter((f) => istTauchflotte(f) === (i === U) && zahlSchiffe(f.schiffe) + zahlSchiffe(f.dock) > 0)
      .sort((a, b) => zahlSchiffe(a.schiffe) + zahlSchiffe(a.dock) - zahlSchiffe(b.schiffe) - zahlSchiffe(b.dock) || a.id - b.id)[0];
    if (passt) passt.schiffe[i] = (passt.schiffe[i] as number) + n;
    else {
      const hafen = flottenhaefen(l, s).sort((a, b) => (l.r.k.bev[b] as number) - (l.r.k.bev[a] as number) || a - b)[0];
      if (hafen === undefined) continue;
      const x: Schiffe = [0, 0, 0, 0, 0];
      x[i] = n;
      eigene.push(neueFlotte(l, s, hafen, x));
    }
    st.lager[gut] = 0;
  }
}
/** Schläge auf einen Hafen treffen, was dort liegt */
export function triffHafen(l: Lage, hafen: number, punkte: number, taeter: number) {
  const { z, r } = l;
  let rest = ganz(z, punkte / r.c.see.punkteJeSchiff);
  for (const f of z.flotten) {
    if (rest <= 0) break;
    if (f.hafen !== hafen || !l.verfeindet(taeter, f.staat)) continue;
    // Ist die Flotte ausgelaufen, liegen nur die Schiffe in der Werft hier
    const da = zahlSchiffe(f.dock) + (f.zone < 0 ? zahlSchiffe(f.schiffe) : 0);
    const n = Math.min(rest, Math.ceil(da * 0.3));
    if (!n) continue;
    if (f.zone < 0) triff(l, f, n, taeter, r.k.seezone[hafen] as number, "hafen");
    else {
      const aus = f.schiffe;
      f.schiffe = [0, 0, 0, 0, 0];
      const { bord } = f;
      f.bord = 0;
      triff(l, f, n, taeter, r.k.seezone[hafen] as number, "hafen");
      f.schiffe = aus;
      f.bord = bord;
    }
    rest -= n;
  }
  z.flotten = z.flotten.filter((f) => zahlSchiffe(f.schiffe) + zahlSchiffe(f.dock) > 0);
}
