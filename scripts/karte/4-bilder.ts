/** Baut die Texturen des Globus: Relief mit Naturfarben und Landmaske für eine glatte Küste. */
import { mkdirSync, statSync } from "node:fs";
import sharp, { type Sharp } from "sharp";
import { DATEN, merkmale, polygone, ZIEL } from "./gemeinsam.ts";

mkdirSync(ZIEL, { recursive: true });
const B = 8192;
const groesse = async (name: string, s: Sharp) => {
  await s.toFile(ZIEL + name);
  console.log(`${name}: ${(statSync(ZIEL + name).size / 1024).toFixed(0)} KB`);
};

const relief = sharp(`${DATEN}NE2_LR_LC_SR_W_DR.tif`, { limitInputPixels: false }).removeAlpha();
await Promise.all([
  groesse(
    "relief-gross.webp",
    relief
      .clone()
      .resize(B, B / 2, { fit: "fill" })
      .webp({ quality: 78 }),
  ),
  groesse(
    "relief-klein.webp",
    relief
      .clone()
      .resize(B / 2, B / 4, { fit: "fill" })
      .webp({ quality: 74 }),
  ),
]);

const pfade = (datei: string, farbe: string) =>
  merkmale(datei)
    .flatMap(polygone)
    .map((p) => {
      const d = p
        .map((r) => `M${r.map(([l, b]) => `${(((l + 180) / 360) * B).toFixed(1)} ${(((90 - b) / 180) * (B / 2)).toFixed(1)}`).join("L")}Z`)
        .join("");
      return `<path fill="${farbe}" fill-rule="evenodd" d="${d}"/>`;
    })
    .join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${B / 2}"><rect width="100%" height="100%"/>${pfade("ne_10m_land", "#fff")}${pfade("ne_10m_lakes", "#000")}</svg>`;
const land = await sharp(Buffer.from(svg), { unlimited: true, limitInputPixels: false })
  .greyscale()
  .raw()
  .toBuffer({ resolveWithObject: true });
const maske = () =>
  sharp(land.data, { raw: { width: land.info.width, height: land.info.height, channels: land.info.channels }, limitInputPixels: false });
await Promise.all([
  groesse("land-gross.png", maske().png({ compressionLevel: 9, palette: true, colours: 16 })),
  groesse(
    "land-klein.png",
    maske()
      .resize(B / 2, B / 4)
      .png({ compressionLevel: 9, palette: true, colours: 16 }),
  ),
]);
