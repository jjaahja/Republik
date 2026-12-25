/**
 * Fronten und gezeichnete Linien. Eine Front gehört einem Staat, jede ihrer Zellen genau einer Armee. Verschiebt sich die Linie,
 * erbt jede neue Frontzelle die Armee der nächsten alten: So wandert die ganze Aufteilung mit dem Gelände.
 */
import { frontlinie, frontstueck, kette, naechste, reihe, schneide, stuecke } from "../shared/abschnitt.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { Spielfehler } from "./basis.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { halteAn, streiche } from "./operation.ts";
import { type Armee, DURCHBRUCH, type Front, LANDUNG } from "./zustand.ts";

const luftlinie = (l: Lage) => (x: number, y: number) => l.r.netz.km(x, y);
const zahl = (l: Lage, a: Armee) => Math.max(1, l.jeArmee.get(a.id)?.length ?? 0);
export const frontVon = (l: Lage, a: Armee): Front | undefined => (a.front ? l.z.fronten.find((f) => f.id === a.front) : undefined);
/** Hält diese Armee ihren Teil der Front noch? */
const dabei = (l: Lage, f: Front): Armee[] =>
  f.armeen
    .map((id) => l.armeen.get(id))
    .filter((a) => a !== undefined)
    .filter((a) => a.front === f.id && a.staat === f.staat && (a.auftrag === "front" || a.auftrag === "linie"));

