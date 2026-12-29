/** Eine Spielstunde Marsch und Gefecht. */
import type { SpielConfig } from "../../spiel.config.ts";
import { DROHNENTECHNIK, HEERESTECHNIK, stufe } from "./industrie.ts";
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { ganz, grenze, r4 } from "./basis.ts";
import { heimat, nimmZurueck, setzeWeg } from "./front.ts";
import { FUERSORGE, RUECKZUEGE } from "../shared/generaele.ts";
import { trifft } from "./bericht.ts";
import { vonHand } from "./befehle.ts";
import { eigenschaft, fuehrung, lerne } from "./generaele.ts";
import { ergibSich } from "./kessel.ts";
import { bleibtLiegen, standhaft, weichtUnter } from "./verteidigung.ts";
import { FEIND, feuer, haerte, type Lage, OFFEN, soll, zustand } from "./lage.ts";
import { zieheZusammen } from "./feuer.ts";
import { schliesseBuch, schreibe } from "./gefechtsbuch.ts";
import { geuebt, haeltAbschnitt, imHaeuserkampf, nimmStadt, sammelt, stadtstand, vormarsch, type Weisen, weisen } from "./kampfweise.ts";
import { zermuerbe } from "./operation.ts";
import { rueckhalt, ueberReserve } from "./vorgaben.ts";
import { fahreWeiter, kehreUm } from "./seewege.ts";
import {
  ABLOESUNG,
  AUF_SEE,
  AUSBRUCH,
  AUSR,
  type Brigade,
  DROHNENBAT,
  S_AUFKLAERUNG,
  FRONTDROHNE,
  STOERBAT,
  FZG,
  type Gefecht,
  GES,
  GRA,
  LANDEN,
  NORMAL,
  PZ,
  RUECKZUG,
  STUETZEN,
} from "./zustand.ts";

export function bewegeUndKaempfe(l: Lage) {
  const { z } = l;
  const { c, netz } = l.r;
  const w = c.bewegung;
  const angriffe = new Map<number, number[]>();
  const maske = l.frontmaske();
  const n = z.brigaden.length;
  const unterwegs = nochUnterwegs(l);
  for (let nr = 0; nr < n; nr++) {
    const b = z.brigaden[nr] as Brigade;
    if (b.lage === AUF_SEE) {
      if (b.menschen > 0 && --b.fort <= 0 && fahreWeiter(l, b)) landen(l, nr, angriffe);
      continue;
    }
    if (!b.weg.length || b.bereit > z.stunde || b.menschen <= 0) continue;
    const m = b.weg[0] as number;
    const e = netz.kante(b.ort, m);
    const recht = e < 0 ? 0 : l.darf(b.staat, m);
    if (!recht) {
      b.weg = [];
      b.fort = 0;
      continue;
    }
    if (recht === FEIND && (b.takt || b.warte)) {
      if (z.stunde < b.warte && (!b.takt || unterwegs.has(b.takt))) continue;
      b.takt = 0;
      b.warte = 0;
    }
    if (l.imKrieg[b.staat] && l.feindIn(b.staat, m)) {
      if (b.orga <= c.kampf.rueckzugOrga * 1.5 || b.vorrat <= 0.05 || b.lage === RUECKZUG) {
        b.weg = [];
        b.fort = 0;
        continue;
      }
      const x = angriffe.get(m);
      if (x) x.push(nr);
      else angriffe.set(m, [nr]);
      continue;
    }
    // Unterstützung greift nur an, das Nachrücken ist Sache der anderen
    if (b.befehl === STUETZEN && recht === FEIND) {
      b.weg = [];
      b.fort = 0;
      continue;
    }
    const k = b.ort * 6 + e;
    const zug = netz.bahn[k] as number;
    const strasse = netz.marsch[k] as number;
    const zeit =
      recht === FEIND
        ? b.befehl === AUSBRUCH
          ? (strasse / c.kessel.ausbruchTempo) * (1 + c.kessel.ausbruchNaehe * bedrohung(l, b.staat, m))
          : (strasse / (w.feindesland * vormarsch(l, b))) * (1 + w.feindNaehe * bedrohung(l, b.staat, m))
        : zug && !maske[b.ort] && !maske[m] && z.besitz[m] === l.r.k.kontrolle[m]
          ? Math.min(zug, strasse)
          : strasse;
    const luft = l.imKrieg[b.staat] ? 1 - c.luft.marschBremse * Math.max(0, -l.vorteil(b.staat, b.ort)) : 1;
    b.fort = r4(b.fort + (10 / zeit) * (0.3 + 0.7 * b.vorrat) * luft);
    b.grab = 0;
    if (b.fort < 1) continue;
    b.fort = 0;
    b.weg.shift();
    if (b.befehl === AUSBRUCH) spiessrute(l, b, m);
    l.versetze(nr, m);
    if (recht === FEIND) {
      b.posten = -1;
      nimmEin(l, b, m);
    } else if (b.befehl === ABLOESUNG && !b.weg.length) loeseAb(l, b);
  }
  if (angriffe.size || z.gefechte.length) {
    const laufend = new Map(z.gefechte.map((g) => [g.zelle, g]));
    for (const [m, an] of angriffe) gefecht(l, m, an, laufend);
    z.gefechte = [...laufend.values()].filter((g) => {
      if (z.stunde - g.zuletzt < c.angriff.gefechtEnde) return true;
      schliesseBuch(l, g, false);
      return false;
    });
  }
  stellungsfeuer(l, zieheZusammen(l));
  drohnenkrieg(l);
  for (let nr = 0; nr < n; nr++) {
    const b = z.brigaden[nr] as Brigade;
    if (b.lage === AUF_SEE || b.kampf === z.stunde || b.menschen <= 0) continue;
    if (b.orga < 1) {
      // Wer hungert, kommt nicht wieder zu Kräften
      const hoechstens = Math.min(1, c.kampf.orgaOhneVorrat + b.vorrat);
      if (b.orga < hoechstens)
        b.orga = r4(
          Math.min(hoechstens, b.orga + c.kampf.orgaErholung * (0.2 + 0.8 * b.vorrat) * (1 + eigenschaft(l, b.armee, FUERSORGE))),
        );
      if (b.lage === RUECKZUG && b.orga > c.kampf.rueckzugOrga * 2.5) b.lage = NORMAL;
    }
    if (b.grab < 1 && !b.weg.length && b.lage === NORMAL) {
      const bau = (z.bau[b.ort] as number) / 100;
      if (b.grab < bau) b.grab = r4(Math.min(bau, b.grab + 1 / c.armee.besetzenStunden));
      else if (l.imKrieg[b.staat] || maske[b.ort]) b.grab = r4(Math.min(1, b.grab + 1 / c.kampf.eingrabenStunden));
    }
  }
}

