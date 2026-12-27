/**
 * Vorschläge des Stabs: Wo die eigene Führung gerade gebraucht wird und welcher Befehl passen würde. Berechnet nur aus der eigenen
 * Ansicht, also nur aus dem, was die eigene Aufklärung kennt. Ausgeführt wird nichts von selbst.
 */
import { spiel } from "../../spiel.config.ts";
import { naechste, stuecke } from "../shared/abschnitt.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { breite, KEIN_NACHBAR, type Karte, laenge } from "../shared/karte.ts";
import { E_LUFT, offen } from "../shared/operationen.ts";
import type { Ansicht, ArmeeSicht } from "../sim/index.ts";
import { baueGebiet } from "../sim/netz.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { UNTERSTUETZUNG } from "../sim/zustand.ts";
import { geschwaderFuer, leererEinsatz, luftzoneVon } from "./einsatzlage.ts";
import { zahl } from "./format.ts";
import { hatPlan } from "./plan.ts";
import { aussichtVon } from "./aussicht.ts";
import { batterienUm, beschiessbar } from "./feuerlage.ts";
import { type EigeneFront, eigeneFronten, waehleFront } from "./frontlage.ts";
import {
  type ArmeeWerte,
  armeeWerte,
  besitzFeld,
  FEIND,
  FREUND,
  ICH,
  kmZwischen,
  lohnendeZiele,
  nameVon,
  netzVon,
  staatNr,
  wo,
} from "./lage.ts";
import { angriffAuf, rueckgabe, schwachstellen } from "./schwachstellen.ts";
import type { Modus, Tafel } from "./steuerung.ts";

export interface Vorschlag {
  /** Bleibt gleich, solange der Anlass derselbe ist */
  id: string;
  art:
    | "einladung"
    | "kessel"
    | "gefecht"
    | "abbruch"
    | "luecke"
    | "schwach"
    | "zurueck"
    | "untaetig"
    | "fertig"
    | "operation"
    | "luft"
    | "plan";
  titel: string;
  text: string;
  /** Darum geht es auf der Karte */
  zelle: number;
  knopf: string;
  aktionen: Aktion[];
  /** Was „Ansehen“ öffnet: die Tafel dazu oder gleich die Vorschau auf der Karte */
  sieh: { tafel: Tafel } | { modus: Modus };
}
interface Bild {
  k: Karte;
  a: Ansicht;
  seiten: Uint8Array;
}
interface Truppe {
  id: number;
  x: ArmeeSicht;
  w: ArmeeWerte;
}
const NACH_VORBEREITUNG = 2;
const mitteVon = (l: readonly number[]) => l[Math.floor(l.length / 2)] as number;
const prozent = (x: number) => Math.round(x * 100);

/** aus: ausgeblendete Vorschläge */
export function vorschlaege(s: Bild, aus: ReadonlySet<string> = new Set()): Vorschlag[] {
  const { a, seiten } = s;
  const { hoechstens, jeAnlass } = spiel.vorschlaege;
  // Wer sich vertreten lässt oder besiegt ist, hat hier nichts zu entscheiden
  if (!a.heer || a.heer.vertretung || a.heer.kapituliert || !seiten.includes(FEIND) || a.zeit.stunde >= a.zeit.ende) return [];
  const armeen = Object.entries(a.armeen).flatMap(([n, x]) => {
    const w = armeeWerte(a, Number(n));
    return w.brigaden.some(([, t]) => !t[T.bereit]) ? [{ id: Number(n), x, w }] : [];
  });
  const fronten = eigeneFronten(s).filter((f) => f.krieg && f.gegner >= 0);
  // Wer schon für eine Lücke vorgesehen ist, wird nicht noch einmal eingeteilt
  const vergeben = new Set<number>();
  const l = [
    ausEinladungen(s),
    ausKesseln(s, armeen),
    ausFehlschlaegen(s),
    ausGefechten(s),
    ausLuecken(s, armeen, fronten, vergeben),
    ausWartenden(s),
    ausSchwachstellen(s, aus),
    ausReserven(s, armeen, fronten, vergeben),
    ausEinzelplaenen(s, armeen),
    ausOperationen(s),
    ausPlaenen(s, armeen),
  ];
  return l.flatMap((x) => x.filter((v) => !aus.has(v.id)).slice(0, jeAnlass)).slice(0, hoechstens);
}

