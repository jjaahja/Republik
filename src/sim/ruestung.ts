/** Rüstung und Menschen: einmal am Tag je Staat. */
import { ganz, grenze, r4 } from "./basis.ts";
import { FERTIGUNG, stoffbremse, stufe, strommangel } from "./industrie.ts";
import type { Lage } from "./lage.ts";
import { bestand } from "./nachschub.ts";
import { einfuhrausfall } from "./seewege.ts";
import { REKRUTEN, RUESTUNG, traegt } from "./rueckhalt.ts";
import { lieferbar, N_GUT, type Vorrat, Z_RUESTUNG } from "./zustand.ts";

/** Rüstungsausgaben am Tag in Millionen US-Dollar, umgerechnet auf Kaufkraft */
export function ruestungProTag(l: Lage, staat: number): number {
  const { c, k, heere, startWert } = l.r;
  const r = c.ruestung;
  const s = l.staat(staat);
  const st = k.staaten[staat];
  if (!st || s.kapituliert) return 0;
  const kopf = st.bev ? (st.bip * 1e6) / st.bev : 1;
  const kaufkraft = grenze((r.kaufkraftBezug / Math.max(100, kopf)) ** r.kaufkraft, 1, r.kaufkraftHoechstens);
  const start = startWert[staat] as number;
  const land = start > 0 ? grenze((l.zaehlung().wert[staat] as number) / start, 0, 2) : 1;
  const auslastung = r.friedensanteil + (1 - r.friedensanteil) * s.wirtschaft;
  const ohne = 1 - (c.menschen.aushebungKostet[s.aushebung] ?? 0);
  return (
    ((heere[st.id]?.etat ?? 0) / 365) *
    r.anteil *
    auslastung *
    kaufkraft *
    land *
    ohne *
    s.leistung *
    traegt(l, staat, RUESTUNG) *
    (1 + c.industrie.fertigungJeStufe * stufe(l, staat, FERTIGUNG)) *
    (1 - (c.industrie.forschungKostet[s.forschung.anteil] ?? 0)) *
    (1 - c.industrie.stromWirkung * strommangel(l, staat)) *
    (1 - betriebsschaden(l, staat)) *
    (1 - c.industrie.vorprodukte * einfuhrausfall(l, staat))
  );
}
/** Anteil der Rüstung, der durch Schäden an den Betrieben gerade ausfällt. Jede Großstadt trägt nach ihrer Größe bei. */
export function betriebsschaden(l: Lage, staat: number): number {
  let summe = 0;
  let aus = 0;
  let getroffen = false;
  for (const i in l.z.schaeden)
    if (l.z.besitz[Number(i)] === staat && (l.z.schaeden[i] as number[])[Z_RUESTUNG]) {
      getroffen = true;
      break;
    }
  if (!getroffen) return 0;
  for (const d of l.r.netz.depots) {
    if (l.z.besitz[d] !== staat) continue;
    const w = l.r.k.bev[d] as number;
    summe += w;
    aus += (w * (l.z.schaeden[d]?.[Z_RUESTUNG] ?? 0)) / 100;
  }
  return summe ? aus / summe : 0;
}
/** Stücke am Tag je Linie */
export function produktion(l: Lage, staat: number): Vorrat {
  const s = l.staat(staat);
  const geld = ruestungProTag(l, staat);
  const summe = s.linien.reduce((a, x) => a + x, 0) || 1;
  return s.linien.map(
    (x, i) => (geld * (x / summe) * (s.anlauf[i] as number) * stoffbremse(l, staat, i)) / (l.r.c.ruestung.kosten[i] as number),
  ) as unknown as Vorrat;
}
/** Neue Aufteilung. Was wächst, muss erst anlaufen, was schrumpft, läuft weiter. */
export function setzeLinien(l: Lage, staat: number, neu: Vorrat) {
  const s = l.staat(staat);
  const a = s.linien.reduce((x, y) => x + y, 0) || 1;
  const b = neu.reduce((x, y) => x + y, 0) || 1;
  for (let i = 0; i < N_GUT; i++) {
    const alt = (s.linien[i] as number) / a;
    const jetzt = (neu[i] as number) / b;
    if (jetzt > alt) s.anlauf[i] = r4(((s.anlauf[i] as number) * alt) / jetzt);
  }
  s.linien = [...neu];
}
/** Rekruten am Tag bei der gewählten Aushebung */
export const rekruten = (l: Lage, staat: number) =>
  Math.round(
    ((l.zaehlung().bev[staat] as number) / 1e6) * (l.r.c.menschen.aushebung[l.staat(staat).aushebung] ?? 0) * traegt(l, staat, REKRUTEN),
  );
