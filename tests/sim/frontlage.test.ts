import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import type { Ansicht } from "../../src/sim/index.ts";
import {
  eigeneFronten,
  etappenVon,
  gegenAlle,
  keilziele,
  laengeVon,
  linieAus,
  nachbarnAn,
  planVon,
  stuetzpunkte,
  verschiebeEnde,
  waehleFront,
} from "../../src/web/frontlage.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { front, haupt, karte, lauf, nachbarn, nr, sim, tu, U } from "./hilfe.ts";

/** Lage aus Sicht eines Spielers, wie sie der Browser kennt */
const bild = (z: Parameters<typeof sim.viewFor>[0], id: string) => {
  const a = sim.viewFor(z, id) as Ansicht;
  return { k: karte, a, seiten: seitenVon(karte, a) };
};
const auf = (l: readonly number[]) => [...l].sort((x, y) => x - y);

describe("Front wählen im Browser", () => {
  it("ein Tipp ins Land des Gegners nimmt die ganze Front zu ihm, der Server versteht dasselbe", () => {
    const { z, r, id } = front();
    const s = bild(z, r);
    const w = waehleFront(s, [haupt("UKR")]);
    if (!w) throw new Error("keine Front");
    expect(w.gegner).toBe(U);
    expect(laengeVon(karte, w.zellen)).toBeGreaterThan(400);
    tu(z, r, { typ: "front.setzen", armeen: id, punkte: stuetzpunkte(w.zellen), gegner: w.gegner, dazu: true });
    const f = z.fronten.find((x) => x.armeen.includes(id[0])) as (typeof z.fronten)[number];
    expect(auf(f.zellen.filter((_, i) => f.wer[i]))).toEqual(auf(w.zellen));
  });
  it("an den Griffen gekürzt bleibt ein zusammenhängendes Stück, das der Server genauso übernimmt", () => {
    const { z, r, id } = front();
    const s = bild(z, r);
    const ganz = waehleFront(s, [haupt("UKR")]);
    if (!ganz) throw new Error("keine Front");
    const drittel = Math.floor(ganz.zellen.length / 3);
    const links = verschiebeEnde(s, ganz, true, ganz.zellen[drittel] as number);
    const kurz = verschiebeEnde(s, links, false, ganz.zellen[drittel * 2] as number);
    expect(kurz.zellen).toEqual(ganz.zellen.slice(drittel, drittel * 2 + 1));
    tu(z, r, { typ: "front.setzen", armeen: [id[0]], punkte: stuetzpunkte(kurz.zellen), gegner: U, dazu: false });
    const f = z.fronten.find((x) => x.armeen.includes(id[0])) as (typeof z.fronten)[number];
    const da = new Set(f.zellen.filter((_, i) => f.wer[i] === id[0]));
    // Der Rand darf um einzelne Nachbarzellen abweichen, die Mitte nicht
    expect(kurz.zellen.filter((i) => !da.has(i)).length).toBeLessThanOrEqual(1);
    expect(da.size).toBeLessThanOrEqual(kurz.zellen.length + 3);
  });
  it("alle Feinde zugleich gibt es nur, wenn es mehrere sind", () => {
    const { z, r } = front();
    const s = bild(z, r);
    const mehr = eigeneFronten(s).filter((f) => f.krieg && f.gegner >= 0).length > 1;
    expect(eigeneFronten(s).some((f) => f.gegner < 0)).toBe(mehr);
    const w = waehleFront(s, [haupt("UKR")]);
    if (w) expect(gegenAlle(s, w, true).gegner).toBe(mehr ? -1 : U);
  });
});

describe("Plan auf der Karte", () => {
  it("zeigt Streifen, Linien und deren Fortschritt nur aus der eigenen Sicht", () => {
    const { z, r, u, id } = front();
    const w = waehleFront(bild(z, r), [haupt("UKR")]);
    if (!w) throw new Error("keine Front");
    tu(z, r, { typ: "front.setzen", armeen: id, punkte: stuetzpunkte(w.zellen), gegner: U, dazu: true });
    // Die Zellen gleich vor der Front, von einem Ende zum anderen
    const vorn = w.zellen.map((i) => nachbarn(i).find((m) => z.besitz[m] === U) as number);
    tu(z, r, { typ: "plan.linie", armeen: id, punkte: linieAus(karte, [vorn]).slice(0, spiel.grenzen.zellenJeLinie), dazu: false });
    const s = bild(z, r);
    const e = planVon(s, new Set(id), null);
    expect(e.streifen.length).toBeGreaterThanOrEqual(id.length);
    expect(e.linien.length).toBeGreaterThan(0);
    expect(nachbarnAn(s, id[0]).length).toBeGreaterThan(0);
    for (const n of id) for (const x of etappenVon(s, n)) expect(x.genommen).toBe(0);
    // Der Gegner sieht davon nichts
    const fremd = bild(z, u);
    expect(planVon(fremd, new Set(), null).linien).toEqual([]);
    expect(Object.values(fremd.a.fronten).some((f) => f.armeen.some((n) => id.includes(n)))).toBe(false);
    lauf(z, 24);
    expect(planVon(bild(z, r), new Set(id), null).streifen.length).toBeGreaterThanOrEqual(id.length);
  });
  it("macht aus einem gezeichneten Keil höchstens so viele Ziele wie erlaubt und endet am Ende", () => {
    const { z, r } = front();
    const s = bild(z, r);
    const weg = linieAus(karte, [[haupt("UKR"), haupt("POL"), haupt("DEU"), haupt("FRA"), haupt("ITA")]]);
    const ziele = keilziele(s, weg, spiel.grenzen.etappenJeArmee);
    expect(ziele.length).toBeLessThanOrEqual(spiel.grenzen.etappenJeArmee);
    expect(ziele.at(-1)).toBe(haupt("ITA"));
    // Die Biegungen bleiben erhalten
    expect(ziele.length).toBeGreaterThanOrEqual(3);
    expect(nr("ITA")).toBeGreaterThanOrEqual(0);
  });
});
