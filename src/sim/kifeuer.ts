/** Die KI zieht Artillerie zusammen, wo ein Gefecht nach ihrer eigenen Schätzung auf der Kippe steht. Es gelten dieselben Regeln wie für Menschen. */
import { vonHand } from "./befehle.ts";
import { batterien, befiehlFeuer, umkreis } from "./feuer.ts";
import { FEIND, type Lage } from "./lage.ts";
import { rueckhalt } from "./vorgaben.ts";
import { type Armee, type Gefecht, GES, GRA } from "./zustand.ts";

/** Aussicht einer Seite in Prozent, so grob, wie jeder Beteiligte sie kennt */
export const gezeigterStand = (g: Gefecht, angriff: boolean) => Math.round((angriff ? g.stand : 1 - g.stand) * 20) * 5;

/** Mehrmals am Tag je Staat im Krieg */
export function lenkeFeuer(l: Lage, s: number) {
  const { ki, feuer, angriff } = l.r.c;
  if (!ki.ziehtFeuerZusammen || !l.z.gefechte.length || l.staat(s).kapituliert || vonHand(l, s)) return;
  const [von, bis] = ki.feuerSpanne as [number, number];
  const mitte = (von + bis) / 2;
  const armeen = l.z.armeen.filter((a) => a.staat === s);
  const unterFeuer = new Set(armeen.map((a) => a.feuerziel));
  const frei = new Set<Armee>(armeen.filter((a) => a.feuerziel < 0 && a.feuerBis < 0));
  const dran = l.z.gefechte
    .flatMap((g) => {
      const an = g.a.includes(s);
      if ((an ? !ki.feuerBeimAngriff : !g.d.includes(s)) || unterFeuer.has(g.zelle) || g.zuletzt < l.z.stunde - 1) return [];
      const stand = gezeigterStand(g, an);
      if (stand < von || stand > bis || (an ? l.darf(s, g.zelle) !== FEIND : !l.freund[s * l.S + (l.z.besitz[g.zelle] as number)]))
        return [];
      return [{ zelle: g.zelle, stand }];
    })
    .sort((x, y) => Math.abs(x.stand - mitte) - Math.abs(y.stand - mitte) || x.zelle - y.zelle);
  for (const { zelle } of dran) {
    if (!frei.size) return;
    const um = umkreis(l, zelle);
    let wahl: Armee | undefined;
    let schuss = ki.feuerJeStunde;
    for (const a of frei) {
      let jeStunde = 0;
      let vorrat = 0;
      for (const b of batterien(l, a, um)) {
        if (b.kampf >= l.z.stunde - 1) continue;
        jeStunde += b.mat[GES] * angriff.feuerGranaten * (um.get(b.ort) === 2 ? feuer.anteilFern : 1);
        vorrat += Math.max(0, b.mat[GRA] - rueckhalt(l, a, b, feuer.reserve));
      }
      // Für die halbe Zeit müssen die Granaten sicher reichen, der Rest kommt mit dem Nachschub
      if (jeStunde >= schuss && vorrat >= (jeStunde * ki.feuerStunden) / 2) [wahl, schuss] = [a, jeStunde];
    }
    if (!wahl) continue;
    frei.delete(wahl);
    befiehlFeuer(l, s, [wahl], zelle, ki.feuerStunden);
  }
}
