import { describe, expect, it } from "vitest";
import { EIFRIG, NORMAL, PASSIV, spiele } from "../../scripts/bots.ts";
import { type SpielConfig, spiel } from "../../spiel.config.ts";
import { pruefeConfig } from "../../src/sim/config-pruefung.ts";
import { erstelleSim } from "../../src/sim/index.ts";
import { migriere, SCHEMA } from "../../src/sim/welt.ts";

const START = Date.UTC(2027, 0, 1);
const TAG = 86_400_000;
type Tief = { -readonly [K in keyof SpielConfig]: { -readonly [L in keyof SpielConfig[K]]: SpielConfig[K][L] } };
const mit = (aendere: (c: Tief) => void): SpielConfig => {
  const c = structuredClone(spiel) as unknown as Tief;
  aendere(c);
  return c as unknown as SpielConfig;
};
/** Mittelwerte der zweiten Hälfte eines Laufs nur mit KI-Firmen. */
function lauf(c: SpielConfig, tage: number, seed = 1, eingriff?: { nachTagen: number; c: SpielConfig }) {
  let sim = erstelleSim(c);
  const z = sim.neueWelt({ seed, jetzt: START, erwarteteSpieler: 5 });
  const schritte = tage * 24;
  const s = { beschaeftigung: 0, unbedient: 0, nahrung: 0, lohn: 0, n: 0 };
  for (let i = 0; i < schritte; i++) {
    if (eingriff && i === eingriff.nachTagen * 24) sim = erstelleSim(eingriff.c);
    sim.tick(z, TAG / 24);
    if (i >= schritte / 2) {
      const pop = z.gruppen.reduce((a, g) => a + g.zahl, 0);
      s.beschaeftigung += Object.values(z.firmen).reduce((a, f) => a + f.personal, 0) / pop;
      s.nahrung += z.markt.nahrung.unbedient;
      s.lohn += z.lohnschnitt;
      s.n++;
    }
  }
  return { z, beschaeftigung: s.beschaeftigung / s.n, nahrung: s.nahrung / s.n, lohn: s.lohn / s.n };
}
const mittel = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;

describe("Wirtschaft", () => {
  it("startet nahe am Gleichgewicht: am ersten Tag keine Krise", () => {
    const { z } = lauf(spiel, 1);
    expect(z.lohnschnitt / z.basis.lohn).toBeGreaterThan(0.85);
    expect(z.lohnschnitt / z.basis.lohn).toBeLessThan(1.15);
  });
  it("ein Preisdeckel unter dem Marktpreis erzeugt Mangel, einer darüber nicht", () => {
    const preis = lauf(spiel, 1).z.basis.preise.nahrung / 100;
    const deckel = (x: number) => mit((c) => void (c.staat.preisdeckelTaler = { nahrung: x, energie: 0, technik: 0, luxus: 0 } as never));
    const frei = lauf(spiel, 8).nahrung;
    const eng = lauf(deckel(preis * 0.6), 8).nahrung;
    const weit = lauf(deckel(preis * 3), 8).nahrung;
    expect(eng).toBeGreaterThan(0.2);
    expect(eng).toBeGreaterThan(frei + 0.15);
    expect(Math.abs(weit - frei)).toBeLessThan(0.03);
  });
  it("ein sehr hoher Mindestlohn kostet Arbeitsplätze, ein niedriger nicht", () => {
    const lohn = (x: number) => mit((c) => void (c.arbeitsmarkt.mindestlohnTaler = x as never));
    const ohne = mittel([1, 2, 3].map((s) => lauf(spiel, 8, s).beschaeftigung));
    const niedrig = mittel([1, 2, 3].map((s) => lauf(lohn(1000), 8, s).beschaeftigung));
    const hoch = mittel([1, 2, 3].map((s) => lauf(lohn(3400), 8, s).beschaeftigung));
    expect(hoch).toBeLessThan(ohne - 0.05);
    expect(Math.abs(niedrig - ohne)).toBeLessThan(0.03);
  });
  it("teurere Firmen verlieren Kunden, und zwar im Wettbewerb stärker als der ganze Markt", () => {
    const sim = erstelleSim(spiel);
    const z = sim.neueWelt({ seed: 2, jetzt: START, erwarteteSpieler: 5 });
    const id = sim.applySystem(z, { typ: "beitreten", name: "Test", herkunft: "oekonom" }) as string;
    sim.applyAction(z, id, { typ: "gruenden", name: "Testbetrieb", branche: "nahrung" });
    sim.tick(z, 3_600_000);
    const f = sim.viewFor(z, id)!.firma!;
    const vorher = f.raten.nachfrage;
    sim.applyAction(z, id, { typ: "preis", preis: Math.round(f.preis * 1.2) });
    const sofort = sim.viewFor(z, id)!.firma!.raten.nachfrage;
    expect(sofort).toBeLessThan(vorher * 0.85);
    expect(sofort).toBeGreaterThan(vorher * 0.3);
  });
  it("zehnfache Aktivität bringt im Schnitt höchstens doppelt so viel, Nichtstun ist kein Ruin", () => {
    const e: number[] = [];
    const n: number[] = [];
    const p: number[] = [];
    for (const seed of [1, 2]) {
      const l = spiele(spiel, {
        bots: Array.from({ length: 12 }, (_, i) => (i % 3 === 2 ? PASSIV : (Math.floor(i / 3) + i) % 2 ? EIFRIG : NORMAL)),
        tage: 12,
        seed,
        jedenTickPruefen: false,
      });
      l.bots.forEach((b, i) => {
        (b.art === EIFRIG ? e : b.art === NORMAL ? n : p).push(l.reihe.at(-1)?.vermoegen[i] ?? 0);
      });
    }
    expect(mittel(e) / mittel(n)).toBeLessThan(2);
    expect(mittel(p)).toBeGreaterThan(25_000);
  });
});

