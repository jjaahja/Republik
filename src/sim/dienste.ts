/** Geheimdienste: Netze in fremden Staaten, ihre Entdeckung und Störungen über das Internet. Bewusst abstrakt. */
import { CYBERZIELE } from "../shared/atommaechte.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { grenze, r4, Spielfehler, streu } from "./basis.ts";
import type { Lage } from "./lage.ts";
import { AUF_SEE, type Netz, S_SATELLIT, type StaatLage } from "./zustand.ts";

/** So viele Netze und Abwehrgruppen kann ein Staat zugleich führen */
export function plaetze(l: Lage, s: number): number {
  const c = l.r.c.dienste;
  const bip = l.r.k.staaten[s]?.bip ?? 0;
  return grenze(Math.round(c.plaetzeJeZehnfach * Math.log10(Math.max(1, bip / c.plaetzeAb))), 1, c.plaetzeHoechstens);
}
export const netzeVon = (l: Lage, s: number) => l.z.netze.filter((x) => x.staat === s);
/** Freie Plätze arbeiten in der Spionageabwehr */
export const abwehrplaetze = (l: Lage, s: number) => Math.max(0, plaetze(l, s) - netzeVon(l, s).length);
/** Wahrscheinlichkeit, dass ein Netz heute auffliegt */
export function entdeckung(l: Lage, x: Netz): number {
  const c = l.r.c.dienste;
  const guete = l.guete(x.in) / Math.max(20, l.guete(x.staat));
  return grenze(c.entdeckung * (c.abwehrGrund + c.abwehrJePlatz * abwehrplaetze(l, x.in)) * guete, 0, 1);
}

export function gruendeNetz(l: Lage, s: number, wo: number) {
  const { z } = l;
  if (wo >= l.S || wo === s) throw new Spielfehler("Diesen Staat gibt es nicht.");
  if (l.staat(wo).kapituliert) throw new Spielfehler(`${l.name(wo)} hat kapituliert.`);
  if (z.netze.some((x) => x.staat === s && x.in === wo)) throw new Spielfehler(`In ${l.name(wo)} arbeitet schon ein Netz für euch.`);
  if (!abwehrplaetze(l, s)) throw new Spielfehler("Alle Gruppen eurer Dienste sind im Einsatz. Zieht zuerst ein Netz ab.");
  z.netze.push({ id: ++z.zaehler, staat: s, in: wo, staerke: 0, seit: z.stunde, bereit: 0 });
}
function fliegtAuf(l: Lage, x: Netz) {
  const { z } = l;
  z.netze = z.netze.filter((y) => y !== x);
  z.enttarnt = [...z.enttarnt, [x.staat, x.in, z.stunde] as [number, number, number]].slice(-60);
  l.melde(x.in, "diplomatie", `Unsere Spionageabwehr hat ein Netz aus ${l.name(x.staat)} ausgehoben.`);
  l.melde(x.staat, "diplomatie", `Unser Netz in ${l.name(x.in)} ist aufgeflogen. Von dort kommen keine Berichte mehr.`);
}
/** Einmal am Tag je Staat: Netze wachsen oder fliegen auf */
export function diensttag(l: Lage, s: number) {
  const { z } = l;
  if (!z.netze.length) return;
  const c = l.r.c.dienste;
  const tag = Math.floor(z.stunde / 24);
  for (const x of netzeVon(l, s)) {
    if (streu(x.id ^ z.seed, tag, 21) < entdeckung(l, x)) {
      fliegtAuf(l, x);
      continue;
    }
    x.staerke = r4(x.staerke + c.wachstum * (0.5 + l.guete(s) / 140) * (100 - x.staerke));
  }
}
export function cyberangriff(l: Lage, s: number, x: Netz, art: number) {
  const { z } = l;
  const c = l.r.c.dienste;
  if (l.freund[s * l.S + x.in]) throw new Spielfehler("Verbündete greift ihr nicht an.");
  if (x.staerke < c.cyberAb) throw new Spielfehler(`Das Netz ist noch zu schwach. Nötig ist Stärke ${c.cyberAb}.`);
  if (x.bereit > z.stunde) throw new Spielfehler(`Das Netz braucht noch ${Math.ceil((x.bereit - z.stunde) / 24)} Tage Ruhe.`);
  if (z.stoerungen.some((y) => y.an === x.in && y.art === art && y.bis > z.stunde)) throw new Spielfehler("Dort läuft schon eine Störung.");
  const erkannt = streu(x.id ^ z.seed, z.stunde, 22) < c.cyberRisiko;
  const kraft = r4(((c.cyberKraft[art] as number) * x.staerke) / 100);
  const bis = z.stunde + (c.cyberStunden[art] as number);
  z.stoerungen.push({ id: ++z.zaehler, von: s, an: x.in, art, kraft, bis, erkannt });
  x.bereit = z.stunde + c.cyberPauseTage * 24;
  x.staerke = r4(x.staerke * (1 - c.cyberVerschleiss));
  l.melde(s, "diplomatie", `Cyberangriff auf ${l.name(x.in)} läuft: ${CYBERZIELE[art]} für ${c.cyberStunden[art]} Stunden gestört.`);
  l.melde(
    x.in,
    "diplomatie",
    `Cyberangriff: ${CYBERZIELE[art]} gestört. ${erkannt ? `Die Spur führt nach ${l.name(s)}.` : "Der Urheber ist unbekannt."}`,
  );
  if (erkannt) fliegtAuf(l, x);
}

