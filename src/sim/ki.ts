/**
 * Die KI führt jeden Staat ohne Mensch. Sie kennt nur, was auch ein Mensch sähe: eigene Truppen und die Sichtungen ihrer Aufklärung.
 * Den Alltag der Front erledigt derselbe General wie bei Menschen, hier fallen nur die großen Entscheidungen.
 */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { BEWEGLICH, NACH_LAGE } from "../shared/regeln.ts";
import type { Vertrag } from "../shared/vertrag.ts";
import { Spielfehler, streu, zufall } from "./basis.ts";
import { ANGEBOT, aufstellbar, stelleAuf, vonHand } from "./befehle.ts";
import { atommacht, gewarnt } from "./abschreckung.ts";
import { kriegGegen, neutralBis, paar, partner, pruefeKriegsgrund, ruheBis, schliesse, verbuendet, verkuende } from "./diplomatie.ts";
import { aussichtFuer, gemeldet } from "./einschaetzung.ts";
import { entwurf, friedenswert, nimmtAn, offen, pruefeVertrag, untergang, wert } from "./frieden.ts";
import { heimat } from "./front.ts";
import { angriffAb, fuehreGemeinsame, fuehreKessel, kraefte, mensch, stelleReserve, sucheZange, waehleSchwerpunkt } from "./kioperation.ts";
import { landungsplatz, waehleHafen } from "./landung.ts";
import { FEIND, type Lage, OFFEN, soll } from "./lage.ts";
import { bestand, sollVon } from "./nachschub.ts";
import { streiche } from "./operation.ts";
import { setzeLinien } from "./ruestung.ts";
import { andererArm } from "./zange.ts";
import {
  AB_NAH,
  type Armee,
  type Angebot,
  AUF_SEE,
  BORDRAKETE,
  type Brigade,
  DROHNE,
  DROHNENBAT,
  FRONTDROHNE,
  GES,
  GRA,
  HUB,
  JET,
  LANDER,
  LANDUNG,
  type Krieg,
  leer,
  MITTEL,
  NAH,
  nichts,
  SEEDROHNE,
  SEERAKETE,
  TRAEGER,
  type Vorrat,
  WEIT,
} from "./zustand.ts";

/** Einmal am Spieltag je Staat */
export function denke(l: Lage, s: number) {
  const st = l.staat(s);
  if (st.kapituliert) return;
  const mensch = vonHand(l, s);
  if (!mensch || st.stab) stab(l, s, mensch);
  if (mensch) return;
  aussenpolitik(l, s);
  const bedroher = l.z.ultimaten.filter((u) => u.an === s).map((u) => u.von);
  if (l.imKrieg[s]) fuehreKrieg(l, s);
  else if (bedroher.length) wehreAb(l, s, bedroher[0] as number);
  else heimwaerts(l, s);
}

