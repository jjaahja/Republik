import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { baueNach, spielConfig, spieleDurch } from "../../src/probe/planspiel.ts";
import { E_LUFT, E_SCHLAG, LAEUFT, P_BEFEHL, P_STUNDEN, VORBEI } from "../../src/shared/operationen.ts";
import type { Zustand } from "../../src/sim/index.ts";
import { zoneVon } from "../../src/sim/einsatz.ts";
import { ENDE } from "../../src/shared/vorgaben.ts";
import { umkreis } from "../../src/sim/feuer.ts";
import { FEIND, Lage } from "../../src/sim/lage.ts";
import { reicht } from "../../src/sim/luft.ts";
import { UNTERSTUETZUNG, Z_DEPOT } from "../../src/sim/zustand.ts";
import { fasse, type Lauf, planbild, schattierung, unterschiede } from "../../src/web/planspiel.ts";
import { armeen, haupt, karte, kopie, partie, R, sim, tu, U } from "./hilfe.ts";

const kurz = spielConfig({ ...spiel, planspiel: { ...spiel.planspiel, tage: 3 } });
function plan() {
  const { z, ids } = partie(["RUS", "UKR"]);
  const [r] = ids as [string, string];
  for (let i = 0; i < 48; i++) sim.tick(z);
  const da = armeen(z, "RUS")
    .filter((a) => a.auftrag === "front")
    .slice(0, 2)
    .map((a) => a.id) as [number, number];
  tu(z, r, { typ: "angriff.stopp", armeen: armeen(z, "RUS").map((a) => a.id) });
  tu(z, r, { typ: "plan.setzen", armeen: da, ziele: [haupt("UKR")], haltung: 1, art: 0 });
  tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[da[0]], [da[1]]] });
  const o = z.operationen.at(-1) as Zustand["operationen"][number];
  return { z, r, da, o, n: o.id };
}
const laufe = (a: ReturnType<typeof sim.viewFor>, n: number, nr = 0): Lauf => {
  const g = spieleDurch(sim, kurz, a, n, nr);
  for (;;) {
    const x = g.next();
    if (x.done) return x.value;
  }
};

describe("Planspiel: Nachbau", () => {
  it("baut nur nach, was die Ansicht zeigt", () => {
    const { z, r, n } = plan();
    const a = sim.viewFor(z, r);
    // Alles, was Russland nicht sehen kann: Pläne, Vorräte und Kampffähigkeit der Ukraine
    const y = kopie(z);
    for (const b of y.brigaden) if (b.staat === U) Object.assign(b, { orga: 0.3, vorrat: 0.1 });
    for (const x of y.armeen) if (x.staat === U) Object.assign(x, { ziel: haupt("RUS"), los: true, art: 1 });
    Object.assign(y.staaten[U] as object, { reserve: 5, lager: (y.staaten[U]?.lager ?? []).map(() => 1) });
    y.zufall = 12345;
    const b = sim.viewFor(y, r);
    expect(b).toEqual(a);
    expect(baueNach(sim, kurz, b, 3)).toEqual(baueNach(sim, kurz, a, 3));
    expect(laufe(b, n)).toEqual(laufe(a, n));
  });

  it("übernimmt die eigenen Truppen und Pläne genau, der Gegner ist in jedem Lauf anders", () => {
    const { z, r, n } = plan();
    const a = sim.viewFor(z, r);
    const [x, y] = [1, 2].map((s) => baueNach(sim, kurz, a, s)) as [Zustand, Zustand];
    const eigen = (q: Zustand) => q.brigaden.filter((b) => b.staat === R).map((b) => [b.id, b.ort, b.menschen, b.armee]);
    expect(eigen(x)).toEqual(eigen(z));
    expect(eigen(y)).toEqual(eigen(z));
    expect(x.operationen.map((o) => o.id)).toEqual([n]);
    expect(x.stunde).toBe(z.stunde);
    const fremd = (q: Zustand) => q.brigaden.filter((b) => b.staat === U).map((b) => [b.ort, b.menschen]);
    expect(fremd(x).length).toBeGreaterThan(10);
    expect(fremd(x)).not.toEqual(fremd(y));
  });

  it("ändert die Ansicht nicht und beginnt eine Phase auf Befehl von selbst", () => {
    const { z, r, n } = plan();
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_BEFEHL, 0] });
    const a = sim.viewFor(z, r);
    const vorher = structuredClone(a);
    const l = laufe(a, n);
    expect(a).toEqual(vorher);
    expect(l.phasen.map((p) => p.begonnen)).toEqual([true, true]);
    expect(l.verluste).toBeGreaterThan(0);
  });
});

