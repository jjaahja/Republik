/** Tafeln für Heer und Armee: Lage der Truppe, Befehle, Aufstellung, Vorlagen. */
import { type ReactNode, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { ArmeeSicht, Bataillone, Vorlage } from "../sim/index.ts";
import { soll } from "../sim/lage.ts";
import { T } from "../sim/sichtfelder.ts";
import { zahl } from "./format.ts";
import { armeeWerte, FEIND, nameVon, wo } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Balken, Bestaetigen, Knopf, Wahl, Wert, Zaehler, Zeichen } from "./teile.tsx";
import { welt } from "./welt.ts";

export function Kopf({ titel, zu, zurueck }: { titel: ReactNode; zu: () => void; zurueck?: () => void }) {
  return (
    <header>
      {zurueck && (
        <button type="button" className="rund zurueck" aria-label="Zurück" onClick={zurueck}>
          <Zeichen n="zurueck" />
        </button>
      )}
      <h2>{titel}</h2>
      <button type="button" className="rund" aria-label="Schließen" onClick={zu}>
        <Zeichen n="zu" />
      </button>
    </header>
  );
}
const brigaden = (n: number) => (n === 1 ? "1 Brigade" : `${zahl(n)} Brigaden`);

/** Was die Armee gerade tut, in einem Satz */
function auftrag({ k }: Steuerung, x: ArmeeSicht): string {
  const gegen = x.gegner < 0 ? "" : ` gegen ${nameVon(k, x.gegner)}`;
  if (x.auftrag === "reserve") return `In Reserve bei ${wo(k, x.anker)}`;
  if (x.auftrag === "linie") return `Hält eine Linie ${x.abstand} Zellen hinter der Front${gegen}`;
  if (x.ziel >= 0) return `${x.los ? "Greift an" : "Bereitet den Angriff vor"}: ${wo(k, x.ziel)}`;
  return `Hält die Front${gegen} bei ${wo(k, x.anker)}`;
}

export function Heer({ s }: { s: Steuerung }) {
  const { a } = s;
  const h = a.heer;
  if (!h) return null;
  const alle = Object.entries(a.armeen).map(([n, x]) => ({ id: Number(n), x, w: armeeWerte(a, Number(n)) }));
  const ohne = armeeWerte(a, 0);
  const imAufbau = Object.values(a.truppen).filter((t) => t[T.bereit]).length;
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
      <section>
        <h3>Armeen</h3>
        <ul className="armeen">
          {alle.map(({ id, x, w }) => (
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
                {w.brigaden.length > 0 && (
                  <meter min={0} max={1} low={0.3} high={0.6} optimum={1} value={w.orga} aria-label="Kampffähigkeit" />
                )}
              </button>
            </li>
          ))}
          {ohne.brigaden.length > 0 && (
            <li>
              <button type="button" onClick={() => s.oeffne({ art: "armee", id: 0 })}>
                <strong>Ohne Armee</strong>
                <span>{brigaden(ohne.brigaden.length)}</span>
                <em>Warten, wo sie stehen</em>
              </button>
            </li>
          )}
        </ul>
        {!alle.length && !ohne.brigaden.length && <p className="leise">Dieser Staat hat keine Landstreitkräfte.</p>}
      </section>
      <Aufstellen s={s} imAufbau={imAufbau} />
      <Vorlagen s={s} />
    </>
  );
}

