import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { Netz } from "../../src/sim/netz.ts";
import {
  type Armee,
  armeen,
  ausgeglichen,
  buche,
  front,
  haupt,
  heer,
  karte,
  kopie,
  lauf,
  nachbarn,
  nr,
  ohneEntsatz,
  ohneOperation,
  partie,
  R,
  sim,
  tu,
  U,
  neutral,
} from "./hilfe.ts";

const zahl = (z: Zustand, a: Armee) => z.brigaden.filter((b) => b.armee === a.id).length;
const netz = new Netz(karte, spiel);
const km = (i: number, j: number) => netz.km(i, j);
/** Alle Zellen bis zu dieser Entfernung in Schritten */
function umkreis(mitte: number, weit: number) {
  const da = new Set([mitte]);
  for (let t = 0; t < weit; t++) for (const i of [...da]) for (const m of nachbarn(i)) da.add(m);
  return da;
}
/** Ukrainische Brigaden in einem Kessel mitten in Russland, rundum russische Truppen */
function kessel(o: { brigaden?: number; weit?: number; ring?: number; vorrat?: number; tief?: number; allein?: boolean } = {}) {
  const f = front();
  const { z } = f;
  // Nah an der Front, damit ein Ausbruch überhaupt ankommen kann
  const besetzt = new Set(z.brigaden.map((b) => b.ort));
  const grenze = [...z.besitz.keys()].filter((i) => z.besitz[i] === U && nachbarn(i).some((m) => z.besitz[m] === R));
  const nah = (i: number) => Math.min(...grenze.map((g) => km(g, i)));
  const mitte = [...umkreis(grenze[0] as number, 12)]
    .filter((i) => [...umkreis(i, o.tief ?? 3)].every((x) => z.besitz[x] === R && karte.gelaende[x] !== 4 && (o.allein || !besetzt.has(x))))
    .reduce((p, q) => (nah(q) < nah(p) ? q : p));
  const zellen = [...umkreis(mitte, o.weit ?? 1)];
  // Dünn heißt: keine ausgebauten Linien und niemand, der nachrückt
  if (o.allein) {
    z.bau.fill(0);
    for (const b of heer(z, "RUS")) Object.assign(b, { hand: 1, armee: 0, weg: [], ort: km(b.ort, mitte) < 400 ? haupt("RUS") : b.ort });
  }
  for (const i of zellen) z.besitz[i] = U;
  const br = heer(z, "UKR").slice(0, o.brigaden ?? 4);
  br.forEach((b, i) => {
    Object.assign(b, { ort: zellen[i % zellen.length], lage: 0, weg: [], posten: -1, vorrat: o.vorrat ?? 1, orga: 1, hand: 1, armee: 0 });
  });
  const rand = [...umkreis(mitte, (o.weit ?? 1) + 1)].filter((i) => !zellen.includes(i));
  heer(z, "RUS")
    .slice(0, rand.length * (o.ring ?? 1))
    .forEach((b, i) => {
      Object.assign(b, {
        ort: rand[i % rand.length],
        lage: 0,
        weg: [],
        posten: -1,
        orga: 1,
        vorrat: 1,
        hand: 1,
        armee: 0,
        grab: Math.min(b.grab, 0.2),
      });
    });
  buche(z);
  return { ...f, mitte, zellen, rand, br };
}

describe("Schwerpunkt", () => {
  it("andere Armeen der Gruppe geben ab, aber nie unter ihre Mindestbesetzung", () => {
    const { z, r, da } = front();
    const alle = da.map((a) => a.id);
    tu(z, r, { typ: "gruppe.neu", armeen: alle, name: "Mitte" });
    const g = z.gruppen.at(-1) as Zustand["gruppen"][number];
    const [ziel, ...rest] = da as [Armee, ...Armee[]];
    expect(() => tu(z, r, { typ: "gruppe.schwerpunkt", gruppe: g.id, armee: 999999, stufe: 1 })).toThrow();
    tu(z, r, { typ: "gruppe.schwerpunkt", gruppe: g.id, armee: ziel.id, stufe: 2 });
    const vorher = da.map((a) => zahl(z, a));
    lauf(z, 24);
    // Nicht auf einen Schlag, sondern höchstens so viele am Tag
    expect(zahl(z, ziel) - (vorher[0] as number)).toBeGreaterThan(0);
    expect(zahl(z, ziel) - (vorher[0] as number)).toBeLessThanOrEqual(spiel.operation.abgabeAmTag);
    lauf(z, 24 * 14);
    expect(zahl(z, ziel)).toBeGreaterThan((vorher[0] as number) * 1.3);
    for (const a of rest) expect(zahl(z, a)).toBeGreaterThan(3);
    // Fällt die Armee weg, fällt auch der Schwerpunkt weg
    tu(z, r, { typ: "gruppe.schwerpunkt", gruppe: g.id, armee: 0, stufe: 1 });
    const stand = zahl(z, ziel);
    lauf(z, 48);
    expect(zahl(z, ziel)).toBeLessThanOrEqual(stand);
    expect(ausgeglichen(z)).toBe(true);
  });
});

