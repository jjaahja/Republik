/** Prüft die gebaute Karte auf Zusammenhang und an bekannten Orten. */
import { describe, expect, it } from "vitest";
import { leseKarte } from "../../scripts/karte/lesen.ts";
import staaten from "../../src/shared/staaten.json" with { type: "json" };
import { breite, GELAENDE, KEIN_NACHBAR, laenge } from "../../src/shared/karte.ts";
import { grenzen, staatsfarben, Umrisse } from "../../src/web/globus/netz.ts";

const k = leseKarte();
const bei = (b: number, l: number) => {
  let best = 0;
  let min = 1e9;
  for (let i = 0; i < k.n; i++) {
    const d = (breite(k, i) - b) ** 2 + ((laenge(k, i) - l) * Math.cos((b * Math.PI) / 180)) ** 2;
    if (d < min) {
      min = d;
      best = i;
    }
  }
  const r = k.regionen[k.region[best] as number];
  return {
    region: r?.name,
    recht: k.staaten[r?.staat ?? -1]?.id,
    macht: k.staaten[k.kontrolle[best] as number]?.id,
    gelaende: GELAENDE[k.gelaende[best] as number]?.name,
    zelle: best,
  };
};

describe("Karte", () => {
  it("Nachbarschaft und Wege gelten in beide Richtungen", () => {
    let fehler = 0;
    for (let i = 0; i < k.n; i++)
      for (let e = 0; e < 6; e++) {
        const n = k.nachbarn[i * 6 + e] as number;
        if (n === KEIN_NACHBAR) {
          if (((k.strasse[i] as number) | (k.schiene[i] as number) | (k.fluss[i] as number)) & (1 << e)) fehler++;
          continue;
        }
        let r = -1;
        for (let f = 0; f < 6; f++) if (k.nachbarn[n * 6 + f] === i) r = f;
        if (r < 0) fehler++;
        else
          for (const f of [k.strasse, k.fern, k.schiene, k.fluss])
            if ((((f[i] as number) >> e) & 1) !== (((f[n] as number) >> r) & 1)) fehler++;
      }
    expect(fehler).toBe(0);
  });
  it("alle Verweise sind gültig, jeder Staat hat Land und eine Hauptstadtzelle", () => {
    expect(k.region.every((r) => r < k.regionen.length)).toBe(true);
    expect(k.kontrolle.every((s) => s < k.staaten.length)).toBe(true);
    expect(k.zellEcken.every((e) => e < k.ecken.length / 3)).toBe(true);
    const mitLand = new Set(k.kontrolle);
    expect(k.staaten.filter((s, i) => !mitLand.has(i) || k.kontrolle[s.haupt] !== i).map((s) => s.name)).toEqual([]);
    expect(k.staaten.map((s) => s.id)).toEqual(staaten.map((s) => s.id));
    expect(k.staaten.length).toBeGreaterThan(190);
    expect(k.regionen.every((r) => r.name && r.bev >= 0)).toBe(true);
  });
  it("Einwohner je Staat stimmen mit der Summe der Zellen überein", () => {
    const summe = new Float64Array(k.staaten.length);
    k.bev.forEach((b, i) => {
      const s = k.regionen[k.region[i] as number]?.staat ?? 0;
      summe[s] = (summe[s] as number) + b;
    });
    for (const [i, s] of k.staaten.entries())
      if (s.bev > 1e6) expect(Math.abs((summe[i] as number) / s.bev - 1), s.name).toBeLessThan(0.02);
    expect(summe.reduce((a, b) => a + b, 0)).toBeGreaterThan(7.9e9);
  });
  it("bekannte Orte liegen richtig", () => {
    expect(bei(48.14, 11.58)).toMatchObject({ region: "Bayern", macht: "DEU" });
    expect(bei(47.0, 11.0).gelaende).toBe("Gebirge");
    expect(bei(24, 5).gelaende).toBe("Wüste");
    expect(bei(-5, -63).gelaende).toBe("Wald");
    expect(bei(72, -40)).toMatchObject({ macht: "DNK", gelaende: "Eis" });
    expect(bei(50.45, 30.5)).toMatchObject({ recht: "UKR", macht: "UKR" });
    expect(bei(48.0, 37.8)).toMatchObject({ recht: "UKR", macht: "RUS" });
    expect(bei(44.95, 34.1)).toMatchObject({ recht: "UKR", macht: "RUS" });
    expect(bei(22.32, 114.17)).toMatchObject({ macht: "CHN" });
  });
  it("Nachbarstaaten haben nie dieselbe Farbe, geglättete Ecken bleiben nah am Original", () => {
    const f = staatsfarben(k);
    let gleich = 0;
    for (let i = 0; i < k.n; i++)
      for (let e = 0; e < 6; e++) {
        const n = k.nachbarn[i * 6 + e] as number;
        if (n !== KEIN_NACHBAR && k.kontrolle[n] !== k.kontrolle[i] && f[k.kontrolle[n] as number] === f[k.kontrolle[i] as number])
          gleich++;
      }
    expect(gleich).toBe(0);
    const p = new Umrisse(k, k.kontrolle).ecken;
    let weit = 0;
    for (let i = 0; i < p.length; i++) weit = Math.max(weit, Math.abs((p[i] as number) - (k.ecken[i] as number)));
    expect((weit / 32767) * 6371).toBeLessThan(25);
    expect(grenzen(k, k.kontrolle, p).n).toBeGreaterThan(10_000);
  });

  it("glättet nach einer Eroberung nur örtlich und kommt zum selben Ergebnis", () => {
    const besitz = k.kontrolle.slice();
    const u = new Umrisse(k, besitz);
    const start = bei(48.5, 37.5).zelle;
    for (let runde = 0; runde < 4; runde++) {
      const zellen = new Set([start + runde]);
      for (const i of [...zellen, ...zellen])
        for (let e = 0; e < 6; e++) {
          const n = k.nachbarn[i * 6 + e] as number;
          if (n !== KEIN_NACHBAR) zellen.add(n);
        }
      for (const i of zellen) besitz[i] = runde % 2 ? (k.kontrolle[start] as number) : k.staaten.findIndex((s) => s.id === "RUS");
      u.aendere([...zellen]);
    }
    expect(u.ecken).toEqual(new Umrisse(k, besitz).ecken);
  });
});
