/**
 * Lohnt es sich, selbst zu führen? Dieselben Kriege laufen vom selben Spielstand aus mehrmals weiter: mit dem Stab allein, mit einem
 * einmal gesetzten Schlachtplan, und beides noch einmal mit einem Spieler, der mit einzelnen Brigaden eingreift (scripts/spieler.ts).
 * Aufruf: node scripts/fuehrung.ts <Startwert von> <bis> [Datei für die Rohdaten] [Tage]
 * Auswerten: node scripts/fuehrung.ts werte a.jsonl b.jsonl …
 */
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { spiel } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { erstelleSim, type Zustand } from "../src/sim/index.ts";
import { leseKarte } from "./karte/lesen.ts";
import { spieler } from "./spieler.ts";

/** Wer führt, und alle wie viele Stunden der Spieler eingreift, 0 = nie */
export const ARTEN = [
  ["Stab", false, 0],
  ["Stab, Eingriff einmal am Tag", false, 24],
  ["Stab, Eingriff alle 6 Stunden", false, 6],
  ["Plan", true, 0],
  ["Plan, Eingriff einmal am Tag", true, 24],
  ["Plan, Eingriff alle 6 Stunden", true, 6],
] as const;
/** Angreifer und Verteidiger, lauter Fronten mit mehreren Armeen */
export const PAARE = [
  ["RUS", "UKR"],
  ["IND", "PAK"],
  ["POL", "BLR"],
  ["CHN", "VNM"],
  ["KOR", "PRK"],
  ["IRN", "IRQ"],
  ["TUR", "SYR"],
  ["DZA", "MAR"],
  ["EGY", "SDN"],
  ["THA", "MMR"],
  ["SAU", "YEM"],
  ["ETH", "ERI"],
] as const;
export interface Zeile {
  seed: number;
  fall: string;
  art: string;
  /** Genommene und verlorene Zellen, Gefallene beider Seiten in Tausend */
  genommen: number;
  verloren: number;
  wir: number;
  sie: number;
  befehle: number;
  /** Der Gegner gab auf: Dann zählen die Zellen nicht, sein ganzes Land fiel auf einen Schlag */
  aus: boolean;
}
/** Ein Startwert, alle Kriege, die gewünschten Arten zu führen */
export function vergleiche(
  sim: ReturnType<typeof erstelleSim>,
  seed: number,
  tage: number,
  arten: readonly (typeof ARTEN)[number][] = ARTEN,
) {
  const { k } = sim.rahmen;
  const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
  const z = sim.neueWelt({ seed });
  const ids = PAARE.map(([x, y]) => {
    const id = sim.applySystem(z, { typ: "beitreten", name: x }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: x });
    if (x !== "RUS") sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y) });
    sim.applyAction(z, id, { typ: "vertretung", an: true });
    return id;
  });
  for (let t = 0; t < 240; t++) sim.tick(z);
  const stand = sim.packe(z);
  return arten.flatMap(([art, plan, alle]) => {
    const w: Zustand = sim.entpacke(stand);
    const vor = w.besitz.slice();
    const tot = w.staaten.map((x) => x.gefallen);
    const wer = PAARE.map(([x, y], i) => ({ id: ids[i] as string, s: spieler(sim, nr(x), nr(y), ids[i] as string) }));
    /** Neben dem Stab greift der Spieler ein, indem er ihn kurz ablöst */
    const fuehre = (tu: (s: (typeof wer)[number]["s"]) => void) => {
      for (const [i, { id, s }] of wer.entries()) {
        if (w.staaten[nr((PAARE[i] as (typeof PAARE)[number])[0])]?.kapituliert) continue;
        sim.applyAction(w, id, { typ: "vertretung", an: false });
        tu(s);
        if (!plan) sim.applyAction(w, id, { typ: "vertretung", an: true });
      }
    };
    if (plan) fuehre((s) => s.plane(w));
    for (let t = 0; t < tage * 24; t++) {
      if (alle && t % alle === 0) fuehre((s) => s.greifeEin(w));
      sim.tick(w);
    }
    return PAARE.map(([x, y], i): Zeile => {
      const [a, b] = [nr(x), nr(y)];
      const wechsel = (p: number, q: number) => vor.reduce((n, s, c) => n + (s === p && w.besitz[c] === q ? 1 : 0), 0);
      const gefallen = (s: number) => ((w.staaten[s]?.gefallen ?? 0) - (tot[s] as number)) / 1000;
      return {
        ...{ seed, fall: x, art, genommen: wechsel(b, a), verloren: wechsel(a, b), wir: gefallen(a), sie: gefallen(b) },
        ...{ befehle: wer[i]?.s.befehle ?? 0, aus: !!(w.staaten[a]?.kapituliert || w.staaten[b]?.kapituliert) },
      };
    });
  });
}

const mittel = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
/** Nur Kriege, die in keiner Fassung mit einer Kapitulation endeten, sonst entscheidet ein einziges Land über das Mittel */
export function ohneEnde(l: readonly Zeile[]): Zeile[] {
  const weg = new Set(l.filter((x) => x.aus).map((x) => `${x.seed} ${x.fall}`));
  return l.filter((x) => !weg.has(`${x.seed} ${x.fall}`));
}
function werte(roh: Zeile[]) {
  const l = ohneEnde(roh);
  const finde = new Map(l.map((x) => [`${x.seed} ${x.fall} ${x.art}`, x]));
  console.log(`${new Set(l.map((x) => `${x.seed} ${x.fall}`)).size} Kriege, ± ist der doppelte Standardfehler`);
  for (const [art, plan, alle] of ARTEN) {
    const da = l.filter((x) => x.art === art);
    const gegen = plan ? "Plan" : "Stab";
    console.log(`${art}: ${mittel(da.map((x) => x.befehle)).toFixed(0)} Befehle`);
    for (const f of ["genommen", "verloren", "wir", "sie"] as const) {
      const d = da.map((x) => x[f] - (finde.get(`${x.seed} ${x.fall} ${gegen}`)?.[f] ?? Number.NaN));
      const m = mittel(d);
      const fehler = 2 * Math.sqrt(mittel(d.map((x) => (x - m) ** 2)) / d.length);
      console.log(
        `  ${f} ${mittel(da.map((x) => x[f])).toFixed(2)}${alle ? `, gegen „${gegen}“ ${m.toFixed(2)} ± ${fehler.toFixed(2)}` : ""}`,
      );
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [, , erstes = "1", zweites = "1", datei, tage = "21"] = process.argv;
  if (erstes === "werte")
    werte(
      process.argv.slice(3).flatMap((f) =>
        readFileSync(f, "utf8")
          .trim()
          .split("\n")
          .map((x) => JSON.parse(x) as Zeile),
      ),
    );
  else {
    // Ohne Waffenruhe, sonst misst der Rest Frieden
    const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, leseKarte(), heere as never);
    const alle: Zeile[] = [];
    for (let seed = Number(erstes); seed <= Number(zweites); seed++) {
      const l = vergleiche(sim, seed, Number(tage));
      alle.push(...l);
      if (datei) for (const x of l) appendFileSync(datei, `${JSON.stringify(x)}\n`);
    }
    werte(alle);
  }
}
