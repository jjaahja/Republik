/** Flüsse: Produktion, Verkauf, Löhne, Steuern, Konsum. Alles proportional zur vergangenen Zeit. */
import {
  aendereRuf,
  alleFirmen,
  buche,
  type C,
  FB,
  preisniveau,
  bevoelkerung,
  beschaeftigteGesamt,
  firmenkonto,
  gruppenkonto,
  heute,
  jeBranche,
  kapazitaet,
  lagerplatz,
  melde,
  monateProMs,
  privatkonto,
  runde,
  STAAT,
  saldo,
  verteile,
  VERRECHNUNG,
  ZB,
} from "./basis.ts";
import { BRANCHEN, type Branche, type Firma, type JeBranche, type Zustand } from "./typen.ts";

export interface MarktRechnung {
  firmen: Firma[];
  anteile: number[];
  kleingewerbe: number;
  /** Ausgaben je Einkommensgruppe in Groschen pro Monat */
  ausgaben: number[];
  preis: number;
  gewichtssumme: number;
}

/** Bekanntheit durch Größe, 1 bei 30 Maschinen. */
export const groesse = (f: Firma, c: C) => (Math.max(f.maschinen, 0.5) / 30) ** c.nachfrage.groessenWirkung;
export const zugkraft = (f: Firma, c: C) =>
  f.qualitaet ** c.nachfrage.qualitaetsWirkung * f.marke * groesse(f, c) * Math.max(0.05, f.verlass);

/** Geplanter Konsum einer Gruppe pro Monat: Einkommen plus Anpassung an die gewünschte Reserve. */
export function konsumplan(z: Zustand, c: C, i: number): number {
  const g = z.gruppen[i];
  if (!g) return 0;
  const n = c.nachfrage;
  return Math.max(0, g.einkommen + n.pufferTempo * (saldo(z, gruppenkonto(i)) - n.sparpufferMonate * g.einkommen));
}

/** Wer kauft wie viel bei wem? Rechnet nur, bewegt kein Geld. */
export function berechneMaerkte(z: Zustand, c: C): JeBranche<MarktRechnung> {
  const n = c.nachfrage;
  const alle = alleFirmen(z);
  const lohnniveau = z.lohnschnitt / z.basis.lohn;
  const r = jeBranche((b): MarktRechnung => {
    const firmen = alle.filter((f) => f.branche === b);
    const eps = c.branchen[b].preiselastizitaet;
    const grund = z.basis.preise[b];
    let kraft = 0;
    let summe = 0;
    const roh = firmen.map((f) => {
      const a = zugkraft(f, c);
      const x = a * (f.preis / grund) ** (1 - eps);
      kraft += a;
      summe += x;
      return x;
    });
    const kgA = firmen.length ? c.kleingewerbe.gewicht * kraft : 1;
    const kgPreis = c.kleingewerbe.preisaufschlag * lohnniveau;
    const kg = kgA * kgPreis ** (1 - eps);
    kraft += kgA;
    summe += kg;
    const lauf = n.laufkundschaft;
    const x = firmen.map((f, i) => lauf * ((roh[i] ?? 0) / summe) + (1 - lauf) * f.stamm);
    const kx = kg / summe;
    const gesamt = x.reduce((a, y) => a + y, 0) + kx;
    return {
      firmen,
      anteile: x.map((y) => y / gesamt),
      kleingewerbe: kx / gesamt,
      ausgaben: [0, 0, 0],
      preis: grund * (summe / kraft) ** (1 / (1 - eps)),
      gewichtssumme: summe,
    };
  });
  z.gruppen.forEach((g, i) => {
    const plan = konsumplan(z, c, i);
    const bedarf = BRANCHEN.map((b) => c.branchen[b].grundbedarfProKopf * g.zahl * r[b].preis);
    const summe = bedarf.reduce((a, x) => a + x, 0);
    // Reicht das Geld kaum für den Grundbedarf, wird er gleichmäßig gekürzt.
    const k = summe > 0.7 * plan ? (0.7 * plan) / summe : 1;
    const frei = plan - summe * k;
    const w = BRANCHEN.map(
      (b) => c.branchen[b].ausgabenanteil * (r[b].preis / z.basis.preise[b] / lohnniveau) ** (1 - n.branchenElastizitaet),
    );
    const ws = w.reduce((a, x) => a + x, 0);
    BRANCHEN.forEach((b, j) => {
      r[b].ausgaben[i] = (bedarf[j] ?? 0) * k + (frei * (w[j] ?? 0)) / ws;
    });
  });
  return r;
}

