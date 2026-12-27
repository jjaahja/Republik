/**
 * Einzelne Brigaden führen: Weg, Ankunft und Aussicht, bevor der Befehl hinausgeht, und welche Befehle gerade gehen.
 * Reine Funktionen ohne React. Alles stammt aus der eigenen Ansicht, gerechnet wird wie in der Simulation.
 */
import { spiel } from "../../spiel.config.ts";
import { type Handaussicht, type Handmerkmale, handaussicht, merkmale } from "../shared/aussicht.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";
import { planeAnsturm } from "../sim/ansturm.ts";
import type { Ansicht, Truppe } from "../sim/index.ts";
import { baueGebiet, type Gebiet } from "../sim/netz.ts";
import { T } from "../sim/sichtfelder.ts";
import { soll } from "../sim/soll.ts";
import { punkt } from "./globus/netz.ts";
import type { Weg } from "./globus/zeichen.ts";
import { datumKurz, uhrzeit } from "./format.ts";
import { spieldatum } from "./spieldatum.ts";
import { amFeind, besitzFeld, FEIND, FREUND, ICH, nameVon, netzVon, wo } from "./lage.ts";

export type Bild = { k: Karte; a: Ansicht; seiten: Uint8Array };

/** Was mit dem Marschbefehl mitgeht */
export interface Marschwunsch {
  /** Hinter dem bisherigen Weg weiter */
  dann?: boolean;
  /** Aus mehreren Richtungen, alle zugleich */
  zusammen?: boolean;
  /** Angriff erst zu dieser Spielstunde */
  um?: number | undefined;
  /** Die erschöpftesten Brigaden dort ablösen */
  abloesen?: boolean;
}
export interface Marschbild {
  ziel: number;
  /** Feindliches Gebiet: Der Marsch ist ein Angriff */
  feind: boolean;
  /** Warum es nicht geht */
  grund?: string;
  /** So viele Brigaden kommen hin, und so viele sind gemeint */
  dabei: number;
  alle: number;
  /** Stunden bis zur Ankunft, bei einem Angriff bis er beginnt: die erste und die letzte Brigade */
  stunden: [number, number];
  /** Weg je Brigade, die eigene Zelle zuerst */
  wege: Map<number, number[]>;
  /** Aus so vielen Zellen wird angegriffen */
  seiten: number;
  /** Am Ziel gemeldete feindliche Brigaden, null ohne Meldung */
  gegner: number | null;
  /** Das Ziel liegt hinter der Front, dorthin müssen sie sich erst durchkämpfen */
  tief: boolean;
  aussicht: Handaussicht | null;
  /** Ein Teil fährt über See */
  see: number;
  /** Kampffähigkeit der Brigaden, die abgelöst werden */
  muede: number[];
}

