/**
 * Baut src/shared/streitkraefte.json: Landstreitkräfte je Staat zum 1. Januar 2026.
 *
 * Soldaten und Militärausgaben: Weltbank, letzter verfügbarer Wert. Alles andere ist eigene Schätzung aus allgemein
 * bekannten Größenordnungen, nicht aus einer Militärdatenbank abgeschrieben. Die Unsicherheit steht dabei.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { Streitkraft } from "../../src/shared/streitkraefte.ts";
import { DATEN } from "./gemeinsam.ts";
import { leseKarte } from "./lesen.ts";

/** Brigaden leicht, mechanisiert, gepanzert, dann Güte 0 bis 100. Bei Bedarf Granaten in Tausend und Etat in Prozent der Wirtschaftsleistung. */
type Zeile = [number, number, number, number, { granaten?: number; etat?: number; unsicher?: number }?];
const SCHAETZUNG: Record<string, Zeile> = {
  USA: [33, 9, 16, 95, { granaten: 2500, etat: 3.3, unsicher: 10 }],
  CHN: [36, 34, 26, 72, { granaten: 8000, unsicher: 25 }],
  RUS: [60, 75, 22, 60, { granaten: 3500, etat: 7.1, unsicher: 25 }],
  UKR: [62, 45, 6, 64, { granaten: 900, etat: 38, unsicher: 25 }],
  IND: [110, 22, 28, 58, { granaten: 3000 }],
  PAK: [70, 12, 20, 55, { granaten: 1200 }],
  PRK: [110, 15, 15, 35, { granaten: 9000, etat: 22, unsicher: 50 }],
  KOR: [45, 18, 14, 80, { granaten: 4000 }],
  JPN: [16, 9, 3, 80, { etat: 1.6 }],
  TWN: [18, 6, 4, 66, { etat: 2.4 }],
  VNM: [45, 6, 5, 50],
  THA: [20, 6, 3, 50],
  MMR: [70, 3, 2, 30],
  IDN: [32, 4, 2, 48],
  PHL: [28, 1, 0, 42],
  MYS: [10, 3, 1, 52],
  SGP: [3, 4, 1, 82],
  AUS: [3, 3, 1, 85],
  NZL: [1, 0, 0, 78],
  BGD: [24, 2, 2, 40],
  LKA: [35, 1, 0, 42],
  NPL: [14, 0, 0, 35],
  KHM: [12, 1, 1, 30],
  LAO: [5, 0, 0, 28],
  MNG: [1, 1, 0, 40],
  IRN: [55, 12, 10, 48, { granaten: 1200 }],
  IRQ: [45, 5, 4, 42],
  ISR: [18, 6, 14, 90, { granaten: 600, etat: 8.8 }],
  SAU: [14, 9, 4, 55],
  ARE: [4, 5, 2, 65],
  JOR: [7, 3, 3, 60],
  SYR: [14, 2, 1, 25, { unsicher: 60 }],
  LBN: [11, 0, 0, 38],
  EGY: [28, 24, 14, 52, { granaten: 1200 }],
  YEM: [20, 1, 0, 28, { unsicher: 60 }],
  OMN: [3, 1, 1, 55],
  KWT: [2, 2, 3, 50],
  QAT: [2, 2, 1, 58],
  BHR: [1, 1, 0, 52],
  TUR: [26, 16, 10, 74, { granaten: 1200 }],
  GBR: [5, 2, 2, 86, { granaten: 100, unsicher: 10 }],
  FRA: [4, 3, 2, 87, { granaten: 100, unsicher: 10 }],
  DEU: [2, 4, 3, 78, { granaten: 120, etat: 2.4, unsicher: 10 }],
  ITA: [6, 4, 1, 76],
  ESP: [5, 3, 2, 75],
  POL: [4, 8, 6, 74, { granaten: 300, etat: 4.5 }],
  ROU: [5, 4, 1, 62, { etat: 2.3 }],
  GRC: [12, 6, 6, 66, { granaten: 500 }],
  BGR: [1, 2, 0, 55],
  HUN: [1, 2, 1, 58, { etat: 2.1 }],
  CZE: [1, 1, 0, 68, { etat: 2 }],
  SVK: [0, 2, 0, 62, { etat: 2 }],
  AUT: [2, 2, 0, 66],
  CHE: [3, 1, 1, 70],
  SWE: [1, 3, 1, 80, { etat: 2.5 }],
  FIN: [12, 3, 1, 80, { granaten: 500, etat: 2.5 }],
  NOR: [1, 1, 0, 80, { etat: 2.5 }],
  DNK: [1, 1, 0, 76, { etat: 3 }],
  NLD: [1, 2, 0, 80, { etat: 2.4 }],
  BEL: [0, 1, 0, 74],
  PRT: [2, 1, 0, 66],
  IRL: [2, 0, 0, 55],
  EST: [1, 1, 0, 72, { etat: 3.4 }],
  LVA: [3, 0, 0, 66, { etat: 3.4 }],
  LTU: [2, 1, 0, 70, { etat: 3.5 }],
  SRB: [2, 3, 1, 58],
  HRV: [1, 2, 0, 62],
  BLR: [2, 4, 1, 50],
  GEO: [4, 1, 0, 46],
  ARM: [8, 1, 1, 48],
  AZE: [16, 5, 2, 64],
  KAZ: [8, 4, 2, 50],
  UZB: [9, 2, 1, 46],
  TKM: [6, 2, 2, 38],
  DZA: [16, 9, 6, 54],
  MAR: [20, 6, 4, 56],
  TUN: [3, 2, 0, 48],
  LBY: [14, 2, 1, 25, { unsicher: 60 }],
  ETH: [55, 6, 3, 38, { unsicher: 50 }],
  ERI: [40, 2, 2, 30, { etat: 10, unsicher: 60 }],
  SDN: [34, 2, 2, 30, { unsicher: 60 }],
  SSD: [20, 0, 0, 20, { unsicher: 60 }],
  SOM: [8, 0, 0, 25, { unsicher: 60 }],
  KEN: [6, 1, 0, 50],
  NGA: [24, 2, 1, 42],
  ZAF: [5, 2, 1, 55],
  AGO: [18, 2, 2, 40],
  COD: [35, 1, 0, 24],
  RWA: [6, 1, 0, 52],
  UGA: [10, 1, 1, 42],
  TCD: [9, 1, 0, 42],
  CAN: [1, 3, 0, 84],
  MEX: [30, 1, 0, 46],
  BRA: [22, 5, 2, 54],
  ARG: [7, 3, 1, 48],
  CHL: [6, 3, 2, 62],
  COL: [30, 1, 0, 54],
  VEN: [16, 2, 1, 32],
  PER: [12, 2, 1, 44],
  CUB: [9, 2, 2, 34, { etat: 3 }],
  // Unterhalten kein eigenes Heer
  CRI: [0, 0, 0, 30, { etat: 0 }],
  ISL: [0, 0, 0, 30, { etat: 0 }],
  PAN: [0, 0, 0, 30, { etat: 0 }],
};

