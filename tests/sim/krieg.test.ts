import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { KEIN_NACHBAR } from "../../src/shared/karte.ts";
import type { Zustand } from "../../src/sim/index.ts";
import { armeen, heer, karte, lauf, nr, partie, sim, tu } from "./hilfe.ts";

const haupt = (id: string) => karte.staaten[nr(id)]?.haupt ?? -1;
const ausgeglichen = (z: Zustand, s = sim) =>
  s
    .bilanz(z)
    .flat()
    .every((x) => x === 0);

describe("Landkrieg", () => {
  it("die Materialbilanz geht nach jeder Spielstunde exakt auf, auch mit Befehlen aller Art", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const [r, u] = ids as [string, string];
    for (const a of armeen(z, "RUS").filter((x) => x.auftrag === "front")) {
      tu(z, r, { typ: "armee.ziel", armee: a.id, ziel: haupt("UKR") });
      tu(z, r, { typ: "armee.haltung", armee: a.id, haltung: 2 });
      tu(z, r, { typ: "armee.los", armee: a.id, los: true });
    }
    for (let t = 1; t <= 480; t++) {
      sim.tick(z);
      if (t === 30) tu(z, u, { typ: "brigade.aufstellen", vorlage: 1, zahl: 3, armee: 0 });
      if (t === 60) {
        const ruhig = heer(z, "UKR").filter((b) => b.kampf < 0 && b.lage === 0);
        tu(z, u, { typ: "brigade.umruesten", brigaden: ruhig.slice(0, 5).map((b) => b.id), vorlage: 3 });
        tu(z, u, { typ: "brigade.aufloesen", brigaden: ruhig.slice(5, 8).map((b) => b.id) });
        tu(z, u, { typ: "ruestung.linien", linien: [10, 10, 10, 10, 40, ...new Array(12).fill(5)] });
      }
      if (!ausgeglichen(z)) throw new Error(`Bilanz stimmt in Stunde ${t} nicht`);
      for (const b of z.brigaden)
        if (b.menschen < 0 || b.mat.some((x) => x < 0 || !Number.isInteger(x))) throw new Error(`Brigade ${b.id} ist unmöglich`);
    }
    expect(z.staaten[nr("RUS")]?.gefallen).toBeGreaterThan(1000);
    expect(z.staaten[nr("UKR")]?.bilanz.verbraucht[4]).toBeGreaterThan(10000);
  });

  it("drei Schritte genügen: Front zuweisen, Ziel wählen, angreifen", () => {
    const { z, ids } = partie(["POL"]);
    const id = ids[0] as string;
    tu(z, id, { typ: "krieg.erklaeren", an: nr("BLR") });
    expect(() => tu(z, id, { typ: "krieg.erklaeren", an: nr("BLR") })).toThrow("läuft schon");
    for (const a of armeen(z, "POL")) {
      tu(z, id, { typ: "armee.auftrag", armee: a.id, auftrag: "front", anker: haupt("BLR"), gegner: nr("BLR"), abstand: 0 });
      tu(z, id, { typ: "armee.ziel", armee: a.id, ziel: haupt("BLR") });
      expect(() => tu(z, id, { typ: "armee.los", armee: a.id, los: true })).toThrow("erst, wenn Krieg herrscht");
    }
    lauf(z, spiel.diplomatie.vorlaufStunden + 1);
    // Russland und Belarus sind verbündet und ziehen gemeinsam, Polens Verbündete greifen nicht mit an
    const w = z.kriege.find((x) => x.angreifer === nr("POL"));
    expect(w?.b).toContain(nr("RUS"));
    expect(w?.a).toEqual([nr("POL")]);
    for (const a of armeen(z, "POL")) tu(z, id, { typ: "armee.los", armee: a.id, los: true });
    const vorher = z.besitz.slice();
    lauf(z, 24 * 14);
    let gewonnen = 0;
    for (let i = 0; i < karte.n; i++) if (vorher[i] === nr("BLR") && z.besitz[i] === nr("POL")) gewonnen++;
    expect(gewonnen).toBeGreaterThan(3);
    expect(Object.keys(sim.viewFor(z, id).besitz).length).toBeGreaterThanOrEqual(gewonnen);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("eine eingekesselte Brigade geht verloren, und ihr Material ist als Verlust verbucht", () => {
    const { z } = partie(["RUS", "UKR"]);
    const U = nr("UKR");
    const R = nr("RUS");
    const b = heer(z, "UKR").find((x) => [0, 1, 2, 3, 4, 5].every((e) => karte.nachbarn[x.ort * 6 + e] !== KEIN_NACHBAR));
    if (!b) throw new Error("keine Brigade");
    // Rundum besetzt und am Ende der Kräfte
    for (const x of z.brigaden) if (x !== b && x.staat === U && x.ort === b.ort) x.ort = haupt("UKR");
    for (let e = 0; e < 6; e++) {
      const m = karte.nachbarn[b.ort * 6 + e] as number;
      for (const x of z.brigaden) if (x.ort === m && x.staat === U) x.ort = haupt("UKR");
      z.besitz[m] = R;
    }
    Object.assign(b, { orga: 0.11, hand: 1 });
    const an = heer(z, "RUS").slice(0, 6);
    for (const x of an) Object.assign(x, { ort: karte.nachbarn[b.ort * 6], weg: [b.ort], hand: 1, orga: 1 });
    const verloren = z.staaten[U]?.bilanz.verloren[3] ?? 0;
    const geschuetze = b.mat[3];
    lauf(z, 12);
    expect(z.brigaden).not.toContain(b);
    expect((z.staaten[U]?.bilanz.verloren[3] ?? 0) - verloren).toBeGreaterThanOrEqual(geschuetze);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("abgeschnittene Truppen hungern, versorgte nicht", () => {
    const { z } = partie(["RUS", "UKR"]);
    const b = heer(z, "RUS").find((x) => x.armee === 0 || x.posten >= 0);
    if (!b) throw new Error("keine Brigade");
    const kaliningrad = heer(z, "RUS");
    lauf(z, 48);
    const an = kaliningrad.filter((x) => x.versorgt > 0.3);
    expect(an.length).toBeGreaterThan(kaliningrad.length / 2);
    // Eine Zelle mitten in der Ukraine ohne Verbindung
    Object.assign(b, { ort: haupt("UKR"), hand: 1, weg: [], vorrat: 1 });
    z.besitz[haupt("UKR")] = nr("RUS");
    for (const x of heer(z, "UKR")) if (x.ort === haupt("UKR")) x.ort = haupt("POL");
    lauf(z, 24);
    expect(b.vorrat).toBeLessThan(0.95);
  });
});