/** Gemeinsame Angriffe, bei denen noch jemand auf dem Weg zur Ausgangsstellung ist */
function nochUnterwegs(l: Lage): ReadonlySet<number> {
  const s = new Set<number>();
  for (const b of l.z.brigaden)
    if (b.takt && b.weg.length && b.menschen > 0 && l.darf(b.staat, b.weg[0] as number) !== FEIND) s.add(b.takt);
  return s;
}
/** Die frische Brigade übernimmt Stellung und Auftrag der müdesten, die geht zur Erholung nach hinten und gehört wieder dem General */
function loeseAb(l: Lage, frisch: Brigade) {
  frisch.befehl = 0;
  let wen: Brigade | null = null;
  for (let i = l.kopf[frisch.ort] as number; i >= 0; i = l.naechste[i] as number) {
    const b = l.z.brigaden[i] as Brigade;
    if (b === frisch || b.staat !== frisch.staat || b.lage !== NORMAL || b.menschen <= 0 || b.orga >= frisch.orga) continue;
    if (!wen || b.orga < wen.orga) wen = b;
  }
  if (!wen) return;
  const auftrag = wen.weg.length && l.darf(wen.staat, wen.weg[0] as number) === FEIND ? wen.weg : [];
  if (!nimmZurueck(l, wen.staat, [wen])) return;
  wen.hand = 0;
  setzeWeg(frisch, [...auftrag]);
}

/** Der Korridor eines Ausbruchs liegt unter Feuer von beiden Seiten: Er kostet Leute, und kaum ein Fahrzeug kommt durch */
function spiessrute(l: Lage, b: Brigade, m: number) {
  const { kessel } = l.r.c;
  const n = bedrohung(l, b.staat, m);
  if (!n) return;
  treffe(l, b, b.menschen * Math.min(0.9, kessel.korridorVerlust * n), 0, 0);
  const v = l.staat(b.staat).bilanz.verloren;
  for (const i of [FZG, PZ, GES]) {
    const x = Math.min(b.mat[i] as number, ganz(l.z, (b.mat[i] as number) * Math.min(1, kessel.korridorGeraet * n)));
    b.mat[i] = (b.mat[i] as number) - x;
    v[i] = (v[i] as number) + x;
  }
}

/** Kampffähige Feinde rund um eine Zelle, höchstens vier. Sie nehmen jeden unter Feuer, der in eine Lücke stößt. Wer selbst angegriffen wird, hat dafür kaum Kräfte frei. */
function bedrohung(l: Lage, staat: number, m: number): number {
  const nb = l.r.k.nachbarn;
  const { gebunden } = l.r.c.bewegung;
  let n = 0;
  for (let e = m * 6; e < m * 6 + 6; e++) {
    const x = nb[e] as number;
    if (x === KEIN_NACHBAR) continue;
    for (let i = l.kopf[x] as number; i >= 0; i = l.naechste[i] as number) {
      const b = l.z.brigaden[i] as Brigade;
      if (b.lage === NORMAL && b.menschen > 0 && l.verfeindet(staat, b.staat)) n += b.kampf >= l.z.stunde - 1 ? gebunden : 1;
    }
  }
  return Math.min(4, n);
}

/** Am Ziel: ausladen, den Strand stürmen oder umkehren */
function landen(l: Lage, nr: number, angriffe: Map<number, number[]>) {
  const b = l.z.brigaden[nr] as Brigade;
  b.fort = 0;
  const { ort } = b;
  if (b.befehl === LANDEN && l.darf(b.staat, ort) === FEIND) {
    if (b.orga <= l.r.c.kampf.rueckzugOrga * 1.5) {
      kehreUm(l, b);
      return;
    }
    if (l.feindIn(b.staat, ort)) {
      const x = angriffe.get(ort);
      if (x) x.push(nr);
      else angriffe.set(ort, [nr]);
      return;
    }
    geheAnLand(l, nr);
    nimmEin(l, b, ort);
    l.z.koepfe.push([b.staat, ort]);
    l.melde(b.staat, "see", `Landung geglückt: ${l.r.netz.ortsname(ort)}. Der Brückenkopf lebt vom Seeweg.`, ort);
    return;
  }
  if (l.darf(b.staat, ort) !== OFFEN && kehreUm(l, b)) return;
  if (l.darf(b.staat, b.ort) !== OFFEN) {
    const h = heimat(l, b.staat, b.ort);
    if (h < 0) {
      l.vernichte(nr);
      return;
    }
    b.fort = 48;
    b.weg = [];
    b.ort = h;
    return;
  }
  geheAnLand(l, nr);
}
function geheAnLand(l: Lage, nr: number) {
  const b = l.z.brigaden[nr] as Brigade;
  b.lage = NORMAL;
  b.weg = [];
  b.befehl = 0;
  l.naechste[nr] = l.kopf[b.ort] as number;
  l.kopf[b.ort] = nr;
}

