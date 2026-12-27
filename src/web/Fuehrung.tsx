/** Wie eine Armee geführt wird: General, Angriffsweise, Art der Verteidigung und Wenn-dann-Befehle. */
import { useState } from "react";
import { spiel } from "../../spiel.config.ts";
import { ANGRIFFSWEISEN, FEUERWALZE, PANZERKEIL, STOSSTRUPPS, WEISE_FREI } from "../shared/angriffsweise.ts";
import { EIGENSCHAFTEN, generalname } from "../shared/generaele.ts";
import {
  D_ANGREIFEN,
  D_HALTEN,
  D_RESERVE,
  D_SCHWERPUNKT,
  D_ZURUECK,
  type Regel,
  W_ARMEE,
  W_EINBRUCH,
  W_ETAPPE,
  W_KESSEL,
  W_MUEDE,
} from "../shared/regeln.ts";
import type { ArmeeSicht } from "../sim/index.ts";
import type { Steuerung } from "./steuerung.ts";
import { Auswahlfeld, Balken, Bestaetigen, Knopf, Wahl, Zaehler, Zeichen } from "./teile.tsx";
import { welt } from "./welt.ts";

const p = (x: number) => Math.round(x * 100);

// ---------- General ----------

export function General({ s, id }: { s: Steuerung; id: number }) {
  const { a } = s;
  const [mit, setze] = useState(0);
  const g = a.fuehrung[id]?.general;
  if (!g || !spiel.generaele.wirken) return null;
  const andere = Object.entries(a.armeen).flatMap(([n, x]) => {
    const y = a.fuehrung[n]?.general;
    return y && Number(n) !== id ? [[Number(n), `${generalname(y.nr)}, ${x.name}`] as const] : [];
  });
  const neuer = a.fuehrung[mit]?.general;
  const warten = g.ab - a.zeit.stunde;
  return (
    <section>
      <h3>General {generalname(g.nr)}</h3>
      {warten > 0 && (
        <p className="hinweiszeile">
          Arbeitet sich noch ein. Wirkt in {warten < 36 ? `${warten} Stunden` : `${Math.ceil(warten / 24)} Tagen`}.
        </p>
      )}
      <Eigenschaften eigen={g.eigen} />
      <Balken n="Erfahrung" wert={g.erf} gut={0.4} />
      <p className="leise">
        Wächst mit jedem Gefecht und bringt bis zu {p(spiel.generaele.erfahrung)} % mehr Wirkung, gerade{" "}
        {p(spiel.generaele.erfahrung * g.erf)} %.
      </p>
      {andere.length > 0 && <Auswahlfeld name="Tauschen mit" wert={neuer ? mit : 0} werte={[[0, "niemandem"], ...andere]} setze={setze} />}
      {neuer && (
        <>
          <Eigenschaften eigen={neuer.eigen} />
          <Bestaetigen
            key={mit}
            knopf="Generäle tauschen"
            frage={`Beide arbeiten sich ${Math.round(spiel.generaele.einarbeitungStunden / 24)} Tage ein und wirken so lange nicht.`}
            tu={async () => {
              if ((await welt.tu({ typ: "general.tauschen", armeen: [id, mit] })).ok) setze(0);
            }}
          />
        </>
      )}
    </section>
  );
}
const Eigenschaften = ({ eigen }: { eigen: readonly number[] }) => (
  <ul className="eigenschaften">
    {eigen.map((e) => (
      <li key={e}>
        <strong>{EIGENSCHAFTEN[e]?.name}</strong>
        <span>{EIGENSCHAFTEN[e]?.text(p(spiel.generaele.wirkung[e] as number))}</span>
      </li>
    ))}
  </ul>
);

// ---------- Angriffsweise ----------

