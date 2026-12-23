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
const text = v.pipe(v.string("muss ein Text sein"), v.minLength(1, "darf nicht leer sein"));
const ja = v.boolean("muss true oder false sein");

const branche = v.strictObject({
  name: text,
  einheit: text,
  mehrzahl: text,
  grundpreisTaler: z(0.1, 1e6),
  ausgabenanteil: z(0.001, 1),
  grundbedarfProKopf: z(0, 1e6),
  preiselastizitaet: z(1.1, 20),
  verderbProMonat: z(0, 5),
  energieProStueck: z(0, 1000),
});
const jeBranche = <T extends v.GenericSchema>(s: T) => v.strictObject({ nahrung: s, energie: s, technik: s, luxus: s });

const schema = v.strictObject({
  zeit: v.strictObject({ spielmonateProTag: z(0.5, 60), tickMinuten: z(1, 60), nachholTicksProPaket: g(1, 500) }),
  land: v.strictObject({ name: text, waehrung: text, waehrungKurz: text }),
  start: v.strictObject({
    startkapitalTaler: z(1000, 1e7),
    maschinen: z(1, 1000),
    beschaeftigte: g(0, 1000),
    lagerMonate: z(0, 2),
    alterJahre: z(18, 60),
    neugruendungSperreMonate: z(0, 120),
    preisabschlag: z(-0.5, 0.5),
  }),
  herkunft: v.strictObject({ erbeZusatzkapital: z(0, 3), oekonomGenauigkeit: z(0, 1) }),
  bevoelkerung: v.strictObject({
    grundstock: z(50, 5000),
    proAktivemSpieler: z(0, 1000),
    aktivTage: z(1, 60),
    anpassungProMonat: z(0, 1),
    gruppen: v.pipe(
      v.array(v.strictObject({ name: text, anteil: z(0.01, 1), lohnfaktor: z(0.05, 20), gewinnanteil: z(0, 1) })),
      v.length(3, "muss genau drei Gruppen enthalten"),
    ),
  }),
  nachfrage: v.strictObject({
    sparpufferMonate: z(0.2, 24),
    pufferTempo: z(0.01, 2),
    einkommensgewoehnung: z(0.02, 5),
    branchenElastizitaet: z(1.01, 5),
    laufkundschaft: z(0, 1),
    stammkundenTempo: z(0.05, 50),
    qualitaetsWirkung: z(0, 5),
    groessenWirkung: z(0, 1),
    ausweichAnteil: z(0, 1),
  }),
  kleingewerbe: v.strictObject({ gewicht: z(0, 1), preisaufschlag: z(1, 5) }),
  produktion: v.strictObject({
    maschinenAnteil: z(0.1, 0.6),
    lohnanteil: z(0.3, 0.9),
    maschinenProKopf: z(1, 50),
    verschleissProMonat: z(0, 0.2),
    lagerMonate: z(0.05, 6),
  }),
  branchen: jeBranche(branche),
  arbeitsmarkt: v.strictObject({
    startlohnTaler: z(100, 1e5),
    matching: z(0.1, 20),
    lohnElastizitaet: z(0, 15),
    kuendigungProMonat: z(0, 0.5),
    entlassungstempo: z(0.1, 50),
    abfindungMonate: z(0, 12),
    mindestlohnTaler: z(0, 1e5),
    normaleArbeitslosigkeit: z(0.01, 0.3),
    lohnkurve: z(0, 1),
  }),
  staat: v.strictObject({
    lohnsteuer: z(0, 0.9),
    gewinnsteuer: z(0, 0.9),
    arbeitslosengeld: z(0, 1),
    reserveMonate: z(0, 5),
    ausschreibungen: ja,
    preisdeckelTaler: jeBranche(z(0, 1e6)),
  }),
  zentralbank: v.strictObject({
    aktiv: ja,
    zielInflationProJahr: z(-0.05, 0.2),
    reaktion: z(0, 2),
    preisreaktion: z(0, 2),
    kreditausgleich: z(0, 1),
    hoechstanteilProMonat: z(0, 0.5),
  }),
  kredit: v.strictObject({
    grundrahmenTaler: z(0, 1e7),
    anteilAmEigenkapital: z(0, 5),
    zinsProJahr: z(0, 1),
    laufzeitMonate: z(1, 240),
    tilgungsfreiMonate: z(0, 24),
  }),
  bauen: v.strictObject({
    maschineTechnik: z(1, 1000),
    maschineGrundMinuten: z(0, 1440),
    maschineMinutenJeStueck: z(0, 1440),
    anlageMaschinen: g(2, 1000),
    anlageRabatt: z(0, 0.8),
    anlageStunden: z(0.1, 240),
    lagerTechnik: z(1, 1000),
    lagerWirktWieMaschinen: z(1, 1000),
    lagerMinuten: z(0, 1440),
    hoechstensGleichzeitig: g(1, 50),
  }),
  forschung: v.strictObject({
    grundkostenTaler: z(10, 1e7),
    kostenFaktor: z(1, 5),
    grundMinuten: z(1, 10000),
    dauerFaktor: z(1, 5),
    hoechstStunden: z(1, 240),
    verfahrenSchritt: z(0, 1),
    qualitaetSchritt: z(0, 1),
    veraltenProMonat: z(0, 0.2),
  }),
  werbung: v.strictObject({ wirkung: z(0, 2), vergessenProMonat: z(0, 1), hoechstMarke: z(1, 10) }),
  extras: v.strictObject({
    kantineKoerbeJeKopf: z(1, 500),
    kantineLohnwirkung: z(0, 1),
    geschenkeAnteilUmsatz: z(0.001, 0.2),
    geschenkeMarkenschutz: z(0, 1),
  }),
  grosskunden: v.strictObject({
    proStunde: z(0, 60),
    hoechstensOffen: g(0, 20),
    mengeMin: z(0.001, 2),
    mengeMax: z(0.001, 2),
    grenzeMin: z(0.2, 3),
    grenzeMax: z(0.2, 3),
    gewoehnung: z(0, 1),
    offenMinuten: z(1, 10000),
    liefertempo: z(1, 20),
    lieferMinuten: z(1, 10000),
    vertragsstrafe: z(0, 1),
  }),
  ausschreibung: v.strictObject({
    proStunde: z(0, 60),
    dauerMinuten: z(1, 1000),
    verlaengerungSekunden: z(0, 600),
    anteilStaatskasse: z(0.001, 1),
    mengeMonate: z(0.01, 3),
    hoechstpreis: z(0.5, 5),
    mindestschritt: z(0, 0.5),
    lieferMinuten: z(1, 10000),
  }),
  handel: v.strictObject({
    angebotStunden: z(0.1, 240),
    hoechstensOffen: g(1, 100),
    hoechstVerkaufAnteile: z(0, 0.49),
  }),
  kiFirmen: v.strictObject({
    proBranche: g(1, 20),
    spielerJeZusatzfirma: z(1, 100),
    hoechstensProBranche: g(1, 50),
    entscheidungProTick: z(0.01, 1),
    produktivitaetsSchock: z(0, 0.3),
    preisschritt: z(0.001, 0.5),
    investitionstempo: z(0, 1),
    gewinnausschuettung: z(0, 1),
    gruendungAbKonzentration: z(0.05, 1),
    gruendungAbKnappheit: z(0, 1),
    aufgabeNachMonaten: z(0, 240),
    aufgabeProMonat: z(0, 1),
    pleiteNachMonaten: z(0.05, 12),
  }),
  ruf: v.strictObject({
    start: z(0, 100),
    abschluss: z(0, 20),
    bruch: z(0, 100),
    lohnausfall: z(0, 100),
    normalisierungProMonat: z(0, 1),
  }),
  wohnen: v.pipe(
    v.array(v.strictObject({ name: text, preisTaler: z(0, 1e10), unterhaltTaler: z(0, 1e9), ruf: z(0, 50) })),
    v.minLength(1, "braucht mindestens eine Stufe"),
  ),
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
  if (!r.success) {
    return r.issues.map((i) => {
      const pfad = v.getDotPath(i) ?? "Datei";
      const meldung = i.type === "strict_object" ? (i.expected === "never" ? "ist unbekannt (Tippfehler?)" : "fehlt") : i.message;
      return `${pfad}: ${meldung}`;
    });
  }
  const f: string[] = [];
  const d = r.output;
  const summe = (n: number[]) => n.reduce((a, x) => a + x, 0);
  if (Math.abs(summe(d.bevoelkerung.gruppen.map((x) => x.anteil)) - 1) > 1e-6)
    f.push("bevoelkerung.gruppen: Die Werte von anteil müssen zusammen 1 ergeben");
  if (Math.abs(summe(d.bevoelkerung.gruppen.map((x) => x.gewinnanteil)) - 1) > 1e-6)
    f.push("bevoelkerung.gruppen: Die Werte von gewinnanteil müssen zusammen 1 ergeben");
  for (const [k, b] of Object.entries(d.branchen))
    if (b.preiselastizitaet <= d.nachfrage.branchenElastizitaet)
      f.push(`branchen.${k}.preiselastizitaet: muss größer sein als nachfrage.branchenElastizitaet`);
  if (d.grosskunden.mengeMin > d.grosskunden.mengeMax) f.push("grosskunden.mengeMin: darf nicht über mengeMax liegen");
  if (d.grosskunden.grenzeMin > d.grosskunden.grenzeMax) f.push("grosskunden.grenzeMin: darf nicht über grenzeMax liegen");
  if (d.wohnen[0]?.preisTaler !== 0) f.push("wohnen: Die erste Stufe muss kostenlos sein");
  return f;
}

export function verlangeGueltigeConfig(c: SpielConfig): SpielConfig {
  const f = pruefeConfig(c);
  if (f.length) throw new Error(`spiel.config.ts ist ungültig:\n- ${f.join("\n- ")}`);
  return c;
}
