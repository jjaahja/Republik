/** Gründen, KI-Entscheidungen, Schließen. */
import {
  alleFirmen,
  arbeitslosenquote,
  buche,
  type C,
  FB,
  firmenIn,
  firmenkonto,
  grenze,
  grenzkosten,
  gruppenkonto,
  heute,
  jeBranche,
  kapazitaet,
  leererZaehler,
  maschinenpreis,
  monateProMs,
  nachricht,
  neueId,
  noetigeArbeit,
  reserveLohn,
  saldo,
  verteile,
  wahl,
  zufall,
} from "./basis.ts";
import { reserve } from "./fluss.ts";
import { type Branche, type Firma, Spielfehler, type Zustand } from "./typen.ts";

const NAMEN: Record<Branche, string[]> = {
  nahrung: ["Mühlen", "Molkerei", "Backwerke", "Kornhaus", "Konserven", "Obstkontor"],
  energie: ["Kraftwerke", "Stromkontor", "Wasserkraft", "Gaswerke", "Windpark", "Netzwerke"],
  technik: ["Maschinenbau", "Apparate", "Feinmechanik", "Elektrowerk", "Gerätebau", "Motoren"],
  luxus: ["Manufaktur", "Juweliere", "Moden", "Parfümerie", "Uhren", "Porzellan"],
};
const ORTE = [
  "Altmark",
  "Birkental",
  "Drosselberg",
  "Eichhafen",
  "Falkenried",
  "Grünau",
  "Hohenfurt",
  "Ilmstadt",
  "Kaltbrunn",
  "Lindenau",
  "Marienkoog",
  "Nordheim",
  "Osterwald",
  "Rabenstein",
  "Silberbach",
  "Tannhof",
  "Uferstedt",
  "Weidenbruck",
];
function firmenname(z: Zustand, b: Branche): string {
  const belegt = new Set(alleFirmen(z).map((f) => f.name));
  for (let i = 0; i < 40; i++) {
    const n = `${wahl(z, ORTE)}er ${wahl(z, NAMEN[b])}`;
    if (!belegt.has(n)) return n;
  }
  return `${wahl(z, NAMEN[b])} Nr. ${z.zaehler}`;
}

export function neueFirma(
  z: Zustand,
  o: { name?: string; branche: Branche; besitzer: string | null; maschinen: number; personal: number; preis: number; lohn: number },
): Firma {
  const f: Firma = {
    id: neueId(z, "f"),
    name: o.name ?? firmenname(z, o.branche),
    branche: o.branche,
    besitzer: o.besitzer,
    gegruendet: z.jetzt,
    preis: Math.max(1, Math.round(o.preis)),
    lohn: Math.max(1, Math.round(o.lohn)),
    personal: o.personal,
    ziel: o.personal,
    maschinen: o.maschinen,
    lagerhallen: 0,
    lager: 0,
    vorrat: jeBranche(() => 0),
    verfahren: 1,
    qualitaet: 1,
    marke: 1,
    verlass: 1,
    stamm: 0,
    erwartet: 0,
    auto: { preis: !o.besitzer, lohn: true, stellen: true, wartung: true },
    quote: 0,
    kredit: { rest: 0, tilgung: 0, ab: 0 },
    rueckstand: 0,
    anteile: {},
    forschung: null,
    stufen: { verfahren: 0, qualitaet: 0 },
    kampagnen: 0,
    abschluesse: 0,
    strom: {},
    stromAlt: null,
    zaehler: leererZaehler(),
    zaehlerAlt: null,
    monatSeit: z.monat,
    ref: null,
    rate: { absatz: 0, nachfrage: 0, umsatz: 0, produktion: 0, kosten: 0 },
    verlaufKurz: [],
    verlaufLang: [],
  };
  f.erwartet = kapazitaet(z, f);
  z.firmen[f.id] = f;
  z.konten[firmenkonto(f.id)] = 0;
  return f;
}

export function preisdeckel(c: C, b: Branche): number {
  const d = c.staat.preisdeckelTaler[b];
  return d > 0 ? Math.round(d * 100) : Number.POSITIVE_INFINITY;
}
export const mindestlohn = (c: C) => Math.round(c.arbeitsmarkt.mindestlohnTaler * 100);

/** Lagerbestand, den eine vorsichtige Firma anstrebt, in Monatsabsätzen. */
export const lagerziel = (c: C, b: Branche) => (c.produktion.lagerMonate * 0.6) / (1 + 2.5 * c.branchen[b].verderbProMonat);

