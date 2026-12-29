/** Tafeln für den Krieg in der Luft: Überblick, Luftzone, Geschwader, Batterien, Fernschlag. */
import { useMemo, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { E_LUFT, E_SCHLAG } from "../shared/operationen.ts";
import {
  AB_MITTEL,
  AB_NAH,
  AB_WEIT,
  BEREIT,
  DROHNE,
  HUB,
  JET,
  MITTEL,
  NAH,
  SCHLAEGE,
  UEBERLEGENHEIT,
  UNTERSTUETZUNG,
  WEIT,
  Z_ABWEHR,
  Z_RAFFINERIE,
} from "../sim/zustand.ts";
import { prozent, zahl } from "./format.ts";
import { Einplanen } from "./Einsatz.tsx";
import { gefuehrt, gefuehrtKurz, leererEinsatz, waffe } from "./einsatzlage.ts";
import { besitzVon, FEIND, nameVon, wo } from "./lage.ts";
import {
  AUFTRAEGE,
  batterien,
  eigeneGeschwader,
  type Geschwader,
  geschwaderText,
  himmelText,
  maschinen,
  quoten,
  radius,
  reicht,
  schlagziele,
  schutzUm,
  startplatz,
  WAFFEN,
  ZIELARTEN,
  ZIELTEXT,
  zielartenVon,
} from "./luftlage.ts";
import type { Steuerung } from "./steuerung.ts";
import { LuftOderSee } from "./See.tsx";
import { Auswahlfeld, Balken, Himmel, Knopf, Kopf, Schalter, Wahl, Wert, Zaehler, Zeile } from "./teile.tsx";
import { welt } from "./welt.ts";

const heute = (n: number) => (n >= 10 ? zahl(n) : n.toLocaleString("de-DE", { maximumFractionDigits: n >= 1 ? 1 : 2 }));
const auftragName = (n: number) => AUFTRAEGE.find((x) => x[0] === n)?.[1] ?? "";
const zurLuft = (s: Steuerung) => () => s.oeffne({ art: "luft" });
const stunden = (n: number) => (n === 1 ? "1 Stunde" : `${n} Stunden`);

/** Was ein Geschwader gerade tut */
function lage(s: Steuerung, g: Geschwader): string {
  const zone = s.k.zonen[g.zone]?.name;
  if (g.bis > s.a.zeit.stunde) return `Verlegt nach ${wo(s.k, g.ort)}, noch ${stunden(g.bis - s.a.zeit.stunde)}`;
  if (g.auftrag === BEREIT || !zone) return `In Bereitschaft, ${wo(s.k, g.ort)}`;
  return `${auftragName(g.auftrag)} über ${zone}${g.ziel >= 0 ? `, Ziel ${wo(s.k, g.ziel)}` : ""}`;
}
/** Klartext, wer führt und wie es um die Maschinen steht */
const zustandText = (g: Geschwader) => `${maschinen(g.art, g.zahl)} bereit${g.kaputt ? `, ${g.kaputt} in der Werkstatt` : ""}`;

export function Luft({ s }: { s: Steuerung }) {
  const { a, k, seiten } = s;
  const { luft, heer } = a;
  const [alle, zeigeAlle] = useState(false);
  if (!luft || !heer) return null;
  const alleG = eigeneGeschwader(a);
  const krieg = seiten.includes(FEIND);
  const zonen = Object.entries(a.himmel)
    .map(([z, x]) => [Number(z), x] as const)
    .map(([z, x]) => [z, x, alleG.filter(([, g]) => g.zone === z).length] as const)
    .sort((x, y) => y[2] - x[2] || Math.abs(x[1]) - Math.abs(y[1]));
  const flugzeuge = (art: number) => alleG.filter(([, g]) => g.art === art);
  const summe = (l: [number, Geschwader][], f: (g: Geschwader) => number) => l.reduce((x, [, g]) => x + f(g), 0);
  // Gleiche Aufgabe in derselben Zone steht in einer Zeile
  const gruppen = new Map<string, number[]>();
  for (const [n, g] of alleG) {
    const key = `${g.auftrag}:${g.auftrag === BEREIT ? -1 : g.zone}:${g.art}`;
    gruppen.set(key, [...(gruppen.get(key) ?? []), n]);
  }
  const reihen = [...gruppen].map(([key, ids]) => {
    const [auftrag, zone, art] = key.split(":").map(Number) as [number, number, number];
    return { auftrag, zone, art, ids, n: ids.reduce((x, i) => x + (a.geschwader[i]?.zahl ?? 0), 0) };
  });
  reihen.sort((x, y) => Number(y.auftrag > 0) - Number(x.auftrag > 0) || y.n - x.n);
  return (
    <>
      <Kopf titel="Luft" zu={() => s.oeffne(null)} />
      <LuftOderSee s={s} jetzt="luft" />
      <Schalter
        an={luft.luftstab}
        setze={(an) => welt.tu({ typ: "luft.stab", was: "luft", an })}
        text="Der Stab führt Geschwader und Luftabwehr"
      />
      {luft.luftstab && <p className="leise">Was du selbst befiehlst, behältst du, bis du es dem Stab zurückgibst.</p>}
      {krieg && (
        <section>
          <h3>Wem gehört der Himmel?</h3>
          {zonen.length ? (
            <ul className="armeen">
              {(alle ? zonen : zonen.slice(0, 5)).map(([z, x, n]) => (
                <Zeile
                  key={z}
                  tu={() => {
                    s.oeffne({ art: "zone", zone: z });
                    s.zeige(k.zonen[z]?.mitte ?? 0, 0.5);
                  }}
                  titel={k.zonen[z]?.name}
                  neben={<Himmel wert={x} />}
                  text={`${himmelText(x)}. ${n ? geschwaderText(n) : "Kein Geschwader"} von uns.`}
                />
              ))}
            </ul>
          ) : (
            <p className="leise">Noch fliegt niemand. Tippe auf der Karte auf eine Luftzone, um Geschwader dorthin zu schicken.</p>
          )}
          {zonen.length > 5 && <Knopf tu={() => zeigeAlle(!alle)}>{alle ? "Weniger zeigen" : `Alle ${zonen.length} Zonen`}</Knopf>}
        </section>
      )}
      <section>
        <h3>Geschwader</h3>
        <dl className="werte">
          {[JET, HUB].map((art) => {
            const l = flugzeuge(art);
            const bereit = summe(l, (g) => g.zahl);
            const kaputt = summe(l, (g) => g.kaputt);
            return (
              <Wert key={art} n={art === JET ? "Kampfflugzeuge" : "Kampfhubschrauber"}>
                {zahl(bereit)} <small>{kaputt ? `bereit, ${zahl(kaputt)} in der Werkstatt` : "bereit"}</small>
              </Wert>
            );
          })}
        </dl>
        <ul className="armeen">
          {reihen.slice(0, alle ? 99 : 8).map(({ auftrag, zone, art, ids, n }) => (
            <Zeile
              key={`${auftrag}/${zone}/${art}`}
              tu={() => s.oeffne({ art: "geschwader", ids })}
              titel={zone >= 0 ? `${auftragName(auftrag)} über ${k.zonen[zone]?.name}` : auftragName(auftrag)}
              neben={zahl(n)}
              text={`${geschwaderText(ids.length)} ${art === JET ? "Kampfflugzeuge" : "Kampfhubschrauber"}`}
            />
          ))}
        </ul>
        {!alleG.length && <p className="leise">Dieser Staat hat keine Kampfflugzeuge. Sie lassen sich unter „Rüstung“ bauen.</p>}
      </section>
      <Abwehr s={s} />
      <Fernwaffen s={s} krieg={krieg} />
    </>
  );
}

function Abwehr({ s }: { s: Steuerung }) {
  const { a, k } = s;
  const lager = a.heer?.lager ?? [];
  const proTag = a.heer?.proTag ?? [];
  const { feuer, abwehr } = a.luft as NonNullable<typeof a.luft>;
  const l = Object.entries(a.stellungen).map(([n, x]) => [Number(n), x] as const);
  const orte = new Map<number, [number, (typeof l)[number][1]][]>();
  for (const [n, x] of l) orte.set(x.ort, [...(orte.get(x.ort) ?? []), [n, x]]);
  const reihe = [...orte].sort((x, y) => y[1].reduce((n, [, b]) => n + b.zahl, 0) - x[1].reduce((n, [, b]) => n + b.zahl, 0));
  const [alle, zeige] = useState(false);
  return (
    <section>
      <h3>Luftabwehr</h3>
      <div className="tabelle">
        <table>
          <thead>
            <tr>
              <th scope="col">Reichweite</th>
              <th scope="col">Batterien</th>
              <th scope="col">Munition</th>
              <th scope="col">Am Tag</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["Nah", lager[NAH], AB_NAH],
                [`Mittel, ${spiel.fern.reichweiteAbwehr[0]} km`, l.reduce((n, [, x]) => n + (x.art === MITTEL ? x.zahl : 0), 0), AB_MITTEL],
                [`Weit, ${spiel.fern.reichweiteAbwehr[1]} km`, l.reduce((n, [, x]) => n + (x.art === WEIT ? x.zahl : 0), 0), AB_WEIT],
              ] as const
            ).map(([n, da, mun]) => (
              <tr key={n}>
                <th scope="row">{n}</th>
                <td>{zahl(da ?? 0)}</td>
                <td className={(da ?? 0) > 0 && (lager[mun] ?? 0) < (da ?? 0) * 6 ? "knapp" : ""}>{zahl(lager[mun] ?? 0)}</td>
                <td>{heute(proTag[mun] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Wahl
        name="Worauf geschossen wird"
        wert={feuer}
        werte={[
          [0, "Auf alles"],
          [1, "Normal"],
          [2, "Sparsam"],
        ]}
        setze={(stufe) => welt.tu({ typ: "abwehr.feuer", stufe }, "Feuerbefehl geändert.")}
      />
      <p className="leise">
        {
          [
            "Auch teure Abfangraketen gegen billige Drohnen. Leert die Lager am schnellsten.",
            "Drohnen mit naher und mittlerer Flugabwehr, die weitreichende bleibt für Raketen frei.",
            "Drohnen nur mit naher Flugabwehr, die weitreichende nur gegen ballistische Raketen. Es kommt mehr durch.",
          ][feuer]
        }
      </p>
      {abwehr.some((x) => x > 0) && <Quoten titel="Abgefangen seit Kriegsbeginn" n={abwehr} />}
      {reihe.length > 0 && (
        <ul className="armeen">
          {(alle ? reihe : reihe.slice(0, 5)).map(([ort, da]) => (
            <Zeile
              key={ort}
              tu={() => {
                s.oeffne({ art: "batterie", id: (da[0] as [number, unknown])[0] });
                s.zeige(ort, 0.3);
              }}
              titel={wo(k, ort)}
              text={[WEIT, MITTEL]
                .flatMap((art) => {
                  const n = da.reduce((m, [, x]) => m + (x.art === art ? x.zahl : 0), 0);
                  return n ? [`${batterien(n)} ${art === MITTEL ? "mittlerer" : "großer"} Reichweite`] : [];
                })
                .join(", ")}
              neben={da.some(([, x]) => x.bis > a.zeit.stunde) ? "im Aufbau" : ""}
            />
          ))}
        </ul>
      )}
      {reihe.length > 5 && <Knopf tu={() => zeige(!alle)}>{alle ? "Weniger zeigen" : `Alle ${reihe.length} Orte`}</Knopf>}
      {[MITTEL, WEIT].map((art, typ) => {
        const n = lager[art] ?? 0;
        return n ? (
          <Knopf key={art} tu={() => s.frage({ art: "abwehr", stellung: 0, typ, zahl: n })}>
            {batterien(n)} {art === MITTEL ? "mittlerer" : "großer"} Reichweite aufstellen
          </Knopf>
        ) : null;
      })}
    </section>
  );
}
/** Anteile je Waffe. n: drei Mengen, dann drei Teilmengen davon */
function Quoten({ titel, n }: { titel: string; n: readonly number[] }) {
  return (
    <div className="quoten">
      <strong>{titel}</strong>
      {WAFFEN.map((w, i) =>
        n[i] ? (
          <Balken key={w} n={w} wert={(n[i + 3] as number) / (n[i] as number)} text={prozent((n[i + 3] as number) / (n[i] as number))} />
        ) : null,
      )}
    </div>
  );
}

function Fernwaffen({ s, krieg }: { s: Steuerung; krieg: boolean }) {
  const { a, k, seiten } = s;
  const { fernstab, fern } = a.luft as NonNullable<typeof a.luft>;
  const lager = a.heer?.lager ?? [];
  const proTag = a.heer?.proTag ?? [];
  const hat = WAFFEN.some((_, i) => lager[DROHNE + i]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Ziele ändern sich nur mit Besitz, Kriegen und Aufklärung
  const ziele = useMemo(() => (krieg && hat ? schlagziele(s) : []), [k, a.besitz, a.fremdeLuft, seiten, krieg, hat]);
  const q = quoten(fern);
  return (
    <section>
      <h3>Fernwaffen</h3>
      <Schalter an={fernstab} setze={(an) => welt.tu({ typ: "luft.stab", was: "fern", an })} text="Der Stab plant Fernschläge" />
      <div className="tabelle">
        <table>
          <thead>
            <tr>
              <th scope="col">Waffe</th>
              <th scope="col">Lager</th>
              <th scope="col">Am Tag</th>
              <th scope="col">Kam durch</th>
            </tr>
          </thead>
          <tbody>
            {WAFFEN.map((w, i) => (
              <tr key={w}>
                <th scope="row">
                  {w}, {zahl(spiel.fern.reichweite[i] as number)}
                  {"\u00a0"}km
                </th>
                <td>{zahl(lager[DROHNE + i] ?? 0)}</td>
                <td>{heute(proTag[DROHNE + i] ?? 0)}</td>
                <td>{q[i] === null ? "offen" : prozent(q[i] as number)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {a.schlaege.length > 0 && (
        <ul className="armeen">
          {a.schlaege.map((x) => (
            <Zeile
              key={x.id}
              tu={() => s.zeige(x.ziel, 0.5)}
              titel={wo(k, x.ziel)}
              neben={`in ${stunden(x.an - a.zeit.stunde)}`}
              text={`${ZIELARTEN[x.art]}. ${x.n.flatMap((n, i) => (n ? [`${n} ${waffe(i)}`] : [])).join(", ")}`}
            />
          ))}
        </ul>
      )}
      {!krieg ? (
        <p className="leise">Fernschläge gehen nur gegen Staaten, mit denen ihr im Krieg seid.</p>
      ) : !hat ? (
        <p className="leise">Das Lager ist leer. Drohnen und Raketen kommen aus der Rüstung.</p>
      ) : (
        <>
          <Knopf art="haupt" tu={() => s.frage({ art: "schlagziel" })}>
            Schlag planen
          </Knopf>
          {ziele.length > 0 && (
            <ul className="treffer">
              {ziele.map((x) => (
                <li key={x.zelle}>
                  <button
                    type="button"
                    onClick={() => {
                      s.oeffne({ art: "schlag", zelle: x.zelle });
                      s.zeige(x.zelle, 0.3);
                    }}
                  >
                    <strong>{wo(k, x.zelle)}</strong>
                    <span>
                      {ZIELARTEN[x.art]}, {zahl(x.km)} km
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** Eine Luftzone: Lage, wer dort fliegt, Geschwader hinschicken */
export function Zone({ s, zone }: { s: Steuerung; zone: number }) {
  const { a, k, seiten } = s;
  const x = k.zonen[zone];
  const alle = eigeneGeschwader(a);
  const [auftrag, setzeAuftrag] = useState<number>(UEBERLEGENHEIT);
  const [art, setzeArt] = useState(JET);
  const [wunsch, setzeN] = useState(2);
  // Hubschrauber können nur unterstützen
  const typ = auftrag === UNTERSTUETZUNG ? art : JET;
  // Zuerst, wer nichts zu tun hat, dann volle Geschwader
  const frei = alle
    .filter(([, g]) => g.art === typ && reicht(k, g, zone) && !(g.zone === zone && g.auftrag === auftrag))
    .sort(([, p], [, q]) => Number(p.auftrag > 0) - Number(q.auftrag > 0) || q.zahl - p.zahl);
  if (!x || !a.luft) return null;
  const hier = alle.filter(([, g]) => g.zone === zone && g.auftrag !== BEREIT);
  const wert = a.himmel[zone];
  const n = Math.min(wunsch, frei.length);
  const fremd = Object.values(a.fremdeLuft).filter(([ort, staat]) => k.zone[ort] === zone && seiten[staat] === FEIND);
  const summe = (i: 2 | 3 | 4 | 5) => fremd.reduce((m, y) => m + y[i], 0);
  const satz = AUFTRAEGE.find((y) => y[0] === auftrag)?.[2];
  return (
    <>
      <Kopf titel={`Luftzone ${x.name}`} zu={() => s.oeffne(null)} zurueck={zurLuft(s)} />
      {wert === undefined ? (
        <p className="lagesatz">Hier wird nicht gekämpft.</p>
      ) : (
        <div className="himmelzeile">
          <p className="lagesatz">{himmelText(wert)}</p>
          <Himmel wert={wert} />
        </div>
      )}
      {fremd.length > 0 && (
        <p className="leise">
          Entdeckt:{" "}
          {[
            summe(2) && `etwa ${maschinen(JET, summe(2))}`,
            summe(3) && `etwa ${maschinen(HUB, summe(3))}`,
            summe(4) + summe(5) && `${batterien(summe(4) + summe(5))} Flugabwehr`,
          ]
            .filter(Boolean)
            .join(", ")}
          .
        </p>
      )}
      {hier.length > 0 && (
        <section>
          <h3>Hier im Einsatz</h3>
          <ul className="armeen">
            {hier.map(([i, g]) => (
              <Zeile
                key={i}
                tu={() => s.oeffne({ art: "geschwader", ids: [i] })}
                titel={g.name}
                neben={auftragName(g.auftrag)}
                text={`${zustandText(g)}, ab ${wo(k, g.ort)}`}
              />
            ))}
          </ul>
          <Knopf
            tu={() =>
              welt.tu(
                { typ: "luft.auftrag", geschwader: hier.map(([i]) => i).slice(0, 200), auftrag: BEREIT, zone: -1, ziel: -1 },
                "Sie kehren zurück.",
              )
            }
          >
            Alle abziehen
          </Knopf>
        </section>
      )}
      <section>
        <h3>Geschwader schicken</h3>
        <Wahl
          name="Auftrag"
          wert={auftrag}
          werte={AUFTRAEGE.filter((y) => y[0] !== BEREIT).map((y) => [y[0] as number, y[1]] as const)}
          setze={setzeAuftrag}
        />
        <p className="leise">{satz}</p>
        {auftrag === UNTERSTUETZUNG && (
          <Wahl
            name="Womit"
            wert={art}
            werte={[
              [JET, "Kampfflugzeuge"],
              [HUB, "Hubschrauber"],
            ]}
            setze={setzeArt}
          />
        )}
        {frei.length ? (
          <>
            <Zaehler name="Geschwader" wert={n} min={1} max={frei.length} setze={setzeN} />
            <p className="leise">
              {zahl(frei.slice(0, n).reduce((m, [, g]) => m + g.zahl, 0))} Maschinen bereit. {geschwaderText(frei.length)} in Reichweite,
              davon {frei.filter(([, g]) => g.auftrag === BEREIT).length} ohne Auftrag.
            </p>
            <Knopf
              art="haupt"
              tu={() =>
                welt.tu(
                  { typ: "luft.auftrag", geschwader: frei.slice(0, n).map(([i]) => i), auftrag, zone, ziel: -1 },
                  `${geschwaderText(n)}: ${auftragName(auftrag)} über ${x.name}.`,
                )
              }
            >
              {geschwaderText(n)} schicken
            </Knopf>
          </>
        ) : (
          <p className="hinweiszeile">
            Kein {hier.length ? "weiteres " : ""}Geschwader reicht bis hierher. {typ === JET ? "Kampfflugzeuge" : "Hubschrauber"} fliegen
            bis {zahl(radius(typ))} km weit. Verlege eines näher heran.
          </p>
        )}
      </section>
    </>
  );
}
export function Geschwaderwahl(p: {
  s: Steuerung;
  l: readonly (readonly [number, Geschwader])[];
  gewaehlt: ReadonlySet<number>;
  setze: (x: ReadonlySet<number>) => void;
}) {
  return (
    <ul className="brigaden">
      {p.l.map(([n, g]) => (
        <li key={n}>
          <label>
            <input
              type="checkbox"
              checked={p.gewaehlt.has(n)}
              onChange={(e) => {
                const x = new Set(p.gewaehlt);
                if (e.target.checked) x.add(n);
                else x.delete(n);
                p.setze(x);
              }}
            />
            <span>
              <strong>{g.name}</strong>
              <em>
                {lage(p.s, g)}. {zustandText(g)}
                {gefuehrtKurz(p.s.a, E_LUFT, n, g.hand)}
              </em>
            </span>
            <meter
              min={0}
              max={1}
              low={0.4}
              high={0.7}
              optimum={1}
              value={g.zahl / Math.max(1, g.zahl + g.kaputt)}
              aria-label="Einsatzbereit"
            />
          </label>
        </li>
      ))}
    </ul>
  );
}
/** Ein oder mehrere Geschwader selbst führen */
export function GeschwaderTafel({ s, ids: alle }: { s: Steuerung; ids: number[] }) {
  const { a, k } = s;
  const [gewaehlt, setze] = useState<ReadonlySet<number>>(new Set());
  const da = alle.flatMap((n) => (a.geschwader[n] ? [[n, a.geschwader[n]] as [number, Geschwader]] : []));
  if (!da.length)
    return (
      <>
        <Kopf titel="Geschwader" zu={() => s.oeffne(null)} zurueck={zurLuft(s)} />
        <p>Diese Geschwader gibt es nicht mehr.</p>
      </>
    );
  const wahl = da.filter(([n]) => gewaehlt.has(n));
  const l = wahl.length ? wahl : da;
  const ids = l.map(([n]) => n);
  const nurHub = l.every(([, g]) => g.art === HUB);
  const auftraege = AUFTRAEGE.filter(([x]) => x !== BEREIT && (!nurHub || x === UNTERSTUETZUNG));
  const eins = da.length === 1 ? (da[0] as [number, Geschwader])[1] : null;
  return (
    <>
      <Kopf titel={eins?.name ?? geschwaderText(da.length)} zu={() => s.oeffne(null)} zurueck={zurLuft(s)} />
      {eins && (
        <>
          <p className="lagesatz">{lage(s, eins)}</p>
          <Balken n="Einsatzbereit" wert={eins.zahl / Math.max(1, eins.zahl + eins.kaputt)} />
          <dl className="werte">
            <Wert n={eins.art === JET ? "Kampfflugzeuge" : "Kampfhubschrauber"}>
              {eins.zahl + eins.kaputt} <small>{eins.kaputt ? `davon ${eins.kaputt} in der Werkstatt` : "alle einsatzbereit"}</small>
            </Wert>
            <Wert n="Flugplatz">{wo(k, eins.ort)}</Wert>
            <Wert n="Einsatzradius">{zahl(radius(eins.art))} km</Wert>
            <Wert n="Geführt">{gefuehrt(a, E_LUFT, da[0]?.[0] ?? 0, eins.hand)}</Wert>
          </dl>
        </>
      )}
      {!eins && <Geschwaderwahl s={s} l={da} gewaehlt={gewaehlt} setze={setze} />}
      <section>
        <h3>{wahl.length ? `Auftrag für ${geschwaderText(wahl.length)}` : eins ? "Auftrag" : "Auftrag für alle"}</h3>
        <div className="reihe">
          {auftraege.map(([x, name]) => (
            <Knopf key={x} tu={() => s.frage({ art: "luftzone", ids, auftrag: x })}>
              {name}
            </Knopf>
          ))}
        </div>
        <div className="reihe">
          <Knopf tu={() => s.frage({ art: "flugplatz", ids, hub: l.every(([, g]) => g.art === HUB) })}>Verlegen</Knopf>
          {l.some(([, g]) => g.auftrag !== BEREIT) && (
            <Knopf tu={() => welt.tu({ typ: "luft.auftrag", geschwader: ids, auftrag: BEREIT, zone: -1, ziel: -1 }, "In Bereitschaft.")}>
              Abziehen
            </Knopf>
          )}
          {l.some(([, g]) => g.hand) && (
            <Knopf tu={() => welt.tu({ typ: "luft.freigeben", geschwader: ids }, "Der Stab führt sie wieder.")}>An den Stab</Knopf>
          )}
        </div>
        <p className="leise">
          Ein Umzug dauert {spiel.luft.verlegenStunden} Stunden. {eins && radiusSatz(eins)}
        </p>
      </section>
      <Einplanen
        s={s}
        entwurf={leererEinsatz({ art: E_LUFT, auftrag: nurHub ? UNTERSTUETZUNG : UEBERLEGENHEIT, wer: ids })}
        text="Dann fliegen sie mit einer Phase los und gehen danach an den zurück, der sie jetzt führt."
      />
    </>
  );
}
const radiusSatz = (g: Geschwader) =>
  `Der gepunktete Kreis zeigt, wie weit ${g.art === JET ? "die Flugzeuge" : "die Hubschrauber"} kommen.`;

/** Batterien an einem Ort */
export function Batterie({ s, id }: { s: Steuerung; id: number }) {
  const { a, k } = s;
  const x = a.stellungen[id];
  const [wunsch, setzeN] = useState(99);
  if (!x)
    return (
      <>
        <Kopf titel="Luftabwehr" zu={() => s.oeffne(null)} zurueck={zurLuft(s)} />
        <p>Diese Stellung gibt es nicht mehr.</p>
      </>
    );
  const andere = Object.entries(a.stellungen).filter(([n, y]) => y.ort === x.ort && Number(n) !== id);
  const n = Math.min(wunsch, x.zahl);
  const nr = x.art === MITTEL ? 0 : 1;
  return (
    <>
      <Kopf titel="Luftabwehr" zu={() => s.oeffne(null)} zurueck={zurLuft(s)} />
      <p className="lagesatz">
        {batterien(x.zahl)} {nr ? "großer" : "mittlerer"} Reichweite, {wo(k, x.ort)}
      </p>
      <dl className="werte">
        <Wert n="Schützt im Umkreis">{spiel.fern.reichweiteAbwehr[nr]} km</Wert>
        <Wert n="Ziele zugleich">{x.zahl * (spiel.fern.kanaele[nr + 1] as number)}</Wert>
        {x.bis > a.zeit.stunde && <Wert n="Feuerbereit in">{stunden(x.bis - a.zeit.stunde)}</Wert>}
        <Wert n="Geführt">{x.hand ? "von dir" : "vom Stab"}</Wert>
      </dl>
      {andere.length > 0 && (
        <ul className="armeen">
          {andere.map(([m, y]) => (
            <Zeile
              key={m}
              tu={() => s.oeffne({ art: "batterie", id: Number(m) })}
              titel="Am selben Ort"
              text={`${batterien(y.zahl)} ${y.art === MITTEL ? "mittlerer" : "großer"} Reichweite`}
            />
          ))}
        </ul>
      )}
      <section>
        <h3>Verlegen</h3>
        {x.zahl > 1 && <Zaehler name="Batterien" wert={n} min={1} max={x.zahl} setze={setzeN} />}
        <div className="reihe">
          <Knopf art="haupt" tu={() => s.frage({ art: "abwehr", stellung: id, typ: nr, zahl: n })}>
            Neuen Ort wählen
          </Knopf>
          {x.hand > 0 && (
            <Knopf tu={() => welt.tu({ typ: "abwehr.freigeben", stellung: id }, "Der Stab führt sie wieder.")}>An den Stab</Knopf>
          )}
        </div>
        <p className="leise">Unterwegs und im Aufbau schützen sie {spiel.fern.verlegenStunden} Stunden lang nichts.</p>
      </section>
    </>
  );
}

/** Menge je Waffe und was davon nach bisheriger Erfahrung ankommt */
export function Waffenwahl(p: {
  s: Steuerung;
  art: number;
  menge: readonly [number, number, number];
  grenzen: readonly number[];
  setze: (n: [number, number, number]) => void;
  /** Warum eine Waffe nicht zur Wahl steht */
  fehlt: (i: number) => string;
}) {
  const c = spiel.fern;
  const { menge, art } = p;
  const q = quoten(p.s.a.luft?.fern ?? []);
  const wirkung = art === Z_RAFFINERIE ? c.wirkungRaffinerie : c.wirkung;
  const punkte = (f: (i: number) => number) => menge.reduce((x, y, i) => x + y * f(i) * (wirkung[i] as number), 0);
  const erfahren = menge.every((x, i) => !x || q[i] !== null);
  const wirkt = (n: number) =>
    art === Z_ABWEHR
      ? `rund ${batterien(Math.round(n / c.punkteJeBatterie))}`
      : `rund ${n < 1.5 ? "1 Punkt" : `${Math.round(Math.min(100, n))} Punkte`} Schaden`;
  return (
    <>
      {WAFFEN.map((w, i) => {
        const max = p.grenzen[i] as number;
        return max ? (
          <Zaehler
            key={w}
            name={w}
            wert={menge[i] as number}
            min={0}
            max={max}
            schritt={i ? 2 : 10}
            setze={(x) => p.setze(menge.map((y, j) => (j === i ? x : y)) as [number, number, number])}
          />
        ) : (
          <p key={w} className="leise">
            {w}: {p.fehlt(i)}
          </p>
        );
      })}
      {menge.some((x) => x > 0) && (
        <p className={erfahren ? "" : "hinweiszeile"}>
          {erfahren
            ? `Kommt so viel durch wie bisher (${menge.flatMap((x, i) => (x ? [`${waffe(i)} ${prozent(q[i] ?? 0)}`] : [])).join(", ")}), sind das ${wirkt(punkte((i) => q[i] ?? 0))}.`
            : `Ohne jede Abwehr wären das ${wirkt(punkte(() => 1))}. Wie viel wirklich durchkommt, wisst ihr erst nach dem ersten Schlag.`}
        </p>
      )}
    </>
  );
}
/** Fernschlag auf einen Ort: Ziel, Waffen, Erwartung */
export function Schlagplan({ s, zelle }: { s: Steuerung; zelle: number }) {
  const { a, k, seiten } = s;
  const arten = zielartenVon(s, zelle);
  const [wahl, setzeArt] = useState(arten.includes(Z_ABWEHR) ? Z_ABWEHR : (arten[0] ?? 0));
  const [n, setzeN] = useState<[number, number, number]>([0, 0, 0]);
  const [flieger, setzeFlieger] = useState(1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Der Startplatz ändert sich nur mit dem Besitz
  const { km } = useMemo(() => startplatz(s, zelle), [k, a.besitz, seiten, zelle]);
  const lager = a.heer?.lager;
  if (!lager || !a.luft) return null;
  const wem = besitzVon(k, a, zelle);
  const art = arten.includes(wahl) ? wahl : (arten[0] ?? -1);
  const c = spiel.fern;
  const grenzen = WAFFEN.map((_, i) =>
    km > (c.reichweite[i] as number) ? 0 : Math.min(lager[DROHNE + i] as number, c.hoechstensJeSchlag[i] as number),
  );
  const menge = n.map((x, i) => Math.min(x, grenzen[i] as number)) as [number, number, number];
  const alle = menge.reduce((x, y) => x + y, 0);
  const schaden = art >= 0 && art !== Z_ABWEHR ? (a.schaeden[zelle]?.[art] ?? 0) : 0;
  const schutz = schutzUm(s, zelle);
  const zone = k.zone[zelle] as number;
  const jets = eigeneGeschwader(a)
    .filter(([, g]) => g.art === JET && g.ziel !== zelle && reicht(k, g, zone))
    .sort(([, x], [, y]) => Number(x.auftrag > 0) - Number(y.auftrag > 0) || y.zahl - x.zahl);
  const m = Math.min(flieger, jets.length);
  return (
    <>
      <Kopf titel={wo(k, zelle)} zu={() => s.oeffne(null)} zurueck={zurLuft(s)} />
      <p className="lagesatz">
        {nameVon(k, wem)}
        {Number.isFinite(km) && `, ${zahl(km)} km vom nächsten Startplatz`}
      </p>
      {!arten.length ? (
        <>
          <p>
            {seiten[wem] === FEIND
              ? "Hier ist kein lohnendes Ziel bekannt. Städte, Bahnlinien, Flughäfen und entdeckte Luftabwehr lassen sich angreifen."
              : "Mit diesem Staat seid ihr nicht im Krieg."}
          </p>
          <Knopf tu={() => s.frage({ art: "schlagziel" })}>Anderes Ziel wählen</Knopf>
        </>
      ) : (
        <>
          <section>
            <Auswahlfeld name="Ziel" wert={art} werte={arten.map((x) => [x, ZIELARTEN[x] as string])} setze={setzeArt} />
            <p className="leise">{ZIELTEXT[art]}</p>
            <dl className="werte">
              {schaden > 0 && <Wert n="Schon beschädigt">etwa {schaden} %</Wert>}
              <Wert n="Bekannte Luftabwehr">{schutz ? batterien(schutz) : "keine entdeckt"}</Wert>
            </dl>
          </section>
          <section>
            <h3>Drohnen und Raketen</h3>
            <Waffenwahl
              s={s}
              art={art}
              menge={menge}
              grenzen={grenzen}
              setze={setzeN}
              fehlt={(i) => (lager[DROHNE + i] ? `zu weit, Reichweite ${zahl(c.reichweite[i] as number)} km` : "keine im Lager")}
            />
            <Knopf
              art="haupt"
              aus={!alle}
              tu={async () => {
                if ((await welt.tu({ typ: "schlag.starten", ziel: zelle, art, n: menge })).ok) setzeN([0, 0, 0]);
              }}
            >
              {alle ? `${zahl(alle)} starten` : "Menge wählen"}
            </Knopf>
            <p className="leise">
              Start nach {stunden(c.vorbereitungStunden)}. Viele billige Drohnen zugleich binden die Abwehr, dann kommen mehr Raketen durch.
            </p>
          </section>
          <Einplanen
            s={s}
            entwurf={leererEinsatz({ art: E_SCHLAG, auftrag: art, ziel: zelle, n: menge })}
            text="Der Schlag beginnt dann mit einer Phase und trifft zur geplanten Stunde."
          />
          {jets.length > 0 && (
            <section>
              <h3>Mit Flugzeugen</h3>
              <Zaehler name="Geschwader" wert={m} min={1} max={jets.length} setze={setzeFlieger} />
              <p className="leise">
                {zahl(jets.slice(0, m).reduce((x, [, g]) => x + g.zahl, 0))} Flugzeuge greifen den Ort an, bis du sie abziehst: zuerst
                Luftabwehr und Flugplatz, dann Depot und Bahn. Dichte Flugabwehr kostet Maschinen.
              </p>
              <Knopf
                tu={() =>
                  welt.tu(
                    { typ: "luft.auftrag", geschwader: jets.slice(0, m).map(([i]) => i), auftrag: SCHLAEGE, zone, ziel: zelle },
                    `${geschwaderText(m)} greifen ${wo(k, zelle)} an.`,
                  )
                }
              >
                Aus der Luft angreifen
              </Knopf>
            </section>
          )}
        </>
      )}
    </>
  );
}
