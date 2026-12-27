/** Übersetzt die eigene Sicht in das, was Karte und Tafeln brauchen. Reine Funktionen ohne React. */
import { UMGEHEN } from "../shared/umgang.ts";
import { phaseVon } from "../shared/operationen.ts";
import { spiel } from "../../spiel.config.ts";
import { erfahrungsstufe } from "../shared/angriffsweise.ts";
import { type Vertrag, wirkung } from "../shared/vertrag.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";
import type { Ansicht, ArmeeSicht, Truppe } from "../sim/index.ts";
import { baueGebiet, Netz } from "../sim/netz.ts";
import { G, T } from "../sim/sichtfelder.ts";
import type { Kesselzeichen } from "./globus/kesselbild.ts";
import type { Pfeil, Trupp } from "./globus/marken.ts";
import { FEIND, FREUND, ICH, NEUTRAL, punkt, type Rgb, VERSORGUNG } from "./globus/netz.ts";
import { type Gefechtszeichen, mitte, type Wechsel, type Weg } from "./globus/zeichen.ts";

export { FEIND, FREUND, ICH, NEUTRAL };

const nummern = new WeakMap<Karte, Map<string, number>>();
export function staatNr(k: Karte, id: string | null): number {
  if (id === null) return -1;
  let m = nummern.get(k);
  if (!m) {
    m = new Map(k.staaten.map((s, i) => [s.id, i]));
    nummern.set(k, m);
  }
  return m.get(id) ?? -1;
}
export const nameVon = (k: Karte, nr: number) => k.staaten[nr]?.name ?? "?";
/** Rechtmäßiger Staat einer Zelle, unabhängig davon, wer sie hält */
export const rechtVon = (k: Karte, a: Pick<Ansicht, "recht">, i: number) =>
  a.recht[i] ?? k.regionen[k.region[i] as number]?.staat ?? (k.kontrolle[i] as number);
type Politisch = Pick<Ansicht, "recht" | "besitz" | "welt">;
/** Was ein Friedensvertrag zwischen zwei Staaten an der Karte ändert: Zelle, Besitzer, rechtmäßiger Staat */
export function vertragsfolge(k: Karte, a: Politisch, von: number, an: number, v: Vertrag): [number, number, number][] {
  const w = a.welt.kriege.find((x) => (x.a.includes(von) && x.b.includes(an)) || (x.b.includes(von) && x.a.includes(an)));
  const besitz = (i: number) => a.besitz[i] ?? (k.kontrolle[i] as number);
  const recht = (i: number) => rechtVon(k, a, i);
  const besetzt: number[] = [];
  for (let i = 0; i < k.n; i++) if (besitz(i) !== recht(i)) besetzt.push(i);
  const wir = new Set(w ? (w.a.includes(von) ? w.a : w.b) : [von]);
  const sie = new Set(w ? (w.a.includes(von) ? w.b : w.a) : [an]);
  return wirkung(k, besitz, recht, besetzt, wir, sie, v);
}
/** Ein Vertrag, wie ihn die Tafel zuerst zeigt: Jeder behält, was er hält */
export const leererVertrag = (): Vertrag => ({
  land: 1,
  regionen: [],
  zahlt: -1,
  anteil: 0,
  tage: 0,
  neutral: -1,
  handel: true,
  ruhe: Math.max(spiel.frieden.ruheMindestens, Math.min(730, spiel.frieden.ruheHoechstens)),
});
export const besitzVon = (k: Karte, a: Pick<Ansicht, "besitz">, zelle: number) => a.besitz[zelle] ?? (k.kontrolle[zelle] as number);