/** Rüstung, Aushebung und neue Verbände. Bei Menschen nur, wenn sie das dem Stab überlassen. */
export function stab(l: Lage, s: number, mensch: boolean, bestelle = false) {
  const { c } = l.r;
  const st = l.staat(s);
  const krieg = l.imKrieg[s] === 1;
  const tag = Math.floor(l.z.stunde / 24);
  const br = (l.jeStaat[s] ?? []).filter((b) => !l.tot.has(b));
  if (!br.length && !krieg) return;
  let fehltMenschen = 0;
  if (krieg || (tag + s) % 30 === 0) {
    const fehlt = leer();
    const will = leer();
    let menschen = 0;
    for (const b of br) {
      const w = sollVon(l, b);
      menschen += w.menschen;
      fehltMenschen += Math.max(0, w.menschen - b.menschen);
      for (let i = 0; i < 5; i++) {
        fehlt[i] = (fehlt[i] as number) + Math.max(0, (w.mat[i] as number) - (b.mat[i] as number));
        will[i] = (will[i] as number) + (w.mat[i] as number);
      }
    }
    if (krieg) st.aushebung = fehltMenschen > st.reserve + menschen * 0.25 ? 3 : fehltMenschen > st.reserve ? 2 : 1;
    else st.aushebung = 0;
    if (bestelle || (tag + s) % 7 === 0) {
      // Bestellt wird, was in den nächsten Monaten fehlt: Lücken der Truppe, eine Reserve im Lager und der Verbrauch an Granaten
      const heer = leer();
      const schuss = krieg ? (will[GES] as number) * c.kampf.granatenStellung * 24 * 1.5 : 0;
      for (let i = 0; i < 5; i++) {
        const reserve = (will[i] as number) * c.ruestung.startLager;
        const lang = i === GRA ? schuss * 45 : 0;
        const luecke = (fehlt[i] as number) + Math.max(0, reserve + lang - (st.lager[i] as number));
        heer[i] = (luecke + (i === GRA ? schuss * 60 : reserve * 0.05)) * (c.ruestung.kosten[i] as number);
      }
      const luft = luftbedarf(l, s, br);
      const summe = heer.reduce((x, y) => x + y, 0);
      const summeLuft = luft.reduce((x, y) => x + y, 0);
      if (summe > 0) {
        const teil = Math.min(c.ki.luftanteil, summeLuft / (summe + summeLuft));
        const neu = luft.map((x, i) =>
          i < 5
            ? Math.round(((heer[i] as number) / summe) * (1 - teil) * 1000) / 10
            : teil
              ? Math.round((x / summeLuft) * teil * 1000) / 10
              : 0,
        ) as Vorrat;
        const alt = st.linien.reduce((x, y) => x + y, 0) || 1;
        if (neu.reduce((d, x, i) => d + Math.abs(x - ((st.linien[i] as number) / alt) * 100), 0) > 16) setzeLinien(l, s, neu);
      }
    }
  }
  if (!krieg || mensch) return;
  // Neue Verbände, wenn Reserve und Gerät über den Ersatz hinaus reichen. Ohne eigene Stadt gibt es keinen Ort dafür.
  let frei = heimat(l, s, 0) < 0 ? 0 : aufstellbar(l, s);
  let reserve = st.reserve - fehltMenschen;
  const lager = [...st.lager];
  for (const v of [...st.vorlagen].reverse()) {
    if (frei <= 0) break;
    const w = soll(c, v.bat);
    if (reserve < w.menschen * 1.5) continue;
    if (![1, 2, 3].every((i) => (lager[i] as number) >= (w.mat[i] as number) * 1.2)) continue;
    const armee = armeeFuerNeue(l, s);
    stelleAuf(l, s, v.id, armee?.id ?? 0, 1);
    reserve -= w.menschen;
    frei--;
  }
}
/** Kosten dessen, was Luftwaffe, Flugabwehr und Fernwaffen in den nächsten Monaten brauchen */
function luftbedarf(l: Lage, s: number, br: readonly Brigade[]): Vorrat {
  const { c } = l.r;
  const st = l.staat(s);
  const krieg = l.imKrieg[s] === 1;
  const da = bestand(l, s);
  const x = nichts();
  const kosten = (i: number, stueck: number) => {
    x[i] = Math.max(0, stueck) * (c.ruestung.kosten[i] as number);
  };
  // Verlorenes ersetzen, dazu ein wenig Erneuerung
  for (const i of [JET, HUB, NAH, MITTEL, WEIT]) {
    const soll = st.bilanz.anfang[i] as number;
    kosten(i, (soll - (da[i] as number)) * 0.5 + soll * 0.01);
  }
  [NAH, MITTEL, WEIT].forEach((einheit, i) => {
    const soll = (da[einheit] as number) * (c.luft.startAbfang[i] as number) * (krieg ? 1.5 : 1);
    kosten(AB_NAH + i, soll - (st.lager[AB_NAH + i] as number) + soll * 0.03);
  });
  // Fernwaffen: Vorrat halten, im Krieg laufend nachbauen
  for (let i = DROHNE; i < DROHNE + 3; i++) {
    const soll = st.bilanz.anfang[i] as number;
    kosten(i, soll - (st.lager[i] as number) + soll * (krieg ? (c.ki.fernNachbau[i - DROHNE] as number) : 0.02));
  }
  let bat = 0;
  for (const b of br) bat += l.bat(b)[DROHNENBAT];
  const tag = bat * c.kampf.drohnenRuhig * 24;
  kosten(FRONTDROHNE, tag * (krieg ? 90 : 20) - (st.lager[FRONTDROHNE] as number));
  // Flotte: Schiffe ersetzen sich nur über Jahre, Munition laufend
  const see = l.r.heere[l.r.k.staaten[s]?.id ?? ""]?.see;
  if (see) {
    for (let i = TRAEGER; i <= LANDER; i++) {
      const soll = st.bilanz.anfang[i] as number;
      kosten(i, (soll - (da[i] as number)) * 0.05 + soll * 0.002);
    }
    for (const i of [SEEDROHNE, SEERAKETE, BORDRAKETE]) {
      const soll = st.bilanz.anfang[i] as number;
      const fehlt = soll - (da[i] as number);
      kosten(i, fehlt * 0.5 + soll * (krieg ? (i === SEEDROHNE ? 1 : 0.1) : 0.01));
    }
  }
  return x;
}
/** Neue Verbände gehen zum Schwerpunkt, solange er keine volle Armee ist, sonst zur kleinsten */
function armeeFuerNeue(l: Lage, s: number): Armee | undefined {
  for (const g of l.z.gruppen) {
    const a = g.staat === s && g.schwer ? l.armeen.get(g.schwer) : undefined;
    if (a && (l.jeArmee.get(a.id)?.length ?? 0) < l.r.c.armee.brigadenJeArmee) return a;
  }
  let best: Armee | undefined;
  for (const a of l.z.armeen)
    if (a.staat === s && (!best || (l.jeArmee.get(a.id)?.length ?? 0) < (l.jeArmee.get(best.id)?.length ?? 0))) best = a;
  return best;
}

