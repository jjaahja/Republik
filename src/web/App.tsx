import { useCallback, useEffect, useState } from "react";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import { Anmeldung } from "./ansichten/Anmeldung.tsx";
import { Spiel } from "./Spiel.tsx";
import { Knopf } from "./teile.tsx";
import { useLage, welt } from "./welt.ts";

export function App() {
  const [status, setze] = useState<StatusAntwort | null>(null);
  const [fehler, setzeFehler] = useState(false);
  const raus = useLage().raus;
  const lade = useCallback(async () => {
    setzeFehler(false);
    try {
      const r = await fetch("/api/status");
      if (!r.ok) throw new Error(String(r.status));
      setze((await r.json()) as StatusAntwort);
    } catch {
      setzeFehler(true);
    }
  }, []);
  useEffect(() => void lade(), [lade]);
  const drin = !!status?.spieler && !raus;
  useEffect(() => {
    if (!drin) return;
    welt.start();
    return () => welt.stopp();
  }, [drin]);

  if (fehler)
    return (
      <main className="warten">
        <h1>Keine Verbindung</h1>
        <p>Die Republik ist gerade nicht erreichbar. Deine Welt läuft trotzdem weiter.</p>
        <Knopf art="haupt" tu={lade}>
          Noch einmal versuchen
        </Knopf>
      </main>
    );
  if (!status) return <main className="warten" aria-busy="true" />;
  if (drin) return <Spiel />;
  return <Anmeldung status={status} abgemeldet={raus} />;
}
