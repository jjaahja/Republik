/** Liste der Gefechte, Kilometer und Rückblick: nur aus der Ansicht, und trotzdem richtig. */
import { beforeAll, describe, expect, it } from "vitest";
import type { Zustand } from "../../src/sim/zustand.ts";
import { G } from "../../src/sim/sichtfelder.ts";
import { besitzVor, bisZumZiel, frontgefechte, kmText, naechstes, vormarschJeArmee, vormarschJeFront } from "../../src/web/frontstand.ts";
import { ICH, seitenVon } from "../../src/web/lage.ts";
import { front, haupt, karte as k, R, sim, tu, U } from "./hilfe.ts";

let z: Zustand;
let r: string;
let u: string;
/** Besitz je Stunde, um den Rückblick zu prüfen */
const film = new Map<number, number[]>();
const bild = (id: string) => {
  const a = sim.viewFor(z, id);
  return { k, a, seiten: seitenVon(k, a) };
};
beforeAll(() => {
  const f = front();
  ({ z, r, u } = f);
  tu(z, r, { typ: "plan.setzen", armeen: [...f.id], ziele: [haupt("UKR")], haltung: 2 });
  tu(z, r, { typ: "angriff.start", armeen: [...f.id], in: 0 });
  for (let i = 0; i < 600; i++) {
    sim.tick(z);
    film.set(z.stunde, [...z.besitz]);
    if (i > 170 && Object.keys(sim.viewFor(z, r).gefechte).length > 1 && z.bewegt.length > 5) break;
  }
}, 60_000);

describe("Laufende Gefechte", () => {
  it("nennt jedes Gefecht einmal, die schlechtesten zuerst, mit den eigenen Armeen darin", () => {
    const { a } = bild(r);
    const l = frontgefechte(a);
    expect(l.length).toBeGreaterThan(0);
    expect(l.map((x) => x.zelle).sort()).toEqual(Object.keys(a.gefechte).map(Number).sort());
    for (let i = 1; i < l.length; i++) expect(l[i]?.stand).toBeGreaterThanOrEqual(l[i - 1]?.stand as number);
    for (const x of l) {
      expect(x.dauer).toBeGreaterThanOrEqual(0);
      expect(x.wir).toBe(a.gefechte[x.zelle]?.[G.wir]);
      for (const n of x.armeen) expect(a.armeen[n]).toBeDefined();
    }
    expect(l.some((x) => x.armeen.length > 0)).toBe(true);
  });
  it("filtert nach Armeen und springt reihum", () => {
    const { a } = bild(r);
    const l = frontgefechte(a);
    const armee = l.flatMap((x) => x.armeen)[0] as number;
    const nur = frontgefechte(a, new Set([armee]));
    expect(nur).toEqual(l.filter((x) => x.armeen.includes(armee)));
    let zelle = -1;
    const besucht = l.map(() => (zelle = naechstes(l, zelle)));
    expect(besucht).toEqual(l.map((x) => x.zelle));
    expect(naechstes(l, zelle)).toBe(l[0]?.zelle);
    expect(naechstes([], 5)).toBe(-1);
  });
});
describe("Vormarsch in Kilometern", () => {
  it("was der eine gewinnt, verliert der andere", () => {
    const [x] = vormarschJeFront(bild(r)).filter((f) => f.gegner === U);
    const [y] = vormarschJeFront(bild(u)).filter((f) => f.gegner === R);
    expect(x && y).toBeTruthy();
    expect([x?.plus, x?.minus]).toEqual([y?.minus, y?.plus]);
    expect((x?.plus ?? 0) + (x?.minus ?? 0)).toBeGreaterThan(0);
    // Beide Fronten sind etwa gleich breit, also passen auch die Kilometer zusammen
    expect(Math.abs((x?.km ?? 0) + (y?.km ?? 0))).toBeLessThanOrEqual(6);
  });
  it("je Armee zählt nur, was sie selbst genommen hat", () => {
    const b = bild(r);
    const m = vormarschJeArmee(b);
    const genommen = Object.entries(b.a.bewegt).filter(
      ([i, x]) => x[2] && b.seiten[b.a.besitz[Number(i)] ?? (k.kontrolle[Number(i)] as number)] === ICH,
    );
    expect([...m.values()].reduce((s, x) => s + x.plus, 0)).toBe(genommen.length);
    for (const x of m.values()) expect(Math.sign(x.km) * Math.sign(x.plus - x.minus)).toBeGreaterThanOrEqual(0);
  });
  it("der Weg zum Ziel schrumpft auf null", () => {
    const b = bild(r);
    const id = Number(Object.keys(b.a.armeen).find((n) => b.a.armeen[Number(n)]?.auftrag === "front"));
    const x = b.a.armeen[id] as (typeof b.a.armeen)[number];
    const feind = [...z.besitz.keys()].filter((i) => z.besitz[i] === U);
    const mit = (ziel: number) =>
      bisZumZiel({ ...b, a: { ...b.a, armeen: { ...b.a.armeen, [id]: { ...x, ziel, etappen: [] } }, linien: {} } }, id);
    const km = feind.slice(0, 200).map((i) => mit(i)?.km ?? -1);
    expect(Math.min(...km)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...km)).toBeGreaterThan(100);
    expect(mit([...z.besitz.keys()].find((i) => z.besitz[i] === R) as number)).toBeNull();
    expect(mit(-1)).toBeNull();
  });
  it("schreibt Vorzeichen aus", () => {
    expect([kmText(12), kmText(-3), kmText(0)]).toEqual(["+12 km", "−3 km", "±0 km"]);
  });
});
describe("Rückblick", () => {
  it("zeigt den Besitz von damals, wo eine Zelle seither höchstens einmal wechselte", () => {
    const { a } = bild(r);
    for (const vor of [0, 12, 48, 120, 160]) {
      const damals = film.get(z.stunde - vor) as number[];
      const m = besitzVor(a, vor);
      let falsch = 0;
      for (const i of Object.keys(a.bewegt).map(Number)) if ((m[i] ?? k.kontrolle[i]) !== damals[i]) falsch++;
      const mehrfach = Object.keys(a.bewegt)
        .map(Number)
        .filter((i) => {
          let n = 0;
          for (let t = z.stunde - vor + 1; t <= z.stunde; t++) if (film.get(t)?.[i] !== film.get(t - 1)?.[i]) n++;
          return n > 1;
        }).length;
      expect(falsch).toBeLessThanOrEqual(mehrfach);
    }
    expect(besitzVor(a, 0)).toBe(a.besitz);
  });
});
