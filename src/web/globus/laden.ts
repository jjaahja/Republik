/** Holt Kartendaten und Texturen. Kleine und schwache Geräte bekommen die gröberen Bilder. */
import { type Karte, oeffneKarte, type WeltDatei } from "../../shared/karte.ts";

export interface Weltdaten {
  karte: Karte;
  relief: ImageBitmap;
  land: ImageBitmap;
}
async function hole(name: string): Promise<Response> {
  const r = await fetch(`${import.meta.env.BASE_URL}karte/${name}`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r;
}
async function entpacke(b: ArrayBuffer): Promise<ArrayBuffer> {
  const k = new Uint8Array(b, 0, 2);
  // Manche Server packen selbst aus. Gzip erkennt man an den ersten beiden Bytes.
  if (k[0] !== 0x1f || k[1] !== 0x8b) return b;
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
/** Bilder oben beginnend und ohne Farbumrechnung, damit die Landmaske genau bleibt. */
const bild = async (name: string) =>
  createImageBitmap(await (await hole(name)).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });

export async function ladeWelt(groesste: number, melde: (anteil: number) => void): Promise<Weltdaten> {
  const speicher = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const art = groesste >= 8192 && Math.min(screen.width, screen.height) >= 700 && speicher >= 4 ? "gross" : "klein";
  let fertig = 0;
  const z = <T>(p: Promise<T>) =>
    p.then((x) => {
      melde(++fertig / 4);
      return x;
    });
  const [w, b, relief, land] = await Promise.all([
    z(hole("welt.json").then((r) => r.json() as Promise<WeltDatei>)),
    z(hole("zellen.dat").then((r) => r.arrayBuffer().then(entpacke))),
    z(bild(`relief-${art}.webp`)),
    z(bild(`land-${art}.png`)),
  ]);
  return { karte: oeffneKarte(w, b), relief, land };
}
