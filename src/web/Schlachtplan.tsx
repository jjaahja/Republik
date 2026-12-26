/** Schlachtplan: Front wählen und teilen, Angriffslinie, Stoßkeil und Rückfalllinie zeichnen, ausführen, Fortschritt lesen. */
import { spiel } from "../../spiel.config.ts";
import type { ArmeeSicht } from "../sim/index.ts";
import { laeuft, Start } from "./Angriff.tsx";
import { BREIT, hatPlan, landet } from "./plan.ts";
import { zahl } from "./format.ts";
import {
  beimGegner,
  beiUns,
  eigeneFronten,
  etappenVon,
  farbeVonArmee,
  gegenAlle,
  keilziele,
  laengeVon,
  linieAus,
  nachbarnAn,
  stuetzpunkte,
} from "./frontlage.ts";
import { armeeWerte, FEIND, nameVon, wo, zieleVon } from "./lage.ts";
import { Aussichtsbild, spanne, useAussicht } from "./Operation.tsx";
import type { Modus, Steuerung } from "./steuerung.ts";
import { Bestaetigen, Knopf, Schalter } from "./teile.tsx";
import { welt } from "./welt.ts";

type Frontmodus = Extract<Modus, { art: "front" }>;
type Zeichenmodus = Extract<Modus, { art: "zeichnen" }>;
const an = (x: ArmeeSicht) => x.auftrag === "front" || x.auftrag === "linie";
const plusVon = (x: ArmeeSicht) => Math.round(x.plan * spiel.armee.planBonus * 100);
const rund = (km: number) => `${zahl(Math.max(10, Math.round(km / 10) * 10))} km`;

/** Linie, Stoßkeil oder Rückfalllinie auf der Karte zeichnen lassen */
export const zeichneFuer = (s: Steuerung, was: Zeichenmodus["was"], wer: number[]) =>
  s.frage({
    art: "zeichnen",
    was,
    armeen: wer,
    zuege: [],
    dazu: wer.some((n) => zieleVon(s.a.armeen[n] as ArmeeSicht).length > 0),
    ausbau: was === "rueckfall" && wer.some((n) => s.a.armeen[n]?.ausbau),
  });
