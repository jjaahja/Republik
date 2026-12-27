/** Nachschub von den Städten zur Truppe und Ersatz aus Reserve und Lager. */
import { KEIN_NACHBAR, KEINE_SEE } from "../shared/karte.ts";
import { grenze, r4 } from "./basis.ts";
import { marschrecht } from "./front.ts";
import { VERSORGER } from "../shared/generaele.ts";
import { eigenschaft } from "./generaele.ts";
import { treibstoff } from "./industrie.ts";
import { ausStadtlagern, verduenne } from "./kampfweise.ts";
import { type Lage, OFFEN, type Soll, soll } from "./lage.ts";
import { einfuhrausfall, seeanteil, seeanteile } from "./seewege.ts";
import {
  AUF_SEE,
  AUSBRUCH,
  BORDRAKETE,
  type Brigade,
  DROHNE,
  FZG,
  GES,
  GRA,
  TRAEGER,
  type Vorrat,
  Z_BAHN,
  Z_DEPOT,
  Z_HAFEN,
} from "./zustand.ts";

export function sollVon(l: Lage, b: Brigade): Soll {
  const v = l.staat(b.staat).vorlagen.find((x) => x.id === b.vorlage);
  return soll(l.r.c, v?.bat ?? [1, 0, 0, 0, 0, 0, 0]);
}
let bedarf = new Float32Array(0);
let anteil = new Float32Array(0);
let benutzt = new Uint8Array(0);
/** Arbeitsfelder für die Kesselsuche: 0 offen, 1 abgeschnitten, 2 angebunden */
let urteil = new Uint8Array(0);
let gesehen = new Uint32Array(0);
let suche = 0;

/**
 * Depots in einem Kessel liefern nichts. Als Kessel gilt ein kleines Gebiet ohne eigene Hauptstadt, aus dem kein Weg
 * in den Rest des Landes führt, weder an Land noch über einen Hafen mit offenem Seeweg.
 */
export function angebunden(l: Lage, staat: number, depots: number[]): number[] {
  const { k, c } = l.r;
  if (urteil.length !== k.n) {
    urteil = new Uint8Array(k.n);
    gesehen = new Uint32Array(k.n);
  }
  const recht = l.rechte(staat);
  const { besitz } = l.z;
  const alle: number[] = [];
  let see: Float64Array | null = null;
  /** Kommt über diesen Hafen genug an? */
  const hafen = (i: number) => {
    const zone = k.seezone[i] as number;
    if (zone === KEINE_SEE) return 0 > c.see.versorgungAb;
    see ??= seeanteile(l, staat);
    return (see[zone] as number) > c.see.versorgungAb;
  };
  const gut = depots.filter((d) => {
    if (urteil[d]) return urteil[d] === 2;
    const nr = ++suche;
    const da = [d];
    gesehen[d] = nr;
    let ja = false;
    for (let j = 0; j < da.length; j++) {
      const i = da[j] as number;
      if (
        urteil[i] === 2 ||
        ((k.anlagen[i] as number) & 1 && hafen(i)) ||
        k.staaten[besitz[i] as number]?.haupt === i ||
        da.length > c.nachschub.kesselZellen
      ) {
        ja = true;
        break;
      }
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = k.nachbarn[e] as number;
        if (m === KEIN_NACHBAR || gesehen[m] === nr || recht[besitz[m] as number] !== OFFEN) continue;
        gesehen[m] = nr;
        da.push(m);
      }
    }
    for (const i of da) {
      urteil[i] = ja ? 2 : 1;
      alle.push(i);
    }
    return ja;
  });
  for (const i of alle) urteil[i] = 0;
  return gut;
}

