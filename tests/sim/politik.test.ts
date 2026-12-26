import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { regionZellen, type Vertrag } from "../../src/shared/vertrag.ts";
import { untergang } from "../../src/sim/frieden.ts";
import { erstelleSim, type Zustand } from "../../src/sim/index.ts";
import { Lage } from "../../src/sim/lage.ts";
import { SCHEMA } from "../../src/sim/zustand.ts";
import { ausgeglichen, HEERE, heer, haupt, karte, kopie, lauf, nr, ohnePolitik, partie, R, sim, tu, U } from "./hilfe.ts";

const vertrag = (x: Partial<Vertrag> = {}): Vertrag => ({
  land: 0,
  regionen: [],
  zahlt: -1,
  anteil: 0,
  tage: 0,
  neutral: -1,
  handel: false,
  ruhe: 365,
  ...x,
});
const besetzt = (z: Zustand) => z.recht.reduce((n, x, i) => n + (x !== z.besitz[i] ? 1 : 0), 0);
const region = (name: string) => karte.regionen.findIndex((r) => r.name === name);
const annehmen = (z: Zustand, id: string) => {
  const g = sim.viewFor(z, id).angebote.find((x) => x.art === "frieden" || x.art === "bund");
  tu(z, id, { typ: "angebot.antworten", id: g?.id ?? 0, ja: true });
};

describe("Friedensvertrag", () => {
  it("gibt besetztes Land zurück und überträgt genau die vereinbarten Regionen", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const [r, u] = ids as [string, string];
    expect(besetzt(z)).toBeGreaterThan(50);
    const donezk = region("Donezk");
    tu(z, u, { typ: "angebot.frieden", an: R, vertrag: vertrag({ regionen: [[donezk, R]] }) });
    expect(sim.viewFor(z, r).angebote[0]?.vertrag?.regionen).toEqual([[donezk, R]]);
    annehmen(z, r);
    expect(z.kriege).toEqual([]);
    expect(besetzt(z)).toBe(0);
    for (let i = 0; i < karte.n; i++) {
      if (karte.region[i] === donezk) expect([z.besitz[i], z.recht[i]]).toEqual([R, R]);
      else if (karte.regionen[karte.region[i] as number]?.staat === U) expect(z.besitz[i]).toBe(U);
    }
    lauf(z, 24 * 8);
    for (const b of z.brigaden) if ([R, U].includes(b.staat) && b.lage !== 2) expect(z.besitz[b.ort]).toBe(b.staat);
    expect(() => tu(z, r, { typ: "krieg.erklaeren", an: U })).toThrow("Waffenruhe");
    expect(ausgeglichen(z)).toBe(true);
    expect(sim.viewFor(z, u).recht[regionZellen(karte, donezk)[0] as number]).toBe(R);
  });
  it("jeder behält, was er hält: Aus besetztem wird eigenes Land", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const vorher = z.besitz.slice();
    tu(z, ids[0], { typ: "angebot.frieden", an: U, vertrag: vertrag({ land: 1 }) });
    annehmen(z, ids[1] as string);
    expect(z.besitz).toEqual(vorher);
    expect(besetzt(z)).toBe(0);
    expect(z.widerstand).toEqual({});
  });
  it("Reparationen verschieben fertiges Gerät, die Bilanz geht auf, neuer Krieg beendet sie", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    tu(z, ids[1], { typ: "angebot.frieden", an: R, vertrag: vertrag({ zahlt: R, anteil: 20, tage: 100 }) });
    annehmen(z, ids[0] as string);
    lauf(z, 24 * 20);
    const hin = z.staaten[R]?.bilanz.geliefert as number[];
    const her = z.staaten[U]?.bilanz.geliefert as number[];
    expect(hin.reduce((a, b) => a + b, 0)).toBeLessThan(0);
    hin.forEach((x, i) => {
      expect((her[i] as number) + x).toBe(0);
    });
    expect(ausgeglichen(z)).toBe(true);
    lauf(z, 24 * 81);
    expect(z.reparationen).toEqual([]);
  });
  it("Neutralität löst Bündnisse und verhindert neue", () => {
    const { z, ids } = partie(["RUS", "UKR", "POL"]);
    tu(z, ids[1], { typ: "angebot.frieden", an: R, vertrag: vertrag({ neutral: R }) });
    annehmen(z, ids[0] as string);
    expect(z.buende.some((b) => b.mitglieder.includes(R))).toBe(false);
    expect(() => tu(z, ids[0], { typ: "angebot.machen", art: "pakt", an: nr("CHN") })).toThrow("Neutralität");
    expect(() => tu(z, ids[0], { typ: "bund.gruenden", name: "Neu" })).toThrow("Neutralität");
  });
  it("lehnt Unmögliches ab, ohne etwas zu ändern", () => {
    const { z, ids } = partie(["RUS", "UKR", "POL"]);
    const [r, , p] = ids as [string, string, string];
    const vorher = sim.packe(z);
    const kiew = karte.region[haupt("UKR")] as number;
    const nein: [string, number, Partial<Vertrag>, string][] = [
      [r, U, { regionen: [[kiew, R]] }, "Hauptstadt"],
      [r, U, { regionen: [[karte.region[haupt("POL")] as number, R]] }, "nicht verfügen"],
      [r, U, { regionen: [[region("Donezk"), nr("POL")]] }, "beiden Staaten"],
      [r, U, { zahlt: U, anteil: 80, tage: 10 }, "höchstens"],
      [r, U, { ruhe: 1 }, "mindestens"],
      [p, R, {}, "keinen Krieg"],
    ];
    for (const [id, an, v, grund] of nein)
      expect(() => tu(z, id, { typ: "angebot.frieden", an, vertrag: vertrag(v) }), grund).toThrow(grund);
    expect(sim.packe(z)).toBe(vorher);
  });
  it("nur die beiden Seiten sehen das Angebot", () => {
    const { z, ids } = partie(["RUS", "UKR", "POL"]);
    tu(z, ids[0], { typ: "angebot.frieden", an: U, vertrag: vertrag() });
    expect(sim.viewFor(z, ids[2] as string).angebote).toEqual([]);
    expect(JSON.stringify(sim.viewFor(z, ids[2] as string))).not.toContain('"vertrag"');
  });
});

