/** Einziger Weg, auf dem Spieldaten den Server verlassen. Was hier nicht steht, sieht niemand. */
import { artVon, sichtfeld, sichtungen } from "./aufklaerung.ts";
import { Spielfehler } from "./basis.ts";
import { aufstellbar } from "./befehle.ts";
import type { Lage } from "./lage.ts";
import { sollVon } from "./nachschub.ts";
import { produktion, ruestungProTag } from "./ruestung.ts";
import { type Stand, werte } from "./wertung.ts";
import {
  AUF_SEE,
  type Angebot,
  type Armee,
  type Krieg,
  leer,
  type Material,
  type Meldung,
  type Ultimatum,
  type Vorlage,
} from "./zustand.ts";

/**
 * Eigene Brigade als Zeile, Anteile in Prozent:
 * Ort, nächste Zelle, letztes Ziel (je -1), Armee, Vorlage, Soldaten, Ausrüstung, Fahrzeuge, Panzer, Geschütze, Granaten,
 * Kampffähigkeit, Stellung, Vorrat, Nachschub, Lage (0 normal, 1 Rückzug, 2 auf See), Art, bereit ab, von Hand, im Gefecht
 */
export type Truppe = number[];
export const T = {
  ort: 0,
  naechste: 1,
  ziel: 2,
  armee: 3,
  vorlage: 4,
  menschen: 5,
  ausruestung: 6,
  fahrzeuge: 7,
  panzer: 8,
  geschuetze: 9,
  granaten: 10,
  orga: 11,
  grab: 12,
  vorrat: 13,
  versorgt: 14,
  lage: 15,
  art: 16,
  bereit: 17,
  hand: 18,
  kampf: 19,
} as const;
/** Fremde Truppen je Zelle und Staat: Zelle, Staat, Brigaden, Soldaten, Art, gesehen in Spielstunde. Verbündete genau, alle anderen geschätzt. */
export type Fremde = [number, number, number, number, number, number];

export interface HeerSicht {
  reserve: number;
  ausbildung: [number, number][];
  lager: Material;
  /** Sollbestand aller Brigaden, dazu was die Truppe hat */
  soll: Material;
  truppe: Material;
  menschen: number;
  menschenSoll: number;
  linien: Material;
  anlauf: Material;
  proTag: Material;
  etatProTag: number;
  wirtschaft: number;
  aushebung: number;
  rekrutenProTag: number;
  stab: boolean;
  vertretung: boolean;
  vorlagen: Vorlage[];
  aufstellbar: number;
  gefallen: number;
  verloren: Material;
  verbraucht: Material;
  kapituliert: boolean;
}
export type ArmeeSicht = Omit<Armee, "staat" | "id">;
export interface Ansicht {
  zeit: { start: string; stunde: number; ende: number; art: string };
  ich: { id: string; name: string; staat: string | null };
  spieler: { id: string; name: string; staat: string | null; punkte: number | null }[];
  /** Zellen, die nicht mehr ihrem Staat vom Kartenstart gehören */
  besitz: Record<string, number>;
  truppen: Record<string, Truppe>;
  fremde: Record<string, Fremde>;
  armeen: Record<string, ArmeeSicht>;
  heer: HeerSicht | null;
  welt: {
    kriege: Omit<Krieg, "bewegung">[];
    pakte: [number, number, number][];
    ultimaten: Ultimatum[];
    ruhe: [number, number, number][];
    kapituliert: number[];
  };
  /** Nur, was den eigenen Staat betrifft */
  durchmarsch: { wir: number[]; uns: number[] };
  angebote: Angebot[];
  meldungen: Record<string, Meldung>;
  wertung: Stand[];
}

const p = (x: number) => Math.round(x * 100);

