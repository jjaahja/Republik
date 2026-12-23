import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { AdminStatus } from "../../shared/nachrichten.ts";
import { sende } from "../api.ts";
import { prozent, vor, zahl } from "../format.ts";
import { useSpiel } from "../kontext.ts";
import { Blatt, Knopf, Schalter } from "../teile.tsx";
import { welt } from "../welt.ts";
import { Einladen } from "./Leute.tsx";

export function Einstellungen() {
  const { a, server, zeig, ruhig, setzeRuhig } = useSpiel();
  const [code, setzeCode] = useState<string | null>(null);
  return (
    <Blatt titel="Einstellungen" zu={() => zeig(null)}>
      <section>
        <h3>Darstellung</h3>
        <Schalter an={ruhig} setze={setzeRuhig} text="Ruhige Stadt" />
        <p className="leise">Keine Bewegung und gröberes Bild. Schont Akku und schwache Geräte.</p>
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
          Du spielst als {a.ich.name}. Nach dem Abmelden kommst du nur mit einem Gerätecode wieder hinein, also erzeuge ihn vorher auf einem
          anderen Gerät.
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
      {server.admin && <Verwaltung />}
    </Blatt>
  );
}
function Bestaetigen({ knopf, frage, tu }: { knopf: string; frage: string; tu: () => unknown }) {
  const [auf, setze] = useState(false);
  if (!auf)
    return (
      <Knopf art="gefahr" tu={() => setze(true)}>
        {knopf}
      </Knopf>
    );
  return (
    <div className="frage">
      <p>{frage}</p>
      <div className="reihe">
        <Knopf
          art="gefahr"
          tu={async () => {
            await tu();
            setze(false);
          }}
        >
          Ja, {knopf.toLowerCase()}
        </Knopf>
        <Knopf art="leise" tu={() => setze(false)}>
          Doch nicht
        </Knopf>
      </div>
    </div>
  );
}

function Wert({ n, children }: { n: string; children: ReactNode }) {
  return (
    <div>
      <dt>{n}</dt>
      <dd>{children}</dd>
    </div>
  );
}
/** Nur für die Person, die die Welt gegründet hat. Der Server prüft das bei jedem Aufruf selbst. */
function Verwaltung() {
  const [s, setze] = useState<AdminStatus | null>(null);
  const lade = useCallback(async () => {
    const r = await fetch("/api/admin").catch(() => null);
    if (r?.ok) setze((await r.json()) as AdminStatus);
  }, []);
  useEffect(() => {
    void lade();
    const t = setInterval(lade, 15_000);
    return () => clearInterval(t);
  }, [lade]);
  const tu = async (d: Record<string, unknown>, gut: string) => {
    const r = await sende("admin", d);
    welt.hinweis(r.ok ? gut : r.fehler, r.ok);
    await lade();
  };
  if (!s) return null;
  return (
    <section className="verwaltung">
      <h2>Welt verwalten</h2>
      <Einladen key={s.einladung} />
      <Bestaetigen
        knopf="Einladung erneuern"
        frage="Der alte Link funktioniert danach nicht mehr. Wer schon spielt, bleibt drin."
        tu={() => tu({ typ: "einladungNeu" }, "Neue Einladung erstellt.")}
      />
      <h3>Zustand</h3>
      {s.zeilenWarnung && (
        <p className="hinweiszeile">
          Das Tageslimit für Schreibvorgänge ist bald erreicht. Ist es voll, bleibt die Welt bis Mitternacht UTC stehen und holt danach auf.
        </p>
      )}
      {s.letzterFehler && <p className="fehler">Letzter Fehler: {s.letzterFehler}</p>}
      <dl className="werte">
        <Wert n="Schreibzeilen heute">
          {zahl(s.zeilenHeute)} <small>{prozent(s.zeilenHeute / s.zeilenLimit, 1)} des Limits</small>
        </Wert>
        <Wert n="Größe der Welt">
          {zahl(s.zustandKb)} KB <small>Datenbank {zahl(s.dbKb)} KB</small>
        </Wert>
        <Wert n="Rückstand">{s.rueckstandTicks ? `${s.rueckstandTicks} Schritte` : "keiner"}</Wert>
        <Wert n="Tempo">
          {zahl(s.tempo)} <small>Spielmonate am Tag</small>
        </Wert>
      </dl>
      <label className="regler">
        <span>Tempo ändern</span>
        <select value={s.tempo} onChange={(e) => tu({ typ: "tempo", tempo: Number(e.target.value) }, "Tempo geändert.")}>
          {[...new Set([1, 3, 6, 12, 24, s.tempo])]
            .sort((x, y) => x - y)
            .map((t) => (
              <option key={t} value={t}>
                {zahl(t)} Monate am Tag{t === s.tempoStandard ? " (Standard)" : ""}
              </option>
            ))}
        </select>
      </label>
      <div className="reihe">
        {s.pausiert ? (
          <Knopf art="haupt" tu={() => tu({ typ: "weiter" }, "Die Welt läuft weiter.")}>
            Welt fortsetzen
          </Knopf>
        ) : (
          <Knopf tu={() => tu({ typ: "pause" }, "Die Welt steht.")}>Welt anhalten</Knopf>
        )}
        <Knopf tu={() => tu({ typ: "sichern" }, "Gesichert.")}>Jetzt sichern</Knopf>
      </div>
      <h3>Sicherungen</h3>
      <ul className="liste">
        {s.sicherungen.map((x) => (
          <li key={x.tag}>
            <div>
              <strong>{x.tag}</strong>
              <a href={`/api/admin/sicherung?tag=${encodeURIComponent(x.tag)}`} download>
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
      <h3>Spieler</h3>
      <ul className="liste">
        {s.spieler.map((p) => (
          <li key={p.id}>
            <div>
              <strong>{p.name}</strong>
              <span>
                {p.firma ?? "ohne Firma"}, {p.online ? "online" : `zuletzt ${vor(welt.jetzt() - p.zuletztAktiv)}`}
              </span>
            </div>
            <Bestaetigen
              knopf="Entfernen"
              frage={`${p.name} verliert Zugang und Vermögen. Die Firma läuft als KI-Firma weiter.`}
              tu={() => tu({ typ: "entfernen", id: p.id }, `${p.name} wurde entfernt.`)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
