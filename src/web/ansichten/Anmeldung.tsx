/** Alles vor dem Spiel: Welt gründen, per Einladung beitreten, Gerät wechseln. */
import { type FormEvent, type ReactNode, useId, useState } from "react";
import type { StatusAntwort } from "../../shared/nachrichten.ts";
import { sende } from "../api.ts";
import { geld, prozent } from "../format.ts";

type Herkunft = "erbe" | "oekonom";
const ausLink = () => new URLSearchParams(location.hash.slice(1)).get("einladung") ?? "";
const neuLaden = () => {
  history.replaceState(null, "", "/");
  location.reload();
};

function Zeile({ name, hilfe, children }: { name: string; hilfe?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="feld">
      <label htmlFor={id}>{name}</label>
      {children(id)}
      {hilfe && <p className="leise">{hilfe}</p>}
    </div>
  );
}
function Herkunftswahl({ wert, setze, s }: { wert: Herkunft; setze: (h: Herkunft) => void; s: StatusAntwort }) {
  const l: [Herkunft, string, string][] = [
    [
      "erbe",
      "Du hast geerbt",
      `${geld(s.startkapital * 100 * (1 + s.erbeZusatz))} Startkapital statt ${geld(s.startkapital * 100)}. Nur für die erste Firma.`,
    ],
    [
      "oekonom",
      "Du bist vom Fach",
      `${geld(s.startkapital * 100)} Startkapital. Dafür siehst du genaue Marktanteile und bekommst Gutachten zu Preis und Nachfrage, auf etwa ${prozent(s.oekonomFehler)} genau.`,
    ],
  ];
  return (
    <fieldset className="wahl">
      <legend>Wo kommst du her?</legend>
      {l.map(([k, t, b]) => (
        <label key={k}>
          <input type="radio" name="herkunft" checked={wert === k} onChange={() => setze(k)} />
          <span>
            <strong>{t}</strong>
            {b}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function Anmeldung({ status, abgemeldet }: { status: StatusAntwort; abgemeldet: boolean }) {
  const [art, setzeArt] = useState<"neu" | "geraet">("neu");
  const [code, setzeCode] = useState(ausLink);
  const [ausEinladung] = useState(() => !!ausLink());
  const [name, setzeName] = useState("");
  const [herkunft, setzeHerkunft] = useState<Herkunft>("erbe");
  const [schluessel, setzeSchluessel] = useState("");
  const [anzahl, setzeAnzahl] = useState("6");
  const [fehler, setzeFehler] = useState("");
  const [warte, setzeWarte] = useState(false);
  const gruenden = !status.welt;

  const ab = async (e: FormEvent) => {
    e.preventDefault();
    setzeWarte(true);
    setzeFehler("");
    const r =
      art === "geraet"
        ? await sende("geraet", { code })
        : gruenden
          ? await sende("welt", { schluessel, name, herkunft, spieler: Number(anzahl) })
          : await sende("beitreten", { code, name, herkunft });
    if (r.ok) neuLaden();
    else {
      setzeFehler(r.fehler);
      setzeWarte(false);
    }
  };

  return (
    <main className="tor">
      <div className="schein">
        <header>
          <h1>Die Republik</h1>
          <p>
            {gruenden
              ? `${status.land} gibt es noch nicht. Gründe das Land, dann kannst du Freunde einladen.`
              : `${status.land} läuft Tag und Nacht. Du eröffnest eine Firma, setzt Preise und Löhne und handelst mit deinen Freunden.`}
          </p>
          {abgemeldet && <p className="hinweiszeile">Du bist auf diesem Gerät abgemeldet.</p>}
        </header>
        <form onSubmit={ab}>
          {art === "geraet" ? (
            <Zeile
              name="Gerätecode"
              hilfe="Auf dem alten Gerät unter Einstellungen, „Weiteres Gerät“. Der Code gilt zehn Minuten und nur einmal."
            >
              {(id) => (
                <input
                  id={id}
                  className="code"
                  value={code}
                  onChange={(e) => setzeCode(e.target.value)}
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  required
                />
              )}
            </Zeile>
          ) : (
            <>
              {gruenden && (
                <Zeile
                  name="Einrichtungsschlüssel"
                  hilfe="Den hast du beim Veröffentlichen selbst festgelegt. Wer die Welt gründet, verwaltet sie."
                >
                  {(id) => (
                    <input
                      id={id}
                      type="password"
                      value={schluessel}
                      onChange={(e) => setzeSchluessel(e.target.value)}
                      autoComplete="off"
                      required
                    />
                  )}
                </Zeile>
              )}
              {!gruenden && !ausEinladung && (
                <Zeile name="Einladungscode" hilfe="Steht im Link, den dir jemand geschickt hat.">
                  {(id) => (
                    <input id={id} className="code" value={code} onChange={(e) => setzeCode(e.target.value)} autoComplete="off" required />
                  )}
                </Zeile>
              )}
              <Zeile name="Dein Name im Spiel">
                {(id) => (
                  <input
                    id={id}
                    value={name}
                    onChange={(e) => setzeName(e.target.value)}
                    minLength={2}
                    maxLength={24}
                    autoComplete="nickname"
                    required
                  />
                )}
              </Zeile>
              {gruenden && (
                <Zeile
                  name="Wie viele spielen etwa mit?"
                  hilfe="Danach richtet sich, wie groß das Land wird. Später können trotzdem mehr oder weniger mitspielen."
                >
                  {(id) => (
                    <input id={id} type="number" min={1} max={50} value={anzahl} onChange={(e) => setzeAnzahl(e.target.value)} required />
                  )}
                </Zeile>
              )}
              <Herkunftswahl wert={herkunft} setze={setzeHerkunft} s={status} />
            </>
          )}
          {fehler && (
            <p className="fehler" role="alert">
              {fehler}
            </p>
          )}
          <button type="submit" className="knopf haupt voll" disabled={warte}>
            {art === "geraet" ? "Auf diesem Gerät weiterspielen" : gruenden ? "Land gründen" : "Einreisen"}
          </button>
          {status.welt && (
            <button
              type="button"
              className="textknopf"
              onClick={() => {
                setzeArt(art === "neu" ? "geraet" : "neu");
                setzeCode(art === "neu" ? "" : ausLink());
                setzeFehler("");
              }}
            >
              {art === "neu" ? "Ich spiele schon und will das Gerät wechseln" : "Ich bin neu hier"}
            </button>
          )}
        </form>
      </div>
    </main>
  );
}
