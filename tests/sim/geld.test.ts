import { describe, expect, it } from "vitest";
import { NORMAL, PASSIV, spiele } from "../../scripts/bots.ts";
import { spiel } from "../../spiel.config.ts";
import { type Aktion, erstelleSim, pruefeBilanz, Spielfehler, type Zustand } from "../../src/sim/index.ts";

const START = Date.UTC(2027, 0, 1);
const MIN = 60_000;
function welt(seed = 7) {
  const sim = erstelleSim(spiel);
  const z = sim.neueWelt({ seed, jetzt: START, erwarteteSpieler: 3 });
  const a = sim.applySystem(z, { typ: "beitreten", name: "Anna", herkunft: "oekonom" }) as string;
  const b = sim.applySystem(z, { typ: "beitreten", name: "Ben", herkunft: "erbe" }) as string;
  sim.applyAction(z, a, { typ: "gruenden", name: "Annas Brot", branche: "nahrung" });
  sim.applyAction(z, b, { typ: "gruenden", name: "Bens Funk", branche: "technik" });
  return { sim, z, a, b };
}
/** Alle Zahlen im Zustand müssen endlich sein. */
function pruefeZahlen(x: unknown, pfad = "z"): void {
  if (typeof x === "number") {
    if (!Number.isFinite(x)) throw new Error(`${pfad} = ${x}`);
  } else if (Array.isArray(x)) for (const [i, y] of x.entries()) pruefeZahlen(y, `${pfad}[${i}]`);
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) pruefeZahlen(v, `${pfad}.${k}`);
}
const firma = (z: Zustand, s: string) => z.firmen[z.spieler[s]?.firma ?? ""]!;
const versuche = (f: () => unknown) => {
  try {
    f();
    return true;
  } catch (e) {
    if (e instanceof Spielfehler) return false;
    throw e;
  }
};

describe("Geld", () => {
  it("geht nach jedem Tick exakt auf (10 Tage, 8 Bots) und alle Zahlen bleiben gültig", () => {
    const l = spiele(spiel, {
      bots: Array.from({ length: 8 }, (_, i) => (i % 4 === 3 ? PASSIV : NORMAL)),
      tage: 10,
      seed: 11,
      nachTick: (x) => {
        if (x.z.tick % 100 === 0) pruefeZahlen(x.z);
      },
    });
    expect(l.bilanzfehler).toEqual([]);
    expect(l.aktionen).toBeGreaterThan(500);
  });

  it("bleibt bei zufälligen, auch unsinnigen Aktionen erhalten, und Fehlschläge ändern nichts", () => {
    const { sim, z, a, b } = welt();
    let s = 1;
    const r = () => {
      s = (s * 48271) % 2147483647;
      return s / 2147483647;
    };
    const n = (max: number) => Math.floor(r() * max) + 1;
    let abgelehnt = 0;
    for (let i = 0; i < 6000; i++) {
      const wer = r() < 0.5 ? a : b;
      const anderer = wer === a ? b : a;
      const ids = [...Object.keys(z.anfragen), ...Object.keys(z.ausschreibungen), ...Object.keys(z.angebote), "g999"];
      const id = ids[Math.floor(r() * ids.length)] ?? "g1";
      const g = ["nahrung", "energie", "technik", "luxus"][Math.floor(r() * 4)] as "nahrung";
      const paket = () => ({
        geld: r() < 0.5 ? n(500_000) : 0,
        gueter: r() < 0.5 ? { [g]: n(50) } : {},
        anteil: r() < 0.3 ? { firma: r() < 0.5 ? firma(z, wer).id : firma(z, anderer).id, bp: n(3000) } : null,
      });
      const moeglich: Aktion[] = [
        { typ: "preis", preis: n(30_000) },
        { typ: "lohn", lohn: n(400_000) },
        { typ: "stellen", ziel: n(20) - 1 },
        { typ: "automatik", preis: r() < 0.5, lohn: r() < 0.5, stellen: r() < 0.7 },
        { typ: "quote", quote: r() },
        { typ: "bauen", art: r() < 0.7 ? "maschine" : "lager", anzahl: n(3) },
        { typ: "forschen", art: r() < 0.5 ? "verfahren" : "qualitaet" },
        { typ: "werben", betrag: 100 + n(200_000) },
        { typ: "kreditAufnehmen", betrag: 100 + n(3_000_000) },
        { typ: "kreditTilgen", betrag: n(1_000_000) },
        { typ: "entnehmen", betrag: n(1_000_000) },
        { typ: "einlegen", betrag: n(1_000_000) },
        { typ: "anfrageAnnehmen", id },
        { typ: "anfrageGegenangebot", id, preis: n(40_000) },
        { typ: "bieten", id, preis: n(30_000) },
        { typ: "einkaufen", firma: Object.keys(z.firmen)[Math.floor(r() * Object.keys(z.firmen).length)] ?? "f1", menge: n(200) },
        { typ: "angebot", an: r() < 0.5 ? anderer : null, gibt: paket(), will: paket(), notiz: "", bezug: null },
        { typ: "angebotAnnehmen", id },
        { typ: "angebotAblehnen", id },
        { typ: "angebotZurueck", id },
        { typ: "wohnung", stufe: n(4) - 1 },
      ];
      const aktion = moeglich[Math.floor(r() * moeglich.length)]!;
      const vorher = JSON.stringify(z);
      if (!versuche(() => sim.applyAction(z, wer, aktion))) {
        abgelehnt++;
        expect(JSON.stringify(z), `${aktion.typ} hat trotz Ablehnung etwas verändert`).toBe(vorher);
      }
      if (i % 5 === 0) sim.tick(z, n(7 * MIN));
      expect(pruefeBilanz(z)).toEqual([]);
      if (i % 200 === 0) pruefeZahlen(z);
    }
    expect(abgelehnt).toBeGreaterThan(500);
    expect(abgelehnt).toBeLessThan(5500);
  });
});

