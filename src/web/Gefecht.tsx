/** Ein laufendes Gefecht: wie es steht, warum, und was man daran ändern kann. */
import { spiel } from "../../spiel.config.ts";
import { ANGRIFFSWEISEN, BREITE_FRONT, WEISE_FREI } from "../shared/angriffsweise.ts";
import { GELAENDE } from "../shared/karte.ts";
import type { Kampf, Verlaufsicht } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { batterienUm, laufendesFeuer } from "./feuerlage.ts";
import { datumKurz, zahl } from "./format.ts";
import { kmZwischen, nameVon, wo } from "./lage.ts";
import { useBegriff } from "./begriffe.tsx";
import { mitVorzeichen, weisenlage } from "./weisenlage.ts";
import { spieldatum } from "./spieldatum.ts";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Kopf, Wert, Zeile } from "./teile.tsx";
import { brigaden } from "./Verband.tsx";
import { Verlaufsbild } from "./Verlauf.tsx";
import { ausgang, kurveVon, gefechtBei } from "./verlaufslage.ts";
import { welt } from "./welt.ts";

const w = (g: Kampf, f: number) => g[f] as number;
/** Wie es steht, in Worten. Dieselben Grenzen wie die Farben auf der Karte. */
export function urteil(g: Kampf): string {
  const s = w(g, G.stand);
  const jetzt =
    s >= 75 ? "Es läuft sehr gut" : s >= 55 ? "Es läuft gut" : s > 45 ? "Es steht offen" : s > 25 ? "Es läuft schlecht" : "Wir verlieren";
  const t = w(g, G.trend);
  return `${jetzt}${t > 0 ? " und wird besser" : t < 0 ? " und wird schlechter" : ""}.`;
}
/** Anteil beider Seiten, grün für uns, rot für sie */
export function Stand({ g }: { g: Kampf }) {
  const s = w(g, G.stand);
  return (
    <div className="stand" role="img" aria-label={`Aussicht ${s} Prozent für uns`}>
      <i style={{ width: `${s}%` }} />
      <b className="ziffern">{s} %</b>
    </div>
  );
}

const dauerText = (h: number) => (h < 2 ? "einer Stunde" : h < 48 ? `${h} Stunden` : `${Math.floor(h / 24)} Tagen`);

export function Gefecht({ s, zelle, id }: { s: Steuerung; zelle: number; id?: number | undefined }) {
  const { a } = s;
  const nr = id && a.verlaeufe[id] ? id : gefechtBei(a, zelle);
  const x = a.verlaeufe[nr];
  // Ein beendetes Gefecht bleibt nachlesbar, auch wenn an derselben Stelle schon wieder gekämpft wird
  if (x && x.bis >= 0 && (id || !a.gefechte[zelle])) return <Beendet s={s} id={nr} x={x} />;
  return <Laufend s={s} zelle={zelle} verlauf={nr} />;
}
const farbe = (gut: boolean | null) => (gut === null ? "" : gut ? "gut" : "schlecht");
/** Ergebnis, Verluste und Verlauf eines beendeten Gefechts */
function Beendet({ s, id, x }: { s: Steuerung; id: number; x: Verlaufsicht }) {
  const { k, a } = s;
  const [text, , gut] = ausgang(x, kurveVon(a, id).at(-1)?.[1] ?? 50);
  const am = (h: number) => datumKurz(spieldatum(a.zeit.start, h));
  const armeen = x.armeen.filter((n) => a.armeen[n]);
  return (
    <>
      <Kopf titel={`Gefecht bei ${wo(k, x.zelle)}`} zu={() => s.oeffne(null)} />
      <section className="befehle">
        <p className={`lagesatz punktstand ${farbe(gut)}`}>{text}.</p>
        <p className="leise">
          Gegen {nameVon(k, x.gegner)}, {am(x.seit) === am(x.bis) ? "" : `${am(x.seit)} bis `}
          {am(x.bis)}, nach {dauerText(x.bis - x.seit)}.
        </p>
      </section>
      <section>
        <h3>Verlauf</h3>
        <Verlaufsbild key={id} s={s} id={id} x={x} />
      </section>
      <section>
        <dl className="werte">
          <Wert n="Eigene Verluste">{zahl(x.wir)}</Wert>
          <Wert n="Verluste des Gegners">etwa {zahl(x.sie)}</Wert>
          {armeen.length > 0 && <Wert n="Dabei">{armeen.map((n) => a.armeen[n]?.name).join(", ")}</Wert>}
        </dl>
        <div className="reihe">
          <Knopf tu={() => s.oeffne({ art: "ort", zelle: x.zelle })}>Ort ansehen</Knopf>
          {armeen.length === 1 && (
            <Knopf tu={() => s.oeffne({ art: "armee", id: armeen[0] as number })}>{a.armeen[armeen[0] as number]?.name}</Knopf>
          )}
          {a.gefechte[x.zelle] && <Knopf tu={() => s.oeffne({ art: "gefecht", zelle: x.zelle })}>Neues Gefecht hier</Knopf>}
        </div>
      </section>
    </>
  );
}
/** Beendete Gefechte, die jüngsten zuerst */
export function Gefechtsliste({ s, l, titel }: { s: Steuerung; l: readonly (readonly [number, Verlaufsicht])[]; titel: string }) {
  if (!l.length) return null;
  return (
    <section>
      <h3>{titel}</h3>
      <ul className="gefechtsliste">
        {l.map(([n, x]) => {
          const [, wort, gut] = ausgang(x, kurveVon(s.a, n).at(-1)?.[1] ?? 50);
          return (
            <Zeile
              key={n}
              tu={() => {
                s.oeffne({ art: "gefecht", zelle: x.zelle, id: n });
                s.zeige(x.zelle);
              }}
              titel={wo(s.k, x.zelle)}
              neben={<b className={`punktstand ${farbe(gut)}`}>{wort}</b>}
              text={`${datumKurz(spieldatum(s.a.zeit.start, x.bis))}, ${zahl(x.wir)} eigene Verluste`}
            />
          );
        })}
      </ul>
    </section>
  );
}