const glatt = (alt: number, neu: number, rate: number, m: number) => alt + (1 - Math.exp(-rate * m)) * (neu - alt);

/** Rechnet alle Flüsse für `m` Spielmonate ab. */
export function fluss(z: Zustand, c: C, m: number) {
  if (m <= 0) return;
  z.monat += m;
  const alle = alleFirmen(z);
  const maerkte = berechneMaerkte(z, c);
  const bedarf = jeBranche(() => [] as [Firma, number][]);
  for (const f of alle) f.rate = { absatz: 0, nachfrage: 0, umsatz: 0, produktion: 0, kosten: 0 };

  produziere(z, c, m, alle, maerkte, bedarf);
  for (const f of alle) if (f.auto.wartung) bedarfWartung(z, c, m, f, bedarf);
  // Energie zuletzt: Die Stromrechnung wird aus den Einnahmen desselben Zeitraums bezahlt.
  for (const b of ["nahrung", "technik", "luxus", "energie"] as const) verkaufe(z, c, m, b, maerkte[b], bedarf[b]);
  zahleLoehne(z, c, m, alle);
  bedieneKredite(z, c, m, alle);
  schuetteAus(z, c, m, alle);
  staatUndGeld(z, c, m);
  altern(z, c, m, alle);

  z.gruppen.forEach((g) => {
    g.einkommen = glatt(g.einkommen, g.zufluss / m, c.nachfrage.einkommensgewoehnung, m);
    g.zufluss = 0;
  });
}

function produziere(z: Zustand, c: C, m: number, alle: Firma[], maerkte: JeBranche<MarktRechnung>, bedarf: JeBranche<[Firma, number][]>) {
  const strompreis = maerkte.energie.firmen.length ? z.markt.energie.preis : z.basis.preise.energie;
  for (const f of alle) {
    const b = f.branche;
    const platz = Math.max(0, lagerplatz(z, c, f) - f.lager);
    // Ein volles Lager bremst die Produktion auf das, was gerade abfließt.
    let q = Math.min(kapazitaet(z, f) * m, platz + f.erwartet * m);
    const e = c.branchen[b].energieProStueck;
    if (e > 0) {
      const ausVorrat = Math.min(f.vorrat.energie, q * e);
      // Wer pleite ist, bekommt Strom höchstens für das, was er gleich verkauft.
      const mittel = saldo(z, firmenkonto(f.id)) + 0.5 * Math.min(q, f.erwartet * m) * f.preis;
      q = Math.min(q, (ausVorrat + mittel / Math.max(1, strompreis * 1.05)) / e);
      f.vorrat.energie -= ausVorrat;
      const kauf = q * e - ausVorrat;
      if (kauf > 1e-9) bedarf.energie.push([f, kauf]);
    }
    f.lager += q;
    f.zaehler.produziert += q;
    f.rate.produktion = q / m;
  }
}

function bedarfWartung(z: Zustand, c: C, m: number, f: Firma, bedarf: JeBranche<[Firma, number][]>) {
  const stueck = f.maschinen * c.produktion.verschleissProMonat * m * c.bauen.maschineTechnik;
  const ausVorrat = Math.min(f.vorrat.technik, stueck);
  f.vorrat.technik -= ausVorrat;
  f.maschinen += ausVorrat / c.bauen.maschineTechnik;
  if (f.branche === "technik") {
    const eigen = Math.min(f.lager, stueck - ausVorrat);
    f.lager -= eigen;
    f.maschinen += eigen / c.bauen.maschineTechnik;
    return;
  }
  // Wartung nur, solange die nächsten Löhne sicher sind.
  if (saldo(z, firmenkonto(f.id)) < f.personal * f.lohn * 0.25) return;
  const kauf = stueck - ausVorrat;
  if (kauf > 1e-12) bedarf.technik.push([f, kauf]);
}

