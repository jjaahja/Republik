import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { G, type Zustand } from "../../src/sim/index.ts";
import { Lage } from "../../src/sim/lage.ts";
import { armeen, front, haupt, heer, kopie, lauf, luecke, nachbarn, R, sim, tu, U } from "./hilfe.ts";

describe("Einzelne Brigaden", () => {
  it("Unterstützen rückt nicht nach, Marschieren schon", () => {
    const { z, r, b, m } = luecke();
    const y = kopie(z);
    tu(z, r, { typ: "brigade.stuetzen", brigaden: [b.id], ziel: m });
    tu(y, r, { typ: "brigade.marsch", brigaden: [b.id], ziel: m });
    lauf(z, 60);
    lauf(y, 60);
    expect(z.brigaden.find((x) => x.id === b.id)?.ort).not.toBe(m);
    expect(y.besitz[m]).toBe(R);
    expect(() => tu(z, r, { typ: "brigade.stuetzen", brigaden: [b.id], ziel: haupt("UKR") })).toThrow("Nachbarzelle");
  });
  it("gebundene Nachbarn halten einen Vorstoß kaum auf", () => {
    const { z, r, b, m } = luecke();
    const daneben = nachbarn(m).find((i) => z.besitz[i] === U) as number;
    const wehr = heer(z, "UKR").slice(0, 4);
    for (const x of heer(z, "UKR")) Object.assign(x, { weg: [], hand: 1 });
    for (const x of wehr) Object.assign(x, { ort: daneben, posten: daneben, lage: 0 });
    tu(z, r, { typ: "brigade.marsch", brigaden: [b.id], ziel: m });
    const dauer = (x: Zustand, gebunden: boolean) => {
      for (let t = 0; t < 300; t++) {
        if (x.besitz[m] === R) return t;
        if (gebunden) for (const w of wehr) Object.assign(x.brigaden.find((y) => y.id === w.id) ?? {}, { kampf: x.stunde });
        sim.tick(x);
      }
      return 300;
    };
    expect(dauer(kopie(z), true)).toBeLessThan(dauer(z, false) * 0.7);
  });
  it("Wegpunkte reihen Märsche aneinander", () => {
    const { z, r } = front();
    const b = heer(z, "RUS").find((x) => x.ort === (armeen(z, "RUS").find((a) => a.auftrag === "reserve")?.anker ?? -1));
    if (!b) throw new Error("keine Brigade");
    const [p, q] = [b.ort, haupt("RUS")];
    const w = nachbarn(p)
      .flatMap(nachbarn)
      .find((i) => z.besitz[i] === R && i !== p && !nachbarn(p).includes(i)) as number;
    tu(z, r, { typ: "brigade.marsch", brigaden: [b.id], ziel: w });
    tu(z, r, { typ: "brigade.marsch", brigaden: [b.id], ziel: q === p ? p : q, dann: true });
    const wir = z.brigaden.find((x) => x.id === b.id);
    expect(wir?.weg).toContain(w);
    expect(wir?.weg.at(-1)).toBe(q);
  });
  it("Zurücknehmen führt hinter die Front, Anhalten stoppt", () => {
    const { z, r } = front();
    const vorn = heer(z, "RUS").filter((b) => nachbarn(b.ort).some((i) => z.besitz[i] === U));
    const b = vorn[0] as (typeof vorn)[0];
    tu(z, r, { typ: "brigade.befehl", brigaden: [b.id], befehl: "zurueck" });
    const ziel = b.weg.at(-1) as number;
    expect(nachbarn(ziel).some((i) => z.besitz[i] === U)).toBe(false);
    tu(z, r, { typ: "brigade.befehl", brigaden: [b.id], befehl: "anhalten" });
    expect([b.weg, b.hand]).toEqual([[], 1]);
  });
  it("wer um jeden Preis hält, weicht später", () => {
    const { z, r, u, b, m } = luecke();
    const wehr = heer(z, "UKR")[0] as typeof b;
    Object.assign(wehr, { ort: m, posten: m, weg: [], hand: 1, orga: 0.3, lage: 0 });
    const an = heer(z, "RUS").slice(0, 5);
    for (const x of an) Object.assign(x, { ort: b.ort, weg: [m], hand: 1, orga: 1, vorrat: 1, lage: 0 });
    const y = kopie(z);
    tu(y, u, { typ: "brigade.befehl", brigaden: [wehr.id], befehl: "halten" });
    const bis = (x: Zustand) => {
      for (let t = 0; t < 200; t++) {
        const w = x.brigaden.find((q) => q.id === wehr.id);
        if (!w || w.ort !== m) return t;
        for (const q of an) Object.assign(x.brigaden.find((p) => p.id === q.id) ?? {}, { weg: [m], orga: 1 });
        sim.tick(x);
      }
      return 200;
    };
    const normal = bis(z);
    expect(normal).toBeGreaterThan(0);
    expect(bis(y)).toBeGreaterThan(normal);
    expect(r).toBeTruthy();
  });
});

