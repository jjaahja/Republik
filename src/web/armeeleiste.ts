/** Leiste der Armeen am unteren Rand: was jede Karte zeigt und welche Befehle gerade gehen. Reine Funktionen ohne React. */
import type { Karte } from "../shared/karte.ts";
import { breite, laenge } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { farbeVonArmee } from "./frontlage.ts";
import { vormarschJeArmee } from "./frontstand.ts";
import { FEIND } from "./lage.ts";
import { hatPlan, landet } from "./plan.ts";

/** Was eine Armee gerade tut, kurz genug für ein Zeichen */
export type Tun = "angriff" | "pause" | "plan" | "front" | "bereit" | "reserve";
export interface Armeekarte {
  id: number;
  name: string;
  farbe: string;
  brigaden: number;
  /** Kampffähigkeit 0 bis 1 */
  orga: number;
  /** Vorbereitung 0 bis 1, -1 ohne Plan */
  plan: number;
  tun: Tun;
  /** Aussicht ihrer Gefechte im Mittel, -1 ohne Gefecht */
  stand: number;
  gefechte: number;
  /** Mittlere Verschiebung ihrer Front in Kilometern, vor ist positiv */
  km: number;
  /** Zuletzt gewonnene und verlorene Zellen */
  plus: number;
  minus: number;
  schwer: boolean;
}
export interface Kartengruppe {
  /** 0: Armeen ohne Gruppe */
  id: number;
  name: string;
  armeen: Armeekarte[];
  stand: number;
}
type Bild = { k: Karte; a: Ansicht; seiten: Uint8Array };

export const TUN: Record<Tun, string> = {
  angriff: "greift an",
  pause: "sammelt sich",
  plan: "bereitet einen Angriff vor",
  front: "hält die Front",
  bereit: "steht hinter der Front bereit",
  reserve: "in Reserve",
};