/** Preis bei gewinnmaximalem Aufschlag für die heutige Marktstellung. */
export function wunschpreis(z: Zustand, c: C, f: Firma, anteil: number): number {
  const eps = c.branchen[f.branche].preiselastizitaet;
  const eta = eps - (eps - c.nachfrage.branchenElastizitaet) * grenze(anteil, 0, 0.7);
  return (grenzkosten(z, c, f, f.erwartet) * eta) / (eta - 1);
}
export function marktanteil(z: Zustand, f: Firma): number {
  const m = z.markt[f.branche];
  return m.nachfrage > 0 ? grenze(f.erwartet / m.nachfrage, 0, 1) : 0;
}

/** Eine Entscheidungsrunde nach festen Regeln: für KI-Firmen und für die Automatik der Spieler. */
export function entscheide(z: Zustand, c: C, f: Firma, was: { preis: boolean; lohn: boolean; stellen: boolean; bauen: boolean }) {
  const kasse = saldo(z, firmenkonto(f.id));
  const ziel = lagerziel(c, f.branche);
  const absatz = Math.max(f.erwartet, 0.01);
  const fuellung = f.lager / (ziel * absatz + 0.01);

  if (was.preis) {
    let p = wunschpreis(z, c, f, marktanteil(z, f));
    // Leeres Lager: Preis hoch. Volles Lager: Preis runter. Knapper Markt: kräftig hoch.
    p *= fuellung < 0.5 ? 1.06 : fuellung > 2 ? 0.96 : 1;
    p *= 1 + 0.6 * Math.min(1, 3 * (1 - f.verlass));
    const schritt = grenze(Math.log(p / f.preis), -c.kiFirmen.preisschritt, c.kiFirmen.preisschritt);
    f.preis = Math.max(1, Math.min(preisdeckel(c, f.branche), Math.round(f.preis * Math.exp(schritt))));
  }
  // Zugesagte Aufträge brauchen zusätzlich Personal, sonst gehen die Stammkunden leer aus.
  let zugesagt = 0;
  for (const l of z.lieferungen) if (l.firma === f.id) zugesagt += l.rest / Math.max(0.25, (l.bis - z.jetzt) * monateProMs(z, c));
  const mengenziel = absatz + zugesagt + grenze((ziel * absatz - f.lager) * 0.5, -0.3 * absatz, 0.5 * absatz);
  const eigen = f.besitzer ? 1 : 0;
  const wunsch = Math.max(0, noetigeArbeit(z, f, mengenziel) - eigen);
  if (was.stellen) {
    const bezahlbar = kasse / (f.lohn * 0.7);
    f.ziel = Math.max(f.besitzer ? 0 : 1, Math.round(Math.min(wunsch, bezahlbar, f.personal * 1.3 + 2)));
  }
  if (was.lohn) {
    const mangel = Math.min(0.25, Math.max(0, f.ziel - f.personal) / Math.max(f.ziel, 1));
    const a = c.arbeitsmarkt;
    const d =
      0.04 * (mangel - 0.03) +
      a.lohnkurve * (a.normaleArbeitslosigkeit - arbeitslosenquote(z)) +
      0.1 * Math.log(z.lohnschnitt / f.lohn) +
      0.001;
    f.lohn = Math.max(1, mindestlohn(c), Math.round(f.lohn * Math.exp(grenze(d, -0.012, 0.012))));
  }
  if (was.bauen) {
    const preis = maschinenpreis(z, c);
    const jahreszins = c.produktion.verschleissProMonat + 0.01;
    const alpha = z.basis.alpha;
    const optimal = ((alpha / (1 - alpha)) * f.lohn * noetigeArbeit(z, f, mengenziel)) / (preis * jahreszins);
    if (f.maschinen < optimal * 0.97) {
      const budget = Math.max(0, kasse - f.lohn * f.personal * 1.2) * 0.3;
      // Nur was am Markt wirklich angeboten wird, und in kleinen Schritten: sonst kippt die Konjunktur.
      const angebot = firmenIn(z, "technik").reduce((a, v) => a + (v.id === f.id ? 0 : v.lager), 0) * 0.15;
      let n = Math.min(
        optimal - f.maschinen,
        f.maschinen * c.kiFirmen.investitionstempo + 0.5,
        budget / preis,
        angebot / c.bauen.maschineTechnik,
      );
      const kosten = kostenAmMarkt(z, c, f, "technik", n * c.bauen.maschineTechnik).kosten;
      if (kosten > budget) n *= budget / kosten;
      if (n > 0.02) {
        const k = kaufeAmMarkt(z, c, f, "technik", n * c.bauen.maschineTechnik, "maschinen");
        f.maschinen += k.menge / c.bauen.maschineTechnik;
      }
    }
  }
}

