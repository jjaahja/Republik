/**
 * Baut aus den Rohdaten die Spielkarte: public/karte/welt.json und public/karte/zellen.dat
 * Aufbau der Dateien: src/shared/karte.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import { cellToLatLng, cellToVertexes, gridDistance, gridPathCells, latLngToCell, vertexToLatLng } from "h3-js";
import { FELDER, GELAENDE, KEIN_NACHBAR, type Ort, type Region, type Staat, type WeltDatei } from "../../src/shared/karte.ts";
import { DATEN, einmal, linien, merkmale, type Punkt, ZIEL } from "./gemeinsam.ts";
import { BIP, FRONT_UKRAINE, REGION_NAME, STAAT_NAME, ZUGEHOERIG } from "./lage-2026.ts";

const flaeche = await einmal<Record<string, Record<number, number>>>("flaeche", () => {
  throw new Error("Erst 2-rechnen.ts ausführen");
});
const { boden, hoehe } = await einmal<{ boden: Record<string, Record<number, number>>; hoehe: Record<string, [number, number]> }>(
  "boden",
  () => {
    throw new Error("Erst 2-rechnen.ts ausführen");
  },
);
const bezirke = merkmale("ne_10m_admin_1_states_provinces").map((m) => m.properties);
const landVon = (nr: number) => bezirke[nr]?.adm0_a3 ?? "";
const laender = merkmale("ne_10m_admin_0_countries").map((m) => m.properties);

// ---------- Staaten ----------

/** Abhängige Gebiete gehören zu ihrem Mutterstaat */
const haupt = new Map<string, string>();
for (const l of laender) if (l.TYPE === "Sovereign country" || l.TYPE === "Sovereignty") haupt.set(l.SOV_A3, l.ADM0_A3);
for (const l of laender) if (l.TYPE === "Country" && l.ADMIN === l.SOVEREIGNT) haupt.set(l.SOV_A3, l.ADM0_A3);
const staatVon = (a3: string): string => {
  if (ZUGEHOERIG[a3]) return ZUGEHOERIG[a3];
  const l = laender.find((x) => x.ADM0_A3 === a3);
  if (!l || l.TYPE === "Disputed" || l.TYPE === "Indeterminate") return a3;
  return haupt.get(l.SOV_A3) ?? a3;
};
function neueste(datei: string) {
  const r = new Map<string, { jahr: number; wert: number }>();
  for (const z of readFileSync(DATEN + datei, "utf8")
    .split("\n")
    .slice(1)) {
    const m = /,([A-Z]{3}),(\d{4}),([\d.eE+]+)\s*$/.exec(z);
    if (m && Number(m[2]) > (r.get(m[1] as string)?.jahr ?? 0)) r.set(m[1] as string, { jahr: Number(m[2]), wert: Number(m[3]) });
  }
  return r;
}
const bevJahr = neueste("pop.csv");
const bipJahr = neueste("gdp.csv");

// ---------- Zellen ----------

const jeLand = new Map<string, number>();
for (const b of bezirke) jeLand.set(b.adm0_a3, (jeLand.get(b.adm0_a3) ?? 0) + 1);
/** Länder mit sehr vielen kleinen Bezirken werden nach deren übergeordneter Region eingeteilt */
const regionVon = (nr: number) => {
  const b = bezirke[nr];
  if (!b) return "";
  const n = ((jeLand.get(b.adm0_a3) ?? 0) > 90 && b.region) || b.name_de || b.name || STAAT_NAME[b.adm0_a3] || b.adm0_a3;
  return `${b.adm0_a3}/${n}`;
};

