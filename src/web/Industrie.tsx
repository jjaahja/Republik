/** Wirtschaft und Forschung in der Tafel Rüstung, dazu Handel und Waffenlieferungen gegenüber einem Staat. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { FORSCHUNG, rohstoffe, STOFFE } from "../shared/rohstoffe.ts";
import { FZG, GUETER, lieferbar } from "../sim/zustand.ts";
import { prozent, zahl } from "./format.ts";
import { nameVon } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Knopf, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const c = spiel.industrie;
const tage = (n: number) => (n === 1 ? "1 Tag" : `${zahl(n)} Tage`);
const MOBIL = ["Frieden", "Vorrang", "Krieg", "Total"];
const MOBILTEXT = [
  "Die Wirtschaft arbeitet für die Bevölkerung und erholt sich.",
  "Rüstung geht vor. Auf Dauer kostet das kaum Leistung.",
  "Betriebe stellen auf Rüstung um. Das zehrt langsam an der Wirtschaft.",
  "Alles für den Krieg. Die höchste Rüstung, aber die Wirtschaft verschleißt schnell.",
];

export function Wirtschaft({ s }: { s: Steuerung }) {
  const { industrie: w, heer: h, zeit } = s.a;
  if (!w || !h) return null;
  const werkstatt = w.werkstatt.reduce((x, y) => x + y, 0);
  const ich = s.k.staaten.findIndex((x) => x.id === s.a.ich.staat);
  return (
    <>
      <section>
        <h3>Mobilmachung</h3>
        <Wahl
          name="Mobilmachung"
          wert={w.mobil}
          werte={MOBIL.map((n, i) => [i, n] as const)}
          setze={(stufe) => welt.tu({ typ: "industrie.mobil", stufe }, "Mobilmachung geändert.")}
        />
        <p className="leise">
          {MOBILTEXT[w.mobil]} Die Bevölkerung verzichtet auf bis zu {prozent(c.zivilSparen[w.mobil] ?? 0)} Rohstoffe.
        </p>
        <Balken n="Umstellung" wert={h.wirtschaft / Math.max(...c.auslastung)} gut={0.3} />
        <Balken n="Wirtschaftsleistung" wert={w.leistung} gut={0.85} />
      </section>
      <section>
        <h3>Rohstoffe</h3>
        {STOFFE.map((n, g) => {
          const gedeckt = (w.zufuhr[g] as number) / 100;
          const mangel = (w.mangel[g] as number) / 100;
          const vorrat = w.vorrat[g] as number;
          return (
            <div key={n} className="stoff">
              <Balken n={g ? n : "Öl und Treibstoff"} wert={gedeckt} gut={0.95} />
              <p className="leise">
                {(w.eigen[g] as number) >= 100 ? "Aus eigener Herstellung. " : `Selbst hergestellt: ${w.eigen[g]} %. `}
                {mangel > 0 ? (
                  <i className="knapp">
                    Vorrat leer, es fehlen {prozent(mangel)}, der Truppe und Rüstung {w.heer[g]} %.
                  </i>
                ) : gedeckt < 0.99 ? (
                  `Vorrat reicht noch ${tage(Math.round(vorrat / (1 - gedeckt)))}.`
                ) : (
                  `Vorrat für ${tage(vorrat)}.`
                )}
              </p>
            </div>
          );
        })}
        <dl className="werte">
          <Wert n="Ausgefallene Kraftwerke">{w.strom} %</Wert>
          {w.raffinerien > 0 && <Wert n="Ausgefallene Raffinerien">{w.raffinerien} %</Wert>}
        </dl>
      </section>
      <section>
        <h3>Werkstätten</h3>
        {werkstatt ? (
          <dl className="werte">
            {w.werkstatt.map(
              (x, i) =>
                x > 0 && (
                  <Wert key={GUETER[FZG + i]} n={GUETER[FZG + i] as string}>
                    {zahl(x)}
                  </Wert>
                ),
            )}
          </dl>
        ) : (
          <p className="leise">Gerade steht nichts in Reparatur.</p>
        )}
      </section>
      {w.lieferungen.length > 0 && (
        <section>
          <h3>Waffenlieferungen</h3>
          <ul className="liste">
            {w.lieferungen.map((x) => (
              <li key={x.id}>
                <div>
                  <strong>
                    {zahl(x.zahl)} {GUETER[x.gut]}
                  </strong>
                  <span>
                    {x.von === ich ? `an ${nameVon(s.k, x.an)}` : `aus ${nameVon(s.k, x.von)}`},{" "}
                    {x.da > zeit.stunde ? `noch ${tage(Math.ceil((x.da - zeit.stunde) / 24))}` : "wartet auf einen sicheren Weg"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const je = (x: number) => prozent(x);
const WIRKUNG = [
  `Je Stufe ${je(c.fertigungJeStufe)} mehr Rüstung`,
  `Je Stufe ${je(c.werkstoffeSparen)} weniger Stahl und Chips`,
  `Je Stufe ${je(c.wartungJeStufe)} schnellere Werkstätten und weniger Schrott`,
  `Je Stufe ${je(c.heerJeStufe)} mehr Feuerkraft am Boden`,
  `Je Stufe ${je(c.abwehrJeStufe)} höhere Trefferquote der Luftabwehr`,
  `Je Stufe ${je(c.drohnenJeStufe)} wirksamere Frontdrohnen`,
];
export function Forschung({ s }: { s: Steuerung }) {
  const f = s.a.industrie?.forschung;
  if (!f) return null;
  const setze = (feld: number, anteil: number, text: string) => welt.tu({ typ: "industrie.forschung", feld, anteil }, text);
  return (
    <section>
      <h3>Einsatz</h3>
      <Wahl
        name="Einsatz für Forschung"
        wert={f.anteil}
        werte={["Keiner", "Niedrig", "Mittel", "Hoch"].map((n, i) => [i, n] as const)}
        setze={(anteil) => setze(f.feld, anteil, "Einsatz für Forschung geändert.")}
      />
      <p className="leise">Kostet {prozent(c.forschungKostet[f.anteil] ?? 0)} der Rüstung.</p>
      <ul className="liste felder">
        {FORSCHUNG.map((n, i) => {
          const stand = f.stand[i] as number;
          const stufe = Math.floor(stand);
          const fertig = stufe >= c.forschungStufen;
          const dran = f.feld === i;
          const noch = f.tage[i] as number;
          return (
            <li key={n} className="hoch">
              <div>
                <strong>
                  {n}, Stufe {stufe} von {c.forschungStufen}
                </strong>
                <span>
                  {WIRKUNG[i]}
                  {!fertig && noch >= 0 && `. Nächste Stufe in ${tage(noch)}${dran ? "" : ", wenn ihr hier forscht"}`}.
                </span>
              </div>
              {dran ? (
                <Balken n={fertig ? "Abgeschlossen" : f.anteil ? "Läuft" : "Ruht"} wert={fertig ? 1 : stand % 1} gut={0} />
              ) : (
                !fertig && <Knopf tu={() => setze(i, f.anteil || 1, `Forschung: ${n}.`)}>Hier forschen</Knopf>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const aufzaehlen = (l: string[]) => l.join(" und ").replace(" und ", l.length > 2 ? ", " : " und ");
/** Handel, Sanktionen und Waffenlieferungen gegenüber einem Staat */
export function Handel({ s, nr, ich, krieg }: { s: Steuerung; nr: number; ich: number; krieg: boolean }) {
  const { a, k } = s;
  const [gut, setzeGut] = useState(-1);
  const [menge, setzeMenge] = useState(0);
  const h = a.heer;
  const land = k.staaten[nr];
  if (!h || !land) return null;
  const x = rohstoffe(land.id, land.bip);
  const rest = STOFFE.map((n, g) => [n, (x.herstellung[g] as number) - (x.verbrauch[g] as number)] as const);
  const gibt = rest.filter(([, y]) => y > 0).map(([n]) => n);
  const nimmt = rest.filter(([, y]) => y <= 0).map(([n]) => n);
  const wie = (von: number, gegen: number) => a.welt.sanktionen.find((y) => y[0] === von && y[1] === gegen)?.[2] ?? 0;
  const deren = wie(nr, ich);
  const waren = GUETER.flatMap((n, i) =>
    lieferbar(i) && (h.lager[i] as number) > 0 ? [[i, `${n} (${zahl(h.lager[i] as number)})`] as const] : [],
  );
  const lager = gut >= 0 ? (h.lager[gut] as number) : 0;
  const schritt = Math.max(1, Math.round(lager / 100));
  const zahlt = Math.min(menge, lager);
  return (
    <section>
      <h3>Handel</h3>
      <p className="leise">
        {gibt.length ? `Verkauft im Frieden ${aufzaehlen(gibt)}` : "Verkauft keine Rohstoffe"}
        {nimmt.length ? `, kauft ${aufzaehlen(nimmt)}.` : "."}
        {deren === 2 && ` ${land.name} handelt nicht mit uns.`}
        {deren === 1 && ` ${land.name} verkauft uns keine Technik.`}
      </p>
      {krieg ? (
        <p>Im Krieg ruht der Handel.</p>
      ) : (
        <>
          <Wahl
            name="Unsere Sanktionen"
            wert={wie(ich, nr)}
            werte={[
              [0, "Offen"],
              [1, "Keine Technik"],
              [2, "Abbruch"],
            ]}
            setze={(stufe) =>
              welt.tu({ typ: "handel.sanktion", gegen: nr, stufe }, stufe ? "Sanktionen verhängt." : "Sanktionen aufgehoben.")
            }
          />
          {waren.length > 0 && (
            <>
              <Auswahlfeld
                name="Waffen liefern"
                wert={gut}
                werte={[[-1, "nichts"], ...waren]}
                setze={(i) => {
                  setzeGut(i);
                  setzeMenge(0);
                }}
              />
              {lager > 0 && (
                <>
                  <label className="schieber">
                    <span>Menge</span>
                    <input
                      type="range"
                      aria-label="Menge"
                      min={0}
                      max={lager}
                      step={schritt}
                      value={zahlt}
                      onChange={(e) => setzeMenge(Number(e.target.value))}
                    />
                    <strong className="ziffern">{zahl(zahlt)}</strong>
                  </label>
                  <Knopf
                    art="haupt"
                    aus={!zahlt}
                    tu={async () => {
                      const r = await welt.tu({ typ: "handel.liefern", an: nr, gut, zahl: zahlt }, "Lieferung ist unterwegs.");
                      if (r.ok) setzeMenge(0);
                    }}
                  >
                    {zahlt ? `${zahl(zahlt)} ${GUETER[gut]} liefern` : "Menge wählen"}
                  </Knopf>
                  <p className="leise">Braucht {tage(c.lieferTage)} und fehlt danach im eigenen Lager.</p>
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
