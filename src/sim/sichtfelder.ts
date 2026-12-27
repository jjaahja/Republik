/** Aufbau der Brigadenzeilen in der Ansicht. Eigene Datei, damit der Browser dafür nicht die ganze Simulation lädt. */

/**
 * Eigene Brigade als Zeile, Anteile in Prozent:
 * Ort, nächste Zelle, letztes Ziel (je -1), Armee, Vorlage, Soldaten, Ausrüstung, Fahrzeuge, Panzer, Geschütze, Granaten,
 * Kampffähigkeit, Stellung, Vorrat, Nachschub, Lage (0 normal, 1 Rückzug, 2 auf See), Art, bereit ab, von Hand, im Gefecht,
 * Befehl (1 unterstützt nur, 2 hält um jeden Preis, 5 löst am Ziel ab), Vorstoß in die nächste feindliche Zelle in Prozent, Erfahrung,
 * Stunde, bis zu der sie vor dem Angriff wartet, wartet dabei auf andere (0, 1)
 */
export type Truppe = number[];
export const T = {
  ort: 0,
  naechste: 1,
  ziel: 2,
  armee: 3,
  vorlage: 4,
  menschen: 5,
  ausruestung: 6,
  fahrzeuge: 7,
  panzer: 8,
  geschuetze: 9,
  granaten: 10,
  orga: 11,
  grab: 12,
  vorrat: 13,
  versorgt: 14,
  lage: 15,
  art: 16,
  bereit: 17,
  hand: 18,
  kampf: 19,
  befehl: 20,
  vorstoss: 21,
  erf: 22,
  warte: 23,
  takt: 24,
} as const;

/**
 * Laufendes Gefecht aus unserer Sicht. Alles über den Gegner ist geschätzt und gerundet, was wir nicht wissen können, ist -1:
 * Zelle, aus der angegriffen wird, wir greifen an (1) oder verteidigen (0), Gegner, Aussicht in Prozent, Richtung (-1, 0, 1),
 * Beginn, unsere Brigaden und davon im Einsatz, ihre Brigaden, Verluste beider Seiten, Wirkung im Verhältnis in Prozent,
 * Deckung des Verteidigers, Vorbereitung, Anteil über einen Fluss, Aufklärung beider Seiten, unser Vorrat, Richtungen des Angriffs,
 * Angriffsweise und was sie bringt in Prozent, Dichte der Stellung, Teil der Verteidiger, der ausweicht, Frontdrohnen des
 * Verteidigers (0, 1), verlorene und alle Abschnitte einer Großstadt
 */
export type Kampf = number[];
export const G = {
  von: 0,
  angriff: 1,
  gegner: 2,
  stand: 3,
  trend: 4,
  seit: 5,
  wir: 6,
  wirVorn: 7,
  sie: 8,
  verlustWir: 9,
  verlustSie: 10,
  wirkung: 11,
  deckung: 12,
  plan: 13,
  fluss: 14,
  aufWir: 15,
  aufSie: 16,
  vorrat: 17,
  richtungen: 18,
  weise: 19,
  nutzen: 20,
  dichte: 21,
  ausweicht: 22,
  drohnen: 23,
  stadtWeg: 24,
  stadtAlle: 25,
} as const;
