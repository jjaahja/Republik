/** Aktionen der Spielenden. Jede prüft alles, bevor sie etwas ändert. */
import { naechste } from "../shared/abschnitt.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { generalname } from "../shared/generaele.ts";
import { BEENDET, D_RESERVE, type Regel, W_ARMEE, W_KESSEL } from "../shared/regeln.ts";
import { beginneBericht, schliesseBericht } from "./bericht.ts";
import { tausche } from "./generaele.ts";
import { Spielfehler } from "./basis.ts";
import type { Vertrag } from "../shared/vertrag.ts";
import {
  beantrage,
  holeHeim,
  kriegGegen,
  paar,
  paktVon,
  pruefeKriegsgrund,
  pruefeNeutral,
  schliesse,
  trittBei,
  verkuende,
} from "./diplomatie.ts";
import { pruefeVertrag } from "./frieden.ts";
import { ohneVorgabe } from "../shared/vorgaben.ts";
import { befiehlFeuer, pruefeFeuerziel } from "./feuer.ts";
import { heimat, marschrecht, nimmZurueck, setzeWeg, verschiffe } from "./front.ts";
import { frontbefehl } from "./frontlinie.ts";
import { FEIND, type Lage, OFFEN, soll } from "./lage.ts";
import { kesselbefehl } from "./kessel.ts";
import { istStrand, landungsplatz, waehleHafen } from "./landung.ts";
import { atombefehl } from "./abschreckung.ts";
import { dienstbefehl } from "./dienste.ts";
import { satellitenbefehl } from "./satelliten.ts";
import { luftbefehl } from "./luftbefehle.ts";
import { seebefehl } from "./seebefehle.ts";
import { halteAn, stoppe, streiche } from "./operation.ts";
import { operationsbefehl, schlageLos } from "./unternehmen.ts";
import { planeZange } from "./zange.ts";
import { liefere, sanktioniere } from "./industrie.ts";
import { setzeLinien } from "./ruestung.ts";
import { neueArmee } from "./start.ts";
import {
  ABLOESUNG,
  AUF_SEE,
  type Armee,
  type Brigade,
  FESSELN,
  HALTEN,
  LANDUNG,
  NACH_ARMEE,
  NORMAL,
  type Spieler,
  type StaatLage,
  STUETZEN,
  type Vorrat,
} from "./zustand.ts";

/** Führt gerade ein Mensch diesen Staat? */
export function vonHand(l: Lage, staat: number): boolean {
  if (l.staat(staat).vertretung) return false;
  const id = l.r.k.staaten[staat]?.id;
  return Object.values(l.z.spieler).some((s) => s.staat === id);
}

export function uebernimm(l: Lage, s: Spieler, staat: string | null) {
  const { z, r } = l;
  if (staat !== null) {
    const n = r.nr.get(staat);
    if (n === undefined) throw new Spielfehler("Diesen Staat gibt es nicht.");
    const andere = Object.values(z.spieler).filter((x) => x.staat === staat && x !== s);
    if (andere.length >= r.c.staaten.spielerJeStaat)
      throw new Spielfehler(`${l.name(n)} ist schon vergeben, an ${andere.map((x) => x.name).join(" und ")}.`);
    if (l.staat(n).kapituliert) throw new Spielfehler(`${l.name(n)} hat kapituliert. Wähle einen anderen Staat.`);
    l.staat(n).vertretung = false;
    // Grenzen, die sich die KI gesetzt hat, gelten für niemanden, der hier neu ist
    if (!andere.length && s.staat !== staat) for (const a of z.armeen) if (a.staat === n) a.vorgabe = ohneVorgabe();
  }
  s.staat = staat;
}

export function fuehreAus(l: Lage, s: Spieler, a: Aktion): string | undefined {
  if (l.z.stunde >= l.z.ende) throw new Spielfehler("Diese Partie ist gewertet und beendet.");
  if (a.typ === "staat") {
    uebernimm(l, s, a.staat);
    return;
  }
  const ich = s.staat === null ? undefined : l.r.nr.get(s.staat);
  if (ich === undefined) throw new Spielfehler("Übernimm zuerst einen Staat.");
  const st = l.staat(ich);
  if (st.kapituliert) throw new Spielfehler("Euer Staat hat kapituliert.");
  if (a.typ === "vertretung") {
    st.vertretung = a.an;
    return a.an ? "Der Generalstab führt weiter, bis du übernimmst." : "Du führst wieder selbst.";
  }
  if (st.vertretung) throw new Spielfehler("Der Generalstab vertritt dich gerade. Beende zuerst die Vertretung.");
  if (a.typ.startsWith("luft") || a.typ.startsWith("abwehr") || a.typ.startsWith("schlag")) return luftbefehl(l, ich, st, a);
  if (a.typ.startsWith("see")) return seebefehl(l, ich, st, a);
  if (a.typ === "besatzung.verwaltung") {
    if (st.verwaltung === a.stufe) return;
    st.verwaltung = a.stufe;
    // Der Ertrag hängt daran: Neues Verzeichnis heißt neu zählen
    l.z.widerstand = { ...l.z.widerstand };
    return;
  }
  if (a.typ.startsWith("dienst")) return dienstbefehl(l, ich, st, a);
  if (a.typ.startsWith("satellit")) return satellitenbefehl(l, ich, st, a);
  if (a.typ.startsWith("leiter") || a.typ.startsWith("atom")) return atombefehl(l, ich, a);
  if (a.typ.startsWith("bund")) return allianz(l, ich, a);
  return a.typ.startsWith("krieg") || a.typ.startsWith("angebot") || a.typ.startsWith("pakt") || a.typ.startsWith("durchmarsch")
    ? aussen(l, ich, a)
    : heer(l, ich, st, a);
}

function armee(l: Lage, ich: number, id: number): Armee {
  const a = l.armeen.get(id);
  if (!a || a.staat !== ich) throw new Spielfehler("Diese Armee gibt es nicht mehr.");
  return a;
}
function eigene(l: Lage, ich: number, ids: number[]): Brigade[] {
  const m = new Map((l.jeStaat[ich] ?? []).map((b) => [b.id, b]));
  const br = [...new Set(ids)].map((id) => m.get(id)).filter((b) => b !== undefined);
  if (!br.length) throw new Spielfehler("Diese Brigaden gibt es nicht mehr.");
  return br;
}
/**
 * Gemeinsamer Angriff: Wer schon am Ziel steht, bleibt. Die anderen verteilen sich auf die eigenen Zellen ringsum, denn aus jeder
 * weiteren Richtung passen mehr Brigaden nach vorn. Alle warten, bis die letzte da ist, höchstens aber bis zur genannten Stunde.
 */
