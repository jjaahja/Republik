/** Eine Spielstunde Marsch und Gefecht. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { ganz, grenze, r4 } from "./basis.ts";
import { heimat } from "./front.ts";
import { FEIND, feuer, haerte, type Lage, OFFEN, soll, zustand } from "./lage.ts";
import { AUF_SEE, AUSR, type Brigade, FZG, GES, GRA, NORMAL, PZ, RUECKZUG } from "./zustand.ts";

export function bewegeUndKaempfe(l: Lage) {
  const { z } = l;
  const { c, netz } = l.r;
  const w = c.bewegung;
  const angriffe = new Map<number, number[]>();
  const maske = l.frontmaske();
  const n = z.brigaden.length;
  for (let nr = 0; nr < n; nr++) {
    const b = z.brigaden[nr] as Brigade;
    if (b.lage === AUF_SEE) {
      if (--b.fort <= 0) landen(l, nr);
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
    const k = b.ort * 6 + e;
    const zug = netz.bahn[k] as number;
    const strasse = netz.marsch[k] as number;
    const zeit =
      recht === FEIND
        ? (strasse / w.feindesland) * (1 + w.feindNaehe * Math.min(4, bedrohung(l, b.staat, m)))
        : zug && !maske[b.ort] && !maske[m] && z.besitz[m] === l.r.k.kontrolle[m]
          ? Math.min(zug, strasse)
          : strasse;
    b.fort = r4(b.fort + (10 / zeit) * (0.3 + 0.7 * b.vorrat));
    b.grab = 0;
    if (b.fort < 1) continue;
    b.fort = 0;
    b.weg.shift();
    l.versetze(nr, m);
    if (recht === FEIND) {
      b.posten = -1;
      nimmEin(l, b, m);
    }
  }
  for (const [m, an] of angriffe) gefecht(l, m, an);
  stellungsfeuer(l);
  for (let nr = 0; nr < n; nr++) {
    const b = z.brigaden[nr] as Brigade;
    if (b.lage === AUF_SEE || b.kampf === z.stunde || b.menschen <= 0) continue;
    if (b.orga < 1) {
      b.orga = r4(Math.min(1, b.orga + c.kampf.orgaErholung * (0.2 + 0.8 * b.vorrat)));
      if (b.lage === RUECKZUG && b.orga > c.kampf.rueckzugOrga * 2.5) b.lage = NORMAL;
    }
    if (b.grab < 1 && !b.weg.length && b.lage === NORMAL) {
      const bau = (z.bau[b.ort] as number) / 100;
      if (b.grab < bau) b.grab = r4(Math.min(bau, b.grab + 1 / c.armee.besetzenStunden));
      else if (l.imKrieg[b.staat] || maske[b.ort]) b.grab = r4(Math.min(1, b.grab + 1 / c.kampf.eingrabenStunden));
    }
  }
}

/** Kampffähige Feinde rund um eine Zelle. Sie nehmen jeden unter Feuer, der in eine Lücke stößt. */
function bedrohung(l: Lage, staat: number, m: number): number {
  const nb = l.r.k.nachbarn;
  let n = 0;
  for (let e = m * 6; e < m * 6 + 6; e++) {
    const x = nb[e] as number;
    if (x === KEIN_NACHBAR) continue;
    for (let i = l.kopf[x] as number; i >= 0; i = l.naechste[i] as number) {
      const b = l.z.brigaden[i] as Brigade;
      if (b.lage === NORMAL && b.menschen > 0 && l.verfeindet(staat, b.staat)) n++;
    }
  }
  return n;
}

