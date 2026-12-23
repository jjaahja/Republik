export const BRANCHEN = ["nahrung", "energie", "technik", "luxus"] as const;
export type Branche = (typeof BRANCHEN)[number];
export type JeBranche<T> = Record<Branche, T>;

export const HERKUENFTE = ["erbe", "oekonom"] as const;
export type Herkunft = (typeof HERKUENFTE)[number];

/** Wofür Geld in eine Firma fließt oder sie verlässt. */
export type Grund =
  | "verkauf"
  | "gewerbe"
  | "grosskunden"
  | "staat"
  | "handel"
  | "anteile"
  | "beteiligung"
  | "loehne"
  | "energie"
  | "maschinen"
  | "wartung"
  | "einkauf"
  | "forschung"
  | "werbung"
  | "abfindung"
  | "strafe"
  | "zins"
  | "tilgung"
  | "kredit"
  | "ausschuettung"
  | "einlage"
  | "sonstiges";

export type Strom = Partial<Record<Grund, number>>;

export interface Zaehler {
  eingestellt: number;
  gekuendigt: number;
  entlassen: number;
  produziert: number;
  verkauft: number;
  verdorben: number;
  nichtBedient: number;
}

/** Vergleichsstand, aus dem erklärt wird, warum sich der Absatz geändert hat. */
export interface Referenz {
  zeit: number;
  absatz: number;
  markt: number;
  preis: number;
  qualitaet: number;
  marke: number;
  groesse: number;
  verlass: number;
  konkurrenz: number;
}

export interface Messpunkt {
  zeit: number;
  kasse: number;
  absatz: number;
  preis: number;
  personal: number;
  lager: number;
  gewinn: number;
}

export interface Firma {
  id: string;
  name: string;
  branche: Branche;
  /** Spieler-ID oder null bei KI-Firmen */
  besitzer: string | null;
  gegruendet: number;
  preis: number;
  lohn: number;
  personal: number;
  ziel: number;
  maschinen: number;
  lagerhallen: number;
  lager: number;
  vorrat: JeBranche<number>;
  verfahren: number;
  qualitaet: number;
  marke: number;
  verlass: number;
  stamm: number;
  /** geglättete Nachfrage in Stück pro Monat */
  erwartet: number;
  auto: { preis: boolean; lohn: boolean; stellen: boolean; wartung: boolean };
  /** Anteil des überschüssigen Geldes, der pro Monat ausgeschüttet wird */
  quote: number;
  kredit: { rest: number; tilgung: number; ab: number };
  /** offene Löhne in Monaten */
  rueckstand: number;
  /** Beteiligungen anderer Firmen in Basispunkten, der Rest gehört dem Besitzer */
  anteile: Record<string, number>;
  forschung: { art: "verfahren" | "qualitaet"; start: number; fertig: number } | null;
  stufen: { verfahren: number; qualitaet: number };
  kampagnen: number;
  abschluesse: number;
  strom: Strom;
  stromAlt: Strom | null;
  zaehler: Zaehler;
  zaehlerAlt: Zaehler | null;
  monatSeit: number;
  ref: Referenz | null;
  /** letzte gemessene Raten pro Monat */
  rate: { absatz: number; nachfrage: number; umsatz: number; produktion: number; kosten: number };
  /** Kasse beim letzten Messpunkt, für den Gewinn je Messung */
  verlaufKurz: Messpunkt[];
  verlaufLang: Messpunkt[];
}

export type ZielArt = "vermoegen" | "beschaeftigte" | "marktanteil" | "ruf" | "wohnung";
export interface Lebensziel {
  art: ZielArt;
  wert: number;
  gesetzt: number;
  erreicht: number | null;
}

export interface Stand {
  zeit: number;
  kasse: number;
  privat: number;
  vermoegen: number;
  personal: number;
  rang: number;
  absatz: number;
}

export type Schritt = "laden" | "preis" | "kunden" | "stellen" | "auftrag" | "handel" | "expansion";

