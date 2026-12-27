/**
 * Die Schritte der Einführung. Reine Funktionen: Ob ein Schritt getan ist, steht allein im Spiel,
 * und der Hinweis sagt immer, was gerade fehlt.
 */
import { spiel } from "../../spiel.config.ts";
import { breite, type Karte, laenge } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { eigeneFronten } from "./frontlage.ts";
import type { Ebene } from "./globus/globus.ts";
import { besitzVon, FEIND, nameVon, staatNr, zieleVon } from "./lage.ts";
import { type Modus, nurLeiste, type Tafel } from "./steuerung.ts";

export interface Blick {
  k: Karte;
  a: Ansicht;
  seiten: Uint8Array;
  tafel: Tafel | null;
  modus: Modus | null;
  ebene: Ebene;
  /** Karte schon einmal selbst bewegt */
  bewegt: boolean;
  /** Eigene Zellen zu Beginn */
  anfang: number;
  /** Zeit läuft */
  laeuft: boolean;
}
export interface Hinweis {
  text: string;
  /** Beschriftungen von Knöpfen. Umrandet wird der erste, der gerade zu sehen ist. */
  knoepfe: RegExp[];
  /** Ort, den die Karte auf Wunsch zeigt */
  ort?: number;
}
export interface Schritt {
  titel: string;
  getan: (b: Blick) => boolean;
  hinweis: (b: Blick) => Hinweis;
}
const c = spiel.einfuehrung;
const TEMPO = /^Stufe 4,/;
const HEER = /^Heer/;
const ZU = /^(Schließen|Planung schließen)$/;
/** Wer die Planungsansicht offen hat, findet dort dasselbe. Am Handy liegt es hinter einem Schritt. */
const plant = (b: Blick, ...l: RegExp[]) => (b.tafel?.art === "planung" ? l : []);