/** Je Staat: 0 neutral, 1 ich, 2 Freund, 3 Feind. Dieselbe Regel wie in der Simulation. */
export function seitenVon(k: Karte, a: Pick<Ansicht, "ich" | "welt">): Uint8Array {
  const s = new Uint8Array(k.staaten.length);
  const ich = staatNr(k, a.ich.staat);
  if (ich < 0) return s;
  for (const [x, y] of a.welt.pakte) {
    if (x === ich) s[y] = FREUND;
    if (y === ich) s[x] = FREUND;
  }
  for (const b of a.welt.buende) if (b.mitglieder.includes(ich)) for (const x of b.mitglieder) s[x] = FREUND;
  for (const w of a.welt.kriege)
    for (const [wir, sie] of [
      [w.a, w.b],
      [w.b, w.a],
    ] as const)
      if (wir.includes(ich)) for (const x of wir) s[x] = FREUND;
      else if (sie.includes(ich)) for (const x of wir) s[x] = FEIND;
  // Feindschaft geht vor, wenn jemand in zwei Kriegen auf verschiedenen Seiten steht
  for (const w of a.welt.kriege) {
    if (w.a.includes(ich)) for (const x of w.b) s[x] = FEIND;
    if (w.b.includes(ich)) for (const x of w.a) s[x] = FEIND;
  }
  s[ich] = ICH;
  return s;
}
/** Verbündete, die gegen einen unserer Gegner kämpfen: Sie kann man zu einer Operation einladen */
export function mitkaempfer(k: Karte, a: Pick<Ansicht, "ich" | "welt">): number[] {
  const ich = staatNr(k, a.ich.staat);
  const gegner = (s: number) => a.welt.kriege.flatMap((w) => (w.a.includes(s) ? w.b : w.b.includes(s) ? w.a : []));
  const unsere = new Set(gegner(ich));
  const freunde = new Set(a.welt.pakte.flatMap(([x, y]) => (x === ich ? [y] : y === ich ? [x] : [])));
  for (const b of a.welt.buende) if (b.mitglieder.includes(ich)) for (const x of b.mitglieder) if (x !== ich) freunde.add(x);
  return [...freunde].filter((s) => !unsere.has(s) && !a.welt.kapituliert.includes(s) && gegner(s).some((x) => unsere.has(x)));
}
/** Aufgabe einer Armee für ihr Zeichen auf der Karte */
const rolleVon = (a: Pick<Ansicht, "armeen" | "gruppen">, id: number) => {
  const auftrag = a.armeen[id]?.auftrag;
  return auftrag === "staffel" || auftrag === "eingreif" ? 2 : id && a.gruppen.some((g) => g.schwer === id) ? 1 : 0;
};
export function truppsVon(a: Pick<Ansicht, "truppen" | "fremde" | "zeit" | "armeen" | "gruppen">, seiten: Uint8Array): Trupp[] {
  const rollen = new Map(Object.keys(a.armeen).map((n) => [Number(n), rolleVon(a, Number(n))]));
  const ich = seiten.indexOf(ICH);
  const l: Trupp[] = [];
  for (const [nr, t] of Object.entries(a.truppen)) {
    if (t[T.lage] === 2) continue;
    l.push({
      nr: Number(nr),
      zelle: t[T.ort] as number,
      staat: ich,
      seite: ICH,
      brigaden: 1,
      soldaten: t[T.menschen] as number,
      art: t[T.art] as number,
      orga: t[T.orga] as number,
      armee: t[T.armee] as number,
      rolle: rollen.get(t[T.armee] as number) ?? 0,
      stufe: spiel.erfahrung.wirken ? erfahrungsstufe(spiel, (t[T.erf] as number) / 100) : 1,
      kampf: t[T.kampf] === 1,
      geschaetzt: false,
      fern: false,
      alter: 0,
    });
  }
  for (const [zelle, staat, brigaden, soldaten, art, gesehen, quelle] of Object.values(a.fremde))
    l.push({
      nr: 0,
      zelle,
      staat,
      seite: seiten[staat] ?? NEUTRAL,
      brigaden,
      soldaten,
      art,
      orga: -1,
      armee: 0,
      rolle: 0,
      stufe: 1,
      kampf: false,
      geschaetzt: seiten[staat] !== FREUND,
      fern: !!quelle,
      alter: Math.max(0, Math.floor((a.zeit.stunde - gesehen) / 24)),
    });
  return l;
}
const stelle = (k: Karte, i: number) => punkt(breite(k, i), laenge(k, i));
/** Ziele einer Armee der Reihe nach */
export const zieleVon = (x: Pick<ArmeeSicht, "ziel" | "etappen">) => (x.ziel < 0 ? [] : [x.ziel, ...x.etappen]);
/** Der andere Arm einer Zange, solange beide denselben Treffpunkt haben */
export function armVon(a: Pick<Ansicht, "armeen">, id: number): (ArmeeSicht & { id: number }) | null {
  const x = a.armeen[id];
  const y = x?.zange ? a.armeen[x.zange] : undefined;
  return x && y && y.zange === id && zieleVon(x).at(-1) === zieleVon(y).at(-1) ? { ...y, id: x.zange } : null;
}
/** Eingeschlossene Truppen, soweit wir sie kennen */
export function kesselVon(a: Pick<Ansicht, "kessel">, seiten: Uint8Array, gewaehlt: number): Kesselzeichen[] {
  return Object.entries(a.kessel).map(([id, x]) => ({
    id: Number(id),
    zellen: x.zellen,
    unser: seiten[x.staat] === ICH || seiten[x.staat] === FREUND,
    brigaden: x.brigaden,
    gewaehlt: Number(id) === gewaehlt,
  }));
}
const nahAn = (p: Rgb, q: Rgb) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
/** Angriffspfeile: vom Schwerpunkt der vorderen Hälfte zum ersten Ziel. Spätere Etappen nur bei gewählten Armeen. */
export function pfeileVon(
  k: Karte,
  a: Pick<Ansicht, "truppen" | "armeen" | "linien" | "fronten" | "operationen" | "partner"> & Partial<Pick<Ansicht, "bewegt">>,
  gewaehlt: ReadonlySet<number>,
  vorschau: { armeen: readonly number[]; zelle: number } | null,
  /** Planungsansicht: Farbe je Armeegruppe, leer für ausgeblendete */
  farbe?: (armee: number) => string,
): Pfeil[] {
  const orte = new Map<number, Rgb[]>();
  for (const t of Object.values(a.truppen)) {
    const n = t[T.armee] as number;
    if (!n || t[T.lage] === 2 || farbe?.(n) === "" || ((a.armeen[n]?.ziel ?? -1) < 0 && !vorschau?.armeen.includes(n))) continue;
    orte.set(n, [...(orte.get(n) ?? []), stelle(k, t[T.ort] as number)]);
  }
  // Pläne von Verbündeten in gemeinsamen Operationen, vom Ankerpunkt ihrer Armee aus
  const fremde = Object.entries(a.partner).flatMap(([n, x]): Pfeil[] => {
    const wahl = gewaehlt.has(Number(n));
    let von = stelle(k, x.anker);
    return zieleVon(x).map((z, i) => {
      const linie = x.linien[z];
      const nach = stelle(k, linie?.[Math.floor(linie.length / 2)] ?? z);
      const p: Pfeil = {
        ...{ von, nach, nr: i + 1, plan: x.plan, los: x.los, gewaehlt: wahl, zange: 0, breit: !!linie, fremd: true, weit: 0, zahl: 1 },
        zaehlt: wahl && x.etappen.length > 0 && !linie,
        phase: i ? 0 : phaseVon(a.operationen, Number(n)),
      };
      von = nach;
      return p;
    });
  });
  const eigene = [...orte].flatMap(([n, l]) => {
    const x = a.armeen[n];
    if (!x) return [];
    const wahl = gewaehlt.has(n);
    const phase = phaseVon(a.operationen, n);
    // Bei einer Angriffslinie zeigt der Pfeil auf die Mitte des eigenen Streifens
    const streifen = (z: number) => a.linien[n]?.linien[z];
    // Umgangene Orte bekommen keinen Pfeil, der Weg führt daran vorbei
    const alle = zieleVon(x);
    const ziele = alle.filter((z) => x.umgang[z] !== UMGEHEN);
    const spitze = (z: number) => {
      const l = streifen(z);
      return stelle(k, l?.[Math.floor(l.length / 2)] ?? z);
    };
    const erstes = ziele[0] ?? vorschau?.zelle ?? 0;
    const nach = spitze(erstes);
    const nah = (p: Rgb) => p[0] * nach[0] + p[1] * nach[1] + p[2] * nach[2];
    const vorn = l.sort((p, q) => nah(q) - nah(p)).slice(0, Math.ceil(l.length / 2));
    const s = [0, 1, 2].map((i) => vorn.reduce((y, p) => y + (p[i] as number), 0)) as Rgb;
    const len = Math.hypot(...s) || 1;
    let von = [s[0] / len, s[1] / len, s[2] / len] as Rgb;
    // Wer eine Front hat, stößt aus der Mitte seines Stücks vor, auch wenn die Truppe noch dorthin unterwegs ist
    const f = a.fronten[x.front];
    const eigene = f ? f.zellen.filter((_, i) => f.wer[i] === n) : [];
    if (eigene.length) {
      const p = eigene.map((i) => stelle(k, i));
      const m = [0, 1, 2].map((c) => p.reduce((y, q) => y + (q[c] as number), 0)) as Rgb;
      von = p.reduce((best, q) => (nahAn(q, m) > nahAn(best, m) ? q : best));
    }
    const r: Pfeil[] = [];
    // Zangenarme biegen sich voneinander weg
    const arm = armVon(a, n);
    let zange = 0;
    if (arm) {
      const [p, q] = [stelle(k, arm.anker), stelle(k, ziele.at(-1) as number)];
      const quer = [von[1] * q[2] - von[2] * q[1], von[2] * q[0] - von[0] * q[2], von[0] * q[1] - von[1] * q[0]] as const;
      zange = quer[0] * p[0] + quer[1] * p[1] + quer[2] * p[2] > 0 ? 1 : -1;
    }
    // Der Pfeil beginnt dort, wo der Vorstoß begann: So viel Weg liegt schon hinter der Armee
    const tiefe = x.los && ziele.length ? geschafft(k, a.bewegt ?? {}, n, von, nach) : 0;
    const rest = winkel(von, nach);
    const weit = tiefe / (tiefe + rest || 1);
    if (tiefe) von = rueckwaerts(von, nach, tiefe);
    for (const [i, z] of (wahl || zange ? ziele : ziele.slice(0, 1)).entries()) {
      const p = spitze(z);
      const breit = !!streifen(z);
      // Linien tragen ihre Nummer und ihren Stand selbst
      r.push({
        von,
        nach: p,
        nr: i + 1,
        zaehlt: wahl && ziele.length > 1 && !breit,
        plan: x.plan,
        los: x.los,
        gewaehlt: wahl,
        zange,
        breit,
        phase: i ? 0 : phase,
        fremd: false,
        weit: i ? 0 : weit,
        zahl: 1,
        ...(alle.length > ziele.length ? { nummer: alle.indexOf(z) + 1 } : {}),
        ...(farbe ? { farbe: farbe(n) } : {}),
      });
      von = p;
    }
    if (vorschau?.armeen.includes(n))
      r.push({
        von,
        nach: stelle(k, vorschau.zelle),
        nr: 0,
        zaehlt: false,
        plan: 0,
        los: false,
        gewaehlt: true,
        zange: 0,
        breit: false,
        phase: 0,
        fremd: false,
        weit: 0,
        zahl: 1,
      });
    return r;
  });
  return [...fremde, ...eigene];
}
const winkel = (p: Rgb, q: Rgb) => Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
/** So weit liegt das hinterste Gelände, das die Armee zuletzt genommen hat, hinter ihrer Front. Bogenmaß auf der Kugel. */
function geschafft(k: Karte, bewegt: Ansicht["bewegt"], armee: number, von: Rgb, nach: Rgb): number {
  const rest = winkel(von, nach);
  let tiefe = 0;
  // Eine Zelle ist rund 45 km breit: So weit hinter ihr begann der Schritt
  for (const [z, x] of Object.entries(bewegt))
    if (x[2] === armee) tiefe = Math.max(tiefe, winkel(stelle(k, Number(z)), nach) - rest + 45 / 6371);
  return tiefe;
}
/** Vom Ziel weg um diesen Winkel zurück */
function rueckwaerts(von: Rgb, nach: Rgb, tiefe: number): Rgb {
  const c = von[0] * nach[0] + von[1] * nach[1] + von[2] * nach[2];
  const quer = [0, 1, 2].map((i) => (nach[i] as number) - c * (von[i] as number)) as Rgb;
  const l = Math.hypot(...quer) || 1;
  return [0, 1, 2].map((i) => (von[i] as number) * Math.cos(tiefe) - ((quer[i] as number) / l) * Math.sin(tiefe)) as Rgb;
}
const ort = (k: Karte, i: number) => [breite(k, i), laenge(k, i)] as const;
/** Laufende Gefechte als Zeichen zwischen den beiden Zellen. wer: Armee, die dort vor allem kämpft */
export function gefechteVon(
  k: Karte,
  a: Pick<Ansicht, "gefechte">,
  gewaehlt: number,
  wer: ReadonlyMap<number, Pick<Gefechtszeichen, "armee" | "name" | "farbe">> = new Map(),
): Gefechtszeichen[] {
  return Object.entries(a.gefechte).map(([z, g]) => {
    const zelle = Number(z);
    const [von, nach] = [stelle(k, g[G.von] as number), stelle(k, zelle)];
    return {
      p: mitte(ort(k, g[G.von] as number), ort(k, zelle)),
      angriff: g[G.angriff] === 1,
      richtung: [nach[0] - von[0], nach[1] - von[1], nach[2] - von[2]],
      zelle,
      stand: g[G.stand] as number,
      trend: g[G.trend] as number,
      brigaden: (g[G.wir] as number) + (g[G.sie] as number),
      gewaehlt: zelle === gewaehlt,
      ...(wer.get(zelle) ?? { armee: 0, name: "", farbe: "" }),
    };
  });
}
/** Zellen, die in den letzten `stunden` gewonnen oder verloren wurden */
export function wechselVon(
  k: Karte,
  a: Pick<Ansicht, "bewegt" | "besitz" | "zeit">,
  seiten: Uint8Array,
  stunden: number = spiel.angriff.rueckblickStunden,
): Wechsel[] {
  return Object.entries(a.bewegt).flatMap(([z, [stunde]]) => {
    const i = Number(z);
    const alter = a.zeit.stunde - stunde;
    if (alter > stunden) return [];
    return [{ p: stelle(k, i), zelle: i, gewonnen: unser(k, a, seiten, i), alter: Math.min(1, Math.max(0, alter / stunden)) }];
  });
}
/** Verlorene Zellen je Armee. Der Server nennt nur, wer etwas genommen hat, also zählt die Armee, die dort am nächsten steht. */
export function verlusteJeArmee(s: { k: Karte; a: Ansicht; seiten: Uint8Array }, hoechstensKm = 150): Map<number, number> {
  const m = new Map<number, number>();
  const weg = Object.keys(s.a.bewegt)
    .map(Number)
    .filter((z) => !unser(s.k, s.a, s.seiten, z));
  if (!weg.length) return m;
  const netz = netzVon(s.k);
  const orte = new Map<number, number>();
  for (const t of Object.values(s.a.truppen)) if (t[T.armee] && t[T.lage] !== 2) orte.set(t[T.ort] as number, t[T.armee] as number);
  for (const z of weg) {
    let [armee, min] = [0, hoechstensKm];
    for (const [o, n] of orte) {
      const km = netz.km(z, o);
      if (km < min) [armee, min] = [n, km];
    }
    if (armee) m.set(armee, (m.get(armee) ?? 0) + 1);
  }
  return m;
}
const unser = (k: Karte, a: Pick<Ansicht, "besitz">, seiten: Uint8Array, i: number) => {
  const s = seiten[a.besitz[i] ?? (k.kontrolle[i] as number)];
  return s === ICH || s === FREUND;
};
/** Gewonnene und verlorene Zellen, auf Wunsch nur, was eine Armee genommen hat */
export function bilanzVon(s: { k: Karte; a: Ansicht; seiten: Uint8Array }, armee = 0) {
  let plus = 0;
  let minus = 0;
  for (const [z, x] of Object.entries(s.a.bewegt)) {
    if (armee && x[2] !== armee) continue;
    if (unser(s.k, s.a, s.seiten, Number(z))) plus++;
    else minus++;
  }
  return { plus, minus };
}
/** Marschwege der gewählten Brigaden, gleiche nur einmal */
export function wegeVon(
  k: Karte,
  a: Pick<Ansicht, "truppen" | "wege" | "besitz">,
  seiten: Uint8Array,
  ids: ReadonlySet<number>,
  vorschau = -1,
): Weg[] {
  const m = new Map<string, Weg>();
  // Ein vorgeschlagener Angriff: ein Pfeil aus jeder Zelle, noch ohne Befehl. Bisherige Wege würden nur verwirren.
  if (vorschau >= 0) {
    for (const id of ids) {
      const ort = a.truppen[id]?.[T.ort];
      if (ort !== undefined && ort !== vorschau) m.set(`${ort}`, { punkte: [stelle(k, ort), stelle(k, vorschau)], art: "angriff" });
    }
    return [...m.values()];
  }
  for (const id of ids) {
    const t = a.truppen[id];
    if (!t || t[T.lage] === 2 || (t[T.ziel] as number) < 0) continue;
    const zellen = [t[T.ort] as number, ...(a.wege[id] ?? [...new Set([t[T.naechste] as number, t[T.ziel] as number])])];
    const key = zellen.join();
    if (m.has(key)) continue;
    const feind = seiten[a.besitz[zellen.at(-1) as number] ?? (k.kontrolle[zellen.at(-1) as number] as number)] === FEIND;
    m.set(key, { punkte: zellen.map((i) => stelle(k, i)), art: t[T.befehl] === 1 ? "stuetzen" : feind ? "angriff" : "marsch" });
    if (m.size >= 80) break;
  }
  return [...m.values()];
}
/** Nächste Stadt, wenn sie nah genug liegt, sonst die Region */
export function wo(k: Karte, i: number): string {
  if (i < 0) return "unbekannt";
  const p = stelle(k, i);
  let best = "";
  let min = (45 / 6371) ** 2;
  for (const o of k.orte) {
    if (Math.abs(o.b - breite(k, i)) > 1) continue;
    const q = punkt(o.b, o.l);
    const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    if (d < min) {
      min = d;
      best = o.name;
    }
  }
  return best || k.haefen.get(i) || (k.regionen[k.region[i] as number]?.name ?? "unbekannt");
}

