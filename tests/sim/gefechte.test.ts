import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import {
  AUFKLAERUNG,
  BRIGADEN,
  DROHNEN,
  FEUER,
  GRANATEN,
  GRUENDE,
  KIPPT,
  KRAFT,
  LUFT,
  PLAN,
  STELLUNG,
  VORRAT,
} from "../../src/shared/gefecht.ts";
import { ohneVorgabe } from "../../src/shared/vorgaben.ts";
import { feuertAuf } from "../../src/sim/feuer.ts";
import { type Aktion, SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { Lage } from "../../src/sim/lage.ts";
import { gilt } from "../../src/sim/vorgaben.ts";
import { type Brigade, DROHNENBAT, FRONTDROHNE, S_AUFKLAERUNG, STOERBAT } from "../../src/sim/zustand.ts";
import {
  type Armee,
  armeen,
  ausgeglichen,
  front,
  haupt,
  heer,
  karte,
  kopie,
  lauf,
  luecke,
  nachbarn,
  ohneVerlauf,
  R,
  sim,
  tu,
  U,
} from "./hilfe.ts";

const GRA = 4;
/** Ein gebautes Gefecht: vier Brigaden greifen drei an. Alle anderen stehen still, und jede Stunde gilt wieder dieselbe Lage. */
function schlacht() {
  const f = luecke();
  const { z, b, m } = f;
  for (const x of [...heer(z, "RUS"), ...heer(z, "UKR")]) Object.assign(x, { hand: 1, weg: [] });
  for (const a of z.armeen) Object.assign(a, { los: false, plan: 0 });
  const drohnen = (x: Brigade) => (z.staaten[x.staat]?.vorlagen.find((v) => v.id === x.vorlage)?.bat[DROHNENBAT] ?? 0) > 0;
  const wehr = heer(z, "UKR")
    .filter(drohnen)
    .slice(0, 3)
    .map((x) => x.id);
  const armee = armeen(z, "RUS").find((a) => a.id === b.armee) as Armee;
  const stoss = heer(z, "RUS")
    .filter((x) => x.armee === armee.id)
    .slice(0, 4)
    .map((x) => x.id);
  const von = (ids: number[]) => z.brigaden.filter((x) => ids.includes(x.id));
  const setze = () => {
    for (const x of von(wehr)) Object.assign(x, { ort: m, posten: m, orga: 0.8, vorrat: 0.9, grab: 1, lage: 0, menschen: 3000 });
    for (const x of von(stoss)) Object.assign(x, { ort: b.ort, weg: [m], orga: 0.8, vorrat: 0.9, lage: 0, menschen: 3000 });
    for (const x of von([...wehr, ...stoss])) x.mat[GRA] = 5000;
    z.himmel[karte.zone[m] as number] = [];
    (z.staaten[U]?.lager as number[])[FRONTDROHNE] = 100_000;
  };
  const stunden = (n: number, dann?: () => void) => {
    for (let t = 0; t < n; t++) {
      setze();
      dann?.();
      sim.tick(z);
    }
  };
  const buch = () => {
    const x = z.gefechte.find((g) => g.zelle === m)?.buch;
    if (!x) throw new Error("kein Gefecht");
    return x;
  };
  return { ...f, wehr, stoss, armee, von, setze, stunden, buch };
}

describe("Verlauf eines Gefechts", () => {
  const faelle: [string, number, number, (s: ReturnType<typeof schlacht>) => { vorher?: () => void; nachher: () => void }][] = [
    [
      "Vorbereitung aufgebraucht",
      PLAN,
      -1,
      (s) => ({
        vorher: () => Object.assign(s.armee, { los: true, plan: 1 }),
        nachher: () => Object.assign(s.armee, { los: true, plan: 0.1 }),
      }),
    ],
    [
      "Stellungen zerstört",
      STELLUNG,
      1,
      (s) => ({
        nachher: () => {
          s.z.bau[s.m] = 0;
          for (const x of s.von(s.wehr)) x.grab = 0.1;
        },
      }),
    ],
    ["Himmel verloren", LUFT, -1, (s) => ({ vorher: () => himmel(s, 1), nachher: () => himmel(s, 0) })],
    [
      "dem Gegner gehen die Frontdrohnen aus",
      DROHNEN,
      1,
      (s) => ({
        nachher: () => {
          (s.z.staaten[U]?.lager as number[])[FRONTDROHNE] = 0;
        },
      }),
    ],
    [
      "Aufklärung gestört",
      AUFKLAERUNG,
      1,
      (s) => ({
        vorher: () => {
          for (const v of s.z.staaten[R]?.vorlagen ?? []) v.bat[STOERBAT] = 0;
          for (const v of s.z.staaten[U]?.vorlagen ?? []) v.bat[4] = 1;
        },
        nachher: () => {
          s.z.stoerungen = [{ id: 1, von: R, an: U, art: S_AUFKLAERUNG, bis: s.z.stunde + 10, kraft: 1, erkannt: false }];
        },
      }),
    ],
    ["Granaten knapp", GRANATEN, -1, (s) => ({ nachher: () => s.von(s.stoss).forEach((x) => void (x.mat[GRA] = 0)) })],
    ["Vorrat knapp", VORRAT, -1, (s) => ({ nachher: () => s.von(s.stoss).forEach((x) => void (x.vorrat = 0.1)) })],
    [
      "Verstärkung für den Verteidiger",
      BRIGADEN + 1,
      -1,
      (s) => ({
        nachher: () => {
          const neu = heer(s.z, "UKR")
            .filter((x) => !s.wehr.includes(x.id))
            .slice(0, 2);
          for (const x of neu) Object.assign(x, { ort: s.m, posten: s.m, orga: 0.8, vorrat: 0.9, grab: 1 });
        },
      }),
    ],
    ["Angreifer erschöpft", KRAFT, -1, (s) => ({ nachher: () => s.von(s.stoss).forEach((x) => void (x.orga = 0.3)) })],
    ["Verteidiger erschöpft", KRAFT + 1, 1, (s) => ({ nachher: () => s.von(s.wehr).forEach((x) => void (x.orga = 0.3)) })],
  ];
  for (const [name, grund, richtung, baue] of faelle)
    it(`nennt den wirklichen Grund: ${name}`, () => {
      const s = schlacht();
      const { vorher, nachher } = baue(s);
      s.stunden(13, vorher);
      expect(s.buch().wende.filter((w) => w[1] !== KIPPT)).toEqual([]);
      s.stunden(6, nachher);
      const neu = s.buch().wende.filter((w) => w[1] !== KIPPT);
      expect(neu.map((w) => [w[1], w[2]])).toEqual([[grund, richtung]]);
    });

  it("kippt das Gefecht, steht der stärkste Grund dabei", () => {
    const s = schlacht();
    s.stunden(25, () => {
      for (const x of s.von(s.wehr)) x.orga = 0.2;
      for (const x of s.von(s.stoss)) x.orga = 1;
    });
    expect(s.buch().seite).toBe(1);
    s.stunden(40, () => s.von(s.stoss).forEach((x) => void (x.orga = 0.25)));
    const w = s.buch().wende.find((x) => x[1] === KIPPT);
    // Der Angreifer kennt den eigenen Zustand, der Verteidiger nur, was er selbst sieht
    expect(w?.[2]).toBe(-1);
    expect(w?.[3]).toBe(KRAFT);
    expect(w?.[4]).not.toBe(KRAFT);
  });

  it("die Kurve bleibt begrenzt und deckt das ganze Gefecht ab", () => {
    const s = schlacht();
    s.stunden(130);
    const { punkte, raster } = s.buch();
    expect(punkte.length).toBeLessThanOrEqual(spiel.verlauf.punkte);
    expect(raster).toBeGreaterThan(1);
    expect(punkte[0]?.[0]).toBe(s.z.gefechte.find((g) => g.zelle === s.m)?.seit);
    expect(s.z.stunde - (punkte.at(-1)?.[0] ?? 0)).toBeLessThan(raster);
  });

  it("bleibt nach dem Ende nachlesbar und verrät keiner Seite mehr als vorher", () => {
    const s = schlacht();
    s.stunden(24, () => s.von(s.stoss).forEach((x) => void (x.vorrat = 0.85)));
    s.stunden(6, () => s.von(s.stoss).forEach((x) => void (x.vorrat = 0.1)));
    const id = s.buch().id;
    const [genau, laufend] = [s.z.gefechte.find((g) => g.zelle === s.m), sim.viewFor(s.z, s.u)];
    for (const x of s.von(s.stoss)) x.weg = [];
    lauf(s.z, spiel.angriff.gefechtEnde + 1);
    const v = s.z.verlaeufe.find((x) => x.id === id);
    expect(v).toMatchObject({ zelle: s.m, genommen: false, a: [R], d: [U] });
    const [wir, sie] = [sim.viewFor(s.z, s.r), sim.viewFor(s.z, s.u)];
    expect(wir.verlaeufe[id]).toMatchObject({ angriff: true, genommen: false, armeen: [s.armee.id] });
    expect(wir.verlaeufe[id]?.wende.some((w) => w[1] === VORRAT && w[4] === 1)).toBe(true);
    // Vom Vorrat des Angreifers erfährt der Verteidiger weder während des Gefechts noch danach
    for (const x of [laufend, sie]) {
      const y = x.verlaeufe[id];
      expect(y?.wende.some((w) => w[1] === VORRAT || w[1] === GRANATEN || w[1] === PLAN)).toBe(false);
      expect(y?.armeen).toEqual(expect.not.arrayContaining([s.armee.id]));
      const kurve = Object.entries(x.kurven).filter(([k]) => k.startsWith(`${id}.`));
      expect(kurve.length).toBeGreaterThan(0);
      for (const [, k] of kurve) expect(k.every((n, i) => i % 2 === 0 || n % 5 === 0)).toBe(true);
    }
    // Verluste des Gegners sind geschätzt und gerundet, vorher wie nachher gleich
    const verlust = genau?.verlustA ?? 0;
    expect(sie.verlaeufe[id]?.sie).toBe(laufend.gefechte[s.m]?.[10]);
    expect((sie.verlaeufe[id]?.sie ?? 1) % 50).toBe(0);
    expect(verlust).toBeGreaterThan(0);
    // Dritte sehen gar nichts
    const c = sim.applySystem(s.z, { typ: "beitreten", name: "Dritte" }) as string;
    tu(s.z, c, { typ: "staat", staat: "BRA" });
    expect(sim.viewFor(s.z, c).verlaeufe).toEqual({});
    expect(sim.viewFor(s.z, c).kurven).toEqual({});
  });

  it("nur Zahlen, die jede Seite kennen darf, stehen in den Wendepunkten", () => {
    const { z, r, u, id } = front();
    tu(z, r, { typ: "plan.setzen", armeen: id, ziele: [haupt("UKR")], haltung: 2, feuer: 12 });
    tu(z, r, { typ: "angriff.start", armeen: id, in: 0 });
    lauf(z, 120);
    let gesehen = 0;
    for (const x of [r, u])
      for (const y of Object.values(sim.viewFor(z, x).verlaeufe))
        for (const [, grund, , wert, eigen] of y.wende) {
          gesehen++;
          if (grund === KIPPT) continue;
          if (!eigen && grund !== STELLUNG && grund !== LUFT) expect(wert).toBe(-1);
          if (grund === STELLUNG && !eigen) expect(wert % 10).toBe(0);
          if (!eigen) expect([PLAN, GRANATEN, VORRAT, KRAFT]).not.toContain(grund);
        }
    expect(gesehen).toBeGreaterThan(5);
    expect(z.verlaeufe.filter((v) => v.a.includes(R) || v.d.includes(R)).length).toBeLessThanOrEqual(spiel.grenzen.gefechteJeStaat);
  });

  it("ohne Menschen wird nichts mitgeschrieben", () => {
    const z = sim.neueWelt({ seed: 3 });
    lauf(z, 96);
    expect(z.gefechte.every((g) => g.buch === null)).toBe(true);
    expect(z.verlaeufe).toEqual([]);
  });
  it("jeder Grund hat eine Schwelle", () => expect(spiel.verlauf.schwelle.length).toBe(GRUENDE));
});

function himmel(s: ReturnType<typeof schlacht>, wert: number) {
  const zone = karte.zone[s.m] as number;
  s.z.himmel[zone] = [
    [R, wert * 100],
    [U, -wert * 100],
  ];
}

describe("Feuer zusammenziehen", () => {
  const da = (z: Zustand, i: number) => z.brigaden.filter((x) => x.ort === i && x.staat === U);
  /** Alle Brigaden stehen, die Artillerie einer Armee steht neben einer verteidigten Zelle */
  function stellung() {
    const s = schlacht();
    s.setze();
    for (const x of s.von(s.stoss)) x.weg = [];
    return s;
  }
  it("trifft die gewählte Stelle, kostet Granaten, warnt den Gegner und lässt die übrige Front ohne Feuer", () => {
    const { z, r, m, wehr, armee, von } = stellung();
    const o = kopie(z);
    const text = tu(z, r, { typ: "armee.feuer", armeen: [armee.id], ziel: m, stunden: 24 });
    expect(text).toContain("24 Stunden");
    expect(feuertAuf(armee)).toBe(m);
    const anderswo = z.bau.slice();
    lauf(z, 24);
    lauf(o, 24);
    const orga = (x: Zustand) =>
      da(x, m)
        .filter((b) => wehr.includes(b.id))
        .reduce((n, b) => n + b.orga, 0) / wehr.length;
    expect(orga(z)).toBeLessThan(orga(o) - 0.05);
    expect(z.bau[m]).toBeLessThan(o.bau[m] as number);
    const andere = [...z.bau.keys()].filter((i) => i !== m && z.besitz[i] === U && (z.bau[i] as number) < (anderswo[i] as number) - 3);
    expect(andere).toEqual([]);
    const granaten = (x: Zustand) => x.staaten[R]?.bilanz.verbraucht[GRA] ?? 0;
    expect(granaten(z)).toBeGreaterThan(granaten(o));
    expect(z.staaten[U]?.meldungen.filter((x) => x.text.includes("Artilleriefeuer") && x.zelle === m).length).toBe(1);
    expect(von(wehr).every((x) => x.orga >= spiel.angriff.feuerOrgaRest - 0.01)).toBe(true);
    expect(z.besitz[m]).toBe(U);
  });
  it("endet, wenn die Zeit um ist, die Stelle genommen ist oder die Reserve erreicht ist", () => {
    const ende = (z: Zustand) => z.staaten[R]?.meldungen.findLast((x) => x.text.includes("beendet"))?.text;
    const s = stellung();
    const [b, c, d] = [kopie(s.z), kopie(s.z), s.z];
    const befehl = (z: Zustand, stunden = 48) => tu(z, s.r, { typ: "armee.feuer", armeen: [s.armee.id], ziel: s.m, stunden });
    befehl(b, 5);
    lauf(b, 5);
    expect(ende(b)).toBeUndefined();
    lauf(b, 1);
    expect(ende(b)).toContain("die Zeit ist um");
    befehl(c);
    lauf(c, 2);
    for (const x of da(c, s.m)) x.ort = haupt("UKR");
    const vorn = c.brigaden.find((x) => x.id === s.stoss[0]) as Brigade;
    Object.assign(vorn, { weg: [s.m], fort: 0.99, orga: 1, vorrat: 1 });
    lauf(c, 30);
    expect(c.besitz[s.m]).toBe(R);
    expect(ende(c)).toContain("genommen");
    tu(d, s.r, { typ: "armee.vorgabe", armeen: [s.armee.id], vorgabe: { ...ohneVorgabe(), granaten: 60 } });
    befehl(d);
    const rest = () => heer(d, "RUS").filter((x) => x.armee === s.armee.id && x.mat[3] > 0);
    for (const x of rest()) x.mat[GRA] = Math.round(x.mat[3] * spiel.kampf.granatenJeGeschuetz * 0.61);
    lauf(d, 1);
    const leere = () => rest().forEach((x) => void (x.mat[GRA] = Math.floor(x.mat[3] * spiel.kampf.granatenJeGeschuetz * 0.5)));
    leere();
    lauf(d, 1);
    expect(ende(d)).toContain("Granatenreserve");
    leere();
    // Unter der Reserve lässt sich kein neues Feuer befehlen
    expect(() => befehl(d)).toThrow("Reserve");
  });
  it("auf ein Gefecht um eigenes Gebiet gelegt, trifft es die Angreifer", () => {
    const s = schlacht();
    s.stunden(3);
    // Eine zweite ukrainische Armee steht hinter der angegriffenen Zelle
    const hinten = nachbarn(s.m).find((i) => s.z.besitz[i] === U && !nachbarn(i).includes(s.b.ort)) as number;
    const helfer = armeen(s.z, "UKR").find((a) => !s.von(s.wehr).some((x) => x.armee === a.id)) as Armee;
    const br = heer(s.z, "UKR")
      .filter((x) => x.armee === helfer.id && x.mat[3] > 0)
      .slice(0, 6);
    for (const x of br) Object.assign(x, { ort: hinten, posten: hinten, lage: 0 });
    for (const x of br) x.mat[GRA] = 9000;
    const o = kopie(s.z);
    tu(s.z, s.u, { typ: "armee.feuer", armeen: [helfer.id], ziel: s.m, stunden: 24 });
    const verlust = (z: Zustand) => {
      const vor = z.staaten[R]?.gefallen ?? 0;
      const orga = () => z.brigaden.filter((x) => s.stoss.includes(x.id)).reduce((n, x) => n + x.orga, 0);
      lauf(z, 6);
      return [(z.staaten[R]?.gefallen ?? 0) - vor, orga()] as const;
    };
    const [mit, ohne] = [verlust(s.z), verlust(o)];
    expect(mit[0]).toBeGreaterThan(ohne[0]);
    expect(mit[1]).toBeLessThan(ohne[1]);
    const buch = s.z.gefechte.find((g) => g.zelle === s.m)?.buch;
    expect(buch?.wende.some((w) => w[1] === FEUER + 1 && w[2] === -1)).toBe(true);
  });
  it("prüft Ziel, Reichweite und Dauer, bevor etwas geschieht", () => {
    const { z, r, m, armee } = stellung();
    const befehl =
      (ziel: number, stunden = 24) =>
      () =>
        tu(z, r, { typ: "armee.feuer", armeen: [armee.id], ziel, stunden });
    expect(befehl(haupt("RUS"))).toThrow("Gegner");
    expect(befehl(haupt("UKR"))).toThrow("reicht");
    expect(befehl(m, 500)).toThrow("Stunden");
    expect(armee.feuerziel).toBe(-1);
    befehl(m)();
    tu(z, r, { typ: "armee.feuer", armeen: [armee.id], ziel: -1, stunden: 1 });
    expect(armee.feuerziel).toBe(-1);
  });
  it("das Vorbereitungsfeuer eines Plans kann einer festen Stelle gelten", () => {
    const { z, r, m, armee } = stellung();
    const plan = { typ: "plan.setzen", armeen: [armee.id], ziele: [haupt("UKR")], feuer: 24 } satisfies Aktion;
    expect(() => tu(z, r, { ...plan, feuerort: haupt("RUS") })).toThrow("beim Gegner");
    tu(z, r, { ...plan, feuerort: m });
    tu(z, r, { typ: "angriff.start", armeen: [armee.id], in: 0 });
    const vor = z.bau.slice();
    lauf(z, 23);
    expect(feuertAuf(armee)).toBe(m);
    const weg = [...z.bau.keys()].filter((i) => z.besitz[i] === U && (vor[i] as number) - (z.bau[i] as number) > 5);
    expect(weg).toEqual([m]);
    expect(z.staaten[U]?.meldungen.some((x) => x.zelle === m && x.text.includes("Artilleriefeuer"))).toBe(true);
    lauf(z, 3);
    expect(armee.los).toBe(true);
  });
});

describe("Vorgaben", () => {
  it("die der Gruppe gelten für alle Armeen, die einer Armee gehen vor", () => {
    const { z, r, id, da } = front();
    tu(z, r, { typ: "gruppe.neu", armeen: [id[0], id[1]], name: "Süd" });
    const gruppe = z.gruppen.at(-1)?.id as number;
    tu(z, r, { typ: "gruppe.vorgabe", gruppe, vorgabe: { abloesen: 60, verluste: 10, dann: 1, granaten: 40 } });
    tu(z, r, { typ: "armee.vorgabe", armeen: [id[1]], vorgabe: { ...ohneVorgabe(), verluste: 0 } });
    const l = new Lage(sim.rahmen, z);
    expect(gilt(l, da[0] as Armee)).toEqual({ abloesen: 60, verluste: 10, dann: 1, granaten: 40 });
    expect(gilt(l, da[1] as Armee)).toEqual({ abloesen: 60, verluste: 0, dann: 1, granaten: 40 });
    // Wer neu dazukommt, übernimmt sie, wer geht, verliert sie
    tu(z, r, { typ: "gruppe.zuteilen", armeen: [id[2]], gruppe });
    expect(gilt(l, da[2] as Armee).verluste).toBe(10);
    tu(z, r, { typ: "gruppe.zuteilen", armeen: [id[2]], gruppe: 0 });
    expect(gilt(l, da[2] as Armee)).toEqual(ohneVorgabe());
    // Fremde Gruppen und Armeen lassen sich nicht einstellen
    expect(() => tu(z, front().u, { typ: "gruppe.vorgabe", gruppe, vorgabe: ohneVorgabe() })).toThrow("gibt es nicht");
  });
  it("abgelöst wird ab der vorgegebenen Kampffähigkeit", () => {
    const { z, r, id, da } = front();
    const a = da[0] as Armee;
    const br = heer(z, "RUS").filter((b) => b.armee === a.id);
    br.forEach((b, i) => void Object.assign(b, { orga: i % 4 ? 1 : 0.55 }));
    const y = kopie(z);
    tu(z, r, { typ: "armee.vorgabe", armeen: [id[0]], vorgabe: { ...ohneVorgabe(), abloesen: 70 } });
    lauf(z, 4);
    lauf(y, 4);
    const vorn = (x: Zustand) => {
      const muede = x.brigaden.filter((b) => b.armee === a.id && b.orga < 0.7);
      return muede.filter((b) => nachbarn(b.posten).some((i) => x.besitz[i] === U)).length;
    };
    expect(vorn(z)).toBeLessThan(vorn(y));
  });
  it("an der Verlustgrenze macht der Angriff Pause oder endet", () => {
    const { z, r, id, da } = front();
    const a = da[0] as Armee;
    tu(z, r, { typ: "plan.setzen", armeen: [a.id], ziele: [haupt("UKR")], haltung: 2 });
    tu(z, r, { typ: "armee.vorgabe", armeen: [id[0]], vorgabe: { ...ohneVorgabe(), verluste: 5, dann: 0 } });
    tu(z, r, { typ: "angriff.start", armeen: [a.id], in: 0 });
    lauf(z, 2);
    expect(a.anlauf[0]).toBeGreaterThan(1000);
    expect(sim.viewFor(z, r).armeen[a.id]?.anlauf[0]).toBe(a.anlauf[0]);
    const y = kopie(z);
    const b = y.armeen.find((x) => x.id === a.id) as Armee;
    tu(y, r, { typ: "armee.vorgabe", armeen: [id[0]], vorgabe: { ...ohneVorgabe(), verluste: 5, dann: 1 } });
    for (const x of [a, b]) x.anlauf = [x.anlauf[0], x.anlauf[0] * 0.05];
    lauf(z, 1);
    lauf(y, 1);
    expect([a.los, a.pause]).toEqual([false, true]);
    expect([b.los, b.pause, b.ziel]).toEqual([false, false, haupt("UKR")]);
    expect(y.staaten[R]?.meldungen.some((m) => m.text.includes("5 % Verluste") && m.text.includes("beendet"))).toBe(true);
    // Nach der Pause beginnt die Rechnung von vorn
    for (const x of heer(z, "RUS")) if (x.armee === a.id) x.orga = 1;
    lauf(z, spiel.angriff.verlustPause - 2);
    expect(a.los).toBe(false);
    for (const x of heer(z, "RUS")) if (x.armee === a.id) x.orga = 1;
    lauf(z, 3);
    expect(a.los).toBe(true);
    expect(a.anlauf[1]).toBeLessThan(a.anlauf[0] * 0.05);
  });
  it("die Granatenreserve bleibt im Angriff liegen, in der Abwehr nicht", () => {
    const s = schlacht();
    tu(s.z, s.r, { typ: "armee.vorgabe", armeen: [s.armee.id], vorgabe: { ...ohneVorgabe(), granaten: 50 } });
    s.setze();
    const halb = (x: Brigade) => Math.ceil(x.mat[3] * spiel.kampf.granatenJeGeschuetz * 0.5);
    const alle = s.von([...s.stoss, ...s.wehr]).filter((x) => x.mat[3] > 0);
    const vorher = new Map(alle.map((x) => [x.id, halb(x) + 3]));
    for (const x of alle) x.mat[GRA] = vorher.get(x.id) as number;
    sim.tick(s.z);
    for (const x of s.von(s.stoss)) if (vorher.has(x.id)) expect(x.mat[GRA]).toBeGreaterThanOrEqual(halb(x));
    expect(s.von(s.wehr).some((x) => vorher.has(x.id) && x.mat[GRA] < halb(x))).toBe(true);
  });
});

it("gleicher Verlauf nach dem Speichern, die Bilanz stimmt, alte Spielstände laufen weiter", () => {
  const { z, r, id } = front();
  tu(z, r, { typ: "gruppe.neu", armeen: [id[0], id[1]], name: "Süd" });
  tu(z, r, { typ: "gruppe.vorgabe", gruppe: z.gruppen.at(-1)?.id ?? 0, vorgabe: { abloesen: 50, verluste: 8, dann: 0, granaten: 30 } });
  tu(z, r, { typ: "plan.setzen", armeen: id, ziele: [haupt("UKR")], haltung: 2 });
  tu(z, r, { typ: "angriff.start", armeen: id, in: 0 });
  lauf(z, 20);
  const g = z.gefechte.find((x) => x.a.includes(R));
  tu(z, r, { typ: "armee.feuer", armeen: id, ziel: g?.zelle ?? -1, stunden: 30 });
  const y = kopie(z);
  lauf(z, 96);
  lauf(y, 40);
  const x = kopie(y);
  lauf(x, 56);
  expect(sim.packe(x)).toBe(sim.packe(z));
  expect(ausgeglichen(z)).toBe(true);
  const alt = JSON.parse(sim.packe(z)) as Record<string, unknown>;
  ohneVerlauf(alt);
  const neu = sim.entpacke(JSON.stringify(alt));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.verlaeufe).toEqual([]);
  expect(neu.armeen.every((a) => a.feuerziel === -1 && a.vorgabe.verluste === -1 && a.ruhtBis === -1)).toBe(true);
  lauf(neu, 5);
  expect(neu.gefechte.some((g) => g.buch)).toBe(true);
});
