/** Vergleicht den Landkrieg mit den Bandbreiten aus docs/REALISMUS.md. Aufruf: npm run realismus -- [Startwerte] [Szenario 1 bis 3] */
import { spiel as grund } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../src/shared/streitkraefte.ts";
import { ordne } from "../src/sim/front.ts";
import { erstelleSim } from "../src/sim/index.ts";
import { bewegeUndKaempfe } from "../src/sim/kampf.ts";
import { Lage, soll } from "../src/sim/lage.ts";
import { neueArmee } from "../src/sim/start.ts";
import type { Material, Zustand } from "../src/sim/zustand.ts";
import { leseKarte } from "./karte/lesen.ts";

/** Probewerte ohne Änderung der Konfiguration, etwa WERTE='{"kampf.eingrabenBonus":1.5}' */
const spiel = structuredClone(grund);
for (const [pfad, w] of Object.entries(JSON.parse(process.env.WERTE ?? "{}"))) {
  const teile = pfad.split(".");
  const letzter = teile.pop() as string;
  const ort = teile.reduce((o, t) => o[t] as Record<string, unknown>, spiel as unknown as Record<string, unknown>);
  if (!(letzter in ort)) throw new Error(`${pfad} gibt es nicht`);
  ort[letzter] = w;
}
const k = leseKarte();
const saaten = Array.from({ length: Number(process.argv[2] ?? 2) }, (_, i) => i + 1);
const nur = Number(process.argv[3] ?? 0);
const dran = (n: number) => !nur || nur === n;
const nr = (id: string) => k.staaten.findIndex((s) => s.id === id);
const R = nr("RUS");
const U = nr("UKR");
const basis = heere as unknown as Record<string, Streitkraft>;
let daneben = 0;
function zeige(name: string, wert: number, min: number, max: number, einheit = "") {
  const ok = wert >= min && wert <= max;
  if (!ok) daneben++;
  console.log(
    `${ok ? "  passt " : "DANEBEN "} ${name}: ${wert.toLocaleString("de-DE", { maximumFractionDigits: 2 })}${einheit} (Band ${min} bis ${max})`,
  );
}
const gewinn = (z: Zustand, von: Uint8Array, s: number) => {
  let n = 0;
  for (let i = 0; i < k.n; i++) n += (z.besitz[i] === s ? 1 : 0) - (von[i] === s ? 1 : 0);
  return n;
};

for (const seed of dran(1) ? saaten : []) {
  console.log(`\n1. Stellungskrieg, 180 Tage, Startwert ${seed}`);
  // Ohne Waffenruhe, sonst misst der Rest des halben Jahres Frieden
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
  const z = sim.neueWelt({ seed });
  const von = z.besitz.slice();
  let angriff = 0;
  for (let t = 1; t <= 180 * 24; t++) {
    sim.tick(z);
    angriff += z.armeen.filter((a) => a.los && a.staat === R).length ? 1 : 0;
    if (t % (45 * 24) === 0) console.log(`         Tag ${t / 24}: Saldo Russland ${gewinn(z, von, R)} Zellen`);
  }
  zeige("Saldo in Zellen", Math.abs(gewinn(z, von, R)), 0, 8);
  zeige("Russische Verluste am Tag", (z.staaten[R]?.gefallen ?? 0) / 180, 400, 1600);
  zeige("Ukrainische Verluste am Tag", (z.staaten[U]?.gefallen ?? 0) / 180, 200, 900);
  zeige("Russische Granaten am Tag", (z.staaten[R]?.bilanz.verbraucht[4] ?? 0) / 180, 5000, 30000);
  zeige("Ukrainische Granaten am Tag", (z.staaten[U]?.bilanz.verbraucht[4] ?? 0) / 180, 1500, 12000);
  console.log(`         Russland greift in ${Math.round((angriff / 180 / 24) * 100)} % der Zeit an`);
}

