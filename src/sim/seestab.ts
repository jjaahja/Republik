/** Der Stab für die Flotte: führt für die KI und für alle, die es ihm überlassen. Einmal am Spieltag je Staat. */
import { streu } from "./basis.ts";
import { vonHand } from "./befehle.ts";
import type { Lage } from "./lage.ts";
import { einsatzbereit, fahrt, istTauchflotte, kraft, kuesten, pflegeFlotten, schicke, seeflieger } from "./see.ts";
import { einfuhranteil } from "./seewege.ts";
import { BLOCKADE, DECKUNG, type Flotte, GELEIT, HERRSCHAFT, IM_HAFEN, LANDUNG } from "./zustand.ts";

export function seestab(l: Lage, s: number) {
  if (l.staat(s).kapituliert) return;
  pflegeFlotten(l, s);
  if (vonHand(l, s) && !l.staat(s).seestab) return;
  const frei = l.z.flotten.filter((f) => f.staat === s && !f.hand);
  if (!frei.length) return;
  if (l.imKrieg[s]) plane(l, s, frei);
  else for (const f of frei) if (f.auftrag !== IM_HAFEN) schicke(l, f, IM_HAFEN, -1);
}

/**
 * Was in dieser Zone an Feinden zu erwarten ist: Überwasserflotten nach Schätzung der Aufklärung, dazu Küste und Flugzeuge
 * nach den öffentlich bekannten Beständen zum Start. U-Boote kennt der Stab nicht.
 */
function bedrohung(l: Lage, s: number): (zone: number) => number {
  const { see, k, heere, c } = l.r;
  const woche = Math.floor(l.z.stunde / 168);
  const fremde = l.z.flotten
    .filter((f) => l.verfeindet(s, f.staat) && !istTauchflotte(f))
    .map((f) => {
      const zone = f.zone >= 0 ? f.zone : (k.seezone[f.hafen] as number);
      return { zone, kraft: kraft(l, f) * (0.8 + 0.4 * streu(f.id, s, woche)) * (f.zone >= 0 ? 1 : 0.7) };
    });
  const kueste = kuesten(l);
  const flieger = seeflieger(l);
  const nah = (a: number, b: number) => (a === b ? 1 : see.wege[a]?.some((x) => x[0] === b) ? 0.5 : 0);
  return (zone) => {
    let x = 0;
    for (const f of fremde) x += f.kraft * nah(f.zone, zone);
    for (const e of kueste.get(zone) ?? []) {
      if (!l.verfeindet(s, e)) continue;
      const da = heere[k.staaten[e]?.id ?? ""]?.see;
      if (da) x += c.see.kuestenKraft * Math.min(1, da[6] / c.see.kuestenVorrat) + (da[5] > 50 ? c.see.drohnenJeRunde * 3 : 0);
    }
    for (const [e, n] of flieger.get(zone) ?? []) if (l.verfeindet(s, e)) x += n * c.see.fliegerKraft * 0.5;
    return x;
  };
}