/** Einmal am Tag: Wer steht, baut seine Stellungen aus. Verlassene verfallen langsam. */
export function baueStellungen(l: Lage) {
  const { z } = l;
  const je = l.r.c.armee.bauJeTag;
  const heute = new Set<number>();
  for (const b of z.brigaden)
    if (b.lage === NORMAL && b.menschen > 0 && b.grab > 0.8 && !l.tot.has(b) && l.freund[b.staat * l.S + (z.besitz[b.ort] as number)])
      heute.add(b.ort);
  for (const i of heute) z.bau[i] = Math.min(100, (z.bau[i] as number) + je);
  if (Math.floor(z.stunde / 24) % 10 === 0)
    for (let i = 0; i < z.bau.length; i++) if (z.bau[i] && !heute.has(i)) z.bau[i] = (z.bau[i] as number) - 1;
}

/** Zelle wechselt den Besitzer. Verbündetes Land bekommt der Verbündete zurück. */
export function nimmEin(l: Lage, b: Pick<Brigade, "staat" | "armee">, m: number) {
  const { z } = l;
  const alt = z.besitz[m] as number;
  const recht = z.recht[m] as number;
  const neu = recht !== b.staat && l.freund[b.staat * l.S + recht] && !l.staat(recht).kapituliert ? recht : b.staat;
  z.bau[m] = Math.round((z.bau[m] as number) * l.r.c.armee.bauErobert);
  nimmStadt(l, m);
  const seit = z.stunde - l.r.c.angriff.rueckblickStunden;
  z.bewegt = z.bewegt.filter((x) => x[0] !== m && x[1] > seit);
  z.bewegt.push([m, z.stunde, alt, b.armee]);
  const sieger = l.armeen.get(b.armee)?.lauf;
  if (sieger) sieger.plus++;
  for (const f of z.fronten) {
    const verlierer = f.staat === alt ? l.armeen.get(f.wer[f.zellen.indexOf(m)] ?? 0)?.lauf : null;
    if (verlierer) verlierer.minus++;
  }
  z.gefechte = z.gefechte.filter((g) => {
    if (g.zelle === m) schliesseBuch(l, g, l.freund[b.staat * l.S + (g.a[0] as number)] === 1);
    return g.zelle !== m;
  });
  l.erobere(m, neu);
  for (const w of z.kriege)
    if ((w.a.includes(b.staat) && w.b.includes(alt)) || (w.b.includes(b.staat) && w.a.includes(alt))) w.bewegung = r4(w.bewegung + 1);
  if (l.r.netz.depots.includes(m)) {
    const ort = l.r.netz.ortsname(m);
    l.melde(b.staat, "kampf", neu === b.staat ? `${ort} ist eingenommen.` : `${ort} ist für ${l.name(neu)} befreit.`, m);
    l.melde(alt, "kampf", `${ort} ist an ${l.name(b.staat)} gefallen.`, m);
  }
}

/** Zieht Verluste ab und verbucht sie. Teile von Stücken entscheidet der Zufall des Spielstands. Liefert Soldaten und schweres Gerät. */
export function treffe(l: Lage, b: Brigade, menschen: number, fahrzeuge: number, geschuetze: number, vorrang = 1): [number, number] {
  const { z } = l;
  const s = l.staat(b.staat);
  const v = s.bilanz.verloren;
  const m = Math.min(b.menschen, ganz(z, menschen));
  b.menschen -= m;
  s.gefallen += m;
  const armee = l.armeen.get(b.armee);
  if (armee?.lauf) armee.lauf.wir += m;
  if (armee?.anlauf[0]) armee.anlauf[1] += m;
  const nimm = (i: number, x: number) => {
    const n = Math.min(b.mat[i] as number, x);
    b.mat[i] = (b.mat[i] as number) - n;
    v[i] = (v[i] as number) + n;
  };
  nimm(AUSR, m);
  const vorher = b.mat[FZG] + b.mat[PZ] + b.mat[GES];
  const panzer = b.mat[PZ] * vorrang;
  if (b.mat[FZG] + panzer > 0) {
    const x = ganz(z, fahrzeuge);
    const p = Math.min(x, ganz(z, (x * panzer) / (b.mat[FZG] + panzer)));
    nimm(PZ, p);
    nimm(FZG, x - p);
  }
  if (geschuetze > 0) nimm(GES, ganz(z, geschuetze));
  const weg = vorher - b.mat[FZG] - b.mat[PZ] - b.mat[GES];
  // Auf jedes zerstörte Fahrzeug kommen beschädigte, die in die Werkstatt müssen
  if (weg)
    for (const i of [FZG, PZ, GES]) {
      const n = Math.min(b.mat[i] as number, ganz(z, ((weg * (b.mat[i] as number)) / vorher) * l.r.c.industrie.beschaedigtJeVerlust));
      b.mat[i] = (b.mat[i] as number) - n;
      s.werkstatt[i - FZG] = (s.werkstatt[i - FZG] as number) + n;
    }
  return [m, weg];
}
/** Verschießt Granaten bis auf den Rest und liefert den Anteil des Wunschs, der da war */
export function schiesse(l: Lage, b: Brigade, jeGeschuetz: number, rest = 0): [number, number] {
  if (!b.mat[GES]) return [0, 0];
  const will = b.mat[GES] * jeGeschuetz;
  const n = Math.min(Math.max(0, b.mat[GRA] - rest), ganz(l.z, will));
  b.mat[GRA] -= n;
  const v = l.staat(b.staat).bilanz.verbraucht;
  v[GRA] += n;
  return [will > 0 ? Math.min(1, n / will) : 0, n];
}

