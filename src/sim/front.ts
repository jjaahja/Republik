/** Der General: verteilt die Brigaden einer Armee auf ihre Posten und wählt, wo angegriffen wird. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { grenze, streu } from "./basis.ts";
import { FEIND, kampfkraft, type Lage, OFFEN, soll } from "./lage.ts";
import { type Armee, AUF_SEE, type Brigade, RUECKZUG } from "./zustand.ts";

/** Marschrecht für Wegfelder: 0 gesperrt, 1 Straße, 2 auch Bahn. In besetztem Land fährt keine. */
export function marschrecht(l: Lage, staat: number): (i: number) => number {
  const maske = l.frontmaske();
  const { kontrolle } = l.r.k;
  const { besitz } = l.z;
  return (i) => (l.darf(staat, i) !== OFFEN ? 0 : maske[i] || besitz[i] !== kontrolle[i] ? 1 : 2);
}
export function setzeWeg(b: Brigade, weg: number[]) {
  if (weg[0] !== b.weg[0]) b.fort = 0;
  b.weg = weg;
}
/** Nächste eigene Stadt, falls der Ankerpunkt verloren ging */
export function heimat(l: Lage, staat: number, nahe: number): number {
  let best = -1;
  let min = Infinity;
  for (const d of l.r.netz.depots) {
    if (l.z.besitz[d] !== staat) continue;
    const km = l.r.netz.km(d, nahe);
    if (km < min) {
      min = km;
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
}

/** Ring im eigenen Hinterland, so viele Zellen hinter den genannten */
function hinter(l: Lage, staat: number, zellen: number[], tiefe: number): number[] {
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

/** Zellen, auf die sich eine Armee an der Front stützt, die nächsten zum Ankerpunkt zuerst */
function frontabschnitt(l: Lage, a: Armee, zahl: number): number[] {
  const { netz, c } = l.r;
  let f = l.front(a.staat, a.gegner);
  // Wer eine eigene Front hat, steht zuerst dort und erst dann bei Verbündeten
  if (a.gegner < 0) {
    const eigen = f.filter((i) => l.z.besitz[i] === a.staat);
    if (eigen.length && l.z.besitz[a.anker] === a.staat) f = eigen;
  }
  if (!f.length) return [];
  if (a.auftrag === "linie" && a.abstand > 0) {
    f = hinter(l, a.staat, f, a.abstand);
  }
  const andere = new Map<number, number>();
  for (const b of l.jeStaat[a.staat] ?? []) if (b.armee !== a.id && b.posten >= 0) andere.set(b.posten, (andere.get(b.posten) ?? 0) + 1);
  const mitAbstand = f.map((i) => [netz.km(i, a.anker), i] as const);
  let nah = mitAbstand.filter(([d]) => d <= c.armee.kmVonFrontAnker);
  if (!nah.length) {
    // Die Front ist weitergezogen: Der Ankerpunkt wandert mit
    const naechste = mitAbstand.reduce((x, y) => (y[0] < x[0] ? y : x));
    a.anker = naechste[1];
    nah = f.map((i) => [netz.km(i, a.anker), i] as const).filter(([d]) => d <= c.armee.kmVonFrontAnker);
  }
  return (
    nah
      // Unbewachte Zellen gehen vor, sonst klaffen zwischen zwei Armeen Lücken
      .map(([d, i]) => [d + (andere.has(i) ? 200 + 60 * (andere.get(i) as number) : 0), i] as const)
      .sort((x, y) => x[0] - y[0] || x[1] - y[1])
      .slice(0, Math.max(1, Math.floor(zahl * c.armee.zellenJeBrigade)))
      .map((x) => x[1])
  );
}

/** Verteilt `zahl` Brigaden nach Gewicht, jede Zelle bekommt zuerst eine */
function teileAuf(zellen: number[], zahl: number, gewicht: (i: number) => number, hoechstens = Infinity): Posten[] {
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

function zielfeld(l: Lage, a: Armee, zellen: number[]): Angriffsfeld {
  const { netz } = l.r;
  const offen = new Set(zellen);
  netz.feld(
    [a.ziel],
    (i) => (l.darf(a.staat, i) ? 1 : 0),
    (i) => (offen.delete(i) && offen.size === 0) || netz.dauer(i) > 6000,
  );
  const dauer = new Map<number, number>();
  const weg = new Map<number, number[]>();
  const nb = l.r.k.nachbarn;
  for (const i of zellen) {
    const d = netz.dauer(i);
    if (d < 0) continue;
    dauer.set(i, d);
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      if (m === KEIN_NACHBAR || dauer.has(m) || l.darf(a.staat, m) !== FEIND) continue;
      const x = netz.dauer(m);
      if (x < 0) continue;
      dauer.set(m, x);
      weg.set(m, netz.zurueck(m).slice(0, 4));
    }
  }
  return { dauer, weg };
}

/** Ordnet eine Armee neu. Läuft im Krieg alle paar Stunden, im Frieden täglich. */
export function ordne(l: Lage, a: Armee) {
  const { c, k, netz } = l.r;
  const alle = l.jeArmee.get(a.id) ?? [];
  const br = alle.filter((b) => !b.hand && b.lage !== AUF_SEE && b.bereit <= l.z.stunde && !l.tot.has(b));
  if (!br.length) return;
  if (l.darf(a.staat, a.anker) !== OFFEN && a.auftrag === "reserve") {
    a.anker = heimat(l, a.staat, a.anker);
    if (a.anker < 0) return;
  }
  let posten: Posten[] = [];
  let feld: Angriffsfeld | null = null;
  // Erschöpfte Brigaden lösen sich ab, solange genug frische die Linie halten
  let vorn = br;
  let muede: Brigade[] = [];
  if (a.auftrag !== "reserve") {
    const zellen = frontabschnitt(l, a, br.length);
    const frisch = br.filter((b) => b.lage !== RUECKZUG && b.orga >= c.armee.abloesenUnter);
    if (zellen.length && frisch.length < br.length && frisch.length >= zellen.length) {
      vorn = frisch;
      muede = br.filter((b) => !frisch.includes(b));
    }
    const voll = a.los ? c.armee.brigadenJeZelleAngriff : c.armee.brigadenJeZelle;
    if (zellen.length && a.ziel >= 0) feld = zielfeld(l, a, zellen);
    const nb = k.nachbarn;
    if (feld && a.los && feld.dauer.size) {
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
      const S = c.armee.schwerpunkt;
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
    netz.feld(
      [start],
      (i) => (l.z.besitz[i] === a.staat || (l.z.besitz[start] !== a.staat && l.darf(a.staat, i) === OFFEN) ? 1 : 0),
      (i) => zellen.push(i) >= brauche,
    );
    posten = teileAuf(zellen, br.length, () => 1);
  }
  verteile(l, a.staat, vorn, posten);
  if (a.los && a.ziel >= 0 && feld) greifeAn(l, a, vorn, feld);
}

/** Bringt jede Brigade auf den nächsten freien Posten */
function verteile(l: Lage, staat: number, br: Brigade[], posten: Posten[]) {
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
  for (let runde = 0; runde < 4 && offen.length; runde++) {
    const quellen = [...frei].filter(([, n]) => n > 0).map(([z]) => z);
    if (!quellen.length) break;
    const jeOrt = new Map<number, number>();
    for (const b of offen) jeOrt.set(b.ort, 1);
    netz.feld(quellen, recht, (i) => jeOrt.delete(i) && jeOrt.size === 0);
    const rest: Brigade[] = [];
    let erreicht = 0;
    for (const b of offen.map((b) => [netz.dauer(b.ort), b] as const).sort((x, y) => x[0] - y[0] || x[1].id - y[1].id)) {
      if (b[0] < 0) {
        rest.push(b[1]);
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
/** Kein Landweg: zum nächsten Hafen und von dort zum Hafen nahe dem Ziel. Bis die See ausgebaut ist, ohne Gefahr unterwegs. */
export function verschiffe(l: Lage, staat: number, br: Brigade[], ziele: number[]) {
  const { netz, k, c } = l.r;
  const recht = marschrecht(l, staat);
  const hafen = (i: number) => ((k.anlagen[i] as number) & 1) === 1 && l.darf(staat, i) === OFFEN;
  const an = netz.feld(ziele, recht, hafen);
  if (an < 0) return;
  let platz = seePlatz(l, staat);
  for (const b of l.jeStaat[staat] ?? []) if (b.lage === AUF_SEE) platz--;
  const ab = new Map<number, number[]>();
  for (const b of br) {
    let weg = ab.get(b.ort);
    if (!weg) {
      const h = netz.feld([b.ort], recht, hafen);
      if (h < 0) weg = [-1];
      else {
        weg = netz.zurueck(h).reverse().slice(1);
        if (h !== b.ort) weg.push(h);
      }
      ab.set(b.ort, weg);
    }
    if (weg[0] === -1) continue;
    if (weg.length) setzeWeg(b, [...weg]);
    else if (platz > 0 && b.ort !== an) {
      platz--;
      l.nimm(l.z.brigaden.indexOf(b));
      const km = netz.km(b.ort, an) * 1.3;
      b.lage = AUF_SEE;
      b.fort = Math.ceil(c.bewegung.seeLadenStunden + km / c.bewegung.seeKmJeStunde);
      b.ort = an;
      b.weg = [];
      b.posten = -1;
      b.grab = 0;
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
    if (b.lage === RUECKZUG || (b.weg.length > 0 && !laeuft) || b.vorrat < 0.25) continue;
    if (b.orga < (laeuft ? mindest * 0.6 : mindest)) {
      if (laeuft) setzeWeg(b, []);
      continue;
    }
    const x = frei.get(b.ort);
    if (x) x.push(b);
    else frei.set(b.ort, [b]);
  }
  const ziele = new Map<number, number[]>();
  for (const [i] of frei) {
    const hier = feld.dauer.get(i);
    if (hier === undefined) continue;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const m = nb[e] as number;
      const d = m === KEIN_NACHBAR ? undefined : feld.dauer.get(m);
      if (d === undefined || d > hier + 40 || l.darf(a.staat, m) !== FEIND) continue;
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
    if (ab === 0) los = [(kraft.find((x) => x[1].weg[0] === m) ?? kraft[0])?.[1] as Brigade];
    else {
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
      }
      if (an / ab < (c.armee.mindestVerhaeltnis[a.haltung] as number)) {
        for (const b of los) if (b.weg[0] === m) setzeWeg(b, []);
        los = [];
      }
    }
    for (const b of los) {
      setzeWeg(b, [m, ...(feld.weg.get(m) ?? [])]);
      const x = frei.get(b.ort) as Brigade[];
      x.splice(x.indexOf(b), 1);
    }
  }
}
