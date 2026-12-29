/**
 * Teilt das Meer in Seezonen und trägt sie in public/karte ein. Läuft nach zonen.ts, geht aber auch allein:
 * Die Landzellen und ihre Reihenfolge bleiben unberührt.
 *
 * Grundlage ist dasselbe Sechseckraster wie an Land. Jedes Meer aus Natural Earth zerfällt in Räume mit genug Abstand.
 * Meerengen, die schmaler sind als eine Zelle, stehen unten von Hand.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { cellToLatLng, cellToChildren, getRes0Cells, gridDisk, latLngToCell } from "h3-js";
import sharp from "sharp";
import {
  breite,
  type Enge,
  FELDER,
  KEIN_NACHBAR,
  KEINE_SEE,
  laenge,
  oeffneKarte,
  type Seezone,
  type WeltDatei,
} from "../../src/shared/karte.ts";
import { merkmale, polygone, type Punkt, ZIEL } from "./gemeinsam.ts";

/** Abstand der Mitten in Kilometern: enge Meere, Randmeere, große Randmeere, Ozeane, Polarmeere */
const ABSTAND = [560, 1000, 1900, 2600, 4000] as const;
/** Hier wird um jede Küste gekämpft, darum kleinere Räume */
const ENG = new Set(["Schwarzes Meer", "Ostsee", "Nordsee", "Rotes Meer", "Gelbes Meer", "Ostchinesisches Meer"]);
/** Kleinere Meere gehen in ihrem Nachbarn auf, außer sie sind wichtig */
const MINDESTENS = 60;
const WICHTIG = new Set([
  "Finnischer Meerbusen",
  "Asowsches Meer",
  "Ärmelkanal",
  "Golf von Oman",
  "Golf von Aden",
  "Straße von Malakka",
  "Persischer Golf",
  "Formosastraße",
  "Koreastraße",
  "Skagerrak",
  "Kattegat",
  "Irische See",
]);
const UMBENANNT: Record<string, string> = {
  Formosastraße: "Taiwanstraße",
  "Golf von Bohai": "Bohai-Meer",
  "Hudson Bay": "Hudsonbai",
  "Baffin Bay": "Baffinbucht",
  "Golfe du Lion": "Golf von Lion",
};
/** Zu diesen Meeren gehört, was sonst eigene kleine Räume wären */
const TEIL_VON: Record<string, string> = {
  Kattegat: "Skagerrak",
  "Great Barrier Reef": "Korallenmeer",
  "Südlicher Ozean": "Südlicher Ozean",
  "Straße von Singapur": "Straße von Malakka",
};
/** Name, Kanal, zwei Punkte im Meer beiderseits, Punkte an den Ufern (Breite, Länge) */
const ENGEN: [string, boolean, Punkt, Punkt, Punkt[]][] = [
  [
    "Bosporus und Dardanellen",
    false,
    [39.6, 25.4],
    [41.8, 29.6],
    [
      [41.05, 29.0],
      [40.15, 26.4],
    ],
  ],
  [
    "Straße von Kertsch",
    false,
    [44.6, 36.6],
    [46.0, 36.6],
    [
      [45.35, 36.45],
      [45.25, 36.95],
    ],
  ],
  [
    "Suezkanal",
    true,
    [31.8, 32.4],
    [27.6, 34.1],
    [
      [30.6, 32.3],
      [30.0, 32.5],
    ],
  ],
  [
    "Bab al-Mandab",
    false,
    [14.3, 42.3],
    [12.2, 44.5],
    [
      [12.75, 43.5],
      [12.0, 43.2],
    ],
  ],
  [
    "Straße von Hormus",
    false,
    [26.1, 55.2],
    [25.2, 57.4],
    [
      [27.15, 56.25],
      [26.1, 56.2],
    ],
  ],
  [
    "Straße von Gibraltar",
    false,
    [35.9, -4.0],
    [35.8, -7.0],
    [
      [36.1, -5.5],
      [35.75, -5.7],
    ],
  ],
  [
    "Øresund und Belte",
    false,
    [57.0, 11.4],
    [54.8, 13.6],
    [
      [55.65, 12.5],
      [55.6, 13.1],
    ],
  ],
  [
    "Straße von Dover",
    false,
    [50.3, -0.6],
    [51.9, 2.6],
    [
      [51.1, 1.2],
      [50.9, 1.9],
    ],
  ],
  [
    "Straße von Malakka",
    false,
    [4.5, 99.5],
    [2.5, 105.2],
    [
      [1.35, 103.8],
      [1.6, 103.6],
      [0.95, 104.2],
    ],
  ],
  [
    "Sundastraße",
    false,
    [-7.4, 104.0],
    [-5.0, 106.6],
    [
      [-6.1, 105.95],
      [-5.6, 105.5],
    ],
  ],
  [
    "Lombokstraße",
    false,
    [-9.8, 115.7],
    [-7.4, 116.0],
    [
      [-8.5, 115.3],
      [-8.6, 116.2],
    ],
  ],
  [
    "Panamakanal",
    true,
    [10.2, -79.9],
    [7.8, -79.6],
    [
      [9.1, -79.7],
      [9.3, -79.9],
    ],
  ],
  [
    "Koreastraße",
    false,
    [33.2, 128.4],
    [36.6, 130.8],
    [
      [35.15, 129.0],
      [33.6, 130.4],
    ],
  ],
  [
    "Beringstraße",
    false,
    [63.6, -171.5],
    [67.6, -169.0],
    [
      [65.6, -168.0],
      [66.1, -170.2],
    ],
  ],
];

