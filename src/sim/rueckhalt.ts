/** Rückhalt im Land: Wie lange traegt eine Bevölkerung den Krieg mit? */
import { BLOECKE } from "../shared/politik.ts";
import { grenze, r4 } from "./basis.ts";
import { strommangel } from "./industrie.ts";
import { type Lage, type Rahmen, START_VERWALTUNG } from "./lage.ts";
import type { Zustand } from "./zustand.ts";

export const REKRUTEN = 0;
export const RUESTUNG = 1;
/** So viel bleibt von Rekruten oder Rüstung, 1 = alles. Die Kampfkraft steht als `moral` in der Lage. */
export function traegt(l: Lage, s: number, was: number): number {
  const c = l.r.c.rueckhalt;
  return 1 - (c.wirkung[was] as number) * (1 - Math.min(1, l.staat(s).rueckhalt / c.voll));
}
export interface Gruende {
  dauer: number;
  verluste: number;
  mangel: number;
  land: number;
  erholung: number;
}
/** Was den Rückhalt heute verändert, in Punkten */
export function gruende(l: Lage, s: number): Gruende {
  const c = l.r.c.rueckhalt;
  const st = l.staat(s);
  const krieg = l.imKrieg[s] === 1;
  const angegriffen = krieg && !l.z.kriege.some((w) => w.a.includes(s));
  const f = angegriffen ? c.verteidiger : 1;
  const bev = Math.max(0.1, (l.r.k.staaten[s]?.bev ?? 0) / 1e6);
  const land = jetzt(l, s) - st.zuletzt[1];
  const fehlt = st.mangel[0] + st.mangel[1] + st.mangel[2] + strommangel(l, s);
  return {
    dauer: krieg ? -c.muedigkeit * f : 0,
    verluste: -(((st.gefallen - st.zuletzt[0]) * c.verluste) / bev) * f,
    mangel: krieg ? -c.mangel * fehlt * f : 0,
    land: land < 0 ? land * 100 * c.landVerlust : land * 100 * c.landGewinn,
    erholung: krieg ? 0 : grenze(c.grund - st.rueckhalt, -c.erholung, c.erholung),
  };
}
const jetzt = (l: Lage, s: number) => {
  const start = l.r.startWert[s] as number;
  return start > 0 ? r4((l.zaehlung().wert[s] as number) / start) : 1;
};
/** Einmal am Spieltag je Staat */
export function rueckhaltstag(l: Lage, s: number) {
  const st = l.staat(s);
  if (st.kapituliert) return;
  const g = gruende(l, s);
  const vorher = st.rueckhalt;
  st.rueckhalt = r4(grenze(vorher + g.dauer + g.verluste + g.mangel + g.land + g.erholung, 0, 100));
  st.zuletzt = [st.gefallen, jetzt(l, s)];
  const { voll } = l.r.c.rueckhalt;
  if (vorher >= voll && st.rueckhalt < voll)
    l.melde(s, "krieg", "Der Rückhalt im Land schwindet: Es melden sich weniger Rekruten, die Rüstung stockt.");
}
export const rueckhaltVorgaben = (r: Rahmen, krieg: boolean) => ({
  rueckhalt: krieg ? r.c.rueckhalt.startKrieg : r.c.rueckhalt.grund,
  zuletzt: [0, 1] as [number, number],
  verwaltung: START_VERWALTUNG,
});
export const leerePolitik = (r: Rahmen): Pick<Zustand, "widerstand" | "buende" | "antraege" | "reparationen" | "neutral" | "frieden"> => ({
  widerstand: startWiderstand(r),
  buende: [],
  antraege: [],
  reparationen: [],
  neutral: [],
  frieden: [],
});
function startWiderstand(r: Rahmen): Record<string, number> {
  const w: Record<string, number> = {};
  for (let i = 0; i < r.k.n; i++) if (r.recht[i] !== r.k.kontrolle[i]) w[r.k.region[i] as number] = r.c.besatzung.start;
  return w;
}
/** Vor Version 8 bestanden Allianzen nur aus Paaren. Wer noch mit allen anderen verbunden ist, wird Mitglied. */
export function hebePolitik(r: Rahmen, z: Zustand) {
  Object.assign(z, leerePolitik(r));
  const krieg = new Set(z.kriege.flatMap((w) => [...w.a, ...w.b]));
  z.staaten.forEach((st, s) => {
    Object.assign(st, rueckhaltVorgaben(r, krieg.has(s)), { zuletzt: [st.gefallen, 1] });
  });
  const paar = (a: number, b: number) => z.pakte.some((p) => !p[2] && ((p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)));
  for (const b of BLOECKE) {
    let m = b.staaten.map((id) => r.nr.get(id)).filter((x) => x !== undefined);
    m = m.filter((x) => !(z.staaten[x]?.kapituliert ?? true));
    // Der mit den meisten fehlenden Paaren fällt heraus, bis alle miteinander verbunden sind
    for (;;) {
      const fehlt = m.map((x) => m.filter((y) => y !== x && !paar(x, y)).length);
      const max = Math.max(0, ...fehlt);
      if (!max) break;
      m.splice(fehlt.indexOf(max), 1);
    }
    if (m.length < 2) continue;
    z.buende.push({ id: ++z.zaehler, name: b.name, mitglieder: [...m].sort((x, y) => x - y), austritt: [] });
    z.pakte = z.pakte.filter((p) => !(m.includes(p[0]) && m.includes(p[1])));
  }
}
