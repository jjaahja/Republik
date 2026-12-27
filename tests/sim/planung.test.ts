import { describe, expect, it } from "vitest";
import type { Aktion } from "../../src/shared/aktionen.ts";
import { breite, laenge } from "../../src/shared/karte.ts";
import { EINSCHLIESSEN, UMGEHEN } from "../../src/shared/umgang.ts";
import type { Ansicht, Zustand } from "../../src/sim/index.ts";
import { grenzeZwischen, laengeVon, stuetzpunkte, waehleFront } from "../../src/web/frontlage.ts";
import { seitenVon } from "../../src/web/lage.ts";
import {
  type Griff,
  griffeVon,
  frueher,
  gruppeFuer,
  inPhase,
  mitNummer,
  mitUmgang,
  mitStaenden,
  nachher,
  offeneOrte,
  ohneZiel,
  planbefehle,
  plangruppen,
  staendeVon,
  umkehr,
  ziehe,
  zielliste,
} from "../../src/web/planung.ts";
import { front, haupt, karte, nachbarn, R, sim, tu, U } from "./hilfe.ts";

const { netz } = sim.rahmen;
const bild = (z: Zustand, id: string) => {
  const a = sim.viewFor(z, id) as Ansicht;
  return { k: karte, a, seiten: seitenVon(karte, a) };
};
/** Nächste Zelle zu einem Ort, so wie der Globus sie findet */
const suche = (b: number, l: number) => {
  let best = 0;
  let min = Infinity;
  const c = Math.cos((b * Math.PI) / 180);
  for (let i = 0; i < karte.n; i++) {
    const dl = ((((laenge(karte, i) - l + 180) % 360) + 360) % 360) - 180;
    const d = (breite(karte, i) - b) ** 2 + (dl * c) ** 2;
    if (d < min) [min, best] = [d, i];
  }
  return best;
};
const depots = (z: Zustand, bei: number, n = 6) =>
  netz.depots
    .filter((i) => z.besitz[i] === U)
    .sort((x, y) => netz.km(x, bei) - netz.km(y, bei))
    .slice(0, n);
/** Alles am Plan und an der Front, was ein Spieler zurücknehmen will */
const abdruck = (z: Zustand) =>
  JSON.stringify([
    z.armeen
      .filter((a) => a.staat === R)
      .map((a) => [
        a.id,
        a.auftrag,
        a.gegner,
        a.ziel,
        a.etappen,
        a.linien,
        a.umgang,
        a.art,
        a.haltung,
        a.start,
        a.rueckfall,
        a.ausbau,
        a.zange,
      ]),
    z.fronten
      .filter((f) => f.staat === R)
      .map((f) => [f.armeen, f.gegner, f.zellen.map((i, j) => [i, f.wer[j]]).sort((x, y) => (x[0] as number) - (y[0] as number))]),
    z.operationen.map((o) => o.phasen.map((p, nr) => [p.armeen, nr ? p.beginn : 0])),
  ]);
/** Drei Armeen, die sich eine Front teilen, die ersten beiden bilden eine Gruppe */
function lage() {
  const f = front();
  const { z, r, da } = f;
  const [x, y, w] = da as [(typeof da)[0], (typeof da)[0], (typeof da)[0]];
  const s = bild(z, r);
  tu(z, r, {
    typ: "front.setzen",
    armeen: [x.id, y.id, w.id],
    punkte: stuetzpunkte(waehleFront(s, [haupt("UKR")])?.zellen ?? []),
    gegner: U,
    dazu: false,
  });
  tu(z, r, { typ: "gruppe.neu", name: "Nord", armeen: [x.id, y.id] });
  return { ...f, x, y, w };
}
/** Führt den Befehl aus, nimmt ihn zurück und vergleicht */
function hinUndZurueck(z: Zustand, r: string, aktion: Aktion) {
  const vorher = abdruck(z);
  const zurueck = umkehr(bild(z, r), aktion);
  tu(z, r, aktion);
  expect(abdruck(z)).not.toBe(vorher);
  expect(Array.isArray(zurueck)).toBe(true);
  for (const b of mitNummer(bild(z, r).a, zurueck as Aktion[])) tu(z, r, b);
  expect(JSON.parse(abdruck(z))).toEqual(JSON.parse(vorher));
}

