/** Vergleicht die Simulation mit den Bandbreiten aus docs/REALISMUS.md. Aufruf: npm run realismus -- [Startwerte] [Szenario 1 bis 22] */
import { spiel as grund } from "../spiel.config.ts";
import heere from "../src/shared/streitkraefte.json" with { type: "json" };
import { breite, KEIN_NACHBAR, laenge } from "../src/shared/karte.ts";
import type { Streitkraft } from "../src/shared/streitkraefte.ts";
import { diensttag, satellitenblick } from "../src/sim/dienste.ts";
import { starte, startplatz } from "../src/sim/fernwaffen.ts";
import { batterien, umkreis as reichweite } from "../src/sim/feuer.ts";
import { ordne } from "../src/sim/front.ts";
import { fest, raffinerieausfall, stromausfall, strommangel } from "../src/sim/industrie.ts";
import { erstelleSim } from "../src/sim/index.ts";
import { bewegeUndKaempfe } from "../src/sim/kampf.ts";
import { stadttag } from "../src/sim/kampfweise.ts";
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
/** AB=9 beginnt bei Startwert 9: Eingestellte Werte gehören auf Startwerten geprüft, die beim Einstellen nicht dabei waren */
const saaten = Array.from({ length: Number(process.argv[2] ?? 2) }, (_, i) => i + Number(process.env.AB ?? 1));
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
/** Entfernung einer Zelle zu allen Zellen, die Russland vorher an der Front hielt */
const umkreisFront = (von: Uint8Array, netz: { km: (a: number, b: number) => number }, i: number) =>
  [...von.keys()].filter((x) => von[x] === R && netz.km(x, i) < 400).map((x) => netz.km(x, i));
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

