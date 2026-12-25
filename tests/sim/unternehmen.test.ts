import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { P_BEFEHL, P_START, P_STUNDEN, P_ZIELE, S_ANHALTEN, S_TROTZDEM } from "../../src/shared/operationen.ts";
import { SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { FESSELN } from "../../src/sim/zustand.ts";
import { type Armee, armeen, ausgeglichen, front, haupt, kopie, lauf, nachbarn, ohnePhasen, partie, R, sim, tu, U } from "./hilfe.ts";

const op = (z: Zustand) => z.operationen.at(-1) as Zustand["operationen"][number];
/** Drei russische Armeen mit je zwei Zielen, in drei Phasen */
function dreiPhasen() {
  const f = front();
  const { z, r, id } = f;
  // Die KI hat vor der Übernahme vielleicht schon angegriffen
  tu(z, r, { typ: "angriff.stopp", armeen: id });
  const kiew = haupt("UKR");
  const erstes = nachbarn(kiew).find((i) => z.besitz[i] === U) as number;
  tu(z, r, { typ: "plan.setzen", armeen: id, ziele: [erstes, kiew], haltung: 0, art: 0 });
  tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[id[0]], [id[1]], [id[2]]] });
  const los = () => f.da.slice(0, 3).map((a) => a.los);
  return { ...f, kiew, erstes, o: op(z), n: op(z).id, los };
}

