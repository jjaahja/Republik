/** Suche, Leute mit Chat, Einstellungen. */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { breite, type Karte, laenge } from "../shared/karte.ts";
import type { AdminStatus, ServerStand } from "../shared/nachrichten.ts";
import type { Ansicht } from "../sim/index.ts";
import { einladungslink, sende, teile } from "./api.ts";
import { prozent, zahl } from "./format.ts";
import { APP, letzterServer, serverAdresse, zumServer } from "./huelle.ts";
import { Bestaetigen, Blatt, Knopf, PROBE, Schalter, Wert, Zeichen } from "./teile.tsx";
import type { Lehre } from "./Spiel.tsx";
import { useLage, welt } from "./welt.ts";

// ---------- Suche ----------

export type Ziel = { art: "staat"; nr: number } | { art: "ort"; b: number; l: number } | { art: "see"; nr: number };
const einfach = (s: string) =>
  s
    .toLocaleLowerCase("de")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function Suche({ karte, waehle, zu }: { karte: Karte; waehle: (z: Ziel) => void; zu: () => void }) {
  const [text, setze] = useState("");
  const alle = useMemo(() => {
    const l: { name: string; zusatz: string; such: string; rang: number; ziel: Ziel }[] = [];
    karte.staaten.forEach((s, nr) => {
      l.push({ name: s.name, zusatz: "Staat", such: einfach(s.name), rang: 3e9 + s.bev, ziel: { art: "staat", nr } });
    });
    const mitte = new Map<number, number>();
    for (let i = 0; i < karte.n; i++) {
      const r = karte.region[i] as number;
      const m = mitte.get(r);
      if (m === undefined || (karte.bev[i] as number) > (karte.bev[m] as number)) mitte.set(r, i);
    }
    karte.regionen.forEach((r, nr) => {
      const i = mitte.get(nr);
      if (i !== undefined)
        l.push({
          name: r.name,
          zusatz: `Region, ${karte.staaten[r.staat]?.name}`,
          such: einfach(r.name),
          rang: r.bev / 4,
          ziel: { art: "ort", b: breite(karte, i), l: laenge(karte, i) },
        });
    });
    for (const o of karte.orte)
      l.push({
        name: o.name,
        zusatz: o.haupt ? "Hauptstadt" : "Stadt",
        such: einfach(o.name),
        rang: o.bev,
        ziel: { art: "ort", b: o.b, l: o.l },
      });
    karte.seezonen.forEach((z, nr) => {
      l.push({ name: z.name, zusatz: "Seezone", such: einfach(z.name), rang: z.gross, ziel: { art: "see", nr } });
    });
    return l.sort((a, b) => b.rang - a.rang);
  }, [karte]);
  const q = einfach(text.trim());
  const treffer = (
    q
      ? [...alle.filter((x) => x.such.startsWith(q)), ...alle.filter((x) => !x.such.startsWith(q) && x.such.includes(q))]
      : alle.filter((x) => x.ziel.art === "staat")
  ).slice(0, 40);
  return (
    <Blatt titel="Suche" zu={zu}>
      <form
        className="feld"
        onSubmit={(e) => {
          e.preventDefault();
          if (treffer[0]) waehle(treffer[0].ziel);
        }}
      >
        <input
          type="search"
          aria-label="Staat, Stadt oder Meer"
          placeholder="Staat, Stadt oder Meer"
          value={text}
          onChange={(e) => setze(e.target.value)}
          autoComplete="off"
          // biome-ignore lint/a11y/noAutofocus: Der Dialog besteht nur aus diesem Feld
          autoFocus
        />
      </form>
      <ul className="treffer">
        {treffer.map((x) => (
          <li key={`${x.name}/${x.zusatz}/${JSON.stringify(x.ziel)}`}>
            <button type="button" onClick={() => waehle(x.ziel)}>
              <strong>{x.name}</strong>
              <span>{x.zusatz}</span>
            </button>
          </li>
        ))}
        {!treffer.length && <li className="leise">Nichts gefunden. Städte sind ab 400.000 Einwohnern verzeichnet.</li>}
      </ul>
    </Blatt>
  );
}

// ---------- Leute ----------

