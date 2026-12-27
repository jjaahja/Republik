/** Der General: verteilt die Brigaden einer Armee auf ihre Posten und wählt, wo angegriffen wird. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { grenze, streu } from "./basis.ts";
import { FEIND, kampfkraft, type Lage, OFFEN, soll } from "./lage.ts";
import { abschnittVon, etappenzellen } from "./frontlinie.ts";
import { amKessel, amTor } from "./kessel.ts";
import { naechsteZellen } from "../shared/umgang.ts";
import { meidet } from "./operation.ts";
import { ordneLandung } from "./landung.ts";
import { type Gebiet, ohneZellen } from "./netz.ts";
import { fuehreReserve, fuehreStaffel } from "./schwerpunkt.ts";
import { staffele } from "./verteidigung.ts";
import { abloesenAb } from "./vorgaben.ts";
import { type Route, schiffeEin, seeroute } from "./seewege.ts";
import { type Armee, AUF_SEE, AUSBRUCH, type Brigade, BREIT, DURCHBRUCH, FESSELN, LANDEN, LANDUNG, RUECKZUG, STUETZEN } from "./zustand.ts";

/** Wo ein Staat marschieren darf. In besetztem Land und direkt an der Front fährt keine Bahn. */
export function marschrecht(l: Lage, staat: number): Gebiet {
  return l.gebiet(staat, "marsch");
}
export function setzeWeg(b: Brigade, weg: number[]) {
  if (weg[0] !== b.weg[0]) b.fort = 0;
  b.weg = weg;
  // Jeder neue Befehl hebt eine Verabredung auf
  b.takt = 0;
  b.warte = 0;
}
/** Führt Brigaden auf dem kürzesten Weg aus der Front. Falsch, wenn keiner hinausführt. */
export function nimmZurueck(l: Lage, staat: number, br: readonly Brigade[]): boolean {
  const { netz } = l.r;
  const gebiet = marschrecht(l, staat);
  const maske = l.frontmaske();
  const wege = new Map<number, number[]>();
  for (const b of br) {
    if (wege.has(b.ort)) continue;
    const h = netz.feld([b.ort], gebiet, { bis: (i) => i !== b.ort && !maske[i] });
    wege.set(b.ort, h < 0 ? [] : [...netz.zurueck(h).reverse().slice(1), h]);
  }
  if ([...wege.values()].every((w) => !w.length)) return false;
  for (const b of br) {
    const weg = wege.get(b.ort) as number[];
    if (!weg.length) continue;
    setzeWeg(b, [...weg]);
    Object.assign(b, { hand: 1, posten: -1, befehl: 0 });
  }
  return true;
}
/** Nächste eigene Stadt, falls der Ankerpunkt verloren ging */
export function heimat(l: Lage, staat: number, nahe: number): number {
  let best = -1;
  let min = Infinity;
  for (const d of l.r.netz.depots) {
    if (l.z.besitz[d] !== staat) continue;
    const x = l.r.netz.nah(d, nahe);
    if (x < min) {
      min = x;
      best = d;
    }
  }
  return best;
}

interface Posten {
  zelle: number;
  platz: number;
}
interface Angriffsfeld {
  /** Zehntelstunden bis zum Ziel */
  dauer: Map<number, number>;
  weg: Map<number, number[]>;
  /** Kürzeste Dauer einer eigenen Zelle: die Spitze des Angriffs */
  kuerzeste: number;
}

/** Ring im eigenen Hinterland, so viele Zellen hinter den genannten */
export function hinter(l: Lage, staat: number, zellen: readonly number[], tiefe: number): readonly number[] {
  const nb = l.r.k.nachbarn;
  const da = new Set(zellen);
  const maske = l.frontmaske();
  let ring = zellen;
  for (let t = 0; t < tiefe; t++) {
    const neu: number[] = [];
    for (const i of ring)
      for (let e = i * 6; e < i * 6 + 6; e++) {
        const m = nb[e] as number;
        if (m === KEIN_NACHBAR || da.has(m) || maske[m] || l.darf(staat, m) !== OFFEN) continue;
        da.add(m);
        neu.push(m);
      }
    if (!neu.length) break;
    ring = neu;
  }
  return ring;
}

