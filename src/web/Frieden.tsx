/** Tafel für einen Friedensvertrag: Bedingungen wählen, anbieten oder ein Angebot beantworten. Die Karte zeigt die Welt danach. */
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import { istHauptregion, LAND, regionZellen, type Vertrag } from "../shared/vertrag.ts";
import { menschen, zahl } from "./format.ts";
import { besitzVon, nameVon, rechtVon, staatNr, vertragsfolge } from "./lage.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Knopf, Kopf, Schalter, Wahl, Wert } from "./teile.tsx";
import { welt } from "./welt.ts";

const c = spiel.frieden;
export const leererVertrag = (): Vertrag => ({
  land: 1,
  regionen: [],
  zahlt: -1,
  anteil: 0,
  tage: 0,
  neutral: -1,
  handel: true,
  ruhe: Math.max(c.ruheMindestens, Math.min(730, c.ruheHoechstens)),
});
const dauer = (t: number) => (t % 365 === 0 ? (t === 365 ? "1 Jahr" : `${t / 365} Jahre`) : `${t} Tage`);

/** Die Bedingungen in Worten */
export function bedingungen(k: Karte, v: Vertrag): string[] {
  const l: string[] = [`${LAND[v.land as 0 | 1 | 2]}.`];
  for (const s of new Set(v.regionen.map((x) => x[1]))) {
    const n = v.regionen.filter((x) => x[1] === s).map((x) => k.regionen[x[0]]?.name ?? "?");
    l.push(`An ${nameVon(k, s)}: ${n.length > 6 ? `${n.slice(0, 5).join(", ")} und ${n.length - 5} weitere Regionen` : n.join(", ")}.`);
  }
  if (v.anteil && v.tage) l.push(`${nameVon(k, v.zahlt)} liefert ${dauer(v.tage)} lang ${v.anteil} % seiner Rüstung.`);
  if (v.neutral >= 0) l.push(`${nameVon(k, v.neutral)} bleibt so lange neutral und verlässt alle Bündnisse.`);
  if (v.handel) l.push("Sanktionen zwischen beiden Seiten fallen.");
  l.push(`Der Frieden gilt ${dauer(v.ruhe)}.`);
  return l;
}
/** Schaltet eine Region weiter: an uns, an die Gegenseite, keine eigene Regelung. Was nicht geht, wird übersprungen. */
export function schalteRegion(s: Pick<Steuerung, "k" | "a" | "seiten">, ich: number, mit: number, v: Vertrag, region: number): Vertrag {
  const { k, a } = s;
  const w = a.welt.kriege.find((x) => (x.a.includes(ich) && x.b.includes(mit)) || (x.b.includes(ich) && x.a.includes(mit)));
  const dabei = new Set(w ? [...w.a, ...w.b] : [ich, mit]);
  const zellen = regionZellen(k, region).filter((i) => dabei.has(besitzVon(k, a, i)) && dabei.has(rechtVon(k, a, i)));
  const jetzt = v.regionen.find((x) => x[0] === region)?.[1] ?? -1;
  const geht = [ich, mit].filter(
    (x) =>
      zellen.some((i) => besitzVon(k, a, i) !== x || rechtVon(k, a, i) !== x) &&
      !zellen.some((i) => rechtVon(k, a, i) !== x && istHauptregion(k, region, rechtVon(k, a, i))),
  );
  if (!geht.length) {
    welt.hinweis(zellen.length ? "Die Hauptstadt lässt sich nicht abtreten." : "Über diese Region könnt ihr beide nicht verfügen.", false);
    return v;
  }
  const rest = v.regionen.filter((x) => x[0] !== region);
  const neu = geht[geht.indexOf(jetzt) + 1];
  if (neu === undefined) return { ...v, regionen: rest };
  if (rest.length >= c.regionenHoechstens) {
    welt.hinweis(`Höchstens ${c.regionenHoechstens} Regionen lassen sich einzeln regeln.`, false);
    return v;
  }
  return { ...v, regionen: [...rest, [region, neu]] };
}

function Folgen({ s, ich, mit, v }: { s: Steuerung; ich: number; mit: number; v: Vertrag }) {
  const { k, a } = s;
  // Was sich gegenüber heute ändert: Land, das wir halten, und Land, das uns zusteht
  let mehr = 0;
  let weniger = 0;
  let besetzt = 0;
  let anerkannt = 0;
  for (const [i, x, y] of vertragsfolge(k, a, ich, mit, v)) {
    const [b, r, bev] = [besitzVon(k, a, i), rechtVon(k, a, i), k.bev[i] as number];
    if (x === ich && b !== ich) mehr += bev;
    if (x !== ich && b === ich) weniger += bev;
    if (x === ich && y === ich && b === ich && r !== ich) anerkannt += bev;
    if (r === ich && y !== ich) besetzt += bev;
  }
  const land = (x: number) => (x ? `${menschen(x)} Einwohner` : "nichts");
  return (
    <dl className="werte">
      <Wert n="Wir bekommen">{land(mehr)}</Wert>
      <Wert n="Wir räumen">{land(weniger)}</Wert>
      {anerkannt > 0 && <Wert n="Besetztes Land wird unseres">{land(anerkannt)}</Wert>}
      {besetzt > 0 && <Wert n="Wir verzichten auf">{land(besetzt)}</Wert>}
    </dl>
  );
}

