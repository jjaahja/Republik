/** Tempo am Spielabend. Alle wünschen, das langsamste gilt, Pause ist jederzeit möglich. */
import type { ServerStand } from "../shared/nachrichten.ts";
import type { Ansicht } from "../sim/index.ts";
import { Zeichen } from "./teile.tsx";
import { welt } from "./welt.ts";

const jeSekunde = (x: number) => (x < 1 ? `eine Spielstunde in ${Math.round(1 / x)} Sekunden` : `${x} Spielstunden je Sekunde`);

export function Tempo({ a, server }: { a: Ansicht; server: ServerStand }) {
  const { abend } = server;
  if (!abend || a.zeit.stunde >= a.zeit.ende || !a.ich.staat) return null;
  const mein = abend.wunsch[a.ich.id] ?? 0;
  const bremst = a.spieler.filter((x) => x.id !== a.ich.id && (abend.wunsch[x.id] ?? 9) < mein).map((x) => x.name);
  return (
    <div className="tempo">
      <div role="radiogroup" aria-label="Tempo">
        {/* biome-ignore lint/a11y/useSemanticElements: Knöpfe mit Radiorolle, damit sie sich wie eine Leiste gestalten lassen */}
        <button type="button" role="radio" aria-checked={mein === 0} aria-label="Pause" onClick={() => welt.tempo(0)}>
          <Zeichen n="pause" g={18} />
        </button>
        {abend.stufen.map((x, i) => (
          // biome-ignore lint/a11y/useSemanticElements: siehe oben
          <button
            key={x}
            type="button"
            role="radio"
            aria-checked={mein === i + 1}
            aria-label={`Stufe ${i + 1}, ${jeSekunde(x)}`}
            title={jeSekunde(x)}
            className={abend.stufe >= i + 1 ? "laeuft" : ""}
            onClick={() => welt.tempo(i + 1)}
          >
            <i style={{ height: 6 + i * 4 }} />
          </button>
        ))}
      </div>
      {bremst.length > 0 ? (
        <p>
          {bremst.join(", ")} {bremst.length > 1 ? "möchten" : "möchte"} {abend.stufe ? "es langsamer" : "eine Pause"}
        </p>
      ) : (
        !mein && <p>Wähle ein Tempo</p>
      )}
    </div>
  );
}