describe("Planungsansicht: Gruppen und Griffe", () => {
  it("Armeegruppen und einzelne Armeen planen je für sich", () => {
    const { z, r, x, y, w } = lage();
    const { a } = bild(z, r);
    const l = plangruppen(a);
    expect(l[0]).toMatchObject({ name: "Nord", armeen: [x.id, y.id] });
    expect(l.slice(1).every((g) => g.id < 0 && g.armeen.length === 1)).toBe(true);
    expect(gruppeFuer(a, [w.id])).toBe(-w.id);
    expect(gruppeFuer(a, [y.id])).toBe(l[0]?.id);
  });
  it("Ziel ziehen: Die Vorgabe wandert mit, die anderen Etappen bleiben, die Vorschau gleicht dem Ergebnis", () => {
    const { z, r, x, y } = lage();
    const [p, q, n] = depots(z, x.anker) as [number, number, number];
    tu(z, r, { typ: "plan.setzen", armeen: [x.id, y.id], ziele: [p, q], umgang: [[p, EINSCHLIESSEN]] });
    const s = bild(z, r);
    const g = griffeVon(s, [x.id, y.id]);
    expect(g.filter((e) => e.art === "ziel").map((e) => e.zelle)).toEqual([p, q]);
    const zug = ziehe(s, g.find((e) => e.zelle === p) as Griff, n, suche);
    expect(zug.grund).toBe("");
    const vorschau = mitStaenden(s.a, zug.staende);
    for (const b of zug.befehle) tu(z, r, b);
    for (const e of [x, y]) {
      expect([e.ziel, ...e.etappen]).toEqual([n, q]);
      expect(e.umgang).toEqual({ [n]: EINSCHLIESSEN });
    }
    const danach = bild(z, r).a;
    for (const e of [x, y]) {
      expect(vorschau.armeen[e.id]).toMatchObject({ ziel: n, etappen: [q], umgang: danach.armeen[e.id]?.umgang });
      expect(vorschau.linien[e.id]?.linien ?? {}).toEqual(danach.linien[e.id]?.linien ?? {});
    }
  });
  it("Ziehen in eigenes oder neutrales Land geht nicht und sagt warum", () => {
    const { z, r, x } = lage();
    const [p, q] = depots(z, x.anker) as [number, number];
    tu(z, r, { typ: "plan.setzen", armeen: [x.id], ziele: [p, q] });
    const s = bild(z, r);
    const g = griffeVon(s, [x.id])[0] as Griff;
    expect(ziehe(s, g, haupt("RUS"), suche)).toMatchObject({ befehle: [], grund: expect.stringContaining("eigener") });
    expect(ziehe(s, g, haupt("ROU"), suche).grund).toContain("kein Krieg");
    expect(ziehe(s, g, q, suche).grund).toContain("steht schon");
  });
  it("Linie ziehen: in der Mitte wandert sie im Ganzen, am Ende bleibt das andere stehen", () => {
    const { z, r, x, y } = lage();
    const [p, q] = depots(z, x.anker, 40).filter((i) => netz.km(i, x.anker) > 120) as [number, number];
    const weit = depots(z, x.anker, 40).find((i) => netz.km(i, p) > 180 && netz.km(i, x.anker) > 120) as number;
    expect(q).toBeDefined();
    tu(z, r, { typ: "plan.linie", armeen: [x.id, y.id], punkte: [p, weit], dazu: false });
    const s = bild(z, r);
    const l = griffeVon(s, [x.id, y.id]).filter((g) => g.art === "linie");
    expect(l.map((g) => g.art === "linie" && g.teil)).toEqual(["anfang", "mitte", "ende"]);
    const [anfang, mitte, ende] = l as [Griff, Griff, Griff];
    const lang = laengeVon(karte, anfang.art === "linie" ? anfang.linie.zellen : []);
    const ziel = nachbarn(nachbarn(mitte.zelle)[0] as number).find((i) => z.besitz[i] === U && netz.km(i, mitte.zelle) > 60) as number;
    const zug = ziehe(s, mitte, ziel, suche);
    expect(zug.grund).toBe("");
    const neu = griffeVon({ ...s, a: mitStaenden(s.a, zug.staende) }, [x.id, y.id]).filter((g) => g.art === "linie");
    // Ein Stück darf in eigenes Land geraten und fällt dann weg, die Form bleibt
    expect(netz.km(neu[1]?.zelle ?? 0, ziel)).toBeLessThan(130);
    const jetzt = neu[0]?.art === "linie" ? neu[0].linie.zellen : [];
    expect(laengeVon(karte, jetzt)).toBeGreaterThan(lang * 0.6);
    for (const b of zug.befehle) tu(z, r, b);
    expect(Object.keys(x.linien)).toHaveLength(1);
    expect(x.linien[x.ziel]?.every((i) => z.besitz[i] === U)).toBe(true);
    // Am Ende gefasst: Der Anfang rührt sich nicht
    const t = bild(z, r);
    const h = griffeVon(t, [x.id, y.id]).filter((g) => g.art === "linie") as Griff[];
    const e = h.at(-1) as Griff;
    const dort = nachbarn(e.zelle).find((i) => z.besitz[i] === U) as number;
    const zug2 = ziehe(t, e, dort, suche);
    expect(zug2.grund).toBe("");
    const nach = griffeVon({ ...t, a: mitStaenden(t.a, zug2.staende) }, [x.id, y.id]).filter((g) => g.art === "linie");
    expect([nach[0]?.zelle, nach.at(-1)?.zelle]).toContain(h[0]?.zelle);
    expect(ende.zelle).not.toBe(anfang.zelle);
  });
  it("Grenze zwischen Armeen hat einen Griff", () => {
    const { z, r, x, y } = lage();
    const s = bild(z, r);
    const g = griffeVon(s, [x.id, y.id]).filter((e) => e.art === "grenze");
    expect(g.length).toBeGreaterThan(0);
    const [p, q] = (g[0] as Extract<Griff, { art: "grenze" }>).armeen;
    expect(g[0]?.zelle).toBe(grenzeZwischen(s, p, q));
    const f = s.a.fronten[x.front] as Ansicht["fronten"][string];
    const weiter = f.zellen.filter((_, i) => f.wer[i] === q)[2] as number;
    const zug = ziehe(s, g[0] as Griff, weiter, suche);
    expect(zug.befehle).toEqual([{ typ: "front.grenze", armeen: [p, q], zelle: weiter }]);
    for (const b of zug.befehle) tu(z, r, b);
  });
  it("umgangener Ort: Die Warnung verschwindet, sobald eine Armee ihn nimmt oder einschließt", () => {
    const { z, r, x, y } = lage();
    const [p, q] = depots(z, x.anker) as [number, number];
    tu(z, r, { typ: "plan.setzen", armeen: [x.id], ziele: [p, q], umgang: [[p, UMGEHEN]] });
    expect(offeneOrte(bild(z, r), [x.id])).toEqual([p]);
    tu(z, r, { typ: "plan.setzen", armeen: [y.id], ziele: [p], umgang: [[p, EINSCHLIESSEN]] });
    expect(offeneOrte(bild(z, r), [x.id])).toEqual([]);
  });
  it("Große Pläne gehen in Teilen unter der Grenze des Servers", () => {
    const { z, r, x, y } = lage();
    const [p] = depots(z, x.anker) as [number];
    tu(z, r, { typ: "plan.setzen", armeen: [x.id, y.id], ziele: [p] });
    const viel = Array.from({ length: 40 }, () => staendeVon(bild(z, r).a, [x.id])[0]).map((s) => ({
      ...(s as NonNullable<typeof s>),
      rueckfall: Array.from({ length: 300 }, (_, i) => 40_000 + i),
    }));
    const l = planbefehle(viel);
    expect(l.length).toBeGreaterThan(1);
    expect(l.every((b) => JSON.stringify({ t: "aktion", id: "x".repeat(40), aktion: b }).length < 32_768)).toBe(true);
    expect(l.flatMap((b) => (b.typ === "plan.stand" ? b.staende : []))).toHaveLength(40);
  });
});

