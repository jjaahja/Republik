/** Operation in Phasen: anlegen, auf der Zeitleiste planen, führen und auswerten. */
import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import {
  AUSGEFALLEN,
  E_LUFT,
  E_SCHLAG,
  E_SEE,
  type Einsatz,
  LAEUFT,
  offen,
  P_BEFEHL,
  P_START,
  P_STUNDEN,
  P_ZIELE,
  S_ANHALTEN,
  S_TROTZDEM,
  S_WARTEN,
  VORBEI,
  WARTET,
  wartet,
} from "../shared/operationen.ts";
import type { Ansicht, Operationssicht } from "../sim/index.ts";
import { auftrag, laeuft } from "./Angriff.tsx";
import { hatPlan } from "./plan.ts";
import { aussichtVon } from "./aussicht.ts";
import { arten, planeEinsatz } from "./Einsatz.tsx";
import {
  aenderbar,
  anfahrt,
  auftragText,
  einsatzName,
  einsatzText,
  einsatzWarnungen,
  ergebnis,
  landungsWarnungen,
  leererEinsatz,
  schlagzeit,
  strandzeit,
  warnungen,
} from "./einsatzlage.ts";
import { datumKurz, uhrzeit, zahl } from "./format.ts";
import { etappenVon, farbeVonArmee } from "./frontlage.ts";
import { armeeWerte, mitkaempfer, nameVon, staatNr, wo, zieleVon } from "./lage.ts";
import { FREUND, ICH, PARTNERFARBE } from "./globus/netz.ts";
import { spieldatum } from "./spieldatum.ts";
import { PlanspielTeil } from "./Planspiel.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Bestaetigen, Knopf, Kopf, Umbenennen, Wahl, Wert, Zaehler, Zeichen, Zeile } from "./teile.tsx";
import { welt } from "./welt.ts";
import { type Einsatzzeile, striche, type Verschiebung, type Zeile as Zeitzeile, zeitleiste } from "./zeitleiste.ts";

const LANDUNG = 4;
/** Operation, in der eine Armee gerade steht, und ihre Phase ab 0 */
export function einsatzVon(a: Pick<Ansicht, "operationen">, armee: number): { id: number; o: Operationssicht; phase: number } | null {
  for (const [id, o] of Object.entries(a.operationen)) {
    const phase = offen(o) ? o.phasen.findIndex((p) => p.armeen.includes(armee)) : -1;
    if (phase >= 0) return { id: Number(id), o, phase };
  }
  return null;
}
const tage = (h: number) => (h < 1.5 ? "1 Stunde" : h < 36 ? `${Math.round(h)} Stunden` : `${Math.round(h / 24)} Tage`);
const armeen = (n: number) => (n === 1 ? "1 Armee" : `${n} Armeen`);
/** Unsere Rolle: Wir führen sie, sind eingeladen oder machen mit */
export function rolle(s: Steuerung, o: Operationssicht): "fuehrt" | "eingeladen" | "dabei" {
  const ich = staatNr(s.k, s.a.ich.staat);
  return o.staat === ich ? "fuehrt" : o.gaeste.some((g) => g[0] === ich && g[1]) ? "dabei" : "eingeladen";
}
const einsatzbild = (art: number) => (art === E_LUFT ? "luft" : art === E_SCHLAG ? "rakete" : "see");
/** Öffnet einen eigenen Einsatz zum Ändern. Was sich nicht mehr ändern lässt, zeigt die Karte. */
function oeffneEinsatz(s: Steuerung, operation: number, phase: number, e: Einsatz) {
  if (e.staat === staatNr(s.k, s.a.ich.staat) && aenderbar(e)) {
    const { art, nach, wer, auftrag, zone, ziel, folgt, n } = e;
    s.oeffne({
      art: "einsatz",
      operation,
      phase,
      einsatz: e.id,
      entwurf: leererEinsatz({ art, nach, wer, auftrag, zone, ziel, folgt, n }),
    });
  }
  if (e.ziel >= 0) s.zeige(e.ziel);
  else if (e.art === E_LUFT) {
    const m = s.k.zonen[e.zone]?.mitte;
    if (m !== undefined) s.zeige(m, 0.3);
  } else s.zeigeSee(e.zone);
}
/** Eigene Armee oder die eines Verbündeten */
const einheit = (a: Ansicht, n: number) => a.armeen[n] ?? a.partner[n];
export function stand(o: Operationssicht, jetzt: number): string {
  if (!offen(o)) return "Beendet";
  if (o.halt >= 0) return "Angehalten";
  if (o.seit < 0) return "In Planung";
  if (o.seit > jetzt) return `Noch ${tage(o.seit - jetzt)} bis zum Beginn`;
  const nr = o.phasen.findLastIndex((p) => p.ab >= 0) + 1;
  return `Läuft, Phase ${Math.max(1, nr)} von ${o.phasen.length}`;
}

// ---------- Liste und Anlegen, in der Tafel „Heer“ ----------

