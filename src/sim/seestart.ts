/** Die Flotte beim Start einer Partie und beim Übernehmen älterer Spielstände. */
import { grenze } from "./basis.ts";
import { Lage, type Rahmen } from "./lage.ts";
import {
  BORDRAKETE,
  type Flotte,
  IM_HAFEN,
  N_GUT,
  type Schiffe,
  SEEDROHNE,
  SEERAKETE,
  type StaatLage,
  TRAEGER,
  type Vorrat,
  type Zustand,
} from "./zustand.ts";

export const KLASSEN = 5;
export const seeVorgaben = () => ({
  seestab: true,
  sperren: true,
  kaper: false,
  handel: 1,
  einfuhr: 1,
  versenkt: [0, 0, 0, 0, 0] as Schiffe,
});
export const leeresMeer = (r: Rahmen) => ({
  flotten: [] as Flotte[],
  see: {} as Zustand["see"],
  gefahr: {} as Zustand["gefahr"],
  durchfahrt: r.k.engen.map(() => 100),
  zaehlung: [r.k.engen.map(() => 0), r.k.engen.map(() => 0)] as [number[], number[]],
  koepfe: [] as [number, number][],
  versenkungen: [] as Zustand["versenkungen"],
});

/** Eigene Häfen mit Zugang zum offenen Meer. Wer keinen hat, nimmt, was da ist. */
export function flottenhaefen(l: Lage, s: number): number[] {
  const { see, k } = l.r;
  const da = see.haefen.filter((h) => l.z.besitz[h] === s);
  const offen = da.filter((h) => (see.wege[k.seezone[h] as number] ?? []).length);
  return offen.length ? offen : da;
}
/** Stützpunkte: der größte Hafen, danach große Häfen, die weit von den anderen liegen */
function stuetzpunkte(l: Lage, s: number, zahl: number): number[] {
  const { k, netz } = l.r;
  // Nur die großen Häfen taugen als Stützpunkt
  const haefen = flottenhaefen(l, s)
    .sort((a, b) => (k.bev[b] as number) - (k.bev[a] as number) || a - b)
    .slice(0, 12);
  const groesse = (h: number) => (1 + (k.bev[h] as number)) ** 0.25;
  const gewaehlt: number[] = [];
  while (gewaehlt.length < Math.min(zahl, haefen.length)) {
    let best = -1;
    let wert = -1;
    for (const h of haefen) {
      if (gewaehlt.includes(h)) continue;
      const w = groesse(h) * gewaehlt.reduce((m, g) => Math.min(m, netz.km(g, h)), 4000);
      if (w > wert) {
        wert = w;
        best = h;
      }
    }
    gewaehlt.push(best);
  }
  return gewaehlt;
}
export const zahlSchiffe = (x: readonly number[]) => x.reduce((a, b) => a + b, 0);

export function neueFlotte(l: Lage, staat: number, hafen: number, schiffe: Schiffe): Flotte {
  const { z } = l;
  const tauchen = schiffe[3] > 0 && schiffe[3] === zahlSchiffe(schiffe);
  const grund = `${tauchen ? "U-Boote" : "Flotte"} ${l.r.netz.hafenname(hafen)}`;
  let name = grund;
  for (let i = 2; z.flotten.some((f) => f.staat === staat && f.name === name); i++) name = `${grund} ${i}`;
  const f: Flotte = {
    id: ++z.zaehler,
    staat,
    name,
    hafen,
    zone: -1,
    auftrag: IM_HAFEN,
    ziel: -1,
    weg: [],
    rest: 0,
    schiffe,
    dock: [0, 0, 0, 0, 0],
    bord: 0,
    hand: 0,
    bekannt: -1,
  };
  z.flotten.push(f);
  return f;
}
/** Volle Startschächte der einsatzbereiten Schiffe */
export const bordVoll = (l: Lage, f: Flotte) => f.schiffe.reduce((a, x, i) => a + x * (l.r.c.see.bord[i] as number), 0);

