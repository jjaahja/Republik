/**
 * Prüft das Planspiel: Simulierte Operationen werden erst aus der eigenen Ansicht durchgespielt, danach laufen sie wirklich.
 * Verglichen wird mit der Aussicht, die es ohne Planspiel gibt.
 * Aufruf: node scripts/planspiel.ts <Startwert von> <bis> <Datei> rechnet, node scripts/planspiel.ts werte <Dateien> wertet aus.
 * Mit „einsatz“ dahinter bekommt jede Operation Geschwader und Fernschläge, wer keine hat, fällt heraus.
 * Mit „feuer“ bekommen ihre Armeen Feuerbefehle, Vorbereitungsfeuer auf eine Stelle und Vorgaben fürs Gefecht.
 * Mit „umgang“ sollen sie ihren Ort nehmen, einschließen oder auf dem Weg zu einem zweiten umgehen.
 */
import { appendFileSync, readFileSync } from "node:fs";
import { spiel } from "../spiel.config.ts";
import { baueNach, spielConfig } from "../src/probe/planspiel.ts";
import { FEIND as DARF_NICHT, Lage } from "../src/sim/lage.ts";
import { E_LUFT, E_SCHLAG } from "../src/shared/operationen.ts";
import { zoneVon } from "../src/sim/einsatz.ts";
import { umkreis } from "../src/sim/feuer.ts";
import { erstelleSim, type Sim, type Zustand } from "../src/sim/index.ts";
import { reicht } from "../src/sim/luft.ts";
import { DROHNE, HUB, UEBERLEGENHEIT, UNTERSTUETZUNG, Z_DEPOT } from "../src/sim/zustand.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { EINSCHLIESSEN, NEHMEN, ringUm, UMGEHEN } from "../src/shared/umgang.ts";
import { aussichtVon } from "../src/web/aussicht.ts";
import { seitenVon } from "../src/web/lage.ts";
import { leseKarte } from "./karte/lesen.ts";

const TAGE = [3, 7, 14] as const;
interface Zeile {
  seed: number;
  staat: string;
  op: number;
  armee: number;
  phase: number;
  /** Aussicht in Prozent auf 30 Tage und auf die Tage des Planspiels umgerechnet */
  mitte: number;
  aussicht: number;
  /** Anteil der Läufe, in denen das Ziel in 3, 7, 14 Tagen fiel, und ob es wirklich fiel */
  spiel: number[];
  echt: number[];
  /** Was mit dem Ort geschehen sollte */
  umgang?: number;
}
interface Opzeile {
  seed: number;
  staat: string;
  op: number;
  /** Geländegewinn je Lauf nach 3, 7, 14 Tagen in Zellen, Verluste je Lauf, dann dasselbe in Wirklichkeit */
  gewinn: number[][];
  verluste: number[];
  echtGewinn: number[];
  echtVerluste: number;
  /** Je Lauf und in Wirklichkeit: genommene Zellen nach 14 Tagen */
  treffer: number;
  zellen: number;
  ms: number;
  einsaetze?: number;
  /** Befehle für zusammengezogenes Feuer */
  feuer?: number;
}

/** Normalverteilung bis x */
function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - q : q;
}

