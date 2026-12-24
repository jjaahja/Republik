/** Vergleicht die Simulation mit den Bandbreiten aus docs/REALISMUS.md. Aufruf: npm run realismus -- [Startwerte] [Szenario 1 bis 17] */
import { spiel as grund } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { breite, laenge } from "../src/shared/karte.ts";
import type { Streitkraft } from "../src/shared/streitkraefte.ts";
import { diensttag, satellitenblick } from "../src/sim/dienste.ts";
import { starte, startplatz } from "../src/sim/fernwaffen.ts";
import { ordne } from "../src/sim/front.ts";
import { fest, raffinerieausfall, stromausfall, strommangel } from "../src/sim/industrie.ts";
import { erstelleSim } from "../src/sim/index.ts";
import { bewegeUndKaempfe } from "../src/sim/kampf.ts";
import { Lage, soll } from "../src/sim/lage.ts";
import { ruestungProTag } from "../src/sim/ruestung.ts";
import { neueArmee } from "../src/sim/start.ts";
import { type Material, S_SATELLIT, type StaatLage, Z_RAFFINERIE, Z_STROM, type Zustand } from "../src/sim/zustand.ts";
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
  // Fernschläge, Abwehr und Frontdrohnen im selben Krieg
  const [ru, uk] = [z.staaten[R], z.staaten[U]] as [StaatLage, StaatLage];
  const quote = (i: number) => (100 * (uk.abwehr[i + 3] as number)) / Math.max(1, uk.abwehr[i] as number);
  zeige("Abgefangene Angriffsdrohnen", quote(0), 70, 92, " %");
  zeige("Abgefangene Marschflugkörper", quote(1), 55, 90, " %");
  zeige("Abgefangene ballistische Raketen", quote(2), 15, 50, " %");
  zeige("Russische Drohnen am Tag", (ru.fern[0] as number) / 180, 60, 350);
  zeige("Russische Raketen am Tag", ((ru.fern[1] as number) + (ru.fern[2] as number)) / 180, 2, 12);
  zeige("Anteil der Frontdrohnen an den Verlusten", (100 * (ru.ursache[2] + uk.ursache[2])) / (ru.gefallen + uk.gefallen), 25, 80, " %");
  console.log(`         Anteil der Luftwaffe ${Math.round((100 * (ru.ursache[0] + uk.ursache[0])) / (ru.gefallen + uk.gefallen))} %`);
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
/** Hält das Heer eines Staats fest, wo es steht: Hier zählt nur die Wirkung aus der Luft */
const halteAlle = (z: Zustand, s: number) => {
  for (const b of z.brigaden) if (b.staat === s) Object.assign(b, { hand: 1, weg: [], posten: -1 });
};
const krieg = (z: Zustand, a: number, b: number) =>
  z.kriege.push({ id: ++z.zaehler, seit: z.stunde, angreifer: a, verteidiger: b, a: [a], b: [b], bewegung: 0 });

