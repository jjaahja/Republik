/** Planspiel: eine Operation vorher durchspielen, das Ergebnis lesen und mit einer früheren Fassung des Plans vergleichen. */
import { Fragment, useEffect, useMemo } from "react";
import { spiel } from "../../spiel.config.ts";
import { P_BEFEHL } from "../shared/operationen.ts";
import type { Operationssicht } from "../sim/index.ts";
import { hatPlan } from "./plan.ts";
import { zahl } from "./format.ts";
import { VORHERSAGE } from "./globus/netz.ts";
import { wo } from "./lage.ts";
import {
  brichAb,
  type Fassung,
  fasse,
  planbild,
  spieleDurch,
  unterschiede,
  usePlanspiel,
  zeigeAufKarte,
  type Zusammenfassung,
} from "./planspiel.ts";
import type { Steuerung } from "./steuerung.ts";
import { Knopf, Wahl } from "./teile.tsx";

const p = spiel.planspiel;
const MARKEN = [3, 7, 14].filter((t) => t <= p.tage);
/** Auf zwei Stellen gerundet, genauer ist es nicht */
const rund = (x: number) => {
  const stufe = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, x))) - 1);
  return Math.round(x / stufe) * stufe;
};
const spanne = ([von, bis]: readonly [number, number], f = zahl) => (f(von) === f(bis) ? f(von) : `${f(von)} bis ${f(bis)}`);
const tage = ([von, bis]: readonly [number, number]) => {
  const [x, y] = [Math.max(1, Math.ceil(von)), Math.max(1, Math.ceil(bis))];
  return x === y ? `am ${x}. Tag` : `nach ${x} bis ${y} Tagen`;
};

const dauer = (x: readonly [number, number] | null | undefined) => {
  if (!x) return "nie am Ziel";
  const [von, bis] = [Math.max(1, Math.ceil(x[0])), Math.max(1, Math.ceil(x[1]))];
  return `${spanne([von, bis])} ${bis === 1 ? "Tag" : "Tage"}`;
};
/** Auf einen Ortsnamen je Zelle greift die Zusammenfassung sehr oft zu */
export function ortsnamen(k: Steuerung["k"]) {
  const m = new Map<number, string>();
  return (z: number) => {
    const da = m.get(z) ?? wo(k, z);
    m.set(z, da);
    return da;
  };
}