const eigeneArmeen = (l: Lage, s: number) => l.z.armeen.filter((a) => a.staat === s && (l.jeArmee.get(a.id)?.length ?? 0) > 0);

/** Kein Krieg: Truppen vom fremden oder ehemaligen Frontgebiet zurück in die Heimat */
function heimwaerts(l: Lage, s: number) {
  for (const a of eigeneArmeen(l, s)) {
    if (a.auftrag !== "reserve" && a.gegner < 0) {
      a.auftrag = "reserve";
      streiche(a);
    }
    if (a.auftrag === "reserve" && l.z.besitz[a.anker] !== s) {
      const h = heimat(l, s, l.r.k.staaten[s]?.haupt ?? a.anker);
      if (h >= 0) a.anker = h;
    }
  }
}
/** Ein Ultimatum läuft: Truppen an die Grenze */
function wehreAb(l: Lage, s: number, gegen: number) {
  const f = l.front(s, gegen);
  if (!f.length) return;
  besetze(l, s, f, gegen);
}

/** Verteilt Armeen auf eine Front. Wer schon richtig steht, bleibt. */
function besetze(l: Lage, s: number, front: readonly number[], gegner: number, anteil = l.r.c.ki.frontanteil): Armee[] {
  const { c, netz } = l.r;
  const alle = eigeneArmeen(l, s);
  const zahl = alle.reduce((a, x) => a + (l.jeArmee.get(x.id)?.length ?? 0), 0);
  const will = Math.min(zahl * anteil, front.length * c.ki.brigadenJeFrontzelle);
  const weit = c.armee.kmVonFrontAnker;
  const steht: Armee[] = [];
  let da = 0;
  for (const a of alle) {
    if (a.auftrag !== "front" || (a.gegner >= 0 && a.gegner !== gegner && !l.verfeindet(s, a.gegner))) continue;
    if (!front.some((i) => netz.km(i, a.anker) < weit * 1.5)) continue;
    a.gegner = gegner;
    steht.push(a);
    da += l.jeArmee.get(a.id)?.length ?? 0;
  }
  const feinde = new Map<number, number>();
  for (const [i, x] of Object.entries(l.staat(s).sichtungen)) feinde.set(Number(i), x[3]);
  const nb = l.r.k.nachbarn;
  const drohung = (i: number) => {
    let n = 0;
    for (let e = i * 6; e < i * 6 + 6; e++) if (nb[e] !== KEIN_NACHBAR) n += feinde.get(nb[e] as number) ?? 0;
    return 1 + n / 10000;
  };
  const reserve = alle
    .filter((a) => !steht.includes(a) && a.auftrag !== "eingreif")
    .sort((x, y) => netz.km(x.anker, front[0] as number) - netz.km(y.anker, front[0] as number) || x.id - y.id);
  while (da < will && reserve.length) {
    const a = reserve.shift() as Armee;
    let best = front[0] as number;
    let not = -1;
    for (const i of front) {
      let d = 800;
      for (const x of steht) d = Math.min(d, netz.km(i, x.anker));
      const w = (d + 20) * drohung(i);
      if (w > not) {
        not = w;
        best = i;
      }
    }
    Object.assign(a, { auftrag: "front", gegner, anker: best });
    streiche(a);
    steht.push(a);
    da += l.jeArmee.get(a.id)?.length ?? 0;
  }
  return steht;
}

