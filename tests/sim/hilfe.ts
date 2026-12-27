import { spiel } from "../../spiel.config.ts";
import { leseKarte } from "../../scripts/karte/lesen.ts";
import { KEIN_NACHBAR } from "../../src/shared/karte.ts";
import heere from "../../src/shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../../src/shared/streitkraefte.ts";
import { type Aktion, erstelleSim, type Zustand } from "../../src/sim/index.ts";

export const karte = leseKarte();
export const HEERE = heere as unknown as Record<string, Streitkraft>;
export const sim = erstelleSim(spiel, karte, HEERE);
export const nr = (id: string) => karte.staaten.findIndex((s) => s.id === id);
/** Neue Partie mit Spielenden, die gleich ihren Staat führen */
export function partie(staaten: string[], art: "dauerwelt" | "spielabend" = "dauerwelt", seed = 7) {
  const z = sim.neueWelt({ seed, art });
  const ids = staaten.map((s, i) => {
    const id = sim.applySystem(z, { typ: "beitreten", name: `Spieler ${i + 1}` }) as string;
    sim.applyAction(z, id, { typ: "staat", staat: s });
    return id;
  });
  return { z, ids };
}
export const lauf = (z: Zustand, stunden: number, s = sim) => {
  for (let t = 0; t < stunden; t++) s.tick(z);
};
export const tu = (z: Zustand, id: string | undefined, a: Aktion) => sim.applyAction(z, id as string, a);
export const heer = (z: Zustand, staat: string) => z.brigaden.filter((b) => b.staat === nr(staat));
export const armeen = (z: Zustand, staat: string) => z.armeen.filter((a) => a.staat === nr(staat));

export const haupt = (id: string) => karte.staaten[nr(id)]?.haupt ?? -1;
export const R = nr("RUS");
export const U = nr("UKR");
export const kopie = (z: Zustand) => sim.entpacke(sim.packe(z));
export const ausgeglichen = (z: Zustand) =>
  sim
    .bilanz(z)
    .flat()
    .every((x) => x === 0);
/** Nach Eingriffen in Lager und Bestände: Der Anfangsbestand passt wieder zu dem, was da ist */
export function buche(z: Zustand) {
  sim.bilanz(z).forEach((fehler, s) => {
    fehler.forEach((x, i) => {
      const anfang = z.staaten[s]?.bilanz.anfang as number[];
      anfang[i] = (anfang[i] as number) + x;
    });
  });
}
export const nachbarn = (i: number) => [0, 1, 2, 3, 4, 5].map((e) => karte.nachbarn[i * 6 + e] as number).filter((m) => m !== KEIN_NACHBAR);
/** Eine Zelle von `wir` an der Grenze zu `sie` */
export const grenze = (z: Zustand, wir: number, sie: number) =>
  [...z.besitz.keys()].find((i) => z.besitz[i] === wir && nachbarn(i).some((m) => z.besitz[m] === sie)) ?? -1;
