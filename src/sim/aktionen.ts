/** Spieleraktionen. Jede prüft zuerst alles und verändert erst danach den Zustand. */
import type { Aktion } from "../shared/aktionen.ts";
import { entlasse } from "./arbeitsmarkt.ts";
import { hoechstesGebot, neueAnfrage, reizeKi, setzeGebot, verhandle } from "./auftraege.ts";
import {
  alsGeld,
  alsMenge,
  buche,
  bucheGanz,
  type C,
  eigenkapital,
  FB,
  firmenkonto,
  grenze,
  gruppenkonto,
  heute,
  kapazitaet,
  melde,
  MINUTE,
  nachricht,
  neueId,
  privatkonto,
  saldo,
  STAAT,
  STUNDE,
  vermoegen,
  verteile,
  ZB,
} from "./basis.ts";
import { entscheide, forschungskosten, kaufeAmMarkt, marktanteil, mindestlohn, neueFirma, preisdeckel, schliesse } from "./firma.ts";
import { zahleEigentuemer } from "./fluss.ts";
import { erstelleAngebot, firmaVon, loeseAuf, nimmAn } from "./handel.ts";
import { type Firma, type Herkunft, type Spieler, Spielfehler, type Zustand } from "./typen.ts";

export function kreditrahmen(z: Zustand, c: C, f: Firma): number {
  const r = heute(z, c, c.kredit.grundrahmenTaler) + Math.max(0, eigenkapital(z, c, f)) * c.kredit.anteilAmEigenkapital;
  return Math.max(0, Math.floor(r - f.kredit.rest));
}
export function baubedarf(c: C, art: "maschine" | "anlage" | "lager", anzahl: number) {
  const b = c.bauen;
  if (art === "maschine")
    return { technik: b.maschineTechnik * anzahl, ms: (b.maschineGrundMinuten + b.maschineMinutenJeStueck * anzahl) * MINUTE };
  if (art === "anlage")
    return {
      technik: Math.ceil(b.maschineTechnik * b.anlageMaschinen * (1 - b.anlageRabatt) * anzahl),
      ms: b.anlageStunden * (1 + (anzahl - 1) * 0.25) * STUNDE,
    };
  return { technik: b.lagerTechnik * anzahl, ms: b.lagerMinuten * MINUTE };
}
export const forschungsdauer = (c: C, stufe: number) =>
  Math.min(c.forschung.hoechstStunden * STUNDE, c.forschung.grundMinuten * c.forschung.dauerFaktor ** stufe * MINUTE);

export function startkapital(z: Zustand, c: C, s: Spieler): number {
  const gesperrt = s.letztesStartkapitalMonat !== null && z.monat - s.letztesStartkapitalMonat < c.start.neugruendungSperreMonate;
  if (gesperrt) return 0;
  const zusatz = s.herkunft === "erbe" && s.letztesStartkapitalMonat === null ? c.herkunft.erbeZusatzkapital : 0;
  return Math.max(0, heute(z, c, c.start.startkapitalTaler * (1 + zusatz)) - saldo(z, privatkonto(s.id)));
}

function gruende(z: Zustand, c: C, s: Spieler, name: string, branche: Firma["branche"]) {
  if (s.firma && z.firmen[s.firma]) throw new Spielfehler("Du führst schon eine Firma.");
  if (Object.values(z.firmen).some((f) => f.name.toLowerCase() === name.toLowerCase()))
    throw new Spielfehler("Diesen Firmennamen gibt es schon.");
  const markt = z.markt[branche];
  const zuschuss = startkapital(z, c, s);
  const f = neueFirma(z, {
    name,
    branche,
    besitzer: s.id,
    maschinen: c.start.maschinen,
    personal: c.start.beschaeftigte,
    preis: Math.min(preisdeckel(c, branche), markt.preis * (1 - c.start.preisabschlag)),
    lohn: Math.max(mindestlohn(c), z.lohnschnitt),
  });
  buche(z, privatkonto(s.id), firmenkonto(f.id), saldo(z, privatkonto(s.id)), "einlage");
  if (zuschuss > 0) {
    buche(z, ZB, firmenkonto(f.id), zuschuss, "einlage");
    s.letztesStartkapitalMonat = z.monat;
  }
  f.lager = kapazitaet(z, f) * c.start.lagerMonate;
  s.firma = f.id;
  s.schritte.laden ??= z.jetzt;
  nachricht(z, "gruendung", `${s.name} eröffnet ${f.name} (${c.branchen[branche].name}).`);
  neueAnfrage(z, c, f);
}