const roh = gunzipSync(readFileSync(`${ZIEL}zellen.dat`));
const w = JSON.parse(readFileSync(`${ZIEL}welt.json`, "utf8")) as WeltDatei;
const { seezone: _alt, ...ohne } = w.lage;
const ende = Math.max(
  ...FELDER.filter(([f]) => f !== "seezone").map(
    ([f, Art]) => ohne[f as keyof typeof ohne][0] + ohne[f as keyof typeof ohne][1] * Art.BYTES_PER_ELEMENT,
  ),
);
const anfang = Math.ceil(ende / 4) * 4;
const puffer = new ArrayBuffer(anfang + w.n);
new Uint8Array(puffer).set(roh.subarray(0, ende));
w.lage.seezone = [anfang, w.n];
w.version = 3;
const k = oeffneKarte({ ...w, seezonen: [], engen: [] }, puffer.slice(0));

type P = [number, number, number];
const vektor = (b: number, l: number): P => {
  const [x, y] = [(b * Math.PI) / 180, (l * Math.PI) / 180];
  return [Math.cos(x) * Math.cos(y), Math.cos(x) * Math.sin(y), Math.sin(x)];
};
const km = (a: P, b: P) => 2 * 6371 * Math.asin(Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2));

// ---------- Was ist Meer? ----------

const [B, H] = [4096, 2048];
const pfad = merkmale("ne_10m_land")
  .flatMap(polygone)
  .map((p) =>
    p.map((r) => `M${r.map(([l, b]) => `${(((l + 180) / 360) * B).toFixed(1)} ${(((90 - b) / 180) * H).toFixed(1)}`).join("L")}Z`).join(""),
  )
  .map((d) => `<path fill="#fff" fill-rule="evenodd" d="${d}"/>`)
  .join("");
const land = await sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}"><rect width="100%" height="100%"/>${pfad}</svg>`),
  { unlimited: true, limitInputPixels: false },
)
  .extractChannel(0)
  .raw()
  .toBuffer();
const istLand = (b: number, l: number) =>
  (land[Math.min(H - 1, Math.floor(((90 - b) / 180) * H)) * B + (Math.floor(((l + 180) / 360) * B) % B)] as number) > 127;

const landzelle = new Map<string, number>();
for (let i = 0; i < k.n; i++) landzelle.set(latLngToCell(breite(k, i), laenge(k, i), 4), i);
let meer: string[] = [];
for (const z0 of getRes0Cells())
  for (const z of cellToChildren(z0, 4)) if (!landzelle.has(z) && !istLand(...(cellToLatLng(z) as Punkt))) meer.push(z);
