/** Alle Spielaktionen mit Schema. Was hier nicht durchkommt, erreicht die Simulation nie. */
import * as v from "valibot";

const spielerId = v.pipe(v.string(), v.regex(/^s\d{1,12}$/));
const nachrichtId = v.pipe(v.string(), v.regex(/^[\w-]{8,64}$/));
// Steuer- und Richtungszeichen raus, damit Namen nichts vortäuschen können
const sauber = v.transform((s: string) =>
  s
    .normalize("NFC")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: genau diese sollen weg
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim(),
);
export const nameSchema = v.pipe(v.string(), v.maxLength(200), sauber, v.minLength(2), v.maxLength(24));
const zahl = (min: number, max: number) => v.pipe(v.number(), v.integer(), v.minValue(min), v.maxValue(max));
/** Laufende Nummer aus dem Spielstand */
const nr = zahl(1, 1e12);
const staatNr = zahl(0, 255);
const zelle = zahl(0, 1e6);
const brigaden = v.pipe(v.array(nr), v.minLength(1), v.maxLength(2000));
const staffeln = v.pipe(v.array(nr), v.minLength(1), v.maxLength(200));
const armeen = v.pipe(v.array(nr), v.minLength(1), v.maxLength(200));
const punkte = v.pipe(v.array(zelle), v.maxLength(400));
/** Anteil einer Produktionslinie. Der Stab verteilt auf Zehntel, und wer eine Linie ändert, schickt die übrigen mit. */
const anteil = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(100));
const bat = zahl(0, 20);
const stueck = zahl(0, 20000);
const vorgabe = v.strictObject({ abloesen: zahl(-1, 95), verluste: zahl(-1, 90), dann: zahl(-1, 1), granaten: zahl(-1, 95) });
const start = v.strictTuple([zahl(0, 3), zahl(0, 1000), zahl(0, 1e12)]);
/** Vollständiger Angriffsplan einer Armee. Ziele, die inzwischen uns gehören, fallen dabei weg. */
const planstand = v.strictObject({
  armee: nr,
  ziele: v.pipe(v.array(zelle), v.maxLength(20)),
  /** Ziel und alle Zellen seines Streifens, wo es eine gezeichnete Linie ist */
  linien: v.pipe(v.array(v.strictTuple([zelle, v.pipe(punkte, v.minLength(1))])), v.maxLength(20)),
  umgang: v.pipe(v.array(v.strictTuple([zelle, zahl(0, 2)])), v.maxLength(20)),
  art: zahl(0, 3),
  haltung: zahl(0, 2),
  start,
  feuer: zahl(0, 96),
  feuerort: zahl(-1, 1e6),
  sammeln: v.boolean(),
  abbruch: zahl(0, 90),
  danach: zahl(0, 2),
  luft: v.boolean(),
  schlag: v.boolean(),
  rueckfall: punkte,
  ausbau: v.boolean(),
});
export type Planstand = v.InferOutput<typeof planstand>;
const typ = <T extends string>(t: T) => v.literal(t);

