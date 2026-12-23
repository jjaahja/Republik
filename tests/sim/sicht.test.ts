import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { type Ansicht, erstelleSim } from "../../src/sim/index.ts";

const MIN = 60_000;
/** Alle Feldnamen, die irgendwo in der Ansicht vorkommen. */
function felder(x: unknown, s = new Set<string>()) {
  if (Array.isArray(x)) for (const y of x) felder(y, s);
  else if (x && typeof x === "object")
    for (const [k, v] of Object.entries(x)) {
      s.add(k);
      felder(v, s);
    }
  return s;
}
function zahlen(x: unknown, l: number[] = []): number[] {
  if (typeof x === "number") l.push(x);
  else if (x && typeof x === "object") for (const y of Object.values(x)) zahlen(y, l);
  return l;
}

describe("Sichtrechte", () => {
  const sim = erstelleSim(spiel);
  const z = sim.neueWelt({ seed: 4, jetzt: Date.UTC(2027, 0, 1), erwarteteSpieler: 3 });
  const neu = (name: string, branche: "nahrung" | "luxus") => {
    const id = sim.applySystem(z, { typ: "beitreten", name, herkunft: name === "Clara" ? "oekonom" : "erbe" }) as string;
    sim.applyAction(z, id, { typ: "gruenden", name: `${name}s Betrieb`, branche });
    return id;
  };
  const a = neu("Anna", "nahrung");
  const b = neu("Ben", "luxus");
  const c = neu("Clara", "nahrung");
  sim.tick(z, 200 * MIN);
  const privat = { geld: 77_777, gueter: {}, anteil: null };
  const leer = { geld: 0, gueter: {}, anteil: null };
  sim.applyAction(z, a, { typ: "angebot", an: b, gibt: privat, will: leer, notiz: "nur für dich", bezug: null });
  const va = sim.viewFor(z, a) as Ansicht;
  const vb = sim.viewFor(z, b) as Ansicht;
  const vc = sim.viewFor(z, c) as Ansicht;

  it("interne Felder verlassen den Server nie", () => {
    for (const v of [va, vb, vc]) {
      const f = felder(v);
      for (const geheim of [
        "grenze",
        "geduld",
        "kiUm",
        "seed",
        "rng",
        "rngRundung",
        "konten",
        "konto",
        "stamm",
        "aktionen",
        "geldmenge",
        "gruppen",
        "ref",
      ])
        expect(f.has(geheim), geheim).toBe(false);
    }
  });
  it("fremde Kassen, Lager, Belegschaften und Vermögen sind nicht exakt zu sehen", () => {
    const fb = z.firmen[z.spieler[b]!.firma!]!;
    const sichtbar = zahlen(va);
    expect(sichtbar).not.toContain(z.konten[`f:${fb.id}`]);
    expect(sichtbar).not.toContain(vb.ich.vermoegen);
    const eintrag = va.maerkte.luxus.firmen.find((x) => x.id === fb.id)!;
    expect(eintrag.anteilGenau).toBe(false);
    expect([0, 0.05, 0.1, 0.2, 0.4]).toContain(eintrag.anteil);
    expect(Object.keys(eintrag).sort()).toEqual(
      ["anteil", "anteilGenau", "besitzer", "eigen", "id", "lieferbar", "name", "personal", "preis", "qualitaet"].sort(),
    );
    expect(vb.maerkte.luxus.firmen.find((x) => x.eigen)?.anteilGenau).toBe(true);
  });
  it("private Angebote sieht nur der Empfänger", () => {
    expect(vb.angebote).toHaveLength(1);
    expect(vc.angebote).toHaveLength(0);
    expect(JSON.stringify(vc)).not.toContain("nur für dich");
  });
  it("Meldungen, Gutachten und Anfragen bleiben beim Besitzer", () => {
    expect(va.firma?.gutachten).toBeNull();
    expect(vc.firma?.gutachten).not.toBeNull();
    for (const m of va.ich.meldungen) expect(z.spieler[a]!.meldungen.some((x) => x.id === m.id)).toBe(true);
    for (const x of vb.firma!.anfragen) expect(z.anfragen[x.id]?.firma).toBe(vb.firma!.id);
  });
  it("Unbekannte bekommen nichts", () => expect(sim.viewFor(z, "s999")).toBeNull());
  it("Schmerzgrenzen lassen sich nicht aus Zahlen ablesen", () => {
    const s = new Set(zahlen(va.firma?.anfragen));
    for (const x of Object.values(z.anfragen)) expect(s.has(x.grenze) && x.grenze !== x.gebot).toBe(false);
  });
});
