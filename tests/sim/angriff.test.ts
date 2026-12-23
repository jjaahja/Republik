import { ohneLuft } from "./hilfe.ts";
import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { abschnitt } from "../../src/shared/abschnitt.ts";
import { SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { type Armee, armeen, ausgeglichen, front, haupt, heer, karte, kopie, lauf, nachbarn, nr, partie, R, sim, tu, U } from "./hilfe.ts";

describe("Angriffsplan", () => {
  it("Etappen folgen aufeinander, auf Wunsch mit Sammeln dazwischen", () => {
    const { z, r, da } = front();
    const a = da[0] as Armee;
    const ziele = nachbarn(haupt("UKR"))
      .filter((i) => z.besitz[i] === U)
      .slice(0, 3);
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele, sammeln: true });
    expect([a.ziel, ...a.etappen]).toEqual(ziele);
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    lauf(z, 1);
    expect(a.los).toBe(true);
    // Das erste Ziel fällt, etwa durch eine andere Armee
    z.besitz[ziele[0] as number] = R;
    for (const b of heer(z, "RUS")) if (b.armee === a.id) b.orga = 0.5;
    lauf(z, 1);
    expect([a.ziel, a.erreicht, a.los, a.pause]).toEqual([ziele[1], 1, false, true]);
    for (const b of heer(z, "RUS")) if (b.armee === a.id) b.orga = 1;
    lauf(z, 1);
    expect([a.los, a.pause]).toEqual([true, false]);
    // Schon genommene Etappen überspringt sie, nach der letzten ist Schluss
    z.besitz[ziele[1] as number] = R;
    z.besitz[ziele[2] as number] = R;
    lauf(z, 1);
    expect([a.ziel, a.etappen, a.los, a.erreicht]).toEqual([-1, [], false, 3]);
  });

  it("eine Operation läuft nach Zeitplan: sofort, nach Stunden, nach Vorbereitung, nach einer anderen Armee", () => {
    const { z, r, da, id: alle } = front();
    const id = alle.slice(0, 4) as typeof alle;
    const kiew = haupt("UKR");
    const erstes = nachbarn(kiew).find((i) => z.besitz[i] === U) as number;
    tu(z, r, { typ: "plan.setzen", armeen: id, ziele: [erstes, kiew], haltung: 0 });
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], start: [1, 10, 0] });
    tu(z, r, { typ: "plan.setzen", armeen: [id[2]], start: [2, 50, 0] });
    tu(z, r, { typ: "plan.setzen", armeen: [id[3]], start: [3, 1, id[0]] });
    expect(() => tu(z, r, { typ: "plan.setzen", armeen: [id[0]], start: [3, 1, id[3]] })).toThrow("ewig");
    expect(() => tu(z, r, { typ: "plan.setzen", armeen: [id[0]], start: [3, 1, id[0]] })).toThrow("ewig");
    tu(z, r, { typ: "angriff.start", armeen: id, in: 5 });
    const begann = id.map(() => -1);
    for (let t = 1; t <= 70; t++) {
      if (t === 60) z.besitz[erstes] = R;
      sim.tick(z);
      id.forEach((n, i) => {
        if (begann[i] === -1 && da.find((a) => a.id === n)?.los) begann[i] = t;
      });
    }
    expect(begann[0]).toBe(5);
    expect(begann[1]).toBe(15);
    expect(begann[2]).toBeGreaterThanOrEqual(48);
    expect(begann[2]).toBeLessThan(52);
    expect(begann[3]).toBeGreaterThanOrEqual(60);
    // Anhalten gilt für alle auf einmal
    tu(z, r, { typ: "angriff.stopp", armeen: id });
    expect(da.some((a) => a.los || a.ab >= 0)).toBe(false);
  });

  it("ein Plan darf schon vor Kriegsbeginn stehen und wartet dann auf den Krieg", () => {
    const { z, ids } = partie(["POL"]);
    const p = ids[0] as string;
    tu(z, p, { typ: "krieg.erklaeren", an: nr("BLR") });
    const alle = armeen(z, "POL").map((a) => a.id);
    expect(tu(z, p, { typ: "armee.verteilen", armeen: alle, anker: haupt("BLR"), gegner: nr("BLR") })).toContain("Front");
    expect(new Set(armeen(z, "POL").map((a) => a.anker)).size).toBe(alle.length);
    tu(z, p, { typ: "plan.setzen", armeen: alle, ziele: [haupt("BLR")] });
    tu(z, p, { typ: "angriff.start", armeen: alle, in: 0 });
    lauf(z, spiel.diplomatie.vorlaufStunden - 1);
    expect(armeen(z, "POL").every((a) => !a.los && a.ab >= 0)).toBe(true);
    lauf(z, 2);
    expect(armeen(z, "POL").every((a) => a.los)).toBe(true);
  });

  it("Vorbereitungsfeuer kostet Granaten, schwächt die Stellung und warnt den Gegner", () => {
    const { z, r, da } = front();
    const a = da[0] as Armee;
    const ohne = kopie(z);
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [haupt("UKR")], feuer: 36 });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    lauf(z, 36);
    lauf(ohne, 36);
    expect(a.los).toBe(false);
    const summe = (x: Zustand) => x.bau.reduce((s, y) => s + y, 0);
    expect(summe(z)).toBeLessThan(summe(ohne) - 20);
    expect(z.staaten[R]?.bilanz.verbraucht[4]).toBeGreaterThan((ohne.staaten[R]?.bilanz.verbraucht[4] ?? 0) * 1.2);
    expect(z.staaten[U]?.meldungen.some((m) => m.text.includes("Artilleriefeuer"))).toBe(true);
    lauf(z, 2);
    expect(a.los).toBe(true);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("Fesseln greift an, nimmt aber kein Gelände", () => {
    const { z, r, id } = front();
    for (const a of z.armeen) if (a.staat === R || a.staat === U) a.los = false;
    tu(z, r, { typ: "plan.setzen", armeen: id, art: 3 });
    tu(z, r, { typ: "angriff.start", armeen: id, in: 0 });
    let gefechte = 0;
    for (let t = 0; t < 72; t++) {
      sim.tick(z);
      gefechte = Math.max(gefechte, z.gefechte.filter((g) => g.a.includes(R)).length);
    }
    expect(gefechte).toBeGreaterThan(3);
    const eigene = new Set<number>(id);
    expect(z.bewegt.filter((x) => eigene.has(x[3]))).toEqual([]);
  });

  it("der Durchbruch greift schmaler an als der breite Angriff", () => {
    const { z, r, id } = front();
    const [d, b] = [1, 2].map((art) => {
      const x = kopie(z);
      tu(x, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [haupt("UKR")], art, haltung: 2 });
      tu(x, r, { typ: "angriff.start", armeen: [id[0]], in: 0 });
      const zellen = new Set<number>();
      for (let t = 0; t < 144; t++) {
        sim.tick(x);
        for (const g of x.gefechte) if (g.a.includes(R)) zellen.add(g.zelle);
      }
      return zellen.size;
    }) as [number, number];
    expect(d).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(d);
  });

  it("Flankenschutz zieht mit der Armee, der er folgt", () => {
    const { z, r, da } = front();
    const [a, b] = da as [Armee, Armee];
    tu(z, r, { typ: "armee.flanke", armee: b.id, folgt: a.id });
    a.anker = (da[2] as Armee).anker;
    lauf(z, 5);
    expect(b.auftrag).toBe("flanke");
    expect(b.anker).toBe(a.anker);
    tu(z, r, { typ: "armee.aufloesen", armee: a.id });
    lauf(z, 5);
    expect(b.auftrag).toBe("front");
  });

  it("erschöpfte Armeen halten an und machen von selbst weiter", () => {
    const { z, r, da } = front();
    const a = da[0] as Armee;
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [haupt("UKR")], abbruch: 50 });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    lauf(z, 1);
    const br = heer(z, "RUS").filter((b) => b.armee === a.id);
    for (const b of br) b.orga = 0.4;
    lauf(z, 1);
    expect([a.los, a.pause]).toEqual([false, true]);
    for (const b of br) b.orga = 0.95;
    lauf(z, 1);
    expect([a.los, a.pause]).toEqual([true, false]);
  });
});