const zelleBei = (b: number, l: number) => {
  const weit = (i: number) => ((k.breite[i] as number) / 32767) * 90 - b;
  const quer = (i: number) => (((k.laenge[i] as number) / 32767) * 180 - l) * Math.cos((b / 180) * Math.PI);
  return [...k.breite.keys()].reduce((p, q) => (Math.hypot(weit(q), quer(q)) < Math.hypot(weit(p), quer(p)) ? q : p));
};
/** Mitten in den Zellen, die 2020 vor Kriegsbeginn unter armenischer Kontrolle standen */
const LINIE_2020 = [
  [40.34, 46.06],
  [39.92, 46.03],
  [39.68, 46.47],
  [40.09, 46.5],
  [39.85, 46.94],
  [39.43, 46.9],
] as const;
for (const seed of dran(5) ? saaten : []) {
  console.log(`\n5. Drohnen gegen gepanzerte Verbände, 44 Tage, Startwert ${seed}`);
  const [T, V] = [nr("AZE"), nr("ARM")];
  // Die Linie von 1994 bis 2020: Bergkarabach und die Bezirke ringsum standen unter armenischer Kontrolle.
  // Kelbadschar, Latschin, Agdere, Schuscha mit Hadrut, Füzuli mit Dschabrajil, dazu Kubatli
  const kontrolle = k.kontrolle.slice();
  for (const [breite, laenge] of LINIE_2020) kontrolle[zelleBei(breite, laenge)] = V;
  const sim = erstelleSim(
    { ...spiel, ki: { ...spiel.ki, friedenswille: 0 } },
    { ...k, kontrolle },
    {
      AZE: basis.AZE as Streitkraft,
      // Mit den Verbänden aus Bergkarabach, die 2020 noch dazugehörten
      ARM: { ...(basis.ARM as Streitkraft), brigaden: [10, 4, 3] },
    },
  );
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
  // Die britischen Brigaden griffen 1982 auch ohne Überzahl an: Haltung „entschlossen“
  sim.applyAction(z, id, { typ: "armee.haltung", armee, haltung: 2 });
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

const umkreis = (mitte: number, weit: number) => {
  const da = new Set([mitte]);
  for (let t = 0; t < weit; t++)
    for (const i of [...da]) for (const m of k.nachbarn.subarray(i * 6, i * 6 + 6)) if (m !== KEIN_NACHBAR) da.add(m);
  return [...da];
};
for (const seed of dran(18) ? saaten : []) {
  console.log(`\n18. Kesselschlacht, Startwert ${seed}`);
  // Zehn ukrainische Brigaden sitzen dicht hinter der russischen Linie fest. Einmal halten sie aus, einmal brechen sie sofort aus.
  for (const bricht of [false, true]) {
    const ki = { ...spiel.ki, friedenswille: 0, ausbruchBisKm: bricht ? 1000 : 0 };
    const sim = erstelleSim({ ...spiel, ki }, k, basis);
    const z = sim.neueWelt({ seed });
    const { netz } = sim.rahmen;
    const front = [...z.besitz.keys()].filter((i) => z.besitz[i] === U && umkreis(i, 1).some((m) => z.besitz[m] === R));
    const nah = (i: number) => Math.min(...front.map((g) => netz.km(g, i)));
    const mitte = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === R && nah(i) < 250 && umkreis(i, 2).length === 19 && umkreis(i, 2).every((x) => z.besitz[x] === R))
      .reduce((p, q) => (nah(q) < nah(p) ? q : p));
    const zellen = umkreis(mitte, 1);
    const rand = umkreis(mitte, 2).filter((i) => !zellen.includes(i));
    const l = new Lage(sim.rahmen, z);
    const br = (l.jeStaat[U] ?? []).slice(0, 10);
    const ring = (l.jeStaat[R] ?? []).filter((b) => netz.km(b.ort, mitte) < 500).slice(0, rand.length);
    for (const i of zellen) z.besitz[i] = U;
    for (const b of l.jeStaat[R] ?? []) if (zellen.includes(b.ort)) b.ort = rand[0] as number;
    const setze = { lage: 0, weg: [], posten: -1, orga: 1, vorrat: 1, armee: 0, hand: 1 };
    for (const [i, b] of br.entries()) Object.assign(b, setze, { ort: zellen[i % zellen.length] });
    for (const [i, b] of ring.entries()) Object.assign(b, setze, { ort: rand[i] });
    const da = new Set(br.map((b) => b.id));
    const rest = () => z.brigaden.filter((b) => da.has(b.id));
    const leute = () => rest().reduce((n, b) => n + b.menschen, 0);
    const geraet = () => rest().reduce((n, b) => n + (b.mat[1] as number) + (b.mat[2] as number) + (b.mat[3] as number), 0);
    const anfang = [leute(), geraet()] as [number, number];
    let tag = 0;
    let heraus = 0;
    let schwer = 0;
    let zuFuss = 0;
    for (let t = 1; t <= 120 * 24 && !tag; t++) {
      const vorher = new Map(rest().map((b) => [b.id, b.menschen]));
      const gefangen = z.staaten[U]?.gefangen ?? 0;
      sim.tick(z);
      // Wer beim Ausbruch die Brigade verliert, kann sich zu Fuß durchschlagen und zählt nicht als Gefangener
      for (const b of rest()) vorher.delete(b.id);
      const weg = [...vorher.values()].reduce((n, x) => n + x, 0);
      if (bricht && weg) zuFuss += Math.max(0, weg - (z.staaten[U]?.gefangen ?? 0) + gefangen);
      const drin = z.kessel.some((x) => x.staat === U && x.zellen.some((i) => zellen.includes(i)));
      if (t > 24 && !drin && !rest().some((b) => !b.versorgt && z.besitz[b.ort] !== U)) tag = t / 24;
      if (bricht) [heraus, schwer] = [leute() + zuFuss, geraet()];
    }
    if (bricht) {
      zeige("Beim Ausbruch entkommen", (100 * heraus) / anfang[0], 40, 80, " %");
      zeige("Dabei verlorenes schweres Gerät", 100 * (1 - schwer / anfang[1]), 50, 100, " %");
    } else {
      zeige("Dauer des Kessels ohne Ausbruch", tag || 999, 10, 90, " Tage");
      console.log(`         Gefangen: ${Math.round(z.staaten[U]?.gefangen ?? 0)} von ${Math.round(anfang[0])}`);
    }
  }
}