/** Laufende Gefechte je Armee: Zelle und Aussicht. An einem Gefecht können mehrere Armeen beteiligt sein. */
export function gefechteJeArmee(a: Pick<Ansicht, "gefechte" | "truppen">): Map<number, [zelle: number, stand: number, brigaden: number][]> {
  const m = new Map<number, [number, number, number][]>();
  const wer = new Map<number, Map<number, number>>();
  for (const t of Object.values(a.truppen)) {
    const armee = t[T.armee] as number;
    if (!armee || !t[T.kampf]) continue;
    for (const z of [t[T.ort] as number, t[T.naechste] as number]) {
      const g = a.gefechte[z];
      // Angreifer stehen vor der Zelle, Verteidiger darin
      if (!g || (g[G.angriff] === 1) !== (z === t[T.naechste] && z !== t[T.ort])) continue;
      const je = wer.get(z) ?? new Map<number, number>();
      je.set(armee, (je.get(armee) ?? 0) + 1);
      wer.set(z, je);
    }
  }
  for (const [z, je] of wer)
    for (const [armee, n] of je) m.set(armee, [...(m.get(armee) ?? []), [z, (a.gefechte[z] as number[])[G.stand] as number, n]]);
  return m;
}
const mittel = (l: readonly (readonly [number, number])[]) => {
  const n = l.reduce((s, [, g]) => s + g, 0);
  return n ? Math.round(l.reduce((s, [x, g]) => s + x * g, 0) / n) : -1;
};
function tunVon(x: Ansicht["armeen"][number]): Tun {
  if (x.pause) return "pause";
  if (x.los || x.ab >= 0) return "angriff";
  if (hatPlan(x) || landet(x)) return "plan";
  if (x.auftrag === "reserve") return "reserve";
  return x.auftrag === "staffel" || x.auftrag === "eingreif" ? "bereit" : "front";
}
/** Karten der Leiste: erst die Armeegruppen, dann Armeen ohne Gruppe. Armeen ohne Truppe fehlen. */
export function karten(s: Bild): Kartengruppe[] {
  const { a } = s;
  const summe = new Map<number, [zahl: number, orga: number]>();
  for (const t of Object.values(a.truppen)) {
    const n = t[T.armee] as number;
    const x = summe.get(n) ?? [0, 0];
    summe.set(n, [x[0] + 1, x[1] + (t[T.orga] as number) / 100]);
  }
  const kaempfe = gefechteJeArmee(a);
  const vor = vormarschJeArmee(s);
  const schwer = new Set(a.gruppen.map((g) => g.schwer));
  const zeile = (id: number): Armeekarte => {
    const x = a.armeen[id] as Ansicht["armeen"][number];
    const [zahl, orga] = summe.get(id) ?? [0, 0];
    const g = kaempfe.get(id) ?? [];
    const tun = tunVon(x);
    return {
      id,
      name: x.name,
      farbe: farbeVonArmee(a, id),
      brigaden: zahl,
      orga: zahl ? orga / zahl : 0,
      plan: tun === "plan" || (tun === "angriff" && !x.los) ? x.plan : -1,
      tun,
      stand: mittel(g.map(([, stand, n]) => [stand, n] as const)),
      gefechte: g.length,
      ...(vor.get(id) ?? { plus: 0, minus: 0, km: 0 }),
      schwer: schwer.has(id),
    };
  };
  const da = Object.keys(a.armeen)
    .map(Number)
    .filter((n) => summe.has(n))
    .sort((x, y) => x - y);
  return [...a.gruppen.map((g) => ({ id: g.id, name: g.name })), { id: 0, name: "" }].flatMap(({ id, name }) => {
    const armeen = da.filter((n) => (a.armeen[n]?.gruppe ?? 0) === id).map(zeile);
    if (!armeen.length) return [];
    return [{ id, name, armeen, stand: mittel(armeen.filter((x) => x.stand >= 0).map((x) => [x.stand, x.gefechte] as const)) }];
  });
}
/** Was die Zifferntasten wählen: jede Gruppe eine Taste, danach die Armeen ohne Gruppe einzeln */
export const tasten = (l: readonly Kartengruppe[]): number[][] =>
  l.flatMap((g) => (g.id ? [g.armeen.map((x) => x.id)] : g.armeen.map((x) => [x.id]))).slice(0, 9);
export const gleich = (x: readonly number[], y: readonly number[]) => x.length === y.length && x.every((n) => y.includes(n));

/** Mitte und Höhe, aus der man alle Brigaden dieser Armeen sieht */
export function ausschnitt(
  k: Karte,
  a: Pick<Ansicht, "truppen" | "armeen">,
  armeen: readonly number[],
): { zelle: number; hoehe: number } | null {
  const truppen = Object.values(a.truppen).filter((t) => armeen.includes(t[T.armee] as number) && t[T.lage] !== 2);
  // Wer noch anmarschiert, soll die Karte nicht von der Front wegziehen: Es zählt, wer schon in der Nähe seines Abschnitts ist
  const vorn = armeen.flatMap((n) => {
    const x = a.armeen[n];
    return x?.auftrag === "front" && x.anker >= 0 ? [[n, ortVon(k, x.anker), x.anker] as const] : [];
  });
  const da = truppen.filter((t) =>
    vorn.some(([n, p]) => {
      if (n !== t[T.armee]) return false;
      const q = ortVon(k, t[T.ort] as number);
      return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < NAH;
    }),
  );
  const orte = vorn.length ? [...vorn.map(([, , z]) => z), ...da.map((t) => t[T.ort] as number)] : truppen.map((t) => t[T.ort] as number);
  if (!orte.length) return null;
  const p = orte.map((i) => ortVon(k, i));
  const m = [0, 1, 2].map((c) => p.reduce((y, q) => y + (q[c] as number), 0) / p.length) as Ort;
  const weg = (q: Ort) => Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]);
  const nah = p.reduce((best, q, i) => (weg(q) < weg(p[best] as Ort) ? i : best), 0);
  // Ein paar versprengte Brigaden sollen den Ausschnitt nicht aufreißen
  const weit = p.map(weg).sort((x, y) => x - y)[Math.floor((p.length - 1) * 0.9)] as number;
  return { zelle: orte[nah] as number, hoehe: Math.min(1.4, Math.max(0.12, weit * 2.4)) };
}
/** 500 km, gemessen in Erdradien */
const NAH = 500 / 6371;
type Ort = [number, number, number];
const ortVon = (k: Karte, i: number): Ort => {
  const [b, l] = [(breite(k, i) * Math.PI) / 180, (laenge(k, i) * Math.PI) / 180];
  return [Math.cos(b) * Math.sin(l), Math.sin(b), Math.cos(b) * Math.cos(l)];
};

