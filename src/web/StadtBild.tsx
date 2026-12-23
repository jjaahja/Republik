/** Leinwand der 3D-Stadt mit anklickbaren Schildern. */
import { useEffect, useRef, useState } from "react";
import type { Ansicht } from "../sim/index.ts";
import { type Schild, Stadt, type Ziel } from "./stadt/szene.ts";

export interface StadtGriff {
  fliegeZu(id: string): void;
  ueberblick(): void;
}
export default function StadtBild(p: {
  a: Ansicht;
  ruhig: boolean;
  links: number;
  unten: number;
  klick: (z: Ziel | null) => void;
  griff: (g: StadtGriff | null) => void;
}) {
  const leinwand = useRef<HTMLCanvasElement>(null);
  const tafeln = useRef<HTMLDivElement>(null);
  const stadt = useRef<Stadt | null>(null);
  const jetzt = useRef(p);
  jetzt.current = p;
  const [geht, setzeGeht] = useState(true);

  useEffect(() => {
    const l = leinwand.current;
    const t = tafeln.current;
    if (!l || !t) return;
    const knoten = new Map<string, HTMLButtonElement>();
    const male = (liste: { s: Schild; x: number; y: number }[]) => {
      const da = new Set<string>();
      for (const { s, x, y } of liste) {
        const k = s.art + s.id;
        da.add(k);
        let n = knoten.get(k);
        if (!n) {
          n = document.createElement("button");
          n.type = "button";
          n.tabIndex = -1;
          n.append(document.createElement("strong"), document.createElement("span"));
          n.onclick = () => jetzt.current.klick({ art: s.art === "firma" ? "firma" : "spieler", id: s.id });
          knoten.set(k, n);
          t.append(n);
        }
        const [name, zusatz] = n.children;
        if (name && name.textContent !== s.text) name.textContent = s.text;
        if (zusatz && zusatz.textContent !== s.zusatz) zusatz.textContent = s.zusatz;
        n.className = `schild${s.eigen ? " eigen" : ""}${s.art === "haus" ? " haus" : ""}`;
        n.style.setProperty("--f", s.farbe);
        n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      for (const [k, n] of knoten)
        if (!da.has(k)) {
          n.remove();
          knoten.delete(k);
        }
    };
    let s: Stadt;
    try {
      s = new Stadt(l, (z) => jetzt.current.klick(z), male);
    } catch {
      setzeGeht(false);
      return;
    }
    stadt.current = s;
    s.ruhig = jetzt.current.ruhig;
    const passe = () => s.groesse(l.clientWidth, l.clientHeight, jetzt.current.links, jetzt.current.unten);
    passe();
    const o = new ResizeObserver(passe);
    o.observe(l);
    s.zeige(jetzt.current.a);
    s.start();
    jetzt.current.griff({ fliegeZu: (id) => s.fliegeZu(id), ueberblick: () => s.ueberblick() });
    return () => {
      o.disconnect();
      jetzt.current.griff(null);
      s.stopp();
      t.replaceChildren();
      stadt.current = null;
    };
  }, []);

  useEffect(() => stadt.current?.zeige(p.a), [p.a]);
  useEffect(() => {
    const s = stadt.current;
    const l = leinwand.current;
    if (!s || !l) return;
    s.ruhig = p.ruhig;
    s.groesse(l.clientWidth, l.clientHeight, p.links, p.unten);
    s.zeige(jetzt.current.a);
  }, [p.ruhig, p.links, p.unten]);

  return (
    <div className="stadt">
      <canvas
        ref={leinwand}
        aria-label={`Stadtansicht von ${p.a.land.name}. Alle Firmen stehen auch in der Liste unter Wirtschaft, Markt.`}
        role="img"
      />
      <div className="tafeln" ref={tafeln} aria-hidden="true" />
      {!geht && <p className="ohne3d">Dieses Gerät kann die 3D-Stadt nicht anzeigen. Alles andere funktioniert.</p>}
    </div>
  );
}
