/** Kartendaten für die Simulation. Sie liegen als statische Dateien neben der Oberfläche. */
import { type Karte, oeffneKarte, type WeltDatei } from "../shared/karte.ts";

export async function ladeKarte(env: Env): Promise<Karte> {
  const hole = async (name: string) => {
    const r = await env.ASSETS.fetch(`https://karte.invalid/karte/${name}`);
    if (!r.ok) throw new Error(`Kartendatei ${name} fehlt: ${r.status}`);
    return r;
  };
  const [w, b] = await Promise.all([
    hole("welt.json").then((r) => r.json() as Promise<WeltDatei>),
    hole("zellen.dat").then((r) => r.arrayBuffer()),
  ]);
  const kopf = new Uint8Array(b, 0, 2);
  const gepackt = kopf[0] === 0x1f && kopf[1] === 0x8b;
  const roh = gepackt ? await new Response(new Response(b).body?.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b;
  return oeffneKarte(w, roh);
}
