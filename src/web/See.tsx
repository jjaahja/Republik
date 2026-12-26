/** Tafeln für den Krieg auf See: Überblick mit Seehandel, Seezone, Flotten. */
import { type ReactNode, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { E_SEE } from "../shared/operationen.ts";
import { T } from "../sim/sichtfelder.ts";
import { BLOCKADE, BORDRAKETE, HERRSCHAFT, IM_HAFEN, SEEDROHNE, SEERAKETE, UJAGD } from "../sim/zustand.ts";
import { Einplanen } from "./Einsatz.tsx";
import { gefuehrt, gefuehrtKurz, leererEinsatz } from "./einsatzlage.ts";
import { zahl } from "./format.ts";
import { besitzVon, FEIND, FREUND, ICH, nameVon, wo } from "./lage.ts";
import {
  bordstand,
  eigeneFlotten,
  fahrzeit,
  type Flotte,
  flottenlage,
  flottenText,
  haefenVon,
  klassenText,
  KLASSEN,
  LANDEND,
  nurTaucher,
  schiffe,
  SEEAUFTRAEGE,
  seename,
  seeText,
  seewege,
  summe,
} from "./seelage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Himmel, Knopf, Kopf, Schalter, Umbenennen, Wahl, Wert, Zaehler, Zeile } from "./teile.tsx";
import { welt } from "./welt.ts";

const zurSee = (s: Steuerung) => () => s.oeffne({ art: "see" });
const heute = (n: number) => (n >= 10 ? zahl(n) : n.toLocaleString("de-DE", { maximumFractionDigits: n >= 1 ? 1 : 2 }));
const brigadenText = (n: number) => (n === 1 ? "1 Brigade" : `${n} Brigaden`);

/** Am Handy teilen sich Luft und See einen Eintrag in der Leiste */
export function LuftOderSee({ s, jetzt }: { s: Steuerung; jetzt: "luft" | "see" }) {
  return (
    <div className="nur-schmal">
      <Wahl
        name="Luft oder See"
        wert={jetzt}
        werte={[
          ["luft", "Luft"],
          ["see", "See"],
        ]}
        setze={(art) => s.oeffne({ art })}
      />
    </div>
  );
}

export function See({ s }: { s: Steuerung }) {
  const { a, k, seiten } = s;
  const { see, heer } = a;
  if (!see || !heer) return null;
  const alle = eigeneFlotten(a);
  const krieg = seiten.includes(FEIND);
  const kueste = haefenVon(s, false).length > 0;
  const aufSee = Object.values(a.truppen).filter((t) => t[T.lage] === 2).length;
  const nah = new Set([...haefenVon(s, false).map((h) => k.seezone[h] as number), ...see.wege.flatMap((w) => (w[1] >= 10 ? w[0] : []))]);
  const zonen = Object.entries(a.meer)
    .map(([z, x]) => [Number(z), x, alle.filter(([, f]) => f.zone === Number(z)).length] as const)
    // Nur was uns angeht: eigene Flotten, eigene Küste, eigener Handel
    .filter(([z, x, n]) => n || x[1] || nah.has(z))
    .sort((x, y) => y[2] - x[2] || y[1][1] - x[1][1] || Math.abs(x[1][0]) - Math.abs(y[1][0]));
  return (
    <>
      <Kopf titel="See" zu={() => s.oeffne(null)} />
      <LuftOderSee s={s} jetzt="see" />
      {!kueste && !alle.length && <p className="lagesatz">Dieser Staat hat keinen Hafen am Meer.</p>}
      {(kueste || alle.length > 0) && (
        <>
          <Schalter an={see.seestab} setze={(an) => welt.tu({ typ: "see.stab", an })} text="Der Stab führt die Flotten" />
          {see.seestab && <p className="leise">Was du selbst befiehlst, behältst du, bis du es dem Stab zurückgibst.</p>}
        </>
      )}
      {krieg && zonen.length > 0 && (
        <section>
          <h3>Wem gehört die See?</h3>
          <Liste
            l={zonen.map(([z, [vorteil, sperre], n]) => (
              <Zeile
                key={z}
                tu={() => {
                  s.oeffne({ art: "seezone", zone: z });
                  s.zeigeSee(z);
                }}
                titel={seename(k, z)}
                neben={<Himmel wert={vorteil} />}
                text={`${seeText(vorteil)}. ${n ? flottenText(n) : "Keine Flotte"} von uns.${sperre ? ` Der Gegner hält ${sperre} % unseres Verkehrs auf.` : ""}`}
              />
            ))}
          />
        </section>
      )}
      <Handel s={s} />
      <section>
        <h3>Flotten</h3>
        {alle.length > 0 && (
          <div className="tabelle">
            <table>
              <thead>
                <tr>
                  <th scope="col">Schiffe</th>
                  <th scope="col">Bereit</th>
                  <th scope="col">Werft</th>
                  <th scope="col">Versenkt</th>
                </tr>
              </thead>
              <tbody>
                {KLASSEN.map(([, n], i) => {
                  const bereit = alle.reduce((x, [, f]) => x + (f.schiffe[i] as number), 0);
                  const dock = alle.reduce((x, [, f]) => x + (f.dock[i] as number), 0);
                  const weg = see.versenkt[i] ?? 0;
                  return bereit + dock + weg ? (
                    <tr key={n}>
                      <th scope="row">{n}</th>
                      <td>{bereit}</td>
                      <td>{dock}</td>
                      <td>{weg}</td>
                    </tr>
                  ) : null;
                })}
              </tbody>
            </table>
          </div>
        )}
        <Liste
          l={alle
            .sort(([, x], [, y]) => Number(y.zone >= 0) - Number(x.zone >= 0) || summe(y.schiffe) - summe(x.schiffe))
            .map(([n, f]) => (
              <Zeile
                key={n}
                tu={() => {
                  s.oeffne({ art: "flotte", ids: [n] });
                  if (f.zone >= 0) s.zeigeSee(f.zone);
                  else s.zeige(f.hafen, 0.3);
                }}
                titel={f.name}
                neben={schiffe(summe(f.schiffe) + summe(f.dock))}
                text={`${flottenlage(k, f)}${gefuehrtKurz(a, E_SEE, n, f.hand)}`}
              />
            ))}
        />
        {!alle.length && kueste && <p className="leise">Dieser Staat hat keine Kriegsschiffe. Sie lassen sich unter „Rüstung“ bauen.</p>}
      </section>
      {kueste && (
        <section>
          <h3>Waffen gegen Schiffe</h3>
          <div className="tabelle">
            <table>
              <thead>
                <tr>
                  <th scope="col">Art</th>
                  <th scope="col">Lager</th>
                  <th scope="col">Am Tag</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Seezielraketen", SEERAKETE],
                    ["Seedrohnen", SEEDROHNE],
                    ["Bordabwehrraketen", BORDRAKETE],
                  ] as const
                ).map(([n, g]) => (
                  <tr key={n}>
                    <th scope="row">{n}</th>
                    <td>{zahl(heer.lager[g] ?? 0)}</td>
                    <td>{heute(heer.proTag[g] ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="leise">
            Seezielraketen feuern Schiffe, Flugzeuge und die Küste ab. Ohne Bordabwehrraketen im Lager laufen Schiffe ungeschützt aus.
          </p>
        </section>
      )}
      {kueste && (
        <section>
          <h3>Landung</h3>
          <dl className="werte">
            <Wert n="Platz auf Landungsschiffen">{see.platz ? brigadenText(see.platz) : "keiner"}</Wert>
            {aufSee > 0 && <Wert n="Auf See">{brigadenText(aufSee)}</Wert>}
          </dl>
          <p className="leise">
            Eine Landung planst du im Angriffsplan einer Armee. {spiel.see.landerJeBrigade} einsatzbereite Landungsschiffe tragen eine
            Brigade.
          </p>
          <Liste
            l={see.koepfe.map((i) => (
              <Zeile key={i} tu={() => s.zeige(i, 0.2)} titel={wo(k, i)} text="Brückenkopf, lebt vom Nachschub über See" />
            ))}
          />
        </section>
      )}
    </>
  );
}
/** Lange Listen beginnen mit den ersten sechs Zeilen */
function Liste({ l }: { l: ReactNode[] }) {
  const [alle, zeige] = useState(false);
  if (!l.length) return null;
  return (
    <>
      <ul className="armeen">{alle ? l : l.slice(0, 6)}</ul>
      {l.length > 6 && <Knopf tu={() => zeige(!alle)}>{alle ? "Weniger zeigen" : `Alle ${l.length} zeigen`}</Knopf>}
    </>
  );
}

function Handel({ s }: { s: Steuerung }) {
  const { a, k, seiten } = s;
  const see = a.see as NonNullable<typeof a.see>;
  const ich = seiten.indexOf(ICH);
  const wege = [...see.wege].sort((x, y) => y[1] - x[1]).slice(0, 5);
  const meine = k.engen.flatMap((e, i) => (e.ufer.some((u) => besitzVon(k, a, u) === ich) ? [i] : []));
  // Nur Engstellen, die gerade etwas ändern oder uns gehören
  const engen = k.engen.flatMap((_, i) => (see.engen[i] || (see.durchfahrt[i] ?? 100) < 95 || meine.includes(i) ? [i] : []));
  if (!see.anteil && !see.gegner.length && !engen.length) return null;
  return (
    <section>
      <h3>Seehandel</h3>
      {see.anteil > 0 && (
        <>
          <Balken n="Kommt an" wert={see.handel / 100} gut={0.75} />
          {Math.abs(see.einfuhr - see.handel) > 2 && <Balken n="Spürbar bisher" wert={see.einfuhr / 100} gut={0.75} />}
          <p className="leise">
            Etwa {see.anteil} % der Rüstung hängen an Einfuhren über See, das ist geschätzt.{" "}
            {see.ausfall
              ? `Gerade fehlen dadurch ${see.ausfall} % der Rüstung. Auch die Truppe bekommt weniger.`
              : "Bricht der Handel ein, sinkt die Rüstung nach und nach."}
          </p>
          <ul className="armeen">
            {wege.map(([weg, anteil, an]) => {
              const ziel = weg.at(-1) as number;
              return (
                <Zeile
                  key={ziel}
                  tu={() => {
                    s.oeffne({ art: "seezone", zone: ziel });
                    s.zeigeSee(ziel);
                  }}
                  titel={seename(k, ziel)}
                  neben={`${an} % kommen an`}
                  text={`${anteil} % unseres Handels${weg.length > 1 ? `, über ${weg.length - 1 === 1 ? "eine Seezone" : `${weg.length - 1} Seezonen`}` : ""}`}
                />
              );
            })}
          </ul>
        </>
      )}
      {see.gegner.length > 0 && (
        <>
          <h4>Handel der Gegner</h4>
          <dl className="werte">
            {[...see.gegner]
              .sort((x, y) => y[2] - x[2])
              .slice(0, 6)
              .map(([nr, handel, anteil]) => (
                <Wert key={nr} n={nameVon(k, nr)}>
                  etwa {handel} % <small>trägt {anteil} % der Rüstung</small>
                </Wert>
              ))}
          </dl>
          <p className="leise">Eine Blockade vor ihrer Küste oder an einer Engstelle auf ihrem Weg senkt diese Zahlen.</p>
        </>
      )}
      {engen.length > 0 && (
        <>
          <h4>Engstellen</h4>
          <dl className="werte">
            {engen.map((i) => (
              <Wert key={i} n={k.engen[i]?.name ?? ""}>
                {["frei", "für uns gesperrt", "für unsere Kriegsschiffe gesperrt"][see.engen[i] ?? 0]}{" "}
                <small>{see.durchfahrt[i] ?? 100} % der üblichen Durchfahrten</small>
              </Wert>
            ))}
          </dl>
        </>
      )}
      {meine.length > 0 && (
        <Schalter
          an={see.sperren}
          setze={(an) => welt.tu({ typ: "see.regel", was: "sperren", an }, an ? "Für Gegner gesperrt." : "Durchfahrt wieder frei.")}
          text="Eigene Engstellen für Gegner sperren"
        />
      )}
      {seiten.includes(FEIND) && (
        <>
          <Schalter
            an={see.kaper}
            setze={(an) =>
              welt.tu({ typ: "see.regel", was: "kaper", an }, an ? "Feuer frei auf Handelsschiffe." : "Unbeteiligte werden verschont.")
            }
            text="Auch Handelsschiffe Unbeteiligter beschießen"
          />
          <p className="leise">
            {see.kaper
              ? "Wo eure Flotten blockieren und vor eurer Küste meiden Reeder die See. Das kostet Raketen und trifft alle, die dort fahren."
              : "Eure Schiffe und U-Boote greifen nur an, was dem Gegner gehört."}
          </p>
        </>
      )}
    </section>
  );
}

/** Eine Seezone: Lage, wer dort fährt, Flotten hinschicken */
export function SeezoneTafel({ s, zone }: { s: Steuerung; zone: number }) {
  const { a, k, seiten } = s;
  const z = k.seezonen[zone];
  const [auftrag, setzeAuftrag] = useState<number>(BLOCKADE);
  const [gewaehlt, setze] = useState<ReadonlySet<number>>(new Set());
  if (!z || !a.see) return null;
  const [vorteil, sperre, gefahr] = a.meer[zone] ?? [0, 0, 0];
  const krieg = seiten.includes(FEIND);
  const alle = eigeneFlotten(a);
  const hier = alle.filter(([, f]) => f.zone === zone && !f.weg.length && f.auftrag !== IM_HAFEN);
  const fremd = Object.values(a.fremdeFlotten).filter((x) => x[0] === zone);
  // Seewege gelten in beide Richtungen, deshalb reicht ein Feld von hier aus
  const weit = seewege(k, a.see.engen, zone, true);
  const km = (f: Flotte) => weit[f.zone >= 0 ? f.zone : (k.seezone[f.hafen] as number)] as number;
  const kann = alle
    .filter(([, f]) => summe(f.schiffe) > 0 && Number.isFinite(km(f)) && !(auftrag === UJAGD && nurTaucher(f)))
    .filter(([, f]) => !(f.auftrag === auftrag && f.ziel === zone))
    .sort(([, x], [, y]) => Number(x.auftrag !== IM_HAFEN) - Number(y.auftrag !== IM_HAFEN) || km(x) - km(y));
  const ids = kann.map(([n]) => n).filter((n) => gewaehlt.has(n));
  const handel = a.see.wege.reduce((x, [weg, anteil]) => x + (weg.includes(zone) ? anteil : 0), 0);
  const name = SEEAUFTRAEGE.find((x) => x[0] === auftrag);
  return (
    <>
      <Kopf titel={z.name} zu={() => s.oeffne(null)} zurueck={zurSee(s)} />
      {vorteil || sperre ? (
        <div className="himmelzeile">
          <p className="lagesatz">{seeText(vorteil)}</p>
          <Himmel wert={vorteil} />
        </div>
      ) : (
        <p className="lagesatz">{gefahr > 4 ? "Hier kämpfen andere." : "Hier wird nicht gekämpft."}</p>
      )}
      <dl className="werte">
        <Wert n="Unser Handel hier">{handel ? `${Math.min(100, handel)} %` : "keiner"}</Wert>
        {sperre > 0 && <Wert n="Davon hält der Gegner auf">{sperre} %</Wert>}
        {gefahr > 4 && <Wert n="Gefahr für alle Handelsschiffe">{gefahr} %</Wert>}
      </dl>
      {fremd.length > 0 && (
        <section>
          <h3>Entdeckte Schiffe</h3>
          <ul className="liste">
            {fremd.map(([, hafen, staat, ...n]) => (
              <li key={`${hafen}/${staat}`}>
                <div>
                  <strong>
                    {nameVon(k, staat)}
                    {hafen >= 0 && `, im Hafen ${wo(k, hafen)}`}
                  </strong>
                  <span>
                    {seiten[staat] === FREUND ? "" : "etwa "}
                    {klassenText(n)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {hier.length > 0 && (
        <section>
          <h3>Hier im Einsatz</h3>
          <ul className="armeen">
            {hier.map(([n, f]) => (
              <Zeile
                key={n}
                tu={() => s.oeffne({ art: "flotte", ids: [n] })}
                titel={f.name}
                neben={SEEAUFTRAEGE.find((x) => x[0] === f.auftrag)?.[1]}
                text={klassenText(f.schiffe)}
              />
            ))}
          </ul>
        </section>
      )}
      {alle.length > 0 && (
        <section>
          <h3>Flotten schicken</h3>
          <Auswahlfeld name="Auftrag" wert={auftrag} werte={SEEAUFTRAEGE.map((x) => [x[0], x[1]] as const)} setze={setzeAuftrag} />
          <p className="leise">
            {name?.[2]} {!krieg && "Wirkung hat das erst im Krieg."}
          </p>
          {kann.length ? (
            <>
              <Flottenwahl
                a={a}
                l={kann}
                gewaehlt={gewaehlt}
                setze={setze}
                text={(f) => `${flottenlage(k, f)}. ${km(f) ? `${fahrzeit(km(f))} entfernt` : "Schon hier"}`}
              />
              <Knopf
                art="haupt"
                aus={!ids.length}
                tu={async () => {
                  if ((await welt.tu({ typ: "see.auftrag", flotten: ids, auftrag, zone })).ok) setze(new Set());
                }}
              >
                {ids.length ? `${flottenText(ids.length)} schicken` : "Flotte wählen"}
              </Knopf>
            </>
          ) : (
            <p className="hinweiszeile">Keine einsatzbereite Flotte kommt hierher. Vielleicht ist eine Engstelle gesperrt.</p>
          )}
        </section>
      )}
    </>
  );
}
export function Flottenwahl(p: {
  a: Steuerung["a"];
  l: readonly (readonly [number, Flotte])[];
  gewaehlt: ReadonlySet<number>;
  setze: (x: ReadonlySet<number>) => void;
  text: (f: Flotte) => string;
}) {
  return (
    <ul className="brigaden">
      {p.l.map(([n, f]) => (
        <li key={n}>
          <label>
            <input
              type="checkbox"
              checked={p.gewaehlt.has(n)}
              onChange={(e) => {
                const x = new Set(p.gewaehlt);
                if (e.target.checked) x.add(n);
                else x.delete(n);
                p.setze(x);
              }}
            />
            <span>
              <strong>{f.name}</strong>
              <em>
                {klassenText(f.schiffe) || "Alle Schiffe in der Werft"}. {p.text(f)}
                {gefuehrtKurz(p.a, E_SEE, n, f.hand)}
              </em>
            </span>
            <meter
              min={0}
              max={1}
              low={0.4}
              high={0.7}
              optimum={1}
              value={summe(f.schiffe) / Math.max(1, summe(f.schiffe) + summe(f.dock))}
              aria-label="Einsatzbereit"
            />
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Eine oder mehrere Flotten selbst führen */
export function FlottenTafel({ s, ids: alle }: { s: Steuerung; ids: number[] }) {
  const { a, k } = s;
  const [gewaehlt, setze] = useState<ReadonlySet<number>>(new Set());
  const da = alle.flatMap((n) => (a.flotten[n] ? [[n, a.flotten[n]] as [number, Flotte]] : []));
  if (!da.length)
    return (
      <>
        <Kopf titel="Flotte" zu={() => s.oeffne(null)} zurueck={zurSee(s)} />
        <p>Diese Flotte gibt es nicht mehr.</p>
      </>
    );
  const wahl = da.filter(([n]) => gewaehlt.has(n));
  const l = wahl.length ? wahl : da;
  const ids = l.map(([n]) => n);
  const eins = da.length === 1 ? (da[0] as [number, Flotte]) : null;
  const f = eins?.[1];
  const bord = f ? bordstand(f) : null;
  const bereit = l.some(([, x]) => summe(x.schiffe) > 0);
  const [erste] = l as [[number, Flotte]];
  const vereinbar = l.length > 1 && l.every(([, x]) => x.hafen === erste[1].hafen && x.zone === erste[1].zone && !x.weg.length);
  return (
    <>
      <Kopf titel={f?.name ?? flottenText(da.length)} zu={() => s.oeffne(null)} zurueck={zurSee(s)} />
      {f && (
        <>
          <p className="lagesatz">{flottenlage(k, f)}</p>
          <Balken n="Einsatzbereit" wert={summe(f.schiffe) / Math.max(1, summe(f.schiffe) + summe(f.dock))} />
          {bord !== null && <Balken n="Bordabwehr" wert={bord} gut={0.6} />}
          <dl className="werte">
            {KLASSEN.map(([ein, viele], i) => {
              const [n, dock] = [f.schiffe[i] as number, f.dock[i] as number];
              return n + dock ? (
                <Wert key={ein} n={viele}>
                  {n + dock} <small>{dock ? `davon ${dock} in der Werft` : "alle einsatzbereit"}</small>
                </Wert>
              ) : null;
            })}
            <Wert n="Heimathafen">{wo(k, f.hafen)}</Wert>
            <Wert n="Geführt">{gefuehrt(a, E_SEE, eins?.[0] ?? 0, f.hand)}</Wert>
          </dl>
        </>
      )}
      {!f && <Flottenwahl a={a} l={da} gewaehlt={gewaehlt} setze={setze} text={(x) => flottenlage(k, x)} />}
      <section>
        <h3>{wahl.length ? `Auftrag für ${flottenText(wahl.length)}` : f ? "Auftrag" : "Auftrag für alle"}</h3>
        {bereit ? (
          <div className="reihe">
            {SEEAUFTRAEGE.filter(([x]) => x !== UJAGD || !l.every(([, y]) => nurTaucher(y))).map(([x, name]) => (
              <Knopf key={x} tu={() => s.frage({ art: "seezone", ids, auftrag: x })}>
                {name}
              </Knopf>
            ))}
          </div>
        ) : (
          <p className="hinweiszeile">Alle Schiffe liegen in der Werft.</p>
        )}
        <div className="reihe">
          {l.some(([, x]) => x.zone >= 0 && x.auftrag !== IM_HAFEN) && (
            <Knopf tu={() => welt.tu({ typ: "see.auftrag", flotten: ids, auftrag: IM_HAFEN, zone: -1 }, "Sie laufen zurück.")}>
              In den Hafen
            </Knopf>
          )}
          <Knopf tu={() => s.frage({ art: "hafen", ids })}>Heimathafen wechseln</Knopf>
          {l.some(([, x]) => x.hand) && (
            <Knopf tu={() => welt.tu({ typ: "see.freigeben", flotten: ids }, "Der Stab führt sie wieder.")}>An den Stab</Knopf>
          )}
          {vereinbar && (
            <Knopf
              tu={async () => {
                if ((await welt.tu({ typ: "see.vereinen", flotten: ids }, `Vereint zu ${erste[1].name}.`)).ok)
                  s.oeffne({ art: "flotte", ids: [erste[0]] });
              }}
            >
              Vereinen
            </Knopf>
          )}
        </div>
        <p className="leise">
          Bordabwehr füllt sich im Hafen schnell, auf See kaum. Beschädigte Schiffe kehren von selbst in die Werft zurück.
        </p>
      </section>
      {bereit && (
        <Einplanen
          s={s}
          entwurf={leererEinsatz({ art: E_SEE, auftrag: HERRSCHAFT, wer: ids })}
          text="Dann läuft sie mit einer Phase aus und geht danach an den zurück, der sie jetzt führt."
        />
      )}
      {eins && (
        <>
          <Teilen s={s} id={eins[0]} f={eins[1]} />
          <section>
            <h3>Verwaltung</h3>
            <div className="reihe">
              <Umbenennen was="Flotte" name={eins[1].name} tu={(name) => welt.tu({ typ: "see.name", flotte: eins[0], name })} />
            </div>
          </section>
        </>
      )}
    </>
  );
}
function Teilen({ s, id, f }: { s: Steuerung; id: number; f: Flotte }) {
  const [n, setze] = useState<number[] | null>(null);
  if (summe(f.schiffe) + summe(f.dock) < 2 || !summe(f.schiffe)) return null;
  if (!n)
    return (
      <section>
        <h3>Zusammensetzung</h3>
        <Knopf tu={() => setze([0, 0, 0, 0, 0])}>Schiffe abteilen</Knopf>
      </section>
    );
  const menge = n.map((x, i) => Math.min(x, f.schiffe[i] as number)) as [number, number, number, number, number];
  return (
    <section>
      <h3>Schiffe abteilen</h3>
      {KLASSEN.map(([, name], i) =>
        f.schiffe[i] ? (
          <Zaehler
            key={name}
            name={name}
            wert={menge[i] as number}
            min={0}
            max={f.schiffe[i] as number}
            setze={(x) => setze(menge.map((y, j) => (j === i ? x : y)))}
          />
        ) : null,
      )}
      {(menge[LANDEND] as number) > 0 && <p className="leise">Landungsschiffe tragen Truppen, egal in welcher Flotte sie fahren.</p>}
      <div className="reihe">
        <Knopf
          art="haupt"
          aus={!summe(menge)}
          tu={async () => {
            if (!(await welt.tu({ typ: "see.teilen", flotte: id, schiffe: menge })).ok) return;
            setze(null);
            s.oeffne({ art: "see" });
          }}
        >
          Neue Flotte bilden
        </Knopf>
        <Knopf art="leise" tu={() => setze(null)}>
          Verwerfen
        </Knopf>
      </div>
    </section>
  );
}
