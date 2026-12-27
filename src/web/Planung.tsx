/** Planungsansicht: alle Armeegruppen auf der freien Karte, ein Angriff in Phasen, jede Änderung lässt sich zurücknehmen. */
import { type ReactNode, useEffect, useRef, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { offen } from "../shared/operationen.ts";
import { EINSCHLIESSEN, NEHMEN, UMGANG, UMGEHEN } from "../shared/umgang.ts";
import { laeuft, Start } from "./Angriff.tsx";
import { tue } from "./Armeeleiste.tsx";
import { type Befehl, befehle } from "./armeeleiste.ts";
import { schreibt } from "./Befehlszeile.tsx";
import { zahl } from "./format.ts";
import { ARMEEFARBEN, laengeVon } from "./frontlage.ts";
import { armVon, kmZwischen, staatNr, wo, zieleVon } from "./lage.ts";
import { Aussichtsbild, useAussicht } from "./Operation.tsx";
import { BREIT, hatPlan } from "./plan.ts";
import {
  frueher,
  griffeVon,
  inPhase,
  mitUmgang,
  offeneOrte,
  ohneZiel,
  operationFuer,
  type Plangruppe,
  plangruppen,
  type Planziel,
  type Zug,
  zielliste,
} from "./planung.ts";
import { alsEins, planverlauf, usePlanverlauf } from "./rueckgaengig.ts";
import { armeenIm, type Planungstafel, type Steuerung } from "./steuerung.ts";
import { Knopf, Wahl, Zeichen } from "./teile.tsx";
import { Beginn, einsatzVon, Leiste, Phasenbefehl, rolle, stand, Steuern } from "./Unternehmen.tsx";
import { welt } from "./welt.ts";

const SCHRITTE = [
  ["gruppe", "Gruppe"],
  ["front", "Front"],
  ["ziel", "Ziel"],
  ["phase", "Phase"],
  ["start", "Start"],
] as const;
type Schritt = (typeof SCHRITTE)[number][0];

type Werkzeug = Omit<Befehl, "art"> & { art: Befehl["art"] | "zange" };
/** Werkzeuge für genau diese Armeen, mit Grund, wenn eines gerade nicht geht */
function werkzeuge(s: Steuerung, ids: readonly number[]): Werkzeug[] {
  const vorn = ids.filter((n) => s.a.armeen[n]?.auftrag === "front");
  const l: Werkzeug[] = befehle(s, ids, false).filter((b) => !["feuer", "gruppe", "mehr"].includes(b.art));
  const zange: Werkzeug = { art: "zange", name: "Zange", taste: "T", armeen: vorn };
  if (vorn.length !== 2) zange.grund = "Eine Zange führen genau zwei Armeen an der Front. Wähle oben zwei Armeen dieser Gruppe.";
  l.splice(l.findIndex((b) => b.art === "rueckfall") + 1, 0, zange);
  return l;
}
function nutze(s: Steuerung, b: Werkzeug) {
  if (b.art !== "zange") return tue(s, b as Befehl);
  if (b.grund !== undefined) return welt.hinweis(b.grund, false);
  s.frage({ art: "zange", armeen: b.armeen as [number, number] });
}
const plantSchon = (a: Steuerung["a"], n: number) => {
  const x = a.armeen[n];
  return !!x && hatPlan(x);
};
const armeen = (n: number) => (n === 1 ? "1 Armee" : `${n} Armeen`);
/** Was eine Gruppe gerade tut, kurz genug für ihre Zeile */
function lageVon(s: Steuerung, g: Plangruppe): string {
  const l = g.armeen.flatMap((n) => s.a.armeen[n] ?? []);
  const los = l.filter(laeuft).length;
  const mit = l.filter(hatPlan);
  const phasen = [...new Set(g.armeen.flatMap((n) => einsatzVon(s.a, n)?.phase ?? []))].sort((x, y) => x - y);
  const vorn = phasen.length ? `Phase ${phasen.map((x) => x + 1).join(" und ")}, ` : "";
  if (los) return `${vorn}${los === l.length ? "greift an" : `${los} von ${l.length} greifen an`}`;
  if (!mit.length) return `${vorn}${l.some((x) => x.auftrag === "front") ? "an der Front, ohne Ziel" : "ohne Front"}`;
  const bereit = Math.round((mit.reduce((x, y) => x + y.plan, 0) / mit.length) * 100);
  return `${vorn}${mit.length < l.length ? `${mit.length} von ${l.length} mit Plan, ` : ""}${bereit} % bereit`;
}

export function Planung(p: { s: Steuerung; t: Planungstafel; zug: Zug | null; ruht: boolean }) {
  const { s, t, zug, ruht } = p;
  const { a } = s;
  const gruppen = plangruppen(a);
  const g = gruppen.find((x) => x.id === t.gruppe) ?? gruppen[0];
  const [schritt, setzeSchritt] = useState<Schritt>("gruppe");
  const verlauf = usePlanverlauf();
  const wahl = armeenIm(t, null, a).filter((n) => g?.armeen.includes(n));
  const l = werkzeuge(s, wahl);
  const waehle = (id: number) => s.oeffne({ art: "planung", gruppe: id, aus: (t.aus ?? []).filter((x) => x !== id) });
  // Ein auf der Karte angetipptes Ziel zeigt am Handy gleich seinen Schritt
  useEffect(() => {
    if (t.ziel !== undefined) setzeSchritt("ziel");
  }, [t.ziel]);
  const jetzt = useRef({ s, l, ruht, gruppen, waehle });
  jetzt.current = { s, l, ruht, gruppen, waehle };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.defaultPrevented || schreibt(e)) return;
      const j = jetzt.current;
      const taste = e.key.toUpperCase();
      if (e.ctrlKey || e.metaKey) {
        if (taste === "Z" && !e.altKey) void (e.shiftKey ? planverlauf.vor() : planverlauf.zurueck());
        else if (taste === "Y") void planverlauf.vor();
        else return;
      } else if (e.altKey || j.ruht) return;
      else {
        const nr = /^Digit[1-9]$/.test(e.code) ? Number(e.code.slice(5)) - 1 : -1;
        const gruppe = j.gruppen[nr];
        const b = j.l.find((x) => x.taste === taste);
        if (gruppe) j.waehle(gruppe.id);
        else if (b) nutze(j.s, b);
        else return;
      }
      e.preventDefault();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  if (!g) return null;
  const teil = (x: Schritt, titel: string, inhalt: ReactNode) => (
    <section data-teil={x} aria-label={titel}>
      {inhalt}
    </section>
  );
  const leiste = (arten: readonly Werkzeug["art"][]) => (
    <div role="toolbar" aria-label={arten.includes("ziel") ? "Ziele setzen" : "Front festlegen"}>
      {l
        .filter((b) => arten.includes(b.art))
        .map((b) => (
          <button
            key={b.art}
            type="button"
            aria-label={b.name}
            aria-disabled={b.grund !== undefined}
            aria-keyshortcuts={b.taste}
            title={b.grund}
            onClick={() => nutze(s, b)}
          >
            <Zeichen n={b.art} />
            {b.name}
            <i className="taste">{b.taste}</i>
          </button>
        ))}
    </div>
  );
  const ich = staatNr(s.k, a.ich.staat);
  const operation = operationFuer(a, ich, wahl);
  const o = a.operationen[operation];
  return (
    <section className={`planung${ruht ? " ruht" : ""}`} data-schritt={schritt} aria-label="Angriff planen">
      <header>
        <h2>Angriff planen</h2>
        <button
          type="button"
          className="rund"
          aria-label="Rückgängig"
          aria-keyshortcuts="Control+Z"
          disabled={!verlauf.zurueck || verlauf.laeuft}
          onClick={planverlauf.zurueck}
        >
          <Zeichen n="rueckgaengig" />
        </button>
        <button
          type="button"
          className="rund"
          aria-label="Wiederholen"
          aria-keyshortcuts="Control+Y"
          disabled={!verlauf.vor || verlauf.laeuft}
          onClick={planverlauf.vor}
        >
          <Zeichen n="wiederholen" />
        </button>
        <button type="button" className="rund" aria-label="Planung schließen" onClick={() => s.oeffne(null)}>
          <Zeichen n="zu" />
        </button>
      </header>
      <div className="schritte" role="tablist" aria-label="Schritte">
        {SCHRITTE.map(([x, n]) => (
          <button key={x} type="button" role="tab" aria-selected={x === schritt} onClick={() => setzeSchritt(x)}>
            {n}
          </button>
        ))}
      </div>
      {zug && <p className={`zugtext${zug.grund ? " fehler" : ""}`}>{zugtext(s, zug)}</p>}
      <div className="planteile">
        {teil("gruppe", "Armeegruppen", <Gruppen s={s} t={t} gruppen={gruppen} aktiv={g} waehle={waehle} />)}
        <div className="mitte">
          {g.armeen.length > 1 && <Auswahl s={s} t={t} g={g} />}
          <div className="werkzeugzeile">
            {teil("front", "Front", leiste(["front", "rueckfall"]))}
            {teil("ziel", "Ziele", leiste(["ziel", "linie", "keil", "zange"]))}
          </div>
          {teil("ziel", "Ziele der Gruppe", <Ziele s={s} t={t} wahl={wahl} />)}
          {teil("front", "Hinweis zur Front", <p className="leise">{fronttext(s, wahl)}</p>)}
        </div>
        <div className="rechts">
          {teil(
            "phase",
            "Phase",
            <Phasen
              s={s}
              name={wahl.length < g.armeen.length ? wahl.map((n) => a.armeen[n]?.name).join(", ") : g.name}
              armeen={wahl}
              operation={operation}
              ich={ich}
            />,
          )}
          {teil(
            "start",
            "Start",
            <>
              <Start s={s} armeen={wahl} />
              {!wahl.some((n) => plantSchon(a, n)) && (
                <p className="leise">Diese Gruppe hat noch keinen Plan. Setze ein Ziel oder zeichne eine Linie.</p>
              )}
              {o && offen(o) && rolle(s, o) === "fuehrt" && o.phasen.length > 1 && (
                <Steuern id={operation} o={o} begonnen={o.seit >= 0 && o.seit <= a.zeit.stunde} />
              )}
            </>,
          )}
        </div>
      </div>
    </section>
  );
}
function fronttext(s: Steuerung, wahl: readonly number[]): string {
  const vorn = wahl.filter((n) => s.a.armeen[n]?.auftrag === "front").length;
  if (!vorn) return "Tippe auf „Front“ und dann auf die leuchtende Linie, die diese Gruppe übernehmen soll.";
  return vorn > 1
    ? "Zieh die runden Griffe auf der Front, um die Grenzen zwischen den Armeen zu verschieben."
    : "Die Armee steht an der Front. Sie wandert mit dem Gelände.";
}
/** Was beim Loslassen geschieht */
function zugtext(s: Steuerung, { griff, zelle, grund, befehle }: Zug): string {
  if (grund) return grund;
  if (griff.art === "grenze") return "Loslassen verschiebt die Grenze zwischen beiden Armeen.";
  if (!befehle.length) return "Hier steht es schon.";
  const km = kmZwischen(s.k, griff.zelle, zelle);
  // Nur wer sein nächstes Ziel verschiebt, muss neu erkunden
  const erstes =
    griff.art === "linie"
      ? !griff.linie.rueckfall && Object.entries(griff.linie.ziele).some(([n, z]) => s.a.armeen[Number(n)]?.ziel === z)
      : griff.armeen.some((n) => s.a.armeen[n]?.ziel === griff.zelle);
  const rest = Math.round(Math.exp(-km / spiel.operation.verschiebenKm) * 100);
  const was = griff.art === "linie" ? "Die Linie wandert" : griff.art === "treff" ? "Treffpunkt der Zange" : "Neues Ziel";
  return `${was}${griff.art === "linie" ? "" : `: ${wo(s.k, zelle)}`}, ${zahl(km)} km weiter.${erstes ? ` Von der Vorbereitung bleiben ${rest} %.` : ""}`;
}

