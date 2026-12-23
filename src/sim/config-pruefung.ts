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
/** Liste fester Länge, zum Beispiel ein Wert je Bataillonsart */
const l = <T extends v.GenericSchema<number>>(n: number, wert: T) =>
  v.pipe(
    v.array(wert, "muss eine Liste sein"),
    v.length(n, (i) => `hat ${i.input.length} Werte, es müssen ${n} sein`),
  );

const schema = v.strictObject({
  zeit: v.strictObject({
    start: v.pipe(
      v.string("muss ein Text sein"),
      v.check((s) => /^\d{4}-\d\d-\d\d$/.test(s) && new Date(`${s}T00:00Z`).toJSON()?.slice(0, 10) === s, "muss ein Datum JJJJ-MM-TT sein"),
    ),
    spieltageProStunde: z(0.1, 24),
    nachholStundenProPaket: g(1, 5000),
    dauerweltTage: g(30, 10000),
    abendTage: g(10, 5000),
    abendStufen: l(4, z(0.1, 10)),
    abendSichernSekunden: z(5, 300),
  }),
  staaten: v.strictObject({ spielerJeStaat: g(1, 10) }),
  bataillone: v.strictObject({
    menschen: l(5, g(100, 2000)),
    fahrzeuge: l(5, g(0, 200)),
    panzer: l(5, g(0, 100)),
    geschuetze: l(5, g(0, 100)),
    tonnen: l(5, z(0, 500)),
    breite: l(5, z(0, 10)),
    stabMenschen: g(0, 3000),
    hoechstens: g(3, 20),
    leicht: l(5, g(0, 10)),
    mechanisiert: l(5, g(0, 10)),
    gepanzert: l(5, g(0, 10)),
  }),
  armee: v.strictObject({
    brigadenJeArmee: g(2, 60),
    planStunden: z(1, 1000),
    planVerfallJeStunde: z(0, 1),
    planBonus: z(0, 2),
    zellenJeBrigade: z(0.1, 1),
    bauStart: g(0, 100),
    bauTiefeStart: g(0, 20),
    bauJeTag: g(0, 100),
    bauSofort: z(0, 1),
    bauErobert: z(0, 1),
    besetzenStunden: z(1, 500),
    abloesenUnter: z(0, 1),
    brigadenJeZelle: g(1, 50),
    brigadenJeZelleAngriff: g(1, 50),
    befehlAlleStunden: g(1, 24),
    kmVonFrontAnker: z(50, 5000),
    schwerpunkt: z(0, 20),
    mindestVerhaeltnis: l(3, z(0, 10)),
    mindestOrga: l(3, z(0, 1)),
  }),
  bewegung: v.strictObject({
    kmJeStundeStrasse: z(1, 40),
    fernFaktor: z(0.5, 5),
    bahnFaktor: z(0.5, 10),
    querfeldein: z(0.05, 1),
    feindesland: z(0.05, 1),
    feindNaehe: z(0, 20),
    flussStunden: z(0, 100),
    gelaende: l(9, z(0.05, 1)),
    seeKmJeStunde: z(5, 100),
    seeLadenStunden: z(0, 500),
    seeBrigadenGrund: z(0, 100),
    seeBrigadenJeBillion: z(0, 20),
  }),
  kampf: v.strictObject({
    feuerMensch: l(2, z(0, 1)),
    feuerFahrzeug: l(2, z(0, 1)),
    feuerPanzer: l(2, z(0, 1)),
    feuerGeschuetz: l(2, z(0, 5)),
    verlustMenschen: z(0, 5),
    verlustFahrzeuge: z(0, 1),
    verlustGeschuetze: z(0, 1),
    angreiferOffen: z(0.5, 10),
    deckungEingegraben: z(0, 0.95),
    orgaJeStunde: z(0, 0.5),
    orgaAngriff: z(0, 0.5),
    orgaErholung: z(0, 0.5),
    rueckzugOrga: z(0, 0.9),
    eingrabenStunden: z(1, 2000),
    eingrabenBonus: z(0, 5),
    frontbreite: z(4, 200),
    frontbreiteWeitere: z(0, 200),
    flussAngriff: z(0.1, 1),
    gueteAnteil: z(0, 2),
    gelaende: l(9, z(0.5, 5)),
    platz: l(9, z(0.1, 2)),
    granatenKampf: z(0, 50),
    granatenStellung: z(0, 50),
    verlustJeGranate: z(0, 1),
    granatenJeGeschuetz: g(1, 1000),
    erschoepftAnteil: z(0, 1),
    orgaWirkung: z(0, 1),
    grabVerlustAngriff: z(0, 1),
    rueckzugVerlust: z(0, 1),
    aufDerFlucht: z(0, 1),
    kapitulationAnteil: z(0.1, 1),
  }),
  nachschub: v.strictObject({
    alleStunden: g(1, 24),
    tonnenJeGranate: z(0, 1),
    kampfFaktor: z(1, 10),
    bahnTonnen: z(0, 200000),
    fernTonnen: z(0, 200000),
    strasseTonnen: z(0, 200000),
    querfeldeinTonnen: z(0, 200000),
    kesselZellen: g(0, 2000),
    reichweite: z(5, 500),
    depotAb: g(10000, 10000000),
    auffuellenJeTag: z(0.05, 10),
    vorratTage: z(1, 60),
  }),
  aufklaerung: v.strictObject({
    grund: g(0, 5),
    mitAufklaerern: g(0, 6),
    fehlerNah: z(0, 1),
    fehlerFern: z(0, 1),
    behalten: g(0, 5000),
    lageBonus: z(0, 1),
  }),
  ruestung: v.strictObject({
    landanteil: z(0, 1),
    friedensanteil: z(0, 1),
    kriegswirtschaftTage: z(1, 3000),
    kosten: l(5, z(0.0001, 1000)),
    startLinien: l(5, z(0, 100)),
    anlaufTage: z(1, 1000),
    kaufkraftBezug: z(1000, 500000),
    kaufkraftHoechstens: z(1, 50),
    kaufkraft: z(0, 1),
    startLager: z(0, 5),
  }),
  menschen: v.strictObject({
    aushebung: l(4, z(0, 1000)),
    aushebungKostet: l(4, z(0, 1)),
    ausbildungTage: g(1, 1000),
    brigadeTage: g(1, 1000),
    startReserve: z(0, 5),
    inAufstellung: z(0, 5),
    auffrischenProTag: z(0, 1),
  }),
  diplomatie: v.strictObject({
    vorlaufStunden: g(0, 1000),
    kuendigungStunden: g(0, 5000),
    angebotStunden: g(1, 5000),
    rueckkehrStunden: g(1, 5000),
    ruheTage: g(0, 3000),
  }),
  ki: v.strictObject({
    faengtKriegeAn: v.boolean("muss true oder false sein"),
    kriegslust: z(0, 1),
    angriffAb: z(0.5, 10),
    eiferAngreifer: z(0.1, 2),
    verschiebenAmTag: g(0, 50),
    gegnerJeGrundlast: z(100, 1000000),
    hilfsanteil: z(0, 1),
    frontanteil: z(0.1, 1),
    brigadenJeFrontzelle: z(0.2, 20),
    pausenOrga: z(0, 1),
    friedenswille: z(0, 1),
    bewegungFest: z(0, 100),
    paktBereitschaft: z(0, 1),
    friedenAbTagen: z(0, 3000),
  }),
  wertung: v.strictObject({ verlustGewicht: z(0, 1000) }),
  grenzen: v.strictObject({
    aktionenProSekunde: z(1, 50),
    aktionenStoss: z(1, 200),
    brigadenJeStaat: g(10, 2000),
    armeenJeStaat: g(1, 200),
    vorlagenJeStaat: g(3, 50),
    meldungenJeStaat: g(5, 500),
    chatZeichen: g(20, 2000),
    chatBehalten: g(20, 5000),
    hoechstensSpieler: g(1, 200),
    sicherungenBehalten: g(1, 60),
    sendenProSekunde: z(0.2, 10),
    partienGesamt: g(1, 100),
    partienJeKonto: g(1, 100),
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