/** Verbündete warten auf eine Antwort */
function ausEinladungen({ k, a }: Bild): Vorschlag[] {
  const ich = staatNr(k, a.ich.staat);
  return Object.entries(a.operationen).flatMap(([n, o]) => {
    if (o.bis >= 0 || !o.gaeste.some((g) => g[0] === ich && !g[1])) return [];
    const da = o.phasen.flatMap((p) => p.armeen.flatMap((x) => a.partner[x] ?? []));
    const chef = nameVon(k, o.staat);
    return {
      id: `einladung/${n}`,
      art: "einladung" as const,
      titel: `${chef} lädt zur Operation ${o.name} ein`,
      text: `${da.length === 1 ? "Eine Armee ist" : `${da.length} Armeen sind`} schon eingeplant${da[0] && da[0].ziel >= 0 ? `, erstes Ziel ${wo(k, da[0].ziel)}` : ""}. Den Start gibt ${chef}, deine Armeen führst nur du.`,
      zelle: da[0]?.anker ?? (k.staaten[o.staat]?.haupt as number),
      knopf: "Mitmachen",
      aktionen: [{ typ: "operation.antwort" as const, operation: Number(n), dabei: true }],
      sieh: { tafel: { art: "operation" as const, id: Number(n) } },
    };
  });
}
function ausKesseln(s: Bild, armeen: readonly Truppe[]): Vorschlag[] {
  const { k, a, seiten } = s;
  const l: Vorschlag[] = [];
  for (const [n, x] of Object.entries(a.kessel)) {
    if (seiten[x.staat] !== ICH || !x.brigaden) continue;
    const id = Number(n);
    const zelle = mitteVon(x.zellen);
    const drin = new Set(x.zellen);
    const hilfe = armeen
      .filter(({ x: y, w }) => y.auftrag === "front" && w.brigaden.some(([, t]) => !drin.has(t[T.ort] as number)))
      .map((y) => ({ ...y, km: kmZwischen(k, y.x.anker, zelle) }))
      .sort((p, q) => p.km - q.km);
    const unterwegs = hilfe.some(({ x: y }) => y.entsetzt === id);
    const wer = unterwegs ? undefined : hilfe.find(({ km }) => km <= spiel.vorschlaege.entsatzKm);
    const aktionen: Aktion[] = [];
    if (!x.ausbruch) aktionen.push({ typ: "kessel.ausbruch", kessel: id, an: true });
    if (wer) aktionen.push({ typ: "kessel.entsatz", kessel: id, armeen: [wer.id], an: true });
    if (!aktionen.length) continue;
    l.push({
      id: `kessel/${id}`,
      art: "kessel",
      titel: `Kessel bei ${wo(k, zelle)}`,
      text: `${x.brigaden === 1 ? "Eine Brigade ist" : `${x.brigaden} Brigaden sind`} eingeschlossen, Vorrat ${x.vorrat} %. ${
        wer
          ? `Am nächsten steht ${wer.x.name}, ${Math.round(wer.km)} km entfernt. Sie kann den Ring von außen öffnen.`
          : unterwegs
            ? "Der Entsatz läuft. Bricht die Truppe zugleich aus, gelingt er eher."
            : "Hilfe ist nicht in der Nähe. Allein gelingt der Ausbruch nur durch einen dünnen Ring."
      }`,
      zelle,
      knopf: x.ausbruch ? "Entsatz befehlen" : wer ? "Ausbruch und Entsatz" : "Ausbrechen",
      aktionen,
      sieh: { tafel: { art: "kessel", id } },
    });
  }
  return l;
}

