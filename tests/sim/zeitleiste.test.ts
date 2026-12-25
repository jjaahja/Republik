import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { P_BEFEHL, P_START, P_STUNDEN, P_ZIELE } from "../../src/shared/operationen.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { FESSELN } from "../../src/sim/zustand.ts";
import { anteilVon, striche, type Verschiebung, zeitleiste } from "../../src/web/zeitleiste.ts";
import { front, haupt, lauf, nachbarn, sim, tu, U } from "./hilfe.ts";

const TAGE = [3, 6] as const;
/** Drei Armeen in drei Phasen, die dritte fesselt nur */
function plan() {
  const f = front();
  const { z, r, id } = f;
  tu(z, r, { typ: "angriff.stopp", armeen: id });
  const kiew = haupt("UKR");
  const erstes = nachbarn(kiew).find((i) => z.besitz[i] === U) as number;
  tu(z, r, { typ: "plan.setzen", armeen: [id[0], id[1]], ziele: [erstes, kiew], haltung: 0, art: 0 });
  tu(z, r, { typ: "plan.setzen", armeen: [id[2]], ziele: [], haltung: 0, art: FESSELN });
  tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[id[0]], [id[1]], [id[2]]] });
  const n = z.operationen.at(-1)?.id as number;
  const leiste = (neu?: Verschiebung) => {
    const a = sim.viewFor(z, r) as Ansicht;
    return zeitleiste(
      a.operationen[n] as Ansicht["operationen"][string],
      a,
      () => TAGE,
      () => 0,
      neu,
    );
  };
  return { ...f, n, leiste, kiew, erstes };
}

describe("Zeitleiste einer Operation", () => {
  it("reiht die Phasen nach ihren Bedingungen und kennzeichnet, was nur geschätzt ist", () => {
    const { z, r, n, leiste } = plan();
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_STUNDEN, 48] });
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 2, beginn: [P_ZIELE, 50] });
    const l = leiste();
    const [a, b, c] = l.phasen;
    expect(a?.von).toBe(z.stunde);
    expect([a?.frueh, a?.spaet]).toEqual([z.stunde + 72, z.stunde + 144]);
    expect(b?.von).toBe(z.stunde + 48);
    // Halbe Ziele nach der halben mittleren Dauer von 4,5 Tagen
    expect(c?.von).toBe(z.stunde + 48 + 54);
    expect([a, b, c].map((p) => p?.geschaetzt)).toEqual([false, false, true]);
    expect(l.zeilen.map((x) => x.art)).toEqual(["angriff", "angriff", "fesselt"]);
    expect(l.zeilen[2]?.spaet).toBeGreaterThanOrEqual(b?.spaet as number);
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_BEFEHL, 0] });
    expect(leiste().phasen.map((p) => p.geschaetzt)).toEqual([false, true, true]);
  });

  it("zeigt beim Ziehen, wie es aussähe, und danach genau das, was die Simulation übernimmt", () => {
    const { z, r, n, id, leiste } = plan();
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_START, 24] });
    const gezogen = leiste({ phase: 1, stunden: 96 });
    expect(gezogen.phasen[1]?.von).toBe(z.stunde + 96);
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_START, 96] });
    expect(leiste()).toEqual(gezogen);
    const armee = leiste({ armee: id[0], stunden: 12 });
    expect(armee.zeilen[0]?.von).toBe(z.stunde + 12);
    expect(armee.zeilen[0]?.versatz).toBe(12);
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], start: [1, 12, 0] });
    expect(leiste()).toEqual(armee);
  });

  it("der angezeigte Beginn ist der, an dem die Armeen wirklich losschlagen", () => {
    const { z, r, n, da, id, leiste } = plan();
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_START, 12] });
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], start: [1, 6, 0] });
    tu(z, r, { typ: "operation.start", operation: n, in: 6 });
    const soll = leiste().zeilen.map((x) => x.von);
    const ist = [-1, -1];
    for (let t = 0; t < 40; t++) {
      lauf(z, 1);
      ist.forEach((x, i) => {
        if (x < 0 && da[i]?.los) ist[i] = z.stunde;
      });
    }
    for (const i of [0, 1]) expect(Math.abs((ist[i] as number) - (soll[i] as number))).toBeLessThanOrEqual(1);
    const l = leiste();
    expect(l.zeilen[0]?.echt?.fertig).toBe(false);
    expect(l.zeilen[0]?.echt?.bis).toBe(z.stunde);
    expect(l.zeilen[0]?.versatz).toBe(0);
  });

  it("zeigt Rückstand, genommene Ziele und Armeen ohne Plan", () => {
    const { z, r, n, id, erstes, leiste } = plan();
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], ziele: [] });
    expect(leiste().zeilen[1]?.art).toBe("ohne");
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 2);
    z.besitz[erstes] = z.staaten.indexOf(z.staaten[z.armeen.find((a) => a.id === id[0])?.staat as number] as never);
    lauf(z, 2);
    const a = sim.viewFor(z, r) as Ansicht;
    expect(anteilVon(a, id[0])).toBeCloseTo(0.5);
    const spaet = leiste().zeilen[0]?.spaet as number;
    const o = a.operationen[n] as Ansicht["operationen"][string];
    const spaeter = zeitleiste(o, { ...a, zeit: { ...a.zeit, stunde: spaet + 48 } }, () => TAGE);
    expect(spaeter.zeilen[0]?.hinten).toBe(48);
    expect(spaeter.phasen[0]?.spaet).toBe(spaet + 48);
  });

  it("setzt höchstens so viele Teilstriche, wie Platz haben", () => {
    for (const tage of [3, 10, 45, 200, 900]) {
      const l = striche({ von: 100, bis: 100 + tage * 24 }, 4);
      expect(l.length).toBeLessThanOrEqual(tage > 360 ? 10 : 5);
      expect(l.length).toBeGreaterThan(1);
      expect((l[1] as number) - (l[0] as number)).toBeGreaterThanOrEqual(24);
    }
    expect(spiel.grenzen.phasenJeOperation).toBeGreaterThan(1);
  });
});
