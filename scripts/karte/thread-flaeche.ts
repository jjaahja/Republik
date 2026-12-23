/** Welcher Verwaltungsbezirk hat welchen Anteil an jeder Zelle? Gezählt über feine Unterzellen (Auflösung 6, 49 je Zelle). */
import { parentPort, workerData } from "node:worker_threads";
import { cellToParent, polygonToCells } from "h3-js";
import { merkmale, polygone } from "./gemeinsam.ts";

const { i, n } = workerData as { i: number; n: number };
const r: Record<string, Record<number, number>> = {};
// Große Flächen zuerst verteilen, damit alle Threads ähnlich lange rechnen
const teile = merkmale("ne_10m_admin_1_states_provinces")
  .flatMap((m, nr) => (m.properties.adm0_a3 === "ATA" ? [] : polygone(m).map((p) => ({ nr, p, punkte: p[0]?.length ?? 0 }))))
  .sort((a, b) => b.punkte - a.punkte);
for (let k = i; k < teile.length; k += n) {
  const { nr, p } = teile[k] as (typeof teile)[number];
  for (const fein of polygonToCells(p, 6, true)) {
    const z = cellToParent(fein, 4);
    const e = (r[z] ??= {});
    e[nr] = (e[nr] ?? 0) + 1;
  }
}
parentPort?.postMessage(r);
