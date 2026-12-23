/** Rahmen: Globus im Hintergrund, Kopfzeile, Tafeln, Ebenen, Fenster. */
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Karte } from "../shared/karte.ts";
import { GELAENDE } from "../shared/karte.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ansicht } from "../sim/index.ts";
import { Aussen, Meldungen } from "./Aussen.tsx";
import { Einstellungen, Leute, Suche, type Ziel } from "./Fenster.tsx";
import { datum, datumKurz, uhrzeit } from "./format.ts";
import type { Ebene, Globus, Marke } from "./globus/globus.ts";
import { DICHTE, GELAENDEFARBE, SEITENFARBE, VERSORGUNG } from "./globus/netz.ts";
import { Armee, Heer } from "./Heer.tsx";
import { besitzVon, FEIND, FREUND, ICH, nameVon, pfeileVon, seitenVon, staatNr, truppsVon, versorgungVon, wo } from "./lage.ts";
import { Ort } from "./Ort.tsx";
import { Ruestung } from "./Ruestung.tsx";
import type { Modus, Steuerung, Tafel } from "./steuerung.ts";
import { Tempo } from "./Tempo.tsx";
import { PROBE, Zeichen } from "./teile.tsx";
import { type Lage, useLage, useTakt, welt } from "./welt.ts";

