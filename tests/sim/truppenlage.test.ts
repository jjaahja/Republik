/** Vorschau, Kampfgruppen und Eingreifen: Die Oberfläche bekommt nur die Ansicht und muss trotzdem dasselbe sagen wie die Simulation. */
import { describe, expect, it } from "vitest";
import { G, T } from "../../src/sim/sichtfelder.ts";
import { eingriffVon } from "../../src/web/eingriff.ts";
import { freierPlatz, lebende, leseGruppen, nummerVon } from "../../src/web/kampfgruppen.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { bildwege, marschbild, marschtext, truppenbefehle } from "../../src/web/truppenlage.ts";
import { front, heer, karte as k, kopie, lauf, nachbarn, R, sim, tu, U } from "./hilfe.ts";

function lage() {
  const f = front();
  const { z } = f;
  const eigen = (i: number) => nachbarn(i).filter((m) => z.besitz[m] === R);
  const ziel = [...z.besitz.keys()].find((i) => z.besitz[i] === U && eigen(i).length >= 3) as number;
  for (const x of [...heer(z, "UKR"), ...heer(z, "RUS")]) Object.assign(x, { weg: [], hand: 1, orga: 1, vorrat: 1 });
  const bild = () => {
    const a = sim.viewFor(z, f.r);
    return { k, a, seiten: seitenVon(k, a) };
  };
  return { ...f, ziel, tore: eigen(ziel), bild };
}
const weit = (von: number, ringe: number, z: { besitz: ArrayLike<number> }) => {
  let l = [von];
  const da = new Set(l);
  for (let i = 0; i < ringe; i++) {
    l = l.flatMap(nachbarn).filter((x) => z.besitz[x] === R && !da.has(x));
    for (const x of l) da.add(x);
  }
  return l;
};

describe("Vorschau eines Marschs", () => {
  it("zeigt denselben Weg und dieselbe Ankunft wie die Simulation", () => {
    const { z, r, bild } = lage();
    lauf(z, 1);
    const br = heer(z, "RUS").filter((b) => b.bereit <= z.stunde && !b.weg.length);
    let geprueft = 0;
    let summe = 0;
    for (let i = 0; i < 400 && geprueft < 25; i += 7) {
      const b = br[i % br.length] as (typeof br)[0];
      const ziel = weit(b.ort, 3 + (i % 4), z)[0];
      if (ziel === undefined) continue;
      const m = marschbild(bild(), [b.id], ziel);
      if (m.grund || !m.dabei) continue;
      const probe = kopie(z);
      tu(probe, r, { typ: "brigade.marsch", brigaden: [b.id], ziel });
      const da = () => probe.brigaden.find((x) => x.id === b.id);
      expect([b.ort, ...(da()?.weg ?? [])]).toEqual(m.wege.get(b.id));
      let h = 0;
      while (da()?.ort !== ziel && h < 400) {
        sim.tick(probe);
        h++;
      }
      expect(Math.abs(h - m.stunden[1])).toBeLessThanOrEqual(Math.max(3, m.stunden[1] * 0.35));
      summe += (h - m.stunden[1]) / m.stunden[1];
      geprueft++;
    }
    expect(geprueft).toBeGreaterThan(10);
    expect(Math.abs(summe / geprueft)).toBeLessThan(0.12);
  });
  it("zeigt bei gemeinsamen Angriffen genau die Wege, die der Server verteilt", () => {
    const { z, r, ziel, tore, bild } = lage();
    const hinten = weit(tore[0] as number, 2, z)[0] as number;
    const br = heer(z, "RUS").slice(0, 7);
    for (const b of br) b.ort = hinten;
    const ids = br.map((b) => b.id);
    const m = marschbild(bild(), ids, ziel, { zusammen: true });
    expect(m.seiten).toBeGreaterThan(1);
    tu(z, r, { typ: "brigade.marsch", brigaden: ids, ziel, zusammen: true });
    for (const b of z.brigaden.filter((x) => ids.includes(x.id))) expect([hinten, ...b.weg]).toEqual(m.wege.get(b.id));
    expect(marschtext(bild(), m, { zusammen: true }).join(" ")).toMatch(
      /^Angriff auf .*Alle bereit in .*Richtungen, alle zugleich.*Aussicht \d+ bis \d+ %/,
    );
    expect(bildwege(k, m).every((w) => w.vorschau)).toBe(true);
  });
  it("nennt den Grund, statt einen Befehl anzubieten, der scheitert", () => {
    const { z, tore, bild } = lage();
    const b = heer(z, "RUS")[0] as ReturnType<typeof heer>[0];
    const pol = [...z.besitz.keys()].find((i) => k.staaten[z.besitz[i] as number]?.id === "POL") as number;
    expect(marschbild(bild(), [b.id], pol).grund).toMatch(/kein Durchmarschrecht/);
    expect(marschbild(bild(), [b.id], tore[0] as number, { zusammen: true }).grund).toMatch(/nur gegen feindliches Gebiet/);
    b.bereit = z.stunde + 50;
    expect(marschbild(bild(), [b.id], tore[0] as number).grund).toMatch(/gerade nicht marschieren/);
  });
  it("verspricht hinter der Front keine Aussicht und sagt, warum", () => {
    const { z, ziel, tore, bild } = lage();
    const b = heer(z, "RUS")[0] as ReturnType<typeof heer>[0];
    b.ort = tore[0] as number;
    const tief = nachbarn(ziel)
      .flatMap(nachbarn)
      .find((i) => z.besitz[i] === U && nachbarn(i).every((m) => z.besitz[m] === U)) as number;
    const m = marschbild(bild(), [b.id], tief);
    expect(m.aussicht).toBeNull();
    expect(m.tief).toBe(true);
    expect(marschtext(bild(), m, {}).join(" ")).toContain("hinter der Front");
  });
  it("hängt nur an dem, was gemeldet ist", () => {
    const { z, ziel, tore, bild } = lage();
    const b = heer(z, "RUS")[0] as ReturnType<typeof heer>[0];
    b.ort = tore[0] as number;
    const x = bild();
    const vorher = marschbild(x, [b.id], ziel).aussicht?.mitte as number;
    // Dieselbe Ansicht, aber dort ist mehr gemeldet
    const fremde = { ...x.a.fremde, neu: [ziel, U, 12, 40000, 80, 0, 0] } as typeof x.a.fremde;
    expect(marschbild({ ...x, a: { ...x.a, fremde } }, [b.id], ziel).aussicht?.mitte).toBeLessThan(vorher);
  });
});