describe("Allianzen", () => {
  it("Gründung, Einladung, Abstimmung, Beistand und Austritt nach Frist", () => {
    const { z, ids } = partie(["CHE", "AUT", "IRL"]);
    const [c, a, i] = ids as [string, string, string];
    tu(z, c, { typ: "bund.gruenden", name: "Alpenbund" });
    const b = z.buende.at(-1)?.id as number;
    tu(z, c, { typ: "bund.einladen", bund: b, wen: nr("AUT") });
    annehmen(z, a);
    lauf(z, 2);
    expect(z.buende.at(-1)?.mitglieder).toEqual([nr("AUT"), nr("CHE")].sort((x, y) => x - y));
    // Zwei Mitglieder, eine Stimme dagegen: keine Mehrheit
    tu(z, i, { typ: "bund.beantragen", bund: b });
    tu(z, c, { typ: "bund.stimmen", antrag: z.antraege[0]?.id ?? 0, ja: true });
    tu(z, a, { typ: "bund.stimmen", antrag: z.antraege[0]?.id ?? 0, ja: false });
    lauf(z, 2);
    expect(z.antraege).toEqual([]);
    expect(z.buende.at(-1)?.mitglieder.length).toBe(2);
    expect(() => tu(z, c, { typ: "krieg.erklaeren", an: nr("AUT") })).toThrow("Alpenbund");
    tu(z, a, { typ: "bund.austreten", bund: b });
    lauf(z, spiel.diplomatie.kuendigungStunden - 2);
    expect(z.buende.some((x) => x.id === b)).toBe(true);
    lauf(z, 4);
    expect(z.buende.some((x) => x.id === b)).toBe(false);
  });
});

