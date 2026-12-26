/** Einsatz von Luftwaffe, Fernwaffen oder Flotte in einer Operation planen, ändern und streichen. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { E_LUFT, E_SCHLAG, E_SEE, LAEUFT, offen, P_BEFEHL, P_ZIELE } from "../shared/operationen.ts";
import type { Operationssicht } from "../sim/index.ts";
import { BEREIT, HERRSCHAFT, IM_HAFEN, UEBERLEGENHEIT, UJAGD, UNTERSTUETZUNG } from "../sim/zustand.ts";
import {
  aenderbar,
  anfahrt,
  besetztIn,
  einsatzWarnungen,
  type Entwurf,
  flottenFuer,
  freieWaffen,
  geschwaderFuer,
  kannFliegen,
  leererEinsatz,
  luftzonenFuer,
  luftzoneVon,
  schlagzeit,
  seezonenFuer,
  waffe,
} from "./einsatzlage.ts";
import { zahl } from "./format.ts";
import { staatNr, wo } from "./lage.ts";
import { Geschwaderwahl, Waffenwahl } from "./Luft.tsx";
import { AUFTRAEGE, eigeneGeschwader, schlagziele, WAFFEN, ZIELARTEN, zielartenVon, ZIELTEXT } from "./luftlage.ts";
import { landet } from "./plan.ts";
import { Flottenwahl } from "./See.tsx";
import { eigeneFlotten, fahrzeit, flottenlage, nurTaucher, SEEAUFTRAEGE, seename, summe } from "./seelage.ts";
import type { Einsatztafel, Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Bestaetigen, Knopf, Kopf, Wahl, Zaehler } from "./teile.tsx";
import { welt } from "./welt.ts";

/** Offene Operationen, in denen wir eigene Einsätze planen dürfen: eigene und die von Verbündeten, denen wir zugesagt haben */
function planbar({ k, a }: Pick<Steuerung, "k" | "a">): [number, Operationssicht][] {
  const ich = staatNr(k, a.ich.staat);
  return Object.entries(a.operationen)
    .filter(([, o]) => offen(o) && (o.staat === ich || o.gaeste.some((g) => g[0] === ich && g[1])))
    .map(([n, o]) => [Number(n), o]);
}
/** Womit sich überhaupt etwas planen lässt */
export function arten({ a }: Pick<Steuerung, "a">): (readonly [number, string])[] {
  return [
    ...(eigeneGeschwader(a).length ? [[E_LUFT, "Luftwaffe"] as const] : []),
    ...(a.luft && freieWaffen(a, -1).some((n) => n > 0) ? [[E_SCHLAG, "Fernschlag"] as const] : []),
    ...(a.see && eigeneFlotten(a).some(([, f]) => summe(f.schiffe)) ? [[E_SEE, "Flotte"] as const] : []),
  ];
}
/** Füllt, was noch offen ist: eine passende Zone und die nächsten freien Verbände. Das Gewählte bleibt, soweit es taugt. */
function ergaenzt(s: Steuerung, o: Operationssicht, phase: number, id: number, e: Entwurf): Entwurf {
  if (e.art === E_SCHLAG) {
    const da = e.ziel >= 0 ? zielartenVon(s, e.ziel, true) : [];
    return da.length && !da.includes(e.auftrag) ? { ...e, auftrag: da[0] as number } : e;
  }
  const { a, k } = s;
  if (e.art === E_LUFT) {
    const x = { ...e };
    if (x.auftrag === UNTERSTUETZUNG && x.zone < 0 && !x.folgt) x.folgt = o.phasen[phase]?.armeen.find((n) => a.armeen[n]) ?? 0;
    if (x.auftrag !== UNTERSTUETZUNG) x.folgt = 0;
    const da = x.wer.flatMap((n) => (a.geschwader[n] ? [[n, a.geschwader[n]] as const] : []));
    const moeglich = da.length ? da : eigeneGeschwader(a);
    if (x.folgt) x.zone = luftzoneVon(s, x.folgt);
    else if (!k.zonen[x.zone]) {
      const l = luftzonenFuer(s, o, -1);
      x.zone = l.find((z) => moeglich.some(([, g]) => kannFliegen(s, g, x.auftrag, z))) ?? l[0] ?? -1;
    }
    if (x.ziel >= 0 && k.zone[x.ziel] !== x.zone) x.ziel = -1;
    x.wer = da.filter(([, g]) => kannFliegen(s, g, x.auftrag, x.zone)).map(([n]) => n);
    if (!x.wer.length)
      x.wer = geschwaderFuer(s, x.auftrag, x.zone, besetztIn(o, phase, E_LUFT, id))
        .slice(0, 2)
        .map(([n]) => n);
    return x;
  }
  const x = { ...e };
  if (!k.seezonen[x.zone]) {
    const l = seezonenFuer(s, o, -1);
    x.zone = l.find((z) => flottenFuer(s, x.auftrag, z).some((y) => !x.wer.length || x.wer.includes(y.id))) ?? l[0] ?? -1;
  }
  const da = flottenFuer(s, x.auftrag, x.zone);
  x.wer = x.wer.filter((n) => da.some((y) => y.id === n));
  if (!x.wer.length) x.wer = da.slice(0, 1).map((y) => y.id);
  return x;
}
/** Öffnet das Formular mit einem Vorschlag, der schon aufgeht */
export function planeEinsatz(s: Steuerung, operation: number, phase: number, entwurf?: Entwurf) {
  const o = s.a.operationen[operation];
  const art = arten(s)[0]?.[0];
  if (!o || (art === undefined && !entwurf)) return;
  const e = entwurf ?? neuerEntwurf(s, o, phase, art as number);
  s.oeffne({ art: "einsatz", operation, phase, einsatz: 0, entwurf: ergaenzt(s, o, phase, 0, e) });
}
function neuerEntwurf(s: Steuerung, o: Operationssicht, phase: number, art: number): Entwurf {
  if (art === E_LUFT)
    return leererEinsatz({ art, auftrag: o.phasen[phase]?.armeen.some((n) => s.a.armeen[n]) ? UNTERSTUETZUNG : UEBERLEGENHEIT });
  return leererEinsatz({ art, auftrag: art === E_SEE ? HERRSCHAFT : 0 });
}
/** Antwort von der Karte: Ziel des Schlags, sonst die Luft- oder Seezone */
export function mitOrt(s: Steuerung, t: Einsatztafel, ort: number): Einsatztafel {
  const o = s.a.operationen[t.operation];
  if (!o) return t;
  const x = t.entwurf.art === E_SCHLAG ? { ziel: ort, zone: -1 } : { zone: ort, ziel: -1 };
  return { ...t, entwurf: ergaenzt(s, o, t.phase, t.einsatz, { ...t.entwurf, ...x }) };
}
const offenePhase = (o: Operationssicht) => {
  const n = o.phasen.findIndex((p) => p.ab < 0);
  return n < 0 ? o.phasen.length - 1 : n;
};

