/** Verlauf eines Gefechts: Kurve über und unter der Mitte, Wendepunkte darauf und als Liste. */
import { type PointerEvent, useId, useState } from "react";
import { KIPPT, type Wendesicht } from "../shared/gefecht.ts";
import type { Verlaufsicht } from "../sim/index.ts";
import { uhrzeit } from "./format.ts";
import { spieldatum } from "./spieldatum.ts";
import type { Steuerung } from "./steuerung.ts";
import { kurveVon, standBei, wendetext } from "./verlaufslage.ts";

const [B, H, RAND, OBEN] = [340, 132, 8, 8];
const tag = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", timeZone: "UTC" });

export function Verlaufsbild({ s, id, x }: { s: Steuerung; id: number; x: Verlaufsicht }) {
  const { a } = s;
  const clip = useId();
  /** Gewählte Stunde seit Beginn, null = der letzte Stand */
  const [wahl, setze] = useState<number | null>(null);
  const kurve = kurveVon(a, id);
  const ende = kurve.at(-1)?.[0] ?? 0;
  if (kurve.length < 2) return <p className="leise">Der Verlauf erscheint nach den ersten Stunden.</p>;
  const px = (t: number) => RAND + ((B - 2 * RAND) * Math.min(t, ende)) / Math.max(1, ende);
  const py = (w: number) => OBEN + ((H - 2 * OBEN) * (100 - w)) / 100;
  const mitte = py(50);
  const linie = kurve.map(([t, w], i) => `${i ? "L" : "M"}${px(t).toFixed(1)} ${py(w).toFixed(1)}`).join("");
  const flaeche = `${linie}L${px(ende)} ${mitte}L${px(kurve[0]?.[0] ?? 0)} ${mitte}Z`;
  const zeit = (h: number) => {
    const d = spieldatum(a.zeit.start, x.seit + h);
    return `${tag.format(d)}, ${uhrzeit(d)}`;
  };
  const t = Math.min(wahl ?? ende, ende);
  const wert = Math.round(standBei(kurve, t));
  const satz = `${zeit(t)}: ${wert} % für uns`;
  const waehle = (h: number) => setze(Math.max(0, Math.min(ende, Math.round(h))));
  const zeige = (e: PointerEvent<HTMLElement>) => {
    if (e.type === "pointermove" && !e.buttons && e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    waehle(((((e.clientX - r.left) / r.width) * B - RAND) / (B - 2 * RAND)) * ende);
  };
  const marke = ([stunde, grund, richtung, , eigen]: Wendesicht) => {
    const h = stunde - x.seit;
    const kippt = grund === KIPPT;
    return (
      <circle
        key={`${stunde}/${grund}/${eigen}`}
        className={richtung > 0 ? "gut" : "schlecht"}
        cx={px(h)}
        cy={py(standBei(kurve, h))}
        r={kippt ? 5.5 : 3.5}
      />
    );
  };
  return (
    <div className="verlauf">
      <p className="verlaufwert ziffern" aria-live="polite">
        {satz}
      </p>
      <div
        className="kurvenfeld"
        role="slider"
        tabIndex={0}
        aria-label="Verlauf des Gefechts"
        aria-valuemin={0}
        aria-valuemax={ende}
        aria-valuenow={t}
        aria-valuetext={satz}
        onPointerDown={zeige}
        onPointerMove={zeige}
        onPointerLeave={(e) => e.pointerType === "mouse" && setze(null)}
        onKeyDown={(e) => {
          const weit = Math.max(1, Math.round(ende / 24));
          const neu = { ArrowLeft: t - weit, ArrowRight: t + weit, Home: 0, End: ende }[e.key];
          if (neu === undefined) return;
          e.preventDefault();
          waehle(neu);
        }}
      >
        <svg viewBox={`0 0 ${B} ${H}`} aria-hidden="true">
          <clipPath id={`${clip}o`}>
            <rect x="0" y="0" width={B} height={mitte} />
          </clipPath>
          <clipPath id={`${clip}u`}>
            <rect x="0" y={mitte} width={B} height={H - mitte} />
          </clipPath>
          <path className="gut" d={flaeche} clipPath={`url(#${clip}o)`} />
          <path className="schlecht" d={flaeche} clipPath={`url(#${clip}u)`} />
          <line className="mitte" x1={RAND} x2={B - RAND} y1={mitte} y2={mitte} />
          <path className="kurve" d={linie} />
          {x.wende.map(marke)}
          <line className="zeiger" x1={px(t)} x2={px(t)} y1={OBEN} y2={H - OBEN} />
          <circle className="zeiger" cx={px(t)} cy={py(standBei(kurve, t))} r="4" />
        </svg>
      </div>
      <p className="kurvenachse leise" aria-hidden="true">
        <span>{zeit(0)}</span>
        <span>{x.bis < 0 ? "jetzt" : zeit(ende)}</span>
      </p>
      {x.wende.length > 0 ? (
        <ol className="wendepunkte">
          {[...x.wende].reverse().map((w) => (
            <li key={`${w[0]}/${w[1]}/${w[4]}`} className={w[2] > 0 ? "gut" : "schlecht"}>
              <button type="button" aria-pressed={wahl === w[0] - x.seit} onClick={() => waehle(w[0] - x.seit)}>
                <time>{zeit(w[0] - x.seit)}</time>
                <span className={w[1] === KIPPT ? "kippt" : undefined}>
                  <span className="verborgen">{w[2] > 0 ? "Hilft uns: " : "Schadet uns: "}</span>
                  {wendetext(w)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="leise">{x.bis < 0 ? "Noch hat" : "Es hat"} sich nichts Wesentliches geändert.</p>
      )}
    </div>
  );
}
