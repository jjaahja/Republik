import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { pruefeConfig } from "../../src/sim/config-pruefung.ts";
import { erstelleSim, SCHEMA, T } from "../../src/sim/index.ts";
import { armeen, HEERE, heer, karte, lauf, nr, partie, sim, tu } from "./hilfe.ts";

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
    expect(() => erstelleSim(k as never, karte, HEERE)).toThrow("spiel.config.ts ist ungültig");
  });
  it("geänderte Werte wirken ohne weitere Codeänderung", () => {
    const anders = erstelleSim({ ...spiel, staaten: { spielerJeStaat: 2 }, zeit: { ...spiel.zeit, start: "2027-05-01" } }, karte, HEERE);
    const { z, ids } = partie(["FRA", "ESP"]);
    anders.applyAction(z, ids[1] as string, { typ: "staat", staat: "FRA" });
    expect(z.spieler[ids[1] as string]?.staat).toBe("FRA");
    expect(anders.neueWelt({ seed: 1 }).start).toBe("2027-05-01");
  });
});

describe("Partie", () => {
  it("zwei Partien im selben Prozess teilen sich die Simulation und beeinflussen sich nicht", () => {
    const welt = (seed: number) => partie(["TUR", "SYR"], "dauerwelt", seed);
    const krieg = (w: ReturnType<typeof welt>) => tu(w.z, w.ids[0], { typ: "krieg.erklaeren", an: nr("SYR") });
    const allein = [1, 2].map((seed) => {
      const w = welt(seed);
      krieg(w);
      lauf(w.z, 24 * 8);
      return sim.packe(w.z);
    });
    const beide = [1, 2].map(welt);
    for (const w of beide) krieg(w);
    for (let t = 0; t < 24 * 8; t++) for (const w of beide) sim.tick(w.z);
    expect(beide.map((w) => sim.packe(w.z))).toEqual(allein);
    expect(allein[0]).not.toBe(allein[1]);
  });
  it("jeder Staat hat nur eine Führung, abgegebene sind wieder frei", () => {
    const { z, ids } = partie(["FRA"]);
    const ben = sim.applySystem(z, { typ: "beitreten", name: "Ben" }) as string;
    const vorher = sim.packe(z);
    expect(() => tu(z, ben, { typ: "staat", staat: "FRA" })).toThrow("schon vergeben, an Spieler 1");
    expect(() => tu(z, ben, { typ: "staat", staat: "QQQ" })).toThrow("gibt es nicht");
    expect(() => sim.applySystem(z, { typ: "beitreten", name: "BEN" })).toThrow("schon");
    expect(sim.packe(z)).toBe(vorher);
    tu(z, ids[0], { typ: "staat", staat: null });
    tu(z, ben, { typ: "staat", staat: "FRA" });
    expect(sim.viewFor(z, ben).ich.staat).toBe("FRA");
  });
  it("beginnt mit der politischen Lage von 2026, und alle Heere stehen im eigenen Land", () => {
    const z = sim.neueWelt({ seed: 1 });
    expect(z.kriege.map((w) => [w.a, w.b])).toEqual([[[nr("RUS")], [nr("UKR")]]]);
    expect(z.buende.some((b) => b.mitglieder.includes(nr("DEU")) && b.mitglieder.includes(nr("POL")))).toBe(true);
    for (const b of z.brigaden) expect(z.besitz[b.ort]).toBe(b.staat);
    expect(heer(z, "DEU").length).toBe((HEERE.DEU?.brigaden ?? []).reduce((a, x) => a + x, 0));
    expect(armeen(z, "RUS").filter((a) => a.auftrag === "front").length).toBeGreaterThan(5);
  });
  it("endet nach der eingestellten Zeit und wird gewertet", () => {
    const kurz = erstelleSim({ ...spiel, zeit: { ...spiel.zeit, abendTage: 10 } }, karte, HEERE);
    const z = kurz.neueWelt({ seed: 1, art: "spielabend" });
    const id = kurz.applySystem(z, { typ: "beitreten", name: "Anna" }) as string;
    kurz.applyAction(z, id, { typ: "staat", staat: "CHE" });
    lauf(z, 300, kurz);
    expect(z.stunde).toBe(240);
    expect(() => kurz.applyAction(z, id, { typ: "ruestung.stab", an: false })).toThrow("beendet");
    expect(kurz.viewFor(z, id).wertung[0]).toMatchObject({ staat: nr("CHE"), punkte: 100 });
  });
});

