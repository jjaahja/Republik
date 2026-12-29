/** Luftkrieg in Runden: Wer fliegt wo, wer wird abgeschossen, wem gehört der Himmel, was wird am Boden getroffen. */
import { ganz, grenze, r4, zufall } from "./basis.ts";
import { E_LUFT } from "../shared/operationen.ts";
import { bucheVerlust } from "./einsatzbuch.ts";
import { beschaedige, fluegeJeRunde, istZiel, verliere } from "./fernwaffen.ts";
import { treffe } from "./kampf.ts";
import type { Lage, Rahmen } from "./lage.ts";
import {
  AB_MITTEL,
  AB_NAH,
  AB_WEIT,
  AUF_SEE,
  BEREIT,
  type Brigade,
  FZG,
  GES,
  type Geschwader,
  JET,
  MITTEL,
  NAH,
  PZ,
  SCHLAEGE,
  SCHUTZ,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  Z_ABWEHR,
  Z_BAHN,
  Z_DEPOT,
  Z_FLUGPLATZ,
} from "./zustand.ts";

interface Kraft {
  /** Geschwader mit ihren Einsätzen in dieser Runde */
  g: [Geschwader, number][];
  /** Einsätze: um die Lufthoheit, zum Schutz, Jets am Boden, Hubschrauber, Schläge */
  hoheit: number;
  schutz: number;
  boden: number;
  hub: number;
  schlag: number;
  /** Dichte der Flugabwehr */
  abwehr: number;
  truppe: Brigade[];
}
const leereKraft = (): Kraft => ({ g: [], hoheit: 0, schutz: 0, boden: 0, hub: 0, schlag: 0, abwehr: 0, truppe: [] });

/** Reicht der Einsatzradius vom Flugplatz bis in diese Zone? */
export function reicht(l: Lage, g: Geschwader, zone: number): boolean {
  const m = l.r.k.zonen[zone];
  return !!m && l.r.netz.km(g.ort, m.mitte) <= (l.r.c.luft.reichweite[g.art - JET] as number);
}

export function luftkrieg(l: Lage) {
  const { z, r } = l;
  const c = r.c.luft;
  raeume(l);
  const tage = c.alleStunden / 24;
  for (const g of z.geschwader) {
    if (!g.kaputt) continue;
    const n = Math.min(g.kaputt, ganz(z, (g.kaputt * tage) / c.instandsetzungTage));
    g.kaputt -= n;
    g.zahl += n;
  }
  if (!z.kriege.length) {
    if (Object.keys(z.himmel).length) {
      z.himmel = {};
      l.himmelNeu();
    }
    return;
  }
  const zonen = new Map<number, Map<number, Kraft>>();
  const kraft = (zone: number, s: number) => {
    let m = zonen.get(zone);
    if (!m) zonen.set(zone, (m = new Map()));
    let x = m.get(s);
    if (!x) m.set(s, (x = leereKraft()));
    return x;
  };
  for (const g of z.geschwader) {
    if (g.auftrag === BEREIT || g.zone < 0 || !g.zahl || !l.imKrieg[g.staat] || g.bis > z.stunde || !reicht(l, g, g.zone)) continue;
    const platz = 1 - (z.schaeden[g.ort]?.[Z_FLUGPLATZ] ?? 0) / 100;
    const n = g.zahl * fluegeJeRunde(l, g.staat, g.art - JET) * platz;
    if (n <= 0) continue;
    const x = kraft(g.zone, g.staat);
    x.g.push([g, n]);
    if (g.art !== JET) x.hub += n;
    else if (g.auftrag === UEBERLEGENHEIT) x.hoheit += n;
    else if (g.auftrag === SCHUTZ) x.schutz += n;
    else if (g.auftrag === UNTERSTUETZUNG) x.boden += n;
    else x.schlag += n;
  }
  // Ohne Flugzeuge in der Luft gibt es nichts zu rechnen, nur alte Vorteile zu vergessen
  if (!zonen.size && !Object.keys(z.himmel).length) return;
  for (const i in z.himmel) if (!zonen.has(Number(i))) zonen.set(Number(i), new Map());
  const zahl = new Int32Array(l.S);
  for (const b of z.brigaden) if (l.imKrieg[b.staat]) zahl[b.staat] = (zahl[b.staat] as number) + 1;
  for (const b of z.brigaden) {
    if (!l.imKrieg[b.staat] || b.lage === AUF_SEE || b.menschen <= 0) continue;
    const zone = r.k.zone[b.ort] as number;
    if (!zonen.has(zone)) continue;
    const x = kraft(zone, b.staat);
    x.truppe.push(b);
    const st = l.staat(b.staat);
    // Nahe Flugabwehr zieht mit der Truppe
    if (st.lager[AB_NAH]) x.abwehr += (st.lager[NAH] / (zahl[b.staat] as number)) * 0.04;
  }
  for (const x of z.stellungen) {
    const zone = r.k.zone[x.ort] as number;
    if (!l.imKrieg[x.staat] || x.bis > z.stunde || !zonen.has(zone)) continue;
    if (!l.staat(x.staat).lager[x.art === MITTEL ? AB_MITTEL : AB_WEIT]) continue;
    kraft(zone, x.staat).abwehr += x.zahl * (x.art === MITTEL ? 0.5 : 1);
  }
  for (const zone of [...zonen.keys()].sort((a, b) => a - b)) kaempfe(l, zone, zonen.get(zone) as Map<number, Kraft>);
  l.himmelNeu();
}

