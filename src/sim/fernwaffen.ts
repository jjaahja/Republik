/** Angriffsdrohnen, Marschflugkörper und ballistische Raketen: Start, Abwehr, Einschlag, Schäden. */
import { ganz, grenze, r4, zufall } from "./basis.ts";
import { E_LUFT } from "../shared/operationen.ts";
import { bucheEinschlag, bucheVerlust, vorgemerkt } from "./einsatzbuch.ts";
import { fest, LUFTABWEHR, stufe, treibstoff } from "./industrie.ts";
import type { Lage } from "./lage.ts";
import { triffHafen } from "./see.ts";
import {
  AB_MITTEL,
  AB_NAH,
  AB_WEIT,
  type Armee,
  DROHNE,
  FRONTDROHNE,
  GRA,
  JET,
  MITTEL,
  NAH,
  type Schlag,
  SCHUTZ,
  Z_ABWEHR,
  Z_BAHN,
  Z_DEPOT,
  Z_FLUGPLATZ,
  Z_HAFEN,
  Z_RAFFINERIE,
  Z_RUESTUNG,
  Z_STROM,
} from "./zustand.ts";

export type Salve = [number, number, number];
export const WAFFEN = ["Drohnen", "Marschflugkörper", "ballistische Raketen"] as const;
const ZIELNAME = ["Depot", "Bahn", "Flugplatz", "Rüstungsbetriebe", "Luftabwehr", "Hafen", "Kraftwerke", "Raffinerie"] as const;