export type Befehlsart = "front" | "linie" | "keil" | "ziel" | "rueckfall" | "feuer" | "start" | "halt" | "gruppe" | "mehr";
export interface Befehl {
  art: Befehlsart;
  name: string;
  taste: string;
  /** Für wen er gilt */
  armeen: number[];
  /** Warum er gerade nicht geht */
  grund?: string;
}
/** Befehle für genau diese Armeen. Was nicht geht, steht mit dem Grund da. */
export function befehle({ a, seiten }: Pick<Bild, "a" | "seiten">, wahl: readonly number[], freieGruppen: boolean): Befehl[] {
  const l = wahl.flatMap((n) => (a.armeen[n] ? [[n, a.armeen[n]] as const] : []));
  if (!l.length) return [];
  const ids = l.map(([n]) => n);
  const vorn = l.filter(([, x]) => x.auftrag === "front").map(([n]) => n);
  const linie = l.filter(([, x]) => x.auftrag === "front" || x.auftrag === "linie").map(([n]) => n);
  const laeuft = l.filter(([, x]) => x.los || x.pause || x.ab >= 0).map(([n]) => n);
  const bereit = l.filter(([n, x]) => hatPlan(x) && !laeuft.includes(n)).map(([n]) => n);
  const rohre = ids.filter((n) => Object.values(a.truppen).some((t) => t[T.armee] === n && (t[T.geschuetze] as number) > 0));
  const front = "Dafür müssen sie an einer Front stehen. Gib ihnen zuerst eine Front.";
  const b = (art: Befehlsart, name: string, taste: string, armeen: number[], grund: string): Befehl => ({
    ...{ art, name, taste, armeen },
    ...(armeen.length ? {} : { grund }),
  });
  const r = [
    b("front", "Front", "F", ids, ""),
    b("ziel", "Ziel", "Z", vorn, front),
    b("linie", "Linie", "L", vorn, front),
    b(
      "keil",
      "Keil",
      "K",
      l.length === 1 ? vorn : [],
      l.length === 1 ? front : "Einen Stoßkeil führt immer nur eine Armee. Wähle eine einzelne.",
    ),
    b("rueckfall", "Rückfall", "R", linie, front),
    b(
      "feuer",
      "Feuer",
      "B",
      seiten.includes(FEIND) ? rohre : [],
      rohre.length ? "Feuer geht nur im Krieg." : "Diese Armeen haben keine Artillerie.",
    ),
    b(
      "start",
      "Start",
      "S",
      bereit,
      laeuft.length ? "Der Plan läuft schon." : "Dafür fehlt ein Plan. Setze ein Ziel oder zeichne eine Linie.",
    ),
    b("halt", "Halt", "H", laeuft, "Gerade greift keine dieser Armeen an."),
  ];
  const gruppe = l[0]?.[1].gruppe ?? 0;
  const ganze = gruppe > 0 && l.every(([, x]) => x.gruppe === gruppe);
  if (l.length > 1 && !ganze) r.push(b("gruppe", "Gruppe", "G", freieGruppen ? ids : [], "Mehr Armeegruppen gehen nicht."));
  r.push(b("mehr", "Mehr", "M", ids, ""));
  return r;
}