describe("Reserven", () => {
  it("die zweite Staffel steht hinter der Front und löst Erschöpfte ab", () => {
    const { z, r, da } = front();
    const [v, s] = da as [Armee, Armee];
    expect(() => tu(z, r, { typ: "armee.staffel", armee: s.id, folgt: s.id })).toThrow();
    tu(z, r, { typ: "armee.staffel", armee: s.id, folgt: v.id });
    lauf(z, 24 * 8);
    const vorn = (b: Zustand["brigaden"][number]) => nachbarn(b.ort).some((m) => z.besitz[m] === U);
    const steht = z.brigaden.filter((b) => b.armee === s.id && b.lage === 0 && !b.weg.length);
    expect(steht.length).toBeGreaterThan(3);
    expect(steht.filter(vorn).length / steht.length).toBeLessThan(0.3);
    // Jetzt sind drei Brigaden vorn am Ende
    const muede = z.brigaden.filter((b) => b.armee === v.id && b.lage === 0).slice(0, 3);
    for (const b of muede) b.orga = 0.2;
    const [a, b] = [zahl(z, v), zahl(z, s)];
    lauf(z, 8);
    expect(muede.filter((x) => x.armee === s.id).length).toBeGreaterThan(0);
    expect([zahl(z, v), zahl(z, s)]).toEqual([a, b]);
  });

  it("die Eingreifreserve fährt zum Einbruch und holt das Gelände zurück", () => {
    const { z, u } = front();
    const eigene = armeen(z, "UKR").filter((a) => a.auftrag === "front");
    const a = eigene.reduce((p, q) => (zahl(z, q) > zahl(z, p) ? q : p));
    tu(z, u, { typ: "armee.eingreif", armee: a.id, anker: a.anker });
    lauf(z, 24 * 8);
    const eingriff = (y: Zustand) => {
      const br = y.brigaden.filter((b) => b.armee === a.id);
      const ziel = y.bewegt.filter((x) => x[2] === U && y.besitz[x[0]] === R).map((x) => x[0]);
      return { br, ziel };
    };
    // Einbruch von Hand: eine ukrainische Zelle hinter der Front fällt
    const loch = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === U && nachbarn(i).some((m) => z.besitz[m] === R))
      .reduce((p, q) => (km(q, a.anker) < km(p, a.anker) ? q : p));
    for (const b of heer(z, "UKR")) if (b.ort === loch) b.ort = haupt("UKR");
    z.besitz[loch] = R;
    z.bewegt.push([loch, z.stunde, U, 0]);
    lauf(z, 12);
    const { br, ziel } = eingriff(z);
    const dorthin = br.filter((b) => b.weg.length && km(b.weg.at(-1) as number, ziel.includes(loch) ? loch : a.anker) < 150);
    expect(dorthin.length + br.filter((b) => km(b.ort, loch) < 100).length).toBeGreaterThan(1);
    expect(a.auftrag).toBe("eingreif");
  });
});

