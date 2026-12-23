import { type ReactNode, useEffect, useState } from "react";
import type { Ansicht } from "../../sim/index.ts";
import { dauer, geld, mitVorzeichen, prozent, stueckpreis, ware, zahl } from "../format.ts";
import { BRANCHEN, FARBE, type FirmenReiter, useSpiel } from "../kontext.ts";
import { Betrag, Blatt, Diagramm, Feld, Knopf, Reiter, Rest, Schalter, Zeichen, Termin } from "../teile.tsx";
import { type Kosten, useTakt, welt } from "../welt.ts";
import { Gruendung } from "./Gruendung.tsx";
import { BAUART } from "./Leben.tsx";

type F = NonNullable<Ansicht["firma"]>;
type W = Ansicht["regeln"]["branchen"]["nahrung"];

export function Wirtschaft() {
  const { a, geh, firmenReiter } = useSpiel();
  const f = a.firma;
  const liste: [FirmenReiter, string, number?][] = [
    ["firma", "Firma"],
    ["personal", "Personal"],
    ["ausbau", "Ausbau"],
    ["geld", "Geld"],
    ["markt", "Markt"],
    ["auftraege", "Aufträge", f?.anfragen.length],
  ];
  const w = f ? a.regeln.branchen[f.branche] : null;
  return (
    <>
      <h1>{f?.name ?? "Wirtschaft"}</h1>
      <Reiter
        name="Wirtschaft"
        liste={f ? liste : liste.filter(([k]) => k === "firma" || k === "markt")}
        jetzt={firmenReiter}
        setze={(r) => geh("wirtschaft", r)}
      />
      {firmenReiter === "markt" ? (
        <Markt />
      ) : !f || !w ? (
        <Gruendung />
      ) : firmenReiter === "firma" ? (
        <Laden f={f} w={w} />
      ) : firmenReiter === "personal" ? (
        <Personal f={f} />
      ) : firmenReiter === "ausbau" ? (
        <Ausbau f={f} w={w} />
      ) : firmenReiter === "geld" ? (
        <Geld f={f} />
      ) : (
        <Auftraege f={f} w={w} />
      )}
    </>
  );
}

/** Zahl, die sich antippen lässt und dann erklärt. */
export function Kennzahl({ name, wert, was, zusatz }: { name: string; wert: ReactNode; was: string; zusatz?: ReactNode }) {
  const { zeig } = useSpiel();
  return (
    <button type="button" className="kennzahl" onClick={() => zeig({ art: "erklaerung", was })}>
      <span>
        {name}
        <Zeichen n="frage" g={15} />
      </span>
      <strong className="ziffern">{wert}</strong>
      {zusatz && <small>{zusatz}</small>}
    </button>
  );
}

