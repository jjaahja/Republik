/** Erste Firma in unter einer Minute: Branche antippen, Name steht schon da, eröffnen. */
import { useId, useState } from "react";
import { geld, prozent, stueckpreis, zahl } from "../format.ts";
import { BRANCHEN, type Branche, FARBE, useSpiel } from "../kontext.ts";
import { Knopf } from "../teile.tsx";
import { welt } from "../welt.ts";

const TEXT: Record<Branche, { was: string; art: string }> = {
  nahrung: { was: "Alle essen, jeden Tag. Sichere Nachfrage, viele Anbieter, Ware verdirbt.", art: "Backstube" },
  energie: { was: "Haushalte und jede Firma brauchen Strom. Kunden wechseln schnell zum billigsten.", art: "Kraftwerk" },
  technik: { was: "Geräte für Haushalte und Maschinen für alle, die ausbauen. Schwankt mit der Konjunktur.", art: "Werke" },
  luxus: { was: "Wenige, treue Kunden mit Geld. Qualität und Bekanntheit zählen mehr als der Preis.", art: "Manufaktur" },
};

export function Gruendung() {
  const { a, geh } = useSpiel();
  const [b, setze] = useState<Branche>("nahrung");
  const [name, setzeName] = useState<string | null>(null);
  const id = useId();
  const genitiv = /[sßxz]$/i.test(a.ich.name) ? `${a.ich.name}’` : `${a.ich.name}s`;
  const vorschlag = `${genitiv} ${TEXT[b].art}`.slice(0, 24);
  const wert = name ?? vorschlag;
  return (
    <section className="gruendung">
      <h2>Eröffne deine Firma</h2>
      <p>
        {a.ich.startkapital > 0 ? (
          <>
            Du startest mit <strong>{geld(a.ich.startkapital)}</strong>, einem kleinen Maschinenpark und den ersten Beschäftigten. Löhne und
            Stellen laufen zuerst automatisch, den Preis setzt du.
          </>
        ) : (
          "Neues Startkapital gibt es erst wieder nach einer Wartezeit. Bis dahin kannst du mit eigenem Geld gründen."
        )}
      </p>
      <fieldset className="wahl branchen">
        <legend>Was stellst du her?</legend>
        {BRANCHEN.map((k) => {
          const m = a.maerkte[k];
          const gross = Math.max(0, ...m.firmen.map((f) => f.anteil));
          return (
            <label key={k} style={{ "--f": FARBE[k] } as React.CSSProperties}>
              <input type="radio" name="branche" checked={b === k} onChange={() => setze(k)} />
              <span>
                <strong>{a.regeln.branchen[k].name}</strong>
                {TEXT[k].was}
                <small>
                  {stueckpreis(m.preis)} je {a.regeln.branchen[k].einheit}, {zahl(m.firmen.length)} Firmen, größte hat{" "}
                  {gross >= 0.4 ? "über 40 %" : `ab ${prozent(gross)}`}
                </small>
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="feld">
        <label htmlFor={id}>Name der Firma</label>
        <input
          id={id}
          value={wert}
          maxLength={24}
          onChange={(e) => setzeName(e.target.value)}
          onFocus={(e) => e.target.select()}
          autoComplete="off"
        />
      </div>
      <Knopf
        art="haupt"
        voll
        aus={wert.trim().length < 2}
        tu={async () => {
          const r = await welt.tu({ typ: "gruenden", name: wert, branche: b }, "Eröffnet! Die ersten Kunden sind unterwegs.");
          if (r.ok) geh("wirtschaft", "firma");
        }}
      >
        Firma eröffnen
      </Knopf>
    </section>
  );
}
