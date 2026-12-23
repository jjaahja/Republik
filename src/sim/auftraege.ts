/** Großkunden, staatliche Ausschreibungen und Lieferpflichten. */
import {
  aendereRuf,
  alsGeld,
  alsMenge,
  buche,
  type C,
  firmenIn,
  firmenkonto,
  grenzkosten,
  gruppenkonto,
  kapazitaet,
  melde,
  MINUTE,
  nachricht,
  neueId,
  STAAT,
  saldo,
  STUNDE,
  tickMs,
  wahl,
  zufall,
  zwischen,
} from "./basis.ts";
import { type Ausschreibung, BRANCHEN, type Branche, type Firma, type Spieler, Spielfehler, type Zustand } from "./typen.ts";

const KUNDEN: Record<Branche, string[]> = {
  nahrung: ["Hotel Seeblick", "Gasthof Zur Post", "Kantine der Werft", "Kochschule Lindner", "Marktküche", "Festzelt Brandl"],
  energie: ["Hallenbad", "Eislaufhalle", "Wohnbau Süd", "Gärtnerei Moll", "Rechenzentrum Nord", "Kurklinik"],
  technik: ["Radio Valdora", "Sprachschule", "Kino Capitol", "Fahrschule Ernst", "Wohnbau Süd", "Labor Dr. Hahn"],
  luxus: ["Kaufhaus Merkur", "Hotel Seeblick", "Hochzeitshaus", "Reederei Voss", "Opernball", "Kunstverein"],
};
const VORHABEN: Record<Branche, string[]> = {
  nahrung: ["Schulspeisung", "Versorgung der Krankenhäuser", "Notvorrat", "Verpflegung der Feuerwehr"],
  energie: ["Straßenbeleuchtung", "Strom für Schulen", "Wärme für Rathäuser", "Bahnstrom"],
  technik: ["Geräte für Schulen", "Ausrüstung der Feuerwehr", "Messgeräte für Kliniken", "Computer für Ämter"],
  luxus: ["Ausstattung des Museums", "Staatsgeschenke", "Neue Uniformen", "Renovierung der Oper"],
};

export function neueAnfrage(z: Zustand, c: C, f: Firma) {
  const g = c.grosskunden;
  const s = f.besitzer ? z.spieler[f.besitzer] : undefined;
  const menge = Math.max(1, Math.round(kapazitaet(z, f) * zwischen(z, g.mengeMin, g.mengeMax)));
  const gewoehnt = Math.max(0.7, 1 - g.gewoehnung * f.abschluesse);
  const grenze =
    z.markt[f.branche].preis * zwischen(z, g.grenzeMin, g.grenzeMax) * (1 + ((s?.ruf ?? 50) - 50) / 500) * f.qualitaet ** 0.3 * gewoehnt;
  const id = neueId(z, "g");
  z.anfragen[id] = {
    id,
    firma: f.id,
    kunde: wahl(z, KUNDEN[f.branche]),
    konto: gruppenkonto(zufall(z) < 0.5 ? 1 : 2),
    menge,
    gebot: Math.max(1, Math.round(grenze * zwischen(z, 0.78, 0.93))),
    grenze: Math.max(1, Math.round(grenze)),
    geduld: 2 + Math.floor(zufall(z) * 3),
    letztesAngebot: null,
    bis: z.jetzt + g.offenMinuten * MINUTE,
  };
}