function Laufend({ s, zelle, verlauf }: { s: Steuerung; zelle: number; verlauf: number }) {
  const { a, k } = s;
  const g = a.gefechte[zelle];
  const [vorn, vornText] = useBegriff("Frontbreite", "davon vorn");
  const [wirkung, wirkungText] = useBegriff("Wirkung");
  const [stadt, stadtText] = useBegriff("Stadtabschnitte", "Stadt");
  if (!g)
    return (
      <>
        <Kopf titel={`Gefecht bei ${wo(k, zelle)}`} zu={() => s.oeffne(null)} />
        <p>Dieses Gefecht ist vorbei.</p>
        <div className="reihe">
          <Knopf tu={() => s.oeffne({ art: "ort", zelle })}>Ort ansehen</Knopf>
        </div>
      </>
    );
  const angriff = w(g, G.angriff) === 1;
  const von = w(g, G.von);
  const dauer = a.zeit.stunde - w(g, G.seit);
  const alle = Object.entries(a.truppen).map(([n, t]) => [Number(n), t] as const);
  const unsere = alle.filter(([, t]) => t[T.lage] === 0 && (angriff ? t[T.naechste] === zelle : t[T.ort] === zelle)).map(([n]) => n);
  const treff = angriff ? von : zelle;
  // Ausgeruhte Brigaden in der Nähe, die der General gerade nicht im Kampf hat
  const frei = alle
    .filter(([n, t]) => !unsere.includes(n) && !t[T.kampf] && !t[T.hand] && !t[T.bereit] && t[T.lage] === 0 && (t[T.orga] as number) >= 60)
    .map(([n, t]) => [n, kmZwischen(k, treff, t[T.ort] as number)] as const)
    .filter((x) => x[1] < 200)
    .sort((x, y) => x[1] - y[1])
    .slice(0, 3);
  const verstaerke = async () => {
    const ids = frei.map((x) => x[0]);
    const r = await welt.tu({ typ: "brigade.marsch", brigaden: ids, ziel: treff }, angriff ? undefined : "Verstärkung ist unterwegs.");
    if (r.ok && angriff) await welt.tu({ typ: "brigade.marsch", brigaden: ids, ziel: zelle, dann: true }, "Verstärkung ist unterwegs.");
  };
  const punkte = umstaende(s, g, zelle, angriff);
  const x = a.verlaeufe[verlauf];
  const schuetzen = batterienUm(s, zelle).filter((y) => y.rohre >= 1);
  const feuer = laufendesFeuer(a).get(zelle);
  const [q, plan] = [w(g, G.wirkung) / 100, w(g, G.plan)];
  return (
    <>
      <Kopf titel={`Gefecht bei ${wo(k, zelle)}`} zu={() => s.oeffne(null)} />
      <section className="befehle">
        <p className="lagesatz">{urteil(g)}</p>
        <Stand g={g} />
        <p className="leise">
          {angriff ? "Wir greifen an" : "Wir verteidigen"} gegen {nameVon(k, w(g, G.gegner))}, seit {dauerText(dauer)}. Die Zahl zeigt, wer
          länger durchhält, wenn es so weitergeht.
        </p>
        {w(g, G.stadtAlle) > 0 && (
          <div className="stadt">
            <span>{stadt}</span>
            <div
              role="img"
              aria-label={`${w(g, G.stadtWeg)} von ${w(g, G.stadtAlle)} Abschnitten hat der Angreifer`}
              className={angriff ? "von-uns" : "von-ihnen"}
            >
              {Array.from({ length: w(g, G.stadtAlle) }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: feste Zahl gleicher Kästchen
                <i key={i} className={i < w(g, G.stadtWeg) ? "weg" : undefined} />
              ))}
            </div>
            <strong>
              {angriff ? "Genommen" : "Verloren"}: {w(g, G.stadtWeg)} von {w(g, G.stadtAlle)} Abschnitten
            </strong>
            {stadtText}
          </div>
        )}
      </section>
      {x && (
        <section>
          <h3>Verlauf</h3>
          <Verlaufsbild key={verlauf} s={s} id={verlauf} x={x} />
        </section>
      )}
      <div className="tabelle">
        <table>
          <thead>
            <tr>
              <th />
              <th>Wir</th>
              <th>Gegner</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Brigaden</th>
              <td>{w(g, G.wir)}</td>
              <td>etwa {w(g, G.sie)}</td>
            </tr>
            <tr>
              <th>{vorn}</th>
              <td>{w(g, G.wirVorn)}</td>
              <td>unbekannt</td>
            </tr>
            <tr>
              <th>Verluste</th>
              <td>{zahl(w(g, G.verlustWir))}</td>
              <td>etwa {zahl(w(g, G.verlustSie))}</td>
            </tr>
            <tr>
              <th>{wirkung}</th>
              <td>{q >= 1 ? q.toLocaleString("de-DE", { maximumFractionDigits: 1 }) : 1}</td>
              <td>{q < 1 ? (1 / Math.max(0.1, q)).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : 1}</td>
            </tr>
          </tbody>
        </table>
        {vornText}
        {wirkungText}
      </div>
      <section>
        <h3>Was zählt</h3>
        <ul className="umstaende">
          {punkte.map(([gut, text]) => (
            <li key={text} className={gut ? "gut" : "schlecht"}>
              <b aria-hidden="true">{gut ? "+" : "−"}</b>
              <span className="verborgen">{gut ? "Hilft uns:" : "Schadet uns:"}</span> {text}
            </li>
          ))}
        </ul>
        {angriff && plan === 0 && <p className="leise">Der Vorteil aus der Planung ist aufgebraucht.</p>}
      </section>
      <Weisenwahl s={s} zelle={zelle} g={g} />
      <section>
        <h3>Eingreifen</h3>
        <div className="reihe">
          {frei.length > 0 && (
            <Knopf art="haupt" tu={verstaerke}>
              {brigaden(frei.length)} zur Verstärkung
            </Knopf>
          )}
          {(schuetzen.length > 0 || feuer) && (
            <Knopf tu={() => s.oeffne({ art: "feuer", zelle, armeen: [] })}>
              {feuer ? `Feuer läuft, noch ${Math.max(1, feuer.bis - a.zeit.stunde)} Std.` : "Feuer hierher"}
            </Knopf>
          )}
          {unsere.length > 0 && (
            <>
              <Knopf tu={() => s.oeffne({ art: "auswahl", ids: unsere })}>{brigaden(unsere.length)} selbst führen</Knopf>
              {angriff ? (
                <Knopf
                  art="gefahr"
                  tu={() => welt.tu({ typ: "brigade.befehl", brigaden: unsere, befehl: "anhalten" }, "Der Angriff ist abgebrochen.")}
                >
                  Angriff abbrechen
                </Knopf>
              ) : (
                <>
                  <Knopf tu={() => welt.tu({ typ: "brigade.befehl", brigaden: unsere, befehl: "halten" }, "Sie halten um jeden Preis.")}>
                    Halten um jeden Preis
                  </Knopf>
                  <Knopf
                    art="gefahr"
                    tu={() => welt.tu({ typ: "brigade.befehl", brigaden: unsere, befehl: "zurueck" }, "Sie gehen zurück.")}
                  >
                    Zurückziehen
                  </Knopf>
                </>
              )}
            </>
          )}
        </div>
        <p className="leise">
          {unsere.length > 0
            ? "Verbände, denen du selbst befiehlst, rührt der General nicht mehr an, bis du sie ihm zurückgibst."
            : frei.length > 0
              ? "Hier kämpfen Verbündete. Du kannst ihnen Truppen schicken."
              : "Hier kämpfen Verbündete. In der Nähe hast du gerade keine freien Truppen."}
        </p>
      </section>
    </>
  );
}

