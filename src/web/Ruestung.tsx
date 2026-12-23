/** Tafel Rüstung: Produktion, Lager, Aushebung. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Material } from "../sim/index.ts";
import { MATERIAL } from "../sim/zustand.ts";
import { dollar, prozent, zahl } from "./format.ts";
import { Kopf } from "./Heer.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Balken, Knopf, Schalter, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const STUFEN = ["Freiwillige", "Begrenzt", "Wehrpflicht", "Alle"];
const eine = (x: number) => (x >= 10 ? zahl(x) : x.toLocaleString("de-DE", { maximumFractionDigits: x >= 1 ? 1 : 2 }));

export function Ruestung({ s }: { s: Steuerung }) {
  const h = s.a.heer;
  const [entwurf, setze] = useState<Material | null>(null);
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
        text="Der Stab entscheidet über Rüstung und Aushebung"
      />
      <div className="tabelle">
        <table>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Lager</th>
              <th scope="col">Truppe</th>
              <th scope="col">Am Tag</th>
            </tr>
          </thead>
          <tbody>
            {MATERIAL.map((n, i) => {
              const will = h.soll[i] as number;
              const hat = h.truppe[i] as number;
              return (
                <tr key={n}>
                  <th scope="row">{n}</th>
                  <td>{zahl(h.lager[i] as number)}</td>
                  <td className={will && hat / will < 0.7 ? "knapp" : ""}>{will ? prozent(hat / will) : "keine"}</td>
                  <td>{eine(h.proTag[i] as number)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section>
        <h3>Aufteilung der Rüstung</h3>
        {MATERIAL.map((n, i) => (
          <label key={n} className="schieber">
            <span>{n}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={linien[i]}
              onChange={(e) => setze(linien.map((x, j) => (j === i ? Number(e.target.value) : x)) as Material)}
            />
            <strong className="ziffern">{prozent((linien[i] as number) / summe)}</strong>
          </label>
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
          {h.anlauf.some((x) => x < 0.95) &&
            ` Noch im Anlauf: ${MATERIAL.filter((_, i) => (h.anlauf[i] as number) < 0.95)
              .map((n) => `${n} ${prozent(h.anlauf[MATERIAL.indexOf(n)] as number)}`)
              .join(", ")}.`}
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
  );
}