/** Plant Geschwader und Fernschläge für jede Phase, wie es ein Spieler tun könnte. Gibt zurück, wie viele es wurden. */
function plane(sim: Sim, z: Zustand, l: Lage, s: number, id: string, op: number, phasen: number[][], wuerfel: () => number): number {
  let n = 0;
  const frei = new Set(z.geschwader.filter((g) => g.staat === s && g.zahl > 0));
  const { netz } = sim.rahmen;
  const lager = z.staaten[s]?.lager ?? [];
  phasen.forEach((armeen, phase) => {
    const a = z.armeen.find((x) => x.id === armeen[0]);
    if (!a) return;
    const leer = {
      typ: "operation.einsatz",
      operation: op,
      phase,
      einsatz: 0,
      wer: [],
      zone: -1,
      ziel: -1,
      folgt: 0,
      n: [0, 0, 0],
    } as const;
    const zone = zoneVon(l, a);
    const auftrag = wuerfel() < 0.7 ? UNTERSTUETZUNG : UEBERLEGENHEIT;
    const wer = [...frei]
      .filter((g) => (g.art !== HUB || auftrag === UNTERSTUETZUNG) && reicht(l, g, zone))
      .slice(0, 1 + Math.floor(wuerfel() * 3));
    for (const g of wer) frei.delete(g);
    const nach = Math.floor(wuerfel() * 5) * 6;
    if (wer.length) {
      const folgt = auftrag === UNTERSTUETZUNG ? a.id : 0;
      sim.applyAction(z, id, { ...leer, art: E_LUFT, auftrag, zone, folgt, nach, wer: wer.map((g) => g.id), n: [0, 0, 0] });
      n++;
    }
    const menge = spiel.fern.hoechstensJeSchlag.map((x, i) =>
      Math.min(x, Math.floor(((lager[DROHNE + i] ?? 0) * (0.3 + wuerfel() * 0.7)) / phasen.length)),
    );
    const depots = netz.depots.filter((i) => l.darf(s, i) === DARF_NICHT).sort((p, q) => netz.km(p, a.ziel) - netz.km(q, a.ziel));
    const ziel = depots[0];
    if (ziel === undefined || !menge.some((x) => x)) return;
    try {
      sim.applyAction(z, id, {
        ...leer,
        art: E_SCHLAG,
        auftrag: Z_DEPOT,
        ziel,
        wer: [],
        nach: 6 + nach,
        n: menge as [number, number, number],
      });
      n++;
    } catch {
      // Kein Startplatz in Reichweite
    }
  });
  return n;
}

/** Gibt Armeen Vorgaben und zieht ihre Artillerie zusammen, sofort oder als Vorbereitungsfeuer. Gibt zurück, wie oft. */
function befeuere(sim: Sim, z: Zustand, l: Lage, s: number, id: string, ziele: Map<number, number>, wuerfel: () => number): number {
  const { netz } = sim.rahmen;
  let n = 0;
  for (const [armee, ziel] of ziele) {
    const vorgabe = {
      abloesen: [-1, 30, 50, 60][Math.floor(wuerfel() * 4)] as number,
      verluste: [-1, 1, 2, 3, 5, 10][Math.floor(wuerfel() * 6)] as number,
      dann: Math.floor(wuerfel() * 2),
      granaten: [-1, 0, 20, 50][Math.floor(wuerfel() * 4)] as number,
    };
    sim.applyAction(z, id, { typ: "armee.vorgabe", armeen: [armee], vorgabe });
    // Die feindliche Zelle in Reichweite, die dem Ziel am nächsten liegt
    const orte = [
      ...new Set((l.jeArmee.get(armee) ?? []).filter((b) => b.lage === 0 && b.menschen > 0).flatMap((b) => [...umkreis(l, b.ort).keys()])),
    ]
      .filter((i) => l.darf(s, i) === DARF_NICHT)
      .sort((p, q) => netz.km(p, ziel) - netz.km(q, ziel));
    const ort = orte[Math.floor(wuerfel() * Math.min(3, orte.length))];
    if (ort === undefined) continue;
    if (wuerfel() < 0.5)
      sim.applyAction(z, id, { typ: "plan.setzen", armeen: [armee], feuer: 12 + Math.floor(wuerfel() * 6) * 6, feuerort: ort });
    else
      try {
        const stunden = 12 + Math.floor(wuerfel() * 6) * 12;
        sim.applyAction(z, id, {
          typ: "armee.feuer",
          armeen: [armee],
          ziel: ort,
          stunden: Math.min(stunden, spiel.feuer.hoechstensStunden),
        });
      } catch {
        // Zu wenig Granaten oder keine Geschütze
        continue;
      }
    n++;
  }
  return n;
}

