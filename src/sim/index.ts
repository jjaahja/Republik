/**
 * Die Simulation. Keine Abhängigkeit von Cloudflare, keine eigene Uhr, kein eigener Zufall.
 *
 *   const sim = erstelleSim(config)
 *   sim.tick(zustand, dt)                       Zeit vergehen lassen (dt in echten Millisekunden)
 *   sim.applyAction(zustand, spielerId, aktion)  Spieleraktion ausführen
 *   sim.viewFor(zustand, spielerId)             alles, was dieser Spieler wissen darf
 */
import type { Aktion } from "../shared/aktionen.ts";
import { baubedarf, fuehreAus, fuehreSystemAus, pruefeZiele, type SystemAktion } from "./aktionen.ts";
import { arbeitsmarkt } from "./arbeitsmarkt.ts";
import { auftraegeTick, faelligeAuftraege, naechsterTermin } from "./auftraege.ts";
import {
  alleFirmen,
  arbeitslosenquote,
  bevoelkerung,
  buche,
  type C,
  firmenkonto,
  geldmenge,
  gruppenkonto,
  leererZaehler,
  melde,
  monateProMs,
  nachricht,
  normal,
  preisniveau,
  privatkonto,
  runde,
  saldo,
  STUNDE,
  TAG,
  tickMs,
  vermoegen,
  ZB,
  zufall,
} from "./basis.ts";
import { verlangeGueltigeConfig } from "./config-pruefung.ts";
import { einUndAusstieg, entscheide, kiEntwicklung, kostenAmMarkt, preisdeckel, schliesseForschungAb } from "./firma.ts";
import { berechneMaerkte, fluss, groesse } from "./fluss.ts";
import { loeseAuf } from "./handel.ts";
import { ansicht } from "./sicht.ts";
import { BRANCHEN, type Firma, type LandPunkt, Spielfehler, type Zustand } from "./typen.ts";
import { neueWelt } from "./welt.ts";

const VERLAUF_KURZ = 36;
const VERLAUF_LANG = 60;

function faellig(z: Zustand, c: C) {
  for (const b of z.bauten.filter((x) => x.fertig <= z.jetzt)) {
    const f = z.firmen[b.firma];
    if (!f) continue;
    if (b.art === "lager") f.lagerhallen += b.anzahl;
    else f.maschinen += b.art === "anlage" ? b.anzahl * c.bauen.anlageMaschinen : b.anzahl;
    const was = b.art === "lager" ? "Lagerhalle" : b.art === "anlage" ? "Anlage" : b.anzahl === 1 ? "Maschine" : "Maschinen";
    melde(z, f.besitzer, "bau", `Fertig: ${b.anzahl} ${was}${b.art !== "maschine" && b.anzahl > 1 ? "n" : ""}.`);
  }
  z.bauten = z.bauten.filter((x) => x.fertig > z.jetzt && z.firmen[x.firma]);
  for (const f of alleFirmen(z))
    if (f.forschung && f.forschung.fertig <= z.jetzt) {
      const art = f.forschung.art;
      f.forschung = null;
      schliesseForschungAb(c, f, art);
      melde(
        z,
        f.besitzer,
        "forschung",
        art === "verfahren" ? "Forschung fertig: Ihr produziert jetzt mehr pro Kopf." : "Forschung fertig: Eure Qualität ist gestiegen.",
      );
    }
  faelligeAuftraege(z, c);
}

function messe(z: Zustand, f: Firma, liste: Firma["verlaufKurz"], max: number) {
  liste.push({
    zeit: z.jetzt,
    kasse: saldo(z, firmenkonto(f.id)),
    absatz: Math.round(f.rate.absatz),
    preis: f.preis,
    personal: f.personal,
    lager: Math.round(f.lager),
    gewinn: Math.round(f.rate.umsatz - f.rate.kosten),
  });
  if (liste.length > max) liste.shift();
}

function landpunkt(z: Zustand, c: C): LandPunkt {
  return {
    zeit: z.jetzt,
    preise: BRANCHEN.map((b) => Math.round(z.markt[b].preis)),
    preisniveau: Math.round(preisniveau(z, c) * 1000) / 1000,
    lohn: Math.round(z.lohnschnitt),
    arbeitslos: Math.round(arbeitslosenquote(z) * 1000) / 1000,
    geldmenge: geldmenge(z),
    bip: Math.round(z.konsum),
    pleiten: z.pleiten,
  };
}

