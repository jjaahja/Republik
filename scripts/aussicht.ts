/**
 * Eicht die Aussicht vor einem Angriff: Viele Armeen greifen zufällige Ziele an, danach wird gezählt, was gelang.
 * Am Ende steht je Zehntel, wie oft die angezeigte Aussicht eintrat. Rund 60 Startwerte brauchen zehn Minuten mit vier Prozessen.
 * Aufruf: node scripts/aussicht.ts <Startwert von> <bis> [Datei für die Rohdaten]
 */
import { appendFileSync } from "node:fs";
import { spiel } from "../spiel.config.ts";
import { type Merkmale, merkmale, rechne } from "../src/shared/aussicht.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { erstelleSim } from "../src/sim/index.ts";
import { gueteBekannt } from "../src/sim/einschaetzung.ts";
import { FEIND, Lage } from "../src/sim/lage.ts";
import { leseKarte } from "./karte/lesen.ts";

const k = leseKarte();
const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
/** Weit verstreute Kriege, große und kleine, mit und ohne Übermacht */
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
  ["NGA", "CMR"],
  ["AZE", "ARM"],
  ["ZAF", "MOZ"],
  ["THA", "MMR"],
  ["KAZ", "UZB"],
  ["ARG", "CHL"],
  ["SAU", "YEM"],
  ["GHA", "CIV"],
];
const [von, bis] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1)];
const datei = process.argv[4];
const tage = spiel.aussicht.tage;

interface Fall {
  m: Merkmale;
  plan: number;
  haltung: number;
  art: number;
  ziel: number;
  staat: number;
  armee: number;
  ab: number;
  /** Tag, an dem das Ziel fiel, sonst -1 */
  tag: number;
  mann: number;
  verlust: number;
  vor: Map<number, number>;
}