describe("Rückgängig", () => {
  it("Ziele, Vorgaben und Linien", () => {
    const { z, r, x, y } = lage();
    const [p, q, n] = depots(z, x.anker) as [number, number, number];
    hinUndZurueck(z, r, { typ: "plan.setzen", armeen: [x.id, y.id], ziele: [p, q], umgang: [[p, UMGEHEN]] });
    tu(z, r, { typ: "plan.setzen", armeen: [x.id], ziele: [p, q], umgang: [[p, UMGEHEN]], haltung: 2 });
    hinUndZurueck(z, r, { typ: "plan.setzen", armeen: [x.id], ziele: [n], art: 1 });
    hinUndZurueck(z, r, { typ: "plan.linie", armeen: [x.id, y.id], punkte: [p, n], dazu: false });
    hinUndZurueck(z, r, { typ: "plan.linie", armeen: [x.id, y.id], punkte: [q, n], dazu: true });
  });
  it("Rückfalllinie", () => {
    const { z, r, x } = lage();
    const l = [...z.besitz.keys()].filter((i) => z.besitz[i] === R && netz.km(i, x.anker) < 150 && netz.km(i, x.anker) > 90).slice(0, 2);
    hinUndZurueck(z, r, { typ: "plan.rueckfall", armeen: [x.id], punkte: l, ausbau: true });
  });
  it("Zange: Auch die alte Front und die alten Ziele kommen zurück, und eine geänderte Zange bleibt eine", () => {
    const { z, r, x, y, w } = lage();
    const [p, q] = depots(z, x.anker) as [number, number];
    const [a, b] = [
      [x, y],
      [x, w],
      [y, w],
    ].sort((m, n) => netz.km(n[0]?.anker ?? 0, n[1]?.anker ?? 0) - netz.km(m[0]?.anker ?? 0, m[1]?.anker ?? 0))[0] as [typeof x, typeof x];
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [p] });
    hinUndZurueck(z, r, { typ: "plan.zange", armeen: [a.id, b.id], treff: q });
    tu(z, r, { typ: "plan.zange", armeen: [a.id, b.id], treff: q });
    expect(a.zange).toBe(b.id);
    const s = bild(z, r);
    const g = griffeVon(s, [a.id]).find((e) => e.art === "treff") as Griff;
    expect(g.zelle).toBe(q);
    hinUndZurueck(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [p] });
    for (const c of ziehe(s, g, p, suche).befehle) tu(z, r, c);
    expect([a.zange, a.etappen.at(-1) ?? a.ziel, b.etappen.at(-1) ?? b.ziel]).toEqual([b.id, p, p]);
  });
  it("Grenze und Front", () => {
    const { z, r, x, y, w } = lage();
    const s = bild(z, r);
    const g = griffeVon(s, [x.id, y.id, w.id]).find((e) => e.art === "grenze") as Extract<Griff, { art: "grenze" }>;
    const f = s.a.fronten[x.front] as Ansicht["fronten"][string];
    const weiter = f.zellen
      .filter((_, i) => f.wer[i] === g.armeen[1])
      .sort((p, q) => netz.km(p, g.zelle) - netz.km(q, g.zelle))[3] as number;
    hinUndZurueck(z, r, { typ: "front.grenze", armeen: g.armeen, zelle: weiter });
    tu(z, r, { typ: "front.grenze", armeen: g.armeen, zelle: weiter });
    hinUndZurueck(z, r, {
      typ: "front.setzen",
      armeen: [x.id],
      punkte: [f.zellen[4] as number, f.zellen[9] as number],
      gegner: U,
      dazu: false,
    });
  });
  it("Phasen: anlegen, umstellen, verschieben", () => {
    const { z, r, x, y, w } = lage();
    const [p] = depots(z, x.anker) as [number];
    tu(z, r, { typ: "plan.setzen", armeen: [x.id, y.id, w.id], ziele: [p] });
    hinUndZurueck(z, r, { typ: "operation.neu", name: "Probe", phasen: [[x.id], [y.id]] });
    tu(z, r, { typ: "operation.neu", name: "Probe", phasen: [[x.id], [y.id]] });
    const operation = z.operationen[0]?.id as number;
    tu(z, r, { typ: "operation.beginn", operation, phase: 1, beginn: [1, 48] });
    hinUndZurueck(z, r, { typ: "operation.beginn", operation, phase: 1, beginn: [1, 72] });
    hinUndZurueck(z, r, { typ: "operation.zuteilen", operation, armeen: [w.id], phase: 2 });
    hinUndZurueck(z, r, { typ: "operation.zuteilen", operation, armeen: [x.id], phase: 1 });
    hinUndZurueck(z, r, { typ: "operation.zuteilen", operation, armeen: [y.id], phase: 0 });
    hinUndZurueck(z, r, { typ: "operation.zuteilen", operation, armeen: [y.id], phase: -1 });
  });
  it("Was nicht zum Plan gehört, bleibt außen vor", () => {
    const { z, r, x } = lage();
    expect(umkehr(bild(z, r), { typ: "angriff.start", armeen: [x.id], in: 0 })).toBeNull();
  });
});

