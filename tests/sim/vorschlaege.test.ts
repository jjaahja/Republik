import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import type { Ansicht, Zustand } from "../../src/sim/index.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { vorschlaege } from "../../src/web/vorschlaege.ts";
import { armeen, front, haupt, heer, karte, kopie, lauf, nachbarn, nr, partie, R, sim, tu, U } from "./hilfe.ts";

const aus = (z: Zustand, id: string | undefined, weg: ReadonlySet<string> = new Set()) => {
  const a = JSON.parse(JSON.stringify(sim.viewFor(z, id as string))) as Ansicht;
  return vorschlaege({ k: karte, a, seiten: seitenVon(karte, a) }, weg);
};
const umkreis = (mitte: number, weit: number) => {
  const da = new Set([mitte]);
  for (let t = 0; t < weit; t++) for (const i of [...da]) for (const m of nachbarn(i)) da.add(m);
  return [...da];
};

describe("Vorschläge des Stabs", () => {
  it("jeder Vorschlag lässt sich sofort annehmen, in vielen Lagen", () => {
    let zahl = 0;
    const arten = new Set<string>();
    for (const [wir, sie] of [
      ["TUR", "SYR"],
      ["POL", "BLR"],
      ["RUS", ""],
      ["UKR", ""],
    ] as const) {
      const { z, ids } = partie([wir]);
      if (sie) tu(z, ids[0], { typ: "krieg.erklaeren", an: nr(sie) });
      for (const stunden of [0, 72, 168, 240]) {
        lauf(z, stunden);
        const l = aus(z, ids[0]);
        expect(l.length).toBeLessThanOrEqual(spiel.vorschlaege.hoechstens);
        expect(new Set(l.map((v) => v.id)).size).toBe(l.length);
        for (const v of l) {
          const probe = kopie(z);
          for (const x of v.aktionen) tu(probe, ids[0], x);
          // Angenommen heißt erledigt: Derselbe Rat kommt nicht gleich noch einmal
          expect(aus(probe, ids[0]).map((x) => x.id)).not.toContain(v.id);
          arten.add(v.art);
          zahl++;
        }
      }
    }
    expect(zahl).toBeGreaterThan(15);
    expect([...arten].sort()).toEqual(expect.arrayContaining(["luecke", "plan", "untaetig"]));
  }, 120_000);

  it("im Frieden, bei Vertretung und nach einer Niederlage schweigt der Stab", () => {
    const { z, ids } = partie(["TUR"]);
    expect(aus(z, ids[0])).toEqual([]);
    tu(z, ids[0], { typ: "krieg.erklaeren", an: nr("SYR") });
    lauf(z, 72);
    expect(aus(z, ids[0]).length).toBeGreaterThan(0);
    tu(z, ids[0], { typ: "vertretung", an: true });
    expect(aus(z, ids[0])).toEqual([]);
  });

  it("nennt freie Geschwader für eine Operation ohne Luftunterstützung und plant sie auf Wunsch ein", () => {
    const { z, r, id } = front();
    tu(z, r, { typ: "angriff.stopp", armeen: id });
    tu(z, r, { typ: "plan.setzen", armeen: [id[0], id[1]], ziele: [haupt("UKR")], haltung: 0, art: 0 });
    tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[id[0]], [id[1]]] });
    const rat = () => aus(z, r).find((v) => v.art === "luft");
    const v = rat();
    expect(v?.titel).toBe("Operation Nordwind hat keine Luftunterstützung");
    const [x] = v?.aktionen ?? [];
    if (x?.typ !== "operation.einsatz") throw new Error("Kein Einsatz");
    expect([x.folgt, x.phase, x.wer.length]).toEqual([id[0], 0, spiel.vorschlaege.luftGeschwader]);
    // Selbst geführte Geschwader rührt er nicht an
    for (const g of z.geschwader) if (g.staat === R) g.hand = 1;
    expect(rat()).toBeUndefined();
    for (const g of z.geschwader) if (g.staat === R) g.hand = 0;
    tu(z, r, x);
    expect(rat()).toBeUndefined();
    const o = z.operationen.at(-1) as Zustand["operationen"][number];
    tu(z, r, { typ: "operation.start", operation: o.id, in: 0 });
    lauf(z, 1);
    expect(z.geschwader.filter((g) => g.hand === 2).map((g) => g.id)).toEqual([...x.wer].sort((p, q) => p - q));
  });

  it("nennt ein Gefecht auf der Kippe, wenn Artillerie hinreicht, und gibt auf Wunsch den Feuerbefehl", () => {
    const { z, r, id } = front();
    tu(z, r, { typ: "angriff.stopp", armeen: armeen(z, "RUS").map((x) => x.id) });
    tu(z, r, { typ: "plan.setzen", armeen: [...id], ziele: [haupt("UKR")], haltung: 1, art: 0 });
    tu(z, r, { typ: "angriff.start", armeen: [...id], in: 0 });
    const rat = () => aus(z, r).filter((v) => v.art === "gefecht");
    let t = 0;
    while (!rat().length && t++ < 240) lauf(z, 1);
    const v = rat()[0];
    expect(v?.titel).toMatch(/^Das Gefecht bei .+ steht auf der Kippe$/);
    const [x] = v?.aktionen ?? [];
    if (x?.typ !== "armee.feuer") throw new Error("Kein Feuerbefehl");
    const zelle = x.ziel;
    // Der Rat steht in der Spanne, die Armee hat freie Artillerie, und danach ist er erledigt
    expect(v?.zelle).toBe(zelle);
    expect(sim.viewFor(z, r).gefechte[zelle]).toBeDefined();
    tu(z, r, x);
    expect(z.armeen.find((q) => q.id === x.armeen[0])?.feuerziel).toBe(zelle);
    expect(rat().map((q) => q.zelle)).not.toContain(zelle);
    expect(rat().flatMap((q) => q.aktionen.flatMap((y) => ("armeen" in y ? y.armeen : [])))).not.toContain(x.armeen[0]);
  });

  it("Ausgeblendetes bleibt weg", () => {
    const { z, ids } = partie(["TUR"]);
    tu(z, ids[0], { typ: "krieg.erklaeren", an: nr("SYR") });
    lauf(z, 72);
    const l = aus(z, ids[0]);
    const weg = l[0]?.id as string;
    expect(weg).toBeTruthy();
    expect(aus(z, ids[0], new Set([weg])).map((v) => v.id)).not.toContain(weg);
  });

  it("wer am Ziel ist, bekommt das nächste vorgeschlagen, wenn es Aussicht hat", () => {
    const { z, ids } = partie(["POL"]);
    tu(z, ids[0], { typ: "krieg.erklaeren", an: nr("BLR") });
    lauf(z, 72);
    const v = aus(z, ids[0]).find((x) => x.art === "plan");
    if (!v) throw new Error("kein Plan");
    const id = Number(v.id.split("/")[1]);
    const x = armeen(z, "POL").find((y) => y.id === id) as (typeof z.armeen)[number];
    x.fertig = z.stunde;
    expect(aus(z, ids[0]).find((y) => y.id === `fertig/${id}`)?.titel).toBe(`${x.name} ist am Ziel`);
  });

  it("macht aus einzelnen Plänen gegen denselben Gegner eine Operation, wer fesselt, beginnt", () => {
    const { z, r, id } = front();
    const kiew = karte.staaten[U]?.haupt as number;
    const rat = () => aus(z, r).find((v) => v.art === "operation");
    tu(z, r, { typ: "angriff.stopp", armeen: id });
    for (const a of armeen(z, "RUS")) Object.assign(a, { ziel: -1, etappen: [], art: 0 });
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [kiew], haltung: 1, art: 0 });
    expect(rat()).toBeUndefined();
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], ziele: [kiew], haltung: 1, art: 0 });
    tu(z, r, { typ: "plan.setzen", armeen: [id[2]], ziele: [], haltung: 1, art: 3 });
    const v = rat();
    expect(v?.titel).toBe("3 Armeen planen einzeln gegen Ukraine");
    for (const x of v?.aktionen ?? []) tu(z, r, x);
    expect(z.operationen.map((o) => o.phasen.map((p) => p.armeen))).toEqual([[[id[2]], [id[0], id[1]]]]);
    expect(z.operationen[0]?.seit).toBe(-1);
    expect(rat()).toBeUndefined();
  });

  it("eingeschlossene Truppen stehen ganz oben, mit Ausbruch und Entsatz zugleich", () => {
    const { z, u } = front();
    const eigene = (i: number) => umkreis(i, 1).some((m) => z.besitz[m] === R);
    const grenzen = [...z.besitz.keys()].filter((i) => z.besitz[i] === U && eigene(i));
    const nah = (i: number) => Math.min(...grenzen.map((g) => sim.rahmen.netz.km(g, i)));
    const mitte = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === R && nah(i) < 200 && umkreis(i, 2).length === 19 && umkreis(i, 2).every((x) => z.besitz[x] === R))
      .reduce((p, q) => (nah(q) < nah(p) ? q : p));
    const drin = umkreis(mitte, 1);
    const rand = umkreis(mitte, 2).filter((i) => !drin.includes(i));
    for (const i of drin) z.besitz[i] = U;
    heer(z, "UKR")
      .slice(0, 8)
      .forEach((b, i) => {
        Object.assign(b, { ort: drin[i % drin.length], weg: [], armee: 0, hand: 1, lage: 0 });
      });
    heer(z, "RUS")
      .slice(0, 24)
      .forEach((b, i) => {
        Object.assign(b, { ort: rand[i % rand.length], weg: [], hand: 1, lage: 0 });
      });
    for (const b of heer(z, "RUS").slice(24)) if (drin.includes(b.ort)) b.ort = karte.staaten[R]?.haupt as number;
    lauf(z, 26);
    const v = aus(z, u)[0];
    expect(v?.art).toBe("kessel");
    expect(v?.aktionen.map((x) => x.typ)).toEqual(["kessel.ausbruch", "kessel.entsatz"]);
    for (const x of v?.aktionen ?? []) tu(z, u, x);
    expect(aus(z, u).map((x) => x.art)).not.toContain("kessel");
  });

  it("verrät nichts, was die eigene Aufklärung nicht kennt", () => {
    const { z, r } = front();
    lauf(z, 48);
    const vorher = aus(z, r);
    // Alles, was Russland nicht sieht, ändert sich: Bestand und Zustand ungesehener Truppen und die Pläne des Gegners
    const gesehen = new Set(Object.values(sim.viewFor(z, r).fremde).map((x) => x[0]));
    let anders = 0;
    for (const b of heer(z, "UKR"))
      if (!gesehen.has(b.ort)) {
        Object.assign(b, { menschen: 1, orga: 0.01, vorrat: 0 });
        anders++;
      }
    for (const a of armeen(z, "UKR")) Object.assign(a, { plan: 1, haltung: 2 });
    expect(anders).toBeGreaterThan(0);
    expect(aus(z, r)).toEqual(vorher);
  });
});