function gibAuf(z: Zustand, c: C, s: Spieler) {
  const f = firmaVon(z, s);
  for (const a of Object.values(z.angebote)) if (a.von === s.id) loeseAuf(z, a.id);
  nachricht(z, "pleite", `${s.name} gibt ${f.name} auf.`);
  schliesse(z, c, f, (x, betrag) => zahleEigentuemer(z, c, x, betrag));
  s.firma = null;
  melde(z, s.id, "firma", "Deine Firma ist geschlossen. Du kannst jederzeit neu gründen.");
}

export function fuehreAus(z: Zustand, c: C, spielerId: string, a: Aktion): string | undefined {
  const s = z.spieler[spielerId];
  if (!s) throw new Spielfehler("Unbekannter Spieler.");
  switch (a.typ) {
    case "gruenden":
      gruende(z, c, s, a.name, a.branche);
      return;
    case "wohnung": {
      const neu = c.wohnen[a.stufe];
      const alt = c.wohnen[s.wohnung];
      if (!neu || a.stufe === s.wohnung) throw new Spielfehler("Diese Wohnung gibt es nicht.");
      const saldoPreis = heute(z, c, neu.preisTaler) - Math.round(heute(z, c, alt?.preisTaler ?? 0) * 0.8);
      if (saldoPreis > 0) bucheGanz(z, privatkonto(s.id), gruppenkonto(2), saldoPreis, "sonstiges");
      else buche(z, gruppenkonto(2), privatkonto(s.id), -saldoPreis, "sonstiges");
      s.wohnung = a.stufe;
      melde(z, s.id, "gut", `Umgezogen: ${neu.name}.`);
      return;
    }
    case "ziel":
      if (s.ziele.length >= 3) throw new Spielfehler("Drei Lebensziele sind genug. Entferne zuerst eines.");
      if (s.ziele.some((x) => x.art === a.art && x.wert === a.wert)) throw new Spielfehler("Dieses Ziel hast du schon.");
      s.ziele.push({ art: a.art, wert: a.wert, gesetzt: z.jetzt, erreicht: null });
      pruefeZiele(z, c, s);
      return;
    case "zielEntfernen":
      if (!s.ziele[a.nummer]) throw new Spielfehler("Dieses Ziel gibt es nicht.");
      s.ziele.splice(a.nummer, 1);
      return;
  }

  const f = firmaVon(z, s);
  const konto = firmenkonto(f.id);
  switch (a.typ) {
    case "preis":
      if (a.preis > preisdeckel(c, f.branche)) throw new Spielfehler("Der Preisdeckel erlaubt keinen höheren Preis.");
      if (a.preis > z.basis.preise[f.branche] * 1000) throw new Spielfehler("Dieser Preis ist zu hoch.");
      f.preis = a.preis;
      f.auto.preis = false;
      s.schritte.preis ??= z.jetzt;
      return;
    case "lohn":
      if (a.lohn < mindestlohn(c)) throw new Spielfehler("Das liegt unter dem Mindestlohn.");
      if (a.lohn > z.lohnschnitt * 100) throw new Spielfehler("Dieser Lohn ist zu hoch.");
      f.lohn = a.lohn;
      f.auto.lohn = false;
      s.schritte.stellen ??= z.jetzt;
      return;
    case "stellen": {
      f.auto.stellen = false;
      f.ziel = a.ziel;
      if (f.personal > a.ziel) entlasse(z, c, f, f.personal - a.ziel);
      s.schritte.stellen ??= z.jetzt;
      return;
    }
    case "automatik":
      for (const k of ["preis", "lohn", "stellen", "wartung"] as const) if (a[k] !== undefined) f.auto[k] = a[k];
      if (a.stellen) entscheide(z, c, f, { preis: false, lohn: false, stellen: true, bauen: false });
      return;
    case "quote":
      f.quote = a.quote;
      return;
    case "bauen": {
      if (z.bauten.filter((b) => b.firma === f.id).length >= c.bauen.hoechstensGleichzeitig)
        throw new Spielfehler("Mehr Baustellen gleichzeitig schafft deine Firma nicht.");
      const b = baubedarf(c, a.art, a.anzahl);
      kaufeAmMarkt(z, c, f, "technik", b.technik, "maschinen");
      z.bauten.push({ id: neueId(z, "b"), firma: f.id, art: a.art, anzahl: a.anzahl, start: z.jetzt, fertig: z.jetzt + Math.round(b.ms) });
      s.schritte.expansion ??= z.jetzt;
      return;
    }
    case "forschen": {
      if (f.forschung) throw new Spielfehler("Deine Firma forscht schon.");
      bucheGanz(z, konto, gruppenkonto(2), forschungskosten(z, c, f, a.art), "forschung");
      f.forschung = { art: a.art, start: z.jetzt, fertig: z.jetzt + Math.round(forschungsdauer(c, f.stufen[a.art])) };
      return;
    }
    case "werben": {
      if (saldo(z, konto) < a.betrag) throw new Spielfehler("Dafür reicht das Geld der Firma nicht.");
      // Vergleichsgröße: ein Zehntel des Monatsumsatzes. Jede weitere Kampagne im Monat wirkt mit 1/n.
      const mass = Math.max(heute(z, c, 300), f.erwartet * f.preis * 0.1);
      verteile(
        z,
        konto,
        [
          [gruppenkonto(1), 1],
          [gruppenkonto(2), 1],
        ],
        a.betrag,
        "werbung",
      );
      f.kampagnen += 1;
      const plus = (c.werbung.wirkung * Math.log(1 + a.betrag / mass)) / f.kampagnen;
      const vorher = f.marke;
      f.marke += (plus * Math.max(0, c.werbung.hoechstMarke - f.marke)) / Math.max(0.01, c.werbung.hoechstMarke - 1);
      return `Bekanntheit +${(((f.marke - vorher) / vorher) * 100).toFixed(1).replace(".", ",")} %`;
    }
    case "kreditAufnehmen": {
      if (a.betrag > kreditrahmen(z, c, f)) throw new Spielfehler("So viel Kredit gibt die Förderbank nicht.");
      buche(z, FB, konto, a.betrag, "kredit");
      f.kredit.rest += a.betrag;
      f.kredit.tilgung = Math.ceil(f.kredit.rest / c.kredit.laufzeitMonate);
      f.kredit.ab = z.monat + c.kredit.tilgungsfreiMonate;
      s.schritte.expansion ??= z.jetzt;
      return;
    }
    case "kreditTilgen": {
      const x = Math.min(a.betrag, f.kredit.rest, saldo(z, konto));
      if (x <= 0) throw new Spielfehler("Es gibt nichts zu tilgen.");
      buche(z, konto, FB, x, "tilgung");
      f.kredit.rest -= x;
      if (!f.kredit.rest) f.kredit.tilgung = 0;
      return;
    }
    case "entnehmen": {
      if (a.betrag > saldo(z, konto)) throw new Spielfehler("So viel Geld hat die Firma nicht.");
      if (f.rueckstand > 0.02) throw new Spielfehler("Erst müssen die offenen Löhne bezahlt sein.");
      zahleEigentuemer(z, c, f, a.betrag);
      return;
    }
    case "einlegen":
      bucheGanz(z, privatkonto(s.id), konto, a.betrag, "einlage");
      return;
    case "anfrageAnnehmen": {
      verhandle(z, c, a.id, s, null);
      s.schritte.auftrag ??= z.jetzt;
      return "angenommen";
    }
    case "anfrageGegenangebot": {
      const r = verhandle(z, c, a.id, s, a.preis);
      if (r === "angenommen") s.schritte.auftrag ??= z.jetzt;
      return r;
    }
    case "anfrageAblehnen":
      if (z.anfragen[a.id]?.firma !== f.id) throw new Spielfehler("Diese Anfrage gibt es nicht mehr.");
      delete z.anfragen[a.id];
      return;
    case "bieten": {
      const x = z.ausschreibungen[a.id];
      if (!x || x.bis <= z.jetzt) throw new Spielfehler("Diese Ausschreibung ist beendet.");
      if (x.branche !== f.branche) throw new Spielfehler("Diese Ware stellt deine Firma nicht her.");
      if (x.gebot?.firma === f.id) throw new Spielfehler("Du hast schon das beste Gebot.");
      const max = hoechstesGebot(c, x);
      if (a.preis > max) throw new Spielfehler(`Dein Gebot darf höchstens ${alsGeld(max, c)} betragen.`);
      const vorher = x.gebot ? z.firmen[x.gebot.firma] : undefined;
      setzeGebot(z, c, x, f, a.preis);
      reizeKi(z, x);
      if (vorher?.besitzer) melde(z, vorher.besitzer, "auftrag", `${f.name} unterbietet dich bei „${x.titel}“ mit ${alsGeld(a.preis, c)}.`);
      return;
    }
    case "einkaufen": {
      const v = z.firmen[a.firma];
      if (!v || v.id === f.id) throw new Spielfehler("Diese Firma gibt es nicht.");
      if (a.menge > v.lager) throw new Spielfehler("So viel hat der Anbieter nicht auf Lager.");
      const kosten = Math.max(1, Math.ceil(a.menge * v.preis));
      bucheGanz(z, konto, firmenkonto(v.id), kosten, "einkauf");
      v.lager -= a.menge;
      v.zaehler.verkauft += a.menge;
      if (v.branche === f.branche) f.lager += a.menge;
      else f.vorrat[v.branche] += a.menge;
      if (v.besitzer) {
        s.schritte.handel ??= z.jetzt;
        const w = z.spieler[v.besitzer];
        if (w) w.schritte.handel ??= z.jetzt;
        melde(z, v.besitzer, "handel", `${s.name} kauft ${alsMenge(a.menge, v.branche, c)} für ${alsGeld(kosten, c)}.`);
      }
      return;
    }
    case "angebot":
      return erstelleAngebot(z, c, s, a);
    case "angebotAnnehmen":
      nimmAn(z, c, s, a.id);
      return;
    case "angebotAblehnen": {
      const x = z.angebote[a.id];
      if (x?.an !== s.id) throw new Spielfehler("Dieses Angebot gibt es nicht mehr.");
      loeseAuf(z, a.id);
      melde(z, x.von, "handel", `${s.name} lehnt dein Angebot ab.`);
      return;
    }
    case "angebotZurueck":
      if (z.angebote[a.id]?.von !== s.id) throw new Spielfehler("Dieses Angebot gibt es nicht mehr.");
      loeseAuf(z, a.id);
      return;
    case "aufgeben":
      gibAuf(z, c, s);
      return;
  }
}

