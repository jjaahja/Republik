/** Aktionen der Spielenden für Luftwaffe, Luftabwehr und Fernschläge. Jede prüft alles, bevor sie etwas ändert. */
import type { Aktion } from "../shared/aktionen.ts";
import { siehtStellung } from "./aufklaerung.ts";
import { Spielfehler } from "./basis.ts";
import { istZiel, type Salve, starte, startplatz, WAFFEN } from "./fernwaffen.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { reicht } from "./luft.ts";
import {
  JET,
  BEREIT,
  DROHNE,
  type Geschwader,
  HUB,
  MITTEL,
  SCHLAEGE,
  type StaatLage,
  type Stellung,
  UNTERSTUETZUNG,
  WEIT,
  Z_ABWEHR,
} from "./zustand.ts";

function staffeln(l: Lage, ich: number, ids: number[]): Geschwader[] {
  const da = l.z.geschwader.filter((g) => g.staat === ich && ids.includes(g.id));
  if (!da.length) throw new Spielfehler("Diese Geschwader gibt es nicht mehr.");
  return da;
}
function stellung(l: Lage, ich: number, id: number): Stellung {
  const x = l.z.stellungen.find((y) => y.id === id && y.staat === ich);
  if (!x) throw new Spielfehler("Diese Stellung gibt es nicht mehr.");
  return x;
}
/** Stellt Batterien auf und fasst sie mit denen zusammen, die dort schon warten */
function stelle(l: Lage, ich: number, art: number, zahl: number, ort: number) {
  const { z } = l;
  z.stellungen.push({ id: ++z.zaehler, staat: ich, art, ort, zahl, hand: 1, bis: z.stunde + l.r.c.fern.verlegenStunden });
}
function pruefeOrt(l: Lage, ich: number, ort: number) {
  if (ort >= l.r.k.n) throw new Spielfehler("Diesen Ort gibt es nicht.");
  if (l.darf(ich, ort) !== OFFEN || !l.freund[ich * l.S + (l.z.besitz[ort] as number)])
    throw new Spielfehler("Das geht nur in eigenem oder verbündetem Land.");
}

/** Taugt dieses Ziel für den Auftrag? Gilt für sofortige und geplante Befehle, die Reichweite prüft erst, wer losfliegt. */
export function pruefeLuftziel(l: Lage, ich: number, da: readonly Geschwader[], auftrag: number, zone: number, ziel: number) {
  const { k } = l.r;
  if (!k.zonen[zone]) throw new Spielfehler("Wähle eine Luftzone.");
  if (ziel >= k.n) throw new Spielfehler("Diesen Ort gibt es nicht.");
  if (ziel >= 0) {
    if (auftrag !== SCHLAEGE) throw new Spielfehler("Ein festes Ziel gibt es nur für Schläge.");
    if (k.zone[ziel] !== zone) throw new Spielfehler("Das Ziel liegt in einer anderen Luftzone.");
    if (l.darf(ich, ziel) === OFFEN) throw new Spielfehler("Das Ziel ist in eigener oder verbündeter Hand.");
    if (![0, 1, 2].some((x) => istZiel(l, ziel, x)) && !siehtStellung(l, ich, ziel))
      throw new Spielfehler("Dort gibt es nichts, was sich aus der Luft zerstören lässt.");
  }
  if (auftrag !== UNTERSTUETZUNG && da.every((g) => g.art === HUB))
    throw new Spielfehler("Hubschrauber können nur Truppen am Boden unterstützen.");
}
/** Lässt sich dort etwas mit Fernwaffen treffen? geplant: Der Krieg darf noch bevorstehen, Vorrat und Reichweite prüft der Start. */
export function pruefeSchlagziel(l: Lage, ich: number, ziel: number, art: number, n: readonly number[], geplant = false) {
  if (ziel < 0 || ziel >= l.r.k.n) throw new Spielfehler("Diesen Ort gibt es nicht.");
  const wer = l.z.besitz[ziel] as number;
  if (geplant ? l.freund[ich * l.S + wer] : !l.verfeindet(ich, wer))
    throw new Spielfehler(
      wer === ich ? "Das ist euer eigenes Land." : geplant ? "Das ist verbündetes Land." : `Mit ${l.name(wer)} seid ihr nicht im Krieg.`,
    );
  if (!n.some((x) => x > 0)) throw new Spielfehler("Wähle mindestens eine Waffe.");
  if (art === Z_ABWEHR ? !siehtStellung(l, ich, ziel) : !istZiel(l, ziel, art))
    throw new Spielfehler("Dort ist kein Ziel dieser Art bekannt.");
  if (geplant) pruefeMenge(l, n);
}
function pruefeMenge(l: Lage, n: readonly number[]) {
  n.forEach((x, i) => {
    const hoechstens = l.r.c.fern.hoechstensJeSchlag[i] as number;
    if (x > hoechstens) throw new Spielfehler(`Mehr als ${hoechstens} ${WAFFEN[i]} lassen sich nicht zugleich starten.`);
  });
}