/** Ein Markt für einen Zeitabschnitt: erst Lieferverträge, dann Gewerbe und Haushalte gleichrangig. */
function verkaufe(z: Zustand, c: C, m: number, b: Branche, r: MarktRechnung, gewerbe: [Firma, number][]) {
  const { firmen, anteile } = r;
  for (const l of z.lieferungen) {
    const f = z.firmen[l.firma];
    if (!f || f.branche !== b || l.rest <= 0) continue;
    // Gleichmäßig bis zur Frist liefern, etwas schneller als nötig, damit Stammkunden nicht leer ausgehen
    const bleibt = Math.max(m, (l.bis - z.jetzt) * monateProMs(z, c));
    const menge = Math.min(l.rest, f.lager, Math.max(l.menge * 0.02, (l.rest * m * c.grosskunden.liefertempo) / bleibt));
    if (menge <= 0) continue;
    const bezahlt = buche(z, l.konto, firmenkonto(f.id), menge * l.preis, l.konto === STAAT ? "staat" : "grosskunden");
    const geliefert = Math.min(menge, bezahlt / l.preis + 1e-6);
    f.lager -= geliefert;
    l.rest -= geliefert;
    f.zaehler.verkauft += geliefert;
  }

  const bestellt = gewerbe.reduce((a, x) => a + x[1], 0);
  // Gewerbe kauft nach Menge, Haushalte nach Ausgaben.
  const jeStueck = firmen.map((f, i) => (anteile[i] ?? 0) / f.preis);
  const kgPreis = (c.kleingewerbe.preisaufschlag * z.basis.preise[b] * z.lohnschnitt) / z.basis.lohn;
  const stueckSumme = jeStueck.reduce((a, x) => a + x, 0) + r.kleingewerbe / kgPreis;
  const haushalt = r.ausgaben.map((x, i) => Math.min(x * m, saldo(z, gruppenkonto(i)) * 0.9));
  const haushaltSumme = haushalt.reduce((a, x) => a + x, 0);

  let nachfrage = 0;
  const lieferung = firmen.map((f, i) => {
    const gw = (bestellt * (jeStueck[i] ?? 0)) / stueckSumme;
    const hh = (haushaltSumme * (anteile[i] ?? 0)) / f.preis;
    const will = gw + hh;
    const fuellung = will > 0 ? Math.min(1, f.lager / will) : 1;
    nachfrage += will;
    f.lager -= will * fuellung;
    f.zaehler.nichtBedient += will * (1 - fuellung);
    f.erwartet = glatt(f.erwartet, will / m, 4, m);
    f.verlass = glatt(f.verlass, fuellung, 3, m);
    f.rate.nachfrage = will / m;
    return { gw: gw * fuellung, hh: hh * fuellung, offenHh: hh * (1 - fuellung) * f.preis };
  });

  // Nicht bediente Haushalte: Ein Teil kauft bei Firmen mit Vorrat, ein Teil beim Kleingewerbe, der Rest spart.
  const offen = lieferung.reduce((a, l) => a + l.offenHh, 0);
  let ausweichen = offen * c.nachfrage.ausweichAnteil;
  if (ausweichen > 0) {
    const frei = firmen.map((f, i) => (f.lager > 0 ? (anteile[i] ?? 0) : 0));
    const fs = frei.reduce((a, x) => a + x, 0);
    if (fs > 0) {
      let weg = 0;
      firmen.forEach((f, i) => {
        const menge = Math.min(f.lager, (ausweichen * (frei[i] ?? 0)) / fs / f.preis);
        f.lager -= menge;
        (lieferung[i] as { hh: number }).hh += menge;
        weg += menge * f.preis;
      });
      ausweichen -= weg;
    }
  }

  // Bezahlung der Haushalte
  firmen.forEach((f, i) => {
    const hh = lieferung[i]?.hh ?? 0;
    const wert = hh * f.preis;
    let ein = 0;
    if (haushaltSumme > 0)
      haushalt.forEach((h, k) => {
        ein += buche(z, gruppenkonto(k), firmenkonto(f.id), runde(z, (wert * h) / haushaltSumme), "verkauf");
      });
    z.konsumTick += ein;
    f.rate.umsatz += ein / m;
  });
  const kg = haushaltSumme * r.kleingewerbe + ausweichen;
  if (haushaltSumme > 0 && kg > 0)
    haushalt.forEach((h, k) => {
      const x = runde(z, (kg * h) / haushaltSumme);
      z.konsumTick += x;
      if (k > 0) buche(z, gruppenkonto(k), gruppenkonto(0), x / 2, "verkauf");
      if (k !== 1) buche(z, gruppenkonto(k), gruppenkonto(1), x / 2, "verkauf");
    });

  // Bezahlung des Gewerbes über das Verrechnungskonto
  if (bestellt > 0) {
    const vonFirmen = firmen.reduce((a, f, i) => a + (lieferung[i]?.gw ?? 0) * f.preis, 0);
    const mengeFirmen = lieferung.reduce((a, l) => a + l.gw, 0);
    const kgMenge = bestellt - mengeFirmen;
    const zweck = b === "energie" ? "energie" : "wartung";
    let gesammelt = 0;
    for (const [k, menge] of gewerbe) {
      const teil = menge / bestellt;
      const x = buche(z, firmenkonto(k.id), VERRECHNUNG, runde(z, vonFirmen * teil + kgMenge * teil * kgPreis), zweck);
      gesammelt += x;
      k.rate.kosten += x / m;
      if (b === "technik") k.maschinen += menge / c.bauen.maschineTechnik;
    }
    const soll = vonFirmen + kgMenge * kgPreis;
    const anFirmen = soll > 0 ? Math.min(gesammelt, Math.round((gesammelt * vonFirmen) / soll)) : 0;
    verteile(
      z,
      VERRECHNUNG,
      firmen.map((f, i) => [firmenkonto(f.id), (lieferung[i]?.gw ?? 0) * f.preis]),
      anFirmen,
      "gewerbe",
    );
    verteile(
      z,
      VERRECHNUNG,
      [
        [gruppenkonto(0), 1],
        [gruppenkonto(1), 1],
      ],
      saldo(z, VERRECHNUNG),
      "gewerbe",
    );
    firmen.forEach((f, i) => {
      f.rate.umsatz += ((lieferung[i]?.gw ?? 0) * f.preis) / m;
    });
  }

  let stand = 0;
  let herf = 0;
  const summeAnteile = anteile.reduce((a, x) => a + x, 0);
  let preis = 0;
  firmen.forEach((f, i) => {
    const l = lieferung[i];
    const menge = (l?.gw ?? 0) + (l?.hh ?? 0);
    f.rate.absatz = menge / m;
    f.zaehler.verkauft += menge;
    const s = summeAnteile > 0 ? (anteile[i] ?? 0) / summeAnteile : 0;
    preis += s * f.preis;
    herf += s * s;
    stand += menge;
    // Stammkunden wandern langsam zum heutigen Wunschanteil
    const wunsch = (zugkraft(f, c) * (f.preis / z.basis.preise[b]) ** (1 - c.branchen[b].preiselastizitaet)) / r.gewichtssumme;
    f.stamm = glatt(f.stamm, wunsch, c.nachfrage.stammkundenTempo, m);
    const weg = f.lager * (1 - Math.exp(-c.branchen[b].verderbProMonat * m));
    f.lager -= weg;
    f.zaehler.verdorben += weg;
  });
  const markt = z.markt[b];
  markt.preis = firmen.length ? preis : kgPreis;
  markt.nachfrage = nachfrage / m;
  markt.unbedient = glatt(markt.unbedient, nachfrage > 0 ? Math.max(0, 1 - stand / nachfrage) : 1, 6, m);
  markt.gewerbe = bestellt / m;
  markt.kleingewerbe = r.kleingewerbe;
  markt.konzentration = firmen.length ? herf : 1;
}

