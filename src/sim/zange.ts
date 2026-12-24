/** Zange: Zwei Armeen stoßen von zwei Seiten auf denselben Treffpunkt hinter dem Gegner. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { Spielfehler } from "./basis.ts";
import { FEIND, type Lage } from "./lage.ts";
import { halteAn, streiche } from "./operation.ts";
import { type Armee, DURCHBRUCH, SOFORT } from "./zustand.ts";

/** Weg eines Arms durch Feindesland, ohne die eigene Seite */
function arm(l: Lage, a: Armee, treff: number): { weg: number[]; km: number } | null {
  const { netz } = l.r;
  netz.feld([treff], l.gebiet(a.staat, "angriff"), { ziele: [a.anker], hoechstens: 6000 });
  if (netz.dauer(a.anker) < 0) return null;
  const weg = netz.zurueck(a.anker).filter((i) => l.darf(a.staat, i) === FEIND);
  let km = 0;
  weg.forEach((i, j) => {
    km += netz.km(j ? (weg[j - 1] as number) : a.anker, i);
  });
  return { weg, km };
}
/** Zwischenetappe: von der Mitte des Wegs nach außen gerückt, damit der Kessel nicht zu eng wird */
function aussen(l: Lage, a: Armee, weg: readonly number[], andere: number, treff: number): number {
  const { k, netz } = l.r;
  const mitte = weg[Math.floor(weg.length / 2)] as number;
  let best = mitte;
  let weit = netz.km(mitte, andere);
  let ring = [mitte];
  const da = new Set(ring);
  for (let t = 0; t < 2; t++) {
    const neu: number[] = [];
    for (const i of ring)
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = k.nachbarn[e] as number;
        if (m === KEIN_NACHBAR || da.has(m) || m === treff || l.darf(a.staat, m) !== FEIND) continue;
        da.add(m);
        neu.push(m);
        const km = netz.km(m, andere);
        if (km > weit) {
          weit = km;
          best = m;
        }
      }
    ring = neu;
  }
  return best;
}

/** Plant beide Arme. Prüft alles, bevor sich etwas ändert. */
export function planeZange(l: Lage, a: Armee, b: Armee, treff: number): string {
  const { c, netz } = l.r;
  if (a === b) throw new Spielfehler("Eine Zange braucht zwei Armeen.");
  for (const x of [a, b]) if (x.auftrag !== "front") throw new Spielfehler(`Weise der Armee zuerst einen Frontabschnitt zu: ${x.name}.`);
  if (l.darf(a.staat, treff) !== FEIND) throw new Spielfehler("Der Treffpunkt muss in feindlicher Hand sein.");
  if (netz.km(a.anker, b.anker) < c.operation.zangeAbstandKm)
    throw new Spielfehler("Diese Armeen stehen zu nah beieinander. Eine Zange braucht zwei Seiten.");
  const arme = [arm(l, a, treff), arm(l, b, treff)];
  const plaene = [a, b].map((x, i) => {
    const w = arme[i];
    const gegen = arme[1 - i];
    if (!w || !gegen) throw new Spielfehler(`Von ${(w ? b : a).name} führt kein Landweg zum Treffpunkt.`);
    if (w.km < c.operation.zangeEtappeAbKm || w.weg.length < 3) return [treff];
    const zwischen = aussen(l, x, w.weg, gegen.weg[Math.floor(gegen.weg.length / 2)] ?? treff, treff);
    return [zwischen, treff];
  });
  [a, b].forEach((x, i) => {
    halteAn(l, x);
    streiche(x);
    const [ziel, ...etappen] = plaene[i] as number[];
    Object.assign(x, {
      ziel,
      etappen,
      art: DURCHBRUCH,
      abschnitt: 0,
      von: -1,
      bis: -1,
      start: [SOFORT, 0, 0],
      zange: (i ? a : b).id,
    });
    for (const y of l.jeArmee.get(x.id) ?? []) if (!y.hand) y.posten = -1;
  });
  return `Zange geplant: Treffpunkt ${netz.ortsname(treff)}.`;
}
/** Der andere Arm, solange beide noch denselben Treffpunkt haben */
export function andererArm(l: Lage, a: Armee): Armee | undefined {
  const b = a.zange ? l.armeen.get(a.zange) : undefined;
  return b?.zange === a.id && treffpunkt(a) === treffpunkt(b) ? b : undefined;
}
export const treffpunkt = (a: Pick<Armee, "ziel" | "etappen">) => a.etappen.at(-1) ?? a.ziel;
