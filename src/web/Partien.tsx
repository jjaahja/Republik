/** Liste der eigenen Partien: öffnen, neu anlegen, mit Einladung beitreten. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import type { Spielart } from "../sim/index.ts";
import { ausLink, linkBenutzt, Zeile } from "./Anmeldung.tsx";
import { sende } from "./api.ts";
import { ausApp, zurApp } from "./huelle.ts";
import { Knopf, Schalter, Zeichen } from "./teile.tsx";

const tageJe = spiel.zeit.spieltageProStunde;
const ARTEN: [Spielart, string, string][] = [
  [
    "dauerwelt",
    "Dauerwelt",
    `Läuft Tag und Nacht weiter, ${tageJe === 1 ? "ein Spieltag" : `${tageJe} Spieltage`} je Stunde. Man schaut ein paar Mal am Tag vorbei.`,
  ],
  [
    "spielabend",
    "Spielabend",
    `Läuft nur, solange alle da sind, und ihr bestimmt das Tempo. ${spiel.zeit.abendTage} Spieltage, dann zählen die Punkte.`,
  ],
];
const NAME = { dauerwelt: "Dauerwelt", spielabend: "Spielabend" } as const;

export function Partien(p: {
  status: StatusAntwort;
  oeffne: (id: string) => Promise<unknown>;
  neuLaden: () => unknown;
  lerne: () => unknown;
}) {
  const { partien, konto } = p.status;
  const [neu, setzeNeu] = useState(!partien.length && !ausLink());
  const [art, setzeArt] = useState<Spielart>("spielabend");
  const [atom, setzeAtom] = useState(true);
  const [name, setzeName] = useState("");
  const [code, setzeCode] = useState(ausLink);
  const [beitritt, setzeBeitritt] = useState(() => !!ausLink());
  const [fehler, setzeFehler] = useState("");
  const los = async (pfad: string, daten: unknown) => {
    setzeFehler("");
    const r = await sende<{ partie: string }>(pfad, daten);
    if (!r.ok) {
      setzeFehler(r.fehler);
      return;
    }
    linkBenutzt();
    await p.oeffne(r.d.partie);
  };
  return (
    <main className="tor">
      <div className="schein breit">
        <header>
          <h1>Weltlage</h1>
          <p>{partien.length ? `Hallo ${konto?.name}. Wohin geht es?` : `Hallo ${konto?.name}. Leg deine erste Partie an.`}</p>
        </header>
        {partien.length > 0 && (
          <ul className="partien">
            {partien.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => p.oeffne(x.id)}>
                  <strong>{x.name}</strong>
                  <span>
                    {NAME[x.art]}
                    {x.leitung && ", du leitest"}
                  </span>
                  <Zeichen n="zurueck" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {neu && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void los("partie", { name, art, atom });
            }}
          >
            {partien.length > 0 && <h2>Neue Partie</h2>}
            <div className="arten" role="radiogroup" aria-label="Spielart">
              {ARTEN.map(([w, n, text]) => (
                <label key={w}>
                  <input type="radio" name="art" value={w} checked={art === w} onChange={() => setzeArt(w)} />
                  <strong>{n}</strong>
                  <span>{text}</span>
                </label>
              ))}
            </div>
            <div className="atomwahl">
              <Schalter an={atom} setze={setzeAtom} text="Mit Atomwaffen" />
              <p className="leise">
                {atom
                  ? "Neun Staaten haben welche. Einsetzen geht erst nach drei angekündigten Stufen, ein Gegenschlag beendet die Partie ohne Sieger."
                  : "Niemand kann damit drohen oder sie einsetzen."}{" "}
                Das lässt sich später nicht ändern.
              </p>
            </div>
            <Zeile name="Name der Partie">
              {(id) => (
                <input
                  id={id}
                  value={name}
                  required
                  minLength={2}
                  maxLength={24}
                  onChange={(e) => setzeName(e.target.value)}
                  autoComplete="off"
                />
              )}
            </Zeile>
            <button type="submit" className="knopf haupt voll">
              Partie anlegen
            </button>
          </form>
        )}
        {beitritt && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void los("beitreten", { code });
            }}
          >
            {!ausLink() && (
              <Zeile name="Einladungscode" hilfe="Steht im Link, den dir jemand geschickt hat.">
                {(id) => (
                  <input id={id} className="code" value={code} required onChange={(e) => setzeCode(e.target.value)} autoComplete="off" />
                )}
              </Zeile>
            )}
            <button type="submit" className="knopf haupt voll">
              Der eingeladenen Partie beitreten
            </button>
          </form>
        )}
        {fehler && (
          <p className="fehler" role="alert">
            {fehler}
          </p>
        )}
        <div className="reihe">
          <Knopf tu={p.lerne}>Einführung spielen</Knopf>
          {ausApp() && <Knopf tu={zurApp}>Partie gegen die KI</Knopf>}
          {!neu && (
            <Knopf
              tu={() => {
                setzeNeu(true);
                setzeBeitritt(false);
              }}
            >
              Neue Partie
            </Knopf>
          )}
          {!beitritt && (
            <Knopf
              tu={() => {
                setzeBeitritt(true);
                setzeNeu(false);
              }}
            >
              Mit Code beitreten
            </Knopf>
          )}
        </div>
      </div>
    </main>
  );
}
