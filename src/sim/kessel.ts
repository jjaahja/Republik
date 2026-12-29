/** Kessel: erkennen, aushungern, ausbrechen, räumen. Gesucht wird einmal am Tag und nur unter Truppen ohne jeden Nachschub. */
import type { Aktion } from "../shared/aktionen.ts";
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { Spielfehler, zufall } from "./basis.ts";
import { setzeWeg } from "./front.ts";
import { breiteVon, kampfplatz, nimmEin } from "./kampf.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { halteAn, streiche } from "./operation.ts";
import { type Armee, AUF_SEE, AUSBRUCH, BREIT, type Brigade, DURCHBRUCH, FZG, GES, type Kessel, NORMAL, PZ, RUECKZUG } from "./zustand.ts";

const STADT = 4;
const lebt = (l: Lage, b: Brigade) => b.lage !== AUF_SEE && b.menschen > 0 && !l.tot.has(b);
const schluss = (n: number, eine: string, viele: string) => (n === 1 ? eine : `${n} ${viele}`);

/** Zusammenhängendes eigenes Gebiet um diese Zelle. Leer, wenn es zu groß für einen Kessel ist oder eine Hauptstadt enthält. */
function insel(l: Lage, staat: number, start: number): number[] {
  const { k, c } = l.r;
  const da = new Set([start]);
  const reihe = [start];
  let feinde = 0;
  for (const i of reihe) {
    if (reihe.length > c.nachschub.kesselZellen || k.staaten[l.z.besitz[i] as number]?.haupt === i) return [];
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = k.nachbarn[e] as number;
      if (m === KEIN_NACHBAR || da.has(m)) continue;
      const recht = l.darf(staat, m);
      if (recht === FEIND) feinde++;
      if (recht !== OFFEN) continue;
      da.add(m);
      reihe.push(m);
    }
  }
  return feinde ? reihe : [];
}
/** Feindliche Zellen rund um einen Kessel */
function ring(l: Lage, staat: number, zellen: Iterable<number>): Set<number> {
  const nb = l.r.k.nachbarn;
  const r = new Set<number>();
  for (const i of zellen)
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m !== KEIN_NACHBAR && l.darf(staat, m) === FEIND) r.add(m);
    }
  return r;
}
/** Wer schließt ihn ein? Der mit den meisten Zellen zuerst. */
function belagerer(l: Lage, x: Pick<Kessel, "staat" | "zellen">): number[] {
  const n = new Map<number, number>();
  for (const i of ring(l, x.staat, x.zellen)) n.set(l.z.besitz[i] as number, (n.get(l.z.besitz[i] as number) ?? 0) + 1);
  return [...n].sort((p, q) => q[1] - p[1] || p[0] - q[0]).map((p) => p[0]);
}
export const kesselOrt = (l: Lage, x: Pick<Kessel, "zellen">): string => {
  const { k, netz } = l.r;
  return netz.ortsname(x.zellen.reduce((p, q) => ((k.bev[q] as number) > (k.bev[p] as number) ? q : p)));
};
const truppe = (l: Lage, x: Kessel) => {
  const da = new Set(x.zellen);
  return (l.jeStaat[x.staat] ?? []).filter((b) => lebt(l, b) && da.has(b.ort));
};