const wahl = new Map<string, { bezirk: number; land: number }>();
for (const [z, e] of Object.entries(flaeche)) {
  // Mehrheit zuerst nach Staat, dann nach Region: sonst verliert ein Land mit vielen kleinen Bezirken Grenzzellen
  const jeStaat = new Map<string, number>();
  let land = 0;
  for (const [b, x] of Object.entries(e)) {
    const s = staatVon(landVon(Number(b)));
    jeStaat.set(s, (jeStaat.get(s) ?? 0) + x);
    land += x;
  }
  if (land < 8) continue;
  const s = [...jeStaat].sort((a, b) => b[1] - a[1])[0]?.[0];
  const jeRegion = new Map<string, [number, number]>();
  for (const [b, x] of Object.entries(e))
    if (staatVon(landVon(Number(b))) === s) {
      const r = regionVon(Number(b));
      jeRegion.set(r, [(jeRegion.get(r)?.[0] ?? 0) + x, Number(b)]);
    }
  const b = [...jeRegion.values()].sort((a, c) => c[0] - a[0])[0];
  if (b) wahl.set(z, { bezirk: b[1], land });
}
// Kleinststaaten ohne eigene Zelle bekommen die an ihrer Hauptstadt, Bezirk mit dem größten Anteil
const orte = merkmale("ne_10m_populated_places");
const hatZelle = new Set([...wahl.values()].map((w) => staatVon(landVon(w.bezirk))));
for (const o of orte) {
  const s = staatVon(o.properties.ADM0_A3);
  if (hatZelle.has(s) || !/Admin-0 capital/.test(o.properties.FEATURECLA)) continue;
  const b = bezirke.findIndex((x) => staatVon(x.adm0_a3) === s);
  if (b < 0) continue;
  const [l, br] = o.geometry.coordinates as Punkt;
  wahl.set(latLngToCell(br, l, 4), { bezirk: b, land: 8 });
  hatZelle.add(s);
}
const zellen = [...wahl.keys()].sort();
const N = zellen.length;
const nr = new Map(zellen.map((z, i) => [z, i]));

// Ecken und Nachbarn: Kante k liegt zwischen Ecke k und k + 1
const eckenNr = new Map<string, number>();
const ecken: string[] = [];
const zelleEcken = zellen.map((z) =>
  cellToVertexes(z).map((v) => {
    let i = eckenNr.get(v);
    if (i === undefined) {
      i = ecken.push(v) - 1;
      eckenNr.set(v, i);
    }
    return i;
  }),
);
/** Sechs Ecken je Zelle, bei Fünfecken steht die letzte doppelt */
const sechs = (e: number[]) => [0, 1, 2, 3, 4, 5].map((k) => e[Math.min(k, e.length - 1)] as number);
const anEcke: number[][] = ecken.map(() => []);
zelleEcken.forEach((e, i) => {
  for (const v of e) anEcke[v]?.push(i);
});
const nachbarn = zelleEcken.map((e, i) =>
  e.map((v, k) => {
    const w = e[(k + 1) % e.length] as number;
    return anEcke[v]?.find((x) => x !== i && anEcke[w]?.includes(x)) ?? -1;
  }),
);

const randEcken: number[] = [];
const randZelle: number[] = [];
for (const z of Object.keys(flaeche)) {
  if (nr.has(z)) continue;
  const v = cellToVertexes(z);
  const zahl = new Map<number, number>();
  for (const x of v) for (const i of anEcke[eckenNr.get(x) ?? -1] ?? []) zahl.set(i, (zahl.get(i) ?? 0) + 1);
  const ziel = [...zahl].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (ziel === undefined) continue;
  randZelle.push(ziel);
  randEcken.push(
    ...sechs(
      v.map((x) => {
        let i = eckenNr.get(x);
        if (i === undefined) {
          i = ecken.push(x) - 1;
          eckenNr.set(x, i);
        }
        return i;
      }),
    ),
  );
}

// ---------- Bevölkerung ----------

const bev = new Float64Array(N);
{
  const db = new DatabaseSync(`${DATEN}pop.gpkg`, { readOnly: true });
  let verloren = 0;
  for (const { h3, population } of db.prepare("SELECT h3, population FROM population").all() as { h3: string; population: number }[]) {
    let i = nr.get(h3);
    // Menschen an Küsten, deren Zelle fast nur Wasser ist, zählen zur nächsten Landzelle
    if (i === undefined) for (const v of cellToVertexes(h3)) i ??= anEcke[eckenNr.get(v) ?? -1]?.[0];
    if (i === undefined) verloren += population;
    else bev[i] = (bev[i] ?? 0) + population;
  }
  console.log(`Bevölkerung ohne Zelle: ${Math.round(verloren).toLocaleString("de-DE")}`);
}

// ---------- Regionen: viele kleine Bezirke zusammenlegen ----------

