import { describe, expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { SCHEMA, type Zustand } from "../../src/sim/index.ts";
import { T } from "../../src/sim/sichtfelder.ts";
import { ABLOESUNG } from "../../src/sim/zustand.ts";
import { ausgeglichen, front, heer, kopie, lauf, nachbarn, ohneVerabredung, R, sim, tu, U } from "./hilfe.ts";

/** Eine leere ukrainische Zelle mit mehreren russischen Nachbarn. Alle russischen Brigaden führt der Test. */
function lage() {
  const f = front();
  const { z } = f;
  const eigen = (i: number) => nachbarn(i).filter((m) => z.besitz[m] === R);
  const ziel = [...z.besitz.keys()].find((i) => z.besitz[i] === U && eigen(i).length >= 3) as number;
  for (const x of heer(z, "UKR")) if (x.ort === ziel || nachbarn(ziel).includes(x.ort)) x.ort = f.z.brigaden[0]?.ort ?? x.ort;
  for (const x of heer(z, "UKR")) Object.assign(x, { weg: [], hand: 1 });
  for (const x of heer(z, "RUS")) Object.assign(x, { weg: [], hand: 1, orga: 1, vorrat: 1 });
  return { ...f, ziel, tore: eigen(ziel) };
}
const da = (z: Zustand, ids: number[]) => z.brigaden.filter((b) => ids.includes(b.id));

describe("Gemeinsamer Angriff", () => {
  it("verteilt sich auf mehrere Richtungen, wartet auf die letzte Brigade und bricht dann zusammen auf", () => {
    const { z, r, ziel, tore } = lage();
    const hinten = nachbarn(tore[0] as number)
      .flatMap(nachbarn)
      .find((i) => z.besitz[i] === R && !tore.includes(i) && nachbarn(i).every((m) => z.besitz[m] === R)) as number;
    const br = heer(z, "RUS").slice(0, 6);
    for (const b of br) b.ort = hinten;
    (br[0] as (typeof br)[0]).ort = tore[0] as number;
    const ids = br.map((b) => b.id);
    const text = tu(z, r, { typ: "brigade.marsch", brigaden: ids, ziel, zusammen: true });
    expect(String(text ?? "")).toMatch(/6 Brigaden greifen gemeinsam aus \d Richtungen an, bereit in etwa/);
    expect(new Set(da(z, ids).map((b) => b.weg.at(-2) ?? b.ort)).size).toBeGreaterThan(1);
    let los = -1;
    for (let t = 0; t < 200 && los < 0; t++) {
      const vorher = da(z, ids).every((b) => b.weg.length === 1);
      sim.tick(z);
      const jetzt = da(z, ids).filter((b) => b.fort > 0 && b.weg[0] === ziel).length;
      if (!vorher) expect(jetzt).toBe(0);
      else los = t;
    }
    expect(los).toBeGreaterThan(0);
    expect(da(z, ids).every((b) => b.takt === 0 && b.warte === 0)).toBe(true);
    lauf(z, 72);
    expect(z.besitz[ziel]).toBe(R);
    expect(ausgeglichen(z)).toBe(true);
  });
  it("greift zu einer festen Stunde an, nicht früher", () => {
    const { z, r, ziel, tore } = lage();
    const b = heer(z, "RUS")[0] as ReturnType<typeof heer>[0];
    b.ort = tore[0] as number;
    const um = z.stunde + 30;
    tu(z, r, { typ: "brigade.marsch", brigaden: [b.id], ziel, um });
    expect(sim.viewFor(z, r).truppen[b.id]?.[T.warte]).toBe(um);
    while (z.stunde < um - 1) sim.tick(z);
    expect(da(z, [b.id])[0]?.fort).toBe(0);
    expect(sim.packe(kopie(z))).toBe(sim.packe(z));
    lauf(z, 3);
    expect(da(z, [b.id])[0]?.fort).toBeGreaterThan(0);
  });
  it("wartet nicht ewig auf Nachzügler, und ein neuer Befehl hebt die Verabredung auf", () => {
    const { z, r, ziel, tore } = lage();
    const [a, b] = heer(z, "RUS") as [ReturnType<typeof heer>[0], ReturnType<typeof heer>[0]];
    a.ort = b.ort = tore[0] as number;
    tu(z, r, { typ: "brigade.marsch", brigaden: [a.id, b.id], ziel, zusammen: true, um: z.stunde + 20 });
    // Der Nachzügler kommt nie an
    Object.assign(b, { weg: [tore[1] as number, ziel], bereit: z.stunde + 1000 });
    lauf(z, 15);
    expect(a.fort).toBe(0);
    lauf(z, 10);
    expect(a.fort > 0 || a.ort === ziel).toBe(true);
    tu(z, r, { typ: "brigade.marsch", brigaden: [a.id], ziel: tore[1] as number });
    expect([a.takt, a.warte]).toEqual([0, 0]);
  });
  it("lehnt ab, was nicht geht", () => {
    const { z, r, ziel, tore } = lage();
    const b = heer(z, "RUS")[0]?.id as number;
    const m = (x: object) => () => tu(z, r, { typ: "brigade.marsch", brigaden: [b], ziel, ...x });
    expect(m({ um: z.stunde })).toThrow("schon vorbei");
    expect(m({ um: z.stunde + spiel.bewegung.vormerkenHoechstens + 1 })).toThrow("So weit voraus");
    expect(m({ ziel: tore[0] as number, zusammen: true })).toThrow("nur gegen eine feindliche Zelle");
    expect(m({ abloesen: true })).toThrow("eigenen Stellung");
  });
});

describe("Ablösen von Hand", () => {
  it("die frische Brigade übernimmt den Angriff, die müdeste geht nach hinten", () => {
    const { z, r, ziel, tore } = lage();
    const ort = tore[0] as number;
    const [frisch, muede, halb] = heer(z, "RUS") as [ReturnType<typeof heer>[0], ReturnType<typeof heer>[0], ReturnType<typeof heer>[0]];
    for (const x of heer(z, "RUS")) if (x.ort === ort) x.ort = tore[1] as number;
    Object.assign(muede, { ort, orga: 0.3, weg: [ziel], warte: z.stunde + 500 });
    Object.assign(halb, { ort, orga: 0.6 });
    frisch.ort = nachbarn(ort).find((i) => z.besitz[i] === R) as number;
    tu(z, r, { typ: "brigade.marsch", brigaden: [frisch.id], ziel: ort, abloesen: true });
    expect(frisch.befehl).toBe(ABLOESUNG);
    for (let t = 0; t < 100 && frisch.befehl; t++) sim.tick(z);
    expect(frisch.weg[0] ?? frisch.ort).toBe(ziel);
    expect(muede.hand).toBe(0);
    expect(muede.weg.at(-1)).not.toBe(ziel);
    expect(halb.ort).toBe(ort);
  });
});

it("alte Spielstände laufen ohne Verabredungen weiter", () => {
  const { z } = lage();
  lauf(z, 5);
  const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
  ohneVerabredung(o);
  const neu = sim.entpacke(JSON.stringify(o));
  expect(neu.version).toBe(SCHEMA);
  lauf(z, 48);
  lauf(neu, 48);
  expect(sim.packe(neu)).toBe(sim.packe(z));
});
