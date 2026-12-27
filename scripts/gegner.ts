/**
 * Misst, was die Fähigkeiten der KI bringen: Menschen greifen von derselben Lage aus an, einmal mit, einmal ohne die Fähigkeit.
 * Aufruf: node scripts/gegner.ts <Startwert von> <bis> <Schalter in ki, mit Komma> [Datei für die Rohdaten] [angriff]
 * Mit „angriff“ greift umgekehrt die KI an, 60 Tage lang, und verteidigt wird von Staaten, die sie nur vertritt.
 * Auswerten: node scripts/gegner.ts werte a.jsonl b.jsonl …
 * Angekündigt: Schwerpunkt bilden, zehn Tage vorbereiten, einen Tag Artilleriefeuer. Überraschend: sofort, mit dem, was dort steht.
 * Statt eines Schalters geht auch „general“: Mit wählt der General die Angriffsweise, ohne greifen alle auf breiter Front an.
 * WERTE='{"alarmGewicht":3}' gilt nur für die Partien mit der Fähigkeit, bei „general“ stehen darin dessen Werte.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { spiel } from "../spiel.config.ts";
import { BREITE_FRONT } from "../src/shared/angriffsweise.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { aussichtFuer, gemeldet } from "../src/sim/einschaetzung.ts";
import { erstelleSim, type Zustand } from "../src/sim/index.ts";
import { FEIND, Lage } from "../src/sim/lage.ts";
import { leseKarte } from "./karte/lesen.ts";

const ARTEN = ["angekündigt", "überraschend", "Angriff der KI"] as const;
interface Zeile {
  seed: number;
  fall: string;
  art: (typeof ARTEN)[number];
  an: boolean;
  /** Zellen, die der Angreifer dem Gegner rund um das Ziel am Ende abgenommen hat */
  gewinn: number;
  ziel: number;
  /** Gefallene des Angreifers und des Verteidigers in Tausend */
  wir: number;
  sie: number;
  /** Griff die Fähigkeit hier? Die KI rechnete beim Losschlagen mit einem Angriff oder plante selbst eine Operation. */
  betrifft: boolean;
}
const mittel = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
function werte(z: Zeile[]) {
  for (const art of ARTEN) {
    const je = new Map<string, Zeile[]>();
    for (const x of z) if (x.art === art) je.set(`${x.seed} ${x.fall}`, [...(je.get(`${x.seed} ${x.fall}`) ?? []), x]);
    const paare = [...je.values()].flatMap((x) => {
      const mit = x.find((y) => y.an);
      const ohne = x.find((y) => !y.an);
      return mit && ohne ? [[mit, ohne] as const] : [];
    });
    if (!paare.length) continue;
    let dran = paare;
    const feld = (f: (x: Zeile) => number, name: string) => {
      const d = dran.map(([a, b]) => f(a) - f(b));
      const m = mittel(d);
      const fehler = Math.sqrt(mittel(d.map((x) => (x - m) ** 2)) / d.length);
      console.log(
        `  ${name}: ohne ${mittel(dran.map((x) => f(x[1]))).toFixed(2)}, mit ${mittel(dran.map((x) => f(x[0]))).toFixed(2)}, Unterschied ${m.toFixed(2)} ± ${(2 * fehler).toFixed(2)}`,
      );
    };
    for (const wer of [paare, paare.filter(([, y]) => y.betrifft)]) {
      if (!wer.length) continue;
      dran = wer;
      console.log(`${art}: ${wer.length} Angriffe${wer === paare ? "" : ", bei denen die Fähigkeit griff"}`);
      feld((x) => x.gewinn, "Zellen des Angreifers");
      feld((x) => x.ziel * 100, "Ziel erreicht in %");
      feld((x) => x.wir, "Verluste des Angreifers in Tausend");
      feld((x) => x.sie, "Verluste des Verteidigers in Tausend");
    }
  }
}
if (process.argv[2] === "werte") {
  werte(
    process.argv.slice(3).flatMap((f) =>
      readFileSync(f, "utf8")
        .trim()
        .split("\n")
        .map((x) => JSON.parse(x) as Zeile),
    ),
  );
  process.exit();
}

