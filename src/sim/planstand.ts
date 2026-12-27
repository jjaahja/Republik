/** Ganze Angriffspläne auf einmal setzen: verschieben, rückgängig machen, eine Variante übernehmen. Dazu die Vorgabe je Ziel. */
import type { Planstand } from "../shared/aktionen.ts";
import { NEHMEN, UMGEHEN } from "../shared/umgang.ts";
import { r4, Spielfehler } from "./basis.ts";
import { pruefeZiel } from "./befehle.ts";
import { pruefeFeuerziel } from "./feuer.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { halteAn, streiche } from "./operation.ts";
import { treffpunkt } from "./zange.ts";
import { type Armee, FESSELN, LANDUNG, NACH_ARMEE } from "./zustand.ts";

/** Behält nur, was zu den Zielen passt. Hinter dem letzten Ziel gibt es nichts, wohin der Weg außen herum führen könnte. */
export function ordneUmgang(a: Pick<Armee, "ziel" | "etappen" | "linien">, u: Readonly<Record<string, number>>): Record<string, number> {
  const ziele = [a.ziel, ...a.etappen];
  while (ziele.length && u[ziele.at(-1) as number] === UMGEHEN) ziele.pop();
  const letztes = ziele.length - 1;
  return Object.fromEntries(
    ziele.flatMap((i, j) => {
      const x = u[i];
      return x && !a.linien[i] && !(x === UMGEHEN && j === letztes) ? [[i, x]] : [];
    }),
  );
}
export function pruefeUmgang(l: Lage, x: Armee, ziele: readonly number[], umgang: readonly (readonly [number, number])[]) {
  for (const [i, u] of umgang) {
    if (!ziele.includes(i)) throw new Spielfehler(`${l.r.netz.ortsname(i)} ist kein Ziel von ${x.name}.`);
    if (u === NEHMEN) continue;
    if (x.linien[i]) throw new Spielfehler("Eine Angriffslinie lässt sich nur nehmen, nicht einschließen oder umgehen.");
    if (x.zange) throw new Spielfehler("In einer Zange schließen beide Arme den Gegner schon ein.");
    if (u === UMGEHEN && ziele.at(-1) === i) throw new Spielfehler("Umgehen geht nur, wenn danach noch ein Ziel kommt.");
  }
}