/** Antwort auf ein Gegenangebot. Die Schmerzgrenze bleibt geheim. */
export function verhandle(z: Zustand, c: C, id: string, spieler: Spieler, preis: number | null): string {
  const a = z.anfragen[id];
  const f = a ? z.firmen[a.firma] : undefined;
  if (!a || !f || f.besitzer !== spieler.id || a.bis <= z.jetzt) throw new Spielfehler("Diese Anfrage gibt es nicht mehr.");
  if (preis === null || preis <= a.gebot) {
    schliesseAb(z, c, id, a.gebot);
    return "angenommen";
  }
  if (preis <= a.grenze) {
    schliesseAb(z, c, id, preis);
    return "angenommen";
  }
  a.geduld -= 1;
  a.letztesAngebot = preis;
  if (a.geduld <= 0 || preis > a.grenze * 1.6) {
    delete z.anfragen[id];
    melde(z, spieler.id, "auftrag", `${a.kunde} bricht die Verhandlung ab.`);
    return "abgebrochen";
  }
  a.gebot = Math.min(a.grenze, Math.max(a.gebot + 1, Math.round(a.gebot + (a.grenze - a.gebot) * zwischen(z, 0.25, 0.6))));
  return "erhoeht";
}
function schliesseAb(z: Zustand, c: C, id: string, preis: number) {
  const a = z.anfragen[id];
  const f = a ? z.firmen[a.firma] : undefined;
  if (!a || !f) return;
  delete z.anfragen[id];
  f.abschluesse += 1;
  z.lieferungen.push({
    id: a.id,
    firma: f.id,
    konto: a.konto,
    kunde: a.kunde,
    menge: a.menge,
    rest: a.menge,
    preis,
    bis: z.jetzt + c.grosskunden.lieferMinuten * MINUTE,
    strafe: c.grosskunden.vertragsstrafe,
  });
  melde(z, f.besitzer, "auftrag", `Vertrag mit ${a.kunde}: ${alsMenge(a.menge, f.branche, c)} zu je ${alsGeld(preis, c)}.`);
}

export function neueAusschreibung(z: Zustand, c: C) {
  const x = c.ausschreibung;
  const b = wahl(z, BRANCHEN);
  const firmen = firmenIn(z, b);
  if (!firmen.length) return;
  const mittel = firmen.reduce((s, f) => s + kapazitaet(z, f), 0) / firmen.length;
  const hoechstpreis = Math.max(1, Math.round(z.markt[b].preis * x.hoechstpreis));
  // Der Staat schreibt nur aus, was er aus seiner Kasse bezahlen kann. Kleine Betriebe sollen mitbieten können.
  const gebunden = z.lieferungen.filter((l) => l.konto === STAAT).reduce((s, l) => s + l.rest * l.preis, 0);
  const budget = Math.max(0, saldo(z, STAAT) - gebunden) * x.anteilStaatskasse;
  const menge = Math.floor(Math.min(mittel * x.mengeMonate * zwischen(z, 0.4, 1), budget / hoechstpreis));
  if (menge < 2) return;
  const id = neueId(z, "a");
  z.ausschreibungen[id] = {
    id,
    branche: b,
    titel: wahl(z, VORHABEN[b]),
    menge,
    hoechstpreis,
    gebot: null,
    gebote: 0,
    bis: z.jetzt + x.dauerMinuten * MINUTE,
    kiUm: z.jetzt + zwischen(z, 1, 3) * MINUTE,
  };
}

