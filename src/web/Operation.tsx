/** Große Operationen: Aussicht, Schwerpunkt der Armeegruppe, Zange, zweite Staffel und Eingreifreserve, Kessel. */
import { useMemo, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Aussicht } from "../shared/aussicht.ts";
import { ENDE, geltend, PAUSE, type Vorgabe } from "../shared/vorgaben.ts";
import type { ArmeeSicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import { aussichtVon } from "./aussicht.ts";
import { zahl } from "./format.ts";
import { armVon, armeeWerte, FEIND, FREUND, ICH, kmZwischen, lohnendeZiele, nameVon, wo, zieleVon } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Knopf, Kopf, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const brigaden = (n: number) => (n === 1 ? "1 Brigade" : `${zahl(n)} Brigaden`);
const prozent = (x: number) => Math.round(x * 100);
export const spanne = (x: Aussicht) =>
  x.bis <= 0.05
    ? "unter 5 %"
    : x.von >= 0.95
      ? "über 95 %"
      : x.von <= 0
        ? `unter ${prozent(x.bis)} %`
        : `${prozent(x.von)} bis ${prozent(x.bis)} %`;

/** Rechnet erst neu, wenn sich etwas ändert, das zählt */
export function useAussicht(
  s: Steuerung,
  armeen: readonly number[],
  ziele: readonly number[],
  linie?: readonly number[] | null,
  umgang?: Readonly<Record<string, number>>,
): Aussicht | null {
  const { a, k, seiten } = s;
  const x = a.armeen[armeen[0] as number];
  // biome-ignore lint/correctness/useExhaustiveDependencies: Die Truppen ändern sich stündlich, die Aussicht genügt einmal am Tag
  return useMemo(
    () => aussichtVon(s, armeen, ziele, linie, umgang),
    [
      k,
      a.besitz,
      a.fremde,
      seiten,
      armeen.join(),
      ziele.join(),
      linie?.join(),
      JSON.stringify(umgang ?? x?.umgang),
      x?.art,
      x?.haltung,
      x?.plan,
      Math.floor(a.zeit.stunde / 24),
    ],
  );
}
/** Balken von 0 bis 100 % mit der Spanne darin, dazu Dauer, Verluste und Gründe */
export function Aussichtsbild({ x, kurz = false }: { x: Aussicht | null; kurz?: boolean }) {
  if (!x) return null;
  const art = x.mitte >= 0.55 ? "gut" : x.mitte <= 0.3 ? "schlecht" : "offen";
  const text = spanne(x);
  return (
    <div className="aussicht">
      <p className={`punktstand ${art}`}>
        Aussicht: <strong className="ziffern">{text}</strong>
      </p>
      <div className={`spanne ${art}`} aria-hidden="true">
        <i style={{ left: `${prozent(x.von)}%`, right: `${100 - prozent(x.bis)}%` }} />
      </div>
      {!kurz && (
        <>
          <p className="leise">
            So oft {x.linie ? `sind ${prozent(spiel.front.linieGenommen)} % der Linie` : "fällt das Ziel"} innerhalb von{" "}
            {spiel.aussicht.tage} Tagen{x.linie && " genommen"}. Gelingt es, dauert es meist {x.tage[0]} bis {x.tage[1]} Tage. Eigene
            Verluste: meist {zahl(x.verluste[0])} bis {zahl(x.verluste[1])} Soldaten.
          </p>
          <ul className="gruende">
            {x.gruende.map(([g, gut]) => (
              <li key={g} className={gut ? "gut" : "schlecht"}>
                {g}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// ---------- Schwerpunkt ----------

const STUFEN = [
  [0, "Leicht"],
  [1, "Deutlich"],
  [2, "Stark"],
] as const;
/** Eine Armee der Gruppe bekommt Brigaden von den anderen */
export function Schwerpunkt({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const g = a.gruppen.find((x) => x.id === id);
  const front = Object.entries(a.armeen).flatMap(([n, x]) =>
    x.gruppe === id && x.auftrag === "front" ? [[Number(n), x.name] as const] : [],
  );
  if (!g || (front.length < 2 && !g.schwer)) return null;
  const setze = (armee: number, stufe: number) => welt.tu({ typ: "gruppe.schwerpunkt", gruppe: id, armee, stufe });
  return (
    <section>
      <h3>Schwerpunkt</h3>
      <Auswahlfeld name="Armee im Schwerpunkt" wert={g.schwer} werte={[[0, "keine"], ...front]} setze={(n) => setze(n, g.stufe)} />
      {g.schwer > 0 ? (
        <>
          <Wahl name="Stärke des Schwerpunkts" wert={g.stufe} werte={STUFEN} setze={(x) => setze(g.schwer, x)} />
          <p className="leise">
            Die anderen Armeen geben bis zu {prozent(spiel.operation.anteil[g.stufe] as number)} % ihrer Brigaden ab, höchstens{" "}
            {spiel.operation.abgabeAmTag} am Tag. Genug Truppen für die gesichteten Gegner behalten sie. Ersatz geht zuerst zum Schwerpunkt.
          </p>
        </>
      ) : (
        <p className="leise">Ohne Schwerpunkt behält jede Armee ihre Brigaden.</p>
      )}
    </section>
  );
}

// ---------- Vorgaben fürs Gefecht ----------

const PROZENTE = [5, 10, 15, 20, 30, 40, 50];
type Feld = keyof Vorgabe;
/** Was eine Armee oder Gruppe tut, ohne dass man danebensteht: ablösen, Verluste begrenzen, Granaten zurückhalten */
export function Vorgaben({ s, gruppe, armee, knapp }: { s: Steuerung; gruppe?: number; armee?: number; knapp?: boolean }) {
  const { a } = s;
  const x = armee === undefined ? undefined : a.armeen[armee];
  const g = a.gruppen.find((y) => y.id === (gruppe ?? x?.gruppe));
  const eigen = armee === undefined ? g?.vorgabe : a.fuehrung[armee]?.vorgabe;
  if (!eigen || (x && x.auftrag !== "front" && x.auftrag !== "linie" && x.auftrag !== "staffel")) return null;
  const vonGruppe = armee === undefined ? undefined : g?.vorgabe;
  const wirkt = geltend(eigen, vonGruppe);
  const setze = (y: Partial<Vorgabe>) => {
    const vorgabe = { ...eigen, ...y };
    return welt.tu(
      armee === undefined
        ? { typ: "gruppe.vorgabe", gruppe: gruppe as number, vorgabe }
        : { typ: "armee.vorgabe", armeen: [armee], vorgabe },
    );
  };
  const text = (f: Feld, w: number) =>
    f === "dann" ? (w === ENDE ? "Angriff beenden" : "Pause machen") : f === "verluste" && w <= 0 ? "ohne Grenze" : `${w} %`;
  /** Ohne eigene Vorgabe gilt die der Gruppe, ohne beide der übliche Wert */
  const feld = (name: string, f: Feld, werte: readonly number[], ueblich: number) => {
    const ohne = vonGruppe && vonGruppe[f] >= 0 ? `Gruppe: ${text(f, vonGruppe[f])}` : `üblich: ${text(f, ueblich)}`;
    const da = eigen[f] >= 0 && !werte.includes(eigen[f]) ? [...werte, eigen[f]].sort((p, q) => p - q) : werte;
    return (
      <Auswahlfeld
        name={name}
        wert={eigen[f]}
        werte={[[-1, ohne], ...da.map((w) => [w, text(f, w)] as const)]}
        setze={(w) => setze({ [f]: w })}
      />
    );
  };
  const kosten = (
    <>
      {feld("Verlustgrenze", "verluste", vonGruppe && vonGruppe.verluste > 0 ? [0, ...PROZENTE] : PROZENTE, 0)}
      {wirkt.verluste > 0 && feld("Ist sie erreicht", "dann", [PAUSE, ENDE], PAUSE)}
      {wirkt.verluste > 0 && (
        <p className="leise">
          Hat ein Angriff {wirkt.verluste} % der Soldaten gekostet,{" "}
          {wirkt.dann === ENDE ? "endet er" : `ruht die Armee ${Math.round(spiel.angriff.verlustPause / 24)} Tage`}.
        </p>
      )}
    </>
  );
  if (knapp) return kosten;
  return (
    <section>
      <h3>Vorgaben fürs Gefecht</h3>
      {feld("Ablösen unter", "abloesen", [20, 30, 40, 50, 60, 70], prozent(spiel.armee.abloesenUnter))}
      {kosten}
      {feld("Granatenreserve", "granaten", [0, 10, 20, 30, 40, 50, 70], 0)}
      <p className="leise">
        {armee === undefined
          ? "Gilt für alle Armeen der Gruppe, auch für neue. Eine einzelne Armee darf abweichen."
          : "Hoch ablösen schont die Truppe, niedrig hält den Druck. Die Granatenreserve bleibt für die Abwehr liegen."}
      </p>
    </section>
  );
}
/** Wie nah ein laufender Angriff an seiner Verlustgrenze ist */
export function Verluststand({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const x = a.armeen[id];
  const v = a.fuehrung[id]?.vorgabe;
  if (!x || !v || !x.anlauf[0] || !(x.los || x.pause)) return null;
  const { verluste } = geltend(v, a.gruppen.find((g) => g.id === x.gruppe)?.vorgabe);
  if (verluste <= 0) return null;
  const weg = (x.anlauf[1] / x.anlauf[0]) * 100;
  return (
    <>
      <Balken n="Bis zur Verlustgrenze" wert={1 - weg / verluste} gut={0.5} text={`${Math.max(0, verluste - Math.floor(weg))} %`} />
      <p className="leise">
        {x.ruhtBis > a.zeit.stunde
          ? `Die Grenze von ${verluste} % ist erreicht. Weiter geht es frühestens in ${Math.ceil((x.ruhtBis - a.zeit.stunde) / 24)} Tagen.`
          : `Dieser Angriff hat bisher rund ${Math.floor(weg)} % der Soldaten gekostet, erlaubt sind ${verluste} %.`}
      </p>
    </>
  );
}

// ---------- Hinter der Front ----------

/** Zweite Staffel und Eingreifreserve */
export function Bereitschaft({ s, id, x }: { s: Steuerung; id: number; x: ArmeeSicht }) {
  const { a, seiten } = s;
  const vorne = Object.entries(a.armeen).flatMap(([n, y]) =>
    y.auftrag === "front" && Number(n) !== id ? [[Number(n), y.name] as const] : [],
  );
  if (x.los || !vorne.length) return null;
  const staffel = x.auftrag === "staffel";
  return (
    <>
      {staffel || x.auftrag === "eingreif" ? (
        <p className="leise">
          {staffel
            ? "Löst erschöpfte Brigaden vorne ab und stößt durch, sobald die Front des Gegners bricht."
            : `Fährt von selbst dorthin, wo der Gegner im Umkreis von ${spiel.operation.eingreifKm} km einbricht.`}
        </p>
      ) : null}
      <Auswahlfeld
        name="Zweite Staffel für"
        wert={staffel ? x.folgt : 0}
        werte={[[0, "niemanden"], ...vorne]}
        setze={(folgt) =>
          folgt
            ? welt.tu({ typ: "armee.staffel", armee: id, folgt })
            : welt.tu({ typ: "armee.auftrag", armee: id, auftrag: "front", anker: x.anker, gegner: x.gegner, abstand: 0 })
        }
      />
      {seiten.includes(FEIND) && (
        <Knopf tu={() => s.frage({ art: "eingreif", armeen: [id] })}>
          {x.auftrag === "eingreif" ? "Anderer Abschnitt" : "Als Eingreifreserve"}
        </Knopf>
      )}
    </>
  );
}

// ---------- Zange ----------

function Arm({ s, id }: { s: Steuerung; id: number }) {
  const x = s.a.armeen[id];
  const aussicht = useAussicht(s, [id], x ? zieleVon(x) : []);
  if (!x || !aussicht) return null;
  return (
    <p className="regler">
      <span>{x.name}</span>
      <span className="ziffern">Aussicht {spanne(aussicht)}</span>
    </p>
  );
}
/** Zwei Armeen, ein Treffpunkt. Erscheint, sobald zwei Armeen an der Front stehen. */
export function Zangenplan({ s, armeen }: { s: Steuerung; armeen: readonly number[] }) {
  const { a, k, seiten } = s;
  const front = Object.entries(a.armeen).flatMap(([n, x]) =>
    x.auftrag === "front" && armeeWerte(a, Number(n)).brigaden.length ? [[Number(n), x.name] as const] : [],
  );
  const erste = front.find(([n]) => armeen.includes(n))?.[0] ?? 0;
  const weit = (n: number) => kmZwischen(k, a.armeen[erste]?.anker ?? 0, a.armeen[n]?.anker ?? 0);
  // Der zweite Arm: am liebsten eine Armee aus demselben Plan, sonst die nächste mit genug Abstand
  const partner = front
    .filter(([n]) => n !== erste && weit(n) >= spiel.operation.zangeAbstandKm)
    .sort((x, y) => Number(armeen.includes(y[0])) - Number(armeen.includes(x[0])) || weit(x[0]) - weit(y[0]));
  const [wahl, setze] = useState(0);
  const [offen, oeffne] = useState(false);
  const zweite = partner.some(([n]) => n === wahl) ? wahl : (partner[0]?.[0] ?? 0);
  const arm = armVon(a, erste);
  const anker = a.armeen[erste]?.anker ?? -1;
  // biome-ignore lint/correctness/useExhaustiveDependencies: nur neu suchen, wenn sich Besitz oder Kriege ändern
  const orte = useMemo(() => (offen ? lohnendeZiele(k, a, seiten, anker, -1, []) : []), [offen, k, a.besitz, seiten, anker]);
  if (!erste || !partner.length || !seiten.includes(FEIND)) return null;
  const plane = async (treff: number) => {
    const r = await welt.tu({ typ: "plan.zange", armeen: [erste, zweite], treff });
    if (r.ok) s.oeffne({ art: "plan", armeen: [erste, zweite] });
  };
  return (
    <section>
      <h3>Zange</h3>
      {arm ? (
        <>
          <p>
            {a.armeen[erste]?.name} und {arm.name} treffen sich bei{" "}
            <strong>{wo(k, zieleVon(a.armeen[erste] as ArmeeSicht).at(-1) as number)}</strong>. Beide greifen zugleich an. Etappen kannst du
            je Armee ändern.
          </p>
          <Arm s={s} id={erste} />
          <Arm s={s} id={arm.id} />
        </>
      ) : (
        <p className="leise">
          Zwei Armeen stoßen links und rechts vorbei und treffen sich hinter dem Gegner. Was dazwischen steht, sitzt im Kessel.
        </p>
      )}
      {offen ? (
        <>
          <Auswahlfeld name={`Zweiter Arm neben ${a.armeen[erste]?.name}`} wert={zweite} werte={partner} setze={setze} />
          <Knopf art="haupt" tu={() => s.frage({ art: "zange", armeen: [erste, zweite] })}>
            Treffpunkt auf der Karte wählen
          </Knopf>
          {orte.length > 0 && (
            <ul className="treffer">
              {orte.map((z) => (
                <li key={z}>
                  <button type="button" onClick={() => plane(z)}>
                    <strong>{wo(k, z)}</strong>
                    <span>als Treffpunkt</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Knopf tu={() => oeffne(true)}>{arm ? "Zange neu planen" : "Zange planen"}</Knopf>
      )}
    </section>
  );
}

// ---------- Kessel ----------

const tage = (n: number) => (n < 1 ? "seit heute" : n === 1 ? "seit einem Tag" : `seit ${n} Tagen`);
export function Kesselliste({ s }: { s: Steuerung }) {
  const { a, k, seiten } = s;
  const l = Object.entries(a.kessel);
  if (!l.length) return null;
  return (
    <section>
      <h3>Kessel</h3>
      <ul className="treffer">
        {l.map(([n, x]) => (
          <li key={n}>
            <button
              type="button"
              onClick={() => {
                s.oeffne({ art: "kessel", id: Number(n) });
                s.zeige(mitte(x.zellen));
              }}
            >
              <strong>{wo(k, mitte(x.zellen))}</strong>
              <span className={`punktstand ${seiten[x.staat] === FEIND ? "gut" : "schlecht"}`}>
                {seiten[x.staat] === FEIND ? "Gegner" : seiten[x.staat] === ICH ? "Wir" : nameVon(k, x.staat)}, {brigaden(x.brigaden)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
const mitte = (l: readonly number[]) => l[Math.floor(l.length / 2)] as number;

export function KesselTafel({ s, id }: { s: Steuerung; id: number }) {
  const { a, k, seiten } = s;
  const x = a.kessel[id];
  const kopf = <Kopf titel="Kessel" zu={() => s.oeffne(null)} zurueck={() => s.oeffne({ art: "heer" })} />;
  if (!x)
    return (
      <>
        {kopf}
        <p>Diesen Kessel gibt es nicht mehr.</p>
      </>
    );
  const seite = seiten[x.staat];
  const alter = Math.floor((a.zeit.stunde - x.seit) / 24);
  return (
    <>
      {kopf}
      <p className="lagesatz">
        {seite === ICH ? "Unsere Truppen sind" : `${nameVon(k, x.staat)}${seite === FREUND ? " (verbündet)" : ""}: Truppen`} bei{" "}
        {wo(k, mitte(x.zellen))} eingeschlossen
      </p>
      <dl className="werte">
        <Wert n={seite === FEIND ? "Gesichtet" : "Eingeschlossen"}>
          {brigaden(x.brigaden)} <small>mit {zahl(x.soldaten)} Soldaten</small>
        </Wert>
        <Wert n="Ohne Nachschub">{tage(alter)}</Wert>
      </dl>
      {seite === ICH && <Eigener s={s} id={id} />}
      {(seite === ICH || seite === FREUND) && <Entsatz s={s} id={id} />}
      {seite === FEIND && <Fremder s={s} id={id} />}
      {seite === FREUND && <p className="leise">Nur ihre eigene Führung kann einen Ausbruch befehlen.</p>}
    </>
  );
}
function Eigener({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const x = a.kessel[id];
  if (!x) return null;
  const wartet = x.sammeln - a.zeit.stunde;
  const befiehl = (an: boolean) => welt.tu({ typ: "kessel.ausbruch", kessel: id, an });
  return (
    <section>
      <Balken n="Restvorrat" wert={x.vorrat / 100} />
      {x.ausbruch ? (
        <>
          <p>
            {wartet > 0
              ? `Der Ausbruch beginnt in ${wartet === 1 ? "einer Stunde" : `${wartet} Stunden`}. Die Truppe sammelt sich.`
              : "Die Truppe bricht aus."}
          </p>
          <Knopf tu={() => befiehl(false)}>Ausbruch abbrechen und halten</Knopf>
        </>
      ) : (
        <>
          <p className="leise">
            Unter {prozent(spiel.kessel.aufgabeAb)} % Vorrat geben jeden Tag Brigaden auf. Gefangene kehren nicht zurück. Beim Ausbruch
            bleibt {prozent(spiel.kessel.ausbruchGeraet)} % des schweren Geräts sofort stehen, weiteres geht im Feuer verloren. Allein
            gelingt der Ausbruch nur durch einen dünnen Ring.
          </p>
          <div className="reihe">
            <Knopf art="haupt" tu={() => befiehl(true)}>
              Ausbrechen
            </Knopf>
          </div>
          <p className="leise">Ohne Befehl halten sie den Kessel, bis der Vorrat aufgebraucht ist oder Hilfe von außen kommt.</p>
        </>
      )}
    </section>
  );
}
/** Eigene Armeen an der Front, die nächste zuerst */
const armeenNah = ({ a, k }: Steuerung, ort: number) =>
  Object.entries(a.armeen)
    .filter(([n, y]) => y.auftrag === "front" && armeeWerte(a, Number(n)).brigaden.length)
    .map(([n, y]) => ({ n: Number(n), y, km: kmZwischen(k, y.anker, ort) }))
    .sort((p, q) => p.km - q.km);
function Entsatz({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const x = a.kessel[id];
  if (!x) return null;
  const drin = new Set(x.zellen);
  const front = armeenNah(s, mitte(x.zellen)).filter(({ n }) => armeeWerte(a, n).brigaden.some(([, t]) => !drin.has(t[T.ort] as number)));
  const dran = front.filter(({ y }) => y.entsetzt === id);
  const frei = front.filter(({ y }) => y.entsetzt !== id).slice(0, 4);
  if (!front.length) return null;
  const befiehl = (n: number, an: boolean) => welt.tu({ typ: "kessel.entsatz", kessel: id, armeen: [n], an });
  return (
    <section>
      <h3>Entsatz von außen</h3>
      <p className="leise">
        Eine Armee sammelt sich {spiel.kessel.entsatzStunden} Stunden vor der dünnsten Stelle des Rings und stößt dann hinein. Brechen die
        Eingeschlossenen aus, beginnen beide gemeinsam an derselben Stelle.
      </p>
      {dran.map(({ n, y }) => (
        <div key={n} className="regler">
          <span>
            {y.name} {y.los ? "greift an" : "stellt sich bereit"}
          </span>
          <Knopf tu={() => befiehl(n, false)}>Entsatz abbrechen</Knopf>
        </div>
      ))}
      {frei.map(({ n, y, km }) => (
        <div key={n} className="regler">
          <span>
            {y.name}, {zahl(Math.round(km))} km
          </span>
          <Knopf tu={() => befiehl(n, true)}>Entsatz befehlen</Knopf>
        </div>
      ))}
    </section>
  );
}
function Fremder({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const x = a.kessel[id];
  if (!x) return null;
  const front = armeenNah(s, mitte(x.zellen));
  const dran = front.filter(({ y }) => y.raeumt === id);
  const frei = front.filter(({ y }) => y.raeumt !== id).slice(0, 4);
  return (
    <section>
      <h3>Abriegeln oder räumen</h3>
      <p className="leise">
        Abriegeln kostet wenig: Ohne Nachschub geben die Eingeschlossenen nach und nach auf. Räumen geht schneller, bindet aber Truppen und
        kostet Leute.
      </p>
      {dran.map(({ n, y }) => (
        <div key={n} className="regler">
          <span>{y.name} räumt</span>
          <Knopf tu={() => welt.tu({ typ: "kessel.raeumen", kessel: id, armeen: [n], an: false })}>Nur abriegeln</Knopf>
        </div>
      ))}
      {frei.map(({ n, y, km }) => (
        <div key={n} className="regler">
          <span>
            {y.name}, {zahl(Math.round(km))} km
          </span>
          <Knopf tu={() => welt.tu({ typ: "kessel.raeumen", kessel: id, armeen: [n], an: true })}>Räumen lassen</Knopf>
        </div>
      ))}
    </section>
  );
}
