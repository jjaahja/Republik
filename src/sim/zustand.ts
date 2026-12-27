/** Der Spielstand: Aufbau, Packen für den Speicher, Migration. Kennt keine Regeln. */
import type { Operation } from "../shared/operationen.ts";
import type { Bericht, Regel } from "../shared/regeln.ts";
import type { Vertrag } from "../shared/vertrag.ts";
import type { Wende } from "../shared/gefecht.ts";
import { ohneVorgabe, type Vorgabe } from "../shared/vorgaben.ts";
import { Spielfehler } from "./basis.ts";

export const SCHEMA = 20;
/** Reihenfolge des Materials überall: Ausrüstung (je Soldat eine), Fahrzeuge, Panzer, Geschütze, Granaten */
export const MATERIAL = ["Ausrüstung", "Fahrzeuge", "Panzer", "Geschütze", "Granaten"] as const;
export const AUSR = 0;
export const FZG = 1;
export const PZ = 2;
export const GES = 3;
export const GRA = 4;
export type Material = [number, number, number, number, number];
export const leer = (): Material => [0, 0, 0, 0, 0];
/**
 * Alles, was ein Staat herstellt und lagert. Die ersten fünf Plätze sind das Material der Brigaden, danach kommen
 * Flugzeuge, Luftabwehr, Fernwaffen und die Flotte. Die gibt es nur auf Ebene des Staats.
 */
export const GUETER = [
  ...MATERIAL,
  "Kampfflugzeuge",
  "Kampfhubschrauber",
  "Flugabwehr nah",
  "Flugabwehr mittel",
  "Flugabwehr weit",
  "Abwehrmunition nah",
  "Abfangraketen mittel",
  "Abfangraketen weit",
  "Angriffsdrohnen",
  "Marschflugkörper",
  "Ballistische Raketen",
  "Frontdrohnen",
  "Flugzeugträger",
  "Kampfschiffe",
  "Korvetten und Boote",
  "U-Boote",
  "Landungsschiffe",
  "Seedrohnen",
  "Seezielraketen",
  "Bordabwehrraketen",
] as const;
export const JET = 5;
export const HUB = 6;
export const NAH = 7;
export const MITTEL = 8;
export const WEIT = 9;
export const AB_NAH = 10;
export const AB_MITTEL = 11;
export const AB_WEIT = 12;
export const DROHNE = 13;
export const MARSCH = 14;
export const BALLISTISCH = 15;
export const FRONTDROHNE = 16;
/** Fünf Schiffsklassen: Träger, große Kampfschiffe, Korvetten und Boote, U-Boote, Landungsschiffe */
export const TRAEGER = 17;
export const UBOOT = 20;
export const LANDER = 21;
export const SEEDROHNE = 22;
export const SEERAKETE = 23;
export const BORDRAKETE = 24;
export const N_GUT = 25;
/** Schiffe wechseln nicht über das Lager den Besitzer */
export const lieferbar = (gut: number) => gut >= 0 && gut < N_GUT && (gut < TRAEGER || gut > LANDER);
type N = number;
export type Vorrat = [N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N, N];
export const nichts = (): Vorrat => new Array(N_GUT).fill(0) as Vorrat;
/** Bataillone: Infanterie, mechanisiert, Panzer, Artillerie, Aufklärung, Drohnen, Störung */
export type Bataillone = [N, N, N, N, N, N, N];
export const DROHNENBAT = 5;
export const STOERBAT = 6;

/** Aufträge der Geschwader */
export const BEREIT = 0;
export const UEBERLEGENHEIT = 1;
export const UNTERSTUETZUNG = 2;
export const SCHLAEGE = 3;
export const SCHUTZ = 4;
export interface Geschwader {
  id: number;
  staat: number;
  name: string;
  /** JET oder HUB */
  art: number;
  /** Flugplatz */
  ort: number;
  /** Einsatzbereite Maschinen und solche in Instandsetzung */
  zahl: number;
  kaputt: number;
  auftrag: number;
  /** Luftzone des Auftrags oder -1 */
  zone: number;
  /** Festes Ziel für Schläge oder -1 */
  ziel: number;
  /** 1 = von Hand geführt, 2 = von einer Operation, der Stab lässt es in Ruhe */
  hand: number;
  /** Verlegung: angekommen ab dieser Spielstunde */
  bis: number;
}
/** Batterien der Flugabwehr an einem Ort */
export interface Stellung {
  id: number;
  staat: number;
  /** MITTEL oder WEIT */
  art: number;
  ort: number;
  zahl: number;
  hand: number;
  /** Verlegung: feuerbereit ab dieser Spielstunde */
  bis: number;
}
/** Was ein Schlag treffen soll */
export const Z_DEPOT = 0;
export const Z_BAHN = 1;
export const Z_FLUGPLATZ = 2;
export const Z_RUESTUNG = 3;
export const Z_ABWEHR = 4;
export const Z_HAFEN = 5;
export const Z_STROM = 6;
export const Z_RAFFINERIE = 7;
export interface Schlag {
  id: number;
  staat: number;
  von: number;
  ziel: number;
  art: number;
  /** Angriffsdrohnen, Marschflugkörper, ballistische Raketen */
  n: [number, number, number];
  ab: number;
  an: number;
  /** Nummer des geplanten Einsatzes in einer Operation, aus dem er stammt */
  einsatz?: number;
}