/** Gleichmäßig verteilt, wenn es mehr Zellen sind, als die Truppe besetzen kann */
export const mitLuecken = (z: readonly number[], hoechstens: number) =>
  z.length <= hoechstens
    ? [...z]
    : Array.from({ length: hoechstens }, (_, i) => z[Math.floor(((i + 0.5) * z.length) / hoechstens)] as number);
/** Gezeichnete Rückfalllinie, soweit sie noch steht. Ist der Gegner heran, wird sie zur Front. */
function rueckfalllinie(l: Lage, a: Armee): number[] {
  const z = a.rueckfall.filter((i) => l.darf(a.staat, i) === OFFEN);
  const maske = l.frontmaske();
  const beruehrt = z.filter((i) => maske[i]).length;
  if (z.length && beruehrt < a.rueckfall.length * l.r.c.front.linieErreicht) return z;
  Object.assign(a, { auftrag: "front", nachhut: -1, ausbau: false, rueckfall: [] });
  l.melde(a.staat, "kampf", `${a.name} hält jetzt an der Rückfalllinie, der Gegner ist heran.`, z[0] ?? a.anker);
  return [];
}

/** Zellen, auf die sich eine Armee an der Front stützt, die nächsten zum Ankerpunkt zuerst */
export function frontabschnitt(l: Lage, a: Armee, zahl: number): number[] {
  const { netz, c } = l.r;
  if (a.raeumt) {
    const am = amKessel(l, a);
    if (am.length) return am;
  }
  if (a.entsetzt) {
    const am = amTor(l, a);
    if (am.length) return am;
  }
  const hoechstens = Math.max(1, Math.floor(zahl * c.armee.zellenJeBrigade));
  if (a.auftrag === "linie" && a.rueckfall.length) {
    const linie = rueckfalllinie(l, a);
    if (linie.length) {
      if (!linie.includes(a.anker)) a.anker = linie[Math.floor(linie.length / 2)] as number;
      return mitLuecken(linie, hoechstens);
    }
  }
  let f = l.front(a.staat, a.gegner);
  // Wer eine eigene Front hat, steht zuerst dort und erst dann bei Verbündeten
  if (a.gegner < 0) {
    const eigen = f.filter((i) => l.z.besitz[i] === a.staat);
    if (eigen.length && l.z.besitz[a.anker] === a.staat) f = eigen;
  }
  if (!f.length) return [];
  if (a.front) {
    const eigener = abschnittVon(l, a);
    if (eigener.length)
      return mitLuecken(a.auftrag === "linie" && a.abstand > 0 ? hinter(l, a.staat, eigener, a.abstand) : eigener, hoechstens);
  }
  if (a.auftrag === "linie" && a.abstand > 0) {
    f = hinter(l, a.staat, f, a.abstand);
  }
  const andere = new Map<number, number>();
  for (const b of l.jeStaat[a.staat] ?? []) if (b.armee !== a.id && b.posten >= 0) andere.set(b.posten, (andere.get(b.posten) ?? 0) + 1);
  const mitAbstand = f.map((i) => [netz.km(i, a.anker), i] as const);
  const weit = c.armee.kmVonFrontAnker * (c.angriff.abschnittAnteil[a.abschnitt] as number);
  let nah = mitAbstand.filter(([d]) => d <= weit);
  if (!nah.length) {
    // Die Front ist weitergezogen: Der Ankerpunkt wandert mit
    const naechste = mitAbstand.reduce((x, y) => (y[0] < x[0] ? y : x));
    a.anker = naechste[1];
    nah = f.map((i) => [netz.km(i, a.anker), i] as const).filter(([d]) => d <= weit);
  }
  return (
    nah
      // Unbewachte Zellen gehen vor, sonst klaffen zwischen zwei Armeen Lücken
      .map(([d, i]) => [d + (andere.has(i) ? 200 + 60 * (andere.get(i) as number) : 0), i] as const)
      .sort((x, y) => x[0] - y[0] || x[1] - y[1])
      .slice(0, hoechstens)
      .map((x) => x[1])
  );
}

