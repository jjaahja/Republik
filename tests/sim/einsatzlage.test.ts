import { describe, expect, it, vi } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { E_LUFT, E_SCHLAG, E_SEE, type Einsatz, LAEUFT, P_START, P_ZIELE, VORBEI, WARTET } from "../../src/shared/operationen.ts";
import { schlagdauer, zoneVon } from "../../src/sim/einsatz.ts";
import type { Ansicht, Zustand } from "../../src/sim/index.ts";
import { Lage } from "../../src/sim/lage.ts";
import { DROHNE, HERRSCHAFT, JET, LANDUNG, UEBERLEGENHEIT, UNTERSTUETZUNG, Z_DEPOT } from "../../src/sim/zustand.ts";
import {
  einsatzWarnungen,
  freieWaffen,
  gefuehrt,
  geschwaderFuer,
  leererEinsatz,
  luftzoneVon,
  planzeichen,
  schlagzeit,
  strandzeit,
  warnungen,
} from "../../src/web/einsatzlage.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { type Verschiebung, zeitleiste } from "../../src/web/zeitleiste.ts";
import { front, haupt, karte, lauf, nr, partie, R, sim, tu } from "./hilfe.ts";

// Die Zeichen der Karte entstehen beim Laden, Node kennt keine Pfade
vi.hoisted(() => vi.stubGlobal("Path2D", class {}));
const kiew = haupt("UKR");
const NICHTS = { wer: [] as number[], zone: -1, ziel: -1, folgt: 0, n: [0, 0, 0] as [number, number, number] };
function plan() {
  const f = front();
  const { z, r, id } = f;
  tu(z, r, { typ: "angriff.stopp", armeen: id });
  tu(z, r, { typ: "plan.setzen", armeen: [id[0], id[1]], ziele: [kiew], haltung: 0, art: 0 });
  tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[id[0]], [id[1]]] });
  const o = z.operationen.at(-1) as Zustand["operationen"][number];
  const sicht = () => {
    const a = sim.viewFor(z, r) as Ansicht;
    return { k: karte, a, seiten: seitenVon(karte, a) };
  };
  const plane = (x: Partial<typeof NICHTS> & { art: number; auftrag: number; nach?: number; phase?: number; einsatz?: number }) => {
    tu(z, r, { typ: "operation.einsatz", operation: o.id, phase: 0, einsatz: 0, nach: 0, ...NICHTS, ...x });
    return o.phasen.flatMap((p) => p.einsaetze).at(-1) as Einsatz;
  };
  const leiste = (neu?: Verschiebung) => {
    const s = sicht();
    return zeitleiste(
      s.a.operationen[o.id] as Ansicht["operationen"][string],
      s.a,
      () => [3, 6],
      () => 0,
      neu,
      { vorlauf: (e) => (e.art === E_SCHLAG ? schlagzeit(s, e.ziel, e.n).stunden : 0), strand: (n) => strandzeit(s, n) },
    );
  };
  return { ...f, o, sicht, plane, leiste, zone: karte.zone[kiew] as number };
}

