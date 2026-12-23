/** Rahmen: Stadt im Hintergrund, Kopfzeile, Bereiche, Fenster. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Ansicht } from "../sim/index.ts";
import { Einstellungen } from "./ansichten/Einstellungen.tsx";
import { Erklaerung } from "./ansichten/Erklaerung.tsx";
import { FirmenKarte, SpielerKarte } from "./ansichten/Karten.tsx";
import { Leben } from "./ansichten/Leben.tsx";
import { AngebotFenster, Leute } from "./ansichten/Leute.tsx";
import { Wirtschaft } from "./ansichten/Wirtschaft.tsx";
import { Zeitung } from "./ansichten/Zeitung.tsx";
import { geld } from "./format.ts";
import { type Bereich, type Fenster, type FirmenReiter, type Griff, Kontext, type LeuteReiter } from "./kontext.ts";
import type { StadtGriff } from "./StadtBild.tsx";
import { Zeichen } from "./teile.tsx";
import { type Lage, useLage, useTakt, welt } from "./welt.ts";

const StadtBild = lazy(() => import("./StadtBild.tsx"));
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

function useBreit() {
  const q = useMemo(() => matchMedia("(min-width: 900px)"), []);
  const [b, setze] = useState(q.matches);
  useEffect(() => {
    const f = () => setze(q.matches);
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, [q]);
  return b;
}
function lies(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
export function merke(k: string, w: string) {
  try {
    localStorage.setItem(k, w);
  } catch {
    // Ohne Speicher gilt die Einstellung nur für diesen Besuch
  }
}

function Kopf({ a, zeig, geh }: { a: Ansicht; zeig: Griff["zeig"]; geh: Griff["geh"] }) {
  useTakt(1000);
  const l = useLage();
  const m = welt.monateSeit();
  const monat = a.zeit.monat + m;
  const f = a.firma;
  const kasse = f ? f.kasse + (f.raten.gewinn - f.raten.tilgung) * m : null;
  return (
    <header className="kopf">
      <button type="button" className="land" onClick={() => geh("zeitung")}>
        <strong>{a.land.name}</strong>
        <span>
          {MONATE[Math.floor(monat) % 12]}, Jahr {1 + Math.floor(monat / 12)}
        </span>
      </button>
      {kasse !== null && (
        <button type="button" className="betrag" onClick={() => zeig({ art: "erklaerung", was: "kasse" })}>
          <span>Firmenkasse</span>
          <strong className="ziffern" data-test="kasse">
            {geld(kasse)}
          </strong>
        </button>
      )}
      <button type="button" className="betrag" onClick={() => zeig({ art: "erklaerung", was: "vermoegen" })}>
        <span>Vermögen</span>
        <strong className="ziffern">{geld(a.ich.vermoegen)}</strong>
      </button>
      <button type="button" className="rund" aria-label="Einstellungen" onClick={() => zeig({ art: "einstellungen" })}>
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        </svg>
      </button>
      {l.verbindung !== "offen" && (
        <p className="stoerung" role="status">
          Verbindung unterbrochen. Es wird automatisch neu verbunden, deine Firma läuft weiter.
        </p>
      )}
      {l.verbindung === "offen" && l.server?.pausiert && (
        <p className="stoerung" role="status">
          Die Welt ist angehalten. Nichts geht verloren.
        </p>
      )}
      {l.verbindung === "offen" && l.server?.aufholen && !l.server.pausiert && (
        <p className="stoerung" role="status">
          Die Welt holt verpasste Zeit nach.
        </p>
      )}
      {l.neueVersion && (
        <p className="stoerung">
          Es gibt eine neue Version.{" "}
          <button type="button" className="textknopf" onClick={() => location.reload()}>
            Neu laden
          </button>
        </p>
      )}
    </header>
  );
}

/** Liegt als Popover auch über offenen Dialogen. */
function Hinweis({ h }: { h: Lage["hinweis"] }) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const x = r.current;
    if (!x?.showPopover) return;
    if (x.matches(":popover-open")) x.hidePopover();
    if (h) x.showPopover();
  }, [h]);
  return (
    <div className="meldung" role="status" aria-live="polite" popover="manual" ref={r}>
      {h && (
        <p key={h.id} className={h.gut ? "gut" : "schlecht"}>
          <Zeichen n={h.gut ? "haken" : "warnung"} g={20} />
          {h.text}
        </p>
      )}
    </div>
  );
}

