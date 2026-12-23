/** Alles vor dem Spiel: Partie anlegen, per Einladung beitreten, Gerät wechseln. */
import { type FormEvent, type ReactNode, useId, useState } from "react";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import { sende } from "./api.ts";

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

export function Anmeldung({ status, abgemeldet }: { status: StatusAntwort; abgemeldet: boolean }) {
  const [art, setzeArt] = useState<"neu" | "geraet">("neu");
  const [code, setzeCode] = useState(ausLink);
  const [ausEinladung] = useState(() => !!ausLink());
  const [name, setzeName] = useState("");
  const [schluessel, setzeSchluessel] = useState("");
  const [fehler, setzeFehler] = useState("");
  const [warte, setzeWarte] = useState(false);
  const anlegen = !status.partie;

  const ab = async (e: FormEvent) => {
    e.preventDefault();
    setzeWarte(true);
    setzeFehler("");
    const r =
      art === "geraet"
        ? await sende("geraet", { code })
        : anlegen
          ? await sende("partie", { schluessel, name })
          : await sende("beitreten", { code, name });
    if (r.ok) neuLaden();
    else {
      setzeFehler(r.fehler);
      setzeWarte(false);
    }
  };
  const eingabe = (id: string, wert: string, setze: (x: string) => void, mehr: React.ComponentProps<"input">) => (
    <input id={id} value={wert} onChange={(e) => setze(e.target.value)} required {...mehr} />
  );

  return (
    <main className="tor">
      <div className="schein">
        <header>
          <h1>Weltlage</h1>
          <p>
            {anlegen
              ? "Lege die Partie an, dann kannst du Freunde einladen."
              : "Eine Partie läuft. Sag, wie du heißt, und such dir danach auf der Karte einen Staat aus."}
          </p>
          {abgemeldet && <p className="hinweiszeile">Du bist auf diesem Gerät abgemeldet.</p>}
        </header>
        <form onSubmit={ab}>
          {art === "geraet" ? (
            <Zeile
              name="Gerätecode"
              hilfe="Auf dem alten Gerät unter Einstellungen, „Weiteres Gerät“. Er gilt zehn Minuten und nur einmal."
            >
              {(id) => eingabe(id, code, setzeCode, { className: "code", autoComplete: "one-time-code", autoCapitalize: "characters" })}
            </Zeile>
          ) : (
            <>
              {anlegen && (
                <Zeile name="Einrichtungsschlüssel" hilfe="Legst du beim Veröffentlichen fest. Wer die Partie anlegt, leitet sie.">
                  {(id) => eingabe(id, schluessel, setzeSchluessel, { type: "password", autoComplete: "off" })}
                </Zeile>
              )}
              {!anlegen && !ausEinladung && (
                <Zeile name="Einladungscode" hilfe="Steht im Link, den dir jemand geschickt hat.">
                  {(id) => eingabe(id, code, setzeCode, { className: "code", autoComplete: "off" })}
                </Zeile>
              )}
              <Zeile name="Dein Name im Spiel">
                {(id) => eingabe(id, name, setzeName, { minLength: 2, maxLength: 24, autoComplete: "nickname" })}
              </Zeile>
            </>
          )}
          {fehler && (
            <p className="fehler" role="alert">
              {fehler}
            </p>
          )}
          <button type="submit" className="knopf haupt voll" disabled={warte}>
            {art === "geraet" ? "Auf diesem Gerät weiterspielen" : anlegen ? "Partie anlegen" : "Beitreten"}
          </button>
          {status.partie && (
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
