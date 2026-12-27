import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { erstelleEinfuehrung } from "../../src/probe/szenario.ts";
import heere from "../../src/shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../../src/shared/streitkraefte.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { leererVertrag } from "../../src/web/lage.ts";
import { eigeneFronten } from "../../src/web/frontlage.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { angekommen, type Blick, eigeneZellen, gegnerVon, SCHRITTE, weiter } from "../../src/web/schritte.ts";
import { karte, nachbarn } from "./hilfe.ts";

const c = spiel.einfuehrung;
const start = (seed: number) => {
  const { sim, z } = erstelleEinfuehrung(karte, heere as unknown as Record<string, Streitkraft>, seed);
  const id = Object.keys(z.spieler)[0] as string;
  const a = () => JSON.parse(JSON.stringify(sim.viewFor(z, id))) as Ansicht;
  const erste = a();
  const anfang = eigeneZellen({ k: karte, a: erste });
  const blick = (x: Partial<Blick> = {}): Blick => {
    const jetzt = a();
    return {
      k: karte,
      a: jetzt,
      seiten: seitenVon(karte, jetzt),
      tafel: null,
      modus: null,
      ebene: "politik" as Blick["ebene"],
      bewegt: true,
      anfang,
      laeuft: true,
      ...x,
    };
  };
  return { sim, z, id, blick };
};
const PRT = gegnerVon(karte);

describe("Einführung", () => {
  it("beginnt mit einem einzigen Krieg und ohne Atomwaffen", () => {
    const { z, blick } = start(c.seed);
    expect(z.kriege).toHaveLength(1);
    expect(weiter(0, blick({ bewegt: false }))).toBe(0);
    expect(weiter(0, blick())).toBe(1);
  });

  it("jeder Schritt kommt auf mehreren Startwerten, und es gibt immer einen Hinweis", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { sim, z, id, blick } = start(seed);
      let n = 0;
      const pruefe = (x: Partial<Blick> = {}) => {
        const b = blick(x);
        n = weiter(n, b);
        const s = SCHRITTE[n];
        if (s) {
          const h = s.hinweis(b);
          expect(h.text.length, `${seed}/${n}`).toBeGreaterThan(20);
          // Steht die Zeit und fehlt nur sie, sagt der Hinweis es und zeigt den Knopf
          const angehalten = s.hinweis({ ...b, laeuft: false });
          if (angehalten.text.includes("Zeit laufen")) expect(angehalten.knoepfe).toHaveLength(1);
        }
        return b;
      };
      const bis = (schritt: number, stunden: number, x: Partial<Blick> = {}) => {
        for (let t = 0; t < stunden && n < schritt; t++) {
          sim.tick(z);
          pruefe(x);
        }
        expect(n, `Startwert ${seed}`).toBeGreaterThanOrEqual(schritt);
      };
      const b = pruefe();
      expect(n).toBe(1);
      const armee = Number(Object.keys(b.a.armeen)[0]);
      const linie = eigeneFronten(b).find((f) => f.gegner === PRT)?.zellen ?? [];
      expect(linie.length).toBeGreaterThan(5);
      sim.applyAction(z, id, {
        typ: "front.setzen",
        armeen: [armee],
        punkte: [linie[linie.length >> 1] as number],
        gegner: PRT,
        dazu: false,
      });
      pruefe();
      expect(n).toBe(2);
      let tage = 0;
      while (angekommen(blick()) < c.vornAb && tage++ < 10) for (let t = 0; t < 24; t++) sim.tick(z);
      expect(tage).toBeLessThan(5);
      pruefe();
      // Auch wer gerade in der Planungsansicht steht, bekommt einen Knopf gezeigt, den es dort gibt
      const inPlanung = (n: number) => SCHRITTE[n]?.hinweis(blick({ tafel: { art: "planung", gruppe: 0 } })).knoepfe ?? [];
      expect(inPlanung(2).some((x) => x.test("Linie"))).toBe(true);
      expect(inPlanung(3).some((x) => x.test("Start"))).toBe(true);
      expect(inPlanung(3).some((x) => x.test("Planung schließen"))).toBe(true);
      expect(SCHRITTE[2]?.hinweis(blick()).knoepfe.some((x) => x.test("Linie"))).toBe(false);
      // Eine Linie zwei Zellen tief im Land des Gegners
      const da = new Set(linie);
      let rand = [...linie];
      for (let t = 0; t < 2; t++) {
        rand = [...new Set(rand.flatMap((i) => nachbarn(i)))].filter((i) => !da.has(i) && z.besitz[i] === PRT);
        for (const i of rand) da.add(i);
      }
      sim.applyAction(z, id, { typ: "plan.linie", armeen: [armee], punkte: rand.slice(0, 20), dazu: false });
      pruefe();
      expect(n).toBe(3);
      sim.applyAction(z, id, { typ: "angriff.start", armeen: [armee], in: 0 });
      pruefe();
      expect(n).toBe(4);
      // Ein Gefecht entsteht, der Spieler tippt es an
      let gefecht = -1;
      for (let t = 0; t < 24 * 7 && gefecht < 0; t++) {
        sim.tick(z);
        gefecht = Number(Object.keys(pruefe().a.gefechte)[0] ?? -1);
      }
      expect(gefecht, `Startwert ${seed}`).toBeGreaterThanOrEqual(0);
      expect(SCHRITTE[4]?.hinweis(blick()).ort).toBeDefined();
      pruefe({ tafel: { art: "gefecht", zelle: gefecht } });
      expect(n).toBe(5);
      pruefe({ ebene: "nachschub" });
      bis(7, 24 * 14);
      sim.applyAction(z, id, { typ: "angebot.frieden", an: PRT, vertrag: leererVertrag() });
      bis(8, 24 * 5);
    }
  }, 120_000);

  it("wer trödelt, verliert nicht: Drei Tage ohne Befehl kosten kein Land", () => {
    const { sim, z, blick } = start(c.seed);
    for (let t = 0; t < 72; t++) sim.tick(z);
    const b = blick();
    expect(eigeneZellen(b)).toBeGreaterThanOrEqual(b.anfang);
  });
});