function fuehreKrieg(l: Lage, s: number) {
  const { c } = l.r;
  const gebunden = fuehreGemeinsame(l, s);
  const alle = l.front(s, -1);
  const eigene = alle.filter((i) => l.z.besitz[i] === s);
  if (!alle.length) {
    heimwaerts(l, s);
    planeLandung(l, s);
    return;
  }
  let an = eigene.length ? besetze(l, s, eigene, -1) : besetze(l, s, alle, -1, c.ki.hilfsanteil);
  if (eigene.length) {
    const schwer = waehleSchwerpunkt(l, s, an);
    an = stelleReserve(l, s, eigene, an, schwer, gebunden);
    richteAus(l, eigene, an, gebunden);
    fuehreKessel(
      l,
      s,
      an.filter((a) => !gebunden.has(a.id)),
      schwer,
    );
    // Den Schwerpunkt füllt die Bündelung der Armeegruppe, ausgeglichen wird nur unter den anderen
    gleicheAus(
      l,
      s,
      eigene,
      an.filter((a) => a !== schwer && !gebunden.has(a.id)),
    );
  }
  // In einer gemeinsamen Operation gibt der Verbündete den Takt vor
  for (const a of an) if (!a.raeumt && !a.entsetzt && !gebunden.has(a.id)) entscheide(l, a);
}

/**
 * Der Feind liegt jenseits des Meeres. Gelandet wird nur mit klarem Vorteil zur See vor der Küste, mit genug Platz auf den
 * Landungsschiffen und dort, wo die Aufklärung wenig Truppen kennt.
 */
function planeLandung(l: Lage, s: number) {
  const { c, k, see, netz } = l.r;
  if (!c.ki.landet) return;
  const armeen = eigeneArmeen(l, s);
  const laeuft = armeen.find((a) => a.art === LANDUNG && a.ziel >= 0);
  if (laeuft) {
    if (!laeuft.los && laeuft.plan >= 0.9 && l.seevorteil(s, k.seezone[laeuft.ziel] as number) >= c.ki.landungVorteil) laeuft.los = true;
    return;
  }
  const platz = landungsplatz(l, s);
  if (platz < c.ki.landungBrigaden) return;
  const a = armeen
    .filter((x) => x.auftrag === "reserve")
    .sort((x, y) => (l.jeArmee.get(y.id)?.length ?? 0) - (l.jeArmee.get(x.id)?.length ?? 0) || x.id - y.id)[0];
  if (!a || (l.jeArmee.get(a.id)?.length ?? 0) < c.ki.landungBrigaden) return;
  const { sichtungen } = l.staat(s);
  let best = -1;
  let wert = 0;
  for (const i of see.kueste) {
    if (l.darf(s, i) !== FEIND || l.seevorteil(s, k.seezone[i] as number) < c.ki.landungVorteil) continue;
    const herr = k.staaten[l.z.besitz[i] as number]?.haupt ?? -1;
    const ziel = herr >= 0 ? netz.km(i, herr) : 1000;
    const wache = sichtungen[i]?.[3] ?? 0;
    const w = (((k.anlagen[i] as number) & 1 ? 2 : 1) * 1000) / (300 + ziel) / (1 + wache / 4000) / (1 + (k.bev[i] as number) / 1e6);
    if (w > wert) {
      wert = w;
      best = i;
    }
  }
  if (best < 0) return;
  const h = waehleHafen(l, s, best, a.anker);
  if (!h || h.route.sicher < 1 - c.see.transportRisiko) return;
  streiche(a);
  Object.assign(a, { art: LANDUNG, ziel: best, anker: h.hafen, plan: 0, haltung: 1, luft: true });
}

/** Rückt die Ankerpunkte so, dass jeder Teil der Front eine Armee in der Nähe hat. Wer angreift, bleibt bei seiner Stoßrichtung. */
function richteAus(l: Lage, front: number[], an: Armee[], gebunden: ReadonlySet<number>) {
  if (!an.length) return;
  const { netz } = l.r;
  const summe = an.map(() => [0, 0, 0] as [number, number, number]);
  const weit = an.map(() => [0, -1] as [number, number]);
  for (const i of front) {
    let best = 0;
    let min = Infinity;
    an.forEach((a, j) => {
      const km = netz.km(i, a.anker);
      if (km < min) {
        min = km;
        best = j;
      }
    });
    const s = summe[best] as [number, number, number];
    s[0] += netz.x[i] as number;
    s[1] += netz.y[i] as number;
    s[2] += netz.z[i] as number;
    const w = weit[best] as [number, number];
    if (min > w[0]) weit[best] = [min, i];
  }
  an.forEach((a, j) => {
    if (a.los || a.plan > 0.5 || a.entsetzt || gebunden.has(a.id)) return;
    const [x, y, z] = summe[j] as [number, number, number];
    if (!x && !y && !z) {
      // Doppelt besetzt: dorthin, wo die nächste Armee am weitesten weg ist
      const luecke = weit.reduce((p, q) => (q[0] > p[0] ? q : p));
      if (luecke[1] >= 0 && luecke[0] > l.r.c.armee.kmVonFrontAnker / 2) a.anker = luecke[1];
      return;
    }
    let best = a.anker;
    let max = -Infinity;
    for (const i of front) {
      const d = x * (netz.x[i] as number) + y * (netz.y[i] as number) + z * (netz.z[i] as number);
      if (d > max) {
        max = d;
        best = i;
      }
    }
    a.anker = best;
  });
}