describe("Planspiel: Einsätze", () => {
  it("spielt Geschwader und Fernschläge mit, ein anderer Plan gibt ein anderes Ergebnis", () => {
    const { z, r, n, da } = plan();
    const ohne = laufe(sim.viewFor(z, r), n);
    const { wer: jets, zone } = (() => {
      const l = new Lage(sim.rahmen, z);
      const x = zoneVon(l, z.armeen.find((a) => a.id === da[0]) as Zustand["armeen"][number]);
      return { zone: x, wer: z.geschwader.filter((g) => g.staat === R && reicht(l, g, x)).map((g) => g.id) };
    })();
    const leer = { typ: "operation.einsatz", operation: n, phase: 0, einsatz: 0, ziel: -1, zone: -1, folgt: 0 } as const;
    tu(z, r, { ...leer, art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, folgt: da[0], wer: jets.slice(0, 5), n: [0, 0, 0], nach: 0 });
    tu(z, r, { ...leer, art: E_SCHLAG, auftrag: Z_DEPOT, ziel: haupt("UKR"), wer: [], n: [200, 40, 10], nach: 12 });
    const a = sim.viewFor(z, r);
    expect(laufe(a, n)).not.toEqual(ohne);
    const y = baueNach(sim, kurz, a, 1);
    const o = y.operationen.find((x) => x.id === n) as Zustand["operationen"][number];
    o.seit = y.stunde;
    for (let i = 0; i < 24; i++) sim.tick(y);
    expect(o.phasen[0]?.einsaetze.map((e) => e.stand)).toEqual([LAEUFT, VORBEI]);
    expect(o.phasen[0]?.einsaetze[1]?.bilanz[0]).toBe(250);
    expect(y.geschwader.filter((g) => g.hand === 2).length).toBe(Math.min(5, jets.length));
  });
});

describe("Planspiel: Feuer und Vorgaben", () => {
  it("spielt Feuerbefehl, Vorbereitungsfeuer auf eine Stelle und Vorgaben mit", () => {
    const { z, r, n, da } = plan();
    const l = new Lage(sim.rahmen, z);
    // Irgendeine feindliche Zelle in Reichweite der ersten Armee
    const weit = (l.jeArmee.get(da[0]) ?? []).flatMap((b) => [...umkreis(l, b.ort).keys()]);
    const ort = weit.find((i) => l.darf(R, i) === FEIND);
    expect(ort).toBeDefined();
    tu(z, r, { typ: "armee.vorgabe", armeen: [da[0]], vorgabe: { abloesen: 60, verluste: 5, dann: ENDE, granaten: 10 } });
    tu(z, r, { typ: "armee.feuer", armeen: [da[0]], ziel: ort as number, stunden: 24 });
    tu(z, r, { typ: "plan.setzen", armeen: [da[1]], feuer: 24, feuerort: ort as number });
    const y = baueNach(sim, kurz, sim.viewFor(z, r), 1);
    for (const id of da) {
      const [echt, bau] = [z, y].map((q) => q.armeen.find((a) => a.id === id)) as [Zustand["armeen"][number], Zustand["armeen"][number]];
      for (const f of ["feuer", "feuerort", "feuerziel", "feuerende", "feuerBis", "vorgabe", "ruhtBis"] as const)
        expect(bau[f]).toEqual(echt[f]);
    }
    // Das Feuer läuft im Nachbau wirklich und endet von selbst
    const granaten = () => y.brigaden.filter((b) => b.armee === da[0]).reduce((s, b) => s + (b.mat[4] as number), 0);
    const vorher = granaten();
    for (let i = 0; i < 6; i++) sim.tick(y);
    expect(granaten()).toBeLessThan(vorher);
    for (let i = 0; i < 24; i++) sim.tick(y);
    expect(y.armeen.find((a) => a.id === da[0])?.feuerziel).toBe(-1);
    expect(laufe(sim.viewFor(z, r), n).phasen).toHaveLength(2);
  });
});

