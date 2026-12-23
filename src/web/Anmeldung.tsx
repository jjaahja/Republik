/** Alles vor dem ersten Spiel auf einem Gerät: einrichten, per Einladung beitreten, Gerät wechseln. */
import { type FormEvent, type ReactNode, useId, useState } from "react";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import { sende } from "./api.ts";
import { ausApp, zurApp } from "./huelle.ts";

/** Einladungscode aus dem Link, nach der Benutzung verschwindet er aus der Adresse */
export const ausLink = () => new URLSearchParams(location.hash.slice(1)).get("einladung") ?? "";
export const linkBenutzt = () => history.replaceState(null, "", "/");

export function Zeile({ name, hilfe, children }: { name: string; hilfe?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="feld">
      <label htmlFor={id}>{name}</label>
      {children(id)}
      {hilfe && <p className="leise">{hilfe}</p>}
    </div>
  );
}

type Weg = "einladung" | "geraet" | "schluessel";
const KNOPF: Record<Weg, string> = {
  einladung: "Beitreten",
  geraet: "Auf diesem Gerät weiterspielen",
  schluessel: "Weiter",
};
const ANDERS: Record<Weg, string> = {
  einladung: "Ich bin eingeladen",
  geraet: "Ich spiele schon und will das Gerät wechseln",
  schluessel: "Ich habe den Einrichtungsschlüssel",
};

export function Anmeldung({ status, fertig }: { status: StatusAntwort; fertig: (partie: string | null) => unknown }) {
  const [ausEinladung] = useState(() => !!ausLink());
  const [weg, setzeWeg] = useState<Weg>(status.eingerichtet || ausEinladung ? "einladung" : "schluessel");
  const [code, setzeCode] = useState(ausLink);
  const [name, setzeName] = useState("");
  const [schluessel, setzeSchluessel] = useState("");
  const [fehler, setzeFehler] = useState("");
  const [warte, setzeWarte] = useState(false);

  const ab = async (e: FormEvent) => {
    e.preventDefault();
    setzeWarte(true);
    setzeFehler("");
    const r =
      weg === "geraet"
        ? await sende<{ partie?: string }>("geraet", { code })
        : weg === "schluessel"
          ? await sende<{ partie?: string }>("konto", { schluessel, name })
          : await sende<{ partie?: string }>("beitreten", { code, name });
    if (r.ok) {
      linkBenutzt();
      await fertig(r.d.partie ?? null);
    } else {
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
            {weg === "schluessel"
              ? "Richte dein Konto ein. Danach legst du Partien an und lädst Freunde ein."
              : weg === "geraet"
                ? "Hol dein Konto auf dieses Gerät."
                : "Sag, wie du heißt, und such dir danach auf der Karte einen Staat aus."}
          </p>
        </header>
        <form onSubmit={ab}>
          {weg === "geraet" && (
            <Zeile
              name="Gerätecode"
              hilfe="Auf dem alten Gerät unter Einstellungen, „Weiteres Gerät“. Er gilt zehn Minuten und nur einmal."
            >
              {(id) => eingabe(id, code, setzeCode, { className: "code", autoComplete: "one-time-code", autoCapitalize: "characters" })}
            </Zeile>
          )}
          {weg === "schluessel" && (
            <Zeile name="Einrichtungsschlüssel" hilfe="Legt fest, wer den Server betreibt.">
              {(id) => eingabe(id, schluessel, setzeSchluessel, { type: "password", autoComplete: "off" })}
            </Zeile>
          )}
          {weg === "einladung" && !ausEinladung && (
            <Zeile name="Einladungscode" hilfe="Steht im Link, den dir jemand geschickt hat.">
              {(id) => eingabe(id, code, setzeCode, { className: "code", autoComplete: "off" })}
            </Zeile>
          )}
          {weg !== "geraet" && (
            <Zeile name="Dein Name im Spiel">
              {(id) => eingabe(id, name, setzeName, { minLength: 2, maxLength: 24, autoComplete: "nickname" })}
            </Zeile>
          )}
          {fehler && (
            <p className="fehler" role="alert">
              {fehler}
            </p>
          )}
          <button type="submit" className="knopf haupt voll" disabled={warte}>
            {KNOPF[weg]}
          </button>
          {status.eingerichtet && (
            <div className="andere">
              {(["einladung", "geraet", "schluessel"] as const)
                .filter((x) => x !== weg)
                .map((x) => (
                  <button
                    key={x}
                    type="button"
                    className="textknopf"
                    onClick={() => {
                      setzeWeg(x);
                      setzeCode(x === "einladung" ? ausLink() : "");
                      setzeFehler("");
                    }}
                  >
                    {ANDERS[x]}
                  </button>
                ))}
            </div>
          )}
          {ausApp() && (
            <button type="button" className="textknopf" onClick={zurApp}>
              Zurück zur Partie gegen die KI
            </button>
          )}
        </form>
      </div>
    </main>
  );
}