describe("Zange", () => {
  it("plant beide Arme auf denselben Treffpunkt und lässt sie zugleich beginnen", () => {
    const { z, r, da } = front();
    const paare = da.flatMap((a) => da.map((b) => [a, b] as const)).filter(([a, b]) => a !== b);
    const [a, b] = paare.reduce((p, q) =>
      Math.abs(km(q[0].anker, q[1].anker) - 200) < Math.abs(km(p[0].anker, p[1].anker) - 200) ? q : p,
    );
    const mitte = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === U && km(i, a.anker) > 100 && km(i, b.anker) > 100)
      .reduce((p, q) => (km(q, a.anker) + km(q, b.anker) < km(p, a.anker) + km(p, b.anker) ? q : p));
    expect(() => tu(z, r, { typ: "plan.zange", armeen: [a.id, a.id], treff: mitte })).toThrow("zwei Armeen");
    expect(() => tu(z, r, { typ: "plan.zange", armeen: [a.id, b.id], treff: haupt("RUS") })).toThrow("feindlicher Hand");
    expect([a.zange, b.zange]).toEqual([0, 0]);
    tu(z, r, { typ: "plan.zange", armeen: [a.id, b.id], treff: mitte });
    for (const x of [a, b]) {
      expect([x.ziel, ...x.etappen].at(-1)).toBe(mitte);
      expect(x.art).toBe(1);
    }
    expect([a.zange, b.zange]).toEqual([b.id, a.id]);
    // Ein Arm genügt als Angabe, beide beginnen
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 3 });
    lauf(z, 4);
    expect([a.los, b.los]).toEqual([true, true]);
  });
});