describe("Armeegruppen", () => {
  it("bilden, umhängen, umbenennen, auflösen. Leere Gruppen verschwinden.", () => {
    const { z, r, u, id } = front();
    tu(z, r, { typ: "gruppe.neu", name: "Gruppe Nord", armeen: [id[0], id[1]] });
    tu(z, r, { typ: "gruppe.neu", name: "Gruppe Süd", armeen: [id[2]] });
    const [n, s] = z.gruppen as [Zustand["gruppen"][0], Zustand["gruppen"][0]];
    expect(sim.viewFor(z, r).gruppen.map((g) => g.name)).toEqual(["Gruppe Nord", "Gruppe Süd"]);
    expect(sim.viewFor(z, u).gruppen).toEqual([]);
    expect(() => tu(z, u, { typ: "gruppe.name", gruppe: n.id, name: "Meine" })).toThrow("gibt es nicht mehr");
    expect(() => tu(z, u, { typ: "angriff.start", armeen: [id[0]], in: 0 })).toThrow("gibt es nicht mehr");
    tu(z, r, { typ: "gruppe.zuteilen", armeen: [id[2]], gruppe: n.id });
    expect(z.gruppen).not.toContain(s);
    tu(z, r, { typ: "gruppe.aufloesen", gruppe: n.id });
    expect(z.gruppen).toEqual([]);
    expect(z.armeen.every((a) => a.gruppe === 0)).toBe(true);
  });
});