let maske: { besitz: Ansicht["besitz"]; kriege: Ansicht["welt"]["kriege"]; m: Uint8Array } | null = null;
/** 1 je Zelle, die im Krieg direkt am Gegner liegt, gleich in wessen Krieg: Dort fährt keine Bahn */
export function frontmaske(k: Karte, a: Pick<Ansicht, "besitz" | "welt">): Uint8Array {
  const { kriege } = a.welt;
  if (maske?.besitz === a.besitz && maske.kriege === kriege && maske.m.length === k.n) return maske.m;
  const S = k.staaten.length;
  const feind = new Uint8Array(S * S);
  const dabei = new Uint8Array(S);
  for (const w of kriege)
    for (const x of w.a)
      for (const y of w.b) {
        feind[x * S + y] = feind[y * S + x] = 1;
        dabei[x] = dabei[y] = 1;
      }
  const besitz = besitzFeld(k, a);
  const m = new Uint8Array(k.n);
  for (let i = 0; i < k.n; i++) {
    const s = besitz[i] as number;
    if (!dabei[s]) continue;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const n = k.nachbarn[e] as number;
      if (n !== KEIN_NACHBAR && feind[s * S + (besitz[n] as number)]) {
        m[i] = 1;
        break;
      }
    }
  }
  maske = { besitz: a.besitz, kriege, m };
  return m;
}
interface Boden {
  besitz: Uint8Array;
  maske: Uint8Array;
  /** Wo wir ohne Kampf hindürfen, und dazu das Land der Gegner */
  frei: Gebiet;
  angriff: Gebiet;
}
let boden: { a: Bild["a"]; seiten: Uint8Array; b: Boden } | null = null;
function bodenVon({ k, a, seiten }: Bild): Boden {
  if (boden?.a.besitz === a.besitz && boden.seiten === seiten && boden.a.durchmarsch === a.durchmarsch && boden.a.welt === a.welt)
    return boden.b;
  const besitz = besitzFeld(k, a);
  const m = frontmaske(k, a);
  const offen = seiten.map((s) => (s === ICH || s === FREUND ? 1 : 0));
  for (const x of a.durchmarsch.wir) offen[x] = 1;
  const alles = offen.map((s, i) => (s || seiten[i] === FEIND ? 1 : 0));
  const b = { besitz, maske: m, frei: baueGebiet(k, offen, besitz, m), angriff: baueGebiet(k, alles, besitz, null) };
  boden = { a, seiten, b };
  return b;
}
/** Kann diese Brigade gerade einen Marschbefehl annehmen? */
export const marschbereit = (t: Truppe, stunde: number) => t[T.lage] === 0 && (t[T.bereit] as number) <= stunde;

