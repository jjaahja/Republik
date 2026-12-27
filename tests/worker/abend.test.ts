import { evictDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { spiel } from "../../spiel.config.ts";
import { erster, gruende, innen, lade, post, type Stand, stub, verbinde, zustand } from "./hilfe.ts";

const schlaf = (ms: number) => new Promise((r) => setTimeout(r, ms));

it("Spielabend: Die Uhr läuft erst, wenn alle bereit sind, das langsamste Tempo gilt, und nichts geht verloren", async () => {
  const { cookie, partie: p, einladung } = await gruende("Gastgeber", "spielabend");
  const mia = await lade(einladung, "Mia");
  const stunde = () => innen(p, (w) => w.z.stunde);
  const a = await verbinde(p, cookie);
  expect((await erster(a)).server).toMatchObject({ pausiert: true, abend: { stufe: 0, wunsch: {} } });
  await a.aktion({ typ: "staat", staat: "RUS" });
  expect((await a.tempo(4)).ok).toBe(true);
  const b = await verbinde(p, mia);
  await erster(b);
  // Mia schaut nur zu und bremst nicht
  await schlaf(1500);
  const t1 = await stunde();
  expect(t1).toBeGreaterThan(2);
  // Mit eigenem Staat zählt ihr Wunsch, und der steht am Anfang auf Pause
  await b.aktion({ typ: "staat", staat: "UKR" });
  const t2 = await stunde();
  await schlaf(700);
  expect(await stunde()).toBe(t2);
  await b.tempo(1);
  const s = (await b.warte((n) => n.t === "stand" && n.server.abend?.stufe === 1)) as Stand;
  expect(s.server).toMatchObject({ pausiert: false, msProStunde: 2000 });
  await b.tempo(4);
  await schlaf(1200);
  expect(await stunde()).toBeGreaterThan(t2 + 2);
  // Befehle mitten im Lauf stehen im Journal, auch wenn der ganze Stand noch nicht gesichert ist
  await a.aktion({ typ: "ruestung.stab", an: false });
  const nachher = await stunde();
  a.ws.close();
  b.ws.close();
  await schlaf(500);
  // Niemand mehr da: Die Uhr steht, und der Stand ist gesichert
  const t3 = await stunde();
  await schlaf(500);
  expect(await stunde()).toBe(t3);
  expect(t3).toBeGreaterThanOrEqual(nachher);
  const vorher = await zustand(p);
  await evictDurableObject(stub(p), { webSockets: "close" });
  expect(await zustand(p)).toBe(vorher);
  expect((await post(`p/${p}/admin`, { typ: "pause" }, cookie)).status).toBe(400);
});

it("Spielabend: Ein Absturz zwischen zwei Sicherungen kostet höchstens zwei Sekunden, und Befehle bleiben", async () => {
  const { cookie, partie: p } = await gruende("Pechvogel", "spielabend");
  const stunde = () => innen(p, (w) => w.z.stunde);
  const gesichert = () =>
    innen(
      p,
      (w, s) =>
        (w.sim as unknown as { entpacke: (t: string) => { stunde: number } }).entpacke(
          s.storage.sql.exec<{ daten: string }>("SELECT daten FROM zustand").one().daten,
        ).stunde,
    );
  const hoechstens = spiel.zeit.abendNotizSekunden * Math.max(...spiel.zeit.abendStufen) + 2;
  // Jeder Stand, den die laufende Partie erreicht, zum Vergleich mit dem nachgerechneten
  const staende = new Map<number, string>();
  const merke = () =>
    innen(p, (w) => {
      const { tick } = w.sim;
      w.sim.tick = (z) => {
        tick(z);
        staende.set(z.stunde, w.sim.packe(z));
      };
    });
  const a = await verbinde(p, cookie);
  await erster(a);
  await a.aktion({ typ: "staat", staat: "RUS" });
  await a.tempo(4);
  await schlaf(1200);
  await a.aktion({ typ: "ruestung.stab", an: false });
  await merke();
  await schlaf(5000);
  const vorher = await stunde();
  expect(vorher - (await gesichert())).toBeGreaterThan(hoechstens);
  // Ein echter Absturz: Die Uhr läuft noch, niemand kann mehr sichern
  await innen(p, (_, st) => st.abort("Absturz im Test")).catch(() => {});
  const nachher = await stunde();
  expect(nachher).toBeGreaterThanOrEqual(vorher - hoechstens);
  expect(await zustand(p)).toBe(staende.get(nachher));

  // Derselbe Schutz, wenn die Rechnung selbst scheitert: Es geht ab der letzten Notiz weiter
  const b = await verbinde(p, cookie);
  await erster(b);
  await b.tempo(4);
  await schlaf(4500);
  const davor = await innen(p, (w) => {
    const { tick } = w.sim;
    w.sim.tick = () => {
      w.sim.tick = tick;
      throw new Error("Absicht im Test");
    };
    return w.z.stunde;
  });
  await schlaf(400);
  const danach = await stunde();
  expect(danach).toBeGreaterThanOrEqual(davor - hoechstens);
  await schlaf(1000);
  expect(await stunde()).toBeGreaterThan(danach);
  await b.tempo(0);
  b.ws.close();
}, 40_000);

it("Eine wiederhergestellte Sicherung wird nicht mit der alten Uhrzeit weitergerechnet", async () => {
  const { cookie, partie: p } = await gruende("Rückkehr", "spielabend");
  const a = await verbinde(p, cookie);
  await erster(a);
  await a.aktion({ typ: "staat", staat: "RUS" });
  const alt = await zustand(p);
  await a.tempo(4);
  await schlaf(3500);
  expect(await innen(p, (_, s) => s.storage.sql.exec("SELECT w FROM meta WHERE k = 'stunde'").toArray().length)).toBe(1);
  await a.tempo(0);
  await innen(p, (w) => (w as unknown as { zustandErsetzen: (t: string) => void }).zustandErsetzen(alt));
  a.ws.close();
  await evictDurableObject(stub(p), { webSockets: "close" });
  expect(await innen(p, (w) => w.z.stunde)).toBe(0);
}, 20_000);