export function PlanspielTeil({ s, id, o }: { s: Steuerung; id: number; o: Operationssicht }) {
  const { k, a } = s;
  const { fassungen, karte } = usePlanspiel();
  const l = fassungen[id] ?? [];
  const neu = l[0];
  const alt = l[1];
  // Wer die Tafel schließt, will auch keine Schattierung mehr. Das Ergebnis bleibt.
  useEffect(
    () => () => {
      brichAb();
      zeigeAufKarte(null);
    },
    [],
  );
  const { armeen, partner, linien, fuehrung, gruppen } = a;
  const fuer = useMemo(
    () => JSON.stringify(planbild(k, o, { armeen, partner, linien, fuehrung, gruppen })),
    [k, o, armeen, partner, linien, fuehrung, gruppen],
  );
  const ort = useMemo(() => ortsnamen(k), [k]);
  const bild = useMemo(() => (neu?.laeufe.length ? fasse(neu.laeufe, p.tage, ort) : null), [neu, ort]);
  const vorher = useMemo(() => (alt?.laeufe.length ? fasse(alt.laeufe, p.tage, ort) : null), [alt, ort]);
  const kann = o.phasen[0]?.armeen.some((n) => {
    const x = a.armeen[n] ?? a.partner[n];
    return x && hatPlan(x);
  });
  const rechnet = !!neu && !neu.fertig;
  const geaendert = !!neu && neu.fuer !== fuer;
  const her = neu ? Math.floor((a.zeit.stunde - neu.stunde) / 24) : 0;
  const los = () => spieleDurch(k, a, id);
  return (
    <section className="planspiel">
      <h3>Planspiel</h3>
      {!neu && (
        <p className="leise">
          Spielt deinen Plan {p.laeufe}-mal über {p.tage} Tage durch, mit denselben Regeln wie das Spiel. Vom Gegner zählt nur, was eure
          Aufklärung meldet. Was sie nicht weiß, nimmt jeder Durchlauf anders an.
        </p>
      )}
      {!kann && !neu && <p className="leise">Dafür braucht Phase 1 mindestens ein Angriffsziel.</p>}
      {rechnet ? (
        <div className="rechnet">
          <p role="status">
            {neu.laeufe.length} von {p.laeufe} Durchläufen fertig
          </p>
          <progress max={p.laeufe} value={neu.laeufe.length} aria-label="Fortschritt des Planspiels" />
          <Knopf tu={() => brichAb()}>Abbrechen</Knopf>
        </div>
      ) : (
        <>
          {neu?.fehler && (
            <p className="hinweiszeile">Das Planspiel ließ sich nicht rechnen. Lade die Seite neu und versuche es noch einmal.</p>
          )}
          {bild && geaendert && (
            <p className="hinweiszeile">Du hast den Plan seitdem geändert. Das Ergebnis gilt für die vorige Fassung.</p>
          )}
          {bild && !geaendert && her > 0 && (
            <p className="leise">
              Das Ergebnis ist {her === 1 ? "einen Tag" : `${her} Tage`} alt. Seitdem kann sich die Lage geändert haben.
            </p>
          )}
          <Knopf art={bild && !geaendert ? "neben" : "haupt"} voll aus={!kann} tu={los}>
            {!bild ? "Operation durchspielen" : geaendert ? "Neue Fassung durchspielen" : "Noch einmal durchspielen"}
          </Knopf>
        </>
      )}
      {bild && neu && (
        <>
          <Regler id={id} karte={karte} zwei={!!vorher} />
          <Ergebnis s={s} o={o} neu={neu} bild={bild} alt={alt} vorher={vorher} />
        </>
      )}
    </section>
  );
}

