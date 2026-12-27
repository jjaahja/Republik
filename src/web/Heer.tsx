/** Tafeln für Heer, Armeegruppe und Armee: Lage der Truppe, Befehle, Aufstellung, Vorlagen. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { ArmeeSicht, Bataillone, Vorlage } from "../sim/index.ts";
import { soll } from "../sim/soll.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { auftrag } from "./Angriff.tsx";
import { hatPlan, landet } from "./plan.ts";
import { zahl } from "./format.ts";
import { type ArmeeWerte, armeeWerte, bilanzVon, FEIND, wo } from "./lage.ts";
import { Angriffe } from "./Auswertung.tsx";
import { Angriffsweise, General, Regeln, Verteidigung } from "./Fuehrung.tsx";
import { Artillerie } from "./Feuer.tsx";
import { Gefechtsliste } from "./Gefecht.tsx";
import { Bereitschaft, Kesselliste, Schwerpunkt, Verluststand, Vorgaben } from "./Operation.tsx";
import { Schlachtplan } from "./Schlachtplan.tsx";
import { einsatzVon, Operationsliste } from "./Unternehmen.tsx";
import { Vorschlagsliste } from "./Stab.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Bestaetigen, Knopf, Kopf, Umbenennen, Wert, Zaehler } from "./teile.tsx";
import { armeeListe, Brigadenliste, brigaden } from "./Verband.tsx";
import { welt } from "./welt.ts";

export function Heer({ s }: { s: Steuerung }) {
  const { a, seiten } = s;
  const h = a.heer;
  if (!h) return null;
  const alle = Object.entries(a.armeen).map(([n, x]) => ({ id: Number(n), x, w: armeeWerte(a, Number(n)) }));
  const ohne = armeeWerte(a, 0);
  const imAufbau = Object.values(a.truppen).filter((t) => t[T.bereit]).length;
  const gruppen = [...a.gruppen.map((g) => [g.id, g.name] as const), [0, ""] as const];
  const front = alle.filter(({ x, w }) => x.auftrag === "front" && w.brigaden.length).map(({ id }) => id);
  return (
    <>
      <Kopf titel="Heer" zu={() => s.oeffne(null)} />
      <dl className="werte">
        <Wert n="Soldaten in Brigaden">
          {zahl(h.menschen)} <small>von {zahl(h.menschenSoll)}</small>
        </Wert>
        <Wert n="Ausgebildete Reserve">{zahl(h.reserve)}</Wert>
        <Wert n="Gefallen und verwundet">{zahl(h.gefallen)}</Wert>
      </dl>
      {seiten.includes(FEIND) && <Front s={s} armeen={front} />}
      <Vorschlagsliste s={s} />
      <Kesselliste s={s} />
      <section>
        <h3>Armeen</h3>
        {gruppen.map(([g, name]) => {
          const l = alle.filter(({ x }) => x.gruppe === g);
          if (!l.length) return null;
          return (
            <div key={g} className={g ? "gruppe" : undefined}>
              {g > 0 && (
                <button type="button" className="gruppenkopf" onClick={() => s.oeffne({ art: "gruppe", id: g })}>
                  <strong>{name}</strong>
                  <span>{l.length === 1 ? "1 Armee" : `${l.length} Armeen`} führen</span>
                </button>
              )}
              <Armeen s={s} l={l} />
            </div>
          );
        })}
        {ohne.brigaden.length > 0 && (
          <ul className="armeen">
            <li>
              <button type="button" onClick={() => s.oeffne({ art: "armee", id: 0 })}>
                <strong>Ohne Armee</strong>
                <span>{brigaden(ohne.brigaden.length)}</span>
                <em>Warten, wo sie stehen</em>
              </button>
            </li>
          </ul>
        )}
        {!alle.length && !ohne.brigaden.length && <p className="leise">Dieser Staat hat keine Landstreitkräfte.</p>}
        {(alle.length > 0 || ohne.brigaden.length > 0) && (
          <Knopf tu={() => s.frage({ art: "waehlen", ids: [] })}>Verbände auf der Karte wählen</Knopf>
        )}
        {alle.length > 0 && a.gruppen.length < spiel.grenzen.gruppenJeStaat && <NeueGruppe s={s} />}
      </section>
      <Operationsliste s={s} />
      <Angriffe s={s} />
      <Gefechtsliste s={s} l={beendete(a).slice(0, 4)} titel="Zuletzt entschieden" />
      <Aufstellen s={s} imAufbau={imAufbau} />
      <Vorlagen s={s} />
    </>
  );
}
type ArmeeZeile = { id: number; x: ArmeeSicht; w: ArmeeWerte };
function Armeen({ s, l }: { s: Steuerung; l: ArmeeZeile[] }) {
  return (
    <ul className="armeen">
      {l.map(({ id, x, w }) => (
        <li key={id}>
          <button
            type="button"
            onClick={() => {
              s.oeffne({ art: "armee", id });
              if (w.mitte >= 0) s.zeige(w.mitte);
            }}
          >
            <strong>{x.name}</strong>
            <span>{brigaden(w.brigaden.length)}</span>
            <em>{auftrag(s, x)}</em>
            {w.brigaden.length > 0 && <meter min={0} max={1} low={0.3} high={0.6} optimum={1} value={w.orga} aria-label="Kampffähigkeit" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
const beendete = (a: Steuerung["a"]) =>
  Object.entries(a.verlaeufe)
    .flatMap(([n, x]) => (x.bis >= 0 ? [[Number(n), x] as const] : []))
    .sort((x, y) => y[1].bis - x[1].bis || y[0] - x[0]);
/** Wie der Krieg gerade läuft: Gelände der letzten Tage und die Gefechte, die am schlechtesten stehen */
function Front({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const { a, k } = s;
  const { plus, minus } = bilanzVon(s);
  const l = Object.entries(a.gefechte).map(([z, g]) => [Number(z), g] as const);
  const gut = l.filter(([, g]) => (g[G.stand] as number) >= 55).length;
  const schlecht = l.filter(([, g]) => (g[G.stand] as number) <= 45).length;
  const zeigen = [...l].sort((x, y) => (x[1][G.stand] as number) - (y[1][G.stand] as number)).slice(0, 4);
  return (
    <section>
      <h3>An der Front</h3>
      <p>
        {l.length
          ? `${l.length === 1 ? "Ein Gefecht" : `${l.length} Gefechte`}: ${gut} gut, ${schlecht} schlecht, ${l.length - gut - schlecht} offen.`
          : "Gerade kein Gefecht."}
        {(plus > 0 || minus > 0) &&
          ` In ${Math.round(spiel.angriff.rueckblickStunden / 24)} Tagen ${zellen(plus)} gewonnen, ${zellen(minus)} verloren.`}
      </p>
      {zeigen.length > 0 && (
        <ul className="treffer">
          {zeigen.map(([z, g]) => (
            <li key={z}>
              <button
                type="button"
                onClick={() => {
                  s.oeffne({ art: "gefecht", zelle: z });
                  s.zeige(z);
                }}
              >
                <strong>{wo(k, z)}</strong>
                <span
                  className={`punktstand ${(g[G.stand] as number) >= 55 ? "gut" : (g[G.stand] as number) <= 45 ? "schlecht" : "offen"}`}
                >
                  {g[G.angriff] ? "Angriff" : "Abwehr"} {g[G.stand]} %
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(l.length > 0 || plus > 0 || minus > 0) && <Knopf tu={() => s.oeffne({ art: "gefechte" })}>Alle Gefechte und der Vormarsch</Knopf>}
      {armeen.length > 0 && (
        <Knopf art="haupt" tu={() => s.oeffne({ art: "plan", armeen })}>
          Alle Armeen gemeinsam planen
        </Knopf>
      )}
    </section>
  );
}
const zellen = (n: number) => (n === 1 ? "eine Zelle" : `${n || "keine"} Zellen`);

function NeueGruppe({ s }: { s: Steuerung }) {
  const { a } = s;
  const [name, setzeName] = useState<string | null>(null);
  const [wahl, setzeWahl] = useState<ReadonlySet<number>>(new Set());
  if (name === null) return <Knopf tu={() => setzeName(`Armeegruppe ${a.gruppen.length + 1}`)}>Armeegruppe bilden</Knopf>;
  const ids = [...wahl].filter((n) => a.armeen[n]);
  return (
    <form
      className="auswahl"
      onSubmit={async (e) => {
        e.preventDefault();
        if ((await welt.tu({ typ: "gruppe.neu", name, armeen: ids }, `${name} gebildet.`)).ok) setzeName(null);
      }}
    >
      <label className="feld">
        <span>Name der Armeegruppe</span>
        <input value={name} maxLength={24} onChange={(e) => setzeName(e.target.value)} />
      </label>
      <Armeewahl s={s} wahl={wahl} setze={setzeWahl} />
      <div className="reihe">
        <button type="submit" className="knopf haupt" disabled={!ids.length || name.trim().length < 2}>
          Bilden
        </button>
        <Knopf art="leise" tu={() => setzeName(null)}>
          Verwerfen
        </Knopf>
      </div>
    </form>
  );
}
function Armeewahl(p: { s: Steuerung; wahl: ReadonlySet<number>; setze: (x: Set<number>) => void }) {
  const { a } = p.s;
  return (
    <ul className="brigaden">
      {Object.entries(a.armeen).map(([n, x]) => (
        <li key={n}>
          <label>
            <input
              type="checkbox"
              checked={p.wahl.has(Number(n))}
              onChange={(e) => {
                const g = new Set(p.wahl);
                if (e.target.checked) g.add(Number(n));
                else g.delete(Number(n));
                p.setze(g);
              }}
            />
            <span>
              <strong>{x.name}</strong>
              <em>{a.gruppen.find((g) => g.id === x.gruppe)?.name ?? auftrag(p.s, x)}</em>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Mehrere Armeen unter einem Befehl */
export function Gruppe({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const g = a.gruppen.find((x) => x.id === id);
  const l = Object.entries(a.armeen).flatMap(([n, x]) => (x.gruppe === id ? [{ id: Number(n), x, w: armeeWerte(a, Number(n)) }] : []));
  const [mitglieder, setze] = useState<ReadonlySet<number> | null>(null);
  if (!g)
    return (
      <>
        <Kopf titel="Armeegruppe" zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />
        <p>Diese Armeegruppe gibt es nicht mehr.</p>
      </>
    );
  const ids = l.map((x) => x.id);
  const alle = l.flatMap((x) => x.w.brigaden);
  const mittel = (f: number) => (alle.length ? alle.reduce((y, [, t]) => y + (t[f] as number), 0) / alle.length / 100 : 0);
  const kampf = alle.filter(([, t]) => t[T.kampf]).length;
  const plus = l.reduce((y, x) => y + bilanzVon(s, x.id).plus, 0);
  return (
    <>
      <Kopf titel={g.name} zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />
      <section className="befehle">
        <p>
          {l.length === 1 ? "1 Armee" : `${l.length} Armeen`} mit {brigaden(alle.length)}
          {kampf > 0 && `, ${kampf} davon im Gefecht`}
          {plus > 0 && `, ${zellen(plus)} genommen`}.
        </p>
      </section>
      <Schlachtplan s={s} armeen={ids} />
      <section className="reihe">
        <Knopf tu={() => s.oeffne({ art: "plan", armeen: ids })}>Einzelne Ziele, Zeitplan, Art</Knopf>
        <Knopf tu={() => s.frage({ art: "reserve", armeen: ids })}>In Reserve</Knopf>
      </section>
      <section>
        <Balken n="Kampffähigkeit" wert={mittel(T.orga)} />
        <Balken n="Nachschub" wert={mittel(T.versorgt)} />
        <Balken n="Eingegraben" wert={mittel(T.grab)} />
      </section>
      <Schwerpunkt s={s} id={id} />
      <Artillerie s={s} armeen={ids} />
      <Vorgaben s={s} gruppe={id} />
      <Angriffsweise s={s} armeen={ids} />
      <Verteidigung s={s} armeen={ids} />
      <section>
        <h3>Armeen</h3>
        <Armeen s={s} l={l} />
        {mitglieder ? (
          <div className="auswahl">
            <Armeewahl s={s} wahl={mitglieder} setze={setze} />
            <div className="reihe">
              <Knopf
                art="haupt"
                aus={!mitglieder.size}
                tu={async () => {
                  const dazu = [...mitglieder].filter((n) => !ids.includes(n));
                  const raus = ids.filter((n) => !mitglieder.has(n));
                  let ok = !dazu.length || (await welt.tu({ typ: "gruppe.zuteilen", armeen: dazu, gruppe: id })).ok;
                  if (ok && raus.length) ok = (await welt.tu({ typ: "gruppe.zuteilen", armeen: raus, gruppe: 0 })).ok;
                  if (ok) setze(null);
                }}
              >
                Übernehmen
              </Knopf>
              <Knopf art="leise" tu={() => setze(null)}>
                Verwerfen
              </Knopf>
            </div>
          </div>
        ) : (
          <Knopf tu={() => setze(new Set(ids))}>Armeen ändern</Knopf>
        )}
      </section>
      <section>
        <h3>Verwaltung</h3>
        <div className="reihe">
          <Umbenennen was="Armeegruppe" name={g.name} tu={(name) => welt.tu({ typ: "gruppe.name", gruppe: id, name })} />
          <Bestaetigen
            knopf="Gruppe auflösen"
            frage="Die Armeen bleiben bestehen und behalten ihre Befehle."
            tu={async () => {
              if ((await welt.tu({ typ: "gruppe.aufloesen", gruppe: id }, "Armeegruppe aufgelöst.")).ok) s.oeffne({ art: "heer" });
            }}
          />
        </div>
      </section>
    </>
  );
}
function Aufstellen({ s, imAufbau }: { s: Steuerung; imAufbau: number }) {
  const h = s.a.heer as NonNullable<Steuerung["a"]["heer"]>;
  const [vorlage, setzeVorlage] = useState(h.vorlagen[0]?.id ?? 0);
  // Neue Brigaden gehen von selbst zum Schwerpunkt, wenn es einen gibt
  const [armee, setzeArmee] = useState(() => s.a.gruppen.find((g) => g.schwer)?.schwer ?? 0);
  const [n, setzeN] = useState(1);
  const v = h.vorlagen.find((x) => x.id === vorlage) ?? h.vorlagen[0];
  if (!v) return null;
  const w = soll(spiel, v.bat);
  const menge = Math.min(n, Math.max(1, h.aufstellbar));
  return (
    <section>
      <h3>Neue Brigaden</h3>
      <p className="leise">
        Ausbildung {spiel.menschen.brigadeTage} Tage. Leute und Gerät kommen aus Reserve und Lager.
        {imAufbau > 0 && ` Gerade im Aufbau: ${imAufbau}.`}
      </p>
      {h.aufstellbar > 0 ? (
        <>
          <Auswahlfeld name="Vorlage" wert={v.id} setze={setzeVorlage} werte={h.vorlagen.map((x) => [x.id, x.name])} />
          <Auswahlfeld name="Armee" wert={armee} setze={setzeArmee} werte={[[0, "ohne Armee"], ...armeeListe(s)]} />
          <Zaehler name="Anzahl" wert={menge} min={1} max={Math.min(50, h.aufstellbar)} setze={setzeN} />
          <p className="leise">
            Braucht {zahl(w.menschen * menge)} Soldaten, {zahl(w.mat[1] * menge)} Fahrzeuge, {zahl(w.mat[2] * menge)} Panzer,{" "}
            {zahl(w.mat[3] * menge)} Geschütze.
          </p>
          <Knopf tu={() => welt.tu({ typ: "brigade.aufstellen", vorlage: v.id, zahl: menge, armee })}>Aufstellen</Knopf>
        </>
      ) : (
        <p>Die Ausbildungslager sind voll. Sobald Brigaden fertig sind, ist wieder Platz.</p>
      )}
    </section>
  );
}

const BATAILLONE = ["Infanterie", "Mechanisiert", "Panzer", "Artillerie", "Aufklärung", "Angriffsdrohnen", "Funkstörung"];
function Vorlagen({ s }: { s: Steuerung }) {
  const h = s.a.heer as NonNullable<Steuerung["a"]["heer"]>;
  const [offen, setze] = useState<Vorlage | null>(null);
  if (offen)
    return <Editor key={offen.id} v={offen} fertig={() => setze(null)} benutzt={benutzt(s, offen.id)} einzige={h.vorlagen.length < 2} />;
  return (
    <section>
      <h3>Vorlagen</h3>
      <ul className="liste">
        {h.vorlagen.map((v) => (
          <li key={v.id}>
            <div>
              <strong>{v.name}</strong>
              <span>
                {v.bat.flatMap((n, i) => (n ? [`${n} ${BATAILLONE[i]}`] : [])).join(", ")}. {brigaden(benutzt(s, v.id))}
              </span>
            </div>
            <Knopf tu={() => setze(v)}>Ändern</Knopf>
          </li>
        ))}
      </ul>
      {h.vorlagen.length < spiel.grenzen.vorlagenJeStaat && (
        <Knopf tu={() => setze({ id: 0, name: "", bat: [3, 0, 0, 1, 1, 0, 0] })}>Neue Vorlage</Knopf>
      )}
    </section>
  );
}
const benutzt = (s: Steuerung, vorlage: number) => Object.values(s.a.truppen).filter((t) => t[T.vorlage] === vorlage).length;

function Editor({ v, fertig, benutzt, einzige }: { v: Vorlage; fertig: () => void; benutzt: number; einzige: boolean }) {
  const [name, setzeName] = useState(v.name);
  const [bat, setzeBat] = useState<Bataillone>(v.bat);
  const n = bat.reduce((x, y) => x + y, 0);
  const w = soll(spiel, bat);
  const max = spiel.bataillone.hoechstens;
  return (
    <section>
      <h3>{v.id ? "Vorlage ändern" : "Neue Vorlage"}</h3>
      <label className="feld">
        <span>Name</span>
        <input value={name} maxLength={24} onChange={(e) => setzeName(e.target.value)} />
      </label>
      {BATAILLONE.map((b, i) => (
        <Zaehler
          key={b}
          name={b}
          wert={bat[i] as number}
          min={0}
          max={(bat[i] as number) + max - n}
          setze={(x) => setzeBat(bat.map((y, j) => (j === i ? x : y)) as Bataillone)}
        />
      ))}
      {(bat[5] > 0 || bat[6] > 0) && (
        <p className="leise">
          {bat[5] > 0 && "Angriffsdrohnen treffen Truppen und Gerät im Gefecht und verbrauchen täglich Nachschub an Drohnen. "}
          {bat[6] > 0 && "Funkstörung lässt feindliche Drohnen abstürzen und erschwert dem Gegner die Aufklärung."}
        </p>
      )}
      <p className="leise">
        {n} von {max} Bataillonen. {zahl(w.menschen)} Soldaten, {zahl(w.mat[1])} Fahrzeuge, {zahl(w.mat[2])} Panzer, {zahl(w.mat[3])}{" "}
        Geschütze, {zahl(w.tonnen)} Tonnen Nachschub am Tag, Frontbreite {w.breite}.
      </p>
      {benutzt > 0 && <p className="leise">Gilt auch für {brigaden(benutzt)}, die sie schon benutzen. Sie rüsten nach und nach um.</p>}
      <div className="reihe">
        <Knopf
          art="haupt"
          aus={name.trim().length < 2 || !n}
          tu={async () => {
            if ((await welt.tu({ typ: "vorlage.speichern", id: v.id, name: name.trim(), bat }, "Vorlage gespeichert.")).ok) fertig();
          }}
        >
          Speichern
        </Knopf>
        {v.id > 0 && !benutzt && !einzige && (
          <Knopf
            art="gefahr"
            tu={async () => {
              if ((await welt.tu({ typ: "vorlage.loeschen", id: v.id }, "Vorlage gelöscht.")).ok) fertig();
            }}
          >
            Löschen
          </Knopf>
        )}
        <Knopf art="leise" tu={fertig}>
          Verwerfen
        </Knopf>
      </div>
    </section>
  );
}

// ---------- Eine Armee ----------

export function Armee({ s, id }: { s: Steuerung; id: number }) {
  const { a, k } = s;
  const x = a.armeen[id];
  const w = armeeWerte(a, id);
  const [gewaehlt, setze] = useState<ReadonlySet<number>>(new Set());
  if (id && !x)
    return (
      <>
        <Kopf titel="Armee" zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />
        <p>Diese Armee gibt es nicht mehr.</p>
      </>
    );
  const gruppe = a.gruppen.find((g) => g.id === x?.gruppe);
  const ids = w.brigaden.map(([n]) => n);
  const wahl = ids.filter((n) => gewaehlt.has(n));
  const { plus } = bilanzVon(s, id);
  const einsatz = einsatzVon(a, id);
  return (
    <>
      <Kopf
        titel={x?.name ?? "Ohne Armee"}
        zu={() => s.oeffne(null)}
        zurueck={() => s.oeffne(gruppe ? { art: "gruppe", id: gruppe.id } : { art: "heer" })}
      />
      {x && ids.length > 0 && (
        <>
          <p className="lagesatz">{auftrag(s, x)}</p>
          {einsatz && (
            <button
              type="button"
              className="textknopf"
              onClick={() => s.oeffne({ art: "operation", id: einsatz.id, phase: einsatz.phase })}
            >
              {einsatz.o.name}, Phase {einsatz.phase + 1}
            </button>
          )}
          <Schlachtplan s={s} armeen={[id]} />
          <Befehle s={s} id={id} x={x} />
          <Artillerie s={s} armeen={[id]} />
          <Vorgaben s={s} armee={id} />
          <Regeln s={s} id={id} x={x} />
          <Angriffsweise s={s} armeen={[id]} />
          <Verteidigung s={s} armeen={[id]} />
        </>
      )}
      {ids.length > 0 ? (
        <section>
          <Balken n="Kampffähigkeit" wert={w.orga} />
          <Balken n="Nachschub" wert={w.versorgt} />
          <Balken n="Eingegraben" wert={w.grab} />
          <dl className="werte">
            <Wert n="Soldaten">
              {zahl(w.soldaten)} <small>in {brigaden(ids.length)}</small>
            </Wert>
            {w.kampf > 0 && <Wert n="Im Gefecht">{brigaden(w.kampf)}</Wert>}
            {id > 0 && plus > 0 && (
              <Wert n="Gelände genommen">
                {zellen(plus)} <small>in {Math.round(spiel.angriff.rueckblickStunden / 24)} Tagen</small>
              </Wert>
            )}
            {w.mitte >= 0 && <Wert n="Schwerpunkt">{wo(k, w.mitte)}</Wert>}
          </dl>
        </section>
      ) : (
        <p>Diese Armee hat keine Brigaden. Teile ihr welche zu oder löse sie auf.</p>
      )}
      {x && ids.length > 0 && <General key={`g${id}`} s={s} id={id} />}
      {x && <Angriffe s={s} armee={id} />}
      {ids.length > 0 && (
        <section>
          <div className="regler">
            <h3>Brigaden</h3>
            <button type="button" className="textknopf" onClick={() => setze(new Set(wahl.length === ids.length ? [] : ids))}>
              {wahl.length === ids.length ? "Keine wählen" : "Alle wählen"}
            </button>
          </div>
          {wahl.length > 0 && (
            <Knopf art="haupt" tu={() => s.oeffne({ art: "auswahl", ids: wahl })}>
              {brigaden(wahl.length)} selbst führen
            </Knopf>
          )}
          <Brigadenliste s={s} liste={w.brigaden} gewaehlt={gewaehlt} setze={setze} />
        </section>
      )}
      {x && (
        <section>
          <h3>Verwaltung</h3>
          {a.gruppen.length > 0 && (
            <Auswahlfeld
              name="Armeegruppe"
              wert={x.gruppe}
              werte={[[0, "keine"], ...a.gruppen.map((g) => [g.id, g.name] as const)]}
              setze={(g) => welt.tu({ typ: "gruppe.zuteilen", armeen: [id], gruppe: g }, "Neu zugeteilt.")}
            />
          )}
          <div className="reihe">
            <Umbenennen was="Armee" name={x.name} tu={(name) => welt.tu({ typ: "armee.name", armee: id, name })} />
            <Bestaetigen
              knopf="Armee auflösen"
              frage="Ihre Brigaden bleiben stehen, wo sie sind, und handeln nicht mehr von selbst."
              tu={async () => {
                if ((await welt.tu({ typ: "armee.aufloesen", armee: id }, "Armee aufgelöst.")).ok) s.oeffne({ art: "heer" });
              }}
            />
          </div>
        </section>
      )}
    </>
  );
}

function Befehle({ s, id, x }: { s: Steuerung; id: number; x: ArmeeSicht }) {
  const { a } = s;
  const plan = hatPlan(x);
  const lander = Object.values(a.flotten).some((f) => f.schiffe[4] + f.dock[4] > 0);
  const vorne = Object.entries(a.armeen).flatMap(([n, y]) =>
    y.auftrag === "front" && Number(n) !== id ? [[Number(n), y.name] as const] : [],
  );
  return (
    <section className="befehle">
      {plan && x.los && (
        <>
          <Balken n="Schwung" wert={x.plan} gut={0.5} />
          <p className="leise">Der Vorteil aus der Vorbereitung schwindet mit jeder Stunde Angriff.</p>
        </>
      )}
      <Verluststand s={s} id={id} />
      <div className="reihe">
        {x.auftrag === "front" ? (
          <Knopf tu={() => s.oeffne({ art: "plan", armeen: [id] })}>Einzelne Ziele, Zeitplan, Art</Knopf>
        ) : (
          (landet(x) || lander) && (
            <Knopf tu={() => s.oeffne({ art: "plan", armeen: [id] })}>{landet(x) ? "Landung ändern" : "Landung planen"}</Knopf>
          )
        )}
        {!x.los && (
          <Knopf tu={() => s.frage({ art: "reserve", armeen: [id] })}>{x.auftrag === "reserve" ? "Verlegen" : "In Reserve"}</Knopf>
        )}
      </div>
      {x.auftrag === "linie" && x.abstand > 0 && (
        <Zaehler
          name="Abstand zur Front"
          wert={x.abstand}
          min={1}
          max={10}
          setze={(abstand) => welt.tu({ typ: "armee.auftrag", armee: id, auftrag: "linie", anker: x.anker, gegner: x.gegner, abstand })}
        />
      )}
      {vorne.length > 0 && !x.los && (
        <Auswahlfeld
          name="Flanken decken für"
          wert={x.auftrag === "flanke" ? x.folgt : 0}
          werte={[[0, "niemanden"], ...vorne]}
          setze={(folgt) =>
            folgt
              ? welt.tu({ typ: "armee.flanke", armee: id, folgt })
              : welt.tu({ typ: "armee.auftrag", armee: id, auftrag: "front", anker: x.anker, gegner: x.gegner, abstand: 0 })
          }
        />
      )}
      <Bereitschaft s={s} id={id} x={x} />
    </section>
  );
}
