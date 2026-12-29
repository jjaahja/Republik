/**
 * Teilt das Land in Luftzonen und trägt sie in public/karte ein. Läuft nach 3-bauen.ts, geht aber auch allein:
 * Die Zellen und ihre Reihenfolge bleiben unberührt.
 *
 * Mittelpunkte sind große Städte mit genug Abstand. Wo keine liegt, hilft ein kleinerer Ort, zuletzt eine beliebige Zelle.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { breite, FELDER, KEIN_NACHBAR, laenge, oeffneKarte, type WeltDatei, type Zone } from "../../src/shared/karte.ts";

/** Mindestabstand der Mittelpunkte. Die Räume werden dadurch im Mittel rund 450 km groß. */
const ABSTAND = 400;
/** Kleinere Räume gehen im nächsten auf */
const MINDESTENS = 6;

const ort = new URL("../../public/karte/", import.meta.url);
const roh = gunzipSync(readFileSync(new URL("zellen.dat", ort)));
const w = JSON.parse(readFileSync(new URL("welt.json", ort), "utf8")) as WeltDatei;
const { zone: _alt, ...ohne } = w.lage;
// Die Seezonen stehen dahinter und kommen mit seezonen.ts neu
const ende = Math.max(
  ...FELDER.filter(([f]) => f !== "zone" && f !== "seezone").map(
    ([f, Art]) => ohne[f as keyof typeof ohne][0] + ohne[f as keyof typeof ohne][1] * Art.BYTES_PER_ELEMENT,
  ),
);
const anfang = Math.ceil(ende / 4) * 4;
const puffer = new ArrayBuffer(anfang + w.n * 3);
new Uint8Array(puffer).set(roh.subarray(0, ende));
w.lage.zone = [anfang, w.n];
w.lage.seezone = [anfang + w.n * 2, w.n];
w.version = 3;
// oeffneKarte rechnet die Unterschiede in der Datei aus, darum auf einer Kopie
const k = oeffneKarte({ ...w, zonen: [], seezonen: [], engen: [] }, puffer.slice(0));

type P = [number, number, number];
const punkt = (b: number, l: number): P => {
  const [x, y] = [(b * Math.PI) / 180, (l * Math.PI) / 180];
  return [Math.cos(x) * Math.cos(y), Math.cos(x) * Math.sin(y), Math.sin(x)];
};
const km = (a: P, b: P) => 2 * 6371 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));
const p = Array.from({ length: k.n }, (_, i) => punkt(breite(k, i), laenge(k, i)));
const naechsteZelle = (q: P) => {
  let best = 0;
  let min = Infinity;
  for (let i = 0; i < k.n; i++) {
    const d = (q[0] - (p[i] as P)[0]) ** 2 + (q[1] - (p[i] as P)[1]) ** 2 + (q[2] - (p[i] as P)[2]) ** 2;
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return best;
};
const mitten: { name: string; p: P; zelle: number }[] = [];
// Nur Städte ab 400.000 Einwohnern: Auf dieser Auswahl beruhen die Nummern der Zonen, und die stehen in Spielständen
for (const o of k.orte
  .filter((x) => x.haupt || x.bev > 400_000)
  .sort((x, y) => (y.haupt ? 1e8 : 0) + y.bev - (x.haupt ? 1e8 : 0) - x.bev)) {
  const q = punkt(o.b, o.l);
  if (mitten.some((m) => km(m.p, q) < ABSTAND)) continue;
  mitten.push({ name: o.name, p: q, zelle: naechsteZelle(q) });
}
const zone = new Int32Array(k.n);
const weit = new Float64Array(k.n);
const verteile = () => {
  for (let i = 0; i < k.n; i++) {
    weit[i] = Infinity;
    mitten.forEach((m, j) => {
      const d = km(p[i] as P, m.p);
      if (d < (weit[i] as number)) {
        weit[i] = d;
        zone[i] = j;
      }
    });
  }
};
verteile();
// Lücken füllen: jeweils die am weitesten entfernte Zelle
for (;;) {
  let best = -1;
  for (let i = 0; i < k.n; i++) if ((weit[i] as number) > ABSTAND && (best < 0 || (weit[i] as number) > (weit[best] as number))) best = i;
  if (best < 0) break;
  const q = p[best] as P;
  mitten.push({ name: k.regionen[k.region[best] as number]?.name ?? "Niemandsland", p: q, zelle: best });
  for (let i = 0; i < k.n; i++) {
    const d = km(p[i] as P, q);
    if (d < (weit[i] as number)) {
      weit[i] = d;
      zone[i] = mitten.length - 1;
    }
  }
}
// Sehr kleine Räume auflösen, außer sie liegen allein im Meer
for (let runde = 0; runde < 3; runde++) {
  const zahl = mitten.map(() => 0);
  for (const z of zone) zahl[z] = (zahl[z] as number) + 1;
  for (let i = 0; i < k.n; i++) {
    if ((zahl[zone[i] as number] as number) >= MINDESTENS) continue;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = k.nachbarn[e] as number;
      if (m !== KEIN_NACHBAR && (zahl[zone[m] as number] as number) >= MINDESTENS) {
        zone[i] = zone[m] as number;
        break;
      }
    }
  }
}
const da = [...new Set(zone)].sort((a, b) => a - b);
const neu = new Map(da.map((z, i) => [z, i]));
for (let i = 0; i < k.n; i++) k.zone[i] = neu.get(zone[i] as number) as number;
const namen = new Map<string, number>();
const zonen: Zone[] = da.map((z) => {
  const m = mitten[z] as (typeof mitten)[number];
  const n = (namen.get(m.name) ?? 0) + 1;
  namen.set(m.name, n);
  return { name: n > 1 ? `${m.name} ${n}` : m.name, mitte: m.zelle };
});
w.zonen = zonen;
new Uint16Array(puffer, anfang, w.n).set(k.zone);
const bin = gzipSync(new Uint8Array(puffer), { level: 9 });
writeFileSync(new URL("zellen.dat", ort), bin);
writeFileSync(new URL("welt.json", ort), JSON.stringify(w));
const zahl = zonen.map(() => 0);
for (const z of k.zone) zahl[z] = (zahl[z] as number) + 1;
console.log(`${zonen.length} Luftzonen, im Mittel ${Math.round(k.n / zonen.length)} Zellen, höchstens ${Math.max(...zahl)}`);
const u = k.staaten.findIndex((s) => s.id === "UKR");
console.log(
  `Ukraine: ${[...new Set([...k.zone].filter((_, i) => k.kontrolle[i] === u))].map((z) => `${zonen[z]?.name} ${zahl[z]}`).join(", ")}`,
);
console.log(`zellen.dat ${Math.round(bin.length / 1024)} KB`);