/** Kauft zum Listenpreis beim günstigsten Anbieter. Was fehlt, liefert das Kleingewerbe teurer. */
export function kostenAmMarkt(z: Zustand, c: C, f: Firma, b: Branche, menge: number) {
  let offen = Math.max(0, menge - (b === f.branche ? f.lager : 0) - f.vorrat[b]);
  let kosten = 0;
  const quellen: { firma: Firma; menge: number }[] = [];
  for (const v of firmenIn(z, b).sort((a, x) => a.preis - x.preis)) {
    if (offen <= 1e-9) break;
    if (v.id === f.id) continue;
    const n = Math.min(offen, v.lager * 0.8);
    if (n <= 0) continue;
    quellen.push({ firma: v, menge: n });
    kosten += n * v.preis;
    offen -= n;
  }
  const kgPreis = (c.kleingewerbe.preisaufschlag * z.basis.preise[b] * z.lohnschnitt) / z.basis.lohn;
  const kg = Math.max(0, offen);
  return { quellen, kg, kgPreis, kosten: Math.ceil(kosten + kg * kgPreis) };
}
export function kaufeAmMarkt(z: Zustand, c: C, f: Firma, b: Branche, menge: number, grund: "maschinen" | "einkauf") {
  const plan = kostenAmMarkt(z, c, f, b, menge);
  const konto = firmenkonto(f.id);
  if (saldo(z, konto) < plan.kosten) throw new Spielfehler("Dafür reicht das Geld der Firma nicht.");
  let offen = menge;
  const ausVorrat = Math.min(f.vorrat[b], offen);
  f.vorrat[b] -= ausVorrat;
  offen -= ausVorrat;
  if (b === f.branche) {
    const eigen = Math.min(f.lager, offen);
    f.lager -= eigen;
    offen -= eigen;
  }
  for (const q of plan.quellen) {
    buche(z, konto, firmenkonto(q.firma.id), q.menge * q.firma.preis, grund);
    q.firma.lager -= q.menge;
    q.firma.zaehler.verkauft += q.menge;
  }
  if (plan.kg > 0) buche(z, konto, gruppenkonto(1), plan.kg * plan.kgPreis, grund);
  return { menge, kosten: plan.kosten };
}

/** Schließt eine Firma: Bestände verkaufen, Kredit bedienen, Rest an die Eigentümer. */
export function schliesse(z: Zustand, c: C, f: Firma, zahleAus: (f: Firma, betrag: number) => void) {
  const konto = firmenkonto(f.id);
  const kaeufer = firmenIn(z, f.branche)
    .filter((x) => !x.besitzer && x.id !== f.id)
    .sort((a, b) => saldo(z, firmenkonto(b.id)) - saldo(z, firmenkonto(a.id)));
  const wert = maschinenpreis(z, c) * 0.5;
  for (const k of kaeufer) {
    if (f.maschinen < 0.1) break;
    const budget = Math.max(0, saldo(z, firmenkonto(k.id)) - reserveLohn(k)) * 0.5;
    const n = Math.min(f.maschinen, budget / wert);
    if (n > 0.1) {
      buche(z, firmenkonto(k.id), konto, n * wert, "maschinen");
      k.maschinen += n;
      f.maschinen -= n;
    }
  }
  const lagerpreis = Math.min(f.preis, z.markt[f.branche].preis) * 0.5;
  for (const k of kaeufer) {
    if (f.lager < 1) break;
    const budget = Math.max(0, saldo(z, firmenkonto(k.id)) - reserveLohn(k)) * 0.3;
    const n = Math.min(f.lager, budget / lagerpreis);
    if (n > 0) {
      buche(z, firmenkonto(k.id), konto, n * lagerpreis, "einkauf");
      k.lager += n;
      f.lager -= n;
    }
  }
  if (f.kredit.rest > 0) {
    f.kredit.rest -= buche(z, konto, FB, f.kredit.rest, "tilgung");
    // Ausfall: Das Geld bleibt im Umlauf, die Förderbank trägt den Verlust.
    z.abgeschrieben += f.kredit.rest;
    f.kredit.rest = 0;
  }
  const rest = saldo(z, konto);
  if (rest > 0) zahleAus(f, rest);
  const uebrig = saldo(z, konto);
  if (uebrig > 0) verteile(z, konto, [[gruppenkonto(2), 1]], uebrig, "sonstiges");
  for (const a of alleFirmen(z)) delete a.anteile[f.id];
  for (const [id, x] of Object.entries(z.angebote))
    if (x.gibt.anteil?.firma === f.id || x.will.anteil?.firma === f.id) {
      z.angebote[id] = { ...x, bis: z.jetzt };
    }
  for (const [id, a] of Object.entries(z.anfragen)) if (a.firma === f.id) delete z.anfragen[id];
  for (const a of Object.values(z.ausschreibungen)) if (a.gebot?.firma === f.id) a.gebot = null;
  z.lieferungen = z.lieferungen.filter((l) => l.firma !== f.id);
  z.bauten = z.bauten.filter((b) => b.firma !== f.id);
  delete z.firmen[f.id];
  delete z.konten[konto];
}

