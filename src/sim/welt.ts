/** Neue Welt nahe am Gleichgewicht anlegen. */
import {
  bevoelkerung,
  buche,
  type C,
  firmenkonto,
  gruppenkonto,
  jeBranche,
  nachricht,
  STAAT,
  tickMs,
  VERRECHNUNG,
  ZB,
  FB,
  TREUHAND,
  zwischen,
} from "./basis.ts";
import { lagerziel, neueFirma } from "./firma.ts";
import { reserve } from "./fluss.ts";
import { BRANCHEN, type JeBranche, type Zustand } from "./typen.ts";

export const SCHEMA = 2;

export function neueWelt(c: C, o: { seed: number; jetzt: number; erwarteteSpieler: number }): Zustand {
  const lohn = Math.round(c.arbeitsmarkt.startlohnTaler * 100);
  const alpha = c.produktion.maschinenAnteil;
  const k0 = c.produktion.maschinenProKopf;
  const grundpreis = jeBranche((b) => Math.round(c.branchen[b].grundpreisTaler * 100));
  // Ausstoß so, dass Löhne beim Startlohn den eingestellten Anteil am Grundpreis haben
  const ausstoss = jeBranche((b) => lohn / (c.produktion.lohnanteil * grundpreis[b]) / k0 ** alpha);
  const n = c.bevoelkerung.grundstock + c.bevoelkerung.proAktivemSpieler * o.erwarteteSpieler;
  const jeZweig = c.kiFirmen.proBranche + Math.round(o.erwarteteSpieler / c.kiFirmen.spielerJeZusatzfirma);

  // Löhne, Preise und Mengen, die zusammenpassen: kurze Fixpunktrechnung statt Einschwingen
  const arbeitskraefte = n * (1 - c.arbeitsmarkt.normaleArbeitslosigkeit);
  let k = k0; // Maschinen je Kopf, die sich beim Startlohn lohnen
  const y = (b: keyof JeBranche<number>) => ausstoss[b] * k ** alpha; // Stück je Kopf und Monat
  let preis = { ...grundpreis };
  let konsum = arbeitskraefte * lohn * 1.4;
  let kopf = jeBranche(() => arbeitskraefte / 4);
  for (let i = 0; i < 80; i++) {
    preis = jeBranche((b) => {
      const eps = c.branchen[b].preiselastizitaet;
      const eta = eps - (eps - c.nachfrage.branchenElastizitaet) / jeZweig;
      const gk = lohn / ((1 - alpha) * y(b)) + c.branchen[b].energieProStueck * preis.energie;
      return (gk * eta) / (eta - 1);
    });
    k = ((alpha / (1 - alpha)) * lohn) / (preis.technik * c.bauen.maschineTechnik * (c.produktion.verschleissProMonat + 0.01));
    const bedarf = jeBranche((b) => c.branchen[b].grundbedarfProKopf * n * preis[b]);
    const fest = Math.min(
      0.7 * konsum,
      BRANCHEN.reduce((a, b) => a + bedarf[b], 0),
    );
    const g = jeBranche((b) => c.branchen[b].ausgabenanteil * (preis[b] / grundpreis[b]) ** (1 - c.nachfrage.branchenElastizitaet));
    const gs = BRANCHEN.reduce((a, b) => a + g[b], 0);
    const menge = jeBranche((b) => (bedarf[b] + ((konsum - fest) * g[b]) / gs) / preis[b]);
    for (const b of BRANCHEN) menge.energie += b === "energie" ? 0 : menge[b] * c.branchen[b].energieProStueck;
    menge.technik += arbeitskraefte * k * c.produktion.verschleissProMonat * c.bauen.maschineTechnik;
    kopf = jeBranche((b) => menge[b] / y(b));
    const summe = BRANCHEN.reduce((a, b) => a + kopf[b], 0);
    konsum *= (arbeitskraefte / summe) ** 0.7;
  }

  const z: Zustand = {
    schema: SCHEMA,
    seed: o.seed >>> 0,
    rng: o.seed >>> 0,
    rngRundung: (o.seed ^ 0x9e3779b9) >>> 0,
    zaehler: 0,
    jetzt: o.jetzt,
    monat: 0,
    naechsterTick: (Math.floor(o.jetzt / tickMs(c)) + 1) * tickMs(c),
    tick: 0,
    tempo: null,
    basis: { lohn, preise: preis, ausstoss, alpha, ausstattung: k, konsumProKopf: konsum / n },
    konten: { [ZB]: 0, [FB]: 0, [STAAT]: 0, [TREUHAND]: 0, [VERRECHNUNG]: 0 },
    abgeschrieben: 0,
    kreditstand: 0,
    gruppen: [],
    firmen: {},
    spieler: {},
    angebote: {},
    anfragen: {},
    ausschreibungen: {},
    lieferungen: [],
    bauten: [],
    markt: jeBranche((b) => ({
      preis: preis[b],
      nachfrage: kopf[b] * y(b),
      unbedient: 0,
      gewerbe: 0,
      kleingewerbe: 0.02,
      konzentration: 1 / jeZweig,
    })),
    lohnschnitt: lohn,
    konsum,
    konsumTick: 0,
    pleiten: 0,
    gruendungen: 0,
    aufgaben: 0,
    nachrichten: [],
    verlauf: [],
    verlaufTag: [],
  };

  // Haushalte: Einkommen entspricht dem Konsum, Reserve entspricht dem Wunsch
  const ls = c.bevoelkerung.gruppen.reduce((a, g) => a + g.anteil * g.lohnfaktor, 0);
  const gewinn = konsum - arbeitskraefte * lohn * (1 - c.staat.lohnsteuer);
  c.bevoelkerung.gruppen.forEach((g, i) => {
    const einkommen =
      (arbeitskraefte * lohn * (1 - c.staat.lohnsteuer) * g.anteil * g.lohnfaktor) / ls +
      Math.max(0, gewinn) * (0.5 * g.gewinnanteil + 0.5 * g.anteil);
    z.gruppen.push({ zahl: Math.round(n * g.anteil), einkommen, zufluss: 0 });
    z.konten[gruppenkonto(i)] = 0;
    buche(z, ZB, gruppenkonto(i), einkommen * c.nachfrage.sparpufferMonate, "einlage");
  });
  for (const g of z.gruppen) g.zufluss = 0;
  buche(z, ZB, STAAT, bevoelkerung(z) * lohn * c.staat.reserveMonate, "einlage");

  for (const b of BRANCHEN) {
    const gewichte = Array.from({ length: jeZweig }, () => zwischen(z, 0.7, 1.3));
    const summe = gewichte.reduce((a, x) => a + x, 0);
    for (const w of gewichte) {
      const koepfe = (kopf[b] * w) / summe;
      const f = neueFirma(z, {
        branche: b,
        besitzer: null,
        maschinen: koepfe * k,
        personal: Math.max(1, Math.round(koepfe)),
        preis: preis[b] * zwischen(z, 0.98, 1.02),
        lohn: lohn * zwischen(z, 0.98, 1.02),
      });
      f.stamm = w / summe;
      f.lager = f.erwartet * lagerziel(c, b);
      // Reserve plus der Überschuss, bei dem Ausschüttung und Gewinn gleich groß sind
      const gewinnImMonat =
        koepfe *
        (y(b) * (preis[b] - c.branchen[b].energieProStueck * preis.energie) -
          lohn -
          k * c.produktion.verschleissProMonat * c.bauen.maschineTechnik * preis.technik);
      buche(
        z,
        ZB,
        firmenkonto(f.id),
        reserve(z, c, f) + Math.max(0, gewinnImMonat) / Math.max(0.05, c.kiFirmen.gewinnausschuettung),
        "einlage",
      );
      f.strom = {};
    }
  }
  nachricht(z, "welt", `Die Republik ${c.land.name} ist gegründet. ${bevoelkerung(z)} Menschen suchen Arbeit, Waren und ihr Glück.`);
  return z;
}

/** Versionierte Datenmigrationen. Jede hebt einen gespeicherten Zustand um genau eine Version. */
const MIGRATIONEN: Record<number, (z: Record<string, unknown>) => void> = {
  // 2: Die Zentralbank gleicht Förderkredite aus und braucht dafür deren geglätteten Stand
  1: (z) => {
    z.kreditstand = -((z.konten as Record<string, number>)[FB] ?? 0);
  },
};

export function migriere(roh: unknown): Zustand {
  if (!roh || typeof roh !== "object") throw new Error("Kein gültiger Spielstand.");
  const z = roh as Record<string, unknown>;
  if (typeof z.schema !== "number") throw new Error("Dem Spielstand fehlt die Versionsnummer.");
  if (z.schema > SCHEMA) throw new Error(`Der Spielstand (Version ${z.schema}) ist neuer als dieses Programm (Version ${SCHEMA}).`);
  while ((z.schema as number) < SCHEMA) {
    const m = MIGRATIONEN[z.schema as number];
    if (!m) throw new Error(`Keine Migration von Version ${z.schema}.`);
    m(z);
    z.schema = (z.schema as number) + 1;
  }
  return z as unknown as Zustand;
}
