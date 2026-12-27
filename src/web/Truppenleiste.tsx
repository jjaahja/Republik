/** Einzelne Brigaden und Gefechte am unteren Rand der Karte führen, ohne dass eine Tafel die Karte verdeckt. */
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { ERFAHRUNG } from "../shared/angriffsweise.ts";
import type { Truppe } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { gleich } from "./armeeleiste.ts";
import { Befehlszeile, schreibt, useBefehlstasten, type Zeilenbefehl } from "./Befehlszeile.tsx";
import { type Eingriff, eingriffVon } from "./eingriff.ts";
import { batterienUm } from "./feuerlage.ts";
import { freierPlatz, type Kampfgruppen, lebende, nummerVon } from "./kampfgruppen.ts";
import { besitzVon, FEIND, kmZwischen, wo } from "./lage.ts";
import type { Modus, Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Knopf, Schalter } from "./teile.tsx";
import type { Weg } from "./globus/zeichen.ts";
import { bildwege, marschbild, marschtext, type Marschwunsch, type Truppenbefehl, truppenbefehle, uhr } from "./truppenlage.ts";
import { brigaden, stufeVon, zeile } from "./Verband.tsx";
import { urteil } from "./gefechtstext.ts";
import { welt } from "./welt.ts";

type Marschfrage = Extract<Modus, { art: "marsch" }>;
export const wunschVon = (m: Marschwunsch): Marschwunsch => ({
  ...(m.dann ? { dann: true } : {}),
  ...(m.zusammen ? { zusammen: true } : {}),
  ...(m.abloesen ? { abloesen: true } : {}),
  ...(m.um !== undefined ? { um: m.um } : {}),
});
/** Schickt Brigaden los und sagt, wohin. Der Server antwortet bei gemeinsamen Angriffen selbst. */
export async function marschiere(s: Steuerung, ids: number[], zelle: number, w: Marschwunsch): Promise<boolean> {
  const feind = s.seiten[besitzVon(s.k, s.a, zelle)] === FEIND;
  const text = `${feind ? "Angriff auf" : w.abloesen ? "Ablösung für" : "Unterwegs nach"} ${wo(s.k, zelle)}.`;
  return (await welt.tu({ typ: "brigade.marsch", brigaden: ids, ziel: zelle, ...wunschVon(w) }, text)).ok;
}