/** Zelle, Staat, Brigaden, Soldaten, Quelle: 1 Satellit, 2 Netz */
export type Fernsicht = [number, number, number, number, number];
/** Wahrscheinlichkeit, dass Satelliten eine Gegend seit dem letzten Lagebild überflogen und etwas erkannt haben */
export function satellitenblick(l: Lage, s: number): number {
  const n = ((l.r.satelliten[s] as number) * l.staat(s).satelliten) / 100;
  if (n < 1 || l.stoerung(s, S_SATELLIT) > 0) return 0;
  return 1 - Math.exp(-n / l.r.c.satelliten.bezug);
}
/** Was Netze und Satelliten jenseits des eigenen Sichtfelds melden. Satelliten beobachten nur Kriegsgegner. */
export function fernbild(l: Lage, s: number, feld: Uint8Array, nurNetze = false): Fernsicht[] {
  const { z, r } = l;
  const c = r.c.dienste;
  const blick = nurNetze ? 0 : satellitenblick(l, s);
  const netz = new Map(z.netze.filter((x) => x.staat === s && x.staerke >= (c.bildAb[0] as number)).map((x) => [x.in, x]));
  if (!blick && !netz.size) return [];
  const tag = Math.floor(z.stunde / 24);
  const schritt = Math.floor(z.stunde / r.c.nachschub.alleStunden);
  const m = new Map<number, Fernsicht>();
  for (const b of z.brigaden) {
    if (feld[b.ort] || b.lage === AUF_SEE || b.menschen <= 0 || l.freund[s * l.S + b.staat]) continue;
    const key = b.ort * 256 + b.staat;
    const da = m.get(key);
    if (da) {
      da[2]++;
      da[3] += b.menschen;
      continue;
    }
    const x = netz.get(b.staat);
    const quelle =
      x && streu(b.ort, x.id, tag) < (x.staerke / 100) * c.bildAnteil
        ? 2
        : blick && l.verfeindet(s, b.staat) && streu((r.k.zone[b.ort] as number) ^ z.seed, s, schritt) < blick
          ? 1
          : 0;
    if (quelle) m.set(key, [b.ort, b.staat, 1, b.menschen, quelle]);
  }
  for (const [key, x] of m) {
    const f = 1 + (streu(key, s, tag) - 0.5) * 2 * (x[4] === 1 ? r.c.satelliten.fehler : c.bildFehler);
    x[2] = Math.max(1, Math.round(x[2] * f));
    x[3] = Math.round((x[3] * f) / 500) * 500;
  }
  return [...m.values()];
}

export function dienstbefehl(l: Lage, ich: number, st: StaatLage, a: Aktion): string | undefined {
  const { z } = l;
  const netz = (id: number) => {
    const x = z.netze.find((y) => y.id === id && y.staat === ich);
    if (!x) throw new Spielfehler("Dieses Netz gibt es nicht mehr.");
    return x;
  };
  switch (a.typ) {
    case "dienst.stab":
      st.dienststab = a.an;
      return;
    case "dienst.netz":
      gruendeNetz(l, ich, a.in);
      st.dienststab = false;
      return `Das Netz in ${l.name(a.in)} entsteht. Bis zu den ersten Berichten vergehen Wochen.`;
    case "dienst.abziehen": {
      const x = netz(a.netz);
      z.netze = z.netze.filter((y) => y !== x);
      st.dienststab = false;
      return;
    }
    case "dienst.cyber":
      cyberangriff(l, ich, netz(a.netz), a.art);
      return;
  }
}
