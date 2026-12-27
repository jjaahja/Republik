import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { KEINE_SEE } from "../../src/shared/karte.ts";
import { Merker, setzeZusammen } from "../../src/shared/teilsendung.ts";
import { type Ansicht, erstelleSim, SCHEMA } from "../../src/sim/index.ts";
import { Lage } from "../../src/sim/lage.ts";
import { versorge } from "../../src/sim/nachschub.ts";
import { ruestungProTag } from "../../src/sim/ruestung.ts";
import { istTauchflotte, triff } from "../../src/sim/see.ts";
import { gesperrteEngen, handel, seeroute } from "../../src/sim/seewege.ts";
import {
  type Armee,
  BLOCKADE,
  BORDRAKETE,
  type Flotte,
  GELEIT,
  HERRSCHAFT,
  IM_HAFEN,
  LANDUNG,
  SEERAKETE,
  type StaatLage,
  UJAGD,
  Z_HAFEN,
  type Zustand,
} from "../../src/sim/zustand.ts";
import { armeen, ausgeglichen, buche, front, HEERE, heer, karte, kopie, lauf, nr, ohneSee, partie, R, sim, tu, U } from "./hilfe.ts";

const lage = (z: Zustand) => new Lage(sim.rahmen, z);
const staat = (z: Zustand, s: number) => z.staaten[s] as StaatLage;
const flotten = (z: Zustand, s: number) => z.flotten.filter((f) => f.staat === s);
const zoneVon = (zelle: number) => karte.seezone[zelle] as number;
const krieg = (z: Zustand, a: number, b: number) =>
  z.kriege.push({ id: ++z.zaehler, seit: z.stunde, angreifer: a, verteidiger: b, a: [a], b: [b], bewegung: 0 });
const enge = (name: string) => karte.engen.findIndex((e) => e.name === name);
/** Japan mit starker Flotte gegen das ferne Neuseeland, ohne Bündnisse und ohne Stäbe */
function pazifik() {
  const { z, ids } = partie(["JPN", "NZL"]);
  z.kriege = [];
  z.pakte = [];
  const [J, N] = [nr("JPN"), nr("NZL")];
  krieg(z, J, N);
  for (const s of [J, N]) {
    staat(z, s).seestab = false;
    // Hier zählen nur die Schiffe
    staat(z, s).lager[SEERAKETE] = 0;
  }
  z.geschwader = [];
  buche(z);
  return { z, j: ids[0] as string, n: ids[1] as string, J, N };
}
const haefen = (z: Zustand, s: number) => sim.rahmen.see.haefen.filter((h) => z.besitz[h] === s);
const stelle = (f: Flotte, zone: number, auftrag: number) => Object.assign(f, { zone, auftrag, ziel: zone, weg: [], rest: 0, hand: 1 });

describe("Seewege", () => {
  it("eine gesperrte Engstelle verlängert den Weg", () => {
    const { z } = partie(["GRC", "EGY"]);
    z.kriege = [];
    const [G, E] = [nr("GRC"), nr("EGY")];
    const von = haefen(z, G)[0] as number;
    const nach = haefen(z, nr("IND"))[0] as number;
    const offen = seeroute(lage(z), G, von, nach);
    krieg(z, G, E);
    const l = lage(z);
    expect(gesperrteEngen(l, G, false)[enge("Suezkanal")]).toBe(1);
    const zu = seeroute(l, G, von, nach);
    expect(offen && zu).toBeTruthy();
    expect(zu?.km).toBeGreaterThan((offen?.km ?? 0) + 5000);
    // Ägypten kann den Kanal auch offen lassen
    staat(z, E).sperren = false;
    expect(gesperrteEngen(lage(z), G, false)[enge("Suezkanal")]).toBe(0);
  });
  it("durch den Bosporus fahren im Krieg nur Handelsschiffe", () => {
    const { z } = front();
    const i = enge("Bosporus und Dardanellen");
    expect(gesperrteEngen(lage(z), R, false)[i]).toBe(0);
    expect(gesperrteEngen(lage(z), R, true)[i]).toBe(1);
  });
  it("ohne eigenen Hafen kommt niemand an Bord", () => {
    const { z, ids } = partie(["CHE"]);
    const b = heer(z, "CHE")[0];
    expect(() =>
      tu(z, ids[0], { typ: "brigade.marsch", brigaden: [b?.id as number], ziel: karte.staaten[nr("ISL")]?.haupt as number }),
    ).toThrow();
  });
});

