/** Wie es an der Front steht: laufende Gefechte der Reihe nach, Kilometer vor und zurück, der Weg zum nächsten Ziel, die Front von gestern. Ohne React. */
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { gefechteJeArmee } from "./armeeleiste.ts";
import { etappenVon } from "./frontlage.ts";
import { amFeind, besitzVon, FEIND, FREUND, ICH, kmZwischen, verlusteJeArmee } from "./lage.ts";

type Bild = { k: Karte; a: Ansicht; seiten: Uint8Array };

export interface Frontgefecht {
  zelle: number;
  angriff: boolean;
  /** Aussicht für uns, 0 bis 100 */
  stand: number;
  trend: number;
  /** Stunden seit Beginn */
  dauer: number;
  wir: number;
  sie: number;
  /** Eigene Armeen darin, zuerst die mit den meisten Brigaden im Kampf */
  armeen: number[];
  /** Kämpfen dort gerade eigene Brigaden? Ein Gefecht überdauert auch Stunden, in denen der Angreifer nur sammelt. */
  kaempft: boolean;
}
/** Alle laufenden Gefechte, die schlechtesten zuerst. armeen: nur mit Beteiligung dieser Armeen */
export function frontgefechte(
  a: Pick<Ansicht, "gefechte" | "truppen" | "zeit" | "verlaeufe" | "armeen">,
  armeen?: ReadonlySet<number>,
): Frontgefecht[] {
  const wer = new Map<number, [armee: number, brigaden: number][]>();
  for (const [armee, l] of gefechteJeArmee(a)) for (const [z, , n] of l) wer.set(z, [...(wer.get(z) ?? []), [armee, n]]);
  const dabei = new Map(Object.values(a.verlaeufe).flatMap((v) => (v.bis < 0 ? [[v.zelle, v.armeen] as const] : [])));
  const orte = new Set(Object.values(a.truppen).flatMap((t) => (t[T.kampf] ? [t[T.ort] as number, t[T.naechste] as number] : [])));
  return Object.entries(a.gefechte)
    .map(([z, g]) => {
      const zelle = Number(z);
      const f = (n: number) => g[n] as number;
      const vorn = (wer.get(zelle) ?? []).sort((x, y) => y[1] - x[1] || x[0] - y[0]).map(([n]) => n);
      return {
        ...{ zelle, angriff: f(G.angriff) === 1, stand: f(G.stand), trend: f(G.trend), dauer: a.zeit.stunde - f(G.seit) },
        ...{ wir: f(G.wir), sie: f(G.sie) },
        armeen: [...vorn, ...(dabei.get(zelle) ?? []).filter((n) => !vorn.includes(n) && a.armeen[n])],
        kaempft: vorn.length > 0 || orte.has(zelle),
      };
    })
    .filter((x) => !armeen || x.armeen.some((n) => armeen.has(n)))
    .sort((x, y) => x.stand - y.stand || x.trend - y.trend || y.wir + y.sie - x.wir - x.sie || x.zelle - y.zelle);
}
/** Das nächste Gefecht in der Reihe, hinter dem letzten wieder das erste */
export function naechstes(l: readonly Pick<Frontgefecht, "zelle">[], jetzt: number): number {
  return l[(l.findIndex((x) => x.zelle === jetzt) + 1) % Math.max(1, l.length)]?.zelle ?? -1;
}