let nr = new Map(meer.map((z, i) => [z, i]));
{
  // Seen und Buchten ohne Verbindung fallen weg, das Kaspische Meer bleibt
  const teil = new Int32Array(meer.length).fill(-1);
  const groesse: number[] = [];
  for (let s = 0; s < meer.length; s++) {
    if (teil[s] !== -1) continue;
    const t = groesse.push(0) - 1;
    const reihe = [s];
    teil[s] = t;
    for (let j = 0; j < reihe.length; j++) {
      groesse[t] = (groesse[t] as number) + 1;
      for (const x of gridDisk(meer[reihe[j] as number] as string, 1)) {
        const i = nr.get(x);
        if (i !== undefined && teil[i] === -1) {
          teil[i] = t;
          reihe.push(i);
        }
      }
    }
  }
  console.log(
    `Wasserflächen: ${[...groesse]
      .sort((a, b) => b - a)
      .slice(0, 12)
      .join(", ")}`,
  );
  // Rotes Meer, Mittelmeer und Schwarzes Meer hängen nur über Engstellen am Rest, sind aber groß genug
  // Die abgeschnittenen Sunde der kanadischen Arktis braucht niemand
  meer = meer.filter((z, i) => {
    const n = groesse[teil[i] as number] as number;
    return n >= 12 && (n > 1000 || (cellToLatLng(z)[0] as number) < 67);
  });
  nr = new Map(meer.map((z, i) => [z, i]));
}
const N = meer.length;
const ort = meer.map((z) => cellToLatLng(z) as Punkt);
const p = ort.map(([b, l]) => vektor(b, l));
const nb = meer.map((z) =>
  gridDisk(z, 1)
    .filter((x) => x !== z)
    .map((x) => nr.get(x) ?? -1)
    .filter((x) => x >= 0),
);
const naechste = (b: number, l: number) => {
  const q = vektor(b, l);
  let best = 0;
  let max = -2;
  for (let i = 0; i < N; i++) {
    const [x, y, z] = p[i] as P;
    const d = x * q[0] + y * q[1] + z * q[2];
    if (d > max) {
      max = d;
      best = i;
    }
  }
  return best;
};

// ---------- Namen ----------

interface Meer {
  name: string;
  art: string;
  flaeche: number;
  kasten: [number, number, number, number];
  ringe: Punkt[][][];
}
const meere: Meer[] = merkmale("ne_10m_geography_marine_polys")
  .filter((m) => m.properties.name_de && !/generic|river|lagoon|fjord/.test((m.properties as unknown as { featurecla: string }).featurecla))
  .concat(merkmale("ne_10m_geography_marine_polys").filter((m) => m.properties.name_de === "Skagerrak"))
  .map((m) => {
    const ringe = polygone(m);
    const kasten: Meer["kasten"] = [90, 180, -90, -180];
    let flaeche = 0;
    for (const q of ringe) {
      const r = q[0] as Punkt[];
      let a = 0;
      r.forEach(([l, b], i) => {
        const [l2, b2] = r[(i + 1) % r.length] as Punkt;
        a += (l * b2 - l2 * b) * Math.cos((((b + b2) / 2) * Math.PI) / 180);
        kasten[0] = Math.min(kasten[0], b);
        kasten[1] = Math.min(kasten[1], l);
        kasten[2] = Math.max(kasten[2], b);
        kasten[3] = Math.max(kasten[3], l);
      });
      flaeche += Math.abs(a / 2);
    }
    let name = m.properties.name_de as string;
    // Die beiden Hälften der Ozeane tragen in den Rohdaten denselben Namen
    if (name === "Atlantischer Ozean") name = kasten[2] > 20 ? "Nordatlantik" : "Südatlantik";
    if (name === "Pazifischer Ozean") name = kasten[2] > 20 ? "Nordpazifik" : "Südpazifik";
    return { name, art: (m.properties as unknown as { featurecla: string }).featurecla, flaeche, kasten, ringe };
  })
  .sort((a, b) => a.flaeche - b.flaeche);