/** Stunden bis zum ersten feindlichen Feld auf diesem Weg oder bis zu seinem Ende. Dieselbe Rechnung wie `bewegeUndKaempfe`. */
export function marschstunden(b: Bild, t: Truppe, weg: readonly number[]): number {
  const { k, a, seiten } = b;
  const { besitz, maske } = bodenVon(b);
  const n = netzVon(k);
  const krieg = seiten.includes(FEIND);
  const kraft = 0.3 + 0.7 * ((t[T.vorrat] as number) / 100);
  let stunden = 0;
  for (let i = 1; i < weg.length; i++) {
    const [p, q] = [weg[i - 1] as number, weg[i] as number];
    if (seiten[besitz[q] as number] === FEIND) break;
    const e = p * 6 + n.kante(p, q);
    const [zug, strasse] = [n.bahn[e] as number, n.marsch[e] as number];
    const zeit = zug && !maske[p] && !maske[q] && besitz[q] === k.kontrolle[q] ? Math.min(zug, strasse) : strasse;
    const himmel = (a.himmel[k.zone[p] as number] ?? 0) / 100;
    const luft = krieg ? 1 - spiel.luft.marschBremse * Math.max(0, -himmel) : 1;
    // Jede Zelle dauert ganze Stunden, der Rest einer Stunde verfällt
    stunden += Math.ceil(zeit / (10 * kraft * luft) - 0.01);
  }
  return stunden;
}
export function marschbild(b: Bild, ids: readonly number[], ziel: number, w: Marschwunsch = {}): Marschbild {
  const { k, a, seiten } = b;
  const { stunde } = a.zeit;
  const boden = bodenVon(b);
  const { besitz } = boden;
  const wem = besitz[ziel] as number;
  const feind = seiten[wem] === FEIND;
  const n = netzVon(k);
  const da = ids.flatMap((id) => (a.truppen[id] ? [[id, a.truppen[id]] as [number, Truppe]] : []));
  const br = da.filter(([, t]) => marschbereit(t, stunde));
  const m: Marschbild = {
    ...{ ziel, feind, dabei: 0, alle: da.length, stunden: [0, 0], wege: new Map(), seiten: 0 },
    ...{ gegner: null, tief: false, aussicht: null, see: 0, muede: [] },
  };
  const nein = (grund: string) => ({ ...m, grund });
  if (!br.length) return nein("Diese Brigaden können gerade nicht marschieren.");
  if (!boden.angriff[ziel]) return nein(`Das ist Gebiet von ${nameVon(k, wem)}. Dort habt ihr kein Durchmarschrecht.`);
  if (w.zusammen && !feind) return nein("Gemeinsam angreifen geht nur gegen feindliches Gebiet.");
  if (w.abloesen) {
    if (feind) return nein("Ablösen geht nur in einer eigenen Stellung.");
    m.muede = Object.entries(a.truppen)
      .filter(([id, t]) => t[T.ort] === ziel && t[T.lage] === 0 && !ids.includes(Number(id)))
      .map(([, t]) => t[T.orga] as number)
      .sort((x, y) => x - y)
      .slice(0, br.length);
    if (!m.muede.length) return nein("Dort steht keine Brigade, die abgelöst werden könnte.");
  }
  if (w.zusammen) {
    const tore: number[] = [];
    for (let e = ziel * 6; e < ziel * 6 + 6; e++) {
      const x = k.nachbarn[e] as number;
      if (x !== KEIN_NACHBAR && boden.frei[x]) tore.push(x);
    }
    if (!tore.length) return nein("Gemeinsam angreifen geht nur, wo das Ziel an unser Gebiet grenzt.");
    const vorlagen = a.heer?.vorlagen ?? [];
    const platz = (t: Truppe) => {
      const v = vorlagen.find((x) => x.id === t[T.vorlage]);
      return v ? soll(spiel, v.bat).breite : 8;
    };
    const plan = planeAnsturm(
      spiel,
      n,
      boden.frei,
      tore,
      ziel,
      br.map(([id, t]) => ({ id, ort: t[T.ort] as number, breite: platz(t) })),
    );
    for (const [id, t] of br) {
      const weg = plan.wege.get(id);
      if (weg) m.wege.set(id, [t[T.ort] as number, ...weg]);
    }
  } else {
    // Angehängte Märsche beginnen dort, wo der bisherige Weg endet
    const vorher = (id: number, t: Truppe) => {
      const alt = w.dann && (t[T.ziel] as number) >= 0 ? (a.wege[id] ?? [...new Set([t[T.naechste] as number, t[T.ziel] as number])]) : [];
      return [t[T.ort] as number, ...alt];
    };
    n.feld([ziel], feind ? boden.angriff : boden.frei, { ziele: br.map(([id, t]) => vorher(id, t).at(-1) as number) });
    for (const [id, t] of br) {
      const alt = vorher(id, t);
      const ab = alt.at(-1) as number;
      if (n.dauer(ab) >= 0) m.wege.set(id, [...alt, ...n.zurueck(ab)]);
    }
    m.see = feind ? 0 : br.length - m.wege.size;
  }
  m.dabei = m.wege.size;
  if (!m.dabei) return m.see ? m : nein("Dorthin führt kein Landweg.");
  const zeiten = br.flatMap(([id, t]) => (m.wege.has(id) ? [marschstunden(b, t, m.wege.get(id) as number[])] : []));
  m.stunden = [Math.min(...zeiten), Math.max(...zeiten)];
  // Zuletzt vor der Grenze: Von dort geht der Angriff aus
  const vorDemZiel = new Set([...m.wege.values()].map((weg) => weg.at(-2) ?? (weg[0] as number)));
  m.seiten = vorDemZiel.size;
  if (feind) {
    let gegner = 0;
    let gesehen = false;
    for (const [i, staat, brigaden] of Object.values(a.fremde))
      if (i === ziel && seiten[staat] === FEIND) {
        gegner += brigaden;
        gesehen = true;
      }
    m.gegner = gesehen ? gegner : null;
    const direkt = [...m.wege.entries()].filter(([, weg]) => weg.length < 2 || seiten[besitz[weg.at(-2) as number] as number] !== FEIND);
    // Nur für den Schritt über die Grenze. Weite Vorstöße hängen von zu vielem ab, was unterwegs geschieht.
    if (direkt.length === m.dabei) m.aussicht = handaussicht(spiel, handmerkmale(b, direkt, ziel, m.stunden[1]));
    else m.tief = true;
  }
  return m;
}
/** Was die eigene Aufklärung über einen Angriff auf die Zelle nebenan weiß */
export function handmerkmale(
  { k, a, seiten }: Bild,
  l: readonly (readonly [number, readonly number[]])[],
  ziel: number,
  anmarsch: number,
): Handmerkmale {
  const n = netzVon(k);
  const besitz = bodenVon({ k, a, seiten }).besitz;
  const wem = besitz[ziel] as number;
  const ich = seiten.indexOf(ICH);
  const feind = new Map<number, number>();
  for (const [i, staat, , soldaten] of Object.values(a.fremde)) if (seiten[staat] === FEIND) feind.set(i, (feind.get(i) ?? 0) + soldaten);
  const m = merkmale(spiel, k, {
    weg: [l[0]?.[1].at(-2) as number, ziel],
    truppe: l.map(([id]) => {
      const t = a.truppen[id] as Truppe;
      return {
        ort: t[T.ort] as number,
        menschen: t[T.menschen] as number,
        vorrat: (t[T.vorrat] as number) / 100,
        orga: (t[T.orga] as number) / 100,
        fahrzeuge: t[T.fahrzeuge] as number,
        panzer: t[T.panzer] as number,
      };
    }),
    feind,
    feindlich: (i) => seiten[besitz[i] as number] === FEIND,
    ...{ plan: 0, haltung: 1, art: 0 },
    guete: a.guete[ich] ?? 40,
    gueteFeind: a.guete[wem] ?? 40,
    km: (p, q) => n.km(p, q),
  });
  let nass = 0;
  for (const [, weg] of l) {
    const von = weg.at(-2) as number;
    const e = n.kante(von, ziel);
    if (e >= 0 && (k.fluss[von] as number) & (1 << e)) nass++;
  }
  return { ...m, fluss: nass / l.length, anmarsch };
}
const stundenText = (h: number) => (h === 1 ? "einer Stunde" : h < 48 ? `${h} Stunden` : `${Math.round(h / 24)} Tagen`);
const wann = ([x, y]: [number, number]) =>
  stundenText(x) === stundenText(y) ? stundenText(y) : y < 48 ? `${x} bis ${stundenText(y)}` : `${stundenText(x)} bis ${stundenText(y)}`;
