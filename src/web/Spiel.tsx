/** Rahmen: Globus im Hintergrund, Kopfzeile, Ebenen, Auskunft, Fenster. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Karte } from "../shared/karte.ts";
import { GELAENDE } from "../shared/karte.ts";
import type { Ansicht } from "../sim/index.ts";
import { Einstellungen, Leute, Suche, type Ziel } from "./Fenster.tsx";
import { datum, datumKurz, uhrzeit } from "./format.ts";
import type { Ebene, Globus } from "./globus/globus.ts";
import { DICHTE, GELAENDEFARBE } from "./globus/netz.ts";
import { Ort } from "./Ort.tsx";
import { PROBE, Zeichen } from "./teile.tsx";
import { type Lage, useLage, useTakt, welt } from "./welt.ts";

const GlobusBild = lazy(() => import("./GlobusBild.tsx"));
const EBENEN: [Ebene, string][] = [
  ["staaten", "Staaten"],
  ["gelaende", "Gelände"],
  ["menschen", "Menschen"],
  ["verkehr", "Verkehr"],
];

function useMedium(frage: string) {
  const q = useMemo(() => matchMedia(frage), [frage]);
  const [b, setze] = useState(q.matches);
  useEffect(() => {
    const f = () => setze(q.matches);
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, [q]);
  return b;
}
/** Einstellungen nur für dieses Gerät. Ohne Speicher gelten sie für diesen Besuch. */
function lies(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function merke(k: string, w: string) {
  try {
    localStorage.setItem(k, w);
  } catch {
    // siehe oben
  }
}

function Uhr({ l }: { l: Lage }) {
  useTakt(1000);
  const d = welt.spielzeit();
  return (
    <div className="uhr">
      <strong className="lang">{datum(d)}</strong>
      <strong className="kurz">{datumKurz(d)}</strong>
      <span>
        <time className="ziffern">{uhrzeit(d)}</time>
        {l.server?.pausiert ? " angehalten" : " Uhr"}
      </span>
    </div>
  );
}
function Legende({ ebene }: { ebene: Ebene }) {
  if (ebene === "staaten")
    return (
      <p className="legende">
        <span>
          <i className="schraffur" /> besetztes Gebiet
        </span>
      </p>
    );
  const l: [string, string][] =
    ebene === "gelaende"
      ? GELAENDE.map((g) => [GELAENDEFARBE[g.id] ?? "", g.name])
      : ebene === "menschen"
        ? DICHTE.map((d) => [d.farbe, d.text])
        : [];
  return (
    <p className="legende">
      {ebene === "menschen" && <strong>Einwohner je km²</strong>}
      {l.map(([f, n]) => (
        <span key={n}>
          <i style={{ background: f }} /> {n}
        </span>
      ))}
      {ebene === "verkehr" && (
        <>
          <span>
            <i className="weg fern" /> Fernstraße
          </span>
          <span>
            <i className="weg" /> Straße
          </span>
          <span>
            <i className="weg schiene" /> Schiene
          </span>
        </>
      )}
    </p>
  );
}
function Meldungen({ l }: { l: Lage }) {
  return (
    <div className="meldungen" aria-live="polite">
      {l.verbindung === "getrennt" && <p className="stoerung">Keine Verbindung. Neuer Versuch läuft.</p>}
      {l.server?.aufholen && <p className="stoerung">Die Partie holt Zeit nach.</p>}
      {l.neueVersion && (
        <p className="stoerung">
          Es gibt eine neue Version.{" "}
          <button type="button" className="textknopf" onClick={() => location.reload()}>
            Neu laden
          </button>
        </p>
      )}
      {l.hinweis && (
        <p key={l.hinweis.id} className={`meldung${l.hinweis.gut ? "" : " schlecht"}`}>
          {l.hinweis.text}
        </p>
      )}
    </div>
  );
}

export function Spiel() {
  const l = useLage();
  if (!l.a || !l.server) return <main className="warten" aria-busy="true" />;
  return <Drin l={l} a={l.a} />;
}
function Drin({ l, a }: { l: Lage; a: Ansicht }) {
  const server = l.server as NonNullable<Lage["server"]>;
  const breit = useMedium("(min-width: 900px)");
  const wenigBewegung = useMedium("(prefers-reduced-motion: reduce)");
  const [ruhigWahl, setzeRuhig] = useState(() => lies("ruhig"));
  const ruhig = ruhigWahl === null ? wenigBewegung : ruhigWahl === "1";
  const [ebene, setzeEbene] = useState<Ebene>("staaten");
  const [zelle, setzeZelle] = useState<number | null>(null);
  const [fenster, setzeFenster] = useState<"suche" | "leute" | "einstellungen" | null>(null);
  const [da, setzeDa] = useState<{ globus: Globus; karte: Karte } | null>(null);
  const gesehen = useRef(0);
  const zu = useCallback(() => setzeFenster(null), []);

  const namen = a.spieler
    .filter((s) => s.staat)
    .map((s) => `${s.staat}:${s.name}`)
    .join("\n");
  const fuehrung = useMemo(() => {
    const m = new Map<string, string>();
    for (const z of namen ? namen.split("\n") : []) {
      const st = z.slice(0, 3);
      m.set(st, m.has(st) ? `${m.get(st)}, ${z.slice(4)}` : z.slice(4));
    }
    return m;
  }, [namen]);

  // Beim ersten Öffnen zum eigenen Staat, sonst nach Europa
  const start = useRef(true);
  useEffect(() => {
    if (!da || !start.current) return;
    start.current = false;
    const s = da.karte.staaten.findIndex((x) => x.id === a.ich.staat);
    if (s >= 0) da.globus.fliegeZuStaat(s);
  }, [da, a.ich.staat]);

  const geheZu = (z: Ziel) => {
    if (!da) return;
    zu();
    if (z.art === "staat") {
      da.globus.fliegeZuStaat(z.nr);
      const h = da.karte.staaten[z.nr]?.haupt ?? -1;
      setzeZelle(h >= 0 ? h : null);
    } else {
      da.globus.fliege(z.b, z.l, 0.12);
      setzeZelle(da.globus.zelleBei(z.b, z.l));
    }
  };
  const staatNr = (id: string | null) => da?.karte.staaten.findIndex((x) => x.id === id) ?? -1;
  const mein = da?.karte.staaten[staatNr(a.ich.staat)];
  const letzte = l.chat.filter((c) => c.von !== a.ich.id).at(-1)?.id ?? 0;
  if (fenster === "leute") gesehen.current = letzte;
  // Alte Nachrichten vom Verbindungsaufbau gelten als gelesen
  const erste = useRef(true);
  if (erste.current && l.chat.length) {
    erste.current = false;
    gesehen.current = letzte;
  }
  const neu = letzte > gesehen.current;
  const offen = zelle !== null && !!da;

  return (
    <div className="spiel">
      <Suspense fallback={<div className="globus" />}>
        <GlobusBild
          ebene={ebene}
          zelle={zelle}
          fuehrung={fuehrung}
          eigen={a.ich.staat}
          ruhig={ruhig}
          links={offen && breit ? 384 : 0}
          unten={offen && !breit ? Math.round(innerHeight * 0.46) : 0}
          tippe={setzeZelle}
          fertig={setzeDa}
        />
      </Suspense>
      <header className="kopf">
        <Uhr l={l} />
        <div className="leiste">
          {mein && (
            <button type="button" className="mein" onClick={() => geheZu({ art: "staat", nr: staatNr(mein.id) })}>
              {mein.name}
            </button>
          )}
          <nav aria-label="Menü">
            <button type="button" className="rund" aria-label="Suche" disabled={!da} onClick={() => setzeFenster("suche")}>
              <Zeichen n="suche" />
            </button>
            {!PROBE && (
              <button
                type="button"
                className="rund"
                aria-label={neu ? "Leute, neue Nachricht" : "Leute"}
                onClick={() => setzeFenster("leute")}
              >
                <Zeichen n="leute" />
                {neu && <b />}
              </button>
            )}
            <button type="button" className="rund" aria-label="Einstellungen" onClick={() => setzeFenster("einstellungen")}>
              <Zeichen n="regler" />
            </button>
          </nav>
        </div>
      </header>
      <Meldungen l={l} />
      {da && !mein && zelle === null && <p className="aufforderung">Tippe auf deinen Staat</p>}
      <div className={`unten${offen ? " verdeckt" : ""}`}>
        <Legende ebene={ebene} />
        <div className="ebenen" role="radiogroup" aria-label="Kartenebene">
          {EBENEN.map(([k, n]) => (
            // biome-ignore lint/a11y/useSemanticElements: Knöpfe mit Radiorolle, damit sie sich wie eine Leiste gestalten lassen
            <button key={k} type="button" role="radio" aria-checked={k === ebene} onClick={() => setzeEbene(k)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {breit && (
        <div className="zoom">
          <button type="button" className="rund" aria-label="Näher" onClick={() => da?.globus.zoome(0.7)}>
            <Zeichen n="plus" />
          </button>
          <button type="button" className="rund" aria-label="Weiter weg" onClick={() => da?.globus.zoome(1.4)}>
            <Zeichen n="minus" />
          </button>
        </div>
      )}
      {offen && da && (
        <aside className="auskunft" aria-label="Auskunft">
          <Ort karte={da.karte} zelle={zelle} a={a} zu={() => setzeZelle(null)} />
        </aside>
      )}
      {fenster === "suche" && da && <Suche karte={da.karte} waehle={geheZu} zu={zu} />}
      {fenster === "leute" && (
        <Leute a={a} server={server} karte={da?.karte ?? null} geheZu={(id) => geheZu({ art: "staat", nr: staatNr(id) })} zu={zu} />
      )}
      {fenster === "einstellungen" && (
        <Einstellungen
          a={a}
          server={server}
          karte={da?.karte ?? null}
          ruhig={ruhig}
          setzeRuhig={(x) => {
            setzeRuhig(x ? "1" : "0");
            merke("ruhig", x ? "1" : "0");
          }}
          zu={zu}
        />
      )}
    </div>
  );
}