describe("Konjunktur", () => {
  it.each([1, 7])("Preise bleiben 40 Tage lang nahe am Zielpfad, keine Massenarbeitslosigkeit (Startwert %i)", (seed) => {
    const l = spiele(spiel, { bots: Array.from({ length: 12 }, () => NORMAL), tage: 40, seed, jedenTickPruefen: false });
    for (const p of l.reihe) {
      const pfad = (1 + spiel.zentralbank.zielInflationProJahr) ** ((p.tag * spiel.zeit.spielmonateProTag) / 12);
      expect(p.preisniveau / pfad).toBeGreaterThan(0.8);
      expect(p.preisniveau / pfad).toBeLessThan(1.35);
      expect(p.beschaeftigung).toBeGreaterThan(0.75);
    }
    expect(mittel(l.reihe.map((p) => p.beschaeftigung))).toBeGreaterThan(0.88);
  });
});

describe("Gespeicherte Welten", () => {
  it("ein Spielstand der ersten Version wird angehoben und läuft weiter", () => {
    const { z } = lauf(spiel, 1);
    const alt = JSON.parse(JSON.stringify(z)) as Record<string, unknown>;
    alt.schema = 1;
    delete alt.kreditstand;
    const neu = migriere(alt);
    erstelleSim(spiel).tick(neu, 3_600_000);
    expect(neu.schema).toBe(SCHEMA);
    expect(Object.values(neu.konten).reduce((a, x) => a + x, 0)).toBe(0);
    expect(Object.values(neu.konten).every(Number.isSafeInteger)).toBe(true);
  });
});

describe("Konfiguration", () => {
  it("die ausgelieferte Datei ist gültig", () => expect(pruefeConfig(spiel)).toEqual([]));
  it("unsinnige Werte werden mit dem Namen des Parameters abgelehnt", () => {
    const f = pruefeConfig(mit((c) => void (c.zeit.spielmonateProTag = -3 as never)));
    expect(f.join()).toContain("spielmonateProTag");
    expect(() => erstelleSim(mit((c) => void (c.staat.lohnsteuer = Number.NaN as never)))).toThrow(/lohnsteuer/);
    expect(pruefeConfig({ ...spiel, tippfehler: 1 }).join()).toContain("tippfehler");
  });
  it("Änderungen wirken in einer laufenden Welt ohne weiteren Code", () => {
    const doppelt = mit((c) => void (c.zeit.spielmonateProTag = 12 as never));
    const a = lauf(spiel, 2).z.monat;
    const b = lauf(spiel, 2, 1, { nachTagen: 1, c: doppelt }).z.monat;
    expect(a).toBeCloseTo(12, 5);
    expect(b).toBeCloseTo(18, 5);
  });
});