interface Seite {
  /** Im Gefecht stehende Brigaden mit ihrem Anteil */
  l: [number, number][];
  weich: number;
  hart: number;
  haerte: number;
  geschuetze: number;
  /** Feuerkraft, die mangels Granaten fehlt, und alle Rohre */
  fehlt: number;
  rohre: number;
  aufklaerer: boolean;
  stoert: boolean;
  drohnen: boolean;
}
export const breiteVon = (l: Lage, b: Brigade): number => {
  const v = l.staat(b.staat).vorlagen.find((x) => x.id === b.vorlage);
  return v ? soll(l.r.c, v.bat).breite : 8;
};
/** Platz für Angreifer auf diese Zelle, je nach Gelände und Zahl der Richtungen */
export const kampfplatz = (l: Lage, m: number, richtungen: number): number => {
  const { c, k } = l.r;
  return (c.kampf.frontbreite + c.kampf.frontbreiteWeitere * (richtungen - 1)) * (c.kampf.platz[k.gelaende[m] as number] as number);
};
function stelleAuf(
  l: Lage,
  nummern: number[],
  platz: number,
  zuschlag: (b: Brigade) => number,
  greiftAn: ((b: Brigade) => number) | null = null,
): Seite {
  const { c } = l.r;
  const br = l.z.brigaden;
  // Frische Truppen zuerst, so lösen sie erschöpfte ab
  const sortiert = nummern.slice().sort((x, y) => (br[y] as Brigade).orga - (br[x] as Brigade).orga || x - y);
  const s: Seite = {
    l: [],
    weich: 0,
    hart: 0,
    haerte: 0,
    geschuetze: 0,
    fehlt: 0,
    rohre: 0,
    aufklaerer: false,
    stoert: false,
    drohnen: false,
  };
  let frei = platz;
  let menschen = 0;
  for (const nr of sortiert) {
    if (frei <= 0) break;
    const b = br[nr] as Brigade;
    const v = l.staat(b.staat).vorlagen.find((x) => x.id === b.vorlage);
    const breite = v ? soll(c, v.bat).breite : 8;
    const anteil = grenze(frei / breite, 0, 1);
    frei -= breite;
    const [voll] = schiesse(
      l,
      b,
      c.kampf.granatenKampf * anteil * (greiftAn ? greiftAn(b) : 1),
      greiftAn ? rueckhalt(l, l.armeen.get(b.armee), b) : 0,
    );
    const f = feuer(c, b, voll);
    const x = zustand(l, b) * geuebt(l, b) * zuschlag(b) * anteil * (1 + c.industrie.heerJeStufe * stufe(l, b.staat, HEERESTECHNIK));
    s.weich += f.weich * x;
    s.hart += f.hart * x;
    s.haerte += haerte(b) * b.menschen * anteil;
    s.geschuetze += b.mat[GES] * anteil * voll;
    s.rohre += b.mat[GES] * anteil;
    s.fehlt += b.mat[GES] * (c.kampf.feuerGeschuetz[0] as number) * (1 - voll) * x;
    menschen += b.menschen * anteil;
    if (v && v.bat[4] > 0) s.aufklaerer = true;
    if (v && v.bat[STOERBAT] > 0) s.stoert = true;
    if (v && v.bat[DROHNENBAT] > 0 && l.staat(b.staat).lager[FRONTDROHNE] > 0) s.drohnen = true;
    s.l.push([nr, b.menschen * anteil]);
  }
  s.haerte = menschen ? s.haerte / menschen : 0;
  for (const e of s.l) e[1] = menschen ? e[1] / menschen : 0;
  return s;
}

