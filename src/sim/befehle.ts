/** Aktionen der Spielenden. Jede prüft alles, bevor sie etwas ändert. */
import type { Aktion } from "../shared/aktionen.ts";
import { Spielfehler } from "./basis.ts";
import { holeHeim, kriegGegen, paktVon, pruefeKriegsgrund, schliesse, trittBei, verkuende } from "./diplomatie.ts";
import { heimat, marschrecht, setzeWeg, verschiffe } from "./front.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { setzeLinien } from "./ruestung.ts";
import { neueArmee } from "./start.ts";
import { AUF_SEE, type Armee, type Brigade, NORMAL, type Spieler, type StaatLage } from "./zustand.ts";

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
      Object.assign(x, { auftrag: a.auftrag, anker, gegner: a.auftrag === "reserve" ? -1 : a.gegner, abstand: a.abstand });
      if (a.auftrag !== "front") Object.assign(x, { ziel: -1, los: false, plan: 0 });
      for (const b of l.jeArmee.get(x.id) ?? []) b.posten = -1;
      return;
    }
    case "armee.ziel": {
      const x = armee(l, ich, a.armee);
      if (a.ziel >= 0) {
        zelle(l, a.ziel);
        if (x.auftrag !== "front") throw new Spielfehler("Weise der Armee zuerst einen Frontabschnitt zu.");
        const wem = z.besitz[a.ziel] as number;
        if (l.darf(ich, a.ziel) === OFFEN) throw new Spielfehler("Das Ziel ist schon in eigener oder verbündeter Hand.");
        if (l.darf(ich, a.ziel) !== FEIND && x.gegner !== wem && !z.ultimaten.some((u) => u.von === ich && u.an === wem))
          throw new Spielfehler(`Mit ${l.name(wem)} seid ihr nicht im Krieg.`);
      }
      x.ziel = a.ziel;
      x.los = false;
      x.plan = 0;
      return;
    }
    case "armee.los": {
      const x = armee(l, ich, a.armee);
      if (a.los) {
        if (x.ziel < 0) throw new Spielfehler("Setze zuerst ein Angriffsziel.");
        if (l.darf(ich, x.ziel) !== FEIND) throw new Spielfehler("Angreifen könnt ihr erst, wenn Krieg herrscht.");
      } else
        for (const b of l.jeArmee.get(x.id) ?? [])
          if (!b.hand && b.weg.length && l.darf(ich, b.weg[0] as number) === FEIND) setzeWeg(b, []);
      x.los = a.los;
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
      for (const b of br) Object.assign(b, { armee: x.id, posten: -1, hand: 0 });
      return;
    }
    case "armee.aufloesen": {
      const x = armee(l, ich, a.armee);
      for (const b of l.jeArmee.get(x.id) ?? []) Object.assign(b, { armee: 0, posten: -1, weg: [], fort: b.lage === AUF_SEE ? b.fort : 0 });
      z.armeen = z.armeen.filter((y) => y !== x);
      return;
    }
    case "brigade.zuteilen": {
      const br = eigene(l, ich, a.brigaden);
      if (a.armee) armee(l, ich, a.armee);
      for (const b of br) Object.assign(b, { armee: a.armee, posten: -1, hand: 0 });
      return;
    }
    case "brigade.marsch": {
      const br = eigene(l, ich, a.brigaden).filter((b) => b.lage === NORMAL && b.bereit <= z.stunde);
      if (!br.length) throw new Spielfehler("Diese Brigaden können gerade nicht marschieren.");
      zelle(l, a.ziel);
      const recht = l.darf(ich, a.ziel);
      if (!recht) throw new Spielfehler(`Das ist Gebiet von ${l.name(z.besitz[a.ziel] as number)}. Dort habt ihr kein Durchmarschrecht.`);
      const darf = recht === FEIND ? (i: number) => l.darf(ich, i) && 1 : marschrecht(l, ich);
      const offen = new Set(br.map((b) => b.ort));
      netz.feld([a.ziel], darf, (i) => offen.delete(i) && offen.size === 0);
      const zuLand: [Brigade, number[]][] = [];
      const zurSee: Brigade[] = [];
      for (const b of br) {
        if (netz.dauer(b.ort) >= 0) zuLand.push([b, netz.zurueck(b.ort)]);
        else zurSee.push(b);
      }
      if (zurSee.length) {
        if (recht === FEIND && !zuLand.length) throw new Spielfehler("Dorthin führt kein Landweg.");
        if (recht !== FEIND) verschiffe(l, ich, zurSee, [a.ziel]);
        if (!zuLand.length && zurSee.every((b) => b.lage !== AUF_SEE && !b.weg.length))
          throw new Spielfehler("Dorthin gibt es keinen Weg, oder alle Transportschiffe sind unterwegs.");
        for (const b of zurSee) if (b.lage === AUF_SEE || b.weg.length) b.hand = 1;
      }
      for (const [b, weg] of zuLand) {
        setzeWeg(b, weg);
        b.hand = 1;
        b.posten = -1;
      }
      return;
    }
    case "brigade.freigeben":
      for (const b of eigene(l, ich, a.brigaden)) b.hand = 0;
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
      setzeLinien(l, ich, [...a.linien]);
      st.stab = false;
      return;
    case "ruestung.aushebung":
      st.aushebung = a.stufe;
      st.stab = false;
      return;
  }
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
      if (a.art === "pakt" && paktVon(l, ich, a.an)?.[2] === 0) throw new Spielfehler("Dieses Bündnis besteht schon.");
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
} as const;