/** Aufträge der Flotten */
export const IM_HAFEN = 0;
export const HERRSCHAFT = 1;
export const GELEIT = 2;
export const BLOCKADE = 3;
export const UJAGD = 4;
export const DECKUNG = 5;
/** Schiffe je Klasse, Reihenfolge wie ab TRAEGER */
export type Schiffe = [N, N, N, N, N];
export interface Flotte {
  id: number;
  staat: number;
  name: string;
  /** Zelle des Heimathafens */
  hafen: number;
  /** Seezone oder -1 = liegt im Hafen */
  zone: number;
  auftrag: number;
  /** Seezone des Auftrags oder -1 */
  ziel: number;
  /** Seezonen bis zum Ziel. Ohne Auftrag endet der Weg im Hafen. */
  weg: number[];
  /** Stunden bis zur nächsten Zone des Wegs */
  rest: number;
  schiffe: Schiffe;
  /** Beschädigt, in der Werft des Heimathafens */
  dock: Schiffe;
  /** Bordabwehrraketen in den Startschächten */
  bord: number;
  /** 1 = von Hand geführt, 2 = von einer Operation, der Stab lässt sie in Ruhe */
  hand: number;
  /** Untergetauchte Boote sind dem Gegner bis zu dieser Spielstunde bekannt */
  bekannt: number;
}

/** Gemerkte feindliche Truppen: Spielstunde, Staat, Brigaden, Soldaten, dazu die Quelle, wenn sie nicht die eigene Truppe ist: 1 Satellit, 2 Netz */
export type Sichtung = [number, number, number, number, number?];
/** Störungen: die ersten drei entstehen durch Cyberangriffe, die letzte trifft Satelliten */
export const S_STROM = 0;
export const S_AUFKLAERUNG = 1;
export const S_HANDEL = 2;
export const S_SATELLIT = 3;
/** Netz eines Geheimdiensts in einem fremden Staat */
export interface Netz {
  id: number;
  staat: number;
  in: number;
  /** 0 bis 100 */
  staerke: number;
  seit: number;
  /** Nächster Cyberangriff frühestens in dieser Spielstunde */
  bereit: number;
}
export interface Stoerung {
  id: number;
  von: number;
  an: number;
  art: number;
  /** Wirkung 0 bis 1 */
  kraft: number;
  bis: number;
  /** Weiß das Opfer, wer dahintersteckt? */
  erkannt: boolean;
}
/** Eskalationsleiter eines Staats gegenüber einem anderen */
export interface Drohung {
  von: number;
  an: number;
  /** 1 Warnung, 2 Bereitschaft, 3 letzte Warnung, 4 Einsatz */
  stufe: number;
  /** 0 Krieg beenden, 1 Rückzug aus unserem Land, 2 Vormarsch einstellen */
  bedingung: number;
  seit: number;
  /** Nächster Schritt frühestens in dieser Spielstunde */
  ab: number;
}

export interface Spieler {
  id: string;
  name: string;
  /** Kürzel des geführten Staats */
  staat: string | null;
  /** Zuletzt ausgeführte Aktions-IDs, damit jede nur einmal wirkt */
  aktionen: string[];
}
export interface Vorlage {
  id: number;
  name: string;
  bat: Bataillone;
}
export const NORMAL = 0;
export const RUECKZUG = 1;
export const AUF_SEE = 2;
export interface Brigade {
  id: number;
  staat: number;
  /** 0 = keiner Armee zugeteilt */
  armee: number;
  vorlage: number;
  ort: number;
  /** Zugewiesene Zelle oder -1 */
  posten: number;
  /** Zellen bis zum Ziel. Die nächste kann auch eine umkämpfte Feindzelle sein. */
  weg: number[];
  /** Anteil des Wegs zur nächsten Zelle. Auf See: `weg` nennt Seezonen, `ort` das Ziel, `fort` die Stunden bis zur nächsten Zone */
  fort: number;
  menschen: number;
  mat: Material;
  /** Kampffähigkeit 0 bis 1 */
  orga: number;
  /** Stellung 0 bis 1 */
  grab: number;
  /** Treibstoff und Verpflegung 0 bis 1 */
  vorrat: number;
  /** Zuletzt angekommener Anteil des Bedarfs */
  versorgt: number;
  /** Spielstunde, ab der die Ausbildung fertig ist */
  bereit: number;
  lage: number;
  /** 1 = von Hand geführt, der General lässt sie in Ruhe */
  hand: number;
  /** Spielstunde des letzten Gefechts oder -1 */
  kampf: number;
  /** Zusatz zum Befehl: siehe STUETZEN und HALTEN */
  befehl: number;
  /** Erfahrung 0 bis 1, die Mitte wirkt neutral */
  erf: number;
  /** Gemeinsamer Angriff: Brigaden mit derselben Nummer warten aufeinander, 0 = allein */
  takt: number;
  /** Vor feindlichem Gebiet wartet sie bis zu dieser Spielstunde, im gemeinsamen Angriff höchstens so lange. 0 = gar nicht */
  warte: number;
}
/** Greift die Nachbarzelle an, rückt aber nicht nach */
export const STUETZEN = 1;
/** Weicht erst, wenn fast nichts mehr geht */
export const HALTEN = 2;
/** Auf See unterwegs zu einer feindlichen Küste */
export const LANDEN = 3;
/** Bricht mit seiner Brigade aus einem Kessel aus. Der General lässt sie bis dahin in Ruhe. */
export const AUSBRUCH = 4;
/** Fährt zu einer eigenen Stellung und übernimmt dort den Platz der müdesten Brigade */
export const ABLOESUNG = 5;
/**
 * flanke: hält die Front neben einer anderen Armee und zieht mit ihr. staffel: steht hinter einer anderen Armee, löst sie ab
 * und stößt durch. eingreif: steht hinter einem Abschnitt und fährt dorthin, wo der Gegner einbricht.
 */
