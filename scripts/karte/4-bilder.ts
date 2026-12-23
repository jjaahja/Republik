/**
 * Baut die Texturen des Globus: eine Landmaske für glatte Küsten und ein Graustufenbild, das an Land die Schattierung
 * der Berge und im Wasser die Tiefe samt Meeresboden enthält. Die Farben setzt erst der Schattierer.
 */
import { mkdirSync, statSync } from "node:fs";
import sharp, { type Sharp } from "sharp";
import { DATEN, merkmale, polygone, ZIEL } from "./gemeinsam.ts";

mkdirSync(ZIEL, { recursive: true });
const B = 8192;
const H = B / 2;
const groesse = async (name: string, s: Sharp) => {
  await s.toFile(ZIEL + name);
  console.log(`${name}: ${(statSync(ZIEL + name).size / 1024).toFixed(0)} KB`);
};

// ---------- Landmaske ----------

const pfade = (datei: string, farbe: string) =>
  merkmale(datei)
    .flatMap(polygone)
    .map((p) => {
      const d = p
        .map((r) => `M${r.map(([l, b]) => `${(((l + 180) / 360) * B).toFixed(1)} ${(((90 - b) / 180) * H).toFixed(1)}`).join("L")}Z`)
        .join("");
      return `<path fill="${farbe}" fill-rule="evenodd" d="${d}"/>`;
    })
    .join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}"><rect width="100%" height="100%"/>${pfade("ne_10m_land", "#fff")}${pfade("ne_10m_lakes", "#000")}</svg>`;
const land = await sharp(Buffer.from(svg), { unlimited: true, limitInputPixels: false }).extractChannel(0).raw().toBuffer();
const grau = (b: Uint8Array) => sharp(b, { raw: { width: B, height: H, channels: 1 }, limitInputPixels: false });

// ---------- Höhen: Mercator-Kacheln auf Länge und Breite umrechnen ----------

const K = 32;
const M = K * 256;
const merkator = new Int16Array(M * M);
await Promise.all(
  Array.from({ length: K * K }, async (_, i) => {
    const x = i % K;
    const y = Math.floor(i / K);
    const { data, info } = await sharp(`${DATEN}hoehe/5-${x}-${y}.png`).raw().toBuffer({ resolveWithObject: true });
    for (let p = 0; p < 65536; p++) {
      const o = p * info.channels;
      merkator[(y * 256 + (p >> 8)) * M + x * 256 + (p & 255)] =
        (data[o] as number) * 256 + (data[o + 1] as number) + (data[o + 2] as number) / 256 - 32768;
    }
  }),
);
const hoehe = new Float32Array(B * H);
for (let y = 0; y < H; y++) {
  const b = Math.min(1.484, Math.max(-1.484, (0.5 - (y + 0.5) / H) * Math.PI));
  const my = (0.5 - Math.log(Math.tan(Math.PI / 4 + b / 2)) / (2 * Math.PI)) * M - 0.5;
  const y0 = Math.min(M - 2, Math.max(0, Math.floor(my)));
  const t = Math.min(1, Math.max(0, my - y0));
  for (let x = 0; x < B; x++) hoehe[y * B + x] = (merkator[y0 * M + x] as number) * (1 - t) + (merkator[(y0 + 1) * M + x] as number) * t;
}

// ---------- Schattierung, Licht aus Nordwesten ----------

const sanft = (q: Float32Array, r: number) => {
  // Zwei Kastenfilter, erst waagerecht um die Datumsgrenze herum, dann senkrecht
  const a = new Float32Array(q.length);
  const z = new Float32Array(q.length);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += q[y * B + ((x + B) % B)] as number;
    for (let x = 0; x < B; x++) {
      a[y * B + x] = s / n;
      s += (q[y * B + ((x + r + 1) % B)] as number) - (q[y * B + ((x - r + B) % B)] as number);
    }
  }
  const zeile = (y: number) => Math.min(H - 1, Math.max(0, y)) * B;
  for (let x = 0; x < B; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += a[zeile(y) + x] as number;
    for (let y = 0; y < H; y++) {
      z[y * B + x] = s / n;
      s += (a[zeile(y + r + 1) + x] as number) - (a[zeile(y - r) + x] as number);
    }
  }
  return z;
};
const licht = [-0.5, 0.5, Math.SQRT1_2] as const;
/** Helligkeit eines Hangs, 0 ist eben */
function hang(q: Float32Array, x: number, y: number, steil: number) {
  const b = (0.5 - (y + 0.5) / H) * Math.PI;
  const m = 40_075_000 / B;
  const o = (q[y * B + ((x + 1) % B)] as number) - (q[y * B + ((x + B - 1) % B)] as number);
  const n = (q[Math.max(0, y - 1) * B + x] as number) - (q[Math.min(H - 1, y + 1) * B + x] as number);
  const gx = (steil * o) / (2 * m * Math.max(0.12, Math.cos(b)));
  const gy = (steil * n) / (2 * m);
  return (licht[2] - gx * licht[0] - gy * licht[1]) / Math.sqrt(1 + gx * gx + gy * gy) / licht[2] - 1;
}
const grob = sanft(hoehe, 5);
const aus = new Uint8Array(B * H);
for (let y = 0; y < H; y++)
  for (let x = 0; x < B; x++) {
    const i = y * B + x;
    const h = hoehe[i] as number;
    let w: number;
    if ((land[i] as number) > 127) {
      const s = 0.62 * hang(hoehe, x, y, 14) + 0.6 * hang(grob, x, y, 26);
      w = 0.66 + 0.34 * Math.tanh(s * 1.05) + 0.05 * Math.min(1, Math.max(0, h) / 4500);
    } else if (h > 30) w = 0.6;
    else {
      const t = Math.max(0, -h);
      w = 0.16 + 0.34 * Math.exp(-t / 2600) + 0.38 * Math.exp(-t / 160);
      w += 0.16 * Math.tanh(hang(hoehe, x, y, 9) + hang(grob, x, y, 14));
    }
    // Jenseits von 85 Grad gibt es keine Höhen, dort läuft das Bild ruhig aus
    const pol = Math.min(1, Math.max(0, (85 - Math.abs(0.5 - (y + 0.5) / H) * 180) / 4));
    w = ((land[i] as number) > 127 ? 0.68 : 0.34) * (1 - pol) + w * pol;
    aus[i] = Math.round(255 * Math.min(1, Math.max(0, w)));
  }

await Promise.all([
  groesse("land-gross.png", grau(land).png({ compressionLevel: 9, palette: true, colours: 16 })),
  groesse(
    "land-klein.png",
    grau(land)
      .resize(B / 2, H / 2)
      .png({ compressionLevel: 9, palette: true, colours: 16 }),
  ),
  groesse("relief-gross.webp", grau(aus).webp({ quality: 68, effort: 5 })),
  groesse(
    "relief-klein.webp",
    grau(aus)
      .resize(B / 2, H / 2)
      .webp({ quality: 72, effort: 5 }),
  ),
]);
