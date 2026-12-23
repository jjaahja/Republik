/** Öffnet die fertige Karte in Node, für Tests und Messungen. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { type Karte, oeffneKarte, type WeltDatei } from "../../src/shared/karte.ts";

export function leseKarte(): Karte {
  const ort = new URL("../../public/karte/", import.meta.url);
  const b = gunzipSync(readFileSync(new URL("zellen.dat", ort)));
  const w = JSON.parse(readFileSync(new URL("welt.json", ort), "utf8")) as WeltDatei;
  return oeffneKarte(w, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
}