/** Womit wir hier angreifen, was die anderen Angriffsweisen bringen würden und warum */
function Weisenwahl({ s, zelle, g }: { s: Steuerung; zelle: number; g: Kampf }) {
  const x = weisenlage(s.k, s.a, zelle);
  if (!x) return null;
  const setze = (weise: number) =>
    welt.tu(
      { typ: "armee.weise", armeen: x.armeen, weise, zelle },
      weise ? `Ab der nächsten Stunde gilt hier: ${ANGRIFFSWEISEN[weise]}.` : "Ab der nächsten Stunde entscheidet wieder der General.",
    );
  const gerade = w(g, G.weise);
  return (
    <section>
      <h3>Angriffsweise</h3>
      <p className="leise">
        Gerade: {ANGRIFFSWEISEN[gerade] ?? "unbekannt"}
        {x.vorgabe === WEISE_FREI && ", vom General gewählt"}. Das ändert die Kampfkraft um {mitVorzeichen(w(g, G.nutzen) - 100)}.
        {x.vorgabe === WEISE_FREI && w(g, G.dichte) < 60 && " Die Linie ist hier dünn besetzt, deshalb achtet er auch auf das Tempo."}
      </p>
      <ul className="weisen">
        {x.wahl.map((y) => (
          <li key={y.weise}>
            <button type="button" aria-pressed={y.weise === x.vorgabe} onClick={() => setze(y.weise)}>
              <span>
                <strong>{y.name}</strong>
                <b className={`ziffern ${y.prozent > 0 ? "plus" : y.prozent < 0 ? "minus" : ""}`}>
                  {y.weise === BREITE_FRONT ? "Vergleichswert" : `etwa ${mitVorzeichen(y.prozent)}`}
                </b>
              </span>
              {y.gut.length > 0 && <small>Passt: {y.gut.join(", ")}</small>}
              {y.schlecht.length > 0 && <small>Stört: {y.schlecht.join(", ")}</small>}
              {y.dazu.length > 0 && <small>{satz(y.dazu.join(", "))}</small>}
            </button>
          </li>
        ))}
      </ul>
      {x.vorgabe !== WEISE_FREI && <Knopf tu={() => setze(WEISE_FREI)}>Den General entscheiden lassen</Knopf>}
      <p className="leise">
        Prozente gegenüber der breiten Front, geschätzt aus dem, was wir wissen.
        {x.unbekannt.length > 0 && ` Uns fehlt Aufklärung: Wir wissen nicht, ${x.unbekannt.join(" und ")}.`}
      </p>
    </section>
  );
}
const satz = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Umstände mit Vorzeichen aus unserer Sicht */
function umstaende({ k }: Steuerung, g: Kampf, zelle: number, angriff: boolean): [boolean, string][] {
  const l: [boolean, string][] = [];
  const nr = k.gelaende[zelle] as number;
  const schutz = spiel.kampf.gelaende[nr] as number;
  if (schutz > 1.02) l.push([!angriff, `${GELAENDE[nr]?.name}: Verteidiger ${Math.round((schutz - 1) * 100)} % stärker`]);
  const deckung = w(g, G.deckung);
  if (deckung > 5) l.push([!angriff, `Verteidiger zu ${angriff ? "etwa " : ""}${deckung} % eingegraben`]);
  if (w(g, G.fluss) > 0) l.push([!angriff, `${w(g, G.fluss)} % des Angriffs gehen über einen Fluss`]);
  if (w(g, G.richtungen) > 1) l.push([angriff, `Angriff aus ${w(g, G.richtungen)} Richtungen`]);
  if (w(g, G.plan) > 0) l.push([true, `Vorbereitung noch zu ${w(g, G.plan)} % wirksam`]);
  l.push([w(g, G.aufWir) === 1, w(g, G.aufWir) ? "Wir haben den Gegner aufgeklärt" : "Uns fehlt Aufklärung"]);
  if (w(g, G.aufSie)) l.push([false, "Der Gegner klärt uns auf"]);
  // Die eigene Angriffsweise steht weiter unten mit allen Möglichkeiten
  const nutzen = w(g, G.nutzen) - 100;
  if (!angriff && w(g, G.weise) > 0 && Math.abs(nutzen) >= 3)
    l.push([nutzen < 0, `Angriffsweise des Gegners: ${ANGRIFFSWEISEN[w(g, G.weise)]}, ${mitVorzeichen(nutzen)} für ihn`]);
  const vorrat = w(g, G.vorrat);
  if (vorrat < 60) l.push([false, `Unser Vorrat ist nur zu ${vorrat} % gefüllt`]);
  return l;
}