export type Auftrag = "reserve" | "front" | "linie" | "flanke" | "staffel" | "eingreif";
/** Angriffsart: Kräfte vor dem Ziel gebündelt, schmaler Keil, ganze Breite, nur binden ohne Vorrücken, über See an eine feindliche Küste */
export const AUSGEWOGEN = 0;
export const DURCHBRUCH = 1;
export const BREIT = 2;
export const FESSELN = 3;
export const LANDUNG = 4;
/** Wann eine Armee losschlägt, nachdem die Operation begonnen hat */
export const SOFORT = 0;
export const NACH_STUNDEN = 1;
export const NACH_VORBEREITUNG = 2;
export const NACH_ARMEE = 3;
export interface Armee {
  id: number;
  staat: number;
  name: string;
  auftrag: Auftrag;
  /** Um diese Zelle herum wird der Auftrag ausgeführt */
  anker: number;
  /** Front gegen diesen Staat, -1 = gegen alle Feinde */
  gegner: number;
  /** Rückfalllinie: so viele Zellen hinter der Front */
  abstand: number;
  /** Angriffsziel oder -1 */
  ziel: number;
  /** Angriff läuft */
  los: boolean;
  /** Vorbereitung 0 bis 1 */
  plan: number;
  /** 0 vorsichtig, 1 normal, 2 entschlossen */
  haltung: number;
  /** Armeegruppe oder 0 */
  gruppe: number;
  /** Aufträge „flanke“ und „staffel“: Nummer der Armee, der sie folgt */
  folgt: number;
  /** Weitere Ziele nach `ziel`, der Reihe nach */
  etappen: number[];
  art: number;
  /** Startbedingung: Art, Wert (Stunden, Prozent oder Etappen) und Armee, auf die gewartet wird */
  start: [number, number, number];
  /** Frühester Beginn als Spielstunde, wenn die Operation läuft und diese Armee noch wartet, sonst -1 */
  ab: number;
  /** Stunden Artilleriefeuer vor dem Angriff */
  feuer: number;
  /** Spielstunde, in der das laufende Vorbereitungsfeuer endet, sonst -1 */
  feuerBis: number;
  /** Vorbereitungsfeuer nur auf diese Zelle, -1 = auf die ganze Front vor der Armee */
  feuerort: number;
  /** Feuerbefehl: Die Artillerie in Reichweite schießt auf diese Zelle, -1 = keiner. Dazu die Spielstunde, in der er endet. */
  feuerziel: number;
  feuerende: number;
  /** Eigene Vorgabe, wo sie von der Gruppe abweicht */
  vorgabe: Vorgabe;
  /** Soldaten zu Beginn des laufenden Anlaufs und Verluste seitdem, bei der KI nur mit Verlustgrenze */
  anlauf: [number, number];
  /** Nach zu hohen Verlusten geht es frühestens in dieser Spielstunde weiter, sonst -1 */
  ruhtBis: number;
  /** Angriffsweise (siehe `angriffsweise.ts`), Ausnahmen je umkämpfter Zelle und womit die Armee zuletzt wirklich angriff */
  weise: number;
  weiseBei: Record<string, number>;
  weiseGilt: number;
  /** An jeder Etappe Kräfte sammeln */
  sammeln: boolean;
  /** Unter dieser mittleren Kampffähigkeit in Prozent hält der Angriff an, 0 = nie */
  abbruch: number;
  /** Hält gerade an und greift von selbst weiter an */
  pause: boolean;
  /** Breite des Frontabschnitts: 0 schmal, 1 mittel, 2 breit */
  abschnitt: number;
  /** Die Operation fordert Luftunterstützung und Fernschläge auf Depots vor ihrer Front an */
  luft: boolean;
  schlag: boolean;
  /** Landung: erst einschiffen, wenn die eigene Seite die Seezone vor der Küste beherrscht */
  erstSee: boolean;
  /** Eigene Front (siehe `Front`) oder 0. Geht der Breite vor. */
  front: number;
  /** Etappen, die eine gezeichnete Linie sind: Ziel → alle Zellen des Streifens dieser Armee */
  linien: Record<string, number[]>;
  /** Ziele, die nicht einfach genommen werden: 1 einschließen, 2 umgehen (siehe `umgang.ts`). Bleiben bis zum Ende des Plans stehen. */
  umgang: Record<string, number>;
  /** Gezeichnete Rückfalllinie, leer ohne */
  rueckfall: number[];
  /** Ein Teil der Truppe baut die Rückfalllinie schon aus */
  ausbau: boolean;
  /** Bis zu dieser Spielstunde deckt die Nachhut das Zurückgehen, sonst -1 */
  nachhut: number;
  /** Seit Beginn der Operation erreichte Etappen */
  erreicht: number;
  /** Zange: Nummer der Armee, die den anderen Arm führt, sonst 0 */
  zange: number;
  /** Räumt diesen Kessel, sonst 0 */
  raeumt: number;
  /** Stößt von außen zu diesem eigenen oder verbündeten Kessel durch, sonst 0 */
  entsetzt: number;
  /** Nach dem letzten Ziel: 0 halten, 1 Front neu aufteilen, 2 weiter vorrücken, solange die Übermacht reicht */
  danach: number;
  /** Spielstunde, in der sie ihren letzten Plan erfüllt hat, sonst -1 */
  fertig: number;
  /** Art der Verteidigung: 0 nach Lage, 1 starr, 2 beweglich, 3 hinhaltend */
  abwehr: number;
  regeln: Regel[];
  general: General;
  /** Laufende Operation, über die Buch geführt wird, nur bei Menschen */
  lauf: Bericht | null;
}
/** Erfundener Befehlshaber einer Armee */
export interface General {
  /** Der wievielte General seines Staats. Wird eine Armee aufgelöst, ist der Platz wieder frei. */
  platz: number;
  /** Daraus entsteht der Name */
  nr: number;
  eigen: number[];
  /** Erfahrung 0 bis 1 */
  erf: number;
  /** Kennt die Armee noch nicht und wirkt erst ab dieser Spielstunde */
  ab: number;
}
/** Kein Angriff geplant */
export const ohneAngriff = () => ({
  ziel: -1,
  etappen: [] as number[],
  los: false,
  plan: 0,
  ab: -1,
  feuerBis: -1,
  feuerort: -1,
  anlauf: [0, 0] as [number, number],
  ruhtBis: -1,
  pause: false,
  zange: 0,
  raeumt: 0,
  entsetzt: 0,
  linien: {} as Record<string, number[]>,
  umgang: {} as Record<string, number>,
});
/** Was eine neue Armee mitbringt, solange niemand plant */
export const armeeVorgaben = () => ({
  ...ohneAngriff(),
  haltung: 1,
  gruppe: 0,
  folgt: 0,
  art: AUSGEWOGEN,
  start: [SOFORT, 0, 0] as [number, number, number],
  feuer: 0,
  feuerziel: -1,
  feuerende: -1,
  vorgabe: ohneVorgabe(),
  weise: 0,
  weiseBei: {} as Record<string, number>,
  weiseGilt: 1,
  sammeln: false,
  abbruch: 0,
  abschnitt: 2,
  luft: false,
  schlag: false,
  erstSee: false,
  front: 0,
  rueckfall: [] as number[],
  ausbau: false,
  nachhut: -1,
  erreicht: 0,
  danach: 0,
  fertig: -1,
  abwehr: 0,
  regeln: [] as Regel[],
  general: { platz: 0, nr: 0, eigen: [], erf: 0, ab: 0 } as General,
  lauf: null as Bericht | null,
});
/** Frontlinie, die sich mehrere Armeen lückenlos teilen */
export interface Front {
  id: number;
  staat: number;
  /** -1 = gegen alle Feinde */
  gegner: number;
  armeen: number[];
  /** Alle Frontzellen gegen diesen Gegner beim letzten Abgleich, dazu je Zelle die Armee. 0 heißt: gehört nicht zu dieser Front. */
  zellen: number[];
  wer: number[];
  /** Grenzen von Hand gesetzt: Sie rücken nicht von selbst nach */
  fest: boolean;
}
export interface Gruppe {
  id: number;
  staat: number;
  name: string;
  /** Armee am Schwerpunkt oder 0. Die anderen geben ihr nach und nach Brigaden ab. */
  schwer: number;
  /** Wie stark gebündelt wird, 0 bis 2 */
  stufe: number;
  vorgabe: Vorgabe;
}
/** Eingeschlossene Truppen eines Staats. Wird täglich neu gesucht. */
export interface Kessel {
  id: number;
  staat: number;
  seit: number;
  zellen: number[];
  /** Die Eingeschlossenen brechen aus */
  ausbruch: boolean;
  /** Hier soll der Ring reißen, -1 = noch nicht gewählt. Bis zur Stunde `sammeln` rücken alle dorthin auf. */
  tor: number;
  sammeln: number;
}
/** Laufendes Gefecht um eine Zelle, Stand der letzten Kampfstunde */
export interface Gefecht {
  zelle: number;
  seit: number;
  zuletzt: number;
  /** Zelle, aus der die meisten angreifen */
  von: number;
  /** Beteiligte Staaten, der größte Anteil zuerst */
  a: number[];
  d: number[];
  /** Aussicht des Angreifers 0 bis 1: wem geht zuerst die Kampffähigkeit aus */
  stand: number;
  /** Geglättete Aussicht der letzten Stunden, daraus folgt die Richtung */
  mittel: number;
  /** Brigaden vor Ort und davon im Einsatz */
  brA: number;
  brD: number;
  imA: number;
  imD: number;
  verlustA: number;
  verlustD: number;
  /** Wirkung des Angreifers im Verhältnis zum Verteidiger, nach allen Zuschlägen */
  q: number;
  /** Deckung des Verteidigers, Vorbereitung des Angreifers, Anteil über einen Fluss */
  grab: number;
  plan: number;
  fluss: number;
  aufA: boolean;
  aufD: boolean;
  vorratA: number;
  vorratD: number;
  richtungen: number;
  /** Womit die meisten angreifen und was es bringt (1 = nichts), dazu Dichte, Ausweichen und Drohnen des Verteidigers */
  weise: number;
  nutzen: number;
  dichte: number;
  ausweicht: number;
  drohnen: boolean;
  /** Mitschrift, wenn ein Mensch beteiligt ist */
  buch: Gefechtsbuch | null;
}
/** Laufende Mitschrift eines Gefechts, siehe `gefechtsbuch.ts` */
export interface Gefechtsbuch {
  id: number;
  /** Abstand der Punkte in Stunden, verdoppelt sich mit der Dauer */
  raster: number;
  /** Spielstunde und Aussicht des Angreifers in Prozent */
  punkte: [number, number][];
  /** Messwerte beim letzten Wendepunkt je Grund und beim letzten Umschwung */
  merk: number[];
  anfang: number[];
  /** Wer zuletzt klar vorn lag: 1 Angreifer, -1 Verteidiger, 0 noch niemand */
  seite: number;
  wende: Wende[];
  /** Spielstunde, in der zuletzt zusammengezogenes Feuer half: dem Angreifer, dem Verteidiger */
  feuer: [number, number];
  /** Beteiligte Armeen beider Seiten */
  armeen: number[];
}
/** Verlauf eines beendeten Gefechts */
export interface Verlauf extends Pick<Gefecht, "zelle" | "von" | "seit" | "a" | "d" | "verlustA" | "verlustD"> {
  id: number;
  bis: number;
  /** Der Angreifer nahm die Zelle */
  genommen: boolean;
  punkte: [number, number][];
  wende: Wende[];
  armeen: number[];
}
export interface Bilanz {
  anfang: Vorrat;
  produziert: Vorrat;
  verbraucht: Vorrat;
  verloren: Vorrat;
  /** Von anderen erhalten minus an andere abgegeben */
  geliefert: Vorrat;
}
/** Öl, Stahl, Chips */
type Dreier = [number, number, number];
export interface Lieferung {
  id: number;
  von: number;
  an: number;
  gut: number;
  zahl: number;
  /** Ankunft frühestens in dieser Spielstunde */
  da: number;
}
export interface StaatLage {
  /** Mobilmachung: 0 Frieden, 1 Vorrang für Rüstung, 2 Kriegswirtschaft, 3 alles für den Krieg */
  mobil: number;
  /** Wirtschaftsleistung gegenüber dem Start, 1 = unverändert, und was die Mobilmachung davon dauerhaft kostet */
  leistung: number;
  verschleiss: number;
  /** Rohstoffe: Vorrat in Tagen des üblichen Verbrauchs, Förderung, gedeckter Teil des Bedarfs, fehlender Teil */
  vorrat: Dreier;
  foerderung: Dreier;
  zufuhr: Dreier;
  mangel: Dreier;
  /** Beschädigte Fahrzeuge, Panzer und Geschütze */
  werkstatt: Dreier;
  /** Feld, Einsatz (Stufe) und Stand je Feld. Ganze Zahlen sind fertige Stufen. */
  forschung: { feld: number; anteil: number; stand: number[] };
  /** Ausgebildete Reserve */
  reserve: number;
  /** Rekruten: Tag der Fertigstellung und Zahl */
  ausbildung: [number, number][];
  lager: Vorrat;
  bilanz: Bilanz;
  linien: Vorrat;
  anlauf: Vorrat;
  /** Angefangene Stücke */
  rest: Vorrat;
  /** Lage der Kriegswirtschaft 0 bis 1 */
  wirtschaft: number;
  aushebung: number;
  /** Rüstung und Aushebung regelt der Stab */
  stab: boolean;
  /** Geschwader und Luftabwehr führt der Stab */
  luftstab: boolean;
  /** Fernschläge plant der Stab */
  fernstab: boolean;
  /** Flotten führt der Stab */
  seestab: boolean;
  /** Eigene Engstellen sind für Feinde gesperrt */
  sperren: boolean;
  /** Küste und Flotte greifen auch Handelsschiffe unbeteiligter Staaten an */
  kaper: boolean;
  /** Was über See gerade ankommt, 0 bis 1, und dasselbe über Wochen geglättet: Danach richten sich Rüstung und Versorgung */
  handel: number;
  einfuhr: number;
  /** Von uns versenkt, je Schiffsklasse */
  versenkt: Schiffe;
  /** Worauf die Luftabwehr schießt: 0 auf alles, 1 normal, 2 sparsam */
  feuer: number;
  /** Angriffe auf uns: Drohnen, Marschflugkörper, ballistische Raketen, dann dieselben drei abgefangen */
  abwehr: number[];
  /** Unsere Fernwaffen: gestartet und davon durchgekommen, gleiche Reihenfolge */
  fern: number[];
  /** Eigene Verluste durch Luftangriffe (Soldaten, schweres Gerät) und durch Frontdrohnen (Soldaten, schweres Gerät) */
  ursache: [number, number, number, number];
  /** Die KI führt den Staat, obwohl jemand ihn übernommen hat */
  vertretung: boolean;
  vorlagen: Vorlage[];
  /** Alle Verluste an Soldaten, dazu der Teil davon, der in Gefangenschaft ging */
  gefallen: number;
  gefangen: number;
  /** Truppe beim Start, Maßstab für die Wertung */
  anfangstruppe: number;
  /** Alte Sichtungen fremder Truppen: Zelle zu Stunde, Staat, geschätzte Brigaden, geschätzte Soldaten */
  sichtungen: Record<string, Sichtung>;
  /** Wo die KI mit einem Angriff rechnet: Zelle, Spielstunde des letzten Zeichens, Art des Zeichens */
  alarme: [number, number, number][];
  /** Gewohnte Stärke des Gegners vor jeder Armee der KI, über Wochen geglättet, und deren Ankerpunkt */
  ruhe: Record<string, [number, number]>;
  meldungen: Meldung[];
  kapituliert: boolean;
  /** Rückhalt im Land, 0 bis 100 */
  rueckhalt: number;
  /** Gefallene und Wirtschaft im beherrschten Gebiet (1 = wie zu Beginn), als der Rückhalt zuletzt gerechnet wurde */
  zuletzt: [number, number];
  /** Verwaltung besetzter Gebiete: 0 Selbstverwaltung, 1 Militärverwaltung, 2 harte Hand */
  verwaltung: number;
  /** Geheimdienste führt der Stab */
  dienststab: boolean;
  /** Aufklärungssatelliten in Prozent des Anfangsbestands */
  satelliten: number;
  /** Satelliten stören oder abschießen geht wieder ab dieser Spielstunde */
  satBereit: number;
  /** Atomare Sprengköpfe. Nachschub gibt es in der Partie nicht. */
  sprengkoepfe: number;
}
export interface Meldung {
  id: number;
  stunde: number;
  art: "krieg" | "kampf" | "diplomatie" | "ruestung" | "luft" | "see";
  text: string;
  zelle: number;
  /** Dazu gibt es eine Auswertung mit dieser Nummer */
  bericht?: number;
}
export interface Krieg {
  id: number;
  seit: number;
  /** Hauptgegner. Nur sie verhandeln. */
  angreifer: number;
  verteidiger: number;
  a: number[];
  b: number[];
  /** Zellen, die seit Tagesbeginn den Besitzer wechselten, geglättet */
  bewegung: number;
}
export interface Ultimatum {
  von: number;
  an: number;
  /** Spielstunde, in der der Krieg beginnt */
  ab: number;
}
export interface Angebot {
  id: number;
  art: "pakt" | "durchmarsch" | "waffenruhe" | "frieden" | "bund";
  von: number;
  an: number;
  bis: number;
  /** Nur bei `frieden` */
  vertrag?: Vertrag;
  /** Nur bei `bund`: Einladung in diese Allianz */
  bund?: number;
}
/** Allianz: Jeder steht jedem bei */
export interface Bund {
  id: number;
  name: string;
  mitglieder: number[];
  /** Wer austritt und wann es gilt */
  austritt: [number, number][];
}
/** Beitritt zu einer Allianz, über den die Mitglieder abstimmen */
export interface Antrag {
  id: number;
  bund: number;
  staat: number;
  bis: number;
  ja: number[];
  nein: number[];
}
/** Geschlossener Friedensvertrag, zum Nachlesen */
export interface Friede {
  id: number;
  stunde: number;
  a: number;
  b: number;
  /** Zellen, die dadurch zu a und zu b gekommen sind */
  zellen: [number, number];
  vertrag: Vertrag;
}
export type Spielart = "dauerwelt" | "spielabend";
export interface Zustand {
  version: number;
  art: Spielart;
  seed: number;
  /** Stand des Zufallsgenerators */
  zufall: number;
  /** Erster Spieltag, JJJJ-MM-TT */
  start: string;
  /** Vergangene Spielstunden */
  stunde: number;
  /** In dieser Spielstunde wird gewertet */
  ende: number;
  zaehler: number;
  spieler: Record<string, Spieler>;
  /** Staat, der eine Zelle beherrscht */
  besitz: Uint8Array;
  /** Rechtmäßiger Staat je Zelle. Nur Verträge ändern ihn. Wer das tut, legt ein neues Feld an. */
  recht: Uint8Array;
  /** Ausgebaute Stellungen je Zelle, 0 bis 100 */
  bau: Uint8Array;
  staaten: StaatLage[];
  brigaden: Brigade[];
  armeen: Armee[];
  gruppen: Gruppe[];
  operationen: Operation[];
  fronten: Front[];
  kessel: Kessel[];
  gefechte: Gefecht[];
  /** Beendete Gefechte mit menschlicher Beteiligung, die ältesten zuerst */
  verlaeufe: Verlauf[];
  /** Jüngste Gebietswechsel: Zelle, Spielstunde, vorheriger Besitzer, Armee, die sie nahm */
  bewegt: [number, number, number, number][];
  /** Umkämpfte Großstädte: verlorene Abschnitte und die Stunde, in der sich zuletzt etwas änderte */
  staedte: { zelle: number; weg: number; zuletzt: number }[];
  kriege: Krieg[];
  ultimaten: Ultimatum[];
  /** Paare mit gegenseitiger Beistandspflicht, dritte Zahl: gekündigt zum (0 = ungekündigt) */
  pakte: [number, number, number][];
  /** Wer wem Durchmarsch gewährt */
  /** Abgeschlossene Operationen, die neuesten zuletzt */
  berichte: Bericht[];
  durchmarsch: [number, number][];
  /** Nach einer Waffenruhe geschützte Paare bis zur Spielstunde */
  ruhe: [number, number, number][];
  angebote: Angebot[];
  geschwader: Geschwader[];
  stellungen: Stellung[];
  schlaege: Schlag[];
  /** Schäden je Zelle in Prozent: Depot, Bahn, Flugplatz, Rüstungsbetriebe */
  schaeden: Record<string, number[]>;
  /** Jüngste Einschläge: Zelle, Spielstunde, Angreifer, gestartet, davon durchgekommen, Zielart */
  einschlaege: [number, number, number, number, number, number][];
  /** Vorteil in der Luft je Zone und beteiligtem Staat, -100 bis 100 */
  himmel: Record<string, [number, number][]>;
  flotten: Flotte[];
  /** Je Seezone und beteiligtem Staat: Vorteil zur See (-100 bis 100) und wie viel seines Verkehrs der Feind dort aufhält (0 bis 100) */
  see: Record<string, [number, number, number][]>;
  /** Je Seezone: Gefahr für Schiffe Unbeteiligter, 0 bis 100 */
  gefahr: Record<string, number>;
  /** Verkehr je Engstelle in Prozent des üblichen */
  durchfahrt: number[];
  /** Laufende Zählung des Tages: üblicher und tatsächlicher Verkehr je Engstelle */
  zaehlung: [number[], number[]];
  /** Strände, über die gelandete Truppen versorgt werden: Staat und Zelle */
  koepfe: [number, number][];
  /** Jüngste Verluste zur See: Zone, Spielstunde, Staat, Schiffsklasse, Angreifer */
  versenkungen: [number, number, number, number, number][];
  /** Handelssperren: wer, gegen wen, 1 nur Technik oder 2 alles, 1 = vom Stab verhängt */
  sanktionen: [number, number, number, number][];
  lieferungen: Lieferung[];
  /** Widerstand je Region mit besetztem Land, 0 bis 100. Wird bei jeder Änderung neu angelegt. */
  widerstand: Record<string, number>;
  buende: Bund[];
  antraege: Antrag[];
  /** Wer wem wie viel Prozent seiner Rüstung liefert, bis zu welcher Stunde */
  reparationen: [number, number, number, number][];
  /** Zur Neutralität verpflichtet bis zu dieser Stunde */
  neutral: [number, number][];
  frieden: Friede[];
  /** Gibt es in dieser Partie Atomwaffen? */
  atom: boolean;
  netze: Netz[];
  /** Aufgeflogene Netze: wessen, wo, Spielstunde */
  enttarnt: [number, number, number][];
  stoerungen: Stoerung[];
  drohungen: Drohung[];
  /** Wer auf einen Atomschlag antworten darf, gegen wen und bis wann */
  vergeltung: { von: number; an: number; bis: number }[];
  /** Zelle, Spielstunde, Angreifer, Ziel */
  atomschlaege: [number, number, number, number][];
  /** Zerstörte Städte. Wird bei jeder Änderung neu angelegt. */
  verwuestet: number[];
  /** Leer, solange nach Punkten gewertet wird */
  ausgang: "" | "atomkrieg";
}

