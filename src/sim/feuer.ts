/** Feuer zusammenziehen: Die Artillerie einer Armee schießt auf eine gewählte Zelle statt auf die eigene Nachbarschaft. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { Spielfehler, ganz } from "./basis.ts";
import { trifft } from "./bericht.ts";
import { schiesse, treffe } from "./kampf.ts";
import { FEIND, type Lage } from "./lage.ts";
import { warneVor, zermuerbe } from "./operation.ts";
import { rueckhalt, ueberReserve } from "./vorgaben.ts";
import { type Armee, type Brigade, GES, GRA, NORMAL } from "./zustand.ts";

/** Auf welche Zelle die Armee jetzt ihr Feuer zusammenzieht, -1 = auf keine */
export const feuertAuf = (a: Armee): number => (a.feuerziel >= 0 ? a.feuerziel : a.feuerBis >= 0 ? a.feuerort : -1);

/** Zellen in Reichweite des Ziels: 0 das Ziel selbst, 1 daneben, 2 dahinter */
export function umkreis(l: Lage, m: number): Map<number, number> {
  const nb = l.r.k.nachbarn;
  const n = new Map([[m, 0]]);
  for (let ring = 1; ring <= l.r.c.feuer.reichweite; ring++)
    for (const [i, r] of [...n])
      if (r === ring - 1)
        for (let e = i * 6; e < i * 6 + 6; e++) {
          const x = nb[e] as number;
          if (x !== KEIN_NACHBAR && !n.has(x)) n.set(x, ring);
        }
  return n;
}
const anteil = (l: Lage, ring: number) => (ring > 1 ? l.r.c.feuer.anteilFern : 1);
/** Brigaden der Armee, deren Artillerie hinreicht. Wer selbst im Gefecht steht, kommt erst danach dazu. */
export const batterien = (l: Lage, a: Armee, um: Map<number, number>): Brigade[] =>
  (l.jeArmee.get(a.id) ?? []).filter((b) => um.has(b.ort) && b.lage === NORMAL && b.mat[GES] > 0 && b.menschen > 0);
const gefechtUm = (l: Lage, m: number) => l.z.gefechte.some((g) => g.zelle === m);

/** Prüft ein Ziel für einen Feuerbefehl, auch für das Vorbereitungsfeuer eines Plans */
export function pruefeFeuerziel(l: Lage, ich: number, m: number, plan = false) {
  if (m >= l.r.k.n) throw new Spielfehler("Diese Stelle gibt es nicht.");
  if (l.darf(ich, m) === FEIND) return;
  const besitzer = l.z.besitz[m] as number;
  // Ein Plan darf vor dem Krieg entstehen
  if (plan && !l.freund[ich * l.S + besitzer]) return;
  if (l.freund[ich * l.S + besitzer] && gefechtUm(l, m) && !plan) return;
  throw new Spielfehler(
    plan
      ? "Wähle für das Vorbereitungsfeuer eine Stelle beim Gegner."
      : "Feuer geht nur auf den Gegner oder auf ein Gefecht um eigenes Gebiet.",
  );
}
/** Gibt den Feuerbefehl an alle Armeen, deren Artillerie hinreicht */
export function befiehlFeuer(l: Lage, ich: number, alle: Armee[], m: number, stunden: number): string {
  pruefeFeuerziel(l, ich, m);
  const { feuer } = l.r.c;
  const um = umkreis(l, m);
  const dran = alle.filter((a) => batterien(l, a, um).length);
  if (!dran.length) throw new Spielfehler("Keine Artillerie dieser Armeen reicht so weit.");
  const bereit = dran.filter((a) => batterien(l, a, um).some((b) => ueberReserve(l, a, b, feuer.reserve)));
  if (!bereit.length) throw new Spielfehler("Die Granaten in Reichweite liegen schon unter der Reserve.");
  const neu = bereit.some((a) => a.feuerziel !== m);
  for (const a of bereit) Object.assign(a, { feuerziel: m, feuerende: l.z.stunde + stunden });
  if (neu && l.darf(ich, m) === FEIND) warneVor(l, m);
  const ort = l.r.netz.ortsname(m);
  return `${bereit.length === 1 ? `${bereit[0]?.name} feuert` : `${bereit.length} Armeen feuern`} ${stunden} Stunden lang auf ${ort}.`;
}
const beende = (l: Lage, a: Armee, grund: string) => {
  const m = a.feuerziel;
  Object.assign(a, { feuerziel: -1, feuerende: -1 });
  l.melde(a.staat, "kampf", `${a.name}: Feuer auf ${l.r.netz.ortsname(m)} beendet, ${grund}.`, m);
};