export function Truppenleiste({
  s,
  ids,
  stapel,
  gruppen,
  merke,
}: {
  s: Steuerung;
  ids: number[];
  stapel: readonly number[] | undefined;
  gruppen: Kampfgruppen;
  merke: (nr: number, ids: readonly number[]) => void;
}) {
  const { a } = s;
  const da = lebende(gruppen, a);
  const nr = nummerVon(da, ids);
  const l = truppenbefehle(s, ids).map((b) => (b.art === "merken" && nr ? { ...b, name: "Vergessen" } : b));
  const truppen = ids.flatMap((n) => (a.truppen[n] ? [a.truppen[n]] : []));
  const tue = (b: Truppenbefehl) => {
    if (b.grund !== undefined) return welt.hinweis(b.grund, false);
    const befiehl = (befehl: "anhalten" | "halten" | "zurueck", text: string) =>
      void welt.tu({ typ: "brigade.befehl", brigaden: ids, befehl }, text);
    switch (b.art) {
      case "bewegen":
        return s.frage({ art: "marsch", brigaden: ids, dann: false });
      case "wegpunkt":
        return s.frage({ art: "marsch", brigaden: ids, dann: true });
      case "gemeinsam":
        return s.frage({ art: "marsch", brigaden: ids, dann: false, zusammen: true });
      case "abloesen":
        return s.frage({ art: "marsch", brigaden: ids, dann: false, abloesen: true });
      case "stuetzen":
        return s.frage({ art: "stuetzen", brigaden: ids });
      case "halten":
        return befiehl("halten", "Sie halten um jeden Preis.");
      case "halt":
        return befiehl("anhalten", "Halt.");
      case "zurueckziehen":
        return befiehl("zurueck", "Sie gehen hinter die Front zurück.");
      case "general":
        return void welt.tu({ typ: "brigade.freigeben", brigaden: ids }, "Der General führt sie wieder.");
      case "merken": {
        const platz = nr || freierPlatz(da);
        if (!platz) return welt.hinweis("Alle neun Kampfgruppen sind belegt. Wähle eine und tippe auf „Vergessen“.", false);
        merke(platz, nr ? [] : ids);
        return welt.hinweis(nr ? `Kampfgruppe ${platz} vergessen.` : `Als Kampfgruppe ${platz} gemerkt. Alt und ${platz} ruft sie auf.`);
      }
      case "mehr":
        return s.oeffne({ art: "auswahl", ids });
    }
  };
  useBefehlstasten(l, tue);
  if (!truppen.length) return null;
  const mittel = Math.round(truppen.reduce((n, t) => n + (t[T.orga] as number), 0) / truppen.length);
  const orte = new Set(truppen.map((t) => t[T.ort]));
  const armeen = new Set(truppen.map((t) => t[T.armee] as number));
  const armee = armeen.size === 1 ? (a.armeen[[...armeen][0] as number]?.name ?? "Ohne Armee") : `${armeen.size} Armeen`;
  const text =
    truppen.length === 1
      ? zeile(s, truppen[0] as Truppe)
      : `${armee}${orte.size === 1 ? ` bei ${wo(s.k, truppen[0]?.[T.ort] as number)}` : ""}, Kampffähigkeit ${mittel} %`;
  return (
    <Befehlszeile
      titel={nr ? `Kampfgruppe ${nr}, ${brigaden(ids.length)}` : brigaden(ids.length)}
      text={text}
      l={l}
      tue={tue}
      zu={() => s.oeffne(null)}
    >
      {stapel && stapel.length > 1 && <Faecher s={s} stapel={stapel} ids={ids} />}
    </Befehlszeile>
  );
}
/** Ein Schild auf der Karte aufgefächert: jede Brigade einzeln, antippen wählt sie allein, mit Umschalttaste oder langem Druck dazu */
function Faecher({ s, stapel, ids }: { s: Steuerung; stapel: readonly number[]; ids: readonly number[] }) {
  const { a } = s;
  const da = stapel.filter((n) => a.truppen[n]);
  const lang = useRef(0);
  const war = useRef(false);
  const waehle = (n: number, dazu: boolean) => {
    const neu = dazu ? (ids.includes(n) ? ids.filter((x) => x !== n) : [...ids, n]) : gleich(ids, [n]) ? da : [n];
    if (neu.length) s.oeffne({ art: "truppen", ids: [...neu], stapel: da });
  };
  const los = () => clearTimeout(lang.current);
  const halte = (e: PointerEvent, n: number) => {
    war.current = false;
    if (e.pointerType === "mouse") return;
    lang.current = window.setTimeout(() => {
      war.current = true;
      waehle(n, true);
    }, 450);
  };
  return (
    <ul className="faecher" aria-label="Brigaden in diesem Stapel">
      {da.map((n) => {
        const t = a.truppen[n] as Truppe;
        const orga = t[T.orga] as number;
        const name = a.heer?.vorlagen.find((v) => v.id === t[T.vorlage])?.name ?? "Brigade";
        const stufe = stufeVon(t);
        return (
          <li key={n}>
            <button
              type="button"
              aria-pressed={ids.includes(n)}
              aria-label={`${name}, Kampffähigkeit ${orga} %${spiel.erfahrung.wirken ? `, ${ERFAHRUNG[stufe]}` : ""}`}
              title={zeile(s, t)}
              onPointerDown={(e) => halte(e, n)}
              onPointerUp={los}
              onPointerCancel={los}
              onPointerLeave={los}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (!war.current) waehle(n, e.shiftKey || e.ctrlKey || e.metaKey);
                war.current = false;
              }}
            >
              <strong>{name}</strong>
              <span className="staerke">
                <i className={orga < 35 ? "schlecht" : orga < 60 ? "offen" : "gut"} style={{ width: `${orga}%` }} />
              </span>
              {spiel.erfahrung.wirken && <small>{ERFAHRUNG[stufe]}</small>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
/** Gemerkte Gruppen hinter den Armeen. Noch einmal dieselbe: Die Karte fährt hin. */
export function Gruppenknoepfe({
  s,
  ids,
  gruppen,
  merke,
}: {
  s: Steuerung;
  ids: readonly number[];
  gruppen: Kampfgruppen;
  merke: (nr: number, ids: readonly number[]) => void;
}) {
  const da = lebende(gruppen, s.a);
  const rufe = (x: readonly number[]) => {
    if (!gleich(ids, x)) return s.oeffne({ art: "truppen", ids: [...x] });
    const orte = x.map((n) => s.a.truppen[n]?.[T.ort] as number);
    const mitte = orte.reduce((b, o) => (weite(s, o, orte) < weite(s, b, orte) ? o : b));
    s.zeige(mitte, Math.min(1.2, Math.max(0.12, (weite(s, mitte, orte) / 6371) * 2.4)));
  };
  const jetzt = useRef({ da, ids, merke, rufe });
  jetzt.current = { da, ids, merke, rufe };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!/^Digit[1-9]$/.test(e.code) || e.defaultPrevented || e.shiftKey || schreibt(e)) return;
      const j = jetzt.current;
      const nr = Number(e.code.slice(5));
      if (e.altKey && !e.ctrlKey) {
        const x = j.da.find(([n]) => n === nr);
        if (x) j.rufe(x[1]);
        else welt.hinweis(`Kampfgruppe ${nr} ist leer. Wähle Brigaden und drücke Strg und ${nr}.`, false);
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (!j.ids.length) return;
        j.merke(nr, j.ids);
        welt.hinweis(`Als Kampfgruppe ${nr} gemerkt.`);
      } else return;
      e.preventDefault();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  if (!da.length) return null;
  return (
    <li className="kampfgruppen">
      {da.map(([nr, x]) => (
        <button
          key={nr}
          type="button"
          aria-pressed={gleich(ids, x)}
          aria-label={`Kampfgruppe ${nr}, ${brigaden(x.length)}`}
          title={`Kampfgruppe ${nr}`}
          onClick={() => rufe(x)}
        >
          <b className="ziffern">{nr}</b>
          <span className="ziffern">{x.length}</span>
        </button>
      ))}
    </li>
  );
}
const weite = (s: Steuerung, von: number, orte: readonly number[]) => Math.max(...orte.map((o) => kmZwischen(s.k, von, o)));

/** Ziel eines Marschs, bevor er beginnt: was geschieht, und wann er beginnt */
export function Marschkarte({
  s,
  m,
  setze,
  zeigeWege,
}: {
  s: Steuerung;
  m: Marschfrage;
  setze: (m: Modus | null) => void;
  zeigeWege: (l: Weg[]) => void;
}) {
  const { k, a, seiten } = s;
  const ziel = m.vorschau ?? -1;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Das Bild ändert sich nur mit diesen Teilen der Ansicht
  const b = useMemo(
    () => marschbild({ k, a, seiten }, m.brigaden, ziel, m),
    [k, seiten, a.truppen, a.fremde, a.besitz, a.zeit.stunde, m, ziel],
  );
  useEffect(() => {
    zeigeWege(bildwege(k, b));
    return () => zeigeWege([]);
  }, [k, b, zeigeWege]);
  const [warte, setzeWarte] = useState(false);
  const [titel, ...rest] = marschtext(s, b, m);
  const geht = !b.grund;
  const gemeinsam = b.feind && m.brigaden.length > 1 && !m.dann;
  const los = async () => {
    if (warte) return;
    setzeWarte(true);
    const ok = await marschiere(s, m.brigaden, ziel, m);
    setzeWarte(false);
    // Nach einem Wegpunkt folgt oft gleich der nächste
    if (ok) setze(m.dann ? { ...m, vorschau: null } : null);
  };
  const stunden = [6, 12, 24, 36, 48, 72, 120].map((h) => a.zeit.stunde + h);
  return (
    <section className="zielkarte marschkarte" aria-label="Vorschau des Befehls" aria-live="polite">
      <p>
        <strong>{titel}</strong>
        <span>{brigaden(m.brigaden.length)}</span>
      </p>
      {geht ? (
        <ul>
          {rest.map((z) => (
            <li key={z}>{z}</li>
          ))}
        </ul>
      ) : (
        <p className="fehler">{rest.join(" ")}</p>
      )}
      {gemeinsam && (
        <Schalter an={!!m.zusammen} setze={(zusammen) => setze({ ...m, zusammen })} text="Alle zugleich, aus mehreren Seiten" />
      )}
      {b.feind && !m.dann && geht && (
        <Auswahlfeld
          name="Angriff beginnt"
          wert={m.um ?? 0}
          werte={[
            [0, m.zusammen ? "sobald alle bereit sind" : "sobald sie da sind"],
            ...(m.um !== undefined && !stunden.includes(m.um) ? [[m.um, uhr(a, m.um)] as const] : []),
            ...stunden.map((h) => [h, `in ${h - a.zeit.stunde} Std., ${uhr(a, h)}`] as const),
          ]}
          setze={(um) => setze({ ...m, um: um || undefined })}
        />
      )}
      <div className="reihe">
        <Knopf art="haupt" aus={!geht} tu={los}>
          {m.abloesen
            ? "Ablösen"
            : b.feind
              ? m.zusammen
                ? "Gemeinsam angreifen"
                : "Angreifen"
              : m.dann
                ? "Wegpunkt setzen"
                : "Marschieren"}
        </Knopf>
      </div>
    </section>
  );
}

type Kampfbefehl = Zeilenbefehl & { art: "verstaerken" | "abloesen" | "feuer" | "halt" | "halten" | "zurueckziehen" | "truppen" | "mehr" };
/** Frische Brigaden aus der Nähe ins Gefecht */
export async function verstaerke(e: Eingriff, zelle: number) {
  const text = "Verstärkung ist unterwegs.";
  const r = await welt.tu({ typ: "brigade.marsch", brigaden: e.frei, ziel: e.treff }, e.angriff ? undefined : text);
  if (r.ok && e.angriff) await welt.tu({ typ: "brigade.marsch", brigaden: e.frei, ziel: zelle, dann: true }, text);
}
/** Frische Brigaden übernehmen die Stellung der erschöpftesten */
export async function loeseAb(e: Eingriff) {
  const n = e.abloesung.reduce((x, y) => x + y.brigaden.length, 0);
  for (const [i, x] of e.abloesung.entries()) {
    const text = i === e.abloesung.length - 1 ? `${brigaden(n)} zur Ablösung unterwegs.` : undefined;
    if (!(await welt.tu({ typ: "brigade.marsch", brigaden: x.brigaden, ziel: x.ort, abloesen: true }, text)).ok) return;
  }
}
/** Ein Gefecht auf der Karte: wie es steht und was man tun kann */
export function Kampfleiste({ s, zelle }: { s: Steuerung; zelle: number }) {
  const { a, k } = s;
  const g = a.gefechte[zelle];
  const e = eingriffVon(k, a, zelle);
  const keine = "In der Nähe hast du gerade keine freien, ausgeruhten Brigaden.";
  const fremd = "Hier kämpfen Verbündete, keine eigenen Brigaden.";
  const b = (art: Kampfbefehl["art"], name: string, taste: string, grund = ""): Kampfbefehl => ({
    ...{ art, name, taste },
    ...(grund ? { grund } : {}),
  });
  const unsere = e?.unsere.length ?? 0;
  const l: Kampfbefehl[] = !e
    ? [b("mehr", "Verlauf", "M")]
    : [
        b("verstaerken", "Verstärken", "V", e.frei.length ? "" : keine),
        b("abloesen", "Ablösen", "L", e.abloesung.length ? "" : unsere ? (e.frei.length ? "Hier ist niemand erschöpft." : keine) : fremd),
        b("feuer", "Feuer", "B", batterienUm(s, zelle).some((x) => x.rohre >= 1) ? "" : "Keine eigene Artillerie reicht so weit."),
        ...(e.angriff
          ? [b("halt", "Abbrechen", "X", unsere ? "" : fremd)]
          : [b("halten", "Halten", "H", unsere ? "" : fremd), b("zurueckziehen", "Zurück", "Z", unsere ? "" : fremd)]),
        b("truppen", "Truppen", "T", unsere ? "" : fremd),
        b("mehr", "Verlauf", "M"),
      ];
  const tue = (x: Kampfbefehl) => {
    if (x.grund !== undefined) return welt.hinweis(x.grund, false);
    if (x.art === "mehr" || !e) return s.oeffne({ art: "gefecht", zelle });
    const befiehl = (befehl: "anhalten" | "halten" | "zurueck", text: string) =>
      void welt.tu({ typ: "brigade.befehl", brigaden: e.unsere, befehl }, text);
    switch (x.art) {
      case "verstaerken":
        return void verstaerke(e, zelle);
      case "abloesen":
        return void loeseAb(e);
      case "feuer":
        return s.oeffne({ art: "feuer", zelle, armeen: [] });
      case "halt":
        return befiehl("anhalten", "Der Angriff ist abgebrochen.");
      case "halten":
        return befiehl("halten", "Sie halten um jeden Preis.");
      case "zurueckziehen":
        return befiehl("zurueck", "Sie gehen zurück.");
      case "truppen":
        return s.oeffne({ art: "truppen", ids: e.unsere });
    }
  };
  useBefehlstasten(l, tue);
  const stand = g?.[G.stand] as number | undefined;
  const text = g ? `${urteil(g)} ${g[G.wir]} gegen etwa ${brigaden(g[G.sie] as number)}.` : "Dieses Gefecht ist vorbei.";
  return (
    <Befehlszeile
      titel={
        <>
          {stand !== undefined && (
            <b className={`standpunkt ziffern ${stand >= 55 ? "gut" : stand <= 45 ? "schlecht" : "offen"}`}>{stand}</b>
          )}
          {g ? `${e?.angriff ? "Angriff auf" : "Abwehr bei"} ${wo(k, zelle)}` : `Gefecht bei ${wo(k, zelle)}`}
        </>
      }
      text={text}
      l={l}
      tue={tue}
      zu={() => s.oeffne(null)}
    />
  );
}
