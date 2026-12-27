/** Einzelne Brigaden von Hand führen: auswählen, bewegen, angreifen, halten, zuteilen. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { ERFAHRUNG, erfahrungsstufe } from "../shared/angriffsweise.ts";
import type { Truppe } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import { zahl } from "./format.ts";
import { amFeind, wo } from "./lage.ts";
import { greifeAn } from "./Stab.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Bestaetigen, Knopf, Kopf, Zeichen } from "./teile.tsx";
import { welt } from "./welt.ts";

export const brigaden = (n: number) => (n === 1 ? "1 Brigade" : `${zahl(n)} Brigaden`);
export const armeeListe = (s: Steuerung) => Object.entries(s.a.armeen).map(([n, x]) => [Number(n), x.name] as const);

/** Erfahrung einer eigenen Brigade in Stufen, 0 bis 3 */
const stufeVon = (t: Truppe) => (spiel.erfahrung.wirken ? erfahrungsstufe(spiel, (t[T.erf] as number) / 100) : 1);
/** Was eine Brigade gerade tut */
function zeile({ a, k }: Steuerung, t: Truppe): string {
  const hier = wo(k, t[T.ort] as number);
  const ziel = (t[T.ziel] as number) >= 0 ? wo(k, t[T.ziel] as number) : "";
  if (t[T.lage] === 2) return `auf See nach ${ziel}`;
  const l = [hier];
  if (t[T.bereit]) l.push(`in Ausbildung, noch ${Math.max(1, Math.ceil(((t[T.bereit] as number) - a.zeit.stunde) / 24))} Tage`);
  else if (t[T.lage] === 1) l.push("weicht zurück");
  else if (t[T.befehl] === 1) l.push("unterstützt den Angriff");
  else if (t[T.kampf]) l.push("im Gefecht");
  else if (t[T.vorstoss]) l.push(`stößt vor nach ${wo(k, t[T.naechste] as number)}, ${t[T.vorstoss]} %`);
  else if (ziel) l.push(`unterwegs nach ${ziel}`);
  // Mittlere Erfahrung ist der Normalfall und braucht keine Erwähnung
  const stufe = stufeVon(t);
  if (stufe !== 1) l.push(ERFAHRUNG[stufe] as string);
  if (t[T.befehl] === 2) l.push("hält um jeden Preis");
  else if (t[T.hand]) l.push("von Hand geführt");
  return l.join(", ");
}