/** Täglich je Staat: Kessel finden, bekannte fortschreiben, Hunger und Aufgabe */
export function kesseltag(l: Lage, s: number) {
  const { z } = l;
  const { c, k } = l.r;
  const alte = z.kessel.filter((x) => x.staat === s);
  const verlassen = l.imKrieg[s] ? (l.jeStaat[s] ?? []).filter((b) => b.versorgt === 0 && lebt(l, b)) : [];
  if (!alte.length && !verlassen.length) return;
  const neu: Kessel[] = [];
  const erledigt = new Set<number>();
  for (const b of verlassen) {
    if (erledigt.has(b.ort)) continue;
    const zellen = insel(l, s, b.ort);
    for (const i of zellen) erledigt.add(i);
    erledigt.add(b.ort);
    if (!zellen.length) continue;
    zellen.sort((x, y) => x - y);
    const da = new Set(zellen);
    const alt = alte.find((x) => !neu.some((y) => y.id === x.id) && x.zellen.some((i) => da.has(i)));
    const x: Kessel = alt
      ? { ...alt, zellen }
      : { id: ++z.zaehler, staat: s, seit: z.stunde, zellen, ausbruch: false, tor: -1, sammeln: 0 };
    neu.push(x);
    if (alt) continue;
    const ort = kesselOrt(l, x);
    l.melde(s, "kampf", `Eingeschlossen bei ${ort}: ${schluss(truppe(l, x).length, "eine Brigade", "Brigaden")} ohne Nachschub.`, b.ort);
    for (const g of belagerer(l, x)) l.melde(g, "kampf", `Der Kessel bei ${ort} ist geschlossen.`, b.ort);
  }
  for (const x of alte) {
    if (neu.some((y) => y.id === x.id)) continue;
    for (const b of l.jeStaat[s] ?? []) if (b.befehl === AUSBRUCH && x.ausbruch) b.befehl = 0;
    if (truppe(l, x).length && l.imKrieg[s]) l.melde(s, "kampf", `Die Verbindung nach ${kesselOrt(l, x)} ist wieder offen.`, x.zellen[0]);
  }
  z.kessel = [...z.kessel.filter((x) => x.staat !== s), ...neu];
  for (const x of neu) {
    let auf = 0;
    const br = truppe(l, x);
    for (const b of br) {
      // Wessen Ausbruch zerschlagen ist, der versucht es in kleinen Gruppen, auch wenn noch Munition da ist
      const zerschlagen = b.befehl === AUSBRUCH && (b.vorrat <= 0 || b.orga < l.r.c.kampf.rueckzugOrga);
      if (!zerschlagen && b.vorrat > c.kessel.aufgabeAb) continue;
      const stadt = k.gelaende[b.ort] === STADT ? c.kessel.aufgabeStadt : 1;
      const je = zerschlagen ? c.kessel.ausbruchEnde : c.kessel.aufgabeJeTag * (1.5 - l.guete(s) / 100) * stadt;
      if (zufall(z) >= je) continue;
      ergibSich(l, z.brigaden.indexOf(b), b.ort, false);
      auf++;
    }
    const ort = kesselOrt(l, x);
    const sieger = belagerer(l, x);
    if (auf) {
      const text = `${schluss(auf, "Eine Brigade", "Brigaden")} im Kessel bei ${ort} ${auf === 1 ? "gibt" : "geben"} auf.`;
      for (const g of [s, ...sieger]) l.melde(g, "kampf", text, x.zellen[0]);
    }
    if (auf < br.length || !sieger.length) continue;
    // Niemand mehr da, der das Gebiet hält: Es geht an den, der den Kessel geschlossen hat
    const da = new Set(x.zellen);
    if (z.brigaden.some((b) => da.has(b.ort) && lebt(l, b))) continue;
    for (const i of x.zellen) if (l.darf(sieger[0] as number, i) === FEIND) nimmEin(l, { staat: sieger[0] as number, armee: 0 }, i);
    z.kessel = z.kessel.filter((y) => y !== x);
  }
}

/** Eine Brigade ohne Ausweg ist verloren. Wer gerade ausbricht, bringt nahe der eigenen Linie einen Teil der Leute zu Fuß heraus. */
export function ergibSich(l: Lage, nr: number, m: number, melden = true) {
  const b = l.z.brigaden[nr] as Brigade;
  const { netz, c } = l.r;
  if (b.befehl === AUSBRUCH) {
    const drin = new Set(l.z.kessel.filter((x) => x.staat === b.staat).flatMap((x) => x.zellen));
    if (l.front(b.staat, -1).some((i) => !drin.has(i) && netz.km(i, m) <= c.kessel.sickernKm)) {
      const n = Math.round(b.menschen * c.kessel.sickernAnteil);
      l.staat(b.staat).reserve += n;
      b.menschen -= n;
      melden = false;
      l.melde(b.staat, "kampf", `${n} Soldaten schlagen sich bei ${netz.ortsname(m)} zu Fuß durch. Das Gerät ist verloren.`, m);
    }
  }
  if (melden) l.melde(b.staat, "kampf", `Eine Brigade ist eingekesselt und verloren: ${netz.ortsname(m)}.`, m);
  l.vernichte(nr, true);
}

