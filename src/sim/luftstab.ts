/** Der Stab für Luft und Fernwaffen: führt für die KI und für alle, die es ihm überlassen. */
import { ganz, zufall } from "./basis.ts";
import { vonHand } from "./befehle.ts";
import { vorgemerkt } from "./einsatzbuch.ts";
import { type Salve, startplaetze, startplatz, starte } from "./fernwaffen.ts";
import type { Lage } from "./lage.ts";
import { reicht } from "./luft.ts";
import { kmZurFront, luecke, neuesGeschwader, flugplaetze } from "./luftstart.ts";
import { fest } from "./industrie.ts";
import { produktion } from "./ruestung.ts";
import {
  AB_MITTEL,
  AB_WEIT,
  BEREIT,
  DROHNE,
  type Geschwader,
  HUB,
  JET,
  MITTEL,
  SCHLAEGE,
  SCHUTZ,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  WEIT,
  Z_BAHN,
  Z_DEPOT,
  Z_FLUGPLATZ,
  Z_HAFEN,
  Z_RAFFINERIE,
  Z_RUESTUNG,
  Z_STROM,
} from "./zustand.ts";

/** Einmal am Spieltag je Staat */
export function luftstab(l: Lage, s: number) {
  const st = l.staat(s);
  if (st.kapituliert) return;
  const mensch = vonHand(l, s);
  const eigene = l.z.geschwader.filter((g) => g.staat === s);
  fuelleAuf(l, s, eigene);
  if (!mensch || st.luftstab) {
    if (st.lager[WEIT] || st.lager[MITTEL]) stelleAbwehrAuf(l, s);
    if (l.imKrieg[s]) {
      teileEin(l, s, eigene);
      // Wird die Munition knapp, bleibt sie für Raketen
      let batterien = 0;
      for (const x of l.z.stellungen) if (x.staat === s) batterien += x.zahl;
      st.feuer = st.lager[AB_MITTEL] + st.lager[AB_WEIT] < batterien * 12 ? 2 : 1;
    } else for (const g of eigene) if (!g.hand && g.auftrag !== BEREIT) Object.assign(g, { auftrag: BEREIT, zone: -1, ziel: -1 });
  }
  if (l.imKrieg[s] && (!mensch || st.fernstab)) planeSchlaege(l, s);
}

/** Neue Maschinen kommen zu den Geschwadern mit den größten Lücken, sonst entsteht ein neues */
function fuelleAuf(l: Lage, s: number, eigene: Geschwader[]) {
  const { z } = l;
  const st = l.staat(s);
  for (const art of [JET, HUB]) {
    let da = st.lager[art] as number;
    if (!da) continue;
    const voll = l.r.c.luft.geschwaderGroesse[art - JET] as number;
    for (const g of eigene) {
      if (g.art !== art || !da) continue;
      const n = Math.min(da, Math.max(0, voll - g.zahl - g.kaputt));
      g.zahl += n;
      da -= n;
    }
    if (da >= voll / 2 || (da && !eigene.some((g) => g.art === art))) {
      const platz = flugplaetze(l, s).sort((a, b) => kmZurFront(l, s, b) - kmZurFront(l, s, a) || a - b)[0];
      if (platz !== undefined) {
        const n = Math.min(da, voll);
        eigene.push(neuesGeschwader(z, s, art, platz, n));
        da -= n;
      }
    }
    st.lager[art] = da;
  }
}
/** Batterien aus dem Lager an die größte Schutzlücke, zwei am Tag */
function stelleAbwehrAuf(l: Lage, s: number) {
  const { z } = l;
  const st = l.staat(s);
  for (const art of [WEIT, MITTEL]) {
    const n = Math.min(2, st.lager[art] as number);
    if (!n) continue;
    const ort = luecke(
      l,
      s,
      art,
      z.stellungen.filter((x) => x.staat === s),
    );
    if (ort < 0) continue;
    st.lager[art] = (st.lager[art] as number) - n;
    const da = z.stellungen.find((x) => x.staat === s && x.art === art && x.ort === ort && !x.hand);
    if (da) da.zahl += n;
    else z.stellungen.push({ id: ++z.zaehler, staat: s, art, ort, zahl: n, hand: 0, bis: z.stunde + l.r.c.fern.verlegenStunden });
  }
}