describe("Einsätze in der Oberfläche", () => {
  it("rechnet Flugzeit und Luftzone wie die Simulation", () => {
    const { z, id, sicht } = plan();
    const s = sicht();
    const l = new Lage(sim.rahmen, z);
    for (const ziel of [kiew, ...sim.rahmen.netz.depots.filter((c) => z.besitz[c] === nr("UKR"))].slice(0, 12))
      for (const n of [
        [10, 0, 0],
        [0, 10, 0],
        [0, 0, 5],
        [50, 20, 5],
      ])
        expect(schlagzeit(s, ziel, n).stunden).toBe(schlagdauer(l, R, ziel, n));
    for (const n of id) expect(luftzoneVon(s, n)).toBe(zoneVon(l, z.armeen.find((a) => a.id === n) as Zustand["armeen"][number]));
  });

  it("der angezeigte Einschlag ist der wirkliche, auch wenn er später kommt als geplant", () => {
    const { z, r, o, plane, leiste } = plan();
    const frueh = plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [20, 0, 0] });
    plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [20, 0, 0], nach: 30 });
    tu(z, r, { typ: "operation.start", operation: o.id, in: 0 });
    const soll = leiste().einsaetze;
    expect(soll[0]?.spaeter).toBeGreaterThan(0);
    expect(soll[1]?.spaeter).toBe(0);
    const ist = [-1, -1];
    for (let t = 0; t < 40; t++) {
      lauf(z, 1);
      o.phasen[0]?.einsaetze.forEach((e, i) => {
        if (e.stand === VORBEI && (ist[i] as number) < 0) ist[i] = z.stunde;
      });
    }
    for (const i of [0, 1]) expect(Math.abs((ist[i] as number) - (soll[i]?.da as number))).toBeLessThanOrEqual(1);
    expect(leiste().einsaetze[0]?.da).toBe(frueh.ab);
  });

  it("zeigt beim Ziehen, was die Simulation danach übernimmt", () => {
    const { z, r, o, plane, leiste, zone, sicht } = plan();
    const wer = geschwaderFuer(sicht(), UEBERLEGENHEIT, zone, new Set())
      .slice(0, 2)
      .map(([n]) => n);
    expect(wer.length).toBe(2);
    const e = plane({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone, wer, phase: 1 });
    tu(z, r, { typ: "operation.beginn", operation: o.id, phase: 1, beginn: [P_START, 48] });
    const gezogen = leiste({ einsatz: e.id, stunden: 18 });
    expect(gezogen.einsaetze[0]?.von).toBe(z.stunde + 66);
    tu(z, r, {
      typ: "operation.einsatz",
      operation: o.id,
      phase: 1,
      einsatz: e.id,
      ...NICHTS,
      nach: 18,
      art: E_LUFT,
      auftrag: UEBERLEGENHEIT,
      zone,
      wer,
    });
    const danach = leiste();
    expect(danach.einsaetze.map((x) => [x.von, x.da, x.bis])).toEqual(gezogen.einsaetze.map((x) => [x.von, x.da, x.bis]));
  });

  it("warnt vor fehlenden Waffen, zu großer Entfernung und zu wenig Zeit", () => {
    const { z, r, o, plane, sicht } = plan();
    const stand = z.staaten[R]?.lager as number[];
    stand[DROHNE] = 60;
    const w = (x: Parameters<typeof leererEinsatz>[0], phase = 0) => {
      const s = sicht();
      return einsatzWarnungen(s, s.a.operationen[o.id] as Ansicht["operationen"][string], phase, leererEinsatz(x), 0, R).join(" ");
    };
    const schlag = { art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, nach: 100 };
    expect(w({ ...schlag, n: [50, 0, 0] })).toBe("");
    plane({ ...schlag, n: [40, 0, 0] });
    expect(freieWaffen(sicht().a, R)[0]).toBe(20);
    expect(w({ ...schlag, n: [50, 0, 0] })).toContain("Es fehlen 30 Angriffsdrohnen");
    expect(w({ ...schlag, ziel: haupt("AUS"), n: [0, 0, 1] })).toContain("Zu weit");
    expect(w({ ...schlag, nach: 0, n: [5, 0, 0] })).toContain("Beginnt ihr sofort");
    tu(z, r, { typ: "operation.beginn", operation: o.id, phase: 1, beginn: [P_ZIELE, 100] });
    expect(w({ ...schlag, nach: 0, n: [5, 0, 0] }, 1)).toContain("erst mit der Phase");
    const fern = z.geschwader.find((g) => g.staat === R && g.art === JET);
    expect(w({ art: E_LUFT, auftrag: UEBERLEGENHEIT, zone: karte.zone[haupt("AUS")], wer: [fern?.id as number] })).toContain("reicht bis");
  });

  it("nennt die Operation, die ein Geschwader führt, und zeigt sie auf der Karte", () => {
    const { z, r, o, plane, zone, id, sicht } = plan();
    const wer = geschwaderFuer(sicht(), UNTERSTUETZUNG, zone, new Set())
      .slice(0, 1)
      .map(([n]) => n);
    const e = plane({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, wer, folgt: id[0] });
    plane({ art: E_SCHLAG, auftrag: Z_DEPOT, ziel: kiew, n: [5, 0, 0], nach: 200, phase: 1 });
    const alle = { art: "operation", id: o.id } as const;
    expect(planzeichen(sicht(), alle, "staaten").map((x) => [x.text, x.gewaehlt])).toEqual([
      ["Phase 1: Unterstützung", true],
      ["Phase 2: Fernschlag", true],
    ]);
    expect(planzeichen(sicht(), { ...alle, phase: 1 }, "staaten").map((x) => x.gewaehlt)).toEqual([false, true]);
    expect(planzeichen(sicht(), null, "staaten")).toEqual([]);
    expect(planzeichen(sicht(), null, "luft").length).toBe(2);
    tu(z, r, { typ: "operation.start", operation: o.id, in: 0 });
    lauf(z, 2);
    expect(e.stand).toBe(LAEUFT);
    const { a } = sicht();
    expect(gefuehrt(a, E_LUFT, wer[0] as number, a.geschwader[wer[0] as number]?.hand ?? 0)).toBe("von der Operation Nordwind");
  });

  it("eine Landung zeigt sammeln, übersetzen und Strand, und warnt ohne Seeherrschaft", () => {
    const { z, ids } = partie(["JPN", "NZL"]);
    const [j] = ids as [string];
    const [J, N] = [nr("JPN"), nr("NZL")];
    z.kriege.push({ ...(z.kriege[0] as Zustand["kriege"][number]), id: ++z.zaehler, a: [J], b: [N] });
    const a = z.armeen.find((x) => x.staat === J) as Zustand["armeen"][number];
    const strand = sim.rahmen.see.kueste.find((i) => z.besitz[i] === N) as number;
    tu(z, j, { typ: "plan.setzen", armeen: [a.id], art: LANDUNG, ziele: [strand] });
    tu(z, j, { typ: "operation.neu", name: "Welle", phasen: [[a.id]] });
    const n = z.operationen.at(-1)?.id as number;
    const sicht = () => {
      const v = sim.viewFor(z, j) as Ansicht;
      return { k: karte, a: v, seiten: seitenVon(karte, v) };
    };
    const s = sicht();
    const o = s.a.operationen[n] as Ansicht["operationen"][string];
    const w = strandzeit(s, a.id);
    expect(w?.aufSee).toBe(false);
    expect(w?.uebersetzen).toBeGreaterThan(spiel.bewegung.seeLadenStunden + spiel.see.landungStunden);
    const { zeilen } = zeitleiste(o, s.a, () => null, undefined, undefined, { vorlauf: () => 0, strand: () => w });
    expect(zeilen[0]?.strand?.see).toBe(z.stunde + (w?.sammeln ?? 0));
    expect(zeilen[0]?.strand?.land).toBe(z.stunde + (w?.sammeln ?? 0) + (w?.uebersetzen ?? 0));
    expect(warnungen(s, o, J).join()).toContain("nicht. Plane eine Flotte ein");
    const zone = karte.seezone[strand] as number;
    const flotte = z.flotten.find((f) => f.staat === J && f.schiffe.some((x) => x > 0)) as Zustand["flotten"][number];
    tu(z, j, {
      typ: "operation.einsatz",
      operation: n,
      phase: 0,
      einsatz: 0,
      nach: 0,
      ...NICHTS,
      art: E_SEE,
      auftrag: HERRSCHAFT,
      zone,
      wer: [flotte.id],
    });
    const t = sicht();
    expect(t.a.operationen[n]?.phasen[0]?.einsaetze[0]?.stand).toBe(WARTET);
    expect(warnungen(t, t.a.operationen[n] as Ansicht["operationen"][string], J)).toEqual([]);
  });
});
