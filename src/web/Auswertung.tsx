/** Auswertung des Angriffs einer Armee: Was kam heraus, was war vorher geschätzt, was gab den Ausschlag. */
import { ERREICHT, FAKTOREN, LAEUFT } from "../shared/regeln.ts";
import type { Berichtsicht } from "../sim/sicht.ts";
import { datumKurz, zahl } from "./format.ts";
import { Gefechtsliste } from "./Gefecht.tsx";
import { wo } from "./lage.ts";
import { spieldatum } from "./spieldatum.ts";
import type { Steuerung } from "./steuerung.ts";
import { Kopf, Wert, Zeile } from "./teile.tsx";

const ENDE = ["Läuft", "Ziel erreicht", "Angehalten", "Beendet"] as const;
const tage = (h: number) => (h < 2 ? "1 Stunde" : h < 36 ? `${h} Stunden` : `${Math.round(h / 24)} Tage`);
const zellen = (n: number) => (n === 1 ? "1 Zelle" : `${zahl(n)} Zellen`);

/** Laufende und jüngste Angriffe einzelner Armeen, die neuesten zuerst */
export function Angriffe({ s, armee }: { s: Steuerung; armee?: number }) {
  const l = Object.entries(s.a.berichte)
    .filter(([, x]) => armee === undefined || x.armee === armee)
    .sort((x, y) => Number(y[0]) - Number(x[0]))
    .slice(0, armee === undefined ? 6 : 4);
  if (!l.length) return null;
  return (
    <section>
      <h3>Angriffe</h3>
      <ul className="operationen">
        {l.map(([n, x]) => (
          <Zeile
            key={n}
            tu={() => s.oeffne({ art: "auswertung", id: Number(n) })}
            titel={`${x.linie ? "Linie bei " : ""}${wo(s.k, x.ziel)}`}
            neben={<b className={`punktstand ${x.ende === ERREICHT ? "gut" : "offen"}`}>{ENDE[x.ende]}</b>}
            text={`${armee === undefined ? `${x.name}, ` : ""}${zellen(x.plus)} genommen`}
          />
        ))}
      </ul>
    </section>
  );
}

/** Wirkung eines Faktors in Worten: 0,69 heißt doppelt so gut wie ohne ihn */
const wirkung = (f: number) => {
  const x = Math.exp(Math.abs(f));
  return x >= 2 ? `${x.toFixed(1).replace(".", ",")}-fach` : `${Math.round((x - 1) * 100)} %`;
};
function urteil(x: Berichtsicht): string {
  const [von, bis, frueh, spaet] = x.aussicht;
  const dauer = (x.bis - x.seit) / 24;
  if (von === undefined || bis === undefined || frueh === undefined || spaet === undefined) return "";
  const mitte = (von + bis) / 2;
  if (x.ende === ERREICHT)
    return mitte < 40
      ? "Das gelang gegen die Erwartung."
      : dauer < frueh
        ? "Das ging schneller als erwartet."
        : dauer > spaet
          ? "Das dauerte länger als erwartet."
          : "Das kam wie erwartet.";
  return mitte >= 60 ? "Die Aussicht war besser als das Ergebnis." : "Damit war zu rechnen.";
}

export function Auswertung({ s, id }: { s: Steuerung; id: number }) {
  const { a, k } = s;
  const x = a.berichte[id];
  const kopf = (titel: string) => (
    <Kopf
      titel={titel}
      zu={() => s.oeffne(null)}
      zurueck={() => s.oeffne(x && a.armeen[x.armee] ? { art: "armee", id: x.armee } : { art: "heer" })}
    />
  );
  if (!x)
    return (
      <>
        {kopf("Auswertung")}
        <p>Diese Auswertung gibt es nicht mehr. Aufgehoben werden nur die jüngsten.</p>
      </>
    );
  const laeuft = x.ende === LAEUFT;
  const bis = laeuft ? a.zeit.stunde : x.bis;
  const gruende = x.faktoren
    .map((f, i) => [FAKTOREN[i] as string, f] as const)
    .filter(([, f]) => Math.abs(f) >= 0.03)
    .sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]));
  const [von, hoch, frueh, spaet] = x.aussicht;
  const gefechte = Object.entries(a.verlaeufe)
    .flatMap(([n, y]) =>
      y.bis >= 0 && y.angriff && y.armeen.includes(x.armee) && y.bis >= x.seit && y.seit <= bis ? [[Number(n), y] as const] : [],
    )
    .sort((p, q) => q[1].bis - p[1].bis);
  const am = (h: number) => datumKurz(spieldatum(a.zeit.start, h));
  return (
    <>
      {kopf(laeuft ? "Angriff" : "Auswertung")}
      <p className="lagesatz">
        {x.name}: {x.linie ? "Linie bei " : ""}
        {wo(k, x.ziel)}
      </p>
      <section>
        <p className={`punktstand ${x.ende === ERREICHT ? "gut" : "offen"}`}>
          <strong>{ENDE[x.ende]}</strong>
          {x.etappen > 1 && `, ${x.geschafft} von ${x.etappen} Etappen`}
        </p>
        <p className="leise">
          {am(x.seit)} bis {laeuft ? "heute" : am(x.bis)}, {tage(bis - x.seit)}.
        </p>
        <dl className="werte">
          <Wert n="Genommen">{zellen(x.plus)}</Wert>
          {x.minus > 0 && <Wert n="Verloren">{zellen(x.minus)}</Wert>}
          <Wert n="Eigene Verluste">{zahl(x.wir)}</Wert>
          <Wert n="Verluste des Gegners">{zahl(x.sie)}</Wert>
          {x.wir > 0 && x.sie > 0 && (
            <Wert n="Auf einen eigenen Verlust">
              {(x.sie / x.wir).toFixed(1).replace(".", ",")} <small>beim Gegner</small>
            </Wert>
          )}
        </dl>
      </section>
      {von !== undefined && (
        <section>
          <h3>Vorher geschätzt</h3>
          <p>
            Aussicht {von} bis {hoch} %, meist {frueh} bis {spaet} Tage{x.linie && x.etappen > 1 ? " bis zur ersten Linie" : ""}.{" "}
            {!laeuft && !(x.linie && x.etappen > 1) && urteil(x)}
          </p>
        </section>
      )}
      <section>
        <h3>Was den Ausschlag gab</h3>
        {x.stunden < 6 ? (
          <p className="leise">{laeuft ? "Noch gab es kaum Gefechte." : "Es gab kaum Gefechte. Der Weg war fast frei."}</p>
        ) : (
          <>
            <ul className="gruende">
              {gruende.map(([name, f]) => (
                <li key={name} className={f > 0 ? "gut" : "schlecht"}>
                  {name}: {wirkung(f)} {f > 0 ? "für uns" : "gegen uns"}
                </li>
              ))}
            </ul>
            <p className="leise">Mittel über {zahl(x.stunden)} Gefechtsstunden, das Stärkste zuerst.</p>
          </>
        )}
      </section>
      <Gefechtsliste s={s} l={gefechte.slice(0, 8)} titel="Gefechte dieses Angriffs" />
    </>
  );
}