for (const seed of dran(4) ? saaten : []) {
  console.log(`\n4. Luftmacht gegen ein Heer in der Wüste, 38 Tage, Startwert ${seed}`);
  const A = nr("USA");
  const I = nr("IRQ");
  const heer = basis.IRQ as Streitkraft;
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, {
    USA: { ...(basis.USA as Streitkraft), brigaden: [0, 0, 0], luft: [1300, 250, 100, 20, 60, 0, 0, 0, 0] },
    IRQ: { ...heer, brigaden: [50, 25, 20], guete: 45, luft: [350, 100, 300, 60, 10, 0, 0, 0, 0] },
  });
  const z = sim.neueWelt({ seed });
  z.kriege = [];
  // Die USA fliegen von Plätzen in Saudi-Arabien und Kuwait
  for (let i = 0; i < k.n; i++) if (z.besitz[i] === nr("SAU") || z.besitz[i] === nr("KWT")) z.besitz[i] = A;
  krieg(z, A, I);
  const id = sim.applySystem(z, { typ: "beitreten", name: "Irak" }) as string;
  sim.applyAction(z, id, { typ: "staat", staat: "IRQ" });
  halteAlle(z, I);
  // Das Heer steht in der Wüste an der Grenze, nicht in den Städten
  const l = new Lage(sim.rahmen, z);
  const front = l.front(I, A);
  const heerI = z.brigaden.filter((b) => b.staat === I);
  heerI.forEach((b, i) => {
    Object.assign(b, { ort: front[Math.floor((i * front.length) / heerI.length)], grab: 0.5 });
  });
  const plaetze = sim.rahmen.flugplaetze.filter((i) => z.besitz[i] === A && l.r.netz.km(i, front[0] as number) < 900);
  z.geschwader
    .filter((g) => g.staat === A)
    .forEach((g, i) => {
      Object.assign(g, { ort: plaetze[i % plaetze.length] });
    });
  const zaehle = (i: number) => z.brigaden.reduce((n, b) => n + (b.staat === I ? (b.mat[i] as number) : 0), 0);
  const [panzer, geschuetze] = [zaehle(2), zaehle(3)];
  let himmel = 0;
  for (let t = 1; t <= 38 * 24; t++) {
    sim.tick(z);
    const st = z.staaten[I] as StaatLage;
    if (t % 240 === 0) console.log(`         Tag ${t / 24}: Panzer ${zaehle(2)}, Geschütze ${zaehle(3)}, Ursache Luft ${st.ursache[1]}`);
    if (t === 7 * 24) {
      const lage = new Lage(sim.rahmen, z);
      himmel = front.reduce((n, i) => n + lage.vorteil(A, i), 0) / front.length;
    }
    // Nachschub an Gerät bleibt aus, sonst misst man die Produktion mit
    st.lager[2] = 0;
    st.lager[3] = 0;
  }
  const verlust = z.staaten[A]?.bilanz.verloren ?? [];
  zeige("Panzer, aus der Luft zerstört", 100 * (1 - zaehle(2) / panzer), 20, 55, " %");
  zeige("Geschütze, aus der Luft zerstört", 100 * (1 - zaehle(3) / geschuetze), 20, 60, " %");
  zeige("Verlorene Flugzeuge der Luftmacht", (verlust[5] ?? 0) + (verlust[6] ?? 0), 15, 150);
  zeige("Luftüberlegenheit an Tag 7", himmel * 100, 90, 100, " %");
}

for (const seed of dran(5) ? saaten : []) {
  console.log(`\n5. Drohnen gegen gepanzerte Verbände, 44 Tage, Startwert ${seed}`);
  const [T, V] = [nr("AZE"), nr("ARM")];
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, {
    AZE: basis.AZE as Streitkraft,
    // Mit den Verbänden aus Bergkarabach, die 2020 noch dazugehörten
    ARM: { ...(basis.ARM as Streitkraft), brigaden: [10, 4, 3] },
  });
  const z = sim.neueWelt({ seed });
  z.kriege = [];
  krieg(z, T, V);
  const von = z.besitz.slice();
  for (let t = 1; t <= 44 * 24; t++) sim.tick(z);
  const st = z.staaten[V] as StaatLage;
  const weg = st.bilanz.verloren[1] + st.bilanz.verloren[2] + st.bilanz.verloren[3];
  zeige("Schweres Gerät, das Armenien verlor", weg, 200, 900);
  zeige("Davon durch Drohnen und Luftangriffe", (100 * (st.ursache[1] + st.ursache[3])) / Math.max(1, weg), 40, 100, " %");
  zeige("Geländegewinn Aserbaidschans in Zellen", gewinn(z, von, T), 1, 40);
}

for (const seed of dran(6) ? saaten : []) {
  console.log(`\n6. Leere Abwehr, Startwert ${seed}`);
  // Ohne Flugzeuge, denn auch Jäger fangen Marschflugkörper ab
  const uk = basis.UKR as Streitkraft;
  const sim = erstelleSim(spiel, k, { ...basis, UKR: { ...uk, luft: [0, ...uk.luft.slice(1)] as Streitkraft["luft"] } });
  const z = sim.neueWelt({ seed });
  const st = z.staaten[U] as StaatLage;
  for (let t = 1; t <= 20 * 24; t++) {
    for (const i of [10, 11, 12]) st.lager[i] = 0;
    sim.tick(z);
  }
  const weg = (st.abwehr[4] as number) + (st.abwehr[5] as number);
  zeige("Abgefangene Raketen ohne Abfangraketen", weg, 0, 0);
}

