/** Aussicht eines Angriffs aus Sicht eines Staats. Rechnet wie die Oberfläche und kennt nicht mehr als sie. */
import { type Angreifer, type Aussicht, aussicht } from "../shared/aussicht.ts";
import { FEIND, type Lage } from "./lage.ts";
import { type Armee, AUF_SEE } from "./zustand.ts";

export const gemeldet = (l: Lage, s: number): Map<number, number> => {
  const m = new Map<number, number>();
  for (const [i, x] of Object.entries(l.staat(s).sichtungen)) if (l.verfeindet(s, x[1])) m.set(Number(i), x[3]);
  return m;
};
/** Wie gut ein Heer ausgebildet ist, wissen Fremde nur grob */
export const gueteBekannt = (l: Lage, ich: number, s: number): number => (s === ich ? l.guete(s) : Math.round(l.guete(s) / 20) * 20);
const truppe = (l: Lage, a: Armee): Angreifer[] =>
  (l.jeArmee.get(a.id) ?? [])
    .filter((b) => b.menschen > 0 && b.lage !== AUF_SEE && !l.tot.has(b))
    .map((b) => ({ ort: b.ort, menschen: b.menschen, vorrat: b.vorrat, orga: b.orga, fahrzeuge: b.mat[1], panzer: b.mat[2] }));

/** `mehr` rechnet die Armee um so viel größer, etwa nach einer Bündelung. Leer, wenn kein Landweg hinführt. */
export function aussichtFuer(l: Lage, a: Armee, ziel: number, feind: ReadonlyMap<number, number>, mehr = 1): Aussicht | undefined {
  const { c, k, netz } = l.r;
  const br = truppe(l, a);
  if (!br.length) return undefined;
  const km = (x: number, y: number) => netz.km(x, y);
  const f = l.front(a.staat, a.gegner).filter((i) => km(i, a.anker) < c.armee.kmVonFrontAnker);
  if (!f.length) return undefined;
  netz.feld([ziel], l.gebiet(a.staat, "angriff"), { bis: (i) => f.includes(i), hoechstens: 4000 });
  let von = -1;
  for (const i of f) if (netz.dauer(i) >= 0 && (von < 0 || netz.dauer(i) < netz.dauer(von))) von = i;
  if (von < 0) return undefined;
  return aussicht(c, k, {
    weg: [von, ...netz.zurueck(von)],
    truppe: br.map((b) => ({ ...b, menschen: b.menschen * mehr })),
    feind,
    feindlich: (i) => l.darf(a.staat, i) === FEIND,
    plan: 1,
    haltung: 1,
    art: 0,
    guete: gueteBekannt(l, a.staat, a.staat),
    gueteFeind: gueteBekannt(l, a.staat, l.z.besitz[ziel] as number),
    km,
  });
}
