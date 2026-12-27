/** Kleine Bausteine der Oberfläche. */
/** Soloversion ohne Server (src/probe): blendet aus, was Mitspieler oder einen Server braucht */
declare const __PROBE__: boolean;
export const PROBE = __PROBE__;

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useBegriff } from "./begriffe.tsx";

const PFADE = {
  zu: "M6 6l12 12M18 6 6 18",
  senden: "M4 12 20 4l-5 16-4-7Z",
  suche: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20.5 20.5",
  leute:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-4 3-6 6.5-6s6.1 2 6.5 6M16 4.5a3.2 3.2 0 0 1 0 6M18 14.3c2 .7 3.3 2.5 3.5 5.2",
  regler: "M4 7h9M17 7h3M15 5v4M4 12h3M11 12h9M9 10v4M4 17h9M17 17h3M15 15v4",
  heer: "M4 6.5h16v11H4ZM4 6.5l16 11M20 6.5l-16 11",
  ruestung: "M4 20V9l5 3.2V9l5 3.2V4h6v16ZM8 16h2M13 16h2",
  luft: "M12 2.5 13.6 9.5 21 15v2l-7.6-2.2-.4 3.7 2.5 1.8v1.2L12 20.6l-3.5.9v-1.2l2.5-1.8-.4-3.7L3 17v-2l7.4-5.5Z",
  see: "M3 14h18l-2.6 5.5H5.6ZM7 14V9.5h4V5h2v4.5h3.5V14M12 5V2.5",
  aussen: "M5 21V4M5 5h12l-2.5 4L17 13H5",
  meldungen: "M4 5h16v11H11l-4 4v-4H4ZM8 9h8M8 12h5",
  ebenen: "M12 4 3 9l9 5 9-5ZM3.5 13.5 12 18.3l8.5-4.8",
  pause: "M8.5 6v12M15.5 6v12",
  rakete: "M12 3c2.6 2.2 3.6 5.2 3.6 8.4v4.1H8.4v-4.1C8.4 8.2 9.4 5.2 12 3ZM8.4 12 5.5 15v3.5l2.9-1.6M15.6 12l2.9 3v3.5l-2.9-1.6M12 18v3",
  zurueck: "M14.5 5.5 8 12l6.5 6.5",
  hoch: "M5.5 14.5 12 8l6.5 6.5",
  haken: "M5 12.5 10 17.5 19.5 7",
  runter: "M5.5 9.5 12 16l6.5-6.5",
  // Befehle an Armeen
  front: "M3 15.5c3-4 5-1 8-4s6-1 10-5.5M5.5 20l1.5-3M11 18.5l1.5-3M16.5 16.5l1.5-3",
  linie: "M3 6c5 3 13 3 18 0M12 20v-7.5M8.8 15.2 12 12l3.2 3.2",
  keil: "M5 20 12 4l7 16-7-4.5Z",
  ziel: "M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM12 2.5V8M12 16v5.5M2.5 12H8M16 12h5.5",
  rueckfall: "M4 19.5h16M12 4v11M8.5 11.5 12 15l3.5-3.5",
  feuer: "M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.9 2.9M15.5 15.5l2.9 2.9M18.4 5.6l-2.9 2.9M8.5 15.5l-2.9 2.9",
  start: "M7.5 4.5v15l12-7.5Z",
  halt: "M8.5 6v12M15.5 6v12",
  gruppe: "M3.5 9.5h9v7h-9ZM8 9.5v-3h12.5v7h-8",
  mehr: "M5 12h.01M12 12h.01M19 12h.01",
  bereit: "M4 18.5h16M6 14l6-6 6 6",
  reserve: "M4 20V9.5L12 4l8 5.5V20M9 20v-6h6v6",
  // Befehle an einzelne Verbände
  bewegen: "M4 12h15M13 6l6 6-6 6",
  wegpunkt: "M5 19c1-6 4-3 7-7s2-4 4-6M5 20.5h.01M16.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM19 15v6M16 18h6",
  gemeinsam:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v4.5M9.8 4.3 12 6.5l2.2-2.2M3 18.5l4-2.7M4.2 14.8l2.8 1-.4 3M21 18.5l-4-2.7M19.8 14.8l-2.8 1 .4 3",
  stuetzen: "M4 20h16M12 20V9M8 12.5 12 9l4 3.5M12 5.5V4M6 7 5 6M18 7l1-1",
  abloesen: "M4 8.5h13M13.5 5 17 8.5 13.5 12M20 15.5H7M10.5 12 7 15.5l3.5 3.5",
  halten: "M12 3.5 19 6v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6Z",
  zurueckziehen: "M20 12H5M11 6l-6 6 6 6",
  general: "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8Z",
  merken: "M7 4h10v16l-5-4-5 4Z",
  verstaerken: "M12 5v14M5 12h14",
  // Planungsansicht
  planen: "M4 5.5 9.5 3.5v15L4 20.5ZM9.5 3.5l5 2v15l-5-2M14.5 5.5l5.5-2v7M14.5 20.5l2-.7M17.5 17.5l4-4",
  zange: "M5 21C2.5 14 4 8 10 5M19 21c2.5-7 1-13-5-16M7 3l3.5 2L9 9M17 3l-3.5 2L15 9",
  rueckgaengig: "M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3",
  wiederholen: "M15.5 5 20 9.5 15.5 14M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3",
  auge: "M2.5 12c2.4-4.2 5.6-6.3 9.5-6.3s7.1 2.1 9.5 6.3c-2.4 4.2-5.6 6.3-9.5 6.3S4.9 16.2 2.5 12ZM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z",
  augeZu: "M2.5 12c2.4-4.2 5.6-6.3 9.5-6.3s7.1 2.1 9.5 6.3c-2.4 4.2-5.6 6.3-9.5 6.3S4.9 16.2 2.5 12ZM4.5 20 19.5 4",
  lohnt: "M12 3v2.5M4.5 6.5l1.8 1.8M19.5 6.5l-1.8 1.8M12 8.5a4.5 4.5 0 0 1 2.5 8.2V19h-5v-2.3A4.5 4.5 0 0 1 12 8.5ZM10.5 21.5h3",
  truppen: "M4 7h16v10H4ZM4 7l16 10M20 7 4 17",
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
  aus?: boolean | undefined;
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

/** Kopf einer Tafel */
export function Kopf({ titel, zu, zurueck }: { titel: ReactNode; zu: () => void; zurueck?: () => void }) {
  return (
    <header>
      {zurueck && (
        <button type="button" className="rund zurueck" aria-label="Zurück" onClick={zurueck}>
          <Zeichen n="zurueck" />
        </button>
      )}
      <h2>{titel}</h2>
      <button type="button" className="rund" aria-label="Schließen" onClick={zu}>
        <Zeichen n="zu" />
      </button>
    </header>
  );
}
/** Auswahl aus einer Liste, mit der Beschriftung davor */
export function Auswahlfeld(p: { name: string; wert: number; werte: readonly (readonly [number, string])[]; setze: (x: number) => void }) {
  return (
    <label className="regler">
      <span>{p.name}</span>
      <select value={p.wert} onChange={(e) => p.setze(Number(e.target.value))}>
        {p.werte.map(([w, t]) => (
          <option key={w} value={w}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Zeile einer Werteliste */
export function Wert({ n, children }: { n: string; children: ReactNode }) {
  const [name, text] = useBegriff(n);
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
      {text && <dd className="volltext">{text}</dd>}
    </div>
  );
}
/** Anteil als Balken mit Beschriftung. `gut` ab diesem Wert, darunter gelb, unter der Hälfte davon rot. */
export function Balken({ n, wert, gut = 0.6, text }: { n: string; wert: number; gut?: number; text?: string }) {
  const w = Math.min(1, Math.max(0, wert));
  const [name, erklaert] = useBegriff(n);
  return (
    <div className="balken">
      <span>{name}</span>
      <meter min={0} max={1} low={gut / 2} high={gut} optimum={1} value={w} aria-label={n} />
      <strong className="ziffern">{text ?? `${Math.round(w * 100)} %`}</strong>
      {erklaert}
    </div>
  );
}
/** Auswahl aus wenigen Möglichkeiten nebeneinander */
export function Wahl<T extends string | number>(p: {
  name: string;
  werte: readonly (readonly [T, string])[];
  wert: T;
  setze: (x: T) => unknown;
  aus?: boolean;
  /** Geht gerade nicht, mit dem Grund */
  gesperrt?: ReadonlyMap<T, string>;
}) {
  return (
    <div className="wahl" role="radiogroup" aria-label={p.name}>
      {p.werte.map(([w, text]) => (
        // biome-ignore lint/a11y/useSemanticElements: Knöpfe mit Radiorolle, damit sie sich wie eine Leiste gestalten lassen
        <button
          key={w}
          type="button"
          role="radio"
          aria-checked={w === p.wert}
          disabled={p.aus || p.gesperrt?.has(w)}
          title={p.gesperrt?.get(w)}
          onClick={() => w !== p.wert && p.setze(w)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
/** Ganze Zahl mit Minus und Plus */
export function Zaehler(p: {
  name: string;
  wert: number;
  min: number;
  max: number;
  setze: (x: number) => unknown;
  einheit?: string;
  schritt?: number;
  /** Steht statt der Zahl da, solange der Wert unter `min` liegt */
  unklar?: string;
  /** Die Zahl lässt sich auch eintippen, dann gilt der Schritt nur für die Knöpfe */
  tippbar?: boolean;
}) {
  const schritt = p.schritt ?? 1;
  return (
    <div className="zaehler">
      <span>{p.name}</span>
      {/* biome-ignore lint/a11y/useSemanticElements: fieldset brächte Rahmen und Legende mit */}
      <div role="group" aria-label={p.name}>
        <button
          type="button"
          className="rund"
          aria-label={`${p.name} verringern`}
          disabled={p.wert <= p.min}
          onClick={() => p.setze(Math.max(p.min, p.wert - schritt))}
        >
          <Zeichen n="minus" />
        </button>
        {p.tippbar ? (
          <span className="tippzahl ziffern">
            <input
              key={p.wert}
              type="number"
              inputMode="numeric"
              aria-label={`${p.name}, Zahl eingeben`}
              min={p.min}
              max={p.max}
              defaultValue={p.wert}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={(e) => {
                const n = Math.round(Number(e.currentTarget.value));
                if (e.currentTarget.value === "" || !Number.isFinite(n)) e.currentTarget.value = String(p.wert);
                else if (n !== p.wert) p.setze(Math.min(p.max, Math.max(p.min, n)));
              }}
            />
            {p.einheit}
          </span>
        ) : (
          <output className="ziffern">{p.wert < p.min && p.unklar ? p.unklar : `${p.wert}${p.einheit ? ` ${p.einheit}` : ""}`}</output>
        )}
        <button
          type="button"
          className="rund"
          aria-label={`${p.name} erhöhen`}
          disabled={p.wert >= p.max}
          onClick={() => p.setze(p.wert < p.min ? p.min : Math.min(p.max, p.wert + schritt))}
        >
          <Zeichen n="plus" />
        </button>
      </div>
    </div>
  );
}
/** Knopf, der vor dem Ausführen noch einmal nachfragt */
export function Bestaetigen(p: { knopf: string; frage: string; ja?: string; tu: () => unknown; aus?: boolean | undefined }) {
  const [auf, setze] = useState(false);
  if (!auf)
    return (
      <Knopf art="gefahr" tu={() => setze(true)} aus={p.aus}>
        {p.knopf}
      </Knopf>
    );
  return (
    <div className="frage">
      <p>{p.frage}</p>
      <div className="reihe">
        <Knopf
          art="gefahr"
          tu={async () => {
            await p.tu();
            setze(false);
          }}
        >
          {p.ja ?? `Ja, ${/^\S+$|^Von /.test(p.knopf) ? p.knopf.charAt(0).toLowerCase() + p.knopf.slice(1) : p.knopf}`}
        </Knopf>
        <Knopf art="leise" tu={() => setze(false)}>
          Doch nicht
        </Knopf>
      </div>
    </div>
  );
}

/** Knopf, aus dem ein Namensfeld wird */
export function Umbenennen(p: { was: string; name: string; tu: (name: string) => Promise<{ ok: boolean }> }) {
  const [neu, setze] = useState<string | null>(null);
  if (neu === null) return <Knopf tu={() => setze(p.name)}>Umbenennen</Knopf>;
  return (
    <form
      className="schreiben"
      onSubmit={async (e) => {
        e.preventDefault();
        if ((await p.tu(neu)).ok) setze(null);
      }}
    >
      <input aria-label={`Name der ${p.was}`} value={neu} maxLength={24} onChange={(e) => setze(e.target.value)} />
      <button type="submit" className="rund" aria-label="Namen speichern">
        <Zeichen n="haken" />
      </button>
    </form>
  );
}
/** Wem eine Luft- oder Seezone gehört, als Balken: links der Gegner, rechts wir */
export function Himmel({ wert }: { wert: number }) {
  return (
    <span className="himmel" aria-hidden="true">
      <i
        style={wert >= 0 ? { left: "50%", width: `${wert / 2}%` } : { right: "50%", width: `${-wert / 2}%`, background: "var(--signal)" }}
      />
    </span>
  );
}
/** Antippbare Zeile einer Liste: Titel, Wert daneben, Erklärung darunter */
export function Zeile({ tu, titel, text, neben }: { tu: () => void; titel: ReactNode; text: ReactNode; neben?: ReactNode }) {
  return (
    <li>
      <button type="button" onClick={tu}>
        <strong>{titel}</strong>
        <span>{neben}</span>
        <em>{text}</em>
      </button>
    </li>
  );
}
