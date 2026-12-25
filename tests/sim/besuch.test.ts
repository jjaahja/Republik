import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { langeWeg, leseBesuch, standVon, wichtigeMeldungen } from "../../src/web/besuch.ts";
import { karte, lauf, nr, partie, sim, tu } from "./hilfe.ts";

describe("Lagebericht", () => {
  it("vergleicht Gelände, Verluste und Meldungen mit dem letzten Besuch", () => {
    const { z, ids } = partie(["RUS"]);
    const sicht = () => sim.viewFor(z, ids[0] as string);
    const alt = standVon(karte, sicht());
    if (!alt) throw new Error("kein Stand");
    expect(alt.zellen).toBe(z.besitz.filter((x) => x === nr("RUS")).length);
    lauf(z, 96);
    const neu = standVon(karte, sicht());
    expect(neu?.stunde).toBe(alt.stunde + 96);
    expect(neu?.gefallen).toBeGreaterThan(alt.gefallen);
    const l = wichtigeMeldungen(sicht(), alt);
    expect(l.length).toBeLessThanOrEqual(spiel.lagebericht.meldungen);
    expect(l.every((m) => m.id > alt.meldung)).toBe(true);
    expect(l.map((m) => m.id)).toEqual(l.map((m) => m.id).sort((x, y) => y - x));
  });
  it("erscheint erst nach langer Pause", () => {
    const alt = { staat: "RUS", stunde: 100, zellen: 1, gefallen: 1, meldung: 1 };
    const [welt, abend] = spiel.lagebericht.abStunden as [number, number];
    expect(langeWeg(alt, 100 + welt - 1, false)).toBe(false);
    expect(langeWeg(alt, 100 + welt, false)).toBe(true);
    expect(langeWeg(alt, 100 + abend - 1, true)).toBe(false);
  });
  it("Fremdes oder Kaputtes im Speicher zählt nicht", () => {
    const { z, ids } = partie(["RUS"]);
    tu(z, ids[0], { typ: "vertretung", an: false });
    lauf(z, 2);
    const jetzt = standVon(karte, sim.viewFor(z, ids[0] as string));
    if (!jetzt) throw new Error("kein Stand");
    expect(leseBesuch(JSON.stringify(jetzt), jetzt)).toEqual(jetzt);
    for (const x of [null, "", "{", "[]", "3", '{"staat":"RUS"}', JSON.stringify({ ...jetzt, staat: "UKR" })])
      expect(leseBesuch(x, jetzt)).toBeNull();
    // Von vorn begonnen: Die Partie ist jünger als der gemerkte Stand
    expect(leseBesuch(JSON.stringify({ ...jetzt, stunde: 500 }), jetzt)).toBeNull();
  });
});
