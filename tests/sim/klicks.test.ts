import { expect, it } from "vitest";
import { reihe } from "../../src/shared/abschnitt.ts";
import { type Aktion, G, Spielfehler } from "../../src/sim/index.ts";
import { HUB } from "../../src/sim/zustand.ts";
import { seitenVon } from "../../src/web/lage.ts";
import { standVon } from "../../src/web/planung.ts";
import { vorschlaege } from "../../src/web/vorschlaege.ts";
import { armeen, grenze, haupt, heer, karte, lauf, nachbarn, nr, partie, sim, tu } from "./hilfe.ts";

/** Türkei gegen Syrien, ein Bewegungskrieg. Wer viel klickt, sieht jede Zelle und schickt zuerst Truppen dorthin, wo niemand steht. */
function krieg(vielfaches: number, tage: number, gemeinsam = false) {
  const { z, ids } = partie(["TUR", "SYR"]);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  let befehle = 0;
  const befiehl = (a: Aktion) => {
    befehle++;
    try {
      tu(z, ids[0], a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  const alle = armeen(z, "TUR").map((a) => a.id);
  tu(z, ids[0], { typ: "front.setzen", armeen: alle, punkte: [grenze(z, wir, sie)], gegner: sie, dazu: false });
  lauf(z, 120);
  const vorher = z.besitz.slice();
  const { netz } = sim.rahmen;
  const vorn = armeen(z, "TUR").filter((a) => a.auftrag === "front");
  for (const a of vorn) {
    const ziel = netz.depots.filter((d) => z.besitz[d] === sie).sort((x, y) => netz.km(x, a.anker) - netz.km(y, a.anker))[0] as number;
    befiehl({ typ: "plan.setzen", armeen: [a.id], ziele: [ziel], art: 2, haltung: 2 });
  }
  befiehl({ typ: "angriff.start", armeen: vorn.map((a) => a.id), in: 0 });
  const wenige = befehle;
  for (let t = 0; t < tage * 24; t++) {
    const erlaubt = wenige + (wenige * (vielfaches - 1) * (t + 6)) / (tage * 24);
    if (t % 6 === 0 && befehle < erlaubt) {
      const wehr = new Map<number, number>();
      for (const b of heer(z, "SYR")) wehr.set(b.ort, (wehr.get(b.ort) ?? 0) + b.orga);
      const m = new Map<number, number[]>();
      for (const b of heer(z, "TUR")) {
        if (b.lage || b.orga < 0.55) continue;
        const ziel = nachbarn(b.ort)
          .filter((i) => z.besitz[i] === sie)
          .sort((x, y) => (wehr.get(x) ?? 0) - (wehr.get(y) ?? 0))[0];
        if (ziel !== undefined) m.set(ziel, [...(m.get(ziel) ?? []), b.id]);
      }
      const reihe = [...m].sort((x, y) => (wehr.get(x[0]) ?? 0) / x[1].length - (wehr.get(y[0]) ?? 0) / y[1].length);
      if (gemeinsam) {
        // Von Hand das Beste aus dem neuen Werkzeug holen: alles aus zwei Zellen Umkreis zugleich auf die schwächste Stelle
        const frei = new Map(heer(z, "TUR").flatMap((b) => (b.lage || b.orga < 0.55 ? [] : [[b.id, b.ort] as const])));
        for (const [ziel] of reihe) {
          const nah = new Set(nachbarn(ziel).flatMap((i) => [i, ...nachbarn(i)]));
          const brigaden = [...frei].filter(([, ort]) => nah.has(ort)).map(([id]) => id);
          if (brigaden.length < 2 || befehle >= erlaubt) continue;
          for (const id of brigaden) frei.delete(id);
          befiehl({ typ: "brigade.marsch", brigaden, ziel, zusammen: true });
        }
        sim.tick(z);
        continue;
      }
      // Dazu ständig neue Aufträge für jedes Geschwader, dorthin, wo am meisten gekämpft wird
      const zone = karte.zone[(reihe[0]?.[0] ?? haupt("SYR")) as number] as number;
      for (const g of z.geschwader)
        if (g.staat === wir && befehle < erlaubt && t % 24 === 0)
          befiehl({ typ: "luft.auftrag", geschwader: [g.id], auftrag: g.art === HUB || g.id % 3 ? 2 : 1, zone, ziel: -1 });
      // Und jede Flotte bekommt täglich eine andere Seezone vor der Küste des Gegners
      const kueste = sim.rahmen.see.haefen.filter((h) => z.besitz[h] === sie).map((h) => karte.seezone[h] as number);
      for (const f of z.flotten)
        if (f.staat === wir && kueste.length && befehle < erlaubt && t % 24 === 0)
          befiehl({ typ: "see.auftrag", flotten: [f.id], auftrag: 1 + ((t / 24) % 5), zone: kueste[(t / 24) % kueste.length] as number });
      for (const [ziel, brigaden] of reihe) if (befehle < erlaubt) befiehl({ typ: "brigade.marsch", brigaden, ziel });
    }
    sim.tick(z);
  }
  let gewonnen = 0;
  for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
  return { befehle, gewonnen };
}

it("gemeinsame Angriffe von Hand bringen bei zehnmal so vielen Befehlen höchstens doppelten Erfolg", () => {
  const ruhig = krieg(1, 20);
  const eifrig = krieg(10, 20, true);
  expect(eifrig.befehle).toBeGreaterThanOrEqual(ruhig.befehle * 7);
  expect(eifrig.gewonnen).toBeLessThanOrEqual(ruhig.gewonnen * 2);
}, 60_000);

/**
 * Dasselbe mit Schwerpunkt und Zange. Ruhig (basis 0) heißt: neu planen, wenn ein Plan erfüllt ist, sonst nichts.
 * Eifrig heißt: `vielfaches` mal so viele Befehle, jeden Tag anderer Schwerpunkt und neue Treffpunkte.
 */
function operation(vielfaches: number, tage: number, basis = 0) {
  const { z, ids } = partie(["TUR", "SYR"]);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  let befehle = 0;
  const befiehl = (a: Aktion) => {
    befehle++;
    try {
      tu(z, ids[0], a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  tu(z, ids[0], {
    typ: "front.setzen",
    armeen: armeen(z, "TUR").map((a) => a.id),
    punkte: [grenze(z, wir, sie)],
    gegner: sie,
    dazu: false,
  });
  lauf(z, 120);
  const vorher = z.besitz.slice();
  const { netz } = sim.rahmen;
  const vorn = armeen(z, "TUR")
    .filter((a) => a.auftrag === "front")
    .sort((a, b) => a.id - b.id);
  tu(z, ids[0], { typ: "gruppe.neu", armeen: vorn.map((a) => a.id), name: "Süd" });
  const gruppe = z.gruppen.at(-1)?.id ?? 0;
  const ziele = () => netz.depots.filter((d) => z.besitz[d] === sie);
  const plane = (runde: number, nurFertige = false) => {
    const schwer = vorn[runde % vorn.length];
    if (schwer && !nurFertige) befiehl({ typ: "gruppe.schwerpunkt", gruppe, armee: schwer.id, stufe: 2 });
    for (let i = 0; i + 1 < vorn.length; i += 2) {
      const [a, b] = [vorn[i], vorn[i + 1]] as [(typeof vorn)[number], (typeof vorn)[number]];
      if (nurFertige && (a.los || b.los)) continue;
      const treff = ziele().sort((x, y) => netz.km(x, a.anker) + netz.km(x, b.anker) - netz.km(y, a.anker) - netz.km(y, b.anker));
      const t = treff[runde % Math.min(3, treff.length || 1)];
      if (t !== undefined) befiehl({ typ: "plan.zange", armeen: [a.id, b.id], treff: t });
      befiehl({ typ: "angriff.start", armeen: [a.id, b.id], in: 0 });
    }
  };
  /** Gewonnene Zellen am Ende jedes Tages, solange der Gegner noch kämpft */
  const verlauf: number[] = [];
  plane(0);
  for (let t = 0; t < tage; t++) {
    if (!basis) plane(t, true);
    else for (let r = 1; befehle < (basis * vielfaches * (t + 1)) / tage; r++) plane(t + r);
    lauf(z, 24);
    if (z.staaten[sie]?.kapituliert) break;
    let gewonnen = 0;
    for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
    verlauf.push(gewonnen);
  }
  return { befehle, verlauf };
}

/**
 * Dasselbe mit gezeichneten Angriffslinien. Einmal geplant heißt: vier Linien hintereinander, danach kein Befehl mehr.
 * Eifrig heißt: jeden Tag mehrmals neue Linien dorthin, wo gerade die wenigsten Gegner stehen.
 */
function linien(vielfaches: number, tage: number, basis = 0) {
  const { z, ids } = partie(["TUR", "SYR"]);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  let befehle = 0;
  const befiehl = (a: Aktion) => {
    befehle++;
    try {
      tu(z, ids[0], a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  const alle = armeen(z, "TUR").map((a) => a.id);
  tu(z, ids[0], { typ: "front.setzen", armeen: alle, punkte: [grenze(z, wir, sie)], gegner: sie, dazu: false });
  lauf(z, 120);
  const vorher = z.besitz.slice();
  /** Feindliche Zellen in so vielen Schritten Entfernung vor der Front */
  const tief = (schritte: number) => {
    const da = new Set([...z.besitz.keys()].filter((i) => z.besitz[i] === wir));
    let ring = [...da];
    for (let n = 0; n < schritte; n++) {
      ring = [...new Set(ring.flatMap(nachbarn))].filter((i) => z.besitz[i] === sie && !da.has(i));
      for (const i of ring) da.add(i);
    }
    return reihe(karte.nachbarn, ring, (x, y) => sim.rahmen.netz.km(x, y));
  };
  const zeichne = (tiefe: number, dazu: boolean) => {
    const punkte = tief(tiefe).slice(0, 400);
    if (punkte.length) befiehl({ typ: "plan.linie", armeen: alle, punkte, dazu });
  };
  for (const [n, t] of [2, 4, 6, 8].entries()) zeichne(t, n > 0);
  befiehl({ typ: "angriff.start", armeen: alle, in: 0 });
  const verlauf: number[] = [];
  for (let t = 0; t < tage; t++) {
    for (let r = 0; basis && befehle < (basis * vielfaches * (t + 1)) / tage; r++) {
      zeichne(1 + ((t + r) % 4), false);
      befiehl({ typ: "angriff.start", armeen: alle, in: 0 });
    }
    lauf(z, 24);
    if (z.staaten[sie]?.kapituliert) break;
    let gewonnen = 0;
    for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
    verlauf.push(gewonnen);
  }
  return { befehle, verlauf };
}

/**
 * Dasselbe als Operation in Phasen. Einmal geplant heißt: zwei Phasen mit je drei Etappen, danach kein Befehl mehr.
 * Eifrig heißt: ständig neue Ziele, andere Phasen und Phasen, die von Hand beginnen.
 */
function phasen(vielfaches: number, tage: number, basis = 0, mitLuft = false, mitStand = false) {
  const { z, ids } = partie(["TUR", "SYR"]);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  let befehle = 0;
  const befiehl = (a: Aktion) => {
    befehle++;
    try {
      tu(z, ids[0], a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  const alle = armeen(z, "TUR").map((a) => a.id);
  tu(z, ids[0], { typ: "front.setzen", armeen: alle, punkte: [grenze(z, wir, sie)], gegner: sie, dazu: false });
  lauf(z, 120);
  const vorher = z.besitz.slice();
  const { netz } = sim.rahmen;
  const ziele = (anker: number) => netz.depots.filter((d) => z.besitz[d] === sie).sort((x, y) => netz.km(x, anker) - netz.km(y, anker));
  const vorn = armeen(z, "TUR").sort((a, b) => a.id - b.id);
  for (const a of vorn) befiehl({ typ: "plan.setzen", armeen: [a.id], ziele: ziele(a.anker).slice(0, 3), art: 0, haltung: 1 });
  const halb = Math.ceil(vorn.length / 2);
  const gruppen = [vorn.slice(0, halb), vorn.slice(halb)].map((l) => l.map((a) => a.id)).filter((l) => l.length);
  befiehl({ typ: "operation.neu", name: "Einmal", phasen: gruppen });
  const op = z.operationen.at(-1)?.id as number;
  befiehl({ typ: "operation.beginn", operation: op, phase: 1, beginn: [1, 24] });
  // Dazu Luftunterstützung und ein Schlag auf das Depot je Phase. Eifrig heißt: ständig andere Geschwader, Ziele und Stunden.
  const jets = z.geschwader.filter((g) => g.staat === wir).map((g) => g.id);
  const einsatz = (nr: number, r: number) => {
    const a = vorn.find((x) => x.id === gruppen[nr]?.[r % (gruppen[nr]?.length ?? 1)]) as (typeof vorn)[number];
    const da = z.operationen.find((o) => o.id === op)?.phasen[nr]?.einsaetze.filter((e) => e.stand < 2) ?? [];
    const leer = { typ: "operation.einsatz", operation: op, phase: nr, ziel: -1, zone: -1, folgt: 0, wer: [], n: [0, 0, 0] } as const;
    const wer = jets.filter((_, i) => (i + r) % 2 === nr);
    const zone = karte.zone[a.anker] as number;
    const [flug, schlag] = [0, 1].map((art) => da.find((e) => e.art === art)?.id ?? 0) as [number, number];
    befiehl({ ...leer, einsatz: flug, art: 0, auftrag: 2, zone, folgt: a.id, wer, nach: r % 12, n: [0, 0, 0] });
    const ziel = ziele(a.anker)[r % 2];
    if (ziel !== undefined) befiehl({ ...leer, einsatz: schlag, art: 1, auftrag: 0, ziel, wer: [], nach: 12 + (r % 12), n: [30, 5, 2] });
  };
  if (mitLuft) for (const nr of [0, 1]) einsatz(nr, 0);
  befiehl({ typ: "operation.start", operation: op, in: 0 });
  const verlauf: number[] = [];
  for (let t = 0; t < tage; t++) {
    for (let r = t; basis && befehle < (basis * vielfaches * (t + 1)) / tage; r++) {
      const a = vorn[r % vorn.length] as (typeof vorn)[number];
      const ziel = ziele(a.anker)[r % 3];
      if (mitStand) {
        // Ganze Pläne schieben: jedes Mal andere Ziele und andere Vorgaben, wie beim Ziehen auf der Karte
        const alt = standVon(sim.viewFor(z, ids[0] as string), a.id);
        const l = ziele(a.anker).slice(r % 2, (r % 2) + 3);
        if (alt && l.length)
          befiehl({ typ: "plan.stand", staende: [{ ...alt, ziele: l, linien: [], umgang: [[l[0] as number, l[1] ? r % 3 : 0]] }] });
      } else if (ziel !== undefined) befiehl({ typ: "plan.setzen", armeen: [a.id], ziele: [ziel], art: r % 3, haltung: 2 });
      befiehl({ typ: "operation.zuteilen", operation: op, armeen: [a.id], phase: r % 2 });
      befiehl({ typ: "operation.phase", operation: op, phase: r % 2, los: true });
      if (mitLuft) einsatz(r % 2, r);
    }
    lauf(z, 24);
    if (z.staaten[sie]?.kapituliert) break;
    let gewonnen = 0;
    for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
    verlauf.push(gewonnen);
  }
  return { befehle, verlauf };
}

it("eine Operation einmal planen und laufen lassen bringt mindestens halb so viel wie ständiges Nachsteuern", () => {
  const ruhig = phasen(1, 16);
  const eifrig = phasen(10, 16, ruhig.befehle);
  expect(ruhig.verlauf.at(-1)).toBeGreaterThan(5);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 7);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 60_000);

it("Pläne auf der Karte ständig zu verschieben bringt höchstens doppelten Erfolg", () => {
  const ruhig = phasen(1, 16);
  const eifrig = phasen(10, 16, ruhig.befehle, false, true);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 7);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 60_000);

it("auch mit Luftwaffe und Fernschlägen im Plan bringt ständiges Umplanen höchstens doppelten Erfolg", () => {
  const ruhig = phasen(1, 16, 0, true);
  const eifrig = phasen(10, 16, ruhig.befehle, true);
  expect(ruhig.verlauf.at(-1)).toBeGreaterThan(5);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 7);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 60_000);

it("wer einmal vier Linien zeichnet, kommt mindestens fast so weit wie jemand, der ständig neu zeichnet", () => {
  const ruhig = linien(1, 16);
  const eifrig = linien(10, 16, ruhig.befehle);
  for (const [t, n] of ruhig.verlauf.entries()) if (t >= 3) expect(n).toBeGreaterThanOrEqual((eifrig.verlauf[t] ?? 0) * 0.7);
  expect(ruhig.verlauf.at(-1)).toBeGreaterThan(5);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 7);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 60_000);

it("auch mit Schwerpunkt und Zange bringt ständiges Umplanen höchstens doppelten Erfolg", () => {
  // Eine Kapitulation bringt auf einen Schlag das ganze Land. Verglichen wird deshalb bis dahin, und wie schnell es so weit ist.
  const ruhig = operation(1, 16);
  const eifrig = operation(10, 16, ruhig.befehle);
  expect(ruhig.verlauf.at(-1)).toBeGreaterThan(5);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 7);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 60_000);

it("zehnmal so viele Klicks bringen höchstens doppelten Erfolg", () => {
  const ruhig = krieg(1, 20);
  const eifrig = krieg(10, 20);
  expect(ruhig.gewonnen).toBeGreaterThan(5);
  expect(eifrig.befehle).toBeGreaterThanOrEqual(ruhig.befehle * 9);
  expect(eifrig.gewonnen).toBeLessThanOrEqual(ruhig.gewonnen * 2);
}, 60_000);

/**
 * Ein Ziel je Armee und danach „weiter vorrücken“. Eifrig heißt: dazu ständig andere Regeln, Verteidigungsarten, Generäle und Pläne.
 */
function weiter(danach: number, tage: number, basis = 0) {
  const { z, ids } = partie(["TUR", "SYR"]);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  let befehle = 0;
  const befiehl = (a: Aktion) => {
    befehle++;
    try {
      tu(z, ids[0], a);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  const alle = armeen(z, "TUR").map((a) => a.id);
  tu(z, ids[0], { typ: "front.setzen", armeen: alle, punkte: [grenze(z, wir, sie)], gegner: sie, dazu: false });
  lauf(z, 120);
  const vorher = z.besitz.slice();
  const { netz } = sim.rahmen;
  const vorn = armeen(z, "TUR").filter((a) => a.auftrag === "front");
  const plane = (a: (typeof vorn)[number], n: number) => {
    const ziel = netz.depots.filter((d) => z.besitz[d] === sie).sort((x, y) => netz.km(x, a.anker) - netz.km(y, a.anker))[n];
    if (ziel !== undefined) befiehl({ typ: "plan.setzen", armeen: [a.id], ziele: [ziel], haltung: 2, danach });
  };
  for (const a of vorn) plane(a, 0);
  befiehl({ typ: "angriff.start", armeen: vorn.map((a) => a.id), in: 0 });
  const verlauf: number[] = [];
  for (let t = 0; t < tage; t++) {
    for (let r = 0; basis && befehle < (basis * 10 * (t + 1)) / tage; r++) {
      const a = vorn[(t + r) % vorn.length] as (typeof vorn)[number];
      const b = vorn[(t + r + 1) % vorn.length] as (typeof vorn)[number];
      if (r % 4 === 0) befiehl({ typ: "general.tauschen", armeen: [a.id, b.id] });
      else if (r % 4 === 1) befiehl({ typ: "armee.verteidigung", armeen: [a.id], art: (t + r) % 4 });
      else if (r % 4 === 2)
        befiehl({ typ: "armee.regeln", armee: a.id, regeln: [{ wenn: [3, 30 + (r % 40), 0], dann: [1, 0], scharf: true }] });
      else {
        plane(a, t % 2);
        befiehl({ typ: "angriff.start", armeen: [a.id], in: 0 });
      }
    }
    lauf(z, 24);
    if (z.staaten[sie]?.kapituliert) break;
    let gewonnen = 0;
    for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
    verlauf.push(gewonnen);
  }
  return { befehle, verlauf };
}

it("mit „weiter vorrücken“ genügt ein einziger Plan", () => {
  const halten = weiter(0, 20);
  const ruhig = weiter(2, 20);
  const eifrig = weiter(2, 20, ruhig.befehle);
  // Wer nur anhält, kommt nach dem ersten Ziel nicht weiter
  expect(ruhig.verlauf.at(-1)).toBeGreaterThan((halten.verlauf.at(-1) ?? 0) * 1.3);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 5);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 90_000);

/**
 * Ein Plan je Armee, dazu einmal Vorgaben und ein Feuerbefehl. Eifrig heißt: ständig neues Feuer auf das Gefecht, das gerade auf der
 * Kippe steht, und ständig andere Vorgaben. Die Pläne bleiben gleich, gemessen wird also nur das neue Werkzeug.
 */
function feuer(tage: number, basis = 0) {
  const { z, ids } = partie(["TUR", "SYR"]);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  let befehle = 0;
  let angekommen = 0;
  const befiehl = (a: Aktion) => {
    befehle++;
    try {
      tu(z, ids[0], a);
      if (a.typ === "armee.feuer") angekommen++;
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  };
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  const alle = armeen(z, "TUR").map((a) => a.id);
  tu(z, ids[0], { typ: "front.setzen", armeen: alle, punkte: [grenze(z, wir, sie)], gegner: sie, dazu: false });
  lauf(z, 120);
  const vorher = z.besitz.slice();
  const { netz } = sim.rahmen;
  const vorn = armeen(z, "TUR").filter((a) => a.auftrag === "front");
  for (const a of vorn) {
    const ziel = netz.depots.filter((d) => z.besitz[d] === sie).sort((x, y) => netz.km(x, a.anker) - netz.km(y, a.anker))[0] as number;
    befiehl({ typ: "plan.setzen", armeen: [a.id], ziele: [ziel], haltung: 2, danach: 2 });
  }
  befiehl({ typ: "armee.vorgabe", armeen: alle, vorgabe: { abloesen: 40, verluste: 30, dann: 0, granaten: 20 } });
  befiehl({ typ: "angriff.start", armeen: vorn.map((a) => a.id), in: 0 });
  /** Das Gefecht, das am ehesten kippt */
  const knapp = () => {
    const g = Object.entries(sim.viewFor(z, ids[0] as string).gefechte).filter(([, x]) => (x[G.wir] as number) > 0);
    return Number(g.sort((x, y) => Math.abs((x[1][G.stand] as number) - 50) - Math.abs((y[1][G.stand] as number) - 50))[0]?.[0] ?? -1);
  };
  const ziele = (r: number) => {
    const m = knapp();
    if (m >= 0) befiehl({ typ: "armee.feuer", armeen: alle, ziel: m, stunden: 24 + 12 * (r % 4) });
  };
  const verlauf: number[] = [];
  for (let t = 0; t < tage * 24; t++) {
    if (!basis && t === 6) ziele(0);
    if (basis && t % 3 === 0)
      for (let r = t / 3; befehle < basis + (basis * 9 * (t + 3)) / (tage * 24); r++) {
        const danach = befehle;
        if (r % 3 < 2) ziele(r);
        if (r % 3 === 2 || befehle === danach) {
          const a = vorn[r % vorn.length] as (typeof vorn)[number];
          const vorgabe = { abloesen: 20 + 10 * (r % 5), verluste: 10 * (r % 5), dann: 0, granaten: 10 * (r % 4) };
          befiehl({ typ: "armee.vorgabe", armeen: [a.id], vorgabe });
        }
      }
    sim.tick(z);
    if (z.staaten[sie]?.kapituliert) break;
    if (t % 24 < 23) continue;
    let gewonnen = 0;
    for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
    verlauf.push(gewonnen);
  }
  return { befehle, angekommen, verlauf };
}

it("ständig neue Feuerbefehle und Vorgaben bringen höchstens doppelten Erfolg", () => {
  const ruhig = feuer(16);
  const eifrig = feuer(16, ruhig.befehle);
  expect(ruhig.verlauf.at(-1)).toBeGreaterThan(5);
  expect(eifrig.angekommen).toBeGreaterThan(10);
  expect(eifrig.befehle / eifrig.verlauf.length).toBeGreaterThanOrEqual((ruhig.befehle / ruhig.verlauf.length) * 7);
  expect(eifrig.verlauf.length).toBeGreaterThanOrEqual(ruhig.verlauf.length / 2);
  for (const [t, n] of eifrig.verlauf.entries()) if (t >= 3) expect(n).toBeLessThanOrEqual((ruhig.verlauf[t] ?? 100) * 2);
}, 60_000);

/** Der Stab schlägt vor, jemand nimmt alles an und sieht alle so viele Stunden nach */
function rat(alleStunden: number, tage: number, seed: number) {
  const { z, ids } = partie(["TUR", "SYR"], "dauerwelt", seed);
  const [wir, sie] = [nr("TUR"), nr("SYR")];
  tu(z, ids[1], { typ: "vertretung", an: true });
  tu(z, ids[0], { typ: "krieg.erklaeren", an: sie });
  lauf(z, 48);
  const vorher = z.besitz.slice();
  let befehle = 0;
  const verlauf: number[] = [];
  for (let t = 0; t < tage * 24; t++) {
    if (t % alleStunden === 0) {
      const a = sim.viewFor(z, ids[0] as string);
      for (const v of vorschlaege({ k: karte, a, seiten: seitenVon(karte, a) })) {
        for (const x of v.aktionen) tu(z, ids[0], x);
        befehle++;
      }
    }
    sim.tick(z);
    if (z.staaten[sie]?.kapituliert) break;
    if (t % 24 < 23) continue;
    let gewonnen = 0;
    for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === wir && vorher[i] !== wir) gewonnen++;
    verlauf.push(gewonnen);
  }
  return { befehle, verlauf };
}

it("wer jeden Vorschlag des Stabs sofort annimmt, hat höchstens doppelten Erfolg", () => {
  // Anfangs geht es um ein Dutzend Zellen. Ein einzelner Verlauf entscheidet da nichts, deshalb zählen sechs zusammen.
  const seeds = [7, 8, 9, 10, 11, 12];
  const [selten, oft] = [24, 3].map((h) => seeds.map((seed) => rat(h, 16, seed).verlauf)) as [number[][], number[][]];
  const summe = (l: number[][], t: number) => l.reduce((n, v) => n + (v[t] as number), 0);
  for (const v of selten) expect(v.at(-1)).toBeGreaterThan(5);
  for (const [i, v] of oft.entries()) expect(v.length).toBeGreaterThanOrEqual((selten[i]?.length ?? 0) / 2);
  // Verglichen wird, solange der Gegner überall noch kämpft
  const tage = Math.min(...[...selten, ...oft].map((v) => v.length));
  expect(tage).toBeGreaterThan(8);
  // Die ersten Tage marschieren alle erst an, dort entscheidet der Zufall über einzelne Zellen
  for (let t = 7; t < tage; t++) expect(summe(oft, t)).toBeLessThanOrEqual(summe(selten, t) * 2);
  // Und wer am selben Spieltag selbst einmal geplant hat, steht nicht schlechter da als mit dem Stab
  expect(oft[0]?.[8]).toBeLessThanOrEqual(krieg(1, 6).gewonnen * 1.3);
}, 180_000);