it("hebt Spielstände von Phase 1 an und spielt sie weiter", () => {
  const { z, r } = front();
  lauf(z, 30);
  const o = JSON.parse(sim.packe(z));
  for (const f of ["gruppen", "gefechte", "bewegt"]) delete o[f];
  o.version = 2;
  ohneLuft(o);
  o.brigaden = o.brigaden.map((b: unknown[]) => b.slice(0, 18));
  const alt = ["id", "staat", "name", "auftrag", "anker", "gegner", "abstand", "ziel", "los", "plan", "haltung"];
  o.armeen = o.armeen.map((a: Record<string, unknown>) => Object.fromEntries(alt.map((f) => [f, a[f]])));
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  lauf(neu, 48);
  tu(neu, r, { typ: "gruppe.neu", name: "Neue Gruppe", armeen: armeen(neu, "RUS").map((a) => a.id) });
  expect(ausgeglichen(neu)).toBe(true);
  expect(sim.packe(sim.entpacke(sim.packe(neu)))).toBe(sim.packe(neu));
});

describe("Selbst gezogener Abschnitt", () => {
  const linie = (z: Zustand) => Array.from(z.besitz.keys()).filter((i) => z.besitz[i] === R && nachbarn(i).some((m) => z.besitz[m] === U));
  /** Zwei Punkte derselben Front, einige Zellen auseinander */
  function enden(z: Zustand, weit: number) {
    const f = linie(z);
    const von = f[Math.floor(f.length / 2)] as number;
    const bis = f.find((i) => abschnitt(karte.nachbarn, f, von, i).length >= weit);
    if (bis === undefined) throw new Error("Front zu kurz");
    return { f, von, bis, zellen: abschnitt(karte.nachbarn, f, von, bis) };
  }
  it("die Armee steht nur dort, und er wandert mit der Front", () => {
    const { z, r, da } = front();
    const a = da[0] as Armee;
    const { von, bis, zellen } = enden(z, 6);
    tu(z, r, { typ: "armee.abschnitt", armeen: [a.id], von, bis, gegner: U });
    lauf(z, 6);
    const posten = () =>
      heer(z, "RUS")
        .filter((b) => b.armee === a.id && b.posten >= 0)
        .map((b) => b.posten);
    expect(posten().length).toBeGreaterThan(5);
    // Erschöpfte Brigaden ruhen eine Zelle dahinter
    expect(posten().every((p) => zellen.includes(p) || nachbarn(p).some((i) => zellen.includes(i)))).toBe(true);
    expect(posten().filter((p) => zellen.includes(p)).length).toBeGreaterThan(5);
    // Die Ukraine verliert alles vor dem Abschnitt: Seine Enden rücken an die neue Linie
    for (const i of zellen) for (const m of nachbarn(i)) if (z.besitz[m] === U) z.besitz[m] = R;
    lauf(z, 6);
    const neu = linie(z);
    expect(neu).toContain(a.von);
    expect(neu).toContain(a.bis);
    // Eine Breite aus dem Plan hebt ihn auf
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], abschnitt: 2 });
    expect([a.von, a.bis]).toEqual([-1, -1]);
  });
  it("mehrere Armeen teilen sich die Linie ohne Lücke", () => {
    const { z, r, da } = front();
    const { f, von, bis, zellen } = enden(z, 12);
    const drei = da.slice(0, 3);
    tu(z, r, { typ: "armee.abschnitt", armeen: drei.map((a) => a.id), von, bis, gegner: -1 });
    const teile = drei.map((a) => abschnitt(karte.nachbarn, f, a.von, a.bis));
    expect(zellen.every((i) => teile.some((t) => t.includes(i)))).toBe(true);
    expect(teile.every((t) => t.length < zellen.length)).toBe(true);
    expect(() => tu(z, r, { typ: "armee.abschnitt", armeen: [da[0]?.id as number], von: haupt("CHN"), bis, gegner: U })).toThrow(
      "keine Front",
    );
  });
  it("hebt Spielstände ohne gezogene Abschnitte an", () => {
    const { z } = front();
    lauf(z, 5);
    const o = JSON.parse(sim.packe(z));
    o.version = 3;
    for (const a of o.armeen) {
      delete a.von;
      delete a.bis;
    }
    const neu = JSON.parse(sim.packe(sim.entpacke(JSON.stringify(o))));
    expect(neu.armeen).toEqual(z.armeen);
    expect(neu.version).toBe(SCHEMA);
  });
});