function kaempfe(l: Lage, zone: number, da: Map<number, Kraft>) {
  const { z, r } = l;
  const c = r.c.luft;
  const staaten = [...da.keys()].sort((a, b) => a - b);
  const guete = (s: number) => (l.guete(s) / 50) ** c.kampfGuete;
  const wert = new Map<number, number>();
  const dicht = new Map<number, number>();
  for (const s of staaten) {
    const x = da.get(s) as Kraft;
    let feindlich = 0;
    for (const f of staaten) if (l.verfeindet(s, f)) feindlich += (da.get(f) as Kraft).abwehr * guete(f);
    const d = (c.abwehrDichte * feindlich) / guete(s);
    dicht.set(s, d);
    wert.set(s, ((x.hoheit + 0.3 * (x.boden + x.schlag)) / (1 + d) + x.schutz) * guete(s));
  }
  const neu: [number, number][] = [];
  const alt = new Map(z.himmel[zone] ?? []);
  for (const s of staaten) {
    let wir = 0;
    let sie = 0;
    let abwehr = 0;
    let feind = false;
    for (const f of staaten) {
      const x = da.get(f) as Kraft;
      if (l.verfeindet(s, f)) {
        feind = true;
        sie += wert.get(f) as number;
        abwehr += x.abwehr;
      } else if (l.freund[s * l.S + f]) {
        wir += wert.get(f) as number;
        abwehr += x.abwehr;
      }
    }
    const soll = feind ? ((wir - sie) / (wir + sie + c.grund + c.abwehrKraft * abwehr)) * 100 : wir > c.grund ? 100 : 0;
    const v = Math.round((alt.get(s) ?? 0) * (1 - c.traegheit) + soll * c.traegheit);
    if (v || feind) neu.push([s, v]);
  }
  // Wer hier nur noch eine Erinnerung hat, verschwindet
  if (neu.some(([s, v]) => v !== 0 || (da.get(s) as Kraft).g.length)) z.himmel[zone] = neu;
  else delete z.himmel[zone];
  const vorteil = new Map(neu);
  for (const s of staaten) {
    const x = da.get(s) as Kraft;
    if (!x.g.length) continue;
    const d = dicht.get(s) as number;
    const durch = 1 / (1 + d);
    verluste(l, s, x, da, guete, d);
    const frei = 0.35 + 0.65 * grenze(((vorteil.get(s) ?? 0) / 100 + 1) / 2, 0, 1);
    const boden = (x.boden * durch + x.hub * durch * durch) * frei;
    if (boden > 0.05) unterstuetze(l, s, da, boden);
    if (x.schlag > 0) schlage(l, s, zone, x, durch * frei);
  }
}
/** Abschüsse und Ausfälle, verteilt auf die Geschwader nach ihren Einsätzen */
function verluste(l: Lage, s: number, x: Kraft, da: Map<number, Kraft>, guete: (s: number) => number, dichte: number) {
  const { z } = l;
  const c = l.r.c.luft;
  const jets = x.hoheit + x.schutz + x.boden + x.schlag;
  let luft = 0;
  for (const [f, y] of da) {
    if (!l.verfeindet(s, f)) continue;
    const jaeger = y.hoheit + y.schutz;
    // Wer besser ausgebildet ist, sieht und schießt zuerst
    const q = guete(f) ** 2 / (guete(f) ** 2 + guete(s) ** 2);
    luft += 2 * c.luftkampfVerlust * Math.sqrt(jaeger * (jets + x.hub)) * q;
    // Munition der Flugabwehr
    const n = ganz(z, (jets + x.hub - x.schutz) * c.abfangJeFlug * (dichte / (1 + dichte)));
    const st = l.staat(f);
    const weit = Math.min(st.lager[AB_WEIT], Math.ceil(n / 2));
    const mittel = Math.min(st.lager[AB_MITTEL], n - weit);
    st.lager[AB_WEIT] -= weit;
    st.lager[AB_MITTEL] -= mittel;
    st.bilanz.verbraucht[AB_WEIT] += weit;
    st.bilanz.verbraucht[AB_MITTEL] += mittel;
  }
  const alle = jets + x.hub;
  for (const [g, n] of x.g) {
    const boden = g.auftrag === SCHUTZ ? 0 : n * c.abwehrVerlust * (dichte / (1 + dichte)) * (g.art === JET ? 1 : 1.5);
    const weg = Math.min(g.zahl, ganz(z, (luft * n) / alle + boden + n * c.unfall));
    g.zahl -= weg;
    verliere(l, g.staat, g.art, weg);
    bucheVerlust(l, E_LUFT, g, weg);
    const kaputt = Math.min(g.zahl, ganz(z, n * c.ausfallJeFlug));
    g.zahl -= kaputt;
    g.kaputt += kaputt;
  }
  z.geschwader = z.geschwader.filter((g) => g.zahl + g.kaputt > 0);
}
/** Verteilt die wirksamen Einsätze auf feindliche Truppen in der Zone. Vorrang haben Gefechte und wer vor einer Armee steht, die darum bittet. */
function unterstuetze(l: Lage, s: number, da: Map<number, Kraft>, einsaetze: number) {
  const { z, r } = l;
  const c = r.c.luft;
  const bitten = z.armeen.filter((a) => a.staat === s && a.luft && (a.los || a.feuerBis >= 0));
  const maske = l.frontmaske();
  const ziele: [Brigade, number][] = [];
  let summe = 0;
  for (const [f, x] of da) {
    if (!l.verfeindet(s, f)) continue;
    for (const b of x.truppe) {
      if (b.menschen <= 0) continue;
      let w = b.kampf >= z.stunde - c.alleStunden ? 3 : maske[b.ort] ? 1.5 : 1;
      if (bitten.some((a) => r.netz.km(a.anker, b.ort) < r.c.armee.kmVonFrontAnker)) w *= 3;
      ziele.push([b, w]);
      summe += w;
    }
  }
  if (!summe) return;
  for (const [b, w] of ziele) {
    const n = (einsaetze * w) / summe;
    const gelaende = (r.c.kampf.gelaende[r.k.gelaende[b.ort] as number] as number) - 1;
    const offen = n * (1 - c.deckung * grenze(b.grab * 0.6 + gelaende * 0.7, 0, 1));
    const f = b.mat[FZG] + b.mat[PZ];
    const g = f + b.mat[GES];
    const geraet = offen * c.bodenGeraet;
    const v = treffe(l, b, offen * c.bodenMenschen, g ? (geraet * f) / g : 0, g ? (geraet * b.mat[GES]) / g : 0, c.panzerVorrang);
    const u = l.staat(b.staat).ursache;
    u[0] += v[0];
    u[1] += v[1];
    b.orga = r4(Math.max(Math.min(b.orga, 0.15), b.orga - offen * c.bodenOrga));
  }
}
const depots = new WeakMap<Rahmen, Map<number, number[]>>();
/** Depots einer Luftzone in fester Reihenfolge */
function depotsIn(r: Rahmen, zone: number): readonly number[] {
  let m = depots.get(r);
  if (!m) {
    depots.set(r, (m = new Map()));
    for (const i of r.netz.depots) {
      const nr = r.k.zone[i] as number;
      const l = m.get(nr);
      if (l) l.push(i);
      else m.set(nr, [i]);
    }
  }
  return m.get(zone) ?? [];
}
/** Schläge im Hinterland: festes Ziel oder das lohnendste in der Zone, zuerst die Flugabwehr */
function schlage(l: Lage, s: number, zone: number, x: Kraft, wirksam: number) {
  const { z, r } = l;
  const c = r.c.luft;
  let frei = 0;
  const treffer = (ziel: number, n: number) => {
    const art = zielart(l, s, ziel);
    if (art >= 0 && n > 0) beschaedige(l, ziel, art, n * wirksam * c.schlagWirkung, s);
    return art >= 0;
  };
  for (const [g, n] of x.g) {
    if (g.art !== JET || g.auftrag !== SCHLAEGE) continue;
    if (g.ziel >= 0 && l.verfeindet(s, z.besitz[g.ziel] as number) && treffer(g.ziel, n)) continue;
    frei += n;
  }
  if (frei <= 0) return;
  const ziele: [number, number][] = [];
  for (const y of z.stellungen) if (r.k.zone[y.ort] === zone && l.verfeindet(s, y.staat)) ziele.push([y.ort, 4]);
  for (const i of depotsIn(r, zone)) if (l.verfeindet(s, z.besitz[i] as number)) ziele.push([i, 2]);
  const plaetze = new Set<number>();
  for (const { ort: i } of z.geschwader) {
    if (r.k.zone[i] !== zone || r.istDepot[i] || plaetze.has(i)) continue;
    plaetze.add(i);
    if (l.verfeindet(s, z.besitz[i] as number)) ziele.push([i, 1.5]);
  }
  if (!ziele.length) return;
  // Zwei Ziele je Runde, damit sich die Wirkung nicht verläuft
  for (let j = 0; j < 2; j++) {
    let los = zufall(z) * ziele.reduce((a, y) => a + y[1], 0);
    const ziel = ziele.find((y) => (los -= y[1]) <= 0) ?? (ziele[0] as [number, number]);
    treffer(ziel[0], frei / 2);
  }
}
/** Was an einem Ort zu treffen ist: erst die Flugabwehr, dann Flugplatz mit Maschinen, Depot, Bahn */
export function zielart(l: Lage, s: number, ziel: number): number {
  const { z } = l;
  if (z.stellungen.some((x) => x.ort === ziel && l.verfeindet(s, x.staat))) return Z_ABWEHR;
  if (z.geschwader.some((g) => g.ort === ziel && l.verfeindet(s, g.staat)) && istZiel(l, ziel, Z_FLUGPLATZ)) return Z_FLUGPLATZ;
  if (istZiel(l, ziel, Z_DEPOT)) return Z_DEPOT;
  if (istZiel(l, ziel, Z_FLUGPLATZ)) return Z_FLUGPLATZ;
  return istZiel(l, ziel, Z_BAHN) ? Z_BAHN : -1;
}