const innen = (r: Punkt[], b: number, l: number) => {
  let ja = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [x1, y1] = r[i] as Punkt;
    const [x2, y2] = r[j] as Punkt;
    if (y1 > b !== y2 > b && l < ((x2 - x1) * (b - y1)) / (y2 - y1) + x1) ja = !ja;
  }
  return ja;
};
const name = ort.map(([b, l]) => {
  for (const m of meere) {
    if (b < m.kasten[0] || b > m.kasten[2] || l < m.kasten[1] || l > m.kasten[3]) continue;
    if (m.ringe.some((q) => innen(q[0] as Punkt[], b, l) && !q.slice(1).some((r) => innen(r, b, l)))) return TEIL_VON[m.name] ?? m.name;
  }
  return "";
});
/** Zellen ohne Namen und zu kleine Meere übernehmen den häufigsten Namen nebenan */
for (;;) {
  const zahl = new Map<string, number>();
  for (const x of name) zahl.set(x, (zahl.get(x) ?? 0) + 1);
  const klein = [...zahl].filter(([x, n]) => x === "" || (n < MINDESTENS && !WICHTIG.has(x))).sort((a, b) => a[1] - b[1])[0];
  if (!klein) break;
  const rand: [number, string][] = [];
  const stimmen = new Map<string, number>();
  name.forEach((x, i) => {
    if (x !== klein[0]) return;
    for (const m of nb[i] as number[]) {
      const y = name[m] as string;
      if (y === klein[0]) continue;
      if (klein[0] === "") rand.push([i, y]);
      else stimmen.set(y, (stimmen.get(y) ?? 0) + 1);
    }
  });
  if (klein[0] === "") {
    if (!rand.length) {
      name.forEach((x, i) => {
        if (x === "") name[i] = "Mittelmeer";
      });
      continue;
    }
    for (const [i, y] of rand) name[i] = y;
    continue;
  }
  const ziel = [...stimmen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Mittelmeer";
  name.forEach((x, i) => {
    if (x === klein[0]) name[i] = ziel;
  });
}

// ---------- Räume ----------

const zone = new Int32Array(N).fill(-1);
const mitten: { name: string; zelle: number }[] = [];
for (const meerName of [...new Set(name)].sort()) {
  const da = name.flatMap((x, i) => (x === meerName ? [i] : []));
  const polar = /Südlicher Ozean|Arktischer Ozean|Weddell|Ross|Amundsen|Bellings/.test(meerName);
  const abstand =
    ABSTAND[
      polar
        ? 4
        : /pazifik|atlantik|Ozean|Sargasso/i.test(meerName)
          ? 3
          : ENG.has(meerName)
            ? 0
            : da.length > 1400 && meerName !== "Südchinesisches Meer"
              ? 2
              : 1
    ];
  // Weg im Wasser statt Luftlinie, damit keine Zone eine Landzunge überspringt
  const weit = new Float64Array(N).fill(Infinity);
  const wer = new Int32Array(N).fill(-1);
  const breiteAus = (start: number, z: number) => {
    const reihe = [start];
    weit[start] = 0;
    wer[start] = z;
    for (let j = 0; j < reihe.length; j++) {
      const i = reihe[j] as number;
      for (const m of nb[i] as number[]) {
        if (name[m] !== meerName) continue;
        const d = (weit[i] as number) + 40;
        if (d < (weit[m] as number)) {
          weit[m] = d;
          wer[m] = z;
          reihe.push(m);
        }
      }
    }
  };
  // Erste Mitte: möglichst zentral
  const s: P = [0, 0, 0];
  for (const i of da) for (let a = 0; a < 3; a++) s[a] = (s[a] as number) + ((p[i] as P)[a] as number);
  const q = Math.hypot(...s);
  let start = da.reduce(
    (b, i) => (km(p[i] as P, [s[0] / q, s[1] / q, s[2] / q]) < km(p[b] as P, [s[0] / q, s[1] / q, s[2] / q]) ? i : b),
    da[0] as number,
  );
  const erste = mitten.length;
  const kerne: number[] = [];
  for (;;) {
    kerne.push(start);
    breiteAus(start, erste + kerne.length - 1);
    start = da.reduce((b, i) => ((weit[i] as number) > (weit[b] as number) ? i : b), da[0] as number);
    if ((weit[start] as number) < abstand) break;
  }
  // Zwei Runden Lloyd: Kerne in die Mitte ihrer Zone rücken
  for (let runde = 0; runde < 3; runde++) {
    const summe = kerne.map(() => [0, 0, 0] as P);
    for (const i of da) {
      const x = summe[(wer[i] as number) - erste];
      if (x) for (let a = 0; a < 3; a++) x[a] = (x[a] as number) + ((p[i] as P)[a] as number);
    }
    weit.fill(Infinity);
    kerne.forEach((_, j) => {
      const x = summe[j] as P;
      const l = Math.hypot(...x) || 1;
      const m: P = [x[0] / l, x[1] / l, x[2] / l];
      const eigene = da.filter((i) => wer[i] === erste + j);
      kerne[j] = eigene.reduce((b, i) => (km(p[i] as P, m) < km(p[b] as P, m) ? i : b), eigene[0] ?? (kerne[j] as number));
    });
    for (const [j, z] of kerne.entries()) breiteAus(z, erste + j);
  }
  for (const i of da) zone[i] = wer[i] as number;
  for (const z of kerne) mitten.push({ name: UMBENANNT[meerName] ?? meerName, zelle: z });
}
// Winzige Reste auflösen
for (let runde = 0; runde < 3; runde++) {
  const zahl = mitten.map(() => 0);
  for (const z of zone) if (z >= 0) zahl[z] = (zahl[z] as number) + 1;
  for (let i = 0; i < N; i++) {
    if (zone[i] === -1 || (zahl[zone[i] as number] as number) < 8) {
      const m = (nb[i] as number[]).find((x) => zone[x] !== -1 && zone[x] !== zone[i] && (zahl[zone[x] as number] as number) >= 8);
      if (m !== undefined) zone[i] = zone[m] as number;
    }
  }
}
const da = [...new Set(zone)].filter((z) => z >= 0).sort((a, b) => a - b);
if (da.length >= KEINE_SEE) throw new Error(`${da.length} Seezonen sind zu viele`);
const neu = new Map(da.map((z, i) => [z, i]));
for (let i = 0; i < N; i++) zone[i] = neu.get(zone[i] as number) ?? -1;
const kern = da.map((z) => mitten[z] as (typeof mitten)[number]);
const anzahl = da.map(() => 0);
for (const z of zone) if (z >= 0) anzahl[z] = (anzahl[z] as number) + 1;

// ---------- Namen der Teile: der nächste bekannte Ort an der Küste ----------

const jeName = new Map<string, number>();
for (const m of kern) jeName.set(m.name, (jeName.get(m.name) ?? 0) + 1);
// Dieselbe Auswahl wie in zonen.ts, damit Namen und Nummern bleiben
const kuesten = k.orte
  .filter((o) => o.haupt || o.bev > 400_000)
  .map((o) => ({ o, q: vektor(o.b, o.l), z: zone[naechste(o.b, o.l)] as number, weg: 0 }))
  .map((x) => ({ ...x, weg: km(x.q, p[naechste(x.o.b, x.o.l)] as P) }))
  .filter((x) => x.weg < 130);
const vergeben = new Set<string>();
const namen = kern.map((m, z) => {
  if (jeName.get(m.name) === 1) return m.name;
  const c = p[m.zelle] as P;
  const hier = kuesten
    .filter((x) => x.z === z && !vergeben.has(x.o.name))
    .sort((a, b) => b.o.bev / (300 + km(b.q, c)) - a.o.bev / (300 + km(a.q, c)))[0];
  if (hier) {
    vergeben.add(hier.o.name);
    return `${m.name}, ${hier.o.name}`;
  }
  const [b, l] = ort[m.zelle] as Punkt;
  const gleiche = kern.filter((x) => x.name === m.name).map((x) => ort[x.zelle] as Punkt);
  const mb = gleiche.reduce((a, x) => a + x[0], 0) / gleiche.length;
  const sued = b < mb - 6 ? "Süd" : b > mb + 6 ? "Nord" : "";
  const g = `${Math.round(Math.abs(b))}° ${b < 0 ? "S" : "N"}, ${Math.round(Math.abs(l))}° ${l < 0 ? "W" : "O"}`;
  return `${m.name}${sued ? ` ${sued}` : ""} (${g})`;
});

// ---------- Wege ----------

/** Weg im Wasser zwischen zwei Zellen, nur durch die erlaubten Zonen, in Kilometern */
function seeweg(von: number, nach: number, erlaubt: Set<number>): number {
  const weit = new Map([[von, 0]]);
  const reihe = [von];
  for (let j = 0; j < reihe.length; j++) {
    const i = reihe[j] as number;
    // Schritte im Sechseckraster überschätzen schräge Wege im Mittel um ein Zehntel
    if (i === nach) return Math.max(km(p[von] as P, p[nach] as P), (weit.get(i) as number) * 41);
    for (const m of nb[i] as number[])
      if (!weit.has(m) && erlaubt.has(zone[m] as number)) {
        weit.set(m, (weit.get(i) as number) + 1);
        reihe.push(m);
      }
  }
  return km(p[von] as P, p[nach] as P) * 1.2;
}
const wege = da.map(() => new Map<number, [number, number]>());
const beruehrt = new Map<number, number>();
for (let i = 0; i < N; i++)
  for (const m of nb[i] as number[]) {
    const [a, b] = [zone[i] as number, zone[m] as number];
    if (a >= 0 && b >= 0 && a < b) beruehrt.set(a * 1000 + b, (beruehrt.get(a * 1000 + b) ?? 0) + 1);
  }
const mitteVon = (z: number) => (kern[z] as { zelle: number }).zelle;
for (const x of beruehrt.keys()) {
  const [a, b] = [Math.floor(x / 1000), x % 1000];
  const d = Math.round(seeweg(mitteVon(a), mitteVon(b), new Set([a, b])));
  (wege[a] as Map<number, [number, number]>).set(b, [d, -1]);
  (wege[b] as Map<number, [number, number]>).set(a, [d, -1]);
}
const naechstesLand = (b: number, l: number) => {
  const q = vektor(b, l);
  let best = 0;
  let min = Infinity;
  for (let i = 0; i < k.n; i++) {
    const d = km(vektor(breite(k, i), laenge(k, i)), q);
    if (d < min) {
      min = d;
      best = i;
    }
  }
  return best;
};
const engen: Enge[] = ENGEN.map(([n, kanal, a, b, ufer], e) => {
  const [x, y] = [naechste(...a), naechste(...b)];
  const [za, zb] = [zone[x] as number, zone[y] as number];
  if (za === zb) throw new Error(`${n} liegt innerhalb von ${namen[za]}`);
  const vorhanden = (wege[za] as Map<number, [number, number]>).get(zb);
  const d = Math.round(
    vorhanden?.[0] ?? seeweg(mitteVon(za), x, new Set([za])) + seeweg(mitteVon(zb), y, new Set([zb])) + km(p[x] as P, p[y] as P),
  );
  (wege[za] as Map<number, [number, number]>).set(zb, [d, e]);
  (wege[zb] as Map<number, [number, number]>).set(za, [d, e]);
  const punkte = ufer.map(([ub, ul]) => naechstesLand(ub, ul));
  const u = ufer[0] as Punkt;
  console.log(
    `${n}: ${namen[za]} – ${namen[zb]}${vorhanden ? " (offen im Raster)" : ""}, Ufer ${punkte.map((i) => k.staaten[k.kontrolle[i] as number]?.id).join(" ")}`,
  );
  return { name: n, kanal, ort: [u[0], u[1]], ufer: [...new Set(punkte)] };
});

// ---------- Küsten und Häfen ----------

const feld = new Uint8Array(k.n).fill(KEINE_SEE);
for (let i = 0; i < k.n; i++) {
  const z = latLngToCell(breite(k, i), laenge(k, i), 4);
  const zahl = new Map<number, number>();
  for (const x of gridDisk(z, 1)) {
    const m = nr.get(x);
    if (m !== undefined && (zone[m] as number) >= 0) zahl.set(zone[m] as number, (zahl.get(zone[m] as number) ?? 0) + 1);
  }
  const best = [...zahl].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (best) feld[i] = best[0];
  else if ((k.anlagen[i] as number) & 1)
    // Häfen an Flüssen, Sunden und Buchten, die für das Raster zu schmal sind: bis zu 300 km bis zum offenen Wasser
    for (let r = 2; r <= 7 && feld[i] === KEINE_SEE; r++)
      for (const x of gridDisk(z, r)) {
        const m = nr.get(x);
        if (m !== undefined && (zone[m] as number) >= 0) {
          feld[i] = zone[m] as number;
          break;
        }
      }
}
const anlagen = new Uint8Array(puffer, w.lage.anlagen[0], w.n);
// Was dann noch keine See hat, liegt an einem Binnensee oder weit flussauf und ist kein Seehafen
for (let i = 0; i < k.n; i++) if ((k.anlagen[i] as number) & 1 && feld[i] === KEINE_SEE) anlagen[i] = (anlagen[i] as number) & ~1;
const mitHafen = new Set<number>();
for (let i = 0; i < k.n; i++) if ((k.anlagen[i] as number) & 1 && feld[i] !== KEINE_SEE) mitHafen.add(k.kontrolle[i] as number);
k.staaten.forEach((s, n) => {
  if (mitHafen.has(n)) return;
  let best = -1;
  for (let i = 0; i < k.n; i++)
    if (k.kontrolle[i] === n && feld[i] !== KEINE_SEE && (best < 0 || (k.bev[i] as number) > (k.bev[best] as number))) best = i;
  if (best < 0) return;
  anlagen[best] = (anlagen[best] as number) | 1;
  console.log(`Hafen ergänzt: ${s.name}`);
});

w.seezonen = da.map((_, z): Seezone => {
  const [b, l] = ort[mitteVon(z)] as Punkt;
  return {
    name: namen[z] as string,
    mitte: [Math.round(b * 100) / 100, Math.round(l * 100) / 100],
    gross: Math.round((anzahl[z] as number) * 1.77),
    wege: [...(wege[z] as Map<number, [number, number]>)].sort((a, c) => a[0] - c[0]).map(([m, [d, e]]) => [m, d, e]),
  };
});
w.engen = engen;
// Häfen heißen nach der größten Stadt in der Nähe, sonst nach dem Hafen selbst
const flach = (a: Punkt, c: Punkt) => {
  const g = Math.PI / 180;
  const x = (a[0] - c[0]) * g * Math.cos(((a[1] + c[1]) / 2) * g);
  return 6371 * Math.hypot(x, (a[1] - c[1]) * g);
};
const staedte = merkmale("ne_10m_populated_places").map((m) => ({
  name: (m.properties.NAME_DE ?? m.properties.NAME) as string,
  bev: m.properties.POP_MAX as number,
  p: m.geometry.coordinates as Punkt,
}));
const kais = merkmale("ne_10m_ports").map((m) => ({ name: m.properties.name as string, p: m.geometry.coordinates as Punkt }));
w.haefen = [];
for (let i = 0; i < k.n; i++) {
  if (!((anlagen[i] as number) & 1)) continue;
  const p: Punkt = [laenge(k, i), breite(k, i)];
  const stadt = staedte.filter((o) => flach(o.p, p) < 32).sort((a, c) => c.bev - a.bev)[0];
  const kai = kais.map((o) => ({ ...o, d: flach(o.p, p) })).sort((a, c) => a.d - c.d)[0];
  const name = stadt?.name ?? (kai && kai.d < 60 ? kai.name : "");
  if (name) w.haefen.push([i, name]);
}
new Uint8Array(puffer, anfang, w.n).set(feld);
const bin = gzipSync(new Uint8Array(puffer), { level: 9 });
writeFileSync(`${ZIEL}zellen.dat`, bin);
writeFileSync(`${ZIEL}welt.json`, JSON.stringify(w));

// ---------- Bild mit den Zonennummern ----------

const [X, Y] = [2048, 1024];
const bild = new Uint8Array(X * Y);
let reihe: number[] = [];
for (let y = 0; y < Y; y++)
  for (let x = 0; x < X; x++) {
    const m = nr.get(latLngToCell(90 - ((y + 0.5) / Y) * 180, ((x + 0.5) / X) * 360 - 180, 4));
    if (m !== undefined && (zone[m] as number) >= 0) {
      bild[y * X + x] = (zone[m] as number) + 1;
      reihe.push(y * X + x);
    }
  }
// Über die Küste hinaus füllen. Das Land deckt den Überstand zu, sonst bliebe an Buchten ein Saum.
for (let runde = 0; runde < 14; runde++) {
  const weiter: number[] = [];
  for (const i of reihe) {
    const x = i % X;
    for (const m of [i - x + ((x + 1) % X), i - x + ((x + X - 1) % X), i - X, i + X])
      if (m >= 0 && m < X * Y && !bild[m]) {
        bild[m] = bild[i] as number;
        weiter.push(m);
      }
  }
  reihe = weiter;
}
const png = await sharp(bild, { raw: { width: X, height: Y, channels: 1 } })
  .png({ compressionLevel: 9 })
  .toBuffer();
writeFileSync(`${ZIEL}seezonen.png`, png);

const strand = (i: number) => feld[i] !== KEINE_SEE && [0, 1, 2, 3, 4, 5].some((e) => k.nachbarn[i * 6 + e] === KEIN_NACHBAR);
let straende = 0;
for (let i = 0; i < k.n; i++) if (strand(i)) straende++;
console.log(
  `${da.length} Seezonen, ${N} Meereszellen, ${straende} Küstenzellen, zellen.dat ${Math.round(bin.length / 1024)} KB, Bild ${Math.round(png.length / 1024)} KB`,
);
w.seezonen.forEach((z, i) => {
  console.log(`${i} ${z.name} [${z.gross}] ${z.wege.map(([m, d, e]) => `${m}:${d}${e >= 0 ? `!${engen[e]?.name}` : ""}`).join(" ")}`);
});