/** Werkzeuge und Schalter für eine Armee oder eine ganze Gruppe */
export function Schlachtplan({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const { a } = s;
  const l = armeen.flatMap((n) => {
    const x = a.armeen[n];
    return x && armeeWerte(a, n).brigaden.length ? [[n, x] as const] : [];
  });
  if (!l.length) return null;
  const ids = l.map(([n]) => n);
  const vorn = l.filter(([, x]) => an(x));
  const dran = l.filter(([, x]) => x.auftrag === "front").map(([n]) => n);
  const bereit = dran.length === l.length;
  const einzeln = l.length === 1 ? (l[0] as (typeof l)[number]) : null;
  const zeichne = (was: Zeichenmodus["was"], wer: number[]) => zeichneFuer(s, was, wer);
  const mitRueckfall = l.filter(([n]) => a.linien[n]?.rueckfall.length);
  const zurueck = mitRueckfall.filter(([, x]) => x.auftrag === "front").map(([n]) => n);
  const hinten = l.filter(([, x]) => x.auftrag === "linie").map(([n]) => n);
  return (
    <section className="schlachtplan">
      <h3>Schlachtplan</h3>
      {!vorn.length ? (
        <p className="leise">Wähle zuerst eine Front. Danach zeichnest du, wohin es gehen soll.</p>
      ) : (
        <ul className="planzeilen">
          {l.map(([n, x]) => (
            <Planzeile key={n} s={s} id={n} x={x} allein={!!einzeln} />
          ))}
        </ul>
      )}
      <div className="werkzeuge">
        <Knopf art={vorn.length ? "neben" : "haupt"} tu={() => s.frage({ art: "front", armeen: ids, wahl: null, dazu: true })}>
          {vorn.length ? "Andere Front" : "Front wählen"}
        </Knopf>
        {dran.length > 0 && (
          <Knopf art={l.some(([, x]) => hatPlan(x)) ? "neben" : "haupt"} tu={() => zeichne("linie", dran)}>
            Angriffslinie
          </Knopf>
        )}
        {einzeln && bereit && <Knopf tu={() => zeichne("keil", dran)}>Stoßkeil</Knopf>}
        {vorn.length > 0 && (
          <Knopf
            tu={() =>
              zeichne(
                "rueckfall",
                vorn.map(([n]) => n),
              )
            }
          >
            Rückfalllinie
          </Knopf>
        )}
      </div>
      <Start s={s} armeen={ids} />
      {zurueck.length > 0 && (
        <div className="reihe">
          <Bestaetigen
            knopf={`Zurückgehen${zurueck.length < l.length ? ` (${zurueck.length} von ${l.length})` : ""}`}
            frage="Die Truppe räumt die Front und bezieht die Rückfalllinie. Eine Nachhut deckt den Weg. Das Gelände davor geht verloren."
            tu={() => welt.tu({ typ: "armee.zurueckgehen", armeen: zurueck, an: true })}
          />
          <Knopf art="leise" tu={() => welt.tu({ typ: "plan.rueckfall", armeen: mitRueckfall.map(([n]) => n), punkte: [], ausbau: false })}>
            Rückfalllinie streichen
          </Knopf>
        </div>
      )}
      {hinten.length > 0 && <Knopf tu={() => welt.tu({ typ: "armee.zurueckgehen", armeen: hinten, an: false })}>Wieder an die Front</Knopf>}
    </section>
  );
}
/** Stand einer Armee: Farbe wie auf der Karte, Vorbereitung oder Fortschritt, eigener Schalter */
function Planzeile({ s, id, x, allein }: { s: Steuerung; id: number; x: ArmeeSicht; allein: boolean }) {
  const { a, k, seiten } = s;
  const etappen = etappenVon({ k, a, seiten }, id);
  const jetzt = etappen[0];
  const plant = hatPlan(x);
  const los = laeuft(x);
  const gegen = x.gegner < 0 ? "die Feinde" : nameVon(k, x.gegner);
  const stand = landet(x)
    ? `Landung bei ${wo(k, x.ziel)}`
    : x.auftrag === "linie"
      ? "Auf der Rückfalllinie"
      : x.auftrag !== "front"
        ? "Nicht an der Front"
        : !plant
          ? `Hält gegen ${gegen}`
          : jetzt?.linie
            ? `Linie ${x.erreicht + 1} von ${x.erreicht + etappen.length} bei ${wo(k, x.ziel)}`
            : jetzt
              ? `Ziel ${x.erreicht + 1} von ${x.erreicht + etappen.length}: ${wo(k, jetzt.ziel)}`
              : "Fesselt den Gegner";
  const andere = nachbarnAn({ k, a, seiten }, id);
  // Je Armee für ihre nächste Etappe. Fürs Fesseln und Landungen ist die Rechnung nicht geeicht.
  const rechnet = plant && !x.los && !landet(x) && x.art <= BREIT && jetzt;
  const aussicht = useAussicht(s, [id], rechnet ? [jetzt.ziel] : [], jetzt?.linie);
  return (
    <li>
      <i className="farbfeld" style={{ background: farbeVonArmee(a, id) }} aria-hidden="true" />
      <div>
        {!allein && <strong>{x.name}</strong>}
        <span>{stand}</span>
        {plant && !x.los && (
          <Fortschritt wert={x.plan} text={`Vorbereitet zu ${Math.round(x.plan * 100)} %, bringt +${plusVon(x)} % Wirkung`} />
        )}
        {aussicht && (
          <span className="ziffern">
            Aussicht in {spiel.aussicht.tage} Tagen: {spanne(aussicht)}
          </span>
        )}
        {plant && x.los && jetzt?.linie && (
          <Fortschritt gut wert={jetzt.genommen} text={`${Math.round(jetzt.genommen * 100)} % der Linie genommen`} />
        )}
        {andere.map((n) => (
          <button key={n} type="button" className="textknopf" onClick={() => s.frage({ art: "grenze", armeen: [id, n], zelle: null })}>
            Grenze zu {a.armeen[n]?.name} verschieben
          </button>
        ))}
      </div>
      {!allein && plant && (
        <Knopf
          tu={() =>
            los
              ? welt.tu({ typ: "angriff.stopp", armeen: [id] }, `${x.name} hält an.`)
              : welt.tu({ typ: "angriff.start", armeen: [id], in: 0 }, `${x.name} führt den Plan aus.`)
          }
        >
          {los ? "Anhalten" : "Ausführen"}
        </Knopf>
      )}
    </li>
  );
}
function Fortschritt({ wert, text, gut = false }: { wert: number; text: string; gut?: boolean }) {
  return (
    <span className="fortschritt">
      <span aria-hidden="true">
        <i className={gut ? "gut" : ""} style={{ width: `${Math.round(wert * 100)}%` }} />
      </span>
      {text}
    </span>
  );
}

// ---------- Karten über dem Globus ----------

/** Gewählte Front, bevor sie übernommen wird */
export function Frontkarte({ s, m, setze }: { s: Steuerung; m: Frontmodus; setze: (m: Modus | null) => void }) {
  const { a, k, seiten } = s;
  const { wahl } = m;
  if (!wahl) return null;
  const da = new Set(wahl.zellen);
  const andere = new Set<number>();
  for (const f of Object.values(a.fronten))
    f.zellen.forEach((z, i) => {
      const n = f.wer[i] as number;
      if (n && da.has(z) && !m.armeen.includes(n)) andere.add(n);
    });
  const fronten = eigeneFronten({ k, a, seiten });
  const ganz = fronten.find((f) => f.gegner === wahl.gegner)?.zellen.length ?? 0;
  const mehrere = fronten.some((f) => f.gegner < 0) && (wahl.gegner < 0 || seiten[wahl.gegner] === FEIND);
  const alle = m.armeen.length + (m.dazu ? andere.size : 0);
  const kurz = wahl.zellen.length < alle;
  return (
    <div className="zielkarte">
      <p>
        <strong>{wahl.gegner < 0 ? "Front gegen alle Feinde" : `Front gegen ${nameVon(k, wahl.gegner)}`}</strong>
        <span className="ziffern">{rund(laengeVon(k, wahl.zellen))}</span>
      </p>
      <p>
        {alle === 1
          ? `${a.armeen[m.armeen[0] as number]?.name ?? "Die Armee"} übernimmt dieses Stück.`
          : `${alle} Armeen teilen es sich lückenlos nach ihrer Stärke.`}{" "}
        {wahl.zellen.length < ganz ? "Die Griffe verschieben die Enden." : "Zieh an den Griffen, um das Stück zu kürzen."}
      </p>
      {mehrere && (
        <Schalter
          an={wahl.gegner < 0}
          setze={(alle) => setze({ ...m, wahl: gegenAlle({ k, a, seiten }, wahl, alle) })}
          text="Gegen alle Feinde zugleich"
        />
      )}
      {andere.size > 0 && (
        <Schalter
          an={m.dazu}
          setze={(dazu) => setze({ ...m, dazu })}
          text={andere.size === 1 ? `Mit ${a.armeen[[...andere][0] as number]?.name} teilen` : `Mit ${andere.size} Armeen dort teilen`}
        />
      )}
      {kurz && <p className="fehler">Für so viele Armeen ist dieses Stück zu kurz.</p>}
      <div className="reihe">
        <Knopf
          art="haupt"
          aus={kurz}
          tu={async () => {
            const punkte = stuetzpunkte(wahl.zellen);
            if ((await welt.tu({ typ: "front.setzen", armeen: m.armeen, punkte, gegner: wahl.gegner, dazu: m.dazu })).ok) setze(null);
          }}
        >
          Front übernehmen
        </Knopf>
        <Knopf art="leise" tu={() => setze({ ...m, wahl: null })}>
          Neu wählen
        </Knopf>
      </div>
    </div>
  );
}

/** Gezeichnete Linie, bevor sie übernommen wird */
export function Zeichenkarte({ s, m, setze }: { s: Steuerung; m: Zeichenmodus; setze: (m: Modus | null) => void }) {
  const { a, k, seiten } = s;
  const lage = { k, a, seiten };
  const alle = linieAus(k, m.zuege);
  const gilt = m.was === "rueckfall" ? beiUns(lage, alle) : beimGegner(lage, alle, m.armeen);
  const x = a.armeen[m.armeen[0] as number];
  const da = x ? zieleVon(x) : [];
  const vorhanden = Math.max(0, ...m.armeen.map((n) => zieleVon(a.armeen[n] ?? { ziel: -1, etappen: [] }).length));
  const voll = m.dazu && vorhanden >= spiel.grenzen.etappenJeArmee;
  const frei = spiel.grenzen.etappenJeArmee - (m.dazu ? vorhanden : 0);
  const ziele = m.was === "keil" && gilt.length && frei > 0 ? keilziele(lage, gilt, frei) : [];
  const aussicht = useAussicht(s, m.armeen, ziele.length ? [...(m.dazu ? da : []), ...ziele] : []);
  if (!m.zuege.length) return null;
  const lang = alle.length > spiel.grenzen.zellenJeLinie;
  const fehler = lang
    ? "Diese Linie ist zu lang. Zeichne sie in mehreren Teilen."
    : voll
      ? `Mehr als ${spiel.grenzen.etappenJeArmee} Etappen sind nicht möglich.`
      : !gilt.length
        ? m.was === "rueckfall"
          ? "Die Linie muss durch eigenes oder verbündetes Gebiet führen."
          : seiten.includes(FEIND)
            ? "Die Linie muss durch Gebiet des Gegners führen."
            : "Die Linie muss durch das Land führen, vor dem die Armee steht."
        : gilt.length < m.armeen.length
          ? "Für so viele Armeen ist diese Linie zu kurz."
          : "";
  const tu = async () => {
    const ok =
      m.was === "linie"
        ? await welt.tu({ typ: "plan.linie", armeen: m.armeen, punkte: stuetzpunkte(alle), dazu: m.dazu && vorhanden > 0 })
        : m.was === "rueckfall"
          ? await welt.tu({ typ: "plan.rueckfall", armeen: m.armeen, punkte: stuetzpunkte(alle), ausbau: m.ausbau })
          : await welt.tu(
              {
                typ: "plan.setzen",
                armeen: m.armeen,
                art: 1,
                ziele: [...(m.dazu ? da : []), ...ziele.filter((z) => !m.dazu || !da.includes(z))],
              },
              "Stoßkeil gesetzt.",
            );
    if (ok.ok) setze(null);
  };
  return (
    <div className="zielkarte">
      <p>
        <strong>{m.was === "linie" ? "Angriffslinie" : m.was === "keil" ? "Stoßkeil" : "Rückfalllinie"}</strong>
        {gilt.length > 1 && <span className="ziffern">{rund(laengeVon(k, gilt))}</span>}
      </p>
      {fehler ? (
        <p className="fehler">{fehler}</p>
      ) : (
        <p>
          {m.was === "linie"
            ? m.armeen.length > 1
              ? `${m.armeen.length} Armeen rücken vor, jede in ihrem Streifen.`
              : "Die Armee rückt auf ganzer Breite darauf vor."
            : m.was === "keil"
              ? `Schmaler Durchbruch über ${ziele.length === 1 ? "ein Ziel" : `${ziele.length} Ziele`} bis ${wo(k, ziele.at(-1) ?? -1)}. Die Flanken bleiben offen.`
              : "Dorthin geht die Truppe auf Befehl geordnet zurück, gedeckt von einer Nachhut."}
        </p>
      )}
      {m.was !== "rueckfall" && vorhanden > 0 && (
        <Schalter
          an={m.dazu}
          setze={(dazu) => setze({ ...m, dazu })}
          text={m.dazu ? "Folgt auf den bisherigen Plan" : "Ersetzt den bisherigen Plan"}
        />
      )}
      {m.was === "rueckfall" && (
        <Schalter
          an={m.ausbau}
          setze={(ausbau) => setze({ ...m, ausbau })}
          text={`Jetzt schon ausbauen (${Math.round(spiel.front.ausbauAnteil * 100)} % der Truppe)`}
        />
      )}
      {!fehler && m.was === "keil" && <Aussichtsbild x={aussicht} />}
      <div className="reihe">
        <Knopf art="haupt" aus={!!fehler} tu={tu}>
          Übernehmen
        </Knopf>
        <Knopf tu={() => setze({ ...m, zuege: m.zuege.slice(0, -1) })}>Rückgängig</Knopf>
      </div>
    </div>
  );
}