const WEISENTEXT: Record<number, string> = {
  [WEISE_FREI]: spiel.angriffsweise.general.waehlt
    ? "Der General wählt vor jedem Gefecht nach Gelände, eigener Truppe und Zahl der Gegner. Stellungen, Frontdrohnen und Taktik des Gegners schätzt er nur. Mit guter Aufklärung weißt du es besser."
    : `Auf breiter Front${spiel.angriffsweise.general.stadt ? ", in Großstädten mit Stoßtrupps" : ""}. Welche Art besser zum Gegner passt, musst du selbst erkennen.`,
  1: "Alle greifen gleichmäßig an. Keine Stärken, keine Schwächen.",
  [STOSSTRUPPS]: "Stark gegen ausgebaute Stellungen, in Städten, Wald und Gebirge, mit weniger Verlusten. Dafür langsam.",
  [FEUERWALZE]:
    "Stark gegen dicht besetzte Stellungen. Verbraucht viele Granaten, kündigt sich an und trifft ins Leere, wenn der Gegner ausweicht.",
  [PANZERKEIL]:
    "Stark in offenem Gelände gegen dünne Linien und stößt schnell nach. Schwach in Städten, im Gebirge und gegen Frontdrohnen.",
};
export function Angriffsweise({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const { a } = s;
  const l = armeen.filter((n) => a.armeen[n]?.auftrag === "front");
  if (!l.length || !spiel.angriffsweise.wirken) return null;
  const weise = a.armeen[l[0] as number]?.weise ?? WEISE_FREI;
  const einig = l.every((n) => a.armeen[n]?.weise === weise);
  const ausnahmen = l.reduce((n, id) => n + Object.keys(a.armeen[id]?.weiseBei ?? {}).length, 0);
  return (
    <section>
      <h3>Angriffsweise</h3>
      <Auswahlfeld
        name="So greift sie an"
        wert={einig ? weise : -1}
        werte={[...(einig ? [] : [[-1, "Verschieden"] as const]), ...ANGRIFFSWEISEN.map((n, i) => [i, n] as const)]}
        setze={(x) => x >= 0 && welt.tu({ typ: "armee.weise", armeen: l, weise: x })}
      />
      <p className="leise">
        {einig ? WEISENTEXT[weise] : "Diese Armeen greifen verschieden an."} In jedem Gefecht kannst du davon abweichen.
        {ausnahmen > 0 &&
          ` Gerade ${ausnahmen === 1 ? "gilt eine Ausnahme" : `gelten ${ausnahmen} Ausnahmen`}, eine neue Wahl hier hebt sie auf.`}
      </p>
    </section>
  );
}

// ---------- Verteidigung ----------

const v = spiel.verteidigung;
const ARTEN = [
  [0, "Nach Lage"],
  [1, "Starr"],
  [2, "Beweglich"],
  [3, "Hinhaltend"],
] as const;
const ARTTEXT = [
  "Der General hält die Linie und weicht, wo die Truppe am Ende ist.",
  `Alle stehen vorn und halten bis zuletzt. Die Linie ist ${p(v.starrBonus)} % zäher, kostet aber ${p(v.starrVerluste)} % mehr Verluste. Bricht sie, ist dahinter nichts.`,
  `Bis zu ${p(v.tiefe[1] as number)} % der Truppe stehen in einer zweiten Stellung und holen verlorenes Gelände im Gegenstoß zurück. Braucht mehr als eine Brigade je Zelle Front.`,
  `Weicht früh und rettet Menschen und Gerät. Ein Teil baut schon die Rückfalllinie aus. Dort angekommen, hält die Armee. Kostet schnell Gelände.`,
];
export function Verteidigung({ s, armeen }: { s: Steuerung; armeen: number[] }) {
  const { a } = s;
  const l = armeen.filter((n) => a.armeen[n]?.auftrag === "front");
  if (!l.length) return null;
  const art = a.armeen[l[0] as number]?.abwehr ?? 0;
  const einig = l.every((n) => a.armeen[n]?.abwehr === art);
  const ohneLinie = l.some((n) => !a.linien[n]?.rueckfall.length);
  return (
    <section>
      <h3>Verteidigung</h3>
      <Wahl
        name="Art der Verteidigung"
        wert={einig ? art : -1}
        werte={ARTEN}
        setze={(x) => welt.tu({ typ: "armee.verteidigung", armeen: l, art: x })}
      />
      <p className="leise">{einig ? ARTTEXT[art] : "Diese Armeen verteidigen verschieden."} Gilt, solange kein Angriff läuft.</p>
      {einig && art === 3 && ohneLinie && (
        <p className="hinweiszeile">Ohne Rückfalllinie weicht sie, bis du etwas anderes befiehlst. Zeichne eine im Schlachtplan.</p>
      )}
    </section>
  );
}

// ---------- Wenn-dann-Befehle ----------

const WENN = [
  [W_ETAPPE, "eine Etappe genommen ist"],
  [W_ARMEE, "eine andere Armee am Ziel ist"],
  [W_EINBRUCH, "der Gegner einbricht"],
  [W_MUEDE, "die Truppe erschöpft ist"],
  [W_KESSEL, "ein Kessel droht"],
] as const;
const DANN = [
  [D_ANGREIFEN, "den vorbereiteten Plan starten"],
  [D_HALTEN, "den Angriff anhalten"],
  [D_ZURUECK, "auf die Rückfalllinie gehen"],
  [D_RESERVE, "eine Reserve einsetzen"],
  [D_SCHWERPUNKT, "Schwerpunkt der Gruppe werden"],
] as const;
const VORGABE = [1, 0, 2, 40, 0] as const;

export function Regeln({ s, id, x }: { s: Steuerung; id: number; x: ArmeeSicht }) {
  const { a } = s;
  const [neu, setze] = useState<Pick<Regel, "wenn" | "dann"> | null>(null);
  const da = a.fuehrung[id]?.regeln ?? [];
  const name = (n: number) => a.armeen[n]?.name ?? "die Armee, die es nicht mehr gibt,";
  const sichere = (l: readonly (Pick<Regel, "wenn" | "dann"> & { scharf?: boolean })[], text: string) =>
    welt.tu(
      {
        typ: "armee.regeln",
        armee: id,
        regeln: l.map(({ wenn, dann, scharf }) => ({ wenn: [...wenn], dann: [...dann], scharf: scharf ?? false })),
      },
      text,
    );
  const andere = Object.entries(a.armeen).flatMap(([n, y]) => (Number(n) !== id ? [[Number(n), y.name] as const] : []));
  const reserven = andere.filter(([n]) => a.armeen[n]?.auftrag !== "front");
  const wenn = ([art, wert, wer]: Regel["wenn"]) =>
    art === W_ETAPPE
      ? `Etappe ${wert} genommen ist`
      : art === W_ARMEE
        ? `${name(wer)} am Ziel ist`
        : art === W_EINBRUCH
          ? `der Gegner in ${spiel.operation.einbruchStunden} Stunden ${wert === 1 ? "eine Zelle" : `${wert} Zellen`} nimmt`
          : art === W_MUEDE
            ? `die Kampffähigkeit unter ${wert} % sinkt`
            : "ein Kessel droht";
  const dann = ([art, wer]: Regel["dann"]) => (art === D_RESERVE ? `${name(wer)} hier einsetzen` : (DANN[art]?.[1] ?? ""));
  if (x.auftrag !== "front" && !da.length) return null;
  const wennWahl = WENN.filter(([w]) => w !== W_ARMEE || andere.length);
  const dannWahl = DANN.filter(([d]) => (d !== D_RESERVE || reserven.length) && (d !== D_SCHWERPUNKT || x.gruppe));
  return (
    <section>
      <h3>Wenn-dann-Befehle</h3>
      {!da.length && !neu && <p className="leise">Die Armee handelt damit von selbst, auch wenn du nicht da bist.</p>}
      {da.length > 0 && (
        <ul className="regeln">
          {da.map((r, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: Die Liste ist kurz und wird nur als Ganzes ersetzt
            <li key={i} className={r.seit >= 0 ? "erledigt" : undefined}>
              <div>
                <p>
                  Wenn {wenn(r.wenn)}: <strong>{dann(r.dann)}</strong>
                  {r.seit >= 0 && <span>Ausgelöst</span>}
                </p>
                {r.seit >= 0 && (
                  <Knopf
                    tu={() =>
                      sichere(
                        da.map((y, j) => (j === i ? { ...y, scharf: true } : y)),
                        "Der Befehl gilt wieder.",
                      )
                    }
                  >
                    Wieder scharf
                  </Knopf>
                )}
              </div>
              <button
                type="button"
                className="rund"
                aria-label={`Befehl ${i + 1} löschen`}
                onClick={() =>
                  sichere(
                    da.filter((_, j) => j !== i),
                    "Befehl gelöscht.",
                  )
                }
              >
                <Zeichen n="zu" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {neu ? (
        <div className="auswahl">
          <Auswahlfeld
            name="Wenn"
            wert={neu.wenn[0]}
            werte={wennWahl}
            setze={(w) => setze({ ...neu, wenn: [w, VORGABE[w] as number, w === W_ARMEE ? (andere[0]?.[0] ?? 0) : 0] })}
          />
          {neu.wenn[0] === W_ETAPPE && (
            <Zaehler
              name="Etappe"
              wert={neu.wenn[1]}
              min={1}
              max={spiel.grenzen.etappenJeArmee}
              setze={(n) => setze({ ...neu, wenn: [W_ETAPPE, n, 0] })}
            />
          )}
          {neu.wenn[0] === W_ARMEE && (
            <Auswahlfeld name="Armee" wert={neu.wenn[2]} werte={andere} setze={(n) => setze({ ...neu, wenn: [W_ARMEE, 0, n] })} />
          )}
          {neu.wenn[0] === W_EINBRUCH && (
            <Zaehler
              name="Verlorene Zellen"
              wert={neu.wenn[1]}
              min={1}
              max={20}
              setze={(n) => setze({ ...neu, wenn: [W_EINBRUCH, n, 0] })}
            />
          )}
          {neu.wenn[0] === W_MUEDE && (
            <Zaehler
              name="Kampffähigkeit unter"
              wert={neu.wenn[1]}
              min={10}
              max={90}
              schritt={5}
              einheit="%"
              setze={(n) => setze({ ...neu, wenn: [W_MUEDE, n, 0] })}
            />
          )}
          <Auswahlfeld
            name="Dann"
            wert={neu.dann[0]}
            werte={dannWahl}
            setze={(d) => setze({ ...neu, dann: [d, d === D_RESERVE ? (reserven[0]?.[0] ?? 0) : 0] })}
          />
          {neu.dann[0] === D_RESERVE && (
            <Auswahlfeld name="Reserve" wert={neu.dann[1]} werte={reserven} setze={(n) => setze({ ...neu, dann: [D_RESERVE, n] })} />
          )}
          {neu.dann[0] === D_ZURUECK && !a.linien[id]?.rueckfall.length && (
            <p className="hinweiszeile">Dafür braucht die Armee eine Rückfalllinie. Bis dahin wartet der Befehl.</p>
          )}
          {neu.dann[0] === D_ANGREIFEN && x.ziel < 0 && (
            <p className="hinweiszeile">Dafür braucht die Armee einen Plan. Bis dahin wartet der Befehl.</p>
          )}
          <div className="reihe">
            <Knopf
              art="haupt"
              tu={async () => {
                if ((await sichere([...da, { ...neu, scharf: true }], "Der Befehl gilt.")).ok) setze(null);
              }}
            >
              Befehl geben
            </Knopf>
            <Knopf art="leise" tu={() => setze(null)}>
              Verwerfen
            </Knopf>
          </div>
        </div>
      ) : (
        da.length < spiel.grenzen.regelnJeArmee && (
          <Knopf tu={() => setze({ wenn: [W_MUEDE, VORGABE[W_MUEDE], 0], dann: [D_HALTEN, 0] })}>Befehl hinzufügen</Knopf>
        )
      )}
    </section>
  );
}
