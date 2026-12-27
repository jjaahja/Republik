/** Eine neue Partie: Truppen an ihre Plätze, Lager füllen, laufende Kriege und Verträge eintragen. */
import { eskalationVorgaben, leereEskalation } from "./abschreckung.ts";
import { seelage } from "./see.ts";
import { stelleBereit } from "./seestab.ts";
import { leeresMeer, seeVorgaben, stelleFlotteAuf } from "./seestart.ts";
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { BLOECKE, GRENZWACHT, KRIEGE, VERTRAEGE } from "../shared/politik.ts";
import { ersteZufuhr, foerdere, industrieVorgaben, startSanktionen } from "./industrie.ts";
import { ordne } from "./front.ts";
import { neuerGeneral } from "./generaele.ts";
import { stab } from "./ki.ts";
import { Lage, type Rahmen, soll } from "./lage.ts";
import { leerePolitik, rueckhaltVorgaben } from "./rueckhalt.ts";
import { luftVorgaben, mitDrohnen, stelleLuftAuf } from "./luftstart.ts";
import { bestand } from "./nachschub.ts";
import {
  type Alt1,
  type Armee,
  armeeVorgaben,
  type Auftrag,
  type Bataillone,
  type Bilanz,
  type Brigade,
  GRA,
  leer,
  type Material,
  nichts,
  SCHEMA,
  type Spielart,
  type StaatLage,
  type Vorrat,
  type Zustand,
} from "./zustand.ts";

const kopie = (m: readonly number[]) => [...m] as Material;
export const neueBilanz = (anfang: Vorrat): Bilanz => ({
  anfang: [...anfang],
  produziert: nichts(),
  verbraucht: nichts(),
  verloren: nichts(),
  geliefert: nichts(),
});

/** Wählt `zahl` Punkte, die möglichst weit auseinander liegen, der erste ist gesetzt */
export function streuePunkte(r: Rahmen, kandidaten: readonly number[], erster: number, zahl: number): number[] {
  const p = [erster];
  const abstand = kandidaten.map((i) => r.netz.km(i, erster));
  while (p.length < zahl) {
    let best = 0;
    for (let j = 1; j < abstand.length; j++) if ((abstand[j] as number) > (abstand[best] as number)) best = j;
    const neu = kandidaten[best];
    if (neu === undefined || (abstand[best] as number) <= 0) {
      // Weniger Orte als Armeen: von vorn
      p.push(p[p.length % Math.max(1, new Set(p).size)] as number);
      continue;
    }
    p.push(neu);
    for (let j = 0; j < abstand.length; j++) abstand[j] = Math.min(abstand[j] as number, r.netz.km(kandidaten[j] as number, neu));
  }
  return p;
}
export function neueArmee(z: Zustand, staat: number, name: string, auftrag: Auftrag, anker: number, gegner = -1): Armee {
  const a: Armee = {
    id: ++z.zaehler,
    staat,
    name,
    auftrag,
    anker,
    gegner,
    abstand: 2,
    ...armeeVorgaben(),
    general: neuerGeneral(z, staat),
  };
  z.armeen.push(a);
  return a;
}