/** KI-Firmen: Einstieg bei Knappheit oder Konzentration, Ausstieg bei Zahlungsunfähigkeit. */
export function einUndAusstieg(z: Zustand, c: C, m: number) {
  const k = c.kiFirmen;
  for (const f of alleFirmen(z)) {
    if (f.besitzer || f.rueckstand < k.pleiteNachMonaten) continue;
    z.pleiten++;
    nachricht(
      z,
      "pleite",
      `${f.name} (${c.branchen[f.branche].name}) ist zahlungsunfähig und schließt. ${f.personal} Beschäftigte suchen Arbeit.`,
    );
    schliesse(z, c, f, (x, betrag) => verteile(z, firmenkonto(x.id), [[gruppenkonto(2), 1]], betrag, "ausschuettung"));
  }
  // Kümmerbetriebe geben nach einer Weile freiwillig auf
  for (const f of alleFirmen(z)) {
    if (f.besitzer || f.personal > 2 || z.jetzt - f.gegruendet < k.aufgabeNachMonaten / monateProMs(z, c)) continue;
    if (firmenIn(z, f.branche).length <= 3 || zufall(z) > k.aufgabeProMonat * m) continue;
    schliesse(z, c, f, (x, betrag) => verteile(z, firmenkonto(x.id), [[gruppenkonto(2), 1]], betrag, "ausschuettung"));
    z.aufgaben++;
  }
  const spieler = Object.values(z.spieler).length;
  for (const b of ["nahrung", "energie", "technik", "luxus"] as const) {
    const l = firmenIn(z, b);
    const ki = l.filter((f) => !f.besitzer).length;
    if (ki >= k.hoechstensProBranche + spieler / 4) continue;
    const markt = z.markt[b];
    const anlass = l.length < 3 || markt.konzentration > k.gruendungAbKonzentration || markt.unbedient > k.gruendungAbKnappheit;
    if (!anlass || zufall(z) > 0.6 * m) continue;
    const einlage = Math.min(saldo(z, gruppenkonto(2)) * 0.1, 40 * z.lohnschnitt);
    const f = neueFirma(z, {
      branche: b,
      besitzer: null,
      maschinen: 4 * z.basis.ausstattung,
      personal: 4,
      preis: markt.preis,
      lohn: z.lohnschnitt * 1.02,
    });
    buche(z, gruppenkonto(2), firmenkonto(f.id), einlage, "einlage");
    z.gruendungen++;
    nachricht(z, "gruendung", `Neu am Markt: ${f.name} (${c.branchen[b].name}).`);
  }
}

/** Zufällige Produktivitätsschwankung und gelegentliche Forschung der KI-Firmen. */
export function kiEntwicklung(z: Zustand, c: C, f: Firma, m: number, zufallNormal: number) {
  f.verfahren = grenze(f.verfahren * Math.exp(c.kiFirmen.produktivitaetsSchock * Math.sqrt(m) * zufallNormal), 0.6, 3);
  if (zufall(z) > 0.12 * m) return;
  const art = zufall(z) < 0.5 ? "verfahren" : "qualitaet";
  const kosten = forschungskosten(z, c, f, art) * Math.max(1, f.personal / 10);
  if (saldo(z, firmenkonto(f.id)) - reserve(z, c, f) < kosten) return;
  buche(z, firmenkonto(f.id), gruppenkonto(2), kosten, "forschung");
  schliesseForschungAb(c, f, art);
}
export const forschungskosten = (z: Zustand, c: C, f: Firma, art: "verfahren" | "qualitaet") =>
  Math.round(heute(z, c, c.forschung.grundkostenTaler) * c.forschung.kostenFaktor ** f.stufen[art]);
export function schliesseForschungAb(c: C, f: Firma, art: "verfahren" | "qualitaet") {
  // Jede Stufe bringt weniger als die vorige.
  const schritt = (art === "verfahren" ? c.forschung.verfahrenSchritt : c.forschung.qualitaetSchritt) / (1 + f.stufen[art] * 0.12);
  f[art] *= 1 + schritt;
  f.stufen[art] += 1;
}
