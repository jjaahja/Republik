/** Wenn-dann-Befehle: Eine Armee handelt von selbst, sobald ihr Auslöser eintritt. Dazu das Weiterrücken nach dem letzten Ziel. */
import {
  D_ANGREIFEN,
  D_HALTEN,
  D_RESERVE,
  D_SCHWERPUNKT,
  D_ZURUECK,
  type Regel,
  W_ARMEE,
  W_EINBRUCH,
  W_ETAPPE,
  W_KESSEL,
  W_MUEDE,
} from "../shared/regeln.ts";
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { Spielfehler } from "./basis.ts";
import { aussichtFuer, gemeldet } from "./einschaetzung.ts";
import { frontbefehl, verstaerke } from "./frontlinie.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { halteAn, hatPlan, mittlereOrga, stoppe } from "./operation.ts";
import { type Armee, AUF_SEE, NACH_VORBEREITUNG } from "./zustand.ts";

const truppe = (l: Lage, a: Armee) => (l.jeArmee.get(a.id) ?? []).filter((b) => b.lage !== AUF_SEE && b.menschen > 0 && !l.tot.has(b));

/** So viele eigene Zellen gingen zuletzt vor dieser Armee verloren */
export function verloreneZellen(l: Lage, a: Armee): number {
  const { einbruchStunden, einbruchKm } = l.r.c.operation;
  const orte = [...new Set(truppe(l, a).map((b) => b.ort))];
  let n = 0;
  for (const [i, stunde, vorher] of l.z.bewegt)
    if (
      stunde > l.z.stunde - einbruchStunden &&
      l.freund[a.staat * l.S + vorher] &&
      l.darf(a.staat, i) === FEIND &&
      orte.some((j) => l.r.netz.km(i, j) <= einbruchKm)
    )
      n++;
  return n;
}
/**
 * Hängt die Armee nur noch an einem schmalen Schlauch? Gesucht wird hinter der Front: Zellen, die der Gegner berührt, zählen nicht
 * als Verbindung. Bleibt so nur ein kleines Stück ohne Hauptstadt übrig, genügt ihm ein Stoß.
 */
export function kesselDroht(l: Lage, a: Armee): boolean {
  const { k, c } = l.r;
  const br = truppe(l, a);
  if (!br.length || !l.imKrieg[a.staat]) return false;
  const maske = l.frontmaske();
  let bedroht = 0;
  const urteil = new Map<number, boolean>();
  const sicher = (start: number): boolean => {
    const da = new Set<number>();
    const reihe: number[] = [];
    const dazu = (i: number) => {
      if (da.has(i) || l.darf(a.staat, i) !== OFFEN) return;
      da.add(i);
      if (!maske[i] || i === start) reihe.push(i);
    };
    dazu(start);
    for (const i of reihe) {
      if (reihe.length > c.nachschub.kesselZellen || k.staaten[l.z.besitz[i] as number]?.haupt === i) return true;
      for (let e = i * 6; e < i * 6 + 6; e++) if (k.nachbarn[e] !== KEIN_NACHBAR) dazu(k.nachbarn[e] as number);
    }
    return false;
  };
  for (const b of br) {
    let gut = urteil.get(b.ort);
    if (gut === undefined) {
      gut = sicher(b.ort);
      urteil.set(b.ort, gut);
    }
    if (!gut) bedroht++;
  }
  return bedroht >= br.length * c.operation.kesselAnteil;
}

