/** Mein Leben: Was ist passiert, was läuft, was kann ich tun. */
import { type ReactNode, useState } from "react";
import type { Ansicht } from "../../sim/index.ts";
import { geld, mitVorzeichen, prozent, stueckpreis, vor, ware, zahl } from "../format.ts";
import { type Griff, useSpiel } from "../kontext.ts";
import { Blatt, Knopf, Zeichen, Termin } from "../teile.tsx";
import { useTakt, welt } from "../welt.ts";
import { Gruendung } from "./Gruendung.tsx";

export function Leben() {
  const { a } = useSpiel();
  return (
    <>
      <h1>{a.firma || a.ich.meldungen.length ? `Guten Tag, ${a.ich.name}` : `Willkommen in ${a.land.name}, ${a.ich.name}`}</h1>
      {!a.firma && <Gruendung />}
      <Rueckblick />
      {a.firma && <Raete />}
      <Laufend />
      <ErsteSchritte />
      <Passiert />
      <Ziele />
      <Wohnung />
    </>
  );
}

function Rueckblick() {
  const { a, damals } = useSpiel();
  if (!damals) return null;
  const f = a.firma;
  const l: [string, string, string][] = [["Vermögen", geld(a.ich.vermoegen), mitVorzeichen(a.ich.vermoegen - damals.vermoegen)]];
  if (f) {
    l.push(["Firmenkasse", geld(f.kasse), mitVorzeichen(f.kasse - damals.kasse)]);
    const p = f.personal - damals.personal;
    l.push(["Beschäftigte", zahl(f.personal), p > 0 ? `+${p}` : p < 0 ? `−${-p}` : "unverändert"]);
  }
  const r = damals.rang - a.ich.rang;
  if (a.leute.length > 1) l.push(["Rang nach Vermögen", `${a.ich.rang}.`, r > 0 ? `${r} hoch` : r < 0 ? `${-r} runter` : "unverändert"]);
  return (
    <section>
      <h2>Während du weg warst</h2>
      <p className="leise">Dein letzter Besuch war {vor(a.zeit.jetzt - damals.zeit)}.</p>
      <dl className="werte">
        {l.map(([n, w, d]) => (
          <div key={n}>
            <dt>{n}</dt>
            <dd>
              {w} <small>{d}</small>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface Rat {
  text: string;
  warum: string;
  knopf: string;
  geh: () => void;
  ernst?: boolean;
}
/** Vorschläge aus den eigenen Zahlen, wichtigste zuerst. */
function raete(g: Griff): Rat[] {
  const { a, geh } = g;
  const f = a.firma;
  if (!f) return [];
  const r = f.raten;
  const w = a.regeln.branchen[f.branche];
  const l: Rat[] = [];
  const eigene = f.lieferungen.filter((x) => x.rest > 0);
  if (f.rueckstand > 0.02)
    l.push({
      text: "Löhne sind offen",
      warum: "Wer kein Geld bekommt, kündigt. Leg eigenes Geld ein, nimm einen Kredit auf oder verkleinere die Firma.",
      knopf: "Zur Bank",
      geh: () => geh("wirtschaft", "geld"),
      ernst: true,
    });
  for (const x of f.anfragen.slice(0, 2))
    l.push({
      text: `${x.kunde} möchte ${ware(x.menge, w)}`,
      warum: `Gebot ${stueckpreis(x.gebot)} je ${w.einheit}, dein Ladenpreis ist ${stueckpreis(f.preis)}.`,
      knopf: "Verhandeln",
      geh: () => geh("wirtschaft", "auftraege"),
    });
  for (const x of a.angebote.filter((y) => y.an === a.ich.id).slice(0, 2))
    l.push({
      text: `Angebot von ${x.vonName}`,
      warum: `${x.gibtText} gegen ${x.willText}.`,
      knopf: "Ansehen",
      geh: () => geh("leute", "handel"),
    });
  if (r.nachfrage > r.kapazitaet * 1.08 && f.lager < r.nachfrage * 0.1)
    l.push({
      text: "Du bist ausverkauft",
      warum: `Kunden wollen ${ware(r.nachfrage, w)} im Monat, du schaffst ${ware(r.kapazitaet, w)}. Erhöhe den Preis oder baue aus.`,
      knopf: f.auto.stellen ? "Ausbauen" : "Preis ändern",
      geh: () => geh("wirtschaft", f.auto.stellen ? "ausbau" : "firma"),
    });
  else if (f.lager > f.lagerplatz * 0.85 && r.nachfrage < r.kapazitaet * 0.95)
    l.push({
      text: "Dein Lager ist fast voll",
      warum: "Du kannst mehr herstellen, als du verkaufst. Ein niedrigerer Preis oder Werbung bringt mehr Kunden.",
      knopf: "Preis ändern",
      geh: () => geh("wirtschaft", "firma"),
    });
  if (r.gewinn < 0 && f.personal > 0)
    l.push({
      text: "Deine Firma macht gerade Verlust",
      warum: `${geld(r.gewinn)} im Monat. Vergleiche Preis und Kosten.`,
      knopf: "Zahlen ansehen",
      geh: () => geh("wirtschaft", "geld"),
      ernst: true,
    });
  const offen = a.ausschreibungen.filter(
    (x) => x.branche === f.branche && !x.gebot?.eigen && x.menge < (r.kapazitaet || 1) * 0.6 && x.naechstes >= f.grenzkosten,
  );
  if (offen[0] && eigene.length < 3)
    l.push({
      text: offen[0].titel,
      warum: `Ausschreibung über ${ware(offen[0].menge, w)}, Gebote bis ${stueckpreis(offen[0].naechstes)} je ${w.einheit}.`,
      knopf: "Mitbieten",
      geh: () => geh("wirtschaft", "auftraege"),
    });
  if (!f.forschung && (f.forschungsangebot[0]?.kosten ?? Number.POSITIVE_INFINITY) < f.kasse - f.reserve)
    l.push({
      text: "Geld für Forschung ist da",
      warum: "Bessere Verfahren senken die Kosten auf Dauer, bessere Qualität zieht Kunden an.",
      knopf: "Forschen",
      geh: () => geh("wirtschaft", "ausbau"),
    });
  return l.slice(0, 4);
}
function Raete() {
  const g = useSpiel();
  const l = raete(g);
  return (
    <section>
      <h2>Was du jetzt tun kannst</h2>
      {l.length ? (
        <ul className="raete">
          {l.map((r) => (
            <li key={r.text} className={r.ernst ? "ernst" : ""}>
              <div>
                <strong>{r.text}</strong>
                <p>{r.warum}</p>
              </div>
              <Knopf tu={r.geh}>{r.knopf}</Knopf>
            </li>
          ))}
        </ul>
      ) : (
        <p>Gerade drängt nichts. Deine Firma läuft auch ohne dich weiter.</p>
      )}
    </section>
  );
}

export const BAUART = { maschine: ["Maschine", "Maschinen"], anlage: ["Anlage", "Anlagen"], lager: ["Lagerhalle", "Lagerhallen"] } as const;
function Laufend() {
  const { a, geh } = useSpiel();
  const f = a.firma;
  const w = f ? a.regeln.branchen[f.branche] : null;
  const l: { k: string; bis: number; start?: number; text: ReactNode }[] = [];
  if (f && w) {
    for (const b of f.bauten)
      l.push({ k: b.id, bis: b.fertig, start: b.start, text: `Bau: ${b.anzahl} ${BAUART[b.art][b.anzahl === 1 ? 0 : 1]}` });
    if (f.forschung)
      l.push({
        k: "f",
        bis: f.forschung.fertig,
        start: f.forschung.start,
        text: `Forschung: ${f.forschung.art === "verfahren" ? "besseres Verfahren" : "bessere Qualität"}`,
      });
    for (const x of f.lieferungen)
      l.push({ k: x.id, bis: x.bis, text: `${x.kunde}: noch ${ware(x.rest, w)} von ${zahl(x.menge)} zu liefern` });
  }
  for (const x of a.ausschreibungen) if (x.gebot?.eigen) l.push({ k: x.id, bis: x.bis, text: `Dein Gebot liegt vorn: ${x.titel}` });
  for (const x of a.angebote)
    if (x.eigen) l.push({ k: x.id, bis: x.bis, text: `Dein Angebot an ${x.anName ?? "alle"}: ${x.gibtText} gegen ${x.willText}` });
  if (!l.length) return null;
  l.sort((x, y) => x.bis - y.bis);
  return (
    <section>
      <h2>Was gerade läuft</h2>
      <ul className="termine">
        {l.slice(0, 8).map((x) => (
          <Termin key={x.k} text={x.text} bis={x.bis} start={x.start} />
        ))}
      </ul>
      {l.length > 8 && (
        <button type="button" className="textknopf" onClick={() => geh("wirtschaft", "auftraege")}>
          {l.length - 8} weitere unter Aufträge
        </button>
      )}
    </section>
  );
}

const SCHRITTE: [string, string, string, (g: Griff) => void][] = [
  ["laden", "Eröffne eine Firma", "Wähle eine Branche, der Rest ist vorbereitet.", (g) => g.geh("leben")],
  ["kunden", "Bediene die ersten Kunden", "Das passiert von allein, sobald deine Firma offen ist.", (g) => g.geh("wirtschaft", "firma")],
  ["preis", "Setze einen eigenen Preis", "Beobachte danach, wie sich die Zahl der Kunden ändert.", (g) => g.geh("wirtschaft", "firma")],
  [
    "stellen",
    "Entscheide über Löhne oder Stellen",
    "Höhere Löhne ziehen Bewerber an und halten sie.",
    (g) => g.geh("wirtschaft", "personal"),
  ],
  [
    "auftrag",
    "Gewinne einen Großauftrag",
    "Nimm eine Anfrage an oder biete bei einer Ausschreibung mit.",
    (g) => g.geh("wirtschaft", "auftraege"),
  ],
  ["expansion", "Wachse", "Kaufe eine Maschine oder nimm einen Förderkredit auf.", (g) => g.geh("wirtschaft", "ausbau")],
  ["handel", "Handle mit jemandem", "Kaufe direkt bei einer anderen Spielerfirma oder mach ein Angebot.", (g) => g.geh("leute", "handel")],
];
function ErsteSchritte() {
  const g = useSpiel();
  const s = g.a.ich.schritte as Record<string, number | undefined>;
  const fertig = SCHRITTE.filter(([k]) => s[k]).length;
  if (fertig === SCHRITTE.length) return null;
  const naechster = SCHRITTE.find(([k]) => !s[k])?.[0];
  return (
    <section>
      <h2>
        Erste Schritte{" "}
        <small>
          {fertig} von {SCHRITTE.length}
        </small>
      </h2>
      <ol className="schritte">
        {SCHRITTE.map(([k, t, b, geh]) => (
          <li key={k} className={s[k] ? "fertig" : k === naechster ? "dran" : ""}>
            <i>{s[k] ? <Zeichen n="haken" g={18} /> : null}</i>
            {s[k] ? (
              <span>
                {t}
                <span className="nurvorlesen"> (erledigt)</span>
              </span>
            ) : (
              <button type="button" onClick={() => geh(g)}>
                <strong>{t}</strong>
                {b}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Passiert() {
  const { a, damals } = useSpiel();
  useTakt(30_000);
  const [alle, setze] = useState(false);
  const l = [...a.ich.meldungen].reverse();
  if (!l.length) return null;
  return (
    <section>
      <h2>Was passiert ist</h2>
      <ul className="ereignisse">
        {l.slice(0, alle ? 60 : 6).map((m) => (
          <li key={m.id} className={m.art}>
            <time>{vor(welt.jetzt() - m.zeit)}</time>
            <span>
              {m.text}
              {damals && m.zeit > damals.zeit && <em> neu</em>}
            </span>
          </li>
        ))}
      </ul>
      {l.length > 6 && !alle && (
        <button type="button" className="textknopf" onClick={() => setze(true)}>
          Ältere zeigen
        </button>
      )}
    </section>
  );
}

type Zielart = Ansicht["ich"]["ziele"][number]["art"];
const ZIELE: Record<Zielart, { name: string; satz: (w: number, a: Ansicht) => string; vorschlag: (a: Ansicht) => number[] }> = {
  vermoegen: {
    name: "Vermögen",
    satz: (w) => `Ein Vermögen von ${geld(w)}`,
    vorschlag: (a) => [1e7, 5e7, 25e7, 1e9].map((x) => Math.round((x * a.land.preisniveau) / 1e6) * 1e6),
  },
  beschaeftigte: { name: "Beschäftigte", satz: (w) => `${zahl(w)} Beschäftigte`, vorschlag: () => [10, 25, 50, 100] },
  marktanteil: { name: "Marktanteil", satz: (w) => `${prozent(w)} Marktanteil`, vorschlag: () => [0.1, 0.2, 0.3, 0.4] },
  ruf: { name: "Ruf", satz: (w) => `Ein Ruf von ${zahl(w)}`, vorschlag: () => [60, 75, 90] },
  wohnung: {
    name: "Wohnen",
    satz: (w, a) => `Wohnen: ${a.ich.wohnungen[w]?.name ?? "?"}`,
    vorschlag: (a) => a.ich.wohnungen.map((_, i) => i).slice(a.ich.wohnung + 1),
  },
};
function Ziele() {
  const { a } = useSpiel();
  const [neu, setze] = useState(false);
  return (
    <section>
      <h2>Lebensziele</h2>
      {!a.ich.ziele.length && <p>Was heißt für dich gewinnen? Such dir bis zu drei Ziele aus. Alle sehen, wenn du eines erreichst.</p>}
      <ul className="ziele">
        {a.ich.ziele.map((z, i) => (
          <li key={`${z.art}${z.wert}`}>
            <div>
              <strong>{ZIELE[z.art].satz(z.wert, a)}</strong>
              {z.erreicht ? <span className="stempel">Erreicht</span> : <progress max={z.wert} value={z.stand} aria-label="Fortschritt" />}
            </div>
            <button type="button" className="rund" aria-label="Ziel entfernen" onClick={() => welt.tu({ typ: "zielEntfernen", nummer: i })}>
              <Zeichen n="zu" g={18} />
            </button>
          </li>
        ))}
      </ul>
      {a.ich.ziele.length < 3 && <Knopf tu={() => setze(true)}>Ziel aussuchen</Knopf>}
      {neu && (
        <Blatt titel="Ein Lebensziel aussuchen" zu={() => setze(false)}>
          {(Object.keys(ZIELE) as Zielart[]).map((k) => {
            const l = ZIELE[k].vorschlag(a).filter((w) => !a.ich.ziele.some((z) => z.art === k && z.wert === w));
            if (!l.length) return null;
            return (
              <section key={k}>
                <h3>{ZIELE[k].name}</h3>
                <div className="auswahl">
                  {l.map((w) => (
                    <Knopf key={w} tu={async () => (await welt.tu({ typ: "ziel", art: k, wert: w }, "Ziel gesetzt.")).ok && setze(false)}>
                      {ZIELE[k].satz(w, a)}
                    </Knopf>
                  ))}
                </div>
              </section>
            );
          })}
        </Blatt>
      )}
    </section>
  );
}

function Wohnung() {
  const { a, zeig } = useSpiel();
  const i = a.ich;
  const jetzt = i.wohnungen[i.wohnung];
  const f = a.firma;
  return (
    <section>
      <h2>Dein Zuhause</h2>
      <p>
        Du bist {i.alter} und wohnst hier: <strong>{jetzt?.name}</strong>.
        {jetzt?.unterhalt ? ` Unterhalt ${geld(jetzt.unterhalt)} im Monat.` : ""} Eine bessere Adresse hebt deinen{" "}
        <button type="button" className="textknopf" onClick={() => zeig({ art: "erklaerung", was: "ruf" })}>
          Ruf
        </button>{" "}
        ({zahl(i.ruf)} von 100).
      </p>
      <p>
        Privat hast du <strong className="ziffern">{geld(i.privat)}</strong>.
        {f ? " Geld aus der Firma holst du unter Wirtschaft, Geld." : ""}
      </p>
      <ul className="liste">
        {i.wohnungen.map((w, n) => {
          if (n === i.wohnung) return null;
          const preis = w.preis - Math.round((jetzt?.preis ?? 0) * 0.8);
          return (
            <li key={w.name}>
              <div>
                <strong>{w.name}</strong>
                <span>
                  {preis > 0 ? geld(preis) : `bringt ${geld(-preis)}`}, Unterhalt {geld(w.unterhalt)}, Ruf +{w.ruf}
                </span>
              </div>
              <Knopf
                aus={preis > i.privat}
                titel={preis > i.privat ? "Dafür reicht dein privates Geld nicht" : undefined}
                tu={() => welt.tu({ typ: "wohnung", stufe: n })}
              >
                Umziehen
              </Knopf>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