const k = leseKarte();
const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
/** Angreifer und Verteidiger, lauter Fronten mit mehreren Armeen */
const PAARE = [
  ["RUS", "UKR"],
  ["IND", "PAK"],
  ["POL", "BLR"],
  ["CHN", "VNM"],
  ["KOR", "PRK"],
  ["IRN", "IRQ"],
  ["TUR", "SYR"],
  ["DZA", "MAR"],
  ["EGY", "SDN"],
  ["THA", "MMR"],
  ["SAU", "YEM"],
  ["ETH", "ERI"],
] as const;
const [von, bis] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1)];
const schalter = (process.argv[4] ?? "deutet").split(",");
const datei = process.argv[5];
const angriff = process.argv[6] === "angriff";
const general = schalter.includes("general");
const WERTE = JSON.parse(process.env.WERTE ?? "{}") as object;
const TAGE = 14;
const ki = spiel.ki as unknown as Record<string, unknown>;
const mitKi = (an: boolean) =>
  erstelleSim(
    {
      ...spiel,
      // Der Schalter liegt nicht unter „ki“, weil er auch für Armeen von Spielern gilt
      ki: {
        ...spiel.ki,
        friedenswille: 0,
        ...Object.fromEntries(schalter.filter((x) => x !== "general").map((x) => [x, typeof ki[x] === "number" ? (an ? ki[x] : 0) : an])),
        ...(an && !general ? WERTE : {}),
      },
      ...(general ? { angriffsweise: { ...spiel.angriffsweise, general: { ...spiel.angriffsweise.general, ...WERTE } } } : {}),
    },
    k,
    heere as never,
  );
const sims = [mitKi(true), mitKi(false)] as const;
const alle: Zeile[] = [];

for (let seed = von; seed <= bis; seed++) {
  const sim = sims[0];
  const z = sim.neueWelt({ seed });
  const ich = new Map<number, string>();
  for (const [x, y] of PAARE) {
    const id = sim.applySystem(z, { typ: "beitreten", name: x }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: x });
    if (x !== "RUS") sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y) });
    if (angriff) sim.applyAction(z, id, { typ: "staat", staat: y });
    sim.applyAction(z, id, { typ: "vertretung", an: true });
    ich.set(nr(x), id);
  }
  for (let t = 0; t < (18 + (seed % 7)) * 24; t++) sim.tick(z);
  const stand = sim.packe(z);
  if (angriff) {
    for (const [i, s] of sims.entries()) {
      const w = s.entpacke(stand);
      const vor = w.besitz.slice();
      const weg = w.staaten.map((x) => x.gefallen);
      const geplant = new Set<number>();
      for (let t = 0; t < 60 * 24; t++) {
        s.tick(w);
        for (const o of w.operationen) geplant.add(o.staat);
      }
      for (const p of PAARE) {
        const [a, b] = p.map(nr) as [number, number];
        let gewinn = 0;
        for (let c = 0; c < k.n; c++) gewinn += (vor[c] === b && w.besitz[c] === a ? 1 : 0) - (vor[c] === a && w.besitz[c] === b ? 1 : 0);
        const tote = (x: number) => ((w.staaten[x]?.gefallen ?? 0) - (weg[x] as number)) / 1000;
        const x: Zeile = {
          ...{ seed, fall: p[0], art: "Angriff der KI", an: i === 0, gewinn, betrifft: geplant.has(a) },
          ...{ ziel: w.staaten[b]?.kapituliert ? 1 : 0, wir: tote(a), sie: tote(b) },
        };
        alle.push(x);
        if (datei) appendFileSync(datei, `${JSON.stringify(x)}\n`);
      }
    }
    continue;
  }
  for (const art of ["angekündigt", "überraschend"] as const)
    for (const [i, s] of sims.entries()) {
      const w = s.entpacke(stand);
      const plaene = befiehl(s, w, ich, art === "angekündigt");
      if (general && i === 1) for (const p of plaene) s.applyAction(w, p.id, { typ: "armee.weise", armeen: p.armeen, weise: BREITE_FRONT });
      const warte = art === "angekündigt" ? 240 : 0;
      for (let t = 0; t < warte; t++) s.tick(w);
      const vor = w.besitz.slice();
      const weg = w.staaten.map((x) => x.gefallen);
      const feindVon = (p: Plan) => nr(PAARE.find((x) => nr(x[0]) === p.staat)?.[1] ?? "");
      const alarm = plaene.map((p) => w.staaten[feindVon(p)]?.alarme.some((x) => s.rahmen.netz.km(x[0], p.ziel) < 250) ?? false);
      for (const p of plaene) {
        try {
          s.applyAction(w, p.id, { typ: "angriff.start", armeen: p.armeen, in: 0 });
        } catch {}
      }
      for (let t = 0; t < TAGE * 24; t++) s.tick(w);
      for (const [j, p] of plaene.entries()) {
        const gegner = feindVon(p);
        let gewinn = 0;
        for (let c = 0; c < k.n; c++) {
          if (s.rahmen.netz.km(c, p.ziel) > 300) continue;
          if (vor[c] === gegner && w.besitz[c] === p.staat) gewinn++;
          if (vor[c] === p.staat && w.besitz[c] === gegner) gewinn--;
        }
        const x: Zeile = {
          ...{ seed, fall: k.staaten[p.staat]?.id ?? "", art, an: i === 0, gewinn },
          ziel: w.besitz[p.ziel] === p.staat ? 1 : 0,
          wir: ((w.staaten[p.staat]?.gefallen ?? 0) - (weg[p.staat] as number)) / 1000,
          betrifft: alarm[j] as boolean,
          sie: ((w.staaten[gegner]?.gefallen ?? 0) - (weg[gegner] as number)) / 1000,
        };
        alle.push(x);
        if (datei) appendFileSync(datei, `${JSON.stringify(x)}\n`);
      }
    }
  console.log(`Startwert ${seed} fertig`);
}
werte(alle);