export function zielstand(z: Zustand, c: C, s: Spieler, art: Spieler["ziele"][number]["art"]): number {
  const f = s.firma ? z.firmen[s.firma] : undefined;
  switch (art) {
    case "vermoegen":
      return vermoegen(z, c, s.id);
    case "beschaeftigte":
      return f?.personal ?? 0;
    case "marktanteil":
      return f ? marktanteil(z, f) : 0;
    case "ruf":
      return s.ruf;
    case "wohnung":
      return s.wohnung;
  }
}
export function pruefeZiele(z: Zustand, c: C, s: Spieler) {
  for (const x of s.ziele)
    if (x.erreicht === null && zielstand(z, c, s, x.art) >= x.wert) {
      x.erreicht = z.jetzt;
      melde(z, s.id, "ziel", "Du hast ein Lebensziel erreicht!");
      nachricht(z, "ziel", `${s.name} hat ein Lebensziel erreicht.`);
    }
}

// ---------- Verwaltung (nur vom Server ausgelöst, nie direkt vom Browser) ----------

export type SystemAktion =
  | { typ: "beitreten"; name: string; herkunft: Herkunft }
  | { typ: "entfernen"; id: string }
  | { typ: "tempo"; tempo: number | null }
  | { typ: "zeit" };

export function fuehreSystemAus(z: Zustand, c: C, a: SystemAktion): string | undefined {
  switch (a.typ) {
    case "zeit":
      return;
    case "tempo":
      z.tempo = a.tempo === null ? null : grenze(a.tempo, 0.5, 60);
      return;
    case "beitreten": {
      if (Object.keys(z.spieler).length >= c.grenzen.hoechstensSpieler) throw new Spielfehler("Diese Welt ist voll.");
      if (Object.values(z.spieler).some((s) => s.name.toLowerCase() === a.name.toLowerCase()))
        throw new Spielfehler("Diesen Namen gibt es schon.");
      const id = neueId(z, "s");
      z.spieler[id] = {
        id,
        name: a.name,
        herkunft: a.herkunft,
        beigetreten: z.jetzt,
        beigetretenMonat: z.monat,
        zuletztAktiv: z.jetzt,
        firma: null,
        ruf: c.ruf.start,
        wohnung: 0,
        ziele: [],
        schritte: {},
        letztesStartkapitalMonat: null,
        aktionen: [],
        stand: null,
        meldungen: [],
      };
      z.konten[privatkonto(id)] = 0;
      nachricht(z, "ankunft", `${a.name} ist neu in ${c.land.name}.`);
      return id;
    }
    case "entfernen": {
      const s = z.spieler[a.id];
      if (!s) throw new Spielfehler("Diesen Spieler gibt es nicht.");
      for (const x of Object.values(z.angebote)) if (x.von === s.id || x.an === s.id) loeseAuf(z, x.id);
      const f = s.firma ? z.firmen[s.firma] : undefined;
      if (f) {
        // Die Firma läuft als KI-Firma weiter, Arbeitsplätze bleiben erhalten.
        f.besitzer = null;
        f.auto = { preis: true, lohn: true, stellen: true, wartung: true };
        for (const x of Object.values(z.anfragen)) if (x.firma === f.id) delete z.anfragen[x.id];
      }
      buche(z, privatkonto(s.id), STAAT, saldo(z, privatkonto(s.id)), "sonstiges");
      delete z.konten[privatkonto(s.id)];
      delete z.spieler[s.id];
      nachricht(z, "abschied", `${s.name} hat ${c.land.name} verlassen.`);
      return;
    }
  }
}