describe("Gefechtsanzeige", () => {
  const schlacht = () => {
    const f = front();
    tu(f.z, f.r, { typ: "plan.setzen", armeen: f.id, ziele: [haupt("UKR")], haltung: 2 });
    tu(f.z, f.r, { typ: "angriff.start", armeen: f.id, in: 0 });
    return f;
  };
  it("beide Seiten sehen dasselbe Gefecht spiegelbildlich, Unbeteiligte nichts", () => {
    const { z, r, u } = schlacht();
    const c = sim.applySystem(z, { typ: "beitreten", name: "Dritte" }) as string;
    tu(z, c, { typ: "staat", staat: "BRA" });
    lauf(z, 30);
    const [wir, sie] = [sim.viewFor(z, r).gefechte, sim.viewFor(z, u).gefechte];
    expect(Object.keys(wir).length).toBeGreaterThan(0);
    for (const [i, g] of Object.entries(wir)) {
      const h = sie[i] as number[];
      expect(Math.abs((g[G.stand] as number) + (h[G.stand] as number) - 100)).toBeLessThanOrEqual(5);
      expect((g[G.angriff] as number) + (h[G.angriff] as number)).toBe(1);
      // Was der Gegner plant, steht nur beim Angreifer selbst
      expect((g[G.angriff] ? h : g)[G.plan]).toBe(-1);
    }
    expect(sim.viewFor(z, c).gefechte).toEqual({});
  });
  it("die Aussicht sagt voraus, ob der Verteidiger weicht", () => {
    const { z } = schlacht();
    const offen = new Map<number, { seit: number; stand: number }>();
    const gut: number[] = [];
    const schlecht: number[] = [];
    for (let t = 0; t < 24 * 45; t++) {
      sim.tick(z);
      const da = new Map(z.gefechte.map((g) => [g.zelle, g.seit]));
      for (const [i, { seit, stand }] of offen) {
        if (da.get(i) === seit) continue;
        offen.delete(i);
        const frei = z.brigaden.some((b) => b.ort === i && b.staat !== R && b.lage === 0) ? 0 : 1;
        if (stand > 0.7) gut.push(frei);
        else if (stand < 0.3) schlecht.push(frei);
      }
      // Gemessen wird nach sechs Stunden Kampf
      for (const g of z.gefechte) if (z.stunde - g.seit === 6 && g.a[0] === R) offen.set(g.zelle, { seit: g.seit, stand: g.stand });
    }
    const quote = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length;
    expect(Math.min(gut.length, schlecht.length)).toBeGreaterThan(5);
    expect(quote(gut)).toBeGreaterThan(quote(schlecht) + 0.3);
  });
  it("Geländewechsel stehen mit Stunde, Vorbesitzer und Armee in der Sicht", () => {
    const { z, r, u, b, m } = luecke();
    tu(z, r, { typ: "brigade.marsch", brigaden: [b.id], ziel: m });
    lauf(z, 60);
    const x = sim.viewFor(z, r).bewegt[m];
    expect(x?.slice(1)).toEqual([U, b.armee]);
    // Welche Armee es war, erfährt der Gegner nicht
    expect(sim.viewFor(z, u).bewegt[m]?.slice(1)).toEqual([U, 0]);
    // Die Karte blickt sieben Tage zurück, die KI entscheidet weiter nur nach den letzten drei
    const { gelaendeStunden, rueckblickStunden } = spiel.angriff;
    expect([gelaendeStunden, rueckblickStunden]).toEqual([72, 168]);
    const spaeter = kopie(z);
    spaeter.stunde = (x?.[0] ?? 0) + gelaendeStunden + 1;
    const kennt = () => new Lage(sim.rahmen, spaeter).frisch().some((y) => y[0] === m);
    expect(sim.viewFor(spaeter, r).bewegt[m]).toBeDefined();
    expect(kennt()).toBe(false);
    spaeter.stunde -= 2;
    expect(kennt()).toBe(true);
    lauf(z, spiel.angriff.rueckblickStunden + 24);
    expect(Object.values(sim.viewFor(z, r).bewegt).every((y) => z.stunde - y[0] <= spiel.angriff.rueckblickStunden + 24)).toBe(true);
  });
});