function Aufstellen({ s, imAufbau }: { s: Steuerung; imAufbau: number }) {
  const h = s.a.heer as NonNullable<Steuerung["a"]["heer"]>;
  const [vorlage, setzeVorlage] = useState(h.vorlagen[0]?.id ?? 0);
  const [armee, setzeArmee] = useState(0);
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
          <Auswahl name="Vorlage" wert={v.id} setze={setzeVorlage} werte={h.vorlagen.map((x) => [x.id, x.name])} />
          <Auswahl name="Armee" wert={armee} setze={setzeArmee} werte={[[0, "ohne Armee"], ...armeeListe(s)]} />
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
const armeeListe = (s: Steuerung) => Object.entries(s.a.armeen).map(([n, x]) => [Number(n), x.name] as const);
function Auswahl(p: { name: string; wert: number; werte: readonly (readonly [number, string])[]; setze: (x: number) => void }) {
  return (
    <label className="regler">
      <span>{p.name}</span>
      <select value={p.wert} onChange={(e) => p.setze(Number(e.target.value))}>
        {p.werte.map(([w, t]) => (
          <option key={w} value={w}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

const BATAILLONE = ["Infanterie", "Mechanisiert", "Panzer", "Artillerie", "Drohnenaufklärung"];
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
        <Knopf tu={() => setze({ id: 0, name: "", bat: [3, 0, 0, 1, 1] })}>Neue Vorlage</Knopf>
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
  const [umbenennen, setzeName] = useState<string | null>(null);
  if (id && !x)
    return (
      <>
        <Kopf titel="Armee" zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />
        <p>Diese Armee gibt es nicht mehr.</p>
      </>
    );
  return (
    <>
      <Kopf titel={x?.name ?? "Ohne Armee"} zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />
      {x && w.brigaden.length > 0 && <Befehle s={s} id={id} x={x} />}
      {w.brigaden.length > 0 ? (
        <section>
          <Balken n="Kampffähigkeit" wert={w.orga} />
          <Balken n="Nachschub" wert={w.versorgt} />
          <Balken n="Eingegraben" wert={w.grab} />
          <dl className="werte">
            <Wert n="Soldaten">
              {zahl(w.soldaten)} <small>in {brigaden(w.brigaden.length)}</small>
            </Wert>
            {w.kampf > 0 && <Wert n="Im Gefecht">{brigaden(w.kampf)}</Wert>}
            {w.mitte >= 0 && <Wert n="Schwerpunkt">{wo(k, w.mitte)}</Wert>}
          </dl>
        </section>
      ) : (
        <p>Diese Armee hat keine Brigaden. Teile ihr welche zu oder löse sie auf.</p>
      )}
      <Brigaden s={s} id={id} w={w} />
      {x && (
        <section>
          <h3>Verwaltung</h3>
          {umbenennen !== null ? (
            <form
              className="schreiben"
              onSubmit={async (e) => {
                e.preventDefault();
                if ((await welt.tu({ typ: "armee.name", armee: id, name: umbenennen })).ok) setzeName(null);
              }}
            >
              <input aria-label="Name der Armee" value={umbenennen} maxLength={24} onChange={(e) => setzeName(e.target.value)} />
              <button type="submit" className="rund" aria-label="Namen speichern">
                <Zeichen n="haken" />
              </button>
            </form>
          ) : (
            <div className="reihe">
              <Knopf tu={() => setzeName(x.name)}>Umbenennen</Knopf>
              <Bestaetigen
                knopf="Armee auflösen"
                frage="Ihre Brigaden bleiben stehen, wo sie sind, und handeln nicht mehr von selbst."
                tu={async () => {
                  if ((await welt.tu({ typ: "armee.aufloesen", armee: id }, "Armee aufgelöst.")).ok) s.oeffne({ art: "heer" });
                }}
              />
            </div>
          )}
        </section>
      )}
    </>
  );
}

function Befehle({ s, id, x }: { s: Steuerung; id: number; x: ArmeeSicht }) {
  const { k, a, seiten } = s;
  const krieg = seiten.includes(FEIND);
  const ziel = x.ziel >= 0 ? wo(k, x.ziel) : "";
  const zielBesitzer = x.ziel >= 0 ? (a.besitz[x.ziel] ?? (k.kontrolle[x.ziel] as number)) : -1;
  const offen = zielBesitzer >= 0 && seiten[zielBesitzer] === FEIND;
  return (
    <section className="befehle">
      <p className="lagesatz">{auftrag(s, x)}</p>
      {x.auftrag === "front" && x.ziel >= 0 && (
        <>
          <Balken n={x.los ? "Schwung" : "Vorbereitung"} wert={x.plan} gut={0.5} />
          {x.los ? (
            <Knopf voll tu={() => welt.tu({ typ: "armee.los", armee: id, los: false }, "Angriff angehalten.")}>
              Angriff anhalten
            </Knopf>
          ) : (
            <Knopf
              art="haupt"
              voll
              aus={!offen}
              tu={() => welt.tu({ typ: "armee.los", armee: id, los: true }, `Angriff auf ${ziel} läuft.`)}
            >
              Angreifen
            </Knopf>
          )}
          <p className="leise">
            {!offen
              ? `Mit ${nameVon(k, zielBesitzer)} herrscht noch kein Krieg.`
              : x.los
                ? "Der Vorteil aus der Vorbereitung schwindet mit jeder Stunde Angriff."
                : `Volle Vorbereitung bringt ${Math.round(spiel.armee.planBonus * 100)} % mehr Wirkung.`}
          </p>
        </>
      )}
      <div className="reihe">
        {x.auftrag === "front" ? (
          <>
            <Knopf art={x.ziel < 0 && krieg ? "haupt" : "neben"} tu={() => s.frage({ art: "ziel", armee: id })}>
              {x.ziel < 0 ? "Angriffsziel setzen" : "Anderes Ziel"}
            </Knopf>
            {x.ziel >= 0 && !x.los && <Knopf tu={() => welt.tu({ typ: "armee.ziel", armee: id, ziel: -1 })}>Ziel streichen</Knopf>}
            <Knopf tu={() => s.frage({ art: "front", armee: id })}>Anderer Abschnitt</Knopf>
          </>
        ) : (
          <Knopf art="haupt" tu={() => s.frage({ art: "front", armee: id })}>
            An die Front
          </Knopf>
        )}
        {x.auftrag !== "linie" && <Knopf tu={() => s.frage({ art: "linie", armee: id })}>Rückfalllinie</Knopf>}
        {!x.los && <Knopf tu={() => s.frage({ art: "reserve", armee: id })}>{x.auftrag === "reserve" ? "Verlegen" : "In Reserve"}</Knopf>}
      </div>
      {x.auftrag === "linie" && (
        <Zaehler
          name="Abstand zur Front"
          wert={x.abstand}
          min={1}
          max={10}
          setze={(abstand) => welt.tu({ typ: "armee.auftrag", armee: id, auftrag: "linie", anker: x.anker, gegner: x.gegner, abstand })}
        />
      )}
      {x.auftrag === "front" && (
        <>
          <Wahl
            name="Haltung im Angriff"
            wert={x.haltung}
            werte={[
              [0, "Vorsichtig"],
              [1, "Normal"],
              [2, "Entschlossen"],
            ]}
            setze={(haltung) => welt.tu({ typ: "armee.haltung", armee: id, haltung })}
          />
          <p className="leise">
            {
              [
                "Greift nur bei klarer Übermacht und mit ausgeruhter Truppe an.",
                "Greift an, wo die eigene Kraft reicht.",
                "Greift auch in Unterzahl an. Kostet mehr Leute.",
              ][x.haltung]
            }
          </p>
        </>
      )}
    </section>
  );
}

function Brigaden({ s, id, w }: { s: Steuerung; id: number; w: ReturnType<typeof armeeWerte> }) {
  const { a, k } = s;
  const h = a.heer as NonNullable<Steuerung["a"]["heer"]>;
  const [gewaehlt, setze] = useState<ReadonlySet<number>>(new Set());
  const [neu, setzeNeu] = useState<string | null>(null);
  if (!w.brigaden.length) return null;
  const ids = w.brigaden.map(([n]) => n).filter((n) => gewaehlt.has(n));
  const vonHand = w.brigaden.some(([n, t]) => gewaehlt.has(n) && t[T.hand]);
  const alle = ids.length === w.brigaden.length;
  const zeile = (t: number[]) => {
    const l: string[] = [];
    if (t[T.bereit]) l.push(`in Ausbildung, noch ${Math.max(1, Math.ceil(((t[T.bereit] as number) - a.zeit.stunde) / 24))} Tage`);
    else if (t[T.lage] === 2) l.push(`auf See nach ${wo(k, t[T.ziel] as number)}`);
    else if (t[T.lage] === 1) l.push("weicht zurück");
    else if (t[T.kampf]) l.push("im Gefecht");
    else if ((t[T.ziel] as number) >= 0) l.push(`unterwegs nach ${wo(k, t[T.ziel] as number)}`);
    if (t[T.hand]) l.push("von Hand geführt");
    return `${t[T.lage] === 2 ? "" : wo(k, t[T.ort] as number)}${l.length ? `${t[T.lage] === 2 ? "" : ", "}${l.join(", ")}` : ""}`;
  };
  return (
    <section>
      <div className="regler">
        <h3>Brigaden</h3>
        <button type="button" className="textknopf" onClick={() => setze(new Set(alle ? [] : w.brigaden.map(([n]) => n)))}>
          {alle ? "Keine wählen" : "Alle wählen"}
        </button>
      </div>
      {ids.length > 0 && (
        <div className="auswahl">
          <p>
            <strong>{brigaden(ids.length)}</strong> gewählt
          </p>
          <div className="reihe">
            <Knopf art="haupt" tu={() => s.frage({ art: "marsch", brigaden: ids, armee: id })}>
              Verlegen
            </Knopf>
            {vonHand && (
              <Knopf tu={() => welt.tu({ typ: "brigade.freigeben", brigaden: ids }, "Der General führt sie wieder.")}>General führt</Knopf>
            )}
            {neu === null && <Knopf tu={() => setzeNeu(`${Object.keys(a.armeen).length + 1}. Armee`)}>Neue Armee</Knopf>}
          </div>
          {neu !== null && (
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
          <Auswahl
            name="Armee wechseln"
            wert={id}
            werte={[[0, "ohne Armee"], ...armeeListe(s)]}
            setze={async (armee) => {
              if ((await welt.tu({ typ: "brigade.zuteilen", brigaden: ids, armee }, "Neu zugeteilt.")).ok) setze(new Set());
            }}
          />
          <Auswahl
            name="Umrüsten auf"
            wert={0}
            werte={[[0, "wählen"], ...h.vorlagen.map((v) => [v.id, v.name] as const)]}
            setze={(vorlage) => vorlage && welt.tu({ typ: "brigade.umruesten", brigaden: ids, vorlage }, "Wird umgerüstet.")}
          />
          <Bestaetigen
            knopf="Brigaden auflösen"
            frage={`${brigaden(ids.length)} auflösen? Leute und Gerät kommen in Reserve und Lager.`}
            ja="Ja, auflösen"
            tu={async () => {
              if ((await welt.tu({ typ: "brigade.aufloesen", brigaden: ids }, "Aufgelöst.")).ok) setze(new Set());
            }}
          />
        </div>
      )}
      <ul className="brigaden">
        {w.brigaden.map(([n, t]) => (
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
                <strong>{h.vorlagen.find((v) => v.id === t[T.vorlage])?.name ?? "Brigade"}</strong>
                <em>{zeile(t)}</em>
              </span>
              <meter min={0} max={100} low={30} high={60} optimum={100} value={t[T.orga]} aria-label={`Kampffähigkeit ${t[T.orga]} %`} />
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
