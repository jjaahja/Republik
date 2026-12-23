/** Nachschub von den Städten zur Truppe und Ersatz aus Reserve und Lager. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { grenze, r4 } from "./basis.ts";
import { marschrecht } from "./front.ts";
import { type Lage, OFFEN, type Soll, soll } from "./lage.ts";
import { AUF_SEE, type Brigade, GES, GRA, type Material } from "./zustand.ts";

export function sollVon(l: Lage, b: Brigade): Soll {
  const v = l.staat(b.staat).vorlagen.find((x) => x.id === b.vorlage);
  return soll(l.r.c, v?.bat ?? [1, 0, 0, 0, 0]);
}
let bedarf = new Float32Array(0);
let anteil = new Float32Array(0);

/**
 * Depots in einem Kessel liefern nichts. Als Kessel gilt ein kleines Gebiet ohne eigene Hauptstadt und ohne Hafen,
 * aus dem kein Weg in den Rest des Landes führt.
 */
function angebunden(l: Lage, staat: number, depots: number[]): number[] {
  const { k, c } = l.r;
  const urteil = new Map<number, boolean>();
  return depots.filter((d) => {
    const schon = urteil.get(d);
    if (schon !== undefined) return schon;
    const da = new Set([d]);
    let ja = false;
    for (const i of da) {
      const besitzer = l.z.besitz[i] as number;
      const bekannt = urteil.get(i);
      if (bekannt || (k.anlagen[i] as number) & 1 || k.staaten[besitzer]?.haupt === i || da.size > c.nachschub.kesselZellen) {
        ja = true;
        break;
      }
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = k.nachbarn[e] as number;
        if (m !== KEIN_NACHBAR && l.darf(staat, m) === OFFEN) da.add(m);
      }
    }
    for (const i of da) urteil.set(i, ja);
    return ja;
  });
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
    }
    const quellen = angebunden(
      l,
      staat,
      netz.depots.filter((d) => l.darf(staat, d) === OFFEN),
    );
    const offen = new Set(br.map((b) => b.ort));
    const reihe: number[] = [];
    netz.feld(quellen, marschrecht(l, staat), (i) => offen.delete(i) && offen.size === 0, reihe);
    for (const i of reihe) bedarf[i] = 0;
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
    for (const i of reihe) {
      const d = netz.dauer(i);
      const hier = Math.min(1, (netz.tonnen[i] as number) / Math.max(1, bedarf[i] as number));
      anteil[i] = d ? Math.min(anteil[netz.vorgaenger(i)] as number, hier) : 1;
    }
    for (const b of br) {
      const d = netz.dauer(b.ort);
      b.versorgt = d < 0 ? 0 : r4((anteil[b.ort] as number) * Math.exp((-d / 10 / n.reichweite) * Math.log(3)));
    }
  }
  for (const b of br) {
    if (!krieg) b.versorgt = 1;
    if (b.versorgt >= 1 && b.vorrat >= 1 && !b.mat[GES]) continue;
    const kampf = b.kampf >= 0 && l.z.stunde - b.kampf < 24 ? n.kampfFaktor : 1;
    const ziel = Math.min(1, b.versorgt * 1.25);
    b.vorrat = r4(
      b.vorrat < ziel
        ? Math.min(ziel, b.vorrat + n.auffuellenJeTag * tage * b.versorgt)
        : Math.max(ziel, b.vorrat - (tage / n.vorratTage) * kampf),
    );
    const fehlt = b.mat[GES] * c.kampf.granatenJeGeschuetz - b.mat[GRA];
    if (fehlt > 0) {
      const x = Math.min(lager[GRA], Math.ceil(fehlt * b.versorgt));
      lager[GRA] -= x;
      b.mat[GRA] += x;
    }
  }
}

/** Täglicher Ersatz. Truppen an der Front zuerst, neue Verbände zuletzt. Material bleibt dabei in der Bilanz des Staats. */
export function frischeAuf(l: Lage, staat: number) {
  const { c } = l.r;
  const s = l.staat(staat);
  const maske = l.frontmaske();
  const jetzt = l.z.stunde;
  const rang = (b: Brigade) => (b.bereit > jetzt ? 2 : maske[b.ort] ? 0 : 1);
  const br = (l.jeStaat[staat] ?? []).filter((b) => b.lage !== AUF_SEE && !l.tot.has(b)).sort((x, y) => rang(x) - rang(y) || x.id - y.id);
  const tausche = (hat: number, will: number, vorrat: number, hoechstens: number) =>
    will >= hat ? Math.min(will - hat, vorrat, Math.ceil(hoechstens)) : will - hat;
  for (const b of br) {
    const w = sollVon(l, b);
    const tempo = b.bereit > jetzt ? 1.5 / c.menschen.brigadeTage : c.menschen.auffrischenProTag * grenze(b.versorgt, 0, 1);
    const m = tausche(b.menschen, w.menschen, s.reserve, w.menschen * tempo);
    if (m > 0 && b.menschen > 0) b.orga = r4((b.orga * (b.menschen + m * 0.5)) / (b.menschen + m));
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
/** Was ein Staat an Material besitzt, im Lager und bei der Truppe */
export function bestand(l: Lage, staat: number): Material {
  const m = [...l.staat(staat).lager] as Material;
  for (const b of l.z.brigaden) if (b.staat === staat) for (let i = 0; i < 5; i++) m[i] = (m[i] as number) + (b.mat[i] as number);
  return m;
}
