/** Geheimdienste, Satelliten, Eskalationsleiter und Atomwaffen: Reiter in der Außenpolitik, Schritte gegenüber einem Staat, Warnung und Schlussbild. */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { BEDINGUNGEN, CYBERZIELE, SATELLITEN, SPRENGKOEPFE, STUFEN } from "../shared/atommaechte.ts";
import { breite, type Karte, laenge } from "../shared/karte.ts";
import type { Ansicht, Drohung, NetzSicht } from "../sim/index.ts";
import { datum, datumKurz, dollar, prozent, zahl } from "./format.ts";
import { besitzVon, depotsVon, FEIND, FREUND, nameVon, staatNr, wo } from "./lage.ts";
import { spieldatum } from "./spieldatum.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Bestaetigen, Knopf, Schalter, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const SATELLIT = 3;
const LETZTE = 3;
const stunden = (n: number) => (n <= 1 ? "1 Stunde" : n < 72 ? `${n} Stunden` : `${Math.ceil(n / 24)} Tage`);
const tage = (n: number) => (n <= 24 ? "1 Tag" : `${Math.ceil(n / 24)} Tage`);
const stoerung = (art: number) => (art === SATELLIT ? "Satelliten" : (CYBERZIELE[art] ?? ""));

/** Wer uns gerade droht oder uns eine Entscheidung abverlangt. Bleibt stehen, bis es vorbei ist. */
export function Warnband({ s, zeige }: { s: Steuerung; zeige: () => void }) {
  const { a, k } = s;
  const ich = staatNr(k, a.ich.staat);
  const v = a.vergeltung[0];
  const d = a.welt.drohungen.filter((x) => x.an === ich).sort((x, y) => y.stufe - x.stufe)[0];
  if (a.welt.ausgang || (!v && !d)) return null;
  return (
    <p className={`warnband${v || (d && d.stufe >= LETZTE) ? " ernst" : ""}`}>
      <span>
        {v ? (
          <>
            <strong>{nameVon(k, v.an)} hat Atomwaffen eingesetzt.</strong> Ihr habt noch {stunden(v.bis - a.zeit.stunde)} für eine Antwort.
          </>
        ) : (
          d && (
            <>
              <strong>
                {STUFEN[d.stufe]} von {nameVon(k, d.von)}:
              </strong>{" "}
              {BEDINGUNGEN[d.bedingung]}.
            </>
          )
        )}
      </span>
      <button type="button" className="textknopf" onClick={zeige}>
        {v ? "Entscheiden" : "Ansehen"}
      </button>
    </p>
  );
}

/** Nach einem Atomkrieg: kein Sieger, nur die Bilanz. Die Karte bleibt danach zum Ansehen. */
export function Schlussbild({ s, weiter, knopf }: { s: Steuerung; weiter: () => void; knopf: string }) {
  const { a, k } = s;
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    r.current?.showModal();
  }, []);
  const schlaege = a.welt.atomschlaege;
  const letzter = schlaege.at(-1);
  const erster = schlaege.find((x) => letzter && x[2] === letzter[3]) ?? schlaege[0];
  return (
    <dialog ref={r} className="schlussbild" aria-label="Ende der Partie">
      <h2>Niemand hat gewonnen</h2>
      <p>
        {erster && letzter && erster !== letzter
          ? `${nameVon(k, erster[2])} hat ${stadt(k, erster[0])} zerstört. ${nameVon(k, letzter[2])} hat geantwortet.`
          : "Auf einen Atomschlag folgte der Gegenschlag."}{" "}
        Der Atomkrieg endet am {datum(spieldatum(a.zeit.start, a.zeit.stunde))}, für alle Staaten zugleich.
      </p>
      <ol>
        {schlaege.map(([zelle, stunde, von]) => (
          <li key={`${zelle}/${stunde}`}>
            <time>{datumKurz(spieldatum(a.zeit.start, stunde))}</time>
            <strong>{stadt(k, zelle)}</strong>
            <span>getroffen von {nameVon(k, von)}</span>
          </li>
        ))}
      </ol>
      <div className="reihe">
        <Knopf art="haupt" tu={weiter}>
          {knopf}
        </Knopf>
        <Knopf tu={() => r.current?.close()}>Karte ansehen</Knopf>
      </div>
    </dialog>
  );
}

