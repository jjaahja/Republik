/**
 * Ein Spieler, der mit Verstand eingreift: Er nutzt Lücken, greift schwach besetzte Zellen von allen Seiten mit frischen Truppen an
 * und bricht ab, was schlecht läuft. Er kennt nur eigene Truppen, gemeldete Gegner und die angezeigte Aussicht laufender Gefechte.
 * Für scripts/fuehrung.ts und den Test, dass sich Führen gegenüber dem Überlassen lohnt.
 */
import { spiel } from "../spiel.config.ts";
import { KEIN_NACHBAR } from "../src/shared/karte.ts";
import type { Aktion } from "../src/shared/aktionen.ts";
import { aussichtFuer, gemeldet } from "../src/sim/einschaetzung.ts";
import { type erstelleSim, Spielfehler, type Zustand } from "../src/sim/index.ts";
import { gezeigterStand } from "../src/sim/kifeuer.ts";
import { FEIND, Lage } from "../src/sim/lage.ts";
import { type Brigade, FZG, NORMAL, PZ } from "../src/sim/zustand.ts";

type Sim = ReturnType<typeof erstelleSim>;
/** Übermacht, ab der er angreift. Aussicht in Prozent, unter der er abbricht, und Tage, bis er es dort wieder versucht. */
const UEBERMACHT = 1.6;
const ABBRUCH = 45;
const RUHE = 10;
/** Frisch genug für einen Angriff, erschöpft genug für den Rückweg */
const FRISCH = 0.65;
const MUEDE = 0.25;
/** Stärker ausgebaute Stellungen greift er nicht an */
const FESTUNG = 0.8;

interface Vorstoss {
  ziel: number;
  brigaden: number[];
  seit: number;
}
export interface Spieler {
  befehle: number;
  /** Einmal planen: Reserven an die Front, je Armee das Ziel mit der besten Aussicht, danach weiter vorrücken */
  plane(z: Zustand): void;
  /** Mit einzelnen Brigaden eingreifen */
  greifeEin(z: Zustand): void;
}

