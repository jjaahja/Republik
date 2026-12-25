/** Was seit dem letzten Blick auf die Partie geschehen ist. Rechnet nur mit der eigenen Sicht. */
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht, Meldung } from "../sim/index.ts";
import { besitzVon, staatNr } from "./lage.ts";

/** Stand beim letzten Besuch. Liegt nur auf diesem Gerät. */
export interface Besuch {
  staat: string;
  stunde: number;
  zellen: number;
  gefallen: number;
  meldung: number;
}
export function standVon(k: Karte, a: Ansicht): Besuch | null {
  const ich = staatNr(k, a.ich.staat);
  if (ich < 0 || !a.heer || !a.ich.staat) return null;
  let zellen = 0;
  for (let i = 0; i < k.n; i++) if (besitzVon(k, a, i) === ich) zellen++;
  const meldung = Math.max(0, ...Object.keys(a.meldungen).map(Number));
  return { staat: a.ich.staat, stunde: a.zeit.stunde, zellen, gefallen: a.heer.gefallen, meldung };
}
/** Gespeichertes prüfen: Es kann von einer anderen Partie, einem anderen Staat oder aus einer alten Fassung stammen */
export function leseBesuch(text: string | null, jetzt: Besuch): Besuch | null {
  try {
    const x = JSON.parse(text ?? "null") as Besuch | null;
    const zahlen = x && [x.stunde, x.zellen, x.gefallen, x.meldung].every((y) => Number.isSafeInteger(y) && y >= 0);
    return x && zahlen && x.staat === jetzt.staat && x.stunde <= jetzt.stunde && x.meldung <= jetzt.meldung ? x : null;
  } catch {
    return null;
  }
}
export const langeWeg = (alt: Besuch, stunde: number, abend: boolean) =>
  stunde - alt.stunde >= (spiel.lagebericht.abStunden[abend ? 1 : 0] as number);

/** Krieg und Diplomatie zuerst, dann Kämpfe, dann der Rest. Gezeigt wird in zeitlicher Folge. */
const RANG: Record<Meldung["art"], number> = { krieg: 0, diplomatie: 1, kampf: 2, luft: 3, see: 3, ruestung: 4 };
export function wichtigeMeldungen(a: Pick<Ansicht, "meldungen">, alt: Besuch): Meldung[] {
  return Object.values(a.meldungen)
    .filter((m) => m.id > alt.meldung)
    .sort((x, y) => RANG[x.art] - RANG[y.art] || y.id - x.id)
    .slice(0, spiel.lagebericht.meldungen)
    .sort((x, y) => y.id - x.id);
}
