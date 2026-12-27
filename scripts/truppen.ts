/**
 * Prüft die Vorschau, bevor Brigaden von Hand marschieren: Kommen sie an, wann es dort steht, und fällt die Zelle so oft wie angezeigt?
 * Aufruf: node scripts/truppen.ts <Startwert von> <bis> [Datei für die Rohdaten]
 * Die Vorschau bekommt nur die Ansicht des Spielers. Am Ende steht je Zehntel, wie oft die Aussicht eintrat, und wie weit die Ankunft daneben lag.
 */
import { appendFileSync } from "node:fs";
import { spiel } from "../spiel.config.ts";
import { KEIN_NACHBAR } from "../src/shared/karte.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { erstelleSim } from "../src/sim/index.ts";
import { Lage } from "../src/sim/lage.ts";
import { seitenVon } from "../src/web/lage.ts";
import { handmerkmale, marschbereit, marschbild } from "../src/web/truppenlage.ts";
import { leseKarte } from "./karte/lesen.ts";

const k = leseKarte();
const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
const PAARE = [
  ["RUS", ""],
  ["POL", "BLR"],
  ["IND", "PAK"],
  ["CHN", "VNM"],
  ["KOR", "PRK"],
  ["ETH", "ERI"],
  ["IRN", "IRQ"],
  ["BRA", "VEN"],
  ["EGY", "LBY"],
  ["TUR", "SYR"],
  ["DZA", "MAR"],
  ["COL", "PER"],
  ["AZE", "ARM"],
  ["THA", "MMR"],
  ["KAZ", "UZB"],
  ["ARG", "CHL"],
  ["SAU", "YEM"],
];
const [von, bis] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1)];
const datei = process.argv[4];
const { tage } = spiel.aussicht.hand;
const tafel = Array.from({ length: 10 }, () => [0, 0, 0] as [number, number, number]);
/** Ankunft: angezeigt, wirklich */
const zeiten: [number, number][] = [];
for (let seed = von; seed <= bis; seed++) {
  let r = seed * 7919 + 13;
  const wuerfel = () => {
    r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff;
    return r / 0x7fffffff;
  };
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, heere as never);
  const z = sim.neueWelt({ seed });
  const ich = new Map<number, string>();
  for (const p of PAARE) {
    const [x, y] = wuerfel() < 0.5 && p[1] ? [p[1], p[0]] : p;
    const mensch = p[1] ? x : wuerfel() < 0.5 ? "RUS" : "UKR";
    const id = sim.applySystem(z, { typ: "beitreten", name: mensch as string }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: mensch as string });
    if (p[1]) sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y as string) });
    sim.applyAction(z, id, { typ: "vertretung", an: true });
    ich.set(nr(mensch as string), id);
  }
  const warte = (3 + Math.floor(wuerfel() * 30)) * 24;
  for (let t = 0; t < warte; t++) sim.tick(z);
  for (let runde = 0; runde < 3; runde++) {
    const l = new Lage(sim.rahmen, z);
    interface Fall {
      ids: number[];
      staat: number;
      ziel: number;
      ab: number;
      m: ReturnType<typeof handmerkmale> | null;
      mitte: number;
      stunden: [number, number];
      tag: number;
      erste: number;
      letzte: number;
      marsch: boolean;
    }
    const faelle: Fall[] = [];
    for (const [s, id] of ich) {
      if (l.staat(s).kapituliert || !l.imKrieg[s]) continue;
      sim.applyAction(z, id, { typ: "vertretung", an: false });
      const a = sim.viewFor(z, id);
      const seiten = seitenVon(k, a);
      const b = { k, a, seiten };
      const front = l.front(s, -1).filter((i) => z.besitz[i] === s);
      const frei = z.brigaden.filter(
        (x) => x.staat === s && !x.hand && a.truppen[x.id] && marschbereit(a.truppen[x.id] as number[], z.stunde),
      );
      const da = new Set<number>();
      for (let n = 0; n < 3 && front.length && frei.length; n++) {
        const ab = front[Math.floor(wuerfel() * front.length)] as number;
        const ziele: number[] = [];
        for (let e = ab * 6; e < ab * 6 + 6; e++) {
          const m = k.nachbarn[e] as number;
          if (m !== KEIN_NACHBAR && l.verfeindet(s, z.besitz[m] as number)) ziele.push(m);
        }
        const ziel = ziele[Math.floor(wuerfel() * ziele.length)] as number;
        if (ziel === undefined || faelle.some((f) => sim.rahmen.netz.km(f.ziel, ziel) < 200)) continue;
        const nah = frei
          .filter((x) => !da.has(x.id) && x.orga > 0.35)
          .sort((x, y) => sim.rahmen.netz.km(x.ort, ab) - sim.rahmen.netz.km(y.ort, ab));
        const ids = nah.slice(0, 1 + Math.floor(wuerfel() ** 1.5 * 10)).map((x) => x.id);
        if (!ids.length) continue;
        const zusammen = wuerfel() < 0.6;
        const bild = marschbild(b, ids, ziel, { zusammen });
        if (bild.grund || !bild.aussicht) continue;
        try {
          sim.applyAction(z, id, { typ: "brigade.marsch", brigaden: ids, ziel, ...(zusammen ? { zusammen } : {}) });
        } catch {
          continue;
        }
        for (const x of ids) da.add(x);
        const m = handmerkmale(b, [...bild.wege.entries()], ziel, bild.stunden[1]);
        const { stunden } = bild;
        faelle.push({
          ...{ ids: [...bild.wege.keys()], staat: s, ziel, ab: z.stunde, m, mitte: bild.aussicht.mitte, stunden },
          ...{ tag: -1, erste: -1, letzte: -1, marsch: false },
        });
      }
      // Dazu ein Marsch im eigenen Land: Nur dort lässt sich die Ankunft ohne Gegner prüfen
      const rest = frei.filter((x) => !da.has(x.id));
      const x = rest[Math.floor(wuerfel() * rest.length)];
      const nach = rest[Math.floor(wuerfel() * rest.length)]?.ort;
      if (x && nach !== undefined && nach !== x.ort) {
        const bild = marschbild(b, [x.id], nach);
        if (!bild.grund && bild.dabei && !bild.see) {
          sim.applyAction(z, id, { typ: "brigade.marsch", brigaden: [x.id], ziel: nach });
          faelle.push({
            ...{ ids: [x.id], staat: s, ziel: nach, ab: z.stunde, m: null, mitte: 0, stunden: bild.stunden },
            ...{ tag: -1, erste: -1, letzte: -1, marsch: true },
          });
        }
      }
    }
    for (let t = 0; t < tage * 24; t++) {
      sim.tick(z);
      for (const f of faelle) {
        if (f.marsch) {
          if (f.erste < 0 && z.brigaden.some((x) => x.id === f.ids[0] && x.ort === f.ziel)) f.erste = z.stunde - f.ab;
          continue;
        }
        if (f.tag < 0 && !l.verfeindet(f.staat, z.besitz[f.ziel] as number)) f.tag = z.stunde - f.ab;
        if (f.erste < 0 && z.brigaden.some((x) => f.ids.includes(x.id) && x.weg[0] === f.ziel)) f.erste = z.stunde - f.ab;
        if (f.letzte < 0) {
          const br = z.brigaden.filter((x) => f.ids.includes(x.id));
          if (br.every((x) => !x.weg.length || x.weg[0] === f.ziel)) f.letzte = z.stunde - f.ab;
        }
      }
    }
    for (const f of faelle) {
      if (datei) appendFileSync(datei, `${JSON.stringify({ seed, ...f })}\n`);
      if (f.marsch) {
        if (f.stunden[1] < tage * 20) zeiten.push([f.stunden[1], f.erste < 0 ? Infinity : f.erste]);
        continue;
      }
      const x = tafel[Math.min(9, Math.floor(f.mitte * 10))] as [number, number, number];
      x[0]++;
      x[1] += f.mitte;
      if (f.tag >= 0) x[2]++;
    }
    for (const [s, id] of ich) {
      if (l.staat(s).kapituliert) continue;
      const alle = z.brigaden.filter((x) => x.staat === s && x.hand).map((x) => x.id);
      if (alle.length) sim.applyAction(z, id, { typ: "brigade.freigeben", brigaden: alle });
      sim.applyAction(z, id, { typ: "vertretung", an: true });
    }
    for (let t = 0; t < 120; t++) sim.tick(z);
  }
}
console.log(`Aussicht auf die Zelle binnen ${tage} Tagen`);
for (const [i, [n, summe, ja]] of tafel.entries())
  if (n)
    console.log(
      `${i * 10} bis ${i * 10 + 10} %: ${n} Angriffe, angezeigt ${((summe / n) * 100).toFixed(0)}, gelungen ${((ja / n) * 100).toFixed(0)}`,
    );
const ab = zeiten.map(([x, y]) => (y - x) / Math.max(1, x)).sort((x, y) => x - y);
const q = (p: number) => ab[Math.floor((ab.length - 1) * p)] ?? 0;
if (ab.length)
  console.log(
    `Ankunft im eigenen Land, ${ab.length} Märsche: Abweichung im Median ${(q(0.5) * 100).toFixed(1)} %, neun von zehn zwischen ${(q(0.05) * 100).toFixed(0)} und ${(q(0.95) * 100).toFixed(0)} %`,
  );
