/** Aussicht eines Angriffs aus Sicht eines Staats. Rechnet wie die Oberfläche und kennt nicht mehr als sie. */
import { type Angreifer, type Aussicht, aussicht } from "../shared/aussicht.ts";
import { umgeht, wegpunkte } from "../shared/umgang.ts";
import { ohneZellen } from "./netz.ts";
import { meidet } from "./operation.ts";
import { FEIND, type Lage } from "./lage.ts";
import { type Armee, AUF_SEE, BREIT } from "./zustand.ts";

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

interface Annahme {
  plan: number;
  haltung: number;
  art: number;
  linie?: readonly number[];
  umgeht?: boolean;
  /** Nur Brigaden in so vielen Kilometern um den Standort zählen */
  nahKm?: number;
}
/** Einzelnes Ziel, fertig vorbereitet. Leer, wenn kein Landweg hinführt. */
export const aussichtFuer = (l: Lage, a: Armee, ziel: number, feind: ReadonlyMap<number, number>) =>
  aussichtAuf(l, a, [ziel], feind, { plan: 1, haltung: 1, art: 0 });
/** Der Plan, wie er jetzt steht. Bei einer gezeichneten Linie zählt nur die erste Etappe, so rechnet auch die Oberfläche. */
export function aussichtPlan(l: Lage, a: Armee): Aussicht | undefined {
  if (a.ziel < 0 || a.art > BREIT) return undefined;
  if (Object.keys(a.umgang).length) {
    const zu = meidet(l, a);
    const { ziele, ring } = wegpunkte(
      l.r.k.nachbarn,
      a,
      (i) => l.darf(a.staat, i) === FEIND,
      zu,
      (i) => l.r.netz.km(i, a.anker),
    );
    const erstes = ziele[0];
    if (erstes === undefined) return undefined;
    const streifen = ring.length ? ring : (a.linien[erstes] ?? []);
    const nahKm = l.r.c.aussicht.nahKm;
    return ohneZellen(l.gebiet(a.staat, "angriff"), zu, () =>
      aussichtAuf(l, a, streifen.length ? [erstes] : ziele, gemeldet(l, a.staat), { ...a, linie: streifen, umgeht: umgeht(a), nahKm }),
    );
  }
  const linie = a.linien[a.ziel];
  return aussichtAuf(l, a, linie ? [a.ziel] : [a.ziel, ...a.etappen], gemeldet(l, a.staat), {
    ...a,
    nahKm: l.r.c.aussicht.nahKm,
    ...(linie ? { linie } : { linie: [] }),
  });
}
/** Schnellster Landweg vom eigenen Abschnitt zu einem Ziel beim Gegner, die eigene Frontzelle zuerst. Leer, wenn keiner hinführt. */
export function angriffsweg(l: Lage, a: Armee, ziel: number): number[] {
  const { c, netz } = l.r;
  const f = l.front(a.staat, a.gegner).filter((i) => netz.km(i, a.anker) < c.armee.kmVonFrontAnker);
  if (!f.length) return [];
  netz.feld([ziel], l.gebiet(a.staat, "angriff"), { bis: (i) => f.includes(i), hoechstens: 4000 });
  let von = -1;
  for (const i of f) if (netz.dauer(i) >= 0 && (von < 0 || netz.dauer(i) < netz.dauer(von))) von = i;
  return von < 0 ? [] : [von, ...netz.zurueck(von)];
}
function aussichtAuf(
  l: Lage,
  a: Armee,
  ziele: readonly number[],
  feind: ReadonlyMap<number, number>,
  annahme: Annahme,
): Aussicht | undefined {
  const { c, k, netz } = l.r;
  const ziel = ziele[0] as number;
  const br = truppe(l, a).filter((b) => netz.km(b.ort, a.anker) < (annahme.nahKm ?? Infinity));
  if (!br.length) return undefined;
  const km = (x: number, y: number) => netz.km(x, y);
  const weg = angriffsweg(l, a, ziel);
  if (!weg.length) return undefined;
  for (const z of ziele.slice(1)) {
    const ab = weg.at(-1) as number;
    netz.feld([z], l.gebiet(a.staat, "angriff"), { ziele: [ab], hoechstens: 6000 });
    if (netz.dauer(ab) < 0) return undefined;
    weg.push(...netz.zurueck(ab));
  }
  return aussicht(c, k, {
    weg: ziele.length > 1 ? [...new Set(weg)] : weg,
    truppe: br,
    feind,
    feindlich: (i) => l.darf(a.staat, i) === FEIND,
    plan: annahme.plan,
    haltung: annahme.haltung,
    art: annahme.art,
    linie: annahme.linie ?? [],
    umgeht: !!annahme.umgeht,
    guete: gueteBekannt(l, a.staat, a.staat),
    gueteFeind: gueteBekannt(l, a.staat, l.z.besitz[ziel] as number),
    km,
  });
}