export interface ArmeeWerte {
  brigaden: [number, Truppe][];
  soldaten: number;
  orga: number;
  grab: number;
  versorgt: number;
  kampf: number;
  mitte: number;
}
/** Kennzahlen einer Armee, 0 = Brigaden ohne Armee */
export function armeeWerte(a: Pick<Ansicht, "truppen">, id: number): ArmeeWerte {
  const l = Object.entries(a.truppen)
    .filter(([, t]) => t[T.armee] === id)
    .map(([n, t]) => [Number(n), t] as [number, Truppe]);
  const mittel = (f: number) => (l.length ? l.reduce((s, [, t]) => s + (t[f] as number), 0) / l.length / 100 : 0);
  const zellen = new Map<number, number>();
  for (const [, t] of l) zellen.set(t[T.ort] as number, (zellen.get(t[T.ort] as number) ?? 0) + 1);
  return {
    brigaden: l,
    soldaten: l.reduce((s, [, t]) => s + (t[T.menschen] as number), 0),
    orga: mittel(T.orga),
    grab: mittel(T.grab),
    versorgt: mittel(T.versorgt),
    kampf: l.filter(([, t]) => t[T.kampf]).length,
    mitte: [...zellen].reduce((x, y) => (y[1] > x[1] ? y : x), [-1, 0])[0],
  };
}
/** Wie viele Brigaden wo gemeldet sind, von einem Staat */
export function gemeldet(a: Pick<Ansicht, "fremde">, staat: number) {
  const l = Object.values(a.fremde).filter((x) => x[1] === staat);
  return { brigaden: l.reduce((s, x) => s + x[2], 0), soldaten: l.reduce((s, x) => s + x[3], 0) };
}

