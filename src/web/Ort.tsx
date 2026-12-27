/** Auskunft zum angetippten Ort: Staat, Region und Zelle. */
import { spiel } from "../../spiel.config.ts";
import { breite, GELAENDE, type Karte, laenge } from "../shared/karte.ts";
import { HUB, JET } from "../sim/zustand.ts";
import { T } from "../sim/sichtfelder.ts";
import { Beziehung } from "./Aussen.tsx";
import { Verdeckt } from "./Dienste.tsx";
import { dollar, menschen, zahl } from "./format.ts";
import { besitzVon, FEIND, FREUND, gemeldet, nameVon, rechtVon, wo } from "./lage.ts";
import { batterien, maschinen, ZIELARTEN, zielartenVon } from "./luftlage.ts";
import { eigeneFlotten, klassenText, schiffe, summe } from "./seelage.ts";
import { ausgang, kurveVon, gefechtBei } from "./verlaufslage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Kopf, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const ARTEN = ["Infanterie", "Mechanisierte", "Panzer"];
export function Ort({ s, zelle: i }: { s: Steuerung; zelle: number }) {
  const { k, a, seiten } = s;
  const nr = besitzVon(k, a, i);
  const st = k.staaten[nr];
  const re = k.regionen[k.region[i] as number];
  if (!st || !re) return null;
  const recht = k.staaten[rechtVon(k, a, i)];
  const fuehrt = a.spieler.filter((s) => s.staat === st.id);
  const meiner = a.ich.staat === st.id;
  const amEnde = a.welt.kapituliert.includes(nr);
  const frei = !meiner && !amEnde && fuehrt.length < spiel.staaten.spielerJeStaat;
  const kopf = st.bev ? (st.bip * 1e6) / st.bev : 0;
  const da = (x: number, text: string) => (x ? [text] : []);
  const wege = [
    ...(k.fern[i] ? ["Fernstraße"] : da(k.strasse[i] as number, "Straße")),
    ...da(k.schiene[i] as number, "Schiene"),
    ...da((k.anlagen[i] as number) & 1, "Hafen"),
    ...da((k.anlagen[i] as number) & 2, "Flughafen"),
    ...(a.welt.raffinerien.includes(i) ? ["Raffinerie"] : []),
    ...da(k.fluss[i] as number, "großer Fluss"),
  ];
  const hauptstadt = k.orte.find((o) => o.haupt && naheBei(k, o, st.haupt));
  const hier = Object.entries(a.truppen).flatMap(([n, t]) => (t[T.ort] === i && t[T.lage] !== 2 ? [[Number(n), t] as const] : []));
  const fremde = Object.values(a.fremde).filter((x) => x[0] === i);
  const g = meiner ? null : gemeldet(a, nr);
  const flieger = Object.entries(a.geschwader).flatMap(([n, x]) => (x.ort === i ? [[Number(n), x] as const] : []));
  const wehr = Object.entries(a.stellungen).filter(([, x]) => x.ort === i);
  const fremdeLuft = Object.values(a.fremdeLuft).filter((x) => x[0] === i);
  const flotten = eigeneFlotten(a).filter(([, f]) => f.hafen === i);
  const fremdeSchiffe = Object.values(a.fremdeFlotten).filter((x) => x[1] === i);
  const schaden = (a.schaeden[i] ?? []).flatMap((x, art) => (x > 0 ? [`${ZIELARTEN[art]} ${x} %`] : []));
  const angreifbar = zielartenVon(s, i).length > 0;
  const gefecht = gefechtBei(a, i);
  const verlauf = a.verlaeufe[gefecht];
  const armeen = [...new Set(hier.map(([, t]) => t[T.armee] as number))];
  return (
    <>
      <Kopf titel={st.name} zu={() => s.oeffne(null)} />
      <div className="fuehrung">
        <p>
          {meiner
            ? "Du führst diesen Staat."
            : fuehrt.length
              ? `Geführt von ${fuehrt.map((s) => s.name).join(" und ")}`
              : amEnde
                ? "Dieser Staat hat kapituliert."
                : "Die KI führt diesen Staat."}
        </p>
        {meiner ? (
          <Knopf tu={() => welt.tu({ typ: "staat", staat: null }, `Führung abgegeben: ${st.name}. Die KI übernimmt.`)}>
            Führung abgeben
          </Knopf>
        ) : (
          frei && (
            <Knopf art="haupt" tu={() => welt.tu({ typ: "staat", staat: st.id }, `Führung übernommen: ${st.name}.`)}>
              {a.ich.staat ? "Hierher wechseln" : "Diesen Staat führen"}
            </Knopf>
          )
        )}
      </div>
      <Beziehung key={nr} s={s} nr={nr} />
      <Verdeckt key={`v${nr}`} s={s} nr={nr} />
      <dl className="werte">
        {g && g.brigaden > 0 && (
          <Wert n={seiten[nr] === FREUND ? "Truppen" : "Gesichtete Truppen"}>
            {seiten[nr] === FREUND ? "" : "etwa "}
            {zahl(g.brigaden)} Brigaden <small>{zahl(g.soldaten)} Soldaten</small>
          </Wert>
        )}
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
            Rechtmäßig: {recht.name}. Besetzt von: {st.name}.{k.kontrolle[i] === nr && " Die Linie ist geschätzt."}
          </p>
        )}
        <dl className="werte">
          <Wert n="Einwohner der Region">{menschen(re.bev)}</Wert>
          <Wert n="Wirtschaft, geschätzt">{dollar(re.bip)}</Wert>
        </dl>
      </section>
      <section>
        <h3>Diese Zelle</h3>
        {(a.ausbau[i] ?? 0) > 0 && <p>Unsere Stellungen sind hier zu rund {a.ausbau[i]} % ausgebaut.</p>}
        {hier.length + fremde.length + flieger.length + wehr.length + fremdeLuft.length + flotten.length + fremdeSchiffe.length > 0 && (
          <ul className="liste">
            {hier.length > 0 && (
              <li>
                <div>
                  <strong>{hier.length === 1 ? "1 eigene Brigade" : `${hier.length} eigene Brigaden`}</strong>
                  <span>{armeen.map((n) => a.armeen[n]?.name ?? "ohne Armee").join(", ")}</span>
                </div>
                <Knopf tu={() => s.oeffne({ art: "auswahl", ids: hier.map(([n]) => n) })}>Führen</Knopf>
              </li>
            )}
            {flieger.length > 0 && (
              <li>
                <div>
                  <strong>Eigene Luftwaffe</strong>
                  <span>
                    {[JET, HUB]
                      .flatMap((art) => {
                        const x = flieger.reduce((m, [, g]) => m + (g.art === art ? g.zahl + g.kaputt : 0), 0);
                        return x ? [maschinen(art, x)] : [];
                      })
                      .join(", ")}
                  </span>
                </div>
                <Knopf tu={() => s.oeffne({ art: "geschwader", ids: flieger.map(([n]) => n) })}>Führen</Knopf>
              </li>
            )}
            {wehr.length > 0 && (
              <li>
                <div>
                  <strong>Eigene Luftabwehr</strong>
                  <span>{batterien(wehr.reduce((m, [, x]) => m + x.zahl, 0))}</span>
                </div>
                <Knopf tu={() => s.oeffne({ art: "batterie", id: Number(wehr[0]?.[0]) })}>Führen</Knopf>
              </li>
            )}
            {flotten.length > 0 && (
              <li>
                <div>
                  <strong>{flotten.length === 1 ? flotten[0]?.[1].name : `Heimathafen von ${flotten.length} Flotten`}</strong>
                  <span>
                    {schiffe(flotten.reduce((m, [, f]) => m + (f.zone < 0 ? summe(f.schiffe) : 0) + summe(f.dock), 0))} hier, davon{" "}
                    {flotten.reduce((m, [, f]) => m + summe(f.dock), 0)} in der Werft
                  </span>
                </div>
                <Knopf tu={() => s.oeffne({ art: "flotte", ids: flotten.map(([n]) => n) })}>Führen</Knopf>
              </li>
            )}
            {fremdeSchiffe.map(([, , staat, ...n]) => (
              <li key={`see${staat}`}>
                <div>
                  <strong>{nameVon(k, staat)}: Kriegsschiffe</strong>
                  <span>
                    {seiten[staat] === FREUND ? "" : "etwa "}
                    {klassenText(n)}
                  </span>
                </div>
              </li>
            ))}
            {fremdeLuft.map(([, staat, jets, hubs, m, w]) => (
              <li key={`luft${staat}`}>
                <div>
                  <strong>{nameVon(k, staat)}: Luftwaffe</strong>
                  <span>
                    {seiten[staat] === FREUND ? "" : "etwa "}
                    {[jets && maschinen(JET, jets), hubs && maschinen(HUB, hubs), m + w && `${batterien(m + w)} Luftabwehr`]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </div>
              </li>
            ))}
            {fremde.map(([, staat, n, soldaten, art, gesehen, quelle]) => {
              const alter = Math.floor((a.zeit.stunde - gesehen) / 24);
              const genau = seiten[staat] === FREUND;
              return (
                <li key={staat}>
                  <div>
                    <strong>
                      {nameVon(k, staat)}: {genau ? "" : "etwa "}
                      {n === 1 ? "1 Brigade" : `${n} Brigaden`}
                    </strong>
                    <span>
                      {genau ? "" : "etwa "}
                      {zahl(soldaten)} Soldaten
                      {alter > 0 ? `, gesehen vor ${alter === 1 ? "1 Tag" : `${alter} Tagen`}` : quelle ? "" : `, ${ARTEN[art]}`}
                      {quelle ? `, ${quelle === 1 ? "Satellitenbild" : "Bericht unseres Netzes"}` : ""}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {verlauf && (
          <Knopf tu={() => s.oeffne({ art: "gefecht", zelle: i, id: gefecht })}>
            {verlauf.bis < 0
              ? "Laufendes Gefecht ansehen"
              : `Letztes Gefecht: ${ausgang(verlauf, kurveVon(a, gefecht).at(-1)?.[1] ?? 50)[0]}`}
          </Knopf>
        )}
        <dl className="werte">
          <Wert n="Ort">{wo(k, i)}</Wert>
          <Wert n="Gelände">
            {GELAENDE[k.gelaende[i] as number]?.name}, {zahl(k.hoehe[i] as number)} m
          </Wert>
          <Wert n="Einwohner">{menschen(k.bev[i] as number)}</Wert>
          <Wert n="Verkehr">{wege.length ? wege.join(", ") : "nichts Größeres"}</Wert>
          {a.welt.atomschlaege.some((x) => x[0] === i) && <Wert n="Zustand">atomar zerstört</Wert>}
          {schaden.length > 0 && <Wert n="Schäden">{schaden.join(", ")}</Wert>}
        </dl>
        {seiten[nr] === FEIND && angreifbar && <Knopf tu={() => s.oeffne({ art: "schlag", zelle: i })}>Fernschlag planen</Knopf>}
      </section>
    </>
  );
}
const naheBei = (k: Karte, o: { b: number; l: number }, zelle: number) =>
  zelle >= 0 && Math.abs(breite(k, zelle) - o.b) < 1 && Math.abs(laenge(k, zelle) - o.l) < 2;
