/** Vorschläge des Stabs: berechnen, zeigen, annehmen, ausblenden. */
import { useMemo, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import { angriffAuf, schwachstellen } from "./schwachstellen.ts";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Zeichen } from "./teile.tsx";
import { type Vorschlag, vorschlaege } from "./vorschlaege.ts";
import { welt } from "./welt.ts";

/** Rechnet einmal am Spieltag neu und immer, wenn sich an Aufträgen oder Kesseln etwas ändert */
export function useRat(k: Karte | null, a: Ansicht, seiten: Uint8Array | null): [readonly Vorschlag[], (id: string) => void] {
  // Ausgeblendetes je Vorschlag bis zu dieser Spielstunde. Gilt für diesen Besuch.
  const [aus, setze] = useState<Readonly<Record<string, number>>>({});
  const jetzt = a.zeit.stunde;
  const befehle = Object.entries(a.armeen)
    .map(([n, x]) => [n, x.auftrag, x.ziel, x.art, x.front, Number(x.los), Math.min(0, x.ab), Math.min(0, x.fertig), x.entsetzt].join())
    .join(";");
  const kessel = Object.entries(a.kessel)
    .map(([n, x]) => `${n},${x.ausbruch}`)
    .join(";");
  const einsaetze = Object.entries(a.operationen)
    .map(
      ([n, x]) =>
        `${n}:${x.bis}:${[...x.gaeste, ...x.phasen.flatMap((p) => [p.armeen, p.einsaetze.map((e) => e.id)])].map((l) => l.join()).join("/")}`,
    )
    .join(";");
  // Wen man selbst führt und wer davon fertig ist
  const vonHand = Object.entries(a.truppen)
    .flatMap(([n, t]) => (t[T.hand] ? [`${n},${(t[T.ziel] as number) >= 0}`] : []))
    .join(";");
  // biome-ignore lint/correctness/useExhaustiveDependencies: Truppen und Gelände ändern sich stündlich, einmal am Tag genügt
  const rat = useMemo(
    () => (k && seiten ? vorschlaege({ k, a, seiten }, new Set(Object.keys(aus).filter((id) => (aus[id] as number) > jetzt))) : []),
    [k, seiten, aus, befehle, kessel, einsaetze, vonHand, Math.floor(jetzt / 24), a.heer?.vertretung],
  );
  return [rat, (id) => setze({ ...aus, [id]: jetzt + spiel.vorschlaege.ausblendenTage * 24 })];
}

export function sieh(s: Steuerung, v: Vorschlag) {
  if ("tafel" in v.sieh) s.oeffne(v.sieh.tafel);
  else s.frage(v.sieh.modus);
  // Einzelne Zellen und die Pfeile dazu erkennt man nur aus der Nähe
  s.zeige(v.zelle, v.art === "schwach" ? 0.1 : undefined);
}
/** Seit dem Vorschlag können Stunden vergangen sein: Angegriffen wird nur, wenn die Stelle jetzt noch schwach ist, und mit denen, die jetzt da sind */
export async function greifeAn(s: Steuerung, zelle: number): Promise<boolean> {
  const x = schwachstellen(s, 1, (i) => i !== zelle)[0];
  if (!x) {
    welt.hinweis("Die Lage hat sich geändert: Diese Stelle ist nicht mehr schwach genug.", false);
    return false;
  }
  for (const y of angriffAuf(zelle, x.vorn, x.helfer)) if (!(await welt.tu(y)).ok) return false;
  welt.hinweis("Befehl erteilt.");
  return true;
}
async function uebernimm(s: Steuerung, v: Vorschlag) {
  if (v.art === "schwach") {
    await greifeAn(s, v.zelle);
    return;
  }
  for (const x of v.aktionen) if (!(await welt.tu(x)).ok) return;
  welt.hinweis("Befehl erteilt.");
}

export function Vorschlagsliste({ s }: { s: Steuerung }) {
  if (!s.rat.length) return null;
  return (
    <section className="stab">
      <h3>Vorschläge des Stabs</h3>
      <ul>
        {s.rat.map((v) => (
          <li key={v.id} data-anlass={v.art}>
            <div className="stabkopf">
              <strong>{v.titel}</strong>
              <button type="button" className="rund" aria-label={`Ausblenden: ${v.titel}`} onClick={() => s.blendeAus(v.id)}>
                <Zeichen n="zu" g={16} />
              </button>
            </div>
            <p>{v.text}</p>
            <div className="reihe">
              <Knopf art="haupt" tu={() => uebernimm(s, v)}>
                {v.knopf}
              </Knopf>
              <Knopf tu={() => sieh(s, v)}>Ansehen</Knopf>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
