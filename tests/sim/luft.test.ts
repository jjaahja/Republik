import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { beschaedige, type Salve, starte, startplatz, wehreAb } from "../../src/sim/fernwaffen.ts";
import { Lage } from "../../src/sim/lage.ts";
import { versorge } from "../../src/sim/nachschub.ts";
import {
  type Geschwader,
  HUB,
  JET,
  type StaatLage,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  Z_DEPOT,
  Z_FLUGPLATZ,
  type Zustand,
} from "../../src/sim/zustand.ts";
import { ausgeglichen, front, haupt, heer, karte, kopie, lauf, nr, partie, R, sim, tu, U } from "./hilfe.ts";

const lage = (z: Zustand) => new Lage(sim.rahmen, z);
const staat = (z: Zustand, s: number) => z.staaten[s] as StaatLage;
const kiew = haupt("UKR");

/** Mittlerer Schaden einer Salve über viele Versuche */
function wirkung(z: Zustand, ziel: number, n: Salve) {
  let summe = 0;
  for (let i = 0; i < 40; i++) {
    const x = kopie(z);
    x.zufall = i * 7919 + 1;
    wehreAb(lage(x), ziel, U, n).forEach((d, w) => {
      summe += d * (spiel.fern.wirkung[w] as number);
    });
  }
  return summe / 40;
}