/**
 * Luftwaffe, Luftabwehr und Fernwaffen: Kampfflugzeuge, Kampfhubschrauber, Flugabwehr nah (Fahrzeuge und Trupps mit eigenem Gerät),
 * mittel und weit (Batterien), Angriffsdrohnen, Marschflugkörper, ballistische Raketen, Frontdrohnen in Tausend.
 * Wieder eigene Schätzung aus allgemein bekannten Größenordnungen. Bei Fernwaffen und Drohnen können die Zahlen leicht um die Hälfte danebenliegen.
 */
type Luft = [number, number, number, number, number, number, number, number, number];
const LUFT: Record<string, Luft> = {
  USA: [2500, 850, 180, 20, 66, 1500, 7000, 700, 60],
  CHN: [2000, 280, 450, 130, 180, 3000, 3000, 2600, 200],
  RUS: [1000, 380, 700, 130, 210, 4000, 900, 380, 500],
  UKR: [110, 45, 480, 45, 24, 3000, 80, 30, 450],
  IND: [550, 65, 260, 70, 40, 400, 600, 350, 40],
  PAK: [400, 50, 130, 25, 14, 300, 300, 200, 20],
  PRK: [380, 20, 400, 40, 25, 500, 200, 900, 8],
  KOR: [400, 110, 220, 35, 22, 400, 900, 1300, 15],
  JPN: [320, 45, 120, 28, 28, 60, 400, 0, 4],
  TWN: [300, 90, 100, 18, 20, 400, 600, 60, 10],
  VNM: [70, 20, 150, 25, 14, 60, 60, 40, 6],
  THA: [110, 10, 50, 6, 0, 50, 0, 0, 4],
  MMR: [80, 25, 40, 10, 0, 150, 0, 20, 10],
  IDN: [90, 25, 40, 6, 0, 40, 20, 0, 3],
  PHL: [25, 20, 15, 3, 0, 20, 30, 0, 2],
  MYS: [35, 6, 25, 2, 0, 10, 0, 0, 1],
  SGP: [100, 17, 30, 8, 4, 30, 60, 0, 2],
  AUS: [140, 25, 20, 3, 0, 60, 300, 20, 3],
  BGD: [45, 8, 30, 3, 0, 30, 0, 10, 2],
  LKA: [12, 10, 10, 0, 0, 10, 0, 0, 1],
  MNG: [0, 6, 10, 2, 0, 0, 0, 0, 0],
  IRN: [180, 60, 220, 45, 24, 4000, 500, 1100, 30],
  IRQ: [60, 40, 60, 8, 0, 80, 0, 0, 5],
  ISR: [310, 48, 60, 14, 16, 1200, 400, 120, 20],
  SAU: [320, 75, 120, 20, 26, 200, 250, 60, 5],
  ARE: [140, 30, 60, 10, 12, 200, 200, 30, 5],
  JOR: [45, 35, 60, 6, 3, 40, 0, 0, 3],
  SYR: [20, 10, 30, 2, 0, 50, 0, 10, 8],
  EGY: [330, 80, 220, 60, 24, 150, 150, 60, 8],
  YEM: [5, 5, 20, 2, 0, 300, 60, 60, 5],
  OMN: [35, 12, 20, 3, 0, 20, 30, 0, 1],
  KWT: [50, 24, 20, 3, 7, 20, 30, 0, 1],
  QAT: [90, 24, 25, 6, 10, 40, 60, 10, 1],
  BHR: [20, 25, 10, 2, 2, 10, 0, 10, 1],
  TUR: [270, 100, 230, 28, 6, 900, 300, 150, 60],
  GBR: [140, 45, 45, 7, 0, 60, 500, 0, 8],
  FRA: [225, 65, 50, 14, 8, 60, 450, 0, 6],
  DEU: [210, 50, 40, 3, 9, 40, 450, 0, 8],
  ITA: [190, 45, 45, 14, 5, 40, 200, 0, 4],
  ESP: [165, 18, 40, 12, 3, 30, 40, 0, 3],
  POL: [95, 35, 90, 12, 8, 300, 150, 60, 30],
  ROU: [40, 0, 50, 6, 4, 60, 0, 30, 6],
  GRC: [220, 28, 80, 16, 10, 40, 90, 30, 5],
  BGR: [15, 6, 30, 4, 2, 10, 0, 0, 2],
  HUN: [14, 0, 20, 6, 0, 20, 0, 0, 2],
  CZE: [14, 10, 15, 4, 0, 40, 0, 0, 8],
  SVK: [12, 0, 15, 3, 0, 20, 0, 0, 3],
  AUT: [15, 0, 20, 0, 0, 0, 0, 0, 1],
  CHE: [30, 0, 40, 4, 0, 0, 0, 0, 1],
  SWE: [95, 0, 40, 8, 4, 40, 80, 0, 6],
  FIN: [62, 0, 60, 8, 0, 40, 120, 0, 10],
  NOR: [50, 0, 15, 7, 0, 20, 60, 0, 4],
  DNK: [40, 0, 10, 3, 0, 40, 0, 0, 6],
  NLD: [45, 28, 18, 5, 4, 60, 60, 0, 6],
  BEL: [45, 0, 12, 1, 0, 10, 0, 0, 2],
  PRT: [27, 0, 8, 1, 0, 10, 0, 0, 1],
  EST: [0, 0, 20, 1, 0, 40, 0, 6, 6],
  LVA: [0, 0, 18, 1, 0, 40, 0, 0, 6],
  LTU: [0, 0, 20, 3, 0, 40, 0, 0, 6],
  SRB: [28, 20, 45, 10, 4, 60, 0, 20, 5],
  HRV: [12, 0, 20, 2, 0, 20, 0, 0, 3],
  BLR: [45, 24, 70, 14, 16, 100, 0, 40, 10],
  GEO: [3, 5, 20, 3, 0, 20, 0, 0, 3],
  ARM: [15, 12, 60, 10, 6, 60, 0, 15, 10],
  AZE: [45, 28, 90, 14, 6, 700, 60, 60, 25],
  KAZ: [70, 25, 50, 10, 16, 20, 0, 30, 2],
  UZB: [35, 25, 30, 6, 2, 20, 0, 5, 2],
  TKM: [35, 12, 25, 6, 2, 40, 0, 10, 1],
  DZA: [190, 75, 130, 24, 14, 60, 60, 60, 4],
  MAR: [85, 24, 60, 10, 4, 150, 40, 0, 4],
  TUN: [12, 6, 15, 0, 0, 10, 0, 0, 1],
  LBY: [15, 8, 40, 4, 0, 100, 0, 10, 4],
  ETH: [30, 15, 40, 8, 0, 120, 0, 5, 5],
  ERI: [12, 6, 30, 3, 0, 10, 0, 0, 1],
  SDN: [40, 25, 40, 3, 0, 250, 0, 0, 8],
  SSD: [0, 8, 8, 0, 0, 0, 0, 0, 0],
  KEN: [15, 20, 12, 0, 0, 10, 0, 0, 1],
  NGA: [40, 35, 20, 0, 0, 40, 0, 0, 2],
  ZAF: [15, 11, 25, 1, 0, 10, 20, 0, 1],
  AGO: [60, 30, 45, 8, 0, 10, 0, 0, 0],
  COD: [4, 6, 10, 0, 0, 30, 0, 0, 1],
  RWA: [0, 6, 10, 2, 0, 30, 0, 0, 3],
  UGA: [20, 10, 15, 2, 0, 10, 0, 0, 1],
  TCD: [8, 8, 8, 0, 0, 5, 0, 0, 0],
  CAN: [75, 0, 8, 0, 0, 20, 0, 0, 3],
  MEX: [5, 10, 8, 0, 0, 5, 0, 0, 1],
  BRA: [80, 12, 35, 0, 0, 20, 40, 0, 2],
  ARG: [30, 4, 12, 0, 0, 5, 0, 0, 1],
  CHL: [75, 10, 30, 4, 0, 10, 40, 0, 1],
  COL: [18, 20, 8, 1, 0, 20, 0, 0, 4],
  VEN: [35, 10, 60, 14, 3, 40, 20, 0, 1],
  PER: [50, 20, 25, 1, 0, 5, 0, 0, 1],
  CUB: [20, 8, 60, 8, 2, 0, 0, 0, 1],
  NZL: [0, 0, 3, 0, 0, 0, 0, 0, 0],
};

