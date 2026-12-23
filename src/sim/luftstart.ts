/** Luftwaffe, Luftabwehr und Fernwaffen beim Start einer Partie und beim Übernehmen älterer Spielstände. */
import { Lage, type Rahmen } from "./lage.ts";
import {
  AB_NAH,
  type Bataillone,
  BEREIT,
  DROHNE,
  DROHNENBAT,
  FRONTDROHNE,
  JET,
  MITTEL,
  N_GUT,
  NAH,
  STOERBAT,
  type StaatLage,
  type Stellung,
  type Vorrat,
  WEIT,
  type Zustand,
} from "./zustand.ts";

export const luftVorgaben = () => ({
  luftstab: true,
  fernstab: true,
  feuer: 1,
  abwehr: [0, 0, 0, 0, 0, 0],
  fern: [0, 0, 0, 0, 0, 0],
  ursache: [0, 0, 0, 0] as [number, number, number, number],
});

/** Armeen mit vielen Frontdrohnen haben dafür eigene Bataillone, dazu Störtrupps */
export function mitDrohnen(r: Rahmen, s: number, bat: readonly number[]): Bataillone {
  const heer = r.heere[r.k.staaten[s]?.id ?? ""];
  const x = [0, 1, 2, 3, 4, 5, 6].map((i) => bat[i] ?? 0) as Bataillone;
  if (!heer) return x;
  const zahl = heer.brigaden[0] + heer.brigaden[1] + heer.brigaden[2];
  if (zahl && heer.luft[8] / zahl >= r.c.luft.frontdrohnenAb) {
    x[DROHNENBAT] = 1;
    x[STOERBAT] = 1;
  }
  return x;
}

/** Eigene Flugplätze. Wer keinen hat, fliegt von seinen Städten. */
export function flugplaetze(l: Lage, s: number): number[] {
  const { k, netz } = l.r;
  const da = l.r.flugplaetze.filter((i) => l.z.besitz[i] === s);
  if (da.length) return da;
  const orte = netz.depots.filter((d) => l.z.besitz[d] === s);
  const haupt = k.staaten[s]?.haupt ?? -1;
  return orte.length ? orte : haupt >= 0 && l.z.besitz[haupt] === s ? [haupt] : [];
}
/** Abstand zum nächsten Feindesland in Kilometern, höchstens 3000 */
export function kmZurFront(l: Lage, s: number, i: number): number {
  if (!l.imKrieg[s]) return 3000;
  let best = -1;
  let min = Infinity;
  for (const f of l.front(s, -1)) {
    const d = l.r.netz.nah(f, i);
    if (d < min) {
      min = d;
      best = f;
    }
  }
  return best < 0 ? 3000 : Math.min(3000, l.r.netz.km(best, i));
}
/** Wie sehr ein Ort Schutz braucht: Hauptstadt, große Städte, Flugplätze, bei Krieg die Nähe zur Front */
export function schutzwert(l: Lage, s: number, i: number): number {
  const { k } = l.r;
  const stadt = Math.sqrt((k.bev[i] as number) / 1e5);
  const haupt = k.staaten[s]?.haupt === i ? 12 : 0;
  const platz = l.r.istFlugplatz[i] ? 1.5 : 0;
  const nah = l.imKrieg[s] ? 1 + 1.5 * Math.exp(-kmZurFront(l, s, i) / 250) : 1;
  return (1 + stadt + haupt + platz) * nah;
}
/** Bester Ort für eine weitere Stellung: viel wert und noch wenig geschützt */
export function luecke(l: Lage, s: number, art: number, eigene: readonly Stellung[]): number {
  const { netz, c } = l.r;
  const weit = c.fern.reichweiteAbwehr[art === MITTEL ? 0 : 1] as number;
  let best = -1;
  let wert = -1;
  for (const i of new Set([...netz.depots.filter((d) => l.z.besitz[d] === s), ...flugplaetze(l, s)])) {
    if (l.frontmaske()[i]) continue;
    let da = 0;
    for (const x of eigene) if (x.art === art && netz.km(x.ort, i) < weit * 0.8) da += x.zahl;
    const w = schutzwert(l, s, i) / (1 + da);
    if (w > wert) {
      wert = w;
      best = i;
    }
  }
  return best;
}

