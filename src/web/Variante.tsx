/** Zwei Fassungen eines Plans: kopieren, die Kopie ändern, beide durchspielen, eine nehmen. */
import { useEffect, useMemo, useRef } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { P_START } from "../shared/operationen.ts";
import type { Ansicht } from "../sim/index.ts";
import { hatPlan } from "./plan.ts";
import { Ergebnis, ortsnamen, Regler } from "./Planspiel.tsx";
import {
  brichAb,
  fasse,
  planbild,
  type Seite,
  unterschiede,
  usePlanspiel,
  VERGLEICH,
  vergissVergleich,
  vergleiche,
  zeigeAufKarte,
} from "./planspiel.ts";
import { alsEins } from "./rueckgaengig.ts";
import type { Planungstafel, Steuerung } from "./steuerung.ts";
import { Knopf, Wahl } from "./teile.tsx";
import { kopiere, meine, mitVariante, pruefe, useVariante, type Variante as V, variante } from "./variante.ts";
import { welt } from "./welt.ts";

const { laeufe, tage } = spiel.planspiel;
const NAMEN = ["Variante", "Dein Plan", "Was die Variante anders macht"] as const;

/** Kopf der Ansicht: an welcher Fassung man gerade arbeitet */
export function Fassungswahl({ s, t }: { s: Steuerung; t: Planungstafel }) {
  const v = meine(useVariante().v, s.a);
  if (!v) return null;
  const { variante: _, ...plan } = t;
  return (
    <Wahl
      name="Fassung"
      wert={t.variante ? 1 : 0}
      werte={[
        [0, "Dein Plan"],
        [1, "Variante"],
      ]}
      setze={(x) => s.oeffne(x ? { ...plan, variante: true } : plan)}
    />
  );
}

/** `echt` ist die Ansicht ohne die Variante darin */
export function Variantenteil(p: { s: Steuerung; t: Planungstafel; echt: Ansicht; armeen: readonly number[]; operation: number }) {
  const { s, t, echt, armeen, operation } = p;
  const v = meine(useVariante().v, echt);
  const { variante: _, ...plan } = t;
  if (!v)
    return (
      <>
        <p className="leise">
          Kopiere deinen Plan und ändere die Kopie. Danach spielst du beide durch und siehst sie nebeneinander. Die Kopie liegt nur in
          diesem Browser.
        </p>
        <Knopf
          art="neben"
          aus={!armeen.some((n) => echt.armeen[n] && hatPlan(echt.armeen[n]))}
          tu={() => {
            const neu = kopiere(echt, armeen, operation);
            if (!neu) return welt.hinweis("Dafür braucht die Gruppe zuerst einen Plan.", false);
            vergissVergleich();
            variante.lege(neu);
            s.oeffne({ ...plan, variante: true });
            welt.hinweis("Du änderst jetzt die Variante. Dein Plan bleibt, wie er ist.");
          }}
        >
          Plan als Variante kopieren
        </Knopf>
      </>
    );
  return <Vergleich {...p} v={v} />;
}