describe("Befehle für einzelne Brigaden", () => {
  it("bietet jeden Befehl nur einmal mit eigener Taste an und begründet, was nicht geht", () => {
    const { z, tore, bild } = lage();
    const b = heer(z, "RUS")[0] as ReturnType<typeof heer>[0];
    b.ort = tore[0] as number;
    const l = truppenbefehle(bild(), [b.id]);
    expect(new Set(l.map((x) => x.taste)).size).toBe(l.length);
    expect(l.find((x) => x.art === "gemeinsam")?.grund).toMatch(/zwei Brigaden/);
    expect(l.find((x) => x.art === "wegpunkt")?.grund).toMatch(/nirgendwohin/);
    expect(l.find((x) => x.art === "stuetzen")?.grund).toBeUndefined();
    expect(truppenbefehle(bild(), [])).toEqual([]);
  });
});

describe("Kampfgruppen", () => {
  it("liest nur, was stimmt", () => {
    expect(leseGruppen(null)).toEqual({});
    expect(leseGruppen("kaputt{")).toEqual({});
    expect(leseGruppen('{"1":[4,5],"0":[1],"12":[1],"2":["x"],"3":[]}')).toEqual({ 1: [4, 5] });
  });
  it("vergisst aufgeriebene Brigaden und findet freie Plätze", () => {
    const a = { truppen: { 4: [], 6: [] } } as never;
    const l = lebende({ 1: [4, 5], 2: [5], 3: [6] }, a);
    expect(l).toEqual([
      [1, [4]],
      [3, [6]],
    ]);
    expect(nummerVon(l, [6])).toBe(3);
    expect(nummerVon(l, [4, 6])).toBe(0);
    expect(freierPlatz(l)).toBe(2);
    expect(freierPlatz([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, []] as const))).toBe(0);
  });
});

describe("Ins Gefecht eingreifen", () => {
  it("schlägt frische Brigaden vor und löst die erschöpftesten ab", () => {
    const { z, r, ziel, tore, bild } = lage();
    const [x, y, frisch, muede] = heer(z, "RUS") as ReturnType<typeof heer>;
    if (!x || !y || !frisch || !muede) throw new Error("zu wenige Brigaden");
    for (const b of heer(z, "RUS")) b.ort = heer(z, "RUS")[0]?.ort ?? b.ort;
    Object.assign(x, { ort: tore[0] });
    Object.assign(y, { ort: tore[1] });
    Object.assign(frisch, { ort: tore[0], hand: 0 });
    Object.assign(muede, { ort: tore[0], hand: 0, orga: 0.2 });
    const feind = heer(z, "UKR")[0] as ReturnType<typeof heer>[0];
    Object.assign(feind, { ort: ziel, hand: 1 });
    tu(z, r, { typ: "brigade.marsch", brigaden: [x.id, y.id], ziel });
    lauf(z, 2);
    const { a } = bild();
    expect(a.gefechte[ziel]?.[G.angriff]).toBe(1);
    const truppen = { ...a.truppen, [x.id]: (a.truppen[x.id] as number[]).map((v, i) => (i === T.orga ? 20 : v)) } as typeof a.truppen;
    const e = eingriffVon(k, { gefechte: a.gefechte, truppen }, ziel);
    expect(e?.unsere.sort()).toEqual([x.id, y.id].sort());
    expect(e?.frei).toContain(frisch.id);
    expect(e?.frei).not.toContain(muede.id);
    expect(e?.abloesung.map((o) => o.ort)).toEqual([x.ort]);
    expect(eingriffVon(k, a, tore[0] as number)).toBeNull();
  });
});