interface Stelle {
  zelle: number;
  /** Beim Gegner oder auf ein Gefecht um eigenes Gebiet */
  drueben: boolean;
  um: Map<number, number>;
  schuetzen: [Brigade, number][];
  granaten: number;
}
/** Eine Stunde zusammengezogenes Feuer. Liefert die Armeen, deren Artillerie dafür gebunden ist. */
export function zieheZusammen(l: Lage): Set<number> {
  const { z } = l;
  const { c } = l.r;
  const gebunden = new Set<number>();
  const stellen = new Map<number, Stelle>();
  for (const a of z.armeen) {
    const m = feuertAuf(a);
    if (m < 0) continue;
    const befehl = a.feuerziel >= 0;
    const drueben = l.darf(a.staat, m) === FEIND;
    if (befehl) {
      const eigen = l.freund[a.staat * l.S + (z.besitz[m] as number)] === 1;
      if (z.stunde > a.feuerende) {
        beende(l, a, "die Zeit ist um");
        continue;
      }
      if (!drueben && !(eigen && gefechtUm(l, m))) {
        const genommen = eigen && z.bewegt.some((x) => x[0] === m && x[1] > z.stunde - 2);
        beende(l, a, genommen ? "die Stelle ist genommen" : eigen ? "das Gefecht ist vorbei" : "dort steht kein Gegner mehr");
        continue;
      }
    } else if (!drueben) continue;
    const schluessel = m * 2 + (drueben ? 1 : 0);
    const st = stellen.get(schluessel) ?? { zelle: m, drueben, um: umkreis(l, m), schuetzen: [], granaten: 0 };
    const da = batterien(l, a, st.um);
    // Reicht für den Plan niemand hin, feuert die Armee wie sonst vor ihrer Front
    if (!befehl && !da.length) continue;
    // Dem Plan gilt nur die eigene Vorgabe, einem Befehl auch die übliche Reserve
    const sonst = befehl ? c.feuer.reserve : 0;
    if (befehl && !da.some((b) => ueberReserve(l, a, b, sonst))) {
      beende(l, a, da.length ? "die Granatenreserve ist erreicht" : "keine Artillerie reicht mehr hin");
      continue;
    }
    gebunden.add(a.id);
    stellen.set(schluessel, st);
    for (const b of da) {
      if (b.kampf === z.stunde || !ueberReserve(l, a, b, sonst)) continue;
      const [, n] = schiesse(l, b, c.angriff.feuerGranaten * anteil(l, st.um.get(b.ort) as number), rueckhalt(l, a, b, sonst));
      if (!n) continue;
      st.schuetzen.push([b, n]);
      st.granaten += n;
    }
  }
  for (const st of stellen.values()) if (st.granaten) triff(l, st);
  return gebunden;
}

/** Brigaden, die das Feuer trifft: drüben alle in der Zelle, auf eigenem Gebiet die Angreifer in den Nachbarzellen */
function ziele(l: Lage, st: Stelle, staat: number): Brigade[] {
  const { z } = l;
  const da: Brigade[] = [];
  for (const [i, ring] of st.um) {
    if (st.drueben ? ring !== 0 : ring !== 1) continue;
    for (let j = l.kopf[i] as number; j >= 0; j = l.naechste[j] as number) {
      const x = z.brigaden[j] as Brigade;
      if (x.menschen <= 0 || !l.verfeindet(staat, x.staat)) continue;
      if (st.drueben || (x.kampf === z.stunde && x.weg[0] === st.zelle)) da.push(x);
    }
  }
  return da;
}
function triff(l: Lage, st: Stelle) {
  const { z } = l;
  const { c, k } = l.r;
  const { feuer, kampf, angriff } = c;
  // Je mehr Rohre auf dieselbe Stelle schießen, desto weniger bringt jeder weitere Schuss
  const nutzen = 1 / (1 + st.granaten / feuer.saettigung);
  const schutz = kampf.gelaende[k.gelaende[st.zelle] as number] as number;
  let wirksam = 0;
  st.schuetzen.forEach(([b, n], i) => {
    const da = ziele(l, st, b.staat);
    const ziel = da[(z.stunde + i) % Math.max(1, da.length)];
    if (!ziel) return;
    const x = n * nutzen;
    wirksam += x;
    const deckung = st.drueben ? 1 - kampf.deckungEingegraben * ziel.grab : feuer.angreiferOffen;
    const v = (x * feuer.verlustJeGranate * deckung) / schutz;
    trifft(l, b.armee, treffe(l, ziel, v, v * 0.03, v * 0.01)[0]);
    zermuerbe(l, ziel, x * feuer.wirkung);
  });
  if (st.drueben) z.bau[st.zelle] = Math.max(0, (z.bau[st.zelle] as number) - ganz(z, wirksam * angriff.feuerBau));
  const buch = wirksam ? z.gefechte.find((g) => g.zelle === st.zelle)?.buch : null;
  if (buch) buch.feuer = st.drueben ? [z.stunde, buch.feuer[1]] : [buch.feuer[0], z.stunde];
  gegenfeuer(l, st);
}
/** Gebündelte Batterien verraten sich: Die Artillerie der anderen Seite antwortet, solange sie selbst nicht im Gefecht steht */
function gegenfeuer(l: Lage, st: Stelle) {
  const { z } = l;
  const { feuer } = l.r.c;
  const dicht = st.granaten / (st.granaten + feuer.saettigung);
  let i = 0;
  for (const [ort, ring] of st.um) {
    if (ring > 1) continue;
    for (let j = l.kopf[ort] as number; j >= 0; j = l.naechste[j] as number) {
      const x = z.brigaden[j] as Brigade;
      const ziel = st.schuetzen[(z.stunde + i) % st.schuetzen.length]?.[0] as Brigade;
      if (!l.verfeindet(ziel.staat, x.staat) || x.lage !== NORMAL || x.kampf === z.stunde || !x.mat[GRA]) continue;
      const [, n] = schiesse(l, x, feuer.gegenGranaten * x.orga);
      if (!n) continue;
      i++;
      const rohre = n * feuer.gegenVerlust * dicht;
      trifft(l, x.armee, treffe(l, ziel, rohre * feuer.bedienung, 0, rohre)[0]);
    }
  }
}