/** Zonen, in denen dieser Staat kämpft, mit der Länge der Front darin. Ohne Landfront: wo der Feind in Reichweite ist. */
function kampfzonen(l: Lage, s: number): number[] {
  const { k, netz } = l.r;
  const m = new Map<number, number>();
  for (const i of l.front(s, -1)) {
    const z = k.zone[i] as number;
    m.set(z, (m.get(z) ?? 0) + 1);
  }
  if (!m.size)
    for (const d of netz.depots)
      if (l.verfeindet(s, l.z.besitz[d] as number)) {
        const z = k.zone[d] as number;
        m.set(z, (m.get(z) ?? 0) + 1);
      }
  return [...m].sort((x, y) => y[1] - x[1] || x[0] - y[0]).map((x) => x[0]);
}
const MUSTER = {
  unterlegen: [SCHUTZ, UEBERLEGENHEIT, UNTERSTUETZUNG, SCHUTZ],
  offen: [UEBERLEGENHEIT, UNTERSTUETZUNG, SCHUTZ, SCHLAEGE, UEBERLEGENHEIT, UNTERSTUETZUNG],
  ueberlegen: [UNTERSTUETZUNG, SCHLAEGE, UNTERSTUETZUNG, UEBERLEGENHEIT, UNTERSTUETZUNG, SCHLAEGE],
};
function teileEin(l: Lage, s: number, eigene: Geschwader[]) {
  const { z, r } = l;
  const { k, netz } = r;
  const c = r.c.luft;
  const zonen = kampfzonen(l, s).slice(0, 8);
  if (!zonen.length) return;
  const lage = zonen.map((x) => l.vorteil(s, k.zonen[x]?.mitte ?? 0));
  const mittel = lage.reduce((a, x) => a + x, 0) / lage.length;
  const muster = MUSTER[mittel < -0.3 ? "unterlegen" : mittel > 0.4 ? "ueberlegen" : "offen"];
  // Geschützt wird, wo zuletzt eingeschlagen ist, sonst die Hauptstadt
  const haupt = k.staaten[s]?.haupt ?? -1;
  const zuletzt = z.einschlaege.findLast((x) => z.besitz[x[0]] === s)?.[0] ?? haupt;
  const heim = zuletzt >= 0 ? (k.zone[zuletzt] as number) : (zonen[0] as number);
  const belegt = new Map<number, number>();
  for (const g of eigene) belegt.set(g.ort, (belegt.get(g.ort) ?? 0) + 1);
  const plaetze = [...r.flugplaetze, ...(r.flugplaetze.some((i) => z.besitz[i] === s) ? [] : netz.depots)].filter(
    (i) => l.freund[s * l.S + (z.besitz[i] as number)] && (z.schaeden[i]?.[Z_FLUGPLATZ] ?? 0) < 50,
  );
  // Hubschrauber brauchen keine Landebahn. Reicht kein Flugplatz bis zur Front, starten sie von einer Stadt dahinter.
  const staedte = netz.depots.filter((i) => !r.istFlugplatz[i] && l.freund[s * l.S + (z.besitz[i] as number)] && !l.frontmaske()[i]);
  let umzuege = c.hoechstensVerlegenAmTag;
  let nr = 0;
  for (const g of eigene) {
    const j = nr++;
    if (g.hand || g.bis > z.stunde) continue;
    const auftrag = g.art === HUB ? UNTERSTUETZUNG : (muster[j % muster.length] as number);
    // Die wichtigsten Zonen bekommen mehr
    const zone = auftrag === SCHUTZ ? heim : (zonen[Math.min(j % 5 < 2 ? 0 : (j * 7) % zonen.length, zonen.length - 1)] as number);
    if (reicht(l, g, zone)) {
      Object.assign(g, { auftrag, zone, ziel: -1 });
      continue;
    }
    const mitte = k.zonen[zone]?.mitte ?? 0;
    const weit = (c.reichweite[g.art - JET] as number) * 0.8;
    let best = -1;
    let wert = Infinity;
    for (const orte of umzuege > 0 ? (g.art === HUB ? [plaetze, staedte] : [plaetze]) : []) {
      if (best >= 0) break;
      for (const i of orte) {
        const km = netz.km(i, mitte);
        if (km > weit) continue;
        const nah = kmZurFront(l, s, i);
        const w = km + (belegt.get(i) ?? 0) * 150 + (nah < 100 ? 1000 : nah < 200 ? 200 : 0);
        if (w < wert) {
          wert = w;
          best = i;
        }
      }
    }
    if (best >= 0) {
      umzuege--;
      belegt.set(g.ort, (belegt.get(g.ort) ?? 1) - 1);
      belegt.set(best, (belegt.get(best) ?? 0) + 1);
      Object.assign(g, { ort: best, auftrag, zone, ziel: -1, bis: z.stunde + c.verlegenStunden });
      continue;
    }
    const nah = zonen.find((x) => reicht(l, g, x));
    Object.assign(g, nah === undefined ? { auftrag: BEREIT, zone: -1, ziel: -1 } : { auftrag, zone: nah, ziel: -1 });
  }
}