describe("Zielliste", () => {
  it("fasst gleiche Ziele zusammen und ändert Vorgabe, Reihenfolge und Bestand", () => {
    const { z, r, id } = front();
    const [x, y, w] = depots(z, haupt("UKR")) as [number, number, number];
    tu(z, r, { typ: "plan.setzen", armeen: [id[0], id[1]], ziele: [x, y] });
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], ziele: [x, y, w] });
    const l = () => zielliste(bild(z, r), [id[0], id[1]]);
    expect(l().map((t) => [t.zelle, t.armeen.length])).toEqual([
      [x, 2],
      [y, 2],
      [w, 1],
    ]);
    for (const b of mitUmgang(bild(z, r), l()[0] as never, UMGEHEN)) tu(z, r, b);
    expect(l()[0]?.umgang).toBe(UMGEHEN);
    for (const b of frueher(bild(z, r), l()[1] as never)) tu(z, r, b);
    expect(l().map((t) => t.zelle)).toEqual([y, x, w]);
    // Bei der Armee, für die der Ort jetzt das letzte Ziel ist, geht Umgehen nicht mehr
    expect(z.armeen.find((a) => a.id === id[0])?.umgang[x] ?? 0).toBe(0);
    for (const b of ohneZiel(bild(z, r), l()[0] as never)) tu(z, r, b);
    expect(l().map((t) => t.zelle)).toEqual([x, w]);
  });
  it("Wer allein ist, kann keine zweite Phase aufmachen", () => {
    const { z, r, id } = front();
    const [x] = depots(z, haupt("UKR")) as [number];
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [x] });
    expect(inPhase(bild(z, r), R, [id[0]], 1)).toMatch(/zuerst einer anderen Gruppe/);
    expect(inPhase(bild(z, r), R, [id[0]], -1)).toMatch(/in keiner Phase/);
    const neu = inPhase(bild(z, r), R, [id[1]], 1);
    expect(neu).toMatchObject({ typ: "operation.neu", phasen: [[id[0]], [id[1]]] });
  });
  it("Das gewählte Ziel bleibt nach dem Ziehen gewählt", () => {
    const { z, r, id } = front();
    const [x, y] = depots(z, haupt("UKR")) as [number, number];
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [x] });
    const s = bild(z, r);
    const griff = griffeVon(s, [id[0]]).find((g) => g.art === "ziel") as Griff;
    const zug = ziehe(s, griff, y, suche);
    expect(nachher(zug, x)).toBe(y);
    expect(nachher(zug, y)).toBeUndefined();
  });
});
