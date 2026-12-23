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

export const aktionSchema = v.variant("typ", [
  /** Führung eines Staats übernehmen oder abgeben (null) */
  v.strictObject({ typ: v.literal("staat"), staat: v.nullable(v.pipe(v.string(), v.regex(/^[A-Z]{3}$/))) }),
]);
export type Aktion = v.InferOutput<typeof aktionSchema>;

export const beitrittSchema = v.strictObject({ code: v.pipe(v.string(), v.maxLength(64)), name: nameSchema });

/** Nachrichten vom Browser an den Server. */
export const eingangSchema = v.variant("t", [
  v.strictObject({ t: v.literal("aktion"), id: nachrichtId, aktion: aktionSchema }),
  v.strictObject({
    t: v.literal("chat"),
    id: nachrichtId,
    an: v.nullable(spielerId),
    text: v.pipe(v.string(), v.maxLength(4000), sauber, v.minLength(1)),
  }),
]);