interface Roh {
  name: string;
  staat: string;
  zellen: number[];
  bev: number;
}
const roh = new Map<string, Roh>();
zellen.forEach((z, i) => {
  const k = regionVon(wahl.get(z)?.bezirk ?? 0);
  const a3 = k.slice(0, 3);
  const name = (REGION_NAME[k] ?? k.slice(4)).replace(
    / \((Region [IVX]+.*|\w{3,4})\)$|^(Autonome Gemeinschaft|Woiwodschaft|Provinz|Oblast) /g,
    "",
  );
  let r = roh.get(k);
  // Die Rohdaten zählen die Krim zu Russland. Rechtlich ist sie ukrainisch, und so zählen auch die Einwohnerzahlen der Weltbank.
  const krim = a3 === "RUS" && /Krim|Sewastopol/.test(name);
  if (!r) roh.set(k, (r = { name, staat: krim ? "UKR" : staatVon(a3), zellen: [], bev: 0 }));
  r.zellen.push(i);
  r.bev += bev[i] ?? 0;
});
{
  const region = new Array<string>(N);
  for (const [k, r] of roh) for (const i of r.zellen) region[i] = k;
  const offen = () =>
    [...roh].filter(([, r]) => r.zellen.length < 9 && r.bev < 2_500_000).sort((a, b) => a[1].zellen.length - b[1].zellen.length);
  const fest = new Set<string>();
  for (;;) {
    const e = offen().find(([k]) => !fest.has(k));
    if (!e) break;
    const [k, r] = e;
    const grenze = new Map<string, number>();
    for (const i of r.zellen)
      for (const n of nachbarn[i] ?? []) {
        const x = region[n];
        if (x && x !== k && roh.get(x)?.staat === r.staat) grenze.set(x, (grenze.get(x) ?? 0) + 1);
      }
    // Lieber an kleine Nachbarn anschließen, damit keine Riesen entstehen
    const ziel = [...grenze].sort(
      (a, b) => b[1] / (roh.get(b[0])?.zellen.length ?? 1) - a[1] / (roh.get(a[0])?.zellen.length ?? 1),
    )[0]?.[0];
    const t = ziel && roh.get(ziel);
    if (!t) {
      fest.add(k);
      continue;
    }
    if (r.bev > t.bev) t.name = r.name;
    for (const i of r.zellen) region[i] = ziel;
    t.zellen.push(...r.zellen);
    t.bev += r.bev;
    roh.delete(k);
  }
}

// Übersee: Was klein ist, heißt wie das ganze Gebiet. Staaten mit nur einer Region heißen wie der Staat.
{
  const jeGebiet = new Map<string, Roh[]>();
  for (const [k, r] of roh) {
    const l = jeGebiet.get(k.slice(0, 3));
    if (l) l.push(r);
    else jeGebiet.set(k.slice(0, 3), [r]);
  }
  for (const [a3, l] of jeGebiet) {
    const land = laender.find((x) => x.ADM0_A3 === a3);
    const klein = l.reduce((a, r) => a + r.zellen.length, 0) < 30;
    if (land && (l.length === 1 || (klein && staatVon(a3) !== a3))) for (const r of l) r.name = STAAT_NAME[a3] ?? land.NAME_DE;
  }
}

// Zusammengelegt trägt die Region den Namen des Teils mit den meisten Einwohnern. Hier passt er nicht zur größten Stadt.
for (const r of roh.values()) if (r.name === "Präfektur Saitama") r.name = "Großraum Tokio";

// ---------- Straßen, Schienen, Flüsse, Häfen ----------

const strasse = new Uint8Array(N);
const fern = new Uint8Array(N);
const schiene = new Uint8Array(N);
const fluss = new Uint8Array(N);
const anlagen = new Uint8Array(N);
const setze = (feld: Uint8Array, a: number, b: number) => {
  const k = nachbarn[a]?.indexOf(b) ?? -1;
  const r = nachbarn[b]?.indexOf(a) ?? -1;
  if (k < 0 || r < 0) return;
  feld[a] = (feld[a] ?? 0) | (1 << k);
  feld[b] = (feld[b] ?? 0) | (1 << r);
};
function legeAn(linie: Punkt[], felder: Uint8Array[]) {
  let vorher = "";
  for (let i = 1; i < linie.length; i++) {
    const [x0, y0] = linie[i - 1] as Punkt;
    const [x1, y1] = linie[i] as Punkt;
    if (Math.abs(x1 - x0) > 180) continue;
    const n = Math.max(1, Math.ceil(Math.hypot((x1 - x0) * Math.cos((y0 * Math.PI) / 180), y1 - y0) / 0.05));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const z = latLngToCell(y0 + ((y1 - y0) * k) / n, x0 + ((x1 - x0) * k) / n, 4);
      if (z === vorher) continue;
      if (vorher) {
        const weg = gridDistance(vorher, z) === 1 ? [vorher, z] : gridPathCells(vorher, z);
        for (let w = 1; w < weg.length; w++) {
          const a = nr.get(weg[w - 1] as string);
          const b = nr.get(weg[w] as string);
          if (a !== undefined && b !== undefined) for (const f of felder) setze(f, a, b);
        }
      }
      vorher = z;
    }
  }
}
for (const m of merkmale("ne_10m_roads")) {
  if (/Ferry/.test(m.properties.type)) continue;
  for (const l of linien(m))
    legeAn(l, m.properties.expressway || /Major|Beltway|Bypass/.test(m.properties.type) ? [strasse, fern] : [strasse]);
}
// Nur Strecken, über die viel laufen kann: mehrgleisig, elektrisch oder in den Rohdaten als wichtig eingestuft
for (const m of merkmale("ne_10m_railroads").filter(({ properties: p }) => p.mult_track || p.electric || p.scalerank <= 7))
  for (const l of linien(m)) legeAn(l, [schiene]);