/** Tag und Fassung, die auf der Karte liegen */
export function Regler(q: {
  id: number;
  karte: ReturnType<typeof usePlanspiel>["karte"];
  zwei: boolean;
  namen?: readonly [string, string];
}) {
  const { id, karte, zwei, namen = ["Neue Fassung", "Vorige Fassung"] } = q;
  const da = karte?.operation === id ? karte : { operation: id, tag: Math.min(7, p.tage), fassung: 0 };
  return (
    <div className="tagregler">
      <label>
        <span>
          Front nach <strong className="ziffern">{da.tag === 1 ? "1 Tag" : `${da.tag} Tagen`}</strong>
        </span>
        <input
          type="range"
          min={1}
          max={p.tage}
          value={da.tag}
          list={`marken-${id}`}
          aria-label="Front nach Tagen"
          aria-valuetext={da.tag === 1 ? "1 Tag" : `${da.tag} Tage`}
          onChange={(e) => zeigeAufKarte({ ...da, tag: Number(e.target.value) })}
        />
      </label>
      <datalist id={`marken-${id}`}>
        {MARKEN.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <p className="stufen">
        <Stufen name="gewonnen" ab={0} />
        <Stufen name="verloren" ab={4} />
      </p>
      {zwei && (
        <Wahl
          name="Fassung auf der Karte"
          wert={da.fassung}
          werte={[
            [0, namen[0]],
            [1, namen[1]],
          ]}
          setze={(fassung) => zeigeAufKarte({ ...da, fassung })}
        />
      )}
    </div>
  );
}

/** Farben der Schattierung: hell heißt selten, dunkel fast immer */
function Stufen({ name, ab }: { name: string; ab: number }) {
  return (
    <span>
      {name}: selten
      {VORHERSAGE.slice(ab, ab + 4).map((f) => (
        <i key={f} style={{ background: f }} />
      ))}
      fast immer
    </span>
  );
}

export function Ergebnis(q: {
  s: Steuerung;
  o: Pick<Operationssicht, "phasen">;
  /** Überschriften für neu, vorher und die Liste der Unterschiede */
  namen?: readonly [string, string, string];
  neu: Fassung;
  bild: Zusammenfassung;
  alt: Fassung | undefined;
  vorher: Zusammenfassung | null;
}) {
  const { s, o, neu, bild, alt, vorher, namen = ["Neu", "Vorher", "Was du geändert hast"] } = q;
  const gelaende = (b: Zusammenfassung) => spanne(b.gelaende);
  const verluste = (b: Zusammenfassung) => spanne([rund(b.verluste[0]), rund(b.verluste[1])]);
  const gelingt = (b: Zusammenfassung, i: number) => {
    const x = b.phasen[i];
    return !x ? "gab es nicht" : !x.beginnt ? "beginnt nie" : x.gelingt < 0 ? "fesselt nur" : `${x.gelingt} von ${b.laeufe}`;
  };
  const anders = alt && vorher ? unterschiede(alt.plan, neu.plan) : [];
  const hand = neu.plan.phasen.some((x, i) => x.beginn[0] === P_BEFEHL && (o.phasen[i]?.ab ?? -1) < 0);
  return (
    <>
      <table className="vergleich">
        <caption>Ergebnis des Planspiels nach {p.tage} Tagen</caption>
        <thead>
          <tr>
            <th scope="col">Nach {p.tage} Tagen</th>
            <th scope="col">{vorher ? namen[0] : "Ergebnis"}</th>
            {vorher && <th scope="col">{namen[1]}</th>}
          </tr>
        </thead>
        <tbody>
          {bild.phasen.map((x, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: Eine Phase ist ihre Nummer
            <Fragment key={i}>
              <tr>
                <th scope="row">Phase {i + 1} am Ziel</th>
                <td className="ziffern">{gelingt(bild, i)}</td>
                {vorher && <td className="ziffern">{gelingt(vorher, i)}</td>}
              </tr>
              {vorher && (x.tage || vorher.phasen[i]?.tage) && (
                <tr>
                  <th scope="row">Dauer, wenn es gelingt</th>
                  <td className="ziffern">{dauer(x.tage)}</td>
                  <td className="ziffern">{dauer(vorher.phasen[i]?.tage)}</td>
                </tr>
              )}
              {((x.tage && !vorher) || x.stecktVor) && (
                <tr className="dazu">
                  <td colSpan={vorher ? 3 : 2}>
                    {x.tage && !vorher && `Wenn es gelingt, ${tage(x.tage)}. `}
                    {x.stecktVor && (
                      <>
                        Am häufigsten fehlt{vorher ? ` in „${namen[0]}“` : ""}{" "}
                        <button type="button" className="ort" onClick={() => s.zeige((x.stecktVor as [number, number])[0], 0.1)}>
                          {wo(s.k, x.stecktVor[0])}
                        </button>
                        , in {x.stecktVor[1]} von {bild.laeufe} Durchläufen.
                      </>
                    )}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          <tr>
            <th scope="row">Gelände in Zellen</th>
            <td className="ziffern">{gelaende(bild)}</td>
            {vorher && <td className="ziffern">{gelaende(vorher)}</td>}
          </tr>
          <tr>
            <th scope="row">Eigene Gefallene, alle Fronten</th>
            <td>{verluste(bild)}</td>
            {vorher && <td>{verluste(vorher)}</td>}
          </tr>
        </tbody>
      </table>
      {anders.length > 0 && (
        <>
          <h4>{namen[2]}</h4>
          <ul className="aenderungen">
            {anders.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}
      {alt && vorher && neu.stunde - alt.stunde >= 24 && (
        <p className="leise">
          Zwischen beiden Fassungen liegen {Math.floor((neu.stunde - alt.stunde) / 24)} Spieltage. Ein Teil des Unterschieds kann daher
          kommen.
        </p>
      )}
      {hand && (
        <p className="leise">
          Phasen, die auf deinen Befehl warten, beginnen im Planspiel einen Tag nach der vorigen, sobald der Angriff läuft.
        </p>
      )}
      <p className="leise">
        Eine Vorhersage, keine Zusage. In unseren Tests ging etwa jeder fünfte Angriff schief, der in allen Durchläufen gelungen war.
      </p>
    </>
  );
}