describe("Besatzung und Rückhalt", () => {
  it("Truppen vor Ort senken den Widerstand, ohne sie wächst er", () => {
    const { z } = partie(["RUS", "UKR"]);
    z.kriege = [];
    const cherson = String(region("Cherson"));
    const donezk = String(region("Donezk"));
    const orte = regionZellen(karte, Number(donezk)).filter((i) => z.besitz[i] === R);
    heer(z, "RUS").forEach((b, n) => {
      b.ort = n < 60 ? (orte[n % orte.length] as number) : haupt("RUS");
      b.weg = [];
      b.posten = -1;
      b.hand = 1;
    });
    lauf(z, 24 * 120);
    expect(z.widerstand[cherson]).toBeGreaterThan(50);
    expect(z.widerstand[donezk]).toBeLessThan(spiel.besatzung.start);
  });
  it("erobertes Land bleibt nach der Kapitulation besetzt und bringt nur einen Teil", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const vorher = sim.viewFor(z, ids[0] as string).heer?.rekrutenProTag as number;
    for (let i = 0; i < karte.n; i++) if (z.besitz[i] === U) z.besitz[i] = R;
    lauf(z, 24);
    expect(z.staaten[U]?.kapituliert).toBe(true);
    expect(besetzt(z)).toBeGreaterThan(300);
    const neu = sim.viewFor(z, ids[0] as string).heer?.rekrutenProTag as number;
    expect(neu).toBeGreaterThan(vorher * 1.05);
    expect(neu).toBeLessThan(vorher * 1.2);
  });
  it("Krieg kostet Rückhalt, wenig Rückhalt kostet Rekruten und Rüstung", () => {
    const { z, ids } = partie(["RUS", "UKR"]);
    const vorher = sim.viewFor(z, ids[1] as string).heer;
    (z.staaten[U] as Zustand["staaten"][number]).rueckhalt = 10;
    const nachher = sim.viewFor(z, ids[1] as string).heer;
    expect(nachher?.rekrutenProTag).toBeLessThan((vorher?.rekrutenProTag as number) * 0.7);
    expect(nachher?.etatProTag).toBeLessThan((vorher?.etatProTag as number) * 0.8);
    const start = z.staaten[R]?.rueckhalt as number;
    lauf(z, 24 * 30);
    expect(z.staaten[R]?.rueckhalt).toBeLessThan(start);
    // Fremder Rückhalt erscheint nur als Stufe
    const a = sim.viewFor(z, ids[0] as string);
    expect(a.welt.stimmung.find((x) => x[0] === U)?.[1]).toBe(3);
  });
});

describe("KI und Frieden", () => {
  it("nimmt an, was ihr nützt, und lehnt ab, was ihrer Lage widerspricht", () => {
    const { z, ids } = partie(["UKR"]);
    lauf(z, 24 * (spiel.ki.friedenAbTagen + 1));
    const alles = karte.regionen.flatMap((x, i) => (x.staat === R && karte.region[haupt("RUS")] !== i ? [i] : [])).slice(0, 30);
    tu(z, ids[0], { typ: "angebot.frieden", an: R, vertrag: vertrag({ regionen: alles.map((i) => [i, U]) }) });
    lauf(z, 48);
    expect(z.frieden).toEqual([]);
    tu(z, ids[0], { typ: "angebot.frieden", an: R, vertrag: vertrag({ land: 1, handel: true }) });
    lauf(z, 48);
    expect(z.frieden.length).toBe(1);
    expect(besetzt(z)).toBe(0);
  });
});