/** Zwei Rückfragen hintereinander, für Schritte, die niemand aus Versehen gehen darf */
function Doppelt(p: { knopf: string; erst: ReactNode; dann: ReactNode; ja: string; tu: () => unknown; aus?: boolean }) {
  const [schritt, setze] = useState(0);
  if (!schritt)
    return (
      <Knopf art="gefahr" aus={p.aus} tu={() => setze(1)}>
        {p.knopf}
      </Knopf>
    );
  return (
    <div className="frage" key={schritt}>
      <p>{schritt === 1 ? p.erst : p.dann}</p>
      <div className="reihe">
        {/* In der zweiten Frage steht der Rückzug vorn: Ein doppelter Tipp auf dieselbe Stelle löst nichts aus */}
        {schritt === 2 && (
          <Knopf art="haupt" tu={() => setze(0)}>
            Nein, zurück
          </Knopf>
        )}
        <Knopf
          art="gefahr"
          tu={async () => {
            if (schritt === 1) return setze(2);
            await p.tu();
            setze(0);
          }}
        >
          {schritt === 1 ? "Weiter zur letzten Frage" : p.ja}
        </Knopf>
        {schritt === 1 && (
          <Knopf art="leise" tu={() => setze(0)}>
            Doch nicht
          </Knopf>
        )}
      </div>
    </div>
  );
}

/** Name einer Stadt. Bei Hauptstädten zählt ihr eigener Name, nicht der des nächstgelegenen Orts. */
function stadt(k: Karte, i: number): string {
  if (!k.staaten.some((x) => x.haupt === i)) return wo(k, i);
  return k.orte.find((o) => o.haupt && Math.abs(o.b - breite(k, i)) < 1 && Math.abs(o.l - laenge(k, i)) < 1.5)?.name ?? wo(k, i);
}
function StaatKnopf({ s, nr }: { s: Steuerung; nr: number }) {
  return (
    <button type="button" className="staatname" onClick={() => s.zeigeStaat(nr)}>
      {nameVon(s.k, nr)}
    </button>
  );
}
/** Die Stufen als Leiter, von unten nach oben gefüllt */
function Sprossen({ stufe }: { stufe: number }) {
  return (
    <ol className="sprossen" aria-label={`Stufe: ${STUFEN[stufe]}`}>
      {STUFEN.slice(1).map((n, i) => (
        <li key={n} className={i + 1 <= stufe ? `an s${stufe}` : ""} aria-hidden="true">
          {n}
        </li>
      ))}
    </ol>
  );
}