let netz: { k: Karte; n: Netz } | null = null;
/** Wegenetz wie auf dem Server, entsteht erst, wenn es gebraucht wird */
export function netzVon(k: Karte): Netz {
  if (netz?.k !== k) netz = { k, n: new Netz(k, spiel) };
  return netz.n;
}
export const besitzFeld = (k: Karte, a: Pick<Ansicht, "besitz">) => {
  const b = k.kontrolle.slice();
  for (const [i, s] of Object.entries(a.besitz)) b[Number(i)] = s;
  return b;
};
export interface Zielbild {
  km: number;
  /** Marschzeit ohne Gegenwehr */
  stunden: number;
  fluesse: number;
  /** Anteil des Wegs in schwerem Gelände */
  schwer: number;
  /** Gesichtete feindliche Brigaden am Weg und am Ziel, geschätzt */
  brigaden: number;
  soldaten: number;
  weg: number[];
}
/** Was eine Armee auf dem Weg von `von` nach `ziel` erwartet, soweit wir es wissen. Null, wenn kein Landweg hinführt. */
export function zielbild(k: Karte, a: Ansicht, seiten: Uint8Array, von: number, ziel: number): Zielbild | null {
  const n = netzVon(k);
  const besitz = besitzFeld(k, a);
  const wem = besitz[ziel] as number;
  const recht = seiten.map((s, i) => (s || i === wem ? 1 : 0));
  for (const x of a.durchmarsch.wir) recht[x] = 1;
  n.feld([ziel], baueGebiet(k, recht, besitz, null), { ziele: [von] });
  if (n.dauer(von) < 0) return null;
  const weg = [von, ...n.zurueck(von)];
  let km = 0;
  let stunden = 0;
  let fluesse = 0;
  let schwer = 0;
  for (let i = 1; i < weg.length; i++) {
    const [p, q] = [weg[i - 1] as number, weg[i] as number];
    const e = n.kante(p, q);
    const eigen = seiten[besitz[q] as number] === ICH || seiten[besitz[q] as number] === FREUND;
    km += n.km(p, q);
    stunden += (n.marsch[p * 6 + e] as number) / 10 / (eigen ? 1 : spiel.bewegung.feindesland);
    if ((k.fluss[p] as number) & (1 << e)) fluesse++;
    if ((spiel.bewegung.gelaende[k.gelaende[q] as number] as number) < 0.72) schwer++;
  }
  let brigaden = 0;
  let soldaten = 0;
  for (const x of Object.values(a.fremde)) {
    if (x[1] !== wem && seiten[x[1]] !== FEIND) continue;
    if (!weg.some((i) => n.km(i, x[0]) < 65)) continue;
    brigaden += x[2];
    soldaten += x[3];
  }
  return { km, stunden, fluesse, schwer: weg.length > 1 ? schwer / (weg.length - 1) : 0, brigaden, soldaten, weg };
}
/** Städte und dazu die volkreichste Zelle jeder Region, sonst fehlten Ziele in kleinen Ländern */
const zielorte = new WeakMap<Karte, number[]>();
export function zielorteVon(k: Karte): number[] {
  const da = zielorte.get(k);
  if (da) return da;
  const best = new Int32Array(k.regionen.length).fill(-1);
  for (let i = 0; i < k.n; i++) {
    const r = k.region[i] as number;
    if (r < best.length && ((best[r] as number) < 0 || (k.bev[i] as number) > (k.bev[best[r] as number] as number))) best[r] = i;
  }
  const alle = [...new Set([...netzVon(k).depots, ...best.filter((i) => i >= 0)])];
  zielorte.set(k, alle);
  return alle;
}
/** Feindliche Orte in Reichweite, die sich als Ziel lohnen: groß und nah zuerst */
export function lohnendeZiele(k: Karte, a: Ansicht, seiten: Uint8Array, von: number, gegner: number, ohne: readonly number[]): number[] {
  const n = netzVon(k);
  const namen = new Set(ohne.map((i) => wo(k, i)));
  return zielorteVon(k)
    .filter((i) => {
      const s = a.besitz[i] ?? (k.kontrolle[i] as number);
      return (gegner >= 0 ? s === gegner : seiten[s] === FEIND) && !ohne.includes(i) && n.km(von, i) < 700;
    })
    .map((i) => [i, Math.sqrt((k.bev[i] as number) + 2e4) / (120 + n.km(von, i))] as const)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 15)
    .map((x) => x[0])
    .filter((i) => !namen.has(wo(k, i)) && namen.add(wo(k, i)))
    .slice(0, 5);
}
/** Städte, die als Depot dienen */
export const depotsVon = (k: Karte) => netzVon(k).depots;
export const kmZwischen = (k: Karte, x: number, y: number) => netzVon(k).km(x, y);
/** Angriffe von dieser Zelle auf einen feindlichen Nachbarn möglich? */
export function amFeind(k: Karte, a: Pick<Ansicht, "besitz">, seiten: Uint8Array, zelle: number): boolean {
  for (let e = zelle * 6; e < zelle * 6 + 6; e++) {
    const m = k.nachbarn[e] as number;
    if (m !== KEIN_NACHBAR && seiten[a.besitz[m] ?? (k.kontrolle[m] as number)] === FEIND) return true;
  }
  return false;
}
/**
 * Wie viel Nachschub ein Ort nach der Entfernung zu den Depots höchstens bekäme, als Stufe je Zelle.
 * Überlastete Strecken und Kessel kennt nur der Server, sie stecken in den Werten der Brigaden.
 */