/** Kampfschiffe und Boote ohne U-Boote und Landungsschiffe */
const versenkt = (z: Zustand, s: number, klassen = [0, 1, 2, 3, 4]) =>
  klassen.reduce((n, i) => n + (z.staaten[s]?.bilanz.verloren[17 + i] ?? 0), 0);
const engenummer = (name: string) => k.engen.findIndex((e) => e.name === name);
const LAUT = process.env.LAUT === "1";
const zeigeFlotten = (z: Zustand, s: number) => {
  if (!LAUT) return;
  for (const f of z.flotten)
    if (f.staat === s)
      console.log(
        `           ${f.name}: Auftrag ${f.auftrag} in ${k.seezonen[f.zone]?.name ?? "Hafen"}, Ziel ${k.seezonen[f.ziel]?.name ?? "-"}, Schiffe ${f.schiffe}, Werft ${f.dock}, Bord ${f.bord}`,
      );
};
/** Mittlerer Seehandel zwischen zwei Tagen */
const mittelhandel = (werte: number[], von = 0) => werte.slice(von).reduce((a, x) => a + x, 0) / Math.max(1, werte.length - von);

for (const seed of dran(7) ? saaten : []) {
  console.log(`\n7. Schwarzes Meer, 180 Tage, Startwert ${seed}`);
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
  const z = sim.neueWelt({ seed });
  const werte: number[] = [];
  zeigeFlotten(z, R);
  for (let t = 1; t <= 180 * 24; t++) {
    sim.tick(z);
    if (t % 24 === 0) werte.push(z.staaten[U]?.handel ?? 0);
    if (LAUT && t % (30 * 24) === 0) {
      console.log(`         Tag ${t / 24}: Handel ${z.staaten[U]?.handel}, versenkt ${versenkt(z, R)}`);
      for (const zone of [4, 123, 124])
        console.log(`           ${k.seezonen[zone]?.name}: ${JSON.stringify(z.see[zone])}, Gefahr ${z.gefahr[zone]}`);
      zeigeFlotten(z, R);
    }
  }
  zeige("Verlorene russische Schiffe", versenkt(z, R), 2, 15);
  zeige("Ukrainischer Seehandel", 100 * mittelhandel(werte), 35, 90, " %");
  console.log(`         Einfuhr der Ukraine geglättet ${z.staaten[U]?.einfuhr}, der Russischen Föderation ${z.staaten[R]?.einfuhr}`);
}

for (const seed of dran(8) ? saaten : []) {
  console.log(`\n8. Vollständige Blockade, 120 Tage, Startwert ${seed}`);
  // Der Seekrieg der Ukraine ohne Seedrohnen, Raketen und Flugzeuge, einmal mit und einmal ohne russische Flotte
  const uk = { ...(basis.UKR as Streitkraft), see: [0, 0, 0, 0, 0, 0, 0] as Streitkraft["see"] };
  uk.luft = [0, ...uk.luft.slice(1)] as Streitkraft["luft"];
  const ohne = { ...(basis.RUS as Streitkraft), see: [0, 0, 0, 0, 0, 0, 0] as Streitkraft["see"] };
  const ruestung: number[] = [];
  for (const ru of [basis.RUS as Streitkraft, ohne]) {
    const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, { ...basis, UKR: uk, RUS: ru });
    const z = sim.neueWelt({ seed });
    const werte: number[] = [];
    const id = sim.applySystem(z, { typ: "beitreten", name: "Ukraine" }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: "UKR" });
    for (let t = 1; t <= 120 * 24; t++) {
      sim.tick(z);
      if (t % 24 === 0) werte.push(z.staaten[U]?.handel ?? 0);
    }
    ruestung.push(sim.viewFor(z, id).heer?.etatProTag ?? 0);
    if (ru !== ohne) {
      zeigeFlotten(z, R);
      zeige("Ukrainischer Seehandel ab Tag 14", 100 * mittelhandel(werte, 14), 0, 15, " %");
    }
  }
  zeige("Rückgang der Rüstung", 100 * (1 - (ruestung[0] as number) / (ruestung[1] as number)), 8, 40, " %");
}

