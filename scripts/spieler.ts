/**
 * Ein Spieler, der mit Verstand eingreift: Er nimmt an, was der Stab ihm über schwache Stellen, gescheiterte Angriffe und wartende
 * Brigaden vorschlägt (src/web/schwachstellen.ts). Er kennt nur seine Ansicht, also nichts, was ein Mensch nicht auch sieht.
 * Für scripts/fuehrung.ts und den Test, dass sich Führen gegenüber dem Überlassen lohnt.
 */
import { spiel } from "../spiel.config.ts";
import type { Aktion } from "../src/shared/aktionen.ts";
import { aussichtFuer, gemeldet } from "../src/sim/einschaetzung.ts";
import { type erstelleSim, Spielfehler, type Zustand } from "../src/sim/index.ts";
import { FEIND, Lage } from "../src/sim/lage.ts";
import { seitenVon } from "../src/web/lage.ts";
import { angriffAuf, rueckgabe, schwachstellen } from "../src/web/schwachstellen.ts";

type Sim = ReturnType<typeof erstelleSim>;
export interface Spieler {
  befehle: number;
  /** Einmal planen: Reserven an die Front, je Armee das Ziel mit der besten Aussicht, danach weiter vorrücken */
  plane(z: Zustand): void;
  /** Mit einzelnen Brigaden eingreifen */
  greifeEin(z: Zustand): void;
}

export function spieler(sim: Sim, staat: number, gegner: number, id: string): Spieler {
  const { netz, k } = sim.rahmen;
  const tu = (z: Zustand, a: Aktion) => {
    ich.befehle++;
    try {
      sim.applyAction(z, id, a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  function greifeEin(z: Zustand) {
    const bild = () => {
      const a = sim.viewFor(z, id);
      return { k, a, seiten: seitenVon(k, a) };
    };
    const { abbrechen, fertig } = rueckgabe(bild());
    for (const brigaden of [fertig, ...abbrechen.map((x) => x.brigaden)])
      if (brigaden.length) tu(z, { typ: "brigade.freigeben", brigaden });
    for (const x of schwachstellen(bild(), spiel.vorschlaege.jeAnlass)) for (const y of angriffAuf(x.zelle, x.vorn, x.helfer)) tu(z, y);
  }
  function plane(z: Zustand) {
    let l = new Lage(sim.rahmen, z);
    const front = l.front(staat, gegner);
    if (!front.length) return;
    for (const a of z.armeen.filter((x) => x.staat === staat && x.auftrag === "reserve" && l.jeArmee.get(x.id)?.length)) {
      const nah = front.reduce((x, y) => (netz.km(y, a.anker) < netz.km(x, a.anker) ? y : x));
      tu(z, { typ: "front.setzen", armeen: [a.id], punkte: [nah], gegner, dazu: true });
    }
    l = new Lage(sim.rahmen, z);
    const feind = gemeldet(l, staat);
    for (const a of z.armeen.filter((x) => x.staat === staat && x.auftrag === "front")) {
      if (a.los) {
        tu(z, { typ: "plan.setzen", armeen: [a.id], danach: 2 });
        continue;
      }
      const best = netz.depots
        .filter((d) => netz.km(d, a.anker) <= 400 && l.darf(staat, d) === FEIND)
        .map((d) => [aussichtFuer(l, a, d, feind)?.mitte ?? -1, d] as const)
        .sort((x, y) => y[0] - x[0] || x[1] - y[1])[0];
      if (!best || best[0] < 0) continue;
      tu(z, { typ: "plan.setzen", armeen: [a.id], ziele: [best[1]], art: 0, haltung: 1, danach: 2, start: [2, 90, 0] });
      tu(z, { typ: "angriff.start", armeen: [a.id], in: 0 });
    }
  }
  const ich: Spieler = { befehle: 0, plane, greifeEin };
  return ich;
}