for (const seed of dran(19) ? saaten : []) {
  console.log(`\n19. Einbruch, einmal ohne und einmal mit Eingreifreserve, Startwert ${seed}`);
  const tiefe: number[] = [];
  const zellen: number[] = [];
  for (const reserve of [false, true]) {
    const sim = erstelleSim({ ...spiel, ki: { ...spiel.ki, friedenswille: 0 } }, k, basis);
    const z = sim.neueWelt({ seed });
    const { netz } = sim.rahmen;
    const id = sim.applySystem(z, { typ: "beitreten", name: "Ukraine" }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: "UKR" });
    for (let t = 1; t <= 24 * 5; t++) sim.tick(z);
    const vorn = z.armeen.filter((a) => a.staat === U && a.auftrag === "front");
    const zahl = (a: { id: number }) => z.brigaden.filter((b) => b.armee === a.id).length;
    const a = vorn.reduce((p, q) => (zahl(q) > zahl(p) ? q : p));
    const ort = a.anker;
    // Dieselbe Armee steht einmal hinter der Front bereit und einmal weit weg in Lwiw
    const lwiw = netz.depots.reduce(
      (p, q) => (breite(k, q) > 49 && z.besitz[q] === U && laenge(k, q) < laenge(k, p) ? q : p),
      k.staaten[U]?.haupt ?? 0,
    );
    if (reserve) sim.applyAction(z, id, { typ: "armee.eingreif", armee: a.id, anker: ort });
    else sim.applyAction(z, id, { typ: "armee.auftrag", armee: a.id, auftrag: "reserve", anker: lwiw, gegner: -1, abstand: 0 });
    for (let t = 1; t <= 24 * 8; t++) sim.tick(z);
    const von = z.besitz.slice();
    // Wie bei Charkiw 2022: Auf gut 200 km Breite steht fast niemand mehr, dort greift an, was in der Nähe ist
    const loch = [...z.besitz.keys()].filter(
      (i) => z.besitz[i] === U && netz.km(i, ort) < 110 && umkreis(i, 1).some((m) => z.besitz[m] === R),
    );
    for (const b of z.brigaden)
      if (b.staat === U && b.armee !== a.id && netz.km(b.ort, ort) < 170)
        Object.assign(b, { ort: k.staaten[U]?.haupt, weg: [], armee: 0, hand: 1 });
    for (const i of loch) z.bau[i] = 0;
    const ziel = netz.depots
      .filter((i) => z.besitz[i] === U && netz.km(i, ort) > 120)
      .reduce((p, q) => (netz.km(q, ort) < netz.km(p, ort) ? q : p));
    const ru = z.armeen.filter((x) => x.staat === R && x.auftrag === "front").sort((p, q) => netz.km(p.anker, ort) - netz.km(q.anker, ort));
    for (const x of ru.slice(0, 4)) Object.assign(x, { ziel, etappen: [], los: true, plan: 1, art: 1, haltung: 2, wartet: 0 });
    let weit = 0;
    let summe = 0;
    for (let t = 1; t <= 24 * 14; t++) {
      sim.tick(z);
      if (t % 24 === 0) summe += gewinn(z, von, R) / 14;
      if (t === 24 * 5)
        for (let i = 0; i < k.n; i++) if (z.besitz[i] === R && von[i] === U) weit = Math.max(weit, Math.min(...umkreisFront(von, netz, i)));
    }
    tiefe.push(weit);
    zellen.push(summe);
  }
  console.log(
    `         Verlorenes Gelände im Mittel über zwei Wochen: ohne Reserve ${(zellen[0] as number).toFixed(1)} Zellen, mit ${(zellen[1] as number).toFixed(1)}. Tiefe nach fünf Tagen ${Math.round(tiefe[0] as number)} und ${Math.round(tiefe[1] as number)} km`,
  );
  zeige("Tempo ohne Reserve in den ersten fünf Tagen", (tiefe[0] as number) / 5, 4, 20, " km am Tag");
  zeige("Einbruch mit Reserve gegenüber ohne", (100 * Math.max(0, zellen[1] as number)) / Math.max(0.1, zellen[0] as number), 0, 70, " %");
}