describe("Fernwaffen", () => {
  it("ohne Abwehrmunition kommt alles durch", () => {
    const { z } = front();
    for (const g of z.geschwader) g.auftrag = 0;
    expect(wehreAb(lage(z), kiew, U, [50, 20, 10])).not.toEqual([50, 20, 10]);
    for (const i of [10, 11, 12]) staat(z, U).lager[i] = 0;
    expect(wehreAb(lage(z), kiew, U, [50, 20, 10])).toEqual([50, 20, 10]);
  });

  it("ein gemischter Angriff schlägt einen gleich teuren einfachen", () => {
    const { z } = front();
    const [d, m, b] = [13, 14, 15].map((i) => spiel.ruestung.kosten[i] as number) as Salve;
    // Eine große Stadt mit gestaffelter Abwehr. Was nicht in eine Salve passt, kommt als zweite Welle.
    const stadt = (sim.rahmen.netz.depots as number[]).find((i) => sim.rahmen.netz.ortsname(i) === "Odessa") as number;
    const geld = 100;
    const w = wirkung(z, stadt, [(geld * 0.4) / d, (geld * 0.3) / m, (geld * 0.3) / b].map(Math.round) as Salve);
    const einfach = (i: number, stueck: number) => {
      const wellen = Math.ceil(stueck / (spiel.fern.hoechstensJeSchlag[i] as number));
      const n: Salve = [0, 0, 0];
      n[i] = Math.round(stueck / wellen);
      return wirkung(z, stadt, n) * wellen;
    };
    expect(w).toBeGreaterThan(einfach(0, geld / d));
    expect(w).toBeGreaterThan(einfach(1, geld / m));
    expect(w).toBeGreaterThan(einfach(2, geld / b));
  });

  it("ein zerstörtes Depot senkt den Nachschub", () => {
    const { z } = front();
    lauf(z, 24);
    const mittel = (x: Zustand) => heer(x, "UKR").reduce((a, b) => a + b.versorgt, 0) / heer(x, "UKR").length;
    const heil = kopie(z);
    const kaputt = kopie(z);
    const l = lage(kaputt);
    for (const d of sim.rahmen.netz.depots) if (kaputt.besitz[d] === U) beschaedige(l, d, Z_DEPOT, 90, R);
    for (const [x, y] of [
      [heil, lage(heil)],
      [kaputt, l],
    ] as const) {
      for (const b of x.brigaden) b.versorgt = 0;
      versorge(y, U);
    }
    expect(mittel(kaputt)).toBeLessThan(mittel(heil) * 0.7);
    expect(ausgeglichen(kaputt)).toBe(true);
  });

  it("fliegt, schlägt ein, verbraucht die Waffen und meldet beiden Seiten das Ergebnis", () => {
    const { z, r } = front();
    tu(z, r, { typ: "luft.stab", was: "fern", an: false });
    const vorher = staat(z, R).lager[14];
    expect(() => tu(z, r, { typ: "schlag.starten", ziel: haupt("POL"), art: Z_DEPOT, n: [1, 0, 0] })).toThrow("nicht im Krieg");
    expect(() => tu(z, r, { typ: "schlag.starten", ziel: kiew, art: Z_DEPOT, n: [0, 9e4, 0] })).toThrow("habt ihr nicht");
    tu(z, r, { typ: "schlag.starten", ziel: kiew, art: Z_DEPOT, n: [200, 60, 30] });
    expect(staat(z, R).lager[14]).toBe(vorher - 60);
    expect(ausgeglichen(z)).toBe(true);
    const [x] = z.schlaege;
    lauf(z, (x?.an ?? 0) - z.stunde);
    expect(z.schlaege.some((y) => y.id === x?.id)).toBe(false);
    expect(z.einschlaege.some((y) => y[0] === kiew && y[3] === 290)).toBe(true);
    expect(z.schaeden[kiew]?.[Z_DEPOT]).toBeGreaterThan(0);
    expect(staat(z, U).meldungen.some((m) => m.text.includes("abgefangen"))).toBe(true);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("schießt nicht weiter, als die Waffe reicht", () => {
    const { z } = front();
    const l = lage(z);
    const [, km] = startplatz(l, U, haupt("CHN"));
    expect(km).toBeGreaterThan(3000);
    expect(starte(l, U, haupt("CHN"), Z_DEPOT, [10, 10, 10])).toBeNull();
  });
});

describe("Luftwaffe", () => {
  it("Geschwader wirken nur in Reichweite ihres Flugplatzes", () => {
    const { z, r } = front();
    const g = z.geschwader.find((x) => x.staat === R && x.art === JET) as Zustand["geschwader"][number];
    g.ort = haupt("RUS");
    const fern = karte.zonen.findIndex((x) => sim.rahmen.netz.km(x.mitte, g.ort) > 4000);
    const nah = karte.zone[kiew] as number;
    expect(() => tu(z, r, { typ: "luft.auftrag", geschwader: [g.id], auftrag: UEBERLEGENHEIT, zone: fern, ziel: -1 })).toThrow(
      "Reichweite",
    );
    tu(z, r, { typ: "luft.auftrag", geschwader: [g.id], auftrag: UEBERLEGENHEIT, zone: nah, ziel: -1 });
    expect(g).toMatchObject({ zone: nah, hand: 1 });
    // Von Hand in eine zu ferne Zone gesetzt: Es passiert nichts
    for (const x of z.geschwader) Object.assign(x, { auftrag: 0, zone: -1, hand: 1 });
    Object.assign(g, { auftrag: UEBERLEGENHEIT, zone: fern });
    lauf(z, 24);
    expect(z.himmel).toEqual({});
  });

  it("Luftüberlegenheit wächst mit den eigenen Einsätzen", () => {
    const { z, r } = front();
    tu(z, r, { typ: "luft.stab", was: "luft", an: false });
    const zone = karte.zone[haupt("UKR")] as number;
    const da = z.geschwader.filter((x) => x.staat === R && x.art === JET);
    for (const g of da)
      g.ort = sim.rahmen.flugplaetze
        .filter((i) => z.besitz[i] === R)
        .sort((a, b) => sim.rahmen.netz.km(a, kiew) - sim.rahmen.netz.km(b, kiew))[0] as number;
    const nach = (n: number) => {
      const x = kopie(z);
      tu(x, r, { typ: "luft.auftrag", geschwader: da.slice(0, n).map((g) => g.id), auftrag: UEBERLEGENHEIT, zone, ziel: -1 });
      lauf(x, 48);
      return x.himmel[zone]?.find((y) => y[0] === R)?.[1] ?? 0;
    };
    expect(nach(20)).toBeGreaterThan(nach(3));
  });

  it("Hubschrauber fliegen nur zur Unterstützung", () => {
    const { z, r } = front();
    const g = z.geschwader.filter((x) => x.staat === R && x.art !== JET).map((x) => x.id);
    const zone = karte.zone[kiew] as number;
    expect(() => tu(z, r, { typ: "luft.auftrag", geschwader: g, auftrag: UEBERLEGENHEIT, zone, ziel: -1 })).toThrow("Hubschrauber");
    expect(UNTERSTUETZUNG).toBe(2);
  });

  it("wer den Flugplatz verliert, weicht aus und lässt die Werkstatt zurück", () => {
    const { z } = front();
    const g = z.geschwader.find((x) => x.staat === U && x.art === JET) as Zustand["geschwader"][number];
    g.kaputt = 3;
    g.zahl -= 3;
    const { ort } = g;
    z.besitz[ort] = R;
    lauf(z, 12);
    expect(g.ort).not.toBe(ort);
    expect(z.besitz[g.ort]).toBe(U);
    expect(staat(z, U).bilanz.verloren[JET]).toBeGreaterThanOrEqual(3);
    expect(ausgeglichen(z)).toBe(true);
  });

  it("ein getroffener Flugplatz kostet abgestellte Maschinen", () => {
    const { z } = front();
    const g = z.geschwader.find((x) => x.staat === U && x.art === JET) as Zustand["geschwader"][number];
    const vorher = g.zahl;
    beschaedige(lage(z), g.ort, Z_FLUGPLATZ, 100, R);
    expect(g.zahl).toBeLessThan(vorher);
    expect(ausgeglichen(z)).toBe(true);
  });
});

it("Hubschrauber starten auch von Städten, Flugzeuge brauchen einen Flugplatz", () => {
  // Aserbaidschan hat nur in Baku einen Flughafen, weiter weg von der Front, als Hubschrauber fliegen
  const { z, ids } = partie(["AZE"]);
  const [ich, wir] = [nr("AZE"), ids[0]];
  const { netz, istFlugplatz } = sim.rahmen;
  const stadt = netz.depots.find((i) => karte.kontrolle[i] === ich && !istFlugplatz[i]) as number;
  const hub = z.geschwader.find((g) => g.staat === ich && g.art === HUB) as Geschwader;
  const jet = z.geschwader.find((g) => g.staat === ich && g.art === JET) as Geschwader;
  expect(() => tu(z, wir, { typ: "luft.verlegen", geschwader: [jet.id], ort: stadt })).toThrow("Nur Hubschrauber");
  expect(() => tu(z, wir, { typ: "luft.verlegen", geschwader: [hub.id, jet.id], ort: stadt })).toThrow("Nur Hubschrauber");
  tu(z, wir, { typ: "luft.verlegen", geschwader: [hub.id], ort: stadt });
  expect(hub.ort).toBe(stadt);
  // Der Stab macht das im Krieg von sich aus
  const x = partie(["CHE"]);
  x.z.kriege.push({ id: ++x.z.zaehler, seit: 0, angreifer: ich, verteidiger: nr("ARM"), a: [ich], b: [nr("ARM")], bewegung: 0 });
  lauf(x.z, 24 * 4);
  const flotte = x.z.geschwader.filter((g) => g.staat === ich && g.art === HUB);
  expect(flotte.length).toBeGreaterThan(0);
  expect(flotte.every((g) => g.auftrag === UNTERSTUETZUNG && g.zone >= 0)).toBe(true);
});

it("Batterien verlegen, aufstellen und die eigene Abwehr führen", () => {
  const { z, ids } = partie(["DEU"]);
  const d = ids[0] as string;
  const D = nr("DEU");
  const x = z.stellungen.find((y) => y.staat === D) as Zustand["stellungen"][number];
  const ziel = sim.rahmen.netz.depots.find((i) => z.besitz[i] === D && i !== x.ort) as number;
  expect(() => tu(z, d, { typ: "abwehr.verlegen", stellung: x.id, zahl: 99, ort: ziel })).toThrow("nur");
  expect(() => tu(z, d, { typ: "abwehr.verlegen", stellung: x.id, zahl: 1, ort: haupt("CHE") })).toThrow("eigenem");
  tu(z, d, { typ: "abwehr.verlegen", stellung: x.id, zahl: 1, ort: ziel });
  expect(z.stellungen.some((y) => y.staat === D && y.ort === ziel && y.hand === 1 && y.bis > z.stunde)).toBe(true);
  expect(() => tu(z, d, { typ: "abwehr.aufstellen", art: 1, zahl: 50, ort: ziel })).toThrow("nicht im Lager");
  tu(z, d, { typ: "abwehr.feuer", stufe: 2 });
  expect(staat(z, D).feuer).toBe(2);
  expect(ausgeglichen(z)).toBe(true);
});

it("alle siebzehn Güter gehen auch nach Wochen mit Luftkrieg genau auf, gleicher Startwert ergibt dasselbe", () => {
  const a = partie(["RUS", "UKR"], "dauerwelt", 11).z;
  const b = partie(["RUS", "UKR"], "dauerwelt", 11).z;
  // Beitritte vergeben eigene Kennungen, beide Läufe sind sonst gleich
  for (let t = 0; t < 21; t++) {
    lauf(a, 24);
    lauf(b, 24);
    expect(ausgeglichen(a)).toBe(true);
  }
  expect(a.geschwader).toEqual(b.geschwader);
  expect(a.himmel).toEqual(b.himmel);
  expect(a.staaten.map((s) => s.lager)).toEqual(b.staaten.map((s) => s.lager));
  expect(staat(a, U).abwehr[0]).toBeGreaterThan(0);
});