/** Gefechte auf der Kippe, die freie Artillerie in Reichweite entscheiden kann */
function ausGefechten(s: Bild): Vorschlag[] {
  const { k, a } = s;
  const { feuerSpanne, feuerJeStunde } = spiel.vorschlaege;
  const stunden = Math.min(spiel.vorschlaege.feuerStunden, spiel.feuer.hoechstensStunden);
  if (!feuerJeStunde) return [];
  // Jede Armee hilft nur an einer Stelle, und wer schon feuert, bleibt dabei
  const vergeben = new Set(Object.entries(a.armeen).flatMap(([n, x]) => (x.feuerziel >= 0 ? [Number(n)] : [])));
  const unterFeuer = new Set(Object.values(a.armeen).map((x) => x.feuerziel));
  const [von, bis] = feuerSpanne as [number, number];
  const mitte = (von + bis) / 2;
  return Object.entries(a.gefechte)
    .map(([n, g]) => ({ zelle: Number(n), stand: g[G.stand] as number, angriff: g[G.angriff] === 1, wir: g[G.wir] as number }))
    .filter((g) => g.wir > 0 && g.stand >= von && g.stand <= bis && !unterFeuer.has(g.zelle) && beschiessbar(s, g.zelle))
    .sort((x, y) => Math.abs(x.stand - mitte) - Math.abs(y.stand - mitte) || x.zelle - y.zelle)
    .flatMap(({ zelle, stand, angriff }) => {
      // Für die halbe Zeit müssen die Granaten sicher reichen, der Rest kommt mit dem Nachschub
      const y = batterienUm(s, zelle).find(
        (x) => !vergeben.has(x.id) && x.jeStunde >= feuerJeStunde && x.frei >= (x.jeStunde * stunden) / 2,
      );
      if (!y) return [];
      vergeben.add(y.id);
      return {
        id: `gefecht/${zelle}`,
        art: "gefecht" as const,
        titel: `Das Gefecht bei ${wo(k, zelle)} steht auf der Kippe`,
        text: `${angriff ? "Unser Angriff" : "Unsere Abwehr"} steht bei ${stand} %. ${y.name} hat ${Math.round(y.rohre)} freie Geschütze in Reichweite. Ihre übrige Front bekommt so lange kein Feuer.`,
        zelle,
        knopf: `${stunden} Stunden Feuer`,
        aktionen: [{ typ: "armee.feuer" as const, armeen: [y.id], ziel: zelle, stunden }],
        sieh: { tafel: { art: "gefecht" as const, zelle } },
      };
    });
}