function rechne(von: number, bis: number, datei: string, mit: string | undefined) {
  const mitEinsatz = mit === "einsatz";
  const mitFeuer = mit === "feuer";
  const mitUmgang = mit === "umgang";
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
    ["NGA", "CMR"],
    ["AZE", "ARM"],
    ["ZAF", "MOZ"],
    ["THA", "MMR"],
    ["KAZ", "UZB"],
    ["ARG", "CHL"],
    ["SAU", "YEM"],
    ["GHA", "CIV"],
  ];
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, heere as never);
  const c = spielConfig(spiel);
  const nachbau = erstelleSim(c, k, heere as never);
  for (let seed = von; seed <= bis; seed++) {
    let r = seed * 7919 + 13;
    const wuerfel = () => {
      r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff;
      return r / 0x7fffffff;
    };
    const z = sim.neueWelt({ seed });
    const ich = new Map<number, string>();
    for (const p of PAARE) {
      const [x, y] = wuerfel() < 0.5 && p[1] ? [p[1], p[0]] : p;
      const mensch = (p[1] ? x : wuerfel() < 0.5 ? "RUS" : "UKR") as string;
      const id = sim.applySystem(z, { typ: "beitreten", name: mensch }) as string;
      sim.applyAction(z, id, { typ: "staat", staat: mensch });
      if (p[1]) sim.applyAction(z, id, { typ: "krieg.erklaeren", an: nr(y as string) });
      sim.applyAction(z, id, { typ: "vertretung", an: true });
      ich.set(nr(mensch), id);
    }
    for (let t = (4 + Math.floor(wuerfel() * 30)) * 24; t > 0; t--) sim.tick(z);
    const l = new Lage(sim.rahmen, z);
    const { netz } = sim.rahmen;
    const ops: {
      s: number;
      id: string;
      op: number;
      ziele: Map<number, number>;
      /** Was mit dem Ort geschehen soll und welcher danach kommt */
      wie: Map<number, [number, number]>;
      aussicht: Map<number, [number, number, number]>;
      vor: Uint8Array;
      einsaetze: number;
      feuer: number;
    }[] = [];
    for (const [s, id] of ich) {
      if (l.staat(s).kapituliert || !l.imKrieg[s]) continue;
      sim.applyAction(z, id, { typ: "vertretung", an: false });
      const phasen: number[][] = [];
      const ziele = new Map<number, number>();
      const wie = new Map<number, [number, number]>();
      const n = 1 + Math.floor(wuerfel() * 3);
      for (const a of z.armeen.filter((x) => x.staat === s && x.auftrag === "front")) {
        sim.applyAction(z, id, { typ: "angriff.stopp", armeen: [a.id] });
        const br = (l.jeArmee.get(a.id) ?? []).filter((b) => b.menschen > 0 && b.lage === 0 && netz.km(b.ort, a.anker) < 400);
        if (br.length < 2 || ziele.size >= 4 || wuerfel() < 0.2) continue;
        const weit = 50 + wuerfel() ** 1.5 * 350;
        const moeglich: number[] = [];
        netz.feld([a.anker], l.gebiet(s, "angriff"), {
          bis: (i) => {
            if (l.darf(s, i) === DARF_NICHT && netz.km(i, a.anker) < weit) moeglich.push(i);
            return netz.km(i, a.anker) > weit * 1.5;
          },
        });
        const orte = moeglich.filter((i) => netz.depots.includes(i));
        const wahl = orte.length && wuerfel() < 0.7 ? orte : moeglich;
        if (!wahl.length) continue;
        const ziel = wahl[Math.floor(wuerfel() * wahl.length)] as number;
        // Der zweite Ort liegt hinter dem ersten
        const dahinter = moeglich
          .filter((i) => netz.km(i, a.anker) > netz.km(ziel, a.anker) + 60)
          .sort((p, q) => netz.km(p, ziel) - netz.km(q, ziel))[0];
        if (mitUmgang && (dahinter === undefined || a.zange)) continue;
        const u = mitUmgang ? Math.floor(wuerfel() * 3) : NEHMEN;
        if (mitUmgang) wie.set(a.id, [u, dahinter as number]);
        sim.applyAction(z, id, {
          typ: "plan.setzen",
          armeen: [a.id],
          ziele: mitUmgang ? [ziel, dahinter] : [ziel],
          ...(u ? { umgang: [[ziel, u]] } : {}),
          haltung: Math.floor(wuerfel() * 3),
          art: Math.floor(wuerfel() * 3),
        } as never);
        ziele.set(a.id, ziel);
        const p = Math.floor(wuerfel() * n);
        (phasen[p] ??= []).push(a.id);
      }
      const da = phasen.filter((x) => x?.length);
      if (!da.length) continue;
      try {
        sim.applyAction(z, id, { typ: "operation.neu", name: "Probe", phasen: da });
      } catch {
        continue;
      }
      const op = z.operationen.at(-1)?.id as number;
      const beginn = da.map((_, i) => (i ? Math.floor(wuerfel() * 9) * 12 : 0));
      beginn.forEach((h, i) => {
        if (i) sim.applyAction(z, id, { typ: "operation.beginn", operation: op, phase: i, beginn: [0, h] });
      });
      const einsaetze = mitEinsatz ? plane(sim, z, l, s, id, op, da, wuerfel) : 0;
      const feuer = mitFeuer ? befeuere(sim, z, l, s, id, ziele, wuerfel) : 0;
      if ((mitEinsatz && !einsaetze) || (mitFeuer && !feuer)) {
        sim.applyAction(z, id, { typ: "operation.ende", operation: op });
        continue;
      }
      sim.applyAction(z, id, { typ: "operation.start", operation: op, in: 0 });
      const a = sim.viewFor(z, id);
      const seiten = seitenVon(k, a);
      const aussicht = new Map<number, [number, number, number]>();
      da.forEach((x, i) => {
        for (const m of x) {
          const ziel = ziele.get(m) as number;
          const [u, dahinter] = wie.get(m) ?? [NEHMEN, -1];
          const w = u
            ? aussichtVon({ k, a, seiten }, [m], [ziel, dahinter], null, { [ziel]: u })
            : aussichtVon({ k, a, seiten }, [m], [ziel]);
          if (!w) continue;
          // Umrechnung von 30 auf weniger Tage mit der Dauer, die dieselbe Rechnung nennt
          const mu = Math.log(Math.sqrt(w.tage[0] * w.tage[1]));
          const sigma = Math.max(0.1, Math.log(w.tage[1] / w.tage[0]) / 2 / 0.6745);
          const f = (d: number) => phi((Math.log(Math.max(0.1, d)) - mu) / sigma);
          const rest = 14 - (beginn[i] as number) / 24;
          aussicht.set(m, [w.mitte, Math.min(w.mitte, (w.mitte * f(rest)) / Math.max(0.05, f(30))), i]);
        }
      });
      ops.push({ s, id, op, ziele, wie, aussicht, vor: z.besitz.slice(), einsaetze, feuer });
    }
    // Vorhersage: nur aus der Ansicht
    const zeilen: Zeile[] = [];
    const opzeilen: Opzeile[] = [];
    const gewonnen = (x: Zustand, vor: Uint8Array, s: number) => {
      const m = new Set<number>();
      for (let i = 0; i < vor.length; i++) if (x.besitz[i] === s && vor[i] !== s) m.add(i);
      return m;
    };
    /** Hat die Armee geschafft, was sie mit dem Ort tun sollte? */
    const erfuellt = (x: Zustand, o: (typeof ops)[number], m: number) => {
      const ziel = o.ziele.get(m) as number;
      const [u, dahinter] = o.wie.get(m) ?? [NEHMEN, -1];
      if (u === UMGEHEN) return x.besitz[dahinter] === o.s;
      if (x.besitz[ziel] === o.s) return true;
      const q = new Lage(sim.rahmen, x);
      return u === EINSCHLIESSEN && !ringUm(k.nachbarn, ziel, (i) => q.darf(o.s, i) === DARF_NICHT, []).length;
    };
    const verlust = (x: Zustand, s: number) => (x.staaten[s] as Zustand["staaten"][number]).gefallen;
    const vorhersage = new Map<number, Map<number, number>>();
    for (const o of ops) {
      const a = sim.viewFor(z, o.id);
      const n = spiel.planspiel.laeufe;
      const zahl = new Map([...o.ziele.keys()].map((m) => [m, [0, 0, 0]]));
      const gewinn: number[][] = [];
      const verluste: number[] = [];
      const oft = new Map<number, number>();
      const ab = performance.now();
      for (let i = 0; i < n; i++) {
        const x = baueNach(nachbau, c, a, seed * 1000 + i);
        const start = verlust(x, o.s);
        const g: number[] = [];
        for (let t = 1; t <= 14 * 24; t++) {
          nachbau.tick(x);
          const j = TAGE.indexOf((t / 24) as 3);
          if (j < 0) continue;
          for (const m of o.ziele.keys()) if (erfuellt(x, o, m)) (zahl.get(m) as number[])[j]!++;
          const w = gewonnen(x, o.vor, o.s);
          g.push(w.size);
          if (j === 2) for (const y of w) oft.set(y, (oft.get(y) ?? 0) + 1);
        }
        gewinn.push(g);
        verluste.push(verlust(x, o.s) - start);
      }
      vorhersage.set(o.op, oft);
      opzeilen.push({
        ...{ seed, staat: k.staaten[o.s]?.id as string, op: o.op, gewinn, verluste, echtGewinn: [], echtVerluste: -verlust(z, o.s) },
        ...{ treffer: 0, zellen: 0, ms: (performance.now() - ab) / n, einsaetze: o.einsaetze, feuer: o.feuer },
      });
      for (const [m, x] of zahl) {
        const w = o.aussicht.get(m);
        if (!w) continue;
        zeilen.push({
          ...{ seed, staat: k.staaten[o.s]?.id as string, op: o.op, armee: m, phase: w[2], mitte: w[0], aussicht: w[1] },
          ...{ spiel: x.map((y) => y / n), echt: [0, 0, 0] },
          ...(mitUmgang ? { umgang: o.wie.get(m)?.[0] ?? 0 } : {}),
        });
      }
    }
    // Und so kommt es wirklich
    for (let t = 1; t <= 14 * 24; t++) {
      sim.tick(z);
      const j = TAGE.indexOf((t / 24) as 3);
      if (j < 0) continue;
      ops.forEach((o, i) => {
        for (const x of zeilen) if (x.op === o.op && erfuellt(z, o, x.armee)) x.echt[j] = 1;
        const y = opzeilen[i] as Opzeile;
        const w = gewonnen(z, o.vor, o.s);
        y.echtGewinn.push(w.size);
        if (j < 2) return;
        y.echtVerluste += verlust(z, o.s);
        // Schattierung auf der Karte: Zellen, die in der Hälfte der Läufe fallen
        const meist = [...(vorhersage.get(o.op) as Map<number, number>)].filter(([, q]) => q * 2 >= spiel.planspiel.laeufe).map(([q]) => q);
        y.treffer = meist.filter((q) => w.has(q)).length;
        y.zellen = meist.length;
      });
    }
    appendFileSync(datei, `${[...zeilen, ...opzeilen].map((x) => JSON.stringify(x)).join("\n")}\n`);
    const ms = opzeilen.reduce((q, x) => q + x.ms, 0) / opzeilen.length;
    console.log(`Startwert ${seed}: ${ops.length} Operationen, ${zeilen.length} Armeen, ${Math.round(ms)} ms je Lauf`);
  }
}