for (const seed of dran(20) ? saaten : []) {
  console.log(`\n20. Ausbruch mit Entsatz, Startwert ${seed}`);
  // Wie bei Tscherkassy 1944: ein Ring aus drei Brigaden je Zelle, dahinter wenig, draußen eine gebündelte Armee. Beide Seiten führt die KI.
  for (const hilft of [false, true]) {
    const ki = { ...spiel.ki, friedenswille: 0, ausbruchBisKm: 1000, entsatzBisKm: hilft ? spiel.ki.entsatzBisKm : 0 };
    const sim = erstelleSim({ ...spiel, ki }, k, basis);
    const z = sim.neueWelt({ seed });
    const { netz } = sim.rahmen;
    const front = [...z.besitz.keys()].filter((i) => z.besitz[i] === U && umkreis(i, 1).some((m) => z.besitz[m] === R));
    const nah = (i: number) => Math.min(...front.map((g) => netz.km(g, i)));
    const mitte = [...z.besitz.keys()]
      .filter((i) => z.besitz[i] === R && nah(i) < 250 && umkreis(i, 2).length === 19 && umkreis(i, 2).every((x) => z.besitz[x] === R))
      .reduce((p, q) => (nah(q) < nah(p) ? q : p));
    const km = (b: { ort: number }) => netz.km(b.ort, mitte);
    const zellen = umkreis(mitte, 1);
    const rand = umkreis(mitte, 2).filter((i) => !zellen.includes(i));
    const l = new Lage(sim.rahmen, z);
    const setze = { lage: 0, weg: [], posten: -1, orga: 1, vorrat: 1, armee: 0, hand: 1, grab: 0 };
    const russen = (l.jeStaat[R] ?? []).filter((b) => km(b) < 350).sort((p, q) => km(p) - km(q));
    for (const [i, b] of russen.entries()) {
      if (i < rand.length * 3) Object.assign(b, setze, { ort: rand[i % rand.length] });
      else Object.assign(b, { ort: k.staaten[R]?.haupt, weg: [], hand: 1 });
    }
    const wir = [...(l.jeStaat[U] ?? [])];
    const br = wir.slice(0, 10);
    for (const i of zellen) z.besitz[i] = U;
    for (const [i, b] of br.entries()) Object.assign(b, setze, { ort: zellen[i % zellen.length] });
    const tor = front.reduce((p, q) => (netz.km(q, mitte) < netz.km(p, mitte) ? q : p));
    const a = z.armeen.filter((x) => x.staat === U).reduce((p, q) => (netz.km(q.anker, mitte) < netz.km(p.anker, mitte) ? q : p));
    for (const b of wir) if (b.armee === a.id) b.armee = 0;
    const helfer = wir
      .slice(10)
      .sort((p, q) => km(p) - km(q))
      .slice(0, 12);
    for (const b of helfer) Object.assign(b, setze, { ort: tor, armee: a.id, hand: 0 });
    Object.assign(a, { anker: tor, auftrag: "front" });
    const da = new Set(br.map((b) => b.id));
    const rest = () => z.brigaden.filter((b) => da.has(b.id));
    const leute = () => rest().reduce((n, b) => n + b.menschen, 0);
    const geraet = () => rest().reduce((n, b) => n + (b.mat[1] as number) + (b.mat[2] as number) + (b.mat[3] as number), 0);
    const anfang = [leute(), geraet()] as const;
    let zuFuss = 0;
    let tag = 0;
    for (let t = 1; t <= 60 * 24 && !tag; t++) {
      const vorher = new Map(rest().map((b) => [b.id, b.menschen]));
      const gefangen = z.staaten[U]?.gefangen ?? 0;
      sim.tick(z);
      for (const b of rest()) vorher.delete(b.id);
      const weg = [...vorher.values()].reduce((n, x) => n + x, 0);
      if (weg) zuFuss += Math.max(0, weg - (z.staaten[U]?.gefangen ?? 0) + gefangen);
      if (t > 24 && !z.kessel.some((x) => x.staat === U)) tag = t / 24;
    }
    const heraus = (100 * (leute() + zuFuss)) / anfang[0];
    if (!hilft) {
      console.log(`         Ohne Entsatz: ${rest().length} von 10 Brigaden kommen als Verband durch, ${Math.round(heraus)} % der Leute`);
      continue;
    }
    zeige("Brigaden, die als Verband durchkommen", rest().length, 1, 10);
    zeige("Mit Entsatz entkommen", heraus, 40, 80, " %");
    zeige("Dabei verlorenes schweres Gerät", 100 * (1 - geraet() / anfang[1]), 50, 100, " %");
  }
}