const brigadenText = (n: number) => (n === 1 ? "Eine Brigade" : `${n} Brigaden`);
/** Angriffe von Hand, die nicht vorankommen */
function ausFehlschlaegen({ k, a }: Bild): Vorschlag[] {
  return rueckgabe({ a })
    .abbrechen.sort((x, y) => x.stand - y.stand || x.zelle - y.zelle)
    .map(({ zelle, stand, brigaden }) => ({
      id: `abbruch/${zelle}`,
      art: "abbruch" as const,
      titel: `Der Angriff bei ${wo(k, zelle)} kommt nicht voran`,
      text: `Er steht bei ${stand} %. ${brigadenText(brigaden.length)} unter deiner Führung ${brigaden.length === 1 ? "verliert" : "verlieren"} dort Leute, ohne dass es reicht. Ihr General setzt sie besser anderswo ein.`,
      zelle,
      knopf: "Abbrechen",
      aktionen: [{ typ: "brigade.freigeben" as const, brigaden }],
      sieh: { tafel: { art: "gefecht" as const, zelle } },
    }));
}
/** Wer von Hand geführt wird und fertig ist, steht sonst für immer herum */
function ausWartenden({ k, a }: Bild): Vorschlag[] {
  const { fertig } = rueckgabe({ a });
  const erste = a.truppen[fertig[0] as number];
  if (!erste) return [];
  const eine = fertig.length === 1;
  const zelle = erste[T.ort] as number;
  return [
    {
      id: "zurueck",
      art: "zurueck",
      titel: `${brigadenText(fertig.length)} ${eine ? "wartet" : "warten"} auf deinen Befehl`,
      text: `Du führst ${eine ? "sie" : "sie einzeln"} von Hand, bei ${wo(k, zelle)}${eine ? "" : " und anderswo"}. Solange lässt der General sie, wo sie ${eine ? "ist" : "sind"}, auch wenn sie erschöpft ${eine ? "ist" : "sind"}.`,
      zelle,
      knopf: "An den General",
      aktionen: [{ typ: "brigade.freigeben", brigaden: fertig }],
      sieh: { tafel: { art: "auswahl", ids: fertig } },
    },
  ];
}
const himmelsrichtung = (k: Karte, von: number, nach: number) => {
  const nord = breite(k, nach) - breite(k, von);
  const ost = (((laenge(k, nach) - laenge(k, von) + 540) % 360) - 180) * Math.cos((breite(k, von) * Math.PI) / 180);
  return Math.abs(nord) > Math.abs(ost) ? (nord > 0 ? "nördlich" : "südlich") : ost > 0 ? "östlich" : "westlich";
};
const ZAHLWORT = ["", "einer", "zwei", "drei", "vier", "fünf", "sechs"];
/** Wo der Gegner schwach steht und wir sofort zuschlagen können */
function ausSchwachstellen(s: Bild, aus: ReadonlySet<string>): Vorschlag[] {
  const { k } = s;
  const orte: [string, number][] = [];
  return schwachstellen(s, spiel.vorschlaege.jeAnlass, (i) => aus.has(`schwach/${i}`)).map((x) => {
    const { zelle, soldaten, vorn, helfer } = x;
    const n = vorn.length + helfer.length;
    // Fern von Städten heißen mehrere Zellen wie ihre Region
    const name = wo(k, zelle);
    const gleich = orte.find(([y]) => y === name);
    const ort = gleich ? `${name}, weiter ${himmelsrichtung(k, gleich[1], zelle)}` : name;
    orte.push([name, zelle]);
    const richtung = x.seiten === 1 ? "von einer Seite" : `von ${ZAHLWORT[x.seiten]} Seiten zugleich`;
    return {
      id: `schwach/${zelle}`,
      art: "schwach" as const,
      titel: soldaten ? `Schwache Stelle bei ${ort}` : `${nameVon(k, x.gegner)} hat eine Lücke bei ${ort}`,
      text: soldaten
        ? `Dort sind nur rund ${zahl(Math.max(100, Math.round(soldaten / 100) * 100))} Soldaten gemeldet. ${brigadenText(n)} ${n === 1 ? "kann" : "können"} sofort ${richtung} angreifen, mit etwa ${Math.min(9, Math.floor(x.uebermacht))}-facher Übermacht. Danach führst du sie von Hand.`
        : "Dort ist niemand gemeldet. Eine ausgeruhte Brigade steht daneben und kann sofort einrücken. Danach führst du sie von Hand.",
      zelle,
      knopf: soldaten ? "Angreifen" : "Einrücken",
      aktionen: angriffAuf(zelle, vorn, helfer),
      sieh: { tafel: { art: "auswahl" as const, ids: [...vorn, ...helfer], ziel: zelle } },
    };
  });
}

