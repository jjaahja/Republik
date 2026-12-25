/** Ein laufendes Gefecht: wie es steht, warum, und was man daran ändern kann. */
import { GELAENDE } from "../shared/karte.ts";
import { spiel } from "../../spiel.config.ts";
import type { Kampf } from "../sim/index.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { zahl } from "./format.ts";
import { kmZwischen, nameVon, wo } from "./lage.ts";
import { useBegriff } from "./begriffe.tsx";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Kopf } from "./teile.tsx";
import { brigaden } from "./Verband.tsx";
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

export function Gefecht({ s, zelle }: { s: Steuerung; zelle: number }) {
  const { a, k } = s;
  const g = a.gefechte[zelle];
  const [vorn, vornText] = useBegriff("Frontbreite", "davon vorn");
  const [wirkung, wirkungText] = useBegriff("Wirkung");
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
  const [q, plan] = [w(g, G.wirkung) / 100, w(g, G.plan)];
  return (
    <>
      <Kopf titel={`Gefecht bei ${wo(k, zelle)}`} zu={() => s.oeffne(null)} />
      <section className="befehle">
        <p className="lagesatz">{urteil(g)}</p>
        <Stand g={g} />
        <p className="leise">
          {angriff ? "Wir greifen an" : "Wir verteidigen"} gegen {nameVon(k, w(g, G.gegner))}, seit{" "}
          {dauer < 2 ? "einer Stunde" : dauer < 48 ? `${dauer} Stunden` : `${Math.floor(dauer / 24)} Tagen`}. Die Zahl zeigt, wer länger
          durchhält, wenn es so weitergeht.
        </p>
      </section>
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
      <section>
        <h3>Eingreifen</h3>
        <div className="reihe">
          {frei.length > 0 && (
            <Knopf art="haupt" tu={verstaerke}>
              {brigaden(frei.length)} zur Verstärkung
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
  const vorrat = w(g, G.vorrat);
  if (vorrat < 60) l.push([false, `Unser Vorrat ist nur zu ${vorrat} % gefüllt`]);
  return l;
}
