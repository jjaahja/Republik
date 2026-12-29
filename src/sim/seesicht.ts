/** Was ein Staat vom Geschehen auf See weiß. Fremde U-Boote erscheinen nur, solange sie entdeckt sind. */
import { streu } from "./basis.ts";
import type { Lage } from "./lage.ts";
import { landungsplatz } from "./landung.ts";
import { einfuhranteil, einfuhrausfall, gesperrteEngen, handel } from "./seewege.ts";
import type { Ansicht } from "./sicht.ts";
import type { Flotte, Schiffe } from "./zustand.ts";

export type FlotteSicht = Omit<Flotte, "id" | "staat" | "bekannt">;
/** Fremde Schiffe an einem Ort: Seezone, Hafenzelle oder -1, Staat, dann Schiffe je Klasse. Verbündete genau, alle anderen geschätzt. */
export type FremdeFlotte = [number, number, number, number, number, number, number, number];
export interface SeeSicht {
  seestab: boolean;
  sperren: boolean;
  kaper: boolean;
  /** Seehandel heute und die geglättete Einfuhr, in Prozent des Üblichen */
  handel: number;
  einfuhr: number;
  /** Anteil der Rüstung, der von Einfuhr über See abhängt, und was davon gerade fehlt, in Prozent */
  anteil: number;
  ausfall: number;
  versenkt: number[];
  /** So viele Brigaden können noch landen */
  platz: number;
  /** Engstellen: 0 frei, 1 für uns gesperrt, 2 nur für unsere Kriegsschiffe */
  engen: number[];
  /** Durchfahrten in Prozent des Üblichen */
  durchfahrt: number[];
  /** Eigene Handelswege: Seezonen vom Hafen weg, Anteil am Handel und was ankommt, in Prozent */
  wege: [number[], number, number][];
  /** Seehandel unserer Kriegsgegner, auf zehn Prozent geschätzt, dazu ihr Einfuhranteil */
  gegner: [number, number, number][];
  /** Eigene und verbündete Brückenköpfe */
  koepfe: number[];
}
const p = (x: number) => Math.round(x * 100);

export function seesicht(l: Lage, a: Ansicht, ich: number, bekannt: (zelle: number) => boolean) {
  const { z, r } = l;
  const { k, see, c } = r;
  const st = l.staat(ich);
  const freund = (s: number) => l.freund[ich * l.S + s] === 1;
  const kuestenstaat = see.haefen.some((h) => z.besitz[h] === ich);

  const alle = gesperrteEngen(l, ich, false);
  const krieg = gesperrteEngen(l, ich, true);
  const { wege } = handel(l, ich);
  const gewicht = wege.reduce((x, w) => x + w.gewicht, 0) || 1;
  a.see = {
    seestab: st.seestab,
    sperren: st.sperren,
    kaper: st.kaper,
    handel: p(st.handel),
    einfuhr: p(st.einfuhr),
    anteil: p(einfuhranteil(l, ich)),
    ausfall: p(einfuhrausfall(l, ich)),
    versenkt: st.versenkt,
    platz: kuestenstaat ? landungsplatz(l, ich) : 0,
    engen: k.engen.map((_, i) => (alle[i] ? 1 : krieg[i] ? 2 : 0)),
    durchfahrt: z.durchfahrt,
    wege: wege.map((w) => [w.weg, p(w.gewicht / gewicht), p(w.an)]),
    gegner: k.staaten.flatMap((_, s) =>
      l.verfeindet(ich, s) && einfuhranteil(l, s)
        ? [[s, Math.round(l.staat(s).handel * 10) * 10, p(einfuhranteil(l, s))] as [number, number, number]]
        : [],
    ),
    koepfe: z.koepfe.filter((x) => freund(x[0])).map((x) => x[1]),
  };

  // Wohin sehen wir? Eigene Schiffe, eigene Küste, Flugzeuge in Reichweite, dazu alles, was Verbündete sehen
  const gesehen = new Uint8Array(see.n);
  for (const f of z.flotten) if (f.zone >= 0 && freund(f.staat)) gesehen[f.zone] = 1;
  for (const i of see.kueste) if (freund(z.besitz[i] as number)) gesehen[k.seezone[i] as number] = 1;
  const plaetze = new Set<number>();
  for (const g of z.geschwader) if (g.zahl && freund(g.staat)) plaetze.add(g.ort);
  for (const ort of plaetze) for (const zone of see.zonenAb(ort)) gesehen[zone] = 1;

  const tag = Math.floor(z.stunde / 24);
  for (const { id, staat, bekannt: entdeckt, ...f } of z.flotten) {
    if (staat === ich) {
      a.flotten[id] = f;
      continue;
    }
    const verbuendet = freund(staat);
    const imHafen = f.zone < 0;
    if (!verbuendet && (imHafen ? !bekannt(f.hafen) : !gesehen[f.zone])) continue;
    const zone = imHafen ? (k.seezone[f.hafen] as number) : f.zone;
    const fehler = verbuendet ? 1 : 1 + (streu(id, ich, tag) - 0.5) * 4 * c.aufklaerung.fehlerNah;
    const da = f.schiffe.map((n, i) => {
      const summe = n + (imHafen ? (f.dock[i] as number) : 0);
      if (i === 3 && !verbuendet && !imHafen && entdeckt <= z.stunde) return 0;
      return summe ? Math.max(1, Math.round(summe * fehler)) : 0;
    }) as Schiffe;
    if (!da.some((n) => n)) continue;
    const key = `${imHafen ? `h${f.hafen}` : zone}:${staat}`;
    const x = (a.fremdeFlotten[key] ??= [zone, imHafen ? f.hafen : -1, staat, 0, 0, 0, 0, 0]);
    da.forEach((n, i) => {
      x[3 + i] = (x[3 + i] as number) + n;
    });
  }
  for (const zone of new Set([...Object.keys(z.see), ...Object.keys(z.gefahr)])) {
    const x = z.see[zone]?.find((y) => y[0] === ich);
    const g = z.gefahr[zone] ?? 0;
    if (x || g > 4) a.meer[zone] = [x?.[1] ?? 0, x?.[2] ?? 0, g];
  }
  z.versenkungen.forEach((x) => {
    if (z.stunde - x[1] >= l.r.c.see.meldenStunden || (!freund(x[2]) && !freund(x[4]))) return;
    const key = `${x[0]}:${x[1]}:${x[2]}:${x[3]}`;
    const alt = a.versenkungen[key];
    a.versenkungen[key] = [x[0], x[1], x[2], x[3], (alt?.[4] ?? 0) + 1];
  });
}
