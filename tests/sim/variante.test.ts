import { describe, expect, it } from "vitest";
import type { Aktion } from "../../src/shared/aktionen.ts";
import { offen } from "../../src/shared/operationen.ts";
import { EINSCHLIESSEN } from "../../src/shared/umgang.ts";
import { wendeAn } from "../../src/probe/planspielwerk.ts";
import type { Ansicht, Zustand } from "../../src/sim/index.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { staendeVon } from "../../src/web/planung.ts";
import { gesperrt, kopiere, meine, mitVariante, NUR_PLAN, pruefe, uebernimm, type Variante } from "../../src/web/variante.ts";
import { front, haupt, karte, R, sim, tu, U } from "./hilfe.ts";

const { netz } = sim.rahmen;
const bild = (z: Zustand, id: string) => {
  const a = sim.viewFor(z, id) as Ansicht;
  return { k: karte, a, seiten: seitenVon(karte, a) };
};
const depots = (z: Zustand) =>
  netz.depots
    .filter((i) => z.besitz[i] === U)
    .sort((x, y) => netz.km(x, haupt("UKR")) - netz.km(y, haupt("UKR")))
    .slice(0, 4) as [number, number, number, number];
/** Wie in der Oberfläche: Der Befehl läuft auf einem Nachbau, die Variante merkt sich das Ergebnis */
const aendere = (s: ReturnType<typeof bild>, v: Variante, x: Aktion): Variante => {
  expect(gesperrt(v, x)).toBe("");
  const r = wendeAn(karte, s.a, [...pruefe(s, v).befehle, x]);
  if (typeof r === "string") throw new Error(r);
  return uebernimm(s.a, v, x, r);
};
describe("Variante eines Plans", () => {
  it("Kopieren, ändern, nehmen: Der Plan danach gleicht der Variante, vorher ändert sich nichts", () => {
    const { z, r, id } = front();
    const [x, y, w] = depots(z);
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [x, y] });
    tu(z, r, { typ: "plan.setzen", armeen: [id[1]], ziele: [y] });
    tu(z, r, { typ: "operation.neu", name: "Probe", phasen: [[id[0]], [id[1]]] });
    const s = bild(z, r);
    const op = Number(Object.entries(s.a.operationen).find(([, o]) => offen(o))?.[0]);
    const vorher = sim.packe(z);
    let v = kopiere(s.a, [id[0]], op) as Variante;
    // Die ganze Operation gehört dazu
    expect(v.staende.map((p) => p.armee).sort()).toEqual([id[0], id[1]].sort());
    expect(pruefe(s, v)).toEqual({ befehle: [], weg: [] });
    v = aendere(s, v, { typ: "plan.setzen", armeen: [id[0]], ziele: [w, x] });
    v = aendere(s, v, { typ: "plan.stand", staende: [{ ...(v.staende[0] as never as object), umgang: [[w, EINSCHLIESSEN]] } as never] });
    v = aendere(s, v, { typ: "operation.beginn", operation: op, phase: 1, beginn: [1, 48] });
    expect(sim.packe(z)).toBe(vorher);
    const soll = mitVariante(s.a, v);
    expect(soll.armeen[id[0]]?.ziel).toBe(w);
    expect(soll.operationen[op]?.phasen[1]?.beginn).toEqual([1, 48]);
    expect(s.a.operationen[op]?.phasen[1]?.beginn).not.toEqual([1, 48]);
    for (const b of pruefe(s, v).befehle) tu(z, r, b);
    const danach = bild(z, r).a;
    expect(staendeVon(danach, [id[0], id[1]])).toEqual(staendeVon(soll, [id[0], id[1]]));
    expect(danach.operationen[op]?.phasen.map((p) => [p.armeen, p.beginn])).toEqual(
      soll.operationen[op]?.phasen.map((p) => [p.armeen, p.beginn]),
    );
  });
  it("Hat sich die Lage geändert, fällt das erledigte Ziel heraus und die Ansicht sagt es", () => {
    const { z, r, id } = front();
    const [x, y] = depots(z);
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [y] });
    let v = kopiere(bild(z, r).a, [id[0]], 0) as Variante;
    v = aendere(bild(z, r), v, { typ: "plan.setzen", armeen: [id[0]], ziele: [x, y] });
    z.besitz[x] = R;
    // Frisch entpackt, damit die Ansicht den neuen Besitzer kennt
    const { befehle, weg } = pruefe(bild(sim.entpacke(sim.packe(z)), r), v);
    expect(weg.join()).toMatch(/fällt weg.*eigener/);
    // Ohne das Ziel gleicht sie wieder dem Plan
    expect(befehle).toEqual([]);
  });
  it("Regeln gelten auch für die Variante, und nur der Plan lässt sich ändern", () => {
    const { z, r, id } = front();
    const [x] = depots(z);
    tu(z, r, { typ: "plan.setzen", armeen: [id[0]], ziele: [x] });
    const s = bild(z, r);
    const v = kopiere(s.a, [id[0]], 0) as Variante;
    expect(gesperrt(v, { typ: "angriff.start", armeen: [id[0]], in: 0 })).toBe(NUR_PLAN);
    expect(wendeAn(karte, s.a, [{ typ: "plan.setzen", armeen: [id[0]], ziele: [haupt("RUS")] }])).toEqual(expect.any(String));
    expect(meine(v, s.a)).toBe(v);
    expect(meine(v, { ich: { ...s.a.ich, staat: "DEU" } })).toBeNull();
    // Ohne Plan gibt es nichts zu kopieren
    expect(kopiere(s.a, [id[1]], 0)).toBeNull();
  });
});