describe("Blockade", () => {
  it("senkt Seehandel, Rüstung und Versorgung messbar, Geleit mildert sie", () => {
    const messe = (blockade: boolean, geleit: boolean) => {
      const { z, J, N } = pazifik();
      const zonen = [...new Set(haefen(z, N).map(zoneVon))];
      const eigene = flotten(z, J).filter((f) => !istTauchflotte(f));
      if (blockade) for (const [i, f] of eigene.entries()) stelle(f, zonen[i % zonen.length] as number, BLOCKADE);
      if (geleit)
        for (const zone of [...zonen, ...zonen])
          z.flotten.push({
            ...(structuredClone(eigene[0]) as Flotte),
            id: ++z.zaehler,
            staat: N,
            hafen: haefen(z, N)[0] as number,
            zone,
            ziel: zone,
            auftrag: GELEIT,
            hand: 1,
          });
      const l0 = ruestungProTag(lage(z), N);
      lauf(z, 24 * 10);
      const nachZehn = staat(z, N).handel;
      lauf(z, 24 * 50);
      const l = lage(z);
      for (const b of heer(z, "NZL")) b.versorgt = 0;
      versorge(l, N);
      const br = heer(z, "NZL");
      return {
        nachZehn,
        handel: staat(z, N).handel,
        ruestung: ruestungProTag(l, N) / l0,
        versorgt: br.reduce((a, b) => a + b.versorgt, 0) / br.length,
      };
    };
    const [frei, zu, mild] = [messe(false, false), messe(true, false), messe(true, true)];
    expect(frei.handel).toBeGreaterThan(0.95);
    expect(zu.handel).toBeLessThan(0.3);
    expect(zu.ruestung).toBeLessThan(frei.ruestung * 0.92);
    expect(zu.versorgt).toBeLessThan(frei.versorgt * 0.98);
    expect(mild.nachZehn).toBeGreaterThan(zu.nachZehn + 0.1);
  });
  it("Handelswege nennen Seezonen, die zusammenhängen", () => {
    const { z } = front();
    const { anteil, wege } = handel(lage(z), nr("DEU"));
    expect(anteil).toBeGreaterThan(0.9);
    expect(wege.length).toBeGreaterThan(3);
    for (const w of wege)
      for (let i = 1; i < w.weg.length; i++) expect(sim.rahmen.see.wege[w.weg[i - 1] as number]?.some((x) => x[0] === w.weg[i])).toBe(true);
  });
});