/**
 * Jeder Armee stehen so viele Brigaden zu, wie es ihrem Teil der Front entspricht: je Zelle eine Grundlast,
 * dazu was die Aufklärung davor meldet. Wer zu viele hat, gibt täglich einige ab.
 */
function gleicheAus(l: Lage, s: number, front: number[], an: Armee[]) {
  const { c, netz, k } = l.r;
  if (an.length < 2) return;
  const { sichtungen } = l.staat(s);
  const gewicht = an.map(() => 0);
  let summe = 0;
  for (const i of front) {
    let nah = 0;
    let min = Infinity;
    an.forEach((a, j) => {
      const km = netz.km(i, a.anker);
      if (km < min) {
        min = km;
        nah = j;
      }
    });
    let sie = 0;
    for (let e = i * 6; e < i * 6 + 6; e++) {
      const x = sichtungen[k.nachbarn[e] as number];
      if (x && l.verfeindet(s, x[1])) sie += x[3];
    }
    const w = 1 + sie / c.ki.gegnerJeGrundlast;
    gewicht[nah] = (gewicht[nah] as number) + w;
    summe += w;
  }
  const zahl = an.map((a) => l.jeArmee.get(a.id)?.length ?? 0);
  const alle = zahl.reduce((x, y) => x + y, 0);
  const plus = an.map((_, j) => (zahl[j] as number) - (alle * (gewicht[j] as number)) / summe);
  let von = 0;
  let nach = 0;
  for (let j = 1; j < an.length; j++) {
    if ((plus[j] as number) > (plus[von] as number)) von = j;
    if ((plus[j] as number) < (plus[nach] as number)) nach = j;
  }
  const n = Math.min(c.ki.verschiebenAmTag, Math.floor(plus[von] as number), Math.floor(-(plus[nach] as number)));
  const gibt = an[von] as Armee;
  const nimmt = an[nach] as Armee;
  if (n < 1 || gibt.los) return;
  const br = l.jeArmee.get(gibt.id) ?? [];
  const weg = br
    .filter((b) => b.lage !== AUF_SEE && b.bereit <= l.z.stunde && b.orga > 0.5 && !l.tot.has(b))
    .sort((x, y) => netz.km(x.ort, nimmt.anker) - netz.km(y.ort, nimmt.anker) || x.id - y.id)
    .slice(0, n);
  for (const b of weg) Object.assign(b, { armee: nimmt.id, posten: -1 });
  l.jeArmee.set(
    gibt.id,
    br.filter((b) => !weg.includes(b)),
  );
  l.jeArmee.get(nimmt.id)?.push(...weg);
}