/** Marschzeit in Stunden von jedem Ort zur Front, über eigenes und verbündetes Gebiet. -1, wenn kein Weg hinführt. */
function wegZu({ k, a, seiten }: Bild, front: readonly number[]): (von: number) => number {
  const n = netzVon(k);
  const recht = seiten.map((x) => (x === ICH || x === FREUND ? 1 : 0));
  for (const x of a.durchmarsch.wir) recht[x] = 1;
  n.feld(front, baueGebiet(k, recht, besitzFeld(k, a), null), {});
  // Das Netz rechnet nur ein Feld zur Zeit, deshalb gleich ablesen
  const zeit = new Map(Object.values(a.armeen).map((x) => [x.anker, n.dauer(x.anker) / 10]));
  return (von) => zeit.get(von) ?? -1;
}
const frei = ({ x }: Truppe) => x.auftrag === "reserve" && x.ziel < 0;
/** Eigene Zellen einer Front. Verbündete halten ihre selbst. */
const eigene = ({ k, a, seiten }: Bild, f: EigeneFront) =>
  f.zellen.filter((i) => seiten[a.besitz[i] ?? (k.kontrolle[i] as number)] === ICH);

function anDieFront(s: Bild, y: Truppe, gegner: number, zelle: number): Pick<Vorschlag, "aktionen" | "sieh"> | null {
  const wahl = waehleFront(s, [zelle]);
  if (!wahl) return null;
  const da = new Set(wahl.zellen);
  const dort = new Set(Object.values(s.a.fronten).flatMap((f) => f.wer.filter((w, i) => w && da.has(f.zellen[i] as number))));
  // Jede Armee braucht mindestens eine Zelle
  if (wahl.zellen.length <= dort.size) return null;
  return {
    aktionen: [{ typ: "front.setzen", armeen: [y.id], punkte: [zelle], gegner, dazu: true }],
    sieh: { modus: { art: "front", armeen: [y.id], wahl, dazu: true } },
  };
}

function ausLuecken(s: Bild, armeen: readonly Truppe[], fronten: readonly EigeneFront[], vergeben: Set<number>): Vorschlag[] {
  const { k, a, seiten } = s;
  const { lueckeZellen, lueckeFeindKm, marschTage } = spiel.vorschlaege;
  const reserve = armeen.filter(frei);
  if (!reserve.length) return [];
  // Besetzt ist, wo jemand steht, hinzieht oder gleich daneben wartet
  const besetzt = new Set<number>();
  const dazu = (i: number) => {
    besetzt.add(i);
    for (const m of k.nachbarn.subarray(i * 6, i * 6 + 6)) if (m !== KEIN_NACHBAR) besetzt.add(m);
  };
  for (const t of Object.values(a.truppen)) {
    if (t[T.lage] === 2 || t[T.bereit]) continue;
    dazu(t[T.ort] as number);
    if ((t[T.ziel] as number) >= 0) dazu(t[T.ziel] as number);
  }
  for (const [i, staat] of Object.values(a.fremde)) if (seiten[staat] === FREUND) dazu(i);
  const gegner = Object.values(a.fremde).filter(([, staat]) => seiten[staat] === FEIND);
  // Hat eine Armee genug Brigaden für ihren Teil der Front, besetzt sie ihn selbst. Bis dahin braucht es keine zweite.
  for (const f of Object.values(a.fronten))
    for (const { id, w } of armeen) {
      const teil = f.zellen.filter((_, i) => f.wer[i] === id);
      if (w.brigaden.length >= teil.length * spiel.operation.mindestJeZelle) for (const i of teil) besetzt.add(i);
    }
  const l: (Vorschlag & { gross: number })[] = [];
  for (const f of fronten) {
    const leer = eigene(s, f).filter((i) => !besetzt.has(i));
    for (const stueck of stuecke(k.nachbarn, leer)) {
      if (stueck.length < lueckeZellen) continue;
      const nah = gegner.filter(([i]) => stueck.some((z) => kmZwischen(k, i, z) <= lueckeFeindKm));
      if (!nah.length) continue;
      const zelle = mitteVon(stueck);
      const zeit = wegZu(s, stueck);
      const y = reserve
        .filter(({ id, x }) => !vergeben.has(id) && zeit(x.anker) >= 0 && zeit(x.anker) <= marschTage * 24)
        .sort((p, q) => zeit(p.x.anker) - zeit(q.x.anker))[0];
      const plan = y && anDieFront(s, y, f.gegner, zelle);
      if (!plan) continue;
      vergeben.add(y.id);
      const brigaden = nah.reduce((n, x) => n + x[2], 0);
      l.push({
        id: `luecke/${f.gegner}/${k.region[zelle]}`,
        art: "luecke",
        titel: `Lücke in der Front bei ${wo(k, zelle)}`,
        text: `Dort steht niemand von uns, gegenüber ${brigaden === 1 ? "ist eine Brigade" : `sind rund ${brigaden} Brigaden`} von ${nameVon(k, f.gegner)} gesichtet. Am schnellsten wäre ${y.x.name} dort, in ${dauer(zeit(y.x.anker))}.`,
        zelle,
        knopf: `${y.x.name} schicken`,
        ...plan,
        gross: stueck.length,
      });
    }
  }
  return l.sort((x, y) => y.gross - x.gross).map(({ gross: _, ...x }) => x);
}
const dauer = (stunden: number) => {
  const t = Math.round(stunden / 24);
  return t < 1 ? "weniger als einem Tag" : t === 1 ? "rund einem Tag" : `rund ${t} Tagen`;
};