export function Operationsliste({ s }: { s: Steuerung }) {
  const { a } = s;
  const l = Object.entries(a.operationen).sort((x, y) => Number(offen(y[1])) - Number(offen(x[1])) || Number(y[0]) - Number(x[0]));
  const frei =
    Object.keys(a.armeen).length > 0 && l.filter(([, o]) => offen(o) && rolle(s, o) === "fuehrt").length < spiel.grenzen.operationenJeStaat;
  if (!l.length && !frei) return null;
  return (
    <section>
      <h3>Operationen</h3>
      {l.length > 0 ? (
        <ul className="operationen">
          {l.map(([n, o]) => (
            <Zeile
              key={n}
              tu={() => {
                s.oeffne({ art: "operation", id: Number(n) });
                const m = o.phasen.flatMap((p) => p.armeen).map((x) => a.partner[x]?.anker ?? armeeWerte(a, x).mitte);
                const da = m.find((x) => x >= 0);
                if (da !== undefined) s.zeige(da);
              }}
              titel={o.name}
              neben={<b className="punktstand offen">{rolle(s, o) === "eingeladen" ? "Einladung" : stand(o, a.zeit.stunde)}</b>}
              text={`${o.phasen.length === 1 ? "1 Phase" : `${o.phasen.length} Phasen`}, ${armeen(o.phasen.reduce((x, p) => x + p.armeen.length, 0))}${rolle(s, o) === "fuehrt" ? "" : `, geführt von ${nameVon(s.k, o.staat)}`}`}
            />
          ))}
        </ul>
      ) : (
        <p className="leise">Führe mehrere Armeen in Phasen: zum Beispiel erst im Norden fesseln, dann im Süden durchbrechen.</p>
      )}
      {frei && <Anlegen s={s} />}
    </section>
  );
}
function Anlegen({ s }: { s: Steuerung }) {
  const { a } = s;
  const [name, setzeName] = useState<string | null>(null);
  const [wahl, setzeWahl] = useState<ReadonlyMap<number, number>>(new Map());
  // Nach dem Anlegen gleich öffnen, sobald sie in der Ansicht steht
  const neueste = Math.max(0, ...Object.keys(a.operationen).map(Number));
  const vorher = useRef(-1);
  useEffect(() => {
    if (vorher.current < 0 || neueste <= vorher.current) return;
    vorher.current = -1;
    s.oeffne({ art: "operation", id: neueste });
  });
  if (name === null)
    return (
      <Knopf
        tu={() => {
          // Wer schon einen Plan hat und noch frei ist, steht in der ersten Phase
          setzeWahl(
            new Map(Object.entries(a.armeen).flatMap(([n, x]) => (hatPlan(x) && !einsatzVon(a, Number(n)) ? [[Number(n), 0]] : []))),
          );
          setzeName(`Operation ${Object.keys(a.operationen).length + 1}`);
        }}
      >
        Operation planen
      </Knopf>
    );
  const phasen = Array.from({ length: spiel.grenzen.phasenJeOperation }, (_, nr) =>
    [...wahl].filter(([n, p]) => p === nr && a.armeen[n]).map(([n]) => n),
  ).filter((l) => l.length);
  return (
    <form
      className="auswahl"
      onSubmit={async (e) => {
        e.preventDefault();
        vorher.current = neueste;
        if (!(await welt.tu({ typ: "operation.neu", name, phasen })).ok) vorher.current = -1;
      }}
    >
      <label className="feld">
        <span>Name der Operation</span>
        <input value={name} maxLength={24} onChange={(e) => setzeName(e.target.value)} />
      </label>
      <Zuteilung
        s={s}
        phasen={spiel.grenzen.phasenJeOperation}
        phaseVon={(n) => wahl.get(n) ?? -1}
        setze={(ids, nr) => {
          const m = new Map(wahl);
          for (const n of ids)
            if (nr < 0) m.delete(n);
            else m.set(n, nr);
          setzeWahl(m);
        }}
      />
      <div className="reihe">
        <button type="submit" className="knopf haupt" disabled={!phasen.length || name.trim().length < 2}>
          Anlegen
        </button>
        <Knopf art="leise" tu={() => setzeName(null)}>
          Verwerfen
        </Knopf>
      </div>
    </form>
  );
}
/** Welche Armee in welche Phase kommt, auf Wunsch gleich für eine ganze Armeegruppe */
function Zuteilung(p: { s: Steuerung; phasen: number; phaseVon: (n: number) => number; setze: (ids: number[], phase: number) => unknown }) {
  const { a } = p.s;
  const werte = [[-1, "nicht dabei"] as const, ...Array.from({ length: p.phasen }, (_, nr) => [nr, `Phase ${nr + 1}`] as const)];
  const alle = Object.entries(a.armeen).map(([n, x]) => [Number(n), x] as const);
  return (
    <div className="zuteilung">
      {[...a.gruppen.map((g) => [g.id, g.name] as const), [0, ""] as const].map(([g, name]) => {
        const l = alle.filter(([, x]) => x.gruppe === g);
        const ids = l.map(([n]) => n);
        if (!l.length) return null;
        const einig = ids.every((n) => p.phaseVon(n) === p.phaseVon(ids[0] as number)) ? p.phaseVon(ids[0] as number) : -2;
        return (
          <div key={g} className={g ? "gruppe" : undefined}>
            {g > 0 && (
              <Auswahlfeld
                name={`${name}, alle`}
                wert={einig}
                werte={einig === -2 ? [[-2, "verschieden"], ...werte] : werte}
                setze={(x) => x > -2 && p.setze(ids, x)}
              />
            )}
            {l.map(([n, x]) => (
              <Auswahlfeld key={n} name={x.name} wert={p.phaseVon(n)} werte={werte} setze={(x2) => p.setze([n], x2)} />
            ))}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Die Tafel ----------

export function OperationsTafel({ s, id, phase }: { s: Steuerung; id: number; phase?: number | undefined }) {
  const { a } = s;
  const o = a.operationen[id];
  const [zuteilen, setzeZuteilen] = useState(false);
  const kopf = (titel: string) => <Kopf titel={titel} zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />;
  if (!o)
    return (
      <>
        {kopf("Operation")}
        <p>Diese Operation gibt es nicht mehr.</p>
      </>
    );
  if (!offen(o)) return <Bilanz s={s} id={id} o={o} kopf={kopf(o.name)} />;
  const begonnen = o.seit >= 0 && o.seit <= a.zeit.stunde;
  const wer = rolle(s, o);
  const fuehrt = wer === "fuehrt";
  const phasen = spiel.grenzen.phasenJeOperation;
  const achtung = begonnen ? [] : warnungen(s, o, staatNr(s.k, a.ich.staat));
  const ohne = o.phasen.flatMap((p) => p.armeen).filter((n) => a.armeen[n] && !hatPlan(a.armeen[n]) && (a.armeen[n]?.fertig ?? -1) < 0);
  return (
    <>
      {kopf(o.name)}
      <section className="befehle">
        <p className="lagesatz">{stand(o, a.zeit.stunde)}</p>
        {ohne.length > 0 && !begonnen && (
          <p className="hinweiszeile">
            {ohne.length === 1 ? `${a.armeen[ohne[0] as number]?.name} hat` : `${armeen(ohne.length)} haben`} noch keinen Angriffsplan.
            Öffne die Phase und gib ihr ein Ziel.
          </p>
        )}
        {achtung.length > 0 && (
          <ul className="hinweiszeile achtung">
            {achtung.slice(0, 3).map((x) => (
              <li key={x}>{x}</li>
            ))}
            {achtung.length > 3 && <li>{achtung.length - 3} weitere Hinweise stehen bei den Phasen.</li>}
          </ul>
        )}
        {fuehrt ? <Steuern id={id} o={o} begonnen={begonnen} /> : <Einladung s={s} id={id} o={o} dabei={wer === "dabei"} />}
      </section>
      <Leiste s={s} id={id} o={o} />
      <PlanspielTeil key={id} s={s} id={id} o={o} />
      {o.phasen.map((_, nr) => (
        <Phasenteil
          // biome-ignore lint/suspicious/noArrayIndexKey: Eine Phase ist ihre Nummer
          key={nr}
          s={s}
          id={id}
          o={o}
          nr={nr}
          auf={phase === nr}
          fuehrt={fuehrt}
        />
      ))}
      <section>
        <h3>{fuehrt ? "Wer mitmacht" : "Unsere Armeen"}</h3>
        {wer === "eingeladen" ? (
          <p className="leise">Sagst du zu, ordnest du hier eigene Armeen den Phasen zu.</p>
        ) : zuteilen ? (
          <>
            <Zuteilung
              s={s}
              phasen={fuehrt ? Math.min(phasen, o.phasen.length + 1) : o.phasen.length}
              phaseVon={(n) => o.phasen.findIndex((p) => p.armeen.includes(n))}
              setze={(ids, nr) => welt.tu({ typ: "operation.zuteilen", operation: id, armeen: ids, phase: nr })}
            />
            <Knopf tu={() => setzeZuteilen(false)}>Fertig</Knopf>
          </>
        ) : (
          <Knopf tu={() => setzeZuteilen(true)}>{fuehrt ? "Armeen und Phasen ändern" : "Eigene Armeen zuordnen"}</Knopf>
        )}
      </section>
      {fuehrt && <Verbuendete s={s} id={id} o={o} />}
      <section>
        <h3>Wenn eine Phase stecken bleibt</h3>
        {fuehrt && (
          <Wahl
            name="Wenn eine Phase stecken bleibt"
            wert={o.steckt}
            werte={[
              [S_WARTEN, "Warten"],
              [S_TROTZDEM, "Weiter"],
              [S_ANHALTEN, "Anhalten"],
            ]}
            setze={(steckt) => welt.tu({ typ: "operation.setzen", operation: id, steckt })}
          />
        )}
        <p className="leise">
          {
            [
              "Die späteren Phasen warten, bis es wieder vorangeht.",
              "Die nächste Phase beginnt trotzdem.",
              `Alle Armeen halten an, bis ${fuehrt ? "du die Operation fortsetzt" : `${nameVon(s.k, o.staat)} die Operation fortsetzt`}.`,
            ][o.steckt]
          }{" "}
          Das gilt nach {spiel.operation.stecktStunden} Stunden ohne Geländegewinn.
        </p>
      </section>
      {fuehrt && (
        <section>
          <h3>Verwaltung</h3>
          <div className="reihe">
            <Umbenennen was="Operation" name={o.name} tu={(name) => welt.tu({ typ: "operation.setzen", operation: id, name })} />
            <Bestaetigen
              knopf={begonnen ? "Operation abbrechen" : "Operation auflösen"}
              frage={begonnen ? "Alle Armeen halten an, danach kommt die Auswertung." : "Die Armeen behalten ihre Angriffspläne."}
              tu={async () => {
                if ((await welt.tu({ typ: "operation.ende", operation: id })).ok && !begonnen) s.oeffne({ art: "heer" });
              }}
            />
          </div>
        </section>
      )}
    </>
  );
}
/** Was ein Verbündeter tun kann, der die Operation nicht führt */
function Einladung({ s, id, o, dabei }: { s: Steuerung; id: number; o: Operationssicht; dabei: boolean }) {
  const chef = nameVon(s.k, o.staat);
  const raus = async () => {
    if ((await welt.tu({ typ: "operation.antwort", operation: id, dabei: false })).ok) s.oeffne({ art: "heer" });
  };
  return (
    <>
      <p>
        {dabei
          ? `${chef} führt und gibt den Start. Deine Armeen greifen mit ihrer Phase an.`
          : `${chef} lädt euch ein. Den Start gibt ${chef}, deine Armeen führst nur du.`}
      </p>
      <div className="reihe">
        {dabei ? (
          <Bestaetigen knopf="Aussteigen" frage="Deine Armeen behalten ihre Pläne. Laufende Angriffe gehen weiter." tu={raus} />
        ) : (
          <>
            <Knopf art="haupt" tu={() => welt.tu({ typ: "operation.antwort", operation: id, dabei: true })}>
              Mitmachen
            </Knopf>
            <Knopf tu={raus}>Absagen</Knopf>
          </>
        )}
      </div>
    </>
  );
}
/** Einladen darf, wer die Operation führt. Erscheint nur, wenn es passende Verbündete gibt. */
function Verbuendete({ s, id, o }: { s: Steuerung; id: number; o: Operationssicht }) {
  const { a, k } = s;
  const frei = mitkaempfer(k, a).filter((x) => !o.gaeste.some((g) => g[0] === x));
  if (!frei.length && !o.gaeste.length) return null;
  const mensch = (x: number) => a.spieler.some((y) => staatNr(k, y.staat) === x);
  const lade = (staat: number, rein: boolean) => welt.tu({ typ: "operation.einladen", operation: id, staat, rein });
  return (
    <section>
      <h3>Verbündete</h3>
      <p className="leise">Eingeladene sehen diese Operation, sonst nichts von deinen Plänen. Ihre Armeen führen sie selbst.</p>
      <ul className="liste">
        {o.gaeste.map(([x, dabei]) => (
          <li key={x}>
            <div>
              <strong>{nameVon(k, x)}</strong>
              <span>{dabei ? "Macht mit" : mensch(x) ? "Eingeladen" : "Eingeladen, antwortet innerhalb eines Tages"}</span>
            </div>
            <Knopf tu={() => lade(x, false)}>Ausladen</Knopf>
          </li>
        ))}
        {frei.map((x) => (
          <li key={x}>
            <div>
              <strong>{nameVon(k, x)}</strong>
              <span>Kämpft gegen denselben Gegner</span>
            </div>
            <Knopf tu={() => lade(x, true)}>Einladen</Knopf>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Steuern({ id, o, begonnen }: { id: number; o: Operationssicht; begonnen: boolean }) {
  const [spaeter, setze] = useState(0);
  if (o.seit >= 0 && o.halt < 0)
    return (
      <Knopf voll tu={() => welt.tu({ typ: "operation.halt", operation: id })}>
        {begonnen ? "Ganze Operation anhalten" : "Start absagen"}
      </Knopf>
    );
  return (
    <div className="start">
      {o.halt < 0 && (
        <Auswahlfeld
          name="Beginn"
          wert={spaeter}
          werte={[
            [0, "sofort"],
            [12, "in 12 Stunden"],
            [24, "in 24 Stunden"],
            [48, "in 2 Tagen"],
            [96, "in 4 Tagen"],
            [168, "in 7 Tagen"],
          ]}
          setze={setze}
        />
      )}
      <Knopf art="haupt" voll tu={() => welt.tu({ typ: "operation.start", operation: id, in: o.halt < 0 ? spaeter : 0 })}>
        {o.halt < 0 ? "Operation starten" : "Operation fortsetzen"}
      </Knopf>
    </div>
  );
}

/** Wann eine Phase beginnt */
export function Beginn({ id, o, nr }: { id: number; o: Operationssicht; nr: number }) {
  const [art, wert] = o.phasen[nr]?.beginn ?? [P_START, 0];
  const setze = (beginn: [number, number]) => welt.tu({ typ: "operation.beginn", operation: id, phase: nr, beginn });
  return (
    <>
      <Auswahlfeld
        name="Beginnt"
        wert={art}
        werte={[
          [P_START, "nach dem Start"],
          [P_STUNDEN, `nach Phase ${nr}`],
          [P_ZIELE, "wenn Ziele genommen sind"],
          [P_BEFEHL, "auf meinen Befehl"],
        ]}
        setze={(n) => setze([n, n === P_ZIELE ? spiel.operation.zieleVorgabe : n === P_BEFEHL ? 0 : 24])}
      />
      {art === P_ZIELE ? (
        <Zaehler name={`Ziele von Phase ${nr}`} wert={wert} min={10} max={100} schritt={10} einheit="%" setze={(n) => setze([art, n])} />
      ) : (
        art !== P_BEFEHL && (
          <Zaehler name="Abstand" wert={wert} min={0} max={720} schritt={6} einheit="Std." setze={(n) => setze([art, n])} />
        )
      )}
    </>
  );
}
/** Eine laufende Operation: nur diese Phase beginnen, weiterführen oder anhalten */
export function Phasenbefehl({ s, id, o, nr }: { s: Steuerung; id: number; o: Operationssicht; nr: number }) {
  const { a } = s;
  const x = o.phasen[nr];
  if (!x || rolle(s, o) !== "fuehrt" || o.halt >= 0 || o.seit < 0 || o.seit > a.zeit.stunde) return null;
  const da = x.armeen.flatMap((n) => einheit(a, n) ?? []);
  const tu = (los: boolean) => welt.tu({ typ: "operation.phase", operation: id, phase: nr, los });
  return (
    <>
      {da.some((y) => hatPlan(y) && !laeuft(y)) && (
        <Knopf art="haupt" tu={() => tu(true)}>
          {x.ab < 0 ? "Jetzt beginnen" : "Weiter angreifen"}
        </Knopf>
      )}
      {da.some(laeuft) && <Knopf tu={() => tu(false)}>Phase anhalten</Knopf>}
    </>
  );
}

function Phasenteil(p: { s: Steuerung; id: number; o: Operationssicht; nr: number; auf: boolean; fuehrt: boolean }) {
  const { s, id, o, nr, auf, fuehrt } = p;
  const { a } = s;
  const x = o.phasen[nr] as Operationssicht["phasen"][number];
  const da = x.armeen.flatMap((n) => einheit(a, n) ?? []);
  const eigene = x.armeen.filter((n) => a.armeen[n]);
  // Zurück vom Einsatz oder aus dem Heer: gleich bei der gewählten Phase, ohne weiche Bewegung
  const ref = useRef<HTMLElement>(null);
  const zuerst = useRef(auf);
  useEffect(() => {
    if (zuerst.current) ref.current?.scrollIntoView({ block: "start" });
  }, []);
  const los = da.some(laeuft);
  const lage =
    x.ab < 0
      ? wartet(nr, x.beginn)
      : x.stand === 100
        ? "Alle Ziele genommen"
        : x.steckt >= 0
          ? "Kommt nicht voran"
          : `${los ? "Greift an" : "Steht"}${x.stand >= 0 ? `, ${x.stand} % der Ziele` : ""}`;
  return (
    <section className="phase" ref={ref}>
      <button
        type="button"
        className="phasenkopf"
        aria-expanded={auf}
        onClick={() => {
          s.oeffne({ art: "operation", id, ...(auf ? {} : { phase: nr }) });
          const erste = x.armeen[0] ?? 0;
          const m = auf ? -1 : (a.partner[erste]?.anker ?? armeeWerte(a, erste).mitte);
          if (m >= 0) s.zeige(m);
        }}
      >
        <strong>Phase {nr + 1}</strong>
        <span className={x.steckt >= 0 ? "punktstand schlecht" : undefined}>{lage}</span>
      </button>
      {auf && (
        <>
          {fuehrt && nr > 0 && x.ab < 0 && <Beginn id={id} o={o} nr={nr} />}
          <ul className="armeen">
            {x.armeen.map((n) => {
              const y = a.armeen[n];
              const z = a.partner[n];
              if (z)
                return (
                  <li key={n}>
                    <button type="button" onClick={() => s.zeige(z.anker)}>
                      <strong>{z.name}</strong>
                      <span>{nameVon(s.k, z.staat)}</span>
                      <em>
                        {z.los
                          ? "Greift an"
                          : z.fertig >= 0 && z.ziel < 0
                            ? "Hat alle Ziele genommen"
                            : z.ziel < 0
                              ? "Noch ohne Ziel"
                              : "Plant"}
                        {z.ziel >= 0 && `: ${wo(s.k, z.ziel)}`}
                      </em>
                    </button>
                  </li>
                );
              return (
                y && (
                  <li key={n}>
                    <button type="button" onClick={() => s.oeffne({ art: "armee", id: n })}>
                      <strong>{y.name}</strong>
                      <span>{a.gruppen.find((g) => g.id === y.gruppe)?.name}</span>
                      <em>{y.fertig >= 0 && x.ab >= 0 && !hatPlan(y) ? "Hat alle Ziele genommen" : auftrag(s, y)}</em>
                    </button>
                  </li>
                )
              );
            })}
          </ul>
          <Einsatzliste s={s} id={id} o={o} nr={nr} />
          <div className="reihe">
            {eigene.length > 0 && <Knopf tu={() => s.oeffne({ art: "plan", armeen: eigene })}>Ziele und Art festlegen</Knopf>}
            <Phasenbefehl s={s} id={id} o={o} nr={nr} />
          </div>
        </>
      )}
    </section>
  );
}

/** Einsätze einer Phase. Ohne Einsätze steht hier nur der Knopf dafür. */
function Einsatzliste({ s, id, o, nr }: { s: Steuerung; id: number; o: Operationssicht; nr: number }) {
  const { a, k } = s;
  const p = o.phasen[nr] as Operationssicht["phasen"][number];
  const ich = staatNr(k, a.ich.staat);
  const kann =
    rolle(s, o) !== "eingeladen" &&
    p.fertig < 0 &&
    arten(s).length > 0 &&
    p.einsaetze.filter((e) => e.staat === ich).length < spiel.grenzen.einsaetzeJePhase;
  return (
    <>
      {landungsWarnungen(s, o, nr).map((x) => (
        <p key={x.armee} className="hinweiszeile">
          {x.text}
        </p>
      ))}
      {p.einsaetze.length > 0 && (
        <ul className="armeen einsaetze">
          {p.einsaetze.map((e) => {
            const achtung = e.staat === ich && e.stand === WARTET ? einsatzWarnungen(s, o, nr, e, e.id, ich) : [];
            return (
              <li key={e.id}>
                <button type="button" onClick={() => oeffneEinsatz(s, id, nr, e)}>
                  <strong>
                    <Zeichen n={einsatzbild(e.art)} g={18} />
                    {einsatzName(s, e)}
                  </strong>
                  <span>{ergebnis(e) || (e.stand === LAEUFT ? "läuft" : e.nach ? `nach ${e.nach} Std.` : "mit der Phase")}</span>
                  <em>
                    {e.staat !== ich && `${nameVon(k, e.staat)}, `}
                    {einsatzText(e)}
                  </em>
                  {achtung.map((x) => (
                    <em key={x} className="warnt">
                      {x}
                    </em>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {kann && (
        <div className="reihe">
          <Knopf tu={() => planeEinsatz(s, id, nr)}>Einsatz hinzufügen</Knopf>
        </div>
      )}
      {kann && !p.einsaetze.length && <p className="leise">Luftwaffe, Fernschläge oder Flotte, die zur richtigen Stunde helfen.</p>}
    </>
  );
}

// ---------- Zeitleiste ----------

const FANG = 6;
export function Leiste({ s, id, o, farbe }: { s: Steuerung; id: number; o: Operationssicht; farbe?: (armee: number) => string }) {
  const { a, k, seiten } = s;
  const [neu, setzeNeu] = useState<Verschiebung | null>(null);
  const alle = o.phasen.flatMap((p) => p.armeen);
  const ziele = alle.map((n) => (a.armeen[n] ? zieleVon(a.armeen[n]).join() + JSON.stringify(a.armeen[n].umgang) : "")).join("|");
  const arten = alle.map((n) => `${a.armeen[n]?.art}${a.armeen[n]?.haltung}`).join();
  // Die Schätzung ist teuer und ändert sich langsam: einmal am Tag und bei jedem neuen Plan
  // biome-ignore lint/correctness/useExhaustiveDependencies: siehe oben
  const dauer = useMemo(
    () =>
      new Map(
        alle.flatMap((n) => {
          const x = a.armeen[n];
          if (!x || x.ziel < 0 || x.art === LANDUNG) return [];
          const etappen = etappenVon({ k, a, seiten }, n);
          const linie = etappen[0]?.linie;
          const y = aussichtVon(s, [n], linie ? [x.ziel] : zieleVon(x), linie);
          // Für Linien ist nur die erste Etappe geeicht, die weiteren zählen gleich lang
          const mal = linie ? etappen.length : 1;
          return y ? [[n, [y.tage[0] * mal, y.tage[1] * mal] as const] as const] : [];
        }),
      ),
    [k, seiten, a.besitz, alle.join(), ziele, arten, Math.floor(a.zeit.stunde / 24)],
  );
  const fuehrt = rolle(s, o) === "fuehrt";
  const ich = staatNr(k, a.ich.staat);
  const partner = Object.entries(a.partner);
  // Wege und Flugzeiten einmal je Spielstunde, nicht bei jeder Fingerbewegung
  const { armeen: heere, flotten, operationen, truppen, besitz, see } = a;
  // biome-ignore lint/correctness/useExhaustiveDependencies: nur was die Wege ändert
  const wege = useMemo(() => {
    const vorlauf = new Map<number, number>();
    const strand = new Map<number, ReturnType<typeof strandzeit>>();
    for (const p of o.phasen) {
      for (const e of p.einsaetze)
        vorlauf.set(
          e.id,
          e.art === E_SCHLAG ? schlagzeit(s, e.ziel, e.n).stunden : e.art === E_LUFT || e.staat !== ich ? 0 : anfahrt(s, e),
        );
      for (const n of p.armeen) strand.set(n, strandzeit(s, n));
    }
    return { vorlauf: (e: Einsatz) => vorlauf.get(e.id) ?? 0, strand: (n: number) => strand.get(n) ?? null };
  }, [k, seiten, heere, flotten, operationen, truppen, besitz, see]);
  const z = zeitleiste(
    o,
    {
      zeit: a.zeit,
      armeen: { ...a.partner, ...a.armeen },
      // Verbündete liefern den Verlauf ihres Angriffs mit
      berichte: {
        ...a.berichte,
        ...Object.fromEntries(partner.flatMap(([n, x]) => (x.bericht ? [[`p${n}`, { ...x.bericht, armee: Number(n) }]] : []))),
      },
    },
    (n) => {
      const t = a.partner[n]?.tage;
      return t ? (t.length === 2 ? [t[0] as number, t[1] as number] : null) : (dauer.get(n) ?? null);
    },
    (n) => {
      const x = a.partner[n];
      const linie = x?.linien[x.ziel];
      if (linie)
        return (
          linie.filter((i) => [ICH, FREUND].includes(seiten[a.besitz[i] ?? (k.kontrolle[i] as number)] as number)).length / linie.length
        );
      return x ? 0 : (etappenVon({ k, a, seiten }, n)[0]?.genommen ?? 0);
    },
    neu ?? undefined,
    wege,
  );
  const x = (h: number) => `${(100 * (h - z.von)) / (z.bis - z.von)}%`;
  const jetzt = a.zeit.stunde;
  const am = (h: number) => datumKurz(spieldatum(a.zeit.start, h)).replace(/ \d{4}$/, "");
  const uhr = (h: number) => `${am(h)}, ${uhrzeit(spieldatum(a.zeit.start, h))}`;
  const spanne = (y: { von: number; frueh: number; spaet: number }) => `${am(y.von)} bis ${am(y.spaet)}`;
  return (
    <section className="zeitleiste" aria-label="Zeitleiste">
      <div className="achse" aria-hidden="true">
        {/* Zu nah am rechten Rand wäre das Datum abgeschnitten, der Strich genügt */}
        {striche(z, 4)
          .filter((h) => (h - z.von) / (z.bis - z.von) < 0.86)
          .map((h) => (
            <span key={h} style={{ left: x(h) }}>
              {am(h)}
            </span>
          ))}
      </div>
      <div className="zeitfeld">
        <div className="gitter" aria-hidden="true">
          {striche(z, 4).map((h) => (
            <i key={h} style={{ left: x(h) }} />
          ))}
          {o.seit >= 0 && <i className="heute" style={{ left: x(jetzt) }} />}
        </div>
        {o.phasen.map((p, nr) => {
          const b = z.phasen[nr];
          if (!b) return null;
          const ziehbar = fuehrt && nr > 0 && p.ab < 0 && (p.beginn[0] === P_START || p.beginn[0] === P_STUNDEN);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: Eine Phase ist ihre Nummer
            <div key={nr} className="phasenband">
              <p>
                <strong>Phase {nr + 1}</strong>
                <span>
                  {b.geschaetzt ? "etwa " : ""}
                  {spanne(b)}
                </span>
              </p>
              <Zug
                name={`Beginn von Phase ${nr + 1}`}
                wert={p.beginn[1]}
                max={720}
                breite={z.bis - z.von}
                aus={!ziehbar}
                text={(h) => wartet(nr, [p.beginn[0], h])}
                zieht={(h) => setzeNeu({ phase: nr, stunden: h })}
                fertig={async (h) => {
                  await welt.tu({ typ: "operation.beginn", operation: id, phase: nr, beginn: [p.beginn[0], h] });
                  setzeNeu(null);
                }}
              >
                <span className={`band${b.geschaetzt ? " offen" : ""}`} style={{ left: x(b.von), right: `calc(100% - ${x(b.spaet)})` }}>
                  {ziehbar && <i className="griff" />}
                </span>
              </Zug>
              {z.zeilen
                .filter((y) => y.phase === nr)
                .map((y) => {
                  const w = einheit(a, y.armee);
                  if (!w) return null;
                  const fremd = a.partner[y.armee];
                  const frei = !fremd && y.versatz !== null && y.art !== "ohne" && !y.echt && !laeuft(w);
                  return (
                    <div key={y.armee} className="zeitzeile">
                      <p>
                        <i
                          style={{ background: fremd ? PARTNERFARBE : (farbe?.(y.armee) ?? farbeVonArmee(a, y.armee)) }}
                          aria-hidden="true"
                        />
                        <button
                          type="button"
                          className="textknopf"
                          onClick={() => (fremd ? s.zeige(fremd.anker) : s.oeffne({ art: "armee", id: y.armee }))}
                        >
                          {w.name}
                          {fremd && ` (${nameVon(k, fremd.staat)})`}
                        </button>
                        <span>{worte(y, am, jetzt)}</span>
                      </p>
                      <Zug
                        name={`Beginn von ${w.name}`}
                        wert={y.versatz ?? 0}
                        max={240}
                        breite={z.bis - z.von}
                        aus={!frei}
                        text={(h) => (h ? `${h} Stunden nach dem Beginn der Phase` : "Mit dem Beginn der Phase")}
                        zieht={(h) => setzeNeu({ armee: y.armee, stunden: h })}
                        fertig={async (h) => {
                          await welt.tu({ typ: "plan.setzen", armeen: [y.armee], start: h ? [1, h, 0] : [0, 0, 0] });
                          setzeNeu(null);
                        }}
                      >
                        <Balkenbild y={y} x={x} frei={frei} />
                      </Zug>
                    </div>
                  );
                })}
              {z.einsaetze
                .filter((y) => y.phase === nr)
                .map((y) => {
                  const { e } = y;
                  const frei = e.staat === ich && e.stand === WARTET;
                  const name = einsatzName(s, e);
                  return (
                    <div key={e.id} className="zeitzeile einsatz">
                      <p>
                        <Zeichen n={einsatzbild(e.art)} g={16} />
                        <button type="button" className="textknopf" onClick={() => oeffneEinsatz(s, id, nr, e)}>
                          {e.art === E_SEE ? auftragText(e) : name}
                          {e.staat !== ich && ` (${nameVon(k, e.staat)})`}
                        </button>
                        <span>{einsatzworte(y, am, uhr)}</span>
                      </p>
                      <Zug
                        name={`Zeitpunkt: ${name}`}
                        wert={e.nach}
                        max={720}
                        breite={z.bis - z.von}
                        aus={!frei}
                        text={(h) => (h ? `${h} Stunden nach dem Beginn der Phase` : "Mit dem Beginn der Phase")}
                        zieht={(h) => setzeNeu({ einsatz: e.id, stunden: h })}
                        fertig={async (h) => {
                          const { art, wer, auftrag, zone, ziel, folgt, n } = e;
                          const fest = { typ: "operation.einsatz", operation: id, phase: nr, einsatz: e.id } as const;
                          if (h !== e.nach) await welt.tu({ ...fest, nach: h, art, wer, auftrag, zone, ziel, folgt, n });
                          setzeNeu(null);
                        }}
                      >
                        <Einsatzbild y={y} x={x} jetzt={jetzt} frei={frei} />
                      </Zug>
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
      <Legende zeilen={z.zeilen} einsaetze={z.einsaetze} />
    </section>
  );
}
function worte(y: Zeitzeile, am: (h: number) => string, jetzt: number): string {
  if (y.art === "ohne") return "ohne Plan";
  if (y.echt?.fertig) return `am Ziel seit ${am(y.echt.bis)}`;
  if (y.hinten >= 24) return `${tage(y.hinten)} zurück`;
  if (y.art === "fesselt") return y.echt ? "fesselt" : `fesselt ab ${am(y.von)}`;
  if (y.strand) return `${y.strand.aufSee ? "auf See, " : ""}am Strand ${y.strand.aufSee ? "bis" : "etwa"} ${am(y.strand.land)}`;
  if (y.art === "ungewiss") return `ab ${am(y.von)}, Dauer offen`;
  const uebrig = [y.frueh, y.spaet].map((h) => Math.max(1, Math.round((h - (y.echt ? jetzt : y.von)) / 24)));
  return `${y.echt ? "noch " : ""}${uebrig[0] === uebrig[1] ? "" : `${uebrig[0]} bis `}${uebrig[1] === 1 ? "1 Tag" : `${uebrig[1]} Tage`}`;
}
function einsatzworte(y: Einsatzzeile, am: (h: number) => string, uhr: (h: number) => string): string {
  const { e } = y;
  const aus = ergebnis(e);
  if (e.stand >= VORBEI) return aus;
  if (e.art === E_SCHLAG) return `${e.stand === LAEUFT ? "fliegt, " : ""}${uhr(y.da)}`;
  const unterwegs = y.da > y.von;
  if (e.stand === LAEUFT) return `${unterwegs ? `vor Ort ab ${am(y.da)}` : "läuft"}${aus ? `, ${aus}` : ""}`;
  return unterwegs ? `vor Ort ab ${uhr(y.da)}` : `ab ${uhr(y.von)}`;
}
/** Fernschlag: dünne Flugbahn und ein Punkt beim Einschlag. Auftrag: Balken, davor die Anfahrt. */
function Einsatzbild({ y, x, jetzt, frei }: { y: Einsatzzeile; x: (h: number) => string; jetzt: number; frei: boolean }) {
  const { e } = y;
  const von = (a: number, b: number) => ({ left: x(a), right: `calc(100% - ${x(b)})` });
  const art = einsatzbild(e.art);
  const aus = e.stand === AUSGEFALLEN;
  return (
    <>
      {y.da > y.von && <span className="anfahrt" style={von(y.von, y.da)} />}
      {e.art === E_SCHLAG || aus ? (
        <i className={`einschlag${aus ? " aus" : e.stand === VORBEI ? " fertig" : ""}`} style={{ left: x(y.da) }} />
      ) : (
        <span className={`auftrag ${art}`} style={von(y.da, y.bis)} />
      )}
      {e.stand === LAEUFT && e.art !== E_SCHLAG && jetzt > e.ab && (
        <span className="echt schmal" style={von(e.ab, Math.min(jetzt, y.bis))} />
      )}
      {frei && e.art !== E_SCHLAG && <i className="griff" style={{ left: x(y.von) }} />}
    </>
  );
}
function Balkenbild({ y, x, frei }: { y: Zeitzeile; x: (h: number) => string; frei: boolean }) {
  const von = (a: number, b: number) => ({ left: x(a), right: `calc(100% - ${x(b)})` });
  if (y.art === "ohne") return <span className="leer" />;
  return (
    <>
      {y.von > y.feuer && <span className="feuer" style={von(y.feuer, y.von)} />}
      {y.strand ? (
        <>
          {!y.strand.aufSee && <span className="sammeln" style={von(y.von, y.strand.see)} />}
          <span className="uebersetzen" style={von(y.strand.see, y.strand.land)} />
          <span className="ungewiss" style={{ left: x(y.strand.land), right: 0 }} />
        </>
      ) : y.art === "ungewiss" ? (
        <span className="ungewiss" style={{ left: x(y.von), right: 0 }} />
      ) : (
        <>
          <span className="spaet" style={von(y.von, y.spaet)} />
          <span className={`frueh ${y.art}`} style={von(y.von, y.frueh)} />
        </>
      )}
      {y.echt && (
        <span className="echt" style={von(y.echt.von, y.echt.bis)}>
          <i style={{ width: `${Math.round(y.echt.stand * 100)}%` }} />
        </span>
      )}
      {frei && <i className="griff" style={{ left: x(y.feuer) }} />}
    </>
  );
}
function Legende({ zeilen, einsaetze }: { zeilen: readonly Zeitzeile[]; einsaetze: readonly Einsatzzeile[] }) {
  const l: [string, string, boolean][] = [
    ["feuer", "Vorbereitungsfeuer", zeilen.some((y) => y.von > y.feuer)],
    ["frueh", "frühestens am Ziel", zeilen.some((y) => y.art === "angriff")],
    ["spaet", "spätestens", zeilen.some((y) => y.art === "angriff")],
    ["fesselt", "fesselt", zeilen.some((y) => y.art === "fesselt")],
    ["sammeln", "sammeln im Hafen", zeilen.some((y) => y.strand && !y.strand.aufSee)],
    ["uebersetzen", "laden und übersetzen", zeilen.some((y) => y.strand)],
    ["ungewiss", "Kampf am Strand, Dauer offen", zeilen.some((y) => y.strand)],
    ["einschlag", "Einschlag", einsaetze.some((y) => y.e.art === E_SCHLAG && y.e.stand < VORBEI)],
    ["anfahrt", "Flug oder Anfahrt", einsaetze.some((y) => y.da > y.von)],
    ["auftrag", "im Einsatz", einsaetze.some((y) => y.e.art !== E_SCHLAG && y.e.stand < AUSGEFALLEN)],
    ["echt", "bisher, grün: genommene Ziele", zeilen.some((y) => y.echt)],
  ];
  return (
    <ul className="zeitlegende">
      {l
        .filter((y) => y[2])
        .map(([art, text]) => (
          <li key={art}>
            <i className={art} aria-hidden="true" />
            {text}
          </li>
        ))}
    </ul>
  );
}
/** Spur mit einem Balken, der sich waagerecht ziehen oder mit den Pfeiltasten verschieben lässt */
function Zug(p: {
  name: string;
  wert: number;
  max: number;
  /** Stunden über die ganze Breite */
  breite: number;
  aus: boolean;
  text: (h: number) => string;
  zieht: (h: number) => void;
  fertig: (h: number) => unknown;
  children: ReactNode;
}) {
  const anfang = useRef<{ x: number; wert: number; jeStunde: number; neu: number } | null>(null);
  if (p.aus) return <div className="spur">{p.children}</div>;
  const rund = (h: number) => Math.max(0, Math.min(p.max, Math.round(h / FANG) * FANG));
  const los = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Der Maßstab bleibt beim Ziehen, wie er am Anfang war
    anfang.current = { x: e.clientX, wert: p.wert, jeStunde: e.currentTarget.clientWidth / p.breite, neu: p.wert };
  };
  const ende = () => {
    const x = anfang.current;
    anfang.current = null;
    if (x) p.fertig(x.neu);
  };
  return (
    <div
      className="spur frei"
      role="slider"
      tabIndex={0}
      aria-label={p.name}
      aria-valuemin={0}
      aria-valuemax={p.max}
      aria-valuenow={p.wert}
      aria-valuetext={p.text(p.wert)}
      onPointerDown={los}
      onPointerMove={(e) => {
        const x = anfang.current;
        if (!x) return;
        x.neu = rund(x.wert + (e.clientX - x.x) / x.jeStunde);
        p.zieht(x.neu);
      }}
      onPointerUp={ende}
      onPointerCancel={() => {
        const x = anfang.current;
        anfang.current = null;
        if (x) p.fertig(x.wert);
      }}
      onKeyDown={(e) => {
        const schritt = { ArrowRight: FANG, ArrowUp: FANG, ArrowLeft: -FANG, ArrowDown: -FANG, PageUp: 24, PageDown: -24 }[e.key];
        if (!schritt) return;
        e.preventDefault();
        p.fertig(rund(p.wert + schritt));
      }}
    >
      {p.children}
    </div>
  );
}

// ---------- Auswertung ----------

function Bilanz({ s, id, o, kopf }: { s: Steuerung; id: number; o: Operationssicht; kopf: ReactNode }) {
  const am = (h: number) => datumKurz(spieldatum(s.a.zeit.start, h));
  const [plus, minus, wir, sie] = o.summe;
  const fuehrt = rolle(s, o) === "fuehrt";
  const ich = staatNr(s.k, s.a.ich.staat);
  const ziele = o.anteile.filter((x) => x.stand >= 0);
  const alle = ziele.length > 0 && ziele.every((x) => x.stand === 100);
  const phasen = o.phasen.flatMap((p, nr) => (p.einsaetze.length || o.anteile.some((x) => x.phase === nr) ? [nr] : []));
  const schlaege = o.phasen.flatMap((p) => p.einsaetze).filter((e) => e.staat === ich && e.stand !== AUSGEFALLEN);
  const summe = (art: number, i: 0 | 1) => schlaege.reduce((n, e) => n + (e.art === art ? e.bilanz[i] : 0), 0);
  const [geflogen, durch, jets, schiffe] = [summe(E_SCHLAG, 0), summe(E_SCHLAG, 1), summe(E_LUFT, 0), summe(E_SEE, 0)];
  return (
    <>
      {kopf}
      <section className="befehle">
        <p className={`punktstand ${alle ? "gut" : ziele.some((x) => x.stand > 0) ? "offen" : "schlecht"}`}>
          <strong>
            {!ziele.length
              ? "Beendet"
              : alle
                ? "Alle Ziele genommen"
                : `${ziele.filter((x) => x.stand === 100).length} von ${ziele.length} Armeen am Ziel`}
          </strong>
        </p>
        <p className="leise">
          {am(o.seit)} bis {am(o.bis)}, {tage(o.bis - o.seit)}.
        </p>
        <dl className="werte">
          <Wert n="Genommen">{zahl(plus)} Zellen</Wert>
          {minus > 0 && <Wert n="Verloren">{zahl(minus)} Zellen</Wert>}
          <Wert n="Eigene Verluste">{zahl(wir)}</Wert>
          <Wert n="Verluste des Gegners">{zahl(sie)}</Wert>
          {geflogen > 0 && (
            <Wert n="Drohnen und Raketen am Ziel">
              {zahl(durch)} von {zahl(geflogen)}
            </Wert>
          )}
          {jets > 0 && <Wert n="Verlorene Flugzeuge">{zahl(jets)}</Wert>}
          {schiffe > 0 && <Wert n="Verlorene Schiffe">{zahl(schiffe)}</Wert>}
        </dl>
      </section>
      {phasen.map((nr) => (
        <section key={nr}>
          <h3>Phase {nr + 1}</h3>
          <ul className="anteile">
            {o.anteile
              .filter((x) => x.phase === nr)
              .map((x) => (
                <li key={`${x.staat}/${x.name}`}>
                  <strong>
                    {x.name}
                    {x.staat !== ich && ` (${nameVon(s.k, x.staat)})`}
                  </strong>
                  <span className={x.stand < 0 ? "leise" : `punktstand ${x.stand === 100 ? "gut" : x.stand ? "offen" : "schlecht"}`}>
                    {x.stand < 0 ? "ohne eigenes Ziel" : `${x.stand} % der Ziele`}
                  </span>
                </li>
              ))}
            {o.phasen[nr]?.einsaetze.map((e) => (
              <li key={e.id}>
                <strong>
                  <Zeichen n={einsatzbild(e.art)} g={16} /> {einsatzName(s, e)}
                  {e.staat !== ich && ` (${nameVon(s.k, e.staat)})`}
                </strong>
                <span className={e.stand === AUSGEFALLEN ? "punktstand schlecht" : "leise"}>{ergebnis(e)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <Knopf
          tu={async () => {
            const weg = fuehrt
              ? ({ typ: "operation.ende", operation: id } as const)
              : ({ typ: "operation.antwort", operation: id, dabei: false } as const);
            if ((await welt.tu(weg)).ok) s.oeffne({ art: "heer" });
          }}
        >
          Aus der Liste nehmen
        </Knopf>
      </section>
    </>
  );
}
