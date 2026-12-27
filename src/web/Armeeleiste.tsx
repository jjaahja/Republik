/** Armeen und Armeegruppen am unteren Rand der Karte: wählen, befehlen, sehen, wie es ihnen geht. */
import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef } from "react";
import { spiel } from "../../spiel.config.ts";
import { auftrag } from "./Angriff.tsx";
import { type Armeekarte, ausschnitt, type Befehl, befehle, gleich, type Kartengruppe, karten, TUN, tasten } from "./armeeleiste.ts";
import { Befehlszeile } from "./Befehlszeile.tsx";
import { bisZumZiel, kmText } from "./frontstand.ts";
import { eigeneFronten, waehleFront } from "./frontlage.ts";
import { zeichneFuer } from "./Schlachtplan.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Zeichen } from "./teile.tsx";
import { brigaden } from "./Verband.tsx";
import { welt } from "./welt.ts";

const lageVon = (stand: number) => (stand < 0 ? "" : stand >= 55 ? "gut" : stand <= 45 ? "schlecht" : "offen");

/** Wählt Armeen, ohne die große Tafel zu öffnen. Noch einmal dieselben: Die Karte fährt hin. */
function waehle(s: Steuerung, da: readonly number[], ids: number[], dazu: boolean) {
  if (dazu) {
    const raus = ids.every((n) => da.includes(n));
    const neu = raus ? da.filter((n) => !ids.includes(n)) : [...new Set([...da, ...ids])];
    s.oeffne(neu.length ? { art: "armeen", ids: neu } : null);
    return;
  }
  if (gleich(da, ids)) {
    const x = ausschnitt(s.k, s.a, ids);
    if (x) s.zeige(x.zelle, x.hoehe);
  } else s.oeffne({ art: "armeen", ids });
}

export function tue(s: Steuerung, b: Befehl) {
  const { armeen } = b;
  if (b.grund !== undefined) return welt.hinweis(b.grund, false);
  switch (b.art) {
    case "front": {
      // Gibt es nur eine Front zu einem Feind, ist die gemeint. Die Griffe kürzen sie danach.
      const l = eigeneFronten(s).filter((f) => f.krieg && f.gegner >= 0);
      const mitte = l.length === 1 ? l[0]?.zellen[Math.floor(l[0].zellen.length / 2)] : undefined;
      return s.frage({ art: "front", armeen, wahl: mitte === undefined ? null : waehleFront(s, [mitte]), dazu: true });
    }
    case "ziel":
      return s.frage({ art: "ziel", armeen, vorschau: null });
    case "linie":
    case "keil":
    case "rueckfall":
      return zeichneFuer(s, b.art, armeen);
    case "feuer":
      return s.frage({ art: "feuer", armeen });
    case "start":
      return void welt.tu({ typ: "angriff.start", armeen, in: 0 }, "Der Plan läuft.");
    case "halt":
      return void welt.tu({ typ: "angriff.stopp", armeen }, "Angriff angehalten.");
    case "gruppe": {
      const name = `Armeegruppe ${s.a.gruppen.length + 1}`;
      return void welt.tu({ typ: "gruppe.neu", name, armeen }, `${name} gebildet.`);
    }
    case "mehr": {
      const g = s.a.armeen[armeen[0] as number]?.gruppe ?? 0;
      const ganze = Object.keys(s.a.armeen).filter((n) => s.a.armeen[Number(n)]?.gruppe === g);
      if (armeen.length === 1) return s.oeffne({ art: "armee", id: armeen[0] as number });
      return s.oeffne(g && ganze.length === armeen.length ? { art: "gruppe", id: g } : { art: "plan", armeen });
    }
  }
}

