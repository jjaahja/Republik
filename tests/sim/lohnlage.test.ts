import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { amFeind, FEIND, seitenVon, zieleVon } from "../../src/web/lage.ts";
import { type Lohnlage, rechneLohnlage, stufenVon } from "../../src/web/lohnlage.ts";
import { front, karte, R, sim, tu } from "./hilfe.ts";

const alles = (s: Parameters<typeof rechneLohnlage>[0], l: number[]) => {
  const lauf = rechneLohnlage(s, l);
  let schritte = 0;
  let laengster = 0;
  for (;;) {
    const t = performance.now();
    const r = lauf.next();
    laengster = Math.max(laengster, performance.now() - t);
    schritte++;
    if (r.done) return { stand: r.value as Lohnlage, schritte, laengster };
  }
};
describe("Wo lohnt es sich?", () => {
  const { z, r } = front();
  for (let i = 0; i < 48; i++) sim.tick(z);
  const a = sim.viewFor(z, r) as Ansicht;
  const s = { k: karte, a, seiten: seitenVon(karte, a) };
  const vorn = Object.entries(a.armeen).flatMap(([n, x]) => (x.auftrag === "front" ? [Number(n)] : []));
  const { stand, schritte } = alles(s, vorn);
  it("jedes Stück Front liegt vorn und bekommt eine Zahl", () => {
    expect(vorn.length).toBeGreaterThan(0);
    expect(stand.fertig).toBe(true);
    expect(stand.stuecke.length).toBeGreaterThan(3);
    for (const x of stand.stuecke) {
      for (const i of x.zellen) expect(amFeind(karte, a, s.seiten, i)).toBe(true);
      expect(s.seiten[z.besitz[x.ziel] as number]).toBe(FEIND);
      expect(x.aussicht.mitte).toBeGreaterThan(0);
      expect(x.aussicht.mitte).toBeLessThan(1);
    }
    for (const x of stufenVon(s, stand)) expect(x.text).toMatch(/^\d+ %( \?)?$/);
    // Kein Stück doppelt
    const alle = stand.stuecke.flatMap((x) => x.zellen);
    expect(new Set(alle).size).toBe(alle.length);
  });
  it("jedes Ziel gehört dem Gegner und hat einen Grund", () => {
    expect(stand.ziele.length).toBeGreaterThan(0);
    expect(stand.ziele.length).toBeLessThanOrEqual(spiel.lohnt.gezeigt);
    for (const x of stand.ziele) {
      expect(s.seiten[z.besitz[x.zelle] as number]).toBe(FEIND);
      expect(x.gruende.length).toBeGreaterThan(0);
      expect(x.km).toBeGreaterThan(0);
      expect(vorn).toContain(x.armee);
    }
  });
  it("rechnet in kleinen Schritten", () => {
    expect(schritte).toBeGreaterThan(stand.stuecke.length);
  });
  it("nutzt nur, was die Aufklärung kennt: Verborgene Truppen ändern nichts", () => {
    const y = sim.entpacke(sim.packe(z));
    const gesehen = new Set(Object.values(a.fremde).map((x) => x[0]));
    let n = 0;
    for (const b of y.brigaden)
      if (b.staat !== R && !gesehen.has(b.ort)) {
        b.menschen = Math.round(b.menschen / 2);
        n++;
      }
    expect(n).toBeGreaterThan(0);
    const a2 = sim.viewFor(y, r) as Ansicht;
    expect(alles({ k: karte, a: a2, seiten: seitenVon(karte, a2) }, vorn).stand).toEqual(stand);
  });
  it("was schon im Plan steht, schlägt sie nicht noch einmal vor", () => {
    const erstes = stand.ziele[0];
    tu(z, r, { typ: "plan.setzen", armeen: [erstes?.armee as number], ziele: [erstes?.zelle as number] });
    const b = sim.viewFor(z, r) as Ansicht;
    const neu = alles({ k: karte, a: b, seiten: seitenVon(karte, b) }, vorn).stand;
    expect(neu.ziele.map((x) => x.zelle)).not.toContain(erstes?.zelle);
    expect(zieleVon(b.armeen[erstes?.armee as number] as never)).toEqual([erstes?.zelle]);
  });
});
