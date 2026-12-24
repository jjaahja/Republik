/** Spielstände bis Version 10: Jede Armee merkte sich nur die beiden Enden ihres Abschnitts */
import { abschnitt, naechste } from "../shared/abschnitt.ts";
import { gruende } from "./frontlinie.ts";
import { Lage, type Rahmen } from "./lage.ts";
import type { Armee, Zustand } from "./zustand.ts";

export function hebeFronten(r: Rahmen, z: Zustand) {
  z.fronten = [];
  const alt = z.armeen as (Armee & { von?: number; bis?: number })[];
  const enden = new Map(alt.map((a) => [a.id, [a.von ?? -1, a.bis ?? -1] as const]));
  z.armeen = alt.map(({ von: _, bis: __, ...a }) => ({ ...a, front: 0, linien: {}, rueckfall: [], ausbau: false, nachhut: -1 }));
  const mit = z.armeen.filter((a) => (enden.get(a.id)?.[0] ?? -1) >= 0 && (a.auftrag === "front" || a.auftrag === "linie"));
  if (!mit.length) return;
  const l = new Lage(r, z);
  const km = (x: number, y: number) => r.netz.km(x, y);
  // Armeen eines Staats gegen denselben Gegner kommen an eine gemeinsame Front
  const fronten = new Map<string, Armee[]>();
  for (const a of mit) {
    const key = `${a.staat}/${a.gegner}`;
    fronten.set(key, [...(fronten.get(key) ?? []), a]);
  }
  for (const armeen of fronten.values()) {
    const { staat, gegner } = armeen[0] as Armee;
    const f = l.front(staat, gegner);
    const wer = new Map<number, number>();
    for (const a of armeen) {
      const [von, bis] = enden.get(a.id) as readonly [number, number];
      for (const i of abschnitt(r.k.nachbarn, f, naechste(f, von, km), naechste(f, bis, km))) if (!wer.has(i)) wer.set(i, a.id);
    }
    const da = armeen.filter((a) => [...wer.values()].includes(a.id));
    if (!da.length) continue;
    const neu = gruende(l, staat, gegner, da, [...wer.keys()]);
    // Die alten Grenzen gelten weiter
    neu.wer = neu.zellen.map((i) => wer.get(i) ?? 0);
  }
}