function bevoelkerungAnpassen(z: Zustand, c: C, m: number) {
  const b = c.bevoelkerung;
  const aktiv = Object.values(z.spieler).filter((s) => z.jetzt - s.zuletztAktiv < b.aktivTage * TAG).length;
  // Eine frische Welt schrumpft nicht, solange noch keine Spieler da sind.
  if (!Object.keys(z.spieler).length) return;
  const ziel = b.grundstock + b.proAktivemSpieler * aktiv;
  const n = bevoelkerung(z);
  z.gruppen.forEach((g, i) => {
    const d = (ziel - n) * (1 - Math.exp(-b.anpassungProMonat * m)) * (b.gruppen[i]?.anteil ?? 0);
    const kopf = d >= 0 ? runde(z, d) : -runde(z, -d);
    if (!kopf || g.zahl + kopf < 1) return;
    const jeKopf = saldo(z, gruppenkonto(i)) / g.zahl;
    const vorher = g.zufluss;
    if (kopf > 0) buche(z, ZB, gruppenkonto(i), kopf * jeKopf, "einlage");
    else buche(z, gruppenkonto(i), ZB, -kopf * jeKopf, "sonstiges");
    g.zufluss = vorher;
    g.einkommen *= (g.zahl + kopf) / g.zahl;
    g.zahl += kopf;
  });
}

/** Alles, was nur an vollen Tick-Grenzen geschieht. */
function periode(z: Zustand, c: C, online?: ReadonlySet<string>) {
  const m = tickMs(c) * monateProMs(z, c);
  z.tick += 1;
  z.konsum += (z.konsumTick / m - z.konsum) * (1 - Math.exp(-0.7 * m));
  z.konsumTick = 0;

  for (const id of online ?? []) {
    const s = z.spieler[id];
    if (s) s.zuletztAktiv = z.jetzt;
  }
  for (const f of alleFirmen(z)) {
    if (z.monat - f.monatSeit >= 1) {
      f.stromAlt = f.strom;
      f.zaehlerAlt = f.zaehler;
      f.strom = {};
      f.zaehler = leererZaehler();
      f.monatSeit = z.monat;
      f.kampagnen = 0;
      f.abschluesse = 0;
    }
    f.preis = Math.min(f.preis, preisdeckel(c, f.branche));
    f.lohn = Math.max(f.lohn, Math.round(c.arbeitsmarkt.mindestlohnTaler * 100));
    const nf = f.besitzer ? 0 : normal(z);
    const dran = zufall(z) < c.kiFirmen.entscheidungProTick;
    if (!f.besitzer) kiEntwicklung(z, c, f, m, nf);
    if (dran)
      entscheide(z, c, f, {
        preis: f.auto.preis,
        lohn: f.auto.lohn,
        stellen: f.auto.stellen,
        bauen: !f.besitzer,
      });
  }
  arbeitsmarkt(z, c, m);
  einUndAusstieg(z, c, m);
  bevoelkerungAnpassen(z, c, m);
  auftraegeTick(z, c);
  for (const a of Object.values(z.angebote)) if (a.bis <= z.jetzt) loeseAuf(z, a.id);

  const stundeNeu = Math.floor(z.jetzt / STUNDE) !== Math.floor((z.jetzt - tickMs(c)) / STUNDE);
  if (stundeNeu || z.tick === 1) {
    const maerkte = berechneMaerkte(z, c);
    for (const b of BRANCHEN) {
      const r = maerkte[b];
      for (const f of r.firmen) {
        if (!f.besitzer) continue;
        f.ref = {
          zeit: z.jetzt,
          absatz: f.erwartet,
          markt: z.markt[b].nachfrage,
          preis: f.preis,
          qualitaet: f.qualitaet,
          marke: f.marke,
          groesse: groesse(f, c),
          verlass: f.verlass,
          konkurrenz: r.gewichtssumme,
        };
      }
    }
  }
  const takt4h = Math.floor(z.jetzt / (4 * STUNDE)) !== Math.floor((z.jetzt - tickMs(c)) / (4 * STUNDE));
  for (const f of alleFirmen(z)) {
    if (!f.besitzer) continue;
    messe(z, f, f.verlaufKurz, VERLAUF_KURZ);
    if (takt4h) messe(z, f, f.verlaufLang, VERLAUF_LANG);
  }
  if (stundeNeu || z.tick === 1) {
    z.verlauf.push(landpunkt(z, c));
    if (z.verlauf.length > 48) z.verlauf.shift();
  }
  if (Math.floor(z.jetzt / (12 * STUNDE)) !== Math.floor((z.jetzt - tickMs(c)) / (12 * STUNDE))) {
    z.verlaufTag.push(landpunkt(z, c));
    if (z.verlaufTag.length > 200) z.verlaufTag.shift();
    wirtschaftsbericht(z);
  }

  const spieler = Object.values(z.spieler);
  for (const s of spieler) pruefeZiele(z, c, s);
  const rang = spieler.map((s) => ({ s, w: vermoegen(z, c, s.id) })).sort((a, b) => b.w - a.w);
  rang.forEach(({ s, w }, i) => {
    const f = s.firma ? z.firmen[s.firma] : undefined;
    if (f && f.zaehler.verkauft > 0) s.schritte.kunden ??= z.jetzt;
    if (!s.stand || online?.has(s.id))
      s.stand = {
        zeit: z.jetzt,
        kasse: f ? saldo(z, firmenkonto(f.id)) : 0,
        privat: saldo(z, privatkonto(s.id)),
        vermoegen: w,
        personal: f?.personal ?? 0,
        rang: i + 1,
        absatz: f?.erwartet ?? 0,
      };
  });
}

