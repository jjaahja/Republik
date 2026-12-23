/** Tafel Rüstung: Produktion, Lager und Aushebung, dazu Wirtschaft und Forschung aus Industrie.tsx. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Vorrat } from "../sim/index.ts";
import { GUETER } from "../sim/zustand.ts";
import { dollar, prozent, zahl } from "./format.ts";
import { Rueckhalt } from "./Aussen.tsx";
import { Forschung, Wirtschaft } from "./Industrie.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Balken, Knopf, Kopf, Schalter, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const STUFEN = ["Freiwillige", "Begrenzt", "Wehrpflicht", "Alle"];
/** Güter nach Truppengattung, als Nummern aus GUETER */
const GRUPPEN: readonly (readonly [string, readonly number[]])[] = [
  ["Heer", [0, 1, 2, 3, 4, 16]],
  ["Luftwaffe", [5, 6]],
  ["Luftabwehr", [7, 8, 9, 10, 11, 12]],
  ["Fernwaffen", [13, 14, 15]],
  ["Marine", [17, 18, 19, 20, 21, 22, 23, 24]],
];
const eine = (x: number) => (x >= 10 ? zahl(x) : x.toLocaleString("de-DE", { maximumFractionDigits: x >= 1 ? 1 : 2 }));

type Teil = "produktion" | "wirtschaft" | "forschung";

export function Ruestung({ s }: { s: Steuerung }) {
  const h = s.a.heer;
  const [teil, setzeTeil] = useState<Teil>("produktion");
  const [entwurf, setze] = useState<Vorrat | null>(null);
  if (!h) return null;
  const linien = entwurf ?? h.linien;
  const summe = linien.reduce((x, y) => x + y, 0) || 1;
  const inAusbildung = h.ausbildung.reduce((x, y) => x + y[1], 0);
  return (
    <>
      <Kopf titel="Rüstung" zu={() => s.oeffne(null)} />
      <Schalter
        an={h.stab}
        setze={(an) => {
          setze(null);
          return welt.tu({ typ: "ruestung.stab", an });
        }}
        text="Der Stab führt Rüstung, Wirtschaft und Forschung"
      />
      <Wahl
        name="Bereich"
        wert={teil}
        werte={[
          ["produktion", "Produktion"],
          ["wirtschaft", "Wirtschaft"],
          ["forschung", "Forschung"],
        ]}
        setze={setzeTeil}
      />
      {teil === "wirtschaft" ? (
        <>
          <Rueckhalt s={s} />
          <Wirtschaft s={s} />
        </>
      ) : teil === "forschung" ? (
        <Forschung s={s} />
      ) : (
        <>
          <section>
            <h3>Lager und Aufteilung</h3>
            {GRUPPEN.map(([name, l]) => (
              <details key={name} className="waren" open={name === "Heer"}>
                <summary>
                  {name} <strong className="ziffern">{prozent(l.reduce((x, i) => x + (linien[i] as number), 0) / summe)}</strong>
                </summary>
                {l.map((i) => {
                  const n = GUETER[i] as string;
                  const will = h.soll[i] ?? 0;
                  const hat = h.truppe[i] ?? 0;
                  return (
                    <label key={n} className="schieber">
                      <span>
                        {n}
                        <em>
                          {zahl(h.lager[i] as number)} im Lager, {eine(h.proTag[i] as number)} am Tag
                          {will > 0 && (
                            <>
                              . <i className={hat / will < 0.7 ? "knapp" : ""}>Truppe zu {prozent(hat / will)} ausgerüstet</i>
                            </>
                          )}
                        </em>
                      </span>
                      <input
                        type="range"
                        aria-label={n}
                        min={0}
                        max={100}
                        step={1}
                        value={linien[i]}
                        onChange={(e) => setze(linien.map((x, j) => (j === i ? Number(e.target.value) : x)) as Vorrat)}
                      />
                      <strong className="ziffern">{prozent((linien[i] as number) / summe)}</strong>
                    </label>
                  );
                })}
              </details>
            ))}
            {entwurf ? (
              <div className="reihe">
                <Knopf
                  art="haupt"
                  aus={!entwurf.some((x) => x > 0)}
                  tu={async () => {
                    if ((await welt.tu({ typ: "ruestung.linien", linien: entwurf }, "Rüstung umgestellt.")).ok) setze(null);
                  }}
                >
                  Umstellen
                </Knopf>
                <Knopf art="leise" tu={() => setze(null)}>
                  Verwerfen
                </Knopf>
              </div>
            ) : null}
            <p className="leise">
              Eine neue Linie braucht {spiel.ruestung.anlaufTage} Tage, bis sie voll läuft.
              {h.anlauf.some((x, i) => x < 0.95 && linien[i]) &&
                ` Noch im Anlauf: ${GUETER.flatMap((n, i) => ((h.anlauf[i] as number) < 0.95 && linien[i] ? [`${n} ${prozent(h.anlauf[i] as number)}`] : [])).join(", ")}.`}
            </p>
            <Balken n="Kriegswirtschaft" wert={h.wirtschaft} gut={0.3} />
            <dl className="werte">
              <Wert n="Rüstung am Tag">{dollar(h.etatProTag)}</Wert>
            </dl>
          </section>
          <section>
            <h3>Aushebung</h3>
            <Wahl
              name="Aushebung"
              wert={h.aushebung}
              werte={STUFEN.map((n, i) => [i, n] as const)}
              setze={(stufe) => welt.tu({ typ: "ruestung.aushebung", stufe }, "Aushebung geändert.")}
            />
            <p className="leise">
              {zahl(h.rekrutenProTag)} Rekruten am Tag, Ausbildung {spiel.menschen.ausbildungTage} Tage. Kostet{" "}
              {prozent(spiel.menschen.aushebungKostet[h.aushebung] ?? 0)} der Rüstung.
            </p>
            <dl className="werte">
              <Wert n="In Ausbildung">{zahl(inAusbildung)}</Wert>
              <Wert n="Ausgebildete Reserve">{zahl(h.reserve)}</Wert>
            </dl>
          </section>
        </>
      )}
    </>
  );
}