/** Stellt auf, was die Daten für diesen Staat nennen, und trägt es in Lager und Bilanz ein */
export function stelleLuftAuf(l: Lage, s: number) {
  const { z, r } = l;
  const { c } = r;
  const st = l.staat(s);
  const heer = r.heere[r.k.staaten[s]?.id ?? ""];
  if (!heer) return;
  const [jets, hubschrauber, nah, mittel, weit, drohnen, marsch, ballistisch, front] = heer.luft;
  st.lager[NAH] = nah;
  const bestand = [nah, mittel, weit];
  for (let i = 0; i < 3; i++) st.lager[AB_NAH + i] = Math.round((bestand[i] as number) * (c.luft.startAbfang[i] as number));
  st.lager[DROHNE] = drohnen;
  st.lager[DROHNE + 1] = marsch;
  st.lager[DROHNE + 2] = ballistisch;
  st.lager[FRONTDROHNE] = front;
  const plaetze = flugplaetze(l, s).sort((a, b) => wertPlatz(l, s, b) - wertPlatz(l, s, a) || a - b);
  [jets, hubschrauber].forEach((zahl, i) => {
    if (!plaetze.length) {
      st.lager[JET + i] = zahl;
      return;
    }
    // Kleine Luftwaffen teilen sich feiner auf, sonst hätten sie nur ein Geschwader zu führen
    const voll = c.luft.geschwaderGroesse[i] as number;
    const n = zahl ? Math.max(Math.ceil(zahl / voll), Math.min(3, Math.floor(zahl / 8)), 1) : 0;
    for (let j = 0; j < n; j++) {
      const x = Math.floor((zahl * (j + 1)) / n) - Math.floor((zahl * j) / n);
      neuesGeschwader(z, s, JET + i, plaetze[j % Math.min(plaetze.length, Math.max(3, n))] as number, x);
    }
  });
  const eigene: Stellung[] = [];
  for (const [art, zahl] of [
    [WEIT, weit],
    [MITTEL, mittel],
  ] as const)
    for (let rest = zahl; rest > 0; ) {
      const ort = luecke(l, s, art, eigene);
      if (ort < 0) {
        st.lager[art] = rest;
        break;
      }
      const x = Math.min(rest, Math.max(1, Math.min(c.luft.batterienJeStellung, Math.ceil(zahl / 12))));
      const neu: Stellung = { id: ++z.zaehler, staat: s, art, ort, zahl: x, hand: 0, bis: 0 };
      eigene.push(neu);
      z.stellungen.push(neu);
      rest -= x;
    }
}
/** Große Städte zuerst, aber nicht in Reichweite der Artillerie */
function wertPlatz(l: Lage, s: number, i: number): number {
  const km = kmZurFront(l, s, i);
  return Math.sqrt(l.r.k.bev[i] as number) * (km < 120 ? 0.01 : km < 250 ? 0.4 : 1) * (km < 700 ? 1.5 : 1);
}
export function neuesGeschwader(z: Zustand, staat: number, art: number, ort: number, zahl: number) {
  const nummer = z.geschwader.reduce((n, g) => (g.staat === staat && g.art === art ? n + 1 : n), 1);
  const g = {
    id: ++z.zaehler,
    staat,
    name: art === JET ? `${nummer}. Geschwader` : `${nummer}. Hubschrauberregiment`,
    art,
    ort,
    zahl,
    kaputt: 0,
    auftrag: BEREIT,
    zone: -1,
    ziel: -1,
    hand: 0,
    bis: 0,
  };
  z.geschwader.push(g);
  return g;
}

/** Spielstände von vor dem Luftkrieg: Jeder Staat bekommt, was er zum Start hätte, die Vorlagen ihre neuen Bataillone */
export function hebeLuft(r: Rahmen, z: Zustand) {
  z.version = 5;
  Object.assign(z, { geschwader: [], stellungen: [], schlaege: [], schaeden: {}, einschlaege: [], himmel: {} });
  z.armeen = z.armeen.map((a) => ({ ...a, luft: false, schlag: false }));
  const mehr = (x: readonly number[], rest: readonly number[]) => [...x, ...rest.slice(x.length)] as Vorrat;
  const null17 = new Array(N_GUT).fill(0);
  z.staaten.forEach((st: StaatLage, s) => {
    const summe = st.linien.reduce((a, x) => a + x, 0) || 1;
    // Die alten Linien behalten ihren Anteil am Heer, der Rest geht in die neuen
    const alt = r.c.ruestung.startLinien.slice(0, 5).reduce((a, x) => a + x, 0);
    st.linien = mehr(
      st.linien.map((x) => Math.round((x / summe) * alt)),
      r.c.ruestung.startLinien,
    );
    st.anlauf = mehr(st.anlauf, new Array(N_GUT).fill(1));
    st.rest = mehr(st.rest, null17);
    st.lager = mehr(st.lager, null17);
    for (const f of ["anfang", "produziert", "verbraucht", "verloren"] as const) st.bilanz[f] = mehr(st.bilanz[f], null17);
    for (const v of st.vorlagen) v.bat = mitDrohnen(r, s, v.bat);
    Object.assign(st, luftVorgaben());
  });
  const l = new Lage(r, z);
  z.staaten.forEach((st, s) => {
    if (st.kapituliert) return;
    stelleLuftAuf(l, s);
    for (let i = JET; i < N_GUT; i++) st.bilanz.anfang[i] = st.lager[i] as number;
    for (const g of z.geschwader) if (g.staat === s) st.bilanz.anfang[g.art] = (st.bilanz.anfang[g.art] as number) + g.zahl;
    for (const x of z.stellungen) if (x.staat === s) st.bilanz.anfang[x.art] = (st.bilanz.anfang[x.art] as number) + x.zahl;
  });
}