function Laden({ f, w }: { f: F; w: W }) {
  const { a } = useSpiel();
  useTakt(700);
  const m = welt.monateSeit();
  const r = f.raten;
  const verkauft = f.zaehler.verkauft + r.absatz * m;
  const lager = Math.max(0, Math.min(f.lagerplatz, f.lager + (r.produktion - r.absatz - r.verderb) * m));
  const eng = r.nachfrage > r.kapazitaet && f.lager < r.nachfrage * 0.1;
  const markt = a.maerkte[f.branche];
  const punkte = f.verlaufKurz;
  return (
    <>
      <section>
        <div className="kennzahlen">
          <Kennzahl
            name="Verkauft"
            was="absatz"
            wert={<span data-test="verkauft">{zahl(Math.floor(verkauft))}</span>}
            zusatz="seit Monatsbeginn"
          />
          <Kennzahl name="Nachfrage" was="absatz" wert={zahl(r.nachfrage)} zusatz={`${w.mehrzahl} im Monat`} />
          <Kennzahl name="Gewinn" was="gewinn" wert={geld(r.gewinn)} zusatz="im Monat" />
          <Kennzahl
            name="Marktanteil"
            was="marktanteil"
            wert={prozent(f.marktanteil, 1)}
            zusatz={`${a.maerkte[f.branche].firmen.length} Firmen am Markt`}
          />
        </div>
        <Auslastung
          name="Produktion"
          ist={r.produktion}
          max={r.kapazitaet}
          text={`${ware(r.produktion, w)} von ${zahl(r.kapazitaet)} möglichen im Monat`}
        />
        <Auslastung name="Lager" ist={lager} max={f.lagerplatz} text={`${ware(lager, w)}, Platz für ${zahl(f.lagerplatz)}`} />
        {eng && (
          <p className="hinweiszeile">
            Kunden wollen {ware(r.nachfrage, w)} im Monat, mehr als du herstellst. Wer leer ausgeht, kauft woanders.
          </p>
        )}
      </section>

      <section>
        <h2>Preis</h2>
        <Feld
          name={`Verkaufspreis je ${w.einheit}`}
          wert={f.preis}
          min={1}
          max={markt.deckel ?? undefined}
          setze={(x) => welt.tu({ typ: "preis", preis: x }, "Neuer Preis gilt ab sofort.")}
          hinweis={(x) => {
            const p = x ?? f.preis;
            const d = p / markt.preis - 1;
            return (
              <p className="leise">
                {Math.abs(d) < 0.005
                  ? "Genau am Marktpreis"
                  : `${prozent(Math.abs(d), 1)} ${d > 0 ? "über" : "unter"} dem Marktpreis von ${stueckpreis(markt.preis)}`}
                . Ein zusätzliches Stück kostet dich {stueckpreis(f.grenzkosten)}
                {p < f.grenzkosten ? ", mehr herzustellen lohnt sich zu diesem Preis also nicht" : ""}. Kunden reagieren hier {w.reaktion}{" "}
                auf Preise.
              </p>
            );
          }}
        />
        {f.gutachten && (
          <p className="gutachten">
            Dein Gutachten: Steigt der Preis um 1 %, sinkt die Nachfrage um etwa{" "}
            {f.gutachten.elastizitaet.toLocaleString("de-DE", { maximumFractionDigits: 1 })} %. Am meisten verdienst du auf Dauer bei rund{" "}
            {stueckpreis(f.gutachten.preis)}.
          </p>
        )}
        <Schalter an={f.auto.preis} setze={(x) => welt.tu({ typ: "automatik", preis: x })} text="Preis automatisch anpassen" />
      </section>

      <Warum f={f} w={w} />

      {punkte.length > 1 && (
        <section>
          <h2>Verlauf</h2>
          <Diagramm
            titel="Absatz im Monat"
            zeiten={punkte.map((p) => p.zeit)}
            linien={[{ name: "Absatz", farbe: FARBE[f.branche], werte: punkte.map((p) => p.absatz) }]}
            format={(x) => zahl(x)}
            abNull
          />
          <Diagramm
            titel="Firmenkasse"
            zeiten={punkte.map((p) => p.zeit)}
            linien={[{ name: "Kasse", farbe: "#12312b", werte: punkte.map((p) => p.kasse) }]}
            format={(x) => geld(x)}
            abNull
          />
        </section>
      )}

      <section>
        <h2>Bekanntheit und Qualität</h2>
        <div className="kennzahlen">
          <Kennzahl name="Bekanntheit" was="marke" wert={zahl(f.marke * 100)} zusatz="100 ist unbekannt" />
          <Kennzahl name="Qualität" was="qualitaet" wert={zahl(f.qualitaet * 100)} zusatz="100 ist einfach" />
          <Kennzahl name="Zuverlässigkeit" was="verlass" wert={prozent(f.verlass)} zusatz="bedienter Kunden" />
        </div>
        <Betrag
          name="Werbekampagne"
          knopf="Werben"
          vorschlag={f.werbung.vorschlag}
          max={Math.max(0, f.kasse)}
          tu={async (g) => {
            const x = await welt.tu({ typ: "werben", betrag: g });
            if (x.ok) welt.hinweis(x.text ?? "Kampagne läuft.");
            return x;
          }}
        />
        <p className="leise">
          {f.werbung.kampagnen
            ? `Schon ${f.werbung.kampagnen} ${f.werbung.kampagnen === 1 ? "Kampagne" : "Kampagnen"} in diesem Monat. Die nächste wirkt nur noch zu ${prozent(1 / (f.werbung.kampagnen + 1))}.`
            : "Die erste Kampagne im Monat wirkt voll, jede weitere schwächer. Ohne Werbung verblasst die Bekanntheit langsam."}
        </p>
      </section>
    </>
  );
}
function Auslastung({ name, ist, max, text }: { name: string; ist: number; max: number; text: string }) {
  return (
    <div className="auslastung">
      <span>{name}</span>
      <span>{text}</span>
      <meter min={0} max={Math.max(max, 0.01)} value={ist} aria-label={name} />
    </div>
  );
}