// 21. Zusammengezogenes Feuer auf eine Zelle, einmal eine Armee, einmal zwei
for (const seed of dran(21) ? saaten : []) {
  const sim = erstelleSim(spiel, k, basis);
  const z = sim.neueWelt({ seed });
  const r = sim.applySystem(z, { typ: "beitreten", name: "Russland" }) as string;
  const u = sim.applySystem(z, { typ: "beitreten", name: "Ukraine" }) as string;
  sim.applyAction(z, r, { typ: "staat", staat: "RUS" });
  sim.applyAction(z, u, { typ: "staat", staat: "UKR" });
  for (let t = 0; t < 48; t++) sim.tick(z);
  const l = new Lage(sim.rahmen, z);
  const eigene = z.armeen.filter((a) => a.staat === R);
  const rohre = (alle: typeof eigene, i: number) => {
    const um = reichweite(l, i);
    return alle.reduce(
      (n, a) => n + batterien(l, a, um).reduce((m, b) => m + b.mat[3] * (um.get(b.ort) === 2 ? spiel.feuer.anteilFern : 1), 0),
      0,
    );
  };
  const ziel = [...z.besitz.keys()]
    .filter((i) => z.besitz[i] === U && z.brigaden.filter((b) => b.ort === i && b.staat === U).length >= 3)
    .reduce((p, q) => (rohre(eigene, q) > rohre(eigene, p) ? q : p));
  const reihe = eigene.filter((a) => rohre([a], ziel)).sort((p, q) => rohre([q], ziel) - rohre([p], ziel));
  const einmal = (n: number, wurf: number) => {
    const x = sim.entpacke(sim.packe(z));
    x.zufall = (x.zufall + wurf * 7919) >>> 0;
    const dran = reihe.slice(0, n);
    if (n) sim.applyAction(x, r, { typ: "armee.feuer", armeen: dran.map((a) => a.id), ziel, stunden: 24 });
    const da = new Map(x.brigaden.filter((b) => b.ort === ziel).map((b) => [b, b.menschen]));
    const anfang = [...da.values()].reduce((p, q) => p + q, 0);
    const st = x.staaten[R] as (typeof x.staaten)[number];
    const vor = [st.bilanz.verbraucht[4], st.bilanz.verloren[3]] as [number, number];
    let weg = 0;
    for (let t = 0; t < 24; t++) {
      sim.tick(x);
      for (const [b, m] of da) {
        weg += Math.max(0, m - b.menschen);
        da.set(b, b.menschen);
      }
    }
    const br = [...da.keys()];
    return {
      verluste: (100 * weg) / anfang,
      orga: (100 * br.reduce((p, b) => p + b.orga, 0)) / br.length,
      granaten: (st.bilanz.verbraucht[4] as number) - vor[0],
      geschuetze: (st.bilanz.verloren[3] as number) - vor[1],
      rohre: rohre(dran, ziel),
      haelt: x.besitz[ziel] === U ? 1 : 0,
    };
  };
  // Verluste an Geschützen sind selten: Mittel aus zwölf Würfen
  const spieleDurch = (n: number) => {
    const l = Array.from({ length: 12 }, (_, w) => einmal(n, w));
    const m = (f: (x: (typeof l)[number]) => number) => l.reduce((s, x) => s + f(x), 0) / l.length;
    return {
      ...{ verluste: m((x) => x.verluste), orga: m((x) => x.orga), granaten: m((x) => x.granaten) },
      ...{ geschuetze: m((x) => x.geschuetze), rohre: m((x) => x.rohre), haelt: m((x) => x.haelt) },
    };
  };
  const [ohne, eine, zwei] = [spieleDurch(0), spieleDurch(1), spieleDurch(2)];
  const je = (x: typeof ohne) => (ohne.orga - x.orga) / x.rohre;
  console.log(`\n21. Feuer auf eine Zelle, Startwert ${seed}: ${Math.round(eine.rohre)} Rohre, dann ${Math.round(zwei.rohre)}`);
  zeige("Verluste der Getroffenen", zwei.verluste - ohne.verluste, 0.3, 5, " %");
  zeige("Kampffähigkeit weniger", ohne.orga - zwei.orga, 5, 35, " Punkte");
  zeige("Granaten zusätzlich", zwei.granaten - ohne.granaten, 2000, 10000);
  zeige("Verlorene Geschütze zusätzlich", (100 * (zwei.geschuetze - ohne.geschuetze)) / zwei.rohre, 0.2, 4, " %");
  zeige("Wirkung doppelt so vieler Rohre", (2 * je(zwei)) / je(eine), 0.5, 1.8, "-fach");
  zeige("Zelle hält", zwei.haelt, 1, 1);
}

