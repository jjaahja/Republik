/**
 * Sichtrechte. Alles, was ein Browser je bekommt, entsteht hier.
 * Neue Felder werden einzeln aufgeführt, nie ganze Objekte durchgereicht.
 */
import { baubedarf, forschungsdauer, kreditrahmen, startkapital, zielstand } from "./aktionen.ts";
import {
  alleFirmen,
  arbeitslosenquote,
  bevoelkerung,
  type C,
  eigenkapital,
  firmenkonto,
  fremdanteil,
  grenzkosten,
  heute,
  jeBranche,
  kapazitaet,
  lagerplatz,
  monateProMs,
  preisniveau,
  privatkonto,
  saldo,
  tickMs,
  vermoegen,
} from "./basis.ts";
import { forschungskosten, kostenAmMarkt, marktanteil, mindestlohn, preisdeckel, wunschpreis } from "./firma.ts";
import { gefuehlterLohn, geschenkeProMonat, groesse, type MarktRechnung, reserve } from "./fluss.ts";
import { beschreibePaket } from "./handel.ts";
import { hoechstesGebot } from "./auftraege.ts";
import type { Firma, JeBranche, Paket, Spieler, Strom, Zustand } from "./typen.ts";

/** Grobe Stufe 1-2-5-10, damit Fremde nur die Größenordnung sehen. */
export function stufe(x: number): number {
  if (!(x > 0)) return 0;
  const p = 10 ** Math.floor(Math.log10(x));
  const v = x / p;
  return Math.round((v >= 5 ? 5 : v >= 2 ? 2 : 1) * p * 1000) / 1000;
}
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Nachfrage pro Monat zum heutigen Preis, auch direkt nach einer Preisänderung. */
function nachfrageJetzt(z: Zustand, c: C, r: MarktRechnung, f: Firma): number {
  const i = r.firmen.indexOf(f);
  if (i < 0) return 0;
  const anteil = r.anteile[i] ?? 0;
  const hh = (r.ausgaben.reduce((a, x) => a + x, 0) * anteil) / f.preis;
  const kgPreis = (c.kleingewerbe.preisaufschlag * z.basis.preise[f.branche] * z.lohnschnitt) / z.basis.lohn;
  const summe = r.firmen.reduce((a, x, k) => a + (r.anteile[k] ?? 0) / x.preis, r.kleingewerbe / kgPreis);
  return hh + (z.markt[f.branche].gewerbe * anteil) / f.preis / summe;
}

function erklaereAbsatz(z: Zustand, c: C, r: MarktRechnung, f: Firma, jetzt: number) {
  const a = f.ref;
  if (!a || a.absatz <= 0 || jetzt <= 0) return null;
  const ln = (x: number, y: number) => (x > 0 && y > 0 ? Math.log(x / y) : 0);
  const teile = [
    { grund: "markt", wert: ln(z.markt[f.branche].nachfrage, a.markt) },
    { grund: "preis", wert: -c.branchen[f.branche].preiselastizitaet * ln(f.preis, a.preis) },
    { grund: "qualitaet", wert: c.nachfrage.qualitaetsWirkung * ln(f.qualitaet, a.qualitaet) },
    { grund: "marke", wert: ln(f.marke, a.marke) },
    { grund: "groesse", wert: ln(groesse(f, c), a.groesse) },
    { grund: "verlass", wert: ln(Math.max(0.05, f.verlass), Math.max(0.05, a.verlass)) },
    { grund: "konkurrenz", wert: -ln(r.gewichtssumme, a.konkurrenz) },
  ];
  const gesamt = ln(jetzt, a.absatz);
  teile.push({ grund: "stammkunden", wert: gesamt - teile.reduce((s, x) => s + x.wert, 0) });
  return {
    seit: a.zeit,
    vorher: Math.round(a.absatz),
    jetzt: Math.round(jetzt),
    teile: teile.map((t) => ({ grund: t.grund, prozent: r2(t.wert * 100) })),
  };
}