function plane(l: Lage, s: number, alle: Flotte[]) {
  const { see, k, c } = l.r;
  const droht = bedrohung(l, s);
  const frei = new Set(alle);
  // Leergeschossene und schwer beschädigte Flotten laufen ein
  for (const f of alle) {
    const voll = f.schiffe.reduce((a, x) => a + x, 0);
    const dock = f.dock.reduce((a, x) => a + x, 0);
    if (einsatzbereit(l, f) && voll >= dock * 0.4) continue;
    schicke(l, f, IM_HAFEN, -1);
    frei.delete(f);
  }
  const eigenerFlieger = seeflieger(l, s);
  const schickeNach = (zone: number, auftrag: number, brauche: number, hoechstens: number): boolean => {
    const da = [...frei]
      .filter((f) => !istTauchflotte(f))
      .flatMap((f) => {
        const w = fahrt(l, f, zone);
        return w ? [{ f, km: w.km, kraft: kraft(l, f) }] : [];
      })
      .sort((a, b) => a.km - b.km || a.f.id - b.f.id);
    let summe = (eigenerFlieger.get(zone)?.get(s) ?? 0) * c.see.fliegerKraft * 0.5;
    const los: Flotte[] = [];
    for (const x of da) {
      if (summe >= hoechstens) break;
      summe += x.kraft;
      los.push(x.f);
    }
    if (!los.length || summe < brauche) return false;
    for (const f of los) {
      schicke(l, f, auftrag, zone);
      frei.delete(f);
    }
    return true;
  };
  // Zuerst die eigenen Landungen decken
  for (const a of l.z.armeen) {
    if (a.staat !== s || a.art !== LANDUNG || a.ziel < 0 || (!a.los && a.ab < 0)) continue;
    const zone = k.seezone[a.ziel] as number;
    const d = droht(zone);
    schickeNach(zone, DECKUNG, d * c.ki.seeMeiden, Math.max(d * 2, see.bedarf[zone] as number));
  }
  for (const [kopf, zelle] of l.z.koepfe) {
    if (kopf !== s) continue;
    const zone = k.seezone[zelle] as number;
    schickeNach(zone, DECKUNG, 0, Math.max(droht(zone), (see.bedarf[zone] as number) * 0.6));
  }
  // Danach die eigene Küste, wo Verkehr bedroht ist, dann feindliche Häfen
  const heimisch = [...new Set(see.haefen.filter((h) => l.z.besitz[h] === s).map((h) => k.seezone[h] as number))];
  const bedroht = heimisch.map((z) => [z, droht(z)] as const).filter((x) => x[1] > 1 || l.sperre(s, x[0]) > 0.1);
  const feindlich = new Map<number, number>();
  for (const h of see.haefen) {
    const e = l.z.besitz[h] as number;
    if (!l.verfeindet(s, e)) continue;
    const wert = (0.05 + einfuhranteil(l, e)) * Math.sqrt((k.staaten[e]?.bip ?? 0) + 1) * (1 + Math.sqrt((k.bev[h] as number) / 1e6));
    const z = k.seezone[h] as number;
    feindlich.set(z, (feindlich.get(z) ?? 0) + wert);
  }
  const ziele = [...feindlich].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 6);
  // Wer irgendwo gerade viele Schiffe verloren hat, schickt dort vorerst keine Überwasserflotte mehr hin, außer zum Schutz einer Landung
  const teuer = (zone: number) =>
    l.z.versenkungen.filter((x) => x[0] === zone && x[2] === s && l.z.stunde - x[1] < c.ki.seeRueckzugTage * 24).length >=
    c.ki.seeRueckzugAb;
  for (const [zone, d] of bedroht.sort((a, b) => l.sperre(s, b[0]) - l.sperre(s, a[0]) || b[1] - a[1] || a[0] - b[0])) {
    if (teuer(zone)) continue;
    const auftrag = l.sperre(s, zone) > 0.15 ? GELEIT : HERRSCHAFT;
    schickeNach(zone, auftrag, d * c.ki.seeMeiden, Math.max(d * 1.2, (see.bedarf[zone] as number) * 0.5));
  }
  for (const [zone] of ziele) {
    if (teuer(zone)) continue;
    const d = droht(zone);
    schickeNach(zone, BLOCKADE, d * c.ki.seeUebermacht, Math.max(d * 2, (see.bedarf[zone] as number) * 1.5));
  }
  // U-Boote gehen allein auf Jagd, sie fürchten nur lückenlose Überwachung
  let i = 0;
  for (const f of [...frei]) {
    if (!istTauchflotte(f)) continue;
    // Weite Anfahrten lohnen sich nur für wertvolle Ziele
    const lohnt = ziele
      .flatMap(([zone, wert]) => {
        const w = fahrt(l, f, zone);
        return w ? [[zone, wert / (1 + w.km / 3000)] as const] : [];
      })
      .sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    for (let j = 0; j < lohnt.length; j++) {
      const zone = lohnt[(i + j) % lohnt.length]?.[0] as number;
      if (l.seevorteil(s, zone) < -0.92 || !schicke(l, f, BLOCKADE, zone)) continue;
      i++;
      frei.delete(f);
      break;
    }
  }
  for (const f of frei) schicke(l, f, IM_HAFEN, -1);
}

/** Beim Start einer Partie sind die Flotten kriegführender Staaten schon auf See */
export function stelleBereit(l: Lage, s: number) {
  const eigene = l.z.flotten.filter((f) => f.staat === s);
  if (!eigene.length) return;
  plane(l, s, eigene);
  for (const f of eigene) {
    if (f.auftrag === IM_HAFEN) continue;
    Object.assign(f, { zone: f.ziel, weg: [], rest: 0 });
  }
}