export const aktionSchema = v.variant("typ", [
  /** Führung eines Staats übernehmen oder abgeben (null) */
  v.strictObject({ typ: typ("staat"), staat: v.nullable(v.pipe(v.string(), v.regex(/^[A-Z]{3}$/))) }),
  /** Die KI führt weiter, solange jemand abwesend ist */
  v.strictObject({ typ: typ("vertretung"), an: v.boolean() }),

  /** gegner -1 = gegen alle Feinde. abstand gilt nur für die Rückfalllinie. */
  v.strictObject({
    typ: typ("armee.auftrag"),
    armee: nr,
    auftrag: v.picklist(["reserve", "front", "linie"]),
    anker: zelle,
    gegner: zahl(-1, 255),
    abstand: zahl(0, 10),
  }),
  /** Neben einer anderen Armee stehen, ihre Flanken decken und mit ihr ziehen */
  v.strictObject({ typ: typ("armee.flanke"), armee: nr, folgt: nr }),
  /** Hinter einer anderen Armee stehen, sie ablösen und nach einem Durchbruch nachstoßen */
  v.strictObject({ typ: typ("armee.staffel"), armee: nr, folgt: nr }),
  /** Hinter diesem Teil der Front bereitstehen und dorthin fahren, wo der Gegner einbricht */
  v.strictObject({ typ: typ("armee.eingreif"), armee: nr, anker: zelle }),
  /** Zwei Armeen stoßen von zwei Seiten auf einen Treffpunkt hinter dem Gegner */
  v.strictObject({ typ: typ("plan.zange"), armeen: v.strictTuple([nr, nr]), treff: zelle }),
  /** Eingeschlossene: ausbrechen oder halten */
  v.strictObject({ typ: typ("kessel.ausbruch"), kessel: nr, an: v.boolean() }),
  /** Von außen auf einen eigenen oder verbündeten Kessel zustoßen */
  v.strictObject({ typ: typ("kessel.entsatz"), kessel: nr, armeen, an: v.boolean() }),
  /** Belagerer: räumen oder nur abriegeln */
  v.strictObject({ typ: typ("kessel.raeumen"), kessel: nr, armeen, an: v.boolean() }),
  /**
   * Front übernehmen. Ein Punkt meint das ganze zusammenhängende Stück, mehrere Punkte die Strecke dazwischen. Die Armeen teilen sie
   * sich nach Stärke. dazu: Wer dort schon steht, bleibt und teilt mit.
   */
  v.strictObject({ typ: typ("front.setzen"), armeen, punkte: v.pipe(punkte, v.minLength(1)), gegner: zahl(-1, 255), dazu: v.boolean() }),
  /** Grenze zwischen zwei benachbarten Armeen auf diese Stelle der Front verschieben */
  v.strictObject({ typ: typ("front.grenze"), armeen: v.strictTuple([nr, nr]), zelle }),
  /** Gezeichnete Angriffslinie, jede Armee bekommt ihren Streifen. dazu: als weitere Etappe statt als neuer Plan */
  v.strictObject({ typ: typ("plan.linie"), armeen, punkte: v.pipe(punkte, v.minLength(1)), dazu: v.boolean() }),
  /** Gezeichnete Rückfalllinie im eigenen Land, ohne Punkte wird sie gestrichen. ausbau: Ein Teil der Truppe baut sie schon aus */
  v.strictObject({ typ: typ("plan.rueckfall"), armeen, punkte, ausbau: v.boolean() }),
  /** Auf die Rückfalllinie zurückgehen oder wieder nach vorn */
  v.strictObject({ typ: typ("armee.zurueckgehen"), armeen, an: v.boolean() }),
  /** Angriffsziel setzen oder streichen (-1) */
  v.strictObject({ typ: typ("armee.ziel"), armee: nr, ziel: zahl(-1, 1e6) }),
  v.strictObject({ typ: typ("armee.los"), armee: nr, los: v.boolean() }),
  v.strictObject({ typ: typ("armee.haltung"), armee: nr, haltung: zahl(0, 2) }),
  /** Angriffsplan für eine oder mehrere Armeen. Was fehlt, bleibt, wie es ist. */
  v.strictObject({
    typ: typ("plan.setzen"),
    armeen,
    /** Ziele der Reihe nach, das erste zuerst. Leer streicht den Angriff. */
    ziele: v.optional(v.pipe(v.array(zelle), v.maxLength(20))),
    /** 0 ausgewogen, 1 Durchbruch, 2 breit, 3 fesseln, 4 über See landen: Das erste Ziel liegt dann an einer feindlichen Küste */
    art: v.optional(zahl(0, 4)),
    haltung: v.optional(zahl(0, 2)),
    /** Art (0 sofort, 1 nach Stunden, 2 ab Vorbereitung in Prozent, 3 wenn eine Armee so viele Etappen erreicht hat), Wert, Armee */
    start: v.optional(start),
    feuer: v.optional(zahl(0, 96)),
    /** Vorbereitungsfeuer nur auf diese Zelle, -1 = auf die ganze Front vor der Armee */
    feuerort: v.optional(zahl(-1, 1e6)),
    sammeln: v.optional(v.boolean()),
    abbruch: v.optional(zahl(0, 90)),
    abschnitt: v.optional(zahl(0, 2)),
    /** Nach dem letzten Ziel: 0 halten, 1 Front neu aufteilen, 2 weiter vorrücken */
    danach: v.optional(zahl(0, 2)),
    /** Luftunterstützung und Fernschläge auf Depots anfordern */
    luft: v.optional(v.boolean()),
    schlag: v.optional(v.boolean()),
    /** Landung: erst einschiffen, wenn wir die Seezone vor der Küste beherrschen */
    erstSee: v.optional(v.boolean()),
    /** Was mit einzelnen Zielen geschehen soll, siehe `umgang.ts`. Was fehlt, bleibt, wie es ist. */
    umgang: v.optional(v.pipe(v.array(v.strictTuple([zelle, zahl(0, 2)])), v.maxLength(20))),
  }),
  /** Ganze Pläne auf einmal: zum Verschieben, Rückgängigmachen und um eine Variante zu übernehmen */
  v.strictObject({ typ: typ("plan.stand"), staende: v.pipe(v.array(planstand), v.minLength(1), v.maxLength(100)) }),
  /** Alle Artillerie der Armeen in Reichweite schießt so lange auf diese Zelle, -1 beendet den Befehl */
  v.strictObject({ typ: typ("armee.feuer"), armeen, ziel: zahl(-1, 1e6), stunden: zahl(1, 1000) }),
  /** Vorgaben für das Gefecht, siehe `src/shared/vorgaben.ts`. Bei Armeen heißt -1: wie die Gruppe. */
  v.strictObject({ typ: typ("armee.vorgabe"), armeen, vorgabe }),
  v.strictObject({ typ: typ("gruppe.vorgabe"), gruppe: nr, vorgabe }),
  /** Operation beginnen: Jede Armee schlägt los, sobald ihre Startbedingung erfüllt ist, frühestens in so vielen Stunden */
  v.strictObject({ typ: typ("angriff.start"), armeen, in: zahl(0, 720) }),
  v.strictObject({ typ: typ("angriff.stopp"), armeen }),
  /** Mehrere Armeen in Phasen führen, je Phase ihre Armeen */
  v.strictObject({ typ: typ("operation.neu"), name: nameSchema, phasen: v.pipe(v.array(armeen), v.minLength(1), v.maxLength(10)) }),
  /** phase zählt ab 0. Eine Nummer mehr legt eine neue Phase an, -1 nimmt die Armeen heraus. */
  v.strictObject({ typ: typ("operation.zuteilen"), operation: nr, armeen, phase: zahl(-1, 9) }),
  /** Wann eine Phase beginnt, siehe `src/shared/operationen.ts` */
  v.strictObject({ typ: typ("operation.beginn"), operation: nr, phase: zahl(0, 9), beginn: v.strictTuple([zahl(0, 3), zahl(0, 720)]) }),
  /** steckt: Kommt eine Phase nicht voran, warten die späteren (0), beginnen trotzdem (1) oder alles hält an (2) */
  v.strictObject({ typ: typ("operation.setzen"), operation: nr, name: v.optional(nameSchema), steckt: v.optional(zahl(0, 2)) }),
  /** Beginnen oder nach einer Pause weitermachen */
  v.strictObject({ typ: typ("operation.start"), operation: nr, in: zahl(0, 720) }),
  v.strictObject({ typ: typ("operation.halt"), operation: nr }),
  /** Eine einzelne Phase sofort beginnen oder anhalten */
  v.strictObject({ typ: typ("operation.phase"), operation: nr, phase: zahl(0, 9), los: v.boolean() }),
  /** Verbündete einladen oder ausladen. Nur, wer die Operation führt. */
  v.strictObject({ typ: typ("operation.einladen"), operation: nr, staat: nr, rein: v.boolean() }),
  /** Als Verbündeter mitmachen, absagen oder aussteigen */
  v.strictObject({ typ: typ("operation.antwort"), operation: nr, dabei: v.boolean() }),
  /**
   * Einsatz in einer Phase planen oder ändern (einsatz: seine Nummer, 0 für neu). art 0 Geschwader, 1 Fernschlag, 2 Flotten.
   * nach: Stunden nach Beginn der Phase, beim Fernschlag die Stunde des Einschlags. auftrag und zone wie bei luft.auftrag und see.auftrag,
   * beim Fernschlag ist auftrag die Zielart. folgt: Armee, mit der die Luftunterstützung zieht, oder 0.
   */
  v.strictObject({
    typ: typ("operation.einsatz"),
    operation: nr,
    phase: zahl(0, 9),
    einsatz: zahl(0, 1e12),
    art: zahl(0, 2),
    nach: zahl(0, 720),
    wer: v.pipe(v.array(nr), v.maxLength(200)),
    auftrag: zahl(0, 7),
    zone: zahl(-1, 5000),
    ziel: zahl(-1, 1e6),
    folgt: zahl(0, 1e12),
    n: v.strictTuple([stueck, stueck, stueck]),
  }),
  v.strictObject({ typ: typ("operation.einsatzweg"), operation: nr, einsatz: nr }),
  /** Abbrechen und auswerten, in der Planung auflösen, nach dem Ende aus der Liste nehmen */
  v.strictObject({ typ: typ("operation.ende"), operation: nr }),
  /** 0 nach Lage, 1 starr, 2 beweglich, 3 hinhaltend */
  v.strictObject({ typ: typ("armee.verteidigung"), armeen, art: zahl(0, 3) }),
  /** Angriffsweise, siehe `angriffsweise.ts`. Mit `zelle` nur für das laufende Gefecht dort. */
  v.strictObject({ typ: typ("armee.weise"), armeen, weise: zahl(0, 4), zelle: v.optional(zelle) }),
  /** Alle Wenn-dann-Befehle einer Armee. scharf: gilt wieder, auch wenn sie schon ausgelöst hat */
  v.strictObject({
    typ: typ("armee.regeln"),
    armee: nr,
    regeln: v.pipe(
      v.array(
        v.strictObject({
          wenn: v.strictTuple([zahl(0, 4), zahl(0, 100), zahl(0, 1e12)]),
          dann: v.strictTuple([zahl(0, 4), zahl(0, 1e12)]),
          scharf: v.boolean(),
        }),
      ),
      v.maxLength(20),
    ),
  }),
  /** Zwei Armeen tauschen ihre Generäle */
  v.strictObject({ typ: typ("general.tauschen"), armeen: v.strictTuple([nr, nr]) }),

  v.strictObject({ typ: typ("gruppe.neu"), name: nameSchema, armeen }),
  /** gruppe 0 = keine Gruppe */
  v.strictObject({ typ: typ("gruppe.zuteilen"), armeen, gruppe: zahl(0, 1e12) }),
  v.strictObject({ typ: typ("gruppe.name"), gruppe: nr, name: nameSchema }),
  v.strictObject({ typ: typ("gruppe.aufloesen"), gruppe: nr }),
  /** Armee am Schwerpunkt (0 = keiner) und wie stark gebündelt wird */
  v.strictObject({ typ: typ("gruppe.schwerpunkt"), gruppe: nr, armee: zahl(0, 1e12), stufe: zahl(0, 2) }),
  v.strictObject({ typ: typ("armee.name"), armee: nr, name: nameSchema }),
  v.strictObject({ typ: typ("armee.neu"), name: nameSchema, brigaden }),
  /** Ihre Brigaden bleiben ohne Armee stehen */
  v.strictObject({ typ: typ("armee.aufloesen"), armee: nr }),

  v.strictObject({ typ: typ("brigade.zuteilen"), brigaden, armee: zahl(0, 1e12) }),
  /** Von Hand führen: Der General lässt diese Brigaden dann in Ruhe */
  v.strictObject({
    typ: typ("brigade.marsch"),
    brigaden,
    ziel: zelle,
    /** An den bisherigen Weg anhängen statt ihn zu ersetzen */
    dann: v.optional(v.boolean()),
    /** Vor der feindlichen Zelle sammeln und erst angreifen, wenn alle da sind, aus möglichst vielen Richtungen */
    zusammen: v.optional(v.boolean()),
    /** Nicht vor dieser Spielstunde angreifen, mit `zusammen`: spätestens dann */
    um: v.optional(zahl(0, 1e7)),
    /** Am Ziel den Platz der müdesten eigenen Brigade übernehmen */
    abloesen: v.optional(v.boolean()),
  }),
  /** anhalten, halten um jeden Preis, aus der Front zurücknehmen */
  v.strictObject({ typ: typ("brigade.befehl"), brigaden, befehl: v.picklist(["anhalten", "halten", "zurueck"]) }),
  /** Eine Nachbarzelle angreifen, ohne nachzurücken */
  v.strictObject({ typ: typ("brigade.stuetzen"), brigaden, ziel: zelle }),
  v.strictObject({ typ: typ("brigade.freigeben"), brigaden }),
  v.strictObject({ typ: typ("brigade.aufstellen"), vorlage: nr, zahl: zahl(1, 50), armee: zahl(0, 1e12) }),
  v.strictObject({ typ: typ("brigade.umruesten"), brigaden, vorlage: nr }),
  v.strictObject({ typ: typ("brigade.aufloesen"), brigaden }),

  /** Neue Vorlage (id 0) oder Änderung einer vorhandenen */
  v.strictObject({
    typ: typ("vorlage.speichern"),
    id: zahl(0, 1e12),
    name: nameSchema,
    /** Infanterie, mechanisiert, Panzer, Artillerie, Aufklärung, Drohnen, Störung */
    bat: v.strictTuple([bat, bat, bat, bat, bat, bat, bat]),
  }),
  v.strictObject({ typ: typ("vorlage.loeschen"), id: nr }),

  v.strictObject({ typ: typ("ruestung.stab"), an: v.boolean() }),
  v.strictObject({ typ: typ("ruestung.linien"), linien: v.pipe(v.array(anteil), v.length(25)) }),
  v.strictObject({ typ: typ("ruestung.aushebung"), stufe: zahl(0, 3) }),
  /** Mobilmachung: 0 Frieden, 1 Vorrang für Rüstung, 2 Kriegswirtschaft, 3 alles für den Krieg */
  v.strictObject({ typ: typ("industrie.mobil"), stufe: zahl(0, 3) }),
  /** Feld 0 bis 5, Einsatz 0 aus bis 3 hoch */
  v.strictObject({ typ: typ("industrie.forschung"), feld: zahl(0, 5), anteil: zahl(0, 3) }),
  /** 0 aufheben, 1 keine Technik, 2 gar kein Handel */
  v.strictObject({ typ: typ("handel.sanktion"), gegen: staatNr, stufe: zahl(0, 2) }),
  v.strictObject({ typ: typ("handel.liefern"), an: staatNr, gut: zahl(0, 24), zahl: zahl(1, 10_000_000) }),

  /** Auftrag: 0 bereit, 1 Luftüberlegenheit, 2 Unterstützung am Boden, 3 Schläge im Hinterland, 4 Schutz. ziel nur für Schläge, sonst -1 */
  v.strictObject({ typ: typ("luft.auftrag"), geschwader: staffeln, auftrag: zahl(0, 4), zone: zahl(-1, 5000), ziel: zahl(-1, 1e6) }),
  /** Auf einen anderen Flugplatz verlegen */
  v.strictObject({ typ: typ("luft.verlegen"), geschwader: staffeln, ort: zelle }),
  v.strictObject({ typ: typ("luft.freigeben"), geschwader: staffeln }),
  /** Wer führt? luft: Geschwader und Luftabwehr, fern: Fernschläge */
  v.strictObject({ typ: typ("luft.stab"), was: v.picklist(["luft", "fern"]), an: v.boolean() }),
  /** Luftabwehr: 0 schießt auf alles, 1 normal, 2 sparsam */
  v.strictObject({ typ: typ("abwehr.feuer"), stufe: zahl(0, 2) }),
  /** Batterien einer Stellung verlegen */
  v.strictObject({ typ: typ("abwehr.verlegen"), stellung: nr, zahl: zahl(1, 100), ort: zelle }),
  /** Batterien aus dem Lager aufstellen: art 0 mittel, 1 weit */
  v.strictObject({ typ: typ("abwehr.aufstellen"), art: zahl(0, 1), zahl: zahl(1, 100), ort: zelle }),
  v.strictObject({ typ: typ("abwehr.freigeben"), stellung: nr }),
  /** Fernschlag: Zielart 0 Depot, 1 Bahn, 2 Flugplatz, 3 Rüstungsbetriebe, 4 Luftabwehr, 5 Hafen, 6 Kraftwerke, 7 Raffinerie. n: Drohnen, Marschflugkörper, ballistische Raketen */
  v.strictObject({ typ: typ("schlag.starten"), ziel: zelle, art: zahl(0, 7), n: v.strictTuple([stueck, stueck, stueck]) }),

  /** Auftrag: 0 im Hafen, 1 Seeherrschaft, 2 Geleit, 3 Blockade, 4 U-Jagd, 5 Landung decken. zone -1 nur für den Hafen */
  v.strictObject({ typ: typ("see.auftrag"), flotten: staffeln, auftrag: zahl(0, 5), zone: zahl(-1, 254) }),
  /** Neuer Heimathafen */
  v.strictObject({ typ: typ("see.verlegen"), flotten: staffeln, hafen: zelle }),
  /** Einsatzbereite Schiffe je Klasse in eine neue Flotte */
  v.strictObject({ typ: typ("see.teilen"), flotte: nr, schiffe: v.strictTuple([stueck, stueck, stueck, stueck, stueck]) }),
  v.strictObject({ typ: typ("see.vereinen"), flotten: staffeln }),
  v.strictObject({ typ: typ("see.name"), flotte: nr, name: nameSchema }),
  v.strictObject({ typ: typ("see.freigeben"), flotten: staffeln }),
  v.strictObject({ typ: typ("see.stab"), an: v.boolean() }),
  /** sperren: eigene Engstellen für Feinde schließen. kaper: auch Handelsschiffe Unbeteiligter beschießen */
  v.strictObject({ typ: typ("see.regel"), was: v.picklist(["sperren", "kaper"]), an: v.boolean() }),

  /** Ultimatum: Nach der Vorlaufzeit beginnt der Krieg */
  v.strictObject({ typ: typ("krieg.erklaeren"), an: staatNr }),
  v.strictObject({ typ: typ("krieg.absagen"), an: staatNr }),
  /** Einem Verbündeten in einem laufenden Krieg beistehen */
  v.strictObject({ typ: typ("krieg.beistehen"), krieg: nr, seite: v.picklist(["a", "b"]) }),
  v.strictObject({ typ: typ("angebot.machen"), art: v.picklist(["pakt", "durchmarsch", "waffenruhe"]), an: staatNr }),
  /** Friedensvertrag, siehe src/shared/vertrag.ts */
  v.strictObject({
    typ: typ("angebot.frieden"),
    an: staatNr,
    vertrag: v.strictObject({
      land: zahl(0, 2),
      regionen: v.pipe(v.array(v.strictTuple([zahl(0, 10_000), staatNr])), v.maxLength(200)),
      zahlt: zahl(-1, 254),
      anteil: zahl(0, 90),
      tage: zahl(0, 5000),
      neutral: zahl(-1, 254),
      handel: v.boolean(),
      ruhe: zahl(0, 10_000),
    }),
  }),
  v.strictObject({ typ: typ("angebot.antworten"), id: nr, ja: v.boolean() }),
  v.strictObject({ typ: typ("angebot.zurueckziehen"), id: nr }),
  v.strictObject({ typ: typ("pakt.kuendigen"), mit: staatNr }),
  v.strictObject({ typ: typ("durchmarsch.entziehen"), wem: staatNr }),
  v.strictObject({ typ: typ("bund.gruenden"), name: nameSchema }),
  v.strictObject({ typ: typ("bund.einladen"), bund: nr, wen: staatNr }),
  /** Aufnahme beantragen, die Mitglieder stimmen ab */
  v.strictObject({ typ: typ("bund.beantragen"), bund: nr }),
  v.strictObject({ typ: typ("bund.stimmen"), antrag: nr, ja: v.boolean() }),
  v.strictObject({ typ: typ("bund.austreten"), bund: nr }),
  /** 0 Selbstverwaltung, 1 Militärverwaltung, 2 harte Hand */
  v.strictObject({ typ: typ("besatzung.verwaltung"), stufe: zahl(0, 2) }),

  v.strictObject({ typ: typ("dienst.stab"), an: v.boolean() }),
  v.strictObject({ typ: typ("dienst.netz"), in: staatNr }),
  v.strictObject({ typ: typ("dienst.abziehen"), netz: nr }),
  /** 0 Strom, 1 Aufklärung, 2 Handel */
  v.strictObject({ typ: typ("dienst.cyber"), netz: nr, art: zahl(0, 2) }),
  v.strictObject({ typ: typ("satellit.stoeren"), gegen: staatNr }),
  v.strictObject({ typ: typ("satellit.abschiessen"), gegen: staatNr }),
  /** Eskalationsleiter. Bedingung: 0 Krieg beenden, 1 Rückzug aus unserem Land, 2 Vormarsch einstellen */
  v.strictObject({ typ: typ("leiter.hoch"), an: staatNr, bedingung: zahl(0, 2) }),
  v.strictObject({ typ: typ("leiter.zurueck"), an: staatNr }),
  /** Atomwaffen nur mit ausdrücklicher zweiter Bestätigung */
  v.strictObject({ typ: typ("atom.einsetzen"), an: staatNr, ziel: zelle, bestaetigt: v.literal(true) }),
  v.strictObject({ typ: typ("atom.gegenschlag"), an: staatNr, bestaetigt: v.literal(true) }),
  v.strictObject({ typ: typ("atom.verzichten"), an: staatNr }),
]);
export type Aktion = v.InferOutput<typeof aktionSchema>;

/** Wer schon ein Konto hat, tritt ohne Namen bei */
export const beitrittSchema = v.strictObject({ code: v.pipe(v.string(), v.maxLength(64)), name: v.optional(nameSchema) });
export const partieSchema = v.strictObject({
  name: nameSchema,
  art: v.picklist(["dauerwelt", "spielabend"]),
  atom: v.optional(v.boolean(), true),
});

/** Nachrichten vom Browser an den Server. */
export const eingangSchema = v.variant("t", [
  v.strictObject({ t: v.literal("aktion"), id: nachrichtId, aktion: aktionSchema }),
  /** Gewünschtes Tempo am Spielabend: 0 = Pause, sonst Stufe aus der Konfiguration */
  v.strictObject({ t: v.literal("tempo"), id: nachrichtId, stufe: zahl(0, 4) }),
  v.strictObject({
    t: v.literal("chat"),
    id: nachrichtId,
    an: v.nullable(spielerId),
    text: v.pipe(v.string(), v.maxLength(4000), sauber, v.minLength(1)),
  }),
]);
