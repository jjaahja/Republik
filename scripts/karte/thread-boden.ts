/** Bodenbedeckung (ESA WorldCover 2021) und Höhe (Terrain Tiles) je Zelle. Liest nur die kleinsten Übersichten. */
import { parentPort, workerData } from "node:worker_threads";
import { fromUrl } from "geotiff";
import { latLngToCell } from "h3-js";
import sharp from "sharp";

const { daten, i, n } = workerData as { daten: { kacheln: string[]; hoehen: [number, number][] }; i: number; n: number };
const boden: Record<string, Record<number, number>> = {};
const hoehe: Record<string, [number, number, number]> = {};
const fehlend: string[] = [];

async function mitVersuchen<T>(f: () => Promise<T>): Promise<T> {
  for (let k = 0; ; k++)
    try {
      return await f();
    } catch (e) {
      if (k >= 4 || /404|403/.test(String(e))) throw e;
      await new Promise((ok) => setTimeout(ok, 500 * 2 ** k));
    }
}
async function bodenKachel(name: string) {
  const b = Number(name.slice(1, 3)) * (name[0] === "S" ? -1 : 1);
  const l = Number(name.slice(4, 7)) * (name[3] === "W" ? -1 : 1);
  const url = `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${name}_Map.tif`;
  try {
    await mitVersuchen(async () => {
      const g = await fromUrl(url);
      const bild = await g.getImage((await g.getImageCount()) - 1);
      const w = bild.getWidth();
      const h = bild.getHeight();
      const d = (await bild.readRasters())[0] as unknown as Uint8Array;
      for (let y = 2; y < h; y += 4)
        for (let x = 2; x < w; x += 4) {
          const k = d[y * w + x] ?? 0;
          if (!k) continue;
          const z = latLngToCell(b + 3 - (y / h) * 3, l + (x / w) * 3, 4);
          const e = (boden[z] ??= {});
          e[k] = (e[k] ?? 0) + 1;
        }
    });
  } catch (e) {
    fehlend.push(`${name}: ${String(e).slice(0, 80)}`);
  }
}
const Z = 6;
async function hoehenKachel([x, y]: [number, number]) {
  const px = await mitVersuchen(async () => {
    const r = await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${Z}/${x}/${y}.png`);
    if (!r.ok) throw new Error(String(r.status));
    return sharp(Buffer.from(await r.arrayBuffer()))
      .removeAlpha()
      .raw()
      .toBuffer();
  });
  const g = 256 * 2 ** Z;
  for (let v = 1; v < 256; v += 2)
    for (let u = 1; u < 256; u += 2) {
      const o = (v * 256 + u) * 3;
      const m = (px[o] as number) * 256 + (px[o + 1] as number) + (px[o + 2] as number) / 256 - 32768;
      if (m <= -100) continue;
      const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y * 256 + v)) / g))) * 180) / Math.PI;
      const e = (hoehe[latLngToCell(lat, ((x * 256 + u) / g) * 360 - 180, 4)] ??= [0, 0, 0]);
      e[0]++;
      e[1] += m;
      e[2] += m * m;
    }
}
const reihe = [
  ...daten.kacheln.filter((_, k) => k % n === i).map((k) => () => bodenKachel(k)),
  ...daten.hoehen.filter((_, k) => k % n === i).map((k) => () => hoehenKachel(k)),
];
await Promise.all(
  Array.from({ length: 10 }, async () => {
    for (let f = reihe.pop(); f; f = reihe.pop()) await f();
  }),
);
parentPort?.postMessage({ boden, hoehe, fehlend });