const GRUND: Record<string, string> = {
  markt: "Größe des Marktes",
  preis: "Dein Preis",
  qualitaet: "Qualität",
  marke: "Bekanntheit",
  groesse: "Größe deiner Firma",
  verlass: "Zuverlässigkeit",
  konkurrenz: "Konkurrenz",
  stammkunden: "Gewohnheit der Kunden",
};
function Warum({ f, w }: { f: F; w: W }) {
  const e = f.erklaerung;
  if (!e) return null;
  const teile = e.teile.filter((t) => Math.abs(t.prozent) >= 0.5).sort((x, y) => Math.abs(y.prozent) - Math.abs(x.prozent));
  const max = Math.max(5, ...teile.map((t) => Math.abs(t.prozent)));
  return (
    <section>
      <h2>Warum sich die Nachfrage ändert</h2>
      <p>
        Vor {dauer(welt.jetzt() - e.seit)} wollten Kunden {ware(e.vorher, w)} im Monat, jetzt {zahl(e.jetzt)}.
        {!teile.length && " Kaum Bewegung."}
      </p>
      <ul className="gruende">
        {teile.map((t) => (
          <li key={t.grund}>
            <span>{GRUND[t.grund] ?? t.grund}</span>
            <i>
              <b className={t.prozent < 0 ? "minus" : "plus"} style={{ width: `${(Math.abs(t.prozent) / max) * 50}%` }} />
            </i>
            <span className="ziffern">
              {t.prozent > 0 ? "+" : "−"}
              {zahl(Math.abs(t.prozent))} %
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Personal({ f }: { f: F }) {
  const { a } = useSpiel();
  const z = f.zaehler;
  const wirkung = f.lohnwirkung - 1;
  return (
    <>
      <section>
        <div className="kennzahlen">
          <Kennzahl
            name="Beschäftigte"
            was="personal"
            wert={zahl(f.personal)}
            zusatz={f.ziel > f.personal ? `${f.ziel - f.personal} Stellen offen` : "alle Stellen besetzt"}
          />
          <Kennzahl name="Arbeitslosigkeit" was="arbeitslos" wert={prozent(a.land.arbeitslos, 1)} zusatz="im ganzen Land" />
        </div>
        <p>
          In diesem Monat: {z.eingestellt} eingestellt, {z.gekuendigt} haben gekündigt, {z.entlassen} entlassen.
        </p>
      </section>
      <section>
        <h2>Lohn</h2>
        <Feld
          name="Monatslohn"
          wert={f.lohn}
          min={Math.max(1, a.land.mindestlohn)}
          setze={(x) => welt.tu({ typ: "lohn", lohn: x }, "Neuer Lohn gilt ab sofort.")}
          hinweis={(x) => (
            <p className="leise">
              Durchschnitt im Land: {geld(a.land.lohnschnitt)}.{" "}
              {x !== null
                ? `Das macht ${geld(x * f.personal)} im Monat für alle.`
                : Math.abs(wirkung) < 0.01
                  ? "Du zahlst wie die anderen."
                  : `Deine Stellen wirken ${prozent(Math.abs(wirkung))} ${wirkung > 0 ? "attraktiver" : "schlechter"} als der Durchschnitt${f.kantine.aktiv ? ", Kantine eingerechnet" : ""}.`}
            </p>
          )}
        />
        <Schalter an={f.auto.lohn} setze={(x) => welt.tu({ typ: "automatik", lohn: x })} text="Lohn automatisch anpassen" />
      </section>
      <section>
        <h2>Stellen</h2>
        <Feld
          name="Gewünschte Beschäftigte"
          als="zahl"
          schritt={1}
          wert={f.ziel}
          setze={(x) => welt.tu({ typ: "stellen", ziel: x }, "Stellenplan geändert.")}
          hinweis={(x) =>
            x !== null && x < f.personal ? (
              <p className="hinweiszeile">
                Du entlässt sofort {f.personal - x}. Das kostet etwa {geld((f.personal - x) * f.lohn * a.regeln.abfindung)} Abfindung.
              </p>
            ) : (
              <p className="leise">
                Neue Leute kommen nach und nach. Je besser der Lohn, desto schneller. Sehr viele Menschen an wenigen Maschinen bringen kaum
                mehr.
              </p>
            )
          }
        />
        <Schalter an={f.auto.stellen} setze={(x) => welt.tu({ typ: "automatik", stellen: x })} text="Stellen automatisch anpassen" />
      </section>
      <section>
        <h2>Kantine</h2>
        <p>
          {f.kantine.aktiv ? "Deine Kantine läuft. " : "Mit eigenen Vorräten an Nahrung kochst du für deine Leute. "}
          Das wirkt wie {prozent(a.regeln.kantine)} mehr Lohn und verbraucht {zahl(f.kantine.proMonat)} Körbe im Monat. Vorrat:{" "}
          {zahl(f.vorrat.nahrung)}.
        </p>
      </section>
    </>
  );
}

function Bauplatz({ art, w }: { art: "maschine" | "anlage" | "lager"; w: string }) {
  const { a } = useSpiel();
  const f = a.firma as F;
  const eins = f.bauart.find((b) => b.art === art);
  const [n, setzeN] = useState(1);
  const [k, setzeK] = useState<Kosten | null>(null);
  const technik = a.maerkte.technik.preis;
  // biome-ignore lint/correctness/useExhaustiveDependencies: ein neuer Marktpreis verlangt eine neue Auskunft
  useEffect(() => {
    setzeK(null);
    return welt.frageKosten(art, n, setzeK) as unknown as () => void;
  }, [art, n, technik]);
  const kosten = n === 1 ? (eins?.kosten ?? 0) : k?.kosten;
  const zeit = n === 1 ? (eins?.dauer ?? 0) : k?.dauer;
  const reicht = kosten !== undefined && kosten <= f.kasse;
  return (
    <li>
      <div>
        <strong>{BAUART[art][0]}</strong>
        <span>{w}</span>
        <span>
          {kosten === undefined || zeit === undefined ? "Preis wird berechnet" : `${geld(kosten)}, fertig in ${dauer(zeit)}`}
          {kosten !== undefined && !reicht && `. Es fehlen ${geld(kosten - f.kasse)}`}
        </span>
      </div>
      <div className="stueck">
        <button type="button" className="dreh" aria-label="Weniger" disabled={n <= 1} onClick={() => setzeN(n - 1)}>
          −
        </button>
        <output className="ziffern">{n}</output>
        <button type="button" className="dreh" aria-label="Mehr" disabled={n >= 50} onClick={() => setzeN(n + 1)}>
          +
        </button>
        <Knopf
          aus={!reicht}
          tu={async () => {
            if ((await welt.tu({ typ: "bauen", art, anzahl: n }, "Der Bau beginnt.")).ok) setzeN(1);
          }}
        >
          Bauen
        </Knopf>
      </div>
    </li>
  );
}
function Ausbau({ f, w }: { f: F; w: W }) {
  const { a, geh } = useSpiel();
  const je = f.maschinen > 0 ? f.personal / f.maschinen : 0;
  return (
    <>
      <section>
        <h2>Bauen</h2>
        <p>
          Du hast {zahl(f.maschinen)} Maschinen und {f.lagerhallen} {f.lagerhallen === 1 ? "Lagerhalle" : "Lagerhallen"}.{" "}
          {f.maschinen > 0 && `Auf eine Maschine kommen ${je.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Beschäftigte. `}
          Gebaut wird mit Technik vom Markt ({stueckpreis(a.maerkte.technik.preis)} je Gerät), eigene Vorräte werden zuerst verbraucht.
        </p>
        {f.bauten.length > 0 && (
          <ul className="termine">
            {f.bauten.map((b) => (
              <Termin key={b.id} text={`${b.anzahl} ${BAUART[b.art][b.anzahl === 1 ? 0 : 1]}`} start={b.start} bis={b.fertig} />
            ))}
          </ul>
        )}
        <ul className="liste bau">
          <Bauplatz art="maschine" w="Mehr Ausstoß je Beschäftigtem" />
          <Bauplatz art="anlage" w={`Ersetzt ${a.regeln.anlageMaschinen} Maschinen, ist günstiger, dauert länger`} />
          <Bauplatz art="lager" w="Mehr Platz für Vorräte und große Aufträge" />
        </ul>
        <Schalter an={f.auto.wartung} setze={(x) => welt.tu({ typ: "automatik", wartung: x })} text="Verschleiß laufend ersetzen" />
        <p className="leise">
          {f.auto.wartung ? `Kostet zurzeit ${geld(f.raten.wartung)} im Monat.` : "Ohne Ersatz gehen nach und nach Maschinen verloren."}
        </p>
      </section>
      <section>
        <h2>Forschung</h2>
        {f.forschung ? (
          <ul className="termine">
            <Termin
              text={f.forschung.art === "verfahren" ? "Besseres Verfahren" : "Bessere Qualität"}
              start={f.forschung.start}
              bis={f.forschung.fertig}
            />
          </ul>
        ) : (
          <ul className="liste">
            {f.forschungsangebot.map((x) => (
              <li key={x.art}>
                <div>
                  <strong>
                    {x.art === "verfahren" ? "Besseres Verfahren" : "Bessere Qualität"}, Stufe {x.stufe + 1}
                  </strong>
                  <span>
                    {x.art === "verfahren" ? "Gleiche Leute und Maschinen stellen mehr her." : "Kunden sind bereit, mehr zu zahlen."}
                  </span>
                  <span>
                    {geld(x.kosten)}, dauert {dauer(x.dauer)}
                  </span>
                </div>
                <Knopf aus={x.kosten > f.kasse} tu={() => welt.tu({ typ: "forschen", art: x.art }, "Die Forschung läuft.")}>
                  Forschen
                </Knopf>
              </li>
            ))}
          </ul>
        )}
        <p className="leise">Die Konkurrenz holt langsam auf, ein Vorsprung schmilzt ohne neue Forschung.</p>
      </section>
      <section>
        <h2>Vorräte</h2>
        <dl className="werte">
          {BRANCHEN.filter((b) => b !== f.branche).map((b) => {
            const r = a.regeln.branchen[b];
            return (
              <div key={b}>
                <dt>{r.name}</dt>
                <dd>
                  {ware(f.vorrat[b], r)}{" "}
                  <small>
                    {b === "nahrung"
                      ? f.kantine.aktiv
                        ? "für die Kantine"
                        : "wäre für die Kantine"
                      : b === "energie"
                        ? "ersetzt Strom vom Markt"
                        : b === "technik"
                          ? "für Maschinen und Bau"
                          : f.geschenke.aktiv
                            ? `Kundengeschenke, ${zahl(f.geschenke.proMonat)} im Monat`
                            : "wären Kundengeschenke"}
                  </small>
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="leise">
          {w.verderb >= 0.1 ? `Deine Ware verdirbt: ${prozent(w.verderb)} des Lagers im Monat. ` : ""}Vorräte kaufst du bei anderen Firmen,
          am besten mit Rabatt bei Freunden.
        </p>
        <Knopf tu={() => geh("wirtschaft", "markt")}>Zum Markt</Knopf>
      </section>
    </>
  );
}

const BUCHUNG: Record<string, string> = {
  verkauf: "Verkauf an Haushalte",
  gewerbe: "Verkauf an Firmen",
  grosskunden: "Großkunden",
  staat: "Staatsaufträge",
  handel: "Handel mit Spielern",
  anteile: "Verkauf und Kauf von Anteilen",
  beteiligung: "Gewinne aus Beteiligungen",
  loehne: "Löhne",
  energie: "Strom",
  maschinen: "Bau und Maschinen",
  wartung: "Wartung",
  einkauf: "Einkauf und Verkauf ab Lager",
  forschung: "Forschung",
  werbung: "Werbung",
  abfindung: "Abfindungen",
  strafe: "Vertragsstrafen",
  zins: "Kreditzinsen",
  tilgung: "Tilgung",
  kredit: "Kredit erhalten",
  ausschuettung: "Ausschüttung an dich und Steuer",
  einlage: "Einlagen",
  sonstiges: "Sonstiges",
};
function Geld({ f }: { f: F }) {
  const { a, geh } = useSpiel();
  const r = f.raten;
  const zeilen = Object.keys(BUCHUNG).filter(
    (k) => (f.strom as Record<string, number>)[k] || (f.stromAlt as Record<string, number> | null)?.[k],
  );
  const s = (x: Record<string, number> | null) => Object.values(x ?? {}).reduce((p, q) => p + q, 0);
  const [weg, setzeWeg] = useState(false);
  return (
    <>
      <section>
        <h2>Laufender Betrieb</h2>
        <dl className="rechnung">
          <Posten n="Umsatz" w={r.umsatz} />
          <Posten n="Löhne" w={-r.loehne} />
          {r.energie > 0 && <Posten n="Strom" w={-r.energie} />}
          {r.wartung > 0 && <Posten n="Wartung" w={-r.wartung} />}
          {r.zins > 0 && <Posten n="Zinsen" w={-r.zins} />}
          <Posten n="Gewinn im Monat" w={r.gewinn} summe />
        </dl>
        <p className="leise">Hochgerechnet aus dem, was gerade läuft. Ein Spielmonat dauert {dauer(1 / a.zeit.monateProMs)}.</p>
      </section>
      <section>
        <h2>Privat und Firma</h2>
        <p>
          In der Firma liegen <strong className="ziffern">{geld(f.kasse)}</strong>, privat hast du{" "}
          <strong className="ziffern">{geld(a.ich.privat)}</strong>.
        </p>
        <Betrag
          name="Aus der Firma entnehmen"
          knopf="Entnehmen"
          max={Math.max(0, f.kasse)}
          tu={(g) => welt.tu({ typ: "entnehmen", betrag: g }, "Auf deinem Konto, nach Steuern.")}
        />
        <p className="leise">
          Davon gehen {prozent(a.regeln.gewinnsteuer)} Steuer ab{f.gesellschafter.length > 1 ? ", Mitinhaber bekommen ihren Anteil" : ""}.
        </p>
        <Betrag
          name="Privates Geld einlegen"
          knopf="Einlegen"
          max={Math.max(0, a.ich.privat)}
          tu={(g) => welt.tu({ typ: "einlegen", betrag: g }, "Eingezahlt.")}
        />
        <label className="regler">
          <span>
            Automatisch ausschütten: <b>{prozent(f.quote)}</b> des Überschusses im Monat
          </span>
          <select value={f.quote} onChange={(e) => welt.tu({ typ: "quote", quote: Number(e.target.value) }, "Gespeichert.")}>
            {[...new Set([0, 0.1, 0.25, 0.5, 0.75, 1, f.quote])]
              .sort((x, y) => x - y)
              .map((q) => (
                <option key={q} value={q}>
                  {prozent(q)}
                </option>
              ))}
          </select>
        </label>
        <p className="leise">Überschuss ist, was über der Reserve von {geld(f.reserve)} liegt.</p>
      </section>
      <section>
        <h2>Förderkredit</h2>
        {f.kredit.rest > 0 ? (
          <>
            <p>
              Noch offen: <strong className="ziffern">{geld(f.kredit.rest)}</strong>.{" "}
              {f.kredit.beginn > 0
                ? `Die Tilgung von ${geld(f.kredit.tilgung)} im Monat beginnt in ${dauer(f.kredit.beginn / a.zeit.monateProMs)}.`
                : `Du tilgst ${geld(f.kredit.tilgung)} im Monat.`}
            </p>
            <Betrag
              name="Vorzeitig tilgen"
              knopf="Tilgen"
              max={Math.min(f.kredit.rest, Math.max(0, f.kasse))}
              tu={(g) => welt.tu({ typ: "kreditTilgen", betrag: g }, "Getilgt.")}
            />
          </>
        ) : (
          <p>
            Die Förderbank leiht dir Geld für {prozent(a.regeln.zins, 1)} Zinsen im Spieljahr, zurückzuzahlen über {a.regeln.laufzeit}{" "}
            Spielmonate.
          </p>
        )}
        {f.kredit.rahmen > 100 && (
          <>
            <Betrag
              name="Kredit aufnehmen"
              knopf="Aufnehmen"
              max={f.kredit.rahmen}
              tu={(g) => welt.tu({ typ: "kreditAufnehmen", betrag: g }, "Das Geld ist da.")}
            />
            <p className="leise">
              Höchstens {geld(f.kredit.rahmen)}. Der Rahmen wächst mit dem Eigenkapital ({geld(f.eigenkapital)}).
            </p>
          </>
        )}
      </section>
      <section>
        <h2>Kassenbuch</h2>
        <table className="buch">
          <thead>
            <tr>
              <th scope="col">Posten</th>
              <th scope="col">Dieser Monat</th>
              <th scope="col">Voriger</th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map((k) => (
              <tr key={k}>
                <th scope="row">{BUCHUNG[k]}</th>
                <td>{mitVorzeichen((f.strom as Record<string, number>)[k] ?? 0)}</td>
                <td>{f.stromAlt ? mitVorzeichen((f.stromAlt as Record<string, number>)[k] ?? 0) : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Veränderung der Kasse</th>
              <td>{mitVorzeichen(s(f.strom as Record<string, number>))}</td>
              <td>{f.stromAlt ? mitVorzeichen(s(f.stromAlt as Record<string, number>)) : ""}</td>
            </tr>
          </tfoot>
        </table>
      </section>
      <section>
        <h2>Wem die Firma gehört</h2>
        <dl className="werte">
          {f.gesellschafter.map((g) => (
            <div key={g.name}>
              <dt>{g.name}</dt>
              <dd>{prozent(g.bp / 10000, 2)}</dd>
            </div>
          ))}
        </dl>
        {f.beteiligungen.length > 0 && (
          <>
            <h3>Deine Beteiligungen</h3>
            <dl className="werte">
              {f.beteiligungen.map((g) => (
                <div key={g.firma}>
                  <dt>{g.name}</dt>
                  <dd>{prozent(g.bp / 10000, 2)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <p className="leise">
          Bis zu {prozent(a.regeln.hoechstVerkaufAnteile)} kannst du an andere Spielerfirmen verkaufen. Das Geld fließt in deine Firma.
        </p>
        <Knopf tu={() => geh("leute", "handel")}>Anteile anbieten</Knopf>
      </section>
      <section>
        <h2>Firma schließen</h2>
        <p>Alle werden entlassen, Schulden beglichen, der Rest gehört dir. Startkapital gibt es erst nach einer Wartezeit wieder.</p>
        <Knopf art="gefahr" tu={() => setzeWeg(true)}>
          Firma aufgeben
        </Knopf>
        {weg && (
          <Blatt titel={`${f.name} wirklich schließen?`} zu={() => setzeWeg(false)}>
            <p>Das lässt sich nicht rückgängig machen. {f.personal} Beschäftigte verlieren ihre Arbeit.</p>
            <Knopf
              art="gefahr"
              voll
              tu={async () => {
                if ((await welt.tu({ typ: "aufgeben" })).ok) {
                  setzeWeg(false);
                  geh("leben");
                }
              }}
            >
              Endgültig schließen
            </Knopf>
          </Blatt>
        )}
      </section>
    </>
  );
}
function Posten({ n, w, summe }: { n: string; w: number; summe?: boolean }) {
  return (
    <div className={summe ? "summe" : ""}>
      <dt>{n}</dt>
      <dd className="ziffern">{geld(w)}</dd>
    </div>
  );
}

function Auftraege({ f, w }: { f: F; w: W }) {
  const { a } = useSpiel();
  const offen = f.lieferungen.filter((l) => l.rest > 0);
  return (
    <>
      <section>
        <h2>Anfragen von Großkunden</h2>
        {!f.anfragen.length && <p>Gerade keine. Anfragen kommen mehrmals in der Stunde, auch wenn du nicht da bist.</p>}
        <ul className="karten">
          {f.anfragen.map((x) => (
            <li key={x.id}>
              <header>
                <strong>{x.kunde}</strong>
                <Rest bis={x.bis} />
              </header>
              <p>
                {ware(x.menge, w)} zu je <b>{stueckpreis(x.gebot)}</b>, zusammen {geld(x.gebot * x.menge)}.
                {x.letztesAngebot ? ` Deine ${stueckpreis(x.letztesAngebot)} waren zu viel.` : ""}
              </p>
              <div className="reihe">
                <Knopf art="haupt" tu={() => welt.tu({ typ: "anfrageAnnehmen", id: x.id }, "Vertrag geschlossen.")}>
                  Annehmen
                </Knopf>
                <Knopf art="leise" tu={() => welt.tu({ typ: "anfrageAblehnen", id: x.id })}>
                  Ablehnen
                </Knopf>
              </div>
              <Betrag
                key={x.letztesAngebot ?? 0}
                name="Oder mehr verlangen, je Stück"
                knopf="Vorschlagen"
                vorschlag={Math.max(x.gebot + 1, Math.round(((x.letztesAngebot ?? f.preis * 1.04) + x.gebot) / 2))}
                tu={async (g) => {
                  const r = await welt.tu({ typ: "anfrageGegenangebot", id: x.id, preis: g });
                  if (r.ok)
                    welt.hinweis(
                      r.text === "angenommen"
                        ? "Einverstanden! Vertrag geschlossen."
                        : r.text === "abgebrochen"
                          ? "Zu viel. Der Kunde ist gegangen."
                          : "Zu teuer, aber der Kunde hat sein Gebot erhöht.",
                      r.text === "angenommen",
                    );
                  return r;
                }}
              />
            </li>
          ))}
        </ul>
        <p className="leise">
          Jeder Kunde hat eine Schmerzgrenze, die du nicht kennst. Wer zu oft oder viel zu viel verlangt, verliert ihn.
        </p>
      </section>
      <section>
        <h2>Ausschreibungen des Staates</h2>
        <p className="leise">Das niedrigste Gebot gewinnt. Du siehst alle, bieten kannst du für {w.name}.</p>
        {!a.ausschreibungen.length && <p>Gerade ist nichts ausgeschrieben.</p>}
        <ul className="karten">
          {a.ausschreibungen.map((x) => {
            const r = a.regeln.branchen[x.branche];
            return (
              <li key={x.id} style={{ "--f": FARBE[x.branche] } as React.CSSProperties}>
                <header>
                  <strong>
                    <i className="punkt" />
                    {x.titel}
                  </strong>
                  <Rest bis={x.bis} />
                </header>
                <p>
                  {ware(x.menge, r)} {r.name}.{" "}
                  {x.gebot ? (
                    <>
                      Bestes Gebot: <b>{stueckpreis(x.gebot.preis)}</b> von {x.gebot.eigen ? "dir" : x.gebot.firma}.
                    </>
                  ) : (
                    `Noch kein Gebot, höchstens ${stueckpreis(x.hoechstpreis)} je Stück.`
                  )}
                </p>
                {x.gebot?.eigen ? (
                  <span className="stempel">Du führst</span>
                ) : x.branche === f.branche ? (
                  <Betrag
                    key={x.naechstes}
                    name={`Dein Gebot je ${r.einheit}`}
                    knopf="Bieten"
                    vorschlag={x.naechstes}
                    max={x.naechstes}
                    tu={(g) => welt.tu({ typ: "bieten", id: x.id, preis: g }, "Du führst.")}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
      <section>
        <h2>Zu liefern</h2>
        {offen.length ? (
          <ul className="termine">
            {offen.map((l) => (
              <Termin key={l.id} bis={l.bis} text={`${l.kunde}: ${ware(l.rest, w)} von ${zahl(l.menge)}, je ${stueckpreis(l.preis)}`} />
            ))}
          </ul>
        ) : (
          <p>Alles ausgeliefert.</p>
        )}
        <p className="leise">
          Verträge werden laufend aus der Produktion bedient und bei Lieferung bezahlt. Was am Ende fehlt, kostet{" "}
          {prozent(a.regeln.vertragsstrafe)} Strafe und etwas Ruf.
        </p>
      </section>
    </>
  );
}

const anteilText = (x: { anteil: number; anteilGenau: boolean }) =>
  x.anteilGenau ? prozent(x.anteil, 1) : x.anteil >= 0.4 ? "über 40 %" : x.anteil > 0 ? `ab ${prozent(x.anteil)}` : "unter 5 %";
export { anteilText };
export const QUALITAET = ["", "einfach", "solide", "gut", "sehr gut", "erstklassig"];
function Markt() {
  const { a, zeig } = useSpiel();
  const [b, setze] = useState(a.firma?.branche ?? "nahrung");
  const [alle, setzeAlle] = useState(false);
  const m = a.maerkte[b];
  const r = a.regeln.branchen[b];
  const v = a.land.verlaufTag.length > 2 ? a.land.verlaufTag : a.land.verlauf;
  const i = BRANCHEN.indexOf(b);
  const firmen = alle ? m.firmen : m.firmen.slice(0, 12);
  const fehlt = m.firmen.find((f) => f.eigen && !firmen.includes(f));
  return (
    <section>
      <fieldset className="branchenwahl" aria-label="Branche">
        {BRANCHEN.map((k) => (
          <button key={k} type="button" aria-pressed={k === b} onClick={() => setze(k)} style={{ "--f": FARBE[k] } as React.CSSProperties}>
            <i className="punkt" />
            {a.regeln.branchen[k].name}
            <small className="ziffern">{stueckpreis(a.maerkte[k].preis)}</small>
          </button>
        ))}
      </fieldset>
      <p>
        Im ganzen Land wollen Haushalte und Firmen über {ware(m.nachfrage, r)} im Monat. Kunden reagieren {r.reaktion} auf Preise.
        {m.unbedient > 0.03 ? ` Zurzeit gehen ${prozent(m.unbedient)} leer aus, hier fehlt Angebot.` : ""}
        {m.deckel ? ` Es gilt ein Preisdeckel von ${stueckpreis(m.deckel)}.` : ""}
      </p>
      <Diagramm
        titel={`Marktpreis je ${r.einheit}`}
        art={v === a.land.verlaufTag ? "tag" : undefined}
        zeiten={v.map((p) => p.zeit)}
        linien={[{ name: r.name, farbe: FARBE[b], werte: v.map((p) => p.preise[i] ?? 0) }]}
        format={stueckpreis}
      />
      <table className="firmen">
        <thead>
          <tr>
            <th scope="col">Firma</th>
            <th scope="col">Preis</th>
            <th scope="col">Anteil</th>
          </tr>
        </thead>
        <tbody>
          {[...firmen, ...(fehlt ? [fehlt] : [])].map((f) => (
            <tr key={f.id} className={f.eigen ? "eigen" : ""}>
              <th scope="row">
                <button type="button" onClick={() => zeig({ art: "firma", id: f.id })}>
                  {f.name}
                  <small>
                    {f.eigen ? "deine Firma" : f.besitzer ? (a.leute.find((l) => l.id === f.besitzer)?.name ?? "") : "KI-Firma"}, Qualität{" "}
                    {QUALITAET[f.qualitaet]}
                  </small>
                </button>
              </th>
              <td>{stueckpreis(f.preis)}</td>
              <td>{anteilText(f)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {m.firmen.length > 12 && (
        <button type="button" className="textknopf" onClick={() => setzeAlle(!alle)}>
          {alle ? "Weniger zeigen" : `Alle ${m.firmen.length} Firmen zeigen`}
        </button>
      )}
    </section>
  );
}