function greifeGemeinsamAn(l: Lage, ich: number, br: readonly Brigade[], ziel: number, um?: number): string {
  const { z } = l;
  const { c, k, netz } = l.r;
  const tore: number[] = [];
  for (let e = ziel * 6; e < ziel * 6 + 6; e++) {
    const m = k.nachbarn[e] as number;
    const recht = m === KEIN_NACHBAR ? 0 : l.darf(ich, m);
    if (recht && recht !== FEIND) tore.push(m);
  }
  if (!tore.length) throw new Spielfehler("Gemeinsam angreifen geht nur, wo das Ziel an unser Gebiet grenzt.");
  const breite = (b: Brigade) => {
    const v = l.staat(ich).vorlagen.find((x) => x.id === b.vorlage);
    return v ? soll(c, v.bat).breite : 8;
  };
  const voll = new Map(tore.map((m) => [m, 0]));
  const belege = (m: number, b: Brigade) => voll.set(m, (voll.get(m) as number) + breite(b) / c.kampf.frontbreite);
  for (const b of br) if (voll.has(b.ort)) belege(b.ort, b);
  const fern = br.filter((b) => !voll.has(b.ort));
  const gebiet = marschrecht(l, ich);
  const wege = new Map<string, [stunden: number, weg: number[]]>();
  const orte = [...new Set(fern.map((b) => b.ort))];
  if (orte.length)
    for (const m of tore) {
      netz.feld([m], gebiet, { ziele: orte });
      for (const o of orte) if (netz.dauer(o) >= 0) wege.set(`${o}:${m}`, [netz.dauer(o) / 10, netz.zurueck(o)]);
    }
  const naechstes = (b: Brigade) => Math.min(...tore.map((m) => wege.get(`${b.ort}:${m}`)?.[0] ?? Infinity));
  const plan: [Brigade, number[]][] = br.filter((b) => voll.has(b.ort)).map((b) => [b, [ziel]]);
  let laengste = 0;
  for (const b of fern.sort((x, y) => naechstes(x) - naechstes(y) || x.id - y.id)) {
    let best = -1;
    let min = Infinity;
    for (const m of tore) {
      const w = wege.get(`${b.ort}:${m}`);
      const kosten = w ? w[0] + c.bewegung.richtungVorteil * (voll.get(m) as number) : Infinity;
      if (kosten < min) [min, best] = [kosten, m];
    }
    if (best < 0) continue;
    const [stunden, weg] = wege.get(`${b.ort}:${best}`) as [number, number[]];
    belege(best, b);
    laengste = Math.max(laengste, stunden);
    plan.push([b, [...weg, ziel]]);
  }
  if (!plan.length) throw new Spielfehler("Von dort führt kein Landweg zur Ausgangsstellung.");
  const takt = ++z.zaehler;
  for (const [b, weg] of plan) {
    setzeWeg(b, weg);
    Object.assign(b, { hand: 1, posten: -1, befehl: 0, takt, warte: um ?? z.stunde + Math.ceil(laengste) + c.bewegung.wartenHoechstens });
  }
  const seiten = [...voll.values()].filter((x) => x > 0).length;
  const wann = laengste ? `, bereit in etwa ${Math.ceil(laengste)} Stunden` : "";
  return `${plan.length === 1 ? "Eine Brigade greift" : `${plan.length} Brigaden greifen gemeinsam`} aus ${seiten === 1 ? "einer Richtung" : `${seiten} Richtungen`} an${wann}.`;
}
function mehrere(l: Lage, ich: number, ids: number[]): Armee[] {
  return [...new Set(ids)].map((id) => armee(l, ich, id));
}
/** Darf diese Zelle auf der Zielliste einer Armee stehen? */
function pruefeZiel(l: Lage, ich: number, x: Armee, ziel: number) {
  zelle(l, ziel);
  if (x.auftrag !== "front") throw new Spielfehler(`Weise der Armee zuerst einen Frontabschnitt zu: ${x.name}.`);
  const wem = l.z.besitz[ziel] as number;
  if (l.darf(ich, ziel) === OFFEN) throw new Spielfehler("Das Ziel ist schon in eigener oder verbündeter Hand.");
  if (l.darf(ich, ziel) !== FEIND && x.gegner !== wem && !l.z.ultimaten.some((u) => u.von === ich && u.an === wem))
    throw new Spielfehler(`Mit ${l.name(wem)} seid ihr nicht im Krieg.`);
}
/** Eine Landung beginnt im Hafen: Die Küste muss feindlich und über See erreichbar sein. Liefert den Hafen. */
function pruefeLandung(l: Lage, ich: number, x: Armee, ziel: number): number {
  zelle(l, ziel);
  const wem = l.z.besitz[ziel] as number;
  if (l.darf(ich, ziel) === OFFEN) throw new Spielfehler("Diese Küste ist schon in eigener oder verbündeter Hand.");
  if (l.darf(ich, ziel) !== FEIND && !l.z.ultimaten.some((u) => u.von === ich && u.an === wem))
    throw new Spielfehler(`Mit ${l.name(wem)} seid ihr nicht im Krieg.`);
  if (!istStrand(l, ziel)) throw new Spielfehler("Landen könnt ihr nur an der Küste.");
  if (!landungsplatz(l, ich, true)) throw new Spielfehler("Eure Landungsschiffe reichen nicht für eine Brigade. Baut zuerst weitere.");
  const h = waehleHafen(l, ich, ziel, x.anker);
  if (!h) throw new Spielfehler("Von euren Häfen führt kein freier Seeweg dorthin.");
  return h.hafen;
}
/** Wer an die Front geht, landet nicht mehr */
function keineLandung(x: Armee) {
  if (x.art !== LANDUNG) return;
  streiche(x);
  x.art = 0;
}
/** Würde diese Armee über andere auf sich selbst warten? */
function wartetImKreis(l: Lage, wer: number, auf: number, neu: ReadonlySet<number>): boolean {
  const gesehen = new Set<number>();
  for (let i = auf; i && !gesehen.has(i); ) {
    if (i === wer) return true;
    gesehen.add(i);
    const s = neu.has(i) ? auf : l.armeen.get(i)?.start[0] === NACH_ARMEE ? (l.armeen.get(i)?.start[2] ?? 0) : 0;
    i = s;
  }
  return false;
}
function zelle(l: Lage, i: number): number {
  if (i >= l.r.k.n) throw new Spielfehler("Diesen Ort gibt es nicht.");
  return i;
}