interface Plan {
  staat: number;
  id: string;
  armeen: number[];
  ziel: number;
}
/** Jeder Angreifer sucht das Ziel mit der besten Aussicht und setzt die nächsten zwei Armeen darauf an */
function befiehl(s: (typeof sims)[number], z: Zustand, ich: Map<number, string>, lange: boolean): Plan[] {
  const plaene: Plan[] = [];
  const l = new Lage(s.rahmen, z);
  const { netz } = s.rahmen;
  for (const [staat, id] of ich) {
    if (l.staat(staat).kapituliert || !l.imKrieg[staat]) continue;
    const da = z.armeen.filter((a) => a.staat === staat && a.auftrag === "front" && (l.jeArmee.get(a.id)?.length ?? 0) > 1);
    const feind = gemeldet(l, staat);
    let wahl: [number, number, number] | undefined;
    for (const a of da)
      for (const d of netz.depots) {
        const km = netz.km(d, a.anker);
        if (l.darf(staat, d) !== FEIND || km > 220) continue;
        const x = aussichtFuer(l, a, d, feind);
        if (x && (!wahl || x.mitte > wahl[0])) wahl = [x.mitte, a.id, d];
      }
    if (!wahl) continue;
    const [, erste, ziel] = wahl;
    const armeen = da
      .sort((p, q) => Number(q.id === erste) - Number(p.id === erste) || netz.km(p.anker, ziel) - netz.km(q.anker, ziel) || p.id - q.id)
      .slice(0, 2)
      .map((a) => a.id);
    try {
      s.applyAction(z, id, { typ: "vertretung", an: false });
      s.applyAction(z, id, { typ: "angriff.stopp", armeen: da.map((a) => a.id) });
      if (lange && da.length > 1) {
        s.applyAction(z, id, { typ: "gruppe.neu", armeen: da.map((a) => a.id), name: "Stoß" });
        const g = z.gruppen.findLast((x) => x.staat === staat)?.id ?? 0;
        s.applyAction(z, id, { typ: "gruppe.schwerpunkt", gruppe: g, armee: erste, stufe: 2 });
      }
      s.applyAction(z, id, { typ: "plan.setzen", armeen, ziele: [ziel], haltung: 1, feuer: lange ? 24 : 0 });
      plaene.push({ staat, id, armeen, ziel });
    } catch (e) {
      console.log(k.staaten[staat]?.id, String(e));
    }
  }
  return plaene;
}