export function Leute(p: { a: Ansicht; server: ServerStand; karte: Karte | null; geheZu: (staat: string) => void; zu: () => void }) {
  const { a, server, karte } = p;
  const online = new Set(server.online);
  const [partner, setzePartner] = useState<string | null>(null);
  return (
    <Blatt titel="Leute" zu={p.zu}>
      <ul className="leute">
        {a.spieler.map((s) => {
          const st = karte?.staaten.find((x) => x.id === s.staat);
          return (
            <li key={s.id}>
              <i className={online.has(s.id) ? "da" : ""} />
              <div>
                <strong>{s.id === a.ich.id ? `${s.name} (du)` : s.name}</strong>
                <span>{online.has(s.id) ? "online" : "nicht da"}</span>
              </div>
              {st ? (
                <button type="button" className="textknopf" onClick={() => p.geheZu(st.id)}>
                  {st.name}
                </button>
              ) : (
                <span className="leise">noch ohne Staat</span>
              )}
            </li>
          );
        })}
      </ul>
      {server.admin && <Einladen />}
      <Chat a={a} partner={partner} setzePartner={setzePartner} />
    </Blatt>
  );
}
function Chat({ a, partner, setzePartner }: { a: Ansicht; partner: string | null; setzePartner: (x: string | null) => void }) {
  const { chat } = useLage();
  const [text, setze] = useState("");
  const liste = useRef<HTMLOListElement>(null);
  const id = useId();
  const ich = a.ich.id;
  const l = chat.filter((c) => (partner ? (c.an === partner && c.von === ich) || (c.von === partner && c.an === ich) : c.an === null));
  const letzte = l.at(-1)?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: bei neuer Zeile oder anderem Partner ans Ende
  useEffect(() => {
    // Nichts zurückgeben: scrollTo liefert in neuen Browsern ein Promise, das React für eine Aufräumfunktion hielte
    liste.current?.scrollTo({ top: liste.current.scrollHeight });
  }, [letzte, partner]);
  const p = a.spieler.find((x) => x.id === partner);
  return (
    <section className="chat">
      <div className="regler">
        <label htmlFor={id}>
          <h3>Gespräch</h3>
        </label>
        <select id={id} value={partner ?? ""} onChange={(e) => setzePartner(e.target.value || null)}>
          <option value="">Mit allen</option>
          {a.spieler
            .filter((x) => x.id !== ich)
            .map((x) => (
              <option key={x.id} value={x.id}>
                Nur mit {x.name}
              </option>
            ))}
        </select>
      </div>
      <ol className="zeilen" aria-live="polite" ref={liste}>
        {l.map((c) => (
          <li key={c.id} className={c.von === ich ? "ich" : ""}>
            <strong>{c.von === ich ? "Du" : c.name}</strong>
            <time>{new Date(c.zeit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</time>
            <p>{c.text}</p>
          </li>
        ))}
        {!l.length && (
          <li className="leise">{p ? `Schreib ${p.name}. Nur ihr beide könnt das lesen.` : "Noch hat niemand etwas geschrieben."}</li>
        )}
      </ol>
      <form
        className="schreiben"
        onSubmit={async (e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t) return;
          setze("");
          if (!(await welt.schreibe(partner, t)).ok) setze(t);
        }}
      >
        <input
          aria-label="Nachricht"
          value={text}
          maxLength={400}
          onChange={(e) => setze(e.target.value)}
          placeholder={p ? `Nachricht an ${p.name}` : "Nachricht an alle"}
          autoComplete="off"
        />
        <button type="submit" className="rund" aria-label="Senden" disabled={!text.trim()}>
          <Zeichen n="senden" />
        </button>
      </form>
    </section>
  );
}
function Einladen() {
  const [code, setze] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/api/${welt.pfad("admin")}`)
      .then((r) => r.json() as Promise<AdminStatus>)
      .then(
        (d) => setze(d.einladung ?? null),
        () => {},
      );
  }, []);
  if (!code) return null;
  const link = einladungslink(code);
  return (
    <section className="einladung">
      <h3>Freunde einladen</h3>
      <p className="link">{link}</p>
      <Knopf
        tu={async () => {
          const r = await teile(link);
          if (r === "kopiert") welt.hinweis("Link kopiert.");
          if (r === "nichts") welt.hinweis("Kopieren ging nicht. Markiere den Link von Hand.", false);
        }}
      >
        Link teilen
      </Knopf>
    </section>
  );
}

/** Nur in der App: öffnet den Server im selben Fenster */
function MitFreunden() {
  const [text, setze] = useState(letzterServer);
  const [fehler, setzeFehler] = useState(false);
  const id = useId();
  return (
    <section>
      <h3>Mit Freunden spielen</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const u = serverAdresse(text);
          if (u) zumServer(u);
          else setzeFehler(true);
        }}
      >
        <div className="feld">
          <label htmlFor={id}>Einladungslink oder Adresse des Servers</label>
          <input
            id={id}
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            required
            value={text}
            onChange={(e) => {
              setze(e.target.value);
              setzeFehler(false);
            }}
          />
          {fehler ? (
            <p className="fehler" role="alert">
              Das ist keine gültige Adresse. Sie beginnt mit https://.
            </p>
          ) : (
            <p className="leise">Deine Partie gegen die KI bleibt auf diesem Gerät gespeichert.</p>
          )}
        </div>
        <button type="submit" className="knopf">
          Server öffnen
        </button>
      </form>
    </section>
  );
}

// ---------- Einstellungen ----------

export function Einstellungen(p: {
  a: Ansicht;
  server: ServerStand;
  karte: Karte | null;
  ruhig: boolean;
  setzeRuhig: (x: boolean) => void;
  zurListe: () => void;
  lerne: () => void;
  lehre: Lehre | undefined;
  zu: () => void;
}) {
  const [code, setzeCode] = useState<string | null>(null);
  const [atom, setzeAtom] = useState(p.a.welt.atom);
  return (
    <Blatt titel="Einstellungen" zu={p.zu}>
      <Schalter an={p.ruhig} setze={p.setzeRuhig} text="Kamera ohne Schwung und Flug" />
      {p.a.heer && !p.a.heer.kapituliert && (
        <section>
          <h3>Abwesenheit</h3>
          <Schalter
            an={p.a.heer.vertretung}
            setze={(an) => welt.tu({ typ: "vertretung", an })}
            text="Der Generalstab führt den Staat, bis ich zurück bin"
          />
        </section>
      )}
      <section>
        <h3>Einführung</h3>
        {p.lehre ? (
          <div className="reihe">
            <Knopf tu={p.lehre.nochmal}>Von vorn beginnen</Knopf>
            <Knopf tu={p.lehre.ende}>Einführung beenden</Knopf>
          </div>
        ) : (
          <>
            <p>Acht Schritte in einer eigenen kleinen Partie, rund zehn Minuten. Diese hier bleibt, wie sie ist.</p>
            <Knopf tu={p.lerne}>Einführung spielen</Knopf>
          </>
        )}
      </section>
      <section>
        <h3>So geht es</h3>
        <ol className="anleitung">
          <li>
            Staat auf der Karte antippen und führen. Seine Armeen stehen schon da, sein Generalstab kümmert sich um Rüstung und Nachschub.
          </li>
          <li>Armee antippen, Angriffsziel setzen, den Plan reifen lassen, dann angreifen. Sie hält sonst von selbst ihre Front.</li>
          <li>Kein Krieg? Fremden Staat antippen und Krieg erklären. Seine Verbündeten stehen ihm bei, also vorher eigene suchen.</li>
          <li>Rot gerahmte Zeichen kämpfen gerade. Eine Tilde vor der Zahl heißt: geschätzt.</li>
        </ol>
      </section>
      {APP && !p.lehre && <MitFreunden />}
      {PROBE && !p.lehre && (
        <section>
          <h3>{APP ? "Partie gegen die KI" : "Probepartie"}</h3>
          <Schalter an={atom} setze={setzeAtom} text="Nächste Partie mit Atomwaffen" />
          <Bestaetigen
            knopf="Von vorn beginnen"
            frage={`Der jetzige Stand geht verloren. Er liegt nur ${APP ? "auf diesem Gerät" : "in diesem Browser"}.`}
            tu={async () => {
              await sende("neu", { atom });
              p.zu();
            }}
          />
        </section>
      )}
      {!PROBE && !p.lehre && (
        <>
          <section>
            <h3>{p.server.partie}</h3>
            <div className="reihe">
              <Knopf tu={p.zurListe}>Zu meinen Partien</Knopf>
              {!p.server.admin && (
                <Bestaetigen
                  knopf="Partie verlassen"
                  frage="Dein Staat wird dann von der KI geführt. Zurück kommst du nur mit einer Einladung."
                  tu={async () => {
                    const r = await sende(welt.pfad("verlassen"));
                    if (!r.ok) welt.hinweis(r.fehler, false);
                  }}
                />
              )}
            </div>
          </section>
          <section>
            <h3>Weiteres Gerät</h3>
            {code ? (
              <>
                <p className="codeanzeige">{code}</p>
                <p>
                  Öffne auf dem anderen Gerät {location.host}, wähle „Ich spiele schon“ und gib den Code ein. Er gilt zehn Minuten und nur
                  einmal.
                </p>
              </>
            ) : (
              <Knopf
                tu={async () => {
                  const r = await sende<{ code: string }>("geraetecode");
                  if (r.ok) setzeCode(r.d.code);
                  else welt.hinweis(r.fehler, false);
                }}
              >
                Code erzeugen
              </Knopf>
            )}
          </section>
          <section>
            <h3>Abmelden</h3>
            <p>
              Du spielst als {p.a.ich.name}. Nach dem Abmelden kommst du nur mit einem Gerätecode von einem anderen Gerät wieder hinein.
            </p>
            <Bestaetigen
              knopf="Abmelden"
              frage="Hast du noch ein anderes angemeldetes Gerät? Sonst ist dein Zugang verloren."
              tu={async () => {
                await sende("abmelden");
                location.reload();
              }}
            />
          </section>
        </>
      )}
      {p.server.admin && <Verwaltung a={p.a} karte={p.karte} />}
      <section>
        <h3>Quellen der Karte</h3>
        <p className="leise">
          Grenzverläufe und Zugehörigkeiten sind vereinfacht und keine politische Aussage. Alle Daten sind für das Spiel zusammengefasst und
          verändert.
        </p>
        <ul className="quellen">
          <li>Grenzen, Orte, Verkehrswege: Natural Earth</li>
          <li>Bevölkerung: Kontur, CC BY 4.0</li>
          <li>
            Bodenbedeckung: © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover
            consortium, CC BY 4.0
          </li>
          <li>Einwohner und Wirtschaftsleistung: World Bank, World Development Indicators, CC BY 4.0</li>
          <li lang="en">
            Terrain: Mapzen. ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science
            Foundation awards 1043681, 1559691, and 1542736; Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;
            Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich; Canada terrain data contains
            information licensed under the Open Government Licence – Canada; Europe terrain data produced using Copernicus data and
            information funded by the European Union - EU-DEM layers; Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric
            Administration; Mexico terrain data source: INEGI, Continental relief, 2016; New Zealand terrain data Copyright 2011 Crown
            copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved); Norway terrain data ©
            Kartverket; United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved; United
            States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
          </li>
        </ul>
      </section>
    </Blatt>
  );
}
/** Nur für die Person, die die Partie angelegt hat. Der Server prüft das bei jedem Aufruf selbst. */
function Verwaltung({ a, karte }: { a: Ansicht; karte: Karte | null }) {
  const [s, setze] = useState<AdminStatus | null>(null);
  const lade = useCallback(async () => {
    const r = await fetch(`/api/${welt.pfad("admin")}`).catch(() => null);
    if (r?.ok) setze((await r.json()) as AdminStatus);
  }, []);
  useEffect(() => {
    void lade();
    const t = setInterval(lade, 15_000);
    return () => clearInterval(t);
  }, [lade]);
  const tu = async (d: Record<string, unknown>, gut: string) => {
    const r = await sende(welt.pfad("admin"), d);
    welt.hinweis(r.ok ? gut : r.fehler, r.ok);
    await lade();
  };
  if (!s) return null;
  return (
    <section className="verwaltung">
      <h2>Partie leiten</h2>
      {s.zeilenWarnung && (
        <p className="hinweiszeile">
          Das Tageslimit für Schreibvorgänge ist bald erreicht. Ist es voll, steht die Partie bis Mitternacht UTC und holt danach auf.
        </p>
      )}
      {s.letzterFehler && <p className="fehler">Letzter Fehler: {s.letzterFehler}</p>}
      {s.art === "dauerwelt" ? (
        <>
          <div className="regler">
            <label htmlFor="tempo">Tempo</label>
            <select id="tempo" value={s.tempo} onChange={(e) => tu({ typ: "tempo", tempo: Number(e.target.value) }, "Tempo geändert.")}>
              {[...new Set([0.5, 1, 2, 4, 12, 24, s.tempo])]
                .sort((x, y) => x - y)
                .map((t) => (
                  <option key={t} value={t}>
                    {t.toLocaleString("de-DE")} {t === 1 ? "Tag" : "Tage"} je Stunde
                  </option>
                ))}
            </select>
          </div>
          <div className="reihe">
            {s.pausiert ? (
              <Knopf art="haupt" tu={() => tu({ typ: "weiter" }, "Die Partie läuft weiter.")}>
                Partie fortsetzen
              </Knopf>
            ) : (
              <Knopf tu={() => tu({ typ: "pause" }, "Die Partie steht.")}>Partie anhalten</Knopf>
            )}
          </div>
        </>
      ) : (
        <p className="leise">Am Spielabend bestimmt die Runde das Tempo gemeinsam, oben neben der Uhr.</p>
      )}
      <Knopf tu={() => tu({ typ: "sichern" }, "Gesichert.")}>Jetzt sichern</Knopf>
      <Bestaetigen
        knopf="Einladung erneuern"
        frage="Der alte Link funktioniert danach nicht mehr. Wer schon spielt, bleibt drin."
        tu={() => tu({ typ: "einladungNeu" }, "Neue Einladung erstellt.")}
      />
      <dl className="werte">
        <Wert n="Schreibzeilen heute">
          {zahl(s.zeilenHeute)} <small>{prozent(s.zeilenHeute / s.zeilenLimit, 1)} des Limits</small>
        </Wert>
        <Wert n="Datenbank">{zahl(s.dbKb)} KB</Wert>
        <Wert n="Rückstand">{s.rueckstandStunden ? `${zahl(s.rueckstandStunden)} Spielstunden` : "keiner"}</Wert>
      </dl>
      <h3>Sicherungen</h3>
      <ul className="liste">
        {s.sicherungen.map((x) => (
          <li key={x.tag}>
            <div>
              <strong>{x.tag}</strong>
              <a href={`/api/${welt.pfad("admin/sicherung")}?tag=${encodeURIComponent(x.tag)}`} download>
                Herunterladen, {zahl(x.kb)} KB
              </a>
            </div>
            <Bestaetigen
              knopf="Zurücksetzen"
              frage={`Alles, was seit ${x.tag} passiert ist, geht verloren.`}
              tu={() => tu({ typ: "wiederherstellen", tag: x.tag }, "Wiederhergestellt.")}
            />
          </li>
        ))}
        {!s.sicherungen.length && <li>Noch keine. Täglich wird automatisch gesichert.</li>}
      </ul>
      {a.spieler.length > 1 && <h3>Spieler entfernen</h3>}
      <ul className="liste">
        {a.spieler
          .filter((x) => x.id !== a.ich.id)
          .map((x) => (
            <li key={x.id}>
              <div>
                <strong>{x.name}</strong>
                <span>{karte?.staaten.find((y) => y.id === x.staat)?.name ?? "ohne Staat"}</span>
              </div>
              <Bestaetigen
                knopf="Entfernen"
                frage={`${x.name} verliert den Zugang.`}
                tu={() => tu({ typ: "entfernen", id: x.id }, `${x.name} wurde entfernt.`)}
              />
            </li>
          ))}
      </ul>
      <h3>Partie beenden</h3>
      <Bestaetigen
        knopf="Partie löschen"
        frage="Die Partie verschwindet für alle, samt Sicherungen und Gesprächen. Das lässt sich nicht rückgängig machen."
        tu={async () => {
          const r = await sende(welt.pfad("admin"), { typ: "loeschen" });
          if (!r.ok) welt.hinweis(r.fehler, false);
        }}
      />
    </section>
  );
}
