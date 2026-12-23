/** Alle Spielaktionen mit Schema. Was hier nicht durchkommt, erreicht die Simulation nie. */
import * as v from "valibot";

const GELD_MAX = 1e13;
const geld = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(GELD_MAX));
const preis = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(1e10));
const menge = v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(1e9));
const positiv = v.pipe(menge, v.minValue(0.01));
const id = v.pipe(v.string(), v.regex(/^[a-z]\d{1,12}$/));
const branche = v.picklist(["nahrung", "energie", "technik", "luxus"]);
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
const notiz = v.pipe(v.string(), v.maxLength(1000), sauber, v.maxLength(140));

const paket = v.strictObject({
  geld,
  gueter: v.strictObject({
    nahrung: v.optional(menge),
    energie: v.optional(menge),
    technik: v.optional(menge),
    luxus: v.optional(menge),
  }),
  anteil: v.nullable(v.strictObject({ firma: id, bp: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4900)) })),
});

export const aktionSchema = v.variant("typ", [
  v.strictObject({ typ: v.literal("gruenden"), name: nameSchema, branche }),
  v.strictObject({ typ: v.literal("preis"), preis }),
  v.strictObject({ typ: v.literal("lohn"), lohn: preis }),
  v.strictObject({ typ: v.literal("stellen"), ziel: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(100000)) }),
  v.strictObject({
    typ: v.literal("automatik"),
    preis: v.optional(v.boolean()),
    lohn: v.optional(v.boolean()),
    stellen: v.optional(v.boolean()),
    wartung: v.optional(v.boolean()),
  }),
  v.strictObject({ typ: v.literal("quote"), quote: v.pipe(v.number(), v.minValue(0), v.maxValue(1)) }),
  v.strictObject({
    typ: v.literal("bauen"),
    art: v.picklist(["maschine", "anlage", "lager"]),
    anzahl: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(500)),
  }),
  v.strictObject({ typ: v.literal("forschen"), art: v.picklist(["verfahren", "qualitaet"]) }),
  v.strictObject({ typ: v.literal("werben"), betrag: v.pipe(geld, v.minValue(100)) }),
  v.strictObject({ typ: v.literal("kreditAufnehmen"), betrag: v.pipe(geld, v.minValue(100)) }),
  v.strictObject({ typ: v.literal("kreditTilgen"), betrag: v.pipe(geld, v.minValue(1)) }),
  v.strictObject({ typ: v.literal("entnehmen"), betrag: v.pipe(geld, v.minValue(1)) }),
  v.strictObject({ typ: v.literal("einlegen"), betrag: v.pipe(geld, v.minValue(1)) }),
  v.strictObject({ typ: v.literal("anfrageAnnehmen"), id }),
  v.strictObject({ typ: v.literal("anfrageAblehnen"), id }),
  v.strictObject({ typ: v.literal("anfrageGegenangebot"), id, preis }),
  v.strictObject({ typ: v.literal("bieten"), id, preis }),
  v.strictObject({ typ: v.literal("einkaufen"), firma: id, menge: positiv }),
  v.strictObject({
    typ: v.literal("angebot"),
    an: v.nullable(id),
    gibt: paket,
    will: paket,
    notiz,
    bezug: v.nullable(id),
  }),
  v.strictObject({ typ: v.literal("angebotAnnehmen"), id }),
  v.strictObject({ typ: v.literal("angebotAblehnen"), id }),
  v.strictObject({ typ: v.literal("angebotZurueck"), id }),
  v.strictObject({ typ: v.literal("aufgeben") }),
  v.strictObject({ typ: v.literal("wohnung"), stufe: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(50)) }),
  v.strictObject({
    typ: v.literal("ziel"),
    art: v.picklist(["vermoegen", "beschaeftigte", "marktanteil", "ruf", "wohnung"]),
    wert: v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(1e15)),
  }),
  v.strictObject({ typ: v.literal("zielEntfernen"), nummer: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(10)) }),
]);
export type Aktion = v.InferOutput<typeof aktionSchema>;

export const beitrittSchema = v.strictObject({
  code: v.pipe(v.string(), v.maxLength(64)),
  name: nameSchema,
  herkunft: v.picklist(["erbe", "oekonom"]),
});

/** Nachrichten vom Browser an den Server. */
export const eingangSchema = v.variant("t", [
  v.strictObject({ t: v.literal("aktion"), id: v.pipe(v.string(), v.regex(/^[\w-]{8,64}$/)), aktion: aktionSchema }),
  v.strictObject({
    t: v.literal("chat"),
    id: v.pipe(v.string(), v.regex(/^[\w-]{8,64}$/)),
    an: v.nullable(id),
    text: v.pipe(v.string(), v.maxLength(4000), sauber, v.minLength(1)),
  }),
  v.strictObject({
    t: v.literal("kosten"),
    art: v.picklist(["maschine", "anlage", "lager"]),
    anzahl: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(500)),
  }),
]);
export type Eingang = v.InferOutput<typeof eingangSchema>;
export { v };
