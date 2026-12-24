/**
 * Dauertest der KI: Partien über ein Spieljahr ohne Menschen, dabei darf kein Atomschlag fallen.
 * Aufruf: node scripts/dauertest.ts <erster Startwert> <letzter Startwert> [Tage] [Zwang]
 * Ungerade Startwerte laufen mit vielen, gerade mit üblich vielen Kriegen. „Zwang“ setzt zusätzlich Atommächte in Kriege.
 */
import { spiel } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../src/shared/streitkraefte.ts";
import { erstelleSim } from "../src/sim/index.ts";
import { leseKarte } from "./karte/lesen.ts";

const [von = 1, bis = 1, tage = 360] = process.argv.slice(2).map(Number);
const zwang = process.argv[5] === "zwang";
const k = leseKarte();
const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
const PAARE = [
  ["IND", "PAK"],
  ["RUS", "POL"],
  ["CHN", "IND"],
  ["PRK", "KOR"],
  ["ISR", "EGY"],
] as const;
let schlaege = 0;
for (let seed = von; seed <= bis; seed++) {
  const viele = seed % 2 === 1;
  const sim = erstelleSim(
    { ...spiel, ki: { ...spiel.ki, faengtKriegeAn: true, kriegslust: viele ? 0.002 : spiel.ki.kriegslust } },
    k,
    heere as unknown as Record<string, Streitkraft>,
  );
  const z = sim.neueWelt({ seed });
  if (zwang) {
    const [a, b] = (PAARE[seed % PAARE.length] as readonly [string, string]).map(nr) as [number, number];
    z.kriege.push({ id: ++z.zaehler, seit: 0, angreifer: a, verteidiger: b, a: [a], b: [b], bewegung: 0 });
  }
  const kriege = new Set<number>();
  const stufen = new Map<string, number>();
  let netze = 0;
  for (let t = 0; t < tage * 24; t++) {
    sim.tick(z);
    if (t % 24) continue;
    for (const w of z.kriege) kriege.add(w.id);
    for (const x of z.drohungen) {
      const wer = `${k.staaten[x.von]?.id}>${k.staaten[x.an]?.id}`;
      stufen.set(wer, Math.max(stufen.get(wer) ?? 0, x.stufe));
    }
    netze = Math.max(netze, z.netze.length);
  }
  schlaege += z.atomschlaege.length;
  console.log(
    `Startwert ${seed}: ${kriege.size} Kriege, Drohungen ${[...stufen].map((x) => x.join(" Stufe ")).join(", ") || "keine"}, ${z.atomschlaege.length} Atomschläge${z.ausgang ? `, Ausgang ${z.ausgang} am Tag ${Math.round(z.stunde / 24)}` : ""}, ${z.enttarnt.length} aufgeflogene Netze (höchstens 60 gemerkt), zugleich ${netze}`,
  );
}
console.log(`Summe ${bis - von + 1} Partien, ${schlaege} Atomschläge`);
process.exitCode = schlaege && !zwang ? 1 : 0;