function gefecht(l: Lage, m: number, an: number[], laufend: Map<number, Gefecht>) {
  const { z } = l;
  const { c, k, netz } = l.r;
  const kc = c.kampf;
  const erster = z.brigaden[an[0] as number] as Brigade;
  const ab: number[] = [];
  for (let i = l.kopf[m] as number; i >= 0; i = l.naechste[i] as number)
    if (l.verfeindet(erster.staat, (z.brigaden[i] as Brigade).staat)) ab.push(i);
  if (!ab.length) return;
  const g = k.gelaende[m] as number;
  const richtungen = new Set(an.map((nr) => (z.brigaden[nr] as Brigade).ort)).size;
  const platz = kampfplatz(l, m, richtungen);
  // Ausbruch und Entsatz treffen den Riegel von zwei Seiten: Beide haben vollen Platz, der Verteidiger muss nach vorn und hinten sichern
  const bricht = an.filter((nr) => (z.brigaden[nr] as Brigade).befehl === AUSBRUCH).length;
  const seiten = bricht && bricht < an.length ? 2 : 1;
  // Wer neu ankommt, findet in ausgebauten Zellen schon Gräben vor
  const bau = ((z.bau[m] as number) / 100) * c.armee.bauSofort;
  const deckung = (b: Brigade) => (b.lage === RUECKZUG ? b.grab : Math.max(b.grab, bau));
  const W = weisen(l, m, an, ab, platz, (b) => breiteVon(l, b), deckung);
  const w = (b: Brigade) => W?.je.get(b.armee)?.w;
  const A = stelleAuf(
    l,
    an,
    platz * seiten,
    (b) => {
      if (b.lage === AUF_SEE) {
        const see = Math.max(0, l.seevorteil(b.staat, k.seezone[m] as number));
        return c.see.landungAngriff * (1 + c.see.landungFeuer * see) * imHaeuserkampf(l, b, m, undefined);
      }
      const plan = l.armeen.get(b.armee);
      const fluss = (k.fluss[b.ort] as number) & (1 << netz.kante(b.ort, m)) ? kc.flussAngriff : 1;
      return (
        fluss *
        (1 + (plan?.los ? c.armee.planBonus * plan.plan * (w(b)?.plan ?? 1) : 0)) *
        fuehrung(l, b.armee, true, g) *
        ((w(b)?.kraft ?? 1) * imHaeuserkampf(l, b, m, W?.je.get(b.armee)?.weise))
      );
    },
    (b) => w(b)?.granaten ?? 1,
  );
  const D = stelleAuf(
    l,
    ab,
    platz,
    (b) =>
      (1 + kc.eingrabenBonus * deckung(b)) *
      (b.lage === RUECKZUG ? kc.aufDerFlucht : 1) *
      fuehrung(l, b.armee, false, g) *
      standhaft(l, b, "starrBonus"),
  );
  // Je mehr Abschnitte einer Stadt verloren sind, desto weniger schützt der Rest
  const [stadtWeg, stadtAlle] = stadtstand(l, m);
  const schutz = stadtWeg
    ? 1 + ((kc.gelaende[g] as number) - 1) * (1 - 0.5 * Math.min(1, stadtWeg / stadtAlle))
    : (kc.gelaende[g] as number);
  // Stoßtrupps lassen sich Zeit, ein Panzerkeil drängt: Das bestimmt, wie schnell sich beide Seiten aufzehren
  const takt = W ? A.l.reduce((n, [nr, anteil]) => n + anteil * (w(z.brigaden[nr] as Brigade)?.takt ?? 1), 0) : 1;
  // Störer blenden die Aufklärung der anderen Seite, der Himmel hilft dem, der ihn beherrscht
  const luft = l.vorteil(erster.staat, m);
  const lageA =
    (1 + (A.aufklaerer && !D.stoert && !l.stoerung(erster.staat, S_AUFKLAERUNG) ? c.aufklaerung.lageBonus : 0)) *
    (1 + c.luft.kampfBonus * Math.max(0, luft));
  const lageD =
    (1 +
      (D.aufklaerer && !A.stoert && !l.stoerung((z.brigaden[ab[0] as number] as Brigade).staat, S_AUFKLAERUNG)
        ? c.aufklaerung.lageBonus
        : 0)) *
    (1 + c.luft.kampfBonus * Math.max(0, -luft));
  const wirkA = (A.weich * (1 - D.haerte) + A.hart * D.haerte) * lageA;
  // Über offenem Gelände finden Drohnen jeden, der sich zum Angriff sammelt. Wer eingegraben ist, hat davon weniger zu fürchten.
  const sperre = D.drohnen ? 1 + kc.drohnenSperre * (A.stoert ? 1 - kc.stoerung * 0.5 : 1) : 1;
  const wirkD = (D.weich * (1 - A.haerte) + D.hart * A.haerte) * lageD * sperre;
  const q = grenze(wirkA / Math.max(0.01, wirkD * schutz), 0.05, 20);
  let verlustA = 0;
  let verlustD = 0;
  let schwundA = 0;
  let schwundD = 0;
  for (const [nr, anteil] of D.l) {
    const b = z.brigaden[nr] as Brigade;
    verlustD += b.menschen;
    schwundD += b.orga;
    const offen = ((1 - kc.deckungEingegraben * deckung(b)) * anteil * wirkA * standhaft(l, b, "starrVerluste") * takt) / schutz;
    treffe(l, b, kc.verlustMenschen * offen, kc.verlustFahrzeuge * offen, kc.verlustGeschuetze * A.geschuetze * anteil);
    b.orga = r4(Math.max(0, b.orga - kc.orgaJeStunde * grenze(q, 0.2, 5) * takt * (0.6 + 0.4 * Math.min(1, anteil * D.l.length))));
    b.kampf = z.stunde;
    sammelt(l, b);
    verlustD -= b.menschen;
    schwundD -= b.orga;
  }
  for (const [nr, anteil] of A.l) {
    const b = z.brigaden[nr] as Brigade;
    verlustA += b.menschen;
    schwundA += b.orga;
    const x = w(b);
    const offen = kc.angreiferOffen * anteil * wirkD * (x ? x.verlust * x.takt : 1);
    treffe(
      l,
      b,
      kc.verlustMenschen * offen,
      kc.verlustFahrzeuge * offen * (x?.fahrzeuge ?? 1),
      kc.verlustGeschuetze * D.geschuetze * anteil,
    );
    b.orga = r4(Math.max(0, b.orga - kc.orgaAngriff * (x?.takt ?? 1) - kc.orgaJeStunde * grenze(1 / q, 0.2, 5) * (x?.takt ?? 1)));
    b.grab = r4(Math.max(0, b.grab - kc.grabVerlustAngriff));
    b.kampf = z.stunde;
    sammelt(l, b);
    verlustA -= b.menschen;
    schwundA -= b.orga;
  }
  bucheAuf(l, m, A, D, {
    schutz,
    W,
    q,
    luft,
    sperre,
    deckung,
    verlustA,
    verlustD,
    aufklaerung: Math.log(lageA / lageD) - luftlog(c, luft),
  });
  halteFest(l, m, an, ab, laufend, {
    ...{ W, A, D, q, richtungen, deckung, verlustA, verlustD, schwundA, schwundD },
    ...{ luft: luftlog(c, luft), sperre: -Math.log(sperre), aufklaerung: Math.log(lageA / lageD) - luftlog(c, luft) },
  });
  for (const [nr] of A.l) {
    const b = z.brigaden[nr] as Brigade;
    if (b.menschen < 200) l.vernichte(nr);
    else if (b.orga <= kc.rueckzugOrga * 1.5) {
      if (b.lage === AUF_SEE) continue;
      b.weg = [];
      b.fort = 0;
    }
  }
  // Wer ausbricht, will nur hindurch. Durch einen dünnen Riegel findet er Lücken, ein dichter muss geschlagen werden.
  let durch = false;
  let riegel = 0;
  if (bricht)
    for (const nr of ab) riegel += breiteVon(l, z.brigaden[nr] as Brigade) * ((z.brigaden[nr] as Brigade).lage === RUECKZUG ? 0 : 1);
  const luecke = 1 - riegel / (platz * seiten);
  if (bricht && luecke > 0)
    for (const [nr] of A.l) {
      const b = z.brigaden[nr] as Brigade;
      if (b.befehl !== AUSBRUCH) continue;
      const zeit = (netz.marsch[b.ort * 6 + netz.kante(b.ort, m)] as number) / c.kessel.ausbruchTempo;
      b.fort = r4(Math.min(1, b.fort + (10 / zeit) * (0.3 + 0.7 * b.vorrat) * luecke * c.kessel.lueckenTempo));
      if (b.fort >= 1) durch = true;
    }
  for (const [nr] of D.l) {
    const b = z.brigaden[nr] as Brigade;
    if (b.menschen < 200) l.vernichte(nr);
    else if (durch || b.orga <= weichtUnter(l, b)) if (durch || !haeltAbschnitt(l, b, m)) weiche(l, nr, m);
  }
}

