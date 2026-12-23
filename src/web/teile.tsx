/** Kleine Bausteine der Oberfläche. */
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { alsGroschen, dauer, eingabe } from "./format.ts";
import { useTakt, welt } from "./welt.ts";

const PFADE = {
  stadt: "M3 21V10l5-3v14M8 21V4l7 3v14M15 21V11l6 2v8M2 21h20M11 10h1M11 14h1M18 16h1",
  firma: "M3 21V9l6 4V9l6 4V4h5v17ZM8 17h2M14 17h2",
  markt: "M4 10h16l-1.5-6h-13ZM5 10v11h14V10M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 21v-6h4v6",
  leute:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6M16 4.5a3.2 3.2 0 0 1 0 6M18 14.3c2 .7 3.3 2.5 3.5 5.2",
  zeitung: "M4 4h13v16H6a2 2 0 0 1-2-2ZM17 8h3v10a2 2 0 0 1-2 2M7 8h7M7 12h7M7 16h4",
  hoch: "m5 15 7-7 7 7",
  runter: "m5 9 7 7 7-7",
  zu: "M6 6l12 12M18 6 6 18",
  haken: "m5 13 4.5 4.5L19 7",
  uhr: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2",
  haus: "M4 11 12 4l8 7v9H4ZM10 20v-6h4v6",
  senden: "M4 12 20 4l-5 16-4-7Z",
  warnung: "M12 4 2.5 20h19ZM12 10v4.5M12 17.3v.2",
  frage: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.1.9-1.1 1.7M12 16.5v.2",
  karte: "M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5ZM9 4v13.5M15 6.5V20",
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

/**
 * Zahlenfeld, das eigene Eingaben nie überschreibt: Neue Werte vom Server erscheinen nur, solange niemand tippt.
 * `als` legt fest, ob Taler oder ganze Zahlen eingegeben werden.
 */
export function Feld(p: {
  name: string;
  wert: number;
  setze: (x: number) => unknown;
  als?: "geld" | "zahl";
  schritt?: number;
  min?: number;
  max?: number;
  knopf?: string;
  einheit?: string;
  hinweis?: (x: number | null) => ReactNode;
}) {
  const als = p.als ?? "geld";
  const text = als === "geld" ? eingabe(p.wert) : String(p.wert);
  const [entwurf, setzeEntwurf] = useState<string | null>(null);
  const [warte, setzeWarte] = useState(false);
  const id = useId();
  const lies = (t: string) =>
    als === "geld" ? alsGroschen(t) : /^\d+$/.test(t.trim().replaceAll(".", "")) ? Number(t.trim().replaceAll(".", "")) : null;
  const zahl = entwurf === null ? p.wert : lies(entwurf);
  const gueltig = zahl !== null && zahl >= (p.min ?? 0) && zahl <= (p.max ?? Number.MAX_SAFE_INTEGER);
  const geaendert = entwurf !== null && zahl !== p.wert;
  const schritt = p.schritt ?? Math.max(1, Math.round(p.wert * 0.02));
  const dreh = (d: number) => {
    const n = Math.max(p.min ?? 0, Math.min(p.max ?? Number.MAX_SAFE_INTEGER, (zahl ?? p.wert) + d * schritt));
    setzeEntwurf(als === "geld" ? eingabe(n) : String(n));
  };
  const ab = async () => {
    if (!gueltig || zahl === null) return;
    setzeWarte(true);
    await p.setze(zahl);
    setzeWarte(false);
    setzeEntwurf(null);
  };
  return (
    <form
      className="feld"
      onSubmit={(e) => {
        e.preventDefault();
        void ab();
      }}
    >
      <label htmlFor={id}>{p.name}</label>
      <div className="feldzeile">
        <button type="button" className="dreh" aria-label={`${p.name} senken`} onClick={() => dreh(-1)}>
          −
        </button>
        <div className="eingabe">
          <input
            id={id}
            inputMode={als === "geld" ? "decimal" : "numeric"}
            autoComplete="off"
            value={entwurf ?? text}
            aria-invalid={!gueltig}
            onChange={(e) => setzeEntwurf(e.target.value)}
            onFocus={(e) => e.target.select()}
          />
          <span>{p.einheit ?? (als === "geld" ? "T" : "")}</span>
        </div>
        <button type="button" className="dreh" aria-label={`${p.name} erhöhen`} onClick={() => dreh(1)}>
          +
        </button>
        {geaendert && (
          <button type="submit" className="knopf haupt" disabled={!gueltig || warte}>
            {p.knopf ?? "Setzen"}
          </button>
        )}
      </div>
      {geaendert && !gueltig ? (
        <p className="fehler">
          {zahl === null ? "Bitte eine Zahl eingeben." : zahl < (p.min ?? 0) ? "Das ist zu wenig." : "Das ist zu viel."}
        </p>
      ) : (
        p.hinweis?.(geaendert ? zahl : null)
      )}
    </form>
  );
}
/** Betrag eingeben und eine Handlung auslösen. */
export function Betrag(p: {
  name: string;
  knopf: string;
  tu: (g: number) => Promise<{ ok: boolean }>;
  vorschlag?: number;
  max?: number;
  art?: "haupt" | "neben";
}) {
  const [t, setze] = useState(p.vorschlag ? eingabe(p.vorschlag) : "");
  const id = useId();
  const g = alsGroschen(t);
  return (
    <form
      className="feld"
      onSubmit={async (e) => {
        e.preventDefault();
        if (g && (await p.tu(g)).ok && !p.vorschlag) setze("");
      }}
    >
      <label htmlFor={id}>{p.name}</label>
      <div className="feldzeile">
        <div className="eingabe">
          <input id={id} inputMode="decimal" autoComplete="off" value={t} placeholder="0" onChange={(e) => setze(e.target.value)} />
          <span>T</span>
        </div>
        {p.max !== undefined && p.max > 0 && (
          <button type="button" className="knopf leise" onClick={() => setze(eingabe(p.max ?? 0))}>
            Alles
          </button>
        )}
        <button type="submit" className={`knopf ${p.art ?? "neben"}`} disabled={!g || (p.max !== undefined && g > p.max)}>
          {p.knopf}
        </button>
      </div>
    </form>
  );
}

/** Ablaufender Termin mit Balken. */
export function Termin({ text, start, bis, zusatz }: { text: ReactNode; start?: number; bis: number; zusatz?: ReactNode }) {
  useTakt();
  const j = welt.jetzt();
  return (
    <li className="termin">
      <div>
        <span>{text}</span>
        <time>{bis > j ? dauer(bis - j) : "gleich"}</time>
      </div>
      {start !== undefined && (
        <progress max={1} value={Math.max(0, Math.min(1, (j - start) / Math.max(1, bis - start)))} aria-label="Fortschritt" />
      )}
      {zusatz}
    </li>
  );
}
export function Rest({ bis }: { bis: number }) {
  useTakt();
  return <time className="ziffern">{dauer(Math.max(0, bis - welt.jetzt()))}</time>;
}

export function Reiter<X extends string>({
  liste,
  jetzt,
  setze,
  name,
}: {
  liste: [X, string, number?][];
  jetzt: X;
  setze: (x: X) => void;
  name: string;
}) {
  return (
    <div className="reiter" role="tablist" aria-label={name}>
      {liste.map(([k, t, n]) => (
        <button key={k} type="button" role="tab" aria-selected={k === jetzt} onClick={() => setze(k)}>
          {t}
          {n ? <b>{n}</b> : null}
        </button>
      ))}
    </div>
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

export interface Linie {
  name: string;
  farbe: string;
  werte: number[];
}
/** Liniendiagramm mit Achse, Legende und Ablesen per Finger, Maus oder Pfeiltasten. */
export function Diagramm({
  titel,
  zeiten,
  linien,
  format,
  abNull,
  art,
}: {
  titel: string;
  zeiten: number[];
  linien: Linie[];
  format: (x: number) => string;
  abNull?: boolean;
  art?: "tag";
}) {
  const [i, setze] = useState<number | null>(null);
  const n = zeiten.length;
  if (n < 2) return <p className="leise">{titel}: Der Verlauf erscheint nach ein paar Minuten.</p>;
  const B = 400;
  const H = 150;
  const l = 6;
  const alle = linien.flatMap((x) => x.werte);
  let min = Math.min(...alle, ...(abNull ? [0] : []));
  let max = Math.max(...alle);
  if (max - min < Math.abs(max) * 0.02 + 1e-9) {
    const p = Math.abs(max) * 0.05 + 0.01;
    max += p;
    if (!abNull || min < 0) min -= p;
  }
  const x = (k: number) => l + (k / (n - 1)) * (B - 2 * l);
  const y = (w: number) => 10 + (1 - (w - min) / (max - min)) * (H - 20);
  const zeit = (t: number) =>
    new Date(t + (welt.lage.server?.versatz ?? 0)).toLocaleString(
      "de-DE",
      art === "tag" ? { day: "numeric", month: "numeric" } : { hour: "2-digit", minute: "2-digit" },
    );
  const aus = i ?? n - 1;
  return (
    <figure className="diagramm">
      <figcaption>
        <strong>{titel}</strong>
        <span>{i === null ? "zuletzt" : zeit(zeiten[aus] ?? 0)}</span>
      </figcaption>
      <ul className="legende">
        {linien.map((k) => (
          <li key={k.name}>
            {linien.length > 1 && <i style={{ background: k.farbe }} />}
            {linien.length > 1 && `${k.name} `}
            <b>{format(k.werte[aus] ?? 0)}</b>
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 ${B} ${H}`}
        role="img"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: mit den Pfeiltasten lassen sich die Werte ablesen
        tabIndex={0}
        aria-label={`${titel}. ${linien.map((k) => `${k.name}: von ${format(k.werte[0] ?? 0)} auf ${format(k.werte[n - 1] ?? 0)}`).join(", ")}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setze(Math.max(0, Math.min(n - 1, Math.round((((e.clientX - r.left) / r.width) * B - l) / ((B - 2 * l) / (n - 1))))));
        }}
        onPointerLeave={() => setze(null)}
        onBlur={() => setze(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setze(Math.max(0, aus - 1));
          if (e.key === "ArrowRight") setze(Math.min(n - 1, aus + 1));
        }}
      >
        {[0, 0.5, 1].map((t) => (
          <line key={t} x1={l} x2={B - l} y1={y(min + t * (max - min))} y2={y(min + t * (max - min))} className="gitter" />
        ))}
        {i !== null && <line x1={x(i)} x2={x(i)} y1={6} y2={H - 6} className="faden" />}
        {linien.map((k) => (
          <g key={k.name}>
            <polyline points={k.werte.map((w, j) => `${x(j).toFixed(1)},${y(w).toFixed(1)}`).join(" ")} stroke={k.farbe} />
            <circle cx={x(aus)} cy={y(k.werte[aus] ?? 0)} r="4" fill={k.farbe} />
          </g>
        ))}
      </svg>
      <div className="achse">
        <span>{zeit(zeiten[0] ?? 0)}</span>
        <span>
          {format(min)} bis {format(max)}
        </span>
        <span>{zeit(zeiten[n - 1] ?? 0)}</span>
      </div>
    </figure>
  );
}