describe("Speichern", () => {
  it("gleicher Startwert und gleiche Befehle ergeben denselben Zustand, auch mit Neustart mitten im Gefecht", () => {
    const spielen = (neustart: boolean) => {
      let { z, ids } = partie(["RUS", "UKR"]);
      for (const a of armeen(z, "RUS").slice(0, 3)) {
        tu(z, ids[0], { typ: "armee.ziel", armee: a.id, ziel: karte.staaten[nr("UKR")]?.haupt ?? 0 });
        tu(z, ids[0], { typ: "armee.los", armee: a.id, los: true });
      }
      let imGefecht = 0;
      for (let t = 0; t < 240; t++) {
        sim.tick(z);
        if (t % 10 !== 7) continue;
        if (z.brigaden.some((b) => b.kampf === z.stunde)) imGefecht++;
        if (neustart) z = sim.entpacke(sim.packe(z));
      }
      expect(imGefecht).toBeGreaterThan(0);
      return sim.packe(z);
    };
    const a = spielen(false);
    expect(spielen(false)).toBe(a);
    expect(spielen(true)).toBe(a);
  });
  it("hebt Spielstände aus Phase 0 an und behält Uhr, Spieler und Staaten", () => {
    const alt = {
      version: 1,
      seed: 3,
      start: "2026-01-01",
      stunde: 500,
      zaehler: 9,
      spieler: { s1: { id: "s1", name: "Anna", staat: "FRA", aktionen: ["abcdefgh"] } },
    };
    const z = sim.entpacke(JSON.stringify(alt));
    expect(z.version).toBe(SCHEMA);
    expect(z.stunde).toBe(500);
    expect(sim.viewFor(z, "s1").ich.staat).toBe("FRA");
    expect(new Set([...z.brigaden.map((b) => b.id), 9]).size).toBe(z.brigaden.length + 1);
    lauf(z, 48);
    expect(
      sim
        .bilanz(z)
        .flat()
        .every((x) => x === 0),
    ).toBe(true);
  });
  it("nimmt nur eigene Spielstände an und bleibt klein genug für eine Zeile", () => {
    const { z } = partie(["FRA"]);
    for (const x of [null, 5, {}, { version: 2, konten: {}, spieler: {} }, { version: 99, stunde: 1, spieler: {} }])
      expect(() => sim.entpacke(JSON.stringify(x))).toThrow();
    expect(sim.packe(z).length).toBeLessThan(1_000_000);
  });
});

describe("Sicht", () => {
  it("zeigt fremde Truppen nur geschätzt und nur in Reichweite", () => {
    const { z, ids } = partie(["DEU", "UKR", "CHL"]);
    lauf(z, 30);
    const d = sim.viewFor(z, ids[0] as string);
    const u = sim.viewFor(z, ids[1] as string);
    const c = sim.viewFor(z, ids[2] as string);
    // Eigene Truppen vollständig, fremde nie als eigene Brigade
    expect(Object.keys(d.truppen).length).toBe(heer(z, "DEU").length);
    const eigene = new Set(heer(z, "DEU").map((b) => String(b.id)));
    expect(Object.keys(d.truppen).every((id) => eigene.has(id))).toBe(true);
    // Verbündete genau, unbeteiligte fremde Heere gar nicht
    expect(Object.values(d.fremde).some((x) => x[1] === nr("POL"))).toBe(true);
    expect(Object.values(d.fremde).some((x) => x[1] === nr("CHN"))).toBe(false);
    // Die Ukraine sieht vor sich Russen, aber längst nicht alle
    const russen = Object.values(u.fremde).filter((x) => x[1] === nr("RUS"));
    expect(russen.length).toBeGreaterThan(5);
    expect(russen.length).toBeLessThan(new Set(heer(z, "RUS").map((b) => b.ort)).size);
    expect(Object.values(c.fremde).some((x) => x[1] === nr("RUS") || x[1] === nr("UKR"))).toBe(false);
  });
  it("verrät weder Startwert noch fremde Lager, Pläne, Verluste oder Aktions-IDs", () => {
    const { z, ids } = partie(["UKR", "RUS"]);
    const [u, r] = ids as [string, string];
    const a = armeen(z, "RUS").find((x) => x.auftrag === "front");
    tu(z, r, { typ: "armee.name", armee: a?.id ?? 0, name: "Geheimer Hammer" });
    lauf(z, 24 * 10);
    const s = sim.viewFor(z, u);
    const text = JSON.stringify(s);
    expect(text).not.toMatch(/seed|zufall|aktionen|Geheimer Hammer|sichtungen|bilanz|bewegung/);
    expect(Object.keys(s.armeen).every((id) => armeen(z, "UKR").some((x) => String(x.id) === id))).toBe(true);
    expect(s.heer?.lager).toEqual(z.staaten[nr("UKR")]?.lager);
    // Punkte anderer ohne deren Verluste, denn die wären sonst ablesbar
    const punkte = (von: string) => sim.viewFor(z, von).spieler.find((x) => x.id === r)?.punkte ?? 0;
    expect(z.staaten[nr("RUS")]?.gefallen).toBeGreaterThan(0);
    expect(punkte(u)).toBeGreaterThan(punkte(r));
  });
  it("ohne Staat sieht man nur, was öffentlich ist", () => {
    const { z } = partie([]);
    const id = sim.applySystem(z, { typ: "beitreten", name: "Gast" }) as string;
    const s = sim.viewFor(z, id);
    expect([s.truppen, s.fremde, s.armeen, s.meldungen]).toEqual([{}, {}, {}, {}]);
    expect(s.heer).toBeNull();
    expect(s.welt.kriege.length).toBe(1);
  });
  it("die Zeilen der eigenen Truppen passen zur Beschreibung", () => {
    const { z, ids } = partie(["DEU"]);
    const b = heer(z, "DEU")[0];
    const t = sim.viewFor(z, ids[0] as string).truppen[b?.id ?? 0] as number[];
    expect(t.length).toBe(Object.keys(T).length);
    expect([t[T.ort], t[T.menschen], t[T.geschuetze], t[T.orga]]).toEqual([b?.ort, b?.menschen, b?.mat[3], 100]);
  });
});