const GlobusBild = lazy(() => import("./GlobusBild.tsx"));
const EBENEN: [Ebene, string][] = [
  ["staaten", "Staaten"],
  ["nachschub", "Nachschub"],
  ["gelaende", "Gelände"],
  ["menschen", "Menschen"],
  ["verkehr", "Verkehr"],
];
const TAFELN = [
  ["heer", "Heer"],
  ["ruestung", "Rüstung"],
  ["aussen", "Außenpolitik"],
  ["meldungen", "Meldungen"],
] as const;
const FRAGE = {
  front: "Tippe auf den Gegner, vor dem die Armee stehen soll",
  linie: "Tippe auf den Abschnitt, hinter dem sie sich eingraben soll",
  reserve: "Tippe auf den Ort, an dem sie warten soll",
  ziel: "Tippe auf das Angriffsziel",
  marsch: "Tippe auf das Ziel des Marsches",
} as const;
const hexVon = (c: readonly number[]) => `rgb(${c.join(" ")})`;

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
  useTakt(l.server?.abend ? 250 : 1000);
  const d = welt.spielzeit();
  return (
    <div className="uhr">
      <strong className="lang">{datum(d)}</strong>
      <strong className="kurz">{datumKurz(d)}</strong>
      <span>
        <time className="ziffern">{uhrzeit(d)}</time>
        {l.a && l.a.zeit.stunde >= l.a.zeit.ende ? " beendet" : l.server?.pausiert ? " angehalten" : " Uhr"}
      </span>
    </div>
  );
}
function Legende({ ebene, seiten }: { ebene: Ebene; seiten: Uint8Array | null }) {
  if (ebene === "staaten")
    return (
      <p className="legende">
        {(
          [
            [ICH, "wir"],
            [FREUND, "Verbündete"],
            [FEIND, "Feinde"],
          ] as const
        ).map(
          ([x, n]) =>
            seiten?.includes(x) && (
              <span key={n}>
                <i style={{ background: hexVon(SEITENFARBE[x] ?? []) }} /> {n}
              </span>
            ),
        )}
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
        : ebene === "nachschub"
          ? VERSORGUNG.map((d) => [d.farbe, d.text])
          : [];
  return (
    <p className="legende">
      {ebene === "menschen" && <strong>Einwohner je km²</strong>}
      {ebene === "nachschub" && <strong>Nachschub, der nach der Entfernung zum Depot ankommt</strong>}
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
function Hinweise({ l }: { l: Lage }) {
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

export function Spiel({ zurListe }: { zurListe: () => void }) {
  const l = useLage();
  if (!l.a || !l.server) return <main className="warten" aria-busy="true" />;
  return <Drin l={l} a={l.a} zurListe={zurListe} />;
}
function Drin({ l, a, zurListe }: { l: Lage; a: Ansicht; zurListe: () => void }) {
  const server = l.server as NonNullable<Lage["server"]>;
  const breit = useMedium("(min-width: 900px)");
  const wenigBewegung = useMedium("(prefers-reduced-motion: reduce)");
  const [ruhigWahl, setzeRuhig] = useState(() => lies("ruhig"));
  const ruhig = ruhigWahl === null ? wenigBewegung : ruhigWahl === "1";
  const [ebene, setzeEbene] = useState<Ebene>("staaten");
  const [ebenenAuf, setzeEbenenAuf] = useState(false);
  const [tafel, setzeTafel] = useState<Tafel | null>(null);
  const [modus, setzeModus] = useState<Modus | null>(null);
  const [fenster, setzeFenster] = useState<"suche" | "leute" | "einstellungen" | null>(null);
  const [da, setzeDa] = useState<{ globus: Globus; karte: Karte } | null>(null);
  const zu = useCallback(() => setzeFenster(null), []);
  const k = da?.karte;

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

  const { ich, welt: politik, truppen, fremde, zeit, armeen, besitz, durchmarsch } = a;
  const seiten = useMemo(() => (k ? seitenVon(k, { ich, welt: politik }) : null), [k, ich, politik]);
  const trupps = useMemo(() => (seiten ? truppsVon({ truppen, fremde, zeit }, seiten) : []), [truppen, fremde, zeit, seiten]);
  const armee = tafel?.art === "armee" ? tafel.id : modus ? modus.armee : 0;
  const pfeile = useMemo(() => (k ? pfeileVon(k, { truppen, armeen }, armee) : []), [k, truppen, armeen, armee]);
  const versorgung = useMemo(
    () => (k && seiten && ebene === "nachschub" ? versorgungVon(k, { besitz, durchmarsch }, seiten) : null),
    [k, seiten, ebene, besitz, durchmarsch],
  );

  const ichNr = k ? staatNr(k, a.ich.staat) : -1;
  const mein = k?.staaten[ichNr];
  if (!mein && ebene === "nachschub") setzeEbene("staaten");
  if (!mein && tafel && tafel.art !== "ort" && tafel.art !== "aussen") setzeTafel(null);

  // Beim ersten Öffnen zum eigenen Staat, sonst nach Europa
  const start = useRef(true);
  useEffect(() => {
    if (!da || !start.current) return;
    start.current = false;
    const s = staatNr(da.karte, a.ich.staat);
    if (s >= 0) da.globus.fliegeZuStaat(s);
  }, [da, a.ich.staat]);

  // Neues seit dem Öffnen: Kriege und Verträge erscheinen kurz im Bild, Kämpfe nur als Zähler
  const letzteMeldung = Math.max(0, ...Object.keys(a.meldungen).map(Number));
  const gelesen = useRef({ staat: a.ich.staat, bis: letzteMeldung, gezeigt: letzteMeldung });
  if (gelesen.current.staat !== a.ich.staat) gelesen.current = { staat: a.ich.staat, bis: letzteMeldung, gezeigt: letzteMeldung };
  if (tafel?.art === "meldungen") gelesen.current.bis = letzteMeldung;
  const ungelesen = Object.values(a.meldungen).filter((m) => m.id > gelesen.current.bis).length;
  const { meldungen } = a;
  useEffect(() => {
    const neu = Object.values(meldungen).filter((m) => m.id > gelesen.current.gezeigt && (m.art === "krieg" || m.art === "diplomatie"));
    gelesen.current.gezeigt = letzteMeldung;
    const m = neu.at(-1);
    if (m) welt.hinweis(m.text);
  }, [meldungen, letzteMeldung]);

  const oeffne = (t: Tafel | null) => {
    setzeModus(null);
    setzeEbenenAuf(false);
    setzeTafel(t);
  };
  const zeige = (zelle: number) => da?.globus.fliegeZuZelle(zelle, 0.16);
  const antworte = async (zelle: number) => {
    if (!modus || !k || !seiten) return;
    const s = besitzVon(k, a, zelle);
    const fremd = seiten[s] !== ICH && seiten[s] !== FREUND;
    let aktion: Aktion;
    let text: string;
    const ort = wo(k, zelle);
    if (modus.art === "marsch") {
      aktion = { typ: "brigade.marsch", brigaden: modus.brigaden, ziel: zelle };
      text = `Unterwegs nach ${ort}.`;
    } else if (modus.art === "ziel") {
      aktion = { typ: "armee.ziel", armee: modus.armee, ziel: zelle };
      text = `Angriffsziel ${ort}. Der Plan reift.`;
    } else if (modus.art === "reserve") {
      aktion = { typ: "armee.auftrag", armee: modus.armee, auftrag: "reserve", anker: zelle, gegner: -1, abstand: 0 };
      text = `In Reserve nach ${ort}.`;
    } else {
      if (!fremd && !seiten.includes(FEIND)) {
        welt.hinweis("Ihr seid in keinem Krieg. Tippe auf das Nachbarland, vor dem die Armee stehen soll.", false);
        return;
      }
      aktion = {
        typ: "armee.auftrag",
        armee: modus.armee,
        auftrag: modus.art,
        anker: zelle,
        gegner: fremd ? s : -1,
        abstand: modus.art === "linie" ? 2 : 0,
      };
      text = fremd ? `Front gegen ${nameVon(k, s)} bezogen.` : "Front zugewiesen.";
    }
    if ((await welt.tu(aktion, text)).ok) oeffne({ art: "armee", id: modus.armee });
  };
  const tippe = (zelle: number | null, marke: Marke | null) => {
    setzeEbenenAuf(false);
    if (modus) {
      if (zelle !== null) void antworte(zelle);
      return;
    }
    if (marke?.seite === ICH) oeffne({ art: "armee", id: marke.armee });
    else if (marke) oeffne({ art: "ort", zelle: marke.zelle });
    else oeffne(zelle === null ? null : { art: "ort", zelle });
  };
  const geheZu = (z: Ziel) => {
    if (!da) return;
    zu();
    let zelle: number | null;
    if (z.art === "staat") {
      da.globus.fliegeZuStaat(z.nr);
      const h = da.karte.staaten[z.nr]?.haupt ?? -1;
      zelle = h >= 0 ? h : null;
    } else {
      da.globus.fliege(z.b, z.l, 0.12);
      zelle = da.globus.zelleBei(z.b, z.l);
    }
    // Wer gerade ein Ziel sucht, wählt es auch über die Suche. So geht alles ohne Zeigen auf die Karte.
    if (modus && zelle !== null) void antworte(zelle);
    else oeffne(zelle === null ? null : { art: "ort", zelle });
  };

  const gesehen = useRef(0);
  const letzte = l.chat.filter((c) => c.von !== a.ich.id).at(-1)?.id ?? 0;
  if (fenster === "leute") gesehen.current = letzte;
  // Alte Nachrichten vom Verbindungsaufbau gelten als gelesen
  const erste = useRef(true);
  if (erste.current && l.chat.length) {
    erste.current = false;
    gesehen.current = letzte;
  }
  const neu = letzte > gesehen.current;
  const s: Steuerung | null =
    k && seiten ? { k, a, seiten, oeffne, frage: setzeModus, zeige, zeigeStaat: (nr) => geheZu({ art: "staat", nr }) } : null;
  // Beim Zielen gehört der Bildschirm der Karte
  const offen = !!tafel && !!s && !modus;
  const inhalt = (x: Steuerung, t: Tafel): ReactNode => {
    switch (t.art) {
      case "ort":
        return <Ort s={x} zelle={t.zelle} />;
      case "armee":
        return <Armee key={t.id} s={x} id={t.id} />;
      case "heer":
        return <Heer s={x} />;
      case "ruestung":
        return <Ruestung s={x} />;
      case "aussen":
        return <Aussen s={x} />;
      case "meldungen":
        return <Meldungen s={x} />;
    }
  };
  const tafelTitel = tafel?.art === "ort" ? "Auskunft" : tafel?.art === "armee" ? "Armee" : TAFELN.find((x) => x[0] === tafel?.art)?.[1];
  const angebote = a.angebote.filter((g) => g.an === ichNr).length;

  return (
    <div className="spiel">
      <Suspense fallback={<div className="globus" />}>
        <GlobusBild
          ebene={ebene}
          zelle={tafel?.art === "ort" ? tafel.zelle : null}
          fuehrung={fuehrung}
          seiten={seiten}
          besitz={besitz}
          trupps={trupps}
          pfeile={pfeile}
          armee={armee}
          versorgung={versorgung}
          ruhig={ruhig}
          links={offen && breit ? 384 : 0}
          unten={offen && !breit ? Math.round(innerHeight * 0.46) : 0}
          tippe={tippe}
          fertig={setzeDa}
        />
      </Suspense>
      <header className="kopf">
        <div className="zeit">
          <Uhr l={l} />
          <Tempo a={a} server={server} />
        </div>
        <div className="leiste">
          {mein && (
            <button type="button" className="mein" onClick={() => geheZu({ art: "staat", nr: ichNr })}>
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
      <Hinweise l={l} />
      {modus ? (
        <div className="aufforderung frage-karte" role="status">
          <span>{FRAGE[modus.art]}</span>
          <button type="button" className="textknopf" onClick={() => setzeModus(null)}>
            Abbrechen
          </button>
        </div>
      ) : (
        da && !mein && tafel === null && <p className="aufforderung">Tippe auf einen Staat und übernimm ihn</p>
      )}
      <div className={`unten${offen ? " verdeckt" : ""}`}>
        <div className={`ebenenblock${ebenenAuf ? " auf" : ""}`} id="ebenen">
          <Legende ebene={ebene} seiten={seiten} />
          <div className="ebenen" role="radiogroup" aria-label="Kartenebene">
            {EBENEN.filter(([x]) => mein || x !== "nachschub").map(([x, n]) => (
              // biome-ignore lint/a11y/useSemanticElements: Knöpfe mit Radiorolle, damit sie sich wie eine Leiste gestalten lassen
              <button key={x} type="button" role="radio" aria-checked={x === ebene} onClick={() => setzeEbene(x)}>
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>
      <nav className={`tafeln${offen ? " verdeckt" : ""}`} aria-label="Führung">
        <button
          type="button"
          className="nur-schmal"
          aria-expanded={ebenenAuf}
          aria-controls="ebenen"
          onClick={() => setzeEbenenAuf(!ebenenAuf)}
        >
          <Zeichen n="ebenen" />
          Karte
        </button>
        {TAFELN.filter(([x]) => mein || x === "aussen").map(([x, n]) => {
          const zahl = x === "meldungen" ? ungelesen : x === "aussen" ? angebote : 0;
          return (
            <button
              key={x}
              type="button"
              aria-pressed={tafel?.art === x}
              aria-label={zahl ? `${n}, ${zahl} neu` : n}
              onClick={() => oeffne(tafel?.art === x ? null : { art: x })}
            >
              <Zeichen n={x} />
              <span className="lang">{n}</span>
              <span className="kurz">{x === "aussen" ? "Außen" : n}</span>
              {zahl > 0 && <b className="ziffern">{zahl > 99 ? "99+" : zahl}</b>}
            </button>
          );
        })}
      </nav>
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
      {offen && s && tafel && (
        <aside className="auskunft" aria-label={tafelTitel}>
          {inhalt(s, tafel)}
        </aside>
      )}
      {fenster === "suche" && da && <Suche karte={da.karte} waehle={geheZu} zu={zu} />}
      {fenster === "leute" && (
        <Leute a={a} server={server} karte={k ?? null} geheZu={(id) => k && geheZu({ art: "staat", nr: staatNr(k, id) })} zu={zu} />
      )}
      {fenster === "einstellungen" && (
        <Einstellungen
          a={a}
          server={server}
          karte={k ?? null}
          ruhig={ruhig}
          setzeRuhig={(x) => {
            setzeRuhig(x ? "1" : "0");
            merke("ruhig", x ? "1" : "0");
          }}
          zurListe={zurListe}
          zu={zu}
        />
      )}
    </div>
  );
}
