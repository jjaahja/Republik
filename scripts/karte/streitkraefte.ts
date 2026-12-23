/**
 * Baut src/shared/streitkraefte.json: Heer, Luftwaffe und Flotte je Staat zum 1. Januar 2026.
 *
 * Soldaten und Militärausgaben: Weltbank, letzter verfügbarer Wert. Alles andere ist eigene Schätzung aus allgemein
 * bekannten Größenordnungen, nicht aus einer Militärdatenbank abgeschrieben. Die Unsicherheit steht dabei.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { KEIN_NACHBAR, KEINE_SEE } from "../../src/shared/karte.ts";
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

/**
 * Flotte: Flugzeugträger, große Kampfschiffe (Kreuzer, Zerstörer, Fregatten), Korvetten und bewaffnete Boote, U-Boote ohne Atomwaffen,
 * Landungsschiffe, Seedrohnen, Seezielraketen für Schiffe, Küste und Flugzeuge. Zuletzt der Anteil von Rüstung und Versorgung, der an
 * Einfuhr über See hängt, in Prozent. Eigene Schätzung wie oben. Raketen und Einfuhranteil sind die unsichersten Werte des Spiels.
 */
type See = [number, number, number, number, number, number, number, number];
const SEE: Record<string, See> = {
  USA: [11, 105, 25, 53, 32, 150, 5000, 12],
  CHN: [3, 105, 130, 56, 60, 200, 5500, 25],
  RUS: [0, 32, 85, 48, 20, 150, 1400, 12],
  UKR: [0, 0, 8, 0, 0, 200, 150, 35],
  IND: [2, 27, 45, 17, 8, 20, 600, 25],
  PAK: [0, 11, 14, 8, 0, 20, 250, 35],
  PRK: [0, 3, 180, 60, 60, 30, 400, 10],
  KOR: [0, 26, 60, 21, 8, 30, 1200, 50],
  JPN: [2, 48, 10, 23, 4, 10, 1000, 55],
  TWN: [0, 26, 42, 4, 9, 50, 1100, 60],
  VNM: [0, 4, 30, 6, 6, 0, 250, 35],
  THA: [0, 7, 20, 0, 3, 0, 80, 30],
  MMR: [0, 5, 25, 2, 4, 0, 60, 20],
  IDN: [0, 9, 60, 4, 22, 0, 150, 30],
  PHL: [0, 4, 25, 0, 6, 10, 80, 45],
  MYS: [0, 6, 22, 2, 1, 0, 70, 35],
  SGP: [0, 6, 14, 4, 4, 20, 150, 60],
  AUS: [0, 10, 12, 6, 3, 20, 250, 30],
  NZL: [0, 2, 6, 0, 1, 0, 10, 40],
  BGD: [0, 5, 25, 2, 6, 0, 80, 35],
  LKA: [0, 0, 30, 0, 1, 0, 10, 50],
  KHM: [0, 0, 8, 0, 0, 0, 0, 25],
  IRN: [0, 4, 120, 22, 12, 300, 1200, 30],
  IRQ: [0, 0, 18, 0, 0, 0, 0, 40],
  ISR: [0, 0, 22, 5, 2, 30, 250, 45],
  SAU: [0, 8, 28, 0, 0, 10, 250, 40],
  ARE: [0, 1, 26, 0, 3, 20, 120, 45],
  OMN: [0, 3, 14, 0, 2, 0, 60, 40],
  KWT: [0, 0, 16, 0, 0, 0, 40, 55],
  QAT: [0, 4, 14, 0, 1, 0, 100, 55],
  BHR: [0, 2, 12, 0, 0, 0, 40, 55],
  JOR: [0, 0, 6, 0, 0, 0, 0, 30],
  LBN: [0, 0, 8, 0, 0, 0, 0, 50],
  SYR: [0, 0, 6, 0, 0, 0, 10, 30],
  EGY: [0, 13, 45, 8, 5, 10, 300, 35],
  YEM: [0, 0, 10, 0, 0, 120, 200, 55],
  TUR: [0, 17, 32, 13, 5, 150, 500, 30],
  GBR: [2, 14, 18, 6, 3, 20, 250, 35],
  FRA: [1, 16, 16, 5, 3, 20, 350, 20],
  DEU: [0, 11, 5, 6, 0, 10, 150, 20],
  ITA: [2, 17, 12, 8, 3, 10, 250, 25],
  ESP: [1, 11, 12, 2, 2, 0, 150, 25],
  POL: [0, 2, 5, 1, 5, 10, 120, 15],
  ROU: [0, 3, 7, 0, 0, 20, 60, 15],
  GRC: [0, 13, 28, 10, 5, 10, 250, 40],
  BGR: [0, 3, 6, 0, 0, 0, 30, 20],
  SWE: [0, 0, 9, 4, 0, 20, 150, 25],
  FIN: [0, 0, 12, 0, 0, 10, 150, 35],
  NOR: [0, 4, 8, 6, 0, 20, 150, 25],
  DNK: [0, 5, 6, 0, 0, 10, 80, 25],
  NLD: [0, 6, 4, 3, 2, 10, 100, 25],
  BEL: [0, 2, 2, 0, 0, 0, 20, 25],
  PRT: [0, 5, 8, 2, 0, 5, 30, 25],
  IRL: [0, 0, 6, 0, 0, 0, 0, 45],
  EST: [0, 0, 2, 0, 0, 10, 25, 25],
  LVA: [0, 0, 5, 0, 0, 5, 10, 20],
  LTU: [0, 0, 4, 0, 0, 5, 10, 20],
  HRV: [0, 0, 5, 0, 0, 0, 40, 25],
  GEO: [0, 0, 6, 0, 0, 0, 0, 25],
  AZE: [0, 1, 14, 2, 4, 10, 40, 5],
  KAZ: [0, 0, 12, 0, 0, 0, 10, 3],
  TKM: [0, 0, 8, 0, 0, 0, 20, 5],
  DZA: [0, 8, 22, 6, 3, 0, 200, 40],
  MAR: [0, 6, 18, 0, 1, 0, 60, 35],
  TUN: [0, 0, 14, 0, 0, 0, 20, 35],
  LBY: [0, 1, 8, 0, 1, 10, 10, 45],
  ERI: [0, 0, 8, 0, 1, 0, 5, 40],
  SDN: [0, 0, 6, 0, 0, 0, 0, 35],
  KEN: [0, 0, 6, 0, 0, 0, 0, 30],
  NGA: [0, 1, 25, 0, 2, 0, 10, 30],
  ZAF: [0, 4, 4, 3, 0, 0, 30, 25],
  AGO: [0, 0, 14, 0, 1, 0, 0, 30],
  COD: [0, 0, 4, 0, 0, 0, 0, 20],
  CAN: [0, 12, 12, 4, 0, 10, 120, 10],
  MEX: [0, 1, 40, 0, 4, 0, 10, 15],
  BRA: [0, 7, 20, 4, 3, 0, 80, 18],
  ARG: [0, 6, 14, 2, 0, 0, 60, 20],
  CHL: [0, 8, 14, 4, 4, 0, 100, 35],
  COL: [0, 4, 14, 4, 3, 0, 50, 25],
  VEN: [0, 2, 12, 1, 4, 5, 60, 40],
  PER: [0, 7, 10, 6, 5, 0, 80, 30],
  ECU: [0, 2, 9, 2, 1, 0, 30, 30],
  URY: [0, 1, 4, 0, 0, 0, 0, 30],
  CUB: [0, 0, 8, 1, 0, 0, 20, 55],
  // Inseln und Stadtstaaten leben fast ganz von der See
  ISL: [0, 0, 3, 0, 0, 0, 0, 60],
  MLT: [0, 0, 4, 0, 0, 0, 0, 70],
  CYP: [0, 0, 6, 0, 0, 0, 40, 60],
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
const karte = leseKarte();
const amMeer = new Set<number>();
const landgrenze = new Set<number>();
for (let i = 0; i < karte.n; i++) {
  const s = karte.kontrolle[i] as number;
  if (karte.seezone[i] !== KEINE_SEE && (karte.anlagen[i] as number) & 1) amMeer.add(s);
  for (let k = 0; k < 6; k++) {
    const m = karte.nachbarn[i * 6 + k] as number;
    if (m !== KEIN_NACHBAR && karte.kontrolle[m] !== s) landgrenze.add(s);
  }
}
for (const [nr, s] of karte.staaten.entries()) {
  const soldaten = letzter(s.id, soldatenSpalte);
  const anteil = letzter(s.id, etatSpalte);
  const e = SCHAETZUNG[s.id];
  const n = soldaten?.[1] ?? Math.round(s.bev * 0.002);
  // Ohne eigene Schätzung: gut die Hälfte dient im Heer, 9.000 Soldaten tragen eine Brigade
  const brigaden: [number, number, number] = e ? [e[0], e[1], e[2]] : [Math.max(1, Math.round((n * 0.55) / 9000)), 0, 0];
  const etat = e?.[4]?.etat ?? anteil?.[1] ?? 1.5;
  // Ohne eigene Zeile: etwas Flugabwehr bei der Truppe, sonst nichts
  const f: Luft = LUFT[s.id] ?? [0, 0, brigaden[0] + brigaden[1] + brigaden[2], 0, 0, 0, 0, 0, 0];
  // Ohne eigene Zeile: ein paar Boote je nach Größe. Inseln hängen stärker an der See als Staaten mit Landgrenze.
  const see: See = !amMeer.has(nr)
    ? [0, 0, 0, 0, 0, 0, 0, 0]
    : (SEE[s.id] ?? [0, 0, Math.min(12, 1 + Math.round(n / 4000)), 0, 0, 0, 0, landgrenze.has(nr) ? 30 : 60]);
  const reich = s.bev ? (s.bip * 1e6) / s.bev : 0;
  aus[s.id] = {
    brigaden,
    guete: e?.[3] ?? Math.round(Math.min(65, 30 + reich / 1200)),
    etat: Math.round((s.bip * etat) / 100),
    granaten: (e?.[4]?.granaten ?? Math.round((brigaden[0] * 5 + brigaden[1] * 9 + brigaden[2] * 11) * 1.2)) * 1000,
    luft: [...f.slice(0, 8), (f[8] as number) * 1000] as Streitkraft["luft"],
    see: see.slice(0, 7) as Streitkraft["see"],
    einfuhr: see[7],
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