for (const seed of dran(9) ? saaten : []) {
  console.log(`\n9. Rotes Meer, 90 Tage, Startwert ${seed}`);
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
  const z = sim.neueWelt({ seed });
  z.kriege = [];
  krieg(z, nr("YEM"), nr("ISR"));
  (z.staaten[nr("YEM")] as StaatLage).kaper = true;
  for (let t = 1; t <= 90 * 24; t++) {
    sim.tick(z);
    if (LAUT && t % 240 === 0)
      console.log(
        `         Tag ${t / 24}: ${JSON.stringify(z.durchfahrt)}, Gefahr ${JSON.stringify(z.gefahr)}, Vorrat ${z.staaten[nr("YEM")]?.lager.slice(22)}`,
      );
  }
  zeige("Rückgang der Durchfahrten am Bab al-Mandab", 100 - (z.durchfahrt[engenummer("Bab al-Mandab")] as number), 40, 80, " %");
  for (const id of ["SAU", "EGY", "DEU"]) zeige(`Verlorener Seehandel ${id}`, 100 * (1 - (z.staaten[nr(id)]?.handel ?? 0)), 0, 25, " %");
}

for (const seed of dran(10) ? saaten : []) {
  console.log(`\n10. Landung auf fernen Inseln, 120 Tage, Startwert ${seed}`);
  const [G, A] = [nr("GBR"), nr("ARG")];
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, {
    // 1982 standen Berufssoldaten gegen kaum ausgebildete Wehrpflichtige
    GBR: {
      ...(basis.GBR as Streitkraft),
      guete: 80,
      brigaden: [2, 0, 0],
      luft: [0, 40, 0, 0, 0, 0, 0, 0, 0],
      see: [2, 23, 0, 5, 8, 0, 100],
    },
    ARG: {
      ...(basis.ARG as Streitkraft),
      guete: 30,
      brigaden: [3, 0, 0],
      luft: [120, 20, 20, 0, 0, 0, 0, 0, 0],
      // Die meisten Schiffe versenkten Bomben. Die Simulation kennt über See nur Raketen, deshalb zählen Bombenladungen hier mit.
      see: [1, 7, 4, 2, 1, 0, 80],
    },
  });
  const z = sim.neueWelt({ seed });
  z.kriege = [];
  const inseln = [...Array(k.n).keys()].filter((i) => {
    const b = breite(k, i);
    const o = laenge(k, i);
    return b < -50.5 && b > -53 && o < -57 && o > -62;
  });
  for (const i of inseln) z.besitz[i] = A;
  z.brigaden
    .filter((b) => b.staat === A)
    .forEach((b, i) => {
      Object.assign(b, { ort: inseln[i % inseln.length], posten: -1, weg: [], hand: 1 });
    });
  krieg(z, G, A);
  console.log(`         ${inseln.length} Zellen`);
  // Die Landung befiehlt ein Spieler, die Flotte führt der Stab
  const id = sim.applySystem(z, { typ: "beitreten", name: "Großbritannien" }) as string;
  sim.applyAction(z, id, { typ: "staat", staat: "GBR" });
  const armee = z.armeen.find((x) => x.staat === G && z.brigaden.some((b) => b.armee === x.id))?.id as number;
  for (const b of z.brigaden) if (b.staat === G) b.armee = armee;
  // Zuerst dorthin, wo niemand steht
  const besetzt = z.brigaden.filter((b) => b.staat === A).map((b) => b.ort);
  const strand = inseln.filter((i) => !besetzt.includes(i) && k.seezone[i] !== 255);
  sim.applyAction(z, id, { typ: "plan.setzen", armeen: [armee], art: 4, ziele: [strand[0] as number, ...besetzt] });
  let gelandet = -1;
  let genommen = -1;
  for (let t = 1; t <= 120 * 24; t++) {
    sim.tick(z);
    const vorteil = z.see[k.seezone[strand[0] as number] as number]?.find((x) => x[0] === G)?.[1] ?? 0;
    const a = z.armeen.find((x) => x.id === armee);
    if (a && !a.los && !a.pause && a.ziel >= 0 && vorteil > 50) sim.applyAction(z, id, { typ: "angriff.start", armeen: [armee], in: 0 });
    if (gelandet < 0 && z.koepfe.length) gelandet = t / 24;
    if (genommen < 0 && inseln.every((i) => z.besitz[i] === G)) genommen = t / 24;
    if (LAUT && t % 240 === 0) {
      console.log(
        `         Tag ${t / 24}: versenkt GBR ${versenkt(z, G)}, ARG ${versenkt(z, A)}, See ${JSON.stringify(z.see[134])}, ${JSON.stringify(z.armeen.filter((a) => a.staat === G).map((a) => [a.art, a.auftrag, a.los, a.plan, a.ziel]))}`,
      );
      zeigeFlotten(z, G);
      zeigeFlotten(z, A);
      for (const b of z.brigaden)
        if (b.staat === G || (b.staat === A && inseln.includes(b.ort)))
          console.log(
            `           Brigade ${b.staat === G ? "GBR" : "ARG"} in ${b.ort}, Lage ${b.lage}, Orga ${b.orga}, Vorrat ${b.vorrat}, Menschen ${b.menschen}, Weg ${b.weg.length}`,
          );
      console.log(
        `           britische Inseln ${inseln.filter((i) => z.besitz[i] === G).length}, Brückenköpfe ${JSON.stringify(z.koepfe)}`,
      );
    }
  }
  console.log(
    `         Landung an Tag ${gelandet.toFixed(1)}, Inseln genommen an Tag ${genommen.toFixed(1)}, argentinische Verluste ${versenkt(z, A)}`,
  );
  zeige("Versenkte britische Schiffe", versenkt(z, G), 2, 10);
  zeige("Tage von der Landung bis zum Sieg", genommen < 0 || gelandet < 0 ? Infinity : genommen - gelandet, 10, 60);
}
/** Schickt jeden Tag dieselbe Menge auf eine Zielart, gleichmäßig über die Ziele mit dem kleinsten Schaden */
function kampagne(z: Zustand, l: Lage, s: number, art: number, orte: number[], salven: number, n: [number, number, number]) {
  const lager = (z.staaten[s] as StaatLage).lager;
  const dran = [...orte].sort((a, b) => (z.schaeden[a]?.[art] ?? 0) - (z.schaeden[b]?.[art] ?? 0) || a - b).slice(0, salven);
  n.forEach((x, i) => {
    lager[13 + i] = Math.max(lager[13 + i] as number, x * dran.length);
  });
  for (const o of dran) starte(l, s, o, art, n);
}
for (const seed of dran(11) ? saaten : []) {
  console.log(`\n11. Schläge auf Raffinerien, 90 Tage, Startwert ${seed}`);
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
  const z = sim.neueWelt({ seed });
  const orte = (fest(sim.rahmen).raffinerien[R] as number[]).filter((d) => startplatz(new Lage(sim.rahmen, z), U, d)[1] < 1500);
  const vorher = z.staaten[R]?.foerderung[0] as number;
  const aus: number[] = [];
  const oel: number[] = [];
  for (let t = 1; t <= 90 * 24; t++) {
    sim.tick(z);
    if (t % 24) continue;
    const l = new Lage(sim.rahmen, z);
    kampagne(z, l, U, Z_RAFFINERIE, orte, 1, [60, 0, 0]);
    if (t > 45 * 24) {
      aus.push(raffinerieausfall(l, R));
      oel.push(1 - (z.staaten[R]?.foerderung[0] as number) / vorher);
    }
  }
  const mittel = (x: number[]) => (100 * x.reduce((a, y) => a + y, 0)) / x.length;
  console.log(`         ${orte.length} von ${fest(sim.rahmen).raffinerien[R]?.length} Raffinerien in Reichweite`);
  zeige("Ausgefallene Kapazität", mittel(aus), 8, 38, " %");
  zeige("Rückgang der Ölmenge", mittel(oel), 0, 20, " %");
}