function trifftZu(l: Lage, a: Armee, [art, wert, wer]: Regel["wenn"]): boolean {
  switch (art) {
    case W_ETAPPE:
      return a.erreicht >= wert;
    case W_ARMEE:
      return (l.armeen.get(wer)?.fertig ?? -1) >= 0;
    case W_EINBRUCH:
      return verloreneZellen(l, a) >= wert;
    case W_MUEDE:
      return truppe(l, a).length > 0 && mittlereOrga(truppe(l, a)) * 100 < wert;
    case W_KESSEL:
      return kesselDroht(l, a);
    default:
      return false;
  }
}
/** Führt die Folge aus und sagt, was geschah. Leer, wenn es dafür gerade keinen Anlass gibt. */
function handle(l: Lage, a: Armee, [art, wer]: Regel["dann"]): string {
  switch (art) {
    case D_ANGREIFEN:
      if (!hatPlan(a) || a.los || a.ab >= 0) return "";
      Object.assign(a, { erreicht: 0, fertig: -1, pause: false, feuerBis: -1, ab: l.z.stunde });
      return "Der vorbereitete Plan beginnt.";
    case D_HALTEN:
      if (!a.los && a.ab < 0 && !a.pause) return "";
      stoppe(l, a);
      return "Der Angriff ist angehalten.";
    case D_ZURUECK:
      if (a.auftrag !== "front") return "";
      frontbefehl(l, a.staat, { typ: "armee.zurueckgehen", armeen: [a.id], an: true }, [a]);
      return "Die Truppe geht auf die Rückfalllinie.";
    case D_RESERVE: {
      const r = l.armeen.get(wer);
      if (!r || r.staat !== a.staat || r === a || r.auftrag === "front") return "";
      verstaerke(l, a, r);
      return `${r.name} rückt daneben in die Front.`;
    }
    case D_SCHWERPUNKT: {
      const g = l.z.gruppen.find((x) => x.id === a.gruppe);
      if (!g || g.schwer === a.id || a.auftrag !== "front") return "";
      g.schwer = a.id;
      return `Der Schwerpunkt von ${g.name} liegt jetzt hier.`;
    }
    default:
      return "";
  }
}
const WARUM: Readonly<Record<number, (l: Lage, r: Regel["wenn"]) => string>> = {
  [W_ETAPPE]: (_, [, n]) => `Etappe ${n} ist genommen.`,
  [W_ARMEE]: (l, [, , wer]) => `${l.armeen.get(wer)?.name ?? "Die andere Armee"} ist am Ziel.`,
  [W_EINBRUCH]: () => "Der Gegner ist in die Front eingebrochen.",
  [W_MUEDE]: () => "Die Truppe ist erschöpft.",
  [W_KESSEL]: () => "Ein Kessel droht.",
};
/** Alle paar Stunden. Eine Regel, deren Folge nichts zu tun fände, wartet weiter. */
export function pruefeRegeln(l: Lage, a: Armee) {
  for (const r of a.regeln) {
    if (r.seit >= 0 || !trifftZu(l, a, r.wenn)) continue;
    let text = "";
    try {
      text = handle(l, a, r.dann);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
    if (!text) continue;
    r.seit = l.z.stunde;
    l.melde(a.staat, "kampf", `${a.name}: ${WARUM[r.wenn[0]]?.(l, r.wenn) ?? ""} ${text}`, a.anker);
  }
}

/** Nach erfülltem Plan täglich: das nächste Ziel suchen, das mit den eigenen Kräften zu nehmen ist */
export function rueckeWeiter(l: Lage, a: Armee) {
  if (a.fertig < 0 || a.ziel >= 0 || a.auftrag !== "front" || a.raeumt || a.entsetzt) return;
  const { c, netz, k } = l.r;
  const { weiterKm, weiterAb, weiterVorbereitung, weiterProbe } = c.operation;
  if (mittlereOrga(truppe(l, a)) < c.angriff.weiterAbOrga) return;
  const orte: [number, number][] = [];
  for (const d of netz.depots) {
    const km = netz.km(d, a.anker);
    if (km <= weiterKm && l.darf(a.staat, d) === FEIND) orte.push([((k.bev[d] as number) + 2e5) / (80 + km) ** 1.5, d]);
  }
  orte.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  const feind = orte.length ? gemeldet(l, a.staat) : new Map<number, number>();
  let best = -1;
  let wert = 0;
  for (const [w, d] of orte.slice(0, weiterProbe)) {
    const x = aussichtFuer(l, a, d, feind);
    if (x && x.mitte >= weiterAb && w * x.mitte > wert) [best, wert] = [d, w * x.mitte];
  }
  if (best < 0) return;
  halteAn(l, a);
  Object.assign(a, {
    ziel: best,
    art: a.art > 2 ? 0 : a.art,
    plan: 0,
    erreicht: 0,
    ab: l.z.stunde,
    start: [NACH_VORBEREITUNG, weiterVorbereitung, 0],
  });
  l.melde(a.staat, "kampf", `${a.name} bereitet den nächsten Vorstoß vor, Richtung ${netz.ortsname(best)}.`, best);
}
