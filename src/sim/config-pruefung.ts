import * as v from "valibot";
import type { SpielConfig } from "../../spiel.config.ts";

const z = (min: number, max: number) =>
  v.pipe(
    v.number("muss eine Zahl sein"),
    v.finite("muss eine endliche Zahl sein"),
    v.minValue(min, (i) => `ist ${i.input}, erlaubt ist ${min} bis ${max}`),
    v.maxValue(max, (i) => `ist ${i.input}, erlaubt ist ${min} bis ${max}`),
  );
const g = (min: number, max: number) => v.pipe(z(min, max), v.integer("muss eine ganze Zahl sein"));

const schema = v.strictObject({
  zeit: v.strictObject({
    start: v.pipe(
      v.string("muss ein Text sein"),
      v.check((s) => /^\d{4}-\d\d-\d\d$/.test(s) && new Date(`${s}T00:00Z`).toJSON()?.slice(0, 10) === s, "muss ein Datum JJJJ-MM-TT sein"),
    ),
    spieltageProStunde: z(0.1, 24),
    nachholStundenProPaket: g(1, 5000),
  }),
  staaten: v.strictObject({ spielerJeStaat: g(1, 10) }),
  grenzen: v.strictObject({
    aktionenProSekunde: z(1, 50),
    aktionenStoss: z(1, 200),
    chatZeichen: g(20, 2000),
    chatBehalten: g(20, 5000),
    hoechstensSpieler: g(1, 200),
    sicherungenBehalten: g(1, 60),
    sendenProSekunde: z(0.2, 10),
    warnungAbSchreibanteil: z(0.1, 1),
  }),
});

/** Liefert alle Fehler als verständliche Sätze. Leere Liste heißt: alles in Ordnung. */
export function pruefeConfig(c: unknown): string[] {
  const r = v.safeParse(schema, c);
  if (r.success) return [];
  return r.issues.map((i) => {
    const pfad = v.getDotPath(i) ?? "Datei";
    const meldung = i.type === "strict_object" ? (i.expected === "never" ? "ist unbekannt (Tippfehler?)" : "fehlt") : i.message;
    return `${pfad}: ${meldung}`;
  });
}

export function verlangeGueltigeConfig(c: SpielConfig): SpielConfig {
  const f = pruefeConfig(c);
  if (f.length) throw new Error(`spiel.config.ts ist ungültig:\n- ${f.join("\n- ")}`);
  return c;
}