export const uhr = (a: Pick<Ansicht, "zeit">, stunde: number) => {
  const d = spieldatum(a.zeit.start, stunde);
  return `${datumKurz(d)}, ${uhrzeit(d)}`;
};
const hundert = (x: number) => Math.round(x * 100);
/** Die Vorschau in Worten, zuerst worum es geht */
export function marschtext({ k, a }: Pick<Bild, "k" | "a">, m: Marschbild, w: Marschwunsch): string[] {
  const ort = wo(k, m.ziel);
  const l = [w.abloesen ? `Ablösung bei ${ort}` : m.feind ? `Angriff auf ${ort}` : `Marsch nach ${ort}`];
  if (m.grund) return [...l, m.grund];
  if (m.dabei + m.see < m.alle) l.push(`Nur ${m.dabei + m.see} von ${m.alle} Brigaden können hin`);
  if (m.dabei) {
    const sofort = m.stunden[1] === 0;
    if (!m.feind) l.push(sofort ? "Sie stehen schon dort" : `Ankunft in ${wann(m.stunden)}`);
    else if (w.um !== undefined) {
      const spaet = w.um - a.zeit.stunde < m.stunden[1];
      l.push(`Beginnt am ${uhr(a, w.um)}${spaet ? `. Die Letzten sind erst in ${stundenText(m.stunden[1])} da` : ""}`);
    } else if (w.zusammen) l.push(sofort ? "Alle stehen bereit" : `Alle bereit in ${stundenText(m.stunden[1])}`);
    else l.push(sofort ? "Beginnt sofort" : `Beginnt in ${wann(m.stunden)}`);
    if (m.feind && m.seiten > 1) l.push(`Aus ${m.seiten} Richtungen${w.zusammen ? ", alle zugleich" : ""}`);
  }
  if (m.see) l.push(`${m.see === m.alle ? "Kein Landweg: Sie" : `${m.see} davon`} fahren über See, wenn Schiffe frei sind`);
  if (m.feind)
    l.push(
      m.gegner !== null ? `Dort gemeldet: etwa ${m.gegner === 1 ? "1 Brigade" : `${m.gegner} Brigaden`}` : "Dort ist kein Gegner gemeldet",
    );
  if (m.tief) l.push("Liegt hinter der Front, sie müssen sich erst durchkämpfen");
  if (m.aussicht)
    l.push(
      `Aussicht ${hundert(m.aussicht.von)} bis ${hundert(m.aussicht.bis)} %, dass es binnen ${spiel.aussicht.hand.tage} Tagen gelingt`,
    );
  if (w.abloesen)
    l.push(
      `Zurück geh${m.muede.length === 1 ? "t eine Brigade" : `en ${m.muede.length} Brigaden`} mit ${m.muede.length > 1 && m.muede[0] !== m.muede.at(-1) ? `${m.muede[0]} bis ` : ""}${m.muede.at(-1)} % Kampffähigkeit`,
    );
  return l;
}
/** Wege der Vorschau für die Karte, gleiche nur einmal */
export function bildwege(k: Karte, m: Marschbild): Weg[] {
  const l = new Map<string, Weg>();
  for (const weg of m.wege.values()) {
    const key = weg.join();
    if (weg.length < 2 || l.has(key)) continue;
    l.set(key, { punkte: weg.map((i) => punkt(breite(k, i), laenge(k, i))), art: m.feind ? "angriff" : "marsch", vorschau: true });
    if (l.size >= 40) break;
  }
  return [...l.values()];
}

