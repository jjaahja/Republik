import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { E_LUFT, P_START } from "../../src/shared/operationen.ts";
import type { Aktion, Zustand } from "../../src/sim/index.ts";
import { JET, SCHUTZ } from "../../src/sim/zustand.ts";
import { armeen, grenze, haupt, karte, kopie, lauf, nr, partie, R, sim, tu, U } from "./hilfe.ts";

const B = nr("BLR");
const op = (z: Zustand) => z.operationen.at(-1) as Zustand["operationen"][number];
/** Belarus kämpft an der Seite Russlands und steht mit einer Armee an der Grenze zur Ukraine */
function verbuendete(mensch = true) {
  const { z, ids } = partie(mensch ? ["RUS", "UKR", "BLR", "KAZ"] : ["RUS", "UKR"]);
  const [r, u, b, k] = ids as [string, string, string, string];
  z.kriege[0]?.a.push(B);
  const da = armeen(z, "RUS").filter((a) => a.auftrag === "front");
  const kiew = haupt("UKR");
  tu(z, r, { typ: "angriff.stopp", armeen: da.map((a) => a.id) });
  tu(z, r, { typ: "plan.setzen", armeen: [da[0]?.id as number, da[1]?.id as number], ziele: [kiew], haltung: 0, art: 0 });
  tu(z, r, { typ: "operation.neu", name: "Nordwind", phasen: [[da[0]?.id as number], [da[1]?.id as number]] });
  const gast = armeen(z, "BLR").sort((x, y) => x.id - y.id)[0] as Zustand["armeen"][number];
  for (const x of z.brigaden) if (x.staat === B && x.armee === gast.id) x.ort = grenze(z, B, U);
  return { z, r, u, b, k, da, gast, kiew, o: op(z), n: op(z).id };
}
const sieht = (z: Zustand, id: string) => {
  const a = sim.viewFor(z, id);
  return { op: Object.keys(a.operationen).length, partner: Object.keys(a.partner).map(Number), text: JSON.stringify(a) };
};