function heer(l: Lage, ich: number, st: StaatLage, a: Aktion): string | undefined {
  const { z } = l;
  const { c, netz } = l.r;
  switch (a.typ) {
    case "armee.auftrag": {
      const x = armee(l, ich, a.armee);
      zelle(l, a.anker);
      if (a.gegner >= l.S || a.gegner === ich) throw new Spielfehler("Diesen Gegner gibt es nicht.");
      let anker = a.anker;
      if (a.auftrag === "reserve") {
        if (l.darf(ich, anker) !== OFFEN) throw new Spielfehler("Dort dürfen eure Truppen nicht stehen.");
      } else {
        const f = l.front(ich, a.gegner);
        if (!f.length)
          throw new Spielfehler(
            a.gegner < 0 ? "Ihr habt gerade keine Front." : `Ihr habt keine gemeinsame Grenze mit ${l.name(a.gegner)}.`,
          );
        anker = f.reduce((p, q) => (netz.km(q, a.anker) < netz.km(p, a.anker) ? q : p));
      }
      keineLandung(x);
      // Nur wer an eine andere Stelle geht, gibt seine Front auf
      if (a.anker !== x.anker || a.auftrag === "reserve" || a.gegner !== x.gegner) x.front = 0;
      Object.assign(x, { auftrag: a.auftrag, anker, gegner: a.auftrag === "reserve" ? -1 : a.gegner, abstand: a.abstand });
      if (a.auftrag !== "front") streiche(x);
      for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      return;
    }
    case "armee.ziel": {
      const x = armee(l, ich, a.armee);
      if (a.ziel >= 0) pruefeZiel(l, ich, x, a.ziel);
      streiche(x);
      x.ziel = a.ziel;
      return;
    }
    case "armee.flanke": {
      const x = armee(l, ich, a.armee);
      const v = armee(l, ich, a.folgt);
      if (v === x) throw new Spielfehler("Eine Armee kann nicht sich selbst decken.");
      if (v.auftrag !== "front") throw new Spielfehler(`${v.name} steht selbst nicht an der Front.`);
      keineLandung(x);
      streiche(x);
      Object.assign(x, { auftrag: "flanke", folgt: v.id, anker: v.anker, gegner: v.gegner, front: 0 });
      for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      return `${x.name} deckt jetzt die Flanken von ${v.name}.`;
    }
    case "armee.staffel": {
      const x = armee(l, ich, a.armee);
      const v = armee(l, ich, a.folgt);
      if (v === x) throw new Spielfehler("Eine Armee kann nicht sich selbst folgen.");
      if (v.auftrag !== "front") throw new Spielfehler(`${v.name} steht selbst nicht an der Front.`);
      keineLandung(x);
      halteAn(l, x);
      streiche(x);
      Object.assign(x, { auftrag: "staffel", folgt: v.id, anker: v.anker, gegner: v.gegner, front: 0 });
      for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      return `${x.name} folgt ${v.name} als zweite Staffel.`;
    }
    case "armee.eingreif": {
      const x = armee(l, ich, a.armee);
      const f = l.front(ich, -1);
      zelle(l, a.anker);
      if (!f.length) throw new Spielfehler("Ihr habt gerade keine Front.");
      keineLandung(x);
      halteAn(l, x);
      streiche(x);
      Object.assign(x, {
        auftrag: "eingreif",
        folgt: 0,
        anker: naechste(f, a.anker, (p, q) => netz.km(p, q)),
        gegner: -1,
        front: 0,
      });
      for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      return `${x.name} steht als Eingreifreserve bereit.`;
    }
    case "operation.neu":
    case "operation.zuteilen":
    case "operation.beginn":
    case "operation.setzen":
    case "operation.start":
    case "operation.halt":
    case "operation.phase":
    case "operation.einladen":
    case "operation.antwort":
    case "operation.einsatz":
    case "operation.einsatzweg":
    case "operation.ende":
      return operationsbefehl(l, ich, a);
    case "plan.zange": {
      const [x, y] = [armee(l, ich, a.armeen[0]), armee(l, ich, a.armeen[1])];
      return planeZange(l, x, y, zelle(l, a.treff));
    }
    case "kessel.ausbruch":
    case "kessel.entsatz":
    case "kessel.raeumen":
      return kesselbefehl(l, ich, a, (ids) => mehrere(l, ich, ids));
    case "front.setzen":
    case "front.grenze":
    case "plan.linie":
    case "plan.rueckfall":
    case "armee.zurueckgehen":
      return frontbefehl(l, ich, a, mehrere(l, ich, a.armeen));
    case "plan.setzen": {
      const alle = mehrere(l, ich, a.armeen);
      if (a.ziele && a.ziele.length > c.grenzen.etappenJeArmee)
        throw new Spielfehler(`Mehr als ${c.grenzen.etappenJeArmee} Etappen sind nicht möglich.`);
      if (a.feuerort !== undefined && a.feuerort >= 0) pruefeFeuerziel(l, ich, a.feuerort, true);
      const haefen = new Map<Armee, number>();
      for (const x of alle) {
        const landet = (a.art ?? x.art) === LANDUNG;
        const ziele = a.ziele ?? (landet && x.art !== LANDUNG && x.ziel >= 0 ? [x.ziel, ...x.etappen] : []);
        ziele.forEach((i, j) => {
          if (landet && j === 0) haefen.set(x, pruefeLandung(l, ich, x, i));
          else if (!landet && i !== x.ziel && !x.etappen.includes(i)) pruefeZiel(l, ich, x, i);
          else if (landet && l.darf(ich, zelle(l, i)) !== FEIND)
            throw new Spielfehler("Auch die weiteren Ziele müssen in feindlicher Hand sein.");
        });
        if (!landet && x.art === LANDUNG && a.art !== undefined && ziele.length)
          throw new Spielfehler("Weise der Armee zuerst einen Frontabschnitt zu.");
      }
      if (a.start?.[0] === NACH_ARMEE) {
        const auf = armee(l, ich, a.start[2]);
        const neu = new Set(alle.map((x) => x.id));
        if (a.start[1] < 1) throw new Spielfehler("Gib an, nach welcher Etappe es losgehen soll.");
        for (const x of alle)
          if (x === auf || wartetImKreis(l, x.id, auf.id, neu)) throw new Spielfehler("Diese Armeen würden ewig aufeinander warten.");
      }
      for (const x of alle) {
        if (a.ziele) {
          const [erstes, ...rest] = a.ziele;
          const linien = Object.fromEntries(a.ziele.flatMap((i) => (x.linien[i] ? [[i, x.linien[i]]] : [])));
          if (erstes === undefined) streiche(x);
          else {
            // Ein neues erstes Ziel heißt neu planen, spätere Etappen lassen sich im Lauf ändern
            if (erstes !== x.ziel) {
              halteAn(l, x);
              streiche(x);
            }
            x.ziel = erstes;
            x.etappen = rest;
            x.linien = linien;
          }
        }
        if (a.art !== undefined && a.art !== x.art) {
          if ((a.art === FESSELN || x.art === FESSELN) && (x.los || x.ab >= 0)) {
            halteAn(l, x);
            Object.assign(x, { ab: -1, feuerBis: -1, pause: false });
          }
          // Von einer Landung führt der Weg zurück nur über einen neuen Auftrag
          if (x.art === LANDUNG) {
            halteAn(l, x);
            streiche(x);
          }
          x.art = a.art;
        }
        const hafen = haefen.get(x);
        if (hafen !== undefined && x.ziel >= 0) {
          Object.assign(x, { auftrag: "reserve", gegner: -1, front: 0, anker: hafen });
          for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand) b.posten = -1;
        }
        if (a.haltung !== undefined) x.haltung = a.haltung;
        if (a.start) x.start = [...a.start];
        if (a.feuer !== undefined) x.feuer = a.feuer;
        if (a.feuerort !== undefined) x.feuerort = a.feuerort;
        if (a.sammeln !== undefined) x.sammeln = a.sammeln;
        if (a.luft !== undefined) x.luft = a.luft;
        if (a.erstSee !== undefined) x.erstSee = a.erstSee;
        if (a.schlag !== undefined) x.schlag = a.schlag;
        if (a.abbruch !== undefined) x.abbruch = a.abbruch;
        if (a.danach !== undefined) x.danach = a.danach;
        if (a.abschnitt !== undefined && (a.abschnitt !== x.abschnitt || x.front)) {
          Object.assign(x, { abschnitt: a.abschnitt, front: 0 });
          for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand) b.posten = -1;
        }
      }
      return;
    }
    case "angriff.start": {
      const dran = schlageLos(l, mehrere(l, ich, a.armeen), z.stunde + a.in);
      if (!dran.length) throw new Spielfehler("Keine dieser Armeen hat ein Angriffsziel.");
      const text = a.in ? `Beginn in ${a.in} Stunden.` : "Die Operation läuft.";
      if (!dran.some((x) => x.art === LANDUNG)) return text;
      const platz = landungsplatz(l, ich);
      return `${text} ${platz ? `Je Welle setzen bis zu ${platz} Brigaden über.` : "Die Landung wartet, bis genug Landungsschiffe einsatzbereit sind."}`;
    }
    case "armee.feuer": {
      const alle = mehrere(l, ich, a.armeen);
      if (a.ziel < 0) {
        for (const x of alle) Object.assign(x, { feuerziel: -1, feuerende: -1 });
        return;
      }
      if (a.stunden > c.feuer.hoechstensStunden)
        throw new Spielfehler(`Länger als ${c.feuer.hoechstensStunden} Stunden gilt kein Feuerbefehl.`);
      return befiehlFeuer(l, ich, alle, a.ziel, a.stunden);
    }
    case "armee.vorgabe":
      for (const x of mehrere(l, ich, a.armeen)) x.vorgabe = { ...a.vorgabe };
      return;
    case "gruppe.vorgabe":
      gruppe(l, ich, a.gruppe).vorgabe = { ...a.vorgabe };
      return;
    case "angriff.stopp":
      for (const x of mehrere(l, ich, a.armeen)) stoppe(l, x);
      return;
    case "armee.verteidigung":
      for (const x of mehrere(l, ich, a.armeen)) x.abwehr = a.art;
      return;
    case "armee.weise": {
      const { zelle } = a;
      const alle = mehrere(l, ich, a.armeen);
      if (zelle === undefined) {
        for (const x of alle) Object.assign(x, { weise: a.weise, weiseBei: {} });
        return;
      }
      if (!z.gefechte.some((g) => g.zelle === zelle)) throw new Spielfehler("Dort wird gerade nicht gekämpft.");
      for (const x of alle) x.weiseBei[zelle] = a.weise;
      return;
    }
    case "armee.regeln": {
      const x = armee(l, ich, a.armee);
      if (a.regeln.length > c.grenzen.regelnJeArmee)
        throw new Spielfehler(`Mehr als ${c.grenzen.regelnJeArmee} Wenn-dann-Befehle sind nicht möglich.`);
      const andere = (id: number) => {
        if (armee(l, ich, id) === x) throw new Spielfehler("Wähle dafür eine andere Armee.");
      };
      for (const { wenn, dann } of a.regeln) {
        if (wenn[0] === W_ARMEE) andere(wenn[2]);
        else if (wenn[0] !== W_KESSEL && wenn[1] < 1) throw new Spielfehler("Gib an, ab wann der Befehl gelten soll.");
        if (dann[0] === D_RESERVE) andere(dann[1]);
      }
      const gleich = (p: Regel, q: Pick<Regel, "wenn" | "dann">) => p.wenn.join() === q.wenn.join() && p.dann.join() === q.dann.join();
      x.regeln = a.regeln.map(({ wenn, dann, scharf }) => ({
        wenn,
        dann,
        seit: scharf ? -1 : (x.regeln.find((r) => gleich(r, { wenn, dann }))?.seit ?? -1),
      }));
      return;
    }
    case "general.tauschen": {
      const [x, y] = [armee(l, ich, a.armeen[0]), armee(l, ich, a.armeen[1])];
      if (x === y) throw new Spielfehler("Wähle dafür eine andere Armee.");
      tausche(l, x, y);
      return `${generalname(x.general.nr)} führt jetzt ${x.name}, ${generalname(y.general.nr)} führt ${y.name}.`;
    }
    case "gruppe.neu": {
      if (z.gruppen.filter((x) => x.staat === ich).length >= c.grenzen.gruppenJeStaat)
        throw new Spielfehler(`Mehr als ${c.grenzen.gruppenJeStaat} Armeegruppen sind nicht möglich.`);
      const alle = mehrere(l, ich, a.armeen);
      const id = ++z.zaehler;
      z.gruppen.push({ id, staat: ich, name: a.name, schwer: 0, stufe: 1, vorgabe: ohneVorgabe() });
      for (const x of alle) x.gruppe = id;
      loeseLeereGruppen(l);
      return;
    }
    case "gruppe.zuteilen": {
      const alle = mehrere(l, ich, a.armeen);
      if (a.gruppe) gruppe(l, ich, a.gruppe);
      for (const x of alle) x.gruppe = a.gruppe;
      loeseLeereGruppen(l);
      return;
    }
    case "gruppe.name":
      gruppe(l, ich, a.gruppe).name = a.name;
      return;
    case "gruppe.aufloesen": {
      const g = gruppe(l, ich, a.gruppe);
      for (const x of z.armeen) if (x.gruppe === g.id) x.gruppe = 0;
      loeseLeereGruppen(l);
      return;
    }
    case "gruppe.schwerpunkt": {
      const g = gruppe(l, ich, a.gruppe);
      if (a.armee) {
        const x = armee(l, ich, a.armee);
        if (x.gruppe !== g.id) throw new Spielfehler(`${x.name} gehört nicht zu dieser Armeegruppe.`);
        if (x.auftrag !== "front") throw new Spielfehler(`Weise der Armee zuerst einen Frontabschnitt zu: ${x.name}.`);
      }
      Object.assign(g, { schwer: a.armee, stufe: a.stufe });
      return a.armee ? "Der Schwerpunkt steht. Die Verlegung dauert einige Tage." : "Die Gruppe hat keinen Schwerpunkt mehr.";
    }
    case "armee.los": {
      const x = armee(l, ich, a.armee);
      if (a.los) {
        if (x.ziel < 0) throw new Spielfehler("Setze zuerst ein Angriffsziel.");
        if (l.darf(ich, x.ziel) !== FEIND) throw new Spielfehler("Angreifen könnt ihr erst, wenn Krieg herrscht.");
      } else stoppe(l, x);
      if (a.los) {
        Object.assign(x, { los: true, ab: -1, feuerBis: -1, pause: false, fertig: -1 });
        beginneBericht(l, x);
      }
      return;
    }
    case "armee.haltung":
      armee(l, ich, a.armee).haltung = a.haltung;
      return;
    case "armee.name":
      armee(l, ich, a.armee).name = a.name;
      return;
    case "armee.neu": {
      if (z.armeen.filter((x) => x.staat === ich).length >= c.grenzen.armeenJeStaat)
        throw new Spielfehler(`Mehr als ${c.grenzen.armeenJeStaat} Armeen sind nicht möglich.`);
      const br = eigene(l, ich, a.brigaden);
      const x = neueArmee(z, ich, a.name, "reserve", (br[0] as Brigade).ort);
      for (const b of br) Object.assign(b, { armee: x.id, posten: -1, hand: 0, befehl: b.lage === AUF_SEE ? b.befehl : 0 });
      return;
    }
    case "armee.aufloesen": {
      const x = armee(l, ich, a.armee);
      schliesseBericht(l, x, BEENDET);
      for (const b of l.jeArmee.get(x.id) ?? [])
        Object.assign(b, { armee: 0, posten: -1, ...(b.lage === AUF_SEE ? {} : { weg: [], fort: 0 }) });
      z.armeen = z.armeen.filter((y) => y !== x);
      loeseLeereGruppen(l);
      return;
    }
    case "brigade.zuteilen": {
      const br = eigene(l, ich, a.brigaden);
      if (a.armee) armee(l, ich, a.armee);
      for (const b of br) Object.assign(b, { armee: a.armee, posten: -1, hand: 0, befehl: b.lage === AUF_SEE ? b.befehl : 0 });
      return;
    }
    case "brigade.marsch": {
      const br = eigene(l, ich, a.brigaden).filter((b) => b.lage === NORMAL && b.bereit <= z.stunde);
      if (!br.length) throw new Spielfehler("Diese Brigaden können gerade nicht marschieren.");
      zelle(l, a.ziel);
      const recht = l.darf(ich, a.ziel);
      if (!recht) throw new Spielfehler(`Das ist Gebiet von ${l.name(z.besitz[a.ziel] as number)}. Dort habt ihr kein Durchmarschrecht.`);
      if (a.um !== undefined && a.um <= z.stunde) throw new Spielfehler("Diese Stunde ist schon vorbei.");
      if (a.um !== undefined && a.um > z.stunde + c.bewegung.vormerkenHoechstens)
        throw new Spielfehler("So weit voraus lässt sich kein Angriff festlegen.");
      if (recht !== FEIND && (a.zusammen || a.um !== undefined))
        throw new Spielfehler("Gemeinsam oder zu einer festen Stunde geht nur gegen eine feindliche Zelle.");
      if (a.abloesen) {
        if (recht === FEIND) throw new Spielfehler("Ablösen geht nur in einer eigenen Stellung.");
        if (!(l.jeStaat[ich] ?? []).some((b) => b.ort === a.ziel && b.lage === NORMAL && !br.includes(b)))
          throw new Spielfehler("Dort steht keine Brigade, die abgelöst werden könnte.");
      }
      const gebiet = recht === FEIND ? l.gebiet(ich, "angriff") : marschrecht(l, ich);
      if (a.zusammen) return greifeGemeinsamAn(l, ich, br, a.ziel, a.um);
      // Angehängte Märsche beginnen dort, wo der bisherige Weg endet
      const ab = (b: Brigade) => (a.dann ? (b.weg.at(-1) ?? b.ort) : b.ort);
      netz.feld([a.ziel], gebiet, { ziele: br.map(ab) });
      const zuLand: [Brigade, number[]][] = [];
      const zurSee: Brigade[] = [];
      for (const b of br) {
        if (netz.dauer(ab(b)) >= 0) zuLand.push([b, a.dann ? [...b.weg, ...netz.zurueck(ab(b))] : netz.zurueck(b.ort)]);
        else if (a.dann && b.weg.length) throw new Spielfehler("Vom Ende des bisherigen Wegs führt kein Landweg dorthin.");
        else zurSee.push(b);
      }
      if (zurSee.length) {
        if (recht === FEIND && !zuLand.length) throw new Spielfehler("Dorthin führt kein Landweg.");
        if (recht !== FEIND) verschiffe(l, ich, zurSee, [a.ziel], true);
        if (!zuLand.length && zurSee.every((b) => b.lage !== AUF_SEE && !b.weg.length))
          throw new Spielfehler("Dorthin gibt es keinen freien Weg, oder alle Transportschiffe sind unterwegs.");
        for (const b of zurSee) if (b.lage === AUF_SEE || b.weg.length) b.hand = 1;
      }
      for (const [b, weg] of zuLand) {
        const vorher = a.dann ? { takt: b.takt, warte: b.warte } : { takt: 0, warte: 0 };
        setzeWeg(b, weg);
        Object.assign(b, vorher);
        b.hand = 1;
        b.posten = -1;
        b.befehl = a.abloesen ? ABLOESUNG : 0;
        if (a.um !== undefined) b.warte = a.um;
      }
      return;
    }
    case "brigade.stuetzen": {
      zelle(l, a.ziel);
      if (l.darf(ich, a.ziel) !== FEIND) throw new Spielfehler("Unterstützen geht nur gegen eine feindliche Zelle.");
      const nah = eigene(l, ich, a.brigaden).filter((b) => b.lage === NORMAL && b.bereit <= z.stunde && netz.kante(b.ort, a.ziel) >= 0);
      if (!nah.length) throw new Spielfehler("Unterstützen geht nur aus einer Nachbarzelle des Ziels.");
      for (const b of nah) {
        setzeWeg(b, [a.ziel]);
        Object.assign(b, { hand: 1, posten: -1, befehl: STUETZEN });
      }
      return `${nah.length === 1 ? "Eine Brigade unterstützt" : `${nah.length} Brigaden unterstützen`} den Angriff.`;
    }
    case "brigade.befehl": {
      const br = eigene(l, ich, a.brigaden).filter((b) => b.lage !== AUF_SEE && b.bereit <= z.stunde);
      if (!br.length) throw new Spielfehler("Diese Brigaden können gerade keinen Befehl ausführen.");
      if (a.befehl !== "zurueck") {
        for (const b of br) {
          setzeWeg(b, []);
          Object.assign(b, { fort: 0, hand: 1, posten: -1, befehl: a.befehl === "halten" ? HALTEN : 0 });
        }
        return;
      }
      if (!nimmZurueck(l, ich, br)) throw new Spielfehler("Der Rückweg ist abgeschnitten.");
      return;
    }
    case "brigade.freigeben":
      for (const b of eigene(l, ich, a.brigaden)) Object.assign(b, { hand: 0, befehl: b.lage === AUF_SEE ? b.befehl : 0 });
      return;
    case "brigade.aufstellen": {
      const v = st.vorlagen.find((x) => x.id === a.vorlage);
      if (!v) throw new Spielfehler("Diese Vorlage gibt es nicht mehr.");
      if (a.armee) armee(l, ich, a.armee);
      const da = l.jeStaat[ich] ?? [];
      if (da.length + a.zahl > c.grenzen.brigadenJeStaat)
        throw new Spielfehler(`Mehr als ${c.grenzen.brigadenJeStaat} Brigaden kann ein Staat nicht führen.`);
      const frei = aufstellbar(l, ich);
      if (a.zahl > frei)
        throw new Spielfehler(
          frei
            ? `Gerade ${frei === 1 ? "kann nur eine Brigade" : `können nur ${frei} Brigaden`} aufgestellt werden.`
            : "Eure Ausbildungslager sind voll.",
        );
      stelleAuf(l, ich, a.vorlage, a.armee, a.zahl);
      return a.zahl === 1 ? "Eine Brigade wird aufgestellt." : `${a.zahl} Brigaden werden aufgestellt.`;
    }
    case "brigade.umruesten": {
      const br = eigene(l, ich, a.brigaden);
      if (!st.vorlagen.some((x) => x.id === a.vorlage)) throw new Spielfehler("Diese Vorlage gibt es nicht mehr.");
      for (const b of br) b.vorlage = a.vorlage;
      return;
    }
    case "brigade.aufloesen": {
      const br = eigene(l, ich, a.brigaden);
      if (br.some((b) => b.kampf >= 0 && z.stunde - b.kampf < 24)) throw new Spielfehler("Truppen im Gefecht lassen sich nicht auflösen.");
      if (br.some((b) => b.lage === AUF_SEE)) throw new Spielfehler("Truppen auf See lassen sich nicht auflösen.");
      for (const b of br) {
        st.reserve += b.menschen;
        b.menschen = 0;
        for (let i = 0; i < 5; i++) {
          st.lager[i] = (st.lager[i] as number) + (b.mat[i] as number);
          b.mat[i] = 0;
        }
        l.tot.add(b);
      }
      l.raeumeAuf();
      return;
    }
    case "vorlage.speichern": {
      const n = a.bat.reduce((x, y) => x + y, 0);
      if (n < 1 || n > c.bataillone.hoechstens) throw new Spielfehler(`Eine Brigade hat 1 bis ${c.bataillone.hoechstens} Bataillone.`);
      if (a.bat[0] + a.bat[1] + a.bat[2] < 1) throw new Spielfehler("Eine Brigade braucht mindestens ein Kampfbataillon.");
      if (st.vorlagen.some((x) => x.id !== a.id && x.name === a.name))
        throw new Spielfehler("Diesen Namen trägt schon eine andere Vorlage.");
      if (a.id) {
        const v = st.vorlagen.find((x) => x.id === a.id);
        if (!v) throw new Spielfehler("Diese Vorlage gibt es nicht mehr.");
        v.name = a.name;
        v.bat = [...a.bat];
        return;
      }
      if (st.vorlagen.length >= c.grenzen.vorlagenJeStaat)
        throw new Spielfehler(`Mehr als ${c.grenzen.vorlagenJeStaat} Vorlagen sind nicht möglich.`);
      st.vorlagen.push({ id: Math.max(0, ...st.vorlagen.map((x) => x.id)) + 1, name: a.name, bat: [...a.bat] });
      return;
    }
    case "vorlage.loeschen": {
      if (!st.vorlagen.some((x) => x.id === a.id)) throw new Spielfehler("Diese Vorlage gibt es nicht mehr.");
      if ((l.jeStaat[ich] ?? []).some((b) => b.vorlage === a.id)) throw new Spielfehler("Diese Vorlage wird noch benutzt.");
      if (st.vorlagen.length < 2) throw new Spielfehler("Eine Vorlage muss bleiben.");
      st.vorlagen = st.vorlagen.filter((x) => x.id !== a.id);
      return;
    }
    case "ruestung.stab":
      st.stab = a.an;
      return;
    case "ruestung.linien":
      if (!a.linien.some((x) => x >= 0.1)) throw new Spielfehler("Mindestens eine Linie muss laufen.");
      setzeLinien(l, ich, a.linien.map((x) => Math.round(x * 10) / 10) as Vorrat);
      st.stab = false;
      return;
    case "ruestung.aushebung":
      st.aushebung = a.stufe;
      st.stab = false;
      return;
    case "industrie.mobil":
      st.mobil = a.stufe;
      st.stab = false;
      return;
    case "industrie.forschung":
      st.forschung.feld = a.feld;
      st.forschung.anteil = a.anteil;
      st.stab = false;
      return;
    case "handel.sanktion":
      if (a.gegen >= l.S || a.gegen === ich) throw new Spielfehler("Diesen Staat gibt es nicht.");
      sanktioniere(l, ich, a.gegen, a.stufe);
      return;
    case "handel.liefern":
      liefere(l, ich, a.an, a.gut, a.zahl);
      return;
  }
}