/** Schweres Gerät bleibt zurück, dann geht es mit allem, was laufen kann, auf die dünnste Stelle des Rings */
export function starteAusbruch(l: Lage, x: Kessel) {
  const { verloren } = l.staat(x.staat).bilanz;
  // Mit einer Entsatzarmee ist die Stelle schon verabredet
  Object.assign(x, { ausbruch: true, tor: helfer(l, x).length ? x.tor : -1 });
  for (const b of truppe(l, x)) {
    for (const i of [FZG, PZ, GES]) {
      const n = Math.floor((b.mat[i] as number) * l.r.c.kessel.ausbruchGeraet);
      b.mat[i] = (b.mat[i] as number) - n;
      verloren[i] = (verloren[i] as number) + n;
    }
    Object.assign(b, { befehl: AUSBRUCH, hand: 0, posten: -1, weg: [], fort: 0 });
  }
}
/** Armeen, die von außen entgegenkommen */
const helfer = (l: Lage, x: Kessel) => l.z.armeen.filter((a) => a.entsetzt === x.id);
/** Luftlinie von einem Kessel zur eigenen Front */
export function kmZurFront(l: Lage, x: Kessel): number {
  const drin = new Set(l.z.kessel.filter((y) => y.staat === x.staat).flatMap((y) => y.zellen));
  let min = Infinity;
  for (const i of l.front(x.staat, -1)) if (!drin.has(i)) for (const j of x.zellen) min = Math.min(min, l.r.netz.km(i, j));
  return min;
}

