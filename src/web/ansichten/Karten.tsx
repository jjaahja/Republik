/** Fenster zu einer Firma oder Person, geöffnet aus der Stadt oder aus Listen. */
import { useState } from "react";
import { geld, stueckpreis, ware, zahl } from "../format.ts";
import { BRANCHEN, leeresPaket, useSpiel } from "../kontext.ts";
import { Blatt, Knopf } from "../teile.tsx";
import { welt } from "../welt.ts";
import { anteilText, QUALITAET } from "./Wirtschaft.tsx";

const HERKUNFT = { erbe: "hat geerbt", oekonom: "ist vom Fach" } as const;

export function FirmenKarte({ id }: { id: string }) {
  const { a, zeig, geh, flieg } = useSpiel();
  const b = BRANCHEN.find((k) => a.maerkte[k].firmen.some((f) => f.id === id));
  const f = b && a.maerkte[b].firmen.find((x) => x.id === id);
  if (!b || !f)
    return (
      <Blatt titel="Geschlossen" zu={() => zeig(null)}>
        <p>Diese Firma gibt es nicht mehr.</p>
      </Blatt>
    );
  const r = a.regeln.branchen[b];
  const wer = a.leute.find((l) => l.id === f.besitzer);
  return (
    <Blatt titel={f.name} zu={() => zeig(null)}>
      <p>
        {r.name}, {f.eigen ? "gehört dir" : wer ? `gehört ${wer.name}` : "von einer KI geführt"}.
      </p>
      <dl className="werte">
        <div>
          <dt>Preis je {r.einheit}</dt>
          <dd>{stueckpreis(f.preis)}</dd>
        </div>
        <div>
          <dt>Qualität</dt>
          <dd>{QUALITAET[f.qualitaet]}</dd>
        </div>
        <div>
          <dt>Marktanteil</dt>
          <dd>{anteilText(f)}</dd>
        </div>
        <div>
          <dt>Beschäftigte</dt>
          <dd>{f.eigen ? zahl(f.personal) : f.personal ? `ab ${zahl(f.personal)}` : "keine"}</dd>
        </div>
      </dl>
      {f.eigen ? (
        <Knopf art="haupt" tu={() => geh("wirtschaft", "firma")}>
          Firma führen
        </Knopf>
      ) : a.firma ? (
        <Einkauf id={f.id} preis={f.preis} b={b} hoechstens={f.lieferbar} />
      ) : null}
      <div className="reihe">
        {wer && !f.eigen && a.firma && (
          <Knopf tu={() => zeig({ art: "angebot", entwurf: { an: wer.id, gibt: leeresPaket(), will: leeresPaket(), bezug: null } })}>
            Angebot machen
          </Knopf>
        )}
        <Knopf art="leise" tu={() => flieg(f.id)}>
          In der Stadt zeigen
        </Knopf>
      </div>
    </Blatt>
  );
}
function Einkauf({ id, preis, b, hoechstens }: { id: string; preis: number; b: (typeof BRANCHEN)[number]; hoechstens: number }) {
  const { a, zeig } = useSpiel();
  const [t, setze] = useState("");
  const r = a.regeln.branchen[b];
  const n = Number(t.replace(",", "."));
  const kosten = Math.ceil(n * preis);
  const f = a.firma;
  if (!f) return null;
  const nutzen =
    b === f.branche
      ? "Du kannst die Ware weiterverkaufen."
      : {
          nahrung: "Damit läuft deine Kantine.",
          energie: "Ersetzt Strom vom Markt. Energie lässt sich schlecht lagern.",
          technik: "Für Maschinen, Wartung und Bau.",
          luxus: "Als Kundengeschenke, damit man dich nicht vergisst.",
        }[b];
  return (
    <form
      className="feld"
      onSubmit={async (e) => {
        e.preventDefault();
        if (n > 0 && (await welt.tu({ typ: "einkaufen", firma: id, menge: n }, `Gekauft für ${geld(kosten)}.`)).ok) zeig(null);
      }}
    >
      <label htmlFor="kaufmenge">Ab Lager kaufen</label>
      <div className="feldzeile">
        <div className="eingabe">
          <input id="kaufmenge" inputMode="decimal" value={t} onChange={(e) => setze(e.target.value)} placeholder="0" autoComplete="off" />
          <span>{r.mehrzahl}</span>
        </div>
        <button type="submit" className="knopf haupt" disabled={!(n > 0) || kosten > f.kasse}>
          Kaufen
        </button>
      </div>
      <p className="leise">
        {n > 0
          ? `Kostet ${geld(kosten)}${kosten > f.kasse ? ", so viel hat deine Firma nicht" : ""}. `
          : hoechstens
            ? `Mindestens ${ware(hoechstens, r)} sind da. `
            : "Gerade ist kaum etwas auf Lager. "}
        {nutzen}
      </p>
    </form>
  );
}

export function SpielerKarte({ id }: { id: string }) {
  const { a, server, zeig, geh, flieg } = useSpiel();
  const p = a.leute.find((l) => l.id === id);
  if (!p) return null;
  const ich = p.id === a.ich.id;
  return (
    <Blatt titel={p.name} zu={() => zeig(null)}>
      <p>
        {p.alter} Jahre, {HERKUNFT[p.herkunft]}, wohnt so: {p.wohnung}.{" "}
        {ich ? "Das bist du." : server.online.includes(p.id) ? "Gerade online." : ""}
      </p>
      <dl className="werte">
        <div>
          <dt>Vermögen</dt>
          <dd>{ich ? geld(p.vermoegen) : p.vermoegen > 0 ? `ab ${geld(p.vermoegen)}` : "keins"}</dd>
        </div>
        <div>
          <dt>Rang</dt>
          <dd>{p.rang}.</dd>
        </div>
        <div>
          <dt>Ruf</dt>
          <dd>etwa {p.ruf}</dd>
        </div>
        <div>
          <dt>Firma</dt>
          <dd>
            {p.firma ? (
              <button type="button" className="textknopf" onClick={() => p.firma && zeig({ art: "firma", id: p.firma.id })}>
                {p.firma.name}
              </button>
            ) : (
              "keine"
            )}
          </dd>
        </div>
      </dl>
      <div className="reihe">
        {!ich && <Knopf tu={() => geh("leute", "chat", p.id)}>Schreiben</Knopf>}
        {!ich && a.firma && p.firma && (
          <Knopf tu={() => zeig({ art: "angebot", entwurf: { an: p.id, gibt: leeresPaket(), will: leeresPaket(), bezug: null } })}>
            Angebot machen
          </Knopf>
        )}
        <Knopf art="leise" tu={() => flieg(p.id)}>
          Zuhause zeigen
        </Knopf>
      </div>
    </Blatt>
  );
}
