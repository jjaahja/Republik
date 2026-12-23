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
  const reich = s.bev ? (s.bip * 1e6) / s.bev : 0;
  aus[s.id] = {
    brigaden,
    guete: e?.[3] ?? Math.round(Math.min(65, 30 + reich / 1200)),
    etat: Math.round((s.bip * etat) / 100),
    granaten: (e?.[4]?.granaten ?? Math.round((brigaden[0] * 5 + brigaden[1] * 9 + brigaden[2] * 11) * 1.2)) * 1000,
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