// 22. Sturm auf eine Großstadt, einmal mit offenem Nachschub, einmal eingeschlossen. Beide Seiten lösen erschöpfte Brigaden ab.
for (const seed of dran(22) ? saaten : []) {
  console.log(`\n22. Sturm auf eine Großstadt, Startwert ${seed}`);
  const sturm = (offen: boolean, mitAbschnitten: boolean) => {
    const sim = erstelleSim({ ...spiel, haeuserkampf: { ...spiel.haeuserkampf, wirken: mitAbschnitten } }, k, {});
    const z = sim.neueWelt({ seed });
    z.brigaden = [];
    const l0 = new Lage(sim.rahmen, z);
    // Städte an Flüssen fehlen: Über den Fluss kommt dieser Angriff auch ohne Abschnitte in 400 Tagen nicht hinein.
    // Eine bis vier Millionen Einwohner wie Mossul, sechs Angreifer auf einen Verteidiger, zwei Nachbarzellen für den Angreifer
    const um = (i: number) => [0, 1, 2, 3, 4, 5].map((e) => k.nachbarn[i * 6 + e] as number);
    const staedte = [...z.besitz.keys()].filter(
      (i) =>
        k.gelaende[i] === 4 &&
        (k.bev[i] as number) > 1.5e6 &&
        (k.bev[i] as number) < 4.2e6 &&
        um(i).every((m) => m !== KEIN_NACHBAR) &&
        !k.fluss[i],
    );
    const feld = staedte[(seed * 97) % staedte.length] as number;
    for (const m of [feld, ...um(feld)]) z.besitz[m] = U;
    const nb = um(feld);
    const von = nb.slice(0, 2);
    for (const m of offen ? von : nb) z.besitz[m] = R;
    if (!z.kriege.length) krieg(z, R, U);
    const w = soll(spiel, spiel.bataillone.leicht as never);
    const angriff = neueArmee(z, R, "Angriff", "front", von[0] as number);
    Object.assign(angriff, { plan: 1, los: true, ziel: feld });
    const neu = (staat: number, ort: number) => {
      const b = l0.gruende(staat, 1, staat === R ? angriff.id : 0, ort, 0);
      Object.assign(b, { menschen: w.menschen, mat: [...w.mat] as Material, orga: 1, grab: staat === U ? 1 : 0, hand: 1, erf: 0.5 });
      return b;
    };
    const ab = Array.from({ length: 4 }, () => neu(U, feld));
    for (let i = 0; i < 24; i++) neu(R, von[i % 2] as number);
    for (let t = 1; t <= 24 * 400; t++) {
      z.stunde++;
      angriff.plan = Math.max(0, angriff.plan - spiel.armee.planVerfallJeStunde);
      const l = new Lage(sim.rahmen, z);
      bewegeUndKaempfe(l);
      l.raeumeAuf();
      if (t % 24 === 0) stadttag(l);
      for (const b of z.brigaden) {
        // Eingeschlossene leben von dem, was sie haben
        if (b.staat === U && !offen)
          b.vorrat = Math.max(0, b.vorrat - spiel.nachschub.kampfFaktor / (24 * spiel.nachschub.vorratTage * spiel.haeuserkampf.vorrat));
        else b.vorrat = 1;
        if (b.staat === R || offen) {
          b.mat[4] = w.mat[4];
          if (t % 24 === 0) b.menschen = Math.min(w.menschen, b.menschen + Math.round(w.menschen * spiel.menschen.auffrischenProTag));
        }
        if (b.staat === R && b.orga > 0.8 && b.ort !== feld && !b.weg.length) b.weg = [feld];
      }
      if (ab.every((b) => b.ort !== feld || b.menschen < 200))
        return { tage: t / 24, tote: [z.staaten[R]?.gefallen, z.staaten[U]?.gefallen] };
    }
    return { tage: Infinity, tote: [z.staaten[R]?.gefallen, z.staaten[U]?.gefallen] };
  };
  const [ohne, auf, zu] = [sturm(true, false), sturm(true, true), sturm(false, true)];
  console.log(
    `         Ohne Abschnitte ${ohne.tage.toFixed(1)} Tage, Verluste mit offenem Nachschub ${auf.tote.join(" zu ")}, eingeschlossen ${zu.tote.join(" zu ")}`,
  );
  zeige("Sturm bei offenem Nachschub, Tage", auf.tage, 30, 280);
  zeige("Eingeschlossen, Tage", zu.tage, 8, 160);
  // Kein Band: Für das Verhältnis gibt es keine Quelle, nur die Regel, dass Einschließen den Kampf verkürzt
  console.log(`         Eingeschlossen dauert es ${Math.round((100 * zu.tage) / auf.tage)} % so lange`);
}

console.log(daneben ? `\n${daneben} Werte liegen außerhalb der Bänder.` : "\nAlle Werte liegen in den Bändern.");
process.exitCode = daneben ? 1 : 0;