/** Je Zehntel der Aussicht: Angriffe, Summe der Aussicht, gelungen */
const tafel = Array.from({ length: 10 }, () => [0, 0, 0] as [number, number, number]);
for (let seed = von; seed <= bis; seed++) {
  let r = seed * 7919 + 13;
  const wuerfel = () => {
    r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff;
    return r / 0x7fffffff;
  };
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, heere as never);
  const z = sim.neueWelt({ seed });
  const ich = new Map<number, string>();
  // Je Krieg führt mal der eine, mal der andere Staat
  for (const p of PAARE) {
    const [x, y] = wuerfel() < 0.5 && p[1] ? [p[1], p[0]] : p;
    const mensch = p[1] ? x : wuerfel() < 0.5 ? "RUS" : "UKR";
    const id = sim.applySystem(z, { typ: "beitreten", name: mensch as string }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: mensch as string });
    if (p[1]) sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y as string) });
    sim.applyAction(z, id, { typ: "vertretung", an: true });
    ich.set(nr(mensch as string), id);
  }
  const warte = (4 + Math.floor(wuerfel() * 30)) * 24;
  for (let t = 0; t < warte; t++) sim.tick(z);
  const l = new Lage(sim.rahmen, z);
  const { netz } = sim.rahmen;
  const faelle: Fall[] = [];
  for (const [s, id] of ich) {
    if (l.staat(s).kapituliert || !l.imKrieg[s]) continue;
    sim.applyAction(z, id, { typ: "vertretung", an: false });
    const feind = new Map(
      Object.entries(l.staat(s).sichtungen)
        .filter(([, x]) => l.verfeindet(s, x[1]))
        .map(([i, x]) => [Number(i), x[3]]),
    );
    for (const a of z.armeen.filter((x) => x.staat === s && x.auftrag === "front")) {
      sim.applyAction(z, id, { typ: "angriff.stopp", armeen: [a.id] });
      const br = (l.jeArmee.get(a.id) ?? []).filter((b) => b.menschen > 0 && b.lage === 0 && netz.km(b.ort, a.anker) < 400);
      if (br.length < 2 || wuerfel() < 0.3) continue;
      const weit = 50 + wuerfel() ** 1.5 * 450;
      const moeglich: number[] = [];
      netz.feld([a.anker], l.gebiet(s, "angriff"), {
        bis: (i) => {
          if (l.darf(s, i) === FEIND && netz.km(i, a.anker) < weit) moeglich.push(i);
          return netz.km(i, a.anker) > weit * 1.5;
        },
      });
      const orte = moeglich.filter((i) => netz.depots.includes(i));
      const wahl = orte.length && wuerfel() < 0.7 ? orte : moeglich;
      if (!wahl.length) continue;
      const ziel = wahl[Math.floor(wuerfel() * wahl.length)] as number;
      const f = l.front(s, -1).filter((i) => netz.km(i, a.anker) < spiel.armee.kmVonFrontAnker);
      netz.feld([ziel], l.gebiet(s, "angriff"), { ziele: f });
      const start = f.filter((i) => netz.dauer(i) >= 0).sort((x, y) => netz.dauer(x) - netz.dauer(y))[0];
      if (start === undefined) continue;
      const weg = [start, ...netz.zurueck(start)];
      const wartet = Math.floor(wuerfel() * 6) * 24;
      const haltung = Math.floor(wuerfel() * 3);
      const art = Math.floor(wuerfel() * 3);
      const plan = Math.min(1, wartet / spiel.armee.planStunden);
      const gegner = z.besitz[ziel] as number;
      const m = merkmale(spiel, k, {
        weg,
        truppe: br.map((b) => ({
          ort: b.ort,
          menschen: b.menschen,
          vorrat: b.vorrat,
          orga: b.orga,
          fahrzeuge: b.mat[1],
          panzer: b.mat[2],
        })),
        feind,
        feindlich: (i) => l.darf(s, i) === FEIND,
        plan,
        haltung,
        art,
        guete: l.guete(s),
        gueteFeind: gueteBekannt(l, s, gegner),
        km: (x, y) => netz.km(x, y),
      });
      sim.applyAction(z, id, { typ: "plan.setzen", armeen: [a.id], ziele: [ziel], haltung, art } as never);
      sim.applyAction(z, id, { typ: "angriff.start", armeen: [a.id], in: wartet } as never);
      faelle.push({
        m,
        plan,
        haltung,
        art,
        ziel,
        staat: s,
        ab: z.stunde + wartet,
        tag: -1,
        verlust: 0,
        mann: br.reduce((n, b) => n + b.menschen, 0),
        armee: a.id,
        vor: new Map(),
      });
    }
  }
  for (let t = 0; t < (tage + 5) * 24; t++) {
    sim.tick(z);
    // Verluste sind jede Abnahme innerhalb einer Stunde. Ersatz und Umteilungen zählen nicht.
    for (const b of z.brigaden)
      for (const x of faelle) {
        if (x.armee !== b.armee || x.tag >= 0 || z.stunde < x.ab || z.stunde > x.ab + tage * 24) continue;
        x.verlust += Math.max(0, (x.vor.get(b.id) ?? 0) - b.menschen);
        x.vor.set(b.id, b.menschen);
      }
    for (const x of faelle)
      if (x.tag < 0 && z.stunde <= x.ab + tage * 24 && z.stunde >= x.ab && z.besitz[x.ziel] === x.staat)
        x.tag = Math.ceil((z.stunde - x.ab) / 24);
  }
  const zeilen = faelle.map((x) =>
    JSON.stringify({
      seed,
      ...x.m,
      plan: x.plan,
      haltung: x.haltung,
      art: x.art,
      staat: k.staaten[x.staat]?.id,
      tag: x.tag,
      verlust: x.verlust / x.mann,
    }),
  );
  if (datei) appendFileSync(datei, `${zeilen.join("\n")}\n`);
  for (const x of faelle) {
    const { mitte } = rechne(spiel, x.m, x);
    const t = tafel[Math.min(9, Math.floor(mitte * 10))] as [number, number, number];
    t[0]++;
    t[1] += mitte;
    if (x.tag >= 0) t[2]++;
  }
  console.log(`Startwert ${seed}: ${faelle.length} Angriffe, ${faelle.filter((x) => x.tag >= 0).length} gelungen`);
}
const prozent = (x: number) => `${Math.round(x * 100)} %`;
for (const [n, summe, ja] of tafel)
  if (n) console.log(`${String(n).padStart(5)} Angriffe mit Aussicht ${prozent(summe / n)}: ${prozent(ja / n)} gelungen`);
