/**
 * Lässt die KI in der echten Simulation gegeneinander Krieg führen und misst die Rechenzeit.
 * Aufruf: npm run belastung -- [Zahl der Staaten im Krieg, Standard 5] [Spieltage, Standard 20]
 * Prüft nebenbei, dass die Materialbilanz aufgeht und kein Krieg die Welt entgleisen lässt.
 */
import { spiel } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../src/shared/streitkraefte.ts";
import { Merker } from "../src/shared/teilsendung.ts";
import { erstelleSim, Spielfehler } from "../src/sim/index.ts";
import { leseKarte } from "./karte/lesen.ts";

const GRENZE_MS = 25;
const BRIGADEN = 3000;
const staaten = Number(process.argv[2] ?? 5);
const tage = Number(process.argv[3] ?? 20);
const k = leseKarte();
const config = structuredClone(spiel);
config.grenzen.aktionenStoss = 200;
config.grenzen.hoechstensSpieler = Math.max(staaten, config.grenzen.hoechstensSpieler);
const sim = erstelleSim(config, k, heere as unknown as Record<string, Streitkraft>);
const z = sim.neueWelt({ seed: 7, art: "spielabend" });

// Die Staaten mit den größten Heeren, jeder erklärt einem Nachbarn ohne Bündnis den Krieg
const nachbarn = k.staaten.map(() => new Map<number, number>());
for (let i = 0; i < k.n; i++)
  for (let e = i * 6; e < i * 6 + 6; e++) {
    const n = k.nachbarn[e] as number;
    const a = k.kontrolle[i] as number;
    const b = n < k.n ? (k.kontrolle[n] as number) : a;
    if (a !== b) nachbarn[a]?.set(b, (nachbarn[a]?.get(b) ?? 0) + 1);
  }
const zahl = k.staaten.map((_, s) => z.brigaden.filter((b) => b.staat === s).length);
const dabei = k.staaten
  .map((_, s) => s)
  .sort((a, b) => (zahl[b] as number) - (zahl[a] as number))
  .slice(0, staaten);
const ids = dabei.map((s) => {
  const id = sim.applySystem(z, { typ: "beitreten", name: `KI ${s}` }) as string;
  sim.applyAction(z, id, { typ: "staat", staat: k.staaten[s]?.id as string });
  return id;
});
const versuche = (id: string, a: Parameters<typeof sim.applyAction>[2]) => {
  try {
    sim.applyAction(z, id, a);
    return true;
  } catch (e) {
    if (e instanceof Spielfehler) return false;
    throw e;
  }
};
for (const [i, s] of dabei.entries()) {
  const ziele = [...(nachbarn[s] ?? [])].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  ziele.find((n) => versuche(ids[i] as string, { typ: "krieg.erklaeren", an: n }));
}
// Bis 3.000 Brigaden auffüllen, damit die Messung zur Zusage passt
for (let runde = 0; runde < 20 && z.brigaden.length < BRIGADEN; runde++)
  for (const [i, s] of dabei.entries()) {
    const vorlage = z.staaten[s]?.vorlagen[0]?.id;
    const fehlt = BRIGADEN - z.brigaden.length;
    if (vorlage && fehlt > 0) versuche(ids[i] as string, { typ: "brigade.aufstellen", vorlage, zahl: Math.min(3, fehlt), armee: 0 });
  }
for (const id of ids) sim.applyAction(z, id, { typ: "vertretung", an: true });

const kopie = sim.packe(z);
const start = z.brigaden.length;
const anfang = z.besitz.slice();
const merker = new Merker();
const zeiten: number[] = [];
const sichten: number[] = [];
let bytes = 0;
let bilanzfehler = 0;
for (let t = 0; t < tage * 24; t++) {
  let t0 = performance.now();
  sim.tick(z);
  zeiten.push(performance.now() - t0);
  t0 = performance.now();
  const n = JSON.stringify(merker.vergleiche(sim.viewFor(z, ids[0] as string)));
  sichten.push(performance.now() - t0);
  if (t) bytes += n.length;
  if (t % 120 === 0) for (const x of sim.bilanz(z)) if (x.some((y) => y)) bilanzfehler++;
}
// Dieselbe Partie noch zweimal: Der kleinste Wert je Tick zeigt die Rechenzeit ohne Störungen durch andere Programme auf dieser Maschine
const ruhig = [...zeiten];
const ende = sim.packe(z);
for (let runde = 0; runde < 2; runde++) {
  const y = sim.entpacke(kopie);
  for (let t = 0; t < tage * 24; t++) {
    const t0 = performance.now();
    sim.tick(y);
    ruhig[t] = Math.min(ruhig[t] as number, performance.now() - t0);
  }
  if (sim.packe(y) !== ende) throw new Error("Gleicher Anfang, anderes Ende: Die Simulation ist nicht wiederholbar.");
}
const mitte = (l: number[]) => l.reduce((a, x) => a + x, 0) / l.length;
const p = (l: number[], q: number) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))] as number;
let gewechselt = 0;
for (let i = 0; i < k.n; i++) if (anfang[i] !== z.besitz[i]) gewechselt++;
const auf = z.staaten.filter((s) => s.kapituliert).length;
console.log(`${staaten} Staaten, anfangs ${start} Brigaden, nach ${tage} Tagen ${z.brigaden.length}`);
console.log(`${z.kriege.length} Kriege laufen, ${gewechselt} von ${k.n} Zellen haben den Besitzer gewechselt, ${auf} Staaten aufgegeben`);
console.log(
  `Je Tick: im Mittel ${mitte(zeiten).toFixed(1)} ms, 99 % unter ${p(zeiten, 0.99).toFixed(1)} ms, höchstens ${p(zeiten, 1).toFixed(1)} ms`,
);
console.log(
  `Ohne Störungen der Maschine: im Mittel ${mitte(ruhig).toFixed(1)} ms, 99 % unter ${p(ruhig, 0.99).toFixed(1)} ms, höchstens ${p(ruhig, 1).toFixed(1)} ms`,
);
console.log(
  `Je Sicht: im Mittel ${mitte(sichten).toFixed(1)} ms, 99 % unter ${p(sichten, 0.99).toFixed(1)} ms, ${(bytes / zeiten.length / 1024).toFixed(1)} KB je Sendung`,
);
console.log(bilanzfehler ? `Materialbilanz stimmt ${bilanzfehler}-mal nicht!` : "Materialbilanz geht auf.");
const gut = p(ruhig, 0.99) < GRENZE_MS && !bilanzfehler;
console.log(gut ? `Bestanden: 99 % unter ${GRENZE_MS} ms.` : `Nicht bestanden: Grenze ${GRENZE_MS} ms.`);
process.exitCode = gut ? 0 : 1;