export function sicht(l: Lage, id: string): Ansicht {
  const { z } = l;
  const { k, nr } = l.r;
  const s = z.spieler[id];
  if (!s) throw new Spielfehler("Unbekannter Spieler.");
  const ich = s.staat === null ? -1 : (nr.get(s.staat) ?? -1);
  const vorbei = z.stunde >= z.ende;

  const besitz: Ansicht["besitz"] = {};
  for (let i = 0; i < k.n; i++) if (z.besitz[i] !== k.kontrolle[i]) besitz[i] = z.besitz[i] as number;

  const gefuehrt = new Map<number, Stand>();
  for (const x of Object.values(z.spieler)) {
    const n = x.staat === null ? undefined : nr.get(x.staat);
    if (n !== undefined && !gefuehrt.has(n)) gefuehrt.set(n, werte(l, n, vorbei || n === ich));
  }
  const a: Ansicht = {
    zeit: { start: z.start, stunde: z.stunde, ende: z.ende, art: z.art },
    ich: { id: s.id, name: s.name, staat: s.staat },
    spieler: Object.values(z.spieler).map((x) => ({
      id: x.id,
      name: x.name,
      staat: x.staat,
      punkte: x.staat === null ? null : (gefuehrt.get(nr.get(x.staat) ?? -1)?.punkte ?? null),
    })),
    besitz,
    truppen: {},
    fremde: {},
    armeen: {},
    heer: null,
    welt: {
      kriege: z.kriege.map(({ bewegung: _, ...w }) => w),
      pakte: z.pakte,
      ultimaten: z.ultimaten,
      ruhe: z.ruhe,
      kapituliert: z.staaten.flatMap((x, i) => (x.kapituliert ? [i] : [])),
    },
    durchmarsch: { wir: [], uns: [] },
    angebote: [],
    meldungen: {},
    wertung: [...gefuehrt.values()].sort((x, y) => y.punkte - x.punkte || x.staat - y.staat),
  };
  if (ich < 0) return a;

  const st = l.staat(ich);
  a.durchmarsch = {
    wir: z.durchmarsch.filter((x) => x[1] === ich).map((x) => x[0]),
    uns: z.durchmarsch.filter((x) => x[0] === ich).map((x) => x[1]),
  };
  a.angebote = z.angebote.filter((x) => x.von === ich || x.an === ich);
  for (const m of st.meldungen) a.meldungen[m.id] = m;
  for (const x of z.armeen)
    if (x.staat === ich) {
      const { staat: _s, id: nummer, ...rest } = x;
      a.armeen[nummer] = { ...rest, plan: Math.round(rest.plan * 50) / 50 };
    }

  const will = leer();
  const hat = leer();
  let menschen = 0;
  let menschenSoll = 0;
  for (const b of l.jeStaat[ich] ?? []) {
    const w = sollVon(l, b);
    menschen += b.menschen;
    menschenSoll += w.menschen;
    for (let i = 0; i < 5; i++) {
      will[i] = (will[i] as number) + (w.mat[i] as number);
      hat[i] = (hat[i] as number) + (b.mat[i] as number);
    }
    a.truppen[b.id] = [
      b.ort,
      b.weg[0] ?? -1,
      b.weg.at(-1) ?? -1,
      b.armee,
      b.vorlage,
      b.menschen,
      ...b.mat,
      p(b.orga),
      p(b.grab),
      p(b.vorrat),
      p(b.versorgt),
      b.lage,
      artVon(b),
      b.bereit > z.stunde ? b.bereit : 0,
      b.hand,
      b.kampf === z.stunde && z.stunde > 0 ? 1 : 0,
    ];
  }
  a.heer = {
    reserve: st.reserve,
    ausbildung: st.ausbildung,
    lager: st.lager,
    soll: will,
    truppe: hat,
    menschen,
    menschenSoll,
    linien: st.linien,
    anlauf: st.anlauf,
    proTag: produktion(l, ich).map((x) => Math.round(x * 100) / 100) as Material,
    etatProTag: Math.round(ruestungProTag(l, ich) * 100) / 100,
    wirtschaft: st.wirtschaft,
    aushebung: st.aushebung,
    rekrutenProTag: Math.round(((l.zaehlung().bev[ich] as number) / 1e6) * (l.r.c.menschen.aushebung[st.aushebung] ?? 0)),
    stab: st.stab,
    vertretung: st.vertretung,
    vorlagen: st.vorlagen,
    aufstellbar: aufstellbar(l, ich),
    gefallen: st.gefallen,
    verloren: st.bilanz.verloren,
    verbraucht: st.bilanz.verbraucht,
    kapituliert: st.kapituliert,
  };

  const feld = sichtfeld(l, ich);
  for (const [i, x] of Object.entries(st.sichtungen))
    if (!feld[Number(i)]) a.fremde[`${i}:${x[1]}`] = [Number(i), x[1], x[2], x[3], 0, x[0]];
  for (const x of sichtungen(l, ich, feld)) a.fremde[`${x[0]}:${x[1]}`] = [...x, z.stunde - (z.stunde % 24)];
  // Verbündete teilen ihr Lagebild
  for (const b of z.brigaden) {
    if (b.staat === ich || !l.freund[ich * l.S + b.staat] || b.lage === AUF_SEE || b.menschen <= 0) continue;
    const key = `${b.ort}:${b.staat}`;
    let x = a.fremde[key];
    if (!x) a.fremde[key] = x = [b.ort, b.staat, 0, 0, 0, z.stunde - (z.stunde % 24)];
    x[2]++;
    x[3] += b.menschen;
    x[4] = Math.max(x[4], artVon(b));
  }
  return a;
}