const luftlog = (c: SpielConfig, luft: number) =>
  Math.log((1 + c.luft.kampfBonus * Math.max(0, luft)) / (1 + c.luft.kampfBonus * Math.max(0, -luft)));
/** Erfahrung der Generäle und die Berichte laufender Operationen */
function bucheAuf(
  l: Lage,
  m: number,
  A: Seite,
  D: Seite,
  x: {
    schutz: number;
    W: Weisen | null;
    q: number;
    luft: number;
    sperre: number;
    deckung: (b: Brigade) => number;
    verlustA: number;
    verlustD: number;
    aufklaerung: number;
  },
) {
  const { z } = l;
  const { c, k, netz } = l.r;
  const je = (s: Seite) => {
    const n = new Map<number, [Brigade, number][]>();
    for (const [nr, anteil] of s.l) {
      const b = z.brigaden[nr] as Brigade;
      n.set(b.armee, [...(n.get(b.armee) ?? []), [b, anteil]]);
    }
    return n;
  };
  const an = je(A);
  const ab = je(D);
  if (z.kriege.length) lerne(l, [...an.keys(), ...ab.keys()]);
  const summe = (l: [Brigade, number][]) => l.reduce((n, e) => n + e[1], 0);
  for (const [id, br] of ab) if (l.armeen.get(id)?.lauf) trifft(l, id, x.verlustA * summe(br));
  const g = k.gelaende[m] as number;
  const mittel = (l: [Brigade, number][], f: (b: Brigade) => number) => l.reduce((n, [b, w]) => n + f(b) * w, 0) / Math.max(1e-6, summe(l));
  for (const [id, br] of an) {
    const a = l.armeen.get(id);
    if (!a?.lauf) continue;
    trifft(l, id, x.verlustD * summe(br));
    const alle = [...ab.values()].flat();
    const w = [
      Math.log(1 + (a.los ? c.armee.planBonus * a.plan * (x.W?.je.get(id)?.w.plan ?? 1) : 0)),
      -Math.log(x.schutz),
      -Math.log(mittel(alle, (b) => 1 + c.kampf.eingrabenBonus * x.deckung(b))),
      mittel(br, (b) => ((k.fluss[b.ort] as number) & (1 << netz.kante(b.ort, m)) ? Math.log(c.kampf.flussAngriff) : 0)),
      luftlog(c, x.luft),
      x.aufklaerung,
      -Math.log(x.sperre),
      Math.log(fuehrung(l, id, true, g) / mittel(alle, (b) => fuehrung(l, b.armee, false, g))),
      mittel(br, (b) => Math.log((x.W?.je.get(id)?.w.kraft ?? 1) * imHaeuserkampf(l, b, m, x.W?.je.get(id)?.weise))),
    ];
    // Was übrig bleibt, ist die Stärke der Truppen selbst: Zahl, Gerät, Granaten, Vorrat und Zustand
    const staerke = Math.log(x.q) - w.reduce((n, y) => n + y, 0);
    a.lauf.stunden++;
    a.lauf.faktoren = [staerke, ...w].map((y, i) => r4((a.lauf?.faktoren[i] ?? 0) + y));
  }
}