export function spieler(sim: Sim, staat: number, gegner: number, id: string): Spieler {
  const { netz, k } = sim.rahmen;
  const vorstoesse: Vorstoss[] = [];
  const sperre = new Map<number, number>();
  const nachbarn = (i: number) => [0, 1, 2, 3, 4, 5].map((e) => k.nachbarn[i * 6 + e] as number).filter((m) => m !== KEIN_NACHBAR);
  const tu = (z: Zustand, a: Aktion) => {
    ich.befehle++;
    try {
      sim.applyAction(z, id, a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  const staerke = (b: Brigade) => b.menschen * b.orga * (0.5 + 0.5 * b.vorrat) * (1 + (b.mat[FZG] / 3 + b.mat[PZ]) / 100);
  const summe = (l: readonly Brigade[]) => l.reduce((n, b) => n + staerke(b), 0);

  /** Laufende Vorstöße: Was am Ziel ist, erschöpft oder schlecht steht, geht an den General zurück */
  function sieNach(z: Zustand, l: Lage) {
    const je = new Map(z.brigaden.map((b) => [b.id, b]));
    for (const v of vorstoesse.splice(0)) {
      const da = v.brigaden.flatMap((n) => je.get(n) ?? []).filter((b) => b.menschen > 0);
      if (!da.length) continue;
      const orga = da.reduce((n, b) => n + b.orga, 0) / da.length;
      const g = z.gefechte.find((x) => x.zelle === v.ziel);
      const schlecht = g && z.stunde - g.seit >= 12 && gezeigterStand(g, true) < ABBRUCH;
      if (schlecht) sperre.set(v.ziel, z.stunde + RUHE * 24);
      const weiter = !schlecht && l.darf(staat, v.ziel) === FEIND && orga > 0.35 && z.stunde - v.seit < 96 && da.some((b) => b.weg.length);
      const zurueck = weiter ? da.filter((b) => b.orga < MUEDE) : da;
      if (zurueck.length) tu(z, { typ: "brigade.freigeben", brigaden: zurueck.map((b) => b.id) });
      if (weiter) vorstoesse.push({ ...v, brigaden: da.filter((b) => !zurueck.includes(b)).map((b) => b.id) });
    }
  }
  function greifeEin(z: Zustand) {
    const l = new Lage(sim.rahmen, z);
    if (l.staat(staat).kapituliert || !l.verfeindet(staat, gegner)) return;
    sieNach(z, l);
    const feind = gemeldet(l, staat);
    const frei = new Map<number, Brigade[]>();
    for (const b of z.brigaden)
      if (b.staat === staat && b.lage === NORMAL && b.bereit <= z.stunde && b.menschen > 0 && !b.hand)
        frei.set(b.ort, [...(frei.get(b.ort) ?? []), b]);
    const kampf = new Set(z.gefechte.map((g) => g.zelle));
    const ziele = new Set([...frei.keys()].flatMap(nachbarn).filter((m) => l.darf(staat, m) === FEIND && (sperre.get(m) ?? 0) <= z.stunde));
    /** Wer aus den Nachbarzellen angreifen kann, ohne eine bedrohte Zelle zu entblößen, und mit welcher Übermacht */
    const pruefe = (m: number): [number, Brigade[][]] => {
      const seiten = nachbarn(m).map((ort) => {
        if (kampf.has(ort)) return [];
        const da = frei.get(ort) ?? [];
        const bleibt = nachbarn(ort).some((x) => x !== m && l.darf(staat, x) === FEIND && feind.get(x)) ? 1 : 0;
        return da
          .filter((b) => b.orga >= FRISCH && b.vorrat >= 0.4)
          .sort((x, y) => staerke(y) - staerke(x) || x.id - y.id)
          .slice(0, Math.min(5, Math.max(0, da.length - bleibt)));
      });
      // Wo wir selbst seit Langem ausbauen, hat es der Gegner gegenüber wohl auch getan
      const eigene = nachbarn(m).filter((x) => z.besitz[x] === staat);
      const bau = eigene.reduce((n, x) => n + (z.bau[x] as number), 0) / 100 / Math.max(1, eigene.length);
      const grab = Math.min(1, 0.35 + bau);
      const da = feind.get(m) ?? 0;
      if (da && grab > FESTUNG) return [0, seiten];
      const schutz = (spiel.kampf.gelaende[k.gelaende[m] as number] as number) * (1 + spiel.kampf.eingrabenBonus * grab);
      return [seiten.reduce((n, s) => n + summe(s), 0) / ((da + 800) * schutz), seiten];
    };
    const wert = (m: number) => 1 + (netz.depots.includes(m) ? 1 : 0) + 0.3 * nachbarn(m).filter((x) => z.besitz[x] === staat).length;
    const reihe = [...ziele]
      .map((m) => [pruefe(m)[0], m] as const)
      .filter(([q]) => q > UEBERMACHT)
      .sort((x, y) => Math.min(y[0], 4) * wert(y[1]) - Math.min(x[0], 4) * wert(x[1]) || x[1] - y[1]);
    for (const [, m] of reihe) {
      const [q, seiten] = pruefe(m);
      if (q <= UEBERMACHT) continue;
      const staerkste = seiten.reduce((x, y) => (summe(y) > summe(x) ? y : x));
      // In eine Lücke genügt eine Brigade. Sonst rückt die stärkste Seite nach, und die anderen helfen von dort, wo sie stehen.
      const haupt = feind.get(m) ? staerkste : staerkste.slice(0, 1);
      const helfer = feind.get(m) ? seiten.filter((s) => s !== staerkste).flat() : [];
      tu(z, { typ: "brigade.marsch", brigaden: haupt.map((b) => b.id), ziel: m });
      if (helfer.length) tu(z, { typ: "brigade.stuetzen", brigaden: helfer.map((b) => b.id), ziel: m });
      const alle = new Set([...haupt, ...helfer]);
      vorstoesse.push({ ziel: m, brigaden: [...alle].map((b) => b.id), seit: z.stunde });
      for (const [ort, da] of frei)
        frei.set(
          ort,
          da.filter((b) => !alle.has(b)),
        );
    }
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