/** Schneidet die Zellen der Länge nach in Teile nach Stärke. Wer schon links steht, bekommt den linken Teil. */
function teile(l: Lage, wer: Map<number, number>, armeen: readonly Armee[], zellen: readonly number[]) {
  const km = luftlinie(l);
  const r = reihe(l.r.k.nachbarn, zellen, km);
  const platz = new Map(armeen.map((a) => [a, r.indexOf(naechste(r, a.anker, km))]));
  const folge = [...armeen].sort((x, y) => (platz.get(x) as number) - (platz.get(y) as number) || x.id - y.id);
  schneide(
    r.length,
    folge.map((a) => zahl(l, a)),
  ).forEach((teil, i) => {
    wer.set(r[i] as number, (folge[teil] as Armee).id);
  });
}
/** Bringt eine Front auf den heutigen Verlauf. Falsch, wenn niemand sie mehr hält. */
export function pflege(l: Lage, f: Front): boolean {
  const { c, k } = l.r;
  const km = luftlinie(l);
  const da = dabei(l, f);
  if (!da.length) return false;
  let front = l.front(f.staat, f.gegner);
  // Ist dieser Gegner geschlagen, geht es gegen die übrigen weiter
  if (!front.length && f.gegner >= 0 && l.staat(f.gegner).kapituliert) {
    f.gegner = -1;
    front = l.front(f.staat, -1);
  }
  for (const a of da) a.gegner = f.gegner;
  // Waffenruhe: Die Aufteilung bleibt, bis es wieder eine Front gibt
  if (!front.length) return true;
  if (da.length === f.armeen.length && front.length === f.zellen.length && front.every((x, i) => x === f.zellen[i])) return true;
  const ids = new Set(da.map((a) => a.id));
  const alt = new Map(f.zellen.map((x, i) => [x, f.wer[i] as number]));
  const wer = new Map<number, number>();
  for (const i of front) {
    let x = alt.get(i);
    if (x === undefined) {
      const nah = naechste(f.zellen, i, km);
      x = nah >= 0 && km(nah, i) <= c.front.erbeKm ? (alt.get(nah) as number) : 0;
    }
    wer.set(i, x);
  }
  // Wer die Front verlassen hat, übergibt an den nächsten Nachbarn
  const vergeben = front.filter((i) => ids.has(wer.get(i) as number));
  for (const i of front) {
    const x = wer.get(i) as number;
    if (x && !ids.has(x)) wer.set(i, vergeben.length ? (wer.get(naechste(vergeben, i, km)) as number) : 0);
  }
  if (!vergeben.length) {
    // Die Front ist fortgesprungen: Alle ziehen an das nächste Stück
    const an = naechste(front, (da[0] as Armee).anker, km);
    teile(l, wer, da, stuecke(k.nachbarn, front).find((s) => s.includes(an)) ?? front);
  }
  const zellen = (id: number) => front.filter((i) => wer.get(i) === id);
  for (const a of da) {
    if (zellen(a.id).length) continue;
    // Ihr Teil ist verschwunden: Sie teilt sich den der nächsten Armee
    const alle = front.filter((i) => ids.has(wer.get(i) as number));
    const w = l.armeen.get(wer.get(naechste(alle, a.anker, km)) as number);
    if (w && w !== a && zellen(w.id).length > 1) teile(l, wer, [w, a], zellen(w.id));
  }
  if (!f.fest) gleicheAus(l, da, wer, zellen);
  Object.assign(f, { zellen: [...front], wer: front.map((i) => wer.get(i) as number), armeen: da.map((a) => a.id) });
  return true;
}
/** Wächst der Teil einer Armee weit über ihre Kräfte, rückt die Grenze zum Nachbarn nach. Schwerpunkte bleiben, wie sie sind. */
function gleicheAus(l: Lage, da: readonly Armee[], wer: Map<number, number>, zellen: (id: number) => number[]) {
  const nb = l.r.k.nachbarn;
  const gebunden = (a: Armee) => a.art === DURCHBRUCH || l.z.gruppen.some((g) => g.schwer === a.id);
  for (const a of da) {
    if (gebunden(a)) continue;
    const hier = zellen(a.id);
    const last = hier.length / zahl(l, a);
    const neben = new Set<number>();
    for (const i of hier) for (let e = i * 6; e < i * 6 + 6; e++) neben.add(wer.get(nb[e] as number) ?? 0);
    for (const b of da) {
      if (b === a || !neben.has(b.id) || gebunden(b)) continue;
      const dort = zellen(b.id);
      if (hier.length < 3 || last < (l.r.c.front.ausgleichAb * dort.length) / zahl(l, b)) continue;
      teile(l, wer, [a, b], [...hier, ...dort]);
      break;
    }
  }
}
/** Zellen dieser Armee, der Länge nach geordnet. Leer, wenn sie keinen eigenen Teil hat. */
export function abschnittVon(l: Lage, a: Armee): number[] {
  const f = frontVon(l, a);
  if (!f) {
    a.front = 0;
    return [];
  }
  if (!pflege(l, f)) return [];
  const km = luftlinie(l);
  const z = reihe(
    l.r.k.nachbarn,
    f.zellen.filter((_, i) => f.wer[i] === a.id),
    km,
  );
  if (z.length && !z.includes(a.anker)) a.anker = naechste(z, a.anker, km);
  return z;
}
/** Täglich: Fronten, die niemand mehr hält, verschwinden */
export function raeumeFronten(l: Lage) {
  if (l.z.fronten.some((f) => !dabei(l, f).length)) l.z.fronten = l.z.fronten.filter((f) => dabei(l, f).length);
}
/** Neue Front über diese Zellen, ohne jede Prüfung */
export function gruende(l: Lage, staat: number, gegner: number, armeen: readonly Armee[], zellen: readonly number[]): Front {
  const front = l.front(staat, gegner);
  const wer = new Map<number, number>();
  teile(l, wer, armeen, zellen);
  const f: Front = {
    id: ++l.z.zaehler,
    staat,
    gegner,
    armeen: armeen.map((a) => a.id),
    zellen: [...front],
    wer: front.map((i) => wer.get(i) ?? 0),
    fest: false,
  };
  l.z.fronten.push(f);
  for (const a of armeen) {
    Object.assign(a, { front: f.id, gegner });
    const eigene = front.filter((i) => wer.get(i) === a.id);
    if (eigene.length) a.anker = eigene[Math.floor(eigene.length / 2)] as number;
  }
  raeumeFronten(l);
  return f;
}