interface Kampfstunde {
  W: Weisen | null;
  A: Seite;
  D: Seite;
  q: number;
  richtungen: number;
  deckung: (b: Brigade) => number;
  verlustA: number;
  verlustD: number;
  /** Verlorene Kampffähigkeit aller eingesetzten Brigaden in dieser Stunde */
  schwundA: number;
  schwundD: number;
  /** Zuschläge für den Angreifer als Logarithmen */
  luft: number;
  sperre: number;
  aufklaerung: number;
}
/** Womit die meisten Brigaden vorn angreifen und was es im Schnitt bringt */
function haupt(l: Lage, m: number, br: Brigade[], W: Weisen | null) {
  const n = [0, 0, 0, 0, 0];
  let summe = 0;
  for (const b of br) {
    const x = W?.je.get(b.armee);
    n[x?.weise ?? 1] = (n[x?.weise ?? 1] as number) + 1;
    summe += (x?.w.kraft ?? 1) * imHaeuserkampf(l, b, m, x?.weise);
  }
  return {
    weise: n.indexOf(Math.max(...n)),
    nutzen: r2(br.length ? summe / br.length : 1),
    dichte: r2(W?.dichte ?? 0),
    ausweicht: r2(W?.ausweicht ?? 0),
    drohnen: W?.drohnen ?? false,
  };
}
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Führt Buch über das Gefecht. Daran liest die Karte ab, wer gewinnt, die Regeln benutzen es nicht. */
function halteFest(l: Lage, m: number, an: number[], ab: number[], laufend: Map<number, Gefecht>, x: Kampfstunde) {
  const { z } = l;
  const { c, k, netz } = l.r;
  const br = (n: number[]) => n.map((nr) => z.brigaden[nr] as Brigade);
  const sieA = br(an);
  const sieD = br(ab);
  const staaten = (l: Brigade[]) => {
    const n = new Map<number, number>();
    for (const b of l) n.set(b.staat, (n.get(b.staat) ?? 0) + 1);
    return [...n].sort((x, y) => y[1] - x[1] || x[0] - y[0]).map((e) => e[0]);
  };
  // Wie viele Stunden hält jede Seite noch durch, Reserven vor Ort eingerechnet?
  const grund = c.kampf.rueckzugOrga;
  const vorrat = (l: Brigade[], bis: number) => l.reduce((s, b) => s + Math.max(0, b.orga - bis), 0);
  const zeitA = vorrat(sieA, grund * 1.5) / Math.max(1e-6, x.schwundA);
  const zeitD = vorrat(sieD, grund) / Math.max(1e-6, x.schwundD);
  const stand = zeitA + zeitD > 0 ? zeitA / (zeitA + zeitD) : 0.5;
  const alt = laufend.get(m);
  const mittelwert = (l: Brigade[], f: (b: Brigade) => number) => (l.length ? l.reduce((s, b) => s + f(b), 0) / l.length : 0);
  const orte = new Map<number, number>();
  for (const b of sieA) orte.set(b.ort, (orte.get(b.ort) ?? 0) + 1);
  const drin = (s: Seite) => s.l.map(([nr]) => z.brigaden[nr] as Brigade);
  const g: Gefecht = {
    zelle: m,
    seit: alt?.seit ?? z.stunde,
    zuletzt: z.stunde,
    von: [...orte].reduce((p, q) => (q[1] > p[1] ? q : p))[0],
    a: staaten(sieA),
    d: staaten(sieD),
    stand: r2(stand),
    mittel: r2(alt ? alt.mittel * 0.85 + stand * 0.15 : stand),
    brA: an.length,
    brD: ab.length,
    imA: x.A.l.length,
    imD: x.D.l.length,
    verlustA: (alt?.verlustA ?? 0) + x.verlustA,
    verlustD: (alt?.verlustD ?? 0) + x.verlustD,
    q: r2(x.q),
    grab: r2(mittelwert(drin(x.D), x.deckung)),
    plan: r2(mittelwert(drin(x.A), (b) => (l.armeen.get(b.armee)?.los ? (l.armeen.get(b.armee)?.plan ?? 0) : 0))),
    fluss: r2(mittelwert(drin(x.A), (b) => ((k.fluss[b.ort] as number) & (1 << netz.kante(b.ort, m)) ? 1 : 0))),
    aufA: x.A.aufklaerer,
    aufD: x.D.aufklaerer,
    vorratA: r2(mittelwert(sieA, (b) => b.vorrat)),
    vorratD: r2(mittelwert(sieD, (b) => b.vorrat)),
    richtungen: x.richtungen,
    ...haupt(l, m, drin(x.A), x.W),
    buch: alt?.buch ?? null,
  };
  laufend.set(m, g);
  if (!g.buch && ![...g.a, ...g.d].some((s) => vonHand(l, s))) return;
  const planung = (b: Brigade) => (l.armeen.get(b.armee)?.los ? (l.armeen.get(b.armee)?.plan ?? 0) : 0);
  const paar = (f: (s: Seite) => number): [number, number] => [f(x.A), f(x.D)];
  const deckung = mittelwert(drin(x.D), x.deckung);
  schreibe(l, g, {
    plan: mittelwert(drin(x.A), (b) => Math.log(1 + c.armee.planBonus * planung(b))),
    stellung: -Math.log(1 + c.kampf.eingrabenBonus * deckung),
    luft: x.luft,
    aufklaerung: x.aufklaerung,
    drohnen: x.sperre,
    planung: mittelwert(drin(x.A), planung),
    deckung,
    granaten: paar((s) => (s.rohre ? s.geschuetze / s.rohre : 1)),
    feuerkraft: paar((s) => Math.log((s.weich + 0.001) / (s.weich + s.fehlt + 0.001))),
    vorrat: [mittelwert(sieA, (b) => b.vorrat), mittelwert(sieD, (b) => b.vorrat)],
    brigaden: [an.length, ab.length],
    orga: [mittelwert(sieA, (b) => b.orga), mittelwert(sieD, (b) => b.orga)],
    armeen: [...new Set([...sieA, ...sieD].map((b) => b.armee))],
  });
}

/** Rückzug in die günstigste Nachbarzelle. Gibt es keine, ist die Brigade eingekesselt und geht verloren. */
function weiche(l: Lage, nr: number, m: number) {
  const b = l.z.brigaden[nr] as Brigade;
  const nb = l.r.k.nachbarn;
  const maske = l.frontmaske();
  let best = -1;
  let wert = -Infinity;
  for (let e = m * 6; e < m * 6 + 6; e++) {
    const n = nb[e] as number;
    if (n === KEIN_NACHBAR || l.darf(b.staat, n) !== OFFEN || l.feindIn(b.staat, n)) continue;
    let freunde = 0;
    for (let i = l.kopf[n] as number; i >= 0; i = l.naechste[i] as number) freunde++;
    const x = (maske[n] ? 0 : 2) + Math.min(3, freunde) * 0.5 + (l.r.k.strasse[n] ? 0.5 : 0);
    if (x > wert) {
      wert = x;
      best = n;
    }
  }
  if (best < 0) {
    ergibSich(l, nr, m);
    return;
  }
  const v = l.staat(b.staat).bilanz.verloren;
  const liegt = bleibtLiegen(l, b) * (1 - eigenschaft(l, b.armee, RUECKZUEGE));
  for (const i of [FZG, PZ, GES, GRA]) {
    const n = Math.min(b.mat[i] as number, ganz(l.z, (b.mat[i] as number) * liegt));
    b.mat[i] = (b.mat[i] as number) - n;
    v[i] = (v[i] as number) + n;
  }
  l.versetze(nr, best);
  b.lage = RUECKZUG;
  b.weg = [];
  b.fort = 0;
  b.grab = 0;
  b.posten = -1;
}