describe("Seegefecht", () => {
  it("leere Startschächte machen Schiffe verwundbar", () => {
    const verluste = (voll: boolean) => {
      let summe = 0;
      for (let saat = 1; saat <= 6; saat++) {
        const { z, J, N } = pazifik();
        z.zufall = saat * 7919;
        const zone = zoneVon(haefen(z, N)[0] as number);
        const f = flotten(z, J).find((x) => !istTauchflotte(x)) as Flotte;
        stelle(f, zone, HERRSCHAFT);
        staat(z, N).lager[SEERAKETE] = 100;
        for (const s of [J]) staat(z, s).lager[BORDRAKETE] = 0;
        if (!voll) f.bord = 0;
        const vorher = f.schiffe.reduce((a, x) => a + x, 0);
        lauf(z, 24 * 12);
        const da = z.flotten.find((x) => x.id === f.id);
        summe += vorher - (da?.schiffe.reduce((a, x) => a + x, 0) ?? 0);
      }
      return summe;
    };
    expect(verluste(false)).toBeGreaterThan(verluste(true) * 1.2);
  });
  it("Treffer versenken oder beschädigen, und die Bilanz geht auf", () => {
    const { z } = front();
    lauf(z, 1);
    const f = flotten(z, R).find((x) => !istTauchflotte(x)) as Flotte;
    const vorher = [...f.schiffe, ...f.dock].reduce((a, x) => a + x, 0);
    triff(lage(z), f, 8, U, 4);
    const nachher = [...f.schiffe, ...f.dock].reduce((a, x) => a + x, 0);
    const weg = staat(z, U).versenkt.reduce((a, x) => a + x, 0);
    expect(vorher - nachher).toBe(weg);
    expect(z.versenkungen.length).toBe(weg);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("Schläge auf Häfen beschädigen den Hafen und treffen, was dort liegt", () => {
    const { z, u } = front();
    const f = flotten(z, R).find((x) => sim.rahmen.netz.km(x.hafen, karte.staaten[U]?.haupt as number) < 1300) as Flotte;
    for (const x of flotten(z, R)) Object.assign(x, { zone: -1, auftrag: IM_HAFEN, ziel: -1, weg: [], hand: 1 });
    // Ohne Abwehr zählt nur die Wirkung
    z.stellungen = [];
    staat(z, U).lager[14] += 200;
    buche(z);
    const gesund = f.schiffe.reduce((a, x) => a + x, 0);
    tu(z, u, { typ: "schlag.starten", ziel: f.hafen, art: Z_HAFEN, n: [0, 60, 0] });
    lauf(z, 24);
    expect(z.schaeden[f.hafen]?.[Z_HAFEN]).toBeGreaterThan(5);
    expect(z.flotten.find((x) => x.id === f.id)?.schiffe.reduce((a, x) => a + x, 0) ?? 0).toBeLessThan(gesund);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("geht der Heimathafen verloren, bleibt die Werft zurück und die Flotte verlegt", () => {
    const { z, J } = pazifik();
    const f = flotten(z, J).find((x) => !istTauchflotte(x)) as Flotte;
    f.dock[2] += 1;
    f.schiffe[2] -= 1;
    const { hafen } = f;
    z.besitz[hafen] = nr("NZL");
    lauf(z, 48);
    expect(f.hafen).not.toBe(hafen);
    expect(z.besitz[f.hafen]).toBe(J);
    expect(staat(z, J).bilanz.verloren[19]).toBeGreaterThan(0);
    expect(ausgeglichen(z)).toBe(true);
  });
});

describe("Landung", () => {
  /** Japan landet am dünn besetzten Strand Neuseelands */
  function landung() {
    const p = pazifik();
    const { z, j, J, N } = p;
    const a = armeen(z, "JPN").sort(
      (x, y) => heer(z, "JPN").filter((b) => b.armee === y.id).length - heer(z, "JPN").filter((b) => b.armee === x.id).length,
    )[0] as Armee;
    for (const b of heer(z, "NZL")) Object.assign(b, { ort: karte.staaten[N]?.haupt as number, hand: 1, weg: [] });
    const haupt = karte.staaten[N]?.haupt as number;
    const strand = sim.rahmen.see.kueste
      .filter((i) => z.besitz[i] === N && sim.rahmen.netz.km(i, haupt) > 250 && !((karte.anlagen[i] as number) & 1))
      .sort((x, y) => sim.rahmen.netz.km(x, haupt) - sim.rahmen.netz.km(y, haupt))[0] as number;
    // Japan hat für eine ganze Brigade zu wenig Landungsschiffe
    const f0 = flotten(z, J).find((f) => !istTauchflotte(f)) as Flotte;
    f0.schiffe[4] += 8;
    buche(z);
    // Alle Flotten decken die Überfahrt
    for (const f of flotten(z, J)) if (!istTauchflotte(f)) stelle(f, zoneVon(strand), 5);
    tu(z, j, { typ: "plan.setzen", armeen: [a.id], art: LANDUNG, ziele: [strand] });
    return { ...p, a, strand };
  }
  it("sammelt im Hafen, setzt über, bildet einen Brückenkopf und kämpft an Land weiter", () => {
    const { z, j, J, a, strand } = landung();
    expect(a.auftrag).toBe("reserve");
    expect((karte.anlagen[a.anker] as number) & 1).toBe(1);
    tu(z, j, { typ: "angriff.start", armeen: [a.id], in: 0 });
    let aufSee = 0;
    for (let t = 0; t < 24 * 60 && !z.koepfe.length; t++) {
      sim.tick(z);
      aufSee = Math.max(aufSee, z.brigaden.filter((b) => b.staat === J && b.lage === 2 && b.befehl === 3).length);
      if (!ausgeglichen(z)) throw new Error(`Bilanz stimmt in Stunde ${t} nicht`);
    }
    expect(aufSee).toBeGreaterThan(0);
    expect(z.koepfe).toEqual([[J, strand]]);
    expect(z.besitz[strand]).toBe(J);
    lauf(z, 1);
    expect(a).toMatchObject({ art: 0, auftrag: "front" });
    lauf(z, 48);
    const da = z.brigaden.filter((b) => b.staat === J && b.lage === 0 && sim.rahmen.netz.km(b.ort, strand) < 200);
    expect(da.length).toBeGreaterThan(0);
    expect(Math.max(...da.map((b) => b.versorgt))).toBeGreaterThan(0.3);
    // Reißt der Seeweg ab, geht der Nachschub zu Ende
    const frei = kopie(z);
    z.see = Object.fromEntries(karte.seezonen.map((_, zone) => [zone, [[J, -100, 96]]]));
    for (const x of [frei, z]) versorge(lage(x), J);
    const mittel = (x: Zustand) => {
      const br = x.brigaden.filter((b) => da.some((y) => y.id === b.id));
      return br.reduce((s, b) => s + b.versorgt, 0) / br.length;
    };
    expect(mittel(z)).toBeLessThan(mittel(frei) * 0.5);
  });
  it("eine abgeriegelte Insel ohne Depot hungert, auch wenn ihr Hafen groß ist", () => {
    const { z, J } = pazifik();
    // Eine kleine Insel mit Hafen, auf der nur eine Brigade steht
    const { landmasse, depots } = sim.rahmen.netz;
    const mitDepot = new Set(depots.map((d) => landmasse[d]));
    const insel = sim.rahmen.see.haefen.find((h) => !mitDepot.has(landmasse[h] as number)) as number;
    z.besitz[insel] = J;
    const b = heer(z, "JPN")[0] as Zustand["brigaden"][number];
    Object.assign(b, { ort: insel, posten: -1, hand: 1, weg: [] });
    const versorgt = (sperre: number) => {
      z.see = Object.fromEntries(karte.seezonen.map((_, zone) => [zone, [[J, -sperre, sperre]]]));
      versorge(lage(z), J);
      return b.versorgt;
    };
    const frei = versorgt(0);
    expect(frei).toBeGreaterThan(0.5);
    expect(versorgt(94)).toBeLessThan(frei * 0.3);
  });
  it("prüft Ziel und Weg, bevor sie etwas ändert", () => {
    const { z, j, a } = landung();
    const inland = [...z.besitz.keys()].find((i) => z.besitz[i] === nr("NZL") && karte.seezone[i] === KEINE_SEE) as number;
    const vorher = JSON.stringify(a);
    expect(() => tu(z, j, { typ: "plan.setzen", armeen: [a.id], art: LANDUNG, ziele: [inland] })).toThrow("Küste");
    expect(() =>
      tu(z, j, { typ: "plan.setzen", armeen: [a.id], art: LANDUNG, ziele: [karte.staaten[nr("AUS")]?.haupt as number] }),
    ).toThrow();
    expect(JSON.stringify(a)).toBe(vorher);
  });
});

describe("Flottenbefehle", () => {
  it("auslaufen, teilen, vereinen, freigeben", () => {
    const { z, j, J } = pazifik();
    const f = flotten(z, J).find((x) => !istTauchflotte(x) && x.schiffe[1] > 1) as Flotte;
    const zone = sim.rahmen.see.wege[zoneVon(f.hafen)]?.[0]?.[0] as number;
    tu(z, j, { typ: "see.auftrag", flotten: [f.id], auftrag: HERRSCHAFT, zone });
    expect(f).toMatchObject({ auftrag: HERRSCHAFT, ziel: zone, hand: 1 });
    lauf(z, 24 * 8);
    expect(f.zone).toBe(zone);
    tu(z, j, { typ: "see.auftrag", flotten: [f.id], auftrag: IM_HAFEN, zone: -1 });
    lauf(z, 24 * 8);
    expect(f.zone).toBe(-1);
    const vorher = [...f.schiffe];
    tu(z, j, { typ: "see.teilen", flotte: f.id, schiffe: [0, 1, 0, 0, 0] });
    const neu = z.flotten.at(-1) as Flotte;
    expect(neu.schiffe).toEqual([0, 1, 0, 0, 0]);
    expect(ausgeglichen(z)).toBe(true);
    expect(() => tu(z, j, { typ: "see.teilen", flotte: neu.id, schiffe: [0, 1, 0, 0, 0] })).toThrow("bleiben");
    tu(z, j, { typ: "see.vereinen", flotten: [f.id, neu.id] });
    expect(f.schiffe).toEqual(vorher);
    expect(ausgeglichen(z)).toBe(true);
    tu(z, j, { typ: "see.freigeben", flotten: [f.id] });
    expect(f.hand).toBe(0);
  });
  it("fremde Flotten, U-Boote auf U-Jagd und gesperrte Meere werden abgelehnt", () => {
    const { z, r } = front();
    const [fremd, eigen] = [flotten(z, U)[0], flotten(z, R).find((f) => istTauchflotte(f) && f.zone < 0)] as [Flotte, Flotte];
    expect(() => tu(z, r, { typ: "see.auftrag", flotten: [fremd.id], auftrag: IM_HAFEN, zone: -1 })).toThrow("gibt es nicht");
    expect(() => tu(z, r, { typ: "see.auftrag", flotten: [eigen.id], auftrag: UJAGD, zone: 4 })).toThrow("U-Boote jagen keine");
    const ausSchwarzem = flotten(z, R).find((f) =>
      karte.seezonen[f.zone >= 0 ? f.zone : zoneVon(f.hafen)]?.name.includes("Schwarzes"),
    ) as Flotte;
    expect(() =>
      tu(z, r, { typ: "see.auftrag", flotten: [ausSchwarzem.id], auftrag: BLOCKADE, zone: zoneVon(haefen(z, nr("USA"))[0] as number) }),
    ).toThrow("gesperrt");
  });
});

describe("Sicht auf See", () => {
  it("unentdeckte U-Boote stehen in keiner Nachricht, fremde Flotten nur geschätzt", () => {
    const { z, r, u } = front();
    lauf(z, 72);
    const boot = flotten(z, R).find((f) => istTauchflotte(f) && f.zone >= 0) as Flotte;
    expect(boot).toBeDefined();
    boot.name = "Geheimboot";
    boot.bekannt = -1;
    const a = sim.viewFor(z, u);
    expect(JSON.stringify(a)).not.toContain("Geheimboot");
    for (const x of Object.values(a.fremdeFlotten)) if (x[1] < 0 && x[2] === R) expect(x[6]).toBe(0);
    boot.bekannt = z.stunde + 5;
    expect(Object.values(sim.viewFor(z, u).fremdeFlotten).some((x) => x[0] === boot.zone && x[2] === R && x[6] > 0)).toBe(true);
    // Die Pazifikflotte im Hafen kennt die Ukraine nicht, Namen und Aufträge nie
    expect(Object.keys(a.flotten).map(Number).sort()).toEqual(
      flotten(z, U)
        .map((f) => f.id)
        .sort(),
    );
    for (const f of flotten(z, R)) expect(JSON.stringify(a)).not.toContain(`"${f.name}"`);
    // Auch die eigene Seite erfährt nicht, dass ihr Boot entdeckt ist
    expect(sim.viewFor(z, r).flotten[boot.id]).not.toHaveProperty("bekannt");
    expect(JSON.stringify(a)).not.toContain(String(staat(z, R).lager[SEERAKETE]));
  });
  it("Teilsendungen ergeben dieselbe Seelage wie die volle Sicht", () => {
    const { z, u } = front();
    const m = new Merker();
    let da: Ansicht | null = null;
    for (let t = 0; t < 60; t++) {
      lauf(z, 1);
      da = setzeZusammen(da, JSON.parse(JSON.stringify(m.vergleiche(sim.viewFor(z, u)))));
    }
    expect(da).toEqual(JSON.parse(JSON.stringify(sim.viewFor(z, u))));
  });
});

it("Spielstände von vor dem Seekrieg bekommen ihre Flotte und laufen ausgeglichen weiter", () => {
  const { z } = front();
  lauf(z, 30);
  const o = JSON.parse(sim.packe(z));
  ohneSee(o);
  // Damals gab es die Schiffe in keiner Bilanz
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.besitz).toEqual(z.besitz);
  expect(flotten(neu, R).length).toBeGreaterThan(5);
  expect(ausgeglichen(neu)).toBe(true);
  lauf(neu, 48);
  expect(ausgeglichen(neu)).toBe(true);
  expect(sim.packe(sim.entpacke(sim.packe(neu)))).toBe(sim.packe(neu));
});
it("nach Verlusten meidet der Stab ein Seegebiet, bis genug Zeit vergangen ist", () => {
  const { z } = front();
  lauf(z, 24 * 3);
  const draussen = () =>
    new Set(
      flotten(z, R).flatMap((f) =>
        f.zone >= 0 && !istTauchflotte(f) && !f.hand ? [f.auftrag ? (f.ziel >= 0 ? f.ziel : f.zone) : -1] : [],
      ),
    );
  const zonen = [...draussen()].filter((x) => x >= 0);
  expect(zonen.length).toBeGreaterThan(0);
  const melde = (stunde: number) => {
    z.versenkungen = zonen.flatMap((zone) => [1, 2].map(() => [zone, stunde, R, 2, U] as [number, number, number, number, number]));
  };
  melde(z.stunde);
  lauf(z, 24);
  for (const zone of zonen) expect(draussen().has(zone)).toBe(false);
  // Die Karte zeigt alte Verluste nicht mehr, der Stab kennt sie noch
  melde(z.stunde - spiel.see.meldenStunden - 24);
  lauf(z, 24);
  for (const zone of zonen) expect(draussen().has(zone)).toBe(false);
  z.versenkungen = [];
  lauf(z, 48);
  expect(zonen.some((zone) => draussen().has(zone))).toBe(true);
}, 60_000);

it("gleicher Startwert ergibt denselben Seekrieg, und die Bilanz geht jede Stunde auf", () => {
  const spiele = [1, 2].map(() => {
    const s = erstelleSim(spiel, karte, HEERE);
    const z = s.neueWelt({ seed: 11 });
    for (let t = 0; t < 24 * 20; t++) {
      s.tick(z);
      if (
        !s
          .bilanz(z)
          .flat()
          .every((x) => x === 0)
      )
        throw new Error(`Bilanz stimmt in Stunde ${t} nicht`);
    }
    return s.packe(z);
  });
  expect(spiele[0]).toBe(spiele[1]);
});