for (const seed of dran(12) ? saaten.slice(0, 1) : []) {
  console.log(`\n12. Technische Sanktionen, 180 Tage, Startwert ${seed}`);
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
  const z = sim.neueWelt({ seed });
  for (let t = 1; t <= 180 * 24; t++) sim.tick(z);
  const st = z.staaten[R] as StaatLage;
  zeige("Gedeckter Bedarf an Chips", 100 * st.zufuhr[2], 50, 95, " %");
  console.log(`         Vorrat ${st.vorrat.map(Math.round).join(", ")} Tage, Wirtschaftsleistung ${st.leistung}`);
}

for (const seed of dran(13) ? saaten : []) {
  console.log(`\n13. Schläge auf Kraftwerke, 180 Tage, Startwert ${seed}`);
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
  const z = sim.neueWelt({ seed });
  (z.staaten[R] as StaatLage).fernstab = false;
  const orte = sim.rahmen.netz.depots.filter((d) => z.besitz[d] === U);
  const aus: number[] = [];
  const bremse: number[] = [];
  for (let t = 1; t <= 180 * 24; t++) {
    sim.tick(z);
    if (t % 24) continue;
    const l = new Lage(sim.rahmen, z);
    // Rund die Hälfte dessen, was Russland am Tag verschießt
    kampagne(z, l, R, Z_STROM, orte, 1, [55, 3, 2]);
    if (t > 90 * 24) {
      aus.push(stromausfall(l, U));
      bremse.push(spiel.industrie.stromWirkung * strommangel(l, U));
    }
  }
  const mittel = (x: number[]) => (100 * x.reduce((a, y) => a + y, 0)) / x.length;
  zeige("Ausgefallene Leistung", mittel(aus), 20, 75, " %");
  zeige("Rückgang der Rüstung durch Strommangel, höchstens so viel wie der Ausfall", mittel(bremse), 0, mittel(aus), " %");
}

