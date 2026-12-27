import { describe, expect, it } from "vitest";
import { T } from "../../src/sim/sichtfelder.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import { ausschnitt, befehle, gefechteJeArmee, karten, tasten } from "../../src/web/armeeleiste.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { front, haupt, karte, lauf, partie, sim, tu } from "./hilfe.ts";

const bild = (z: Parameters<typeof sim.viewFor>[0], id: string) => {
  const a = sim.viewFor(z, id) as Ansicht;
  return { k: karte, a, seiten: seitenVon(karte, a) };
};
const geht = (s: ReturnType<typeof bild>, wahl: number[]) =>
  befehle(s, wahl, true)
    .filter((b) => b.grund === undefined)
    .map((b) => b.art);

describe("Armeeleiste", () => {
  it("zeigt jede Armee genau einmal, erst nach Gruppen, mit allen Brigaden", () => {
    const { z, r, id } = front();
    tu(z, r, { typ: "gruppe.neu", name: "Nord", armeen: id.slice(0, 2) });
    const s = bild(z, r);
    const l = karten(s);
    expect(l[0]?.name).toBe("Nord");
    expect(l[0]?.armeen.map((x) => x.id)).toEqual(id.slice(0, 2));
    const alle = l.flatMap((g) => g.armeen);
    expect(new Set(alle.map((x) => x.id)).size).toBe(alle.length);
    const brigaden = Object.values(s.a.truppen).filter((t) => t[T.armee]).length;
    expect(alle.reduce((n, x) => n + x.brigaden, 0)).toBe(brigaden);
    for (const x of alle) expect(x.orga).toBeGreaterThan(0);
  });
  it("die Ziffer 1 wählt die erste Gruppe, danach kommen Armeen ohne Gruppe, höchstens neun", () => {
    const { z, r, id } = front();
    tu(z, r, { typ: "gruppe.neu", name: "Nord", armeen: id.slice(0, 2) });
    const t = tasten(karten(bild(z, r)));
    expect(t[0]).toEqual(id.slice(0, 2));
    expect(t.length).toBeLessThanOrEqual(9);
    for (const x of t.slice(1)) expect(x).toHaveLength(1);
  });
  it("bietet nur an, was der Server auch annimmt, und nennt sonst den Grund", () => {
    const { z, r, id } = front();
    const a = id[0] as number;
    let s = bild(z, r);
    expect(geht(s, [a])).toContain("ziel");
    expect(geht(s, [a])).not.toContain("start");
    expect(geht(s, [a])).not.toContain("halt");
    for (const b of befehle(s, [a], true)) expect(b.grund ?? "x").not.toBe("");
    tu(z, r, { typ: "armee.ziel", armee: a, ziel: haupt("UKR") });
    s = bild(z, r);
    expect(geht(s, [a])).toContain("start");
    expect(tu(z, r, { typ: "angriff.start", armeen: [a], in: 0 })).toMatch(/greift an\.$/);
    s = bild(z, r);
    expect(geht(s, [a])).toContain("halt");
    expect(geht(s, [a])).not.toContain("start");
    // Ein abgelehnter Befehl wirft einen Fehler
    tu(z, r, { typ: "angriff.stopp", armeen: [a] });
    expect(geht(bild(z, r), [a])).toContain("start");
  });
  it("Stoßkeil nur für eine Armee, Gruppe bilden erst ab zwei und nicht für eine ganze Gruppe", () => {
    const { z, r, id } = front();
    expect(geht(bild(z, r), id.slice(0, 1))).not.toContain("gruppe");
    expect(geht(bild(z, r), id.slice(0, 2))).toContain("gruppe");
    expect(geht(bild(z, r), id.slice(0, 2))).not.toContain("keil");
    tu(z, r, { typ: "gruppe.neu", name: "Nord", armeen: id.slice(0, 2) });
    expect(befehle(bild(z, r), id.slice(0, 2), true).map((b) => b.art)).not.toContain("gruppe");
    expect(geht(bild(z, r), id.slice(0, 1))).toContain("keil");
  });
  it("ohne Krieg gibt es keinen Feuerbefehl", () => {
    const { z, ids } = partie(["DEU"]);
    const s = bild(z, ids[0] as string);
    const id = karten(s)[0]?.armeen[0]?.id as number;
    expect(geht(s, [id])).not.toContain("feuer");
  });
  it("Gefechte zählen für die Armee, deren Brigaden dort kämpfen", () => {
    const { z, r, id } = front();
    for (const armee of id) tu(z, r, { typ: "armee.ziel", armee, ziel: haupt("UKR") });
    tu(z, r, { typ: "angriff.start", armeen: [...id], in: 0 });
    lauf(z, 24);
    let s = bild(z, r);
    let m = gefechteJeArmee(s.a);
    let [gefunden, alle] = [0, 0];
    for (let t = 0; t < 8; t++) {
      lauf(z, 24);
      s = bild(z, r);
      m = gefechteJeArmee(s.a);
      const da = new Set([...m.values()].flatMap((l) => l.map(([zelle]) => zelle)));
      const eigene = Object.keys(s.a.gefechte).map(Number);
      gefunden += eigene.filter((x) => da.has(x)).length;
      alle += eigene.length;
    }
    // Eigene Gefechte finden ihre Armee, sonst fehlen sie in der Leiste. Nur ein gerade abgebrochenes hat keine mehr.
    expect(alle).toBeGreaterThan(5);
    expect(gefunden / alle).toBeGreaterThan(0.85);
    for (const x of karten(s).flatMap((g) => g.armeen)) {
      expect(x.gefechte).toBe(m.get(x.id)?.length ?? 0);
      expect(x.stand).toBeLessThanOrEqual(100);
    }
  });
  it("der Ausschnitt liegt bei der Truppe", () => {
    const { z, r, id } = front();
    const s = bild(z, r);
    const x = ausschnitt(karte, s.a, [id[0] as number]);
    const orte = Object.values(s.a.truppen)
      .filter((t) => t[T.armee] === id[0])
      .map((t) => t[T.ort]);
    expect(orte).toContain(x?.zelle);
    expect(ausschnitt(karte, s.a, [])).toBeNull();
  });
  it("wer noch anmarschiert, zieht die Karte nicht von der Front weg", () => {
    const { z, r, id } = front();
    const s = bild(z, r);
    const vorher = ausschnitt(karte, s.a, [id[0] as number]);
    const t = Object.values(s.a.truppen).filter((x) => x[T.armee] === id[0]);
    for (const x of t.slice(0, -1)) x[T.ort] = haupt("JPN");
    const nachher = ausschnitt(karte, s.a, [id[0] as number]);
    expect(nachher?.hoehe).toBeLessThanOrEqual((vorher?.hoehe ?? 0) + 0.2);
    expect(nachher?.zelle).not.toBe(haupt("JPN"));
  });
});
