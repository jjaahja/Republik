/** Erfundene Generäle: Namen und Eigenschaften. Kein Name meint eine lebende oder verstorbene Person. */
export const ANGRIFF = 0;
export const ABWEHR = 1;
export const BERGE = 2;
export const STADTKAMPF = 3;
export const WALD = 4;
export const VERSORGER = 5;
export const PLANER = 6;
export const RUECKZUEGE = 7;
export const FUERSORGE = 8;
/** Name und Wirkung je Eigenschaft, der Reihe nach wie `generaele.wirkung` in der Konfiguration */
export const EIGENSCHAFTEN: readonly { name: string; text: (p: number) => string }[] = [
  { name: "Angreifer", text: (p) => `${p} % mehr Wirkung im Angriff` },
  { name: "Verteidiger", text: (p) => `${p} % mehr Wirkung in der Abwehr` },
  { name: "Bergführer", text: (p) => `${p} % mehr Wirkung in Hügeln und Gebirge` },
  { name: "Häuserkämpfer", text: (p) => `${p} % mehr Wirkung in Großstädten` },
  { name: "Waldläufer", text: (p) => `${p} % mehr Wirkung in Wald und Sumpf` },
  { name: "Versorger", text: (p) => `Vorräte halten ${p} % länger` },
  { name: "Planer", text: (p) => `Angriffe sind ${p} % schneller vorbereitet` },
  { name: "Umsichtig", text: (p) => `${p} % weniger Gerät bleibt beim Rückzug liegen` },
  { name: "Fürsorglich", text: (p) => `Truppen erholen sich ${p} % schneller` },
];

const VORN = [
  "Ar",
  "Bel",
  "Cor",
  "Dor",
  "El",
  "Fen",
  "Gar",
  "Hal",
  "Is",
  "Jor",
  "Kel",
  "Lor",
  "Mar",
  "Nor",
  "Or",
  "Per",
  "Quen",
  "Ras",
  "Sol",
  "Tor",
  "Ul",
  "Var",
  "Wen",
  "Yar",
  "Zel",
];
const MITTE = ["a", "e", "i", "o", "u", "ada", "eni", "imo", "ova", "uri"];
const HINTEN = ["bek", "dran", "fell", "gast", "kar", "lund", "mir", "nath", "quist", "rek", "sen", "tamm", "vik", "zar"];
/** Nachname aus Silben. Aus derselben Nummer wird immer derselbe Name. */
export const generalname = (nr: number): string =>
  `${VORN[nr % VORN.length]}${MITTE[Math.floor(nr / VORN.length) % MITTE.length]}${HINTEN[Math.floor(nr / (VORN.length * MITTE.length)) % HINTEN.length]}`;
export const NAMEN = VORN.length * MITTE.length * HINTEN.length;
