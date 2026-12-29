/** Gemeinsame Typen der Tafeln: was offen ist, was gerade auf der Karte gewählt wird, was Tafeln auslösen dürfen. */
import type { Karte } from "../shared/karte.ts";
import { E_SEE } from "../shared/operationen.ts";
import type { Vertrag } from "../shared/vertrag.ts";
import type { Ansicht } from "../sim/index.ts";
import type { Frontwahl } from "./frontlage.ts";
import { T } from "../sim/sichtfelder.ts";
import type { Besuch } from "./besuch.ts";
import type { Entwurf } from "./einsatzlage.ts";
import type { Marschwunsch } from "./truppenlage.ts";
import type { Griff } from "./planung.ts";
import type { Vorschlag } from "./vorschlaege.ts";

export type Tafel =
  | { art: "ort"; zelle: number }
  | { art: "armee"; id: number }
  | { art: "gruppe"; id: number }
  /** In der Armeeleiste gewählt. Dazu gehört keine Tafel, die Karte bleibt frei. */
  | { art: "armeen"; ids: number[] }
  /** Einzelne Brigaden, von Hand geführt. ziel: Der Stab schlägt vor, mit ihnen diese Zelle anzugreifen */
  | { art: "auswahl"; ids: number[]; ziel?: number }
  /** Dieselben auf der Karte gewählt, nur mit der Leiste unten. stapel: aufgefächertes Schild, daraus wählt man einzelne */
  | { art: "truppen"; ids: number[]; stapel?: number[] }
  /** Gefecht auf der Karte angetippt, nur mit der Leiste unten */
  | { art: "kampf"; zelle: number }
  /** Alle laufenden Gefechte. gruppe: nur diese Armeegruppe, zelle: das gerade gewählte */
  | { art: "gefechte"; gruppe?: number; zelle?: number }
  /** Laufendes Gefecht um diese Zelle, sonst das jüngste dort. id: ein bestimmtes, auch beendetes */
  | { art: "gefecht"; zelle: number; id?: number }
  /** Artillerie auf eine Stelle zusammenziehen, diese Armeen sind vorausgewählt */
  | { art: "feuer"; zelle: number; armeen: number[] }
  | { art: "plan"; armeen: number[] }
  | Planungstafel
  | { art: "heer" }
  /** Operation in Phasen, eine davon aufgeklappt */
  | { art: "operation"; id: number; phase?: number }
  /** Einsatz von Luftwaffe, Fernwaffen oder Flotte in einer Phase. einsatz 0: noch nicht eingeplant */
  | Einsatztafel
  /** Auswertung eines Angriffs */
  | { art: "auswertung"; id: number }
  | { art: "kessel"; id: number }
  | { art: "luft" }
  /** Luftzone mit allem, was darin fliegt */
  | { art: "zone"; zone: number }
  | { art: "geschwader"; ids: number[] }
  | { art: "batterie"; id: number }
  /** Fernschlag auf einen Ort planen */
  | { art: "schlag"; zelle: number }
  | { art: "see" }
  | { art: "seezone"; zone: number }
  | { art: "flotte"; ids: number[] }
  | { art: "ruestung" }
  | { art: "aussen"; teil?: "dienste" }
  /** Friedensvertrag: Entwurf an diesen Staat, oder mit `angebot` das vorliegende Angebot */
  | { art: "frieden"; mit: number; v: Vertrag; angebot?: number }
  | { art: "meldungen" }
  /** Was seit dem letzten Besuch geschah */
  | { art: "lage" };