function lohnverteilung(z: Zustand, c: C): [string, number][] {
  return z.gruppen.map((g, i) => [gruppenkonto(i), g.zahl * (c.bevoelkerung.gruppen[i]?.lohnfaktor ?? 1)]);
}

function zahleLoehne(z: Zustand, c: C, m: number, alle: Firma[]) {
  const ziele = lohnverteilung(z, c);
  for (const f of alle) {
    if (!f.personal) {
      f.rueckstand = Math.max(0, f.rueckstand - m);
      continue;
    }
    const soll = runde(z, f.personal * f.lohn * m);
    const steuer = buche(z, firmenkonto(f.id), STAAT, soll * c.staat.lohnsteuer, "loehne");
    const netto = verteile(z, firmenkonto(f.id), ziele, soll - Math.floor(soll * c.staat.lohnsteuer), "loehne");
    f.rate.kosten += (steuer + netto) / m;
    const offen = soll > 0 ? 1 - (steuer + netto) / soll : 0;
    if (offen > 0.02) {
      if (f.rueckstand === 0 && f.besitzer) {
        aendereRuf(z, f.besitzer, -c.ruf.lohnausfall);
        melde(z, f.besitzer, "warnung", `${f.name} kann die Löhne nicht voll zahlen. Beschäftigte werden gehen.`);
      }
      f.rueckstand += offen * m;
    } else f.rueckstand = Math.max(0, f.rueckstand - m);
  }
}