function gruppe(l: Lage, ich: number, id: number) {
  const g = l.z.gruppen.find((x) => x.id === id && x.staat === ich);
  if (!g) throw new Spielfehler("Diese Armeegruppe gibt es nicht mehr.");
  return g;
}
/** Eine Gruppe ohne Armeen hat keinen Sinn mehr */
function loeseLeereGruppen(l: Lage) {
  const { z } = l;
  const da = new Set(z.armeen.map((x) => x.gruppe));
  z.gruppen = z.gruppen.filter((g) => da.has(g.id));
}

/** So viele Brigaden können jetzt zusätzlich in den Aufbau */
export function aufstellbar(l: Lage, staat: number): number {
  const da = l.jeStaat[staat] ?? [];
  const imAufbau = da.filter((b) => b.bereit > l.z.stunde).length;
  return Math.max(
    0,
    Math.min(Math.ceil((da.length - imAufbau) * l.r.c.menschen.inAufstellung) + 1 - imAufbau, l.r.c.grenzen.brigadenJeStaat - da.length),
  );
}
/** Neue Verbände entstehen in den eigenen Städten, die größten zuerst */
export function stelleAuf(l: Lage, staat: number, vorlage: number, armee: number, zahl: number) {
  const { netz, k, c } = l.r;
  const haupt = k.staaten[staat]?.haupt ?? -1;
  const orte = netz.depots
    .filter((d) => l.z.besitz[d] === staat && !l.frontmaske()[d])
    .sort((x, y) => (k.bev[y] as number) - (k.bev[x] as number) || x - y);
  const h = heimat(l, staat, Math.max(haupt, 0));
  if (!orte.length && h < 0) throw new Spielfehler("Ohne eigene Stadt lässt sich nichts aufstellen.");
  const im = (l.jeStaat[staat] ?? []).filter((b) => b.bereit > l.z.stunde).length;
  for (let i = 0; i < zahl; i++) {
    const ort = orte.length ? (orte[(im + i) % Math.min(orte.length, 12)] as number) : h;
    l.gruende(staat, vorlage, armee, ort, l.z.stunde + c.menschen.brigadeTage * 24);
  }
}