/** Angreifen, halten oder abbrechen? */
function entscheide(l: Lage, a: Armee) {
  // Wer eine letzte Warnung bekommen hat, rückt keinen Schritt weiter vor
  if (gewarnt(l, a.staat) >= 0) {
    if (a.los || a.ziel >= 0) streiche(a);
    return;
  }
  const { c, netz, k } = l.r;
  const br = (l.jeArmee.get(a.id) ?? []).filter((b) => b.lage !== AUF_SEE && b.menschen > 0 && b.bereit <= l.z.stunde && !l.tot.has(b));
  // Gelandete Truppen sind immer wenige
  if (br.length < (l.z.koepfe.some((x) => x[0] === a.staat) ? 2 : 3)) return;
  let orga = 0;
  let vorne = 0;
  for (const b of br) {
    orga += b.orga / br.length;
    if (netz.km(b.ort, a.anker) <= c.armee.kmVonFrontAnker * 1.2) vorne++;
  }
  if (a.los) {
    if (orga < c.ki.pausenOrga || vorne < br.length / 3) Object.assign(a, { los: false, plan: 0 });
    return;
  }
  if (vorne < br.length * 0.6) return;
  const { q, felder } = kraefte(l, a);
  const ab = angriffAb(l, a.staat);
  // Wer klar unterlegen ist, wehrt sich beweglich. Der Abstand zurück verhindert ständiges Umstellen.
  if (!mensch(l, a.staat)) {
    if (q < c.ki.beweglichUnter) a.abwehr = BEWEGLICH;
    else if (q > c.ki.beweglichUnter * 1.25) a.abwehr = NACH_LAGE;
  }
  if (q < ab || orga < 0.8) {
    if (q < ab * 0.8 && a.ziel >= 0) streiche(a);
    return;
  }
  if (a.ziel >= 0 && l.darf(a.staat, a.ziel) === FEIND) {
    // Eine Zange schließt sich nur, wenn beide Arme zugleich losschlagen
    const arm = andererArm(l, a);
    if (a.plan >= (felder ? 0.9 : 0.3) && (!arm || arm.los || arm.plan >= 0.9)) {
      a.los = true;
      if (arm) arm.los = true;
    }
    return;
  }
  // Ziel: die lohnendste Stadt in Reichweite, Hauptstädte zählen mehrfach. Unter den besten entscheidet, was auch zu nehmen ist.
  const orte: [number, number][] = [];
  for (const d of netz.depots) {
    if (l.darf(a.staat, d) !== FEIND) continue;
    const km = netz.km(d, a.anker);
    if (km > 900) continue;
    const herr = l.z.besitz[d] as number;
    orte.push([((k.bev[d] as number) * (k.staaten[herr]?.haupt === d ? 4 : 1) + 2e5) / (80 + km) ** 1.5, d]);
  }
  orte.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  let best = orte[0]?.[1] ?? -1;
  if (c.ki.zieleProbe > 1 && orte.length > 1) {
    const feind = gemeldet(l, a.staat);
    let wert = 0;
    for (const [w, d] of orte.slice(0, c.ki.zieleProbe)) {
      const x = aussichtFuer(l, a, d, feind);
      if (x && w * x.mitte > wert) {
        wert = w * x.mitte;
        best = d;
      }
    }
  }
  if (best < 0)
    best =
      l.z.kriege
        .flatMap((w) => [...w.a, ...w.b])
        .filter((x) => l.verfeindet(a.staat, x))
        .map((x) => k.staaten[x]?.haupt ?? -1)
        .find((h) => h >= 0 && l.darf(a.staat, h) === FEIND) ?? -1;
  if (best >= 0 && sucheZange(l, a, best)) return;
  a.ziel = best;
  a.plan = 0;
  a.haltung = 1;
  a.luft = true;
}

/** Steht der Staat in diesem Krieg schlechter da als am Anfang? Anteil der verbliebenen Einwohner. */
const rest = (l: Lage, s: number) => (l.zaehlung().bev[s] as number) / Math.max(1, l.r.startBev[s] as number);

