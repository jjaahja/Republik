/** Auskunft zum angetippten Ort: Staat, Region und Zelle. */
import type { ReactNode } from "react";
import { GELAENDE, type Karte } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { dollar, menschen, zahl } from "./format.ts";
import { Knopf, Zeichen } from "./teile.tsx";
import { welt } from "./welt.ts";

function Wert({ n, children }: { n: string; children: ReactNode }) {
  return (
    <div>
      <dt>{n}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Ort({ karte: k, zelle: i, a, zu }: { karte: Karte; zelle: number; a: Ansicht; zu: () => void }) {
  const st = k.staaten[k.kontrolle[i] as number];
  const re = k.regionen[k.region[i] as number];
  if (!st || !re) return null;
  const recht = k.staaten[re.staat];
  const fuehrt = a.spieler.filter((s) => s.staat === st.id);
  const meiner = a.ich.staat === st.id;
  const frei = !meiner && fuehrt.length < a.regeln.spielerJeStaat;
  const kopf = st.bev ? (st.bip * 1e6) / st.bev : 0;
  const da = (x: number, text: string) => (x ? [text] : []);
  const wege = [
    ...(k.fern[i] ? ["Fernstraße"] : da(k.strasse[i] as number, "Straße")),
    ...da(k.schiene[i] as number, "Schiene"),
    ...da((k.anlagen[i] as number) & 1, "Hafen"),
    ...da((k.anlagen[i] as number) & 2, "Flughafen"),
    ...da(k.fluss[i] as number, "großer Fluss"),
  ];
  const hauptstadt = k.orte.find((o) => o.haupt && k.staaten[k.kontrolle[st.haupt] ?? -1] === st && naheBei(k, o, st.haupt));
  return (
    <>
      <header>
        <h2>{st.name}</h2>
        <button type="button" className="rund" aria-label="Schließen" onClick={zu}>
          <Zeichen n="zu" />
        </button>
      </header>
      <div className="fuehrung">
        <p>
          {meiner
            ? "Du führst diesen Staat."
            : fuehrt.length
              ? `Geführt von ${fuehrt.map((s) => s.name).join(" und ")}`
              : "Noch führt niemand diesen Staat."}
        </p>
        {meiner ? (
          <Knopf tu={() => welt.tu({ typ: "staat", staat: null }, `Führung abgegeben: ${st.name}.`)}>Führung abgeben</Knopf>
        ) : (
          frei && (
            <Knopf art="haupt" tu={() => welt.tu({ typ: "staat", staat: st.id }, `Führung übernommen: ${st.name}.`)}>
              {a.ich.staat ? "Hierher wechseln" : "Diesen Staat führen"}
            </Knopf>
          )
        )}
      </div>
      <dl className="werte">
        {hauptstadt && <Wert n="Hauptstadt">{hauptstadt.name}</Wert>}
        <Wert n="Einwohner">
          {menschen(st.bev)} <small>{st.bevJahr}</small>
        </Wert>
        {st.bip > 0 && (
          <>
            <Wert n="Wirtschaftsleistung">
              {dollar(st.bip)} <small>{st.bipJahr}</small>
            </Wert>
            <Wert n="Je Einwohner">{zahl(Math.round(kopf / 100) * 100)} US-$</Wert>
          </>
        )}
      </dl>
      <section>
        <h3>{re.name}</h3>
        {recht && recht !== st && (
          <p className="hinweiszeile">
            Völkerrechtlich: {recht.name}. Tatsächliche Kontrolle: {st.name}. Die Linie ist geschätzt.
          </p>
        )}
        <dl className="werte">
          <Wert n="Einwohner der Region">{menschen(re.bev)}</Wert>
          <Wert n="Wirtschaft, geschätzt">{dollar(re.bip)}</Wert>
        </dl>
      </section>
      <section>
        <h3>Diese Zelle</h3>
        <dl className="werte">
          <Wert n="Gelände">
            {GELAENDE[k.gelaende[i] as number]?.name}, {zahl(k.hoehe[i] as number)} m
          </Wert>
          <Wert n="Einwohner">{menschen(k.bev[i] as number)}</Wert>
          <Wert n="Verkehr">{wege.length ? wege.join(", ") : "nichts Größeres"}</Wert>
        </dl>
      </section>
    </>
  );
}
const naheBei = (k: Karte, o: { b: number; l: number }, zelle: number) =>
  Math.abs(((k.breite[zelle] as number) / 32767) * 90 - o.b) < 1 && Math.abs(((k.laenge[zelle] as number) / 32767) * 180 - o.l) < 2;