/** Verteilt `zahl` Brigaden nach Gewicht, jede Zelle bekommt zuerst eine */
export function teileAuf(zellen: readonly number[], zahl: number, gewicht: (i: number) => number, hoechstens = Infinity): Posten[] {
  const p = zellen.slice(0, zahl).map((zelle) => ({ zelle, platz: 1, g: gewicht(zelle) }));
  for (let rest = zahl - p.length; rest > 0 && p.length; rest--) {
    // Volle Zellen kommen erst wieder dran, wenn alle voll sind
    const w = (x: (typeof p)[0]) => (x.g / (x.platz + 1)) * (x.platz >= hoechstens ? 0.001 : 1);
    let best = p[0] as (typeof p)[0];
    for (const x of p) if (w(x) > w(best)) best = x;
    best.platz++;
  }
  return p;
}

/**
 * Das letzte Feld je Armee. Meist ändert sich zwischen zwei Befehlen weder ihr Abschnitt noch das Land dazwischen, dann
 * gilt es weiter. `feinde` nennt die feindlichen Zellen vor dem Abschnitt.
 */
const zielfelder = new WeakMap<Armee, { stand: number; quellen: number[]; zellen: number[]; feinde: number[]; f: Angriffsfeld }>();
const dieselben = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);
function zielfeld(l: Lage, a: Armee, zellen: number[]): Angriffsfeld {
  if (Object.keys(a.umgang).length) return rechneZielfeld(l, a, zellen);
  const { stand } = l.marschgebiet(a.staat, "angriff");
  const nb = l.r.k.nachbarn;
  const quellen = etappenzellen(a, a.ziel).filter((i) => l.darf(a.staat, i) === FEIND);
  if (!quellen.length) quellen.push(a.ziel);
  const abschnitt = [...zellen].sort((x, y) => x - y);
  const feinde: number[] = [];
  for (const i of abschnitt)
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m !== KEIN_NACHBAR && l.darf(a.staat, m) === FEIND) feinde.push(m);
    }
  const alt = zielfelder.get(a);
  if (alt?.stand === stand && dieselben(alt.zellen, abschnitt) && dieselben(alt.quellen, quellen) && dieselben(alt.feinde, feinde))
    return alt.f;
  const f = rechneZielfeld(l, a, zellen);
  zielfelder.set(a, { stand, quellen, zellen: abschnitt, feinde, f });
  return f;
}
function rechneZielfeld(l: Lage, a: Armee, zellen: number[]): Angriffsfeld {
  const { netz } = l.r;
  const feind = (i: number) => l.darf(a.staat, i) === FEIND;
  const zu = Object.keys(a.umgang).length ? meidet(l, a) : [];
  const offen = Object.keys(a.umgang).length ? naechsteZellen(l.r.k.nachbarn, a, feind, zu) : etappenzellen(a, a.ziel).filter(feind);
  if (offen.length || !zu.includes(a.ziel))
    ohneZellen(l.gebiet(a.staat, "angriff"), zu, (g) => netz.feld(offen.length ? offen : [a.ziel], g, { ziele: zellen, hoechstens: 6000 }));
  else return { dauer: new Map(), weg: new Map(), kuerzeste: Infinity };
  const dauer = new Map<number, number>();
  const weg = new Map<number, number[]>();
  const nb = l.r.k.nachbarn;
  let kuerzeste = Infinity;
  for (const i of zellen) {
    const d = netz.dauer(i);
    if (d < 0) continue;
    dauer.set(i, d);
    if (d < kuerzeste) kuerzeste = d;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m === KEIN_NACHBAR || dauer.has(m) || l.darf(a.staat, m) !== FEIND) continue;
      const x = netz.dauer(m);
      if (x < 0) continue;
      dauer.set(m, x);
      weg.set(m, netz.zurueck(m).slice(0, 4));
    }
  }
  return { dauer, weg, kuerzeste };
}
/** Zum Fesseln zählt kein Ziel, nur was direkt vor der eigenen Linie liegt */
function nachbarfeld(l: Lage, a: Armee, zellen: number[]): Angriffsfeld {
  const nb = l.r.k.nachbarn;
  const dauer = new Map(zellen.map((i) => [i, 0]));
  for (const i of zellen)
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m !== KEIN_NACHBAR && l.darf(a.staat, m) === FEIND) dauer.set(m, 0);
    }
  return { dauer, weg: new Map(), kuerzeste: 0 };
}
/** Flankenschutz zieht mit der Armee, der er folgt */
function folge(l: Lage, a: Armee) {
  const v = l.armeen.get(a.folgt);
  if (!v || v.staat !== a.staat || v === a) {
    a.auftrag = "front";
    a.folgt = 0;
  } else if (v.auftrag !== "reserve") {
    a.anker = v.anker;
    a.gegner = v.gegner;
  }
}