/** Berechnet für jede Brigade eines Staats, welcher Teil ihres Bedarfs ankommt, und füllt Vorräte und Granaten auf. */
export function versorge(l: Lage, staat: number) {
  const { c, k, netz } = l.r;
  const n = c.nachschub;
  const br = (l.jeStaat[staat] ?? []).filter((b) => b.lage !== AUF_SEE && b.menschen > 0 && !l.tot.has(b));
  if (!br.length) return;
  const tage = n.alleStunden / 24;
  const lager = l.staat(staat).lager;
  const krieg = l.imKrieg[staat] === 1;
  if (krieg) {
    if (bedarf.length !== k.n) {
      bedarf = new Float32Array(k.n);
      anteil = new Float32Array(k.n);
      benutzt = new Uint8Array(k.n);
    }
    const quellen = angebunden(
      l,
      staat,
      netz.depots.filter((d) => l.darf(staat, d) === OFFEN),
    );
    // Brückenköpfe leben von dem, was über den Strand oder einen eroberten Hafen kommt
    /** Umschlag in Tonnen und der Teil, der die Fahrt übersteht */
    const strand = new Map<number, [number, number]>();
    const landeAus = (i: number) => {
      const hafen = (k.anlagen[i] as number) & 1 ? 1 - (l.z.schaeden[i]?.[Z_HAFEN] ?? 0) / 100 : 0;
      strand.set(i, [Math.max(c.see.strandTonnen, c.see.hafenTonnen * hafen), seeanteil(l, staat, k.seezone[i] as number)]);
    };
    for (const [s, i] of l.z.koepfe) if (l.freund[staat * l.S + s] && l.darf(staat, i) === OFFEN && !quellen.includes(i)) landeAus(i);
    const recht = marschrecht(l, staat);
    // Auf fremden Landmassen ohne Depot braucht das erste Feld niemanden zu suchen
    const { landmasse } = netz;
    const versorgt = new Set([...quellen, ...strand.keys()].map((i) => landmasse[i]));
    const ziele = [...new Set(br.map((b) => b.ort))];
    netz.feld([...quellen, ...strand.keys()], recht, { ziele: ziele.filter((i) => versorgt.has(landmasse[i])) });
    // Inseln und Außenposten ohne eigenes Depot: Was sie brauchen, kommt über ihre Häfen
    const offen = ziele.filter((i) => netz.dauer(i) < 0);
    if (offen.length) {
      const dort = new Set(offen.map((i) => landmasse[i]));
      const haefen = l.r.see.haefen.filter(
        (h) =>
          dort.has(landmasse[h]) && netz.dauer(h) < 0 && l.freund[staat * l.S + (l.z.besitz[h] as number)] && l.darf(staat, h) === OFFEN,
      );
      haefen.forEach(landeAus);
      if (haefen.length) netz.feld(haefen, recht, { ziele: offen, weiter: true });
    }
    // Nur wo Bedarf vorbeikommt, gibt es etwas zu rechnen: die Wege von der Truppe zurück zum Depot, von innen nach außen
    for (const b of br)
      if (netz.dauer(b.ort) >= 0)
        for (let i = b.ort; !benutzt[i]; i = netz.vorgaenger(i)) {
          benutzt[i] = 1;
          if (!netz.dauer(i)) break;
        }
    const reihe: number[] = [];
    for (let r = 0; r < netz.anzahl; r++) {
      const i = netz.reihe[r] as number;
      if (!benutzt[i]) continue;
      benutzt[i] = 0;
      bedarf[i] = 0;
      reihe.push(i);
    }
    for (const b of br) {
      if (netz.dauer(b.ort) < 0) continue;
      const s = sollVon(l, b);
      const kampf = b.kampf >= 0 && l.z.stunde - b.kampf < 24 ? n.kampfFaktor : 1;
      bedarf[b.ort] = (bedarf[b.ort] as number) + s.tonnen * kampf + (s.mat[GRA] - b.mat[GRA]) * n.tonnenJeGranate;
    }
    // Bedarf von außen zum Depot aufsummieren, dann die Kapazität von innen nach außen verteilen
    for (let r = reihe.length - 1; r >= 0; r--) {
      const i = reihe[r] as number;
      if (!netz.dauer(i)) continue;
      const v = netz.vorgaenger(i);
      bedarf[v] = (bedarf[v] as number) + (bedarf[i] as number);
    }
    const unruhe = l.unruhe();
    for (const i of reihe) {
      const d = netz.dauer(i);
      const kaputt = l.z.schaeden[i];
      const strecke = (kaputt ? 1 - (kaputt[Z_BAHN] as number) / 100 : 1) * (1 - c.besatzung.nachschub * (unruhe[i] as number));
      const hier = Math.min(1, ((netz.tonnen[i] as number) * strecke) / Math.max(1, bedarf[i] as number));
      const ueberSee = strand.get(i);
      if (d) anteil[i] = Math.min(anteil[netz.vorgaenger(i)] as number, hier);
      else if (ueberSee !== undefined) {
        // Gegen Verluste schickt der Nachschub mehr los als nötig, aber nicht beliebig viel mehr
        const [tonnen, an] = ueberSee;
        anteil[i] = Math.min(1, an * Math.min(c.see.mehrFracht, tonnen / Math.max(1, bedarf[i] as number)));
      } else anteil[i] = kaputt ? 1 - (kaputt[Z_DEPOT] as number) / 100 : 1;
    }
    const einfuhr = (1 - c.see.versorgungAnteil * einfuhrausfall(l, staat)) * treibstoff(l, staat);
    for (const b of br) {
      const d = netz.dauer(b.ort);
      // Wer den Himmel verloren hat, fährt nur noch nachts
      const luft = 1 - c.luft.nachschubBremse * Math.max(0, -l.vorteil(staat, b.ort));
      b.versorgt = d < 0 ? 0 : r4((anteil[b.ort] as number) * luft * einfuhr * Math.exp((-d / 10 / n.reichweite) * Math.log(3)));
    }
  }
  for (const b of br) {
    if (!krieg) b.versorgt = 1;
    if (b.versorgt >= 1 && b.vorrat >= 1 && !b.mat[GES]) continue;
    // Wer ausbricht, hat den Tross zurückgelassen und trägt nur noch das Nötigste
    const karg = b.befehl === AUSBRUCH ? c.kessel.ausbruchVerbrauch : 1;
    const kampf = (b.kampf >= 0 && l.z.stunde - b.kampf < 24 ? n.kampfFaktor : 1) * karg;
    const ziel = Math.min(1, b.versorgt * 1.25);
    b.vorrat = r4(
      b.vorrat < ziel
        ? Math.min(ziel, b.vorrat + n.auffuellenJeTag * tage * b.versorgt)
        : Math.max(ziel, b.vorrat - ((tage / n.vorratTage) * kampf) / ausStadtlagern(l, b) / (1 + eigenschaft(l, b.armee, VERSORGER))),
    );
    const fehlt = b.mat[GES] * c.kampf.granatenJeGeschuetz - b.mat[GRA];
    if (fehlt > 0) {
      const x = Math.min(lager[GRA], Math.ceil(fehlt * b.versorgt));
      lager[GRA] -= x;
      b.mat[GRA] += x;
    }
  }
}