/** Wo reißt der Ring am leichtesten? Gerechnet wird ab der eigenen Linie draußen, danach steht der Weg dorthin im Netz bereit. */
function waehleTor(l: Lage, x: Kessel, zellen: ReadonlySet<number>, br: readonly Brigade[]) {
  const { netz, c } = l.r;
  const drin = new Set(l.z.kessel.filter((y) => y.staat === x.staat).flatMap((y) => y.zellen));
  const linie = l.front(x.staat, -1).filter((i) => !zellen.has(i) && !drin.has(i));
  const rand = [...ring(l, x.staat, zellen)];
  netz.feld(linie, l.gebiet(x.staat, "angriff"), { ziele: rand, hoechstens: 4000 });
  let best = -1;
  let min = Infinity;
  const nb = l.r.k.nachbarn;
  const davor = (m: number) => {
    const da: number[] = [];
    for (let e = m * 6; e < m * 6 + 6; e++) if (zellen.has(nb[e] as number)) da.push(nb[e] as number);
    return da;
  };
  for (const m of rand) {
    const d = netz.dauer(m);
    if (d < 0) continue;
    // Aus mehreren Richtungen kommen mehr Brigaden zugleich zum Zug
    let w = d / 10 + c.kessel.ausbruchEinzeln / davor(m).length;
    // Wer schon eine Lücke gerissen hat, stößt dort weiter, statt quer durch den Kessel zu ziehen
    let km = 0;
    for (const b of br) km += netz.km(b.ort, m);
    w += (km / br.length) * c.kessel.ausbruchJeKm;
    for (const b of l.in(m)) if (l.verfeindet(x.staat, b.staat)) w += c.kessel.ausbruchGegner;
    if (w < min) {
      min = w;
      best = m;
    }
  }
  return { best, rand, davor };
}
/** Führt laufende Ausbrüche, so oft wie ein General seine Brigaden ordnet */
export function fuehreAusbrueche(l: Lage) {
  for (const x of l.z.kessel) if (x.ausbruch && (l.z.stunde + x.id) % l.r.c.armee.befehlAlleStunden === 0) brichAus(l, x);
}
function brichAus(l: Lage, x: Kessel) {
  const { netz, c } = l.r;
  const br = (l.jeStaat[x.staat] ?? []).filter((b) => b.befehl === AUSBRUCH && lebt(l, b));
  // Der Kessel wandert mit: Eroberte Zellen gehören dazu, bis die Verbindung steht
  const alt = new Set(x.zellen);
  const start = br.find((b) => alt.has(b.ort)) ?? br[0];
  if (!start) return;
  const zellen = new Set(insel(l, x.staat, start.ort));
  if (!zellen.size) {
    for (const b of br) b.befehl = 0;
    return;
  }
  const hilfe = helfer(l, x)[0];
  const { best, rand, davor } = waehleTor(l, x, zellen, br);
  if (best < 0) return;
  // Einmal gewählt, bleibt es dabei: Wer ständig die Richtung wechselt, kommt nirgends durch
  if (netz.dauer(x.tor) < 0 || !rand.includes(x.tor)) {
    // Gesammelt wird nur vor dem ersten Stoß. Ist die erste Zelle genommen, geht es ohne Halt weiter.
    if (x.tor < 0) x.sammeln = l.z.stunde + c.kessel.sammelStunden;
    x.tor = best;
  }
  const weg = [x.tor, ...netz.zurueck(x.tor)];
  const vorn = davor(x.tor);
  const dran = br.filter((b) => b.lage === NORMAL && zellen.has(b.ort));
  const da = dran.filter((b) => vorn.includes(b.ort)).length;
  const los = !l.feindIn(x.staat, x.tor) || l.z.stunde >= x.sammeln || (!hilfe && da >= dran.length * 0.8);
  // Vor dem Stoß verteilen sich alle auf die Zellen am Tor, danach schließt jeder auf dem kürzesten Weg auf
  const marsch = l.gebiet(x.staat, "marsch");
  const je = Math.ceil(dran.length / vorn.length);
  const steht = new Map(vorn.map((i) => [i, [] as Brigade[]]));
  const rest: Brigade[] = [];
  for (const b of dran) {
    const n = steht.get(b.ort);
    if (!n || (!los && n.length >= je)) rest.push(b);
    else n.push(b);
  }
  const spitze = los && l.feindIn(x.staat, x.tor) ? stossgruppe(l, x.tor, [...steht.values()].flat()) : null;
  for (const n of steht.values()) for (const b of n) setzeWeg(b, los && (!spitze || spitze.has(b)) ? [...weg] : []);
  for (const [i, n] of steht) {
    const frei = los ? rest.length : je - n.length;
    if (frei <= 0 || !rest.length) continue;
    netz.feld(los ? vorn : [i], marsch, { ziele: rest.map((b) => b.ort) });
    rest.sort((p, q) => netz.dauer(p.ort) - netz.dauer(q.ort) || p.id - q.id);
    for (const b of rest.splice(0, frei)) if (netz.dauer(b.ort) > 0) setzeWeg(b, netz.zurueck(b.ort));
  }
}
/** Vorn stoßen die Kampffähigsten, so viele, wie am Tor Platz haben. Der Rest schont sich und geht durch, sobald es offen ist. */
function stossgruppe(l: Lage, tor: number, br: Brigade[]): Set<Brigade> {
  const { c } = l.r;
  const wert = (b: Brigade) => (b.weg[0] === tor && b.orga > c.kessel.abloesenUnter ? 2 : 0) + b.orga + b.vorrat / 10;
  const da = new Set<Brigade>();
  let frei = kampfplatz(l, tor, new Set(br.map((b) => b.ort)).size);
  for (const b of [...br].sort((p, q) => wert(q) - wert(p) || p.id - q.id)) {
    if (frei <= 0) break;
    da.add(b);
    frei -= breiteVon(l, b);
  }
  return da;
}