/** Russland und Ukraine an der Front, die KI führt niemanden mehr */
export function front() {
  const { z, ids } = partie(["RUS", "UKR"]);
  const [r, u] = ids as [string, string];
  const da = armeen(z, "RUS").filter((a) => a.auftrag === "front");
  return { z, r, u, da, id: da.map((a) => a.id) as [number, number, number, number] };
}
/** Eine russische Brigade neben einer leeren ukrainischen Zelle */
export function luecke() {
  const f = front();
  const { z } = f;
  for (const b of heer(z, "RUS")) {
    const m = nachbarn(b.ort).find((i) => z.besitz[i] === U);
    if (m === undefined) continue;
    for (const x of heer(z, "UKR")) if (x.ort === m || nachbarn(m).includes(x.ort)) x.ort = haupt("UKR");
    return { ...f, b, m };
  }
  throw new Error("keine Lücke");
}
/** Macht aus einem gepackten Spielstand einen von vor den Vorgaben je Ziel */
export function ohneUmgang(o: Record<string, unknown>) {
  o.version = 19;
  for (const a of o.armeen as Record<string, unknown>[]) delete a.umgang;
}
/** Macht aus einem gepackten Spielstand einen von vor den gemeinsamen Angriffen. Takt und Stunde stehen am Ende jeder Brigadenzeile. */
export function ohneVerabredung(o: Record<string, unknown>) {
  ohneUmgang(o);
  o.version = 18;
  o.brigaden = (o.brigaden as unknown[][]).map((w) => w.slice(0, 20));
}
/** Macht aus einem gepackten Spielstand einen von vor Angriffsweise, Häuserkampf und Erfahrung */
export function ohneWeisen(o: Record<string, unknown>) {
  ohneUmgang(o);
  o.version = 17;
  delete o.staedte;
  for (const a of o.armeen as Record<string, unknown>[]) for (const f of ["weise", "weiseBei", "weiseGilt"]) delete a[f];
  for (const g of (o.gefechte ?? []) as Record<string, unknown>[])
    for (const f of ["weise", "nutzen", "dichte", "ausweicht", "drohnen"]) delete g[f];
  // Erfahrung und Verabredung stehen am Ende jeder Brigadenzeile
  o.brigaden = (o.brigaden as unknown[][]).map((w) => w.slice(0, 19));
}
/** Derselbe Spielstand ohne gesammelte Erfahrung und laufende Angriffsweisen, die kein älterer Stand kennen kann */
export function neutral(z: Zustand): Zustand {
  const o = JSON.parse(sim.packe(z)) as Record<string, unknown>;
  ohneWeisen(o);
  return sim.entpacke(JSON.stringify(o));
}
/** Macht aus einem gepackten Spielstand einen von vor den Alarmen der KI */
export function ohneAlarme(o: Record<string, unknown>) {
  ohneWeisen(o);
  o.version = 16;
  for (const s of o.staaten as Record<string, unknown>[]) for (const f of ["alarme", "ruhe"]) delete s[f];
}
/** Macht aus einem gepackten Spielstand einen von vor Verlauf, Feuerbefehl und Vorgaben */
export function ohneVerlauf(o: Record<string, unknown>) {
  ohneAlarme(o);
  o.version = 15;
  delete o.verlaeufe;
  for (const g of (o.gefechte ?? []) as Record<string, unknown>[]) delete g.buch;
  for (const g of (o.gruppen ?? []) as Record<string, unknown>[]) delete g.vorgabe;
  for (const a of o.armeen as Record<string, unknown>[])
    for (const f of ["feuerort", "feuerziel", "feuerende", "vorgabe", "anlauf", "ruhtBis"]) delete a[f];
}
/** Macht aus einem gepackten Spielstand einen von vor den Einsätzen von Luft und See in Operationen */
export function ohneEinsaetze(o: Record<string, unknown>) {
  ohneVerlauf(o);
  o.version = 14;
  for (const a of o.armeen as Record<string, unknown>[]) delete a.erstSee;
  for (const x of o.operationen as { phasen: Record<string, unknown>[] }[])
    for (const p of x.phasen) for (const f of ["einsaetze", "halt"]) delete p[f];
}
/** Macht aus einem gepackten Spielstand einen von vor den Operationen in Phasen */
export function ohnePhasen(o: Record<string, unknown>) {
  ohneEinsaetze(o);
  o.version = 13;
  delete o.operationen;
}
/** Macht aus einem gepackten Spielstand einen von vor dem Entsatzangriff */
export function ohneEntsatz(o: Record<string, unknown>) {
  ohnePhasen(o);
  o.version = 12;
  for (const a of o.armeen as Record<string, unknown>[]) delete a.entsetzt;
}
/** Macht aus einem gepackten Spielstand einen von vor Generälen, Regeln und Verteidigungsarten */
export function ohneFuehrung(o: Record<string, unknown>) {
  ohneEntsatz(o);
  o.version = 11;
  delete o.berichte;
  for (const a of o.armeen as Record<string, unknown>[])
    for (const f of ["danach", "fertig", "abwehr", "regeln", "general", "lauf"]) delete a[f];
}
/** Macht aus einem gepackten Spielstand einen von vor den wandernden Fronten: Jede Armee merkte sich nur zwei Enden */
export function ohneFronten(o: Record<string, unknown>) {
  ohneFuehrung(o);
  o.version = 10;
  delete o.fronten;
  for (const a of o.armeen as Record<string, unknown>[]) {
    for (const f of ["front", "linien", "rueckfall", "ausbau", "nachhut"]) delete a[f];
    Object.assign(a, { von: -1, bis: -1 });
  }
}
/** Macht aus einem gepackten Spielstand einen von vor Schwerpunkt, Zange und Kessel */
export function ohneOperation(o: Record<string, unknown>) {
  ohneFronten(o);
  o.version = 9;
  delete o.kessel;
  for (const a of o.armeen as Record<string, unknown>[]) for (const f of ["zange", "raeumt"]) delete a[f];
  for (const g of (o.gruppen ?? []) as Record<string, unknown>[]) for (const f of ["schwer", "stufe"]) delete g[f];
  for (const s of o.staaten as Record<string, unknown>[]) delete s.gefangen;
}
/** Macht aus einem gepackten Spielstand einen von vor der Eskalation */
export function ohneEskalation(o: Record<string, unknown>) {
  ohneOperation(o);
  o.version = 8;
  for (const f of ["atom", "netze", "enttarnt", "stoerungen", "drohungen", "vergeltung", "atomschlaege", "verwuestet", "ausgang"])
    delete o[f];
  for (const s of o.staaten as Record<string, unknown>[])
    for (const f of ["dienststab", "satelliten", "satBereit", "sprengkoepfe"]) delete s[f];
}
/** Macht aus einem gepackten Spielstand einen von vor der Politik: Allianzen waren Paare, jedes Land gehörte dem, der es hielt */
export function ohnePolitik(o: Record<string, unknown>) {
  ohneEskalation(o);
  o.version = 7;
  const pakte = o.pakte as number[][];
  for (const { mitglieder: m } of o.buende as { mitglieder: number[] }[])
    for (const a of m) for (const b of m) if (a < b && !pakte.some((p) => p[0] === a && p[1] === b)) pakte.push([a, b, 0]);
  for (const f of ["recht", "widerstand", "buende", "antraege", "reparationen", "neutral", "frieden"]) delete o[f];
  for (const s of o.staaten as Record<string, unknown>[]) for (const f of ["rueckhalt", "zuletzt", "verwaltung"]) delete s[f];
}
/** Macht aus einem gepackten Spielstand einen von vor der Industrie: Beschädigtes Gerät gab es nicht, es stand im Lager */
export function ohneIndustrie(o: Record<string, unknown>) {
  ohnePolitik(o);
  o.version = 6;
  for (const f of ["sanktionen", "lieferungen"]) delete o[f];
  for (const s of o.staaten as Record<string, unknown>[]) {
    (s.werkstatt as number[]).forEach((x, i) => {
      const lager = s.lager as number[];
      lager[1 + i] = (lager[1 + i] as number) + x;
    });
    for (const f of ["mobil", "leistung", "verschleiss", "vorrat", "foerderung", "zufuhr", "mangel", "werkstatt", "forschung"]) delete s[f];
    delete (s.bilanz as Record<string, unknown>).geliefert;
  }
}
/** Nimmt einem gepackten Spielstand alles, was mit dem Seekrieg dazukam */
export function ohneSee(o: Record<string, unknown>) {
  ohneIndustrie(o);
  o.version = 5;
  for (const f of ["flotten", "see", "gefahr", "durchfahrt", "zaehlung", "koepfe", "versenkungen"]) delete o[f];
  for (const s of o.staaten as Record<string, unknown>[]) {
    for (const f of ["seestab", "sperren", "kaper", "handel", "einfuhr", "versenkt"]) delete s[f];
    const kurz = (x: Record<string, unknown>, f: string) => {
      x[f] = (x[f] as number[]).slice(0, 17);
    };
    for (const f of ["lager", "linien", "anlauf", "rest"]) kurz(s, f);
    for (const f of ["anfang", "produziert", "verbraucht", "verloren"]) kurz(s.bilanz as Record<string, unknown>, f);
  }
}
export type Armee = Zustand["armeen"][number];
/** Macht aus einem gepackten Spielstand einen von vor dem Luftkrieg: fünf Güter, fünf Bataillonsarten, keine Geschwader */
export function ohneLuft(o: Record<string, unknown>) {
  const { version } = o;
  ohneSee(o);
  o.version = version;
  for (const f of ["geschwader", "stellungen", "schlaege", "schaeden", "einschlaege", "himmel"]) delete o[f];
  for (const s of o.staaten as Record<string, unknown>[]) {
    for (const f of ["luftstab", "fernstab", "feuer", "abwehr", "fern", "ursache"]) delete s[f];
    const kurz = (x: Record<string, unknown>, f: string) => {
      x[f] = (x[f] as number[]).slice(0, 5);
    };
    for (const f of ["lager", "linien", "anlauf", "rest"]) kurz(s, f);
    for (const f of ["anfang", "produziert", "verbraucht", "verloren"]) kurz(s.bilanz as Record<string, unknown>, f);
    for (const v of s.vorlagen as Record<string, unknown>[]) kurz(v, "bat");
  }
}