function bedieneKredite(z: Zustand, c: C, m: number, alle: Firma[]) {
  for (const f of alle) {
    const k = f.kredit;
    if (k.rest <= 0) continue;
    const zins = buche(z, firmenkonto(f.id), STAAT, runde(z, (k.rest * c.kredit.zinsProJahr * m) / 12), "zins");
    f.rate.kosten += zins / m;
    if (z.monat >= k.ab) {
      const t = Math.min(k.rest, runde(z, k.tilgung * m));
      k.rest -= buche(z, firmenkonto(f.id), FB, t, "tilgung");
      if (k.rest <= 0) {
        k.tilgung = 0;
        melde(z, f.besitzer, "gut", "Der Förderkredit ist vollständig getilgt.");
      }
    }
  }
}

/** Reserve, die eine Firma behält, bevor sie ausschüttet: zwei Monatslöhne plus Tilgung. */
export const reserve = (z: Zustand, c: C, f: Firma) => f.personal * f.lohn * 2 + f.kredit.tilgung * 2 + heute(z, c, 1000);

/** Zahlt einen Betrag an alle Eigentümer aus. Der Staat bekommt die Gewinnsteuer. */
export function zahleEigentuemer(z: Zustand, c: C, f: Firma, betrag: number): number {
  const konto = firmenkonto(f.id);
  const brutto = Math.min(Math.floor(betrag), saldo(z, konto));
  if (brutto <= 0) return 0;
  buche(z, konto, STAAT, brutto * c.staat.gewinnsteuer, "ausschuettung");
  const netto = brutto - Math.floor(brutto * c.staat.gewinnsteuer);
  const ziele: [string, number][] = [];
  for (const [id, bp] of Object.entries(f.anteile)) if (z.firmen[id]) ziele.push([firmenkonto(id), bp]);
  const rest = 10000 - ziele.reduce((a, x) => a + x[1], 0);
  if (f.besitzer) ziele.push([privatkonto(f.besitzer), rest]);
  else for (const [i, g] of c.bevoelkerung.gruppen.entries()) ziele.push([gruppenkonto(i), rest * g.gewinnanteil]);
  return verteile(z, konto, ziele, netto, "ausschuettung");
}

function schuetteAus(z: Zustand, c: C, m: number, alle: Firma[]) {
  for (const f of alle) {
    const quote = f.besitzer ? f.quote : c.kiFirmen.gewinnausschuettung;
    if (quote <= 0 || f.rueckstand > 0) continue;
    const frei = saldo(z, firmenkonto(f.id)) - reserve(z, c, f);
    if (frei > 0) zahleEigentuemer(z, c, f, runde(z, frei * (1 - Math.exp(-quote * m))));
  }
  for (const s of Object.values(z.spieler)) {
    const u = c.wohnen[s.wohnung]?.unterhaltTaler ?? 0;
    if (u > 0) {
      const soll = runde(z, heute(z, c, u) * m);
      const x = buche(z, privatkonto(s.id), gruppenkonto(1), soll, "sonstiges");
      if (x < soll && saldo(z, privatkonto(s.id)) === 0) {
        s.wohnung -= 1;
        melde(z, s.id, "warnung", `Der Unterhalt war nicht mehr bezahlbar. Du wohnst jetzt hier: ${c.wohnen[s.wohnung]?.name}.`);
      }
    }
  }
}

