/**
 * Misst, was die Vorgabe je Ziel bringt: dieselbe Armee, dieselbe Lage, einmal nehmen, einmal einschließen, einmal umgehen.
 * Aufruf: node scripts/umgang.ts <Startwert von> <bis> [Datei für die Rohdaten]
 * Auswerten: node scripts/umgang.ts werte a.jsonl b.jsonl …
 * Erstes Ziel ist ein Ort, an dem Truppen gemeldet sind, das zweite liegt dahinter. Gemessen wird nach 28 Tagen.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { spiel } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { EINSCHLIESSEN, NEHMEN, UMGEHEN, UMGANG } from "../src/shared/umgang.ts";
import { aussichtFuer, aussichtPlan, gemeldet } from "../src/sim/einschaetzung.ts";
import { erstelleSim } from "../src/sim/index.ts";
import { FEIND, Lage } from "../src/sim/lage.ts";
import { leseKarte } from "./karte/lesen.ts";

const TAGE = 28;
interface Zeile {
  seed: number;
  fall: string;
  umgang: number;
  /** Tag, an dem der Ort uns gehörte, an dem er rundum eingeschlossen war, an dem das zweite Ziel fiel, sonst -1 */
  genommen: number;
  zu: number;
  zweites: number;
  /** Zellen, die der Angreifer im Umkreis gewann */
  gewinn: number;
  /** So viele Kilometer kam die eigene Truppe dem zweiten Ziel näher */
  naeher?: number;
  /** Gefallene in Tausend */
  wir: number;
  sie: number;
  /** Angezeigte Aussicht beim Start, -1 ohne */
  aussicht: number;
}
const mittel = (x: number[]) => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
function werte(z: Zeile[]) {
  for (const u of [NEHMEN, EINSCHLIESSEN, UMGEHEN]) {
    const l = z.filter((x) => x.umgang === u);
    if (!l.length) continue;
    const anteil = (f: (x: Zeile) => number) => `${Math.round(100 * mittel(l.map((x) => (f(x) >= 0 ? 1 : 0))))} %`;
    console.log(
      `${UMGANG[u]?.name}: ${l.length} Fälle, Ort genommen ${anteil((x) => x.genommen)}, eingeschlossen oder genommen ${anteil((x) => Math.max(x.zu, x.genommen))}, ` +
        `zweites Ziel ${anteil((x) => x.zweites)}, ${mittel(l.map((x) => x.naeher ?? 0)).toFixed(1)} km näher daran, Zellen ${mittel(l.map((x) => x.gewinn)).toFixed(2)}, ` +
        `Gefallene ${mittel(l.map((x) => x.wir)).toFixed(2)} gegen ${mittel(l.map((x) => x.sie)).toFixed(2)} Tausend`,
    );
    const mit = l.filter((x) => x.aussicht >= 0);
    const ja = (x: Zeile) => {
      const t =
        u === EINSCHLIESSEN
          ? x.zu < 0
            ? x.genommen
            : x.genommen < 0
              ? x.zu
              : Math.min(x.zu, x.genommen)
          : u === UMGEHEN
            ? x.zweites
            : x.genommen;
      return t >= 0 && t <= spiel.aussicht.tage ? 1 : 0;
    };
    if (u !== NEHMEN && mit.length)
      console.log(
        `  Aussicht angezeigt ${Math.round(100 * mittel(mit.map((x) => x.aussicht)))} %, eingetroffen ${Math.round(100 * mittel(mit.map(ja)))} %, ` +
          `Brier ${mittel(mit.map((x) => (x.aussicht - ja(x)) ** 2)).toFixed(3)} gegen ${(() => {
            const m = mittel(mit.map(ja));
            return (m * (1 - m)).toFixed(3);
          })()} ohne Rechnung`,
      );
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
  ["KAZ", "UZB"],
  ["BRA", "VEN"],
  ["ZAF", "MOZ"],
] as const;
const [von, bis] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1)];
const datei = process.argv[4];
const alle: Zeile[] = [];
for (let seed = von; seed <= bis; seed++) {
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, heere as never);
  const { netz } = sim.rahmen;
  const z = sim.neueWelt({ seed });
  const ich = new Map<number, string>();
  for (const [x, y] of PAARE) {
    const id = sim.applySystem(z, { typ: "beitreten", name: x }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: x });
    if (x !== "RUS") sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y) });
    sim.applyAction(z, id, { typ: "vertretung", an: true });
    ich.set(nr(x), id);
  }
  for (let t = 0; t < (10 + (seed % 11)) * 24; t++) sim.tick(z);
  const l = new Lage(sim.rahmen, z);
  const plaene: { s: number; id: string; armee: number; ort: number; zweites: number }[] = [];
  for (const [s, id] of ich) {
    if (l.staat(s).kapituliert || !l.imKrieg[s]) continue;
    const da = z.armeen.filter((a) => a.staat === s && a.auftrag === "front" && (l.jeArmee.get(a.id)?.length ?? 0) > 3);
    const feind = gemeldet(l, s);
    const orte = da.flatMap((a) =>
      netz.depots
        .filter(
          (d) =>
            l.darf(s, d) === FEIND &&
            netz.km(d, a.anker) < 220 &&
            l.staat(s).sichtungen[d] &&
            k.staaten[z.besitz[d] as number]?.haupt !== d,
        )
        .map((d) => [-(aussichtFuer(l, a, d, feind)?.mitte ?? -1), a, d] as const),
    );
    const wahl = orte.sort((x, y) => x[0] - y[0] || x[2] - y[2])[seed % Math.max(1, Math.min(3, orte.length))];
    if (!wahl) continue;
    const [, a, ort] = wahl;
    // Dahinter: von der Armee aus weiter weg als der Ort selbst
    const zweites = netz.depots
      .filter((d) => d !== ort && l.darf(s, d) === FEIND && netz.km(d, ort) < 220 && netz.km(d, a.anker) > netz.km(ort, a.anker) + 40)
      .sort((x, y) => netz.km(x, ort) - netz.km(y, ort))[0];
    if (zweites === undefined) continue;
    plaene.push({ s, id, armee: a.id, ort, zweites });
  }
  const stand = sim.packe(z);
  for (const umgang of [NEHMEN, EINSCHLIESSEN, UMGEHEN]) {
    const w = sim.entpacke(stand);
    const dran = plaene.flatMap((p) => {
      try {
        const armeen = w.armeen.filter((a) => a.staat === p.s).map((a) => a.id);
        sim.applyAction(w, p.id, { typ: "vertretung", an: false });
        sim.applyAction(w, p.id, { typ: "angriff.stopp", armeen });
        sim.applyAction(w, p.id, { typ: "plan.setzen", armeen, ziele: [] });
        // Die beste Armee und ihre zwei nächsten Nachbarn greifen gemeinsam an, die Gruppe gibt ihr alles, was sie entbehren kann
        const kern = w.armeen.find((x) => x.id === p.armee);
        const nah = (x: { anker: number }) => netz.km(x.anker, kern?.anker ?? 0);
        const mit = w.armeen
          .filter((x) => x.staat === p.s && x.auftrag === "front" && nah(x) < 350)
          .sort((x, y) => nah(x) - nah(y) || x.id - y.id)
          .slice(0, 3)
          .map((x) => x.id);
        if (mit.length > 1) {
          sim.applyAction(w, p.id, { typ: "gruppe.neu", armeen: mit, name: "Stoß" });
          const g = w.gruppen.findLast((x) => x.staat === p.s)?.id ?? 0;
          sim.applyAction(w, p.id, { typ: "gruppe.schwerpunkt", gruppe: g, armee: p.armee, stufe: 2 });
        }
        sim.applyAction(w, p.id, {
          typ: "plan.setzen",
          armeen: mit,
          ziele: [p.ort, p.zweites],
          umgang: [[p.ort, umgang]],
          art: 0,
          haltung: 1,
        });
        const q = new Lage(sim.rahmen, w);
        const a = q.armeen.get(p.armee);
        const x = a && aussichtPlan(q, a);
        sim.applyAction(w, p.id, { typ: "angriff.start", armeen: mit, in: 120 });
        return [{ ...p, aussicht: x?.mitte ?? -1, genommen: -1, zu: -1, zweitesTag: -1 }];
      } catch (e) {
        console.log(k.staaten[p.s]?.id, String(e));
        return [];
      }
    });
    const vor = w.besitz.slice();
    const weg = w.staaten.map((x) => x.gefallen);
    const rund = (i: number) => [0, 1, 2, 3, 4, 5].map((e) => k.nachbarn[i * 6 + e] as number).filter((m) => m < k.n);
    for (let t = 1; t <= (TAGE + 5) * 24; t++) {
      sim.tick(w);
      for (const p of dran) {
        const tag = Math.max(0, Math.ceil(t / 24) - 5);
        if (p.genommen < 0 && w.besitz[p.ort] === p.s) p.genommen = tag;
        if (p.zu < 0 && rund(p.ort).every((m) => w.besitz[m] !== w.besitz[p.ort])) p.zu = tag;
        if (p.zweitesTag < 0 && w.besitz[p.zweites] === p.s) p.zweitesTag = tag;
      }
    }
    for (const p of dran) {
      const gegner = vor[p.ort] as number;
      let gewinn = 0;
      const abstand = (b: ArrayLike<number>) => {
        let km = Infinity;
        for (let c = 0; c < k.n; c++) if (b[c] === p.s) km = Math.min(km, netz.km(c, p.zweites));
        return km;
      };
      for (let c = 0; c < k.n; c++) {
        if (netz.km(c, p.ort) > 300) continue;
        if (vor[c] === gegner && w.besitz[c] === p.s) gewinn++;
        if (vor[c] === p.s && w.besitz[c] === gegner) gewinn--;
      }
      const tote = (x: number) => ((w.staaten[x]?.gefallen ?? 0) - (weg[x] as number)) / 1000;
      const x: Zeile = {
        ...{
          seed,
          fall: k.staaten[p.s]?.id ?? "",
          umgang,
          genommen: p.genommen,
          zu: p.zu,
          zweites: p.zweitesTag,
          gewinn,
          naeher: abstand(vor) - abstand(w.besitz),
        },
        ...{ wir: tote(p.s), sie: tote(gegner), aussicht: p.aussicht },
      };
      alle.push(x);
      if (datei) appendFileSync(datei, `${JSON.stringify(x)}\n`);
    }
  }
  console.log(`Startwert ${seed}: ${plaene.length} Lagen`);
}
werte(alle);
