/** Wie eine Armee ihre Front hält: starr, beweglich mit Gegenstoß oder hinhaltend. Ohne Vorgabe entscheidet der General nach Lage. */
import { BEWEGLICH, HINHALTEND, NACH_LAGE, STARR } from "../shared/regeln.ts";
import { frontabschnitt, hinter, mitLuecken, ordne, teileAuf, verteile } from "./front.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { type Armee, type Brigade, HALTEN, RUECKZUG } from "./zustand.ts";

/** Gilt die Verteidigungsart gerade? Wer angreift oder schon hinten steht, folgt anderen Regeln. */
const wehrt = (a: Armee | undefined): a is Armee => a !== undefined && a.abwehr !== NACH_LAGE && !a.los && a.auftrag === "front";

/** Unter dieser Kampffähigkeit räumt eine Brigade ihre Zelle */
export function weichtUnter(l: Lage, b: Brigade): number {
  const { c } = l.r;
  if (b.befehl === HALTEN) return c.angriff.haltenOrga;
  const a = l.armeen.get(b.armee);
  return wehrt(a) ? (c.verteidigung.weichtUnter[a.abwehr - 1] as number) : c.kampf.rueckzugOrga;
}
/** Räumt den Boden lieber, als ihn zu halten */
export function weichtAus(l: Lage, b: Brigade): boolean {
  const a = l.armeen.get(b.armee);
  return wehrt(a) && a.abwehr !== STARR && b.befehl !== HALTEN;
}
/** Starr heißt: alle vorn, jeder Meter wird verteidigt. Das macht die Linie zäher und kostet Leute. */
export function standhaft(l: Lage, b: Brigade, was: "starrBonus" | "starrVerluste"): number {
  const a = l.armeen.get(b.armee);
  return wehrt(a) && a.abwehr === STARR ? 1 + l.r.c.verteidigung[was] : 1;
}
/** Teil des Geräts, der beim Weichen liegen bleibt. Wer rechtzeitig geht, nimmt mehr mit. */
export function bleibtLiegen(l: Lage, b: Brigade): number {
  const { c } = l.r;
  const a = l.armeen.get(b.armee);
  return c.kampf.rueckzugVerlust * (wehrt(a) ? (c.verteidigung.geraet[a.abwehr - 1] as number) : 1);
}

/** Verlorene Zelle nahe am eigenen Abschnitt, frisch genommen und noch nicht ausgebaut. -1, wenn es keine gibt. */
function einbruch(l: Lage, a: Armee, zellen: readonly number[]): number {
  const { gegenstossStunden, gegenstossKm } = l.r.c.verteidigung;
  const { netz } = l.r;
  let ort = -1;
  let min = gegenstossKm;
  for (const [i, stunde, vorher] of l.frisch()) {
    if (stunde < l.z.stunde - gegenstossStunden || !l.freund[a.staat * l.S + vorher] || l.darf(a.staat, i) !== FEIND) continue;
    for (const j of zellen) {
      const km = netz.km(i, j);
      if (km < min) [ort, min] = [i, km];
    }
  }
  return ort;
}

/** Stellt einen Teil der Truppe in die Tiefe und führt ihn dort. Liefert, wer vorne bleibt. */
export function staffele(l: Lage, a: Armee, br: Brigade[]): Brigade[] {
  const { c } = l.r;
  if (!wehrt(a)) return br;
  const maske = l.frontmaske();
  if (a.abwehr === HINHALTEND && a.rueckfall.length) {
    const nah = a.rueckfall.filter((i) => maske[i] || l.darf(a.staat, i) !== OFFEN).length;
    if (nah >= a.rueckfall.length * c.front.linieErreicht) {
      Object.assign(a, { abwehr: NACH_LAGE, ausbau: false, rueckfall: [] });
      l.melde(a.staat, "kampf", `${a.name} hat die Rückfalllinie erreicht und hält sie.`, a.anker);
      return br;
    }
  }
  const teil = c.verteidigung.tiefe[a.abwehr - 1] as number;
  const zellen = frontabschnitt(l, a, br.length);
  // Vorne bleibt immer mindestens eine Brigade je Zelle
  const n = Math.min(Math.floor(br.length * teil), br.length - zellen.length);
  if (n < 1 || !zellen.length) return br;
  const linie = a.abwehr === HINHALTEND ? a.rueckfall.filter((i) => !maske[i] && l.darf(a.staat, i) === OFFEN) : [];
  const ring = linie.length ? linie : hinter(l, a.staat, zellen, a.abwehr === HINHALTEND ? 2 : 1);
  if (ring === zellen || !ring.length) return br;
  // Wer schon hinten steht, bleibt dort, sonst gehen die Müdesten
  const da = new Set(ring);
  const tief = [...br].sort((x, y) => Number(da.has(y.posten)) - Number(da.has(x.posten)) || x.orga - y.orga || x.id - y.id).slice(0, n);
  const vorn = br.filter((b) => !tief.includes(b));
  const ort = a.abwehr === BEWEGLICH ? einbruch(l, a, zellen) : -1;
  const stoss = ort < 0 ? [] : tief.filter((b) => b.lage !== RUECKZUG && b.orga >= c.verteidigung.gegenstossOrga);
  const rest = tief.filter((b) => !stoss.includes(b));
  if (rest.length)
    verteile(
      l,
      a.staat,
      rest,
      teileAuf(mitLuecken(ring, rest.length), rest.length, () => 1),
    );
  if (stoss.length)
    ordne(
      l,
      {
        ...a,
        abwehr: NACH_LAGE,
        gegner: -1,
        anker: ort,
        ziel: ort,
        etappen: [],
        linien: {},
        los: true,
        plan: 0,
        art: 0,
        haltung: 1,
        abschnitt: 0,
        front: 0,
        nachhut: -1,
        lauf: null,
      },
      stoss,
    );
  return vorn;
}