function ausReserven(s: Bild, armeen: readonly Truppe[], fronten: readonly EigeneFront[], vergeben: ReadonlySet<number>): Vorschlag[] {
  const { k } = s;
  const da = armeen.filter((y) => frei(y) && !vergeben.has(y.id));
  const vorn = fronten.map((f) => ({ gegner: f.gegner, zellen: eigene(s, f) })).filter((f) => f.zellen.length);
  if (!da.length || !vorn.length) return [];
  const zeit = wegZu(
    s,
    vorn.flatMap((f) => f.zellen),
  );
  const km = (x: number, y: number) => kmZwischen(k, x, y);
  return da
    .map((y) => ({ y, z: zeit(y.x.anker) }))
    .filter(({ z }) => z >= 0 && z <= spiel.vorschlaege.marschTage * 24)
    .sort((p, q) => p.z - q.z)
    .flatMap(({ y, z }) => {
      const f = vorn
        .map((q) => ({ ...q, zelle: naechste(q.zellen, y.x.anker, km) }))
        .reduce((p, q) => (km(q.zelle, y.x.anker) < km(p.zelle, y.x.anker) ? q : p));
      const plan = anDieFront(s, y, f.gegner, f.zelle);
      if (!plan) return [];
      return {
        id: `untaetig/${y.id}`,
        art: "untaetig" as const,
        titel: `${y.x.name} hat keinen Auftrag`,
        text: `${y.w.brigaden.length === 1 ? "Eine Brigade wartet" : `${y.w.brigaden.length} Brigaden warten`} bei ${wo(k, y.x.anker)}. In ${dauer(z)} könnten sie an der Front gegen ${nameVon(k, f.gegner)} stehen.`,
        zelle: f.zelle,
        knopf: "An die Front schicken",
        ...plan,
      };
    });
}

