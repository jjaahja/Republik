/** Aufklärungssatelliten stören und abschießen. Was sie sehen, steht in dienste.ts. */
import { SATELLITEN, SATELLITENABWEHR } from "../shared/atommaechte.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { r4, Spielfehler, streu } from "./basis.ts";
import { menschlich, verkuende } from "./diplomatie.ts";
import type { Lage } from "./lage.ts";
import { S_SATELLIT, type StaatLage } from "./zustand.ts";

/** Täglich: Verlorene Satelliten werden langsam ersetzt */
export function satellitentag(l: Lage, s: number) {
  const st = l.staat(s);
  if (st.satelliten < 100) st.satelliten = r4(Math.min(100, st.satelliten + l.r.c.satelliten.ersatzAmTag));
}
export const kannAbschiessen = (l: Lage, s: number) => SATELLITENABWEHR.includes(l.r.k.staaten[s]?.id ?? "");

export function satellitenbefehl(l: Lage, ich: number, st: StaatLage, a: Aktion): string | undefined {
  const { z, r } = l;
  const c = r.c.satelliten;
  if (a.typ !== "satellit.stoeren" && a.typ !== "satellit.abschiessen") return;
  const g = a.gegen;
  if (g >= l.S || g === ich || !(r.satelliten[g] as number)) throw new Spielfehler("Dieser Staat hat keine Aufklärungssatelliten.");
  if (l.freund[ich * l.S + g]) throw new Spielfehler("Verbündete greift ihr nicht an.");
  if (st.satBereit > z.stunde) throw new Spielfehler(`Das geht erst wieder in ${Math.ceil((st.satBereit - z.stunde) / 24)} Tagen.`);
  if (a.typ === "satellit.stoeren") {
    if ((r.satelliten[ich] as number) < c.stoerenAb) throw new Spielfehler("Dafür fehlt euch die Technik.");
    if (l.stoerung(g, S_SATELLIT)) throw new Spielfehler("Diese Satelliten sind schon gestört.");
    z.stoerungen.push({ id: ++z.zaehler, von: ich, an: g, art: S_SATELLIT, kraft: 1, bis: z.stunde + c.stoerenStunden, erkannt: true });
    st.satBereit = z.stunde + c.stoerenPauseTage * 24;
    l.melde(g, "diplomatie", `${l.name(ich)} stört unsere Satelliten. Sie liefern vorerst keine Bilder.`);
    return `Die Satelliten von ${l.name(g)} sind für ${c.stoerenStunden} Stunden blind.`;
  }
  if (!kannAbschiessen(l, ich)) throw new Spielfehler("Euer Staat kann keine Satelliten abschießen.");
  if (!l.verfeindet(ich, g)) throw new Spielfehler(`Mit ${l.name(g)} seid ihr nicht im Krieg.`);
  const opfer = l.staat(g);
  if (opfer.satelliten < 5) throw new Spielfehler("Dort ist nichts mehr zu treffen.");
  opfer.satelliten = r4(opfer.satelliten * (1 - c.abschussAnteil));
  // Trümmer unterscheiden nicht, wem ein Satellit gehört
  for (let s = 0; s < l.S; s++) l.staat(s).satelliten = r4(l.staat(s).satelliten * (1 - c.truemmer));
  st.satBereit = z.stunde + c.abschussPauseTage * 24;
  verkuende(l, `${l.name(ich)} schießt Satelliten von ${l.name(g)} ab. Trümmer gefährden die Satelliten aller Staaten.`, [ich, g]);
  const sauer: number[] = [];
  for (let s = 0; s < l.S; s++) {
    if (s === ich || l.staat(s).kapituliert || menschlich(l, s) || l.freund[s * l.S + ich]) continue;
    if (streu(s, ich, z.seed) >= c.empoerung || z.sanktionen.some((x) => x[0] === s && x[1] === ich)) continue;
    sauer.push(s);
  }
  if (sauer.length) {
    z.sanktionen = [...z.sanktionen, ...sauer.map((s): [number, number, number, number] => [s, ich, 1, 0])];
    l.melde(ich, "diplomatie", `${sauer.length} Staaten verkaufen uns wegen des Abschusses keine Technik mehr.`);
  }
  return;
}
/** Wie viele Satelliten hat jeder Staat zu Beginn? */
export const satellitenListe = (ids: readonly string[]) => ids.map((id) => SATELLITEN[id] ?? 0);
