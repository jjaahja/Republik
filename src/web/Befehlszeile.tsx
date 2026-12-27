/** Eine Zeile mit Befehlen am unteren Rand der Karte, für Armeen, einzelne Brigaden und Gefechte gleich. */
import { type ReactNode, useEffect, useRef } from "react";
import { Zeichen } from "./teile.tsx";

export interface Zeilenbefehl {
  art: Parameters<typeof Zeichen>[0]["n"];
  name: string;
  taste: string;
  /** Warum er gerade nicht geht */
  grund?: string;
}
export function Befehlszeile<B extends Zeilenbefehl>(p: {
  titel: ReactNode;
  text: ReactNode;
  l: readonly B[];
  /** Dieser Befehl tritt hervor, solange er geht */
  los?: B["art"];
  tue: (b: B) => void;
  zu: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="befehlszeile">
      <p>
        <strong>{p.titel}</strong>
        <span>{p.text}</span>
        <button type="button" className="schliessen" aria-label="Auswahl aufheben" onClick={p.zu}>
          <Zeichen n="zu" g={16} />
        </button>
      </p>
      {p.children}
      <div role="toolbar" aria-label="Befehle">
        {p.l.map((b) => (
          <button
            key={b.art}
            type="button"
            className={b.art === p.los && b.grund === undefined ? "los" : undefined}
            aria-label={b.name}
            aria-disabled={b.grund !== undefined}
            aria-keyshortcuts={b.taste}
            title={b.grund ?? undefined}
            onClick={() => p.tue(b)}
          >
            <Zeichen n={b.art} />
            {b.name}
            <i className="taste">{b.taste}</i>
          </button>
        ))}
      </div>
    </div>
  );
}
/** Tasten gelten nicht beim Schreiben und nicht über einem Dialog */
export const schreibt = (e: KeyboardEvent) =>
  !!(e.target as HTMLElement | null)?.closest?.("input, select, textarea, dialog, [contenteditable]");
/** Buchstaben lösen die Befehle der Zeile aus */
export function useBefehlstasten<B extends Zeilenbefehl>(l: readonly B[], tue: (b: B) => void) {
  const jetzt = useRef({ l, tue });
  jetzt.current = { l, tue };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || schreibt(e)) return;
      const b = jetzt.current.l.find((x) => x.taste === e.key.toUpperCase());
      if (!b) return;
      jetzt.current.tue(b);
      e.preventDefault();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
}