describe("KI vor dem Untergang", () => {
  const [D, A] = [nr("DEU"), nr("AUT")];
  /** Deutschland überfällt Österreich und nimmt auf einen Schlag diesen Teil der Einwohner. Die Truppen stehen danach still. */
  const ueberfall = (anteil: number) => {
    const { z, ids } = partie(["DEU"]);
    tu(z, ids[0], { typ: "krieg.erklaeren", an: A });
    for (let t = 0; t < 24 * 10 && !z.kriege.some((w) => w.angreifer === D); t++) lauf(z, 1);
    for (const b of z.brigaden)
      if (b.staat === D || b.staat === A) Object.assign(b, { ort: haupt(b.staat === D ? "DEU" : "AUT"), hand: 1, weg: [] });
    const land = [...z.besitz.keys()].filter((i) => z.besitz[i] === A);
    const bev = (l: number[]) => l.reduce((n, i) => n + (karte.bev[i] as number), 0);
    const ziel = anteil * bev(land);
    for (const i of land) {
      if (bev(land.filter((x) => z.besitz[x] === D)) >= ziel) break;
      if (i === haupt("AUT")) continue;
      z.besitz[i] = D;
      z.bewegt.push([i, z.stunde, A, 0]);
    }
    return { z, seit: z.kriege.find((w) => w.angreifer === D)?.seit ?? -1 };
  };
  const angebot = (z: Zustand) => z.angebote.find((g) => g.art === "frieden" && g.von === A && g.an === D);

  it("sieht den Untergang kommen und bietet lange vor der üblichen Frist einen Vertrag an", () => {
    // An welchem Tag sie sich durchringt, würfelt sie sonst. Hier zählt nur, ab wann sie darf und will.
    const willig = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 1 } }, karte, HEERE);
    const { z, seit } = ueberfall(0.35);
    expect(seit).toBeGreaterThanOrEqual(0);
    const l = new Lage(sim.rahmen, z);
    expect(untergang(l, A, D)).toBeGreaterThan(0.5);
    expect(untergang(l, D, A)).toBe(0);
    while (!angebot(z) && z.stunde < seit + 24 * (spiel.ki.friedenAbTagen - 5)) lauf(z, 1, willig);
    expect(angebot(z)?.vertrag).toBeDefined();
    expect(z.stunde).toBeGreaterThanOrEqual(seit + 24 * spiel.ki.friedenFruehestens);
  });

  it("ohne Verluste wartet sie wie bisher", () => {
    const { z, seit } = ueberfall(0);
    expect(untergang(new Lage(sim.rahmen, z), A, D)).toBe(0);
    while (z.stunde < seit + 24 * (spiel.ki.friedenAbTagen - 5)) {
      lauf(z, 1);
      expect(angebot(z)).toBeUndefined();
    }
  });
});

it("hebt einen Spielstand von vor der Politik an", () => {
  const { z } = partie(["RUS"]);
  lauf(z, 50);
  const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
  ohnePolitik(o);
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  expect(neu.buende.map((b) => [b.name, b.mitglieder])).toEqual(z.buende.map((b) => [b.name, b.mitglieder]));
  expect(neu.pakte).toEqual(z.pakte);
  expect(neu.recht).toEqual(z.recht);
  expect(neu.besitz).toEqual(z.besitz);
  lauf(neu, 48);
  expect(ausgeglichen(neu)).toBe(true);
});
it("gleiche Befehle ergeben denselben Zustand, auch nach Speichern und Laden", () => {
  const s = erstelleSim(
    { ...spiel, ki: { ...spiel.ki, faengtKriegeAn: true, kriegslust: 0.05, friedenswille: 0.3, friedenAbTagen: 3 } },
    karte,
    HEERE,
  );
  const a = s.neueWelt({ seed: 5 });
  lauf(a, 24 * 14, s);
  const b = s.entpacke(s.packe(a));
  lauf(a, 24 * 10, s);
  lauf(b, 24 * 10, s);
  expect(s.packe(b)).toBe(s.packe(a));
  expect(a.frieden.length).toBeGreaterThan(0);
  expect(kopie(a).frieden).toEqual(a.frieden);
});
it("ein Staat ohne Städte kämpft weiter, ohne dass die Partie stehen bleibt", () => {
  const { z } = partie([]);
  // Reichlich Reserve und Gerät, damit die KI aufstellen will, aber keine einzige eigene Stadt mehr
  for (const o of karte.staaten.keys())
    if (o === U) for (let i = 0; i < karte.n; i++) if (z.besitz[i] === U && (karte.bev[i] as number) > 0) z.besitz[i] = R;
  const s = z.staaten[U];
  if (!s) throw new Error("Ukraine fehlt");
  s.reserve = 1e6;
  expect(() => lauf(z, 24 * 3)).not.toThrow();
  expect(ausgeglichen(z)).toBe(true);
});
