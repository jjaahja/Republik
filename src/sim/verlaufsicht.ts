/** Verlauf eines Gefechts aus Sicht einer Seite. Über den Gegner steht darin nicht mehr als im laufenden Gefecht. */
import { GRANATEN, KENNT, KIPPT, PLAN, STELLUNG, type Wende, type Wendesicht } from "../shared/gefecht.ts";
import { streu } from "./basis.ts";
import type { Lage } from "./lage.ts";
import type { Verlauf } from "./zustand.ts";

export interface Verlaufsicht {
  zelle: number;
  von: number;
  seit: number;
  /** -1 = läuft noch, dann stehen die Verluste im Gefecht selbst */
  bis: number;
  angriff: boolean;
  gegner: number;
  /** Der Angreifer nahm die Zelle */
  genommen: boolean;
  wir: number;
  sie: number;
  wende: Wendesicht[];
  /** Eigene Armeen, die dabei waren */
  armeen: number[];
}
/** Punkte je Teilstück der Kurve. Nur das letzte ändert sich, darum bleibt die Sendung klein. */
export const STUECK = 8;

const runde = (x: number, auf: number) => Math.round(x / auf) * auf;
/** Paarweise Gründe fallen auf einen zusammen, dazu steht, wen es betrifft */
function vonHier(grund: number, angriff: boolean): [number, number] {
  if (grund < GRANATEN || grund === KIPPT) return [grund, (grund === PLAN) === angriff ? 1 : 0];
  const s = (grund - GRANATEN) & 1;
  return [grund - s, (s === 0) === angriff ? 1 : 0];
}
function wendesicht([stunde, grund, richtung, a, d]: Wende, angriff: boolean): Wendesicht {
  const x = angriff ? a : d;
  const wohin = angriff ? richtung : -richtung;
  if (grund === KIPPT) return [stunde, KIPPT, wohin, ...(x < 0 ? ([-1, 0] as const) : vonHier(x, angriff))];
  const [g, eigen] = vonHier(grund, angriff);
  return [stunde, g, wohin, x >= 0 && grund === STELLUNG && angriff ? runde(x, 10) : x, eigen];
}
const zeige = (wende: Wende[], angriff: boolean) => wende.filter((w) => sieht(w, angriff)).map((w) => wendesicht(w, angriff));
/** Kennt diese Seite den Grund überhaupt? */
const sieht = ([, grund]: Wende, angriff: boolean) => ((KENNT[grund] as number) & (angriff ? 1 : 2)) !== 0;

/** Trägt laufende und beendete Gefechte ein, an denen wir oder Verbündete beteiligt sind */
export function trageVerlaeufeEin(l: Lage, ich: number, a: { verlaeufe: Record<string, Verlaufsicht>; kurven: Record<string, number[]> }) {
  const { z } = l;
  const freund = (s: number) => l.freund[ich * l.S + s] === 1;
  const eigene = new Set(z.armeen.filter((x) => x.staat === ich).map((x) => x.id));
  const kurve = (id: number, seit: number, punkte: [number, number][], angriff: boolean) => {
    for (let i = 0; i < punkte.length; i += STUECK)
      a.kurven[`${id}.${i / STUECK}`] = punkte.slice(i, i + STUECK).flatMap(([t, x]) => [t - seit, runde(angriff ? x : 100 - x, 5)]);
  };
  for (const g of z.gefechte) {
    const b = g.buch;
    if (!b) continue;
    const angriff = g.a.some(freund);
    if (!angriff && !g.d.some(freund)) continue;
    a.verlaeufe[b.id] = {
      ...{ zelle: g.zelle, von: g.von, seit: g.seit, bis: -1, angriff, genommen: false, wir: 0, sie: 0 },
      gegner: (angriff ? g.d : g.a)[0] as number,
      wende: zeige(b.wende, angriff),
      armeen: b.armeen.filter((n) => eigene.has(n)),
    };
    kurve(b.id, g.seit, b.punkte, angriff);
  }
  for (const v of z.verlaeufe) {
    const angriff = v.a.includes(ich);
    if (!angriff && !v.d.includes(ich)) continue;
    a.verlaeufe[v.id] = beendet(l, ich, v, angriff, eigene);
    kurve(v.id, v.seit, v.punkte, angriff);
  }
}
function beendet(l: Lage, ich: number, v: Verlauf, angriff: boolean, eigene: Set<number>): Verlaufsicht {
  const f = 1 + (streu(v.zelle, ich, v.seit) - 0.5) * 2 * l.r.c.aufklaerung.fehlerNah;
  return {
    ...{ zelle: v.zelle, von: v.von, seit: v.seit, bis: v.bis, angriff, genommen: v.genommen },
    gegner: (angriff ? v.d : v.a)[0] as number,
    wir: runde(angriff ? v.verlustA : v.verlustD, 10),
    sie: runde((angriff ? v.verlustD : v.verlustA) * f, 50),
    wende: zeige(v.wende, angriff),
    armeen: v.armeen.filter((n) => eigene.has(n)),
  };
}
