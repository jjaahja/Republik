/** Politische Festlegungen für den Start am 1. Januar 2026. Begründungen: docs/DATEN.md */
import type { Punkt } from "./gemeinsam.ts";

/** Gebiete, die in den Rohdaten keinem Staat eindeutig zugeordnet sind */
export const ZUGEHOERIG: Record<string, string> = {
  HKG: "CHN",
  MAC: "CHN",
  USG: "CUB",
  CNM: "CYP",
  ESB: "CYP",
  WSB: "CYP",
  KAS: "IND",
  KAB: "KAZ",
  SPI: "ARG",
  BRT: "EGY",
  BRI: "BRA",
  GIB: "GBR",
  FLK: "GBR",
  IOT: "GBR",
  ATF: "FRA",
  PGA: "USA",
  // Zwergstaaten: kleiner als ein Fünfzigstel einer Zelle, sie würden sonst Rom, Nizza oder Bologna besetzen
  VAT: "ITA",
  SMR: "ITA",
  MCO: "FRA",
  LIE: "CHE",
};
export const STAAT_NAME: Record<string, string> = {
  CHN: "China",
  TWN: "Taiwan",
  USA: "Vereinigte Staaten",
  PSX: "Palästinensische Gebiete",
  SAH: "Westsahara",
  CYN: "Nordzypern",
  CYP: "Zypern",
};
/** Regionsnamen, die in den Rohdaten nur englisch oder in der Landessprache stehen */
export const REGION_NAME: Record<string, string> = {
  "GBR/South East": "Südostengland",
  "GBR/East": "Ostengland",
  "GBR/North West": "Nordwestengland",
  "GBR/North East": "Nordostengland",
  "GBR/South West": "Südwestengland",
  "GBR/East Midlands": "Östliche Midlands",
  "GBR/West Midlands": "Westliche Midlands",
  "GBR/Yorkshire and the Humber": "Yorkshire",
  "GBR/Greater London": "London",
  "GBR/Northern Ireland": "Nordirland",
  "GBR/East Wales": "Ostwales",
  "GBR/West Wales and the Valleys": "Westwales",
  "GBR/Eastern": "Ostschottland",
  "GBR/North Eastern": "Nordostschottland",
  "GBR/South Western": "Südwestschottland",
  "GBR/Highlands and Islands": "Schottische Highlands",
  "ITA/Lombardia": "Lombardei",
  "ITA/Piemonte": "Piemont",
  "ITA/Veneto": "Venetien",
  "ITA/Campania": "Kampanien",
  "ITA/Lazio": "Latium",
  "ITA/Sicily": "Sizilien",
  "ITA/Apulia": "Apulien",
  "ITA/Toscana": "Toskana",
  "ITA/Marche": "Marken",
  "ITA/Calabria": "Kalabrien",
  "ITA/Sardegna": "Sardinien",
  "ITA/Abruzzo": "Abruzzen",
  "ITA/Liguria": "Ligurien",
  "ITA/Umbria": "Umbrien",
  "ITA/Trentino-Alto Adige": "Trentino-Südtirol",
  "ITA/Friuli-Venezia Giulia": "Friaul-Julisch Venetien",
  "UGA/Western": "Westuganda",
  "UGA/Central": "Zentraluganda",
  "UGA/Eastern": "Ostuganda",
  "UGA/Northern": "Norduganda",
  "RUS/Jüdische": "Jüdisches Autonomes Gebiet",
  "PHL/National Capital Region": "Manila",
  "PHL/Autonomous Region in Muslim Mindanao (ARMM)": "Muslimisches Mindanao",
  "PHL/Cordillera Administrative Region (CAR)": "Kordilleren",
};
/** Wo die Weltbank nichts liefert: Wirtschaftsleistung in Millionen US-Dollar, gerundete eigene Schätzung */
export const BIP: Record<string, { jahr: number; wert: number }> = {
  TWN: { jahr: 2025, wert: 880_000 },
  PRK: { jahr: 2024, wert: 30_000 },
  SOL: { jahr: 2023, wert: 4_000 },
};
/**
 * Umriss des russisch kontrollierten Gebiets der Ukraine, Länge vor Breite. Von Hand geschätzt:
 * Auf der Karte ist eine Zelle rund 45 km breit, genauer braucht es nicht zu sein.
 */
export const FRONT_UKRAINE: Punkt[] = [
  [37.85, 50.0],
  [37.75, 49.6],
  [37.95, 49.1],
  [38.05, 48.8],
  [37.75, 48.45],
  [37.1, 48.25],
  [36.75, 47.9],
  [36.2, 47.6],
  [35.3, 47.5],
  [34.6, 47.45],
  [33.9, 47.0],
  [33.3, 46.75],
  [32.6, 46.6],
  [31.4, 46.5],
  [31.4, 44.0],
  [37.0, 44.0],
  [41.0, 47.0],
  [41.0, 50.0],
];