/** Reparationen: Ein Teil dessen, was heute fertig wurde, geht an den Gläubiger */
function leiste(l: Lage, staat: number, gut: number, fertig: number) {
  if (!lieferbar(gut)) return;
  const s = l.staat(staat);
  for (const [von, an, anteil, bis] of l.z.reparationen) {
    if (von !== staat || bis <= l.z.stunde || l.staat(an).kapituliert) continue;
    const n = Math.min(s.lager[gut] as number, ganz(l.z, (fertig * anteil) / 100));
    const e = l.staat(an);
    s.lager[gut] = (s.lager[gut] as number) - n;
    s.bilanz.geliefert[gut] = (s.bilanz.geliefert[gut] as number) - n;
    e.lager[gut] = (e.lager[gut] as number) + n;
    e.bilanz.geliefert[gut] = (e.bilanz.geliefert[gut] as number) + n;
  }
}
export function tagesarbeit(l: Lage, staat: number) {
  const { c } = l.r;
  const s = l.staat(staat);
  if (s.kapituliert) return;
  const krieg = l.imKrieg[staat] === 1;
  const ziel = c.industrie.auslastung[s.mobil] ?? 0;
  const schritt = 1 / c.ruestung.kriegswirtschaftTage;
  s.wirtschaft = r4(s.wirtschaft + grenze(ziel - s.wirtschaft, -schritt, schritt));
  const p = produktion(l, staat);
  for (let i = 0; i < N_GUT; i++) {
    const x = (s.rest[i] as number) + (p[i] as number);
    const n = Math.floor(x);
    s.rest[i] = r4(x - n);
    s.lager[i] = (s.lager[i] as number) + n;
    s.bilanz.produziert[i] = (s.bilanz.produziert[i] as number) + n;
    if (n && l.z.reparationen.length) leiste(l, staat, i, n);
    s.anlauf[i] = r4(Math.min(1, (s.anlauf[i] as number) + 1 / c.ruestung.anlaufTage));
  }
  const tag = Math.floor(l.z.stunde / 24);
  let voll = 0;
  s.ausbildung = s.ausbildung.filter(([t, n]) => {
    if (t > tag) return true;
    voll += n;
    return false;
  });
  s.reserve += voll;
  if (krieg || s.reserve < s.anfangstruppe * c.menschen.startReserve) {
    const n = rekruten(l, staat);
    if (n > 0) {
      // In Wochen gebündelt, damit der Spielstand klein bleibt
      const fertig = Math.ceil((tag + c.menschen.ausbildungTage) / 7) * 7;
      const x = s.ausbildung.find(([t]) => t === fertig);
      if (x) x[1] += n;
      else s.ausbildung.push([fertig, n]);
    }
  }
}
/** Bestand gleich Anfang plus Produktion minus Verbrauch und Verlust? Liefert die Abweichung je Gut. */
export function bilanzfehler(l: Lage, staat: number): Vorrat {
  const b = l.staat(staat).bilanz;
  return bestand(l, staat).map(
    (x, i) =>
      x -
      ((b.anfang[i] as number) +
        (b.produziert[i] as number) -
        (b.verbraucht[i] as number) -
        (b.verloren[i] as number) +
        (b.geliefert[i] as number)),
  ) as unknown as Vorrat;
}
