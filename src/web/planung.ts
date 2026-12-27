/** Planungsansicht: Gruppen, Griffe zum Ziehen, Vorschau und Rücknahme von Planänderungen. Reine Funktionen ohne React. */
import { spiel } from "../../spiel.config.ts";
import { kette, naechste, reihe, stuecke } from "../shared/abschnitt.ts";
import type { Aktion, Planstand } from "../shared/aktionen.ts";
import { breite, KEIN_NACHBAR, laenge } from "../shared/karte.ts";
import { offen } from "../shared/operationen.ts";
import { NEHMEN, UMGEHEN } from "../shared/umgang.ts";
import type { Ansicht, ArmeeSicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import type { Planzeichen } from "./globus/planbild.ts";
import { ARMEEFARBEN, beimGegner, beiUns, grenzeZwischen, type Lagebild, nachbarnAn, stuetzpunkte } from "./frontlage.ts";
import { armVon, FEIND, FREUND, ICH, netzVon, wo, zieleVon } from "./lage.ts";
import { hatPlan, LANDUNG } from "./plan.ts";

/** Gruppe über null: Armeegruppe. Unter null: einzelne Armee ohne Gruppe, die Zahl ist ihre Nummer. */
export interface Plangruppe {
  id: number;
  name: string;
  armeen: number[];
}
/** Alles, was für sich planen kann. Armeen ohne Truppe fehlen. */
export function plangruppen(a: Pick<Ansicht, "armeen" | "gruppen" | "truppen">): Plangruppe[] {
  const mit = new Set(Object.values(a.truppen).map((t) => t[T.armee] as number));
  const da = Object.keys(a.armeen)
    .map(Number)
    .filter((n) => mit.has(n))
    .sort((x, y) => x - y);
  return [
    ...a.gruppen.flatMap((g) => {
      const armeen = da.filter((n) => a.armeen[n]?.gruppe === g.id);
      return armeen.length ? [{ id: g.id, name: g.name, armeen }] : [];
    }),
    ...da.filter((n) => !a.armeen[n]?.gruppe).map((n) => ({ id: -n, name: a.armeen[n]?.name ?? "", armeen: [n] })),
  ];
}
/** Gruppe, zu der diese Armeen gehören, sonst die erste mit Front */
export function gruppeFuer(a: Pick<Ansicht, "armeen" | "gruppen" | "truppen">, wahl: readonly number[]): number {
  const l = plangruppen(a);
  const da = l.find((g) => g.armeen.some((n) => wahl.includes(n)));
  return (da ?? l.find((g) => g.armeen.some((n) => a.armeen[n]?.auftrag === "front")) ?? l[0])?.id ?? 0;
}

// ---------- Fassungen eines Plans ----------

/** Der ganze Plan einer Armee, so wie ihn `plan.stand` wieder setzt. null, wenn sie landet oder an einem Kessel steht. */
export function standVon(a: Pick<Ansicht, "armeen" | "linien">, armee: number): Planstand | null {
  const x = a.armeen[armee];
  if (!x || x.art === LANDUNG || x.raeumt || x.entsetzt) return null;
  const { linien = {}, rueckfall = [] } = a.linien[armee] ?? {};
  const ziele = zieleVon(x);
  const { haltung, start, feuer, feuerort, sammeln, abbruch, danach, luft, schlag, ausbau } = x;
  return {
    armee,
    ziele,
    linien: ziele.flatMap((z) => (linien[z] ? [[z, [...linien[z]]] as [number, number[]]] : [])),
    umgang: ziele.flatMap((z) => (x.umgang[z] ? [[z, x.umgang[z]] as [number, number]] : [])),
    art: x.art,
    ...{ haltung, start: [...start], feuer, feuerort, sammeln, abbruch, danach, luft, schlag, rueckfall: [...rueckfall], ausbau },
  };
}
export const staendeVon = (a: Pick<Ansicht, "armeen" | "linien">, armeen: readonly number[]): Planstand[] =>
  armeen.flatMap((n) => standVon(a, n) ?? []);
/** Die Ansicht, als gälten diese Pläne schon. Nur für die Vorschau, der Server weiß davon nichts. */
export function mitStaenden<A extends Pick<Ansicht, "armeen" | "linien">>(a: A, staende: readonly Planstand[]): A {
  if (!staende.length) return a;
  const armeen = { ...a.armeen };
  const linien = { ...a.linien };
  for (const p of staende) {
    const x = armeen[p.armee];
    if (!x) continue;
    const { ziele, linien: l, umgang, armee, rueckfall, ...rest } = p;
    const [ziel = -1, ...etappen] = ziele;
    armeen[armee] = { ...x, ...rest, ziel, etappen, umgang: Object.fromEntries(umgang) } as ArmeeSicht;
    linien[armee] = { linien: Object.fromEntries(l), rueckfall };
  }
  return { ...a, armeen, linien };
}
/** Der Server nimmt höchstens 32 KB auf einmal. Lange Linien vieler Armeen gehen darum in mehreren Teilen. */
export function planbefehle(staende: readonly Planstand[]): Aktion[] {
  const teile: Planstand[][] = [];
  let platz = 0;
  for (const p of staende) {
    const n = JSON.stringify(p).length + 1;
    if (!teile.length || platz + n > 28_000) {
      teile.push([]);
      platz = 0;
    }
    teile.at(-1)?.push(p);
    platz += n;
  }
  return teile.map((l) => ({ typ: "plan.stand", staende: l }));
}

// ---------- Griffe ----------

/** Zelle zu einem Ort auf der Kugel */
export type Zellensuche = (b: number, l: number) => number | null;
interface Linienteil {
  /** Zellen der Länge nach, dazu die Armee, der jede gehört */
  zellen: number[];
  wer: number[];
  /** Ziel, unter dem jede Armee ihren Streifen führt */
  ziele: Record<number, number>;
  /** Stelle im Plan, ab 0 */
  nr: number;
  rueckfall: boolean;
}
export type Griff =
  | { art: "ziel"; schluessel: string; zelle: number; armeen: number[] }
  | { art: "treff"; schluessel: string; zelle: number; armeen: [number, number] }
  | { art: "grenze"; schluessel: string; zelle: number; armeen: [number, number] }
  | { art: "linie"; schluessel: string; zelle: number; teil: "anfang" | "mitte" | "ende"; linie: Linienteil };

const km = (s: Lagebild) => (x: number, y: number) => netzVon(s.k).km(x, y);
/** Gezeichnete Linien dieser Armeen. Nebeneinander liegende Streifen derselben Etappe bilden zusammen eine Linie. */
function linienteile(s: Lagebild, armeen: readonly number[]): Linienteil[] {
  const je = new Map<string, Map<number, [armee: number, ziel: number]>>();
  const nimm = (name: string, zellen: readonly number[], armee: number, ziel: number) => {
    const m = je.get(name) ?? new Map<number, [number, number]>();
    for (const z of zellen) if (!m.has(z)) m.set(z, [armee, ziel]);
    je.set(name, m);
  };
  for (const n of armeen) {
    const x = s.a.armeen[n];
    const l = s.a.linien[n];
    if (!x || !l) continue;
    zieleVon(x).forEach((z, i) => {
      if (l.linien[z]) nimm(String(i), l.linien[z], n, z);
    });
    if (l.rueckfall.length) nimm("r", l.rueckfall, n, -1);
  }
  return [...je].flatMap(([name, m]) =>
    stuecke(s.k.nachbarn, [...m.keys()]).map((stueck) => {
      const zellen = reihe(s.k.nachbarn, stueck, km(s));
      const wer = zellen.map((z) => (m.get(z) as [number, number])[0]);
      return {
        ...{ zellen, wer, rueckfall: name === "r", nr: name === "r" ? -1 : Number(name) },
        ziele: Object.fromEntries(zellen.map((z) => m.get(z) as [number, number])),
      };
    }),
  );
}
/** Alles, was sich an den Plänen dieser Armeen anfassen lässt */
export function griffeVon(s: Lagebild, armeen: readonly number[]): Griff[] {
  const { a } = s;
  const l: Griff[] = [];
  const ziele = new Map<number, number[]>();
  const treff = new Map<number, [number, number]>();
  for (const n of armeen) {
    const x = a.armeen[n];
    if (!x || !standVon(a, n)) continue;
    const arm = armVon(a, n);
    const alle = zieleVon(x);
    for (const z of alle) {
      if (a.linien[n]?.linien[z]) continue;
      if (arm && z === alle.at(-1)) treff.set(z, [Math.min(n, arm.id), Math.max(n, arm.id)]);
      else ziele.set(z, [...(ziele.get(z) ?? []), n]);
    }
  }
  for (const t of linienteile(
    s,
    armeen.filter((n) => standVon(a, n)),
  )) {
    const n = t.zellen.length;
    const name = `${t.rueckfall ? "r" : "l"}${t.wer[0]}/${Object.values(t.ziele).join()}`;
    const teile = n > 2 ? (["anfang", "mitte", "ende"] as const) : (["mitte"] as const);
    for (const teil of teile) {
      const i = teil === "anfang" ? 0 : teil === "ende" ? n - 1 : Math.floor(n / 2);
      l.push({ art: "linie", schluessel: `${name}/${teil}`, zelle: t.zellen[i] as number, teil, linie: t });
    }
  }
  for (const [zelle, wer] of ziele) l.push({ art: "ziel", schluessel: `z${zelle}`, zelle, armeen: wer });
  for (const [zelle, wer] of treff) l.push({ art: "treff", schluessel: `t${zelle}`, zelle, armeen: wer });
  const paare = new Set<string>();
  for (const n of armeen)
    for (const m of nachbarnAn(s, n)) {
      const [x, y] = [Math.min(n, m), Math.max(n, m)];
      if (paare.has(`${x}/${y}`)) continue;
      paare.add(`${x}/${y}`);
      const zelle = grenzeZwischen(s, x, y);
      if (zelle >= 0) l.push({ art: "grenze", schluessel: `g${x}/${y}`, zelle, armeen: [x, y] });
    }
  return l;
}
/** Was ein Zug bewirkt: der Befehl dazu und die Pläne, wie sie danach aussähen */
export interface Zug {
  griff: Griff;
  zelle: number;
  befehle: Aktion[];
  staende: Planstand[];
  /** Warum es dort nicht geht */
  grund: string;
}
/** Andere Griffe derselben Linie */
export const nebenan = (g: Griff, zu: Griff): boolean => {
  const linie = (x: Griff) => x.schluessel.slice(0, x.schluessel.lastIndexOf("/"));
  return g.art === "linie" && zu.art === "linie" && g.schluessel !== zu.schluessel && linie(g) === linie(zu);
};
/** Zelle, unter der ein gewähltes Ziel nach dem Zug zu finden ist. undefined: Es war nicht betroffen. */
export function nachher({ griff, zelle, staende }: Zug, ziel: number): number | undefined {
  if (griff.art === "grenze") return undefined;
  if (griff.art !== "linie") return griff.zelle === ziel ? zelle : undefined;
  const wer = Object.entries(griff.linie.ziele).find(([, z]) => z === ziel)?.[0];
  return staende.find((x) => x.armee === Number(wer))?.ziele[griff.linie.nr];
}
const wem = (s: Lagebild, i: number) => s.a.besitz[i] ?? (s.k.kontrolle[i] as number);
/** Warum diese Zelle für diese Armeen kein Ziel sein kann, leer wenn doch */
export function zielgrund(s: Lagebild, zelle: number, armeen: readonly number[]): string {
  if (beimGegner(s, [zelle], armeen).length) return "";
  const x = s.seiten[wem(s, zelle)];
  return x === ICH || x === FREUND
    ? "Das ist schon in eigener oder verbündeter Hand."
    : `Mit ${s.k.staaten[wem(s, zelle)]?.name} herrscht kein Krieg.`;
}
const ersetze = <X>(l: readonly X[], alt: X, neu: X): X[] => l.map((x) => (x === alt ? neu : x));

/** Den Griff auf eine andere Zelle ziehen */
export function ziehe(s: Lagebild, griff: Griff, zelle: number, suche: Zellensuche): Zug {
  const zug = (staende: Planstand[], grund = "", befehle = planbefehle(staende)): Zug => ({
    ...{ griff, zelle, grund, staende: grund ? [] : staende, befehle: grund ? [] : befehle },
  });
  if (griff.art === "grenze") return zug([], "", [{ typ: "front.grenze", armeen: griff.armeen, zelle }]);
  if (griff.art === "linie") return zieheLinie(s, griff, zelle, suche, zug);
  const grund = zielgrund(s, zelle, griff.armeen);
  if (grund) return zug([], grund);
  const alt = staendeVon(s.a, griff.armeen);
  if (alt.some((p) => p.ziele.includes(zelle))) return zug([], zelle === griff.zelle ? "" : "Das steht schon im Plan.", []);
  const neu = alt.map((p) => ({
    ...p,
    ziele: ersetze(p.ziele, griff.zelle, zelle),
    umgang: p.umgang.map(([z, u]) => [z === griff.zelle ? zelle : z, u] as [number, number]),
  }));
  return zug(neu);
}
/**
 * Verformt eine Linie, ohne ihre Form zu verlieren: In der Mitte gefasst wandert sie im Ganzen, an einem Ende gefasst
 * bleibt das andere stehen und dazwischen folgt sie anteilig.
 */
function zieheLinie(
  s: Lagebild,
  g: Extract<Griff, { art: "linie" }>,
  zelle: number,
  suche: Zellensuche,
  zug: (staende: Planstand[], grund?: string) => Zug,
): Zug {
  const { k, a } = s;
  const { zellen, wer, ziele, rueckfall } = g.linie;
  const [db, dl] = [breite(k, zelle) - breite(k, g.zelle), rundum(laenge(k, zelle) - laenge(k, g.zelle))];
  const cos = (i: number) => Math.max(0.05, Math.cos((breite(k, i) * Math.PI) / 180));
  const n = Math.max(1, zellen.length - 1);
  const neu = zellen.map((z, i) => {
    const w = g.teil === "mitte" ? 1 : g.teil === "anfang" ? 1 - i / n : i / n;
    return suche(breite(k, z) + db * w, rundum(laenge(k, z) + (dl * w * cos(g.zelle)) / cos(z))) ?? z;
  });
  // Zwischen den verschobenen Punkten schließt die Kette Lücken. Jede Zelle gehört der Armee des letzten Punkts davor.
  const weg = kette(k.nachbarn, neu, km(s));
  if (weg.length > spiel.grenzen.zellenJeLinie) return zug([], "Diese Linie ist zu lang.");
  const je = new Map<number, number[]>();
  let dran = wer[0] as number;
  for (const z of weg) {
    const i = neu.indexOf(z);
    if (i >= 0) dran = wer[i] as number;
    je.set(dran, [...(je.get(dran) ?? []), z]);
  }
  const armeen = Object.keys(ziele).map(Number);
  const staende: Planstand[] = [];
  for (const id of armeen) {
    const p = standVon(a, id);
    const da = je.get(id) ?? [];
    const gilt = rueckfall ? beiUns(s, da) : beimGegner(s, da, [id]);
    if (!p || !gilt.length)
      return zug(
        [],
        rueckfall ? "Die Linie muss durch eigenes oder verbündetes Gebiet führen." : "Die Linie muss durch Gebiet des Gegners führen.",
      );
    if (rueckfall) {
      staende.push({ ...p, rueckfall: gilt });
      continue;
    }
    const alt = ziele[id] as number;
    const andere = p.ziele.filter((z) => z !== alt);
    const wunsch = neu[zellen.indexOf(alt)] ?? (gilt[Math.floor(gilt.length / 2)] as number);
    const ziel = naechste(
      gilt.filter((z) => !andere.includes(z)),
      wunsch,
      km(s),
    );
    if (ziel < 0) return zug([], "Dort liegen schon andere Ziele dieser Armee.");
    staende.push({
      ...p,
      ziele: ersetze(p.ziele, alt, ziel),
      linien: p.linien.map(([z, l]) => (z === alt ? [ziel, gilt] : [z, l]) as [number, number[]]),
    });
  }
  return zug(staende);
}
const rundum = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

// ---------- Rückgängig ----------

export type Umkehr = Aktion[] | "sperre" | null;
/**
 * Befehle, die eine Planänderung zurücknehmen, gerechnet aus der Ansicht davor.
 * null: gehört nicht zum Plan. "sperre": lässt sich nicht zurücknehmen, dann endet auch die Liste davor.
 */
export function umkehr(s: Lagebild & { a: Ansicht }, x: Aktion): Umkehr {
  const { a } = s;
  switch (x.typ) {
    case "plan.setzen":
    case "plan.linie":
    case "plan.rueckfall":
    case "plan.stand":
    case "plan.zange": {
      const ids = x.typ === "plan.stand" ? x.staende.map((p) => p.armee) : x.armeen;
      const vorher = staendeVon(a, ids);
      if (vorher.length < ids.length || (x.typ === "plan.setzen" && x.art === LANDUNG)) return "sperre";
      // Erst die Zange, dann ihre Etappen: Sie bleibt bestehen, solange beide auf denselben Punkt zielen
      const zangen = new Map<string, Aktion>();
      for (const n of ids) {
        const arm = armVon(a, n);
        const treff = zieleVon(a.armeen[n] as ArmeeSicht).at(-1);
        if (!arm || treff === undefined) continue;
        const armeen: [number, number] = [Math.min(n, arm.id), Math.max(n, arm.id)];
        zangen.set(armeen.join(), { typ: "plan.zange", armeen, treff });
      }
      const dazu = [...zangen.values()].flatMap((z) => (z.typ === "plan.zange" ? z.armeen : [])).filter((n) => !ids.includes(n));
      // Eine neue Zange löst die gezogene Front auf, eine neue Breite auch
      const alle = [...ids, ...dazu];
      const front =
        x.typ === "plan.zange" || zangen.size || (x.typ === "plan.setzen" && x.abschnitt !== undefined)
          ? frontenZurueck(s, alle, alle)
          : [];
      return front === "sperre" ? front : [...zangen.values(), ...front, ...planbefehle(staendeVon(a, alle))];
    }
    case "front.grenze": {
      const zelle = letzteVonLinks(s, x.armeen);
      return zelle < 0 ? "sperre" : [{ typ: "front.grenze", armeen: x.armeen, zelle }];
    }
    case "front.setzen": {
      // Wer dort schon stand, hat vielleicht geteilt: Alle Fronten, die er berührt, kommen zurück
      const dabei = new Set(x.armeen);
      if (x.dazu)
        for (const f of Object.values(a.fronten))
          if (f.gegner === x.gegner || x.gegner < 0 || f.gegner < 0) for (const n of f.armeen) dabei.add(n);
      const l = frontenZurueck(s, [...dabei], x.armeen);
      const plaene = staendeVon(a, x.armeen).filter((p) => p.ziele.length);
      return l === "sperre" ? l : [...l, ...(plaene.length ? planbefehle(plaene) : [])];
    }
    case "operation.neu":
      // Ihre Nummer vergibt erst der Server, siehe mitNummer
      return [{ typ: "operation.ende", operation: 0 }];
    case "operation.beginn": {
      const p = a.operationen[x.operation]?.phasen[x.phase];
      return p ? [{ ...x, beginn: [...p.beginn] }] : "sperre";
    }
    case "operation.zuteilen": {
      const o = a.operationen[x.operation];
      if (!o || o.phasen.some((p) => p.ab >= 0)) return "sperre";
      const vorher = o.phasen.map((p) => [...p.armeen]);
      const war = (n: number) => vorher.findIndex((p) => p.includes(n));
      // Spielt mit, was der Server tut: Leere Phasen verschwinden, eine neue kommt ans Ende
      let jetzt = vorher;
      const l: Aktion[] = [];
      const stelle = (armeen: number[], phase: number) => {
        jetzt = jetzt.map((p) => p.filter((n) => !armeen.includes(n)));
        if (phase === jetzt.length) jetzt.push([]);
        jetzt[phase]?.push(...armeen);
        jetzt = jetzt.filter((p) => p.length);
      };
      stelle(x.armeen, x.phase);
      const zurueck = (armeen: number[], phase: number) => {
        l.push({ typ: "operation.zuteilen", operation: x.operation, armeen, phase });
        stelle(armeen, phase);
      };
      if (!jetzt.length) return "sperre";
      const frei = x.armeen.filter((n) => war(n) < 0);
      if (vorher.every((p) => p.some((n) => !x.armeen.includes(n)))) {
        vorher.forEach((p, nr) => {
          const da = p.filter((n) => x.armeen.includes(n));
          if (da.length) zurueck(da, nr);
        });
        if (frei.length) zurueck(frei, -1);
        return l;
      }
      // Eine Phase ist verschwunden: Alle der Reihe nach neu ans Ende stellen
      if (frei.length) zurueck(frei, -1);
      for (const p of vorher) {
        if (jetzt.length === spiel.grenzen.phasenJeOperation) return "sperre";
        zurueck(p, jetzt.length);
      }
      o.phasen.forEach((p, phase) => {
        if (phase) l.push({ typ: "operation.beginn", operation: x.operation, phase, beginn: [...p.beginn] });
      });
      return l;
    }
    default:
      return null;
  }
}
/** Setzt die Nummer der jüngsten Operation ein, wo sie beim Rechnen noch nicht feststand */
export const juengste = (a: Pick<Ansicht, "operationen">) => Math.max(0, ...Object.keys(a.operationen).map(Number));
export const mitNummer = (a: Pick<Ansicht, "operationen">, l: readonly Aktion[]): Aktion[] =>
  l.map((x) => ("operation" in x && !x.operation ? { ...x, operation: juengste(a) } : x));
/** Bringt diese Armeen dorthin zurück, wo sie stehen. Wer schon vorher woanders war als an einer Front, zählt nur in `muss`. */
function frontenZurueck(s: Lagebild, wer: readonly number[], muss: readonly number[]): Aktion[] | "sperre" {
  const { a } = s;
  const l: Aktion[] = [];
  const fronten = new Set<number>();
  for (const n of wer) {
    const y = a.armeen[n];
    if (!y) continue;
    if (y.auftrag === "front" && a.fronten[y.front]) fronten.add(y.front);
    else if (!muss.includes(n)) continue;
    else if (y.art === LANDUNG || (y.auftrag !== "reserve" && y.auftrag !== "front")) return "sperre";
    else {
      const { auftrag, anker, gegner, abschnitt } = y;
      l.push({ typ: "armee.auftrag", armee: n, auftrag, anker, gegner, abstand: 0 });
      if (auftrag === "front") l.push({ typ: "plan.setzen", armeen: [n], abschnitt });
    }
  }
  for (const nr of fronten) {
    const f = a.fronten[nr] as Ansicht["fronten"][string];
    const zellen = f.zellen.filter((_, i) => f.wer[i]);
    const armeen = f.armeen.filter((n) => a.armeen[n]);
    if (zellen.length < armeen.length || !armeen.length) return "sperre";
    const r = reihe(s.k.nachbarn, zellen, km(s));
    l.push({ typ: "front.setzen", armeen, punkte: stuetzpunkte(r), gegner: f.gegner, dazu: false });
    for (const [p, q] of paareAn(s, armeen)) {
      const zelle = letzteVonLinks(s, [p, q]);
      if (zelle >= 0) l.push({ typ: "front.grenze", armeen: [p, q], zelle });
    }
  }
  return l;
}
const paareAn = (s: Lagebild, armeen: readonly number[]): [number, number][] =>
  armeen.flatMap((x) =>
    nachbarnAn(s, x)
      .filter((y) => y > x)
      .map((y): [number, number] => [x, y]),
  );
/** Die letzte Zelle der vorderen Armee, so wie der Server die Grenze zählt */
function letzteVonLinks(s: Lagebild, [x, y]: readonly [number, number]): number {
  const f = s.a.fronten[s.a.armeen[x]?.front ?? 0];
  if (!f) return -1;
  const wer = new Map(f.zellen.map((z, i) => [z, f.wer[i] as number]));
  const r = reihe(
    s.k.nachbarn,
    f.zellen.filter((z) => wer.get(z) === x || wer.get(z) === y),
    km(s),
  );
  const mitte = (id: number) => {
    const l = r.flatMap((z, i) => (wer.get(z) === id ? [i] : []));
    return l.reduce((p, q) => p + q, 0) / Math.max(1, l.length);
  };
  const links = mitte(x) <= mitte(y) ? x : y;
  return r.findLast((z) => wer.get(z) === links) ?? -1;
}

// ---------- Warnungen und Phasen ----------

/** Umgangene Orte, auf die keine eigene Armee zugeht: Von dort kann der Gegner in den Rücken fallen */
export function offeneOrte(s: Lagebild, armeen: readonly number[]): number[] {
  const alle = Object.entries(s.a.armeen);
  const orte = new Set(
    armeen.flatMap((n) =>
      Object.entries(s.a.armeen[n]?.umgang ?? {}).flatMap(([z, u]) =>
        u === UMGEHEN && s.seiten[wem(s, Number(z))] === FEIND ? [Number(z)] : [],
      ),
    ),
  );
  return [...orte].filter((z) => !alle.some(([, x]) => hatPlan(x) && zieleVon(x).includes(z) && x.umgang[z] !== UMGEHEN));
}
/** Operation, die in der Planungsansicht gilt: die der Gruppe, sonst die jüngste eigene, die noch läuft oder geplant ist */
export function operationFuer(a: Pick<Ansicht, "operationen">, ich: number, armeen: readonly number[]): number {
  const l = Object.entries(a.operationen).filter(([, o]) => offen(o));
  const da = l.find(([, o]) => o.phasen.some((p) => p.armeen.some((n) => armeen.includes(n))));
  return Number((da ?? l.filter(([, o]) => o.staat === ich).at(-1))?.[0] ?? 0);
}
/** Name für eine Liste von Zielen: „Slowjansk, dann Isjum“ */
export const zielname = (s: Lagebild, x: Pick<ArmeeSicht, "ziel" | "etappen">) =>
  zieleVon(x)
    .map((z) => wo(s.k, z))
    .join(", dann ");
/** Zellen rund um einen Ort, für den Ring um ein Ziel, das eingeschlossen werden soll */
export const rundUm = (s: Lagebild, z: number) => [...s.k.nachbarn.subarray(z * 6, z * 6 + 6)].filter((m) => m !== KEIN_NACHBAR);

// ---------- Angaben für die Ansicht ----------

/** Farbe je Armee: Alle Armeen einer Gruppe teilen sich eine, ausgeblendete haben keine */
export function planfarben(l: readonly Plangruppe[], aus: readonly number[]): ReadonlyMap<number, string> {
  return new Map(
    l.flatMap((g, i) => g.armeen.map((n) => [n, aus.includes(g.id) ? "" : (ARMEEFARBEN[i % ARMEEFARBEN.length] as string)] as const)),
  );
}
/** Ein Ziel im Plan einer oder mehrerer Armeen */
export interface Planziel {
  /** Stelle in der Reihenfolge, ab 0 */
  nr: number;
  zelle: number;
  armeen: number[];
  /** Gezeichnete Linie. Jede Armee führt ihren Streifen unter einer eigenen Zelle. */
  linie: boolean;
  zellen: Record<number, number>;
  /** Vorgabe, -1: Die Armeen haben verschiedene */
  umgang: number;
}
export function zielliste(s: Lagebild, armeen: readonly number[]): Planziel[] {
  const l = new Map<string, Planziel>();
  for (const n of armeen) {
    const x = s.a.armeen[n];
    if (!x || !standVon(s.a, n)) continue;
    zieleVon(x).forEach((zelle, nr) => {
      const linie = !!s.a.linien[n]?.linien[zelle];
      const name = linie ? `l${nr}` : String(zelle);
      const umgang = x.umgang[zelle] ?? NEHMEN;
      const da = l.get(name);
      if (!da) l.set(name, { nr, zelle, armeen: [n], linie, zellen: { [n]: zelle }, umgang });
      else {
        da.armeen.push(n);
        da.zellen[n] = zelle;
        if (da.umgang !== umgang) da.umgang = -1;
      }
    });
  }
  return [...l.values()].sort((x, y) => x.nr - y.nr);
}
/** Vorgabe für ein Ziel ändern */
export const mitUmgang = (s: Lagebild, z: Planziel, umgang: number): Aktion[] =>
  planbefehle(
    staendeVon(s.a, z.armeen).map((p) => {
      const rest = p.umgang.filter(([i]) => i !== z.zellen[p.armee]);
      return { ...p, umgang: umgang === NEHMEN ? rest : [...rest, [z.zellen[p.armee] as number, umgang]] };
    }),
  );
/** Der Plan ohne dieses Ziel, oder mit ihm eine Stelle früher */
export function ohneZiel(s: Lagebild, z: Planziel): Aktion[] {
  return planbefehle(
    staendeVon(s.a, z.armeen).map((p) => {
      const weg = z.zellen[p.armee];
      const ziele = p.ziele.filter((i) => i !== weg);
      return {
        ...p,
        ziele,
        linien: p.linien.filter(([i]) => i !== weg),
        // Am letzten Ziel gibt es nichts mehr, wohin der Weg außen herum führen könnte
        umgang: p.umgang.filter(([i, u]) => i !== weg && (u !== UMGEHEN || i !== ziele.at(-1))),
      };
    }),
  );
}
export function frueher(s: Lagebild, z: Planziel): Aktion[] {
  return planbefehle(
    staendeVon(s.a, z.armeen).flatMap((p) => {
      const i = p.ziele.indexOf(z.zellen[p.armee] as number);
      if (i < 1) return [];
      const ziele = [...p.ziele];
      [ziele[i - 1], ziele[i]] = [ziele[i] as number, ziele[i - 1] as number];
      return [{ ...p, ziele, umgang: p.umgang.filter(([j, u]) => u !== UMGEHEN || j !== ziele.at(-1)) }];
    }),
  );
}
/** Schilder für Orte, die eine Armee einschließen oder umgehen soll */
export function umgangszeichen(s: Lagebild, farbe: (armee: number) => string): Planzeichen[] {
  const da = new Set<string>();
  return Object.entries(s.a.armeen).flatMap(([n, x]) =>
    Object.entries(x.umgang).flatMap(([z, u]) => {
      const f = farbe(Number(n));
      if (!u || !f || da.has(`${z}/${u}`) || !zieleVon(x).includes(Number(z))) return [];
      da.add(`${z}/${u}`);
      const ort = [breite(s.k, Number(z)), laenge(s.k, Number(z))] as const;
      return [{ ort, ziel: false, neben: true, farbe: f, text: u === UMGEHEN ? "umgehen" : "einschließen", gewaehlt: false }];
    }),
  );
}
/**
 * Diese Armeen in Phase `nr` stellen (ab 0, -1: in keine). Gibt es noch keine Operation, entsteht sie hier: Kommt die Gruppe
 * in die zweite Phase, bilden alle anderen mit einem Plan die erste.
 */
export function inPhase(s: Lagebild & { a: Ansicht }, ich: number, armeen: readonly number[], nr: number): Aktion | string {
  const { a } = s;
  const operation = operationFuer(a, ich, armeen);
  if (operation) return { typ: "operation.zuteilen", operation, armeen: [...armeen], phase: nr };
  if (nr < 0) return "Diese Armeen stehen in keiner Phase.";
  const name = `Operation ${Object.keys(a.operationen).length + 1}`;
  if (!nr) return { typ: "operation.neu", name, phasen: [[...armeen]] };
  const mit = Object.entries(a.armeen).filter(([n, x]) => hatPlan(x) && !armeen.includes(Number(n)));
  // Wer schon angreift, gehört nicht zu einem neuen Plan, solange andere bereitstehen
  const wartet = mit.filter(([, x]) => !x.los && !x.pause && x.ab < 0);
  const andere = (wartet.length ? wartet : mit).map(([n]) => Number(n));
  if (!andere.length) return "Gib zuerst einer anderen Gruppe einen Plan. Sie bildet dann die erste Phase.";
  return { typ: "operation.neu", name, phasen: [andere, [...armeen]] };
}
