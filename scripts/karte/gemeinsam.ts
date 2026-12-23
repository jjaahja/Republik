import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

export const DATEN = fileURLToPath(new URL("../../.daten/", import.meta.url));
export const ZIEL = fileURLToPath(new URL("../../public/karte/", import.meta.url));
export type Punkt = [number, number];
/** Die benutzten Eigenschaften aus Natural Earth, je nach Datei klein oder groß geschrieben */
interface Eigenschaften {
  adm0_a3: string;
  region: string | null;
  name: string | null;
  name_de: string | null;
  type: string;
  expressway: number;
  mult_track: number;
  electric: number;
  scalerank: number;
  ADM0_A3: string;
  SOV_A3: string;
  TYPE: string;
  ADMIN: string;
  SOVEREIGNT: string;
  ISO_A3_EH: string;
  NAME: string;
  NAME_DE: string;
  FEATURECLA: string;
  POP_EST: number;
  POP_YEAR: number;
  POP_MAX: number;
  GDP_MD: number;
  GDP_YEAR: number;
  LABEL_X: number;
  LABEL_Y: number;
}
export interface Merkmal {
  properties: Eigenschaften;
  geometry: { type: string; coordinates: unknown };
}
export const merkmale = (name: string): Merkmal[] =>
  (JSON.parse(readFileSync(`${DATEN}${name}.geojson`, "utf8")) as { features: Merkmal[] }).features.filter((f) => f.geometry);
/** Polygone als Listen von Ringen, Länge vor Breite */
export const polygone = (m: Merkmal): Punkt[][][] =>
  (m.geometry.type === "Polygon" ? [m.geometry.coordinates] : m.geometry.coordinates) as Punkt[][][];
export const linien = (m: Merkmal): Punkt[][] =>
  (m.geometry.type === "LineString" ? [m.geometry.coordinates] : m.geometry.coordinates) as Punkt[][];

/** Rechnet etwas Teures nur einmal und merkt sich das Ergebnis in .daten */
export async function einmal<T>(name: string, rechne: () => Promise<T> | T): Promise<T> {
  const pfad = `${DATEN}zwischen-${name}.json`;
  if (existsSync(pfad)) return JSON.parse(readFileSync(pfad, "utf8")) as T;
  const t = performance.now();
  const r = await rechne();
  writeFileSync(pfad, JSON.stringify(r));
  console.log(`${name}: ${((performance.now() - t) / 1000).toFixed(0)} s`);
  return r;
}
/** Verteilt Arbeit reihum auf Threads. Jeder Thread bekommt `daten` und seine Nummer. */
export const verteilt = <T>(skript: string, daten: unknown, n = 4): Promise<T[]> =>
  Promise.all(
    Array.from(
      { length: n },
      (_, i) =>
        new Promise<T>((ok, nein) => {
          const w = new Worker(new URL(skript, import.meta.url), { workerData: { daten, i, n } });
          w.once("message", ok);
          w.once("error", nein);
        }),
    ),
  );