function aussen(l: Lage, ich: number, a: Aktion): string | undefined {
  const { z } = l;
  const { c } = l.r;
  const gibt = (n: number) => {
    if (n >= l.S) throw new Spielfehler("Diesen Staat gibt es nicht.");
    return n;
  };
  switch (a.typ) {
    case "krieg.erklaeren": {
      pruefeKriegsgrund(l, ich, gibt(a.an));
      if (z.ultimaten.some((u) => u.von === ich && u.an === a.an)) throw new Spielfehler("Das Ultimatum läuft schon.");
      z.ultimaten.push({ von: ich, an: a.an, ab: z.stunde + c.diplomatie.vorlaufStunden });
      verkuende(l, `Ultimatum: ${l.name(ich)} droht ${l.name(a.an)} mit Krieg in ${c.diplomatie.vorlaufStunden} Stunden.`, [ich, a.an]);
      return;
    }
    case "krieg.absagen": {
      if (!z.ultimaten.some((u) => u.von === ich && u.an === a.an)) throw new Spielfehler("Dieses Ultimatum gibt es nicht mehr.");
      z.ultimaten = z.ultimaten.filter((u) => u.von !== ich || u.an !== a.an);
      verkuende(l, `${l.name(ich)} nimmt das Ultimatum an ${l.name(a.an)} zurück.`, [ich, a.an]);
      return;
    }
    case "krieg.beistehen": {
      const w = z.kriege.find((x) => x.id === a.krieg);
      if (!w) throw new Spielfehler("Dieser Krieg ist vorbei.");
      trittBei(l, ich, w, a.seite);
      return;
    }
    case "angebot.machen": {
      gibt(a.an);
      if (a.an === ich) throw new Spielfehler("Mit euch selbst geht das nicht.");
      if (l.staat(a.an).kapituliert) throw new Spielfehler(`${l.name(a.an)} hat kapituliert.`);
      const w = kriegGegen(l, ich, a.an);
      if (a.art === "waffenruhe") {
        if (!w) throw new Spielfehler(`Mit ${l.name(a.an)} herrscht kein Krieg.`);
        if (![w.angreifer, w.verteidiger].includes(ich) || ![w.angreifer, w.verteidiger].includes(a.an))
          throw new Spielfehler(`Über diesen Krieg verhandeln nur ${l.name(w.angreifer)} und ${l.name(w.verteidiger)}.`);
      } else if (w) throw new Spielfehler("Im Krieg gegeneinander geht das nicht.");
      if (a.art === "pakt") {
        if (paktVon(l, ich, a.an)?.[2] === 0) throw new Spielfehler("Dieses Bündnis besteht schon.");
        pruefeNeutral(l, ich, a.an);
      }
      if (a.art === "durchmarsch" && l.zugang[ich * l.S + a.an] === OFFEN) throw new Spielfehler("Ihr dürft dort schon durchmarschieren.");
      const gegen = z.angebote.find((x) => x.art === a.art && x.von === a.an && x.an === ich);
      if (gegen && a.art !== "durchmarsch") {
        schliesse(l, gegen);
        return;
      }
      if (z.angebote.some((x) => x.art === a.art && x.von === ich && x.an === a.an))
        throw new Spielfehler("Dieses Angebot liegt schon vor.");
      z.angebote.push({ id: ++z.zaehler, art: a.art, von: ich, an: a.an, bis: z.stunde + c.diplomatie.angebotStunden });
      l.melde(a.an, "diplomatie", `${l.name(ich)} ${ANGEBOT[a.art]}.`);
      return;
    }
    case "angebot.frieden": {
      gibt(a.an);
      if (a.an === ich) throw new Spielfehler("Mit euch selbst geht das nicht.");
      if (l.staat(a.an).kapituliert) throw new Spielfehler(`${l.name(a.an)} hat kapituliert.`);
      const vertrag: Vertrag = { ...a.vertrag, regionen: a.vertrag.regionen.map(([r, s]) => [r, s]) };
      pruefeVertrag(l, ich, a.an, vertrag);
      // Ein neues Angebot ersetzt das alte, ein Gegenangebot lehnt das andere ab
      z.angebote = z.angebote.filter((x) => x.art !== "frieden" || !paar(x.von, x.an, ich, a.an));
      z.angebote.push({ id: ++z.zaehler, art: "frieden", von: ich, an: a.an, bis: z.stunde + c.diplomatie.angebotStunden, vertrag });
      l.melde(a.an, "diplomatie", `${l.name(ich)} ${ANGEBOT.frieden}.`);
      return;
    }
    case "angebot.antworten": {
      const g = z.angebote.find((x) => x.id === a.id && x.an === ich);
      if (!g) throw new Spielfehler("Dieses Angebot gilt nicht mehr.");
      if (a.ja) schliesse(l, g);
      else {
        z.angebote = z.angebote.filter((x) => x !== g);
        l.melde(g.von, "diplomatie", `${l.name(ich)} lehnt ab.`);
      }
      return;
    }
    case "angebot.zurueckziehen": {
      if (!z.angebote.some((x) => x.id === a.id && x.von === ich)) throw new Spielfehler("Dieses Angebot gilt nicht mehr.");
      z.angebote = z.angebote.filter((x) => x.id !== a.id);
      return;
    }
    case "pakt.kuendigen": {
      const p = paktVon(l, ich, gibt(a.mit));
      if (!p) throw new Spielfehler("Dieses Bündnis gibt es nicht.");
      if (p[2]) throw new Spielfehler("Dieses Bündnis ist schon gekündigt.");
      p[2] = z.stunde + c.diplomatie.kuendigungStunden;
      verkuende(
        l,
        `${l.name(ich)} kündigt das Bündnis mit ${l.name(a.mit)}. Es gilt noch ${Math.round(c.diplomatie.kuendigungStunden / 24)} Tage.`,
        [ich, a.mit],
      );
      return;
    }
    case "durchmarsch.entziehen": {
      if (!z.durchmarsch.some(([x, y]) => x === ich && y === a.wem)) throw new Spielfehler("Dieses Recht besteht nicht.");
      z.durchmarsch = z.durchmarsch.filter(([x, y]) => x !== ich || y !== a.wem);
      l.beziehungen();
      l.melde(a.wem, "diplomatie", `${l.name(ich)} entzieht euch das Durchmarschrecht.`);
      holeHeim(l);
      l.raeumeAuf();
      return;
    }
  }
}
export const ANGEBOT = {
  pakt: "bietet euch ein Verteidigungsbündnis an",
  durchmarsch: "bittet um Durchmarsch durch euer Land",
  waffenruhe: "bietet euch eine Waffenruhe entlang der Front an",
  frieden: "schlägt einen Friedensvertrag vor",
  bund: "lädt euch in eine Allianz ein",
} as const;

