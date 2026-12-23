/**
 * Politische Ausgangslage am 1. Januar 2026, soweit sie für den Landkrieg zählt.
 * Aufgenommen sind nur Verträge mit ausdrücklicher Beistandspflicht. Quellen und Lücken: docs/DATEN.md
 */

/** Blöcke, in denen jeder jedem beisteht */
export const BLOECKE: readonly { name: string; staaten: readonly string[] }[] = [
  {
    name: "Nato",
    staaten:
      "ALB BEL BGR CAN CZE DEU DNK ESP EST FIN FRA GBR GRC HRV HUN ISL ITA LTU LUX LVA MKD MNE NLD NOR POL PRT ROU SVK SVN SWE TUR USA".split(
        " ",
      ),
  },
  // Armenien lässt seine Mitgliedschaft seit 2024 ruhen
  { name: "OVKS", staaten: ["RUS", "BLR", "KAZ", "KGZ", "TJK"] },
];
/** Einzelne Beistandsverträge */
export const VERTRAEGE: readonly (readonly [string, string])[] = [
  ["USA", "JPN"],
  ["USA", "KOR"],
  ["USA", "PHL"],
  ["USA", "AUS"],
  ["AUS", "NZL"],
  ["AUS", "PNG"],
  ["CHN", "PRK"],
  ["RUS", "PRK"],
  ["SAU", "PAK"],
  ["TUR", "AZE"],
];
/** Laufende Kriege zwischen Staaten der Karte: Angreifer, Verteidiger, Beginn */
export const KRIEGE: readonly (readonly [string, string, string])[] = [["RUS", "UKR", "2022-02-24"]];
/** Hier stehen Truppen schon im Frieden an der Grenze: wer, gegen wen, Anteil der Brigaden */
export const GRENZWACHT: readonly (readonly [string, string, number])[] = [
  ["KOR", "PRK", 0.6],
  ["PRK", "KOR", 0.6],
  ["IND", "PAK", 0.4],
  ["PAK", "IND", 0.6],
  ["IND", "CHN", 0.2],
  ["CHN", "IND", 0.1],
  ["ARM", "AZE", 0.6],
  ["AZE", "ARM", 0.4],
  ["MAR", "DZA", 0.4],
  ["DZA", "MAR", 0.4],
  ["ETH", "ERI", 0.4],
  ["ERI", "ETH", 0.6],
  ["FIN", "RUS", 0.4],
  ["POL", "BLR", 0.3],
];
/** Seit 2014 beherrscht: Hier ist der Widerstand geringer als in frisch besetztem Land. Region, Besatzer, Rest des Widerstands (Schätzung) */
export const LANGE_BESETZT: readonly (readonly [string, string, number])[] = [
  ["Autonome Republik Krim", "RUS", 0.25],
  ["Sewastopol", "RUS", 0.25],
  ["Donezk", "RUS", 0.5],
  ["Luhansk", "RUS", 0.5],
];