/** Nach einem Vorstoß: Alle Armeen dieser Front teilen sie neu nach Stärke auf */
export function verteileNeu(l: Lage, a: Armee, bei: number) {
  const f = frontVon(l, a);
  if (!f) {
    a.anker = bei;
    return;
  }
  pflege(l, f);
  const da = dabei(l, f);
  const zellen = f.zellen.filter((_, i) => f.wer[i]);
  if (zellen.length < da.length) return;
  const wer = new Map<number, number>();
  teile(l, wer, da, zellen);
  Object.assign(f, { wer: f.zellen.map((i) => wer.get(i) ?? 0), fest: false });
  for (const x of da) for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand && !x.los) b.posten = -1;
}
/** Eine Reserve rückt neben diese Armee und nimmt ihr einen Teil ihrer Front ab */
export function verstaerke(l: Lage, a: Armee, reserve: Armee) {
  let zellen = abschnittVon(l, a);
  if (!zellen.length) zellen = l.front(a.staat, a.gegner).filter((i) => l.r.netz.km(i, a.anker) <= l.r.c.armee.kmVonFrontAnker / 2);
  if (zellen.length < 2) throw new Spielfehler("Dort ist kein Platz für eine zweite Armee.");
  anDieFront(l, reserve);
  reserve.anker = a.anker;
  const f = frontVon(l, a);
  if (!f) {
    gruende(l, a.staat, a.gegner, [a, reserve], zellen);
    return;
  }
  Object.assign(reserve, { front: f.id, gegner: f.gegner });
  f.armeen = [...f.armeen, reserve.id];
  const wer = new Map(f.zellen.map((i, j) => [i, f.wer[j] as number]));
  teile(l, wer, [a, reserve], zellen);
  f.wer = f.zellen.map((i) => wer.get(i) as number);
}

/** Länge in Kilometern, ohne die Zacken der Zellen doppelt zu zählen */
function frontlaenge(l: Lage, zellen: readonly number[]): number {
  let km = 0;
  for (const s of stuecke(l.r.k.nachbarn, zellen)) {
    const r = reihe(l.r.k.nachbarn, s, luftlinie(l));
    const pfad = frontlinie(l.r.k.nachbarn, s, r[0] as number, r.at(-1) as number);
    pfad.forEach((i, j) => {
      if (j) km += l.r.netz.km(pfad[j - 1] as number, i);
    });
  }
  return km;
}

/** Welche Zellen einer gezeichneten Linie zählen als Ziel gegen diesen Gegner? */
function feindlich(l: Lage, ich: number, x: readonly Armee[], i: number): boolean {
  const wem = l.z.besitz[i] as number;
  const recht = l.darf(ich, i);
  if (recht === OFFEN) return false;
  return recht === FEIND || x.some((a) => a.gegner === wem) || l.z.ultimaten.some((u) => u.von === ich && u.an === wem);
}
/** Teilt eine gezeichnete Linie auf die Armeen auf. Wer am Anfang der Linie steht, bekommt ihren Anfang. */
function streifen(l: Lage, armeen: readonly Armee[], linie: readonly number[]): Map<Armee, number[]> {
  const km = luftlinie(l);
  const [p, q] = [linie[0] as number, linie.at(-1) as number];
  const lage = new Map(armeen.map((a) => [a, km(a.anker, p) - km(a.anker, q)]));
  const folge = [...armeen].sort((x, y) => (lage.get(x) as number) - (lage.get(y) as number) || x.id - y.id);
  const m = new Map<Armee, number[]>(folge.map((a) => [a, []]));
  schneide(
    linie.length,
    folge.map((a) => zahl(l, a)),
  ).forEach((teil, i) => {
    m.get(folge[teil] as Armee)?.push(linie[i] as number);
  });
  return m;
}
function gezeichnet(l: Lage, punkte: readonly number[]): number[] {
  for (const i of punkte) if (i >= l.r.k.n) throw new Spielfehler("Diesen Ort gibt es nicht.");
  const z = kette(l.r.k.nachbarn, punkte, luftlinie(l));
  if (z.length > l.r.c.grenzen.zellenJeLinie) throw new Spielfehler("Diese Linie ist zu lang. Zeichne sie in mehreren Teilen.");
  return z;
}
/** Zellen, die zu einer Etappe gehören: der Streifen einer Linie oder nur das Ziel */
export const etappenzellen = (a: Pick<Armee, "linien">, ziel: number): number[] => a.linien[ziel] ?? [ziel];
/** Welcher Teil einer Etappe ist in unserer Hand? */
export function etappenstand(l: Lage, a: Armee, ziel: number): number {
  const z = etappenzellen(a, ziel);
  return z.filter((i) => l.darf(a.staat, i) === OFFEN).length / z.length;
}
/** Das Ziel einer Linie ist immer eine Zelle, die noch dem Gegner gehört */
export function rueckeZielNach(l: Lage, a: Armee) {
  const z = a.linien[a.ziel];
  if (!z || l.darf(a.staat, a.ziel) !== OFFEN) return;
  const offen = z.filter((i) => l.darf(a.staat, i) !== OFFEN && i !== a.ziel && !a.etappen.includes(i));
  const neu = naechste(offen, a.ziel, luftlinie(l));
  if (neu < 0) return;
  const { [a.ziel]: _, ...rest } = a.linien;
  a.linien = { ...rest, [neu]: z };
  a.ziel = neu;
}