/** Ein Teil der Truppe steht schon auf der Rückfalllinie und gräbt. Liefert, wer vorn bleibt. */
function baueAus(l: Lage, a: Armee, br: Brigade[]): Brigade[] {
  const maske = l.frontmaske();
  const linie = new Set(a.rueckfall.filter((i) => !maske[i] && l.darf(a.staat, i) === OFFEN));
  const n = Math.min(linie.size, Math.floor(br.length * l.r.c.front.ausbauAnteil));
  if (!n) return br;
  // Wer schon dort gräbt, bleibt, sonst gehen die Müdesten
  const bau = [...br]
    .sort((x, y) => Number(linie.has(y.posten)) - Number(linie.has(x.posten)) || x.orga - y.orga || x.id - y.id)
    .slice(0, n);
  verteile(
    l,
    a.staat,
    bau,
    teileAuf(mitLuecken([...linie], n), n, () => 1),
  );
  return br.filter((b) => !bau.includes(b));
}

/** Ordnet eine Armee neu, oder nur diese Brigaden von ihr. Läuft im Krieg alle paar Stunden, im Frieden täglich. */
export function ordne(l: Lage, a: Armee, nur?: readonly Brigade[]) {
  const { c, k, netz } = l.r;
  const alle = nur ?? l.jeArmee.get(a.id) ?? [];
  let br = alle.filter((b) => !b.hand && b.lage !== AUF_SEE && b.bereit <= l.z.stunde && b.befehl !== AUSBRUCH && !l.tot.has(b));
  if (!br.length) return;
  if (a.auftrag === "staffel" && fuehreStaffel(l, a, br)) return;
  if (a.auftrag === "eingreif" && fuehreReserve(l, a, br)) return;
  for (const b of br) if (b.befehl) b.befehl = 0;
  if (a.auftrag === "flanke") folge(l, a);
  if (a.art === LANDUNG && a.los) return ordneLandung(l, a, br);
  const fesselt = a.art === FESSELN;
  if (l.darf(a.staat, a.anker) !== OFFEN && a.auftrag === "reserve") {
    a.anker = heimat(l, a.staat, a.anker);
    if (a.anker < 0) return;
  }
  let posten: Posten[] = [];
  let feld: Angriffsfeld | null = null;
  // Erschöpfte Brigaden lösen sich ab, solange genug frische die Linie halten
  let vorn = br;
  let muede: Brigade[] = [];
  if (a.nachhut >= 0 && (a.auftrag !== "linie" || a.nachhut <= l.z.stunde)) a.nachhut = -1;
  if (a.nachhut >= 0) {
    // Geordnet zurück: Die Frischesten decken an der alten Front, bis die anderen sich gelöst haben
    const n = Math.floor(br.length * c.front.nachhutAnteil);
    const nachhut = [...br].sort((x, y) => y.orga - x.orga || x.id - y.id).slice(0, n);
    if (n) {
      const alt = frontabschnitt(l, { ...a, auftrag: "front", rueckfall: [] }, n);
      verteile(
        l,
        a.staat,
        nachhut,
        teileAuf(alt, n, () => 1),
      );
      vorn = br.filter((b) => !nachhut.includes(b));
    }
    br = vorn;
  } else if (a.abwehr > 1 && a.auftrag === "front" && !a.los && l.imKrieg[a.staat]) br = vorn = staffele(l, a, br);
  else if (a.auftrag === "front" && a.ausbau && a.rueckfall.length && !a.los) br = vorn = baueAus(l, a, br);
  if (a.auftrag !== "reserve" && a.auftrag !== "eingreif") {
    const zellen = frontabschnitt(l, a, br.length);
    const muedeAb = abloesenAb(l, a);
    const frisch = br.filter((b) => b.lage !== RUECKZUG && b.orga >= muedeAb);
    if (zellen.length && frisch.length < br.length && frisch.length >= zellen.length) {
      vorn = frisch;
      muede = br.filter((b) => !frisch.includes(b));
    }
    const voll = a.los ? c.armee.brigadenJeZelleAngriff : c.armee.brigadenJeZelle;
    if (zellen.length && fesselt) feld = a.los ? nachbarfeld(l, a, zellen) : null;
    else if (zellen.length && a.ziel >= 0) feld = zielfeld(l, a, zellen);
    const nb = k.nachbarn;
    if (feld && a.los && !fesselt && feld.dauer.size) {
      let kuerzeste = Infinity;
      let spitze = a.anker;
      for (const i of zellen) {
        const d = feld.dauer.get(i) ?? Infinity;
        if (d < kuerzeste) {
          kuerzeste = d;
          spitze = i;
        }
      }
      a.anker = spitze;
      const dauer = feld.dauer;
      const S = c.armee.schwerpunkt[a.art] as number;
      zellen.sort((x, y) => (dauer.get(x) ?? 1e9) - (dauer.get(y) ?? 1e9) || x - y);
      posten = teileAuf(zellen, vorn.length, (i) => 0.3 + S * Math.exp(-((dauer.get(i) ?? 1e9) - kuerzeste) / 150), voll);
    } else
      posten = teileAuf(
        zellen,
        vorn.length,
        (i) => {
          let feinde = 0;
          for (let e = i * 6; e < i * 6 + 6; e++) {
            const m = nb[e] as number;
            if (m === KEIN_NACHBAR || l.darf(a.staat, m) !== FEIND) continue;
            for (let j = l.kopf[m] as number; j >= 0; j = l.naechste[j] as number) feinde++;
          }
          return 1 + feinde;
        },
        voll,
      );
    if (muede.length) {
      const ruhe = hinter(l, a.staat, zellen, 1);
      if (ruhe.length && ruhe !== zellen)
        verteile(
          l,
          a.staat,
          muede,
          teileAuf(ruhe, muede.length, () => 1),
        );
      else vorn = br;
    }
  }
  if (!posten.length) {
    vorn = br;
    // Reserve, oder es gibt keine Front: rund um den Ankerpunkt, zwei je Zelle
    const start = l.darf(a.staat, a.anker) === OFFEN ? a.anker : heimat(l, a.staat, a.anker);
    if (start < 0) return;
    const zellen: number[] = [];
    const brauche = Math.ceil(br.length / 2);
    const daheim = l.z.besitz[start] === a.staat;
    netz.feld([start], l.gebiet(a.staat, daheim ? "daheim" : "gast"), { bis: (i) => zellen.push(i) >= brauche });
    posten = teileAuf(zellen, br.length, () => 1);
  }
  verteile(l, a.staat, vorn, posten);
  if (a.los && feld) greifeAn(l, a, vorn, feld);
}