export function Armeeleiste({
  s,
  wahl,
  befiehlt,
  zu,
  setzeZu,
  oben,
  vorn,
  neben,
}: {
  s: Steuerung;
  /** Armeen, um die es gerade geht, auch wenn dazu eine Tafel offen ist */
  wahl: readonly number[];
  /** Die Auswahl stammt aus der Leiste, dann stehen die Befehle daneben */
  befiehlt: boolean;
  zu: boolean;
  setzeZu: (x: boolean) => void;
  /** Leiste für einzelne Brigaden oder ein Gefecht statt der für Armeen */
  oben?: ReactNode;
  /** Zähler der Gefechte vor den Armeen */
  vorn?: ReactNode;
  /** Gemerkte Kampfgruppen hinter den Armeen */
  neben?: ReactNode;
}) {
  const { a, k, seiten } = s;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Die Karten hängen nur an diesen Teilen der Ansicht
  const l = useMemo(() => karten({ k, a, seiten }), [k, seiten, a.truppen, a.armeen, a.gruppen, a.gefechte, a.bewegt, a.besitz]);
  const nummern = useMemo(() => tasten(l), [l]);
  const da = befiehlt ? befehle(s, wahl, a.gruppen.length < spiel.grenzen.gruppenJeStaat) : [];
  // Tasten: 1 bis 9 wählt, Buchstaben befehlen. Nicht beim Schreiben und nicht über einem Dialog.
  const jetzt = useRef({ s, wahl, da, nummern });
  jetzt.current = { s, wahl, da, nummern };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const wo = e.target as HTMLElement | null;
      if (wo?.closest?.("input, select, textarea, dialog, [contenteditable]")) return;
      const j = jetzt.current;
      const nr = /^Digit[1-9]$/.test(e.code) ? Number(e.code.slice(5)) - 1 : -1;
      const ids = j.nummern[nr];
      if (ids) waehle(j.s, j.wahl, ids, e.shiftKey);
      else {
        const b = j.da.find((x) => x.taste === e.key.toUpperCase());
        if (!b) return;
        tue(j.s, b);
      }
      e.preventDefault();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  if (!l.length && !oben) return null;
  const taste = (ids: number[]) => nummern.findIndex((x) => gleich(x, ids)) + 1;
  const allein = wahl.length === 1 ? a.armeen[wahl[0] as number] : undefined;
  const rest = allein ? bisZumZiel({ k, a, seiten }, wahl[0] as number) : null;
  const karte = l.find(
    (g) =>
      g.id &&
      gleich(
        g.armeen.map((x) => x.id),
        wahl,
      ),
  );
  const zahl = l.flatMap((g) => g.armeen).reduce((n, x) => n + (wahl.includes(x.id) ? x.brigaden : 0), 0);
  return (
    <section className={`armeeleiste${zu ? " zu" : ""}`} aria-label="Armeen führen">
      {da.length > 0 && (
        <Befehlszeile
          titel={karte?.name ?? allein?.name ?? `${wahl.length} Armeen`}
          text={`${brigaden(zahl)}${allein ? `. ${auftrag(s, allein)}` : ""}${rest ? `, noch ${rest.km || "unter 5"} km` : ""}`}
          l={da}
          los="start"
          tue={(b) => tue(s, b)}
          zu={() => s.oeffne(null)}
        />
      )}
      {oben}
      <div className="armeekarten">
        <button type="button" className="rund klappe" aria-expanded={!zu} aria-label="Armeen zeigen" onClick={() => setzeZu(!zu)}>
          <Zeichen n={zu ? "hoch" : "runter"} />
        </button>
        {vorn}
        {!zu && (
          <ul>
            {l.map((g) => (
              <Gruppenkarte key={g.id} g={g} wahl={wahl} taste={taste} waehle={(ids, dazu) => waehle(s, wahl, ids, dazu)} />
            ))}
            {neben}
          </ul>
        )}
      </div>
    </section>
  );
}
type Wahl = (ids: number[], dazu: boolean) => void;
const mitUmschalt = (e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => e.shiftKey || e.ctrlKey || e.metaKey;
function Gruppenkarte({
  g,
  wahl,
  taste,
  waehle,
}: {
  g: Kartengruppe;
  wahl: readonly number[];
  taste: (x: number[]) => number;
  waehle: Wahl;
}) {
  const ids = g.armeen.map((x) => x.id);
  const nr = g.id ? taste(ids) : 0;
  return (
    <li className={g.id ? "mit-namen" : undefined}>
      {g.id > 0 && (
        <button
          type="button"
          className="gruppenname"
          aria-pressed={gleich(ids, wahl)}
          aria-label={`Auswahl ${g.name}, ${ids.length === 1 ? "1 Armee" : `${ids.length} Armeen`}`}
          onClick={(e) => waehle(ids, mitUmschalt(e))}
        >
          <span>{g.name}</span>
          <span className="fuss">
            {nr > 0 && <i className="taste">{nr}</i>}
            <Standpunkt stand={g.stand} />
          </span>
        </button>
      )}
      <ul>
        {g.armeen.map((x) => (
          <Armee key={x.id} x={x} an={wahl.includes(x.id)} nr={g.id ? 0 : taste([x.id])} waehle={waehle} />
        ))}
      </ul>
    </li>
  );
}
function Armee({ x, an, nr, waehle }: { x: Armeekarte; an: boolean; nr: number; waehle: Wahl }) {
  // Am Handy gibt es keine Umschalttaste: Langes Drücken nimmt eine Armee dazu
  const lang = useRef(0);
  const war = useRef(false);
  const los = () => clearTimeout(lang.current);
  const halte = (e: PointerEvent) => {
    war.current = false;
    if (e.pointerType === "mouse") return;
    lang.current = window.setTimeout(() => {
      war.current = true;
      waehle([x.id], true);
    }, 450);
  };
  const p = (n: number) => `${Math.round(n * 100)}%`;
  return (
    <li>
      <button
        type="button"
        className="armeekarte"
        aria-pressed={an}
        aria-label={[
          `Auswahl ${x.name}, ${brigaden(x.brigaden)}, ${TUN[x.tun]}`,
          `Kampffähigkeit ${p(x.orga).replace("%", " %")}`,
          ...(x.plan >= 0 ? [`Vorbereitung ${p(x.plan).replace("%", " %")}`] : []),
          ...(x.stand >= 0 ? [`${x.gefechte === 1 ? "ein Gefecht" : `${x.gefechte} Gefechte`}, Aussicht ${x.stand} %`] : []),
          ...(x.km ? [`Front etwa ${Math.abs(x.km)} km ${x.km > 0 ? "vor" : "zurück"}`] : []),
          ...(x.plus ? [`${x.plus} ${x.plus === 1 ? "Ort" : "Orte"} gewonnen`] : []),
          ...(x.minus ? [`${x.minus} ${x.minus === 1 ? "Ort" : "Orte"} verloren`] : []),
        ].join(", ")}
        title={`${x.name} ${TUN[x.tun]}`}
        style={{ borderTopColor: x.farbe }}
        onPointerDown={halte}
        onPointerUp={los}
        onPointerCancel={los}
        onPointerLeave={los}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (!war.current) waehle([x.id], mitUmschalt(e));
          war.current = false;
        }}
      >
        <span className="zeile">
          {nr > 0 && <i className="taste">{nr}</i>}
          <strong>{x.name}</strong>
        </span>
        <span className="zeile">
          <Zeichen n={x.tun === "angriff" ? "start" : x.tun === "pause" ? "halt" : x.tun === "plan" ? "ziel" : x.tun} g={15} />
          <span className="ziffern">{x.brigaden}</span>
          {x.schwer && <i className="schwerpunkt-zeichen" />}
          {x.km !== 0 && <b className={`${x.km > 0 ? "plus" : "minus"} ziffern`}>{kmText(x.km)}</b>}
          <Standpunkt stand={x.stand} />
        </span>
        <span className="staerke">
          <i className={x.orga < 0.35 ? "schlecht" : x.orga < 0.6 ? "offen" : "gut"} style={{ width: p(x.orga) }} />
        </span>
        {x.plan >= 0 && (
          <span className="staerke">
            <i style={{ width: p(x.plan) }} />
          </span>
        )}
      </button>
    </li>
  );
}
/** Wie auf der Karte: grüner, gelber oder roter Punkt mit der Aussicht */
export const Standpunkt = ({ stand }: { stand: number }) =>
  stand < 0 ? null : (
    <b className={`standpunkt ziffern ${lageVon(stand)}`} aria-hidden="true">
      {stand}
    </b>
  );