export type Truppenbefehlsart =
  "bewegen" | "wegpunkt" | "gemeinsam" | "stuetzen" | "abloesen" | "halten" | "halt" | "zurueckziehen" | "general" | "merken" | "mehr";
export interface Truppenbefehl {
  art: Truppenbefehlsart;
  name: string;
  taste: string;
  /** Warum er gerade nicht geht */
  grund?: string;
}
/** Befehle für genau diese Brigaden. Was nicht geht, steht mit dem Grund da. */
export function truppenbefehle({ k, a, seiten }: Bild, ids: readonly number[]): Truppenbefehl[] {
  const l = ids.flatMap((n) => (a.truppen[n] ? [a.truppen[n]] : []));
  if (!l.length) return [];
  const bereit = l.some((t) => marschbereit(t, a.zeit.stunde));
  const krieg = seiten.includes(FEIND);
  const vorn = l.some((t) => amFeind(k, a, seiten, t[T.ort] as number));
  const unterwegs = l.some((t) => (t[T.ziel] as number) >= 0);
  const fest = "Diese Brigaden können gerade nicht marschieren.";
  const b = (art: Truppenbefehlsart, name: string, taste: string, grund = ""): Truppenbefehl => ({
    ...{ art, name, taste },
    ...(grund ? { grund } : {}),
  });
  const kampf = !krieg ? "Angreifen geht nur im Krieg." : bereit ? "" : fest;
  return [
    b("bewegen", "Bewegen", "B", bereit ? "" : fest),
    b("gemeinsam", "Gemeinsam", "G", kampf || (l.length < 2 ? "Gemeinsam angreifen können erst zwei Brigaden." : "")),
    b("wegpunkt", "Wegpunkt", "W", unterwegs ? "" : "Sie sind nirgendwohin unterwegs. Beginne mit „Bewegen“."),
    b("stuetzen", "Stützen", "S", kampf || (vorn ? "" : "Dafür müssen sie direkt am Gegner stehen.")),
    b("abloesen", "Ablösen", "L", bereit ? "" : fest),
    b("halten", "Halten", "H"),
    b("halt", "Stopp", "X", unterwegs ? "" : "Sie sind nirgendwohin unterwegs."),
    b("zurueckziehen", "Zurück", "Z", vorn ? "" : "Sie stehen nicht an der Front."),
    b("general", "General", "E", l.some((t) => t[T.hand]) ? "" : "Der General führt sie schon."),
    b("merken", "Merken", "K"),
    b("mehr", "Mehr", "M"),
  ];
}