for (const [datei, bit] of [
  ["ne_10m_ports", 1],
  ["ne_10m_airports", 2],
] as const)
  for (const m of merkmale(datei)) {
    const [l, b] = m.geometry.coordinates as Punkt;
    const z = latLngToCell(b, l, 4);
    let i = nr.get(z);
    if (i === undefined) for (const v of cellToVertexes(z)) i ??= anEcke[eckenNr.get(v) ?? -1]?.[0];
    if (i !== undefined) anlagen[i] = (anlagen[i] ?? 0) | bit;
  }
const mitte = zellen.map((z) => cellToLatLng(z));
{
  // Ein Fluss trennt zwei Zellen, wenn er die Verbindung ihrer Mittelpunkte kreuzt
  const eimer = new Map<string, [number, number, number, number][]>();
  for (const m of merkmale("ne_10m_rivers_lake_centerlines")) {
    if (m.properties.scalerank > 6) continue;
    for (const l of linien(m))
      for (let i = 1; i < l.length; i++) {
        const [a, b] = l[i - 1] as Punkt;
        const [c, d] = l[i] as Punkt;
        for (let x = Math.floor(Math.min(a, c)); x <= Math.floor(Math.max(a, c)); x++)
          for (let y = Math.floor(Math.min(b, d)); y <= Math.floor(Math.max(b, d)); y++) {
            const k = `${x},${y}`;
            const e = eimer.get(k);
            if (e) e.push([a, b, c, d]);
            else eimer.set(k, [[a, b, c, d]]);
          }
      }
  }
  const seite = (ax: number, ay: number, bx: number, by: number, px: number, py: number) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  nachbarn.forEach((l, i) => {
    const [y0, x0] = mitte[i] as Punkt;
    for (const n of l) {
      if (n <= i) continue;
      const [y1, x1] = mitte[n] as Punkt;
      if (Math.abs(x1 - x0) > 90) continue;
      const nah = new Set([
        `${Math.floor(x0)},${Math.floor(y0)}`,
        `${Math.floor(x1)},${Math.floor(y1)}`,
        `${Math.floor(x0)},${Math.floor(y1)}`,
        `${Math.floor(x1)},${Math.floor(y0)}`,
      ]);
      const trifft = [...nah].some((k) =>
        eimer
          .get(k)
          ?.some(
            ([a, b, c, d]) =>
              seite(x0, y0, x1, y1, a, b) * seite(x0, y0, x1, y1, c, d) < 0 && seite(a, b, c, d, x0, y0) * seite(a, b, c, d, x1, y1) < 0,
          ),
      );
      if (trifft) setze(fluss, i, n);
    }
  });
}

// ---------- Gelände ----------

const gelaende = new Uint8Array(N);
const hoch = new Int16Array(N);
zellen.forEach((z, i) => {
  const b = boden[z] ?? {};
  const summe = Object.entries(b).reduce((a, [k, x]) => a + (k === "80" ? 0 : x), 0) || 1;
  const teil = (...k: number[]) => k.reduce((a, x) => a + (b[x] ?? 0), 0) / summe;
  const [h, rau] = hoehe[z] ?? [0, 0];
  hoch[i] = h;
  const breite = Math.abs((mitte[i] as Punkt)[0]);
  const g =
    teil(70) > 0.5
      ? "eis"
      : (bev[i] ?? 0) > 2_000_000 || teil(50) > 0.14
        ? "stadt"
        : rau > 320
          ? "gebirge"
          : teil(90, 95) > 0.25
            ? "sumpf"
            : teil(10) > 0.5
              ? "wald"
              : rau > 110
                ? "huegel"
                : teil(60) > 0.5 && breite < 58
                  ? "wueste"
                  : breite > 58 && teil(60, 100) > 0.35
                    ? "tundra"
                    : "flachland";
  gelaende[i] = GELAENDE.findIndex((x) => x.id === g);
});