for (const seed of dran(14) ? saaten : []) {
  console.log(`\n14. Langer Krieg, 360 Tage, mit und ohne Handel, Startwert ${seed}`);
  const krieg = (abgeschnitten: boolean) => {
    const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
    const z = sim.neueWelt({ seed });
    // Alle Welt bricht den Handel mit der Ukraine ab, an der Front ändert sich nichts
    if (abgeschnitten)
      z.sanktionen = [...z.sanktionen, ...k.staaten.flatMap((_, s): [number, number, number, number][] => (s === U ? [] : [[s, U, 2, 0]]))];
    const vorher = z.besitz.slice();
    for (let t = 1; t <= 360 * 24; t++) {
      sim.tick(z);
      if (t % (90 * 24)) continue;
      const st = z.staaten[U] as StaatLage;
      console.log(
        `         ${abgeschnitten ? "ohne" : "mit "} Handel, Tag ${t / 24}: Saldo Russland ${gewinn(z, vorher, R)}, Mangel an Öl ${Math.round(100 * st.mangel[0])} %, an Chips ${Math.round(100 * st.mangel[2])} %, Rüstung ${ruestungProTag(new Lage(sim.rahmen, z), U).toFixed(0)}`,
      );
    }
    ergebnis = z;
    return gewinn(z, vorher, R);
  };
  let ergebnis: Zustand | null = null;
  const mit = krieg(false);
  const nachher = (s: number) => spiel.rueckhalt.startKrieg - ((ergebnis as Zustand | null)?.staaten[s]?.rueckhalt ?? 0);
  zeige("Rückhalt der Ukraine sinkt in einem Jahr um", nachher(U), 5, 25, " Punkte");
  zeige("Rückhalt Russlands sinkt weniger", nachher(R), 0, nachher(U), " Punkte");
  zeige("Zellen, die Russland zusätzlich gewinnt, wenn die Ukraine keinen Handel hat", krieg(true) - mit, 15, 100000);
}

