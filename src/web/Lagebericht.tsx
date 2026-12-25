/** Lagebericht: was seit dem letzten Besuch geschehen ist und wo du gebraucht wirst. */
import { type RefObject, useEffect, useRef, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { ANGEBOT, Meldungsliste } from "./Aussen.tsx";
import { drohungenGegen } from "./Dienste.tsx";
import { datumKurz, zahl } from "./format.ts";
import { type Besuch, langeWeg, leseBesuch, standVon, wichtigeMeldungen } from "./besuch.ts";
import { nameVon, staatNr } from "./lage.ts";
import { spieldatum } from "./spieldatum.ts";
import { sieh } from "./Stab.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Kopf, Wert } from "./teile.tsx";

const fach = (partie: string) => `besuch/${partie}`;
function lies(partie: string) {
  try {
    return localStorage.getItem(fach(partie));
  } catch {
    return null;
  }
}
/**
 * Merkt sich beim Weggehen den Stand und vergleicht beim Zurückkommen. Liefert den Stand des letzten Besuchs
 * und ruft `zeige`, wenn seitdem genug Spielzeit vergangen ist. Die Einführung hat keine Partie und merkt sich nichts.
 */
export function useBesuch(partie: string | null, k: Karte | null, a: Ansicht, abend: boolean, zeige: () => void): Besuch | null {
  const [alt, setze] = useState<Besuch | null>(null);
  const neu = useRef({ partie, k, a, abend, zeige });
  neu.current = { partie, k, a, abend, zeige };
  /** Bis zu dieser Browserzeit gilt der Spieler als gerade zurückgekommen */
  const zurueck: RefObject<number> = useRef(0);
  const vergleiche = useRef(() => {});
  vergleiche.current = () => {
    const x = neu.current;
    const jetzt = x.k && x.partie !== null ? standVon(x.k, x.a) : null;
    if (!jetzt || x.partie === null) return;
    const davor = leseBesuch(lies(x.partie), jetzt);
    setze((y) => davor ?? y ?? jetzt);
    if (davor && langeWeg(davor, jetzt.stunde, x.abend)) {
      zurueck.current = 0;
      x.zeige();
    }
  };
  const da = !!k && !!a.heer;
  const staat = a.ich.staat;
  useEffect(() => {
    if (!da || partie === null || !staat) return;
    vergleiche.current();
    const merke = () => {
      const x = neu.current;
      const stand = x.k && standVon(x.k, x.a);
      if (!stand) return;
      try {
        localStorage.setItem(fach(partie), JSON.stringify(stand));
      } catch {
        // Ohne Speicher gibt es keinen Vergleich
      }
    };
    const wechsel = () => {
      if (document.hidden) merke();
      else {
        zurueck.current = Date.now() + 10_000;
        vergleiche.current();
      }
    };
    document.addEventListener("visibilitychange", wechsel);
    addEventListener("pagehide", merke);
    return () => {
      document.removeEventListener("visibilitychange", wechsel);
      removeEventListener("pagehide", merke);
      merke();
    };
  }, [da, partie, staat]);
  // Nach dem Zurückkommen trifft der neue Stand oft erst mit der nächsten Nachricht ein
  const { stunde } = a.zeit;
  useEffect(() => {
    if (stunde >= 0 && Date.now() < zurueck.current) vergleiche.current();
  }, [stunde]);
  return alt;
}

function Stelle({ titel, text, tu }: { titel: string; text: string; tu: () => void }) {
  return (
    <li>
      <button type="button" onClick={tu}>
        <strong>{titel}</strong>
        <span>{text}</span>
      </button>
    </li>
  );
}

export function Lagebericht({ s }: { s: Steuerung }) {
  const { a, k, besuch } = s;
  const jetzt = standVon(k, a);
  if (!besuch || !jetzt) return <Kopf titel="Lagebericht" zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "meldungen" })} />;
  const ich = staatNr(k, a.ich.staat);
  const d = spieldatum(a.zeit.start, besuch.stunde);
  const dauer = jetzt.stunde - besuch.stunde;
  const [land, gefallen] = [jetzt.zellen - besuch.zellen, jetzt.gefallen - besuch.gefallen];
  const neues = wichtigeMeldungen(a, besuch);
  const stellen = [
    ...(drohungenGegen(a, ich) > 0
      ? [
          {
            titel: "Ihr werdet mit Atomwaffen bedroht",
            text: "Ansehen und entscheiden",
            tu: () => s.oeffne({ art: "aussen", teil: "dienste" }),
          },
        ]
      : []),
    ...a.angebote
      .filter((g) => g.an === ich)
      .map((g) => ({
        titel: `${nameVon(k, g.von)}: ${ANGEBOT[g.art]}`,
        text: "Wartet auf eine Antwort",
        tu: () => (g.vertrag ? s.oeffne({ art: "frieden", mit: g.von, v: g.vertrag, angebot: g.id }) : s.oeffne({ art: "aussen" })),
      })),
    ...s.rat.map((v) => ({ titel: v.titel, text: v.text, tu: () => sieh(s, v) })),
  ].slice(0, spiel.lagebericht.stellen);
  return (
    <>
      <Kopf titel="Lagebericht" zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "meldungen" })} />
      <p>
        Seit deinem letzten Blick am {datumKurz(d)}{" "}
        {dauer < 1 ? "ist noch keine Stunde" : dauer < 48 ? `sind ${dauer} Stunden` : `sind ${Math.floor(dauer / 24)} Tage`} vergangen.
      </p>
      <dl className="werte">
        <Wert n="Gelände">
          {land > 0
            ? `${land === 1 ? "1 Zelle" : `${zahl(land)} Zellen`} gewonnen`
            : land < 0
              ? `${land === -1 ? "1 Zelle" : `${zahl(-land)} Zellen`} verloren`
              : "unverändert"}
        </Wert>
        <Wert n="Gefallen und verwundet">{zahl(gefallen)}</Wert>
      </dl>
      <section>
        <h3>Hier wirst du gebraucht</h3>
        {stellen.length ? (
          <ul className="stellen">
            {stellen.map((x) => (
              <Stelle key={x.titel} {...x} />
            ))}
          </ul>
        ) : (
          <p className="leise">Gerade nirgends. Die Generäle halten sich an ihre Befehle.</p>
        )}
      </section>
      {neues.length > 0 && (
        <section>
          <h3>Wichtige Meldungen</h3>
          <Meldungsliste s={s} l={neues} />
        </section>
      )}
      <Knopf tu={() => s.oeffne({ art: "meldungen" })}>Alle Meldungen</Knopf>
    </>
  );
}