const BRIGADENFELDER = [
  "id",
  "staat",
  "armee",
  "vorlage",
  "ort",
  "posten",
  "weg",
  "fort",
  "menschen",
  "mat",
  "orga",
  "grab",
  "vorrat",
  "versorgt",
  "bereit",
  "lage",
  "hand",
  "kampf",
  "befehl",
  "erf",
  "takt",
  "warte",
] as const satisfies readonly (keyof Brigade)[];

/** Brigaden als Zeilen ohne Feldnamen, Besitz als Unterschied zum Kartenstart. Rund ein Drittel der Größe. */
export function packe(z: Zustand, start: Uint8Array, startRecht: Uint8Array): string {
  const unterschied = (neu: Uint8Array, alt: Uint8Array) => {
    const l: number[] = [];
    for (let i = 0; i < alt.length; i++) if (neu[i] !== alt[i]) l.push(i, neu[i] as number);
    return l;
  };
  const besitz = unterschied(z.besitz, start);
  const recht = unterschied(z.recht, startRecht);
  const bau: number[] = [];
  for (let i = 0; i < start.length; i++) if (z.bau[i]) bau.push(i, z.bau[i] as number);
  return JSON.stringify({ ...z, besitz, recht, bau, brigaden: z.brigaden.map((b) => BRIGADENFELDER.map((f) => b[f])) });
}
/** Bringt alte Spielstände auf den heutigen Aufbau. Jede Änderung an `Zustand` braucht hier einen Schritt. */
export function entpacke(
  roh: unknown,
  start: Uint8Array,
  startRecht: Uint8Array,
  hebe1: (alt: Alt1) => Zustand,
  hebe4: (z: Zustand) => void,
  hebe5: (z: Zustand) => void,
  hebe6: (z: Zustand) => void,
  hebe8: (z: Zustand) => void,
  hebe9: (z: Zustand) => void,
  hebe11: (z: Zustand) => void,
  hebe12: (z: Zustand) => void,
): Zustand {
  const z = roh as Zustand & { besitz: unknown; brigaden: unknown };
  if (!z || typeof z !== "object" || !Number.isInteger(z.version) || !Number.isInteger(z.stunde) || !z.spieler)
    throw new Spielfehler("Das ist kein Spielstand von Weltlage.");
  if (z.version > SCHEMA) throw new Spielfehler("Dieser Spielstand stammt aus einer neueren Version.");
  if (z.version === 1) return hebe1(roh as Alt1);
  const mit = (alt: Uint8Array, l: number[]) => {
    const neu = Uint8Array.from(alt);
    for (let i = 0; i < l.length; i += 2) neu[l[i] as number] = l[i + 1] as number;
    return neu;
  };
  const besitz = mit(start, z.besitz as unknown as number[]);
  // Vor Version 8 gab es keine Verträge: Rechtmäßig war, was die Karte sagt
  const recht = mit(startRecht, (z.recht ?? []) as unknown as number[]);
  const bau = new Uint8Array(start.length);
  const v = z.bau as unknown as number[];
  for (let i = 0; i < v.length; i += 2) bau[v[i] as number] = v[i + 1] as number;
  const brigaden = (z.brigaden as unknown as unknown[][]).map(
    (w) => Object.fromEntries(BRIGADENFELDER.map((f, i) => [f, w[i]])) as unknown as Brigade,
  );
  if (z.version === 2) hebe2(z, brigaden);
  if (z.version === 3) hebe3(z);
  const fertig: Zustand = { ...z, besitz, recht, bau, brigaden };
  // Zuerst, weil die folgenden Schritte schon mit Allianzen und Rückhalt rechnen
  if (fertig.version < 9) hebe9(fertig);
  if (fertig.version < 8) hebe8(fertig);
  if (fertig.version === 4) hebe4(fertig);
  if (fertig.version === 5) hebe5(fertig);
  if (fertig.version === 6) hebe6(fertig);
  if (fertig.version < 10) hebe10(fertig);
  if (fertig.version < 11) hebe11(fertig);
  if (fertig.version < 12) hebe12(fertig);
  // Seit Version 13 gibt es den Entsatzangriff
  if (fertig.version < 13) fertig.armeen = fertig.armeen.map((a) => ({ ...a, entsetzt: 0 }));
  // Seit Version 14 gibt es Operationen in Phasen
  if (fertig.version < 14) fertig.operationen = [];
  // Seit Version 15 stehen Luft, Fernwaffen und Flotte mit in den Phasen
  if (fertig.version < 15) {
    for (const o of fertig.operationen) for (const p of o.phasen) Object.assign(p, { einsaetze: [], halt: -1 });
    fertig.armeen = fertig.armeen.map((a) => ({ ...a, erstSee: false }));
  }
  // Seit Version 16 gibt es Verläufe, Feuerbefehle und Vorgaben
  if (fertig.version < 16) {
    fertig.verlaeufe = [];
    fertig.gefechte = fertig.gefechte.map((g) => ({ ...g, buch: null }));
    fertig.gruppen = fertig.gruppen.map((g) => ({ ...g, vorgabe: ohneVorgabe() }));
    fertig.armeen = fertig.armeen.map((a) => ({
      ...a,
      ...{ feuerort: -1, feuerziel: -1, feuerende: -1, vorgabe: ohneVorgabe(), anlauf: [0, 0] as [number, number], ruhtBis: -1 },
    }));
  }
  // Seit Version 17 merkt sich die KI, wo sie mit einem Angriff rechnet
  if (fertig.version < 17) fertig.staaten = fertig.staaten.map((s) => ({ ...s, alarme: [], ruhe: {} }));
  // Seit Version 18 gibt es Angriffsweisen, Abschnitte in Großstädten und Erfahrung. Alle fangen in der Mitte an.
  if (fertig.version < 18) {
    fertig.staedte = [];
    for (const b of brigaden) b.erf = 0.5;
    fertig.armeen = fertig.armeen.map((a) => ({ ...a, weise: 0, weiseBei: {}, weiseGilt: 1 }));
    fertig.gefechte = fertig.gefechte.map((g) => ({ ...g, weise: 1, nutzen: 1, dichte: 0, ausweicht: 0, drohnen: false }));
  }
  // Seit Version 19 können Brigaden aufeinander oder auf eine Stunde warten
  if (fertig.version < 19) for (const b of brigaden) Object.assign(b, { takt: 0, warte: 0 });
  // Seit Version 20 lassen sich Ziele einschließen oder umgehen
  if (fertig.version < 20)
    fertig.armeen = fertig.armeen.map(
      (a) => Object.fromEntries(Object.entries(a).flatMap((x) => (x[0] === "linien" ? [x, ["umgang", {}]] : [x]))) as unknown as Armee,
    );
  fertig.version = SCHEMA;
  return fertig;
}
/** Schwerpunkt, Zange und Kessel kamen dazu */
function hebe10(z: Zustand) {
  z.kessel = [];
  z.armeen = z.armeen.map((a) => ({ ...a, zange: 0, raeumt: 0 }));
  z.gruppen = z.gruppen.map((g) => ({ ...g, schwer: 0, stufe: 1 }));
  for (const s of z.staaten) s.gefangen = 0;
}
/** Gefechtsverlauf, Einzelbefehle, Armeegruppen und Angriffspläne kamen dazu */
function hebe2(z: Zustand, brigaden: Brigade[]) {
  z.version = 3;
  z.gruppen = [];
  z.gefechte = [];
  z.bewegt = [];
  z.armeen = z.armeen.map((a) => ({ ...armeeVorgaben(), ...a }));
  for (const b of brigaden) b.befehl = 0;
}
/** Abschnitte lassen sich seitdem selbst ziehen */
function hebe3(z: Zustand) {
  z.version = 4;
  z.armeen = z.armeen.map((a) => ({ ...a, von: -1, bis: -1 }));
}
/** Spielstand aus Phase 0: nur Uhr und Spieler */
export interface Alt1 {
  version: number;
  seed: number;
  start: string;
  stunde: number;
  zaehler: number;
  spieler: Record<string, Spieler>;
}
