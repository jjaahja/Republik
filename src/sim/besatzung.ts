/** Besetztes Land: Widerstand wächst ohne Truppen vor Ort, kostet Soldaten und stört Nachschub und Ertrag. */
import { LANGE_BESETZT } from "../shared/politik.ts";
import { ganz, r4 } from "./basis.ts";
import type { Besetzt, Lage } from "./lage.ts";
import { AUF_SEE } from "./zustand.ts";

/** Soldaten je 1.000 Einwohner in jeder besetzten Region */
export function dichte(l: Lage): Map<number, number> {
  const { z } = l;
  const { k } = l.r;
  const m = new Map<number, number>(l.besetzt().map((x) => [x.region, 0]));
  if (!m.size) return m;
  for (const b of z.brigaden) {
    if (b.lage === AUF_SEE || z.besitz[b.ort] === z.recht[b.ort]) continue;
    const r = k.region[b.ort] as number;
    m.set(r, (m.get(r) ?? 0) + b.menschen);
  }
  for (const x of l.besetzt()) m.set(x.region, x.bev ? ((m.get(x.region) as number) * 1000) / x.bev : 1000);
  return m;
}
/** Wohin der Widerstand bei dieser Verwaltung und Truppenstärke strebt */
export function strebt(l: Lage, x: Besetzt, soldaten: number): number {
  const c = l.r.c.besatzung;
  const st = l.staat(x.herr);
  const recht = l.z.recht[x.zellen[0] as number] as number;
  const alt = LANGE_BESETZT.find((y) => y[0] === l.r.k.regionen[x.region]?.name && l.r.nr.get(y[1]) === x.herr);
  return (
    (c.widerstand[st.verwaltung] as number) *
    0.5 ** (soldaten / c.halbeJeTausend) *
    (l.staat(recht).kapituliert ? c.ohneStaat : 1) *
    (alt?.[2] ?? 1)
  );
}

/** Einmal am Tag für alle Regionen zugleich, damit der gemerkte Ertrag überall denselben Stand hat */
export function besatzungstag(l: Lage) {
  const { z } = l;
  const c = l.r.c.besatzung;
  const da = l.besetzt();
  if (!da.length) {
    if (Object.keys(z.widerstand).length) z.widerstand = {};
    return;
  }
  const truppen = dichte(l);
  const neu: Record<string, number> = {};
  for (const x of da) {
    const alt = z.widerstand[x.region] ?? c.start;
    const ziel = strebt(l, x, truppen.get(x.region) as number);
    const w = r4(alt + (ziel - alt) * c.tempo);
    neu[x.region] = w;
    const st = l.staat(x.herr);
    const verlust = Math.min(st.reserve, ganz(z, (c.anschlaege * x.bev * w) / 1e8));
    st.reserve -= verlust;
    st.gefallen += verlust;
    if (w >= c.warnungAb && alt < c.warnungAb)
      l.melde(x.herr, "krieg", `Widerstand in ${l.r.k.regionen[x.region]?.name}: Anschläge stören Nachschub und Verwaltung.`, x.zellen[0]);
  }
  z.widerstand = neu;
}