describe("Gemeinsame Operation", () => {
  it("sieht nur, wer sie führt oder eingeladen ist, und auch dann keine anderen Pläne", () => {
    const { z, r, u, b, k, n, da } = verbuendete();
    tu(z, r, { typ: "plan.setzen", armeen: [da[2]?.id as number], ziele: [haupt("UKR")], haltung: 0, art: 0 });
    expect([r, b, u, k].map((id) => sieht(z, id).op)).toEqual([1, 0, 0, 0]);
    expect(sieht(z, b).text).not.toContain("Nordwind");
    tu(z, r, { typ: "operation.einladen", operation: n, staat: B, rein: true });
    expect([r, b, u, k].map((id) => sieht(z, id).op)).toEqual([1, 1, 0, 0]);
    // Zwei Armeen aus der Operation, nicht die dritte mit ihrem eigenen Plan
    expect(sieht(z, b).partner.sort()).toEqual([da[0]?.id, da[1]?.id].sort());
    const x = sim.viewFor(z, b).partner[da[0]?.id as number] as Record<string, unknown>;
    expect(x.tage).toHaveLength(2);
    for (const f of ["regeln", "rueckfall", "general", "gruppe", "abwehr"]) expect(x).not.toHaveProperty(f);
    expect(sieht(z, u).text).not.toContain("Nordwind");
    // Absage, danach ist wieder nichts zu sehen
    tu(z, b, { typ: "operation.antwort", operation: n, dabei: false });
    expect(sieht(z, b)).toMatchObject({ op: 0, partner: [] });
    expect(z.staaten[R]?.meldungen.some((m) => m.text.includes("sagt für die Operation Nordwind ab"))).toBe(true);
  });

  it("jeder befehligt nur eigene Armeen, den Start gibt, wer sie führt", () => {
    const { z, r, b, n, o, gast, da, kiew } = verbuendete();
    expect(() => tu(z, b, { typ: "operation.antwort", operation: n, dabei: true })).toThrow("gibt es nicht mehr");
    tu(z, r, { typ: "operation.einladen", operation: n, staat: B, rein: true });
    // Eingeladen heißt noch nicht dabei
    expect(() => tu(z, b, { typ: "operation.zuteilen", operation: n, armeen: [gast.id], phase: 1 })).toThrow("Das entscheidet Russland");
    tu(z, b, { typ: "operation.antwort", operation: n, dabei: true });
    tu(z, b, { typ: "front.setzen", armeen: [gast.id], punkte: [grenze(z, B, U)], gegner: U, dazu: false });
    tu(z, b, { typ: "plan.setzen", armeen: [gast.id], ziele: [kiew], haltung: 0, art: 0 });
    tu(z, b, { typ: "operation.zuteilen", operation: n, armeen: [gast.id], phase: 1 });
    expect(o.phasen[1]?.armeen).toEqual([da[1]?.id, gast.id]);
    expect(() => tu(z, r, { typ: "operation.zuteilen", operation: n, armeen: [gast.id], phase: 0 })).toThrow("Armee gibt es nicht");
    expect(() => tu(z, b, { typ: "operation.zuteilen", operation: n, armeen: [da[0]?.id as number], phase: 1 })).toThrow();
    expect(() => tu(z, b, { typ: "operation.zuteilen", operation: n, armeen: [gast.id], phase: 2 })).toThrow("Phase gibt es nicht");
    for (const a of [
      { typ: "operation.start", operation: n, in: 0 },
      { typ: "operation.ende", operation: n },
      { typ: "operation.setzen", operation: n, name: "Meine" },
      { typ: "operation.einladen", operation: n, staat: nr("KAZ"), rein: true },
    ] as const)
      expect(() => tu(z, b, a)).toThrow("Das entscheidet Russland");
    // Die verbündete Phase beginnt mit
    tu(z, r, { typ: "operation.beginn", operation: n, phase: 1, beginn: [P_START, 3] });
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 6);
    expect(gast.los).toBe(true);
    expect(sim.viewFor(z, r).partner[gast.id]).toMatchObject({ staat: B, los: true });
    expect(z.staaten[B]?.meldungen.some((m) => m.text.includes("Phase 2 beginnt"))).toBe(true);
    // Aussteigen: Der eigene Angriff geht weiter, der Einblick endet auf beiden Seiten
    tu(z, b, { typ: "operation.antwort", operation: n, dabei: false });
    expect(gast.los).toBe(true);
    expect(o.phasen[1]?.armeen).toEqual([da[1]?.id]);
    expect(sieht(z, b).op).toBe(0);
    expect(sieht(z, r).partner).toEqual([]);
  });

  it("Verbündete planen eigene Einsätze, sehen die des anderen und nehmen ihre beim Aussteigen mit", () => {
    const { z, r, b, u, n, o } = verbuendete();
    tu(z, r, { typ: "operation.einladen", operation: n, staat: B, rein: true });
    const g = z.geschwader.find((x) => x.staat === B && x.art === JET) as Zustand["geschwader"][number];
    const plan = (wer: number) =>
      ({
        typ: "operation.einsatz",
        operation: n,
        phase: 0,
        einsatz: 0,
        art: E_LUFT,
        nach: 0,
        wer: [wer],
        auftrag: SCHUTZ,
        zone: karte.zone[g.ort] as number,
        ziel: -1,
        folgt: 0,
        n: [0, 0, 0],
      }) as Aktion;
    expect(() => tu(z, b, plan(g.id))).toThrow("Das entscheidet Russland");
    tu(z, b, { typ: "operation.antwort", operation: n, dabei: true });
    expect(() => tu(z, r, plan(g.id))).toThrow("Geschwader");
    tu(z, b, plan(g.id));
    const e = o.phasen[0]?.einsaetze[0] as Zustand["operationen"][number]["phasen"][number]["einsaetze"][number];
    expect(e.staat).toBe(B);
    expect(sim.viewFor(z, r).operationen[n]?.phasen[0]?.einsaetze[0]?.id).toBe(e.id);
    expect(() => tu(z, r, { typ: "operation.einsatzweg", operation: n, einsatz: e.id })).toThrow("gibt es nicht mehr");
    expect(sieht(z, u).text).not.toContain("einsaetze");
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 1);
    expect(g).toMatchObject({ auftrag: SCHUTZ, hand: 2 });
    tu(z, b, { typ: "operation.antwort", operation: n, dabei: false });
    expect(g.hand).not.toBe(2);
    expect(o.phasen[0]?.einsaetze).toEqual([]);
  });

  it("mit dem Bündnis endet der Einblick sofort, die Armeen fallen zur nächsten Stunde heraus", () => {
    const { z, r, b, n, o, gast } = verbuendete();
    tu(z, r, { typ: "operation.einladen", operation: n, staat: B, rein: true });
    tu(z, b, { typ: "operation.antwort", operation: n, dabei: true });
    tu(z, b, { typ: "operation.zuteilen", operation: n, armeen: [gast.id], phase: 0 });
    expect(sieht(z, r).partner).toEqual([gast.id]);
    for (const x of z.buende) x.mitglieder = x.mitglieder.filter((y) => y !== B);
    expect(sieht(z, b)).toMatchObject({ op: 0, partner: [] });
    expect(sieht(z, r).partner).toEqual([]);
    expect(sim.viewFor(z, r).operationen[n]?.gaeste).toEqual([]);
    expect(() => tu(z, b, { typ: "operation.zuteilen", operation: n, armeen: [gast.id], phase: 1 })).toThrow("gibt es nicht mehr");
    lauf(z, 1);
    expect(o.gaeste).toEqual([]);
    expect(o.phasen[0]?.armeen).not.toContain(gast.id);
  });

  it("einladen geht nur bei Verbündeten mit demselben Gegner", () => {
    const { z, r, n } = verbuendete();
    expect(() => tu(z, r, { typ: "operation.einladen", operation: n, staat: nr("KAZ"), rein: true })).toThrow("denselben Gegner");
    expect(() => tu(z, r, { typ: "operation.einladen", operation: n, staat: nr("DEU"), rein: true })).toThrow("nur Verbündete");
    expect(() => tu(z, r, { typ: "operation.einladen", operation: n, staat: R, rein: true })).toThrow("nur Verbündete");
  });

  const meldungen = (z: Zustand) => z.staaten[R]?.meldungen.filter((m) => m.text.startsWith("Belarus")).map((m) => m.text) ?? [];
  it("die KI sagt mit Grund ab, wenn sie niemanden an der Front hat", () => {
    const { z, r, n, o } = verbuendete(false);
    for (const x of z.brigaden) if (x.staat === B) x.armee = 0;
    tu(z, r, { typ: "operation.einladen", operation: n, staat: B, rein: true });
    lauf(z, 24);
    expect(meldungen(z)).toContain("Belarus macht bei der Operation Nordwind nicht mit. Wir haben keine freie Armee an der Front.");
    expect(o.gaeste).toEqual([]);
  });

  it("die KI macht mit, wo ihre Aussicht reicht, wartet auf ihre Phase und steigt aus, wenn der Start ausbleibt", () => {
    const { z, r, n, o } = verbuendete(false);
    lauf(z, 72);
    tu(z, r, { typ: "operation.einladen", operation: n, staat: B, rein: true });
    lauf(z, 24);
    expect(meldungen(z).some((m) => /^Belarus macht bei der Operation Nordwind mit: .+ in Phase \d gegen .+\.$/.test(m))).toBe(true);
    const ihre = z.armeen.filter((a) => a.staat === B && o.phasen.some((p) => p.armeen.includes(a.id)));
    expect(ihre.length).toBe(1);
    const spaeter = kopie(z);
    lauf(z, 48);
    expect(ihre[0]?.los).toBe(false);
    const phase = o.phasen.findIndex((p) => p.armeen.includes(ihre[0]?.id as number));
    if (phase) tu(z, r, { typ: "operation.beginn", operation: n, phase, beginn: [P_START, 0] });
    tu(z, r, { typ: "operation.start", operation: n, in: 0 });
    lauf(z, 3);
    expect(ihre[0]?.los).toBe(true);
    // Ohne Start wartet sie nicht ewig
    lauf(spaeter, 24 * (spiel.ki.gemeinsamTage + 2));
    expect(op(spaeter).gaeste).toEqual([]);
    expect(meldungen(spaeter).some((m) => m.includes("Der Start lässt zu lange auf sich warten"))).toBe(true);
  });
});
