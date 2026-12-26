import { describe, expect, it } from "vitest";
import { BRIGADEN, FEUER, GRANATEN, KIPPT, PLAN, STELLUNG } from "../../src/shared/gefecht.ts";
import { GES, GRA } from "../../src/sim/zustand.ts";
import { batterienUm, beschiessbar, laufendesFeuer, reichweite, verbrauch } from "../../src/web/feuerlage.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { ausgang, gefechtBei, kurveVon, standBei, wendetext } from "../../src/web/verlaufslage.ts";
import { front, grenze, karte, nachbarn, R, sim, tu, U } from "./hilfe.ts";

describe("Verlauf lesen", () => {
  it("setzt die Kurve aus ihren Stücken zusammen und liest dazwischen ab", () => {
    const a = { verlaeufe: {}, kurven: { "7.0": [0, 50, 6, 80], "7.1": [12, 20], "8.0": [0, 10] } };
    expect(kurveVon(a, 7)).toEqual([
      [0, 50],
      [6, 80],
      [12, 20],
    ]);
    expect(standBei(kurveVon(a, 7), 3)).toBe(65);
    expect(standBei(kurveVon(a, 7), 99)).toBe(20);
    expect(standBei([], 3)).toBe(50);
  });
  it("findet zu Ort und Stunde das richtige Gefecht", () => {
    const x = { von: 1, angriff: true, gegner: 2, genommen: true, wir: 0, sie: 0, wende: [], armeen: [] };
    const a = {
      verlaeufe: {
        1: { ...x, zelle: 5, seit: 10, bis: 20 },
        2: { ...x, zelle: 5, seit: 40, bis: -1 },
        3: { ...x, zelle: 6, seit: 1, bis: 90 },
      },
    };
    expect(gefechtBei(a, 5)).toBe(2);
    expect(gefechtBei(a, 5, 20)).toBe(1);
    expect(gefechtBei(a, 5, 30)).toBe(0);
    expect(gefechtBei(a, 9)).toBe(0);
  });
  it("nennt Gründe aus unserer Sicht", () => {
    expect(wendetext([1, PLAN, -1, 4, 1])).toBe("Vorbereitung aufgebraucht");
    expect(wendetext([1, GRANATEN, -1, 30, 1])).toBe("Granaten knapp, 30 % des Bedarfs");
    expect(wendetext([1, BRIGADEN, -1, -1, 0])).toBe("Der Gegner bekommt Verstärkung");
    expect(wendetext([1, BRIGADEN, 1, 3, 1])).toBe("Verstärkung für uns, jetzt 3 Brigaden");
    expect(wendetext([1, FEUER, -1, -1, 0])).toBe("Der Gegner zieht sein Feuer hier zusammen");
    expect(wendetext([1, KIPPT, 1, STELLUNG, 0])).toBe("Es wendet sich zu uns, vor allem durch die Stellungen");
    expect(wendetext([1, KIPPT, -1, -1, 0])).toBe("Es wendet sich gegen uns");
    // Kein Grund bleibt ohne Text, und nirgends steht ein unbekannter Wert
    for (let g = 0; g <= KIPPT; g++)
      for (const r of [1, -1])
        for (const eigen of [0, 1]) {
          if (g >= GRANATEN && g < KIPPT && (g - GRANATEN) % 2) continue;
          const text = wendetext([1, g, r, eigen || g < 2 ? 40 : -1, eigen]);
          expect(text, `${g}/${r}/${eigen}`).not.toBe("");
          if (g !== GRANATEN && g !== 7 && g !== 11) expect(text).not.toContain("-1");
        }
    expect(ausgang({ angriff: false, genommen: true }, 20)).toEqual(["Der Gegner hat die Stelle genommen", "verloren", false]);
    // Wer einen aussichtsreichen Angriff selbst anhält, ist nicht gescheitert
    expect(ausgang({ angriff: true, genommen: false }, 78).slice(1)).toEqual(["abgebrochen", null]);
    expect(ausgang({ angriff: true, genommen: false }, 30).slice(1)).toEqual(["gescheitert", false]);
  });
});

describe("Feuer zusammenziehen in der Oberfläche", () => {
  it("rechnet Reichweite, Geschütze und Verbrauch wie die Simulation", () => {
    const { z, r, da: alle } = front();
    const armee = alle[0] as (typeof alle)[number];
    const { id } = armee;
    const hier = grenze(z, R, U);
    const ziel = nachbarn(hier).find((i) => z.besitz[i] === U) as number;
    const brigaden = z.brigaden.filter((b) => b.armee === id);
    for (const b of brigaden) Object.assign(b, { ort: hier, weg: [], lage: 0, kampf: -99 });
    const v = () => sim.viewFor(z, r);
    const bild = () => ({ k: karte, a: v(), seiten: seitenVon(karte, v()) });
    expect(reichweite(karte, ziel).get(hier)).toBe(1);
    expect(beschiessbar(bild(), ziel)).toBe(true);
    expect(beschiessbar(bild(), hier)).toBe(false);
    const st = batterienUm(bild(), ziel).find((y) => y.id === id);
    const rohre = brigaden.reduce((m, b) => m + b.mat[GES], 0);
    const granaten = brigaden.reduce((m, b) => m + b.mat[GRA], 0);
    expect(st?.rohre).toBeGreaterThan(rohre * 0.97);
    expect(st?.rohre).toBeLessThan(rohre * 1.03);
    expect(Math.abs((st?.granaten ?? 0) / granaten - 1)).toBeLessThan(0.03);
    tu(z, r, { typ: "armee.feuer", armeen: [id], ziel, stunden: 6 });
    expect(laufendesFeuer(v()).get(ziel)).toEqual({ armeen: [id], bis: z.stunde + 6 });
    // Eine Stunde Feuer verschießt, was die Tafel ankündigt
    const soll = verbrauch(st ? [st] : [], 1);
    for (const b of brigaden) b.vorrat = 1;
    const vorher = brigaden.reduce((m, b) => m + b.mat[GRA], 0);
    const nachher = structuredClone(z);
    sim.tick(nachher);
    const ist = vorher - nachher.brigaden.filter((b) => b.armee === id).reduce((m, b) => m + b.mat[GRA], 0);
    expect(ist).toBeGreaterThan(0);
    expect(ist).toBeLessThan(soll * 1.1);
  });
});
