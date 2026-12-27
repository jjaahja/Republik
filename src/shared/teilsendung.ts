/** Teilsendungen: Der Server schickt nur, was sich geändert hat, der Browser setzt es wieder zusammen. */
import type { Ansicht } from "../sim/index.ts";

/** Diese Abschnitte sind Verzeichnisse und werden je Eintrag verglichen, alle anderen als Ganzes. */
export const VERZEICHNISSE = [
  "besitz",
  "recht",
  "besatzung",
  "bewegt",
  "ausbau",
  "truppen",
  "wege",
  "fremde",
  "armeen",
  "linien",
  "fronten",
  "fuehrung",
  "berichte",
  "operationen",
  "partner",
  "kessel",
  "gefechte",
  "verlaeufe",
  "kurven",
  "meldungen",
  "geschwader",
  "stellungen",
  "fremdeLuft",
  "himmel",
  "schaeden",
  "einschlaege",
  "flotten",
  "fremdeFlotten",
  "meer",
  "versenkungen",
] as const;
type Verzeichnis = (typeof VERZEICHNISSE)[number];
/** Einträge, die es nicht mehr gibt */
export type Weg = Partial<Record<Verzeichnis, string[]>>;
const istVerzeichnis = (k: string): k is Verzeichnis => (VERZEICHNISSE as readonly string[]).includes(k);

/** Merkt sich, was ein Browser zuletzt bekommen hat. */
export class Merker {
  private ganz = new Map<string, string>();
  private einzeln = new Map<string, Map<string, string>>();
  vergleiche(a: Ansicht): { voll: boolean; d: Partial<Ansicht>; weg?: Weg } {
    const voll = !this.ganz.size;
    const d: Record<string, unknown> = {};
    const weg: Weg = {};
    for (const [k, wert] of Object.entries(a)) {
      if (!istVerzeichnis(k)) {
        const text = JSON.stringify(wert);
        if (this.ganz.get(k) === text) continue;
        this.ganz.set(k, text);
        d[k] = wert;
        continue;
      }
      let alt = this.einzeln.get(k);
      if (!alt) {
        alt = new Map();
        this.einzeln.set(k, alt);
      }
      const eintraege = wert as Record<string, unknown>;
      const neu: Record<string, unknown> = {};
      let n = 0;
      for (const id in eintraege) {
        const text = JSON.stringify(eintraege[id]);
        if (alt.get(id) === text) continue;
        alt.set(id, text);
        neu[id] = eintraege[id];
        n++;
      }
      if (n || voll) d[k] = neu;
      const fort: string[] = [];
      for (const id of alt.keys()) if (!(id in eintraege)) fort.push(id);
      for (const id of fort) alt.delete(id);
      if (fort.length) weg[k] = fort;
    }
    return { voll, d: d as Partial<Ansicht>, ...(Object.keys(weg).length ? { weg } : {}) };
  }
}

/** Unveränderte Abschnitte behalten ihre Identität, damit die Oberfläche nur Neues zeichnet. */
export function setzeZusammen(alt: Ansicht | null, n: { voll: boolean; d: Partial<Ansicht>; weg?: Weg | undefined }): Ansicht {
  if (n.voll || !alt) return n.d as Ansicht;
  const a: Record<string, unknown> = { ...alt };
  for (const [k, wert] of Object.entries(n.d)) a[k] = istVerzeichnis(k) ? { ...alt[k], ...(wert as object) } : wert;
  for (const [k, ids] of Object.entries(n.weg ?? {})) {
    const e = { ...(a[k] as Record<string, unknown>) };
    for (const id of ids) delete e[id];
    a[k] = e;
  }
  return a as unknown as Ansicht;
}