/** Steht in diesem Krieg eine letzte Warnung im Raum? */
const atomgefahr = (l: Lage, w: Krieg) => gewarnt(l, w.angreifer) >= 0 || gewarnt(l, w.verteidiger) >= 0;
/** Ein Krieg muss erst eine Weile gedauert haben, bevor jemand an Frieden denkt. Wem der Untergang droht, der wartet nicht so lange. */
function langGenug(l: Lage, w: Krieg, s: number): boolean {
  const { c } = l.r;
  const droht = untergang(l, s, w.angreifer === s ? w.verteidiger : w.angreifer);
  const tage = c.ki.friedenAbTagen + droht * Math.min(0, c.ki.friedenFruehestens - c.ki.friedenAbTagen);
  const anfang = l.z.ende - (l.z.art === "dauerwelt" ? c.zeit.dauerweltTage : c.zeit.abendTage) * 24;
  return l.z.stunde - Math.max(w.seit, anfang) >= tage * 24;
}
function biete(l: Lage, von: number, an: number, vertrag: Vertrag) {
  l.z.angebote.push({ id: ++l.z.zaehler, art: "frieden", von, an, bis: l.z.stunde + l.r.c.diplomatie.angebotStunden, vertrag });
  l.melde(an, "diplomatie", `${l.name(von)} ${ANGEBOT.frieden}.`);
}
/** Nimmt an, wenn der Vertrag mehr wert ist als der weitere Krieg. Sonst folgt ein Gegenangebot, wenn es einen Mittelweg gibt. */
function antworteFrieden(l: Lage, s: number, g: Angebot): boolean {
  const v = g.vertrag;
  if (!v) return false;
  const w = kriegGegen(l, g.von, s);
  try {
    pruefeVertrag(l, g.von, s, v);
  } catch (e) {
    if (e instanceof Spielfehler) return false;
    throw e;
  }
  // Wer alles bekommt, was er will, muss nicht warten
  const reif = !w || langGenug(l, w, s) || wert(l, s, g.von, s, v) > 5;
  if (reif && nimmtAn(l, s, g.von, s, v)) {
    nimmtAngebotAn(l, g);
    return true;
  }
  if (w && !langGenug(l, w, s)) return false;
  const gegen = entwurf(l, s, g.von);
  if (!gegen || (!w && gegen.land === 2)) return false;
  l.z.angebote = l.z.angebote.filter((x) => x !== g);
  biete(l, s, g.von, gegen);
  return true;
}
function nimmtAngebotAn(l: Lage, g: Angebot) {
  try {
    schliesse(l, g);
  } catch (e) {
    // Inzwischen überholt: Das Angebot ist damit vom Tisch
    if (!(e instanceof Spielfehler)) throw e;
  }
}
function stimmeAb(l: Lage, s: number) {
  for (const x of l.z.antraege) {
    const b = l.z.buende.find((y) => y.id === x.bund);
    if (!b?.mitglieder.includes(s) || x.ja.includes(s) || x.nein.includes(s)) continue;
    const p = new Set(partner(l, s));
    const freund = partner(l, x.staat).some((y) => p.has(y) && !b.mitglieder.includes(y)) || x.ja.length > 0;
    // Wer Krieg führt, zöge alle hinein
    (!l.imKrieg[x.staat] && (freund || streu(s, x.staat, 11) < 0.5) ? x.ja : x.nein).push(s);
  }
}
/** Verwaltung besetzter Gebiete, dazu eine Armee der Reserve dorthin, wo der Widerstand am meisten schadet */
function verwalte(l: Lage, s: number) {
  const { z } = l;
  const da = l.besetzt().filter((x) => x.herr === s);
  if (!da.length) return;
  const st = l.staat(s);
  const wo = da
    .map((x) => [((z.widerstand[x.region] ?? 0) * x.bev) / 1e8, x] as const)
    .sort((x, y) => y[0] - x[0] || x[1].region - y[1].region);
  const bev = da.reduce((a, x) => a + x.bev, 0);
  const mittel = bev ? (100 * wo.reduce((a, x) => a + x[0], 0) * 1e6) / bev : 0;
  const neu = mittel > 50 ? 0 : mittel < 15 ? 1 : st.verwaltung;
  if (neu !== st.verwaltung) {
    st.verwaltung = neu;
    z.widerstand = { ...z.widerstand };
  }
  const orte = new Set(da.map((x) => x.region));
  const reserve = l.z.armeen.filter((a) => a.staat === s && a.auftrag === "reserve" && (l.jeArmee.get(a.id)?.length ?? 0) > 0);
  if (reserve.some((a) => orte.has(l.r.k.region[a.anker] as number) && z.besitz[a.anker] !== z.recht[a.anker])) return;
  const schlimm = wo[0];
  const a = reserve[0];
  if (!a || !schlimm || schlimm[0] < 0.2) return;
  const ziel = schlimm[1].zellen
    .filter((i) => z.besitz[i] === s)
    .sort((x, y) => (l.r.k.bev[y] as number) - (l.r.k.bev[x] as number) || x - y)[0];
  if (ziel !== undefined) a.anker = ziel;
}

function willFrieden(l: Lage, s: number, w: Krieg): boolean {
  const { c } = l.r;
  if (atomgefahr(l, w)) return true;
  if (!langGenug(l, w, s)) return false;
  const r = rest(l, s);
  // Wer verliert, will Frieden. Wer vorrückt oder klar stärker ist, nicht. Dazwischen entscheidet, ob sich die Front noch bewegt.
  if (r < 0.9) return true;
  if (friedenswert(l, s, w.angreifer === s ? w.verteidiger : w.angreifer) < 0) return false;
  if (r > 1.05) return w.bewegung < c.ki.bewegungFest / 3;
  return w.bewegung < c.ki.bewegungFest;
}

