/** Kurze Auskunft neben dem Mauszeiger: was dieses Zeichen auf der Karte bedeutet, ohne Klick. */
import { type RefObject, useImperativeHandle, useState } from "react";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { zahl } from "./format.ts";
import type { Marke, Schwebe } from "./globus/globus.ts";
import type { Gefechtsgruppe } from "./globus/zeichen.ts";
import { ICH, wo } from "./lage.ts";
import { brigaden } from "./Verband.tsx";

export type Zeiger = { zeige: (x: Schwebe | null) => void };
/** Hält ihren Stand selbst, damit nicht bei jeder Mausbewegung das ganze Spiel neu rechnet */
export function Kurzinfo({ ref, k, a }: { ref: RefObject<Zeiger | null>; k: Karte; a: Ansicht }) {
  const [x, setze] = useState<Schwebe | null>(null);
  useImperativeHandle(ref, () => ({ zeige: setze }), []);
  if (!x) return null;
  const zeilen = x.gefecht ? gefecht(k, a, x.gefecht) : x.marke ? marke(k, a, x.marke) : [];
  if (!zeilen.length) return null;
  const [titel, ...rest] = zeilen;
  // Unter dem Zeichen, am unteren Rand darüber
  const oben = x.y > innerHeight * 0.6;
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