export function neueWelt(r: Rahmen, o: { seed: number; art?: Spielart; alt?: Alt1; atom?: boolean }): Zustand {
  const { c, k, nr } = r;
  const art = o.art ?? "dauerwelt";
  const atom = o.atom ?? !o.alt;
  const stunde = o.alt?.stunde ?? 0;
  const z: Zustand = {
    version: SCHEMA,
    art,
    seed: o.seed >>> 0,
    zufall: o.seed >>> 0,
    start: o.alt?.start ?? c.zeit.start,
    stunde,
    ende: stunde + (art === "dauerwelt" ? c.zeit.dauerweltTage : c.zeit.abendTage) * 24,
    zaehler: o.alt?.zaehler ?? 0,
    spieler: o.alt?.spieler ?? {},
    besitz: Uint8Array.from(k.kontrolle),
    recht: r.recht.slice(),
    bau: new Uint8Array(k.n),
    staaten: [],
    brigaden: [],
    armeen: [],
    gruppen: [],
    operationen: [],
    fronten: [],
    kessel: [],
    gefechte: [],
    verlaeufe: [],
    bewegt: [],
    staedte: [],
    berichte: [],
    kriege: [],
    ultimaten: [],
    pakte: [],
    durchmarsch: [],
    ruhe: [],
    angebote: [],
    geschwader: [],
    stellungen: [],
    schlaege: [],
    schaeden: {},
    einschlaege: [],
    himmel: {},
    ...leeresMeer(r),
    sanktionen: startSanktionen(r),
    lieferungen: [],
    ...leerePolitik(r),
    ...leereEskalation(atom),
  };
  const erster = Date.parse(z.start);
  for (const [a, b, seit] of KRIEGE) {
    const x = nr.get(a);
    const y = nr.get(b);
    if (x === undefined || y === undefined) continue;
    const s = Math.round((Date.parse(seit) - erster) / 3600000);
    z.kriege.push({ id: ++z.zaehler, seit: s, angreifer: x, verteidiger: y, a: [x], b: [y], bewegung: 0 });
  }
  const paare = new Set<number>();
  const S = k.staaten.length;
  const pakt = (a: string, b: string) => {
    const x = nr.get(a);
    const y = nr.get(b);
    if (x === undefined || y === undefined || x === y) return;
    const key = Math.min(x, y) * S + Math.max(x, y);
    if (paare.has(key)) return;
    paare.add(key);
    z.pakte.push([Math.min(x, y), Math.max(x, y), 0]);
  };
  for (const b of BLOECKE) {
    const mitglieder = b.staaten.map((id) => nr.get(id)).filter((x) => x !== undefined);
    z.buende.push({ id: ++z.zaehler, name: b.name, mitglieder: mitglieder.sort((x, y) => x - y), austritt: [] });
  }
  for (const [a, b] of VERTRAEGE) pakt(a, b);

  const t = c.bataillone;
  const imKrieg = new Set(z.kriege.flatMap((w) => [...w.a, ...w.b]));
  for (let s = 0; s < S; s++) {
    const st: StaatLage = {
      reserve: 0,
      ausbildung: [],
      lager: nichts(),
      bilanz: neueBilanz(nichts()),
      linien: [...c.ruestung.startLinien] as Vorrat,
      anlauf: nichts().fill(1) as Vorrat,
      rest: nichts(),
      wirtschaft: imKrieg.has(s) ? 1 : 0,
      aushebung: imKrieg.has(s) ? 1 : 0,
      stab: true,
      ...luftVorgaben(),
      ...seeVorgaben(),
      ...industrieVorgaben(r, imKrieg.has(s)),
      vertretung: false,
      vorlagen: [
        { id: 1, name: "Leichte Brigade", bat: mitDrohnen(r, s, t.leicht) },
        { id: 2, name: "Mechanisierte Brigade", bat: mitDrohnen(r, s, t.mechanisiert) },
        { id: 3, name: "Panzerbrigade", bat: mitDrohnen(r, s, t.gepanzert) },
      ],
      gefallen: 0,
      gefangen: 0,
      anfangstruppe: 0,
      sichtungen: {},
      alarme: [],
      ruhe: {},
      meldungen: [],
      kapituliert: false,
      ...rueckhaltVorgaben(r, imKrieg.has(s)),
      ...eskalationVorgaben(r, s, atom),
    };
    z.staaten.push(st);
  }
  // Wer schon Krieg führt, hat längst Leute beim Gegner
  for (const w of z.kriege)
    for (const [x, y] of [
      [w.angreifer, w.verteidiger],
      [w.verteidiger, w.angreifer],
    ] as const)
      z.netze.push({ id: ++z.zaehler, staat: x, in: y, staerke: c.dienste.startNetz, seit: w.seit, bereit: 0 });
  for (const w of z.kriege) (z.staaten[w.verteidiger] as StaatLage).aushebung = 2;

  let l = new Lage(r, z);
  for (let s = 0; s < S; s++) {
    stelleHeerAuf(l, s);
    foerdere(l, s);
  }
  // Erst wenn alle stehen, kennen die Generäle ihre Gegner. Zum Start stehen die Truppen schon auf ihren Posten.
  l = new Lage(r, z);
  for (let s = 0; s < S; s++) ersteZufuhr(l, s);
  for (const a of z.armeen) {
    // Alle beginnen am selben Fleck, darum braucht es mehrere Durchgänge, bis jede Brigade einen Posten hat
    for (let i = 0; i < 6; i++) ordne(l, a);
    for (const b of l.jeArmee.get(a.id) ?? []) {
      if (b.posten >= 0) l.versetze(z.brigaden.indexOf(b), b.posten);
      b.weg = [];
      b.lage = 0;
      b.fort = 0;
      b.grab = a.auftrag === "reserve" ? 0 : a.gegner < 0 ? 1 : 0.5;
    }
  }
  // Wer schon Krieg führt, hat seine Rüstung längst darauf eingestellt
  for (const s of imKrieg) {
    stab(l, s, true, true);
    (z.staaten[s] as StaatLage).anlauf.fill(1);
  }
  for (const s of imKrieg) stelleBereit(l, s);
  seelage(l, 1);
  // Wo sich Heere seit Jahren gegenüberstehen, sind mehrere Linien tief Stellungen ausgebaut
  for (const a of z.armeen) {
    if (a.auftrag !== "front") continue;
    let ring = l.front(a.staat, a.gegner);
    const da = new Set(ring);
    for (let t = 0; t < c.armee.bauTiefeStart; t++) {
      const neu: number[] = [];
      for (const i of ring) {
        z.bau[i] = c.armee.bauStart;
        for (let e = i * 6; e < i * 6 + 6; e++) {
          const m = k.nachbarn[e] as number;
          if (m === KEIN_NACHBAR || da.has(m) || z.besitz[m] !== a.staat) continue;
          da.add(m);
          neu.push(m);
        }
      }
      ring = neu;
    }
  }
  return z;
}