/** Verlorene Flugplätze und Stellungen: Was fliegen kann, weicht aus, der Rest geht verloren */
function raeume(l: Lage) {
  const { z, r } = l;
  let weg = false;
  for (const g of z.geschwader) {
    if (l.freund[g.staat * l.S + (z.besitz[g.ort] as number)]) continue;
    verliere(l, g.staat, g.art, g.kaputt);
    bucheVerlust(l, E_LUFT, g, g.kaputt);
    g.kaputt = 0;
    let best = -1;
    let min = Infinity;
    for (const i of [...r.flugplaetze, ...r.netz.depots]) {
      if (z.besitz[i] !== g.staat) continue;
      const km = r.netz.km(i, g.ort) + (r.istFlugplatz[i] ? 0 : 500);
      if (km < min) {
        min = km;
        best = i;
      }
    }
    if (best < 0) {
      verliere(l, g.staat, g.art, g.zahl);
      g.zahl = 0;
    } else Object.assign(g, { ort: best, auftrag: BEREIT, zone: -1, ziel: -1, bis: z.stunde + r.c.luft.verlegenStunden });
    if (!g.zahl) weg = true;
  }
  if (weg) z.geschwader = z.geschwader.filter((g) => g.zahl + g.kaputt > 0);
  if (z.stellungen.some((x) => !l.freund[x.staat * l.S + (z.besitz[x.ort] as number)]))
    z.stellungen = z.stellungen.filter((x) => {
      if (l.freund[x.staat * l.S + (z.besitz[x.ort] as number)]) return true;
      // Die Hälfte kommt noch heraus und wartet im Lager auf einen neuen Platz
      const heil = Math.floor(x.zahl / 2);
      const st = l.staat(x.staat);
      st.lager[x.art] = (st.lager[x.art] as number) + heil;
      verliere(l, x.staat, x.art, x.zahl - heil);
      return false;
    });
}