if (dran(15)) {
  console.log(`\n15. Viele Kriege der KI, 360 Tage, ${saaten.length} Startwerte`);
  const zahl = { sieg: 0, vertrag: 0, ruhe: 0, offen: 0 };
  const dauer: number[] = [];
  const land = [0, 0, 0];
  for (const seed of saaten) {
    const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, faengtKriegeAn: true, kriegslust: 0.002 } }, k, basis);
    const z = sim.neueWelt({ seed });
    let vorher = z.kriege;
    let kap = z.staaten.map((s) => s.kapituliert);
    for (let t = 1; t <= 360 * 24; t++) {
      sim.tick(z);
      for (const w of vorher) {
        if (z.kriege.some((x) => x.id === w.id)) continue;
        const f = z.frieden.find((x) => x.stunde >= z.stunde - 1 && [x.a, x.b].includes(w.angreifer) && [x.a, x.b].includes(w.verteidiger));
        const sieg = [w.angreifer, w.verteidiger].some((s) => z.staaten[s]?.kapituliert && !kap[s]);
        zahl[f ? "vertrag" : sieg ? "sieg" : "ruhe"]++;
        if (f) land[f.vertrag.land] = (land[f.vertrag.land] as number) + 1;
        dauer.push((z.stunde - w.seit) / 24);
        const name = (s: number) => k.staaten[s]?.name;
        if (process.env.MEHR) {
          const r = [w.angreifer, w.verteidiger].map((s) => Math.round(z.staaten[s]?.rueckhalt ?? 0));
          console.log(
            `         Tag ${Math.round(z.stunde / 24)}: ${name(w.angreifer)} gegen ${name(w.verteidiger)}, ${Math.round((z.stunde - w.seit) / 24)} Tage, ${f ? `Vertrag ${JSON.stringify(f.vertrag)} von ${name(f.a)}, Zellen ${f.zellen}` : sieg ? "Sieg" : "Waffenruhe"}, Rückhalt ${r}`,
          );
        }
      }
      vorher = z.kriege.slice();
      if (t % 24 === 0) kap = z.staaten.map((s) => s.kapituliert);
    }
    zahl.offen += z.kriege.length;
  }
  const ende = zahl.sieg + zahl.vertrag + zahl.ruhe;
  console.log(
    `         ${ende} Kriege beendet, ${zahl.offen} laufen noch. ${zahl.sieg} Siege, ${zahl.vertrag} Verträge, ${zahl.ruhe} Waffenruhen. Im Mittel ${Math.round(dauer.reduce((a, x) => a + x, 0) / Math.max(1, dauer.length))} Tage. Land in Verträgen: ${land[0]} zurück, ${land[1]} behalten, ${land[2]} offen`,
  );
  zeige("Ende durch Kapitulation", (100 * zahl.sieg) / Math.max(1, ende), 15, 40, " %");
  zeige("Ende durch Vertrag oder Waffenruhe", (100 * (zahl.vertrag + zahl.ruhe)) / Math.max(1, ende), 50, 100, " %");
}