export interface Spieler {
  id: string;
  name: string;
  herkunft: Herkunft;
  beigetreten: number;
  beigetretenMonat: number;
  zuletztAktiv: number;
  firma: string | null;
  ruf: number;
  wohnung: number;
  ziele: Lebensziel[];
  schritte: Partial<Record<Schritt, number>>;
  letztesStartkapitalMonat: number | null;
  aktionen: string[];
  stand: Stand | null;
  meldungen: Meldung[];
}

export interface Meldung {
  id: number;
  zeit: number;
  art: string;
  text: string;
}

export interface Paket {
  /** Groschen */
  geld: number;
  gueter: Partial<JeBranche<number>>;
  anteil: { firma: string; bp: number } | null;
}

export interface Angebot {
  id: string;
  von: string;
  an: string | null;
  gibt: Paket;
  will: Paket;
  notiz: string;
  erstellt: number;
  bis: number;
  bezug: string | null;
}

export interface Lieferung {
  id: string;
  firma: string;
  konto: string;
  kunde: string;
  menge: number;
  rest: number;
  preis: number;
  bis: number;
  strafe: number;
}

export interface Anfrage {
  id: string;
  firma: string;
  kunde: string;
  konto: string;
  menge: number;
  /** aktuelles Gebot des Kunden pro Stück */
  gebot: number;
  /** geheim: höchster Preis, den der Kunde zahlt */
  grenze: number;
  /** geheim: verbleibende Verhandlungsrunden */
  geduld: number;
  letztesAngebot: number | null;
  bis: number;
}

export interface Ausschreibung {
  id: string;
  branche: Branche;
  titel: string;
  menge: number;
  hoechstpreis: number;
  gebot: { firma: string; preis: number } | null;
  gebote: number;
  bis: number;
  /** geheim: wann KI-Firmen das nächste Mal nachlegen */
  kiUm: number;
}

export interface Bau {
  id: string;
  firma: string;
  art: "maschine" | "anlage" | "lager";
  anzahl: number;
  start: number;
  fertig: number;
}

export interface Gruppe {
  zahl: number;
  einkommen: number;
  zufluss: number;
}

export interface MarktStand {
  /** nach Marktanteil gewichteter Preis in Groschen */
  preis: number;
  /** Stück pro Monat, Haushalte und Gewerbe */
  nachfrage: number;
  unbedient: number;
  /** davon Bestellungen von Firmen, Stück pro Monat */
  gewerbe: number;
  kleingewerbe: number;
  konzentration: number;
}

export interface LandPunkt {
  zeit: number;
  preise: number[];
  preisniveau: number;
  lohn: number;
  arbeitslos: number;
  geldmenge: number;
  bip: number;
  pleiten: number;
}

export interface Zustand {
  schema: number;
  seed: number;
  rng: number;
  rngRundung: number;
  zaehler: number;
  jetzt: number;
  monat: number;
  naechsterTick: number;
  tick: number;
  /** Admin-Tempo in Spielmonaten pro Tag, null = Wert aus der Konfiguration */
  tempo: number | null;
  /** beim Anlegen der Welt festgelegt */
  basis: {
    lohn: number;
    preise: JeBranche<number>;
    ausstoss: JeBranche<number>;
    alpha: number;
    ausstattung: number;
    konsumProKopf: number;
  };
  konten: Record<string, number>;
  abgeschrieben: number;
  /** geglätteter Stand aller Förderkredite, daraus schätzt die Zentralbank die Kreditvergabe */
  kreditstand: number;
  gruppen: Gruppe[];
  firmen: Record<string, Firma>;
  spieler: Record<string, Spieler>;
  angebote: Record<string, Angebot>;
  anfragen: Record<string, Anfrage>;
  ausschreibungen: Record<string, Ausschreibung>;
  lieferungen: Lieferung[];
  bauten: Bau[];
  markt: JeBranche<MarktStand>;
  lohnschnitt: number;
  konsum: number;
  /** im laufenden Tick ausgegeben */
  konsumTick: number;
  pleiten: number;
  gruendungen: number;
  /** freiwillige Schließungen von KI-Firmen */
  aufgaben: number;
  nachrichten: Meldung[];
  verlauf: LandPunkt[];
  verlaufTag: LandPunkt[];
}

export class Spielfehler extends Error {}
