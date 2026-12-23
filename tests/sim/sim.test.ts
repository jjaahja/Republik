import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import staaten from "../../src/shared/staaten.json" with { type: "json" };
import { pruefeConfig } from "../../src/sim/config-pruefung.ts";
import { erstelleSim, migriere, type Zustand } from "../../src/sim/index.ts";

const sim = erstelleSim(spiel, staaten);
const mitZwei = () => {
  const z = sim.neueWelt({ seed: 7 });
  const a = sim.applySystem(z, { typ: "beitreten", name: "Anna" }) as string;
  const b = sim.applySystem(z, { typ: "beitreten", name: "Ben" }) as string;
  return { z, a, b };
};

describe("Konfiguration", () => {
  it("ist gültig, und Fehler nennen den Wert und den erlaubten Bereich", () => {
    expect(pruefeConfig(spiel)).toEqual([]);
    const k = structuredClone(spiel) as Record<string, Record<string, unknown>>;
    (k.zeit as Record<string, unknown>).spieltageProStunde = 500;
    (k.zeit as Record<string, unknown>).start = "2026-02-30";
    (k.staaten as Record<string, unknown>).tippfehler = 1;
    const f = pruefeConfig(k).join("\n");
    expect(f).toContain("zeit.spieltageProStunde: ist 500, erlaubt ist 0.1 bis 24");
    expect(f).toContain("zeit.start: muss ein Datum");
    expect(f).toContain("staaten.tippfehler: ist unbekannt");
    expect(() => erstelleSim(k as never, staaten)).toThrow("spiel.config.ts ist ungültig");
  });
  it("geänderte Werte wirken ohne weitere Codeänderung", () => {
    const zuzweit = erstelleSim({ ...spiel, staaten: { spielerJeStaat: 2 }, zeit: { ...spiel.zeit, start: "2027-05-01" } }, staaten);
    const { z, a, b } = mitZwei();
    zuzweit.applyAction(z, a, { typ: "staat", staat: "FRA" });
    zuzweit.applyAction(z, b, { typ: "staat", staat: "FRA" });
    expect(z.spieler[b]?.staat).toBe("FRA");
    expect(zuzweit.neueWelt({ seed: 1 }).start).toBe("2027-05-01");
  });
});

describe("Regeln", () => {
  it("jeder Staat hat nur eine Führung, abgegebene sind wieder frei", () => {
    const { z, a, b } = mitZwei();
    sim.applyAction(z, a, { typ: "staat", staat: "FRA" });
    const vorher = JSON.stringify(z);
    expect(() => sim.applyAction(z, b, { typ: "staat", staat: "FRA" })).toThrow("schon vergeben, an Anna");
    expect(() => sim.applyAction(z, b, { typ: "staat", staat: "QQQ" })).toThrow("gibt es nicht");
    expect(JSON.stringify(z)).toBe(vorher);
    sim.applyAction(z, a, { typ: "staat", staat: null });
    sim.applyAction(z, b, { typ: "staat", staat: "FRA" });
    expect(sim.viewFor(z, a).spieler).toEqual([
      { id: a, name: "Anna", staat: null },
      { id: b, name: "Ben", staat: "FRA" },
    ]);
  });
  it("gleicher Startwert und gleiche Befehle ergeben denselben Zustand", () => {
    const lauf = () => {
      const { z, a } = mitZwei();
      for (let t = 0; t < 1000; t++) {
        sim.tick(z);
        if (t % 97 === 0) sim.applyAction(z, a, { typ: "staat", staat: staaten[t % staaten.length]?.id ?? null });
      }
      return z;
    };
    expect(lauf()).toEqual(lauf());
    expect(lauf().stunde).toBe(1000);
  });
  it("die Sicht enthält nichts Verborgenes", () => {
    const { z, a } = mitZwei();
    expect(Object.keys(sim.viewFor(z, a)).sort()).toEqual(["ich", "regeln", "spieler", "zeit"]);
    expect(JSON.stringify(sim.viewFor(z, a))).not.toMatch(/seed|aktionen/);
  });
  it("nimmt nur eigene Spielstände an", () => {
    const { z } = mitZwei();
    expect(migriere(JSON.parse(JSON.stringify(z)))).toEqual(z);
    for (const x of [null, 5, {}, { version: 2, konten: {}, spieler: {} }, { ...z, version: 99 } as Zustand])
      expect(() => migriere(x)).toThrow();
  });
});