/** Nächstes Ziel einer Armee, die einen Kessel räumt. Falsch, wenn nichts mehr zu räumen ist. */
export function raeumeWeiter(l: Lage, a: Armee): boolean {
  const x = l.z.kessel.find((y) => y.id === a.raeumt);
  if (!x || !l.verfeindet(a.staat, x.staat)) {
    l.melde(a.staat, "kampf", `${a.name}: Der Kessel ist geräumt.`, a.anker);
    halteAn(l, a);
    streiche(a);
    return false;
  }
  if (a.ziel < 0 || l.darf(a.staat, a.ziel) !== FEIND) {
    const offen = x.zellen.filter((i) => l.darf(a.staat, i) === FEIND);
    // Alles genommen: Beim nächsten Tageswechsel gilt der Kessel als geräumt
    if (!offen.length) return false;
    a.ziel = offen.reduce((p, q) => (l.r.netz.km(q, a.anker) < l.r.netz.km(p, a.anker) ? q : p));
  }
  if (!a.pause) a.los = true;
  return true;
}
/** Befehl zum Entsatz: von der nächsten Stelle der Front auf den Kessel zu. Bricht die Truppe drinnen aus, beginnen beide gemeinsam. */
export function entsetze(l: Lage, a: Armee, x: Kessel) {
  const { netz, c } = l.r;
  const zellen = new Set(x.zellen);
  const { best, rand } = waehleTor(l, x, zellen, truppe(l, x));
  const tor = x.tor >= 0 && rand.includes(x.tor) && netz.dauer(x.tor) >= 0 ? x.tor : best;
  const anker = tor < 0 ? -1 : (netz.zurueck(tor).at(-1) ?? -1);
  if (anker < 0) throw new Spielfehler("Von der eigenen Front führt kein Weg zum Kessel.");
  if (x.tor < 0 || !x.ausbruch) x.tor = tor;
  halteAn(l, a);
  streiche(a);
  Object.assign(a, {
    auftrag: "front",
    gegner: -1,
    art: DURCHBRUCH,
    haltung: Math.max(1, a.haltung),
    entsetzt: x.id,
    front: 0,
    folgt: 0,
    anker,
  });
  for (const b of l.jeArmee.get(a.id) ?? []) if (!b.hand) b.posten = -1;
  // Läuft der Ausbruch schon, zählt jede Stunde. Sonst nimmt sich die Armee Zeit zum Bereitstellen.
  if (!x.ausbruch || l.z.stunde < x.sammeln) x.sammeln = Math.max(x.sammeln, l.z.stunde + c.kessel.entsatzStunden);
}
/** Nächstes Ziel des Entsatzes. Falsch, wenn gerade nichts zu tun ist. */
export function entsetzeWeiter(l: Lage, a: Armee): boolean {
  const { netz } = l.r;
  const x = l.z.kessel.find((y) => y.id === a.entsetzt);
  if (!x || !l.freund[a.staat * l.S + x.staat]) {
    l.melde(a.staat, "kampf", `${a.name}: Der Entsatzangriff ist beendet.`, a.anker);
    halteAn(l, a);
    streiche(a);
    return false;
  }
  if (x.tor >= 0 && l.darf(a.staat, x.tor) === FEIND) a.ziel = x.tor;
  else if (a.ziel < 0 || l.darf(a.staat, a.ziel) !== FEIND) {
    const drin = new Set(x.zellen);
    const i = netz.feld([a.anker], l.gebiet(a.staat, "angriff"), { bis: (j) => drin.has(j), hoechstens: 6000 });
    a.ziel = drin.has(i) ? (netz.zurueck(i).find((j) => l.darf(a.staat, j) === FEIND) ?? -1) : -1;
    if (a.ziel < 0) return false;
  }
  if (!a.pause) a.los = l.z.stunde >= x.sammeln;
  return true;
}
/** Eigene Zellen vor der Stelle, an der der Ring reißen soll: Dort sammelt sich der ganze Entsatz */
export function amTor(l: Lage, a: Armee): number[] {
  const x = l.z.kessel.find((y) => y.id === a.entsetzt);
  if (!x || a.ziel < 0) return [];
  const drin = new Set(x.zellen);
  return [...l.r.k.nachbarn.subarray(a.ziel * 6, a.ziel * 6 + 6)].filter(
    (i) => i !== KEIN_NACHBAR && !drin.has(i) && l.darf(a.staat, i) === OFFEN,
  );
}
/** Eigene Zellen direkt am Kessel: Von dort wird geräumt */
export function amKessel(l: Lage, a: Armee): number[] {
  const x = l.z.kessel.find((y) => y.id === a.raeumt);
  if (!x) return [];
  const da = new Set(x.zellen);
  const nb = l.r.k.nachbarn;
  return l.front(a.staat, -1).filter((i) => {
    for (let e = i * 6; e < i * 6 + 6; e++) if (da.has(nb[e] as number)) return true;
    return false;
  });
}
export function raeume(l: Lage, a: Armee, x: Kessel) {
  halteAn(l, a);
  streiche(a);
  const f = l.front(a.staat, -1);
  const mitte = x.zellen[Math.floor(x.zellen.length / 2)] as number;
  const da = amKessel(l, { ...a, raeumt: x.id });
  const nah = (z: readonly number[]) => z.reduce((p, q) => (l.r.netz.km(q, mitte) < l.r.netz.km(p, mitte) ? q : p));
  Object.assign(a, { auftrag: "front", gegner: -1, art: BREIT, raeumt: x.id, front: 0, folgt: 0 });
  if (da.length || f.length) a.anker = nah(da.length ? da : f);
  for (const b of l.jeArmee.get(a.id) ?? []) if (!b.hand) b.posten = -1;
}

