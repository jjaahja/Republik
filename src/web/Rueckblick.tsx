/** Die Front der letzten Tage abspielen: ein Regler über die Zeit, die Karte zeigt den Besitz von damals. */
import { useEffect, useRef, useState } from "react";
import type { Ansicht } from "../sim/index.ts";
import { Knopf, Zeichen } from "./teile.tsx";
import { uhr } from "./truppenlage.ts";

const SCHRITT = 3;
const TAKT_MS = 110;
/** vor: Stunden vor jetzt, die die Karte zeigt */
export function Rueckblick({
  a,
  hoechstens,
  vor,
  setze,
  zu,
}: {
  a: Pick<Ansicht, "zeit">;
  hoechstens: number;
  vor: number;
  setze: (vor: number) => void;
  zu: () => void;
}) {
  const [laeuft, setzeLaeuft] = useState(true);
  const jetzt = useRef(vor);
  jetzt.current = vor;
  useEffect(() => {
    if (!laeuft) return;
    const t = setInterval(() => {
      const neu = Math.max(0, jetzt.current - SCHRITT);
      setze(neu);
      if (!neu) setzeLaeuft(false);
    }, TAKT_MS);
    return () => clearInterval(t);
  }, [laeuft, setze]);
  return (
    <section className="zielkarte rueckschau" aria-label="Rückblick">
      <p>
        <strong className="ziffern">{uhr(a, a.zeit.stunde - vor)}</strong>
        <span>{vor ? "Truppen und Pläne sind so lange ausgeblendet" : "Jetzt"}</span>
      </p>
      <div className="reihe">
        <button
          type="button"
          className="rund"
          aria-label={laeuft ? "Anhalten" : "Abspielen"}
          onClick={() => {
            if (!laeuft && !vor) setze(hoechstens);
            setzeLaeuft(!laeuft);
          }}
        >
          <Zeichen n={laeuft ? "halt" : "start"} />
        </button>
        <input
          type="range"
          min={0}
          max={hoechstens}
          step={1}
          value={hoechstens - vor}
          aria-label="Zeitpunkt"
          aria-valuetext={vor ? `vor ${vor} Stunden` : "jetzt"}
          onChange={(e) => {
            setzeLaeuft(false);
            setze(hoechstens - Number(e.target.value));
          }}
        />
        <Knopf tu={zu}>Schließen</Knopf>
      </div>
    </section>
  );
}