function allianz(l: Lage, ich: number, a: Aktion): string | undefined {
  const { z } = l;
  const { c } = l.r;
  const bund = (id: number) => {
    const b = z.buende.find((x) => x.id === id);
    if (!b) throw new Spielfehler("Diese Allianz gibt es nicht mehr.");
    return b;
  };
  const mitglied = (id: number) => {
    const b = bund(id);
    if (!b.mitglieder.includes(ich)) throw new Spielfehler("Ihr gehört nicht zu dieser Allianz.");
    return b;
  };
  switch (a.typ) {
    case "bund.gruenden": {
      pruefeNeutral(l, ich);
      const name = a.name.toLocaleLowerCase("de");
      if (z.buende.some((b) => b.name.toLocaleLowerCase("de") === name))
        throw new Spielfehler("Eine Allianz mit diesem Namen gibt es schon.");
      if (z.buende.filter((b) => b.mitglieder.includes(ich)).length >= c.diplomatie.buendeJeStaat)
        throw new Spielfehler("Mehr Allianzen kann ein Staat nicht angehören.");
      z.buende.push({ id: ++z.zaehler, name: a.name, mitglieder: [ich], austritt: [] });
      return `Die Allianz „${a.name}“ ist gegründet. Ladet andere Staaten ein.`;
    }
    case "bund.einladen": {
      const b = mitglied(a.bund);
      if (a.wen >= l.S || l.staat(a.wen).kapituliert) throw new Spielfehler("Diesen Staat könnt ihr nicht einladen.");
      if (b.mitglieder.includes(a.wen)) throw new Spielfehler(`${l.name(a.wen)} gehört schon dazu.`);
      if (z.angebote.some((x) => x.art === "bund" && x.bund === b.id && x.an === a.wen))
        throw new Spielfehler("Die Einladung liegt schon vor.");
      pruefeNeutral(l, a.wen);
      for (const m of b.mitglieder)
        if (l.verfeindet(a.wen, m)) throw new Spielfehler(`${l.name(a.wen)} ist im Krieg mit dem Mitglied ${l.name(m)}.`);
      z.angebote.push({ id: ++z.zaehler, art: "bund", von: ich, an: a.wen, bis: z.stunde + c.diplomatie.angebotStunden, bund: b.id });
      l.melde(a.wen, "diplomatie", `${l.name(ich)} lädt euch in die Allianz „${b.name}“ ein.`);
      return;
    }
    case "bund.beantragen": {
      beantrage(l, bund(a.bund), ich);
      return "Antrag gestellt. Die Mitglieder stimmen ab.";
    }
    case "bund.stimmen": {
      const x = z.antraege.find((y) => y.id === a.antrag);
      if (!x) throw new Spielfehler("Diese Abstimmung ist vorbei.");
      mitglied(x.bund);
      x.ja = x.ja.filter((y) => y !== ich);
      x.nein = x.nein.filter((y) => y !== ich);
      (a.ja ? x.ja : x.nein).push(ich);
      return;
    }
    case "bund.austreten": {
      const b = mitglied(a.bund);
      if (b.austritt.some((x) => x[0] === ich)) throw new Spielfehler("Euer Austritt läuft schon.");
      if (b.mitglieder.length < 2) {
        z.buende = z.buende.filter((x) => x !== b);
        z.angebote = z.angebote.filter((x) => x.bund !== b.id);
        z.antraege = z.antraege.filter((x) => x.bund !== b.id);
        return `Die Allianz „${b.name}“ ist aufgelöst.`;
      }
      const frist = c.diplomatie.kuendigungStunden;
      b.austritt.push([ich, z.stunde + frist]);
      verkuende(l, `${l.name(ich)} verlässt die Allianz „${b.name}“ in ${Math.round(frist / 24)} Tagen.`, [ich, ...b.mitglieder]);
      return;
    }
  }
}
