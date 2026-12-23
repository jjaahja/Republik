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
const prozent = zahl(0, 100);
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
  /** Angriffsziel setzen oder streichen (-1) */
  v.strictObject({ typ: typ("armee.ziel"), armee: nr, ziel: zahl(-1, 1e6) }),
  v.strictObject({ typ: typ("armee.los"), armee: nr, los: v.boolean() }),
  v.strictObject({ typ: typ("armee.haltung"), armee: nr, haltung: zahl(0, 2) }),
  v.strictObject({ typ: typ("armee.name"), armee: nr, name: nameSchema }),
  v.strictObject({ typ: typ("armee.neu"), name: nameSchema, brigaden }),
  /** Ihre Brigaden bleiben ohne Armee stehen */
  v.strictObject({ typ: typ("armee.aufloesen"), armee: nr }),

  v.strictObject({ typ: typ("brigade.zuteilen"), brigaden, armee: zahl(0, 1e12) }),
  /** Von Hand führen: Der General lässt diese Brigaden dann in Ruhe */
  v.strictObject({ typ: typ("brigade.marsch"), brigaden, ziel: zelle }),
  v.strictObject({ typ: typ("brigade.freigeben"), brigaden }),
  v.strictObject({ typ: typ("brigade.aufstellen"), vorlage: nr, zahl: zahl(1, 50), armee: zahl(0, 1e12) }),
  v.strictObject({ typ: typ("brigade.umruesten"), brigaden, vorlage: nr }),
  v.strictObject({ typ: typ("brigade.aufloesen"), brigaden }),

  /** Neue Vorlage (id 0) oder Änderung einer vorhandenen */
  v.strictObject({
    typ: typ("vorlage.speichern"),
    id: zahl(0, 1e12),
    name: nameSchema,
    bat: v.strictTuple([zahl(0, 20), zahl(0, 20), zahl(0, 20), zahl(0, 20), zahl(0, 20)]),
  }),
  v.strictObject({ typ: typ("vorlage.loeschen"), id: nr }),

  v.strictObject({ typ: typ("ruestung.stab"), an: v.boolean() }),
  v.strictObject({ typ: typ("ruestung.linien"), linien: v.strictTuple([prozent, prozent, prozent, prozent, prozent]) }),
  v.strictObject({ typ: typ("ruestung.aushebung"), stufe: zahl(0, 3) }),

  /** Ultimatum: Nach der Vorlaufzeit beginnt der Krieg */
  v.strictObject({ typ: typ("krieg.erklaeren"), an: staatNr }),
  v.strictObject({ typ: typ("krieg.absagen"), an: staatNr }),
  /** Einem Verbündeten in einem laufenden Krieg beistehen */
  v.strictObject({ typ: typ("krieg.beistehen"), krieg: nr, seite: v.picklist(["a", "b"]) }),
  v.strictObject({ typ: typ("angebot.machen"), art: v.picklist(["pakt", "durchmarsch", "waffenruhe"]), an: staatNr }),
  v.strictObject({ typ: typ("angebot.antworten"), id: nr, ja: v.boolean() }),
  v.strictObject({ typ: typ("angebot.zurueckziehen"), id: nr }),
  v.strictObject({ typ: typ("pakt.kuendigen"), mit: staatNr }),
  v.strictObject({ typ: typ("durchmarsch.entziehen"), wem: staatNr }),
]);
export type Aktion = v.InferOutput<typeof aktionSchema>;

/** Wer schon ein Konto hat, tritt ohne Namen bei */
export const beitrittSchema = v.strictObject({ code: v.pipe(v.string(), v.maxLength(64)), name: v.optional(nameSchema) });
export const partieSchema = v.strictObject({ name: nameSchema, art: v.picklist(["dauerwelt", "spielabend"]) });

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
