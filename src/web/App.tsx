import { useCallback, useEffect, useState } from "react";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import { Anmeldung, ausLink } from "./Anmeldung.tsx";
import { ausApp, zurApp } from "./huelle.ts";
import { Partien } from "./Partien.tsx";
import { Spiel } from "./Spiel.tsx";
import { Knopf } from "./teile.tsx";
import { useLage, welt } from "./welt.ts";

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

export function App() {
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
    if (!drin) return;
    welt.start(drin);
    return () => welt.stopp();
  }, [drin]);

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
  if (!status) return <main className="warten" aria-busy="true" />;
  if (drin)
    return (
      <Spiel
        key={drin}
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
