/** Angebote zwischen Spielern. Der Einsatz liegt bis zum Abschluss in der Treuhand. */
import {
  aendereRuf,
  alsGeld,
  alsMenge,
  buche,
  bucheGanz,
  type C,
  firmenkonto,
  fremdanteil,
  melde,
  nachricht,
  neueId,
  STUNDE,
  saldo,
  TREUHAND,
} from "./basis.ts";
import { type Angebot, BRANCHEN, type Firma, type Paket, type Spieler, Spielfehler, type Zustand } from "./typen.ts";

export function firmaVon(z: Zustand, s: Spieler): Firma {
  const f = s.firma ? z.firmen[s.firma] : undefined;
  if (!f) throw new Spielfehler("Dafür brauchst du eine eigene Firma.");
  return f;
}
const leer = (p: Paket) => p.geld <= 0 && !p.anteil && BRANCHEN.every((b) => !p.gueter[b]);

export function beschreibePaket(z: Zustand, c: C, p: Paket): string {
  const t: string[] = [];
  if (p.geld > 0) t.push(alsGeld(p.geld, c));
  for (const b of BRANCHEN) {
    const n = p.gueter[b];
    if (n) t.push(`${alsMenge(n, b, c)} ${c.branchen[b].name}`);
  }
  if (p.anteil) t.push(`${(p.anteil.bp / 100).toLocaleString("de-DE")} % von ${z.firmen[p.anteil.firma]?.name ?? "einer Firma"}`);
  return t.join(" und ") || "nichts";
}

function bestand(f: Firma, b: (typeof BRANCHEN)[number]) {
  return b === f.branche ? f.lager : f.vorrat[b];
}
function nimm(f: Firma, b: (typeof BRANCHEN)[number], n: number) {
  if (b === f.branche) f.lager -= n;
  else f.vorrat[b] -= n;
}
function gib(f: Firma, b: (typeof BRANCHEN)[number], n: number) {
  if (b === f.branche) f.lager += n;
  else f.vorrat[b] += n;
}

function pruefeAnteil(z: Zustand, c: C, geber: Firma, p: Paket) {
  if (!p.anteil) return;
  const ziel = z.firmen[p.anteil.firma];
  if (!ziel) throw new Spielfehler("Diese Firma gibt es nicht mehr.");
  if (ziel.id === geber.id) {
    const nachher = fremdanteil(ziel) * (1 - p.anteil.bp / 10000) + p.anteil.bp;
    if (nachher > c.handel.hoechstVerkaufAnteile * 10000)
      throw new Spielfehler(`Höchstens ${Math.round(c.handel.hoechstVerkaufAnteile * 100)} % der Firma dürfen anderen gehören.`);
  } else if ((ziel.anteile[geber.id] ?? 0) < p.anteil.bp) throw new Spielfehler("So viele Anteile sind nicht vorhanden.");
}
/** Anteile an der eigenen Firma sind neue Anteile (Kapitalerhöhung), alle Altanteile verwässern. */
function uebertrageAnteil(z: Zustand, geber: Firma, nehmer: Firma, p: Paket) {
  if (!p.anteil) return;
  const ziel = z.firmen[p.anteil.firma];
  if (!ziel) return;
  const bp = p.anteil.bp;
  if (ziel.id === geber.id) {
    for (const k of Object.keys(ziel.anteile)) ziel.anteile[k] = Math.floor(((ziel.anteile[k] ?? 0) * (10000 - bp)) / 10000);
  } else ziel.anteile[geber.id] = (ziel.anteile[geber.id] ?? 0) - bp;
  if (nehmer.id !== ziel.id) ziel.anteile[nehmer.id] = (ziel.anteile[nehmer.id] ?? 0) + bp;
  for (const k of Object.keys(ziel.anteile)) if (!ziel.anteile[k]) delete ziel.anteile[k];
}
function pruefeGueter(f: Firma, p: Paket) {
  for (const b of BRANCHEN) if ((p.gueter[b] ?? 0) > bestand(f, b) + 1e-9) throw new Spielfehler("So viel Ware ist nicht auf Lager.");
}

