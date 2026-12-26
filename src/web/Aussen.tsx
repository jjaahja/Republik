/** Tafeln Außenpolitik und Meldungen, dazu die Schritte gegenüber einem einzelnen Staat. */
import { spiel } from "../../spiel.config.ts";
import { useState } from "react";
import { regionZellen, VERWALTUNG } from "../shared/vertrag.ts";
import type { Angebot, Bund, Krieg, Meldung } from "../sim/index.ts";
import { Dienste } from "./Dienste.tsx";
import { datumKurz, menschen, prozent, zahl } from "./format.ts";
import { bedingungen } from "./Frieden.tsx";
import { Handel } from "./Industrie.tsx";
import { leererVertrag, besitzVon, FEIND, FREUND, nameVon, rechtVon, staatNr } from "./lage.ts";
import { spieldatum } from "./spieldatum.ts";
import { gefechtBei } from "./verlaufslage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Bestaetigen, Knopf, Kopf, Wahl, Wert, Zeichen } from "./teile.tsx";
import { welt } from "./welt.ts";

export const ANGEBOT = {
  pakt: "Verteidigungsbündnis",
  durchmarsch: "Durchmarsch",
  waffenruhe: "Waffenruhe",
  frieden: "Friedensvertrag",
  bund: "Einladung in eine Allianz",
} as const;
const STIMMUNG = [
  "Im Land wächst die Kriegsmüdigkeit.",
  "Der Rückhalt im Land ist schwach.",
  "Der Rückhalt im Land ist gebrochen.",
] as const;
const tage = (stunden: number) => {
  const t = Math.max(1, Math.ceil(stunden / 24));
  return t === 1 ? "1 Tag" : `${t} Tage`;
};

function StaatKnopf({ s, nr }: { s: Steuerung; nr: number }) {
  return (
    <button type="button" className="staatname" onClick={() => s.zeigeStaat(nr)}>
      {nameVon(s.k, nr)}
    </button>
  );
}
function Reihe({ s, l }: { s: Steuerung; l: number[] }) {
  return (
    <p className="namen">
      {l.map((x) => (
        <StaatKnopf key={x} s={s} nr={x} />
      ))}
    </p>
  );
}

type Teil = "lage" | "vertraege" | "besatzung" | "dienste";
// Merkt sich den Reiter, solange die Seite offen ist: Aus einem Vertrag kommt man dorthin zurück, wo man war
let zuletzt: Teil = "lage";

export function Aussen({ s, start }: { s: Steuerung; start?: Teil | undefined }) {
  const { a, k } = s;
  const [teil, setze] = useState<Teil>(start ?? zuletzt);
  const ich = staatNr(k, a.ich.staat);
  const mein = ich >= 0;
  zuletzt = teil;
  return (
    <>
      <Kopf titel="Außenpolitik" zu={() => s.oeffne(null)} />
      {mein && (
        <Wahl
          name="Bereich"
          wert={teil}
          werte={[
            ["lage", "Lage"],
            ["vertraege", "Verträge"],
            ["besatzung", "Besatzung"],
            ["dienste", "Dienste"],
          ]}
          setze={setze}
        />
      )}
      {mein && teil === "vertraege" ? (
        <Vertraege s={s} ich={ich} />
      ) : mein && teil === "besatzung" ? (
        <Besatzung s={s} ich={ich} />
      ) : mein && teil === "dienste" ? (
        <Dienste s={s} />
      ) : (
        <LageTeil s={s} ich={ich} />
      )}
    </>
  );
}