/** Mehrere Armeen haben Pläne gegen denselben Gegner, aber jede für sich: zusammen auf eine Zeitleiste */
function ausEinzelplaenen({ k, a }: Bild, armeen: readonly Truppe[]): Vorschlag[] {
  const { operationenJeStaat } = spiel.grenzen;
  const ich = staatNr(k, a.ich.staat);
  const offen = Object.values(a.operationen).filter((o) => o.bis < 0);
  if (offen.filter((o) => o.staat === ich).length >= operationenJeStaat) return [];
  const dabei = new Set(offen.flatMap((o) => o.phasen.flatMap((p) => p.armeen)));
  const gegen = new Map<number, Truppe[]>();
  for (const y of armeen) {
    const { x } = y;
    if (dabei.has(y.id) || x.los || x.ab >= 0 || !hatPlan(x)) continue;
    const gegner = x.ziel >= 0 ? (a.besitz[x.ziel] ?? (k.kontrolle[x.ziel] as number)) : x.gegner;
    gegen.set(gegner, [...(gegen.get(gegner) ?? []), y]);
  }
  // Wer an seinem Abschnitt gegen jeden fesselt, hilft dort, wo die meisten angreifen
  const jeder = gegen.get(-1) ?? [];
  gegen.delete(-1);
  const meiste = [...gegen].sort((x, y) => y[1].length - x[1].length || x[0] - y[0])[0];
  meiste?.[1].push(...jeder);
  return [...gegen]
    .filter(([, l]) => l.length >= spiel.vorschlaege.operationAb && l.some(({ x }) => x.ziel >= 0))
    .sort((x, y) => y[1].length - x[1].length || x[0] - y[0])
    .map(([gegner, l]) => {
      // Wer nur fesselt, beginnt zuerst: Der Gegner soll gebunden sein, wenn die anderen losschlagen
      const erst = l.filter(({ x }) => x.ziel < 0).map((y) => y.id);
      const dann = l.filter(({ x }) => x.ziel >= 0);
      const ids = dann.map((y) => y.id);
      return {
        id: `operation/${gegner}`,
        art: "operation" as const,
        titel: `${l.length} Armeen planen einzeln gegen ${nameVon(k, gegner)}`,
        text: `${aufzaehlung(l.map((y) => y.x.name))} haben je einen eigenen Angriffsplan. In einer Operation ${erst.length ? "fesselt Phase 1 den Gegner, danach greift Phase 2 an" : "greifen sie zusammen an, und du kannst sie auf Phasen verteilen"}. Vor dem Start lässt sie sich durchspielen.`,
        zelle: (dann[0] as Truppe).x.ziel,
        knopf: "Operation anlegen",
        aktionen: [
          {
            typ: "operation.neu" as const,
            name: `Gegen ${nameVon(k, gegner)}`.slice(0, 24).trim(),
            phasen: erst.length ? [erst, ids] : [ids],
          },
        ],
        sieh: { tafel: { art: "plan" as const, armeen: l.map((y) => y.id) } },
      };
    });
}
/** Eine Operation, der niemand aus der Luft hilft, obwohl freie Geschwader hinreichen */
function ausOperationen(s: Bild): Vorschlag[] {
  const { k, a } = s;
  const { luftGeschwader } = spiel.vorschlaege;
  const ich = staatNr(k, a.ich.staat);
  return Object.entries(a.operationen).flatMap(([n, o]) => {
    if (!luftGeschwader || !offen(o) || !(o.staat === ich || o.gaeste.some((g) => g[0] === ich && g[1]))) return [];
    if (o.phasen.some((p) => p.einsaetze.some((e) => e.staat === ich && e.art === E_LUFT))) return [];
    // Die Phase, die gerade läuft, sonst die nächste
    const phase = o.phasen.findIndex((p) => p.fertig < 0);
    const p = o.phasen[phase];
    const armee = p?.armeen.find((x) => a.armeen[x] && hatPlan(a.armeen[x]) && (a.armeen[x]?.fertig ?? 0) < 0);
    const x = armee === undefined ? undefined : a.armeen[armee];
    if (!p || armee === undefined || !x || p.einsaetze.length >= spiel.grenzen.einsaetzeJePhase) return [];
    const zone = luftzoneVon(s, armee);
    // Wen du selbst führst oder wer schon in einer Operation fliegt, bleibt außen vor
    const vergeben = new Set(Object.values(a.operationen).flatMap((q) => q.phasen.flatMap((y) => y.einsaetze.flatMap((e) => e.wer))));
    const wer = geschwaderFuer(s, UNTERSTUETZUNG, zone, vergeben)
      .filter(([m, g]) => !g.hand && !vergeben.has(m) && g.zahl > 0)
      .slice(0, luftGeschwader);
    if (!wer.length) return [];
    const operation = Number(n);
    const e = leererEinsatz({ art: E_LUFT, auftrag: UNTERSTUETZUNG, zone, folgt: armee, wer: wer.map(([m]) => m) });
    return {
      id: `luft/${n}`,
      art: "luft" as const,
      titel: `Operation ${o.name} hat keine Luftunterstützung`,
      text: `${aufzaehlung(wer.map(([, g]) => g.name))} ${wer.length === 1 ? "ist" : "sind"} frei und in Reichweite. Sie fliegen mit Phase ${phase + 1} los und folgen ${x.name}.`,
      zelle: x.anker,
      knopf: "Einplanen",
      aktionen: [
        {
          typ: "operation.einsatz" as const,
          operation,
          phase,
          einsatz: 0,
          ...e,
          wer: [...e.wer],
          n: [0, 0, 0] as [number, number, number],
        },
      ],
      sieh: { tafel: { art: "einsatz" as const, operation, phase, einsatz: 0, entwurf: e } },
    };
  });
}
const aufzaehlung = (l: readonly string[]) => (l.length < 2 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} und ${l.at(-1)}`);

function ausPlaenen(s: Bild, armeen: readonly Truppe[]): Vorschlag[] {
  const { k, a, seiten } = s;
  const { planAb, planKm, planProbe, planOrga, planVorbereitung } = spiel.vorschlaege;
  const l: (Vorschlag & { wert: number })[] = [];
  const belegt = new Set(Object.values(a.armeen).flatMap((x) => [x.ziel, ...x.etappen]));
  for (const { id, x, w } of armeen) {
    if (x.auftrag !== "front" || x.ziel >= 0 || x.art > 2 || x.los || x.ab >= 0 || x.entsetzt || x.raeumt || w.orga < planOrga) continue;
    let best: { zelle: number; mitte: number; von: number; bis: number } | null = null;
    const orte = lohnendeZiele(
      k,
      a,
      seiten,
      x.anker,
      x.gegner,
      [...belegt].filter((i) => i >= 0),
    );
    for (const zelle of orte.filter((i) => kmZwischen(k, i, x.anker) <= planKm).slice(0, planProbe)) {
      const y = aussichtVon(s, [id], [zelle]);
      // Die Orte kommen nach Größe und Nähe: Der erste, der gelingen dürfte, lohnt am meisten
      if (y && y.mitte >= planAb) {
        best = { zelle, mitte: y.mitte, von: y.von, bis: y.bis };
        break;
      }
    }
    if (!best) continue;
    belegt.add(best.zelle);
    const ort = wo(k, best.zelle);
    const fertig = x.fertig >= 0;
    l.push({
      id: `${fertig ? "fertig" : "plan"}/${id}`,
      art: fertig ? "fertig" : "plan",
      titel: fertig ? `${x.name} ist am Ziel` : `${x.name} könnte angreifen`,
      text: `${fertig ? "Nächstes Ziel" : "Ziel"} ${ort}, Aussicht ${prozent(best.von)} bis ${prozent(best.bis)} %. Sie bereitet sich erst vor und greift ab ${planVorbereitung} % Vorbereitung an.`,
      zelle: best.zelle,
      knopf: "Angriff befehlen",
      aktionen: [
        { typ: "plan.setzen", armeen: [id], ziele: [best.zelle], start: [NACH_VORBEREITUNG, planVorbereitung, 0] },
        { typ: "angriff.start", armeen: [id], in: 0 },
      ],
      sieh: { modus: { art: "ziel", armeen: [id], vorschau: best.zelle } },
      wert: best.mitte + (fertig ? 1 : 0),
    });
  }
  return l.sort((x, y) => y.wert - x.wert).map(({ wert: _, ...x }) => x);
}