/** Bringt jede Brigade auf den nächsten freien Posten */
export function verteile(l: Lage, staat: number, br: Brigade[], posten: Posten[]) {
  const { netz } = l.r;
  const frei = new Map(posten.map((p) => [p.zelle, p.platz]));
  const nimm = (z: number) => {
    const n = frei.get(z) ?? 0;
    if (n < 1) return false;
    frei.set(z, n - 1);
    return true;
  };
  let offen: Brigade[] = [];
  // Wer steht, bleibt. Wer schon richtig unterwegs ist, geht weiter.
  const warten: Brigade[] = [];
  for (const b of br) {
    if (frei.has(b.ort) && (b.posten === b.ort || b.posten < 0) && nimm(b.ort)) {
      b.posten = b.ort;
      if (b.weg.length && l.darf(staat, b.weg[0] as number) !== FEIND) setzeWeg(b, []);
    } else warten.push(b);
  }
  for (const b of warten) {
    if (b.posten >= 0 && b.weg.at(-1) === b.posten && nimm(b.posten)) continue;
    b.posten = -1;
    offen.push(b);
  }
  const recht = marschrecht(l, staat);
  // Die freien Posten werden nur weniger: Wer in einer Runde von keinem erreicht wurde, bleibt unerreichbar
  const fern = new Set<Brigade>();
  for (let runde = 0; runde < 4 && offen.length; runde++) {
    const quellen = [...frei].filter(([, n]) => n > 0).map(([z]) => z);
    if (!quellen.length) break;
    // Wer auf einer anderen Landmasse steht, ist zu Fuß nicht erreichbar: Nach ihm zu suchen hieße, die ganze Welt abzulaufen
    const land = new Set(quellen.map((i) => netz.landmasse[i]));
    const ziele = offen.filter((b) => !fern.has(b) && land.has(netz.landmasse[b.ort])).map((b) => b.ort);
    if (!ziele.length) break;
    netz.feld(quellen, recht, { ziele });
    const rest: Brigade[] = [];
    let erreicht = 0;
    for (const b of offen.map((b) => [netz.dauer(b.ort), b] as const).sort((x, y) => x[0] - y[0] || x[1].id - y[1].id)) {
      if (b[0] < 0) {
        rest.push(b[1]);
        fern.add(b[1]);
        continue;
      }
      erreicht++;
      const weg = netz.zurueck(b[1].ort);
      const ziel = weg.at(-1) ?? b[1].ort;
      if (nimm(ziel)) {
        b[1].posten = ziel;
        setzeWeg(b[1], weg);
      } else rest.push(b[1]);
    }
    offen = rest;
    if (!erreicht) break;
  }
  const uebrig = [...frei].filter(([, n]) => n > 0).map(([z]) => z);
  if (offen.length && uebrig.length) verschiffe(l, staat, offen, uebrig);
}

