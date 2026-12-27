/** Angriffe planen und führen: Etappen, Art, Zeitplan, Feuer. Für eine Armee, mehrere oder eine ganze Armeegruppe. */
import { useMemo, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { GELAENDE, KEINE_SEE } from "../shared/karte.ts";
import { phaseVon } from "../shared/operationen.ts";
import { UMGANG } from "../shared/umgang.ts";
import type { ArmeeSicht } from "../sim/index.ts";
import { armeeWerte, besitzVon, FEIND, FREUND, ICH, kmZwischen, lohnendeZiele, nameVon, wo, zielbild, zieleVon } from "./lage.ts";
import { zahl } from "./format.ts";
import { etappenVon, laengeVon } from "./frontlage.ts";
import { fahrzeit, landeziele, landungsbild, seename, seeText } from "./seelage.ts";
import { Aussichtsbild, spanne, useAussicht, Vorgaben, Zangenplan } from "./Operation.tsx";
import { gruppeFuer } from "./planung.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Knopf, Kopf, Schalter, Wahl, Zaehler, Zeichen } from "./teile.tsx";
import { AUSGEWOGEN, BREIT, DURCHBRUCH, FESSELN, hatPlan, LANDUNG, landet } from "./plan.ts";
import { welt } from "./welt.ts";

const [SOFORT, NACH_STUNDEN, NACH_VORBEREITUNG, NACH_ARMEE] = [0, 1, 2, 3];
const ARTEN = [
  [AUSGEWOGEN, "Ausgewogen"],
  [DURCHBRUCH, "Durchbruch"],
  [BREIT, "Breit"],
  [FESSELN, "Fesseln"],
] as const;
const ARTTEXT = [
  "Greift auf dem ganzen Abschnitt an, mit Schwerpunkt Richtung Ziel.",
  "Ballt die Kräfte auf einem schmalen Streifen zum Ziel. Schnell und tief, aber mit offenen Flanken.",
  "Drückt überall gleichzeitig. Langsamer, dafür bleibt die Front geschlossen.",
  "Greift an, ohne vorzurücken. Bindet Gegner, damit eine andere Armee durchbrechen kann. Braucht kein Ziel.",
];
const HALTUNGSTEXT = [
  "Greift nur bei klarer Übermacht und mit ausgeruhter Truppe an.",
  "Greift an, wo die eigene Kraft reicht.",
  "Greift auch in Unterzahl an. Kostet mehr Leute.",
];

const DANACHTEXT = [
  "Die Armee gräbt sich auf der neuen Linie ein.",
  "Alle Armeen dieser Front teilen sie nach ihrer Stärke neu auf.",
  `Die Armee sucht sich selbst die nächste Stadt, solange die Aussicht mindestens ${Math.round(spiel.operation.weiterAb * 100)} % beträgt. Vorher bereitet sie sich jedes Mal vor.`,
];

type Paar = readonly [number, ArmeeSicht];
export const laeuft = (x: Pick<ArmeeSicht, "los" | "ab" | "pause">) => x.los || x.pause || x.ab >= 0;
const std = (n: number) =>
  n < 2 ? "einer Stunde" : n < 48 ? `${n} Stunden` : `${Math.floor(n / 24)} Tagen${n % 24 > 1 ? ` und ${n % 24} Stunden` : ""}`;

/** Was die Armee gerade tut, in einem Satz */
export function auftrag({ k, a, seiten }: Steuerung, x: ArmeeSicht): string {
  const gegen = x.gegner < 0 ? "" : ` gegen ${nameVon(k, x.gegner)}`;
  const jetzt = a.zeit.stunde;
  if (x.auftrag === "reserve" && !landet(x)) return `In Reserve bei ${wo(k, x.anker)}`;
  if (x.auftrag === "linie" && !x.abstand)
    return x.nachhut > jetzt ? `Geht auf die Rückfalllinie zurück${gegen}` : `Hält die Rückfalllinie${gegen}`;
  if (x.auftrag === "linie") return `Hält eine Linie ${x.abstand} Zellen hinter der Front${gegen}`;
  if (x.auftrag === "staffel") return `Folgt ${a.armeen[x.folgt]?.name ?? "niemandem"} als zweite Staffel`;
  if (x.auftrag === "eingreif") return `Eingreifreserve hinter der Front bei ${wo(k, x.anker)}`;
  if (x.raeumt && a.kessel[x.raeumt]) return x.los ? "Räumt einen Kessel" : "Bereitet sich vor, einen Kessel zu räumen";
  if (x.entsetzt && a.kessel[x.entsetzt]) return x.los ? "Stößt zu einem Kessel durch" : "Stellt sich zum Entsatz eines Kessels bereit";
  if (x.auftrag === "flanke") return `Deckt die Flanken von ${a.armeen[x.folgt]?.name ?? "niemandem"}`;
  // Aus dem früheren Gegner ist ein Verbündeter geworden
  if (!hatPlan(x) && seiten[x.gegner] === FREUND) return `Steht an der Grenze zu ${nameVon(k, x.gegner)} bei ${wo(k, x.anker)}`;
  if (!hatPlan(x))
    return `${["Hält die Front", "Hält starr", "Verteidigt beweglich", "Verteidigt hinhaltend"][x.abwehr]}${gegen} bei ${wo(k, x.anker)}`;
  const ziel =
    x.art === FESSELN && x.ziel < 0
      ? `fesselt den Gegner bei ${wo(k, x.anker)}`
      : landet(x)
        ? `Landung bei ${wo(k, x.ziel)} ab ${wo(k, x.anker)}`
        : wo(k, x.ziel);
  const gesamt = x.erreicht + zieleVon(x).length;
  const etappe = gesamt > 1 ? `, Etappe ${x.erreicht + 1} von ${gesamt}` : "";
  if (x.pause && x.ruhtBis > jetzt) return `Pause wegen hoher Verluste, weiter in ${std(x.ruhtBis - jetzt)}: ${ziel}${etappe}`;
  if (x.pause) return `Sammelt sich, dann weiter: ${ziel}${etappe}`;
  if (x.los) return `Greift an: ${ziel}${etappe}`;
  const nr = Number(Object.keys(a.armeen).find((n) => a.armeen[n] === x));
  const phase = phaseVon(a.operationen, nr);
  if (x.ab < 0 && Object.values(a.operationen).some((o) => o.bis < 0 && (o.phasen[phase - 1]?.ab ?? -1) >= 0 && phaseVon({ o }, nr)))
    return `Hält an, Plan: ${ziel}${etappe}`;
  if (x.ab < 0 && phase) return `Bereitet sich auf Phase ${phase} vor: ${ziel}${etappe}`;
  if (x.ab < 0) return `Bereitet den Angriff vor: ${ziel}${etappe}`;
  if (x.feuerBis >= 0) return `Vorbereitungsfeuer, Angriff in ${std(Math.max(1, x.feuerBis - jetzt))}: ${ziel}`;
  if (jetzt < x.ab) return `Greift in ${std(x.ab - jetzt)} an: ${ziel}`;
  if (x.start[0] === NACH_ARMEE && (a.armeen[x.start[2]]?.erreicht ?? 99) < x.start[1])
    return `Wartet, bis ${a.armeen[x.start[2]]?.name ?? "die andere Armee"} Etappe ${x.start[1]} erreicht. Dann: ${ziel}`;
  if (x.start[0] === NACH_VORBEREITUNG && x.plan * 100 < x.start[1]) return `Wartet auf ${x.start[1]} % Vorbereitung. Dann: ${ziel}`;
  return seiten.includes(FEIND) ? `Greift zur nächsten Stunde an: ${ziel}${etappe}` : `Bereit, wartet auf den Krieg. Dann: ${ziel}`;
}

const BEGINN = [
  [0, "sofort"],
  [6, "in 6 Stunden"],
  [12, "in 12 Stunden"],
  [24, "in 24 Stunden"],
  [48, "in 2 Tagen"],
  [120, "in 5 Tagen"],
] as const;
/** Losschlagen oder anhalten, für alle genannten Armeen auf einmal */
export function Start({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const [spaeter, setze] = useState(0);
  const l = paare(s, armeen);
  const bereit = l.filter(([, x]) => hatPlan(x) && !laeuft(x)).map(([n]) => n);
  const unterwegs = l.filter(([, x]) => laeuft(x)).map(([n]) => n);
  if (!bereit.length && !unterwegs.length) return null;
  return (
    <div className="start">
      {bereit.length > 0 && (
        <>
          <Auswahlfeld name="Beginn" wert={spaeter} werte={BEGINN} setze={setze} />
          <Knopf art="haupt" voll tu={() => welt.tu({ typ: "angriff.start", armeen: bereit, in: spaeter }, "Der Plan läuft.")}>
            Plan ausführen{armeen.length > 1 && ` (${bereit.length === 1 ? "1 Armee" : `${bereit.length} Armeen`})`}
          </Knopf>
        </>
      )}
      {unterwegs.length > 0 && (
        <Knopf voll tu={() => welt.tu({ typ: "angriff.stopp", armeen: unterwegs }, "Angriff angehalten.")}>
          {unterwegs.length > 1 ? `Alle ${unterwegs.length} Angriffe anhalten` : "Angriff anhalten"}
        </Knopf>
      )}
    </div>
  );
}
const paare = (s: Steuerung, armeen: number[]): Paar[] =>
  armeen.flatMap((n) => {
    const x = s.a.armeen[n];
    return x ? [[n, x] as const] : [];
  });

export function Plan({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const alle = paare(s, armeen);
  const [wahl, setzeWahl] = useState(0);
  const einzeln = alle.length === 1;
  const l = wahl && alle.some(([n]) => n === wahl) ? alle.filter(([n]) => n === wahl) : alle;
  const zurueck = () => {
    const g = alle[0]?.[1].gruppe;
    if (einzeln) s.oeffne({ art: "armee", id: armeen[0] as number });
    else if (g && alle.every(([, x]) => x.gruppe === g)) s.oeffne({ art: "gruppe", id: g });
    else s.oeffne({ art: "heer" });
  };
  const plant = (x: ArmeeSicht) => x.auftrag === "front" || landet(x);
  const hinten = l.filter(([, x]) => !plant(x)).map(([n]) => n);
  return (
    <>
      <Kopf titel="Angriffsplan" zu={() => s.oeffne(null)} zurueck={zurueck} />
      {!alle.length && <p>Diese Armeen gibt es nicht mehr.</p>}
      {einzeln && <p className="lagesatz">{alle[0]?.[1].name}</p>}
      {alle.length > 1 && (
        <>
          <p className="leise">Lege fest, was für alle gilt, oder wähle eine Armee und gib ihr eine eigene Aufgabe.</p>
          <div className="beteiligt" role="radiogroup" aria-label="Plan gilt für">
            {[[0, null] as const, ...alle].map(([n, x]) => (
              // biome-ignore lint/a11y/useSemanticElements: Knöpfe mit Radiorolle, damit sie sich wie eine Leiste gestalten lassen
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === (l === alle ? 0 : wahl)}
                onClick={() => {
                  setzeWahl(n);
                  const m = n ? armeeWerte(s.a, n).mitte : -1;
                  if (m >= 0) s.zeige(m);
                }}
              >
                <strong>{x?.name ?? `Alle ${alle.length} Armeen`}</strong>
                {x && (
                  <span>
                    {ARTEN[x.art]?.[1]}. {auftrag(s, x)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
      {hinten.length > 0 && (
        <section>
          <p className="hinweiszeile">
            {hinten.length === l.length
              ? "Angreifen kann, wer an der Front steht oder vom Meer aus landet."
              : `${hinten.length} davon stehen nicht an der Front.`}
          </p>
          <div className="reihe">
            <Knopf tu={() => s.frage({ art: "front", armeen: hinten, wahl: null, dazu: true })}>Front wählen</Knopf>
          </div>
        </section>
      )}
      {hinten.length < alle.length && <Zangenplan s={s} armeen={l.map(([n]) => n)} />}
      {l.length > hinten.length && <Entwurf key={wahl} s={s} l={l.filter(([, x]) => plant(x))} alle={alle} />}
      {l.length > 0 && !l.some(([, x]) => landet(x)) && <Landeziele key={`l${wahl}`} s={s} ids={l.map(([n]) => n)} />}
      <Start s={s} armeen={alle.map(([n]) => n)} />
    </>
  );
}

/** Vom Meer aus angreifen: Küste wählen. Erscheint nur, wenn es Landungsschiffe gibt. */
function Landeziele({ s, ids }: { s: Steuerung; ids: number[] }) {
  const { k, a, seiten } = s;
  const lander = Object.values(a.flotten).reduce((n, f) => n + f.schiffe[4] + f.dock[4], 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: nur neu suchen, wenn sich Besitz, Kriege oder Engstellen ändern
  const ziele = useMemo(() => (lander ? landeziele(s) : []), [k, a.besitz, seiten, a.see?.engen.join(), !!lander, a.welt.ultimaten]);
  if (!lander || !a.see) return null;
  return (
    <section>
      <h3>Landung vom Meer</h3>
      <p className="leise">
        Die Armee sammelt sich im Hafen, fährt über See und stürmt die Küste.{" "}
        {a.see.platz ? "" : "Alle Landungsschiffe sind gerade belegt oder in der Werft. "}
        {a.see.platz > 0 && `Je Welle setzen bis zu ${a.see.platz === 1 ? "eine Brigade" : `${a.see.platz} Brigaden`} über.`}
      </p>
      <Knopf tu={() => s.frage({ art: "ziel", armeen: ids, vorschau: null, see: true })}>Landung planen</Knopf>
      {ziele.length > 0 && (
        <ul className="treffer">
          {ziele.map((x) => (
            <li key={x.zelle}>
              <button
                type="button"
                onClick={() => {
                  s.zeige(x.zelle);
                  s.frage({ art: "ziel", armeen: ids, vorschau: x.zelle, see: true });
                }}
              >
                <strong>{wo(k, x.zelle)}</strong>
                <span>{x.km ? `${fahrzeit(x.km)} über See` : "gleiche Seezone"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Der gemeinsame Wert aller Armeen oder -1, wenn sie sich unterscheiden */
const gleich = (l: readonly Paar[], f: (x: ArmeeSicht) => number) => {
  const w = l[0] ? f(l[0][1]) : -1;
  return l.every(([, x]) => f(x) === w) ? w : -1;
};
/** Zielliste ändern. Armeen mit derselben Liste bekommen einen gemeinsamen Befehl. */
export async function setzeZiele(l: readonly Paar[], neu: (alt: number[]) => number[]) {
  const m = new Map<string, { ids: number[]; ziele: number[] }>();
  for (const [n, x] of l) {
    const ziele = neu(zieleVon(x));
    const e = m.get(ziele.join());
    if (e) e.ids.push(n);
    else m.set(ziele.join(), { ids: [n], ziele });
  }
  let ok = true;
  for (const { ids, ziele } of m.values()) ok = (await welt.tu({ typ: "plan.setzen", armeen: ids, ziele })).ok && ok;
  return ok;
}

/** Aussicht bis zu dieser Etappe, alle davor eingeschlossen */
type Frage = { s: Steuerung; armeen: number[]; ziele: number[]; linie?: number[] | null | undefined };
function Etappenaussicht(p: Frage) {
  const x = useAussicht(p.s, p.armeen, p.ziele, p.linie);
  return x && <span className="ziffern">Aussicht {spanne(x)}</span>;
}
function Gesamtaussicht(p: Frage) {
  return <Aussichtsbild x={useAussicht(p.s, p.armeen, p.ziele, p.linie)} />;
}
function Entwurf({ s, l, alle }: { s: Steuerung; l: readonly Paar[]; alle: readonly Paar[] }) {
  const { k, a, seiten } = s;
  const ids = l.map(([n]) => n);
  const erste = l[0]?.[1] as ArmeeSicht;
  const setze = (x: Omit<Extract<Parameters<typeof welt.tu>[0], { typ: "plan.setzen" }>, "typ" | "armeen">) =>
    welt.tu({ typ: "plan.setzen", armeen: ids, ...x });
  const listen = l.map(([, x]) => zieleVon(x));
  const einig = listen.every((x) => x.join() === listen[0]?.join());
  const ziele = einig ? (listen[0] ?? []) : [];
  const art = gleich(l, (x) => x.art);
  const haltung = gleich(l, (x) => x.haltung);
  const abschnitt = gleich(l, (x) => x.abschnitt);
  const danach = gleich(l, (x) => x.danach);
  const gezogen = l.some(([, x]) => x.front > 0);
  // Jede Armee hat ihren eigenen Streifen einer gezeichneten Linie
  const streifen = new Map(ids.flatMap((n) => etappenVon(s, n).flatMap((e) => (e.linie ? [[e.ziel, e] as const] : []))));
  const start = gleich(l, (x) => x.start[0]);
  const [, wert, wer] = erste.start;
  const ab = ziele.at(-1) ?? erste.anker;
  const key = ziele.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: nur neu suchen, wenn sich Ziele, Besitz oder Kriege ändern
  const vorschlaege = useMemo(() => lohnendeZiele(k, a, seiten, ab, erste.gegner, ziele), [k, a.besitz, seiten, ab, erste.gegner, key]);
  const voll = Math.max(...listen.map((x) => x.length)) >= spiel.grenzen.etappenJeArmee;
  const andere = alle.filter(([n]) => !ids.includes(n)).map(([n, x]) => [n, x.name] as const);
  const sonst = Object.entries(a.armeen)
    .map(([n, x]) => [Number(n), x.name] as const)
    .filter(([n]) => !ids.includes(n) && !andere.some((x) => x[0] === n));
  const partner = [...andere, ...sonst];
  // -2: Die Armeen haben verschiedene Stellen gewählt
  const ort = l.every(([, x]) => x.feuerort === erste.feuerort) ? erste.feuerort : -2;
  const vonSee = l.every(([, x]) => landet(x));
  // Fürs Fesseln und für Landungen ist die Rechnung nicht geeicht, für Linien nur je Armee und bis zur nächsten
  const rechnet = !vonSee && (!streifen.size || ids.length === 1) && l.every(([, x]) => x.art <= BREIT);
  return (
    <>
      <section>
        <h3>{vonSee ? "Landung und Etappen" : ziele.length > 1 ? "Etappen" : "Ziel"}</h3>
        {!einig && (
          <p className="leise">
            {streifen.size ? "Jede Armee hat ihren eigenen Streifen der Angriffslinie." : "Diese Armeen haben verschiedene Ziele."} Ein
            neues Ziel hängt sich bei allen hinten an.
          </p>
        )}
        {einig && !ziele.length && (
          <p className="leise">
            {art === FESSELN ? "Zum Fesseln braucht es kein Ziel." : "Noch kein Ziel. Mehrere Ziele werden nacheinander angegriffen."}
          </p>
        )}
        {ziele.length > 0 && (
          <ol className="etappen">
            {ziele.map((z, i) => (
              <li key={z}>
                <button type="button" className="textknopf" onClick={() => s.zeige(z)}>
                  <strong>{streifen.has(z) ? `Linie bei ${wo(k, z)}` : wo(k, z)}</strong>
                  <span>
                    {erste.umgang[z] ? `${UMGANG[erste.umgang[z]]?.name.toLowerCase()}, ` : ""}
                    {streifen.has(z) &&
                      `${zahl(Math.round(laengeVon(k, streifen.get(z)?.linie ?? []) / 10) * 10)} km breit, ${Math.round((streifen.get(z)?.genommen ?? 0) * 100)} % genommen, `}
                    {vonSee && !i ? `Landung ab ${wo(k, erste.anker)}, ` : ""}
                    {zahl(kmZwischen(k, ziele[i - 1] ?? erste.anker, z))} km Luftlinie
                  </span>
                  {rechnet && (!i || !streifen.size) && (
                    <Etappenaussicht s={s} armeen={ids} ziele={ziele.slice(0, i + 1)} linie={streifen.get(z)?.linie} />
                  )}
                </button>
                {i > (vonSee ? 1 : 0) && (
                  <button
                    type="button"
                    className="rund"
                    aria-label={`${wo(k, z)} früher angreifen`}
                    onClick={() => setzeZiele(l, () => tausche(ziele, i))}
                  >
                    <Zeichen n="hoch" />
                  </button>
                )}
                <button
                  type="button"
                  className="rund"
                  aria-label={`${wo(k, z)} streichen`}
                  onClick={() => setzeZiele(l, () => ziele.filter((x) => x !== z))}
                >
                  <Zeichen n="zu" />
                </button>
              </li>
            ))}
          </ol>
        )}
        {rechnet && ziele.length > 0 && (
          <Gesamtaussicht
            s={s}
            armeen={ids}
            ziele={streifen.size ? ziele.slice(0, 1) : ziele}
            linie={streifen.get(ziele[0] as number)?.linie}
          />
        )}
        {!vonSee && <Knopf tu={() => s.oeffne({ art: "planung", gruppe: gruppeFuer(a, ids) })}>Auf der Karte planen</Knopf>}
        {!voll && (
          <>
            <Knopf art={ziele.length || !einig ? "neben" : "haupt"} tu={() => s.frage({ art: "ziel", armeen: ids, vorschau: null })}>
              {ziele.length ? "Weitere Etappe auf der Karte" : "Ziel auf der Karte wählen"}
            </Knopf>
            {vorschlaege.length > 0 && (
              <ul className="treffer">
                {vorschlaege.map((z) => (
                  <li key={z}>
                    <button
                      type="button"
                      onClick={() => {
                        s.zeige(z);
                        s.frage({ art: "ziel", armeen: ids, vorschau: z });
                      }}
                    >
                      <strong>{wo(k, z)}</strong>
                      <span>{zahl(kmZwischen(k, ab, z))} km entfernt</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      {!vonSee && (
        <section>
          <h3>Abschnitt</h3>
          <Wahl
            name="Breite des Abschnitts"
            wert={gezogen ? -1 : abschnitt}
            werte={[
              [0, "Schmal"],
              [1, "Mittel"],
              [2, "Breite Front"],
            ]}
            setze={(x) => setze({ abschnitt: x })}
          />
          <Knopf tu={() => s.frage({ art: "front", armeen: ids, wahl: null, dazu: true })}>
            {gezogen ? "Andere Front wählen" : "Front auf der Karte wählen"}
          </Knopf>
          {gezogen && (
            <p className="leise">Auf der Karte gewählt. Die Front wandert mit dem Gelände, eine Breite oben überlässt sie dem General.</p>
          )}
        </section>
      )}
      <section>
        <h3>Art des Angriffs</h3>
        {vonSee ? (
          <>
            <p className="leise">
              Landung vom Meer. Die erste Etappe ist der Strand oder Hafen, von dort geht es an Land weiter. Flotten mit dem Auftrag
              „Landung decken“ und die Seeherrschaft davor entscheiden, wie viel die Truppe durchbringt.
            </p>
            <Schalter
              an={l.every(([, x]) => x.erstSee)}
              setze={(erstSee) => setze({ erstSee })}
              text="Erst einschiffen, wenn wir die See davor beherrschen"
            />
            <Knopf tu={() => setzeZiele(l, () => [])}>Landung streichen</Knopf>
          </>
        ) : (
          <>
            <Wahl name="Art des Angriffs" wert={art} werte={ARTEN} setze={(x) => setze({ art: x })} />
            {art >= 0 && <p className="leise">{ARTTEXT[art]}</p>}
          </>
        )}
        <Wahl
          name="Haltung im Angriff"
          wert={haltung}
          werte={[
            [0, "Vorsichtig"],
            [1, "Normal"],
            [2, "Entschlossen"],
          ]}
          setze={(x) => setze({ haltung: x })}
        />
        {haltung >= 0 && <p className="leise">{HALTUNGSTEXT[haltung]}</p>}
      </section>
      <section>
        <h3>Zeitplan</h3>
        <Auswahlfeld
          name="Greift an"
          wert={start}
          werte={[
            ...(start < 0 ? ([[-1, "verschieden"]] as const) : []),
            [SOFORT, l.every(([n]) => phaseVon(s.a.operationen, n)) ? "mit ihrer Phase" : "mit dem Startbefehl"],
            [NACH_STUNDEN, "einige Stunden später"],
            [NACH_VORBEREITUNG, "wenn sie vorbereitet ist"],
            ...(partner.length ? ([[NACH_ARMEE, "nach einer anderen Armee"]] as const) : []),
          ]}
          setze={(x) =>
            x >= 0 &&
            setze({ start: [x, x === NACH_STUNDEN ? 24 : x === NACH_VORBEREITUNG ? 80 : 1, x === NACH_ARMEE ? (partner[0]?.[0] ?? 0) : 0] })
          }
        />
        {start === NACH_STUNDEN && (
          <Zaehler name="Verzögerung" wert={wert} min={6} max={240} schritt={6} einheit="Std." setze={(x) => setze({ start: [1, x, 0] })} />
        )}
        {start === NACH_VORBEREITUNG && (
          <Zaehler
            name="Ab Vorbereitung"
            wert={wert}
            min={10}
            max={100}
            schritt={10}
            einheit="%"
            setze={(x) => setze({ start: [2, x, 0] })}
          />
        )}
        {start === NACH_ARMEE && (
          <>
            <Auswahlfeld name="Wartet auf" wert={wer} werte={partner} setze={(x) => setze({ start: [3, wert, x] })} />
            <Zaehler
              name="Bis sie Etappe erreicht"
              wert={wert}
              min={1}
              max={spiel.grenzen.etappenJeArmee}
              setze={(x) => setze({ start: [3, x, wer] })}
            />
          </>
        )}
        <Zaehler
          name="Vorbereitungsfeuer"
          wert={gleich(l, (x) => x.feuer)}
          unklar="verschieden"
          min={0}
          max={96}
          schritt={6}
          einheit="Std."
          setze={(x) => setze({ feuer: x })}
        />
        <p className="leise">
          Artillerie zerschlägt vorher Stellungen und ermüdet die Verteidiger. Das kostet Granaten und verrät den Angriff.
        </p>
        {l.some(([, x]) => x.feuer > 0) && !vonSee && (
          <>
            <p className="regler">
              <span>Feuer auf</span>
              <strong>{ort === -1 ? "die ganze Front" : ort < -1 ? "verschiedene Stellen" : wo(k, ort)}</strong>
            </p>
            <div className="reihe">
              <Knopf tu={() => s.frage({ art: "feuer", armeen: ids, plan: true })}>
                {ort >= 0 ? "Andere Stelle wählen" : "Auf eine Stelle zusammenziehen"}
              </Knopf>
              {ort !== -1 && <Knopf tu={() => setze({ feuerort: -1 })}>Auf die ganze Front</Knopf>}
            </div>
          </>
        )}
      </section>
      <section>
        <h3>Während des Angriffs</h3>
        <Schalter an={l.every(([, x]) => x.sammeln)} setze={(x) => setze({ sammeln: x })} text="Nach jeder Etappe sammeln und erholen" />
        <Zaehler
          name="Pause unter Kampffähigkeit"
          wert={gleich(l, (x) => x.abbruch)}
          unklar="verschieden"
          min={0}
          max={90}
          schritt={10}
          einheit="%"
          setze={(x) => setze({ abbruch: x })}
        />
        <p className="leise">
          Sinkt die Armee darunter, hält sie an und greift ab {Math.round(spiel.angriff.weiterAbOrga * 100)} % von selbst weiter an. 0 heißt
          nie.
        </p>
        <Schalter an={l.every(([, x]) => x.luft)} setze={(x) => setze({ luft: x })} text="Luftunterstützung anfordern" />
        <p className="leise">
          Geschwader mit dem Auftrag „Unterstützung“ greifen zuerst die Truppen vor dieser Front an, solange die Operation läuft.
        </p>
        <Schalter an={l.every(([, x]) => x.schlag)} setze={(x) => setze({ schlag: x })} text="Zum Beginn Depots beschießen" />
        <p className="leise">
          Drohnen und Raketen treffen die nächsten Depots hinter der Front. Das kostet bis zu {Math.round(spiel.fern.planAnteil * 100)} %
          des Vorrats.
        </p>
        {!vonSee && (
          <>
            <Auswahlfeld
              name="Nach dem letzten Ziel"
              wert={danach}
              werte={[
                ...(danach < 0 ? ([[-1, "verschieden"]] as const) : []),
                [0, "halten"],
                [1, "Front neu aufteilen"],
                [2, "weiter vorrücken"],
              ]}
              setze={(x) => x >= 0 && setze({ danach: x })}
            />
            {danach >= 0 && <p className="leise">{DANACHTEXT[danach]}</p>}
          </>
        )}
        {l.length === 1 && <Vorgaben s={s} armee={ids[0] as number} knapp />}
        {l.length === 1 && hatPlan(erste) && <Balken n={erste.los ? "Schwung" : "Vorbereitung"} wert={erste.plan} gut={0.5} />}
      </section>
    </>
  );
}
const tausche = (l: readonly number[], i: number) => {
  const m = [...l];
  [m[i - 1], m[i]] = [m[i] as number, m[i - 1] as number];
  return m;
};

/** Karte über dem Globus, bevor ein Ziel übernommen wird */
export function Zielkarte({
  s,
  armeen,
  zelle,
  see,
  fertig,
}: {
  s: Steuerung;
  armeen: number[];
  zelle: number;
  /** Erstes Ziel einer Landung */
  see: boolean;
  fertig: (voll: boolean) => void;
}) {
  const { k, a, seiten } = s;
  const l = paare(s, armeen);
  const erste = l[0]?.[1];
  const ziele = erste ? zieleVon(erste) : [];
  const von = ziele.at(-1) ?? erste?.anker ?? -1;
  const wem = besitzVon(k, a, zelle);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Das Bild ändert sich nur mit Ziel, Besitz und Sichtungen
  const b = useMemo(() => (von < 0 ? null : zielbild(k, a, seiten, von, zelle)), [k, a.besitz, a.fremde, seiten, von, zelle]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: siehe oben
  const kueste = useMemo(
    () => landungsbild(s, zelle, erste?.anker ?? zelle),
    [k, a.besitz, a.fremde, seiten, zelle, erste?.anker, a.see?.engen.join()],
  );
  const x = useAussicht(
    s,
    l.map(([n]) => n),
    see || !erste ? [] : [...ziele, zelle],
  );
  if (!erste) return null;
  const vonSee = see && !l.every(([, x]) => landet(x));
  if (vonSee) return <Strandkarte s={s} armeen={l.map(([n]) => n)} zelle={zelle} b={kueste} fertig={fertig} />;
  const n = ziele.length + 1;
  const eigen = seiten[wem] === ICH || seiten[wem] === FREUND;
  const frei = seiten[wem] !== FEIND && l.every(([, x]) => x.gegner !== wem);
  const schon = l.every(([, x]) => zieleVon(x).includes(zelle));
  return (
    <div className="zielkarte">
      <p>
        <strong>{wo(k, zelle)}</strong>
        <span>
          {nameVon(k, wem)}, {GELAENDE[k.gelaende[zelle] as number]?.name}
        </span>
      </p>
      {eigen || frei || schon ? (
        <p className="fehler">
          {eigen
            ? "Das ist schon in eigener oder verbündeter Hand."
            : schon
              ? "Das steht schon im Plan."
              : `Mit ${nameVon(k, wem)} herrscht kein Krieg.`}
        </p>
      ) : b ? (
        <>
          <p>
            {zahl(b.km)} km Weg {n > 1 ? "ab der letzten Etappe" : "ab dem Abschnitt der Armee"}, ohne Gegenwehr rund{" "}
            {b.stunden < 1.5 ? "1 Stunde" : b.stunden < 36 ? `${Math.round(b.stunden)} Stunden` : `${Math.round(b.stunden / 24)} Tage`}.
            {b.fluesse > 0 && ` ${b.fluesse === 1 ? "Ein Flussübergang" : `${b.fluesse} Flussübergänge`}.`}
            {b.schwer > 0.3 && " Viel schweres Gelände."}
          </p>
          <p>
            {b.brigaden
              ? `Gesichtet: etwa ${zahl(b.brigaden)} ${b.brigaden === 1 ? "Brigade" : "Brigaden"} am Weg, ${zahl(b.soldaten)} Soldaten.`
              : "Am Weg ist kein Gegner gesichtet. Das heißt nicht, dass keiner da ist."}
          </p>
        </>
      ) : (
        <p className="fehler">Dorthin führt kein Landweg.</p>
      )}
      {!(eigen || schon) && l.every(([, y]) => y.art <= BREIT) && <Aussichtsbild x={x} />}
      <Knopf
        art="haupt"
        voll
        aus={eigen || frei || schon || !b}
        tu={async () => {
          if (await setzeZiele(l, (alt) => (alt.includes(zelle) ? alt : [...alt, zelle]))) fertig(n >= spiel.grenzen.etappenJeArmee);
        }}
      >
        {n > 1 ? `Als ${n}. Etappe übernehmen` : "Als Ziel übernehmen"}
      </Knopf>
      {!(eigen || frei || !b) && seiten.includes(FEIND) && !l.some(([, x]) => landet(x) || laeuft(x)) && (
        <Knopf
          voll
          tu={async () => {
            if (!schon && !(await setzeZiele(l, (alt) => (alt.includes(zelle) ? alt : [...alt, zelle])))) return;
            if ((await welt.tu({ typ: "angriff.start", armeen: l.map(([x]) => x), in: 0 }, "Der Plan läuft.")).ok) fertig(true);
          }}
        >
          {schon ? "Sofort angreifen" : "Übernehmen und sofort angreifen"}
        </Knopf>
      )}
    </div>
  );
}
/** Küste über dem Globus, bevor die Landung in den Plan kommt */
function Strandkarte(p: {
  s: Steuerung;
  armeen: number[];
  zelle: number;
  b: ReturnType<typeof landungsbild>;
  fertig: (voll: boolean) => void;
}) {
  const { s, zelle, b } = p;
  const { k, a, seiten } = s;
  const wem = besitzVon(k, a, zelle);
  const eigen = seiten[wem] === ICH || seiten[wem] === FREUND;
  const krieg = seiten[wem] === FEIND || a.welt.ultimaten.some((u) => u.von === seiten.indexOf(ICH) && u.an === wem);
  const land = k.seezone[zelle] === KEINE_SEE;
  const vorteil = b ? a.meer[b.zone]?.[0] : undefined;
  const fehler = eigen
    ? "Diese Küste ist schon in eigener oder verbündeter Hand."
    : !krieg
      ? `Mit ${nameVon(k, wem)} herrscht kein Krieg.`
      : land
        ? "Landen könnt ihr nur an der Küste. Tippe auf einen Ort am Meer."
        : b
          ? ""
          : "Von euren Häfen führt kein freier Seeweg dorthin.";
  return (
    <div className="zielkarte">
      <p>
        <strong>{wo(k, zelle)}</strong>
        <span>
          {nameVon(k, wem)}, {b?.amHafen ? "Hafen" : land ? "Binnenland" : "Strand"}
        </span>
      </p>
      {fehler || !b ? (
        <p className="fehler">{fehler}</p>
      ) : (
        <>
          <p>
            Rund {fahrzeit(b.km)} Fahrt ab {wo(k, b.hafen)}. {seename(k, b.zone)}: {vorteil === undefined ? "ruhig" : seeText(vorteil)}.
          </p>
          <p>
            {b.brigaden
              ? `Gesichtet: etwa ${zahl(b.brigaden)} ${b.brigaden === 1 ? "Brigade" : "Brigaden"} in der Nähe, ${zahl(b.soldaten)} Soldaten.`
              : "In der Nähe ist kein Gegner gesichtet. Das heißt nicht, dass keiner da ist."}{" "}
            {b.amHafen
              ? "Über den Hafen kommt danach viel Nachschub."
              : `Über den Strand kommen am Tag höchstens ${zahl(spiel.see.strandTonnen)} t Nachschub. Nehmt bald einen Hafen.`}
          </p>
        </>
      )}
      <Knopf
        art="haupt"
        voll
        aus={!!fehler}
        tu={async () => {
          const text = "Landung geplant. Weitere Ziele an Land sind möglich.";
          if ((await welt.tu({ typ: "plan.setzen", armeen: p.armeen, art: LANDUNG, ziele: [zelle] }, text)).ok) p.fertig(true);
        }}
      >
        Hier landen
      </Knopf>
    </div>
  );
}