function Vergleich({ s, t, echt, v }: { s: Steuerung; t: Planungstafel; echt: Ansicht; v: V }) {
  const { k, seiten } = s;
  const { fassungen, karte } = usePlanspiel();
  const l = fassungen[VERGLEICH];
  const stand = useMemo(() => {
    const lage = { k, a: echt, seiten };
    const geprueft = pruefe(lage, v);
    const wer = v.staende.map((x) => x.armee).filter((n) => echt.armeen[n]);
    // Ohne Operation spielen alle beteiligten Armeen mit einem Plan gemeinsam in einer einzigen Phase
    const seite = (a: Ansicht, aktionen: Aktion[]): Seite => {
      const mit = wer.filter((n) => a.armeen[n] && hatPlan(a.armeen[n]));
      const o = a.operationen[v.operation] ?? {
        phasen: [{ beginn: [P_START, 0], armeen: mit, einsaetze: [], ab: -1, fertig: -1, stand: 0 }],
      };
      const neu: Aktion[] = v.operation || !mit.length ? [] : [{ typ: "operation.neu", name: "Vergleich", phasen: [mit] }];
      return { bild: a, operation: o as Seite["operation"], aktionen: [...aktionen, ...neu] };
    };
    const bild = mitVariante(echt, v);
    const seiteV = seite(bild, geprueft.befehle);
    const seiteP = seite(echt, []);
    const bilder = [seiteV, seiteP].map((x) => planbild(k, x.operation, x.bild));
    return {
      ...geprueft,
      seiteV,
      seiteP,
      fuer: bilder.map((x) => JSON.stringify(x)),
      anders: unterschiede(bilder[1] as never, bilder[0] as never),
      kann: [seiteV, seiteP].every((x) => x.operation.phasen[0]?.armeen.some((n) => x.bild.armeen[n] && hatPlan(x.bild.armeen[n]))),
    };
  }, [k, seiten, echt, v]);
  const ort = useMemo(() => ortsnamen(k), [k]);
  const [bildV, bildP] = useMemo(() => (l ?? []).map((x) => (x.laeufe.length ? fasse(x.laeufe, tage, ort) : null)), [l, ort]);
  // Wer die Ansicht verlässt, will auch keine Schattierung mehr. Das Ergebnis bleibt.
  useEffect(
    () => () => {
      brichAb();
      zeigeAufKarte(null);
    },
    [],
  );
  const { variante: _, ...plan } = t;
  const ergebnis = useRef<HTMLDivElement>(null);
  const da = !!l && l.every((x) => x.fertig && x.laeufe.length > 0);
  const gesehen = useRef(da);
  useEffect(() => {
    if (da && !gesehen.current) ergebnis.current?.scrollIntoView({ block: "start" });
    gesehen.current = da;
  }, [da]);
  const rechnet = !!l && l.some((x) => !x.fertig) && !l.some((x) => x.fehler);
  const fertig = l?.reduce((n, x) => n + x.laeufe.length, 0) ?? 0;
  const alt = !!l && !rechnet && l.some((x, i) => x.fuer !== stand.fuer[i]);
  const her = l?.[0] ? Math.floor((echt.zeit.stunde - l[0].stunde) / 24) : 0;
  const verwirf = () => {
    vergissVergleich();
    variante.lege(null);
    s.oeffne(plan);
  };
  const nimm = async () => {
    // Ab hier gelten Befehle wieder dem Server
    welt.umleitung = null;
    if (!(await alsEins(stand.befehle, "Die Variante ist jetzt dein Plan."))) return s.oeffne(plan);
    verwirf();
  };
  return (
    <>
      {stand.weg.length > 0 && (
        <div className="hinweiszeile">
          <p>Die Lage hat sich geändert, seit du die Variante angelegt hast:</p>
          <ul>
            {stand.weg.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {!stand.befehle.length && (
        <p className="leise">
          {t.variante
            ? "Noch gleicht die Variante deinem Plan. Ändere Ziele, Linien, Vorgaben oder Phasen."
            : "Noch gleicht die Variante deinem Plan. Wechsle oben zur Variante, um sie zu ändern."}
        </p>
      )}
      {rechnet ? (
        <div className="rechnet">
          <p role="status">
            {fertig} von {2 * laeufe} Durchläufen fertig
          </p>
          <progress max={2 * laeufe} value={fertig} aria-label="Fortschritt des Vergleichs" />
          <Knopf
            tu={() => {
              brichAb();
              vergissVergleich();
            }}
          >
            Abbrechen
          </Knopf>
        </div>
      ) : (
        <>
          {l?.some((x) => x.fehler) && (
            <p className="hinweiszeile">Das Planspiel ließ sich nicht rechnen. Lade die Seite neu und versuche es noch einmal.</p>
          )}
          {alt && <p className="hinweiszeile">Seitdem hast du etwas geändert. Das Ergebnis gilt für die Fassungen davor.</p>}
          {!alt && her > 0 && <p className="leise">Das Ergebnis ist {her === 1 ? "einen Tag" : `${her} Tage`} alt.</p>}
          {!stand.kann && <p className="leise">Zum Durchspielen brauchen beide Fassungen in Phase 1 ein Ziel.</p>}
          <Knopf
            art={l && !alt ? "neben" : "haupt"}
            voll
            aus={!stand.kann || !stand.befehle.length}
            tu={() => vergleiche(k, echt, v.operation, stand.seiteV, stand.seiteP)}
          >
            {l ? "Beide neu durchspielen" : "Beide durchspielen"}
          </Knopf>
        </>
      )}
      {l?.[0] && bildV && bildP && !rechnet && (
        <div ref={ergebnis} className="vergleichsteil">
          <Ergebnis s={s} o={stand.seiteV.operation} neu={l[0]} bild={bildV} alt={l[1]} vorher={bildP} namen={NAMEN} />
          <Regler id={VERGLEICH} karte={karte} zwei namen={[NAMEN[0], NAMEN[1]]} />
        </div>
      )}
      {!bildV && stand.anders.length > 0 && (
        <>
          <h4>{NAMEN[2]}</h4>
          <ul className="aenderungen">
            {stand.anders.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}
      <div className="reihe">
        <Knopf aus={!stand.befehle.length} tu={nimm}>
          Diese Variante nehmen
        </Knopf>
        <Knopf art="leise" tu={verwirf}>
          Verwerfen
        </Knopf>
      </div>
    </>
  );
}