/** Von Schlagplan, Geschwader oder Flotte in eine Operation. Erscheint nur, wenn es eine offene gibt. */
export function Einplanen({ s, entwurf, text }: { s: Steuerung; entwurf: Entwurf; text: string }) {
  const [erste] = planbar(s);
  if (!erste) return null;
  return (
    <section>
      <h3>Operation</h3>
      <Knopf tu={() => planeEinsatz(s, erste[0], offenePhase(erste[1]), entwurf)}>In eine Operation einplanen</Knopf>
      <p className="leise">{text}</p>
    </section>
  );
}

export function EinsatzTafel({ s, t }: { s: Steuerung; t: Einsatztafel }) {
  const { a } = s;
  const e = t.entwurf;
  const o = a.operationen[t.operation];
  const alt = o?.phasen.flatMap((p) => p.einsaetze).find((x) => x.id === t.einsatz);
  const zurueck = () => s.oeffne({ art: "operation", id: t.operation, phase: t.phase });
  const kopf = <Kopf titel={t.einsatz ? "Einsatz ändern" : "Einsatz planen"} zu={() => s.oeffne(null)} zurueck={zurueck} />;
  if (!o || !offen(o) || !o.phasen[t.phase] || (t.einsatz && (!alt || !aenderbar(alt))))
    return (
      <>
        {kopf}
        <p>{alt && !aenderbar(alt) ? "Dieser Einsatz lässt sich nicht mehr ändern." : "Diesen Einsatz gibt es nicht mehr."}</p>
      </>
    );
  const ich = staatNr(s.k, a.ich.staat);
  const setze = (x: Partial<Entwurf>, wo: Partial<Einsatztafel> = {}) => s.oeffne({ ...t, ...wo, entwurf: { ...e, ...x } });
  /** Nach einer Änderung an Auftrag oder Ort: Wer dafür nicht taugt, fällt heraus */
  const passe = (x: Partial<Entwurf>, wo: Partial<Einsatztafel> = {}) => {
    const neu = { ...t, ...wo };
    const op = a.operationen[neu.operation] ?? o;
    s.oeffne({ ...neu, entwurf: ergaenzt(s, op, neu.phase, t.einsatz, { ...e, ...x }) });
  };
  const operationen = planbar(s);
  const moeglich = arten(s);
  const fehlt =
    e.art === E_SCHLAG
      ? e.ziel < 0
        ? "Ziel wählen"
        : e.n.some((x) => x)
          ? ""
          : "Menge wählen"
      : e.zone < 0
        ? "Zone wählen"
        : e.wer.length
          ? ""
          : e.art === E_LUFT
            ? "Geschwader wählen"
            : "Flotte wählen";
  const warnungen = einsatzWarnungen(s, o, t.phase, e, t.einsatz, ich);
  const ungewiss = t.phase > 0 && [P_ZIELE, P_BEFEHL].includes(o.phasen[t.phase]?.beginn[0] ?? 0);
  return (
    <>
      {kopf}
      <section>
        {operationen.length > 1 && !t.einsatz && (
          <Auswahlfeld
            name="Operation"
            wert={t.operation}
            werte={operationen.map(([n, x]) => [n, x.name] as const)}
            setze={(n) => {
              const x = operationen.find((y) => y[0] === n)?.[1];
              if (x) passe({ folgt: 0 }, { operation: n, phase: offenePhase(x) });
            }}
          />
        )}
        {o.phasen.length > 1 && (
          <Auswahlfeld
            name="Phase"
            wert={t.phase}
            werte={o.phasen.flatMap((p, nr) => (p.fertig < 0 || nr === t.phase ? [[nr, `Phase ${nr + 1}`] as const] : []))}
            setze={(phase) => setze({}, { phase })}
          />
        )}
        {!t.einsatz && moeglich.length > 1 && (
          <Wahl
            name="Art des Einsatzes"
            wert={e.art}
            werte={moeglich}
            setze={(art) => s.oeffne({ ...t, entwurf: ergaenzt(s, o, t.phase, 0, neuerEntwurf(s, o, t.phase, art)) })}
          />
        )}
      </section>
      {e.art === E_LUFT ? (
        <Luftteil s={s} o={o} t={t} setze={setze} passe={passe} />
      ) : e.art === E_SCHLAG ? (
        <Schlagteil s={s} t={t} setze={setze} passe={passe} />
      ) : (
        <Seeteil s={s} o={o} t={t} setze={setze} passe={passe} />
      )}
      <section>
        <h3>Zeitpunkt</h3>
        <Zaehler
          name={e.art === E_SCHLAG ? "Einschlag nach Beginn der Phase" : "Nach Beginn der Phase"}
          wert={e.nach}
          min={0}
          max={720}
          schritt={6}
          einheit="Std."
          tippbar
          setze={(nach) => setze({ nach })}
        />
        <p className="leise">
          {e.art === E_SCHLAG
            ? ungewiss
              ? "Wann die Phase beginnt, steht noch nicht fest. Die Waffen starten erst mit ihr."
              : "Den Start rechnet der Stab zurück, damit die Waffen zur geplanten Stunde treffen."
            : "Danach gehen sie an den zurück, der sie vorher führte."}{" "}
          Soll das Heer erst später angreifen, verschiebe die Armeen auf der Zeitleiste.
        </p>
      </section>
      <section>
        {warnungen.map((x) => (
          <p key={x} className="hinweiszeile">
            {x}
          </p>
        ))}
        <div className="reihe">
          <Knopf
            art="haupt"
            aus={!!fehlt}
            tu={async () => {
              const { wer, n, ...rest } = e;
              const befehl = { typ: "operation.einsatz", operation: t.operation, phase: t.phase, einsatz: t.einsatz, ...rest } as const;
              if ((await welt.tu({ ...befehl, wer: wer.slice(0, 200), n: [...n] }, t.einsatz ? "Einsatz geändert." : "Eingeplant.")).ok)
                zurueck();
            }}
          >
            {fehlt || (t.einsatz ? "Änderung übernehmen" : "Einplanen")}
          </Knopf>
          {alt && (
            <Bestaetigen
              knopf={alt.stand === LAEUFT ? "Einsatz beenden" : "Einsatz streichen"}
              frage={alt.stand === LAEUFT ? "Sie brechen ab und gehen an den zurück, der sie vorher führte." : "Er fällt aus dem Plan."}
              tu={async () => {
                if ((await welt.tu({ typ: "operation.einsatzweg", operation: t.operation, einsatz: t.einsatz })).ok) zurueck();
              }}
            />
          )}
        </div>
      </section>
    </>
  );
}
interface Teil {
  s: Steuerung;
  t: Einsatztafel;
  setze: (x: Partial<Entwurf>) => void;
  passe: (x: Partial<Entwurf>) => void;
}
const FEST = 0;
function Luftteil({ s, o, t, setze, passe }: Teil & { o: Operationssicht }) {
  const { k, a } = s;
  const e = t.entwurf;
  const [alle, zeigeAlle] = useState(false);
  const folgen = o.phasen.flatMap((p) => p.armeen).flatMap((n) => (a.armeen[n] ? [[n, `mit ${a.armeen[n].name}`] as const] : []));
  const da = geschwaderFuer(s, e.auftrag, e.zone, besetztIn(o, t.phase, E_LUFT, t.einsatz));
  const gewaehlt = new Set(e.wer);
  const l = alle ? da : da.filter(([n], i) => i < 6 || gewaehlt.has(n));
  const zone = k.zonen[e.zone]?.name;
  return (
    <>
      <section>
        <Auswahlfeld
          name="Auftrag"
          wert={e.auftrag}
          werte={AUFTRAEGE.filter((x) => x[0] !== BEREIT).map((x) => [x[0], x[1]] as const)}
          setze={(auftrag) => passe({ auftrag, ziel: -1 })}
        />
        <p className="leise">{AUFTRAEGE.find((x) => x[0] === e.auftrag)?.[2]}</p>
        {e.auftrag === UNTERSTUETZUNG && folgen.length > 0 && (
          <Auswahlfeld
            name="Zieht mit"
            wert={e.folgt}
            werte={[...folgen, [FEST, "niemandem, feste Luftzone"]]}
            setze={(folgt) => passe({ folgt })}
          />
        )}
        {e.folgt ? (
          <p className="leise">
            Sie {zone ? `beginnen über ${zone} und ` : ""}wechseln mit {a.armeen[e.folgt]?.name ?? "der Armee"} die Luftzone.
          </p>
        ) : (
          <>
            <Auswahlfeld
              name="Luftzone"
              wert={e.zone}
              werte={luftzonenFuer(s, o, e.zone).map((z) => [z, k.zonen[z]?.name ?? ""] as const)}
              setze={(x) => passe({ zone: x })}
            />
            <Knopf tu={() => s.frage({ art: "einsatz", tafel: t })}>Luftzone auf der Karte wählen</Knopf>
          </>
        )}
      </section>
      <section>
        <h3>Geschwader</h3>
        {da.length ? (
          <>
            <Geschwaderwahl s={s} l={l} gewaehlt={gewaehlt} setze={(x) => setze({ wer: [...x] })} />
            {l.length < da.length && <Knopf tu={() => zeigeAlle(true)}>Alle {da.length} zeigen</Knopf>}
          </>
        ) : (
          <p className="hinweiszeile">Kein Geschwader reicht {zone ? `bis ${zone}` : "dorthin"}. Verlege eines näher heran.</p>
        )}
      </section>
    </>
  );
}
function Schlagteil({ s, t, setze, passe }: Teil) {
  const { k, a } = s;
  const e = t.entwurf;
  const frei = freieWaffen(a, staatNr(k, a.ich.staat), t.einsatz);
  const da = e.ziel >= 0 ? zielartenVon(s, e.ziel, true) : [];
  const vorschlaege = e.ziel < 0 ? schlagziele(s).slice(0, 5) : [];
  const { stunden, km } = e.ziel >= 0 ? schlagzeit(s, e.ziel, e.n) : { stunden: 0, km: 0 };
  const c = spiel.fern;
  return (
    <>
      <section>
        <h3>Ziel</h3>
        {e.ziel >= 0 && (
          <p className="lagesatz">
            {wo(k, e.ziel)}
            {Number.isFinite(km) && `, ${zahl(km)} km vom nächsten Startplatz`}
          </p>
        )}
        {vorschlaege.length > 0 && (
          <ul className="treffer">
            {vorschlaege.map((x) => (
              <li key={x.zelle}>
                <button
                  type="button"
                  onClick={() => {
                    s.zeige(x.zelle);
                    passe({ ziel: x.zelle, auftrag: x.art });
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
        <Knopf tu={() => s.frage({ art: "einsatz", tafel: t })}>{e.ziel >= 0 ? "Anderes Ziel wählen" : "Ziel auf der Karte wählen"}</Knopf>
        {e.ziel >= 0 &&
          (da.length ? (
            <>
              <Auswahlfeld
                name="Getroffen wird"
                wert={e.auftrag}
                werte={da.map((x) => [x, ZIELARTEN[x] as string])}
                setze={(auftrag) => setze({ auftrag })}
              />
              <p className="leise">{ZIELTEXT[e.auftrag]}</p>
            </>
          ) : (
            <p className="hinweiszeile">Hier ist kein lohnendes Ziel bekannt.</p>
          ))}
      </section>
      {e.ziel >= 0 && da.length > 0 && (
        <section>
          <h3>Drohnen und Raketen</h3>
          <Waffenwahl
            s={s}
            art={e.auftrag}
            menge={e.n}
            grenzen={WAFFEN.map((_, i) => (km > (c.reichweite[i] as number) ? 0 : (c.hoechstensJeSchlag[i] as number)))}
            setze={(n) => setze({ n })}
            fehlt={(i) => `zu weit, Reichweite ${zahl(c.reichweite[i] as number)} km`}
          />
          <p className="leise">
            Frei im Lager: {WAFFEN.map((_, i) => `${zahl(frei[i] as number)} ${waffe(i)}`).join(", ")}. Was eingeplant ist, verschießt der
            Stab nicht.
            {e.n.some((x) => x) && ` Vorbereitung und Flug dauern ${stunden} Stunden.`}
          </p>
        </section>
      )}
    </>
  );
}
function Seeteil({ s, o, t, setze, passe }: Teil & { o: Operationssicht }) {
  const { k, a } = s;
  const e = t.entwurf;
  const da = flottenFuer(s, e.auftrag, e.zone);
  const km = new Map(da.map((x) => [x.id, x.km]));
  const taucher = eigeneFlotten(a).every(([, f]) => nurTaucher(f));
  const weg = e.wer.length ? anfahrt(s, { ...e, wer: [...e.wer] }) : 0;
  const landung = o.phasen.some((p) => p.armeen.some((n) => a.armeen[n] && landet(a.armeen[n]) && k.seezone[a.armeen[n].ziel] === e.zone));
  return (
    <>
      <section>
        <Auswahlfeld
          name="Auftrag"
          wert={e.auftrag}
          werte={SEEAUFTRAEGE.filter((x) => (x[0] as number) !== IM_HAFEN && (x[0] !== UJAGD || !taucher)).map(
            (x) => [x[0], x[1]] as const,
          )}
          setze={(auftrag) => passe({ auftrag })}
        />
        <p className="leise">{SEEAUFTRAEGE.find((x) => x[0] === e.auftrag)?.[2]}</p>
        <Auswahlfeld
          name="Seezone"
          wert={e.zone}
          werte={seezonenFuer(s, o, e.zone).map((z) => [z, seename(k, z)] as const)}
          setze={(zone) => passe({ zone })}
        />
        <Knopf tu={() => s.frage({ art: "einsatz", tafel: t })}>Seezone auf der Karte wählen</Knopf>
        {landung && <p className="leise">Hier landet eine Armee dieser Operation.</p>}
      </section>
      <section>
        <h3>Flotten</h3>
        {da.length ? (
          <>
            <Flottenwahl
              a={a}
              l={da.map((x) => [x.id, x.f] as const)}
              gewaehlt={new Set(e.wer)}
              setze={(x) => setze({ wer: [...x] })}
              text={(f) => {
                const weit = km.get(da.find((x) => x.f === f)?.id ?? 0) ?? 0;
                return `${flottenlage(k, f)}. ${weit ? `${fahrzeit(weit)} entfernt` : "Schon hier"}`;
              }}
            />
            {weg > 0 && <p className="leise">Die Anfahrt dauert bis zu {weg} Stunden. Sie laufen mit dem Beginn des Einsatzes aus.</p>}
          </>
        ) : (
          <p className="hinweiszeile">Keine einsatzbereite Flotte kommt hierher. Vielleicht ist eine Engstelle gesperrt.</p>
        )}
      </section>
    </>
  );
}