/** Tiefster Preis, zu dem eine KI-Firma noch liefern würde. */
function schmerzgrenze(z: Zustand, c: C, f: Firma, a: Ausschreibung): number {
  // je Firma und Auftrag fest, damit niemand durch Abwarten bessere Grenzen würfelt
  let h = 0;
  for (const ch of f.id + a.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const aufschlag = 1.02 + ((h % 1000) / 1000) * 0.2;
  return grenzkosten(z, c, f, f.erwartet) * aufschlag;
}
export function setzeGebot(z: Zustand, c: C, a: Ausschreibung, f: Firma, preis: number) {
  a.gebot = { firma: f.id, preis };
  a.gebote += 1;
  a.bis = Math.max(a.bis, z.jetzt + c.ausschreibung.verlaengerungSekunden * 1000);
}
export const hoechstesGebot = (c: C, a: Ausschreibung) =>
  a.gebot ? Math.floor(a.gebot.preis * (1 - c.ausschreibung.mindestschritt)) : a.hoechstpreis;

function kiBietet(z: Zustand, c: C, a: Ausschreibung) {
  const max = hoechstesGebot(c, a);
  const bieter = firmenIn(z, a.branche)
    .filter((f) => !f.besitzer && f.id !== a.gebot?.firma && f.rueckstand === 0)
    .map((f) => ({ f, min: Math.ceil(schmerzgrenze(z, c, f, a)) }))
    .filter((x) => x.min <= max);
  a.kiUm = Number.MAX_SAFE_INTEGER;
  if (!bieter.length) return;
  const x = wahl(z, bieter);
  setzeGebot(z, c, a, x.f, Math.max(x.min, Math.round(max * zwischen(z, 0.95, 1))));
  if (bieter.length > 1) a.kiUm = z.jetzt + zwischen(z, 1.5, 4) * MINUTE;
}
export function reizeKi(z: Zustand, a: Ausschreibung) {
  a.kiUm = z.jetzt + zwischen(z, 0.3, 1.2) * MINUTE;
}

function zuschlag(z: Zustand, c: C, a: Ausschreibung) {
  delete z.ausschreibungen[a.id];
  const f = a.gebot ? z.firmen[a.gebot.firma] : undefined;
  if (!a.gebot || !f) return;
  z.lieferungen.push({
    id: a.id,
    firma: f.id,
    konto: STAAT,
    kunde: `Staat: ${a.titel}`,
    menge: a.menge,
    rest: a.menge,
    preis: a.gebot.preis,
    bis: z.jetzt + c.ausschreibung.lieferMinuten * MINUTE,
    strafe: c.grosskunden.vertragsstrafe,
  });
  if (f.besitzer) {
    melde(z, f.besitzer, "auftrag", `Zuschlag! ${a.titel}: ${alsMenge(a.menge, a.branche, c)} zu je ${alsGeld(a.gebot.preis, c)}.`);
    nachricht(z, "zuschlag", `${f.name} gewinnt die Ausschreibung „${a.titel}“ mit ${alsGeld(a.gebot.preis, c)} je Stück.`);
  }
}

/** Nächster Zeitpunkt, zu dem zwischen zwei Ticks etwas passieren muss. */
export function naechsterTermin(z: Zustand): number {
  let t = Number.MAX_SAFE_INTEGER;
  for (const b of z.bauten) t = Math.min(t, b.fertig);
  for (const f of Object.values(z.firmen)) if (f.forschung) t = Math.min(t, f.forschung.fertig);
  for (const a of Object.values(z.ausschreibungen)) t = Math.min(t, a.bis, a.kiUm);
  return Math.max(t, z.jetzt);
}

export function faelligeAuftraege(z: Zustand, c: C) {
  for (const a of Object.values(z.ausschreibungen)) {
    if (a.bis <= z.jetzt) zuschlag(z, c, a);
    else if (a.kiUm <= z.jetzt) kiBietet(z, c, a);
  }
}

/** Einmal pro Tick: neue Anfragen und Ausschreibungen, abgelaufene Fristen. */
export function auftraegeTick(z: Zustand, c: C) {
  const stunden = tickMs(c) / STUNDE;
  for (const [id, a] of Object.entries(z.anfragen)) if (a.bis <= z.jetzt) delete z.anfragen[id];
  for (const s of Object.values(z.spieler)) {
    const f = s.firma ? z.firmen[s.firma] : undefined;
    if (!f) continue;
    const offen = Object.values(z.anfragen).filter((a) => a.firma === f.id).length;
    if (offen < c.grosskunden.hoechstensOffen && zufall(z) < c.grosskunden.proStunde * stunden) neueAnfrage(z, c, f);
  }
  const laufend = Object.keys(z.ausschreibungen).length;
  if (c.staat.ausschreibungen && laufend < 4 && zufall(z) < c.ausschreibung.proStunde * stunden) neueAusschreibung(z, c);

  z.lieferungen = z.lieferungen.filter((l) => {
    const f = z.firmen[l.firma];
    if (!f) return false;
    if (l.rest < 0.01) {
      aendereRuf(z, f.besitzer, c.ruf.abschluss);
      melde(z, f.besitzer, "gut", `Auftrag erfüllt: ${l.kunde} hat ${alsGeld(l.menge * l.preis, c)} bezahlt.`);
      return false;
    }
    if (l.bis > z.jetzt) return true;
    const strafe = buche(z, firmenkonto(f.id), l.konto, l.rest * l.preis * l.strafe, "strafe");
    aendereRuf(z, f.besitzer, -c.ruf.bruch * Math.min(1, l.rest / l.menge));
    melde(
      z,
      f.besitzer,
      "warnung",
      `Frist verpasst: ${l.kunde} fehlen ${alsMenge(l.rest, f.branche, c)}. Vertragsstrafe ${alsGeld(strafe, c)}.`,
    );
    return false;
  });
}
