/** Vorschläge des Stabs: berechnen, zeigen, annehmen, ausblenden. */
import { useMemo, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: Truppen und Gelände ändern sich stündlich, einmal am Tag genügt
  const rat = useMemo(
    () => (k && seiten ? vorschlaege({ k, a, seiten }, new Set(Object.keys(aus).filter((id) => (aus[id] as number) > jetzt))) : []),
    [k, seiten, aus, befehle, kessel, einsaetze, Math.floor(jetzt / 24), a.heer?.vertretung],
  );
  return [rat, (id) => setze({ ...aus, [id]: jetzt + spiel.vorschlaege.ausblendenTage * 24 })];
}

export function sieh(s: Steuerung, v: Vorschlag) {
  if ("tafel" in v.sieh) s.oeffne(v.sieh.tafel);
  else s.frage(v.sieh.modus);
  s.zeige(v.zelle);
}
async function uebernimm(v: Vorschlag) {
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
              <Knopf art="haupt" tu={() => uebernimm(v)}>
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