function werte(dateien: string[]) {
  const alle = dateien.flatMap((d) => readFileSync(d, "utf8").trim().split("\n")).map((x) => JSON.parse(x) as Zeile | Opzeile);
  const l = alle.filter((x): x is Zeile => "armee" in x);
  const ops = alle.filter((x): x is Opzeile => "gewinn" in x);
  const n = spiel.planspiel.laeufe;
  // Aus wenigen Läufen folgt keine Gewissheit
  const p = (x: Zeile, j: number) => ((x.spiel[j] as number) * n + 0.5) / (n + 1);
  const brier = (f: (x: Zeile) => number, m = l) => m.reduce((s, x) => s + (f(x) - (x.echt[2] as number)) ** 2, 0) / m.length;
  const quote = l.reduce((s, x) => s + (x.echt[2] as number), 0) / l.length;
  const einsaetze = ops.reduce((s, x) => s + (x.einsaetze ?? 0), 0);
  console.log(
    `${ops.length} Operationen mit ${einsaetze} Einsätzen und ${ops.reduce((s, x) => s + (x.feuer ?? 0), 0)} Feuerbefehlen, ${l.length} Armeen, davon am Ziel nach 14 Tagen: ${(quote * 100).toFixed(1)} %`,
  );
  console.log(`Fehler (Brier, kleiner ist besser): immer die Quote ${brier(() => quote).toFixed(4)}`);
  console.log(
    `  Aussicht ${brier((x) => x.aussicht).toFixed(4)}, Planspiel ${brier((x) => p(x, 2)).toFixed(4)}, Mittel aus beiden ${brier((x) => (p(x, 2) + x.aussicht) / 2).toFixed(4)}`,
  );
  // Trennschärfe: Wie oft hat ein gelungener Angriff die bessere Vorhersage als ein gescheiterter?
  const auc = (f: (x: Zeile) => number) => {
    const ja = l.filter((x) => x.echt[2]).map(f);
    const nein = l.filter((x) => !x.echt[2]).map(f);
    let s = 0;
    for (const a of ja) for (const b of nein) s += a > b ? 1 : a === b ? 0.5 : 0;
    return s / (ja.length * nein.length);
  };
  console.log(`  Trennschärfe: Aussicht ${auc((x) => x.aussicht).toFixed(3)}, Planspiel ${auc((x) => p(x, 2)).toFixed(3)}`);
  // Ist der Unterschied mehr als Glück? Ganze Operationen ziehen, denn ihre Armeen hängen zusammen
  const je = new Map<string, Zeile[]>();
  for (const x of l) je.set(`${x.seed}/${x.op}`, [...(je.get(`${x.seed}/${x.op}`) ?? []), x]);
  const gruppen = [...je.values()];
  let besser = 0;
  let r = 1;
  for (let i = 0; i < 2000; i++) {
    const m: Zeile[] = [];
    for (let j = 0; j < gruppen.length; j++) {
      r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff;
      m.push(...(gruppen[Math.floor((r / 0x80000000) * gruppen.length)] as Zeile[]));
    }
    if (brier((x) => p(x, 2), m) < brier((x) => x.aussicht, m)) besser++;
  }
  console.log(`  Planspiel besser in ${(besser / 20).toFixed(1)} % der Stichproben`);
  for (const [u, name] of [
    [NEHMEN, "Nehmen"],
    [EINSCHLIESSEN, "Einschließen"],
    [UMGEHEN, "Umgehen"],
  ] as const) {
    const m = l.filter((x) => x.umgang === u);
    const im = (f: (x: Zeile) => number) => `${((m.reduce((s, x) => s + f(x), 0) / m.length) * 100).toFixed(1)} %`;
    if (m.length)
      console.log(
        `  ${name} (${m.length}): Planspiel ${im((x) => x.spiel[2] as number)}, Aussicht ${im((x) => x.aussicht)}, eingetreten ${im((x) => x.echt[2] as number)}, Brier ${brier((x) => p(x, 2), m).toFixed(4)} und ${brier((x) => x.aussicht, m).toFixed(4)}`,
      );
  }
  for (const [name, f] of [
    ["Planspiel", (x: Zeile) => p(x, 2)],
    ["Aussicht", (x: Zeile) => x.aussicht],
  ] as const) {
    console.log(`${name}: vorhergesagt → eingetreten`);
    for (let i = 0; i < 5; i++) {
      const m = l.filter((x) => Math.min(4, Math.floor(f(x) * 5)) === i);
      if (m.length)
        console.log(
          `  ${((m.reduce((s, x) => s + f(x), 0) / m.length) * 100).toFixed(0)} % → ${((m.reduce((s, x) => s + (x.echt[2] as number), 0) / m.length) * 100).toFixed(0)} % (${m.length})`,
        );
    }
  }
  const viertel = (q: number[], t: number) => [...q].sort((a, b) => a - b)[Math.floor(t * (q.length - 1) + 0.5)] as number;
  TAGE.forEach((t, j) => {
    const v = ops.map((x) => x.gewinn.reduce((s, g) => s + (g[j] as number), 0) / x.gewinn.length);
    const e = ops.map((x) => x.echtGewinn[j] as number);
    const m = (q: number[]) => q.reduce((s, x) => s + x, 0) / q.length;
    const [mv, me] = [m(v), m(e)];
    const kov = v.reduce((s, x, i) => s + (x - mv) * ((e[i] as number) - me), 0);
    const rr = kov / Math.sqrt(v.reduce((s, x) => s + (x - mv) ** 2, 0) * e.reduce((s, x) => s + (x - me) ** 2, 0));
    const drin = ops.filter((x) => {
      const g = x.gewinn.map((y) => y[j] as number);
      return (x.echtGewinn[j] as number) >= viertel(g, 0.1) && (x.echtGewinn[j] as number) <= viertel(g, 0.9);
    });
    console.log(
      `Gelände nach ${t} Tagen: vorhergesagt ${mv.toFixed(1)}, wirklich ${me.toFixed(1)} Zellen, Zusammenhang ${rr.toFixed(2)}, in der Spanne ${Math.round((100 * drin.length) / ops.length)} %`,
    );
  });
  const da = ops.filter((x) => x.zellen);
  console.log(
    `Schattierung: ${Math.round((100 * da.reduce((s, x) => s + x.treffer, 0)) / da.reduce((s, x) => s + x.zellen, 0))} % der Zellen, die meist fallen, fielen wirklich. Das sind ${Math.round((100 * da.reduce((s, x) => s + x.treffer, 0)) / ops.reduce((s, x) => s + (x.echtGewinn[2] as number), 0))} % aller wirklich gewonnenen.`,
  );
  const vm = ops.map((x) => x.verluste.reduce((s, y) => s + y, 0) / x.verluste.length);
  console.log(
    `Verluste: vorhergesagt ${Math.round(vm.reduce((s, x) => s + x, 0) / ops.length)}, wirklich ${Math.round(ops.reduce((s, x) => s + x.echtVerluste, 0) / ops.length)}, in der angezeigten Spanne ${Math.round((100 * ops.filter((x) => x.echtVerluste >= viertel(x.verluste, 0.1) / spiel.planspiel.verlustSpanne && x.echtVerluste <= viertel(x.verluste, 0.9) * spiel.planspiel.verlustSpanne).length) / ops.length)} %`,
  );
}
if (process.argv[2] === "werte") werte(process.argv.slice(3));
else rechne(Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1), process.argv[4] ?? "planspiel.jsonl", process.argv[5]);
