/** Tafeln Außenpolitik und Meldungen, dazu die Schritte gegenüber einem einzelnen Staat. */
import { spiel } from "../../spiel.config.ts";
import type { Angebot, Krieg } from "../sim/index.ts";
import { datumKurz } from "./format.ts";
import { Handel } from "./Industrie.tsx";
import { FEIND, FREUND, nameVon, staatNr } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Bestaetigen, Knopf, Kopf } from "./teile.tsx";
import { welt } from "./welt.ts";

const WAS = {
  pakt: "Verteidigungsbündnis",
  durchmarsch: "Durchmarsch",
  waffenruhe: "Waffenruhe",
  frieden: "Friedensvertrag",
  bund: "Einladung in eine Allianz",
} as const;
const tage = (stunden: number) => {
  const t = Math.max(1, Math.ceil(stunden / 24));
  return t === 1 ? "1 Tag" : `${t} Tage`;
};
export const spieldatum = (start: string, stunde: number) => new Date(Date.parse(`${start}T00:00Z`) + stunde * 3_600_000);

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

export function Aussen({ s }: { s: Steuerung }) {
  const { a, k } = s;
  const { welt: w } = a;
  const ich = staatNr(k, a.ich.staat);
  const jetzt = a.zeit.stunde;
  const anUns = a.angebote.filter((g) => g.an === ich);
  const vonUns = a.angebote.filter((g) => g.von === ich);
  const freunde = w.pakte.flatMap(([x, y, bis]) => (x === ich ? [[y, bis] as const] : y === ich ? [[x, bis] as const] : []));
  return (
    <>
      <Kopf titel="Außenpolitik" zu={() => s.oeffne(null)} />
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
          <KriegZeile key={x.id} s={s} w={x} ich={ich} freunde={freunde.map((f) => f[0])} />
        ))}
        {!w.kriege.length && <p className="leise">Gerade herrscht nirgends Krieg.</p>}
      </section>
      {ich >= 0 && (
        <section>
          <h3>Bündnisse</h3>
          {freunde.length ? (
            <Reihe s={s} l={freunde.map((f) => f[0]).sort((x, y) => nameVon(k, x).localeCompare(nameVon(k, y), "de"))} />
          ) : (
            <p className="leise">Keine. Tippe auf einen Staat, um ihm eins anzubieten.</p>
          )}
          {freunde.some((f) => f[1]) && (
            <p className="leise">
              Gekündigt:{" "}
              {freunde
                .filter((f) => f[1])
                .map((f) => `${nameVon(k, f[0])}, noch ${tage(f[1] - jetzt)}`)
                .join("; ")}
            </p>
          )}
        </section>
      )}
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
      <Sanktionen s={s} ich={ich} />
      {vonUns.length > 0 && (
        <section>
          <h3>Unsere Angebote</h3>
          <ul className="liste">
            {vonUns.map((g) => (
              <li key={g.id}>
                <div>
                  <strong>
                    {WAS[g.art]}, {nameVon(k, g.an)}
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
          {nameVon(s.k, g.von)}: {WAS[g.art]}
        </strong>
        <span>
          {g.art === "waffenruhe"
            ? `Jeder behält, was er hat. Danach ${spiel.diplomatie.ruheTage} Tage kein neuer Krieg.`
            : g.art === "pakt"
              ? "Ihr steht einander bei, wenn jemand angegriffen wird."
              : "Ihre Truppen dürfen durch euer Land, eure nicht durch ihres."}{" "}
          Noch {tage(g.bis - s.a.zeit.stunde)}.
        </span>
      </div>
      <div className="reihe">
        <Knopf art="haupt" tu={() => welt.tu({ typ: "angebot.antworten", id: g.id, ja: true }, "Angenommen.")}>
          Annehmen
        </Knopf>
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
      <div className="reihe">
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
  const angeboten = (art: Angebot["art"]) => a.angebote.some((g) => g.art === art && g.von === ich && g.an === nr);
  // Wer dem Angegriffenen beisteht. Verbündete von beiden halten sich heraus.
  const paktMit = (x: number) => new Set(a.welt.pakte.flatMap(([p, q]) => (p === x ? [q] : q === x ? [p] : [])));
  const unsere = paktMit(ich);
  const helfer = [...paktMit(nr)].filter((x) => x !== ich && !unsere.has(x) && !a.welt.kapituliert.includes(x));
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
              : seiten[nr] === FREUND
                ? "Wir kämpfen auf derselben Seite."
                : ultimatum
                  ? `Unser Ultimatum läuft: Krieg in ${ultimatum.ab - jetzt} Stunden.`
                  : ruhe && ruhe[2] > jetzt
                    ? `Waffenruhe, noch ${tage(ruhe[2] - jetzt)}.`
                    : "Kein Vertrag."}
        </p>
        <div className="reihe">
          {krieg &&
            [krieg.angreifer, krieg.verteidiger].includes(ich) &&
            [krieg.angreifer, krieg.verteidiger].includes(nr) &&
            !angeboten("waffenruhe") && <Knopf tu={() => mache("waffenruhe", "Waffenruhe angeboten.")}>Waffenruhe anbieten</Knopf>}
          {!krieg && !pakt && !angeboten("pakt") && <Knopf tu={() => mache("pakt", "Bündnis angeboten.")}>Bündnis anbieten</Knopf>}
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
  const { a } = s;
  const l = Object.values(a.meldungen).sort((x, y) => y.id - x.id);
  return (
    <>
      <Kopf titel="Meldungen" zu={() => s.oeffne(null)} />
      <ol className="berichte">
        {l.map((m) => {
          const d = spieldatum(a.zeit.start, m.stunde);
          const zeit = `${datumKurz(d)}, ${d.getUTCHours()} Uhr`;
          return (
            <li key={m.id} className={m.art}>
              {m.zelle >= 0 ? (
                <button type="button" onClick={() => s.zeige(m.zelle)}>
                  <time>{zeit}</time>
                  {m.text}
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
      {!l.length && <p className="leise">Noch keine. Hier stehen Kämpfe, Kriege und Verträge, die euch betreffen.</p>}
    </>
  );
}
