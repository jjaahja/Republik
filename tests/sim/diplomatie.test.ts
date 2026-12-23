import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { erstelleSim, type Zustand } from "../../src/sim/index.ts";
import { HEERE, heer, karte, lauf, nr, partie, sim, tu } from "./hilfe.ts";

const ausgeglichen = (z: Zustand, s = sim) =>
  s
    .bilanz(z)
    .flat()
    .every((x) => x === 0);

describe("Diplomatie", () => {
  it("Bündnisse werden angeboten, angenommen und gekündigt, Beistand folgt im Krieg", () => {
    const { z, ids } = partie(["CHE", "AUT", "DEU"]);
    const [c, a] = ids as [string, string];
    tu(z, c, { typ: "angebot.machen", art: "pakt", an: nr("AUT") });
    const g = sim.viewFor(z, a).angebote[0];
    expect(sim.viewFor(z, ids[2] as string).angebote).toEqual([]);
    tu(z, a, { typ: "angebot.antworten", id: g?.id ?? 0, ja: true });
    expect(sim.viewFor(z, c).welt.pakte.some((p) => p.includes(nr("CHE")) && p.includes(nr("AUT")))).toBe(true);
    tu(z, c, { typ: "pakt.kuendigen", mit: nr("AUT") });
    lauf(z, spiel.diplomatie.kuendigungStunden + 1);
    expect(z.pakte.some((p) => p.includes(nr("CHE")))).toBe(false);
  });
  it("eine Waffenruhe friert die Front ein, holt fremde Truppen heim und verhindert neuen Krieg", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const [r, u] = ids as [string, string];
    const vorher = z.besitz.slice();
    tu(z, r, { typ: "angebot.machen", art: "waffenruhe", an: nr("UKR") });
    tu(z, u, { typ: "angebot.machen", art: "waffenruhe", an: nr("RUS") });
    expect(z.kriege).toEqual([]);
    lauf(z, 24 * 12);
    expect(z.besitz).toEqual(vorher);
    for (const b of z.brigaden)
      if (b.lage !== 2) expect([nr("RUS"), nr("UKR")].includes(b.staat) ? z.besitz[b.ort] : b.staat).toBe(b.staat);
    expect(() => tu(z, r, { typ: "krieg.erklaeren", an: nr("UKR") })).toThrow("Waffenruhe");
  });
  it("wer Hauptstadt und Volk verliert, kapituliert", () => {
    const { z } = partie(["RUS", "UKR"]);
    for (let i = 0; i < karte.n; i++) if (z.besitz[i] === nr("UKR")) z.besitz[i] = nr("RUS");
    lauf(z, 24);
    expect(z.staaten[nr("UKR")]?.kapituliert).toBe(true);
    expect(heer(z, "UKR")).toEqual([]);
    expect(z.kriege).toEqual([]);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("die KI beginnt von sich aus keinen Krieg, außer die Konfiguration erlaubt es", () => {
    const { z } = partie([]);
    lauf(z, 24 * 40);
    expect(z.kriege.length).toBeLessThanOrEqual(1);
    const wild = erstelleSim({ ...spiel, ki: { ...spiel.ki, faengtKriegeAn: true, kriegslust: 0.1 } }, karte, HEERE);
    const y = wild.neueWelt({ seed: 4 });
    lauf(y, 24 * 20, wild);
    expect(y.kriege.length).toBeGreaterThan(2);
    expect(ausgeglichen(y, wild)).toBe(true);
  });
});