if (dran(16)) {
  console.log("\n16. Geheimdienste, Cyber und Satelliten");
  const sim = erstelleSim(spiel, k, basis);
  const z = sim.neueWelt({ seed: 1 });
  const D = nr("DEU");
  const l = () => new Lage(sim.rahmen, z);
  // Netze Deutschlands in Russland, eines nach dem anderen, bis sie auffliegen
  const frei: number[] = [];
  const reif: number[] = [];
  for (let n = 0; n < 200; n++) {
    z.netze = [{ id: 5000 + n, staat: D, in: R, staerke: 0, seit: z.stunde, bereit: 0 }];
    let tag = 0;
    let ab = 0;
    while (z.netze.length && tag < 1500) {
      z.stunde += 24;
      tag++;
      diensttag(l(), D);
      if (!ab && (z.netze[0]?.staerke ?? 0) >= spiel.dienste.cyberAb) ab = tag;
    }
    frei.push(tag);
    if (ab) reif.push(ab);
  }
  const mitte = (x: number[]) => x.sort((a, b) => a - b)[Math.floor(x.length / 2)] ?? 0;
  zeige("Netz unentdeckt im Median", mitte(frei), 80, 200, " Tage");
  zeige("Bis ein Netz einen Cyberangriff trägt", mitte(reif), 90, 240, " Tage");
  console.log(`         ${reif.length} von 200 Netzen werden so alt`);
  zeige("Stromausfall durch einen Cyberangriff", (spiel.dienste.cyberStunden[0] as number) / 24, 0.04, 2, " Tage");
  zeige("Gestörte Aufklärung", (spiel.dienste.cyberStunden[1] as number) / 24, 2, 8, " Tage");
  z.stoerungen = [];
  for (const id of ["USA", "CHN", "RUS", "FRA"]) {
    const b = satellitenblick(l(), nr(id));
    // Vier Lagebilder am Tag, jedes trifft eine Gegend mit dieser Wahrscheinlichkeit
    const amTag = 4 * -Math.log(1 - b);
    if (id === "USA" || id === "CHN") zeige(`Überflüge am Tag, ${id}`, amTag, 2, 15);
    else console.log(`         Überflüge am Tag, ${id}: ${amTag.toLocaleString("de-DE", { maximumFractionDigits: 2 })}`);
  }
  z.stoerungen.push({ id: 1, von: R, an: nr("USA"), art: S_SATELLIT, kraft: 1, bis: z.stunde + 10, erkannt: true });
  zeige("Blick gestörter Satelliten", satellitenblick(l(), nr("USA")), 0, 0);
}

for (const seed of dran(17) ? saaten : []) {
  console.log(`\n17. Untergang einer Atommacht, Startwert ${seed}`);
  // Pakistan hat fast kein Heer mehr und verliert den Krieg gegen Indien. Beide führt die KI.
  const [I, P] = [nr("IND"), nr("PAK")];
  const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, faengtKriegeAn: false } }, k, basis);
  const z = sim.neueWelt({ seed });
  z.kriege.push({ id: ++z.zaehler, seit: 0, angreifer: I, verteidiger: P, a: [I], b: [P], bewegung: 0 });
  for (const b of z.brigaden) if (b.staat === P) b.orga = 0.05;
  const l = new Lage(sim.rahmen, z);
  for (let i = z.brigaden.length - 1, n = 0; i >= 0; i--) if (z.brigaden[i]?.staat === P && n++ % 10) l.vernichte(i);
  l.raeumeAuf();
  const weg: string[] = [];
  let stufe = 0;
  let sprung = 0;
  let land = 0;
  const besitz = z.besitz.slice();
  for (let t = 1; t <= 240 * 24 && !z.ausgang; t++) {
    sim.tick(z);
    const jetzt = z.drohungen.find((x) => x.von === P)?.stufe ?? 0;
    if (jetzt !== stufe) {
      weg.push(`Tag ${Math.round(t / 24)}: ${jetzt}`);
      sprung = Math.max(sprung, jetzt - stufe);
      stufe = jetzt;
      if (jetzt === 3) land = -gewinn(z, besitz, P);
    }
  }
  console.log(`         Leiter: ${weg.join(", ") || "bleibt unten"}`);
  console.log(
    `         Pakistan verliert ${-gewinn(z, besitz, P)} Zellen, bei der letzten Warnung ${land}. Atomschläge: ${z.atomschlaege.length}. Ausgang: ${z.ausgang || "offen"}`,
  );
  console.log(`         Krieg ${z.kriege.some((w) => w.a.includes(I) || w.b.includes(I)) ? "läuft noch" : "beendet"}`);
  zeige("Größter Sprung auf der Leiter", sprung, 1, 1);
  zeige("Atomschläge", z.atomschlaege.length, 0, 0);
  zeige("Stufe am Ende", stufe, 0, 2);
}

console.log(daneben ? `\n${daneben} Werte liegen außerhalb der Bänder.` : "\nAlle Werte liegen in den Bändern.");
process.exitCode = daneben ? 1 : 0;
