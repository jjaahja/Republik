/**
 * Prüft „Wo lohnt es sich?“: Armeen greifen angezeigte Stücke Front und vorgeschlagene Orte an, danach wird gezählt, was gelang.
 * Gerechnet wird genau wie im Browser, also nur aus der Ansicht des Staats.
 * Aufruf: node scripts/lohnlage.ts <Startwert von> <bis> [Datei für die Rohdaten]
 * Auswerten: node scripts/lohnlage.ts werte a.jsonl b.jsonl …
 */
import { appendFileSync, readFileSync } from "node:fs";
import { spiel } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { erstelleSim } from "../src/sim/index.ts";
import { Lage } from "../src/sim/lage.ts";
import { seitenVon } from "../src/web/lage.ts";
import { type Lohnlage, rechneLohnlage } from "../src/web/lohnlage.ts";
import { leseKarte } from "./karte/lesen.ts";

interface Zeile {
  seed: number;
  fall: string;
  art: "stueck" | "ort";
  gezeigt: number;
  gelungen: boolean;
  tag: number;
  gemeldet: boolean;
  grund: string;
}
const prozent = (x: number) => `${(x * 100).toFixed(1)} %`;
if (process.argv[2] === "werte") {
  const l = process.argv
    .slice(3)
    .flatMap((d) => readFileSync(d, "utf8").trim().split("\n"))
    .map((x) => JSON.parse(x) as Zeile);
  const zeige = (name: string, m: Zeile[]) => {
    if (!m.length) return;
    const [p, q] = [m.reduce((s, x) => s + x.gezeigt, 0) / m.length, m.filter((x) => x.gelungen).length / m.length];
    const brier = m.reduce((s, x) => s + (x.gezeigt - Number(x.gelungen)) ** 2, 0) / m.length;
    console.log(
      `${name.padEnd(26)} ${String(m.length).padStart(5)}  gezeigt ${prozent(p)}, gelungen ${prozent(q)}, Brier ${brier.toFixed(4)} gegen ${(q * (1 - q)).toFixed(4)} ohne Wissen`,
    );
  };
  for (const art of ["stueck", "ort"] as const) {
    const m = l.filter((x) => x.art === art);
    zeige(art === "stueck" ? "Stücke Front" : "Orte", m);
    for (const [von, bis] of [
      [0, 0.15],
      [0.15, 0.35],
      [0.35, 0.55],
      [0.55, 1.01],
    ] as const)
      zeige(
        `  ${prozent(von)} bis ${prozent(Math.min(1, bis))}`,
        m.filter((x) => x.gezeigt >= von && x.gezeigt < bis),
      );
  }
  zeige(
    "davor nichts gemeldet",
    l.filter((x) => x.art === "stueck" && !x.gemeldet),
  );
  process.exit();
}
const k = leseKarte();
const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
const PAARE = [
  ["RUS", "UKR"],
  ["POL", "BLR"],
  ["IND", "PAK"],
  ["CHN", "VNM"],
  ["KOR", "PRK"],
  ["ETH", "ERI"],
  ["IRN", "IRQ"],
  ["BRA", "VEN"],
  ["EGY", "LBY"],
  ["TUR", "SYR"],
  ["DZA", "MAR"],
  ["COL", "PER"],
  ["NGA", "CMR"],
  ["AZE", "ARM"],
  ["ZAF", "MOZ"],
  ["THA", "MMR"],
  ["KAZ", "UZB"],
  ["ARG", "CHL"],
  ["SAU", "YEM"],
  ["GHA", "CIV"],
] as const;
const [von, bis, datei] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1), process.argv[4]];
const TAGE = spiel.aussicht.tage;
for (let seed = von; seed <= bis; seed++) {
  let r = seed * 6271 + 29;
  const wuerfel = () => {
    r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff;
    return r / 0x7fffffff;
  };
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, heere as never);
  const z = sim.neueWelt({ seed });
  const ich = new Map<number, string>();
  for (const p of PAARE) {
    const [x, y] = wuerfel() < 0.5 ? [p[1], p[0]] : p;
    const id = sim.applySystem(z, { typ: "beitreten", name: x }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: x });
    if (p[0] !== "RUS") sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y) });
    sim.applyAction(z, id, { typ: "vertretung", an: true });
    ich.set(nr(x), id);
  }
  const warte = (4 + Math.floor(wuerfel() * 30)) * 24;
  for (let t = 0; t < warte; t++) sim.tick(z);
  const q = new Lage(sim.rahmen, z);
  const faelle: (Omit<Zeile, "gelungen"> & { ziel: number; staat: number; ab: number })[] = [];
  for (const [s, id] of ich) {
    if (q.staat(s).kapituliert || !q.imKrieg[s]) continue;
    sim.applyAction(z, id, { typ: "vertretung", an: false });
    const armeen = z.armeen.filter((x) => x.staat === s && x.auftrag === "front").map((x) => x.id);
    if (!armeen.length) continue;
    sim.applyAction(z, id, { typ: "angriff.stopp", armeen });
    for (const a of armeen) sim.applyAction(z, id, { typ: "plan.setzen", armeen: [a], ziele: [] } as never);
    const a = sim.viewFor(z, id);
    for (const n of armeen) {
      if (wuerfel() < 0.3) continue;
      const lauf = rechneLohnlage({ k, a, seiten: seitenVon(k, a) }, [n]);
      let w = lauf.next();
      while (!w.done) w = lauf.next();
      const l = w.value as Lohnlage;
      const ort = l.ziele.length > 0 && wuerfel() < 0.5;
      const o = ort ? l.ziele[Math.floor(wuerfel() * l.ziele.length)] : undefined;
      const f = o ? undefined : l.stuecke[Math.floor(wuerfel() * l.stuecke.length)];
      const ziel = o?.zelle ?? f?.ziel;
      if (ziel === undefined) continue;
      try {
        sim.applyAction(z, id, { typ: "plan.setzen", armeen: [n], ziele: [ziel] } as never);
        sim.applyAction(z, id, { typ: "angriff.start", armeen: [n], in: 0 } as never);
      } catch {
        continue;
      }
      faelle.push({
        seed,
        fall: `${k.staaten[s]?.id}/${n}`,
        art: o ? "ort" : "stueck",
        gezeigt: (o ?? f)?.aussicht.mitte as number,
        gemeldet: o ? o.brigaden > 0 : !!f?.gemeldet,
        grund: o?.gruende.join(", ") ?? "",
        tag: -1,
        ziel,
        staat: s,
        ab: z.stunde,
      });
    }
  }
  for (let t = 0; t < TAGE * 24; t++) {
    sim.tick(z);
    for (const x of faelle) if (x.tag < 0 && z.besitz[x.ziel] === x.staat) x.tag = Math.ceil((z.stunde - x.ab) / 24);
  }
  if (datei && faelle.length)
    appendFileSync(
      datei,
      `${faelle.map(({ ziel: _z, staat: _s, ab: _a, ...x }) => JSON.stringify({ ...x, gelungen: x.tag >= 0 })).join("\n")}\n`,
    );
  console.log(`Startwert ${seed}: ${faelle.length} Angriffe, ${faelle.filter((x) => x.tag >= 0).length} gelungen`);
}
