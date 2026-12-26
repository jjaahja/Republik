/** Was ein Staat über seine Dienste, Satelliten und Atomwaffen erfährt */
import { atommacht } from "./abschreckung.ts";
import { streu } from "./basis.ts";
import { abwehrplaetze, entdeckung, plaetze, satellitenblick } from "./dienste.ts";
import type { Lage } from "./lage.ts";
import { ruestungProTag } from "./ruestung.ts";
import { kannAbschiessen } from "./satelliten.ts";
import type { Netz } from "./zustand.ts";

/** Meldungen eines Netzes. -1 heißt: Dafür ist es noch zu schwach. */
export interface Bericht {
  brigaden: number;
  soldaten: number;
  /** Rüstungsausgaben am Tag in Millionen US-Dollar */
  ruestung: number;
  rueckhalt: number;
  /** Angriffsziele: Zelle, läuft schon */
  plaene: [number, number][] | null;
}
export interface NetzSicht {
  id: number;
  in: number;
  staerke: number;
  seit: number;
  bereit: number;
  /** Gefahr, in den nächsten 30 Tagen aufzufliegen, in Prozent auf Fünfer */
  gefahr: number;
  bericht: Bericht | null;
}
export interface DienstSicht {
  stab: boolean;
  plaetze: number;
  abwehr: number;
  netze: NetzSicht[];
  /** Bei uns aufgeflogene Netze: wessen, Spielstunde */
  enttarnt: [number, number][];
  /** Gegen uns. Urheber -1 heißt unbekannt. */
  stoerungen: { id: number; von: number; art: number; kraft: number; bis: number }[];
  /** Von uns: gegen wen, Art, bis */
  eigene: [number, number, number][];
  satelliten: { zahl: number; stand: number; blick: number; bereit: number; stoeren: boolean; abschiessen: boolean };
  sprengkoepfe: number;
}

/** Angriffspläne, die ein starkes Netz verrät: Ziel und ob der Angriff schon läuft */
export const verratenePlaene = (l: Lage, x: Netz): [number, number][] =>
  l.z.armeen.filter((a) => a.staat === x.in && a.ziel >= 0).map((a) => [a.ziel, a.los ? 1 : 0]);

const p = (x: number) => Math.round(x * 100);
const runde = (x: number, auf: number) => Math.round(x / auf) * auf;

function bericht(l: Lage, x: Netz): Bericht | null {
  const { z } = l;
  const c = l.r.c.dienste;
  const [truppen, land, plan] = c.bildAb as [number, number, number];
  if (x.staerke < truppen) return null;
  // Die Schätzung ändert sich jede Woche, damit der Fehler nicht einfach herausgemittelt wird
  const f = 1 + (streu(x.id, x.in, Math.floor(z.stunde / 168)) - 0.5) * 2 * c.bildFehler * (1 - x.staerke / 200);
  let brigaden = 0;
  let soldaten = 0;
  for (const b of l.jeStaat[x.in] ?? []) {
    brigaden++;
    soldaten += b.menschen;
  }
  return {
    brigaden: Math.round(brigaden * f),
    soldaten: runde(soldaten * f, 1000),
    ruestung: x.staerke < land ? -1 : Math.round(ruestungProTag(l, x.in) * f),
    rueckhalt: x.staerke < land ? -1 : runde(l.staat(x.in).rueckhalt, 5),
    plaene: x.staerke < plan ? null : verratenePlaene(l, x),
  };
}

export function dienstsicht(l: Lage, ich: number): DienstSicht {
  const { z, r } = l;
  const st = l.staat(ich);
  const zahl = r.satelliten[ich] as number;
  return {
    stab: st.dienststab,
    plaetze: plaetze(l, ich),
    abwehr: abwehrplaetze(l, ich),
    netze: z.netze
      .filter((x) => x.staat === ich)
      .map((x) => ({
        id: x.id,
        in: x.in,
        staerke: Math.round(x.staerke),
        seit: x.seit,
        bereit: x.bereit,
        gefahr: runde(p(1 - (1 - entdeckung(l, x)) ** 30), 5),
        bericht: bericht(l, x),
      })),
    enttarnt: z.enttarnt.filter((x) => x[1] === ich).map((x) => [x[0], x[2]]),
    stoerungen: z.stoerungen
      .filter((x) => x.an === ich)
      .map((x) => ({ id: x.id, von: x.erkannt ? x.von : -1, art: x.art, kraft: p(x.kraft), bis: x.bis })),
    eigene: z.stoerungen.filter((x) => x.von === ich).map((x) => [x.an, x.art, x.bis]),
    satelliten: {
      zahl,
      stand: Math.round(st.satelliten),
      blick: p(satellitenblick(l, ich)),
      bereit: st.satBereit,
      stoeren: zahl >= r.c.satelliten.stoerenAb,
      abschiessen: kannAbschiessen(l, ich),
    },
    sprengkoepfe: atommacht(l, ich) ? st.sprengkoepfe : 0,
  };
}