export const eigeneZellen = (b: Pick<Blick, "k" | "a">) => {
  const ich = staatNr(b.k, b.a.ich.staat);
  let n = 0;
  for (let i = 0; i < b.k.n; i++) if (besitzVon(b.k, b.a, i) === ich) n++;
  return n;
};
export const gegnerVon = (k: Karte) => staatNr(k, c.gegner);
const imKrieg = (b: Blick) => b.seiten[gegnerVon(b.k)] === FEIND;
const armeen = (b: Blick) => Object.entries(b.a.armeen).map(([n, x]) => ({ id: Number(n), x }));
const vorne = (b: Blick) => armeen(b).filter(({ x }) => x.auftrag === "front");
/** Teil der Brigaden mit Frontauftrag, die schon an der Grenze stehen */
export function angekommen(b: Blick): number {
  const linie = new Set(Object.values(b.a.fronten).flatMap((f) => f.zellen));
  const ids = new Set(vorne(b).map(({ id }) => id));
  const l = Object.values(b.a.truppen).filter((t) => ids.has(t[T.armee] as number));
  const da = l.filter((t) => {
    const i = t[T.ort] as number;
    return linie.has(i) || b.k.nachbarn.subarray(i * 6, i * 6 + 6).some((m) => linie.has(m));
  });
  return l.length ? da.length / l.length : 0;
}
/** Die Armee, um die es geht: die vorn steht, sonst die erste */
const armeeKnopf = (b: Blick) => {
  const x = (vorne(b)[0] ?? armeen(b)[0])?.x;
  return new RegExp(`^${(x?.name ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
};
const amGrenzstrich = (b: Blick) => (Object.values(b.a.fronten)[0] ?? eigeneFronten(b).find((f) => f.gegner === gegnerVon(b.k)))?.zellen;
/** Die Zelle, die der Mitte aller am nächsten liegt. Die Reihenfolge in einer Front sagt darüber nichts. */
function mitte(k: Karte, l: readonly number[] | undefined): number | undefined {
  if (!l?.length) return undefined;
  const [b, o] = [breite, laenge].map((f) => l.reduce((s, i) => s + f(k, i), 0) / l.length) as [number, number];
  const weg = (i: number) => (breite(k, i) - b) ** 2 + (laenge(k, i) - o) ** 2;
  return l.reduce((x, y) => (weg(y) < weg(x) ? y : x));
}
const mitOrt = (h: Hinweis, ort: number | undefined): Hinweis => (ort === undefined ? h : { ...h, ort });
const zeitLaeuft = (b: Blick, text: string): Hinweis =>
  b.laeuft ? { text, knoepfe: [] } : { text: `${text} Lass dafür die Zeit laufen.`, knoepfe: [TEMPO] };
const genommen = (b: Blick) => eigeneZellen(b) - b.anfang;
/** Auch ein eben gegebener Befehl zählt. Bei angehaltener Zeit beginnt er erst mit der nächsten Stunde. */
const wirGreifenAn = (b: Blick) => vorne(b).some(({ x }) => x.los || x.pause || x.ab >= 0);

/** Plan zeichnen und ausführen. Gebraucht auch später, wenn ein Plan erfüllt ist und noch Gelände fehlt. */
function zeichnen(b: Blick): Hinweis {
  if (b.modus?.art === "zeichnen")
    return b.modus.zuege.length
      ? { text: "Passt die Linie? Dann übernimm sie.", knoepfe: [/^Übernehmen$/] }
      : mitOrt({ text: "Fahre im Land des Gegners an der Grenze entlang, ein Stück dahinter.", knoepfe: [] }, mitte(b.k, amGrenzstrich(b)));
  return {
    text: "Öffne die Armee und wähle „Angriffslinie“. Die Linie sagt, bis wohin sie vorrücken soll.",
    knoepfe: [...plant(b, /^Linie$/, /^Ziel$/), /^Angriffslinie$/, armeeKnopf(b), HEER, ZU],
  };
}
const ausfuehren = (b: Blick): Hinweis => ({
  text: "Führe den Plan aus. Mit mehr Vorbereitung greift die Armee stärker an, für die Einführung reicht es schon.",
  knoepfe: [/^Plan ausführen/, ...plant(b, /^Start$/), armeeKnopf(b), HEER, ZU],
});

export const SCHRITTE: readonly Schritt[] = [
  {
    titel: "Karte bewegen",
    getan: (b) => b.bewegt,
    hinweis: (b) => ({
      text: `Du führst ${nameVon(b.k, staatNr(b.k, c.wir))} gegen ${nameVon(b.k, gegnerVon(b.k))}. Zieh die Karte ein Stück und zoome mit zwei Fingern oder dem Mausrad.`,
      knoepfe: [],
    }),
  },
  {
    titel: "Front wählen",
    getan: (b) => vorne(b).length > 0,
    hinweis: (b) =>
      b.modus?.art === "front"
        ? b.modus.wahl
          ? { text: "Die gelbe Linie ist ihr Abschnitt. Übernimm ihn.", knoepfe: [/^Front übernehmen$/] }
          : mitOrt(
              { text: `Tippe auf die leuchtende Grenze zu ${nameVon(b.k, gegnerVon(b.k))}.`, knoepfe: [] },
              mitte(b.k, amGrenzstrich(b)),
            )
        : {
            text: "Deine Armeen warten im Hinterland. Öffne „Heer“, dann eine Armee, und gib ihr eine Front.",
            knoepfe: [/^Front wählen$/, armeeKnopf(b), HEER, ZU],
          },
  },
  {
    titel: "Angriffslinie zeichnen",
    getan: (b) => vorne(b).some(({ x }) => zieleVon(x).length > 0),
    hinweis: (b) => {
      const da = angekommen(b);
      return da < c.vornAb && b.modus?.art !== "zeichnen"
        ? zeitLaeuft(b, `Die Truppe marschiert zur Grenze, ${Math.round(da * 100)} % sind schon da.`)
        : zeichnen(b);
    },
  },
  { titel: "Plan ausführen", getan: wirGreifenAn, hinweis: ausfuehren },
  {
    titel: "Gefecht ansehen",
    getan: (b) => (b.tafel?.art === "gefecht" || b.tafel?.art === "kampf") && !!b.a.gefechte[b.tafel.zelle],
    hinweis: (b) => {
      const l = Object.entries(b.a.gefechte);
      const unser = l.find(([, g]) => g[G.angriff]) ?? l[0];
      if (unser)
        return {
          text: "Ein Punkt auf der Karte zeigt ein Gefecht: grün läuft gut, rot schlecht. Halte die Zeit an und tippe ihn an.",
          knoepfe: b.laeuft ? [/^Pause$/] : b.tafel && (b.tafel.art === "planung" || !nurLeiste(b.tafel)) ? [ZU] : [],
          ort: Number(unser[0]),
        };
      if (!wirGreifenAn(b)) return vorne(b).some(({ x }) => zieleVon(x).length > 0) ? ausfuehren(b) : zeichnen(b);
      return zeitLaeuft(b, "Die Armee rückt vor. Sobald sie auf den Gegner trifft, erscheint ein Punkt.");
    },
  },
  {
    titel: "Nachschub ansehen",
    getan: (b) => b.ebene === "nachschub",
    hinweis: () => ({
      text: "Ohne Nachschub bleibt jeder Angriff liegen. Schalte die Karte auf „Nachschub“ um.",
      knoepfe: [/^Nachschub$/, /^Karte$/, ZU],
    }),
  },
  {
    titel: "Gelände gewinnen",
    getan: (b) => genommen(b) >= c.gelaende,
    hinweis: (b) => {
      if (!wirGreifenAn(b)) return vorne(b).some(({ x }) => zieleVon(x).length > 0) ? ausfuehren(b) : zeichnen(b);
      return zeitLaeuft(b, `Erobertes Land ist schraffiert. Es fehlen noch ${Math.max(1, c.gelaende - genommen(b))} Zellen.`);
    },
  },
  {
    titel: "Frieden schließen",
    getan: (b) => !imKrieg(b),
    hinweis: (b) => {
      const gegner = gegnerVon(b.k);
      if (b.a.angebote.some((g) => g.an === gegner && g.art === "frieden"))
        return zeitLaeuft(b, `${nameVon(b.k, gegner)} überlegt, höchstens ein paar Tage.`);
      if (b.tafel?.art === "frieden")
        return {
          text: "So bleibt jedem, was er gerade hält. Die Karte zeigt die neue Grenze. Schick den Vertrag ab.",
          knoepfe: [/^Annehmen$/, /^Vertrag anbieten$/],
        };
      return {
        text: "Genug gewonnen. Unter „Außenpolitik“ bietest du Frieden an.",
        knoepfe: [/^Bedingungen ansehen$/, /^Frieden aushandeln$/, /^Außenpolitik/, ZU],
      };
    },
  },
];
/** Der nächste offene Schritt ab `ab`. Endet der Krieg früher, ist die Einführung vorbei. */
export function weiter(ab: number, b: Blick): number {
  let n = ab;
  while (n < SCHRITTE.length && SCHRITTE[n]?.getan(b)) n++;
  return n > 1 && n < SCHRITTE.length && !imKrieg(b) ? SCHRITTE.length : n;
}