export function Dienste({ s }: { s: Steuerung }) {
  const { a, k } = s;
  const d = a.dienste;
  if (!d) return null;
  const jetzt = a.zeit.stunde;
  const sat = d.satelliten;
  return (
    <>
      <Vergeltung s={s} />
      {a.welt.atom && <Drohungen s={s} />}
      <section>
        <h3>Geheimdienste</h3>
        <Schalter
          an={d.stab}
          setze={(an) => welt.tu({ typ: "dienst.stab", an }, an ? "Der Stab führt die Dienste." : "Du führst die Dienste selbst.")}
          text="Der Stab verteilt die Gruppen"
        />
        <p className="leise">
          {d.plaetze === 1 ? "Ihr habt 1 Gruppe." : `Ihr habt ${d.plaetze} Gruppen.`}{" "}
          {d.abwehr
            ? `${d.abwehr === 1 ? "1 davon sucht" : `${d.abwehr} davon suchen`} im eigenen Land nach fremden Netzen.`
            : "Alle sind im Ausland, die Spionageabwehr ist schwach."}{" "}
          Wo ein neues Netz entstehen soll, bestimmst du beim jeweiligen Staat auf der Karte.
        </p>
        {d.netze.map((x) => (
          <Netz key={x.id} s={s} x={x} />
        ))}
        {!d.netze.length && <p className="leise">Noch kein Netz im Ausland.</p>}
      </section>
      {d.enttarnt.length > 0 && (
        <section>
          <h3>Bei uns aufgeflogen</h3>
          <ul className="liste">
            {[...d.enttarnt]
              .reverse()
              .slice(0, 6)
              .map(([wer, stunde]) => (
                <li key={`${wer}/${stunde}`}>
                  <div>
                    <strong>Netz aus {nameVon(k, wer)}</strong>
                    <span>{datumKurz(spieldatum(a.zeit.start, stunde))}</span>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      )}
      {d.stoerungen.length > 0 && (
        <section>
          <h3>Störungen bei uns</h3>
          <ul className="liste">
            {d.stoerungen.map((x) => (
              <li key={x.id}>
                <div>
                  <strong>
                    {stoerung(x.art)}, {x.kraft} % Ausfall
                  </strong>
                  <span>
                    {x.von < 0 ? "Urheber unbekannt" : `von ${nameVon(k, x.von)}`}, noch {stunden(x.bis - jetzt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {sat.zahl > 0 && (
        <section>
          <h3>Aufklärungssatelliten</h3>
          <Balken n="Einsatzbereit" wert={sat.stand / 100} text={`${zahl((sat.zahl * sat.stand) / 100)} von ${zahl(sat.zahl)}`} />
          <p className="leise">
            {sat.blick
              ? `Sie erkennen Truppen von Kriegsgegnern auch weit hinter der Front, aber ungenau. Alle 6 Stunden sehen sie jede Gegend mit ${sat.blick} % Wahrscheinlichkeit. Solche Zeichen sind auf der Karte gestrichelt.`
              : "Gerade liefern sie keine Bilder."}
          </p>
        </section>
      )}
    </>
  );
}

function Netz({ s, x }: { s: Steuerung; x: NetzSicht }) {
  const { a, k } = s;
  const c = spiel.dienste;
  const jetzt = a.zeit.stunde;
  const [art, setze] = useState(0);
  const b = x.bericht;
  const name = nameVon(k, x.in);
  const naechste = c.bildAb.find((y) => x.staerke < y);
  const kann = x.staerke >= c.cyberAb && x.bereit <= jetzt && s.seiten[x.in] !== FREUND;
  return (
    <details className="waren netz">
      <summary>
        {name} <strong className="ziffern">Stärke {x.staerke}</strong>
      </summary>
      <Balken n="Stärke des Netzes" wert={x.staerke / 100} gut={c.cyberAb / 100} text={`${x.staerke}`} />
      <dl className="werte">
        {b && (
          <Wert n="Truppen">
            etwa {zahl(b.brigaden)} Brigaden <small>{zahl(b.soldaten)} Soldaten</small>
          </Wert>
        )}
        {b && b.ruestung >= 0 && <Wert n="Rüstung am Tag">etwa {dollar(b.ruestung)}</Wert>}
        {b && b.rueckhalt >= 0 && <Wert n="Rückhalt im Land">etwa {b.rueckhalt}</Wert>}
        {b?.plaene && (
          <Wert n="Angriffspläne">
            {b.plaene.length
              ? b.plaene.slice(0, 5).map(([zelle, los]) => (
                  <button key={zelle} type="button" className="staatname" onClick={() => s.zeige(zelle)}>
                    {wo(k, zelle)}
                    {los ? ", läuft" : ""}
                  </button>
                ))
              : "keine"}
          </Wert>
        )}
        <Wert n="Entdeckung im nächsten Monat">etwa {x.gefahr} %</Wert>
      </dl>
      {naechste !== undefined && (
        <p className="leise">
          Ab Stärke {naechste} erfahrt ihr{" "}
          {["von den Truppen", "von Rüstung und Rückhalt", "von Angriffsplänen"][c.bildAb.indexOf(naechste)]}.
        </p>
      )}
      {kann ? (
        <>
          <Wahl name="Ziel des Cyberangriffs" wert={art} werte={CYBERZIELE.map((n, i) => [i, n] as const)} setze={setze} />
          <p className="leise">
            {
              [
                `Bis zu ${prozent((c.cyberKraft[0] ?? 0) * (x.staerke / 100))} weniger Strom für Betriebe im ganzen Land.`,
                "Der Gegner sieht schlechter, was vor ihm steht, und verliert im Gefecht den Vorteil seiner Drohnen.",
                `Bis zu ${prozent((c.cyberKraft[2] ?? 0) * (x.staerke / 100))} weniger Ein- und Ausfuhr.`,
              ][art]
            }{" "}
            Dauer: {stunden(c.cyberStunden[art] ?? 0)}. Danach ruht das Netz {c.cyberPauseTage} Tage.
          </p>
        </>
      ) : (
        s.seiten[x.in] !== FREUND && (
          <p className="leise">
            {x.bereit > jetzt
              ? `Der nächste Cyberangriff geht in ${tage(x.bereit - jetzt)}.`
              : `Cyberangriffe gehen ab Stärke ${c.cyberAb}, das dauert Monate.`}
          </p>
        )
      )}
      <div className="reihe">
        {kann && (
          <Bestaetigen
            knopf={`${CYBERZIELE[art]} stören`}
            frage={`Mit ${prozent(c.cyberRisiko)} Wahrscheinlichkeit findet ${name} heraus, wer es war. Dann ist das Netz verloren.`}
            ja="Ja, angreifen"
            tu={() => welt.tu({ typ: "dienst.cyber", netz: x.id, art })}
          />
        )}
        <Bestaetigen
          knopf="Netz abziehen"
          frage="Alles Aufgebaute geht verloren. Die Gruppe arbeitet dann in der Spionageabwehr."
          ja="Ja, abziehen"
          tu={() => welt.tu({ typ: "dienst.abziehen", netz: x.id }, `Netz in ${name} abgezogen.`)}
        />
      </div>
    </details>
  );
}

function Vergeltung({ s }: { s: Steuerung }) {
  const { a, k } = s;
  return a.vergeltung.map((v) => (
    <section key={v.an}>
      <h3>Gegenschlag gegen {nameVon(k, v.an)}?</h3>
      <p>
        {nameVon(k, v.an)} hat Atomwaffen eingesetzt. Antwortet ihr, endet die Partie für alle ohne Sieger. Verzichtet ihr, geht der Krieg
        weiter. Ihr habt noch {stunden(v.bis - a.zeit.stunde)}, danach gilt es als Verzicht.
      </p>
      <div className="reihe">
        <Knopf art="haupt" tu={() => welt.tu({ typ: "atom.verzichten", an: v.an }, "Ihr verzichtet auf den Gegenschlag.")}>
          Verzichten
        </Knopf>
        <Doppelt
          knopf="Gegenschlag führen"
          erst="Die Partie endet dann sofort für alle Mitspielenden. Niemand gewinnt."
          dann={`Letzte Frage: Gegenschlag gegen ${nameVon(k, v.an)}?`}
          ja="Partie im Atomkrieg beenden"
          tu={() => welt.tu({ typ: "atom.gegenschlag", an: v.an, bestaetigt: true })}
        />
      </div>
    </section>
  ));
}
/** Alle Drohungen der Welt, sie sind öffentlich */
function Drohungen({ s }: { s: Steuerung }) {
  const { a, k } = s;
  const d = a.dienste;
  const { drohungen } = a.welt;
  if (!d || (!d.sprengkoepfe && !drohungen.length)) return null;
  return (
    <section>
      <h3>Atomare Drohungen</h3>
      {d.sprengkoepfe > 0 && (
        <p>
          Ihr habt {zahl(d.sprengkoepfe)} Sprengköpfe.{!a.welt.ausgang && " Drohen könnt ihr beim jeweiligen Staat auf der Karte."}
        </p>
      )}
      {drohungen.length ? (
        drohungen.map((x) => (
          <article key={`${x.von}/${x.an}`} className="drohung">
            <p className="namen">
              <StaatKnopf s={s} nr={x.von} /> <span className="leise">droht</span> <StaatKnopf s={s} nr={x.an} />
            </p>
            <Sprossen stufe={x.stufe} />
            <p className="leise">
              „{BEDINGUNGEN[x.bedingung]}.“ Seit {datumKurz(spieldatum(a.zeit.start, x.seit))}
            </p>
          </article>
        ))
      ) : (
        <p className="leise">
          Gerade droht niemand auf der Welt: {k.staaten.filter((x) => SPRENGKOEPFE[x.id]).length} Staaten haben Atomwaffen.
        </p>
      )}
    </section>
  );
}

/** Dienste, Satelliten und Leiter gegenüber einem Staat, gezeigt in der Auskunft */
export function Verdeckt({ s, nr }: { s: Steuerung; nr: number }) {
  const { a, k, seiten } = s;
  const d = a.dienste;
  const ich = staatNr(k, a.ich.staat);
  const id = k.staaten[nr]?.id ?? "";
  if (!d || nr === ich || a.heer?.kapituliert || a.welt.kapituliert.includes(nr)) return null;
  const name = nameVon(k, nr);
  const jetzt = a.zeit.stunde;
  const netz = d.netze.find((x) => x.in === nr);
  const sat = d.satelliten;
  const sein = SATELLITEN[id] ?? 0;
  const gestoert = d.eigene.some(([an, art]) => an === nr && art === SATELLIT);
  const frei = seiten[nr] !== FREUND;
  const c = spiel.satelliten;
  return (
    <>
      <section>
        <h3>Dienste</h3>
        {netz ? (
          <>
            <Balken n="Unser Netz dort" wert={netz.staerke / 100} gut={spiel.dienste.cyberAb / 100} text={`${netz.staerke}`} />
            <div className="reihe">
              <Knopf tu={() => s.oeffne({ art: "aussen", teil: "dienste" })}>Bericht lesen</Knopf>
            </div>
          </>
        ) : (
          <>
            <p className="leise">
              {d.abwehr
                ? "Ein Netz braucht Wochen, bis es berichtet, und kann auffliegen."
                : "Alle eure Gruppen sind im Einsatz. Zieht zuerst ein anderes Netz ab."}
            </p>
            <div className="reihe">
              <Knopf aus={!d.abwehr} tu={() => welt.tu({ typ: "dienst.netz", in: nr })}>
                Netz aufbauen
              </Knopf>
            </div>
          </>
        )}
        {sein > 0 && frei && (sat.stoeren || sat.abschiessen) && (
          <>
            <p className="leise">
              {name} hatte zu Spielbeginn etwa {zahl(sein)} Aufklärungssatelliten.
              {gestoert && " Gerade stören wir sie."}
              {!gestoert && sat.bereit > jetzt && ` Der nächste Eingriff geht in ${tage(sat.bereit - jetzt)}.`}
            </p>
            {!gestoert && sat.bereit <= jetzt && (
              <div className="reihe">
                {sat.stoeren && (
                  <Bestaetigen
                    knopf="Satelliten stören"
                    frage={`Sie liefern dann ${stunden(c.stoerenStunden)} keine Bilder. ${name} erfährt, wer es war.`}
                    ja="Ja, stören"
                    tu={() => welt.tu({ typ: "satellit.stoeren", gegen: nr })}
                  />
                )}
                {sat.abschiessen && seiten[nr] === FEIND && (
                  <Bestaetigen
                    knopf="Satelliten abschießen"
                    frage={`${name} verliert ein Viertel seiner Satelliten. Die Trümmer treffen auch eure, und viele Staaten verkaufen euch keine Technik mehr.`}
                    ja="Ja, abschießen"
                    tu={() => welt.tu({ typ: "satellit.abschiessen", gegen: nr })}
                  />
                )}
              </div>
            )}
          </>
        )}
      </section>
      {a.welt.atom && <Leiter s={s} nr={nr} ich={ich} />}
    </>
  );
}

const GRUNDSATZ = "Einsetzen könnt ihr sie erst nach Warnung, Bereitschaft und letzter Warnung. Jede Stufe ist für alle sichtbar.";
function Leiter({ s, nr, ich }: { s: Steuerung; nr: number; ich: number }) {
  const { a, k, seiten } = s;
  const id = k.staaten[nr]?.id ?? "";
  const name = nameVon(k, nr);
  const da = a.welt.drohungen;
  const unsere = da.find((x) => x.von === ich && x.an === nr);
  const andere = da.filter((x) => x !== unsere && (x.von === nr || x.an === nr));
  const kann = (a.dienste?.sprengkoepfe ?? 0) > 0 && seiten[nr] !== FREUND;
  const seine = SPRENGKOEPFE[id] ?? 0;
  if (!kann && !seine && !andere.length) return null;
  return (
    <section>
      <h3>Atomwaffen</h3>
      {seine > 0 && (
        <p>
          {name} hat etwa {zahl(seine)} Sprengköpfe, geschätzt zu Spielbeginn. Ein Teil davon übersteht jeden ersten Schlag.
        </p>
      )}
      {andere.map((x) => (
        <article key={`${x.von}/${x.an}`} className="drohung">
          <p>
            {nameVon(k, x.von)} droht {x.an === ich ? "uns" : nameVon(k, x.an)}: „{BEDINGUNGEN[x.bedingung]}.“
          </p>
          <Sprossen stufe={x.stufe} />
        </article>
      ))}
      {kann && <Drohen s={s} nr={nr} x={unsere} />}
    </section>
  );
}
function staedte(s: Steuerung, nr: number): [number, string][] {
  const { a, k } = s;
  return depotsVon(k)
    .filter((i) => besitzVon(k, a, i) === nr)
    .sort((x, y) => (k.bev[y] as number) - (k.bev[x] as number))
    .slice(0, 25)
    .map((i) => [i, stadt(k, i)]);
}
function Drohen({ s, nr, x }: { s: Steuerung; nr: number; x: Drohung | undefined }) {
  const { a, k, seiten } = s;
  const krieg = seiten[nr] === FEIND;
  const [bedingung, setzeBedingung] = useState(x?.bedingung ?? (krieg ? 0 : 2));
  const [ziel, setzeZiel] = useState(-1);
  const name = nameVon(k, nr);
  const stufe = x?.stufe ?? 0;
  const wartet = x ? x.ab - a.zeit.stunde : 0;
  const naechste = STUFEN[stufe + 1];
  const c = spiel.abschreckung;
  return (
    <>
      <Sprossen stufe={stufe} />
      {stufe < LETZTE ? (
        <>
          <Auswahlfeld name="Forderung" wert={bedingung} werte={BEDINGUNGEN.map((n, i) => [i, n] as const)} setze={setzeBedingung} />
          <p className="leise">
            {wartet > 0
              ? `Die nächste Stufe geht in ${stunden(wartet)}.`
              : stufe
                ? "Je höher die Stufe, desto mehr Rückhalt kostet sie im eigenen Land."
                : `${GRUNDSATZ} Die KI glaubt euch nur, wenn euer Land wirklich in Gefahr ist.`}
          </p>
          <div className="reihe">
            {wartet <= 0 && (
              <Bestaetigen
                knopf={stufe ? `Erhöhen: ${naechste}` : "Warnung aussprechen"}
                frage={`Alle Staaten erfahren davon: „${BEDINGUNGEN[bedingung]}.“`}
                ja={`Ja, ${naechste}`}
                tu={() => welt.tu({ typ: "leiter.hoch", an: nr, bedingung }, `${naechste} an ${name} ausgesprochen.`)}
              />
            )}
            {stufe > 0 && <Zuruecknehmen nr={nr} name={name} />}
          </div>
        </>
      ) : (
        <>
          <p className="leise">
            Forderung: „{BEDINGUNGEN[x?.bedingung ?? 0]}.“{" "}
            {wartet > 0 ? `Vor Ablauf der Frist in ${stunden(wartet)} ist kein Einsatz möglich.` : "Die Frist ist abgelaufen."}
          </p>
          {wartet <= 0 && krieg && (
            <Auswahlfeld name="Stadt" wert={ziel} werte={[[-1, "Ziel wählen"], ...staedte(s, nr)]} setze={setzeZiel} />
          )}
          <div className="reihe">
            <Zuruecknehmen nr={nr} name={name} />
            {wartet <= 0 && krieg && (
              <Doppelt
                key={ziel}
                aus={ziel < 0}
                knopf="Atomwaffe einsetzen"
                erst={`${ziel >= 0 ? stadt(k, ziel) : ""} wird zerstört. Fast alle Staaten brechen den Handel mit euch ab, eure Bündnisse zerfallen, euer Rückhalt sinkt um ${c.rueckhaltVerlust}. ${
                  SPRENGKOEPFE[k.staaten[nr]?.id ?? ""]
                    ? `${name} kann zurückschlagen.`
                    : `Verbündete von ${name} mit Atomwaffen können zurückschlagen.`
                } Ein Gegenschlag beendet die Partie für alle ohne Sieger.`}
                dann={`Letzte Frage: Atomwaffe gegen ${ziel >= 0 ? stadt(k, ziel) : ""} einsetzen?`}
                ja="Endgültig einsetzen"
                tu={() => welt.tu({ typ: "atom.einsetzen", an: nr, ziel, bestaetigt: true })}
              />
            )}
          </div>
        </>
      )}
    </>
  );
}
function Zuruecknehmen({ nr, name }: { nr: number; name: string }) {
  return (
    <Knopf tu={() => welt.tu({ typ: "leiter.zurueck", an: nr }, `Eine Stufe gegenüber ${name} zurückgenommen.`)}>Eine Stufe zurück</Knopf>
  );
}
/** Neue Drohungen gegen uns zählen am Knopf der Außenpolitik mit */
export const drohungenGegen = (a: Ansicht, ich: number) =>
  a.welt.ausgang ? 0 : a.vergeltung.length + a.welt.drohungen.filter((x) => x.an === ich && x.stufe >= LETZTE).length;
