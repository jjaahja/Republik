/** Generäle: erfunden, mit zwei bis drei Eigenschaften und Erfahrung aus Gefechten. Die Wirkung ist klein und steht in der Konfiguration. */
import { ABWEHR, ANGRIFF, BERGE, EIGENSCHAFTEN, NAMEN, STADTKAMPF, WALD } from "../shared/generaele.ts";
import { grenze, r4, streu } from "./basis.ts";
import type { Lage } from "./lage.ts";
import type { Armee, General, Zustand } from "./zustand.ts";

/** Gelände, in dem eine Eigenschaft zählt: Hügel, Gebirge, Wald, Großstadt, Sumpf */
const IM_GELAENDE: Readonly<Record<number, number>> = { 1: BERGE, 2: BERGE, 3: WALD, 4: STADTKAMPF, 6: WALD };

/** Derselbe Platz bringt immer denselben General: Armeen auflösen und neu bilden lohnt sich nicht */
export function neuerGeneral(z: Pick<Zustand, "seed" | "armeen">, staat: number): General {
  const da = z.armeen.filter((a) => a.staat === staat).map((a) => a.general);
  let platz = 0;
  while (da.some((g) => g.platz === platz)) platz++;
  const wurf = (was: number) => streu(z.seed ^ (staat * 7919), platz, was);
  let nr = Math.floor(wurf(1) * NAMEN);
  while (da.some((g) => g.nr === nr)) nr = (nr + 1) % NAMEN;
  const eigen: number[] = [];
  const zahl = wurf(2) < 0.4 ? 3 : 2;
  for (let i = 3; eigen.length < zahl; i++) {
    const e = Math.floor(wurf(i) * EIGENSCHAFTEN.length);
    if (!eigen.includes(e)) eigen.push(e);
  }
  return { platz, nr, eigen: eigen.sort((x, y) => x - y), erf: r4(wurf(99) * 0.3), ab: 0 };
}
/** Spielstände bis Version 11: Armeen hatten weder General noch Regeln noch Verteidigungsart */
export function hebeFuehrung(z: Zustand) {
  z.berichte = [];
  const alt = z.armeen;
  z.armeen = [];
  for (const a of alt) z.armeen.push({ ...a, danach: 0, fertig: -1, abwehr: 0, regeln: [], lauf: null, general: neuerGeneral(z, a.staat) });
}

const wirkt = (l: Lage, a: Armee | undefined): a is Armee => a !== undefined && l.r.c.generaele.wirken && a.general.ab <= l.z.stunde;
/** Stärke einer Eigenschaft beim General dieser Armee, 0 ohne sie */
export function eigenschaft(l: Lage, armee: number, was: number): number {
  const a = l.armeen.get(armee);
  return wirkt(l, a) && a.general.eigen.includes(was) ? (l.r.c.generaele.wirkung[was] as number) : 0;
}
/** Faktor auf die Kampfkraft einer Brigade: Erfahrung, dazu Angriff oder Abwehr und das Gelände */
export function fuehrung(l: Lage, armee: number, angriff: boolean, gelaende: number): number {
  const a = l.armeen.get(armee);
  if (!wirkt(l, a)) return 1;
  const { wirkung, erfahrung } = l.r.c.generaele;
  const { eigen, erf } = a.general;
  let x = 1 + erfahrung * erf;
  if (eigen.includes(angriff ? ANGRIFF : ABWEHR)) x += wirkung[angriff ? ANGRIFF : ABWEHR] as number;
  const ort = IM_GELAENDE[gelaende];
  if (ort !== undefined && eigen.includes(ort)) x += wirkung[ort] as number;
  return x;
}
/** Eine Stunde im Gefecht macht klüger, je mehr einer schon weiß, desto langsamer */
export function lerne(l: Lage, armeen: Iterable<number>) {
  const { lernenJeStunde } = l.r.c.generaele;
  for (const id of armeen) {
    const g = l.armeen.get(id)?.general;
    if (g) g.erf = r4(grenze(g.erf + lernenJeStunde * (1 - g.erf), 0, 1));
  }
}
/** Zwei Armeen tauschen ihre Generäle. Beide müssen sich erst einarbeiten. */
export function tausche(l: Lage, x: Armee, y: Armee) {
  const ab = l.z.stunde + l.r.c.generaele.einarbeitungStunden;
  [x.general, y.general] = [
    { ...y.general, ab },
    { ...x.general, ab },
  ];
}