export function Frieden({ s, mit, v, angebot }: { s: Steuerung; mit: number; v: Vertrag; angebot: number | undefined }) {
  const { k, a } = s;
  const ich = staatNr(k, a.ich.staat);
  const name = nameVon(k, mit);
  const zu = () => s.oeffne({ art: "aussen" });
  if (angebot !== undefined) {
    const g = a.angebote.find((x) => x.id === angebot);
    if (!g)
      return (
        <>
          <Kopf titel={`Frieden mit ${name}`} zu={() => s.oeffne(null)} zurueck={zu} />
          <p>Dieses Angebot gilt nicht mehr.</p>
        </>
      );
    return (
      <>
        <Kopf titel={`${name} bietet Frieden an`} zu={() => s.oeffne(null)} zurueck={zu} />
        <ul className="bedingungen">
          {bedingungen(k, v).map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <Folgen s={s} ich={ich} mit={mit} v={v} />
        <p className="leise">Die Karte zeigt die Grenzen nach diesem Vertrag.</p>
        <div className="reihe">
          <Knopf
            art="haupt"
            tu={async () => {
              if ((await welt.tu({ typ: "angebot.antworten", id: g.id, ja: true }, "Der Frieden ist geschlossen.")).ok) zu();
            }}
          >
            Annehmen
          </Knopf>
          <Knopf tu={() => s.oeffne({ art: "frieden", mit, v })}>Gegenangebot</Knopf>
          <Knopf
            tu={async () => {
              if ((await welt.tu({ typ: "angebot.antworten", id: g.id, ja: false }, "Abgelehnt.")).ok) zu();
            }}
          >
            Ablehnen
          </Knopf>
        </div>
      </>
    );
  }
  const setze = (x: Partial<Vertrag>) => s.oeffne({ art: "frieden", mit, v: { ...v, ...x } });
  const seiten = [
    [-1, "Niemand"],
    [mit, name],
    [ich, "Wir"],
  ] as const;
  const jahre = [180, 365, 730, 1095, 1825, 3650];
  const passt = (l: number[], hoechstens: number, dazu: number) =>
    [...new Set([...l.filter((x) => x <= hoechstens), dazu])].sort((x, y) => x - y).map((x) => [x, dauer(x)] as const);
  return (
    <>
      <Kopf titel={`Frieden mit ${name}`} zu={() => s.oeffne(null)} zurueck={zu} />
      <section>
        <h3>Besetztes Land</h3>
        <Wahl
          name="Besetztes Land"
          wert={v.land}
          werte={[
            [0, "Zurückgeben"],
            [1, "Behalten"],
            [2, "Offen lassen"],
          ]}
          setze={(land) => setze({ land })}
        />
        <p className="leise">
          {v.land === 0
            ? "Beide Seiten räumen, was ihnen nicht gehört."
            : v.land === 1
              ? "Wer ein Gebiet hält, bekommt es ganz. Der andere gibt seinen Anspruch auf."
              : "Die Front wird zur Grenze, aber niemand verzichtet. Das Land bleibt besetzt, mit Widerstand und halbem Ertrag."}
        </p>
        {v.regionen.length > 0 && (
          <ul className="liste">
            {v.regionen.map(([r, x]) => (
              <li key={r}>
                <div>
                  <strong>{k.regionen[r]?.name}</strong>
                  <span>geht an {x === ich ? "uns" : name}</span>
                </div>
                <Knopf tu={() => setze({ regionen: v.regionen.filter((y) => y[0] !== r) })}>Entfernen</Knopf>
              </li>
            ))}
          </ul>
        )}
        <Knopf tu={() => s.frage({ art: "regionen" })}>Regionen auf der Karte wählen</Knopf>
        <Folgen s={s} ich={ich} mit={mit} v={v} />
      </section>
      <section>
        <h3>Reparationen</h3>
        <Wahl
          name="Wer liefert"
          wert={v.anteil ? v.zahlt : -1}
          werte={seiten}
          setze={(zahlt) =>
            setze(
              zahlt < 0
                ? { zahlt: -1, anteil: 0, tage: 0 }
                : { zahlt, anteil: v.anteil || Math.min(10, c.anteilHoechstens), tage: v.tage || Math.min(365, c.tageHoechstens) },
            )
          }
        />
        {v.anteil > 0 && (
          <>
            <label className="schieber">
              <span>Anteil der Rüstung</span>
              <input
                type="range"
                min={1}
                max={c.anteilHoechstens}
                value={v.anteil}
                onChange={(e) => setze({ anteil: Number(e.target.value) })}
              />
              <output className="ziffern">{zahl(v.anteil)} %</output>
            </label>
            <Auswahlfeld name="Dauer" wert={v.tage} werte={passt(jahre, c.tageHoechstens, v.tage)} setze={(tage) => setze({ tage })} />
          </>
        )}
      </section>
      <section>
        <h3>Neutralität</h3>
        <Wahl name="Wer wird neutral" wert={v.neutral} werte={seiten} setze={(neutral) => setze({ neutral })} />
        <p className="leise">Wer neutral wird, verlässt für die Dauer des Friedens alle Bündnisse.</p>
      </section>
      <section>
        <Schalter an={v.handel} setze={(handel) => setze({ handel })} text="Sanktionen zwischen beiden Seiten aufheben" />
        <Auswahlfeld
          name="Der Frieden gilt"
          wert={v.ruhe}
          werte={passt(jahre, c.ruheHoechstens, v.ruhe)}
          setze={(ruhe) => setze({ ruhe })}
        />
      </section>
      <Knopf
        art="haupt"
        voll
        tu={async () => {
          if ((await welt.tu({ typ: "angebot.frieden", an: mit, vertrag: v }, `Vertrag an ${name} geschickt.`)).ok) zu();
        }}
      >
        Vertrag anbieten
      </Knopf>
      <p className="leise">
        Die Karte zeigt die Grenzen nach diesem Vertrag. {name} hat {Math.round(spiel.diplomatie.angebotStunden / 24)} Tage Zeit zu
        antworten.
      </p>
    </>
  );
}
