import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { aktionSchema } from "../../src/shared/aktionen.ts";
import { armeen, heer, karte, lauf, nr, partie, sim, tu } from "./hilfe.ts";

const haupt = (id: string) => karte.staaten[nr(id)]?.haupt ?? -1;

describe("Befehle", () => {
  it("lehnt Unmögliches ab, ohne etwas zu ändern", () => {
    const { z, ids } = partie(["FRA", "DEU"]);
    const [f] = ids as [string];
    const fremde = armeen(z, "DEU")[0]?.id ?? 0;
    const eigene = armeen(z, "FRA")[0]?.id ?? 0;
    const vorher = sim.packe(z);
    const nein: [Parameters<typeof tu>[2], string][] = [
      [{ typ: "armee.los", armee: fremde, los: true }, "gibt es nicht mehr"],
      [{ typ: "brigade.marsch", brigaden: [heer(z, "DEU")[0]?.id ?? 0], ziel: haupt("FRA") }, "gibt es nicht mehr"],
      [{ typ: "brigade.marsch", brigaden: [heer(z, "FRA")[0]?.id ?? 0], ziel: haupt("CHE") }, "kein Durchmarschrecht"],
      [{ typ: "armee.auftrag", armee: eigene, auftrag: "front", anker: 0, gegner: nr("CHN"), abstand: 0 }, "keine gemeinsame Grenze"],
      [{ typ: "armee.ziel", armee: eigene, ziel: haupt("CHE") }, "Frontabschnitt"],
      [{ typ: "krieg.erklaeren", an: nr("DEU") }, "zur Allianz"],
      [{ typ: "krieg.erklaeren", an: 250 }, "gibt es nicht"],
      [{ typ: "angebot.machen", art: "waffenruhe", an: nr("CHE") }, "kein Krieg"],
      [{ typ: "vorlage.speichern", id: 0, name: "Leer", bat: [0, 0, 0, 2, 0, 0, 0] }, "Kampfbataillon"],
      [{ typ: "vorlage.speichern", id: 0, name: "Riesig", bat: [9, 9, 0, 0, 0, 0, 0] }, "Bataillone"],
      [{ typ: "vorlage.loeschen", id: 1 }, "noch benutzt"],
      [{ typ: "ruestung.linien", linien: new Array(17).fill(0) }, "Mindestens eine"],
      [{ typ: "brigade.aufstellen", vorlage: 1, zahl: 50, armee: 0 }, "aufgestellt werden"],
    ];
    for (const [a, grund] of nein) expect(() => tu(z, f, a), JSON.stringify(a)).toThrow(grund);
    expect(sim.packe(z)).toBe(vorher);
  });
  it("Wer die Verteilung des Stabs übernimmt und eine Linie ändert, wird nicht abgelehnt", () => {
    const { z, ids } = partie(["FRA"]);
    const [f] = ids as [string];
    const linien = new Array(25).fill(0).map((_, i) => (i < 4 ? 12.3 : 0));
    const a = { typ: "ruestung.linien", linien: linien.map((x, i) => (i === 4 ? 40 : x)) } as const;
    expect(v.safeParse(aktionSchema, a).success).toBe(true);
    tu(z, f, a);
    expect(z.staaten[nr("FRA")]?.linien).toEqual(a.linien);
    for (const x of [-1, 101, Number.NaN]) expect(v.safeParse(aktionSchema, { ...a, linien: [x, ...linien.slice(1)] }).success).toBe(false);
  });
  it("Brigaden marschieren von Hand und lassen sich dem General zurückgeben", () => {
    const { z, ids } = partie(["DEU"]);
    const b = heer(z, "DEU")[0];
    if (!b) throw new Error("keine Brigade");
    const ziel = haupt("POL");
    tu(z, ids[0], { typ: "brigade.marsch", brigaden: [b.id], ziel });
    lauf(z, 24 * 6);
    expect(b.ort).toBe(ziel);
    tu(z, ids[0], { typ: "brigade.freigeben", brigaden: [b.id] });
    lauf(z, 24 * 8);
    expect(z.besitz[b.ort]).toBe(nr("DEU"));
  });
  it("Truppen kommen über See zu einem Verbündeten", () => {
    const { z, ids } = partie(["USA"]);
    const b = heer(z, "USA")[0];
    if (!b) throw new Error("keine Brigade");
    tu(z, ids[0], { typ: "brigade.marsch", brigaden: [b.id], ziel: haupt("DEU") });
    let aufSee = false;
    for (let t = 0; t < 24 * 60 && b.ort !== haupt("DEU"); t++) {
      sim.tick(z);
      aufSee ||= b.lage === 2;
      // Der Befehl gilt bis zum Hafen, danach geht es von Hand weiter
      if (b.lage === 0 && !b.weg.length && t % 24 === 0) tu(z, ids[0], { typ: "brigade.marsch", brigaden: [b.id], ziel: haupt("DEU") });
    }
    expect(aufSee).toBe(true);
    expect(b.ort).toBe(haupt("DEU"));
  });
});
