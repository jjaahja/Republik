/** Die beiden teuren Schritte: Flächenanteile und Bodenbedeckung. Ergebnis liegt danach in .daten und wird wiederverwendet. */
import { cellToLatLng } from "h3-js";
import { einmal, verteilt } from "./gemeinsam.ts";

type Zaehler = Record<string, Record<number, number>>;
const vereine = (l: Zaehler[]) => {
  const r: Zaehler = {};
  for (const t of l)
    for (const [z, e] of Object.entries(t)) {
      const s = (r[z] ??= {});
      for (const [k, x] of Object.entries(e)) s[Number(k)] = (s[Number(k)] ?? 0) + x;
    }
  return r;
};
const flaeche = await einmal("flaeche", async () => vereine(await verteilt<Zaehler>("./thread-flaeche.ts", null)));
console.log(`${Object.keys(flaeche).length} Zellen mit Land`);

await einmal("boden", async () => {
  const kacheln = new Set<string>();
  const hoehen = new Set<string>();
  for (const z of Object.keys(flaeche)) {
    const [b, l] = cellToLatLng(z);
    for (const [db, dl] of [
      [0, 0],
      [0.25, 0.4],
      [-0.25, 0.4],
      [0.25, -0.4],
      [-0.25, -0.4],
    ] as const) {
      const lat = Math.max(-84, Math.min(84, b + db));
      const lng = ((l + dl + 540) % 360) - 180;
      const kb = Math.floor(lat / 3) * 3;
      const kl = Math.floor(lng / 3) * 3;
      const zwei = (x: number, s: number) => String(Math.abs(x)).padStart(s, "0");
      if (kb < 84) kacheln.add(`${kb < 0 ? "S" : "N"}${zwei(kb, 2)}${kl < 0 ? "W" : "E"}${zwei(kl, 3)}`);
      const s = Math.sin((lat * Math.PI) / 180);
      const y = Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 64);
      hoehen.add(`${Math.floor(((lng + 180) / 360) * 64)},${y}`);
    }
  }
  console.log(`${kacheln.size} Bodenkacheln, ${hoehen.size} Höhenkacheln`);
  const t = await verteilt<{ boden: Zaehler; hoehe: Record<string, [number, number, number]>; fehlend: string[] }>("./thread-boden.ts", {
    kacheln: [...kacheln],
    hoehen: [...hoehen].map((x) => x.split(",").map(Number)),
  });
  const fehlend = t.flatMap((x) => x.fehlend);
  console.log(`Ohne Bodendaten: ${fehlend.length}`, fehlend.filter((x) => !x.includes("404")).slice(0, 5));
  const hoehe: Record<string, [number, number]> = {};
  const summe: Record<string, [number, number, number]> = {};
  for (const x of t)
    for (const [z, e] of Object.entries(x.hoehe)) {
      const s = (summe[z] ??= [0, 0, 0]);
      for (const k of [0, 1, 2] as const) s[k] += e[k];
    }
  for (const [z, [n, a, q]] of Object.entries(summe))
    if (flaeche[z]) hoehe[z] = [Math.round(a / n), Math.round(Math.sqrt(Math.max(0, q / n - (a / n) ** 2)))];
  const boden = vereine(t.map((x) => x.boden));
  for (const z of Object.keys(boden)) if (!flaeche[z]) delete boden[z];
  return { boden, hoehe };
});
