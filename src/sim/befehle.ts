/** Aktionen der Spielenden. Jede prüft alles, bevor sie etwas ändert. */
import { abschnitt, naechste } from "../shared/abschnitt.ts";
import type { Aktion } from "../shared/aktionen.ts";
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
import { heimat, marschrecht, setzeWeg, verschiffe } from "./front.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { kesselbefehl } from "./kessel.ts";
import { istStrand, landungsplatz, waehleHafen } from "./landung.ts";
import { atombefehl } from "./abschreckung.ts";
import { dienstbefehl } from "./dienste.ts";
import { satellitenbefehl } from "./satelliten.ts";
import { luftbefehl } from "./luftbefehle.ts";
import { seebefehl } from "./seebefehle.ts";
import { halteAn, hatPlan, streiche } from "./operation.ts";
import { andererArm, planeZange } from "./zange.ts";
import { liefere, sanktioniere } from "./industrie.ts";
import { setzeLinien } from "./ruestung.ts";
import { neueArmee, streuePunkte } from "./start.ts";
import {
  AUF_SEE,
  type Armee,
  type Brigade,
  FESSELN,
  HALTEN,
  LANDUNG,
  NACH_ARMEE,
  NACH_STUNDEN,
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
      // Nur wer an eine andere Stelle geht, gibt seinen gezogenen Abschnitt auf
      if (a.anker !== x.anker || a.auftrag === "reserve" || a.gegner !== x.gegner) Object.assign(x, { von: -1, bis: -1 });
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
      Object.assign(x, { auftrag: "flanke", folgt: v.id, anker: v.anker, gegner: v.gegner, von: -1, bis: -1 });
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
      Object.assign(x, { auftrag: "staffel", folgt: v.id, anker: v.anker, gegner: v.gegner, von: -1, bis: -1 });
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
        von: -1,
        bis: -1,
      });
      for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      return `${x.name} steht als Eingreifreserve bereit.`;
    }
    case "plan.zange": {
      const [x, y] = [armee(l, ich, a.armeen[0]), armee(l, ich, a.armeen[1])];
      return planeZange(l, x, y, zelle(l, a.treff));
    }
    case "kessel.ausbruch":
    case "kessel.raeumen":
      return kesselbefehl(l, ich, a, (ids) => mehrere(l, ich, ids));
    case "armee.verteilen": {
      const l2 = mehrere(l, ich, a.armeen);
      zelle(l, a.anker);
      if (a.gegner >= l.S || a.gegner === ich) throw new Spielfehler("Diesen Gegner gibt es nicht.");
      const f = l.front(ich, a.gegner);
      if (!f.length)
        throw new Spielfehler(a.gegner < 0 ? "Ihr habt gerade keine Front." : `Ihr habt keine gemeinsame Grenze mit ${l.name(a.gegner)}.`);
      // So viel Front, wie alle zusammen halten können, rund um die gewählte Stelle
      const zahl = l2.reduce((s, x) => s + (l.jeArmee.get(x.id)?.length ?? 0), 0);
      const nah = f
        .map((i) => [netz.km(i, a.anker), i] as const)
        .sort((x, y) => x[0] - y[0] || x[1] - y[1])
        .slice(0, Math.max(l2.length, Math.floor(zahl * c.armee.zellenJeBrigade)))
        .map((x) => x[1]);
      const punkte = streuePunkte(l.r, nah, nah[0] as number, l2.length);
      const offen = [...l2];
      for (const p of punkte) {
        const x = offen.reduce((q, y) => (netz.km(y.anker, p) < netz.km(q.anker, p) ? y : q));
        offen.splice(offen.indexOf(x), 1);
        keineLandung(x);
        if (x.auftrag !== "front") streiche(x);
        Object.assign(x, { auftrag: "front", anker: p, gegner: a.gegner, von: -1, bis: -1 });
        for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      }
      return `${l2.length === 1 ? "Eine Armee steht" : `${l2.length} Armeen stehen`} jetzt an der Front.`;
    }
    case "armee.abschnitt": {
      const l2 = mehrere(l, ich, a.armeen);
      zelle(l, a.von);
      zelle(l, a.bis);
      if (a.gegner >= l.S || a.gegner === ich) throw new Spielfehler("Diesen Gegner gibt es nicht.");
      const f = l.front(ich, a.gegner);
      if (!f.length)
        throw new Spielfehler(a.gegner < 0 ? "Ihr habt gerade keine Front." : `Ihr habt keine gemeinsame Grenze mit ${l.name(a.gegner)}.`);
      const km = (x: number, y: number) => netz.km(x, y);
      const [von, bis] = [naechste(f, a.von, km), naechste(f, a.bis, km)];
      if (Math.max(km(von, a.von), km(bis, a.bis)) > c.angriff.abschnittFangKm)
        throw new Spielfehler("Dort verläuft keine Front. Tippe näher an die Linie.");
      const zellen = abschnitt(l.r.k.nachbarn, f, von, bis);
      if (!zellen.length) throw new Spielfehler("Zwischen diesen Punkten ist die Front unterbrochen.");
      // Wer schon links steht, bekommt den linken Teil: So laufen die Armeen nicht durcheinander
      const platz = new Map(l2.map((x) => [x, zellen.indexOf(naechste(zellen, x.anker, km))]));
      const reihe = [...l2].sort((x, y) => (platz.get(x) as number) - (platz.get(y) as number) || x.id - y.id);
      const staerke = (x: Armee) => Math.max(1, l.jeArmee.get(x.id)?.length ?? 0);
      const summe = reihe.reduce((s, x) => s + staerke(x), 0);
      let bisher = 0;
      for (const x of reihe) {
        const erste = Math.min(zellen.length - 1, Math.floor((bisher / summe) * zellen.length));
        bisher += staerke(x);
        const letzte = Math.max(erste, Math.ceil((bisher / summe) * zellen.length) - 1);
        keineLandung(x);
        if (x.auftrag !== "front" && x.auftrag !== "linie") streiche(x);
        Object.assign(x, {
          auftrag: x.auftrag === "linie" ? "linie" : "front",
          anker: zellen[Math.floor((erste + letzte) / 2)],
          gegner: a.gegner,
          von: zellen[erste],
          bis: zellen[letzte],
        });
        for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      }
      return `${l2.length === 1 ? "Die Armee übernimmt" : `${l2.length} Armeen teilen sich`} ${Math.round(km(von, bis))} km Front.`;
    }
    case "plan.setzen": {
      const alle = mehrere(l, ich, a.armeen);
      if (a.ziele && a.ziele.length > c.grenzen.etappenJeArmee)
        throw new Spielfehler(`Mehr als ${c.grenzen.etappenJeArmee} Etappen sind nicht möglich.`);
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
          if (erstes === undefined) streiche(x);
          else {
            // Ein neues erstes Ziel heißt neu planen, spätere Etappen lassen sich im Lauf ändern
            if (erstes !== x.ziel) {
              halteAn(l, x);
              streiche(x);
            }
            x.ziel = erstes;
            x.etappen = rest;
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
          Object.assign(x, { auftrag: "reserve", gegner: -1, von: -1, bis: -1, anker: hafen });
          for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand) b.posten = -1;
        }
        if (a.haltung !== undefined) x.haltung = a.haltung;
        if (a.start) x.start = [...a.start];
        if (a.feuer !== undefined) x.feuer = a.feuer;
        if (a.sammeln !== undefined) x.sammeln = a.sammeln;
        if (a.luft !== undefined) x.luft = a.luft;
        if (a.schlag !== undefined) x.schlag = a.schlag;
        if (a.abbruch !== undefined) x.abbruch = a.abbruch;
        if (a.abschnitt !== undefined && (a.abschnitt !== x.abschnitt || x.von >= 0)) {
          Object.assign(x, { abschnitt: a.abschnitt, von: -1, bis: -1 });
          for (const b of l.jeArmee.get(x.id) ?? []) if (!b.hand) b.posten = -1;
        }
      }
      return;
    }
    case "angriff.start": {
      const genannt = mehrere(l, ich, a.armeen);
      // Eine Zange schlägt mit beiden Armen zugleich los
      for (const x of [...genannt]) {
        const y = andererArm(l, x);
        if (y && !genannt.includes(y)) genannt.push(y);
      }
      const dran = genannt.filter((x) => hatPlan(x) && !x.los);
      if (!dran.length) throw new Spielfehler("Keine dieser Armeen hat ein Angriffsziel.");
      for (const x of dran) {
        x.erreicht = 0;
        x.pause = false;
        x.feuerBis = -1;
        x.ab = z.stunde + a.in + (x.start[0] === NACH_STUNDEN ? x.start[1] : 0);
      }
      const text = a.in ? `Beginn in ${a.in} Stunden.` : "Die Operation läuft.";
      if (!dran.some((x) => x.art === LANDUNG)) return text;
      const platz = landungsplatz(l, ich);
      return `${text} ${platz ? `Je Welle setzen bis zu ${platz} Brigaden über.` : "Die Landung wartet, bis genug Landungsschiffe einsatzbereit sind."}`;
    }
    case "angriff.stopp":
      for (const x of mehrere(l, ich, a.armeen)) {
        halteAn(l, x);
        Object.assign(x, { ab: -1, feuerBis: -1, pause: false });
      }
      return;
    case "gruppe.neu": {
      if (z.gruppen.filter((x) => x.staat === ich).length >= c.grenzen.gruppenJeStaat)
        throw new Spielfehler(`Mehr als ${c.grenzen.gruppenJeStaat} Armeegruppen sind nicht möglich.`);
      const alle = mehrere(l, ich, a.armeen);
      const id = ++z.zaehler;
      z.gruppen.push({ id, staat: ich, name: a.name, schwer: 0, stufe: 1 });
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
      } else halteAn(l, x);
      Object.assign(x, { los: a.los, ab: -1, feuerBis: -1, pause: false });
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
      const gebiet = recht === FEIND ? l.gebiet(ich, "angriff") : marschrecht(l, ich);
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
        setzeWeg(b, weg);
        b.hand = 1;
        b.posten = -1;
        b.befehl = 0;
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
      const gebiet = marschrecht(l, ich);
      const maske = l.frontmaske();
      const wege = new Map<number, number[]>();
      for (const b of br) {
        if (wege.has(b.ort)) continue;
        const h = netz.feld([b.ort], gebiet, { bis: (i) => i !== b.ort && !maske[i] });
        wege.set(b.ort, h < 0 ? [] : [...netz.zurueck(h).reverse().slice(1), h]);
      }
      if ([...wege.values()].every((w) => !w.length)) throw new Spielfehler("Der Rückweg ist abgeschnitten.");
      for (const b of br) {
        const weg = wege.get(b.ort) as number[];
        if (!weg.length) continue;
        setzeWeg(b, [...weg]);
        Object.assign(b, { hand: 1, posten: -1, befehl: 0 });
      }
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
      if (!a.linien.some((x) => x > 0)) throw new Spielfehler("Mindestens eine Linie muss laufen.");
      setzeLinien(l, ich, [...a.linien] as Vorrat);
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