// ---------- Staaten und Regionen fertigstellen ----------

const ids = [...new Set([...roh.values()].map((r) => r.staat))].sort();
const hauptstadt = new Map<string, Punkt>();
for (const o of orte) {
  const s = o.properties.ADM0_A3;
  if (/^Admin-0 capital$/.test(o.properties.FEATURECLA) && staatVon(s) === s && !hauptstadt.has(s))
    hauptstadt.set(s, o.geometry.coordinates as Punkt);
}
/** Hauptstädte am Meer liegen oft in einer Zelle, die fast nur Wasser ist */
const naechste = ([l, b]: Punkt, id: string) => {
  let best = -1;
  let min = Number.POSITIVE_INFINITY;
  for (const r of roh.values())
    if (r.staat === id)
      for (const i of r.zellen) {
        const [y, x] = mitte[i] as Punkt;
        const d = (y - b) ** 2 + ((x - l) * Math.cos((b * Math.PI) / 180)) ** 2;
        if (d < min) {
          min = d;
          best = i;
        }
      }
  return best;
};
const iso: Record<string, string> = { PSX: "PSE", KOS: "XKX", SDS: "SSD" };
const staaten: Staat[] = ids.map((id) => {
  const l = laender.find((x) => x.ADM0_A3 === id) as (typeof laender)[number];
  const code = iso[id] ?? (l.ISO_A3_EH !== "-99" ? l.ISO_A3_EH : id);
  const b = bevJahr.get(code) ?? { jahr: l.POP_YEAR, wert: l.POP_EST };
  const w = (BIP[id] && { jahr: BIP[id].jahr, wert: BIP[id].wert * 1e6 }) ??
    bipJahr.get(code) ?? { jahr: l.GDP_YEAR, wert: l.GDP_MD * 1e6 };
  const h = hauptstadt.get(id) ?? [l.LABEL_X, l.LABEL_Y];
  return {
    id,
    name: STAAT_NAME[id] ?? l.NAME_DE,
    bev: Math.round(b.wert),
    bevJahr: Number(b.jahr),
    bip: Math.round(w.wert / 1e6),
    bipJahr: Number(w.jahr),
    haupt: naechste(h, id),
    mitte: [Math.round(l.LABEL_Y * 100) / 100, Math.round(l.LABEL_X * 100) / 100],
  };
});
// Zellwerte auf die amtliche Einwohnerzahl des Mutterlands bringen, abhängige Gebiete im selben Verhältnis
const summeStaat = new Map<string, number>();
for (const r of roh.values()) summeStaat.set(r.staat, (summeStaat.get(r.staat) ?? 0) + r.bev);
const regionen: Region[] = [];
const region = new Uint16Array(N);
const kontrolle = new Uint8Array(N);
for (const r of [...roh.values()].sort((a, b) => (a.staat < b.staat ? -1 : a.staat > b.staat ? 1 : b.bev - a.bev))) {
  const s = ids.indexOf(r.staat);
  const st = staaten[s] as Staat;
  const f = st.bev / (summeStaat.get(r.staat) || 1);
  let sum = 0;
  for (const i of r.zellen) {
    region[i] = regionen.length;
    kontrolle[i] = s;
    bev[i] = Math.round((bev[i] ?? 0) * f);
    sum += bev[i] ?? 0;
  }
  regionen.push({ name: r.name, staat: s, bev: sum, bip: Math.round((st.bip * r.bev) / (summeStaat.get(r.staat) || 1)) });
}
if (staaten.length > 255) throw new Error("Zu viele Staaten für ein Byte");

// ---------- Tatsächliche Kontrolle Anfang 2026 ----------

{
  const nrVon = (id: string) => ids.indexOf(id);
  const innen = ([x, y]: Punkt, p: Punkt[]) => {
    let d = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i] as Punkt;
      const [xj, yj] = p[j] as Punkt;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
    }
    return d;
  };
  let besetzt = 0;
  zellen.forEach((_, i) => {
    const r = regionen[region[i] ?? 0] as Region;
    const [b, l] = mitte[i] as Punkt;
    if (r.staat === nrVon("UKR") && innen([l, b], FRONT_UKRAINE)) {
      kontrolle[i] = nrVon("RUS");
      besetzt++;
    }
  });
  console.log(`Ukraine: ${besetzt} Zellen unter russischer Kontrolle`);
}