/** Der Teil eines Kessels, von dem dieser Staat weiß: der eigene und der von Verbündeten ganz, der des Gegners nur, wo Truppen gesichtet sind */
export function bekannteZellen(l: Lage, ich: number, x: Kessel): number[] {
  if (l.freund[ich * l.S + x.staat]) return x.zellen;
  if (!l.verfeindet(ich, x.staat)) return [];
  const { sichtungen } = l.staat(ich);
  return x.zellen.filter((i) => sichtungen[i]?.[1] === x.staat);
}
/** Eingeschlossene dieses Staats, die sich nicht gerade zurückziehen */
export function kesselbefehl(l: Lage, ich: number, a: Aktion, armeen: (ids: number[]) => Armee[]): string | undefined {
  if (a.typ !== "kessel.ausbruch" && a.typ !== "kessel.raeumen" && a.typ !== "kessel.entsatz") return;
  const x = l.z.kessel.find((y) => y.id === a.kessel);
  if (a.typ === "kessel.ausbruch") {
    if (!x || x.staat !== ich) throw new Spielfehler("Diesen Kessel gibt es nicht mehr.");
    if (a.an === x.ausbruch) return;
    if (a.an) {
      starteAusbruch(l, x);
      return "Der Ausbruch beginnt. Schweres Gerät bleibt zurück.";
    }
    x.ausbruch = false;
    for (const b of truppe(l, x)) if (b.befehl === AUSBRUCH) Object.assign(b, { befehl: 0, weg: b.lage === RUECKZUG ? b.weg : [] });
    return "Die Truppe hält den Kessel.";
  }
  const alle = armeen(a.armeen);
  if (a.typ === "kessel.entsatz") {
    if (!a.an) {
      for (const y of alle)
        if (y.entsetzt) {
          halteAn(l, y);
          streiche(y);
        }
      return "Der Entsatzangriff ist abgebrochen.";
    }
    if (!x || !l.freund[ich * l.S + x.staat]) throw new Spielfehler("Diesen Kessel gibt es nicht mehr.");
    const drin = new Set(x.zellen);
    if (alle.some((y) => (l.jeArmee.get(y.id) ?? []).every((b) => drin.has(b.ort))))
      throw new Spielfehler("Den Entsatz führt eine Armee, die außerhalb des Kessels steht.");
    for (const y of alle) entsetze(l, y, x);
    return alle.length === 1 ? "Die Armee stößt zum Kessel durch." : `${alle.length} Armeen stoßen zum Kessel durch.`;
  }
  if (!a.an) {
    for (const y of alle)
      if (y.raeumt) {
        halteAn(l, y);
        streiche(y);
      }
    return "Der Kessel wird nur noch abgeriegelt.";
  }
  if (!x || !l.verfeindet(ich, x.staat) || !bekannteZellen(l, ich, x).length) throw new Spielfehler("Diesen Kessel gibt es nicht mehr.");
  for (const y of alle) raeume(l, y, x);
  return alle.length === 1 ? "Die Armee räumt den Kessel." : `${alle.length} Armeen räumen den Kessel.`;
}
