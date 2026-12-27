/** Leinwand des Globus. Three.js und Kartendaten kommen erst hier dazu, damit die Anmeldung sofort da ist. */
import { useEffect, useRef, useState } from "react";
import type { Karte } from "../shared/karte.ts";
import {
  type Bedienung,
  type Ebene,
  type Eingabe,
  type Gefechtszeichen,
  Globus,
  type Kesselzeichen,
  type Luftbild,
  type Pfeil,
  type Seebild,
  SCHRIFTEN,
  type Trupp,
  type Wechsel,
  type Weg,
} from "./globus/globus.ts";
import { ladeWelt } from "./globus/laden.ts";
import type { Bewegung, Rgb } from "./globus/netz.ts";
import { Knopf } from "./teile.tsx";

export default function GlobusBild(p: {
  ebene: Ebene;
  zelle: number | null;
  fuehrung: Map<string, string>;
  seiten: Uint8Array | null;
  besitz: Record<string, number>;
  recht: Record<string, number>;
  trupps: Trupp[];
  pfeile: Pfeil[];
  /** Hervorgehobene eigene Brigaden */
  wahl: ReadonlySet<number>;
  gefechte: Gefechtszeichen[];
  wechsel: Wechsel[];
  bewegung: Bewegung;
  kessel: Kesselzeichen[];
  /** Atomar zerstörte Städte */
  atomorte: readonly Rgb[];
  wege: Weg[];
  plan: Eingabe | null;
  /** Ein Finger zeichnet oder zieht an Griffen */
  zeichnen: boolean;
  /** Ein Finger zieht einen Rahmen auf */
  rahmen: boolean;
  versorgung: Uint8Array | null;
  /** Ergebnis eines Planspiels */
  vorhersage: Uint8Array | null;
  luft: Luftbild | null;
  see: Seebild | null;
  ruhig: boolean;
  links: number;
  unten: number;
  /** Verbände sind gewählt und warten auf ein Ziel */
  zielt: boolean;
  tun: Bedienung;
  fertig: (g: { globus: Globus; karte: Karte } | null) => void;
}) {
  const leinwand = useRef<HTMLCanvasElement>(null);
  const tafel = useRef<HTMLCanvasElement>(null);
  const jetzt = useRef(p);
  jetzt.current = p;
  const [globus, setze] = useState<Globus | null>(null);
  const [anteil, setzeAnteil] = useState(0);
  const [fehler, setzeFehler] = useState<"" | "netz" | "webgl">("");

  useEffect(() => {
    const l = leinwand.current;
    const t = tafel.current;
    if (!l || !t) return;
    let aus = false;
    let g: Globus | null = null;
    let o: ResizeObserver | null = null;
    let r: ReturnType<typeof Globus.neuerRenderer>;
    try {
      r = Globus.neuerRenderer(l);
    } catch {
      setzeFehler("webgl");
      return;
    }
    Promise.all([ladeWelt(r.capabilities.maxTextureSize, setzeAnteil), ...SCHRIFTEN.map((x) => document.fonts.load(x))]).then(
      ([d]) => {
        if (aus) return;
        const neu = new Globus(l, t, r, d, {
          tippe: (x) => jetzt.current.tun.tippe(x),
          rechts: (x) => jetzt.current.tun.rechts(x),
          rahme: (x) => jetzt.current.tun.rahme(x),
          zeichne: (x) => jetzt.current.tun.zeichne(x),
          schwebe: (x) => jetzt.current.tun.schwebe(x),
          zieheTruppen: (x, fertig) => jetzt.current.tun.zieheTruppen(x, fertig),
          griff: (nr, zelle, fertig) => jetzt.current.tun.griff(nr, zelle, fertig),
        });
        g = neu;
        neu.ruhig = jetzt.current.ruhig;
        o = new ResizeObserver(() => neu.groesse(l.clientWidth, l.clientHeight, jetzt.current.links, jetzt.current.unten));
        o.observe(l);
        neu.groesse(l.clientWidth, l.clientHeight, jetzt.current.links, jetzt.current.unten);
        setze(neu);
        jetzt.current.fertig({ globus: neu, karte: d.karte });
      },
      (e) => {
        console.error(e);
        if (!aus) setzeFehler("netz");
      },
    );
    return () => {
      aus = true;
      o?.disconnect();
      jetzt.current.fertig(null);
      if (g) g.stopp();
      else r.dispose();
    };
  }, []);

  // Reihenfolge zählt: Farben und Auswahl setzen auf dem Besitz auf
  useEffect(() => void globus?.setzeBesitz(p.besitz), [globus, p.besitz]);
  useEffect(() => void globus?.setzeRecht(p.recht), [globus, p.recht]);
  useEffect(() => void (p.seiten && globus?.setzeSeiten(p.seiten)), [globus, p.seiten]);
  useEffect(() => void globus?.setzeVersorgung(p.versorgung), [globus, p.versorgung]);
  useEffect(() => void globus?.setzeVorhersage(p.vorhersage), [globus, p.vorhersage]);
  useEffect(() => void globus?.setzeLuft(p.luft), [globus, p.luft]);
  useEffect(() => void globus?.setzeSee(p.see), [globus, p.see]);
  useEffect(() => void globus?.setzeEbene(p.ebene), [globus, p.ebene]);
  useEffect(() => void globus?.setzeTrupps(p.trupps), [globus, p.trupps]);
  useEffect(() => void globus?.setzeWahl(p.wahl), [globus, p.wahl]);
  useEffect(() => void globus?.setzeGefechte(p.gefechte), [globus, p.gefechte]);
  useEffect(() => void globus?.setzeWechsel(p.wechsel), [globus, p.wechsel]);
  useEffect(() => void globus?.setzeBewegung(p.bewegung), [globus, p.bewegung]);
  useEffect(() => void globus?.setzeKessel(p.kessel), [globus, p.kessel]);
  useEffect(() => void globus?.setzeAtomorte(p.atomorte), [globus, p.atomorte]);
  useEffect(() => void globus?.setzeMarschwege(p.wege), [globus, p.wege]);
  useEffect(() => {
    if (globus) globus.rahmenModus = p.rahmen;
  }, [globus, p.rahmen]);
  useEffect(() => {
    if (globus) globus.zeichenModus = p.zeichnen;
  }, [globus, p.zeichnen]);
  useEffect(() => {
    if (globus) globus.zielModus = p.zielt;
  }, [globus, p.zielt]);
  useEffect(() => void globus?.setzePlan(p.plan), [globus, p.plan]);
  useEffect(() => void globus?.setzePfeile(p.pfeile), [globus, p.pfeile]);
  useEffect(() => void globus?.zeigeAuswahl(p.zelle), [globus, p.zelle]);
  useEffect(() => void globus?.setzeFuehrung(p.fuehrung), [globus, p.fuehrung]);
  useEffect(() => {
    if (globus) globus.ruhig = p.ruhig;
  }, [globus, p.ruhig]);
  useEffect(() => {
    const l = leinwand.current;
    if (globus && l) globus.groesse(l.clientWidth, l.clientHeight, p.links, p.unten);
  }, [globus, p.links, p.unten]);

  return (
    <div className="globus">
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: Die Karte hat eigene Tastenbefehle, dafür gibt es die Rolle „application“ */}
      <canvas
        ref={leinwand}
        tabIndex={0}
        role="application"
        aria-label="Weltkarte. Pfeiltasten drehen, Plus und Minus zoomen, Eingabe wählt den Ort in der Mitte. Alle Staaten stehen auch in der Suche."
      />
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: Nur Beschriftung, nicht fokussierbar */}
      <canvas ref={tafel} className="tafel" aria-hidden="true" />
      {!globus && !fehler && (
        <div className="laedt" role="status">
          <p>Karte wird geladen</p>
          <progress max={1} value={anteil} aria-label="Fortschritt" />
        </div>
      )}
      {fehler && (
        <div className="laedt" role="alert">
          <p>
            {fehler === "webgl"
              ? "Dieses Gerät kann den Globus nicht anzeigen, weil WebGL 2 fehlt."
              : "Die Karte konnte nicht geladen werden."}
          </p>
          {fehler === "netz" && (
            <Knopf art="haupt" tu={() => location.reload()}>
              Noch einmal versuchen
            </Knopf>
          )}
        </div>
      )}
    </div>
  );
}