function aussenpolitik(l: Lage, s: number) {
  const { z } = l;
  const { c } = l.r;
  for (const g of z.angebote.filter((x) => x.an === s)) {
    let ja = false;
    if (g.art === "waffenruhe") {
      const w = kriegGegen(l, g.von, s);
      ja = w !== undefined && willFrieden(l, s, w);
    } else if (g.art === "frieden") {
      if (antworteFrieden(l, s, g)) continue;
    } else {
      const feindschaft = z.ultimaten.some((u) => (u.von === g.von && u.an === s) || (u.von === s && u.an === g.von));
      const p = new Set(partner(l, s));
      const gemeinsam = partner(l, g.von).some((x) => p.has(x));
      const gegenFreund = z.kriege.some((w) => [w.a, w.b].some((x, i) => x.includes(g.von) && (i ? w.a : w.b).some((y) => p.has(y))));
      const offen = streu(Math.min(s, g.von), Math.max(s, g.von), 7) < c.ki.paktBereitschaft;
      // Ein Bündnis mit einem Staat im Krieg zieht niemand gern an sich
      ja =
        !feindschaft &&
        !gegenFreund &&
        (g.art === "durchmarsch"
          ? gemeinsam || offen || verbuendet(l, s, g.von)
          : (gemeinsam || offen || (g.art === "bund" && verbuendet(l, s, g.von))) && !l.imKrieg[g.von] && neutralBis(l, s) <= z.stunde);
    }
    if (ja) nimmtAngebotAn(l, g);
    else {
      z.angebote = z.angebote.filter((x) => x !== g);
      l.melde(g.von, "diplomatie", `${l.name(s)} lehnt ab.`);
    }
  }
  for (const w of z.kriege) {
    const an = w.angreifer === s ? w.verteidiger : w.verteidiger === s ? w.angreifer : -1;
    if (an < 0 || z.angebote.some((x) => (x.art === "waffenruhe" || x.art === "frieden") && paar(x.von, x.an, s, an))) continue;
    if (atomgefahr(l, w)) {
      z.angebote.push({ id: ++z.zaehler, art: "waffenruhe", von: s, an, bis: z.stunde + c.diplomatie.angebotStunden });
      l.melde(an, "diplomatie", `${l.name(s)} ${ANGEBOT.waffenruhe}.`);
      continue;
    }
    if (c.ki.friedenswille > 0 && langGenug(l, w, s)) {
      const lust = friedenswert(l, s, an);
      if (lust > 0 && zufall(z) < c.ki.friedenswille * (1 + lust)) {
        const v = entwurf(l, s, an);
        if (v) {
          biete(l, s, an, v);
          continue;
        }
      }
    }
    if (zufall(z) < c.ki.friedenswille && willFrieden(l, s, w)) {
      z.angebote.push({ id: ++z.zaehler, art: "waffenruhe", von: s, an, bis: z.stunde + c.diplomatie.angebotStunden });
      l.melde(an, "diplomatie", `${l.name(s)} ${ANGEBOT.waffenruhe}.`);
    }
  }
  // Nach einer Waffenruhe bleibt der Frieden zu schließen
  for (const [x, y] of z.ruhe) {
    const an = x === s ? y : y === s ? x : -1;
    if (an < 0 || l.staat(an).kapituliert || !offen(l, s, an) || z.angebote.some((g) => g.art === "frieden" && paar(g.von, g.an, s, an)))
      continue;
    if (!l.besetzt().some((b) => b.zellen.some((i) => paar(z.besitz[i] as number, z.recht[i] as number, s, an)))) continue;
    if (zufall(z) >= c.ki.friedenswille * 3) continue;
    const v = entwurf(l, s, an);
    if (v && v.land < 2) biete(l, s, an, v);
  }
  stimmeAb(l, s);
  verwalte(l, s);
  if (c.ki.faengtKriegeAn && !l.imKrieg[s] && zufall(z) < c.ki.kriegslust) beginneStreit(l, s);
}
/** Nur wenn in der Konfiguration erlaubt: ein schwächerer Nachbar ohne starke Freunde */
function beginneStreit(l: Lage, s: number) {
  const kraft = (x: number) => (l.jeStaat[x] ?? []).reduce((a, b: Brigade) => a + b.menschen, 0) * (0.4 + l.guete(x) / 100);
  const wir = kraft(s);
  const { nachbarn: nb, n } = l.r.k;
  const nachbarn = new Set<number>();
  for (let i = 0; i < n; i++)
    if (l.z.besitz[i] === s)
      for (let e = i * 6; e < i * 6 + 6; e++) if (nb[e] !== KEIN_NACHBAR) nachbarn.add(l.z.besitz[nb[e] as number] as number);
  let best = -1;
  let wert = 1.5;
  for (const x of nachbarn) {
    // Eine Atommacht überfällt niemand leichtfertig
    if (
      x === s ||
      atommacht(l, x) ||
      l.freund[s * l.S + x] ||
      l.darf(s, l.r.k.staaten[x]?.haupt ?? 0) === OFFEN ||
      ruheBis(l, s, x) > l.z.stunde
    )
      continue;
    const sie = kraft(x) + partner(l, x).reduce((a, y) => a + kraft(y) * 0.6, 0);
    const q = wir / Math.max(1, sie);
    if (q > wert) {
      wert = q;
      best = x;
    }
  }
  if (best < 0) return;
  try {
    pruefeKriegsgrund(l, s, best);
  } catch {
    return;
  }
  l.z.ultimaten.push({ von: s, an: best, ab: l.z.stunde + l.r.c.diplomatie.vorlaufStunden });
  verkuende(l, `Ultimatum: ${l.name(s)} droht ${l.name(best)} mit Krieg.`, [s, best]);
}
