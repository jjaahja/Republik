/** Einführung: Karte mit dem nächsten Schritt und ein Ring um den Knopf, der dafür gebraucht wird. */
import { useEffect, useMemo, useRef, useState } from "react";
import { type Blick, eigeneZellen, SCHRITTE, weiter } from "./schritte.ts";
import type { Lehre } from "./Spiel.tsx";
import { Knopf, Zeichen } from "./teile.tsx";

const ALLE_MS = 200;
const name = (e: Element) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim();
const frei = (e: Element) => {
  const r = e.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const oben = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return !!oben && (e.contains(oben) || oben.classList.contains("ring"));
};
/** Der erste gesuchte Knopf, den man gerade antippen kann. Liegt er in einer Tafel weiter unten, rollt sie einmal dorthin. */
function finde(knoepfe: readonly RegExp[], gerollt: Set<Element>): Element | null {
  const alle = [...document.querySelectorAll(".spiel button:not(:disabled)")].filter((e) => !e.closest(".lehre"));
  for (const x of knoepfe) {
    const l = alle.filter((e) => x.test(name(e)) && e.getClientRects().length > 0);
    const da = l.find(frei);
    if (da) return da;
    const e = l.find((y) => y.closest(".auskunft") && !gerollt.has(y));
    if (e) {
      gerollt.add(e);
      e.scrollIntoView({ block: "center" });
      return null;
    }
  }
  return null;
}
function Ring({ knoepfe }: { knoepfe: readonly RegExp[] }) {
  const r = useRef<HTMLDivElement>(null);
  const suche = useRef(knoepfe);
  suche.current = knoepfe;
  useEffect(() => {
    const gerollt = new Set<Element>();
    const setze = () => {
      const ring = r.current;
      if (!ring) return;
      const e = finde(suche.current, gerollt);
      ring.hidden = !e;
      if (!e) return;
      const b = e.getBoundingClientRect();
      Object.assign(ring.style, { left: `${b.x - 5}px`, top: `${b.y - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px` });
    };
    setze();
    const t = setInterval(setze, ALLE_MS);
    return () => clearInterval(t);
  }, []);
  return <div ref={r} className="ring" hidden />;
}

/** Hat jemand die Karte selbst bewegt? Zählt ab einem deutlichen Zug, Mausrad, Pfeiltasten und die Zoomknöpfe. */
function useBewegt() {
  const [bewegt, setze] = useState(false);
  useEffect(() => {
    if (bewegt) return;
    let start: [number, number] | null = null;
    const aufKarte = (e: Event) => e.target instanceof HTMLCanvasElement;
    const runter = (e: PointerEvent) => {
      start = aufKarte(e) ? [e.clientX, e.clientY] : null;
    };
    const zieht = (e: PointerEvent) => {
      if (start && e.buttons && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 40) setze(true);
    };
    const rad = (e: Event) => aufKarte(e) && setze(true);
    const taste = (e: KeyboardEvent) => aufKarte(e) && /^(Arrow|[+-]$)/.test(e.key) && setze(true);
    const klick = (e: Event) => e.target instanceof Element && e.target.closest(".zoom") && setze(true);
    const o = { capture: true, passive: true };
    addEventListener("pointerdown", runter, o);
    addEventListener("pointermove", zieht, o);
    addEventListener("wheel", rad, o);
    addEventListener("keydown", taste, o);
    addEventListener("click", klick, o);
    return () => {
      removeEventListener("pointerdown", runter, o);
      removeEventListener("pointermove", zieht, o);
      removeEventListener("wheel", rad, o);
      removeEventListener("keydown", taste, o);
      removeEventListener("click", klick, o);
    };
  }, [bewegt]);
  return bewegt;
}

export default function Einfuehrung(p: {
  blick: Omit<Blick, "bewegt" | "anfang">;
  zeige: (zelle: number, hoehe?: number) => void;
  /** Beendet die Frage auf der Karte. Sie steht hier, damit nicht zwei Hinweise die Karte verdecken. */
  zurueck: () => void;
  lehre: Lehre;
}) {
  const bewegt = useBewegt();
  const [anfang] = useState(() => eigeneZellen(p.blick));
  const [schritt, setze] = useState(0);
  const blick: Blick = { ...p.blick, bewegt, anfang };
  const n = weiter(schritt, blick);
  if (n > schritt) setze(n);
  const s = SCHRITTE[n];
  const hinweis = s?.hinweis(blick);
  // Die Leiste mit der Frage zur Karte und Meldungen rücken unter diese Karte
  const karte = useRef<HTMLElement>(null);
  useEffect(() => {
    const e = karte.current;
    const rahmen = e?.parentElement;
    if (!e || !rahmen) return;
    const o = new ResizeObserver(() => rahmen.style.setProperty("--lehre", `${e.offsetHeight + 8}px`));
    o.observe(e);
    return () => {
      o.disconnect();
      rahmen.style.removeProperty("--lehre");
    };
  }, []);
  const muster = useMemo(() => hinweis?.knoepfe.map(String).join() ?? "", [hinweis]);
  return (
    <>
      <section ref={karte} className="lehre" aria-label="Einführung">
        {s && hinweis ? (
          <>
            <header>
              <span className="ziffern">
                Schritt {n + 1} von {SCHRITTE.length}
              </span>
              <strong>{s.titel}</strong>
              <button type="button" className="rund" aria-label="Einführung beenden" onClick={p.lehre.ende}>
                <Zeichen n="zu" g={18} />
              </button>
            </header>
            <p aria-live="polite">{hinweis.text}</p>
            <div className="lehrwege">
              {hinweis.ort !== undefined && (p.blick.modus || !p.blick.tafel) && (
                <button type="button" className="textknopf" onClick={() => p.zeige(hinweis.ort as number, 0.09)}>
                  Auf der Karte zeigen
                </button>
              )}
              {p.blick.modus && (
                <button type="button" className="textknopf" onClick={p.zurueck}>
                  Abbrechen
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <header>
              <strong>Geschafft</strong>
            </header>
            <p>
              Front, Angriffslinie, Nachschub und Frieden: Das ist der Kern. Größere Angriffe mit mehreren Armeen planst du unter „Planen“
              in der Leiste der Armeen. Unter „Heer“ schlägt dir der Stab vor, was als Nächstes sinnvoll ist, und ein Fragezeichen erklärt
              jeden Begriff.
            </p>
            <div className="reihe">
              <Knopf art="haupt" tu={p.lehre.ende}>
                Losspielen
              </Knopf>
              <Knopf tu={p.lehre.nochmal}>Noch einmal</Knopf>
            </div>
          </>
        )}
      </section>
      {hinweis && hinweis.knoepfe.length > 0 && <Ring key={`${n}/${muster}`} knoepfe={hinweis.knoepfe} />}
    </>
  );
}