/** Deckung an ruhiger Front. Wer angreifen soll, tastet sich mit Stoßtrupps vor und liegt darum nicht so tief wie ein Verteidiger. */
const deckungRuhig = (l: Lage, b: Brigade) =>
  l.r.c.kampf.deckungEingegraben * b.grab * (l.armeen.get(b.armee)?.los ? 1 - l.r.c.kampf.stosstruppOffen : 1);

/** Frontdrohnen: Jedes Drohnenbataillon an der Front jagt, was in der Nachbarzelle steht. Sie kommen aus dem Lager des Staats. */
function drohnenkrieg(l: Lage) {
  const { z } = l;
  const { c, k } = l.r;
  const kc = c.kampf;
  const maske = l.frontmaske();
  for (const b of z.brigaden) {
    if (!maske[b.ort] || b.lage !== NORMAL || b.menschen <= 0) continue;
    const bat = l.bat(b)[DROHNENBAT];
    if (!bat) continue;
    const s = l.staat(b.staat);
    if (!s.lager[FRONTDROHNE]) continue;
    let ziel: Brigade | null = null;
    for (let j = 0; j < 6 && ziel?.kampf !== z.stunde; j++) {
      const m = k.nachbarn[b.ort * 6 + ((j + z.stunde + b.id) % 6)] as number;
      if (m === KEIN_NACHBAR) continue;
      let t = (z.stunde + b.id) % 3;
      for (let i = l.kopf[m] as number; i >= 0; i = l.naechste[i] as number) {
        const x = z.brigaden[i] as Brigade;
        if (!l.verfeindet(b.staat, x.staat) || x.menschen <= 0) continue;
        if (!ziel || x.kampf === z.stunde || t-- > 0) ziel = x;
      }
    }
    if (!ziel) continue;
    const n = Math.min(s.lager[FRONTDROHNE], ganz(z, bat * (b.kampf === z.stunde ? kc.drohnenKampf : kc.drohnenRuhig) * b.versorgt));
    if (!n) continue;
    s.lager[FRONTDROHNE] -= n;
    s.bilanz.verbraucht[FRONTDROHNE] += n;
    const technik = 1 + c.industrie.drohnenJeStufe * stufe(l, b.staat, DROHNENTECHNIK);
    const durch = n * technik * (l.bat(ziel)[STOERBAT] ? 1 - kc.stoerung : 1) * (1 - kc.deckungDrohnen * deckungRuhig(l, ziel));
    const geraet = durch * kc.drohneGeraet;
    const f = ziel.mat[FZG] + ziel.mat[PZ];
    const g = f + ziel.mat[GES];
    const v = treffe(l, ziel, durch * kc.drohneMenschen, g ? (geraet * f) / g : 0, g ? (geraet * ziel.mat[GES]) / g : 0);
    trifft(l, b.armee, v[0]);
    const u = l.staat(ziel.staat).ursache;
    u[2] += v[0];
    u[3] += v[1];
  }
}

/** Artillerie an ruhiger Front. Wer sein Feuer woanders zusammenzieht, schweigt hier. */
function stellungsfeuer(l: Lage, gebunden: Set<number>) {
  const { z } = l;
  const { c, k } = l.r;
  const kc = c.kampf;
  const maske = l.frontmaske();
  for (let nr = 0; nr < z.brigaden.length; nr++) {
    const b = z.brigaden[nr] as Brigade;
    if (!maske[b.ort] || b.lage !== NORMAL || !b.mat[GES] || !b.mat[GRA] || b.kampf === z.stunde || b.menschen <= 0) continue;
    if (gebunden.has(b.armee)) continue;
    for (let j = 0; j < 6; j++) {
      const m = k.nachbarn[b.ort * 6 + ((j + z.stunde + b.id) % 6)] as number;
      if (m === KEIN_NACHBAR || l.darf(b.staat, m) !== FEIND) continue;
      let ziel: Brigade | null = null;
      let i = l.kopf[m] as number;
      for (let t = (z.stunde + b.id) % 3; i >= 0; i = l.naechste[i] as number) {
        const x = z.brigaden[i] as Brigade;
        if (!l.verfeindet(b.staat, x.staat) || x.menschen <= 0) continue;
        ziel = x;
        if (t-- <= 0) break;
      }
      if (!ziel) continue;
      // Vor einem Angriff feuert die Artillerie der Armee mit allem, was sie hat
      const armee = l.armeen.get(b.armee);
      const trommel = (armee?.feuerBis ?? -1) >= 0 && ueberReserve(l, armee, b);
      const [, n] = schiesse(l, b, trommel ? c.angriff.feuerGranaten : kc.granatenStellung, trommel ? rueckhalt(l, armee, b) : 0);
      const x = (n * kc.verlustJeGranate * (1 - deckungRuhig(l, ziel))) / (kc.gelaende[k.gelaende[m] as number] as number);
      trifft(l, b.armee, treffe(l, ziel, x, x * 0.03, x * 0.01)[0]);
      if (trommel) {
        zermuerbe(l, ziel, n);
        z.bau[m] = Math.max(0, (z.bau[m] as number) - ganz(z, n * c.angriff.feuerBau));
      }
      break;
    }
  }
}