/** Warten Armeen nach diesem Befehl aufeinander? */
function imKreis(l: Lage, start: ReadonlyMap<number, Planstand["start"]>, wer: number): boolean {
  const gesehen = new Set<number>();
  for (let i = wer; i && !gesehen.has(i); ) {
    gesehen.add(i);
    const s = start.get(i) ?? l.armeen.get(i)?.start;
    i = s?.[0] === NACH_ARMEE ? s[2] : 0;
    if (i === wer) return true;
  }
  return false;
}
/** Neue Fassung eines Plans, bereinigt um alles, was sich inzwischen erledigt hat */
interface Fassung {
  x: Armee;
  s: Planstand;
  ziele: number[];
  linien: Record<string, number[]>;
  umgang: Record<string, number>;
  rueckfall: number[];
}
function pruefe(l: Lage, ich: number, x: Armee, s: Planstand): Fassung {
  const { c, k, netz } = l.r;
  if (x.art === LANDUNG) throw new Spielfehler(`${x.name} plant eine Landung. Die lässt sich so nicht ändern.`);
  if (x.raeumt || x.entsetzt) throw new Spielfehler(`${x.name} hat gerade einen anderen Auftrag.`);
  if (s.ziele.length > c.grenzen.etappenJeArmee) throw new Spielfehler(`Mehr als ${c.grenzen.etappenJeArmee} Etappen sind nicht möglich.`);
  if (new Set(s.ziele).size < s.ziele.length) throw new Spielfehler("Jedes Ziel darf nur einmal vorkommen.");
  for (const [i, z] of s.linien) {
    if (!s.ziele.includes(i)) throw new Spielfehler("Zu dieser Angriffslinie fehlt das Ziel.");
    if (z.some((j) => j >= k.n)) throw new Spielfehler("Diesen Ort gibt es nicht.");
    if (z.length > c.grenzen.zellenJeLinie || new Set(z).size < z.length)
      throw new Spielfehler("Diese Linie ist zu lang. Zeichne sie in mehreren Teilen.");
  }
  const neu = new Map(s.linien);
  const ziele: number[] = [];
  const linien: Record<string, number[]> = {};
  const umgang = Object.fromEntries(s.umgang);
  const da = [x.ziel, ...x.etappen];
  const wem = (i: number) => l.darf(ich, i) === FEIND || (l.darf(ich, i) !== OFFEN && l.z.besitz[i] === x.gegner);
  let gefallen = -1;
  for (const i of s.ziele) {
    const linie = neu.get(i);
    if (linie) {
      const z = linie.filter((j) => wem(j) || l.darf(ich, j) === OFFEN);
      const offen = z.filter(wem);
      // Das Ziel einer Linie ist immer eine Zelle, die noch dem Gegner gehört
      const ziel = offen.includes(i) ? i : offen.reduce((p, q) => (p < 0 || netz.km(q, i) < netz.km(p, i) ? q : p), -1);
      if (ziel < 0) gefallen = i;
      else if (!ziele.includes(ziel)) {
        if (x.auftrag !== "front") pruefeZiel(l, ich, x, ziel);
        ziele.push(ziel);
        if (z.length > 1) linien[ziel] = z;
      }
      continue;
    }
    if (i < k.n && l.darf(ich, i) === OFFEN) {
      gefallen = i;
      continue;
    }
    if (!da.includes(i) || x.auftrag !== "front") pruefeZiel(l, ich, x, i);
    ziele.push(i);
  }
  if (!ziele.length && gefallen >= 0) pruefeZiel(l, ich, x, gefallen);
  pruefeUmgang(
    l,
    { ...x, linien, zange: ziele[0] === x.ziel ? x.zange : 0 },
    ziele,
    s.umgang.filter((u) => ziele.includes(u[0])),
  );
  if (s.feuerort >= 0 && s.feuerort !== x.feuerort) pruefeFeuerziel(l, ich, s.feuerort, true);
  if (s.start[0] === NACH_ARMEE) {
    if (s.start[1] < 1) throw new Spielfehler("Gib an, nach welcher Etappe es losgehen soll.");
    if (l.armeen.get(s.start[2])?.staat !== ich) throw new Spielfehler("Diese Armee gibt es nicht mehr.");
  }
  if (s.rueckfall.some((i) => i >= k.n)) throw new Spielfehler("Diesen Ort gibt es nicht.");
  if (s.rueckfall.length > c.grenzen.zellenJeLinie) throw new Spielfehler("Diese Linie ist zu lang. Zeichne sie in mehreren Teilen.");
  const rueckfall = [...new Set(s.rueckfall)].filter((i) => l.darf(ich, i) === OFFEN);
  if (s.rueckfall.length && !rueckfall.length)
    throw new Spielfehler("Die Rückfalllinie muss durch Gebiet führen, in dem eure Truppen stehen dürfen.");
  if (rueckfall.length && x.auftrag !== "front" && x.auftrag !== "linie")
    throw new Spielfehler(`Weise der Armee zuerst eine Front zu: ${x.name}.`);
  return { x, s, ziele, linien, umgang, rueckfall };
}
/** Prüft alle Pläne, bevor sich einer ändert */
export function setzeStaende(l: Lage, ich: number, staende: readonly Planstand[]): string {
  const alle = staende.map((s) => pruefe(l, ich, l.armeen.get(s.armee) as Armee, s));
  const start = new Map(staende.map((s) => [s.armee, s.start]));
  if (staende.some((s) => imKreis(l, start, s.armee))) throw new Spielfehler("Diese Armeen würden ewig aufeinander warten.");
  const zangen = alle.flatMap(({ x }) => (x.zange ? [[x, x.zange] as const] : []));
  for (const f of alle) uebernimm(l, f);
  // Eine Zange bleibt eine, solange beide Arme noch auf denselben Punkt zielen
  for (const [x, wer] of zangen) {
    const y = l.armeen.get(wer);
    if (y && x.ziel >= 0 && treffpunkt(x) === treffpunkt(y) && zangen.some((p) => p[0] === y)) x.zange = wer;
  }
  return alle.length === 1 ? `Der Plan für ${alle[0]?.x.name} steht.` : `Die Pläne für ${alle.length} Armeen stehen.`;
}
function uebernimm(l: Lage, { x, s, ziele, linien, umgang, rueckfall }: Fassung) {
  const { verschiebenKm } = l.r.c.operation;
  const [erstes = -1, ...etappen] = ziele;
  if (erstes < 0 && x.ziel >= 0) {
    halteAn(l, x);
    streiche(x);
  } else if (erstes >= 0 && erstes !== x.ziel) {
    // Wer sein erstes Ziel nur verschiebt, behält einen Teil der Vorbereitung. Viele kleine Schritte kosten so viel wie ein großer.
    const km = x.ziel < 0 ? Infinity : l.r.netz.km(x.ziel, erstes);
    const rest = r4(x.plan * Math.exp(-km / verschiebenKm));
    const { los, ab, feuerBis, pause, erreicht, anlauf, ruhtBis } = x;
    if (km > verschiebenKm) halteAn(l, x);
    streiche(x);
    x.plan = rest;
    if (km <= verschiebenKm) Object.assign(x, { los, ab, feuerBis, pause, erreicht, anlauf, ruhtBis });
  }
  if ((s.art === FESSELN) !== (x.art === FESSELN) && (x.los || x.ab >= 0)) {
    halteAn(l, x);
    Object.assign(x, { ab: -1, feuerBis: -1, pause: false });
  }
  Object.assign(x, { ziel: erstes, etappen, linien });
  x.umgang = ordneUmgang(x, umgang);
  const { art, haltung, feuer, feuerort, sammeln, abbruch, danach, luft, schlag } = s;
  Object.assign(x, { art, haltung, start: [...s.start], feuer, feuerort, sammeln, abbruch, danach, luft, schlag });
  if (!rueckfall.length && x.auftrag === "linie" && !x.abstand && x.rueckfall.length) x.auftrag = "front";
  Object.assign(x, { rueckfall, ausbau: s.ausbau && rueckfall.length > 0 });
  if (!rueckfall.length) x.nachhut = -1;
}