type Frontaktion = Extract<Aktion, { typ: "front.setzen" | "front.grenze" | "plan.linie" | "plan.rueckfall" | "armee.zurueckgehen" }>;
/** Wer an die Front geht, landet nicht mehr */
function anDieFront(l: Lage, x: Armee) {
  if (x.art === LANDUNG || (x.auftrag !== "front" && x.auftrag !== "linie")) {
    halteAn(l, x);
    streiche(x);
    if (x.art === LANDUNG) x.art = 0;
  }
  Object.assign(x, { auftrag: "front", folgt: 0, abstand: 0, nachhut: -1 });
  for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand) b.posten = -1;
}
export function frontbefehl(l: Lage, ich: number, a: Frontaktion, armeen: Armee[]): string | undefined {
  const { c, k } = l.r;
  const km = luftlinie(l);
  switch (a.typ) {
    case "front.setzen": {
      if (a.gegner >= l.S || a.gegner === ich) throw new Spielfehler("Diesen Gegner gibt es nicht.");
      for (const i of a.punkte) if (i >= k.n) throw new Spielfehler("Diesen Ort gibt es nicht.");
      let f = l.front(ich, a.gegner);
      if (!f.length)
        throw new Spielfehler(a.gegner < 0 ? "Ihr habt gerade keine Front." : `Ihr habt keine gemeinsame Grenze mit ${l.name(a.gegner)}.`);
      // Verbündete halten ihre Front selbst, außer jemand tippt ausdrücklich in ihr Land
      const eigene = f.filter((i) => l.z.besitz[i] === ich);
      if (eigene.length && !a.punkte.some((p) => l.z.besitz[p] !== ich && l.darf(ich, p) === OFFEN)) f = eigene;
      if (a.punkte.some((p) => km(naechste(f, p, km), p) > c.angriff.abschnittFangKm))
        throw new Spielfehler("Dort verläuft keine Front. Tippe näher an die Linie.");
      const zellen = frontstueck(k.nachbarn, f, a.punkte, km);
      const alle = [...armeen];
      if (a.dazu)
        for (const x of l.z.fronten)
          if (x.staat === ich && x.zellen.some((i, j) => x.wer[j] && zellen.includes(i)))
            for (const y of dabei(l, x)) if (!alle.includes(y)) alle.push(y);
      if (zellen.length < alle.length) throw new Spielfehler("Dieses Stück Front ist zu kurz für so viele Armeen.");
      for (const x of armeen) anDieFront(l, x);
      for (const x of alle) x.front = 0;
      gruende(l, ich, a.gegner, alle, zellen);
      const lang = Math.round(frontlaenge(l, zellen) / 10) * 10;
      return `${alle.length === 1 ? "Die Armee übernimmt" : `${alle.length} Armeen teilen sich`} rund ${lang.toLocaleString("de-DE")} km Front.`;
    }
    case "front.grenze": {
      const [x, y] = armeen as [Armee, Armee];
      const f = frontVon(l, x);
      if (!f || !y || x === y || y.front !== x.front) throw new Spielfehler("Diese Armeen stehen nicht nebeneinander an derselben Front.");
      pflege(l, f);
      const beide = f.zellen.filter((_, i) => f.wer[i] === x.id || f.wer[i] === y.id);
      const r = reihe(k.nachbarn, beide, km);
      const an = naechste(r, a.zelle, km);
      if (an < 0 || km(an, a.zelle) > c.angriff.abschnittFangKm) throw new Spielfehler("Tippe auf die gemeinsame Front der beiden Armeen.");
      const wem = new Map(f.zellen.map((i, j) => [i, f.wer[j] as number]));
      const mitte = (id: number) =>
        r.reduce((s, i, j) => (wem.get(i) === id ? s + j : s), 0) / Math.max(1, r.filter((i) => wem.get(i) === id).length);
      const [links, rechts] = mitte(x.id) <= mitte(y.id) ? [x, y] : [y, x];
      const schnitt = Math.max(1, Math.min(r.length - 1, r.indexOf(an) + 1));
      r.forEach((i, j) => {
        wem.set(i, j < schnitt ? links.id : rechts.id);
      });
      f.wer = f.zellen.map((i) => wem.get(i) as number);
      f.fest = true;
      for (const z of [x, y]) for (const b of l.jeArmee.get(z.id) ?? []) if (!b.hand) b.posten = -1;
      return "Die Grenze ist verschoben.";
    }
    case "plan.linie": {
      for (const x of armeen) if (x.auftrag !== "front") throw new Spielfehler(`Weise der Armee zuerst eine Front zu: ${x.name}.`);
      const linie = gezeichnet(l, a.punkte).filter((i) => feindlich(l, ich, armeen, i));
      if (!linie.length) throw new Spielfehler("Die Angriffslinie muss durch Gebiet führen, das dem Gegner gehört.");
      if (linie.length < armeen.length) throw new Spielfehler("Diese Linie ist zu kurz für so viele Armeen.");
      if (a.dazu && armeen.some((x) => x.ziel >= 0 && x.etappen.length + 2 > c.grenzen.etappenJeArmee))
        throw new Spielfehler(`Mehr als ${c.grenzen.etappenJeArmee} Etappen sind nicht möglich.`);
      for (const [x, z] of streifen(l, armeen, linie)) {
        if (!a.dazu) {
          halteAn(l, x);
          streiche(x);
        }
        const belegt = new Set([x.ziel, ...x.etappen]);
        const mitte = z[Math.floor(z.length / 2)] as number;
        const ziel = belegt.has(mitte) ? z.find((i) => !belegt.has(i)) : mitte;
        // Liegt der ganze Streifen auf vorhandenen Zielen, bringt er nichts Neues
        if (ziel === undefined) continue;
        if (z.length > 1) x.linien = { ...x.linien, [ziel]: z };
        if (x.ziel < 0) x.ziel = ziel;
        else x.etappen.push(ziel);
        // Eine Linie greift man in der Breite an, nicht als Keil oder nur zum Schein
        if (x.art !== 0 && x.art !== 2) x.art = 0;
      }
      return `Angriffslinie gesetzt, ${armeen.length === 1 ? "eine Armee rückt" : `${armeen.length} Armeen rücken`} darauf vor.`;
    }
    case "plan.rueckfall": {
      if (!a.punkte.length) {
        for (const x of armeen) {
          if (x.auftrag === "linie" && !x.abstand) x.auftrag = "front";
          Object.assign(x, { rueckfall: [], ausbau: false, nachhut: -1 });
        }
        return "Die Rückfalllinie ist gestrichen.";
      }
      for (const x of armeen)
        if (x.auftrag !== "front" && x.auftrag !== "linie") throw new Spielfehler(`Weise der Armee zuerst eine Front zu: ${x.name}.`);
      const linie = gezeichnet(l, a.punkte).filter((i) => l.darf(ich, i) === OFFEN);
      if (linie.length < armeen.length)
        throw new Spielfehler("Die Rückfalllinie muss durch Gebiet führen, in dem eure Truppen stehen dürfen.");
      for (const [x, z] of streifen(l, armeen, linie)) Object.assign(x, { rueckfall: z, ausbau: a.ausbau });
      return a.ausbau ? "Rückfalllinie gesetzt. Ein Teil der Truppe baut sie aus." : "Rückfalllinie gesetzt.";
    }
    case "armee.zurueckgehen": {
      for (const x of armeen) {
        if (a.an && !x.rueckfall.some((i) => l.darf(ich, i) === OFFEN))
          throw new Spielfehler(`Zeichne zuerst eine Rückfalllinie: ${x.name}.`);
        if (a.an ? x.auftrag !== "front" : x.auftrag !== "linie")
          throw new Spielfehler(`${x.name} ist dafür nicht an der richtigen Stelle.`);
      }
      for (const x of armeen) {
        if (a.an) {
          halteAn(l, x);
          Object.assign(x, {
            auftrag: "linie",
            abstand: 0,
            ab: -1,
            feuerBis: -1,
            pause: false,
            nachhut: l.z.stunde + c.front.nachhutStunden,
          });
        } else Object.assign(x, { auftrag: "front", nachhut: -1 });
        for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand) b.posten = -1;
      }
      return a.an ? "Die Truppe geht auf die Rückfalllinie zurück, die Nachhut deckt sie." : "Die Truppe bezieht wieder die Front.";
    }
  }
}