/** So weit rückt die Front vor, wenn auf ihrer ganzen Länge eine Zelle fällt: Fläche einer Zelle durch ihren Abstand zur nächsten */
const TIEFE_KM = 39;
export interface Vormarsch {
  /** Gewonnene und verlorene Zellen */
  plus: number;
  minus: number;
  /** Mittlere Verschiebung in Kilometern über die Breite der Front, vor ist positiv */
  km: number;
}
const verschiebung = (plus: number, minus: number, breite: number): Vormarsch => ({
  plus,
  minus,
  km: Math.round(((plus - minus) * TIEFE_KM) / Math.max(1, breite)),
});
/** Vormarsch je Armee in der Zeit, die der Server zurückblickt, geschätzt über die Zellen, an denen sie jetzt vor dem Gegner steht */
export function vormarschJeArmee(s: Bild): Map<number, Vormarsch> {
  const { k, a, seiten } = s;
  const breite = new Map<number, Set<number>>();
  for (const t of Object.values(a.truppen)) {
    const [n, ort] = [t[T.armee] as number, t[T.ort] as number];
    if (!n || t[T.lage] === 2 || !amFeind(k, a, seiten, ort)) continue;
    const da = breite.get(n);
    if (da) da.add(ort);
    else breite.set(n, new Set([ort]));
  }
  const plus = new Map<number, number>();
  for (const [z, [, , armee]] of Object.entries(a.bewegt)) {
    const wem = seiten[besitzVon(k, a, Number(z))];
    if (armee && (wem === ICH || wem === FREUND)) plus.set(armee, (plus.get(armee) ?? 0) + 1);
  }
  const minus = verlusteJeArmee(s);
  return new Map(
    [...new Set([...plus.keys(), ...minus.keys()])].map((n) => [
      n,
      verschiebung(plus.get(n) ?? 0, minus.get(n) ?? 0, breite.get(n)?.size ?? 0),
    ]),
  );
}
/** Vormarsch je Gegner, der größte Ausschlag zuerst */
export function vormarschJeFront({ k, a, seiten }: Bild): (Vormarsch & { gegner: number })[] {
  const m = new Map<number, [plus: number, minus: number, breite: number]>();
  const zu = (g: number) => {
    const x = m.get(g) ?? [0, 0, 0];
    m.set(g, x);
    return x;
  };
  for (const [z, [, vorher]] of Object.entries(a.bewegt)) {
    const jetzt = besitzVon(k, a, Number(z));
    const unser = seiten[jetzt] === ICH || seiten[jetzt] === FREUND;
    const gegner = unser ? vorher : jetzt;
    if (seiten[gegner] === FEIND) zu(gegner)[unser ? 0 : 1]++;
  }
  for (let i = 0; i < k.n; i++) {
    if (seiten[besitzVon(k, a, i)] !== ICH) continue;
    const da = new Set<number>();
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const n = k.nachbarn[e] as number;
      const wem = n < k.n ? besitzVon(k, a, n) : -1;
      if (wem >= 0 && seiten[wem] === FEIND) da.add(wem);
    }
    for (const g of da) if (m.has(g)) zu(g)[2]++;
  }
  return [...m]
    .map(([gegner, [plus, minus, breite]]) => ({ gegner, ...verschiebung(plus, minus, breite) }))
    .sort((x, y) => Math.abs(y.km) - Math.abs(x.km) || y.plus + y.minus - x.plus - x.minus);
}
/** Luftlinie von der vordersten eigenen Stellung bis zum nächsten Ziel des Plans, null ohne Ziel oder schon dort */
export function bisZumZiel(s: Bild, armee: number): { ziel: number; km: number } | null {
  const { k, a, seiten } = s;
  const e = etappenVon(s, armee)[0];
  if (!e) return null;
  const offen = (e.linie ?? [e.ziel]).filter((i) => seiten[besitzVon(k, a, i)] === FEIND);
  if (!offen.length) return null;
  const orte = new Set(Object.values(a.truppen).flatMap((t) => (t[T.armee] === armee && t[T.lage] !== 2 ? [t[T.ort] as number] : [])));
  if (!orte.size) return null;
  // Bei einer Linie zählt das Mittel über die Stellen, die noch fehlen
  const km = offen.map((i) => Math.min(...[...orte].map((o) => kmZwischen(k, o, i))));
  return { ziel: e.ziel, km: Math.round(km.reduce((x, y) => x + y, 0) / km.length / 5) * 5 };
}
export const kmText = (km: number) => (km > 0 ? `+${km} km` : km < 0 ? `−${-km} km` : "±0 km");

/** Wem jede Zelle vor so vielen Stunden gehörte. Der Server nennt je Zelle nur den letzten Wechsel, ältere davor fehlen. */
export function besitzVor(a: Pick<Ansicht, "besitz" | "bewegt" | "zeit">, stunden: number): Record<number, number> {
  const ab = a.zeit.stunde - stunden;
  const alt = Object.entries(a.bewegt).filter(([, [stunde]]) => stunde > ab);
  if (!alt.length) return a.besitz;
  const m = { ...a.besitz };
  for (const [z, [, vorher]] of alt) m[Number(z)] = vorher;
  return m;
}