/** Fernschläge des Stabs: im Mittel jeden zweiten Tag eine Welle auf einige lohnende Ziele */
function planeSchlaege(l: Lage, s: number) {
  const { z, r } = l;
  const { netz, k } = r;
  const c = r.c.fern;
  const st = l.staat(s);
  // Was für eine Operation eingeplant ist, bleibt liegen
  const geplant = vorgemerkt(l, s);
  const da = [0, 1, 2].map((i) => Math.max(0, (st.lager[DROHNE + i] as number) - (geplant[i] as number)));
  if (!da.some((x) => x > 0) || zufall(z) < 0.5) return;
  const neu = produktion(l, s);
  const n = [0, 1, 2].map((i) =>
    Math.min(da[i] as number, ganz(z, ((da[i] as number) * c.stabAnteil + (neu[DROHNE + i] as number)) * 2)),
  ) as Salve;
  if (n[0] < 8 && n[1] + n[2] < 1) return;
  const ziele: [number, number, number, number][] = [];
  const weit = Math.max(...n.map((x, i) => (x ? (c.reichweite[i] as number) : 0)));
  const plaetze = startplaetze(l, s);
  for (const d of netz.depots) {
    if (!l.verfeindet(s, z.besitz[d] as number)) continue;
    const [, km] = startplatz(l, s, d, plaetze);
    if (km > weit) continue;
    const kaputt = z.schaeden[d];
    const stadt = Math.sqrt((k.bev[d] as number) / 1e5) + 1;
    const nah = 1 + 2 * Math.exp(-km / 300);
    const wert = (art: number, w: number) => ziele.push([d, art, w * (1 - (kaputt?.[art] ?? 0) / 120), km]);
    wert(Z_DEPOT, stadt * nah);
    wert(Z_RUESTUNG, stadt * 0.5);
    wert(Z_STROM, stadt * 0.4);
    if (fest(r).istRaffinerie[d]) wert(Z_RAFFINERIE, stadt * 0.6);
    if ((k.anlagen[d] as number) & 1) wert(Z_HAFEN, stadt * 0.25);
    if (k.schiene[d]) wert(Z_BAHN, stadt * nah * 0.3);
  }
  for (const ort of new Set(z.geschwader.filter((g) => l.verfeindet(s, g.staat)).map((g) => g.ort))) {
    if (!r.istFlugplatz[ort]) continue;
    const [, km] = startplatz(l, s, ort, plaetze);
    if (km <= weit) ziele.push([ort, Z_FLUGPLATZ, 3 * (1 - (z.schaeden[ort]?.[Z_FLUGPLATZ] ?? 0) / 120), km]);
  }
  if (!ziele.length) return;
  const zahl = Math.max(1, Math.min(5, Math.round(n[0] / 50 + (n[1] + n[2]) / 8)));
  for (let j = 0; j < zahl; j++) {
    let los = zufall(z) * ziele.reduce((a, x) => a + x[2], 0);
    const x = ziele.find((y) => (los -= y[2]) <= 0) ?? (ziele[0] as [number, number, number, number]);
    starte(l, s, x[0], x[1], n.map((y) => Math.floor((y * (j + 1)) / zahl) - Math.floor((y * j) / zahl)) as Salve);
  }
}