export function luftbefehl(l: Lage, ich: number, st: StaatLage, a: Aktion): string | undefined {
  const { z, r } = l;
  const { c, k, netz } = r;
  switch (a.typ) {
    case "luft.auftrag": {
      const da = staffeln(l, ich, a.geschwader);
      if (a.auftrag !== BEREIT) {
        pruefeLuftziel(l, ich, da, a.auftrag, a.zone, a.ziel);
        if (!da.some((g) => reicht(l, g, a.zone)))
          throw new Spielfehler(`${k.zonen[a.zone]?.name} liegt außer Reichweite. Verlege näher heran.`);
      }
      let n = 0;
      for (const g of da) {
        if (a.auftrag !== BEREIT && (!reicht(l, g, a.zone) || (g.art === HUB && a.auftrag !== UNTERSTUETZUNG))) continue;
        n++;
        Object.assign(g, {
          auftrag: a.auftrag,
          zone: a.auftrag === BEREIT ? -1 : a.zone,
          ziel: a.auftrag === SCHLAEGE ? a.ziel : -1,
          hand: 1,
        });
      }
      return n < da.length ? `${n} von ${da.length} Geschwadern übernehmen den Auftrag, die anderen reichen nicht so weit.` : undefined;
    }
    case "luft.verlegen": {
      const da = staffeln(l, ich, a.geschwader).filter((g) => g.ort !== a.ort);
      pruefeOrt(l, ich, a.ort);
      if (!da.length) throw new Spielfehler("Die Geschwader sind schon dort.");
      // Hubschrauber landen auch in Städten, Flugzeuge nur, wenn der Staat gar keinen Flugplatz hat
      if (!r.istFlugplatz[a.ort]) {
        if (!r.istDepot[a.ort]) throw new Spielfehler("Dort ist kein Flugplatz.");
        if (da.some((g) => g.art === JET) && r.flugplaetze.some((i) => z.besitz[i] === ich))
          throw new Spielfehler("Dort ist kein Flugplatz. Nur Hubschrauber landen auch in Städten.");
      }
      for (const g of da) {
        g.ort = a.ort;
        g.bis = z.stunde + c.luft.verlegenStunden;
        g.hand = 1;
        if (g.zone >= 0 && !reicht(l, g, g.zone)) Object.assign(g, { auftrag: BEREIT, zone: -1, ziel: -1 });
      }
      return `Verlegung nach ${netz.ortsname(a.ort)}, einsatzbereit in ${c.luft.verlegenStunden} Stunden.`;
    }
    case "luft.freigeben":
      for (const g of staffeln(l, ich, a.geschwader)) g.hand = 0;
      return;
    case "luft.stab":
      if (a.was === "luft") st.luftstab = a.an;
      else st.fernstab = a.an;
      return;
    case "abwehr.feuer":
      st.feuer = a.stufe;
      return;
    case "abwehr.verlegen": {
      const x = stellung(l, ich, a.stellung);
      pruefeOrt(l, ich, a.ort);
      if (a.zahl > x.zahl) throw new Spielfehler(`Dort stehen nur ${x.zahl} Batterien.`);
      if (x.ort === a.ort) throw new Spielfehler("Die Batterien stehen schon dort.");
      x.zahl -= a.zahl;
      stelle(l, ich, x.art, a.zahl, a.ort);
      z.stellungen = z.stellungen.filter((y) => y.zahl > 0);
      return `Verlegung nach ${netz.ortsname(a.ort)}, feuerbereit in ${c.fern.verlegenStunden} Stunden.`;
    }
    case "abwehr.aufstellen": {
      const art = a.art ? WEIT : MITTEL;
      pruefeOrt(l, ich, a.ort);
      if (a.zahl > (st.lager[art] as number)) throw new Spielfehler("So viele Batterien sind nicht im Lager.");
      st.lager[art] = (st.lager[art] as number) - a.zahl;
      stelle(l, ich, art, a.zahl, a.ort);
      return `Feuerbereit in ${c.fern.verlegenStunden} Stunden.`;
    }
    case "abwehr.freigeben":
      stellung(l, ich, a.stellung).hand = 0;
      return;
    case "schlag.starten": {
      pruefeSchlagziel(l, ich, a.ziel, a.art, a.n);
      const [von, km] = startplatz(l, ich, a.ziel);
      if (von < 0) throw new Spielfehler("Ohne eigene Stadt gibt es keinen Startplatz.");
      a.n.forEach((x, i) => {
        if (!x) return;
        if (x > (st.lager[DROHNE + i] as number)) throw new Spielfehler(`So viele ${WAFFEN[i]} habt ihr nicht.`);
      });
      pruefeMenge(l, a.n);
      a.n.forEach((x, i) => {
        if (!x) return;
        if (km > (c.fern.reichweite[i] as number))
          throw new Spielfehler(`Zu weit für ${WAFFEN[i]}: ${Math.round(km)} km, Reichweite ${c.fern.reichweite[i]} km.`);
      });
      const x = starte(l, ich, a.ziel, a.art, [...a.n] as Salve);
      if (!x) throw new Spielfehler("Der Schlag lässt sich nicht starten.");
      return `Einschlag in ${x.an - z.stunde} Stunden.`;
    }
  }
}