/** Alle Orte, von denen aus dieser Staat schießen kann */
export function startplaetze(l: Lage, s: number): number[] {
  const { besitz } = l.z;
  const da: number[] = [];
  for (const liste of [l.r.netz.depots, l.r.flugplaetze]) for (const i of liste) if (besitz[i] === s) da.push(i);
  return da;
}
/** Nächster Ort, von dem aus geschossen werden kann, und die Entfernung */
export function startplatz(l: Lage, s: number, ziel: number, plaetze: readonly number[] = startplaetze(l, s)): [number, number] {
  const { netz } = l.r;
  let best = -1;
  let min = Infinity;
  for (const i of plaetze) {
    const d = netz.nah(i, ziel);
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return [best, best < 0 ? Infinity : netz.km(best, ziel)];
}
/** Gibt es an diesem Ort etwas von dieser Art zu treffen? */
export function istZiel(l: Lage, ziel: number, art: number): boolean {
  const { r, z } = l;
  if (art === Z_DEPOT || art === Z_RUESTUNG || art === Z_STROM) return r.istDepot[ziel] === 1;
  if (art === Z_BAHN) return (r.k.schiene[ziel] as number) > 0;
  if (art === Z_FLUGPLATZ) return r.istFlugplatz[ziel] === 1;
  if (art === Z_RAFFINERIE) return fest(r).istRaffinerie[ziel] === 1;
  if (art === Z_HAFEN) return ((r.k.anlagen[ziel] as number) & 1) === 1;
  return z.stellungen.some((x) => x.ort === ziel);
}
/** Schickt eine Salve los. Alles kommt gleichzeitig an, die schnelleren Waffen starten später. */
export function starte(l: Lage, s: number, ziel: number, art: number, n: Salve): Schlag | null {
  const { z } = l;
  const c = l.r.c.fern;
  const st = l.staat(s);
  const [von, km] = startplatz(l, s, ziel);
  if (von < 0) return null;
  const da = n.map((x, i) =>
    km <= (c.reichweite[i] as number) ? Math.min(x, st.lager[DROHNE + i] as number, c.hoechstensJeSchlag[i] as number) : 0,
  ) as Salve;
  if (!da.some((x) => x > 0)) return null;
  let dauer = 0;
  da.forEach((x, i) => {
    if (x) dauer = Math.max(dauer, km / (c.kmJeStunde[i] as number));
    st.lager[DROHNE + i] = (st.lager[DROHNE + i] as number) - x;
  });
  const ab = z.stunde + c.vorbereitungStunden;
  const neu: Schlag = { id: ++z.zaehler, staat: s, von, ziel, art, n: da, ab, an: ab + Math.max(1, Math.ceil(dauer)) };
  z.schlaege.push(neu);
  return neu;
}

/** Stündlich: Was ist angekommen? */
export function fliege(l: Lage) {
  const { z } = l;
  if (!z.schlaege.length) return;
  const da = z.schlaege.filter((x) => x.an <= z.stunde);
  if (!da.length) return;
  z.schlaege = z.schlaege.filter((x) => x.an > z.stunde);
  for (const x of da) einschlag(l, x);
}

interface Schicht {
  staat: number;
  kanaele: number;
}
/** Wer schützt diesen Ort mit was? */
export function schirm(l: Lage, ziel: number, wer: number): { nah: Schicht[]; mittel: Schicht[]; weit: Schicht[]; jaeger: number } {
  const { z, r } = l;
  const c = r.c.fern;
  const nah: Schicht[] = [{ staat: wer, kanaele: Math.round(l.staat(wer).lager[NAH] * c.nahAnteil * (c.kanaele[0] as number)) }];
  const mittel: Schicht[] = [];
  const weit: Schicht[] = [];
  for (const x of z.stellungen) {
    if (!l.freund[wer * l.S + x.staat] || x.bis > z.stunde) continue;
    const i = x.art === MITTEL ? 0 : 1;
    if (r.netz.km(x.ort, ziel) > (c.reichweiteAbwehr[i] as number)) continue;
    (i ? weit : mittel).push({ staat: x.staat, kanaele: x.zahl * (c.kanaele[i + 1] as number) });
  }
  let jaeger = 0;
  const zone = r.k.zone[ziel];
  for (const g of z.geschwader)
    if (g.art === JET && g.auftrag === SCHUTZ && g.zone === zone && g.bis <= z.stunde && l.freund[wer * l.S + g.staat])
      jaeger += g.zahl * fluegeJeRunde(l, g.staat, 0);
  return { nah, mittel, weit, jaeger };
}
/** Einsätze je Maschine in einer Runde Luftkrieg */
export function fluegeJeRunde(l: Lage, staat: number, art: number): number {
  const c = l.r.c.luft;
  return (((c.fluegeJeTag[art] as number) * c.alleStunden) / 24) * (l.guete(staat) / 95) ** c.flugGuete * treibstoff(l, staat);
}

/** Läuft die Salve durch die Abwehr. Verbraucht Munition und liefert, was durchkommt. */
export function wehreAb(l: Lage, ziel: number, wer: number, n: Readonly<Salve>): Salve {
  const { z } = l;
  const c = l.r.c.fern;
  const s = schirm(l, ziel, wer);
  const { feuer } = l.staat(wer);
  const alle = n[0] / c.drohnenZeit + n[1] + n[2];
  // Mehr Ziele als Kanäle: Die Bedienung verliert den Überblick, auch bei den wichtigen Zielen
  const kanaele = [...s.nah, ...s.mittel, ...s.weit].reduce((a, x) => a + x.kanaele, 0) + s.jaeger;
  const last = 1 - c.ueberlast * grenze(alle / Math.max(1, kanaele) - c.ueberlastAb, 0, 1);
  const rest: Salve = [...n];
  // Ziele nach Zahl der überstandenen Beschüsse. Für mehr als ein paar Versuche je Ziel reicht die Zeit nicht.
  const heil = n.map((x) => [x, ...new Array(c.versuche).fill(0)] as number[]);
  const schiesse = (w: 0 | 1 | 2, schichten: Schicht[], quote: number, tier: 0 | 1 | 2) => {
    if (quote <= 0) return;
    const munition = AB_NAH + tier;
    const jeZiel = c.schuesse[tier] as number;
    const offen = heil[w] as number[];
    // Langsame Drohnen lassen Zeit zum Nachladen und Umschwenken
    const zeit = w === 0 ? c.drohnenZeit : 1;
    for (const x of schichten)
      for (let r = 0; r < c.versuche; r++) {
        const da = offen[r] as number;
        if (!da || x.kanaele * zeit < 1) continue;
        const st = l.staat(x.staat);
        const ziele = Math.min(da, Math.floor(x.kanaele * zeit), Math.floor((st.lager[munition] as number) / jeZiel));
        if (ziele <= 0) continue;
        x.kanaele -= ziele / zeit;
        st.lager[munition] = (st.lager[munition] as number) - ziele * jeZiel;
        st.bilanz.verbraucht[munition] = (st.bilanz.verbraucht[munition] as number) + ziele * jeZiel;
        const treffer = Math.min(
          ziele,
          ganz(
            z,
            ziele *
              Math.min(
                1,
                quote * last * (0.7 + l.guete(x.staat) / 200) * (1 + l.r.c.industrie.abwehrJeStufe * stufe(l, x.staat, LUFTABWEHR)),
              ),
          ),
        );
        offen[r] = da - ziele;
        offen[r + 1] = (offen[r + 1] as number) + ziele - treffer;
        rest[w] = Math.max(0, rest[w] - treffer);
      }
  };
  schiesse(2, s.weit, c.quoteWeit[2] as number, 2);
  if (feuer === 0) schiesse(2, s.mittel, c.quoteMittel[2] as number, 1);
  schiesse(1, s.mittel, c.quoteMittel[1] as number, 1);
  schiesse(1, s.nah, c.quoteNah[1] as number, 0);
  if (feuer < 2) schiesse(1, s.weit, c.quoteWeit[1] as number, 2);
  schiesse(0, s.nah, c.quoteNah[0] as number, 0);
  for (const w of [1, 0] as const) {
    const x = Math.min(rest[w], ganz(z, Math.min(rest[w], s.jaeger) * c.quoteJaeger * last));
    rest[w] -= x;
    s.jaeger = Math.max(0, s.jaeger - x / Math.max(0.01, c.quoteJaeger));
  }
  if (feuer < 2) schiesse(0, s.mittel, c.quoteMittel[0] as number, 1);
  if (feuer === 0) schiesse(0, s.weit, c.quoteWeit[0] as number, 2);
  return rest;
}

function einschlag(l: Lage, x: Schlag) {
  const { z } = l;
  const c = l.r.c.fern;
  const st = l.staat(x.staat);
  for (let i = 0; i < 3; i++) st.bilanz.verbraucht[DROHNE + i] = (st.bilanz.verbraucht[DROHNE + i] as number) + (x.n[i] as number);
  const wer = z.besitz[x.ziel] as number;
  // Inzwischen Waffenruhe oder selbst erobert: Die Waffen zerlegen sich vor dem Ziel
  if (!l.verfeindet(x.staat, wer)) {
    if (x.einsatz) bucheEinschlag(l, x.einsatz, 0);
    return;
  }
  const durch = wehreAb(l, x.ziel, wer, x.n);
  const opfer = l.staat(wer);
  let punkte = 0;
  for (let i = 0; i < 3; i++) {
    const [n, d] = [x.n[i] as number, durch[i] as number];
    opfer.abwehr[i] = (opfer.abwehr[i] as number) + n;
    opfer.abwehr[i + 3] = (opfer.abwehr[i + 3] as number) + n - d;
    st.fern[i] = (st.fern[i] as number) + n;
    st.fern[i + 3] = (st.fern[i + 3] as number) + d;
    punkte += d * ((x.art === Z_RAFFINERIE ? c.wirkungRaffinerie : c.wirkung)[i] as number);
  }
  const alle = x.n[0] + x.n[1] + x.n[2];
  const an = durch[0] + durch[1] + durch[2];
  z.einschlaege.push([x.ziel, z.stunde, x.staat, alle, an, x.art]);
  if (x.einsatz) bucheEinschlag(l, x.einsatz, an);
  const schaden = punkte ? beschaedige(l, x.ziel, x.art, punkte * (0.8 + 0.4 * zufall(z)), x.staat) : 0;
  const ort = l.r.netz.ortsname(x.ziel);
  const was = ZIELNAME[x.art] ?? "Ziel";
  l.melde(x.staat, "luft", `Fernschlag auf ${ort} (${was}): ${an} von ${alle} kamen durch.`, x.ziel);
  if (an)
    l.melde(wer, "luft", `Angriff auf ${ort}: ${alle - an} von ${alle} abgefangen. ${was}: ${Math.round(schaden)} Punkte Schaden.`, x.ziel);
}

/** Wendet Schaden an und liefert, wie viel davon wirkte */
export function beschaedige(l: Lage, ziel: number, art: number, punkte: number, taeter: number): number {
  const { z } = l;
  const { c, netz } = l.r;
  if (art === Z_ABWEHR) {
    let rest = punkte / c.fern.punkteJeBatterie;
    for (const x of z.stellungen) {
      if (rest <= 0) break;
      if (!l.verfeindet(taeter, x.staat) || netz.km(x.ort, ziel) > 60) continue;
      const n = Math.min(x.zahl, ganz(z, Math.min(rest, x.zahl)));
      x.zahl -= n;
      rest -= n;
      verliere(l, x.staat, x.art, n);
    }
    z.stellungen = z.stellungen.filter((x) => x.zahl > 0);
    return punkte;
  }
  const alt = z.schaeden[ziel] ?? [0, 0, 0, 0];
  while (alt.length <= art) alt.push(0);
  const vorher = alt[art] as number;
  const neu = Math.min(100, vorher + punkte);
  alt[art] = Math.round(neu * 10) / 10;
  z.schaeden[ziel] = alt;
  const mehr = (neu - vorher) / 100;
  const wer = z.besitz[ziel] as number;
  if (art === Z_DEPOT) {
    // Was in den Hallen lag, ist weg
    const zahl = netz.depots.filter((d) => z.besitz[d] === wer).length || 1;
    const st = l.staat(wer);
    for (const i of [0, 1, 2, 3, GRA, AB_NAH, AB_MITTEL, AB_WEIT, DROHNE, DROHNE + 1, DROHNE + 2, FRONTDROHNE]) {
      const n = Math.min(st.lager[i] as number, ganz(z, ((st.lager[i] as number) / zahl) * mehr * c.fern.lagerVerlust));
      st.lager[i] = (st.lager[i] as number) - n;
      verliere(l, wer, i, n);
    }
  }
  if (art === Z_FLUGPLATZ)
    for (const g of z.geschwader) {
      if (g.ort !== ziel || g.bis > z.stunde || !l.verfeindet(taeter, g.staat)) continue;
      const n = Math.min(g.zahl + g.kaputt, ganz(z, (g.zahl + g.kaputt) * mehr * c.fern.amBoden));
      const k = Math.min(g.kaputt, n);
      g.kaputt -= k;
      g.zahl -= n - k;
      verliere(l, g.staat, g.art, n);
      bucheVerlust(l, E_LUFT, g, n);
    }
  if (art === Z_HAFEN) triffHafen(l, ziel, punkte, taeter);
  return neu - vorher;
}
/** Verlust eines Guts in der Bilanz. Aus dem Bestand genommen hat es, wer hier aufruft. */
export function verliere(l: Lage, staat: number, gut: number, n: number) {
  const v = l.staat(staat).bilanz.verloren;
  v[gut] = (v[gut] as number) + n;
}
/** Täglich: Schäden schrumpfen, alte Einschläge verschwinden */
export function repariere(l: Lage) {
  const { z } = l;
  const c = l.r.c.fern;
  for (const i in z.schaeden) {
    const x = z.schaeden[i] as number[];
    for (let a = 0; a < x.length; a++) x[a] = r4(Math.max(0, (x[a] as number) - (c.reparatur[a] ?? 0)));
    if (x.every((y) => y <= 0)) delete z.schaeden[i];
  }
  if (z.einschlaege.length) z.einschlaege = z.einschlaege.filter((x) => z.stunde - x[1] < c.einschlagStunden);
}

/** Beginn einer Operation: Salven auf die Depots, aus denen der Feind vor dieser Armee lebt */
export function schlageVor(l: Lage, a: Armee) {
  const { z, r } = l;
  const st = l.staat(a.staat);
  const nah = r.netz.depots
    .filter((d) => l.verfeindet(a.staat, z.besitz[d] as number) && (z.schaeden[d]?.[Z_DEPOT] ?? 0) < 70)
    .map((d) => [r.netz.km(d, a.anker), d] as const)
    .filter((x) => x[0] < 500)
    .sort((x, y) => x[0] - y[0])
    .slice(0, 3);
  let zahl = 0;
  const geplant = vorgemerkt(l, a.staat);
  nah.forEach(([, d], i) => {
    const n = [0, 1, 2].map((w) =>
      Math.floor(
        (Math.max(0, (st.lager[DROHNE + w] as number) - (geplant[w] as number)) * r.c.fern.planAnteil) /
          (nah.length - i * r.c.fern.planAnteil),
      ),
    ) as Salve;
    if (starte(l, a.staat, d, Z_DEPOT, n)) zahl++;
  });
  if (zahl) l.melde(a.staat, "luft", `${a.name}: Fernschläge auf ${zahl === 1 ? "ein Depot" : `${zahl} Depots`} vor der Front.`, a.anker);
}