export function erstelleAngebot(z: Zustand, c: C, s: Spieler, o: Pick<Angebot, "an" | "gibt" | "will" | "notiz" | "bezug">): string {
  const f = firmaVon(z, s);
  if (o.an === s.id) throw new Spielfehler("Du kannst dir nicht selbst ein Angebot machen.");
  const an = o.an ? z.spieler[o.an] : undefined;
  if (o.an && !an) throw new Spielfehler("Diesen Spieler gibt es nicht.");
  if (leer(o.gibt) && leer(o.will)) throw new Spielfehler("Das Angebot ist leer.");
  if (Object.values(z.angebote).filter((x) => x.von === s.id).length >= c.handel.hoechstensOffen)
    throw new Spielfehler("Du hast zu viele offene Angebote. Zieh erst eines zurück.");
  if (o.gibt.anteil && o.will.anteil) throw new Spielfehler("Anteile können nur auf einer Seite stehen.");
  pruefeGueter(f, o.gibt);
  pruefeAnteil(z, c, f, o.gibt);
  if (o.will.anteil && !z.firmen[o.will.anteil.firma]) throw new Spielfehler("Diese Firma gibt es nicht.");
  const alt = o.bezug ? z.angebote[o.bezug] : undefined;
  if (o.bezug && (!alt || (alt.an !== null && alt.an !== s.id) || alt.von !== o.an))
    throw new Spielfehler("Das ursprüngliche Angebot gibt es nicht mehr.");
  bucheGanz(z, firmenkonto(f.id), TREUHAND, o.gibt.geld, "handel");
  for (const b of BRANCHEN) if (o.gibt.gueter[b]) nimm(f, b, o.gibt.gueter[b] ?? 0);
  if (alt && alt.an === s.id) loeseAuf(z, alt.id);
  const id = neueId(z, "h");
  z.angebote[id] = { ...o, id, von: s.id, erstellt: z.jetzt, bis: z.jetzt + c.handel.angebotStunden * STUNDE };
  if (an)
    melde(
      z,
      an.id,
      "handel",
      `${s.name} macht dir ${alt ? "ein Gegenangebot" : "ein Angebot"}: ${beschreibePaket(z, c, o.gibt)} gegen ${beschreibePaket(z, c, o.will)}.`,
    );
  return id;
}

/** Löst ein Angebot auf und gibt den Einsatz zurück. */
export function loeseAuf(z: Zustand, id: string) {
  const a = z.angebote[id];
  if (!a) return;
  delete z.angebote[id];
  const s = z.spieler[a.von];
  const f = s?.firma ? z.firmen[s.firma] : undefined;
  if (f) {
    buche(z, TREUHAND, firmenkonto(f.id), a.gibt.geld, "handel");
    for (const b of BRANCHEN) if (a.gibt.gueter[b]) gib(f, b, a.gibt.gueter[b] ?? 0);
  } else if (a.gibt.geld > 0) buche(z, TREUHAND, s ? `s:${s.id}` : "staat", a.gibt.geld, "handel");
}

export function nimmAn(z: Zustand, c: C, s: Spieler, id: string) {
  const a = z.angebote[id];
  if (!a || a.bis <= z.jetzt || (a.an !== null && a.an !== s.id)) throw new Spielfehler("Dieses Angebot gibt es nicht mehr.");
  if (a.von === s.id) throw new Spielfehler("Das ist dein eigenes Angebot.");
  const anbieter = z.spieler[a.von];
  if (!anbieter) throw new Spielfehler("Dieses Angebot gibt es nicht mehr.");
  const geber = firmaVon(z, anbieter);
  const nehmer = firmaVon(z, s);
  pruefeGueter(nehmer, a.will);
  pruefeAnteil(z, c, geber, a.gibt);
  pruefeAnteil(z, c, nehmer, a.will);
  if (saldo(z, firmenkonto(nehmer.id)) < a.will.geld) throw new Spielfehler("Dafür reicht das Geld der Firma nicht.");
  const zweck = a.gibt.anteil || a.will.anteil ? "anteile" : "handel";
  bucheGanz(z, firmenkonto(nehmer.id), firmenkonto(geber.id), a.will.geld, zweck);
  buche(z, TREUHAND, firmenkonto(nehmer.id), a.gibt.geld, zweck);
  for (const b of BRANCHEN) {
    const hin = a.gibt.gueter[b] ?? 0;
    const her = a.will.gueter[b] ?? 0;
    if (hin) gib(nehmer, b, hin);
    if (her) {
      nimm(nehmer, b, her);
      gib(geber, b, her);
    }
  }
  uebertrageAnteil(z, geber, nehmer, a.gibt);
  uebertrageAnteil(z, nehmer, geber, a.will);
  delete z.angebote[id];
  for (const x of [anbieter, s]) {
    aendereRuf(z, x.id, c.ruf.abschluss);
    x.schritte.handel ??= z.jetzt;
  }
  if (a.gibt.anteil?.firma === geber.id) anbieter.schritte.expansion ??= z.jetzt;
  if (a.will.anteil?.firma === nehmer.id) s.schritte.expansion ??= z.jetzt;
  melde(
    z,
    a.von,
    "handel",
    `${s.name} hat dein Angebot angenommen: ${beschreibePaket(z, c, a.gibt)} gegen ${beschreibePaket(z, c, a.will)}.`,
  );
  const anteil = a.gibt.anteil ?? a.will.anteil;
  if (anteil) {
    const firma = z.firmen[anteil.firma];
    const kaeufer = a.gibt.anteil ? nehmer : geber;
    nachricht(
      z,
      "beteiligung",
      `${kaeufer.name} steigt mit ${(anteil.bp / 100).toLocaleString("de-DE")} % bei ${firma?.name ?? "einer Firma"} ein.`,
    );
  }
}
