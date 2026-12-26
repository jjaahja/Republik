/** Feuer zusammenziehen: Stelle wählen, sehen, wessen Artillerie hinreicht und was es kostet, dann befehlen. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { T } from "../sim/sichtfelder.ts";
import { type Batteriestand, batterienUm, beschiessbar, laufendesFeuer, verbrauch } from "./feuerlage.ts";
import { zahl } from "./format.ts";
import { FEIND, besitzVon, wo } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Kopf, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const DAUER = [6, 12, 24, 48, 72];
const stunden = (n: number) => (n === 1 ? "1 Stunde" : `${n} Stunden`);
const einstellen = (armeen: number[]) =>
  welt.tu({ typ: "armee.feuer", armeen, ziel: -1, stunden: 1 }, "Die Artillerie feuert wieder vor der eigenen Front.");

/** Feuerbefehl für eine Stelle. armeen: vorausgewählt, leer = alle, die hinreichen */
export function Feuertafel({ s, zelle, armeen }: { s: Steuerung; zelle: number; armeen: readonly number[] }) {
  const { k, a, seiten } = s;
  const alle = batterienUm(s, zelle);
  const [gewaehlt, setze] = useState<ReadonlySet<number>>(() => {
    const vor = alle.filter((x) => armeen.includes(x.id));
    return new Set((vor.length ? vor : alle).map((x) => x.id));
  });
  const dauern = DAUER.filter((x) => x <= spiel.feuer.hoechstensStunden);
  const [dauer, setzeDauer] = useState(dauern.includes(24) ? 24 : (dauern.at(-1) ?? 1));
  const l = alle.filter((x) => gewaehlt.has(x.id));
  const bereit = l.filter((x) => x.frei > 0);
  const jetzt = laufendesFeuer(a).get(zelle);
  const hier = zelle in a.gefechte;
  const drueben = seiten[besitzVon(k, a, zelle)] === FEIND;
  const kosten = verbrauch(l, dauer);
  const rohre = bereit.reduce((m, x) => m + x.rohre, 0);
  const vorrat = l.reduce((m, x) => m + x.granaten, 0);
  // Wo die Granaten nicht für die ganze Zeit reichen, endet das Feuer früher
  const reicht = Math.min(...bereit.map((x) => x.frei / x.jeStunde));
  const text = (x: Batteriestand) =>
    [
      x.rohre >= 1 ? `${zahl(x.rohre)} Geschütze frei` : "",
      x.gebunden >= 1 ? `${zahl(x.gebunden)} im Gefecht` : "",
      x.rohre >= 1 && x.frei <= 0 ? "Granaten an der Reserve" : "",
      (a.armeen[x.id]?.feuerziel ?? -1) >= 0 && a.armeen[x.id]?.feuerziel !== zelle
        ? `feuert auf ${wo(k, a.armeen[x.id]?.feuerziel as number)}`
        : "",
    ]
      .filter(Boolean)
      .join(", ");
  return (
    <>
      <Kopf
        titel={`Feuer auf ${wo(k, zelle)}`}
        zu={() => s.oeffne(null)}
        zurueck={() =>
          s.oeffne(hier ? { art: "gefecht", zelle } : armeen.length === 1 ? { art: "armee", id: armeen[0] as number } : { art: "heer" })
        }
      />
      {jetzt && (
        <section className="befehle">
          <p className="lagesatz">
            {jetzt.armeen.map((n) => a.armeen[n]?.name).join(", ")} {jetzt.armeen.length === 1 ? "feuert" : "feuern"} hier noch{" "}
            {stunden(Math.max(1, jetzt.bis - a.zeit.stunde))}.
          </p>
          <Knopf tu={() => einstellen(jetzt.armeen)}>Feuer einstellen</Knopf>
        </section>
      )}
      {!beschiessbar(s, zelle) ? (
        <p>Hier gibt es nichts zu beschießen. Wähle eine Stelle beim Gegner oder ein Gefecht um eigenes Gebiet.</p>
      ) : !alle.length ? (
        <p>
          Keine Artillerie reicht so weit. Sie muss höchstens{" "}
          {spiel.feuer.reichweite === 1 ? "eine Zelle" : `${spiel.feuer.reichweite} Zellen`} entfernt stehen, das sind rund{" "}
          {spiel.feuer.reichweite * 45} km.
        </p>
      ) : (
        <>
          <section>
            <h3>Artillerie in Reichweite</h3>
            <ul className="brigaden">
              {alle.map((x) => (
                <li key={x.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={gewaehlt.has(x.id)}
                      onChange={(e) => {
                        const neu = new Set(gewaehlt);
                        if (e.target.checked) neu.add(x.id);
                        else neu.delete(x.id);
                        setze(neu);
                      }}
                    />
                    <span>
                      <strong>{x.name}</strong>
                      <em>{text(x)}</em>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <section className="befehle">
            <h3>Dauer</h3>
            <Wahl name="Dauer des Feuers" werte={dauern.map((x) => [x, `${x} Std.`] as const)} wert={dauer} setze={setzeDauer} />
            <dl className="werte">
              <Wert n="Geschütze">{zahl(rohre)}</Wert>
              <Wert n="Granaten">
                bis {zahl(Math.round(kosten / 10) * 10)} {vorrat > 0 && <small>{Math.round((kosten / vorrat) * 100)} % des Vorrats</small>}
              </Wert>
            </dl>
            {bereit.length > 0 && reicht < dauer && (
              <p className="hinweiszeile">
                Ohne Nachschub reichen die Granaten bei {bereit.length === 1 ? "dieser Armee" : "einer Armee"} nur für etwa{" "}
                {stunden(Math.max(1, Math.floor(reicht)))}. Dann endet das Feuer von selbst.
              </p>
            )}
            <Knopf
              art="haupt"
              voll
              aus={!bereit.length}
              tu={() => welt.tu({ typ: "armee.feuer", armeen: bereit.map((x) => x.id), ziel: zelle, stunden: dauer }, "Feuer eröffnet.")}
            >
              {jetzt ? "Feuer neu befehlen" : "Feuer eröffnen"}
            </Knopf>
            <p className="leise">
              {drueben
                ? "Trifft Truppen und Stellungen in dieser Zelle. Der Gegner merkt, dass hier etwas kommt."
                : "Trifft die Angreifer in den Nachbarzellen."}{" "}
              Solange die Artillerie hierher schießt, bekommt die übrige Front dieser Armeen kein Feuer. Die Artillerie des Gegners schießt
              zurück. Gelände nimmt Feuer allein nicht.
            </p>
          </section>
        </>
      )}
    </>
  );
}

/** Artillerie einer Armee oder Gruppe: laufendes Feuer und der Weg zum nächsten */
export function Artillerie({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const { a, k, seiten } = s;
  const l = armeen.filter((n) => Object.values(a.truppen).some((t) => t[T.armee] === n && (t[T.geschuetze] as number) > 0));
  if (!l.length || !seiten.includes(FEIND)) return null;
  const feuert = [...laufendesFeuer(a)]
    .map(([z, x]) => ({ z, bis: x.bis, armeen: x.armeen.filter((n) => armeen.includes(n)) }))
    .filter((x) => x.armeen.length);
  return (
    <section>
      <h3>Artillerie</h3>
      {feuert.map(({ z, bis, armeen: wer }) => (
        <div key={z} className="reihe">
          <button
            type="button"
            className="textknopf"
            onClick={() => {
              s.oeffne({ art: "feuer", zelle: z, armeen: wer });
              s.zeige(z);
            }}
          >
            Feuer auf {wo(k, z)}, noch {stunden(Math.max(1, bis - a.zeit.stunde))}
          </button>
          <Knopf tu={() => einstellen(wer)}>Einstellen</Knopf>
        </div>
      ))}
      <Knopf tu={() => s.frage({ art: "feuer", armeen: l })}>Feuer zusammenziehen</Knopf>
      {!feuert.length && <p className="leise">Alle Geschütze in Reichweite schießen auf eine Stelle, die du auf der Karte wählst.</p>}
    </section>
  );
}