/** Planungsansicht über der freien Karte */
export interface Planungstafel {
  art: "planung";
  /** Aktive Gruppe, siehe Plangruppe */
  gruppe: number;
  /** Nur diese Armeen der Gruppe, leer: alle */
  nur?: number[];
  /** Ausgeblendete Gruppen */
  aus?: number[];
  /** Angetipptes Ziel */
  ziel?: number;
  /** Zeigt, wo sich ein Angriff lohnt */
  lohnt?: boolean;
  /** Gilt der Variante statt dem Plan */
  variante?: boolean;
}
/** Zu einer anderen Gruppe wechseln: Sie wird sichtbar, die Art der Ansicht bleibt */
export const andereGruppe = ({ variante, lohnt, aus = [] }: Planungstafel, gruppe: number): Planungstafel => ({
  art: "planung",
  gruppe,
  aus: aus.filter((x) => x !== gruppe),
  ...(variante ? { variante } : {}),
  ...(lohnt ? { lohnt } : {}),
});
export interface Einsatztafel {
  art: "einsatz";
  operation: number;
  phase: number;
  einsatz: number;
  entwurf: Entwurf;
}
/** Der nächste Fingertipp auf die Karte beantwortet diese Frage. Danach erscheint wieder die offene Tafel. */
export type Modus =
  | { art: "reserve"; armeen: number[] }
  /** Front antippen, entlangfahren oder an den Enden kürzen. dazu: Wer dort schon steht, teilt mit */
  | { art: "front"; armeen: number[]; wahl: Frontwahl | null; dazu: boolean }
  /** Grenze zwischen zwei Armeen derselben Front */
  | { art: "grenze"; armeen: [number, number]; zelle: number | null }
  /** Angriffslinie, Stoßkeil oder Rückfalllinie. Jeder Zug lässt sich zurücknehmen */
  | { art: "zeichnen"; was: "linie" | "keil" | "rueckfall"; armeen: number[]; zuege: number[][]; dazu: boolean; ausbau: boolean }
  /** see: Das Ziel ist eine Küste, gelandet wird vom Meer aus */
  | { art: "ziel"; armeen: number[]; vorschau: number | null; see?: boolean }
  /** Abschnitt, hinter dem die Eingreifreserve wartet */
  | { art: "eingreif"; armeen: number[] }
  /** Stelle für zusammengezogenes Feuer, plan: nur für das Vorbereitungsfeuer */
  | { art: "feuer"; armeen: number[]; plan?: boolean }
  /** Treffpunkt zweier Armeen hinter dem Gegner */
  | { art: "zange"; armeen: [number, number] }
  /** vorschau: Ziel, das noch bestätigt wird */
  | ({ art: "marsch"; brigaden: number[]; dann: boolean; vorschau?: number | null } & Omit<Marschwunsch, "dann">)
  | { art: "stuetzen"; brigaden: number[] }
  | { art: "waehlen"; ids: number[] }
  /** Zone für diese Geschwader */
  | { art: "luftzone"; ids: number[]; auftrag: number }
  /** `hub`: nur Hubschrauber, die auch in Städten landen */
  | { art: "flugplatz"; ids: number[]; hub: boolean }
  /** Batterien verlegen (stellung) oder aus dem Lager aufstellen (typ: 0 mittel, 1 weit) */
  | { art: "abwehr"; stellung: number; typ: number; zahl: number }
  | { art: "schlagziel" }
  /** Zone oder Ziel für den Einsatz in der offenen Tafel */
  | { art: "einsatz"; tafel: Einsatztafel }
  /** Regionen für den offenen Friedensvertrag */
  | { art: "regionen" }
  /** Seezone für diese Flotten */
  | { art: "seezone"; ids: number[]; auftrag: number }
  | { art: "hafen"; ids: number[] }
  /** Planungsansicht: Der nächste Tipp versetzt, was an diesem Griff hängt */
  | { art: "versetzen"; griff: Griff };

const LUFT = ["luftzone", "flugplatz", "abwehr", "schlagziel", "luft", "zone", "geschwader", "batterie", "schlag"];
const SEE = ["seezone", "hafen", "see", "flotte"];
/** Tafeln und Fragen zum Luft- und Seekrieg bringen ihre Ebene mit. Eine Frage auf der Karte geht vor. */
export function ebeneVon(tafel: Tafel | null, modus: Modus | null): "luft" | "see" | null {
  const da = modus ?? tafel;
  if (da?.art === "einsatz") return ("tafel" in da ? da.tafel : da).entwurf.art === E_SEE ? "see" : "luft";
  const art = da?.art ?? "";
  return LUFT.includes(art) ? "luft" : SEE.includes(art) ? "see" : null;
}