describe("Kessel", () => {
  it("wird erkannt, gemeldet und fortgeschrieben", () => {
    const { z, zellen } = kessel();
    lauf(z, 48);
    const k = z.kessel.filter((x) => x.staat === U);
    expect(k.length).toBe(1);
    const { id, seit } = k[0] as Zustand["kessel"][number];
    expect(k[0]?.zellen.some((i) => zellen.includes(i))).toBe(true);
    expect(z.staaten[U]?.meldungen.some((m) => m.text.includes("Eingeschlossen"))).toBe(true);
    expect(z.staaten[R]?.meldungen.some((m) => m.text.includes("Kessel"))).toBe(true);
    lauf(z, 48);
    const neu = z.kessel.find((x) => x.staat === U);
    if (neu) expect([neu.id, neu.seit]).toEqual([id, seit]);
  });

  it("ohne Vorrat ergeben sich Eingeschlossene nach und nach, vorher nicht", () => {
    const lang = (vorrat: number, tage: number) => {
      const { z, br } = kessel({ brigaden: 6, vorrat });
      const da = new Set(br.map((b) => b.id));
      // Niemand greift an: Es entscheidet nur der Hunger
      for (const b of z.brigaden) b.hand = 1;
      const rest: number[] = [];
      for (let t = 0; t < tage; t++) {
        lauf(z, 24);
        rest.push(z.brigaden.filter((b) => da.has(b.id)).length);
      }
      expect(ausgeglichen(z)).toBe(true);
      return { rest, gefangen: z.staaten[U]?.gefangen ?? 0 };
    };
    expect(lang(1, 2)).toEqual({ rest: [6, 6], gefangen: 0 });
    const leer = lang(0, 45);
    expect(leer.rest[1]).toBeGreaterThan(2);
    expect(leer.rest.at(-1)).toBeLessThanOrEqual(1);
    expect(leer.gefangen).toBeGreaterThan(5000);
  });

  it("der Ausbruch gelingt gegen einen dünnen Ring und kostet schweres Gerät", () => {
    const { z, u, br, mitte } = kessel({ brigaden: 8, ring: 0.5, tief: 2, allein: true });
    lauf(z, 25);
    const k = z.kessel.find((x) => x.staat === U) as Zustand["kessel"][number];
    const da = new Set(br.map((b) => b.id));
    const schwer = () => z.brigaden.filter((b) => da.has(b.id)).reduce((n, b) => n + (b.mat[1] as number) + (b.mat[2] as number), 0);
    const leute = () => z.brigaden.filter((b) => da.has(b.id)).reduce((n, b) => n + b.menschen, 0);
    const [vorher, da0] = [schwer(), leute()];
    tu(z, u, { typ: "kessel.ausbruch", kessel: k.id, an: true });
    expect(schwer()).toBeLessThanOrEqual(vorher * 0.55);
    expect(ausgeglichen(z)).toBe(true);
    lauf(z, 24 * 14);
    expect(leute()).toBeGreaterThan(da0 * 0.4);
    const frei = z.brigaden.filter((b) => da.has(b.id) && b.versorgt > 0);
    expect(frei.length).toBeGreaterThan(3);
    expect(frei.every((b) => b.befehl !== 4)).toBe(true);
    expect(mitte).toBeGreaterThan(0);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("ein dichter Ring hält allein, mit Entsatz von außen reißt er auf", () => {
    const lage = kessel({ brigaden: 10, ring: 3, tief: 2, allein: true });
    lauf(lage.z, 25);
    const spiele = (hilft: boolean) => {
      const z = kopie(lage.z);
      const k = z.kessel.find((x) => x.staat === U) as Zustand["kessel"][number];
      const da = new Set(lage.br.map((b) => b.id));
      const a = armeen(z, "UKR").reduce((p, q) => (km(q.anker, lage.mitte) < km(p.anker, lage.mitte) ? q : p));
      const drinnen = new Set(k.zellen);
      heer(z, "UKR")
        .filter((b) => !da.has(b.id))
        .sort((p, q) => km(p.ort, a.anker) - km(q.ort, a.anker) || p.id - q.id)
        .slice(0, 14)
        .forEach((b) => {
          Object.assign(b, { ort: a.anker, armee: a.id, hand: 0, lage: 0, weg: [], posten: -1, orga: 1, vorrat: 1 });
        });
      if (hilft) {
        const vorher = kopie(z);
        expect(() => tu(z, lage.r, { typ: "kessel.entsatz", kessel: k.id, armeen: [a.id], an: true })).toThrow();
        expect(isDeepStrictEqual(z, vorher)).toBe(true);
        tu(z, lage.u, { typ: "kessel.entsatz", kessel: k.id, armeen: [a.id], an: true });
        expect([a.entsetzt, a.los, drinnen.has(a.anker)]).toEqual([k.id, false, false]);
      }
      tu(z, lage.u, { typ: "kessel.ausbruch", kessel: k.id, an: true });
      if (hilft) {
        lauf(z, 6);
        // Beide warten aufeinander und zielen auf dieselbe Zelle
        expect([k.tor, a.los, z.stunde < k.sammeln]).toEqual([a.ziel, false, true]);
        lauf(z, k.sammeln - z.stunde + 1);
        expect(a.los).toBe(true);
      }
      lauf(z, 24 * 14);
      expect(ausgeglichen(z)).toBe(true);
      expect(a.entsetzt).toBe(0);
      return z.brigaden.filter((b) => da.has(b.id) && b.versorgt > 0).length;
    };
    expect(spiele(false)).toBeLessThan(3);
    expect(spiele(true)).toBeGreaterThan(5);
  });

  it("der Belagerer räumt oder riegelt nur ab, fremde Kessel sind tabu", () => {
    const { z, r, u, da } = kessel({ brigaden: 2, vorrat: 0.3 });
    lauf(z, 25);
    const k = z.kessel.find((x) => x.staat === U) as Zustand["kessel"][number];
    const a = da[0] as Armee;
    expect(() => tu(z, r, { typ: "kessel.ausbruch", kessel: k.id, an: true })).toThrow();
    expect(() => tu(z, u, { typ: "kessel.raeumen", kessel: k.id, armeen: [a.id], an: true })).toThrow();
    tu(z, r, { typ: "kessel.raeumen", kessel: k.id, armeen: [a.id], an: true });
    lauf(z, 1);
    expect([a.raeumt, a.los, k.zellen.includes(a.ziel)]).toEqual([k.id, true, true]);
    tu(z, r, { typ: "kessel.raeumen", kessel: k.id, armeen: [a.id], an: false });
    expect([a.raeumt, a.los, a.ziel]).toEqual([0, false, -1]);
    tu(z, r, { typ: "kessel.raeumen", kessel: k.id, armeen: [a.id], an: true });
    lauf(z, 1);
    tu(z, r, { typ: "angriff.stopp", armeen: [a.id] });
    lauf(z, 2);
    expect([a.raeumt, a.los, a.ziel]).toEqual([0, false, -1]);
    tu(z, r, { typ: "kessel.raeumen", kessel: k.id, armeen: da.map((x) => x.id), an: true });
    lauf(z, 24 * 25);
    expect(z.kessel.some((x) => x.id === k.id)).toBe(false);
    expect(a.raeumt).toBe(0);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("gleicher Startwert und gleiche Befehle ergeben denselben Kessel", () => {
    const { z } = kessel({ vorrat: 0.2 });
    const y = kopie(z);
    lauf(z, 24 * 8);
    lauf(y, 24 * 8);
    expect(sim.packe(y) === sim.packe(z)).toBe(true);
  });
});

describe("Sicht", () => {
  it("fremde Kessel sieht man nur so weit, wie Truppen gesichtet sind", () => {
    const { z, r, u } = kessel({ brigaden: 5 });
    lauf(z, 25);
    const k = z.kessel.find((x) => x.staat === U) as Zustand["kessel"][number];
    const eigen = sim.viewFor(z, u).kessel[k.id];
    expect(eigen?.zellen).toEqual(k.zellen);
    expect(eigen?.brigaden).toBe(z.brigaden.filter((b) => b.staat === U && k.zellen.includes(b.ort)).length);
    expect(eigen?.vorrat).toBeGreaterThan(0);

    const s = (z.staaten[R] as Zustand["staaten"][number]).sichtungen;
    for (const i of k.zellen) delete s[i];
    expect(sim.viewFor(z, r).kessel[k.id]).toBeUndefined();
    // Was niemand sieht, kann auch niemand räumen
    const a = armeen(z, "RUS").find((x) => x.auftrag === "front") as Armee;
    expect(() => tu(z, r, { typ: "kessel.raeumen", kessel: k.id, armeen: [a.id], an: true })).toThrow();
    s[k.zellen[0] as number] = [z.stunde, U, 2, 7000];
    const fremd = sim.viewFor(z, r).kessel[k.id];
    expect(fremd).toMatchObject({ zellen: [k.zellen[0]], brigaden: 2, soldaten: 7000, vorrat: -1, ausbruch: false, sammeln: -1 });
  });

  it("Schwerpunkt, Reserve und Zange stehen in keiner Ansicht des Gegners", () => {
    const { z, r, u } = front();
    const l = armeen(z, "RUS").filter((a) => a.auftrag === "front");
    const [a, b, c, d] = l as [Armee, Armee, Armee, Armee];
    tu(z, r, { typ: "gruppe.neu", armeen: [a.id, b.id], name: "Geheime Gruppe" });
    const g = z.gruppen.at(-1) as Zustand["gruppen"][number];
    const vorher = Object.keys(sim.viewFor(z, u).armeen).length;
    tu(z, r, { typ: "gruppe.schwerpunkt", gruppe: g.id, armee: a.id, stufe: 2 });
    tu(z, r, { typ: "armee.staffel", armee: c.id, folgt: a.id });
    tu(z, r, { typ: "armee.eingreif", armee: d.id, anker: b.anker });
    expect(sim.viewFor(z, r).gruppen.find((x) => x.id === g.id)).toMatchObject({ schwer: a.id, stufe: 2 });
    const fremd = sim.viewFor(z, u);
    expect(fremd.gruppen).toEqual([]);
    expect(Object.keys(fremd.armeen)).toHaveLength(vorher);
    for (const x of [a, b, c, d]) expect(fremd.armeen[x.id]).toBeUndefined();
    const text = JSON.stringify(fremd);
    for (const wort of ["Geheime Gruppe", '"staffel"', '"eingreif"']) expect(text).not.toContain(wort);
  });
});

describe("Migration", () => {
  it("Spielstände von vor dem Entsatzangriff laufen gleich weiter", () => {
    const { z: jetzt } = kessel({ brigaden: 3, vorrat: 0.5 });
    lauf(jetzt, 25);
    const z = neutral(jetzt);
    const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
    ohneEntsatz(o);
    const neu = sim.entpacke(JSON.stringify(o));
    expect(neu.version).toBe(SCHEMA);
    lauf(neu, 48);
    lauf(z, 48);
    expect(isDeepStrictEqual(JSON.parse(sim.packe(neu)), JSON.parse(sim.packe(z)))).toBe(true);
  });

  it("Spielstände von vor Schwerpunkt, Zange und Kessel laufen weiter", () => {
    const { z: jetzt, ids } = partie(["RUS"]);
    tu(jetzt, ids[0], {
      typ: "gruppe.neu",
      armeen: armeen(jetzt, "RUS")
        .slice(0, 2)
        .map((a) => a.id),
      name: "Alt",
    });
    lauf(jetzt, 30);
    const z = neutral(jetzt);
    const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
    ohneOperation(o);
    const neu = sim.entpacke(JSON.stringify(o));
    expect(neu.version).toBe(SCHEMA);
    expect(neu.gruppen[0]).toMatchObject({ schwer: 0, stufe: 1 });
    lauf(neu, 48);
    lauf(z, 48);
    // Die Reihenfolge der Felder darf abweichen, der Inhalt nicht
    expect(isDeepStrictEqual(JSON.parse(sim.packe(neu)), JSON.parse(sim.packe(z)))).toBe(true);
    expect(nr("RUS")).toBe(R);
  });
});
