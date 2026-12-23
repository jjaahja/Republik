/** Volle Partie: 50 Verbindungen mit Abbruch, Wiederkehr und Serverneustart, in beiden Spielarten. */
import { evictDurableObject, runDurableObjectAlarm } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import liste from "../../src/shared/staaten.json";
import { setzeZusammen } from "../../src/shared/teilsendung.ts";
import type { Ansicht, Spielart } from "../../src/sim/index.ts";
import { type Draht, erster, gruende, innen, lade, type Stand, stub, verbinde, zustand } from "./hilfe.ts";

const ANZAHL = 50;
const schlaf = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Staaten im Kriegsgebiet und ringsum zuerst, damit es etwas zu verbergen gibt */
const VORNE = ["UKR", "RUS", "POL", "DEU", "FRA", "TUR", "CHN", "USA"];
const STAATEN = [...VORNE, ...(liste as { id: string }[]).map((s) => s.id).filter((i) => !VORNE.includes(i))].slice(0, ANZAHL);

/** Setzt alles zusammen, was bisher ankam, und leert den Eingang. */
function lies(d: Draht, a: Ansicht | null): Ansicht | null {
  for (const n of d.post.splice(0)) if (n.t === "stand") a = setzeZusammen(a, n as Stand);
  return a;
}
/** Brigaden in der eigenen Liste, die gar nicht die eigenen sind, unabhängig von der Sichtberechnung geprüft */
const fremdeInEigenen = (p: string, name: string, a: Ansicht) =>
  innen(p, (w) => {
    const ich = Object.values(w.z.spieler).find((s) => s.name === name)?.staat;
    const nr = (liste as { id: string }[]).findIndex((s) => s.id === ich);
    const eigene = new Set(w.z.brigaden.filter((b) => b.staat === nr).map((b) => String(b.id)));
    return Object.keys(a.truppen).filter((id) => !eigene.has(id));
  });

describe.each(["dauerwelt", "spielabend"] as Spielart[])("50 Verbindungen: %s", (art) => {
  it("alle sehen dieselbe Uhr und genau ihre eigene Sicht, auch nach Abbruch und Neustart", async () => {
    const { cookie, partie: p, einladung } = await gruende(`Leo ${art[0]}`, art);
    const namen = [`Leo ${art[0]}`, ...Array.from({ length: ANZAHL - 1 }, (_, i) => `Gast ${i + 1}${art[0]}`)];
    const kekse = [cookie];
    for (const n of namen.slice(1)) kekse.push(await lade(einladung, n));
    const draehte = await Promise.all(kekse.map((k) => verbinde(p, k)));
    const sichten: (Ansicht | null)[] = await Promise.all(draehte.map(async (d) => (await erster(d)).d));
    for (const [i, d] of draehte.entries()) expect((await d.aktion({ typ: "staat", staat: STAATEN[i] })).ok).toBe(true);

    const abend = art === "spielabend";
    const weiter = async () => {
      if (abend) return schlaf(1500);
      await innen(p, (_, s) => {
        s.storage.sql.exec("UPDATE meta SET w = CAST(w AS INTEGER) - ? WHERE k = 'naechste'", 5 * 150_000);
      });
      await runDurableObjectAlarm(stub(p));
      await schlaf(300);
    };
    if (abend) for (const d of draehte) expect((await d.tempo(4)).ok).toBe(true);
    const anfang = await innen(p, (w) => w.z.stunde);
    await weiter();

    // Jeder Zweite bricht ab, die Partie läuft für die anderen weiter
    for (const [i, d] of draehte.entries()) if (i % 2) d.ws.close();
    await weiter();
    expect(await innen(p, (w) => w.z.stunde)).toBeGreaterThan(anfang + 2);
    for (const [i, k] of kekse.entries()) {
      if (i % 2 === 0) continue;
      draehte[i] = await verbinde(p, k);
      sichten[i] = (await erster(draehte[i] as Draht)).d;
      if (abend) await (draehte[i] as Draht).tempo(4);
    }
    await weiter();

    // Neustart des Servers: Der Zustand ist derselbe, niemand muss sich neu anmelden
    if (abend) await (draehte[0] as Draht).tempo(0);
    await schlaf(600);
    const vorher = await zustand(p);
    await evictDurableObject(stub(p), { webSockets: "hibernate" });
    expect(await zustand(p)).toBe(vorher);
    for (const d of draehte) expect((await d.aktion({ typ: "ruestung.stab", an: false })).ok).toBe(true);
    if (abend) await (draehte[0] as Draht).tempo(4);
    await weiter();
    if (abend) await (draehte[0] as Draht).tempo(0);
    await schlaf(600);

    const stunde = await innen(p, (w) => w.z.stunde);
    for (const [i, d] of draehte.entries()) {
      const a = lies(d, sichten[i] as Ansicht) as Ansicht;
      expect(a.zeit.stunde, namen[i]).toBe(stunde);
      // Zusammengesetzt genau das, was der Server diesem Konto zugesteht, kein Eintrag mehr
      const soll = await innen(p, (w) => {
        const z = w.z as never;
        const id = Object.entries(w.z.spieler).find(([, s]) => s.name === namen[i])?.[0] as string;
        return JSON.parse(JSON.stringify((w.sim as unknown as { viewFor: (z: never, id: string) => Ansicht }).viewFor(z, id)));
      });
      expect(a, namen[i]).toEqual(soll);
      expect(await fremdeInEigenen(p, namen[i] as string, a), namen[i]).toEqual([]);
    }
    expect(
      await innen(p, (w) =>
        w.sim
          .bilanz(w.z)
          .flat()
          .every((x) => x === 0),
      ),
    ).toBe(true);
    for (const d of draehte) d.ws.close();
  });
});
