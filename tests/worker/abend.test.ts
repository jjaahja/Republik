import { evictDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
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