export interface Steuerung {
  k: Karte;
  a: Ansicht;
  /** Je Staat: 0 neutral, 1 ich, 2 Freund, 3 Feind */
  seiten: Uint8Array;
  oeffne: (t: Tafel | null) => void;
  frage: (m: Modus) => void;
  /** Vorschläge des Stabs, die dringendsten zuerst */
  rat: readonly Vorschlag[];
  blendeAus: (id: string) => void;
  /** Stand beim letzten Besuch, solange es einen gibt */
  besuch: Besuch | null;
  /** Karte zu einer Zelle bewegen */
  zeige: (zelle: number, hoehe?: number) => void;
  zeigeStaat: (staat: number) => void;
  zeigeSee: (zone: number) => void;
}
/** Zu diesen Tafeln gehört nur eine Leiste am unteren Rand, die Karte bleibt frei */
export const nurLeiste = (t: Tafel | null) => t?.art === "armeen" || t?.art === "truppen" || t?.art === "kampf" || t?.art === "planung";
/** Von Hand gewählte Brigaden, die es noch gibt */
export const handwahl = (tafel: Tafel | null, a: Pick<Ansicht, "truppen">): number[] =>
  tafel?.art === "auswahl" || tafel?.art === "truppen" ? tafel.ids.filter((n) => a.truppen[n]) : [];
/** Eigene Armeen, um die es gerade geht */
export function armeenIm(tafel: Tafel | null, modus: Modus | null, a: Pick<Ansicht, "armeen" | "operationen" | "partner">): number[] {
  if (modus && "armeen" in modus) return modus.armeen;
  if ((modus && modus.art !== "versetzen") || !tafel) return [];
  if (tafel.art === "planung") {
    const alle = Object.entries(a.armeen).flatMap(([n, x]) =>
      (tafel.gruppe < 0 ? Number(n) === -tafel.gruppe : tafel.gruppe > 0 && x.gruppe === tafel.gruppe) ? [Number(n)] : [],
    );
    const nur = alle.filter((n) => tafel.nur?.includes(n));
    return nur.length ? nur : alle;
  }
  if (tafel.art === "armee") return tafel.id ? [tafel.id] : [];
  if (tafel.art === "armeen") return tafel.ids.filter((n) => a.armeen[n]);
  if (tafel.art === "plan" || tafel.art === "feuer") return tafel.armeen;
  if (tafel.art === "operation" || tafel.art === "einsatz")
    return (a.operationen[tafel.art === "einsatz" ? tafel.operation : tafel.id]?.phasen ?? [])
      .filter((_, nr) => tafel.phase === undefined || tafel.phase === nr)
      .flatMap((p) => p.armeen)
      .filter((n) => a.armeen[n] || a.partner[n]);
  if (tafel.art === "gruppe")
    return Object.entries(a.armeen)
      .filter(([, x]) => x.gruppe === tafel.id)
      .map(([n]) => Number(n));
  return [];
}
/** Eigene Brigaden, die auf der Karte hervortreten */
export function brigadenIm(
  tafel: Tafel | null,
  modus: Modus | null,
  a: Pick<Ansicht, "armeen" | "truppen" | "operationen" | "partner">,
): ReadonlySet<number> {
  if (modus?.art === "waehlen") return new Set(modus.ids);
  if (modus && "brigaden" in modus) return new Set(modus.brigaden);
  if (!modus && (tafel?.art === "auswahl" || tafel?.art === "truppen")) return new Set(tafel.ids);
  const l = new Set(armeenIm(tafel, modus, a));
  if (!l.size) return new Set();
  return new Set(
    Object.entries(a.truppen)
      .filter(([, t]) => l.has(t[T.armee] as number))
      .map(([n]) => Number(n)),
  );
}