/** Weltbank-CSV mit Anführungszeichen und Zeilenumbrüchen in der Kopfzeile */
function csv(t: string): string[][] {
  const r: string[][] = [[]];
  let feld = "";
  let innen = false;
  for (const z of t.replaceAll("\r", "")) {
    if (z === '"') innen = !innen;
    else if (!innen && (z === "," || z === "\n")) {
      r.at(-1)?.push(feld);
      feld = "";
      if (z === "\n") r.push([]);
    } else feld += z;
  }
  return r.filter((x) => x.length > 5);
}
const tabelle = csv(readFileSync(`${DATEN}weltbank-staat.csv`, "utf8"));
const kopf = tabelle[0] as string[];
const spalte = (anfang: string) => kopf.findIndex((x) => x.startsWith(anfang));
const letzter = (id: string, s: number) =>
  tabelle
    .filter((x) => x[1] === id && x[s])
    .map((x) => [Number(x[2]), Number(x[s])] as const)
    .sort((a, b) => b[0] - a[0])[0];
const SOLDATEN = spalte("average_value_Armed forces personnel\n");
const soldatenSpalte = SOLDATEN >= 0 ? SOLDATEN : spalte("average_value_Armed forces personnel, total");
const etatSpalte = spalte("average_value_Military expenditure (% of GDP)");
if (soldatenSpalte < 0 || etatSpalte < 0) throw new Error("Spalten der Weltbank nicht gefunden");