function LageTeil({ s, ich }: { s: Steuerung; ich: number }) {
  const { a, k } = s;
  const { welt: w } = a;
  const jetzt = a.zeit.stunde;
  const anUns = a.angebote.filter((g) => g.an === ich);
  const vonUns = a.angebote.filter((g) => g.von === ich);
  const abstimmungen = w.antraege.filter((x) => w.buende.some((b) => b.id === x.bund && b.mitglieder.includes(ich)));
  const freunde = verbuendete(a, ich);
  return (
    <>
      {anUns.length > 0 && (
        <section>
          <h3>Angebote an uns</h3>
          <ul className="liste">
            {anUns.map((g) => (
              <AngebotZeile key={g.id} s={s} g={g} />
            ))}
          </ul>
        </section>
      )}
      {abstimmungen.length > 0 && (
        <section>
          <h3>Abstimmungen</h3>
          <ul className="liste">
            {abstimmungen.map((x) => {
              const bund = w.buende.find((b) => b.id === x.bund);
              return (
                <li key={x.id} className="hoch">
                  <div>
                    <strong>
                      {nameVon(k, x.staat)} möchte zu „{bund?.name}“
                    </strong>
                    <span>
                      {x.ja.length} dafür, {x.nein.length} dagegen, noch {tage(x.bis - jetzt)}. Nötig sind{" "}
                      {Math.round(spiel.diplomatie.beitrittMehrheit * 100)} % der Stimmen.
                    </span>
                  </div>
                  <Wahl
                    name={`Unsere Stimme zu ${nameVon(k, x.staat)}`}
                    wert={x.ja.includes(ich) ? 1 : x.nein.includes(ich) ? 0 : -1}
                    werte={[
                      [1, "Dafür"],
                      [0, "Dagegen"],
                    ]}
                    setze={(y) => welt.tu({ typ: "bund.stimmen", antrag: x.id, ja: y === 1 }, "Stimme abgegeben.")}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {w.ultimaten.length > 0 && (
        <section>
          <h3>Ultimaten</h3>
          <ul className="liste">
            {w.ultimaten.map((u) => (
              <li key={`${u.von}/${u.an}`}>
                <div>
                  <strong>
                    {nameVon(k, u.von)} gegen {nameVon(k, u.an)}
                  </strong>
                  <span>Krieg in {u.ab - jetzt} Stunden</span>
                </div>
                {u.von === ich && <Knopf tu={() => welt.tu({ typ: "krieg.absagen", an: u.an })}>Zurücknehmen</Knopf>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Kriege</h3>
        {w.kriege.map((x) => (
          <KriegZeile key={x.id} s={s} w={x} ich={ich} freunde={freunde} />
        ))}
        {!w.kriege.length && <p className="leise">Gerade herrscht nirgends Krieg.</p>}
      </section>
      {vonUns.length > 0 && (
        <section>
          <h3>Unsere Angebote</h3>
          <ul className="liste">
            {vonUns.map((g) => (
              <li key={g.id}>
                <div>
                  <strong>
                    {ANGEBOT[g.art]}, {nameVon(k, g.an)}
                  </strong>
                  <span>offen, noch {tage(g.bis - jetzt)}</span>
                </div>
                <Knopf tu={() => welt.tu({ typ: "angebot.zurueckziehen", id: g.id })}>Zurückziehen</Knopf>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Wertung s={s} />
    </>
  );
}
/** Alle, denen ein Staat beistehen muss: aus Pakten und Allianzen */
function verbuendete(a: Steuerung["a"], x: number): number[] {
  const m = new Set(a.welt.pakte.flatMap(([p, q]) => (p === x ? [q] : q === x ? [p] : [])));
  for (const b of a.welt.buende) if (b.mitglieder.includes(x)) for (const y of b.mitglieder) if (y !== x) m.add(y);
  return [...m];
}

function Vertraege({ s, ich }: { s: Steuerung; ich: number }) {
  const { a, k } = s;
  const { welt: w } = a;
  const jetzt = a.zeit.stunde;
  const nachName = (x: number, y: number) => nameVon(k, x).localeCompare(nameVon(k, y), "de");
  const pakte = w.pakte.flatMap(([x, y, bis]) => (x === ich ? [[y, bis] as const] : y === ich ? [[x, bis] as const] : []));
  const neutral = w.neutral.find((x) => x[0] === ich)?.[1] ?? 0;
  const zahlungen = w.reparationen.filter((x) => x[0] === ich || x[1] === ich);
  const buende = [...w.buende].sort((x, y) => Number(y.mitglieder.includes(ich)) - Number(x.mitglieder.includes(ich)) || x.id - y.id);
  return (
    <>
      {neutral > jetzt && <p className="hinweiszeile">Wir sind zur Neutralität verpflichtet, noch {tage(neutral - jetzt)}.</p>}
      <section>
        <h3>Allianzen</h3>
        {buende.map((b) => (
          <BundZeile key={b.id} s={s} b={b} ich={ich} neutral={neutral > jetzt} />
        ))}
        {!buende.length && <p className="leise">Es gibt keine.</p>}
        {neutral <= jetzt && <Gruendung />}
      </section>
      <section>
        <h3>Bündnisse mit einzelnen Staaten</h3>
        {pakte.length ? (
          <Reihe s={s} l={pakte.map((f) => f[0]).sort(nachName)} />
        ) : (
          <p className="leise">Keine. Tippe auf einen Staat, um ihm eins anzubieten.</p>
        )}
        {pakte.some((f) => f[1]) && (
          <p className="leise">
            Gekündigt:{" "}
            {pakte
              .filter((f) => f[1])
              .map((f) => `${nameVon(k, f[0])}, noch ${tage(f[1] - jetzt)}`)
              .join("; ")}
          </p>
        )}
      </section>
      {(a.durchmarsch.wir.length > 0 || a.durchmarsch.uns.length > 0) && (
        <section>
          <h3>Durchmarsch</h3>
          <ul className="liste">
            {a.durchmarsch.wir.map((x) => (
              <li key={`w${x}`}>
                <div>
                  <strong>{nameVon(k, x)}</strong>
                  <span>lässt uns durch</span>
                </div>
              </li>
            ))}
            {a.durchmarsch.uns.map((x) => (
              <li key={`u${x}`}>
                <div>
                  <strong>{nameVon(k, x)}</strong>
                  <span>darf durch unser Land</span>
                </div>
                <Knopf tu={() => welt.tu({ typ: "durchmarsch.entziehen", wem: x })}>Entziehen</Knopf>
              </li>
            ))}
          </ul>
        </section>
      )}
      {zahlungen.length > 0 && (
        <section>
          <h3>Reparationen</h3>
          <ul className="liste">
            {zahlungen.map(([von, an, anteil, bis]) => (
              <li key={`${von}/${an}`}>
                <div>
                  <strong>{von === ich ? `Wir liefern an ${nameVon(k, an)}` : `${nameVon(k, von)} liefert an uns`}</strong>
                  <span>
                    {anteil} % der Rüstung, noch {tage(bis - jetzt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Sanktionen s={s} ich={ich} />
      {w.frieden.length > 0 && (
        <section>
          <h3>Geschlossene Friedensverträge</h3>
          {[...w.frieden].reverse().map((f) => (
            <details key={f.id} className="waren">
              <summary>
                {nameVon(k, f.a)} und {nameVon(k, f.b)} <strong className="ziffern">{datumKurz(spieldatum(a.zeit.start, f.stunde))}</strong>
              </summary>
              <ul className="bedingungen">
                {bedingungen(k, f.vertrag).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </details>
          ))}
        </section>
      )}
    </>
  );
}
function BundZeile({ s, b, ich, neutral }: { s: Steuerung; b: Bund; ich: number; neutral: boolean }) {
  const { a, k } = s;
  const [einladen, setzeEinladen] = useState(-1);
  const jetzt = a.zeit.stunde;
  const mein = b.mitglieder.includes(ich);
  const geht = b.austritt.find((x) => x[0] === ich)?.[1] ?? 0;
  const antrag = a.welt.antraege.some((x) => x.bund === b.id && x.staat === ich);
  const namen = [...b.mitglieder].sort((x, y) => nameVon(k, x).localeCompare(nameVon(k, y), "de"));
  const gaeste = k.staaten
    .map((st, i) => [i, st.name] as const)
    .filter(([i]) => !b.mitglieder.includes(i) && !a.welt.kapituliert.includes(i) && s.seiten[i] !== FEIND)
    .sort((x, y) => x[1].localeCompare(y[1], "de"));
  return (
    <details className="waren bund" open={mein && b.mitglieder.length < 8}>
      <summary>
        {b.name}{" "}
        <strong>
          {!mein ? `${b.mitglieder.length} Staaten` : b.mitglieder.length > 1 ? `wir und ${b.mitglieder.length - 1}` : "nur wir"}
        </strong>
      </summary>
      <Reihe s={s} l={namen} />
      {b.austritt.length > 0 && (
        <p className="leise">Austritt läuft: {b.austritt.map((x) => `${nameVon(k, x[0])}, noch ${tage(x[1] - jetzt)}`).join("; ")}</p>
      )}
      {mein ? (
        <>
          <Auswahlfeld name="Einladen" wert={einladen} werte={[[-1, "Staat wählen"], ...gaeste]} setze={setzeEinladen} />
          <div className="reihe">
            {einladen >= 0 && (
              <Knopf
                art="haupt"
                tu={async () => {
                  if ((await welt.tu({ typ: "bund.einladen", bund: b.id, wen: einladen }, `${nameVon(k, einladen)} eingeladen.`)).ok)
                    setzeEinladen(-1);
                }}
              >
                Einladung schicken
              </Knopf>
            )}
            {!geht && (
              <Bestaetigen
                knopf="Austreten"
                frage={`Der Beistand gilt noch ${tage(spiel.diplomatie.kuendigungStunden)}, danach steht euch aus „${b.name}“ niemand mehr bei.`}
                ja="Ja, austreten"
                tu={() => welt.tu({ typ: "bund.austreten", bund: b.id })}
              />
            )}
          </div>
        </>
      ) : antrag ? (
        <p className="leise">Unser Antrag liegt den Mitgliedern vor.</p>
      ) : (
        !neutral && (
          <Knopf tu={() => welt.tu({ typ: "bund.beantragen", bund: b.id }, "Antrag gestellt. Die Mitglieder stimmen ab.")}>
            Aufnahme beantragen
          </Knopf>
        )
      )}
    </details>
  );
}
function Gruendung() {
  const [name, setze] = useState<string | null>(null);
  if (name === null) return <Knopf tu={() => setze("")}>Allianz gründen</Knopf>;
  return (
    <form
      className="schreiben"
      onSubmit={async (e) => {
        e.preventDefault();
        if ((await welt.tu({ typ: "bund.gruenden", name })).ok) setze(null);
      }}
    >
      <input
        aria-label="Name der Allianz"
        placeholder="Name der Allianz"
        value={name}
        maxLength={24}
        onChange={(e) => setze(e.target.value)}
      />
      <button type="submit" className="rund" aria-label="Gründen">
        <Zeichen n="haken" />
      </button>
    </form>
  );
}

const GRUENDE = [
  ["dauer", "Kriegsdauer"],
  ["verluste", "Gefallene"],
  ["mangel", "Mangel an Rohstoffen und Strom"],
  ["land", "Landgewinn und Landverlust"],
  ["erholung", "Erholung im Frieden"],
] as const;
/** Rückhalt im Land mit seinen Ursachen. Steht hier und in der Tafel Rüstung. */
export function Rueckhalt({ s }: { s: Steuerung }) {
  const h = s.a.heer;
  if (!h) return null;
  const { voll } = spiel.rueckhalt;
  const da = GRUENDE.filter(([g]) => Math.abs(h.gruende[g]) >= 0.005);
  return (
    <section>
      <h3>Rückhalt im Land</h3>
      <Balken n="Die Bevölkerung trägt den Kurs mit" wert={h.rueckhalt / 100} gut={voll / 100} text={zahl(h.rueckhalt)} />
      <p className="leise">
        {h.rueckhalt < voll
          ? "Es melden sich weniger Rekruten, die Betriebe arbeiten langsamer und die Truppe kämpft schlechter."
          : `Unter ${voll} fehlen Rekruten, Rüstung und Kampfkraft.`}
      </p>
      {da.length > 0 && (
        <>
          <p>Veränderung im Monat</p>
          <dl className="werte">
            {da.map(([g, n]) => (
              <Wert key={g} n={n}>
                {h.gruende[g] > 0 ? "+" : ""}
                {(h.gruende[g] * 30).toLocaleString("de-DE", { maximumFractionDigits: 1 })}
              </Wert>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
function Besatzung({ s, ich }: { s: Steuerung; ich: number }) {
  const { a, k } = s;
  const c = spiel.besatzung;
  const alle = Object.entries(a.besatzung).map(([r, x]) => [Number(r), ...x] as const);
  const unsere = alle.filter((x) => x[1] === ich).sort((x, y) => y[4] * y[3] - x[4] * x[3]);
  const verloren = alle.filter((x) => x[2] === ich).sort((x, y) => y[3] - x[3]);
  const h = a.heer;
  const ort = (r: number) => regionZellen(k, r).find((i) => besitzVon(k, a, i) !== rechtVon(k, a, i)) ?? regionZellen(k, r)[0] ?? 0;
  return (
    <>
      <Rueckhalt s={s} />
      <section>
        <h3>Von uns besetzt</h3>
        {h && unsere.length > 0 && (
          <>
            <Wahl
              name="Verwaltung"
              wert={h.verwaltung}
              werte={[
                [0, "Selbstverwaltung"],
                [1, "Militär"],
                [2, "Harte Hand"],
              ]}
              setze={(stufe) => welt.tu({ typ: "besatzung.verwaltung", stufe }, `${VERWALTUNG[stufe as 0 | 1 | 2]} eingeführt.`)}
            />
            <p className="leise">
              Wir nutzen {prozent(c.ertrag[h.verwaltung] ?? 0)} vom Wert des Landes. Ohne Truppen stiege der Widerstand bis auf{" "}
              {c.widerstand[h.verwaltung]}. Er kostet Soldaten, stört den Nachschub und mindert den Ertrag. {c.halbeJeTausend} Soldaten je
              1.000 Einwohner halbieren ihn. Ein Friedensvertrag beendet ihn.
            </p>
            <ul className="liste">
              {unsere.map(([r, , recht, bev, w, strebt, dichte]) => (
                <li key={r}>
                  <div>
                    <strong>{k.regionen[r]?.name}</strong>
                    <span>
                      {nameVon(k, recht)}, {menschen(bev)} Einwohner. Widerstand {w}
                      {Math.abs(strebt - w) >= 3 ? (strebt > w ? `, steigt bis ${strebt}` : `, sinkt bis ${strebt}`) : ""}. Vor Ort{" "}
                      {dichte.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Soldaten je 1.000 Einwohner
                    </span>
                  </div>
                  <Knopf tu={() => s.zeige(ort(r))}>Zeigen</Knopf>
                </li>
              ))}
            </ul>
          </>
        )}
        {!unsere.length && <p className="leise">Kein Gebiet. Erobertes Land gilt als besetzt, bis ein Friedensvertrag es abtritt.</p>}
      </section>
      {verloren.length > 0 && (
        <section>
          <h3>Unser Land in fremder Hand</h3>
          <ul className="liste">
            {verloren.map(([r, herr, , bev, w]) => (
              <li key={r}>
                <div>
                  <strong>{k.regionen[r]?.name}</strong>
                  <span>
                    besetzt von {nameVon(k, herr)}, {menschen(bev)} Einwohner. Widerstand {w}
                  </span>
                </div>
                <Knopf tu={() => s.zeige(ort(r))}>Zeigen</Knopf>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
function Sanktionen({ s, ich }: { s: Steuerung; ich: number }) {
  const l = s.a.welt.sanktionen;
  const zeile = (titel: string, x: number[]) =>
    x.length > 0 && (
      <details className="waren">
        <summary>
          {titel} <strong className="ziffern">{x.length}</strong>
        </summary>
        <Reihe s={s} l={x.sort((p, q) => nameVon(s.k, p).localeCompare(nameVon(s.k, q), "de"))} />
      </details>
    );
  const wir = (wie: number) => l.filter((x) => x[0] === ich && x[2] === wie).map((x) => x[1]);
  const uns = (wie: number) => l.filter((x) => x[1] === ich && x[2] === wie).map((x) => x[0]);
  if (ich < 0 || !l.some((x) => x[0] === ich || x[1] === ich)) return null;
  return (
    <section>
      <h3>Sanktionen</h3>
      {zeile("Wir handeln nicht mit", wir(2))}
      {zeile("Von uns keine Technik für", wir(1))}
      {zeile("Mit uns handeln nicht", uns(2))}
      {zeile("Keine Technik für uns von", uns(1))}
    </section>
  );
}
function AngebotZeile({ s, g }: { s: Steuerung; g: Angebot }) {
  return (
    <li className="hoch">
      <div>
        <strong>
          {nameVon(s.k, g.von)}: {ANGEBOT[g.art]}
        </strong>
        <span>
          {g.art === "waffenruhe"
            ? `Jeder behält, was er hat. Danach ${spiel.diplomatie.ruheTage} Tage kein neuer Krieg.`
            : g.art === "pakt"
              ? "Ihr steht einander bei, wenn jemand angegriffen wird."
              : g.art === "bund"
                ? `Die Mitglieder von „${s.a.welt.buende.find((b) => b.id === g.bund)?.name}“ stimmen danach über euch ab.`
                : g.art === "frieden"
                  ? bedingungen(s.k, g.vertrag ?? leererVertrag())[0]
                  : "Ihre Truppen dürfen durch euer Land, eure nicht durch ihres."}{" "}
          Noch {tage(g.bis - s.a.zeit.stunde)}.
        </span>
      </div>
      <div className="reihe">
        {g.vertrag ? (
          <Knopf art="haupt" tu={() => g.vertrag && s.oeffne({ art: "frieden", mit: g.von, v: g.vertrag, angebot: g.id })}>
            Bedingungen ansehen
          </Knopf>
        ) : (
          <Knopf art="haupt" tu={() => welt.tu({ typ: "angebot.antworten", id: g.id, ja: true }, "Angenommen.")}>
            Annehmen
          </Knopf>
        )}
        <Knopf tu={() => welt.tu({ typ: "angebot.antworten", id: g.id, ja: false }, "Abgelehnt.")}>Ablehnen</Knopf>
      </div>
    </li>
  );
}
function KriegZeile({ s, w, ich, freunde }: { s: Steuerung; w: Omit<Krieg, "bewegung">; ich: number; freunde: number[] }) {
  const { a } = s;
  const dabei = w.a.includes(ich) || w.b.includes(ich);
  const haupt = [w.angreifer, w.verteidiger];
  const gegner = haupt.find((x) => x !== ich) ?? -1;
  const verhandelt = haupt.includes(ich);
  const helfen = (["a", "b"] as const).filter((x) => !dabei && w[x].some((y) => freunde.includes(y)));
  return (
    <article className={`krieg${dabei ? " unser" : ""}`}>
      <Reihe s={s} l={w.a} />
      <p className="leise">gegen</p>
      <Reihe s={s} l={w.b} />
      <p className="leise">seit {datumKurz(spieldatum(a.zeit.start, w.seit))}</p>
      {ich >= 0 && dabei && !verhandelt && (
        <p className="leise">
          Über Frieden verhandeln {nameVon(s.k, w.angreifer)} und {nameVon(s.k, w.verteidiger)}.
        </p>
      )}
      <div className="reihe">
        {verhandelt && (
          <Knopf art="haupt" tu={() => s.oeffne({ art: "frieden", mit: gegner, v: leererVertrag() })}>
            Frieden aushandeln
          </Knopf>
        )}
        {verhandelt && !a.angebote.some((g) => g.art === "waffenruhe" && g.von === ich && g.an === gegner) && (
          <Knopf tu={() => welt.tu({ typ: "angebot.machen", art: "waffenruhe", an: gegner }, "Waffenruhe angeboten.")}>
            Waffenruhe anbieten
          </Knopf>
        )}
        {helfen.map((x) => (
          <Bestaetigen
            key={x}
            knopf={`${nameVon(s.k, w[x].find((y) => freunde.includes(y)) ?? -1)} beistehen`}
            frage={`Euer Staat tritt sofort in den Krieg ein, gegen ${w[x === "a" ? "b" : "a"].map((y) => nameVon(s.k, y)).join(", ")}.`}
            ja="Ja, in den Krieg eintreten"
            tu={() => welt.tu({ typ: "krieg.beistehen", krieg: w.id, seite: x })}
          />
        ))}
      </div>
    </article>
  );
}
function Wertung({ s }: { s: Steuerung }) {
  const { a, k } = s;
  if (!a.wertung.length) return null;
  const vorbei = a.zeit.stunde >= a.zeit.ende;
  if (a.welt.ausgang)
    return (
      <section>
        <h3>Endstand</h3>
        <p>Der Atomkrieg hat die Partie beendet. Niemand hat gewonnen.</p>
      </section>
    );
  return (
    <section>
      <h3>{vorbei ? "Endstand" : "Punkte"}</h3>
      <p className="leise">
        100 heißt unverändert seit dem Start. Es zählen Einwohner und Wirtschaft im Land, abzüglich eigener Verluste.
        {!vorbei && ` Gewertet wird am ${datumKurz(spieldatum(a.zeit.start, a.zeit.ende))}.`}
      </p>
      <ol className="punkte">
        {a.wertung.map((x) => (
          <li key={x.staat} className={k.staaten[x.staat]?.id === a.ich.staat ? "ich" : ""}>
            <strong>{nameVon(k, x.staat)}</strong>
            <span>
              {a.spieler
                .filter((p) => p.staat === k.staaten[x.staat]?.id)
                .map((p) => p.name)
                .join(", ")}
            </span>
            <b className="ziffern">{x.kapituliert ? "kapituliert" : x.punkte.toLocaleString("de-DE")}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Mögliche Schritte gegenüber einem Staat, gezeigt in der Auskunft */
export function Beziehung({ s, nr }: { s: Steuerung; nr: number }) {
  const { a, k, seiten } = s;
  const ich = staatNr(k, a.ich.staat);
  if (ich < 0 || nr === ich || !a.heer || a.heer.kapituliert) return null;
  const name = nameVon(k, nr);
  const jetzt = a.zeit.stunde;
  if (a.welt.kapituliert.includes(nr)) return <p className="hinweiszeile">{name} hat kapituliert.</p>;
  const pakt = a.welt.pakte.find(([x, y]) => (x === ich && y === nr) || (x === nr && y === ich));
  const krieg = a.welt.kriege.find((w) => (w.a.includes(ich) && w.b.includes(nr)) || (w.b.includes(ich) && w.a.includes(nr)));
  const ruhe = a.welt.ruhe.find(([x, y]) => (x === ich && y === nr) || (x === nr && y === ich));
  const ultimatum = a.welt.ultimaten.find((u) => u.von === ich && u.an === nr);
  const bund = a.welt.buende.find((b) => b.mitglieder.includes(ich) && b.mitglieder.includes(nr));
  const frieden = a.welt.frieden.findLast((f) => (f.a === ich && f.b === nr) || (f.a === nr && f.b === ich));
  const stimmung = a.welt.stimmung.find((x) => x[0] === nr)?.[1] ?? 0;
  const neutral = a.welt.neutral.find((x) => x[0] === nr)?.[1] ?? 0;
  const besetzt = Object.values(a.besatzung).some(([herr, recht]) => (herr === ich && recht === nr) || (herr === nr && recht === ich));
  const angeboten = (art: Angebot["art"]) => a.angebote.some((g) => g.art === art && g.von === ich && g.an === nr);
  // Wer dem Angegriffenen beisteht. Verbündete von beiden halten sich heraus.
  const unsere = new Set(verbuendete(a, ich));
  const helfer = verbuendete(a, nr).filter((x) => x !== ich && !unsere.has(x) && !a.welt.kapituliert.includes(x));
  const mache = (art: "pakt" | "durchmarsch" | "waffenruhe", text: string) => welt.tu({ typ: "angebot.machen", art, an: nr }, text);
  return (
    <>
      <section>
        <h3>Beziehung</h3>
        <p className={seiten[nr] === FEIND ? "feindlich" : ""}>
          {krieg
            ? "Wir sind im Krieg."
            : pakt
              ? pakt[2]
                ? `Bündnis gekündigt, es gilt noch ${tage(pakt[2] - jetzt)}.`
                : "Wir sind verbündet und stehen einander bei."
              : bund
                ? `Wir gehören beide zur Allianz „${bund.name}“ und stehen einander bei.`
                : seiten[nr] === FREUND
                  ? "Wir kämpfen auf derselben Seite."
                  : ultimatum
                    ? `Unser Ultimatum läuft: Krieg in ${ultimatum.ab - jetzt} Stunden.`
                    : ruhe && ruhe[2] > jetzt
                      ? `${frieden ? "Frieden" : "Waffenruhe"}, noch ${tage(ruhe[2] - jetzt)}.`
                      : "Kein Vertrag."}
        </p>
        {stimmung > 0 && <p>{STIMMUNG[stimmung - 1]}</p>}
        {neutral > jetzt && <p>Zur Neutralität verpflichtet, noch {tage(neutral - jetzt)}.</p>}
        <div className="reihe">
          {(krieg
            ? [krieg.angreifer, krieg.verteidiger].includes(ich) && [krieg.angreifer, krieg.verteidiger].includes(nr)
            : ruhe && ruhe[2] > jetzt && besetzt) && (
            <Knopf art="haupt" tu={() => s.oeffne({ art: "frieden", mit: nr, v: leererVertrag() })}>
              {krieg ? "Frieden aushandeln" : "Friedensvertrag aushandeln"}
            </Knopf>
          )}
          {krieg &&
            [krieg.angreifer, krieg.verteidiger].includes(ich) &&
            [krieg.angreifer, krieg.verteidiger].includes(nr) &&
            !angeboten("waffenruhe") && <Knopf tu={() => mache("waffenruhe", "Waffenruhe angeboten.")}>Waffenruhe anbieten</Knopf>}
          {!krieg && !pakt && !bund && neutral <= jetzt && !angeboten("pakt") && (
            <Knopf tu={() => mache("pakt", "Bündnis angeboten.")}>Bündnis anbieten</Knopf>
          )}
          {!krieg && !pakt && seiten[nr] !== FREUND && !a.durchmarsch.wir.includes(nr) && !angeboten("durchmarsch") && (
            <Knopf tu={() => mache("durchmarsch", "Um Durchmarsch gebeten.")}>Um Durchmarsch bitten</Knopf>
          )}
          {ultimatum && <Knopf tu={() => welt.tu({ typ: "krieg.absagen", an: nr })}>Ultimatum zurücknehmen</Knopf>}
          {pakt && !pakt[2] && (
            <Bestaetigen
              knopf="Bündnis kündigen"
              frage={`Es gilt dann noch ${tage(spiel.diplomatie.kuendigungStunden)}. Erst danach wäre ein Krieg möglich.`}
              tu={() => welt.tu({ typ: "pakt.kuendigen", mit: nr })}
            />
          )}
          {!krieg && !pakt && seiten[nr] !== FREUND && !ultimatum && !(ruhe && ruhe[2] > jetzt) && (
            <Bestaetigen
              knopf="Krieg erklären"
              frage={`Der Krieg beginnt nach ${spiel.diplomatie.vorlaufStunden} Spielstunden, ${name} ist gewarnt. ${
                helfer.length
                  ? `Beistand für ${name} leisten: ${
                      helfer.length > 6
                        ? `${helfer
                            .slice(0, 5)
                            .map((x) => nameVon(k, x))
                            .join(", ")} und ${helfer.length - 5} weitere`
                        : helfer.map((x) => nameVon(k, x)).join(", ")
                    }.`
                  : `${name} hat keine Verbündeten.`
              }`}
              ja="Ja, Ultimatum stellen"
              tu={() => welt.tu({ typ: "krieg.erklaeren", an: nr })}
            />
          )}
        </div>
      </section>
      <Handel s={s} nr={nr} ich={ich} krieg={!!krieg} />
    </>
  );
}

export function Meldungen({ s }: { s: Steuerung }) {
  const l = Object.values(s.a.meldungen).sort((x, y) => y.id - x.id);
  return (
    <>
      <Kopf titel="Meldungen" zu={() => s.oeffne(null)} />
      {s.besuch && <Knopf tu={() => s.oeffne({ art: "lage" })}>Lagebericht seit dem letzten Besuch</Knopf>}
      <Meldungsliste s={s} l={l} />
      {!l.length && <p className="leise">Noch keine. Hier stehen Kämpfe, Kriege und Verträge, die euch betreffen.</p>}
    </>
  );
}
export function Meldungsliste({ s, l }: { s: Steuerung; l: readonly Meldung[] }) {
  const { a } = s;
  return (
    <ol className="berichte">
      {l.map((m) => {
        const d = spieldatum(a.zeit.start, m.stunde);
        const zeit = `${datumKurz(d)}, ${d.getUTCHours()} Uhr`;
        const bericht = m.bericht && a.berichte[m.bericht] ? m.bericht : 0;
        const gefecht = !bericht && m.art === "kampf" && m.zelle >= 0 ? gefechtBei(a, m.zelle, m.stunde) : 0;
        return (
          <li key={m.id} className={m.art}>
            {m.zelle >= 0 ? (
              <button
                type="button"
                onClick={() => {
                  s.zeige(m.zelle);
                  if (bericht) s.oeffne({ art: "auswertung", id: bericht });
                  else if (gefecht) s.oeffne({ art: "gefecht", zelle: m.zelle, id: gefecht });
                }}
              >
                <time>{zeit}</time>
                {m.text}
                {bericht > 0 && <u>Auswertung ansehen</u>}
                {gefecht > 0 && <u>Gefecht ansehen</u>}
              </button>
            ) : (
              <p>
                <time>{zeit}</time>
                {m.text}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