export function seePlatz(l: Lage, staat: number): number {
  const w = l.r.c.bewegung;
  const s = l.r.k.staaten[staat];
  return Math.floor(w.seeBrigadenGrund + (w.seeBrigadenJeBillion * (s?.bip ?? 0)) / 1e6);
}
/**
 * Kein Landweg: zum nächsten Hafen und von dort über See zum Hafen oder Brückenkopf nahe dem Ziel.
 * Der General meidet Wege, auf denen er zu viele Transporter verlöre. `wagnis` hebt das auf.
 */
export function verschiffe(l: Lage, staat: number, br: Brigade[], ziele: number[], wagnis = false) {
  const { netz, k, c } = l.r;
  const recht = marschrecht(l, staat);
  const hafen = (i: number) => ((k.anlagen[i] as number) & 1) === 1 && l.darf(staat, i) === OFFEN;
  let an = netz.feld(ziele, recht, { bis: hafen });
  if (an < 0) {
    const koepfe = new Set(l.z.koepfe.filter((x) => l.freund[staat * l.S + x[0]]).map((x) => x[1]));
    if (koepfe.size) an = netz.feld(ziele, recht, { bis: (i) => koepfe.has(i) });
  }
  if (an < 0) return;
  let platz = seePlatz(l, staat);
  for (const b of l.jeStaat[staat] ?? []) if (b.lage === AUF_SEE && b.befehl !== LANDEN) platz--;
  const ab = new Map<number, number[]>();
  const routen = new Map<number, Route | null>();
  for (const b of br) {
    let weg = ab.get(b.ort);
    if (!weg) {
      const h = netz.feld([b.ort], recht, { bis: hafen });
      if (h < 0) weg = [-1];
      else {
        weg = netz.zurueck(h).reverse().slice(1);
        if (h !== b.ort) weg.push(h);
        let route = routen.get(h);
        if (route === undefined) {
          route = seeroute(l, staat, h, an);
          routen.set(h, route);
        }
        if (!route || (!wagnis && route.sicher < 1 - c.see.transportRisiko)) weg = [-1];
      }
      ab.set(b.ort, weg);
    }
    if (weg[0] === -1) continue;
    if (weg.length) setzeWeg(b, [...weg]);
    else if (platz > 0 && b.ort !== an) {
      platz--;
      schiffeEin(l, b, routen.get(b.ort) as Route, an, 0);
    }
  }
}