const aus: Record<string, Streitkraft> = {};
for (const s of leseKarte().staaten) {
  const soldaten = letzter(s.id, soldatenSpalte);
  const anteil = letzter(s.id, etatSpalte);
  const e = SCHAETZUNG[s.id];
  const n = soldaten?.[1] ?? Math.round(s.bev * 0.002);
  // Ohne eigene Schätzung: gut die Hälfte dient im Heer, 9.000 Soldaten tragen eine Brigade
  const brigaden: [number, number, number] = e ? [e[0], e[1], e[2]] : [Math.max(1, Math.round((n * 0.55) / 9000)), 0, 0];
  const etat = e?.[4]?.etat ?? anteil?.[1] ?? 1.5;
  // Ohne eigene Zeile: etwas Flugabwehr bei der Truppe, sonst nichts
  const f: Luft = LUFT[s.id] ?? [0, 0, brigaden[0] + brigaden[1] + brigaden[2], 0, 0, 0, 0, 0, 0];
  const reich = s.bev ? (s.bip * 1e6) / s.bev : 0;
  aus[s.id] = {
    brigaden,
    guete: e?.[3] ?? Math.round(Math.min(65, 30 + reich / 1200)),
    etat: Math.round((s.bip * etat) / 100),
    granaten: (e?.[4]?.granaten ?? Math.round((brigaden[0] * 5 + brigaden[1] * 9 + brigaden[2] * 11) * 1.2)) * 1000,
    luft: [...f.slice(0, 8), (f[8] as number) * 1000] as Streitkraft["luft"],
    soldaten: n,
    stand: soldaten?.[0] ?? null,
    unsicher: e?.[4]?.unsicher ?? (e ? 30 : 60),
  };
}
writeFileSync(
  new URL("../../src/shared/streitkraefte.json", import.meta.url),
  `{\n${Object.entries(aus)
    .map(([k, w]) => `  ${JSON.stringify(k)}: ${JSON.stringify(w)}`)
    .join(",\n")}\n}\n`,
);
const l = Object.values(aus);
console.log(`${l.length} Staaten, ${l.reduce((a, x) => a + x.brigaden[0] + x.brigaden[1] + x.brigaden[2], 0)} Brigaden`);
console.log(
  Object.entries(aus)
    .sort((a, b) => b[1].etat - a[1].etat)
    .slice(0, 14)
    .map(([k, x]) => `${k} ${x.brigaden.join("/")} ${Math.round(x.soldaten / 1000)}k (${x.stand}) ${Math.round(x.etat / 1000)} Mrd`)
    .join("\n"),
);