describe("Zeit und Wiederholbarkeit", () => {
  it("gleicher Seed und gleiche Schritte ergeben denselben Zustand", () => {
    const x = welt(3);
    const y = welt(3);
    for (let i = 0; i < 300; i++) for (const w of [x, y]) w.sim.tick(w.z, 5 * MIN);
    expect(JSON.stringify(x.z)).toBe(JSON.stringify(y.z));
  });
  it("viele kleine Schritte führen zum selben Ergebnis wie ein großer (bis auf Rundung)", () => {
    const x = welt(5);
    const y = welt(5);
    x.sim.tick(x.z, 24 * 60 * MIN);
    for (let i = 0; i < 24 * 60 * 2; i++) y.sim.tick(y.z, MIN / 2);
    expect(y.z.tick).toBe(x.z.tick);
    expect(y.z.jetzt).toBe(x.z.jetzt);
    // Zufall hängt von Rundungen ab, deshalb Vergleich der Gesamtwirtschaft statt Bit für Bit
    expect(Math.abs(y.z.konsum / x.z.konsum - 1)).toBeLessThan(0.08);
    expect(Math.abs(y.z.lohnschnitt / x.z.lohnschnitt - 1)).toBeLessThan(0.05);
  });
  it("ein gespeicherter und wieder geladener Zustand läuft identisch weiter", () => {
    const x = welt(9);
    x.sim.tick(x.z, 7 * 60 * MIN);
    const kopie = JSON.parse(JSON.stringify(x.z)) as Zustand;
    x.sim.tick(x.z, 5 * 60 * MIN);
    x.sim.tick(kopie, 5 * 60 * MIN);
    expect(JSON.stringify(kopie)).toBe(JSON.stringify(x.z));
  });
});

describe("Regeln", () => {
  it("Anteilsverkauf: höchstens 49 % gehen an andere, Geld und Anteile wechseln gemeinsam", () => {
    const { sim, z, a, b } = welt();
    const fa = firma(z, a);
    const leer = { geld: 0, gueter: {}, anteil: null };
    const anteil = (bp: number) => ({ geld: 0, gueter: {}, anteil: { firma: fa.id, bp } });
    expect(versuche(() => sim.applyAction(z, a, { typ: "angebot", an: b, gibt: anteil(4901), will: leer, notiz: "", bezug: null }))).toBe(
      false,
    );
    const id = sim.applyAction(z, a, {
      typ: "angebot",
      an: b,
      gibt: anteil(3000),
      will: { ...leer, geld: 100_000 },
      notiz: "",
      bezug: null,
    })!;
    const kasse = z.konten[`f:${fa.id}`]!;
    sim.applyAction(z, b, { typ: "angebotAnnehmen", id });
    expect(fa.anteile[firma(z, b).id]).toBe(3000);
    expect(z.konten[`f:${fa.id}`]).toBe(kasse + 100_000);
    expect(versuche(() => sim.applyAction(z, a, { typ: "angebot", an: b, gibt: anteil(3000), will: leer, notiz: "", bezug: null }))).toBe(
      false,
    );
    expect(pruefeBilanz(z)).toEqual([]);
  });
  it("Aufgeben und neu gründen: Startkapital vom Staat gibt es nicht sofort wieder", () => {
    const { sim, z, a } = welt();
    sim.applyAction(z, a, { typ: "aufgeben" });
    expect(z.spieler[a]?.firma).toBeNull();
    const zb = z.konten.zb;
    sim.applyAction(z, a, { typ: "gruenden", name: "Zweiter Versuch", branche: "luxus" });
    expect(z.konten.zb).toBe(zb);
    expect(pruefeBilanz(z)).toEqual([]);
  });
  it("Entfernte Spieler hinterlassen eine laufende KI-Firma und keine offenen Konten", () => {
    const { sim, z, a } = welt();
    const id = firma(z, a).id;
    sim.applySystem(z, { typ: "entfernen", id: a });
    expect(z.spieler[a]).toBeUndefined();
    expect(z.firmen[id]?.besitzer).toBeNull();
    sim.tick(z, 60 * 60_000);
    expect(pruefeBilanz(z)).toEqual([]);
  });
});