describe("Planspiel: Ergebnis", () => {
  const l = (stand: number, tag: number, verluste: number, zellen: [number, number][], offen: [number, number][] = []): Lauf => ({
    gewonnen: zellen,
    verloren: [[9, 0b100]],
    phasen: [{ stand, tag, begonnen: true }],
    verluste,
    offen,
  });
  const laeufe = [
    l(100, 1.2, 100, [
      [1, 0b110],
      [2, 0b100],
    ]),
    l(100, 2, 200, [[1, 0b111]]),
    l(40, -1, 300, [[1, 0b100]], [[0, 7]]),
    l(
      0,
      -1,
      400,
      [],
      [
        [0, 8],
        [0, 7],
      ],
    ),
  ];

  it("zählt Erfolge, Tage, Gelände und wo es hängt", () => {
    const f = fasse(laeufe, 3);
    expect(f.phasen).toEqual([{ beginnt: 4, gelingt: 2, tage: [1.2, 2], stecktVor: [7, 2] }]);
    expect(f.gelaende).toEqual([-1, 1]);
    const s = spiel.planspiel.verlustSpanne;
    expect(f.verluste).toEqual([100 / s, 400 * s]);
    // Zwei Zellen am selben Ort zählen je Lauf einmal
    expect(fasse(laeufe, 3, () => "Charkiw").phasen[0]?.stecktVor?.[1]).toBe(2);
  });

  it("schattiert nach Häufigkeit am gewählten Tag", () => {
    expect([...schattierung(laeufe, 1, 10)]).toEqual([0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect([...schattierung(laeufe, 3, 10)]).toEqual([0, 3, 1, 0, 0, 0, 0, 0, 0, 8]);
    expect([...schattierung([], 3, 3)]).toEqual([0, 0, 0]);
  });

  it("nennt, was sich zwischen zwei Fassungen geändert hat", () => {
    const { z, r, n, da } = plan();
    const bild = () => {
      const a = sim.viewFor(z, r);
      return planbild(karte, a.operationen[n] as (typeof a.operationen)[string], a);
    };
    const alt = bild();
    expect(unterschiede(alt, bild())).toEqual([]);
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_STUNDEN, 36] });
    tu(z, r, { typ: "plan.setzen", armeen: [da[0]], ziele: [haupt("UKR")], haltung: 2, art: 0, feuer: 24 });
    const text = unterschiede(alt, bild()).join(" ");
    expect(text).toContain("Phase 2 beginnt 36 Stunden nach der vorigen");
    expect(text).toContain("24 Stunden Vorbereitungsfeuer, vorher 0");
    expect(text).toContain("Haltung entschlossen, vorher normal");
    expect(text).not.toContain("andere Ziele");
    // Vorgaben der Gruppe und der Armee, Vorbereitungsfeuer auf eine Stelle
    const davor = bild();
    tu(z, r, { typ: "armee.vorgabe", armeen: [da[1]], vorgabe: { abloesen: -1, verluste: 10, dann: ENDE, granaten: 30 } });
    tu(z, r, { typ: "plan.setzen", armeen: [da[0]], feuerort: haupt("UKR") });
    const saetze = unterschiede(davor, bild()).join(" ");
    expect(saetze).toContain("Vorbereitungsfeuer auf Kiew, vorher auf die ganze Front");
    expect(saetze).toContain("Verlustgrenze 10 %, vorher wie üblich");
    expect(saetze).toContain("an der Verlustgrenze Angriff beenden, vorher Pause machen");
    expect(saetze).toContain("Granatenreserve 30 %, vorher wie üblich");
    const schlag = { typ: "operation.einsatz", operation: n, phase: 0, einsatz: 0, nach: 24, art: E_SCHLAG, auftrag: Z_DEPOT } as const;
    const menge = { ziel: haupt("UKR"), wer: [], zone: -1, folgt: 0, n: [20, 0, 0] as [number, number, number] };
    const ohne = bild();
    tu(z, r, { ...schlag, ...menge });
    const mit = bild();
    expect(unterschiede(ohne, mit)).toEqual(["Mit Fernschlag auf Kiew in Phase 1, vorher ohne."]);
    expect(unterschiede(mit, ohne)).toEqual(["Ohne Fernschlag auf Kiew."]);
    const einsatz = Number(Object.keys(mit.einsaetze)[0]);
    tu(z, r, { ...schlag, ...menge, einsatz, nach: 30, n: [30, 0, 0] });
    expect(unterschiede(mit, bild())).toEqual([
      "Fernschlag auf Kiew: Einschlag 30 Stunden nach dem Beginn von Phase 1, vorher nach 24 Stunden.",
      "Fernschlag auf Kiew: Depot: 30 Angriffsdrohnen, vorher Depot: 20 Angriffsdrohnen.",
    ]);
  });
});
