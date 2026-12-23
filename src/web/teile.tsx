/** Kleine Bausteine der Oberfläche. */
/** Soloversion ohne Server (src/probe): blendet aus, was Mitspieler oder einen Server braucht */
declare const __PROBE__: boolean;
export const PROBE = __PROBE__;

import { type ReactNode, useEffect, useRef, useState } from "react";

const PFADE = {
  zu: "M6 6l12 12M18 6 6 18",
  senden: "M4 12 20 4l-5 16-4-7Z",
  suche: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20.5 20.5",
  leute:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6M16 4.5a3.2 3.2 0 0 1 0 6M18 14.3c2 .7 3.3 2.5 3.5 5.2",
  regler: "M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
} as const;
export function Zeichen({ n, g = 22 }: { n: keyof typeof PFADE; g?: number }) {
  return (
    <svg
      width={g}
      height={g}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PFADE[n]} />
    </svg>
  );
}

/** Knopf, der während der Antwort des Servers gesperrt ist. */
export function Knopf(p: {
  children: ReactNode;
  tu: () => unknown;
  art?: "haupt" | "neben" | "leise" | "gefahr";
  aus?: boolean;
  titel?: string;
  voll?: boolean;
}) {
  const [warte, setze] = useState(false);
  const da = useRef(true);
  useEffect(() => {
    da.current = true;
    return () => {
      da.current = false;
    };
  }, []);
  return (
    <button
      type="button"
      className={`knopf ${p.art ?? "neben"}${p.voll ? " voll" : ""}`}
      disabled={p.aus || warte}
      title={p.titel}
      onClick={async () => {
        setze(true);
        try {
          await p.tu();
        } finally {
          if (da.current) setze(false);
        }
      }}
    >
      {p.children}
    </button>
  );
}

/** Schalter mit Beschriftung. */
export function Schalter({ an, setze, text }: { an: boolean; setze: (x: boolean) => unknown; text: string }) {
  return (
    <button type="button" role="switch" aria-checked={an} className="schalter" onClick={() => setze(!an)}>
      <i />
      {text}
    </button>
  );
}

/** Dialog von unten (Handy) oder in der Mitte. Schließt mit Escape und Klick daneben. */
export function Blatt({ titel, zu, children }: { titel: string; zu: () => void; children: ReactNode }) {
  const r = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    r.current?.showModal();
  }, []);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape schließt den Dialog von selbst
    <dialog
      ref={r}
      className="blatt"
      aria-label={titel}
      onClose={zu}
      onClick={(e) => {
        if (e.target === r.current) r.current.close();
      }}
    >
      <div className="blattinhalt">
        <header>
          <h2>{titel}</h2>
          <button type="button" className="rund" aria-label="Schließen" onClick={() => r.current?.close()}>
            <Zeichen n="zu" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