export function Spiel() {
  const lage = useLage();
  const { a, server, chat, hinweis } = lage;
  const breit = useBreit();
  const [bereich, setzeBereich] = useState<Bereich | null>("leben");
  const [gross, setzeGross] = useState(false);
  const [firmenReiter, setzeFR] = useState<FirmenReiter>("firma");
  const [leuteReiter, setzeLR] = useState<LeuteReiter>("spieler");
  const [chatPartner, setzePartner] = useState<string | null>(null);
  const [fenster, zeig] = useState<Fenster | null>(null);
  const [ruhig, setzeR] = useState(() => (lies("ruhig") ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? "1" : "0")) === "1");
  const [damals, setzeDamals] = useState<Ansicht["ich"]["stand"]>(null);
  const [gelesen, setzeGelesen] = useState(() => Number(lies("chatGelesen") ?? 0));
  const stadt = useRef<StadtGriff | null>(null);
  const inhalt = useRef<HTMLDivElement>(null);
  const erster = useRef(true);
  const [hoehe, setzeHoehe] = useState(innerHeight);
  useEffect(() => {
    const f = () => setzeHoehe(innerHeight);
    addEventListener("resize", f);
    return () => removeEventListener("resize", f);
  }, []);

  if (a && erster.current) {
    erster.current = false;
    if (a.ich.stand && a.zeit.jetzt - a.ich.stand.zeit > 8 * 60_000) setzeDamals(a.ich.stand);
  }
  const letzteZeile = chat.at(-1)?.id ?? 0;
  const imChat = bereich === "leute" && leuteReiter === "chat";
  useEffect(() => {
    if (imChat && letzteZeile > gelesen) {
      setzeGelesen(letzteZeile);
      merke("chatGelesen", String(letzteZeile));
    }
  }, [imChat, letzteZeile, gelesen]);

  const geh = useCallback<Griff["geh"]>((b, reiter, partner) => {
    setzeBereich(b);
    if (b === "wirtschaft" && reiter) setzeFR(reiter as FirmenReiter);
    if (b === "leute" && reiter) setzeLR(reiter as LeuteReiter);
    if (partner !== undefined) setzePartner(partner || null);
    zeig(null);
    inhalt.current?.scrollTo(0, 0);
  }, []);
  const setzeRuhig = useCallback((x: boolean) => {
    setzeR(x);
    merke("ruhig", x ? "1" : "0");
  }, []);
  const flieg = useCallback((id: string) => {
    zeig(null);
    if (!matchMedia("(min-width: 900px)").matches) setzeBereich(null);
    stadt.current?.fliegeZu(id);
  }, []);

  if (!a || !server) return <main className="warten" aria-busy="true" />;
  const griff: Griff = { a, server, geh, zeig, flieg, firmenReiter, leuteReiter, chatPartner, ruhig, setzeRuhig, damals };
  const ungelesen = chat.filter((c) => c.id > gelesen && c.von !== a.ich.id).length;
  const fuerMich = a.angebote.filter((x) => x.an === a.ich.id).length;
  const liste: [Bereich | null, "stadt" | "haus" | "firma" | "leute" | "zeitung", string, number][] = [
    [null, "stadt", "Stadt", 0],
    ["leben", "haus", "Mein Leben", 0],
    ["wirtschaft", "firma", "Wirtschaft", a.firma?.anfragen.length ?? 0],
    ["leute", "leute", "Leute", (imChat ? 0 : ungelesen) + fuerMich],
    ["zeitung", "zeitung", "Zeitung", 0],
  ];
  const offen = bereich !== null;
  const unten = breit ? 0 : offen ? Math.round((hoehe - 120) * (gross ? 1 : 0.66)) + 60 : 60;

  return (
    <Kontext.Provider value={griff}>
      <div className={`spiel${offen ? " offen" : ""}${gross ? " gross" : ""}`}>
        <Suspense fallback={<div className="stadt" />}>
          <StadtBild
            a={a}
            ruhig={ruhig}
            links={breit && offen ? 528 : breit ? 88 : 0}
            unten={unten}
            griff={(g) => {
              stadt.current = g;
            }}
            klick={(z) => {
              if (!z) return;
              if (z.art === "arbeitsamt") geh("zeitung");
              else if (z.art === "firma" && z.id === a.firma?.id) geh("wirtschaft", "firma");
              else zeig({ art: z.art, id: z.id });
            }}
          />
        </Suspense>
        <Kopf a={a} zeig={zeig} geh={geh} />
        <nav className="leiste" aria-label="Bereiche">
          {liste.map(([b, s, t, n]) => (
            <button
              key={t}
              type="button"
              aria-current={bereich === b ? "page" : undefined}
              onClick={() => (b === null && bereich === null ? stadt.current?.ueberblick() : geh(b))}
            >
              <Zeichen n={s} g={24} />
              <span>{t}</span>
              {n > 0 && (
                <b>
                  {n}
                  <span className="nurvorlesen"> neu</span>
                </b>
              )}
            </button>
          ))}
        </nav>
        {offen && (
          <main className="bereich">
            {!breit && (
              <button
                type="button"
                className="griffleiste"
                aria-expanded={gross}
                aria-label={gross ? "Verkleinern" : "Vergrößern"}
                onClick={() => setzeGross(!gross)}
              >
                <Zeichen n={gross ? "runter" : "hoch"} g={20} />
              </button>
            )}
            <div className="rolle" ref={inhalt}>
              {bereich === "leben" && <Leben />}
              {bereich === "wirtschaft" && <Wirtschaft />}
              {bereich === "leute" && <Leute />}
              {bereich === "zeitung" && <Zeitung />}
            </div>
          </main>
        )}
        {!offen && (
          <div className="kartenknoepfe">
            <button type="button" className="knopf neben" onClick={() => stadt.current?.ueberblick()}>
              Ganze Stadt
            </button>
            <button type="button" className="knopf neben" onClick={() => stadt.current?.fliegeZu(a.firma?.id ?? a.ich.id)}>
              {a.firma ? "Meine Firma" : "Mein Zuhause"}
            </button>
          </div>
        )}
        {fenster?.art === "firma" && <FirmenKarte id={fenster.id} />}
        {fenster?.art === "spieler" && <SpielerKarte id={fenster.id} />}
        {fenster?.art === "einstellungen" && <Einstellungen />}
        {fenster?.art === "angebot" && <AngebotFenster entwurf={fenster.entwurf} />}
        {fenster?.art === "erklaerung" && <Erklaerung was={fenster.was} />}
        <Hinweis h={hinweis} />
      </div>
    </Kontext.Provider>
  );
}