function wirtschaftsbericht(z: Zustand) {
  const [a, b] = z.verlaufTag.slice(-2);
  if (!a || !b) return;
  const p = (x: number) =>
    `${x >= 0 ? "+" : "−"}${Math.abs(x * 100)
      .toFixed(1)
      .replace(".", ",")} %`;
  nachricht(
    z,
    "statistik",
    `Statistikamt: Verbraucherpreise ${p(b.preisniveau / a.preisniveau - 1)}, Löhne ${p(b.lohn / a.lohn - 1)}, Arbeitslosigkeit ${(b.arbeitslos * 100).toFixed(1).replace(".", ",")} % im letzten Vierteljahr.`,
  );
}

export function erstelleSim(config: C) {
  const c = verlangeGueltigeConfig(config);

  /** Nächster Zeitpunkt, zu dem die Welt etwas tun muss. */
  const naechstesEreignis = (z: Zustand) => Math.min(z.naechsterTick, naechsterTermin(z));

  /** Lässt `dt` echte Millisekunden vergehen. `online` sind Spieler mit offener Verbindung. */
  function tick(z: Zustand, dt: number, online?: ReadonlySet<string>) {
    const bis = z.jetzt + Math.max(0, dt);
    for (;;) {
      const t = Math.min(bis, naechstesEreignis(z));
      if (t > z.jetzt) {
        fluss(z, c, (t - z.jetzt) * monateProMs(z, c));
        z.jetzt = t;
      }
      if (naechsterTermin(z) <= z.jetzt) faellig(z, c);
      if (z.naechsterTick <= z.jetzt) {
        periode(z, c, online);
        z.naechsterTick += tickMs(c);
        // Wurde der Tick-Abstand geändert, wieder an die Uhr anschließen
        if (z.naechsterTick <= z.jetzt) z.naechsterTick = z.jetzt + tickMs(c);
      }
      if (z.jetzt >= bis && naechstesEreignis(z) > bis) return;
    }
  }

  return {
    config: c,
    neueWelt: (o: Parameters<typeof neueWelt>[1]) => neueWelt(c, o),
    tick,
    naechstesEreignis,
    applyAction(z: Zustand, spielerId: string, aktion: Aktion): string | undefined {
      const ergebnis = fuehreAus(z, c, spielerId, aktion);
      const s = z.spieler[spielerId];
      if (s) s.zuletztAktiv = z.jetzt;
      return ergebnis;
    },
    /** Kosten eines Bauvorhabens beim heutigen Angebot, bewegt nichts. */
    baukosten(z: Zustand, spielerId: string, art: "maschine" | "anlage" | "lager", anzahl: number) {
      const f = z.firmen[z.spieler[spielerId]?.firma ?? ""];
      if (!f) return null;
      const b = baubedarf(c, art, anzahl);
      return { kosten: kostenAmMarkt(z, c, f, "technik", b.technik).kosten, technik: b.technik, dauer: Math.round(b.ms) };
    },
    applySystem: (z: Zustand, aktion: SystemAktion) => fuehreSystemAus(z, c, aktion),
    /** Einziger Weg, auf dem Spieldaten zum Browser gelangen. */
    viewFor: (z: Zustand, spielerId: string) => ansicht(z, c, spielerId, berechneMaerkte(z, c)),
    viewsFor(z: Zustand, spielerIds: Iterable<string>) {
      const maerkte = berechneMaerkte(z, c);
      return new Map([...new Set(spielerIds)].map((id) => [id, ansicht(z, c, id, maerkte)]));
    },
  };
}
export type Sim = ReturnType<typeof erstelleSim>;
export { pruefeBilanz } from "./basis.ts";
export type { Ansicht } from "./sicht.ts";
export { migriere } from "./welt.ts";
export { Spielfehler };
export type { Aktion, SystemAktion, Zustand };