/** Täglicher Ersatz. Der Schwerpunkt an der Front zuerst, dann die übrige Front, neue Verbände zuletzt. Material bleibt dabei in der Bilanz des Staats. */
export function frischeAuf(l: Lage, staat: number) {
  const { c } = l.r;
  const s = l.staat(staat);
  const maske = l.frontmaske();
  const jetzt = l.z.stunde;
  const schwer = new Set(l.z.gruppen.filter((g) => g.staat === staat && g.schwer).map((g) => g.schwer));
  const rang = (b: Brigade) => (b.bereit > jetzt ? 3 : !maske[b.ort] ? 2 : schwer.has(b.armee) ? 0 : 1);
  const br = (l.jeStaat[staat] ?? []).filter((b) => b.lage !== AUF_SEE && !l.tot.has(b)).sort((x, y) => rang(x) - rang(y) || x.id - y.id);
  const tausche = (hat: number, will: number, vorrat: number, hoechstens: number) =>
    will >= hat ? Math.min(will - hat, vorrat, Math.ceil(hoechstens)) : will - hat;
  for (const b of br) {
    const w = sollVon(l, b);
    const tempo = b.bereit > jetzt ? 1.5 / c.menschen.brigadeTage : c.menschen.auffrischenProTag * grenze(b.versorgt, 0, 1);
    const m = tausche(b.menschen, w.menschen, s.reserve, w.menschen * tempo);
    if (m > 0 && b.menschen > 0) b.orga = r4((b.orga * (b.menschen + m * 0.5)) / (b.menschen + m));
    verduenne(l, b, m);
    b.menschen += m;
    s.reserve -= m;
    for (let i = 0; i < 5; i++) {
      if (i === GRA && b.bereit <= jetzt && (b.mat[GRA] as number) <= w.mat[GRA]) continue;
      const x = tausche(b.mat[i] as number, w.mat[i] as number, s.lager[i] as number, (w.mat[i] as number) * tempo);
      b.mat[i] = (b.mat[i] as number) + x;
      s.lager[i] = (s.lager[i] as number) - x;
    }
  }
}
/** Was ein Staat an Material besitzt, im Lager, bei der Truppe und in der Luft */
export function bestand(l: Lage, staat: number): Vorrat {
  const { z } = l;
  const m = [...l.staat(staat).lager] as Vorrat;
  const dazu = (i: number, n: number) => {
    m[i] = (m[i] as number) + n;
  };
  for (const b of z.brigaden) if (b.staat === staat) for (let i = 0; i < 5; i++) dazu(i, b.mat[i] as number);
  for (const g of z.geschwader) if (g.staat === staat) dazu(g.art, g.zahl + g.kaputt);
  for (const x of z.stellungen) if (x.staat === staat) dazu(x.art, x.zahl);
  for (const f of z.flotten) {
    if (f.staat !== staat) continue;
    for (let i = 0; i < 5; i++) dazu(TRAEGER + i, (f.schiffe[i] as number) + (f.dock[i] as number));
    dazu(BORDRAKETE, f.bord);
  }
  const { werkstatt } = l.staat(staat);
  for (let i = 0; i < 3; i++) dazu(FZG + i, werkstatt[i] as number);
  for (const x of z.lieferungen) if (x.an === staat) dazu(x.gut, x.zahl);
  for (const x of z.schlaege) if (x.staat === staat) for (let i = 0; i < 3; i++) dazu(DROHNE + i, x.n[i] as number);
  return m;
}
