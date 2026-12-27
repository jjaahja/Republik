/** Kurze Auskunft neben dem Mauszeiger: was dieses Zeichen auf der Karte bedeutet, ohne Klick. */
import { type RefObject, useEffect, useImperativeHandle, useMemo, useState } from "react";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { zahl } from "./format.ts";
import type { Marke, Schwebe } from "./globus/globus.ts";
import type { Gefechtsgruppe, Weg } from "./globus/zeichen.ts";
import { bildwege, marschbild, marschtext, type Marschwunsch } from "./truppenlage.ts";
import { ICH, wo } from "./lage.ts";
import { brigaden } from "./Verband.tsx";

/** zieht: Gewählte Verbände werden gerade auf die Karte gezogen, dann zählt nur ihr Ziel */
export type Zeiger = { zeige: (x: Schwebe | null, zieht?: boolean) => void };
/** Hält ihren Stand selbst, damit nicht bei jeder Mausbewegung das ganze Spiel neu rechnet */
export function Kurzinfo({
  ref,
  k,
  a,
  seiten,
  hand,
  fragt,
  zeigeWege,
}: {
  ref: RefObject<Zeiger | null>;
  k: Karte;
  a: Ansicht;
  seiten: Uint8Array;
  /** Gewählte Brigaden: Über jedem Ziel steht, was der Befehl dorthin brächte */
  hand: { ids: number[]; w: Marschwunsch } | null;
  /** Die Karte fragt gerade nach dem Ziel, dann befiehlt schon der einfache Klick */
  fragt: boolean;
  zeigeWege: (l: Weg[]) => void;
}) {
  const [stand, setze] = useState<{ x: Schwebe; zieht: boolean } | null>(null);
  useImperativeHandle(ref, () => ({ zeige: (x, zieht = false) => setze(x && { x, zieht }) }), []);
  const x = stand?.x;
  const zieht = !!stand?.zieht;
  // Über eigenen Schildern bleibt die Auskunft, wer dort steht, außer die Karte fragt gerade nach einem Ziel
  const ziel = hand && x && x.zelle >= 0 && !x.marke?.gewaehlt && (fragt || zieht || x.marke?.seite !== ICH) ? x.zelle : -1;
  const ids = hand?.ids.join() ?? "";
  const wunsch = JSON.stringify(hand?.w ?? {});
  // biome-ignore lint/correctness/useExhaustiveDependencies: Das Bild ändert sich nur mit diesen Teilen der Ansicht
  const bild = useMemo(
    () => (ziel >= 0 && hand ? marschbild({ k, a, seiten }, hand.ids, ziel, hand.w) : null),
    [k, seiten, a.truppen, a.fremde, a.besitz, a.zeit.stunde, ziel, ids, wunsch],
  );
  useEffect(() => {
    zeigeWege(bild ? bildwege(k, bild) : []);
  }, [k, bild, zeigeWege]);
  useEffect(() => () => zeigeWege([]), [zeigeWege]);
  if (!x) return null;
  const zeilen =
    bild && hand ? marschtext({ k, a }, bild, hand.w) : x.gefecht ? gefecht(k, a, x.gefecht) : x.marke ? marke(k, a, x.marke) : [];
  if (bild && x.gefecht) zeilen.push(`Hier wird gekämpft, Aussicht für uns ${x.gefecht.stand} %`);
  if (!zeilen.length) return null;
  const [titel, ...rest] = zeilen;
  const wie =
    !bild || bild.grund || zieht
      ? ""
      : fragt
        ? "Klick befiehlt"
        : `Rechtsklick befiehlt${bild.feind && bild.alle > 1 ? ", mit Alt alle zugleich" : ""}`;
  // Unter dem Zeichen, am unteren Rand darüber. Beim Ziehen immer darüber, sonst läge der Finger davor.
  const oben = zieht ? x.y > 190 : x.y > innerHeight * 0.6;
  return (
    <div
      className="kurzinfo"
      role="tooltip"
      style={{
        left: Math.min(innerWidth - 150, Math.max(150, x.x)),
        top: x.y + (oben ? -26 : 26),
        translate: oben ? "-50% -100%" : "-50%",
      }}
    >
      <strong>{titel}</strong>
      {rest.map((z) => (
        <span key={z}>{z}</span>
      ))}
      {wie && <small>{wie}</small>}
    </div>
  );
}
const dauer = (h: number) => (h < 48 ? (h === 1 ? "1 Stunde" : `${h} Stunden`) : `${Math.round(h / 24)} Tagen`);
function gefecht(k: Karte, a: Ansicht, g: Gefechtsgruppe): string[] {
  const x = a.gefechte[g.zelle];
  if (!x) return [];
  const trend = g.trend > 0 ? ", wird besser" : g.trend < 0 ? ", wird schlechter" : "";
  const aussicht = `Aussicht für uns ${g.stand} %${trend}`;
  if (g.zahl > 1) return [`${g.zahl} Gefechte bei ${wo(k, g.zelle)}`, aussicht, "Näher heran zeigt sie einzeln"];
  const seit = a.zeit.stunde - (x[G.seit] as number);
  return [
    `${x[G.angriff] ? "Unser Angriff auf" : "Angriff des Gegners auf"} ${wo(k, g.zelle)}`,
    aussicht,
    `Wir ${x[G.wir]}, Gegner etwa ${brigaden(x[G.sie] as number)}`,
    seit > 0 ? `Seit ${dauer(seit)}` : "Hat gerade begonnen",
  ];
}
function marke(k: Karte, a: Ansicht, m: Marke): string[] {
  const staerke = `${m.geschaetzt ? "Etwa " : ""}${brigaden(m.brigaden)}, ${zahl(m.soldaten)} Soldaten`;
  const orga = m.orga >= 0 ? [`Kampffähigkeit ${Math.round(m.orga)} %${m.kampf ? ", im Gefecht" : ""}`] : m.kampf ? ["Im Gefecht"] : [];
  if (m.seite === ICH) {
    const armeen = new Set(m.ids.map((n) => a.truppen[n]?.[T.armee]).filter(Boolean));
    const name = armeen.size > 1 ? `${armeen.size} Armeen` : (a.armeen[m.armee]?.name ?? "Ohne Armee");
    return [`${name} bei ${wo(k, m.zelle)}`, staerke, ...orga];
  }
  const alt = m.alter >= 1 ? [`Zuletzt gesehen vor ${dauer(Math.round(m.alter) * 24)}`] : [];
  return [
    `${k.staaten[m.staat]?.name ?? "Unbekannt"} bei ${wo(k, m.zelle)}`,
    staerke,
    ...orga,
    ...alt,
    ...(m.fern ? ["Nur aus der Ferne gemeldet"] : []),
  ];
}