export function versorgungVon(k: Karte, a: Pick<Ansicht, "besitz" | "durchmarsch">, seiten: Uint8Array): Uint8Array {
  const n = netzVon(k);
  const offen = seiten.map((s) => (s === ICH || s === FREUND ? 1 : 0));
  for (const x of a.durchmarsch.wir) offen[x] = 1;
  const besitz = besitzFeld(k, a);
  const front = new Uint8Array(k.n);
  for (let e = 0; e < k.n * 6; e++) {
    const m = k.nachbarn[e] as number;
    if (m !== KEIN_NACHBAR && seiten[besitz[m] as number] === FEIND) front[Math.floor(e / 6)] = 1;
  }
  n.feld(
    n.depots.filter((d) => offen[besitz[d] as number]),
    baueGebiet(k, offen, besitz, front),
    {},
  );
  const v = new Uint8Array(k.n);
  for (const i of n.reihe.subarray(0, n.anzahl)) {
    const anteil = Math.exp((-n.dauer(i) / 10 / spiel.nachschub.reichweite) * Math.log(3));
    let s = 0;
    while (s + 1 < VERSORGUNG.length && anteil >= (VERSORGUNG[s + 1]?.ab ?? 2)) s++;
    v[i] = s + 1;
  }
  return v;
}