/** Stellt auf, was die Daten für diesen Staat nennen */
export function stelleFlotteAuf(l: Lage, s: number) {
  const { r } = l;
  const c = r.c.see;
  const st = l.staat(s);
  const heer = r.heere[r.k.staaten[s]?.id ?? ""];
  if (!heer) return;
  const klassen = heer.see.slice(0, KLASSEN);
  st.lager[SEEDROHNE] = heer.see[5];
  st.lager[SEERAKETE] = heer.see[6];
  if (!flottenhaefen(l, s).length) {
    klassen.forEach((x, i) => void (st.lager[TRAEGER + i] = x));
    return;
  }
  const ueber = zahlSchiffe(klassen) - (klassen[3] as number);
  const tauch = klassen[3] as number;
  const n = ueber ? grenze(Math.max(Math.ceil(ueber / c.schiffeJeFlotte), Math.min(3, Math.floor(ueber / 5))), 1, c.flottenJeStaat) : 0;
  const u = tauch ? grenze(Math.ceil(tauch / 8), 1, Math.ceil(c.flottenJeStaat / 2)) : 0;
  const orte = stuetzpunkte(l, s, Math.max(n, u));
  const verteile = (zahl: number, gemeint: (i: number) => boolean) => {
    for (let j = 0; j < zahl; j++) {
      // Reste einzelner Klassen landen nicht alle bei derselben Flotte
      const x = klassen.map((y, i) => {
        if (!gemeint(i)) return 0;
        const p = (j + i) % zahl;
        return Math.floor((y * (p + 1)) / zahl) - Math.floor((y * p) / zahl);
      }) as Schiffe;
      if (!zahlSchiffe(x)) continue;
      const f = neueFlotte(l, s, orte[j % orte.length] as number, x);
      x.forEach((y, i) => {
        // Bei einzelnen Schiffen entscheidet die Nummer der Flotte, damit nicht alle zugleich fehlen
        const dock = Math.floor(y * (c.dockStart[i] as number) + ((j * 0.37 + i * 0.21) % 1));
        f.dock[i] = Math.min(y, dock);
        f.schiffe[i] = y - (f.dock[i] as number);
      });
      f.bord = bordVoll(l, f);
    }
  };
  verteile(n, (i) => i !== 3);
  verteile(u, (i) => i === 3);
  let schaechte = 0;
  for (const f of l.z.flotten) if (f.staat === s) schaechte += f.bord;
  st.lager[BORDRAKETE] = Math.round(schaechte * 0.8);
}

/** Spielstände von vor dem Seekrieg: Jeder Staat bekommt die Flotte, die er zum Start hätte */
export function hebeSee(r: Rahmen, z: Zustand) {
  z.version = 6;
  Object.assign(z, leeresMeer(r));
  const start = r.c.ruestung.startLinien;
  z.staaten.forEach((st: StaatLage) => {
    const alt = st.linien.length;
    if (alt < N_GUT) {
      const summe = st.linien.reduce((a, x) => a + x, 0) || 1;
      const davon = start.slice(0, alt).reduce((a, x) => a + x, 0) || 1;
      st.linien = [...st.linien, ...start.slice(alt).map((x) => Math.round((x * summe) / davon))] as Vorrat;
    }
    const fuelle = (x: readonly number[], mit: number) => [...x, ...new Array(N_GUT - x.length).fill(mit)] as Vorrat;
    st.anlauf = fuelle(st.anlauf, 1);
    st.rest = fuelle(st.rest, 0);
    st.lager = fuelle(st.lager, 0);
    for (const f of ["anfang", "produziert", "verbraucht", "verloren"] as const) st.bilanz[f] = fuelle(st.bilanz[f], 0);
    Object.assign(st, seeVorgaben());
  });
  const l = new Lage(r, z);
  z.staaten.forEach((st, s) => {
    if (st.kapituliert) return;
    stelleFlotteAuf(l, s);
    for (let i = TRAEGER; i < N_GUT; i++) st.bilanz.anfang[i] = st.lager[i] as number;
    for (const f of z.flotten) {
      if (f.staat !== s) continue;
      for (let i = 0; i < KLASSEN; i++)
        st.bilanz.anfang[TRAEGER + i] = (st.bilanz.anfang[TRAEGER + i] as number) + (f.schiffe[i] as number) + (f.dock[i] as number);
      st.bilanz.anfang[BORDRAKETE] += f.bord;
    }
  });
}