function Gruppen(p: { s: Steuerung; t: Planungstafel; gruppen: Plangruppe[]; aktiv: Plangruppe; waehle: (id: number) => void }) {
  const { s, t, gruppen, aktiv } = p;
  const aus = t.aus ?? [];
  return (
    <ul className="plangruppen">
      {gruppen.map((g, i) => {
        const los = g.armeen.filter((n) => laeuft(s.a.armeen[n] ?? { los: false, ab: -1, pause: false }));
        const bereit = g.armeen.filter((n) => !los.includes(n) && plantSchon(s.a, n));
        const weg = aus.includes(g.id);
        return (
          <li key={g.id} className={weg ? "weg" : undefined}>
            <button type="button" className="plangruppe" aria-pressed={g === aktiv} onClick={() => p.waehle(g.id)}>
              <i className="farbfeld" style={{ background: ARMEEFARBEN[i % ARMEEFARBEN.length] }} />
              <strong>{g.name}</strong>
              <span>{lageVon(s, g)}</span>
              {i < 9 && <i className="taste">{i + 1}</i>}
            </button>
            {(los.length > 0 || bereit.length > 0) && (
              <button
                type="button"
                className="rund"
                aria-label={`${g.name} ${los.length ? "anhalten" : "starten"}`}
                onClick={() =>
                  welt.tu(
                    los.length ? { typ: "angriff.stopp", armeen: los } : { typ: "angriff.start", armeen: bereit, in: 0 },
                    los.length ? `${g.name} hält an.` : `${g.name} führt den Plan aus.`,
                  )
                }
              >
                <Zeichen n={los.length ? "halt" : "start"} />
              </button>
            )}
            <button
              type="button"
              className="rund"
              aria-label={`${g.name} auf der Karte zeigen`}
              aria-pressed={!weg}
              disabled={g === aktiv}
              onClick={() => s.oeffne({ ...t, aus: weg ? aus.filter((x) => x !== g.id) : [...aus, g.id] })}
            >
              <Zeichen n={weg ? "augeZu" : "auge"} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
/** Nur einzelne Armeen der Gruppe planen */
function Auswahl({ s, t, g }: { s: Steuerung; t: Planungstafel; g: Plangruppe }) {
  const nur = (t.nur ?? []).filter((n) => g.armeen.includes(n));
  const setze = (l: number[]) => {
    const { ziel, nur: _, ...rest } = t;
    s.oeffne(l.length && l.length < g.armeen.length ? { ...rest, nur: l } : rest);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: fieldset brächte Rahmen und Legende mit
    <div className="nur" role="group" aria-label="Armeen, für die geplant wird">
      <button type="button" aria-pressed={!nur.length} onClick={() => setze([])}>
        Alle {g.armeen.length}
      </button>
      {g.armeen.map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={nur.includes(n)}
          onClick={() => setze(nur.includes(n) ? nur.filter((x) => x !== n) : [...nur, n])}
        >
          {s.a.armeen[n]?.name}
        </button>
      ))}
    </div>
  );
}

function Ziele({ s, t, wahl }: { s: Steuerung; t: Planungstafel; wahl: readonly number[] }) {
  const { k, a } = s;
  const l = zielliste(s, wahl);
  const gewaehlt = l.find((z) => t.ziel !== undefined && Object.values(z.zellen).includes(t.ziel));
  const allein = offeneOrte(s, wahl);
  if (!l.length)
    return (
      <p className="leise">
        {wahl.some((n) => a.armeen[n]?.auftrag === "front")
          ? "Tippe auf der Karte auf einen Ort beim Gegner oder zeichne eine Linie, bis zu der die Gruppe vorrücken soll."
          : "Ziele gehen erst, wenn die Gruppe an einer Front steht."}
      </p>
    );
  return (
    <>
      <ol className="planziele">
        {l.map((z) => (
          <li key={`${z.linie}/${z.zelle}`}>
            <button
              type="button"
              aria-pressed={z === gewaehlt}
              onClick={() => {
                const { ziel, ...rest } = t;
                s.oeffne(z === gewaehlt ? rest : { ...t, ziel: z.zelle });
                if (z !== gewaehlt) s.zeige(z.zelle);
              }}
            >
              <b className="ziffern">{z.nr + 1}</b>
              <strong>{z.linie ? `Linie bei ${wo(k, z.zelle)}` : wo(k, z.zelle)}</strong>
              {(z.umgang !== NEHMEN || z.armeen.length < wahl.length) && (
                <span>
                  {[
                    z.umgang > NEHMEN ? UMGANG[z.umgang]?.name.toLowerCase() : z.umgang < 0 ? "verschieden" : "",
                    z.armeen.length === wahl.length
                      ? ""
                      : z.armeen.length > 1
                        ? armeen(z.armeen.length)
                        : a.armeen[z.armeen[0] as number]?.name,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
      {allein.length > 0 && (
        <p className="hinweiszeile">
          Keine Armee kümmert sich um {allein.map((z) => wo(k, z)).join(" und ")}. Von dort kann der Gegner euch in den Rücken fallen.
        </p>
      )}
      {gewaehlt && <Zieltafel key={gewaehlt.zelle} s={s} t={t} z={gewaehlt} />}
    </>
  );
}
/** Ein Ziel ändern: Vorgabe, Ort, Reihenfolge */
function Zieltafel({ s, t, z }: { s: Steuerung; t: Planungstafel; z: Planziel }) {
  const { k, a } = s;
  const x = a.armeen[z.armeen[0] as number];
  const alle = x ? zieleVon(x) : [];
  const letztes = z.armeen.some((n) => zieleVon(a.armeen[n] ?? { ziel: -1, etappen: [] }).at(-1) === z.zellen[n]);
  const zange = z.armeen.some((n) => armVon(a, n));
  const linie = z.linie ? (a.linien[z.armeen[0] as number]?.linien[z.zelle] ?? null) : null;
  const rechnet = !!x && x.art <= BREIT && !x.los && (!linie || (z.armeen.length === 1 && !z.nr));
  const aussicht = useAussicht(s, z.armeen, rechnet ? alle.slice(0, z.nr + 1) : [], linie);
  const griff = griffeVon(s, z.armeen).find((g) =>
    g.art === "linie"
      ? g.teil === "mitte" && !g.linie.rueckfall && g.linie.ziele[z.armeen[0] as number] === z.zelle
      : g.art !== "grenze" && g.zelle === z.zelle,
  );
  const gesperrt = new Map<number, string>();
  if (zange) for (const u of [EINSCHLIESSEN, UMGEHEN]) gesperrt.set(u, "In einer Zange schließen beide Arme den Gegner schon ein.");
  else if (letztes) gesperrt.set(UMGEHEN, "Umgehen geht nur, wenn danach noch ein Ziel kommt.");
  const { ziel: _, ...ohne } = t;
  const tu = async (l: Aktion[], danach?: Planungstafel) => {
    if ((await alsEins(l)) && danach) s.oeffne(danach);
  };
  return (
    <div className="zieltafel">
      {linie && <p className="leise">Angriffslinie, {zahl(Math.round(laengeVon(k, linie) / 10) * 10)} km breit.</p>}
      {!z.linie && (
        <>
          <Wahl
            name={`Vorgabe für ${wo(k, z.zelle)}`}
            wert={z.umgang}
            werte={UMGANG.map((u, i) => [i, u.name] as const)}
            gesperrt={gesperrt}
            setze={(u) => tu(mitUmgang(s, z, u))}
          />
          <p className="leise">
            {z.umgang >= 0 && UMGANG[z.umgang]?.text} {!zange && letztes && "Umgehen geht nur, wenn danach noch ein Ziel kommt."}
          </p>
        </>
      )}
      <div className="reihe">
        {griff && <Knopf tu={() => s.frage({ art: "versetzen", griff })}>Versetzen</Knopf>}
        {z.nr > 0 && !zange && <Knopf tu={() => tu(frueher(s, z))}>Früher angreifen</Knopf>}
        <Knopf art="leise" tu={() => tu(ohneZiel(s, z), ohne)}>
          Streichen
        </Knopf>
      </div>
      <Aussichtsbild x={aussicht} kurz />
    </div>
  );
}

function Phasen(p: { s: Steuerung; name: string; armeen: readonly number[]; operation: number; ich: number }) {
  const { s, name, operation, ich } = p;
  const { a } = s;
  const o = a.operationen[operation];
  const stellen = new Set(
    p.armeen.map((n) => (operation && a.operationen[operation]?.phasen.findIndex((x) => x.armeen.includes(n))) ?? -1),
  );
  // Stehen die Armeen in verschiedenen Phasen, ist keine gewählt
  const nr = !operation ? -1 : stellen.size === 1 ? ([...stellen][0] as number) : -2;
  const [zeigt, setzeZeigt] = useState(true);
  if (o && rolle(s, o) !== "fuehrt" && nr >= 0)
    return (
      <p className="leise">
        Phase {nr + 1} von „{o.name}“. Ein Verbündeter führt diese Operation.
      </p>
    );
  const n = o?.phasen.length ?? 1;
  // Wer allein in der letzten Phase steht, kann keine neue dahinter aufmachen
  const allein = nr === n - 1 && !!o && (o.phasen[nr]?.armeen ?? []).every((x) => p.armeen.includes(x));
  const mehr = n < spiel.grenzen.phasenJeOperation && !allein;
  const werte = [[-1, "Keine"] as const, ...Array.from({ length: n + (mehr ? 1 : 0) }, (_, i) => [i, `Phase ${i + 1}`] as const)];
  const setze = (x: number) => {
    const b = inPhase(s, ich, p.armeen, x);
    return typeof b === "string" ? welt.hinweis(b, false) : welt.tu(b);
  };
  const eigene: Steuerung = {
    ...s,
    oeffne: (t) => {
      const da = t?.art === "armee" ? plangruppen(a).find((x) => x.armeen.includes(t.id)) : undefined;
      s.oeffne(da ? { art: "planung", gruppe: da.id } : t);
    },
  };
  return (
    <>
      <Wahl name={`Phase für ${name}`} wert={nr} werte={werte} setze={setze} />
      {o && nr > 0 && (o.phasen[nr]?.ab ?? 0) < 0 && <Beginn id={operation} o={o} nr={nr} />}
      {o && nr >= 0 && (
        <div className="reihe">
          <Phasenbefehl s={s} id={operation} o={o} nr={nr} />
        </div>
      )}
      {!o && <p className="leise">In Phasen greifen Gruppen nacheinander an, zum Beispiel erst fesseln, dann durchbrechen.</p>}
      {o && (
        <>
          <p className="operationszeile">
            <button type="button" className="textknopf" onClick={() => s.oeffne({ art: "operation", id: operation })}>
              {o.name}
            </button>
            <span>{stand(o, a.zeit.stunde)}</span>
            <button type="button" className="textknopf" aria-expanded={zeigt} onClick={() => setzeZeigt(!zeigt)}>
              Zeitleiste
            </button>
          </p>
          {zeigt && <Leiste s={eigene} id={operation} o={o} />}
        </>
      )}
    </>
  );
}