function staatUndGeld(z: Zustand, c: C, m: number) {
  const n = bevoelkerung(z);
  const arbeitslos = Math.max(0, n - beschaeftigteGesamt(z));
  z.gruppen.forEach((g, i) => {
    buche(z, STAAT, gruppenkonto(i), runde(z, arbeitslos * (g.zahl / n) * z.lohnschnitt * c.staat.arbeitslosengeld * m), "sonstiges");
  });
  if (c.zentralbank.aktiv && z.konsum > 0) {
    const pfad = (1 + c.zentralbank.zielInflationProJahr) ** (z.monat / 12);
    const ziel = z.basis.konsumProKopf * n * pfad;
    const h = c.zentralbank.hoechstanteilProMonat;
    // Neue Förderkredite bringen Geld in Umlauf, Tilgung nimmt es heraus. Das gleicht die Zentralbank aus.
    const kredit = -saldo(z, FB);
    z.kreditstand = glatt(z.kreditstand, kredit, 0.5, m);
    const kreditfluss = 0.5 * (kredit - z.kreditstand);
    const wunsch =
      c.zentralbank.reaktion * (ziel - z.konsum) +
      c.zentralbank.preisreaktion * ziel * Math.log(pfad / preisniveau(z, c)) -
      c.zentralbank.kreditausgleich * kreditfluss;
    const luecke = Math.min(h, Math.max(-h, wunsch / ziel));
    const x = runde(z, Math.abs(luecke) * ziel * m);
    if (luecke > 0) buche(z, ZB, STAAT, x, "sonstiges");
    else buche(z, STAAT, ZB, x, "sonstiges");
  }
  // Was der Staat über seine Reserve hinaus hat, geht gleichmäßig an alle zurück.
  const frei = saldo(z, STAAT) - c.staat.reserveMonate * n * z.lohnschnitt;
  if (frei > 0)
    verteile(
      z,
      STAAT,
      z.gruppen.map((g, i) => [gruppenkonto(i), g.zahl]),
      runde(z, frei * (1 - Math.exp(-0.5 * m))),
      "sonstiges",
    );
}

function altern(z: Zustand, c: C, m: number, alle: Firma[]) {
  const veralten = Math.exp(-c.forschung.veraltenProMonat * m);
  for (const f of alle) {
    f.maschinen *= Math.exp(-c.produktion.verschleissProMonat * m);
    f.verfahren = 1 + (f.verfahren - 1) * veralten;
    f.qualitaet = 1 + (f.qualitaet - 1) * veralten;
    let vergessen = c.werbung.vergessenProMonat;
    // Kantine und Kundengeschenke verbrauchen eingekaufte Güter
    f.vorrat.nahrung = Math.max(0, f.vorrat.nahrung - f.personal * c.extras.kantineKoerbeJeKopf * m);
    if (f.vorrat.luxus > 0) {
      f.vorrat.luxus = Math.max(0, f.vorrat.luxus - geschenkeProMonat(z, c, f) * m);
      vergessen *= 1 - c.extras.geschenkeMarkenschutz;
    }
    f.marke = 1 + (f.marke - 1) * Math.exp(-vergessen * m);
    for (const b of ["energie", "nahrung"] as const) f.vorrat[b] *= Math.exp(-c.branchen[b].verderbProMonat * m * 0.5);
    if (f.vorrat.nahrung < 0.5) f.vorrat.nahrung = 0;
  }
  for (const s of Object.values(z.spieler)) {
    const mitte = 50 + (c.wohnen[s.wohnung]?.ruf ?? 0);
    s.ruf = mitte + (s.ruf - mitte) * Math.exp(-c.ruf.normalisierungProMonat * m);
  }
}
export const geschenkeProMonat = (z: Zustand, c: C, f: Firma) =>
  Math.max(0.5, (f.erwartet * f.preis * c.extras.geschenkeAnteilUmsatz) / z.markt.luxus.preis);
/** Lohn, wie ihn Beschäftigte empfinden. Eine Kantine zählt mit. */
export const gefuehlterLohn = (f: Firma, c: C) => f.lohn * (f.vorrat.nahrung > 0 ? 1 + c.extras.kantineLohnwirkung : 1);