/** Sucht entlang des Wegs zum Ziel Zellen, an denen die Übermacht reicht */
function greifeAn(l: Lage, a: Armee, br: Brigade[], feld: Angriffsfeld) {
  const { c, k, netz } = l.r;
  const nb = k.nachbarn;
  const frei = new Map<number, Brigade[]>();
  const mindest = c.armee.mindestOrga[a.haltung] as number;
  for (const b of br) {
    const laeuft = b.weg.length > 0 && l.darf(a.staat, b.weg[0] as number) === FEIND;
    if (b.lage === RUECKZUG || (b.weg.length > 0 && !laeuft)) continue;
    if (b.orga < (laeuft ? mindest * 0.6 : mindest)) {
      if (laeuft) setzeWeg(b, []);
      continue;
    }
    const x = frei.get(b.ort);
    if (x) x.push(b);
    else frei.set(b.ort, [b]);
  }
  const fesselt = a.art === FESSELN;
  // Der Durchbruch hält einen schmalen Korridor und nimmt daneben nur, was niemand verteidigt. Der breite Angriff nimmt, was sich bietet.
  const korridor = a.art === DURCHBRUCH ? feld.kuerzeste + c.angriff.korridorStunden * 10 : Infinity;
  const umweg = a.art === BREIT ? Infinity : 40;
  const verhaeltnis = fesselt
    ? c.angriff.fesselnVerhaeltnis
    : a.entsetzt
      ? c.kessel.entsatzVerhaeltnis
      : (c.armee.mindestVerhaeltnis[a.haltung] as number);
  const ziele = new Map<number, number[]>();
  for (const [i] of frei) {
    const hier = feld.dauer.get(i);
    if (hier === undefined) continue;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      const d = m === KEIN_NACHBAR ? undefined : feld.dauer.get(m);
      if (d === undefined || d > hier + umweg || l.darf(a.staat, m) !== FEIND || (d > korridor && l.feindIn(a.staat, m))) continue;
      const x = ziele.get(m);
      if (x) x.push(i);
      else ziele.set(m, [i]);
    }
  }
  const bonus = 1 + c.armee.planBonus * a.plan;
  for (const [m, von] of [...ziele].sort((x, y) => (feld.dauer.get(x[0]) ?? 0) - (feld.dauer.get(y[0]) ?? 0) || x[0] - y[0])) {
    const da = von.flatMap((i) => (frei.get(i) ?? []).map((b) => [b, i] as const));
    if (!da.length) continue;
    const g = k.gelaende[m] as number;
    let ab = 0;
    for (let j = l.kopf[m] as number; j >= 0; j = l.naechste[j] as number) {
      const b = l.z.brigaden[j] as Brigade;
      if (l.verfeindet(a.staat, b.staat)) ab += kampfkraft(l, b) * (1 + c.kampf.eingrabenBonus * b.grab);
    }
    ab *= (c.kampf.gelaende[g] as number) * (0.85 + 0.3 * streu(a.id, m, Math.floor(l.z.stunde / 24)));
    const kraft = da
      .map(([b, i]) => [kampfkraft(l, b) * ((k.fluss[i] as number) & (1 << netz.kante(i, m)) ? c.kampf.flussAngriff : 1), b, i] as const)
      .sort((x, y) => y[0] - x[0] || x[1].id - y[1].id);
    let los: Brigade[] = [];
    if (ab === 0 && fesselt) continue;
    if (ab === 0) los = [(kraft.find((x) => x[1].weg[0] === m) ?? kraft[0])?.[1] as Brigade];
    else {
      let knapp = false;
      const breit = (c.kampf.frontbreite + c.kampf.frontbreiteWeitere * (von.length - 1)) * (c.kampf.platz[g] as number);
      let voll = 0;
      let an = 0;
      for (const [x, b] of kraft) {
        if (voll >= breit * 1.5) break;
        const v = l.staat(a.staat).vorlagen.find((y) => y.id === b.vorlage);
        const w = v ? soll(c, v.bat).breite : 8;
        an += x * bonus * grenze((breit - voll) / w, 0, 1);
        voll += w;
        los.push(b);
        if (b.vorrat < c.armee.angriffVorrat) knapp = true;
      }
      // Ohne Nachschub greift nur an, wer erdrückend überlegen ist
      if (an / ab < verhaeltnis * (knapp ? c.armee.knappFaktor : 1)) {
        for (const b of los) if (b.weg[0] === m) setzeWeg(b, []);
        los = [];
      }
    }
    for (const b of los) {
      setzeWeg(b, [m, ...(feld.weg.get(m) ?? [])]);
      if (fesselt) b.befehl = STUETZEN;
      const x = frei.get(b.ort) as Brigade[];
      x.splice(x.indexOf(b), 1);
    }
  }
}