export function Brigadenliste({
  s,
  liste,
  gewaehlt,
  setze,
}: {
  s: Steuerung;
  liste: readonly (readonly [number, Truppe])[];
  gewaehlt: ReadonlySet<number>;
  setze: (x: Set<number>) => void;
}) {
  const vorlagen = s.a.heer?.vorlagen ?? [];
  return (
    <ul className="brigaden">
      {liste.map(([n, t]) => (
        <li key={n}>
          <label>
            <input
              type="checkbox"
              checked={gewaehlt.has(n)}
              onChange={(e) => {
                const g = new Set(gewaehlt);
                if (e.target.checked) g.add(n);
                else g.delete(n);
                setze(g);
              }}
            />
            <span>
              <strong>{vorlagen.find((v) => v.id === t[T.vorlage])?.name ?? "Brigade"}</strong>
              <em>{zeile(s, t)}</em>
            </span>
            <meter min={0} max={100} low={30} high={60} optimum={100} value={t[T.orga]} aria-label={`Kampffähigkeit ${t[T.orga]} %`} />
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Tafel für die auf der Karte gewählten Brigaden */
export function Auswahl({ s, ids: alle, ziel }: { s: Steuerung; ids: number[]; ziel?: number }) {
  const { a, k, seiten } = s;
  const da = alle.flatMap((n) => (a.truppen[n] ? [[n, a.truppen[n]] as const] : []));
  const waehle = (l: number[]) => s.oeffne(l.length ? { art: "auswahl", ids: l } : null);
  if (!da.length)
    return (
      <>
        <Kopf titel="Auswahl" zu={() => s.oeffne(null)} />
        <p>Diese Brigaden gibt es nicht mehr.</p>
      </>
    );
  const ids = da.map(([n]) => n);
  const truppen = da.map(([, t]) => t);
  const mittel = (f: number) => truppen.reduce((x, t) => x + (t[f] as number), 0) / truppen.length / 100;
  const zahlen = (f: (t: Truppe) => boolean) => truppen.filter(f).length;
  const armeen = [...new Set(truppen.map((t) => t[T.armee] as number))];
  const name = (n: number) => a.armeen[n]?.name ?? "Ohne Armee";
  const arten = (["Infanterie", "Mechanisierte", "Panzer"] as const).map(
    (n, i) => [n, da.filter(([, t]) => t[T.art] === i).map(([x]) => x)] as const,
  );
  const lage = [
    [zahlen((t) => t[T.kampf] === 1), "im Gefecht"],
    [zahlen((t) => t[T.kampf] !== 1 && (t[T.ziel] as number) >= 0), "unterwegs"],
    [zahlen((t) => t[T.befehl] === 2), "halten um jeden Preis"],
    [zahlen((t) => t[T.lage] === 1), "weichen zurück"],
  ] as const;
  const text = lage.flatMap(([n, w]) => (n ? [`${n === truppen.length && n > 1 ? "alle" : n} ${w}`] : [])).join(", ");
  const vorn = truppen.some((t) => amFeind(k, a, seiten, t[T.ort] as number));
  const befiehl = (befehl: "anhalten" | "halten" | "zurueck", sagt: string) => () =>
    welt.tu({ typ: "brigade.befehl", brigaden: ids, befehl }, sagt);
  return (
    <>
      <Kopf titel={brigaden(ids.length)} zu={() => s.oeffne(null)} />
      <div className="namen">
        {armeen.slice(0, 6).map((n) => (
          <button key={n} type="button" className="staatname" onClick={() => s.oeffne({ art: "armee", id: n })}>
            {name(n)}
          </button>
        ))}
      </div>
      <section className="befehle">
        {text && <p className="lagesatz">{text.charAt(0).toUpperCase() + text.slice(1)}</p>}
        {ziel !== undefined && <p className="lagesatz">Vorschlag des Stabs: {wo(k, ziel)} angreifen</p>}
        <div className="reihe">
          {ziel !== undefined && (
            <Knopf
              art="haupt"
              tu={async () => {
                if (await greifeAn(s, ziel)) waehle(ids);
              }}
            >
              Angreifen
            </Knopf>
          )}
          <Knopf art={ziel !== undefined ? undefined : "haupt"} tu={() => s.frage({ art: "marsch", brigaden: ids, dann: false })}>
            Bewegen oder angreifen
          </Knopf>
          {truppen.some((t) => (t[T.ziel] as number) >= 0) && (
            <Knopf tu={() => s.frage({ art: "marsch", brigaden: ids, dann: true })}>Wegpunkt anhängen</Knopf>
          )}
          {vorn && <Knopf tu={() => s.frage({ art: "stuetzen", brigaden: ids })}>Angriff unterstützen</Knopf>}
          {truppen.some((t) => (t[T.ziel] as number) >= 0) && <Knopf tu={befiehl("anhalten", "Halt.")}>Anhalten</Knopf>}
          <Knopf tu={befiehl("halten", "Sie halten um jeden Preis.")}>Halten um jeden Preis</Knopf>
          {vorn && <Knopf tu={befiehl("zurueck", "Sie gehen hinter die Front zurück.")}>Zurückziehen</Knopf>}
          {truppen.some((t) => t[T.hand]) && (
            <Knopf tu={() => welt.tu({ typ: "brigade.freigeben", brigaden: ids }, "Der General führt sie wieder.")}>An den General</Knopf>
          )}
        </div>
        <p className="leise nur-maus">
          Rechtsklick auf die Karte befiehlt direkt, mit Umschalttaste als Wegpunkt. Umschalttaste und Ziehen wählt mit einem Rahmen.
        </p>
      </section>
      <section>
        <Balken n="Kampffähigkeit" wert={mittel(T.orga)} />
        <Balken n="Nachschub" wert={mittel(T.versorgt)} />
        <Balken n="Vorrat" wert={mittel(T.vorrat)} />
        <Balken n="Eingegraben" wert={mittel(T.grab)} />
        {spiel.erfahrung.wirken && (
          <Balken n="Kampferfahrung" wert={mittel(T.erf)} text={ERFAHRUNG[erfahrungsstufe(spiel, mittel(T.erf))] as string} />
        )}
      </section>
      <section>
        <h3>Auswahl ändern</h3>
        <div className="reihe">
          <Knopf tu={() => s.frage({ art: "waehlen", ids })}>Auf der Karte wählen</Knopf>
          {ids.length > 1 && (
            <>
              {arten.filter(([, l]) => l.length).length > 1 &&
                arten.map(
                  ([n, l]) =>
                    l.length > 0 && (
                      <Knopf key={n} tu={() => waehle(l)}>
                        Nur {n} ({l.length})
                      </Knopf>
                    ),
                )}
              <Knopf tu={() => waehle(ids.filter((_, i) => i % 2 === 0))}>Jede zweite</Knopf>
            </>
          )}
        </div>
        <Brigadenliste s={s} liste={da} gewaehlt={new Set(ids)} setze={(x) => waehle([...x])} />
      </section>
      <Verwaltung key={ids.join()} s={s} ids={ids} armee={armeen.length === 1 ? (armeen[0] as number) : -1} />
    </>
  );
}

function Verwaltung({ s, ids, armee }: { s: Steuerung; ids: number[]; armee: number }) {
  const { a } = s;
  const [neu, setzeNeu] = useState<string | null>(null);
  const vorlagen = a.heer?.vorlagen ?? [];
  return (
    <section>
      <h3>Zuteilung und Ausrüstung</h3>
      <Auswahlfeld
        name="Armee wechseln"
        wert={armee}
        werte={[...(armee < 0 ? ([[-1, "verschiedene"]] as const) : []), [0, "ohne Armee"], ...armeeListe(s)]}
        setze={(x) => x >= 0 && welt.tu({ typ: "brigade.zuteilen", brigaden: ids, armee: x }, "Neu zugeteilt.")}
      />
      <Auswahlfeld
        name="Umrüsten auf"
        wert={0}
        werte={[[0, "wählen"], ...vorlagen.map((v) => [v.id, v.name] as const)]}
        setze={(vorlage) => vorlage && welt.tu({ typ: "brigade.umruesten", brigaden: ids, vorlage }, "Wird umgerüstet.")}
      />
      {neu === null ? (
        <div className="reihe">
          {Object.keys(a.armeen).length < spiel.grenzen.armeenJeStaat && (
            <Knopf tu={() => setzeNeu(`${Object.keys(a.armeen).length + 1}. Armee`)}>Neue Armee daraus</Knopf>
          )}
          <Bestaetigen
            knopf="Brigaden auflösen"
            frage={`${brigaden(ids.length)} auflösen? Leute und Gerät kommen in Reserve und Lager.`}
            ja="Ja, auflösen"
            tu={async () => {
              if ((await welt.tu({ typ: "brigade.aufloesen", brigaden: ids }, "Aufgelöst.")).ok) s.oeffne({ art: "heer" });
            }}
          />
        </div>
      ) : (
        <form
          className="schreiben"
          onSubmit={async (e) => {
            e.preventDefault();
            if ((await welt.tu({ typ: "armee.neu", name: neu, brigaden: ids }, `${neu} aufgestellt.`)).ok) s.oeffne({ art: "heer" });
          }}
        >
          <input aria-label="Name der neuen Armee" value={neu} maxLength={24} onChange={(e) => setzeNeu(e.target.value)} />
          <button type="submit" className="rund" aria-label="Armee bilden">
            <Zeichen n="haken" />
          </button>
        </form>
      )}
    </section>
  );
}