function stelleHeerAuf(l: Lage, s: number) {
  const { r, z } = l;
  const { c, k, netz } = r;
  const land = k.staaten[s];
  const heer = land && r.heere[land.id];
  const lage = l.staat(s);
  if (!land || !heer) return;
  const eigene = netz.depots.filter((d) => z.besitz[d] === s);
  const mitte = land.haupt >= 0 && z.besitz[land.haupt] === s ? land.haupt : (eigene[0] ?? z.besitz.indexOf(s));
  if (mitte < 0) return;

  // Schwere und leichte Verbände gleichmäßig auf alle Armeen mischen
  const arten: number[] = [];
  const gesamt = heer.brigaden[0] + heer.brigaden[1] + heer.brigaden[2];
  const zaehler = [0, 0, 0];
  for (let i = 0; i < gesamt; i++) {
    let best = 0;
    let not = -Infinity;
    for (let v = 0; v < 3; v++) {
      const x = ((heer.brigaden[v] as number) * (i + 1)) / gesamt - (zaehler[v] as number);
      if (x > not) {
        not = x;
        best = v;
      }
    }
    zaehler[best] = (zaehler[best] as number) + 1;
    arten.push(best + 1);
  }
  const plaene: { auftrag: Auftrag; gegner: number; zahl: number; anker: number[] }[] = [];
  let rest = gesamt;
  const front = (gegner: number, anteil: number) => {
    const f = l.front(s, gegner);
    const zahl = Math.min(rest, Math.round(gesamt * anteil));
    if (!f.length || zahl < 1) return;
    rest -= zahl;
    const n = Math.ceil(zahl / c.armee.brigadenJeArmee);
    plaene.push({ auftrag: "front", gegner, zahl, anker: streuePunkte(r, f, f[0] as number, n) });
  };
  if (l.imKrieg[s]) front(-1, c.ki.frontanteil);
  else
    for (const [wer, gegen, anteil] of GRENZWACHT) {
      const g = r.nr.get(gegen);
      if (wer === land.id && g !== undefined) front(g, anteil);
    }
  if (rest > 0) {
    const n = Math.ceil(rest / c.armee.brigadenJeArmee);
    plaene.push({ auftrag: "reserve", gegner: -1, zahl: rest, anker: streuePunkte(r, eigene.length ? eigene : [mitte], mitte, n) });
  }
  let nummer = 0;
  let naechste = 0;
  let truppe = 0;
  const gebraucht = leer();
  for (const p of plaene) {
    const n = p.anker.length;
    for (let i = 0; i < n; i++) {
      const a = neueArmee(z, s, `${++nummer}. Armee`, p.auftrag, p.anker[i] as number, p.gegner);
      const zahl = Math.floor((p.zahl * (i + 1)) / n) - Math.floor((p.zahl * i) / n);
      for (let j = 0; j < zahl; j++) {
        const v = arten[naechste++] as number;
        const w = soll(c, (lage.vorlagen[v - 1] as { bat: Bataillone }).bat);
        const b: Brigade = l.gruende(s, v, a.id, a.anker, z.stunde);
        b.menschen = w.menschen;
        b.mat = kopie(w.mat);
        b.orga = 1;
        b.erf = c.erfahrung.start;
        truppe += w.menschen;
        for (let m = 0; m < 5; m++) gebraucht[m] = (gebraucht[m] as number) + (w.mat[m] as number);
      }
    }
  }
  gebraucht.forEach((x, m) => {
    lage.lager[m] = m === GRA ? Math.max(0, heer.granaten - x) : Math.round(x * c.ruestung.startLager);
  });
  stelleLuftAuf(l, s);
  stelleFlotteAuf(l, s);
  lage.anfangstruppe = truppe;
  lage.reserve = Math.round(truppe * c.menschen.startReserve);
  lage.bilanz = neueBilanz(bestand(l, s));
}
