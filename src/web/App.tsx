import { useCallback, useEffect, useState } from "react";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import { Anmeldung, ausLink } from "./Anmeldung.tsx";
import { ausApp, zurApp } from "./huelle.ts";
import { Partien } from "./Partien.tsx";
import { Spiel } from "./Spiel.tsx";
import { Knopf, PROBE } from "./teile.tsx";
import { type Draht, useLage, welt } from "./welt.ts";

const FACH = "partie";
/** Zuletzt offene Partie auf diesem Gerät. Ohne Speicher beginnt man bei der Liste. */
const zuletzt = () => {
  try {
    return localStorage.getItem(FACH);
  } catch {
    return null;
  }
};
const merke = (id: string | null) => {
  try {
    if (id) localStorage.setItem(FACH, id);
    else localStorage.removeItem(FACH);
  } catch {
    // siehe oben
  }
};

/** Ob die Einführung auf diesem Gerät schon angeboten wurde */
const GEFRAGT = "einfuehrung";
const neuHier = () => {
  try {
    return PROBE && !localStorage.getItem(GEFRAGT);
  } catch {
    return false;
  }
};
const merkeGefragt = () => {
  try {
    localStorage.setItem(GEFRAGT, "gefragt");
  } catch {
    // Ohne Speicher wird beim nächsten Mal wieder gefragt
  }
};

export function App() {
  const [frage, setzeFrage] = useState(neuHier);
  /** Läuft gerade die Einführung? Jeder Neubeginn bekommt eine eigene Verbindung. */
  const [lehre, setzeLehre] = useState<{ nr: number; baue: () => Draht } | null>(null);
  const [lehrfehler, setzeLehrfehler] = useState(false);
  const [status, setze] = useState<StatusAntwort | null>(null);
  const [fehler, setzeFehler] = useState(false);
  const [offen, setzeOffen] = useState<string | null>(() => (ausLink() ? null : zuletzt()));
  const raus = useLage().raus;
  const lade = useCallback(async () => {
    setzeFehler(false);
    try {
      const r = await fetch("/api/status");
      if (!r.ok) throw new Error(String(r.status));
      const neu = (await r.json()) as StatusAntwort;
      setze(neu);
      return neu;
    } catch {
      setzeFehler(true);
      return null;
    }
  }, []);
  const oeffne = useCallback((id: string | null) => {
    merke(id);
    setzeOffen(id);
  }, []);
  useEffect(() => void lade(), [lade]);
  // Abgemeldet, entfernt oder Partie gelöscht: zurück zur Liste oder zur Anmeldung
  useEffect(() => {
    if (!raus) return;
    oeffne(null);
    void lade();
  }, [raus, oeffne, lade]);
  const drin = status?.partien.find((p) => p.id === offen)?.id;
  useEffect(() => {
    if (lehre) welt.start("", lehre.baue);
    else if (drin && !frage) welt.start(drin);
    return () => welt.stopp();
  }, [drin, lehre, frage]);
  /** Die Simulation kommt erst jetzt dazu, der erste Aufruf bleibt klein */
  const lerne = useCallback(async () => {
    setzeLehrfehler(false);
    try {
      const { neueEinfuehrung, leitungZu } = await import("../probe/einfuehrung.ts");
      const q = neueEinfuehrung();
      merkeGefragt();
      setzeFrage(false);
      setzeLehre((x) => ({ nr: (x?.nr ?? 0) + 1, baue: () => leitungZu(q) }));
    } catch {
      setzeLehrfehler(true);
    }
  }, []);
  if (lehre)
    return (
      <Spiel
        key={`einfuehrung-${lehre.nr}`}
        zurListe={() => setzeLehre(null)}
        lerne={lerne}
        lehre={{ ende: () => setzeLehre(null), nochmal: lerne }}
      />
    );
  if (lehrfehler)
    return (
      <main className="warten">
        <h1>Die Einführung lädt nicht</h1>
        <p>Dafür braucht es einmal eine Verbindung.</p>
        <Knopf art="haupt" tu={lerne}>
          Noch einmal versuchen
        </Knopf>
        <Knopf tu={() => setzeLehrfehler(false)}>Zurück</Knopf>
      </main>
    );

  if (fehler)
    return (
      <main className="warten">
        <h1>Keine Verbindung</h1>
        <p>Der Server ist gerade nicht erreichbar. Deine Partien bleiben dort gespeichert.</p>
        <Knopf art="haupt" tu={lade}>
          Noch einmal versuchen
        </Knopf>
        {ausApp() && <Knopf tu={zurApp}>Partie gegen die KI</Knopf>}
      </main>
    );
  if (frage)
    return (
      <main className="tor">
        <div className="schein">
          <header>
            <h1>Weltlage</h1>
            <p>Du führst einen Staat ab 2026: Truppen, Wirtschaft und Verträge.</p>
          </header>
          <p>Die Einführung zeigt dir den Landkrieg in acht Schritten. Sie dauert rund zehn Minuten, du kannst sie jederzeit beenden.</p>
          <Knopf art="haupt" voll tu={lerne}>
            Einführung spielen
          </Knopf>
          <Knopf
            voll
            tu={() => {
              merkeGefragt();
              setzeFrage(false);
            }}
          >
            Gleich losspielen
          </Knopf>
        </div>
      </main>
    );
  if (!status) return <main className="warten" aria-busy="true" />;
  if (drin)
    return (
      <Spiel
        key={drin}
        lerne={lerne}
        zurListe={() => {
          oeffne(null);
          void lade();
        }}
      />
    );
  if (status.konto)
    return (
      <Partien
        status={status}
        oeffne={async (id) => {
          await lade();
          oeffne(id);
        }}
        neuLaden={lade}
        lerne={lerne}
      />
    );
  return (
    <Anmeldung
      status={status}
      fertig={async (id) => {
        // Wer nur eine Partie hat, landet auf einem neuen Gerät gleich darin
        const neu = await lade();
        oeffne(id ?? (neu?.partien.length === 1 ? (neu.partien[0]?.id ?? null) : null));
      }}
    />
  );
}