// ---------- Orte ----------

const staedte: Ort[] = orte
  .map((o) => {
    const p = o.properties;
    const [l, b] = o.geometry.coordinates as Punkt;
    const haupt = /^Admin-0 capital$/.test(p.FEATURECLA) && staatVon(p.ADM0_A3) === p.ADM0_A3;
    return {
      name: (p.NAME_DE || p.NAME).replace("New York City", "New York"),
      b: Math.round(b * 1000) / 1000,
      l: Math.round(l * 1000) / 1000,
      bev: p.POP_MAX,
      haupt,
    };
  })
  // Ab hier ist eine Stadt ein Depot, siehe `nachschub.depotAb` in spiel.config.ts
  .filter((o) => o.haupt || o.bev >= 300_000)
  .sort((a, b) => b.bev - a.bev);

// ---------- Schreiben ----------

/** Unterschiede zum Wert sechs Stellen davor packen viel kleiner */
const differenzen = (l: number[]) => Uint32Array.from(l, (x, i) => (x - (l[i - 6] ?? 0)) >>> 0);
const felder: Record<(typeof FELDER)[number][0], ArrayBufferView> = {
  breite: Int16Array.from(mitte, (m) => Math.round((m[0] / 90) * 32767)),
  laenge: Int16Array.from(mitte, (m) => Math.round((m[1] / 180) * 32767)),
  ecken: Int16Array.from(
    ecken.flatMap((v) => {
      const [b, l] = vertexToLatLng(v).map((x) => (x * Math.PI) / 180) as Punkt;
      return [Math.cos(b) * Math.sin(l), Math.sin(b), Math.cos(b) * Math.cos(l)].map((x) => Math.round(x * 32767));
    }),
  ),
  zellEcken: differenzen(zelleEcken.flatMap(sechs)),
  nachbarn: differenzen(nachbarn.flatMap((n) => [0, 1, 2, 3, 4, 5].map((k) => ((n[k] ?? -1) < 0 ? KEIN_NACHBAR : (n[k] as number))))),
  randEcken: Uint32Array.from(randEcken),
  randZelle: Uint32Array.from(randZelle),
  bev: Uint32Array.from(bev),
  region,
  hoehe: hoch,
  kontrolle,
  gelaende,
  strasse,
  fern,
  schiene,
  fluss,
  anlagen,
  // Kommen in den nächsten Schritten, siehe zonen.ts und seezonen.ts
  zone: new Uint16Array(N),
  seezone: new Uint8Array(N),
};
const teile: Uint8Array[] = [];
const lage = {} as WeltDatei["lage"];
let o = 0;
for (const [name] of FELDER) {
  const f = felder[name];
  lage[name] = [o, f.byteLength / (f as Uint8Array).BYTES_PER_ELEMENT];
  teile.push(new Uint8Array(f.buffer, f.byteOffset, f.byteLength));
  const rest = (4 - (f.byteLength % 4)) % 4;
  if (rest) teile.push(new Uint8Array(rest));
  o += f.byteLength + rest;
}
mkdirSync(ZIEL, { recursive: true });
const welt: WeltDatei = { version: 3, n: N, lage, staaten, regionen, orte: staedte, zonen: [], seezonen: [], engen: [] };
const bin = gzipSync(Buffer.concat(teile), { level: 9 });
writeFileSync(`${ZIEL}zellen.dat`, bin);
// Der Server braucht nur Kürzel und Namen, um Befehle zu prüfen
writeFileSync(
  new URL("../../src/shared/staaten.json", import.meta.url),
  `${JSON.stringify(staaten.map((s) => ({ id: s.id, name: s.name })))}\n`,
);
writeFileSync(`${ZIEL}welt.json`, JSON.stringify(welt));
const zaehle = GELAENDE.map((g, k) => `${g.name} ${gelaende.filter((x) => x === k).length}`).join(", ");
console.log(`${N} Zellen, ${regionen.length} Regionen, ${staaten.length} Staaten, ${staedte.length} Orte, ${ecken.length} Ecken`);
console.log(zaehle);
console.log(`Ohne Bodendaten ${zellen.filter((z) => !boden[z]).length}, ohne Höhe ${zellen.filter((z) => !hoehe[z]).length}`);
console.log(`zellen.dat ${(bin.length / 1024).toFixed(0)} KB, welt.json ${(JSON.stringify(welt).length / 1024).toFixed(0)} KB`);