describe("Operation in Phasen", () => {
  it("beginnt nach Zeit, nach Zielen der vorigen Phase und auf Befehl", () => {
    const { z, r, n, o, los, erstes } = dreiPhasen();
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_STUNDEN, 12] });
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 2, beginn: [P_ZIELE, 50] });
    expect(() => tu(z, r, { typ: "operation.beginn", operation: n, phase: 0, beginn: [P_START, 5] })).toThrow("erste Phase");
    tu(z, r, { typ: "operation.start", operation: n, in: 5 });
    lauf(z, 4);
    expect(los()).toEqual([false, false, false]);
    lauf(z, 1);
    expect(los()).toEqual([true, false, false]);
    lauf(z, 11);
    expect(los()).toEqual([true, false, false]);
    lauf(z, 1);
    expect(los()).toEqual([true, true, false]);
    // Eine von zwei Etappen ist die Hälfte. Die dritte Armee rückt danach auf ihr zweites Ziel vor.
    z.besitz[erstes] = R;
    lauf(z, 2);
    expect(o.phasen[1]?.stand).toBeGreaterThanOrEqual(50);
    expect(los()[2]).toBe(true);
    expect(z.staaten[R]?.meldungen.filter((m) => m.text.startsWith("Nordwind: Phase")).length).toBe(3);
  });

  it("wartet auf den Befehl und lässt sich je Phase, im Ganzen und je Armee anhalten", () => {
    const { z, r, n, o, los, id } = dreiPhasen();
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_START, 3] });
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 2, beginn: [P_BEFEHL, 0] });
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 30);
    expect(los()).toEqual([true, true, false]);
    tu(z, r, { typ: "operation.phase", operation: n, phase: 2, los: true });
    lauf(z, 1);
    expect(los()).toEqual([true, true, true]);
    tu(z, r, { typ: "operation.phase", operation: n, phase: 1, los: false });
    lauf(z, 2);
    expect(los()).toEqual([true, false, true]);
    tu(z, r, { typ: "angriff.stopp", armeen: [id[0]] });
    lauf(z, 2);
    expect(los()).toEqual([false, false, true]);
    const ab = o.phasen.map((p) => p.ab);
    tu(z, r, { typ: "operation.halt", operation: n });
    lauf(z, 10);
    expect(los()).toEqual([false, false, false]);
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 1);
    expect(los()).toEqual([true, true, true]);
    expect(o.phasen.map((p) => p.ab)).toEqual(ab.map((x) => x + 10));
  });

  it.each([
    [0, [false, true]],
    [S_TROTZDEM, [true, true]],
    [S_ANHALTEN, [false, false]],
  ] as const)("eine steckende Phase: Einstellung %i", (steckt, [zweite, erste]) => {
    const { z, r, n, o, da, kiew } = dreiPhasen();
    // Die erste Armee kommt nicht vom Fleck
    for (const b of z.brigaden) if (b.armee === da[0]?.id) Object.assign(b, { hand: 1, weg: [] });
    tu(z, r, { typ: "plan.setzen", armeen: [da[0]?.id as number], ziele: [kiew] });
    tu(z, r, { typ: "operation.setzen", operation: n, steckt });
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, spiel.operation.stecktStunden - 1);
    expect([da[0]?.los, da[1]?.los]).toEqual([true, false]);
    lauf(z, 4);
    expect([da[1]?.los, da[0]?.los]).toEqual([zweite, erste]);
    expect(o.halt >= 0).toBe(steckt === S_ANHALTEN);
    expect(z.staaten[R]?.meldungen.some((m) => m.text.includes("kommt nicht voran"))).toBe(true);
  });

  it("endet mit einer Bilanz, wenn alles genommen ist. Wer nur fesselt, hört dann auf", () => {
    const { z, r, n, o, id, da, erstes, kiew } = dreiPhasen();
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [], art: FESSELN });
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 3);
    // Eine Phase ohne Ziele hält die nächste nicht auf
    expect(o.phasen.map((p) => p.stand)[0]).toBe(-1);
    expect(da[1]?.los).toBe(true);
    z.besitz[erstes] = R;
    z.besitz[kiew] = R;
    lauf(z, 3);
    expect(o.bis).toBeGreaterThan(0);
    expect(da.slice(0, 3).some((a) => a.los)).toBe(false);
    expect(o.anteile.map((x) => [x.phase, x.stand])).toEqual([
      [0, -1],
      [1, 100],
      [2, 100],
    ]);
    expect(o.anteile[0]?.name).toBe(da[0]?.name);
    tu(z, r, { typ: "operation.ende", operation: n });
    expect(z.operationen.length).toBe(0);
  });

  it("übersteht aufgelöste Armeen, neue Zuteilung und den Frieden", () => {
    const { z, r, n, o, id, da } = dreiPhasen();
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 2);
    tu(z, r, { typ: "armee.aufloesen", armee: id[1] });
    lauf(z, 1);
    expect(o.phasen.map((p) => p.armeen)).toEqual([[id[0]], [id[2]]]);
    // Wer in eine laufende Phase kommt, greift gleich mit an
    expect(da[2]?.los).toBe(false);
    tu(z, r, { typ: "operation.zuteilen", operation: n, armeen: [id[2]], phase: 0 });
    lauf(z, 1);
    expect([o.phasen.length, da[2]?.los]).toEqual([1, true]);
    // Eine zweite Operation nimmt sich die Armee
    tu(z, r, { typ: "operation.neu", name: "Ostwind", phasen: [[id[2]]] });
    expect(o.phasen.map((p) => p.armeen)).toEqual([[id[0]]]);
    z.kriege = [];
    lauf(z, 2);
    expect(o.bis).toBeGreaterThan(0);
    expect(da[0]?.los).toBe(false);
    expect(op(z).seit).toBe(-1);
  });

  it("prüft, was nicht geht", () => {
    const { z, r, u, n, id } = dreiPhasen();
    expect(() => tu(z, u, { typ: "operation.halt", operation: n })).toThrow("gibt es nicht");
    expect(() => tu(z, r, { typ: "operation.neu", name: "Doppelt", phasen: [[id[0]], [id[0]]] })).toThrow("nur in einer Phase");
    const fremd = armeen(z, "UKR")[0] as Armee;
    expect(() => tu(z, r, { typ: "operation.zuteilen", operation: n, armeen: [fremd.id], phase: 0 })).toThrow("Armee");
    expect(() => tu(z, r, { typ: "operation.phase", operation: n, phase: 0, los: true })).toThrow("läuft gerade nicht");
    expect(() => tu(z, r, { typ: "operation.neu", name: "Lang", phasen: Array.from({ length: 5 }, () => [id[0]]) })).toThrow("Phasen");
    tu(z, r, { typ: "plan.setzen", armeen: id, ziele: [] });
    expect(() => tu(z, r, { typ: "operation.start", operation: n, in: 0 })).toThrow("Angriffsziel");
    expect(sim.viewFor(z, r).operationen[n]?.name).toBe("Nordwind");
    expect(sim.viewFor(z, u).operationen).toEqual({});
  });

  it("gleicher Verlauf nach Speichern, Bilanz stimmt", () => {
    const { z, r, n } = dreiPhasen();
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    const y = kopie(z);
    lauf(z, 24 * 6);
    lauf(y, 24 * 3);
    const x = kopie(y);
    lauf(x, 24 * 3);
    expect(sim.packe(x)).toBe(sim.packe(z));
    expect(ausgeglichen(z)).toBe(true);
  });

  it("alte Spielstände laufen weiter", () => {
    const { z } = partie(["RUS"]);
    const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
    ohnePhasen(o);
    const neu = sim.entpacke(JSON.stringify(o));
    expect([neu.version, neu.operationen]).toEqual([SCHEMA, []]);
    lauf(neu, 3);
  });
});