for (const seed of dran(2) ? saaten : []) {
  console.log(`\n2. Bewegungskrieg, 30 Tage, Startwert ${seed}`);
  const sim = erstelleSim(spiel, k, {
    ...basis,
    RUS: { ...(basis.RUS as Streitkraft), brigaden: [15, 30, 10] },
    UKR: { ...(basis.UKR as Streitkraft), brigaden: [18, 12, 3], guete: 58, granaten: 500000 },
  });
  const z = sim.neueWelt({ seed });
  z.bau.fill(0);
  // Vier von fünf ukrainischen Brigaden stehen noch in ihren Standorten
  const orte = sim.rahmen.netz.depots.filter((d) => z.besitz[d] === U);
  z.brigaden
    .filter((b) => b.staat === U)
    .forEach((b, i) => {
      b.grab = 0;
      if (i % 5) Object.assign(b, { ort: orte[(i * 7) % orte.length], posten: -1 });
    });
  // Der Aufmarsch ist abgeschlossen, jede russische Armee hat eine große Stadt als Ziel
  const l = new Lage(sim.rahmen, z);
  const ziele = orte
    .slice()
    .sort((a, b) => (k.bev[b] as number) - (k.bev[a] as number))
    .slice(0, 8);
  for (const a of z.armeen.filter((x) => x.staat === R && x.auftrag === "front")) {
    a.ziel = ziele.reduce((x, y) => (l.r.netz.km(y, a.anker) < l.r.netz.km(x, a.anker) ? y : x));
    Object.assign(a, { plan: 1, los: true, haltung: 2 });
    ordne(l, a);
  }
  const von = z.besitz.slice();
  let schnell = 0;
  let zuletzt = von.slice();
  for (let t = 1; t <= 30 * 24; t++) {
    sim.tick(z);
    if (t % 240 === 0) {
      // Tiefster Einbruch: neue Zelle mit dem größten Abstand zur alten russischen Linie
      let tief = 0;
      const alt: number[] = [];
      for (let i = 0; i < k.n; i++)
        if (zuletzt[i] === R && [0, 1, 2, 3, 4, 5].some((e) => zuletzt[k.nachbarn[i * 6 + e] as number] === U)) alt.push(i);
      for (let i = 0; i < k.n; i++)
        if (z.besitz[i] === R && zuletzt[i] === U) tief = Math.max(tief, Math.min(...alt.map((j) => l.r.netz.km(i, j))));
      schnell = Math.max(schnell, tief / 10);
      zuletzt = z.besitz.slice();
      console.log(`         Tag ${t / 24}: ${gewinn(z, von, R)} Zellen, tiefster Einbruch ${Math.round(tief)} km`);
    }
  }
  zeige("Geländegewinn in Zellen", gewinn(z, von, R), 25, 100);
  zeige("Schnellster Vormarsch", schnell, 5, 45, " km am Tag");
}

if (dran(3)) console.log("\n3. Einzelnes Gefecht");
for (const uebermacht of dran(3) ? [1, 3] : []) {
  const sim = erstelleSim(spiel, k, {});
  const z = sim.neueWelt({ seed: 5 });
  const l0 = new Lage(sim.rahmen, z);
  // Eine flache Frontzelle ohne Fluss mit zwei russischen Nachbarn
  const feld = l0.front(U, R).find((i) => {
    const da = [0, 1, 2, 3, 4, 5].filter((e) => z.besitz[k.nachbarn[i * 6 + e] as number] === R);
    return k.gelaende[i] === 0 && !k.fluss[i] && da.length >= 2;
  }) as number;
  const von = [0, 1, 2, 3, 4, 5]
    .map((e) => k.nachbarn[feld * 6 + e] as number)
    .filter((m) => z.besitz[m] === R)
    .slice(0, 2);
  const w = soll(spiel, spiel.bataillone.mechanisiert as never);
  const angriff = neueArmee(z, R, "Angriff", "front", von[0] as number);
  Object.assign(angriff, { plan: 1, los: true, ziel: feld });
  const neu = (staat: number, ort: number) => {
    const b = l0.gruende(staat, 2, staat === R ? angriff.id : 0, ort, 0);
    Object.assign(b, { menschen: w.menschen, mat: [...w.mat] as Material, orga: 1, grab: staat === U ? 1 : 0, hand: 1 });
    if (staat === R) b.weg = [feld];
    return b;
  };
  const V = 3;
  const ab = Array.from({ length: V }, () => neu(U, feld));
  for (let i = 0; i < V * uebermacht; i++) neu(R, von[i % 2] as number);
  let tage = Infinity;
  for (let t = 1; t <= 240; t++) {
    z.stunde++;
    angriff.plan = Math.max(0, angriff.plan - spiel.armee.planVerfallJeStunde);
    bewegeUndKaempfe(new Lage(sim.rahmen, z));
    for (const b of z.brigaden) {
      b.vorrat = 1;
      b.mat[4] = w.mat[4];
      if (b.staat === R && b.menschen && b.orga > 0.5 && b.ort !== feld) b.weg = [feld];
    }
    if (ab.every((b) => b.ort !== feld || b.menschen === 0)) {
      tage = t / 24;
      break;
    }
  }
  const g = [z.staaten[R]?.gefallen ?? 0, z.staaten[U]?.gefallen ?? 0] as const;
  console.log(
    `         ${uebermacht} gegen 1: ${tage === Infinity ? "hält" : `fällt nach ${tage.toFixed(1)} Tagen`}, Verluste ${g[0]} zu ${g[1]}`,
  );
  if (uebermacht === 1) {
    zeige("Hält bei 1 gegen 1 (1 = ja)", tage === Infinity ? 1 : 0, 1, 1);
    zeige("Verlustverhältnis", g[0] / Math.max(1, g[1]), 1.5, 5);
  } else zeige("3 gegen 1, Tage bis zum Fall", tage, 1, 10);
}
console.log(daneben ? `\n${daneben} Werte liegen außerhalb der Bänder.` : "\nAlle Werte liegen in den Bändern.");
process.exitCode = daneben ? 1 : 0;