function landen(l: Lage, nr: number) {
  const b = l.z.brigaden[nr] as Brigade;
  b.fort = 0;
  if (l.darf(b.staat, b.ort) !== OFFEN) {
    const h = heimat(l, b.staat, b.ort);
    if (h < 0) {
      l.vernichte(nr);
      return;
    }
    b.fort = 48;
    b.ort = h;
    return;
  }
  b.lage = NORMAL;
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
export function nimmEin(l: Lage, b: Brigade, m: number) {
  const { z } = l;
  const alt = z.besitz[m] as number;
  const recht = l.r.k.kontrolle[m] as number;
  const neu = recht !== b.staat && l.freund[b.staat * l.S + recht] && !l.staat(recht).kapituliert ? recht : b.staat;
  z.besitz[m] = neu;
  z.bau[m] = Math.round((z.bau[m] as number) * l.r.c.armee.bauErobert);
  l.frontVeraltet();
  for (const w of z.kriege)
    if ((w.a.includes(b.staat) && w.b.includes(alt)) || (w.b.includes(b.staat) && w.a.includes(alt))) w.bewegung = r4(w.bewegung + 1);
  if (l.r.netz.depots.includes(m)) {
    const ort = l.r.netz.ortsname(m);
    l.melde(b.staat, "kampf", neu === b.staat ? `${ort} ist eingenommen.` : `${ort} ist für ${l.name(neu)} befreit.`, m);
    l.melde(alt, "kampf", `${ort} ist an ${l.name(b.staat)} gefallen.`, m);
  }
}

/** Zieht Verluste ab und verbucht sie. Teile von Stücken entscheidet der Zufall des Spielstands. */
function treffe(l: Lage, b: Brigade, menschen: number, fahrzeuge: number, geschuetze: number) {
  const { z } = l;
  const s = l.staat(b.staat);
  const v = s.bilanz.verloren;
  const m = Math.min(b.menschen, ganz(z, menschen));
  b.menschen -= m;
  s.gefallen += m;
  const nimm = (i: number, x: number) => {
    const n = Math.min(b.mat[i] as number, x);
    b.mat[i] = (b.mat[i] as number) - n;
    v[i] = (v[i] as number) + n;
  };
  nimm(AUSR, m);
  const f = b.mat[FZG] + b.mat[PZ];
  if (f > 0) {
    const x = ganz(z, fahrzeuge);
    const p = Math.min(x, ganz(z, (x * b.mat[PZ]) / f));
    nimm(PZ, p);
    nimm(FZG, x - p);
  }
  if (geschuetze > 0) nimm(GES, ganz(z, geschuetze));
}
/** Verschießt Granaten und liefert den Anteil des Wunschs, der da war */
function schiesse(l: Lage, b: Brigade, jeGeschuetz: number): [number, number] {
  if (!b.mat[GES]) return [0, 0];
  const will = b.mat[GES] * jeGeschuetz;
  const n = Math.min(b.mat[GRA], ganz(l.z, will));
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
  aufklaerer: boolean;
}
function stelleAuf(l: Lage, nummern: number[], platz: number, zuschlag: (b: Brigade) => number): Seite {
  const { c } = l.r;
  const br = l.z.brigaden;
  // Frische Truppen zuerst, so lösen sie erschöpfte ab
  const sortiert = nummern.slice().sort((x, y) => (br[y] as Brigade).orga - (br[x] as Brigade).orga || x - y);
  const s: Seite = { l: [], weich: 0, hart: 0, haerte: 0, geschuetze: 0, aufklaerer: false };
  let frei = platz;
  let menschen = 0;
  for (const nr of sortiert) {
    if (frei <= 0) break;
    const b = br[nr] as Brigade;
    const v = l.staat(b.staat).vorlagen.find((x) => x.id === b.vorlage);
    const breite = v ? soll(c, v.bat).breite : 8;
    const anteil = grenze(frei / breite, 0, 1);
    frei -= breite;
    const [voll] = schiesse(l, b, c.kampf.granatenKampf * anteil);
    const f = feuer(c, b, voll);
    const x = zustand(l, b) * zuschlag(b) * anteil;
    s.weich += f.weich * x;
    s.hart += f.hart * x;
    s.haerte += haerte(b) * b.menschen * anteil;
    s.geschuetze += b.mat[GES] * anteil * voll;
    menschen += b.menschen * anteil;
    if (v && v.bat[4] > 0) s.aufklaerer = true;
    s.l.push([nr, b.menschen * anteil]);
  }
  s.haerte = menschen ? s.haerte / menschen : 0;
  for (const e of s.l) e[1] = menschen ? e[1] / menschen : 0;
  return s;
}

function gefecht(l: Lage, m: number, an: number[]) {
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
  const platz = (kc.frontbreite + kc.frontbreiteWeitere * (richtungen - 1)) * (kc.platz[g] as number);
  const A = stelleAuf(l, an, platz, (b) => {
    const plan = l.armeen.get(b.armee);
    const fluss = (k.fluss[b.ort] as number) & (1 << netz.kante(b.ort, m)) ? kc.flussAngriff : 1;
    return fluss * (1 + (plan?.los ? c.armee.planBonus * plan.plan : 0));
  });
  // Wer neu ankommt, findet in ausgebauten Zellen schon Gräben vor
  const bau = ((z.bau[m] as number) / 100) * c.armee.bauSofort;
  const deckung = (b: Brigade) => (b.lage === RUECKZUG ? b.grab : Math.max(b.grab, bau));
  const D = stelleAuf(l, ab, platz, (b) => (1 + kc.eingrabenBonus * deckung(b)) * (b.lage === RUECKZUG ? kc.aufDerFlucht : 1));
  const schutz = kc.gelaende[g] as number;
  const lageA = 1 + (A.aufklaerer ? c.aufklaerung.lageBonus : 0);
  const lageD = 1 + (D.aufklaerer ? c.aufklaerung.lageBonus : 0);
  const wirkA = (A.weich * (1 - D.haerte) + A.hart * D.haerte) * lageA;
  const wirkD = (D.weich * (1 - A.haerte) + D.hart * A.haerte) * lageD;
  const q = grenze(wirkA / Math.max(0.01, wirkD * schutz), 0.05, 20);
  for (const [nr, anteil] of D.l) {
    const b = z.brigaden[nr] as Brigade;
    const offen = ((1 - kc.deckungEingegraben * deckung(b)) * anteil * wirkA) / schutz;
    treffe(l, b, kc.verlustMenschen * offen, kc.verlustFahrzeuge * offen, kc.verlustGeschuetze * A.geschuetze * anteil);
    b.orga = r4(Math.max(0, b.orga - kc.orgaJeStunde * grenze(q, 0.2, 5) * (0.6 + 0.4 * Math.min(1, anteil * D.l.length))));
    b.kampf = z.stunde;
  }
  for (const [nr, anteil] of A.l) {
    const b = z.brigaden[nr] as Brigade;
    const offen = kc.angreiferOffen * anteil * wirkD;
    treffe(l, b, kc.verlustMenschen * offen, kc.verlustFahrzeuge * offen, kc.verlustGeschuetze * D.geschuetze * anteil);
    b.orga = r4(Math.max(0, b.orga - kc.orgaAngriff - kc.orgaJeStunde * grenze(1 / q, 0.2, 5)));
    b.grab = r4(Math.max(0, b.grab - kc.grabVerlustAngriff));
    b.kampf = z.stunde;
    if (b.menschen < 200) l.vernichte(nr);
    else if (b.orga <= kc.rueckzugOrga * 1.5) {
      b.weg = [];
      b.fort = 0;
    }
  }
  for (const [nr] of D.l) {
    const b = z.brigaden[nr] as Brigade;
    if (b.menschen < 200) l.vernichte(nr);
    else if (b.orga <= kc.rueckzugOrga) weiche(l, nr, m);
  }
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
    l.melde(b.staat, "kampf", `Eine Brigade ist eingekesselt und verloren: ${l.r.netz.ortsname(m)}.`, m);
    l.vernichte(nr);
    return;
  }
  const v = l.staat(b.staat).bilanz.verloren;
  for (const i of [FZG, PZ, GES, GRA]) {
    const n = Math.min(b.mat[i] as number, ganz(l.z, (b.mat[i] as number) * l.r.c.kampf.rueckzugVerlust));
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

/** Artillerie an ruhiger Front */
function stellungsfeuer(l: Lage) {
  const { z } = l;
  const { c, k } = l.r;
  const kc = c.kampf;
  const maske = l.frontmaske();
  for (let nr = 0; nr < z.brigaden.length; nr++) {
    const b = z.brigaden[nr] as Brigade;
    if (!maske[b.ort] || b.lage !== NORMAL || !b.mat[GES] || !b.mat[GRA] || b.kampf === z.stunde || b.menschen <= 0) continue;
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
      const [, n] = schiesse(l, b, kc.granatenStellung);
      const x = (n * kc.verlustJeGranate * (1 - kc.deckungEingegraben * ziel.grab)) / (kc.gelaende[k.gelaende[m] as number] as number);
      treffe(l, ziel, x, x * 0.03, x * 0.01);
      break;
    }
  }
}