function gutachten(z: Zustand, c: C, f: Firma, s: Spieler) {
  // Schätzfehler: je Stunde fest, damit wiederholtes Nachsehen nichts verrät
  let h = 2166136261;
  for (const ch of `${s.id}${f.id}${Math.floor(z.jetzt / 3_600_000)}${z.seed}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const fehler = 1 + ((h % 2001) / 1000 - 1) * c.herkunft.oekonomGenauigkeit;
  const eps = c.branchen[f.branche].preiselastizitaet;
  const eta = eps - (eps - c.nachfrage.branchenElastizitaet) * marktanteil(z, f);
  return { elastizitaet: r2(eta * fehler), preis: Math.round(wunschpreis(z, c, f, marktanteil(z, f)) * (1 + (fehler - 1) / 2)) };
}

const stromKopie = (s: Strom | null) => (s ? { ...s } : null);

function firmaAnsicht(z: Zustand, c: C, s: Spieler, f: Firma, maerkte: JeBranche<MarktRechnung>) {
  const konto = firmenkonto(f.id);
  const r = maerkte[f.branche];
  const nachfrage = nachfrageJetzt(z, c, r, f);
  const kap = kapazitaet(z, f);
  const platz = lagerplatz(z, c, f);
  const produktion = f.lager >= platz * 0.995 ? Math.min(kap, Math.max(f.erwartet, nachfrage)) : kap;
  const absatz = f.lager > nachfrage * 0.002 ? nachfrage : Math.min(nachfrage, produktion);
  const energie = produktion * c.branchen[f.branche].energieProStueck * (f.vorrat.energie > 0 ? 0 : z.markt.energie.preis);
  const loehne = f.personal * f.lohn;
  const wartung = f.auto.wartung ? f.maschinen * c.produktion.verschleissProMonat * c.bauen.maschineTechnik * z.markt.technik.preis : 0;
  const zins = (f.kredit.rest * c.kredit.zinsProJahr) / 12;
  const tilgung = z.monat >= f.kredit.ab ? f.kredit.tilgung : 0;
  const umsatz = absatz * f.preis;
  const verderb = f.lager * c.branchen[f.branche].verderbProMonat;
  const bauart = (["maschine", "anlage", "lager"] as const).map((art) => {
    const b = baubedarf(c, art, 1);
    return { art, technik: b.technik, dauer: b.ms, kosten: kostenAmMarkt(z, c, f, "technik", b.technik).kosten };
  });
  return {
    id: f.id,
    name: f.name,
    branche: f.branche,
    gegruendet: f.gegruendet,
    kasse: saldo(z, konto),
    preis: f.preis,
    lohn: f.lohn,
    personal: f.personal,
    ziel: f.ziel,
    maschinen: r2(f.maschinen),
    lagerhallen: f.lagerhallen,
    lager: r2(f.lager),
    lagerplatz: Math.round(platz),
    vorrat: jeBranche((b) => r2(f.vorrat[b])),
    verfahren: r3(f.verfahren),
    qualitaet: r3(f.qualitaet),
    marke: r3(f.marke),
    verlass: r3(f.verlass),
    auto: { ...f.auto },
    quote: f.quote,
    reserve: Math.round(reserve(z, c, f)),
    rueckstand: r3(f.rueckstand),
    kredit: {
      rest: f.kredit.rest,
      tilgung: f.kredit.tilgung,
      beginn: Math.max(0, r2(f.kredit.ab - z.monat)),
      rahmen: kreditrahmen(z, c, f),
    },
    eigenkapital: Math.round(eigenkapital(z, c, f)),
    grenzkosten: Math.round(grenzkosten(z, c, f, Math.max(f.erwartet, 0.01))),
    marktanteil: r3(marktanteil(z, f)),
    kantine: { aktiv: f.vorrat.nahrung > 0, proMonat: Math.round(f.personal * c.extras.kantineKoerbeJeKopf) },
    geschenke: { aktiv: f.vorrat.luxus > 0, proMonat: r2(geschenkeProMonat(z, c, f)) },
    lohnwirkung: r3(gefuehlterLohn(f, c) / z.lohnschnitt),
    /** Raten pro Monat, daraus rechnet der Browser Kunden und Kasse zwischen zwei Aktualisierungen hoch */
    raten: {
      nachfrage: r2(nachfrage),
      absatz: r2(absatz),
      produktion: r2(produktion),
      kapazitaet: r2(kap),
      verderb: r2(verderb),
      umsatz: Math.round(umsatz),
      loehne: Math.round(loehne),
      energie: Math.round(energie),
      wartung: Math.round(wartung),
      zins: Math.round(zins),
      tilgung,
      gewinn: Math.round(umsatz - loehne - energie - wartung - zins),
    },
    gesellschafter: [
      { name: s.name, bp: 10000 - fremdanteil(f) },
      ...Object.entries(f.anteile).map(([id, bp]) => ({ name: z.firmen[id]?.name ?? "?", bp })),
    ],
    beteiligungen: alleFirmen(z)
      .filter((x) => x.anteile[f.id])
      .map((x) => ({ firma: x.id, name: x.name, bp: x.anteile[f.id] ?? 0 })),
    forschung: f.forschung ? { ...f.forschung } : null,
    forschungsangebot: (["verfahren", "qualitaet"] as const).map((art) => ({
      art,
      stufe: f.stufen[art],
      kosten: forschungskosten(z, c, f, art),
      dauer: Math.round(forschungsdauer(c, f.stufen[art])),
    })),
    werbung: { kampagnen: f.kampagnen, vorschlag: Math.round(Math.max(heute(z, c, 300), f.erwartet * f.preis * 0.1) / 100) * 100 },
    bauten: z.bauten
      .filter((b) => b.firma === f.id)
      .map((b) => ({ id: b.id, art: b.art, anzahl: b.anzahl, start: b.start, fertig: b.fertig })),
    bauart,
    lieferungen: z.lieferungen
      .filter((l) => l.firma === f.id)
      .map((l) => ({ id: l.id, kunde: l.kunde, menge: l.menge, rest: r2(l.rest), preis: l.preis, bis: l.bis })),
    anfragen: Object.values(z.anfragen)
      .filter((a) => a.firma === f.id)
      .map((a) => ({ id: a.id, kunde: a.kunde, menge: a.menge, gebot: a.gebot, letztesAngebot: a.letztesAngebot, bis: a.bis })),
    strom: stromKopie(f.strom) ?? {},
    stromAlt: stromKopie(f.stromAlt),
    zaehler: { ...f.zaehler },
    zaehlerAlt: f.zaehlerAlt ? { ...f.zaehlerAlt } : null,
    monatSeit: r3(z.monat - f.monatSeit),
    erklaerung: erklaereAbsatz(z, c, r, f, nachfrage),
    verlaufKurz: f.verlaufKurz,
    verlaufLang: f.verlaufLang,
    gutachten: s.herkunft === "oekonom" ? gutachten(z, c, f, s) : null,
  };
}

export function ansicht(z: Zustand, c: C, spielerId: string, maerkte: JeBranche<MarktRechnung>) {
  const s = z.spieler[spielerId];
  if (!s) return null;
  const f = s.firma ? z.firmen[s.firma] : undefined;
  const genau = s.herkunft === "oekonom";
  const beschreibe = (p: Paket) => beschreibePaket(z, c, p);
  const spieler = Object.values(z.spieler);
  const reich = spieler.map((x) => ({ id: x.id, wert: vermoegen(z, c, x.id) })).sort((a, b) => b.wert - a.wert);
  const alter = (x: Spieler) => Math.floor(c.start.alterJahre + (z.monat - x.beigetretenMonat) / 12);

  return {
    zeit: {
      jetzt: z.jetzt,
      monat: r3(z.monat),
      monateProMs: monateProMs(z, c),
      naechsterTick: z.naechsterTick,
      tickMs: tickMs(c),
    },
    land: {
      name: c.land.name,
      waehrung: c.land.waehrung,
      kurz: c.land.waehrungKurz,
      bevoelkerung: bevoelkerung(z),
      arbeitslos: r3(arbeitslosenquote(z)),
      lohnschnitt: Math.round(z.lohnschnitt),
      mindestlohn: mindestlohn(c),
      preisniveau: r3(preisniveau(z, c)),
      verlauf: z.verlauf.map(oeffentlich),
      verlaufTag: z.verlaufTag.map(oeffentlich),
    },
    regeln: {
      branchen: jeBranche((b) => ({
        name: c.branchen[b].name,
        einheit: c.branchen[b].einheit,
        mehrzahl: c.branchen[b].mehrzahl,
        energie: c.branchen[b].energieProStueck,
        verderb: c.branchen[b].verderbProMonat,
        reaktion: c.branchen[b].preiselastizitaet >= 6 ? "sehr stark" : c.branchen[b].preiselastizitaet >= 4.5 ? "stark" : "mäßig",
      })),
      gewinnsteuer: c.staat.gewinnsteuer,
      zins: c.kredit.zinsProJahr,
      laufzeit: c.kredit.laufzeitMonate,
      abfindung: c.arbeitsmarkt.abfindungMonate,
      hoechstVerkaufAnteile: c.handel.hoechstVerkaufAnteile,
      vertragsstrafe: c.grosskunden.vertragsstrafe,
      kantine: c.extras.kantineLohnwirkung,
      anlageMaschinen: c.bauen.anlageMaschinen,
    },
    ich: {
      id: s.id,
      name: s.name,
      herkunft: s.herkunft,
      alter: alter(s),
      privat: saldo(z, privatkonto(s.id)),
      vermoegen: vermoegen(z, c, s.id),
      rang: reich.findIndex((x) => x.id === s.id) + 1,
      ruf: Math.round(s.ruf * 10) / 10,
      wohnung: s.wohnung,
      wohnungen: c.wohnen.map((w) => ({
        name: w.name,
        preis: heute(z, c, w.preisTaler),
        unterhalt: heute(z, c, w.unterhaltTaler),
        ruf: w.ruf,
      })),
      ziele: s.ziele.map((x) => ({ art: x.art, wert: x.wert, stand: r3(zielstand(z, c, s, x.art)), erreicht: x.erreicht })),
      schritte: { ...s.schritte },
      stand: s.stand ? { ...s.stand } : null,
      meldungen: s.meldungen.map((m) => ({ ...m })),
      startkapital: f ? 0 : startkapital(z, c, s) + saldo(z, privatkonto(s.id)),
    },
    firma: f ? firmaAnsicht(z, c, s, f, maerkte) : null,
    maerkte: jeBranche((b) => {
      const m = z.markt[b];
      const deckel = preisdeckel(c, b);
      return {
        preis: Math.round(m.preis),
        nachfrage: stufe(m.nachfrage),
        unbedient: r2(m.unbedient),
        deckel: Number.isFinite(deckel) ? deckel : null,
        firmen: maerkte[b].firmen
          .map((x) => {
            const anteil = marktanteil(z, x);
            return {
              id: x.id,
              name: x.name,
              besitzer: x.besitzer,
              eigen: x.id === s.firma,
              preis: x.preis,
              qualitaet: x.qualitaet >= 1.5 ? 5 : x.qualitaet >= 1.25 ? 4 : x.qualitaet >= 1.1 ? 3 : x.qualitaet >= 0.95 ? 2 : 1,
              anteil:
                genau || x.id === s.firma
                  ? r3(anteil)
                  : anteil >= 0.4
                    ? 0.4
                    : anteil >= 0.2
                      ? 0.2
                      : anteil >= 0.1
                        ? 0.1
                        : anteil >= 0.05
                          ? 0.05
                          : 0,
              anteilGenau: genau || x.id === s.firma,
              personal: x.id === s.firma ? x.personal : stufe(x.personal),
              lieferbar: x.id === s.firma ? 0 : stufe(x.lager),
            };
          })
          .sort((a, x) => a.preis - x.preis),
      };
    }),
    ausschreibungen: Object.values(z.ausschreibungen)
      .sort((a, b) => a.bis - b.bis)
      .map((a) => ({
        id: a.id,
        branche: a.branche,
        titel: a.titel,
        menge: a.menge,
        hoechstpreis: a.hoechstpreis,
        gebot: a.gebot ? { firma: z.firmen[a.gebot.firma]?.name ?? "?", preis: a.gebot.preis, eigen: a.gebot.firma === s.firma } : null,
        naechstes: hoechstesGebot(c, a),
        gebote: a.gebote,
        bis: a.bis,
      })),
    angebote: Object.values(z.angebote)
      .filter((a) => a.von === s.id || a.an === s.id || a.an === null)
      .map((a) => ({
        id: a.id,
        von: a.von,
        vonName: z.spieler[a.von]?.name ?? "?",
        an: a.an,
        anName: a.an ? (z.spieler[a.an]?.name ?? "?") : null,
        gibt: { geld: a.gibt.geld, gueter: { ...a.gibt.gueter }, anteil: a.gibt.anteil ? { ...a.gibt.anteil } : null },
        will: { geld: a.will.geld, gueter: { ...a.will.gueter }, anteil: a.will.anteil ? { ...a.will.anteil } : null },
        gibtText: beschreibe(a.gibt),
        willText: beschreibe(a.will),
        notiz: a.notiz,
        bis: a.bis,
        eigen: a.von === s.id,
      })),
    leute: spieler.map((x) => {
      const xf = x.firma ? z.firmen[x.firma] : undefined;
      return {
        id: x.id,
        name: x.name,
        alter: alter(x),
        herkunft: x.herkunft,
        ruf: Math.round(x.ruf / 5) * 5,
        wohnung: c.wohnen[x.wohnung]?.name ?? "",
        firma: xf ? { id: xf.id, name: xf.name, branche: xf.branche } : null,
        vermoegen: x.id === s.id ? vermoegen(z, c, x.id) : stufe(reich.find((y) => y.id === x.id)?.wert ?? 0),
        rang: reich.findIndex((y) => y.id === x.id) + 1,
      };
    }),
    nachrichten: z.nachrichten.map((n) => ({ ...n })),
  };
}
const oeffentlich = (p: Zustand["verlauf"][number]) => ({
  zeit: p.zeit,
  preise: p.preise,
  preisniveau: p.preisniveau,
  lohn: p.lohn,
  arbeitslos: p.arbeitslos,
  pleiten: p.pleiten,
});
export type Ansicht = NonNullable<ReturnType<typeof ansicht>>;
