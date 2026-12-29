/** Rahmen: Globus im Hintergrund, Kopfzeile, Tafeln, Ebenen, Fenster. */
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { spiel } from "../../spiel.config.ts";
import type { Karte } from "../shared/karte.ts";
import { breite, GELAENDE, KEINE_SEE, laenge } from "../shared/karte.ts";
import { E_LUFT, E_SCHLAG, E_SEE } from "../shared/operationen.ts";
import type { Ansicht } from "../sim/index.ts";
import { T } from "../sim/sichtfelder.ts";
import { Plan, Zielkarte } from "./Angriff.tsx";
import { Armeeleiste } from "./Armeeleiste.tsx";
import { ausschnitt } from "./armeeleiste.ts";
import { Auswertung } from "./Auswertung.tsx";
import { Aussen, Meldungen } from "./Aussen.tsx";
import { KesselTafel } from "./Operation.tsx";
import { OperationsTafel } from "./Unternehmen.tsx";
import { sende } from "./api.ts";
import { EinsatzTafel, mitOrt } from "./Einsatz.tsx";
import { planzeichen } from "./einsatzlage.ts";
import { drohungenGegen, Schlussbild, Warnband } from "./Dienste.tsx";
import { Frieden, schalteRegion } from "./Frieden.tsx";
import { Einstellungen, Leute, Suche, type Ziel } from "./Fenster.tsx";
import { datum, datumKurz, uhrzeit } from "./format.ts";
import { besitzVor, frontgefechte } from "./frontstand.ts";
import { Gefechtsliste, Gefechtszaehler } from "./Gefechtsliste.tsx";
import { Rueckblick } from "./Rueckblick.tsx";
import { bewegungVon, farbeVonArmee, planVon, verschiebeEnde, waehleFront } from "./frontlage.ts";
import { Feuertafel } from "./Feuer.tsx";
import { batterienUm, beschiessbar, feuerzeichen } from "./feuerlage.ts";
import { Gefecht } from "./Gefecht.tsx";
import type { Ebene, Globus, Schwebe, Tipp } from "./globus/globus.ts";
import type { Weg } from "./globus/zeichen.ts";
import { DICHTE, GELAENDEFARBE, punkt, SEITENFARBE, VERSORGUNG } from "./globus/netz.ts";
import { GUT, SCHLECHT } from "./globus/zeichen.ts";
import { Armee, Gruppe, Heer } from "./Heer.tsx";
import { Batterie, GeschwaderTafel, Luft, Schlagplan, Zone } from "./Luft.tsx";
import { flugplaetzeVon, luftbildVon, naechster, radius, zielartenVon, zielorte } from "./luftlage.ts";
import { FlottenTafel, See, SeezoneTafel } from "./See.tsx";
import { haefenVon, seebildVon } from "./seelage.ts";
import {
  kesselVon,
  besitzVon,
  FEIND,
  FREUND,
  gefechteVon,
  ICH,
  pfeileVon,
  seitenVon,
  staatNr,
  truppsVon,
  versorgungVon,
  vertragsfolge,
  wechselVon,
  wegeVon,
  wo,
} from "./lage.ts";
import { stufenVon, useLohnlage, zielzeichen } from "./lohnlage.ts";
import { Kurzinfo, type Zeiger } from "./Kurzinfo.tsx";
import { Lagebericht, useBesuch } from "./Lagebericht.tsx";
import { Ort } from "./Ort.tsx";
import { Planung } from "./Planung.tsx";
import {
  type Griff,
  griffeVon,
  gruppeFuer,
  mitStaenden,
  nachher,
  nebenan,
  planfarben,
  plangruppen,
  umgangszeichen,
  ziehe,
  type Zug,
} from "./planung.ts";
import { alsEins, planverlauf } from "./rueckgaengig.ts";
import { Ruestung } from "./Ruestung.tsx";
import { Frontkarte, Zeichenkarte } from "./Schlachtplan.tsx";
import { schattierung, usePlanspiel, VERGLEICH } from "./planspiel.ts";
import { befiehl, meine, mitVariante, useVariante } from "./variante.ts";
import { gleich } from "./armeeleiste.ts";
import { useKampfgruppen } from "./kampfgruppen.ts";
import {
  andereGruppe,
  armeenIm,
  brigadenIm,
  ebeneVon,
  handwahl,
  type Modus,
  nurLeiste,
  type Planungstafel,
  type Steuerung,
  type Tafel,
} from "./steuerung.ts";
import { schreibt } from "./Befehlszeile.tsx";
import { Gruppenknoepfe, Kampfleiste, Marschkarte, marschiere, Truppenleiste, wunschVon } from "./Truppenleiste.tsx";
import type { Marschwunsch } from "./truppenlage.ts";
import { useRat } from "./Stab.tsx";
import { Tempo } from "./Tempo.tsx";
import { PROBE, Zeichen } from "./teile.tsx";
import { Auswahl } from "./Verband.tsx";
import { gefechtBei } from "./verlaufslage.ts";
import { type Lage, useLage, useTakt, welt } from "./welt.ts";

const GlobusBild = lazy(() => import("./GlobusBild.tsx"));
const Einfuehrung = lazy(() => import("./Einfuehrung.tsx"));

/** Die Einführung läuft in einer eigenen Partie im Speicher */
export interface Lehre {
  /** Zurück zum eigenen Spiel oder zur Liste */
  ende: () => void;
  nochmal: () => void;
}
interface Rahmen {
  zurListe: () => void;
  /** Einführung starten */
  lerne: () => void;
  lehre?: Lehre;
}
/** Zeiträume für Geländegewinne auf der Karte, höchstens so lang, wie der Server sie kennt */
const RUECKBLICKE = [
  ...new Set([24, spiel.angriff.gelaendeStunden, spiel.angriff.rueckblickStunden].map((h) => Math.min(h, spiel.angriff.rueckblickStunden))),
].sort((x, y) => x - y);
const EBENEN: [Ebene, string][] = [
  ["staaten", "Staaten"],
  ["luft", "Luft"],
  ["see", "See"],
  ["nachschub", "Nachschub"],
  ["gelaende", "Gelände"],
  ["menschen", "Menschen"],
  ["verkehr", "Verkehr"],
];
const TAFELN = [
  ["heer", "Heer"],
  ["luft", "Luft"],
  ["see", "See"],
  ["ruestung", "Rüstung"],
  ["aussen", "Außenpolitik"],
  ["meldungen", "Meldungen"],
] as const;
function frageText(m: Modus): string {
  switch (m.art) {
    case "front":
      return m.wahl
        ? "Griffe ziehen, an der Front entlangfahren oder eine andere antippen"
        : "Tippe auf eine leuchtende Front oder den Gegner dahinter";
    case "grenze":
      return "Zieh den Griff oder tippe, wo die Grenze zwischen beiden Armeen liegen soll";
    case "zeichnen":
      return `${m.was === "keil" ? "Zeichne den Stoß von der Front ins Feindesland" : m.was === "linie" ? "Zeichne die Linie, bis zu der sie vorrücken sollen" : "Zeichne die Linie im eigenen Land"}. Oder tippe Stützpunkte an.`;
    case "reserve":
      return "Tippe auf den Ort, an dem sie warten soll";
    case "ziel":
      if (m.see)
        return m.vorschau === null
          ? "Tippe auf die feindliche Küste, an der sie landen sollen"
          : "Hier landen oder eine andere Küste antippen";
      return m.vorschau === null ? "Tippe auf das Angriffsziel" : "Übernehmen oder ein anderes Ziel antippen";
    case "eingreif":
      return "Tippe auf den Abschnitt der Front, hinter dem sie bereitstehen soll";
    case "feuer":
      return m.plan ? "Tippe auf die Stelle für das Vorbereitungsfeuer" : "Tippe auf den Gegner oder auf ein Gefecht";
    case "zange":
      return "Tippe auf den Treffpunkt hinter dem Gegner";
    case "marsch":
      if (m.vorschau !== undefined && m.vorschau !== null) return "Noch einmal antippen bestätigt, woanders ändert das Ziel";
      if (m.dann) return "Tippe die nächsten Wegpunkte an";
      if (m.abloesen) return "Tippe auf die eigene Stellung, die sie übernehmen sollen";
      return m.zusammen ? "Tippe auf das Ziel, das sie zugleich angreifen sollen" : "Tippe auf das Ziel. Feindliches Gebiet heißt Angriff.";
    case "stuetzen":
      return "Tippe auf die feindliche Zelle nebenan. Sie greifen an, rücken aber nicht vor.";
    case "luftzone":
      return "Tippe auf die Luftzone. Der Kreis zeigt, wie weit sie fliegen.";
    case "flugplatz":
      return `Tippe auf einen Flugplatz${m.hub ? " oder eine Stadt" : ""} in eigener oder verbündeter Hand`;
    case "abwehr":
      return `Tippe auf den Ort, den ${m.zahl === 1 ? "die Batterie" : `die ${m.zahl} Batterien`} schützen ${m.zahl === 1 ? "soll" : "sollen"}`;
    case "schlagziel":
      return "Tippe auf ein Ziel im Feindesland. Städte und Flughäfen lohnen sich.";
    case "einsatz":
      return m.tafel.entwurf.art === E_SCHLAG
        ? "Tippe auf das Ziel des Fernschlags. Städte und Flughäfen lohnen sich."
        : m.tafel.entwurf.art === E_SEE
          ? "Tippe auf das Meer, in dem sie den Auftrag ausführen sollen"
          : "Tippe auf die Luftzone. Der Kreis zeigt, wie weit sie fliegen.";
    case "regionen":
      return "Tippe auf Regionen: einmal für uns, zweimal für die Gegenseite, dreimal zurück";
    case "seezone":
      return "Tippe auf das Meer, in dem sie den Auftrag ausführen sollen";
    case "hafen":
      return "Tippe auf einen Hafen in eigener oder verbündeter Hand";
    case "versetzen":
      return m.griff.art === "linie"
        ? "Tippe, wohin die Mitte der Linie soll"
        : m.griff.art === "grenze"
          ? "Tippe auf die neue Grenze"
          : "Tippe auf den neuen Ort";
    case "waehlen":
      return `Verbände antippen oder mit einem Finger einrahmen. Gewählt: ${m.ids.length}`;
  }
}
const TITEL: Record<string, string> = {
  ort: "Auskunft",
  armee: "Armee",
  gruppe: "Armeegruppe",
  auswahl: "Auswahl",
  gefecht: "Gefecht",
  gefechte: "An der Front",
  feuer: "Feuer",
  kessel: "Kessel",
  zone: "Luftzone",
  geschwader: "Geschwader",
  batterie: "Luftabwehr",
  schlag: "Fernschlag",
  seezone: "Seezone",
  flotte: "Flotte",
  plan: "Angriffsplan",
  operation: "Operation",
  einsatz: "Einsatz",
  auswertung: "Auswertung",
  frieden: "Friedensvertrag",
  lage: "Lagebericht",
};
/** Beim Anhängen von Wegpunkten folgt oft gleich der nächste */
const haengtAn = (m: Modus) => m.art === "marsch" && m.dann;
const NICHTS: never[] = [];
const RUHT = () => 0 as const;
const hexVon = (c: readonly number[]) => `rgb(${c.join(" ")})`;

function useMedium(frage: string) {
  const q = useMemo(() => matchMedia(frage), [frage]);
  const [b, setze] = useState(q.matches);
  useEffect(() => {
    const f = () => setze(q.matches);
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, [q]);
  return b;
}
/** Einstellungen nur für dieses Gerät. Ohne Speicher gelten sie für diesen Besuch. */
function lies(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function merke(k: string, w: string) {
  try {
    localStorage.setItem(k, w);
  } catch {
    // siehe oben
  }
}

function Uhr({ l }: { l: Lage }) {
  useTakt(l.server?.abend ? 250 : 1000);
  const d = welt.spielzeit();
  return (
    <div className="uhr">
      <strong className="lang">{datum(d)}</strong>
      <strong className="kurz">{datumKurz(d)}</strong>
      <span>
        <time className="ziffern">{uhrzeit(d)}</time>
        {l.a && l.a.zeit.stunde >= l.a.zeit.ende ? " beendet" : l.server?.pausiert ? " angehalten" : " Uhr"}
      </span>
    </div>
  );
}
function Legende({ ebene, seiten, krieg, a }: { ebene: Ebene; seiten: Uint8Array | null; krieg: boolean; a: Ansicht }) {
  if (ebene === "staaten")
    return (
      <p className="legende">
        {(
          [
            [ICH, "wir"],
            [FREUND, "Verbündete"],
            [FEIND, "Feinde"],
          ] as const
        ).map(
          ([x, n]) =>
            seiten?.includes(x) && (
              <span key={n}>
                <i style={{ background: hexVon(SEITENFARBE[x] ?? []) }} /> {n}
              </span>
            ),
        )}
        <span>
          <i className="schraffur" /> besetztes Gebiet
        </span>
        {krieg && (
          <>
            <span>
              <i className="rund-zeichen" style={{ background: GUT }} /> Gefecht gut
            </span>
            <span>
              <i className="rund-zeichen" style={{ background: SCHLECHT }} /> schlecht
            </span>
            <span>
              <i className="gewonnen-zeichen" /> gewonnen
            </span>
            <span>
              <i className="verloren-zeichen" /> verloren
            </span>
          </>
        )}
        {Object.values(a.fronten).length > 0 && (
          <span>
            <i className="streifen-zeichen" /> Front, Farbe je Armee
          </span>
        )}
        {Object.keys(a.kessel).length > 0 && (
          <span>
            <i className="kessel-zeichen" /> Kessel
          </span>
        )}
        {a.gruppen.some((g) => g.schwer) && (
          <span>
            <i className="schwerpunkt-zeichen" /> Schwerpunkt
          </span>
        )}
        {Object.values(a.armeen).some((x) => x.auftrag === "staffel" || x.auftrag === "eingreif") && (
          <span>
            <i className="reserve-zeichen" /> Bereitschaft
          </span>
        )}
      </p>
    );
  const l: [string, string][] =
    ebene === "gelaende"
      ? GELAENDE.map((g) => [GELAENDEFARBE[g.id] ?? "", g.name])
      : ebene === "menschen"
        ? DICHTE.map((d) => [d.farbe, d.text])
        : ebene === "nachschub"
          ? VERSORGUNG.map((d) => [d.farbe, d.text])
          : [];
  if (ebene === "see")
    return (
      <p className="legende">
        <strong>Wem gehört die See? 100 heißt ganz uns, -100 ganz dem Gegner.</strong>
        {(
          [
            ["#55a9d4", "wir"],
            ["#5f747c", "umkämpft"],
            ["#d8705a", "Gegner"],
          ] as const
        ).map(([f, n]) => (
          <span key={n}>
            <i style={{ background: f }} /> {n}
          </span>
        ))}
        <span>
          <i className="weg" style={{ borderColor: "#a9ecd2" }} /> unser Handel
        </span>
        <span>
          <i className="weg" style={{ borderColor: "#ff8f75" }} /> aufgehalten
        </span>
        <span>
          <i className="rund-zeichen" style={{ background: "#d23b2f" }} /> Engstelle gesperrt
        </span>
      </p>
    );
  if (ebene === "luft")
    return (
      <p className="legende">
        <strong>Wem gehört der Himmel? 100 heißt ganz uns, -100 ganz dem Gegner.</strong>
        {(
          [
            ["#55a9d4", "wir"],
            ["#5f747c", "umkämpft"],
            ["#d8705a", "Gegner"],
          ] as const
        ).map(([f, n]) => (
          <span key={n}>
            <i style={{ background: f }} /> {n}
          </span>
        ))}
        <span>
          <i className="kreis-zeichen" /> Schutz durch Luftabwehr
        </span>
        <span>
          <i className="rund-zeichen" style={{ background: "#d23b2f" }} /> Einschlag bei uns
        </span>
        <span>
          <i className="rund-zeichen" style={{ background: "#fff1b8" }} /> beim Gegner
        </span>
      </p>
    );
  return (
    <p className="legende">
      {ebene === "menschen" && <strong>Einwohner je km²</strong>}
      {ebene === "nachschub" && <strong>Nachschub, der nach der Entfernung zum Depot ankommt</strong>}
      {l.map(([f, n]) => (
        <span key={n}>
          <i style={{ background: f }} /> {n}
        </span>
      ))}
      {ebene === "verkehr" && (
        <>
          <span>
            <i className="weg fern" /> Fernstraße
          </span>
          <span>
            <i className="weg" /> Straße
          </span>
          <span>
            <i className="weg schiene" /> Schiene
          </span>
        </>
      )}
    </p>
  );
}
function Hinweise({ l, band }: { l: Lage; band: ReactNode }) {
  return (
    <div className="meldungen" aria-live="polite">
      {band}
      {l.verbindung === "getrennt" && <p className="stoerung">Keine Verbindung. Neuer Versuch läuft.</p>}
      {l.server?.aufholen && <p className="stoerung">Die Partie holt Zeit nach.</p>}
      {l.neueVersion && (
        <p className="stoerung">
          Es gibt eine neue Version.{" "}
          <button type="button" className="textknopf" onClick={() => location.reload()}>
            Neu laden
          </button>
        </p>
      )}
      {l.hinweis && (
        <p key={l.hinweis.id} className={`meldung${l.hinweis.gut ? "" : " schlecht"}`}>
          {l.hinweis.text}
        </p>
      )}
    </div>
  );
}

export function Spiel(p: Rahmen) {
  const l = useLage();
  if (!l.a || !l.server) return <main className="warten" aria-busy="true" />;
  return <Drin l={l} a={l.a} {...p} />;
}
function Drin({ l, a: echt, zurListe, lerne, lehre }: { l: Lage; a: Ansicht } & Rahmen) {
  const server = l.server as NonNullable<Lage["server"]>;
  const breit = useMedium("(min-width: 900px)");
  const wenigBewegung = useMedium("(prefers-reduced-motion: reduce)");
  const [ruhigWahl, setzeRuhig] = useState(() => lies("ruhig"));
  const ruhig = ruhigWahl === null ? wenigBewegung : ruhigWahl === "1";
  const [ebeneWahl, setzeEbene] = useState<Ebene>("staaten");
  const [ebenenAuf, setzeEbenenAuf] = useState(false);
  const kurz = useRef<Zeiger | null>(null);
  /** So viele Stunden zeigt die Karte Gewinne und Verluste zurück */
  const [rueckblick, setzeRueckblick] = useState(
    () => RUECKBLICKE.find((h) => String(h) === lies("rueckblick")) ?? RUECKBLICKE.at(-2) ?? RUECKBLICKE.at(-1) ?? 24,
  );
  /** Rückblick: So viele Stunden zurück zeigt die Karte die Front, null ohne */
  const [vergangen, setzeVergangen] = useState<number | null>(null);
  const [leisteZu, setzeLeisteZu] = useState(() => lies("leiste") === "zu");
  const [tafel, setzeTafel] = useState<Tafel | null>(null);
  const [modus, setzeModus] = useState<Modus | null>(null);
  const [fenster, setzeFenster] = useState<"suche" | "leute" | "einstellungen" | null>(null);
  const [da, setzeDa] = useState<{ globus: Globus; karte: Karte } | null>(null);
  const zu = useCallback(() => setzeFenster(null), []);
  // Tafeln zum Luft- und Seekrieg bringen ihre Karte mit. Befehle an Bodentruppen brauchen die Truppen darauf.
  const eigene = ebeneVon(tafel, modus);
  // An einer Variante arbeitet man wie am Plan, nur gehen die Befehle nicht zum Server
  const kopie = meine(useVariante().v, echt);
  const inVariante = tafel?.art === "planung" && !!tafel.variante && !!kopie;
  const plant = useMemo(() => (tafel?.art === "planung" ? { ...tafel, variante: inVariante } : null), [tafel, inVariante]);
  const a = useMemo(() => (inVariante && kopie ? mitVariante(echt, kopie) : echt), [inVariante, kopie, echt]);
  const ebene: Ebene = eigene ?? ((ebeneWahl === "luft" || ebeneWahl === "see") && (modus || plant) ? "staaten" : ebeneWahl);
  const k = da?.karte;

  const namen = a.spieler
    .filter((s) => s.staat)
    .map((s) => `${s.staat}:${s.name}`)
    .join("\n");
  const fuehrung = useMemo(() => {
    const m = new Map<string, string>();
    for (const z of namen ? namen.split("\n") : []) {
      const st = z.slice(0, 3);
      m.set(st, m.has(st) ? `${m.get(st)}, ${z.slice(4)}` : z.slice(4));
    }
    return m;
  }, [namen]);

  const {
    ich,
    welt: politik,
    truppen,
    fremde,
    zeit,
    armeen,
    besitz,
    recht,
    durchmarsch,
    gefechte: kaempfe,
    bewegt,
    verlaeufe,
    wege: marsch,
    gruppen,
    operationen,
    partner,
    kessel: kesseldaten,
  } = a;
  const seiten = useMemo(() => (k ? seitenVon(k, { ich, welt: politik }) : null), [k, ich, politik]);
  const trupps = useMemo(
    () => (seiten ? truppsVon({ truppen, fremde, zeit, armeen, gruppen }, seiten) : []),
    [truppen, fremde, zeit, armeen, gruppen, seiten],
  );
  const wahl = useMemo(
    () => brigadenIm(tafel, modus, { armeen, truppen, operationen, partner }),
    [tafel, modus, armeen, truppen, operationen, partner],
  );
  // ---------- Planungsansicht ----------
  const [zug, setzeZug] = useState<Zug | null>(null);
  const gefasst = useRef<Griff | null>(null);
  /** Die Karte zum Ziel deckt nie die Stelle zu, die gerade angetippt wurde */
  const [karteLinks, setzeKarteLinks] = useState(false);
  const aus = plant?.aus;
  const planung = !!plant;
  const farben = useMemo(
    () => (planung ? planfarben(plangruppen({ armeen, gruppen, truppen }), aus ?? NICHTS) : null),
    [planung, aus, armeen, gruppen, truppen],
  );
  const farbe = useMemo(() => (farben ? (n: number) => farben.get(n) ?? "" : undefined), [farben]);
  /** So sähen die Pläne nach dem Loslassen aus */
  const geplant = useMemo(() => mitStaenden({ armeen, linien: a.linien }, zug?.staende ?? NICHTS), [armeen, a.linien, zug]);
  const { fronten } = a;
  const bild = useMemo(
    () =>
      k && seiten
        ? { k, seiten, a: { besitz, armeen, fronten, linien: a.linien, bewegt, zeit, welt: politik, operationen, partner } }
        : null,
    [k, seiten, besitz, armeen, fronten, a.linien, bewegt, zeit, politik, operationen, partner],
  );
  const griffe = useMemo(() => {
    const l = plant && bild && !modus ? griffeVon(bild, armeenIm(plant, null, bild.a)) : NICHTS;
    // Grenzen zwischen Armeen gehören zur Front, und die gilt für beide Fassungen
    return inVariante ? l.filter((g) => g.art !== "grenze") : l;
  }, [plant, bild, modus, inVariante]);
  const lohnlage = useLohnlage(plant?.lohnt && k && seiten ? { k, a, seiten } : null, plant ? armeenIm(plant, null, a) : NICHTS);
  const pfeile = useMemo(() => {
    const vorschau = modus?.art === "ziel" && modus.vorschau !== null ? { armeen: modus.armeen, zelle: modus.vorschau } : null;
    return k
      ? pfeileVon(
          k,
          { truppen, armeen: geplant.armeen, linien: geplant.linien, fronten: a.fronten, operationen, partner, bewegt },
          new Set(armeenIm(tafel, modus, { armeen, operationen, partner })),
          vorschau,
          farbe,
        )
      : [];
  }, [k, truppen, armeen, geplant, farbe, a.fronten, operationen, partner, bewegt, tafel, modus]);
  const offenesGefecht = tafel?.art === "gefecht" || tafel?.art === "kampf" || tafel?.art === "gefechte" ? (tafel.zelle ?? -1) : -1;
  const gefechte = useMemo(() => {
    if (!k) return [];
    const wer = new Map(
      frontgefechte({ gefechte: kaempfe, truppen, zeit, armeen, verlaeufe }).flatMap(({ zelle, armeen: [armee] }) => {
        const name = armee ? (armeen[armee]?.name ?? "") : "";
        return armee
          ? [[zelle, { armee, name: name.length > 15 ? `${name.slice(0, 14)}…` : name, farbe: farbeVonArmee({ armeen }, armee) }] as const]
          : [];
      }),
    );
    return gefechteVon(k, { gefechte: kaempfe }, offenesGefecht, wer);
  }, [k, kaempfe, truppen, armeen, zeit, offenesGefecht, verlaeufe]);
  const offenerKessel = tafel?.art === "kessel" ? tafel.id : -1;
  const kessel = useMemo(
    () => (seiten ? kesselVon({ kessel: kesseldaten }, seiten, offenerKessel) : []),
    [kesseldaten, seiten, offenerKessel],
  );
  const wechsel = useMemo(
    () => (k && seiten ? wechselVon(k, { bewegt, besitz, zeit }, seiten, rueckblick) : []),
    [k, seiten, bewegt, besitz, zeit, rueckblick],
  );
  const bewegung = useMemo(() => bewegungVon({ bewegt, gefechte: kaempfe, zeit }, rueckblick), [bewegt, kaempfe, zeit, rueckblick]);
  // Wege nur für einzeln Gewählte, bei ganzen Armeen wäre die Karte voll davon
  const einzeln = modus ? "brigaden" in modus || modus.art === "waehlen" : tafel?.art === "auswahl" || tafel?.art === "truppen";
  const vorgeschlagen = !modus && tafel?.art === "auswahl" ? (tafel.ziel ?? -1) : -1;
  const wege = useMemo(
    () => (k && seiten && einzeln ? wegeVon(k, { truppen, wege: marsch, besitz }, seiten, wahl, vorgeschlagen) : []),
    [k, seiten, einzeln, truppen, marsch, besitz, wahl, vorgeschlagen],
  );
  const plan = useMemo(() => {
    if (!bild) return null;
    const s = { ...bild, a: { ...bild.a, ...geplant } };
    const wer = new Set(armeenIm(tafel, modus, bild.a));
    const vomBoden = ebene !== "luft" && ebene !== "see";
    const e = planVon(
      s,
      wer,
      modus,
      [
        ...planzeichen(s, tafel, ebene),
        ...(vomBoden ? feuerzeichen(s.k, s.a, wer, tafel) : []),
        ...zielzeichen(s, lohnlage),
        ...(vomBoden ? umgangszeichen(s, farbe ?? ((n) => farbeVonArmee(s.a, n))) : []),
      ],
      bewegung,
      farbe,
    );
    const ziel = tafel?.art === "planung" ? tafel.ziel : undefined;
    e.stufen = stufenVon(s, lohnlage);
    if (griffe.length)
      e.griffe = griffe.map((g) => ({
        zelle: zug?.griff.schluessel === g.schluessel && !zug.grund ? zug.zelle : g.zelle,
        art: g.art === "linie" && g.teil !== "mitte" ? "rand" : g.art,
        gewaehlt: g.zelle === ziel && g.art !== "grenze",
        // Beim Ziehen einer Linie stünden ihre anderen Griffe noch am alten Ort
        weg: !!zug && nebenan(g, zug.griff),
        ...(g.art === "grenze" ? { armeen: g.armeen } : {}),
      }));
    return e;
  }, [bild, geplant, bewegung, tafel, modus, ebene, farbe, griffe, zug, lohnlage]);
  const versorgung = useMemo(
    () => (k && seiten && ebene === "nachschub" ? versorgungVon(k, { besitz, durchmarsch }, seiten) : null),
    [k, seiten, ebene, besitz, durchmarsch],
  );
  // Planspiel: wie weit die Front am gewählten Tag meist kommt
  const { fassungen, karte: tagbild } = usePlanspiel();
  const vorhersage = useMemo(() => {
    const passt =
      tafel?.art === "operation" ? tafel.id === tagbild?.operation : tafel?.art === "planung" && tagbild?.operation === VERGLEICH;
    if (!k || !tagbild || !passt) return null;
    const laeufe = fassungen[tagbild.operation]?.[tagbild.fassung]?.laeufe;
    return laeufe?.length ? schattierung(laeufe, tagbild.tag, k.n) : null;
  }, [k, tafel, tagbild, fassungen]);

  const { atomschlaege } = politik;
  const atomorte = useMemo(() => (k ? atomschlaege.map(([i]) => punkt(breite(k, i), laenge(k, i))) : []), [k, atomschlaege]);
  const { geschwader, stellungen, fremdeLuft, schlaege, himmel, einschlaege } = a;
  const luft = useMemo(() => {
    if (!k || !seiten) return null;
    const ids =
      modus?.art === "luftzone" || modus?.art === "flugplatz"
        ? modus.ids
        : tafel?.art === "einsatz" && tafel.entwurf.art === E_LUFT
          ? tafel.entwurf.wer
          : !modus && tafel?.art === "geschwader"
            ? tafel.ids
            : [];
    const zone =
      tafel?.art === "einsatz" && tafel.entwurf.art === E_LUFT
        ? tafel.entwurf.zone
        : modus
          ? -1
          : tafel?.art === "zone"
            ? tafel.zone
            : ids.length === 1
              ? (geschwader[ids[0] as number]?.zone ?? -1)
              : -1;
    const g = geschwader[ids[0] as number];
    const kreis = g && ids.every((n) => geschwader[n]?.ort === g.ort) ? { ort: g.ort, km: radius(g.art) } : null;
    return luftbildVon(k, { geschwader, stellungen, fremdeLuft, schlaege, himmel, einschlaege, zeit }, seiten, zone, kreis);
  }, [k, seiten, tafel, modus, geschwader, stellungen, fremdeLuft, schlaege, himmel, einschlaege, zeit]);

  const { see: seelage, flotten, fremdeFlotten, meer, versenkungen } = a;
  const see = useMemo(() => {
    if (!k || !seiten || !seelage) return null;
    const ids = modus?.art === "seezone" || modus?.art === "hafen" ? modus.ids : !modus && tafel?.art === "flotte" ? tafel.ids : [];
    const zone =
      tafel?.art === "einsatz" && tafel.entwurf.art === E_SEE
        ? tafel.entwurf.zone
        : modus
          ? -1
          : tafel?.art === "seezone"
            ? tafel.zone
            : ids.length === 1
              ? (flotten[ids[0] as number]?.zone ?? -1)
              : -1;
    return seebildVon(k, { see: seelage, flotten, fremdeFlotten, meer, versenkungen, zeit }, seiten, zone, ids);
  }, [k, seiten, tafel, modus, seelage, flotten, fremdeFlotten, meer, versenkungen, zeit]);

  const ichNr = k ? staatNr(k, a.ich.staat) : -1;
  const mein = k?.staaten[ichNr];
  // Solange ein Friedensvertrag offen ist, zeigt die Karte die Welt danach
  const vorschau = useMemo(() => {
    if (!k || ichNr < 0 || tafel?.art !== "frieden") return null;
    const neu = { besitz: { ...besitz }, recht: { ...recht } };
    for (const [i, x, y] of vertragsfolge(k, { besitz, recht, welt: politik }, ichNr, tafel.mit, tafel.v)) {
      neu.besitz[i] = x;
      neu.recht[i] = y;
    }
    return neu;
  }, [k, ichNr, tafel, besitz, recht, politik]);
  if (!mein && (ebeneWahl === "nachschub" || ebeneWahl === "luft" || ebeneWahl === "see")) setzeEbene("staaten");
  if (!mein && tafel && tafel.art !== "ort" && tafel.art !== "aussen") setzeTafel(null);

  // In der Einführung plant man selbst, dort schweigt der Stab
  const [rat, blendeAus] = useRat(lehre ? null : (k ?? null), a, seiten);

  // Beim ersten Öffnen zum eigenen Staat, sonst nach Europa
  const start = useRef(true);
  useEffect(() => {
    if (!da || !start.current) return;
    start.current = false;
    const s = staatNr(da.karte, a.ich.staat);
    // Im Krieg gleich dorthin, wo die eigenen Armeen dem Gegner gegenüberstehen
    const wer = seitenVon(da.karte, a);
    const vorn = Object.entries(a.armeen).filter(
      ([, x]) => x.auftrag === "front" && (x.gegner < 0 ? wer.includes(FEIND) : wer[x.gegner] === FEIND),
    );
    const x = ausschnitt(
      da.karte,
      a,
      vorn.map(([n]) => Number(n)),
    );
    if (x) da.globus.fliegeZuZelle(x.zelle, Math.max(0.25, x.hoehe));
    else if (s >= 0) da.globus.fliegeZuStaat(s);
  }, [da, a]);

  // Neues seit dem Öffnen: Kriege und Verträge erscheinen kurz im Bild, Kämpfe nur als Zähler
  const letzteMeldung = Math.max(0, ...Object.keys(a.meldungen).map(Number));
  const gelesen = useRef({ staat: a.ich.staat, bis: letzteMeldung, gezeigt: letzteMeldung });
  if (gelesen.current.staat !== a.ich.staat) gelesen.current = { staat: a.ich.staat, bis: letzteMeldung, gezeigt: letzteMeldung };
  if (tafel?.art === "meldungen") gelesen.current.bis = letzteMeldung;
  const ungelesen = Object.values(a.meldungen).filter((m) => m.id > gelesen.current.bis).length;
  const { meldungen } = a;
  useEffect(() => {
    const neu = Object.values(meldungen).filter((m) => m.id > gelesen.current.gezeigt && (m.art === "krieg" || m.art === "diplomatie"));
    gelesen.current.gezeigt = letzteMeldung;
    const m = neu.at(-1);
    if (m) welt.hinweis(m.text);
  }, [meldungen, letzteMeldung]);

  const oeffne = (t: Tafel | null) => {
    setzeModus(null);
    setzeEbenenAuf(false);
    setzeTafel(t);
  };
  const besuch = useBesuch(lehre ? null : welt.partie, k ?? null, a, !!server.abend, () => {
    // Wer gerade etwas anderes offen hat, wird nicht unterbrochen
    if (!tafel && !modus && !fenster && mein) setzeTafel({ art: "lage" });
  });
  // Der Rückblick endet, sobald etwas anderes dran ist
  const blickt = vergangen !== null && !tafel && !modus && ebene === "staaten";
  if (vergangen !== null && !blickt) setzeVergangen(null);
  const frueher = useMemo(
    () => (blickt && vergangen ? besitzVor({ besitz, bewegt, zeit }, vergangen) : null),
    [blickt, vergangen, besitz, bewegt, zeit],
  );
  const zeige = (zelle: number, hoehe = 0.16) => da?.globus.fliegeZuZelle(zelle, hoehe);
  const [kampfgruppen, merkeGruppe] = useKampfgruppen(welt.partie, a.ich.staat);
  /** Brigaden, denen ein Klick oder Zug auf der Karte gerade gilt, und wie der Befehl gemeint ist */
  const hand: { ids: number[]; w: Marschwunsch } | null = (() => {
    if (!mein || ebene === "luft" || ebene === "see") return null;
    if (modus) return modus.art === "marsch" ? { ids: modus.brigaden.filter((n) => truppen[n]), w: wunschVon(modus) } : null;
    const ids = handwahl(tafel, a);
    return ids.length ? { ids, w: {} } : null;
  })();
  const zeigeWege = useCallback((l: Weg[]) => da?.globus.setzeVorschau(l), [da]);
  const zeigeSee = (zone: number) => {
    const z = k?.seezonen[zone];
    if (z) da?.globus.fliege(...z.mitte, Math.min(1.2, 0.25 + Math.sqrt(z.gross) * 0.009));
  };
  const schickeFlotten = async (ids: number[], auftrag: number, zone: number) => {
    if (zone < 0) welt.hinweis("Tippe auf das Meer oder auf einen Ort an der Küste.", false);
    else if ((await welt.tu({ typ: "see.auftrag", flotten: ids.slice(0, 200), auftrag, zone })).ok) setzeModus(null);
  };
  /** Zone oder Ziel für den Einsatz, der gerade geplant wird */
  const waehleOrt = (ort: number) => {
    if (modus?.art !== "einsatz" || !k || !s) return;
    if (ort < 0) return welt.hinweis("Tippe auf das Meer oder auf einen Ort an der Küste.", false);
    const schlag = modus.tafel.entwurf.art === E_SCHLAG;
    const ziel = schlag ? naechster(k, ort, zielorte(s, true), 40) : ort;
    if (schlag && !zielartenVon(s, ziel, true).length)
      return welt.hinweis("Dort ist kein lohnendes Ziel bekannt. Wähle eine Stadt, einen Flughafen oder eine Bahnlinie.", false);
    oeffne(mitOrt(s, modus.tafel, ziel));
  };
  // Jede Änderung am Plan lässt sich zurücknehmen, gleich in welcher Tafel sie geschah
  const lagebild = useRef<{ k: Karte; seiten: Uint8Array } | null>(null);
  lagebild.current = k && seiten ? { k, seiten } : null;
  useEffect(() => {
    planverlauf.leere();
    return welt.bezeuge((aktion, vorher) => lagebild.current && planverlauf.merke({ ...lagebild.current, a: vorher }, aktion));
  }, []);
  useEffect(() => {
    if (!inVariante) return;
    welt.umleitung = async (aktion) => {
      const [da, jetzt] = [lagebild.current, welt.lage.a];
      return da && jetzt ? befiehl({ ...da, a: jetzt }, aktion) : { ok: false, text: null };
    };
    return () => {
      welt.umleitung = null;
    };
  }, [inVariante]);
  const sucht = (b: number, l: number) => da?.globus.zelleBei(b, l) ?? null;
  /** Führt aus, was ein gezogener Griff bedeutet, und hält das gewählte Ziel im Blick */
  const versetze = async (x: Zug) => {
    if (!(await alsEins(x.befehle))) return false;
    setzeTafel((t) => {
      if (t?.art !== "planung" || t.ziel === undefined) return t;
      const wohin = nachher(x, t.ziel);
      return wohin === undefined ? t : { ...t, ziel: wohin };
    });
    return true;
  };
  const plane = () => {
    const l = plangruppen(a);
    if (!mein || !l.length) return welt.hinweis("Es gibt keine Armeen, für die sich planen lässt.", false);
    const gruppe = gruppeFuer(a, armeenIm(tafel, modus, a));
    const x = k && ausschnitt(k, a, l.find((g) => g.id === gruppe)?.armeen ?? []);
    oeffne({ art: "planung", gruppe });
    if (x) zeige(x.zelle, x.hoehe);
  };
  /** Tipp auf die Karte in der Planungsansicht, solange keine Frage offen ist */
  const tippePlan = (t: Planungstafel, { zelle, marke, gefecht, griff, rechts: rechtsDavon }: Tipp) => {
    if (!k || !seiten) return;
    setzeKarteLinks(rechtsDavon);
    const g = griff === null ? undefined : griffe[griff];
    if (g?.art === "grenze") return setzeModus({ art: "versetzen", griff: g });
    if (g) return setzeTafel({ ...t, ziel: g.art === "linie" ? (Object.values(g.linie.ziele)[0] as number) : g.zelle });
    const andere = (armee: number | undefined) => {
      const x = armee === undefined ? undefined : plangruppen(a).find((y) => y.armeen.includes(armee));
      if (x && x.id !== t.gruppe) setzeTafel(andereGruppe(t, x.id));
      return !!x;
    };
    if (marke?.seite === ICH && andere(truppen[marke.ids[0] as number]?.[T.armee])) return;
    const ort = gefecht ?? marke?.zelle ?? zelle;
    if (ort === null) return;
    const wer = armeenIm(t, null, a);
    const vorn = wer.filter((n) => armeen[n]?.auftrag === "front");
    const wem = seiten[besitzVon(k, a, ort)];
    if (wem === ICH || wem === FREUND) {
      const f = Object.values(a.fronten).find((x) => x.zellen.includes(ort));
      if (f && andere(f.wer[f.zellen.indexOf(ort)] || undefined)) return;
      const { ziel, ...ohne } = t;
      return setzeTafel(ohne);
    }
    if (vorn.length) return setzeModus({ art: "ziel", armeen: vorn, vorschau: ort });
    const wahl = waehleFront({ k, a, seiten }, [ort]);
    if (wahl) setzeModus({ art: "front", armeen: wer, wahl, dazu: true });
    else welt.hinweis("Diese Gruppe steht an keiner Front. Gib ihr zuerst eine.", false);
  };
  /** zeiger: mit der Maus gezeigt, dann stand die Vorschau schon am Mauszeiger */
  const antworte = async (zelle: number, zeiger = false) => {
    if (!modus || !k || !seiten || !s) return;
    let ok = false;
    switch (modus.art) {
      case "waehlen":
        return;
      case "front": {
        const wahl = waehleFront({ k, a, seiten }, [zelle]);
        if (wahl) setzeModus({ ...modus, wahl });
        else welt.hinweis("Dort verläuft keine Front. Tippe auf eine leuchtende Linie.", false);
        return;
      }
      case "grenze":
        ok = (await welt.tu({ typ: "front.grenze", armeen: modus.armeen, zelle })).ok;
        break;
      case "zeichnen":
        setzeModus({ ...modus, zuege: [...modus.zuege, [zelle]] });
        return;
      case "ziel":
        setzeModus({ ...modus, vorschau: zelle });
        return;
      case "eingreif":
        ok = (await welt.tu({ typ: "armee.eingreif", armee: modus.armeen[0] as number, anker: zelle })).ok;
        break;
      case "feuer":
        if (modus.plan) ok = (await welt.tu({ typ: "plan.setzen", armeen: modus.armeen, feuerort: zelle })).ok;
        else if (!beschiessbar({ k, a, seiten }, zelle))
          welt.hinweis("Feuer geht nur auf den Gegner oder auf ein Gefecht um eigenes Gebiet.", false);
        else if (!batterienUm({ k, a, seiten }, zelle).some((x) => modus.armeen.includes(x.id)))
          welt.hinweis("Keine Artillerie dieser Armeen reicht so weit.", false);
        else oeffne({ art: "feuer", zelle, armeen: modus.armeen });
        break;
      case "zange":
        ok = (await welt.tu({ typ: "plan.zange", armeen: modus.armeen, treff: zelle })).ok;
        if (ok && !plant) oeffne({ art: "plan", armeen: modus.armeen });
        break;
      case "marsch":
        if (modus.vorschau !== zelle && (!zeiger || modus.zusammen || modus.vorschau != null)) {
          setzeModus({ ...modus, vorschau: zelle });
          return;
        }
        ok = await marschiere(s, modus.brigaden, zelle, modus);
        if (ok && modus.dann) setzeModus({ ...modus, vorschau: null });
        // Beim Anhängen von Wegpunkten folgt oft gleich der nächste
        if (modus.dann) return;
        break;
      case "versetzen": {
        const x = ziehe({ k, a, seiten }, modus.griff, zelle, sucht);
        if (x.grund) return welt.hinweis(x.grund, false);
        ok = await versetze(x);
        break;
      }
      case "luftzone": {
        const zone = k.zone[zelle] as number;
        const text = `Auftrag über ${k.zonen[zone]?.name}.`;
        ok = (await welt.tu({ typ: "luft.auftrag", geschwader: modus.ids.slice(0, 200), auftrag: modus.auftrag, zone, ziel: -1 }, text)).ok;
        break;
      }
      case "flugplatz": {
        const plaetze = seiten.reduce<number[]>(
          (l, x, i) => (x === ICH || x === FREUND ? l.concat(flugplaetzeVon({ k, a, seiten }, i, modus.hub)) : l),
          [],
        );
        ok = (await welt.tu({ typ: "luft.verlegen", geschwader: modus.ids.slice(0, 200), ort: naechster(k, zelle, plaetze) })).ok;
        break;
      }
      case "abwehr": {
        const { stellung, zahl, typ } = modus;
        ok = (
          await welt.tu(
            stellung ? { typ: "abwehr.verlegen", stellung, zahl, ort: zelle } : { typ: "abwehr.aufstellen", art: typ, zahl, ort: zelle },
          )
        ).ok;
        break;
      }
      case "seezone": {
        const zone = k.seezone[zelle] as number;
        await schickeFlotten(modus.ids, modus.auftrag, zone === KEINE_SEE ? -1 : zone);
        return;
      }
      case "hafen": {
        const hafen = naechster(k, zelle, haefenVon({ k, a, seiten }, true));
        ok = (await welt.tu({ typ: "see.verlegen", flotten: modus.ids.slice(0, 200), hafen })).ok;
        break;
      }
      case "einsatz": {
        const { art } = modus.tafel.entwurf;
        const see = k.seezone[zelle] as number;
        waehleOrt(art === E_LUFT ? (k.zone[zelle] as number) : art === E_SEE ? (see === KEINE_SEE ? -1 : see) : zelle);
        return;
      }
      case "schlagziel":
        // Bahnlinien trifft man genau, Städte und Flughäfen dürfen etwas daneben liegen
        oeffne({ art: "schlag", zelle: naechster(k, zelle, zielorte({ k, a, seiten }), 40) });
        return;
      case "regionen":
        if (tafel?.art !== "frieden") return;
        setzeTafel({ ...tafel, v: schalteRegion({ k, a, seiten }, ichNr, tafel.mit, tafel.v, k.region[zelle] as number) });
        return;
      case "stuetzen":
        ok = (await welt.tu({ typ: "brigade.stuetzen", brigaden: modus.brigaden, ziel: zelle })).ok;
        break;
      case "reserve":
        ok = true;
        for (const armee of modus.armeen) {
          const text = `In Reserve nach ${wo(k, zelle)}.`;
          ok = (await welt.tu({ typ: "armee.auftrag", armee, auftrag: "reserve", anker: zelle, gegner: -1, abstand: 0 }, text)).ok && ok;
        }
    }
    if (ok) setzeModus(null);
  };
  const tippe = (t: Tipp) => {
    const { zelle, marke, gefecht, kessel: kesselNr, platz, schiffe, seezone, dazu, zeiger } = t;
    setzeEbenenAuf(false);
    if (plant && !modus) return tippePlan(plant, t);
    if (plant) setzeKarteLinks(t.rechts);
    const unsere = marke?.seite === ICH ? marke.ids : [];
    if (modus?.art === "waehlen") {
      if (!unsere.length) return;
      const da = new Set(modus.ids);
      const raus = unsere.every((n) => da.has(n));
      for (const n of unsere)
        if (raus) da.delete(n);
        else da.add(n);
      setzeModus({ art: "waehlen", ids: [...da] });
      return;
    }
    if (modus?.art === "seezone") {
      void schickeFlotten(modus.ids, modus.auftrag, schiffe?.zone ?? seezone);
      return;
    }
    if (modus?.art === "einsatz" && modus.tafel.entwurf.art === E_SEE) {
      waehleOrt(schiffe?.zone ?? seezone);
      return;
    }
    if (modus) {
      // Zeichen stehen auf kleinem Maßstab neben ihrer Zelle: Gemeint ist, was sie zeigen
      const ziel =
        "armeen" in modus && modus.art !== "ziel" && modus.art !== "feuer"
          ? zelle
          : (gefecht ?? marke?.zelle ?? platz?.zelle ?? (schiffe && schiffe.hafen >= 0 ? schiffe.hafen : zelle));
      if (ziel !== null) void antworte(ziel, zeiger);
      return;
    }
    if (ebene === "see") {
      const zone = schiffe?.zone ?? seezone;
      if (schiffe?.ids.length) oeffne({ art: "flotte", ids: schiffe.ids });
      else oeffne(zone < 0 || !mein ? null : { art: "seezone", zone });
      return;
    }
    if (ebene === "luft" && k) {
      const ort = platz?.zelle ?? zelle;
      if (platz?.ids.length) oeffne({ art: "geschwader", ids: platz.ids });
      else oeffne(ort === null || !mein ? null : { art: "zone", zone: k.zone[ort] as number });
      return;
    }
    if (dazu && unsere.length) {
      const da = new Set(handwahl(tafel, a));
      const raus = unsere.every((n) => da.has(n));
      for (const n of unsere)
        if (raus) da.delete(n);
        else da.add(n);
      oeffne(da.size ? { art: "truppen", ids: [...da] } : null);
    } else if (kesselNr !== null) oeffne({ art: "kessel", id: kesselNr });
    else if (gefecht !== null) oeffne({ art: "kampf", zelle: gefecht });
    else if (unsere.length) {
      // Noch einmal auf dasselbe Schild fächert den Stapel auf und wieder zu
      const vorher = tafel?.art === "truppen" ? tafel : null;
      const faechert = unsere.length > 1 && !!vorher && gleich(vorher.ids, unsere) && !vorher.stapel;
      oeffne({ art: "truppen", ids: unsere, ...(faechert ? { stapel: unsere } : {}) });
    }
    // Ohne Maus gibt es keine Vorschau am Zeiger, darum zeigt sie der erste Fingertipp
    else if (hand && !zeiger && tafel?.art === "truppen" && (marke?.zelle ?? zelle) !== null)
      setzeModus({ art: "marsch", brigaden: hand.ids, dann: false, vorschau: marke?.zelle ?? zelle });
    else if (marke) oeffne({ art: "ort", zelle: marke.zelle });
    // Zeichen für gewonnenes oder verlorenes Gelände führen zum Gefecht, das es entschied
    else if (zelle !== null && bewegt[zelle] && gefechtBei(a, zelle)) oeffne({ art: "gefecht", zelle });
    else oeffne(zelle === null ? null : { art: "ort", zelle });
  };
  const rechts = ({ zelle, marke, gefecht, dazu, alt }: Tipp) => {
    const ids = modus && "brigaden" in modus ? modus.brigaden : handwahl(tafel, a);
    const ziel = gefecht ?? marke?.zelle ?? zelle;
    if (ziel === null || !mein) return;
    // Ganze Armeen bekommen ein Ziel. Wer noch keine Front hat, bekommt erst die zu diesem Gegner.
    const ganze = ids.length ? [] : armeenIm(tafel, modus, a).filter((n) => armeen[n]);
    if (ganze.length && k && seiten) {
      const vorn = ganze.filter((n) => armeen[n]?.auftrag === "front");
      const wahl = vorn.length ? null : waehleFront({ k, a, seiten }, [ziel]);
      if (vorn.length) setzeModus({ art: "ziel", armeen: vorn, vorschau: ziel });
      else if (wahl) setzeModus({ art: "front", armeen: ganze, wahl, dazu: true });
      return;
    }
    if (!ids.length) {
      welt.hinweis("Wähle zuerst eine Armee oder eigene Verbände, dann befiehlt der Rechtsklick.", false);
      return;
    }
    const dann = dazu && ids.some((n) => (truppen[n]?.[T.ziel] ?? -1) >= 0);
    const feind = !!k && seiten?.[besitzVon(k, a, ziel)] === FEIND;
    if (s)
      void marschiere(s, ids, ziel, {
        ...hand?.w,
        ...(dann ? { dann } : {}),
        ...(alt && feind && ids.length > 1 ? { zusammen: true } : {}),
      });
  };
  /** Vom Schild zum Ziel gezogen: Unterwegs steht die Vorschau am Zeiger, Loslassen befiehlt */
  const zieheTruppen = (x: Schwebe | null, fertig: boolean) => {
    kurz.current?.zeige(fertig ? null : x, true);
    if (!fertig || !x || !hand || !s) return;
    // Auf dem eigenen Schild losgelassen heißt: doch nicht
    if (x.marke?.gewaehlt) return;
    void marschiere(s, hand.ids, x.zelle, hand.w).then((ok) => ok && modus && !haengtAn(modus) && setzeModus(null));
  };
  const rahme = (ids: number[]) => {
    if (modus?.art === "waehlen") setzeModus({ art: "waehlen", ids: [...new Set([...modus.ids, ...ids])] });
    else if (ids.length) oeffne({ art: "truppen", ids });
    else if (mein) welt.hinweis("In diesem Rahmen stehen keine eigenen Verbände.", false);
  };
  const zeichne = (zellen: number[]) => {
    if (!k || !seiten) return;
    if (modus?.art === "zeichnen") setzeModus({ ...modus, zuege: [...modus.zuege, zellen] });
    else if (modus?.art === "front") {
      const wahl = waehleFront({ k, a, seiten }, zellen);
      if (wahl) setzeModus({ ...modus, wahl });
      else welt.hinweis("Dort verläuft keine Front. Fahre an einer leuchtenden Linie entlang.", false);
    } else if (modus?.art === "grenze") void antworte(zellen.at(-1) as number);
  };
  const greife = (nr: number, zelle: number, fertig: boolean) => {
    if (!k || !seiten) return;
    if (plant && !modus) {
      // Zwischendurch kann eine neue Stunde die Griffe neu ordnen: Es gilt der, der zuerst gefasst war
      const g = gefasst.current ?? griffe[nr];
      gefasst.current = fertig ? null : (g ?? null);
      if (!g || zelle < 0) return setzeZug(null);
      const x = zug?.griff === g && zug.zelle === zelle ? zug : ziehe({ k, a, seiten }, g, zelle, sucht);
      if (!fertig) return setzeZug(x);
      if (x.grund) welt.hinweis(x.grund, false);
      if (x.grund || !x.befehle.length) return setzeZug(null);
      setzeZug(x);
      const kommt = welt.naechsterStand();
      void versetze(x)
        .then((ok) => (ok ? kommt : undefined))
        .then(() => setzeZug(null));
      return;
    }
    if (zelle < 0) return;
    if (modus?.art === "front" && modus.wahl) setzeModus({ ...modus, wahl: verschiebeEnde({ k, a, seiten }, modus.wahl, nr === 0, zelle) });
    else if (modus?.art === "grenze") {
      if (fertig) void antworte(zelle);
      else setzeModus({ ...modus, zelle });
    }
  };
  const beende = () => {
    if (modus?.art === "waehlen") oeffne(modus.ids.length ? { art: "truppen", ids: modus.ids } : null);
    else setzeModus(null);
  };
  const geheZu = (z: Ziel) => {
    if (!da) return;
    zu();
    if (z.art === "see") {
      zeigeSee(z.nr);
      if (modus?.art === "seezone") void schickeFlotten(modus.ids, modus.auftrag, z.nr);
      else if (modus?.art === "einsatz" && modus.tafel.entwurf.art === E_SEE) waehleOrt(z.nr);
      else if (modus) welt.hinweis("Gesucht ist ein Ort an Land.", false);
      else if (mein) oeffne({ art: "seezone", zone: z.nr });
      return;
    }
    let zelle: number | null;
    if (z.art === "staat") {
      da.globus.fliegeZuStaat(z.nr);
      const h = da.karte.staaten[z.nr]?.haupt ?? -1;
      zelle = h >= 0 ? h : null;
    } else {
      da.globus.fliege(z.b, z.l, 0.12);
      zelle = da.globus.zelleBei(z.b, z.l);
    }
    // Wer gerade ein Ziel sucht, wählt es auch über die Suche. So geht alles ohne Zeigen auf die Karte.
    if (modus && zelle !== null) void antworte(zelle);
    else oeffne(zelle === null ? null : { art: "ort", zelle });
  };

  // Escape nimmt eine Ebene zurück: erst die Frage, dann die Tafel oder Auswahl
  const zurueck = useRef(() => {});
  zurueck.current = () => {
    if (fenster) return;
    if (modus) beende();
    else if (vergangen !== null) setzeVergangen(null);
    else if (ebenenAuf) setzeEbenenAuf(false);
    else if (plant?.ziel !== undefined) {
      const { ziel, ...ohne } = plant;
      setzeTafel(ohne);
    } else if (tafel) oeffne(null);
  };
  const planeMitTaste = useRef(() => {});
  planeMitTaste.current = () => {
    if (fenster || modus || !mein) return;
    if (plant) oeffne(null);
    else plane();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key.toUpperCase() === "P" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.defaultPrevented && !schreibt(e)) {
        planeMitTaste.current();
        e.preventDefault();
      }
      if (e.key === "Escape" && !e.defaultPrevented && !(e.target as HTMLElement | null)?.closest?.("dialog")) zurueck.current();
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);

  const gesehen = useRef(0);
  const letzte = l.chat.filter((c) => c.von !== a.ich.id).at(-1)?.id ?? 0;
  if (fenster === "leute") gesehen.current = letzte;
  // Alte Nachrichten vom Verbindungsaufbau gelten als gelesen
  const erste = useRef(true);
  if (erste.current && l.chat.length) {
    erste.current = false;
    gesehen.current = letzte;
  }
  const neu = letzte > gesehen.current;
  const s: Steuerung | null =
    k && seiten
      ? {
          k,
          a,
          seiten,
          oeffne,
          frage: setzeModus,
          rat,
          blendeAus,
          besuch,
          zeige,
          zeigeStaat: (nr) => geheZu({ art: "staat", nr }),
          zeigeSee,
        }
      : null;
  // Beim Zielen gehört der Bildschirm der Karte
  const offen = !!tafel && !nurLeiste(tafel) && !!s && !modus;
  /** Unten liegt gerade eine Karte über dem Globus, dann weicht die Leiste */
  const karteUnten =
    blickt ||
    (modus?.art === "ziel" && modus.vorschau !== null) ||
    (modus?.art === "marsch" && modus.vorschau != null) ||
    (modus?.art === "front" && !!modus.wahl) ||
    (modus?.art === "zeichnen" && modus.zuege.length > 0);
  const inhalt = (x: Steuerung, t: Tafel): ReactNode => {
    switch (t.art) {
      case "ort":
        return <Ort s={x} zelle={t.zelle} />;
      case "armee":
        return <Armee key={t.id} s={x} id={t.id} />;
      case "gruppe":
        return <Gruppe key={t.id} s={x} id={t.id} />;
      case "auswahl":
        return <Auswahl s={x} ids={t.ids} ziel={t.ziel} />;
      case "gefechte":
        return <Gefechtsliste s={x} t={t} breit={breit} />;
      case "gefecht":
        return <Gefecht key={`${t.zelle}/${t.id ?? 0}`} s={x} zelle={t.zelle} id={t.id} />;
      case "feuer":
        return <Feuertafel key={`${t.zelle}/${t.armeen.join()}`} s={x} zelle={t.zelle} armeen={t.armeen} />;
      case "kessel":
        return <KesselTafel key={t.id} s={x} id={t.id} />;
      case "operation":
        return <OperationsTafel key={t.id} s={x} id={t.id} phase={t.phase} />;
      case "einsatz":
        return <EinsatzTafel key={`${t.operation}/${t.einsatz}`} s={x} t={t} />;
      case "auswertung":
        return <Auswertung key={t.id} s={x} id={t.id} />;
      case "plan":
        return <Plan key={t.armeen.join()} s={x} armeen={t.armeen} />;
      case "heer":
        return <Heer s={x} />;
      case "luft":
        return <Luft s={x} />;
      case "zone":
        return <Zone key={t.zone} s={x} zone={t.zone} />;
      case "geschwader":
        return <GeschwaderTafel key={t.ids.join()} s={x} ids={t.ids} />;
      case "batterie":
        return <Batterie key={t.id} s={x} id={t.id} />;
      case "schlag":
        return <Schlagplan key={t.zelle} s={x} zelle={t.zelle} />;
      case "see":
        return <See s={x} />;
      case "seezone":
        return <SeezoneTafel key={t.zone} s={x} zone={t.zone} />;
      case "flotte":
        return <FlottenTafel key={t.ids.join()} s={x} ids={t.ids} />;
      case "ruestung":
        return <Ruestung s={x} />;
      case "aussen":
        return <Aussen key={t.teil} s={x} start={t.teil} />;
      case "frieden":
        return <Frieden key={`${t.mit}/${t.angebot ?? 0}`} s={x} mit={t.mit} v={t.v} angebot={t.angebot} />;
      case "meldungen":
        return <Meldungen s={x} />;
      case "lage":
        return <Lagebericht s={x} />;
      case "armeen":
      case "planung":
      case "truppen":
      case "kampf":
        return null;
    }
  };
  const tafelTitel = tafel ? { ...Object.fromEntries(TAFELN), ...TITEL }[tafel.art] : undefined;
  const angebote = a.angebote.filter((g) => g.an === ichNr).length + drohungenGegen(a, ichNr);

  return (
    <div className={`spiel${karteLinks ? " karte-links" : ""}`}>
      <Suspense fallback={<div className="globus" />}>
        <GlobusBild
          ebene={ebene}
          zelle={tafel?.art === "ort" || tafel?.art === "schlag" || tafel?.art === "feuer" ? tafel.zelle : null}
          fuehrung={fuehrung}
          seiten={seiten}
          besitz={vorschau?.besitz ?? frueher ?? besitz}
          recht={vorschau?.recht ?? recht}
          trupps={frueher ? NICHTS : trupps}
          pfeile={frueher ? NICHTS : pfeile}
          wahl={wahl}
          gefechte={frueher ? NICHTS : gefechte}
          wechsel={frueher ? NICHTS : wechsel}
          bewegung={frueher ? RUHT : bewegung}
          kessel={frueher ? NICHTS : kessel}
          atomorte={atomorte}
          wege={frueher ? NICHTS : wege}
          plan={frueher ? null : plan}
          zeichnen={modus?.art === "front" || modus?.art === "grenze" || modus?.art === "zeichnen"}
          rahmen={modus?.art === "waehlen"}
          versorgung={versorgung}
          vorhersage={vorhersage}
          luft={luft}
          see={see}
          ruhig={ruhig}
          links={offen && breit ? 384 : 0}
          unten={(offen && !breit) || plant ? Math.round(innerHeight * 0.46) : 0}
          zielt={!!hand}
          tun={{ tippe, rechts, rahme, zeichne, griff: greife, zieheTruppen, schwebe: (x) => kurz.current?.zeige(x) }}
          fertig={setzeDa}
        />
      </Suspense>
      {k && seiten && !zug && (!modus || (hand && !karteUnten)) && (
        <Kurzinfo ref={kurz} k={k} a={a} seiten={seiten} hand={hand} fragt={!!modus} zeigeWege={zeigeWege} />
      )}
      <header className="kopf">
        <div className="zeit">
          <Uhr l={l} />
          <Tempo a={a} server={server} />
        </div>
        <div className="leiste">
          {mein && (
            <button type="button" className="mein" onClick={() => geheZu({ art: "staat", nr: ichNr })}>
              {mein.name}
            </button>
          )}
          <nav aria-label="Menü">
            <button type="button" className="rund" aria-label="Suche" disabled={!da} onClick={() => setzeFenster("suche")}>
              <Zeichen n="suche" />
            </button>
            {!PROBE && !lehre && (
              <button
                type="button"
                className="rund"
                aria-label={neu ? "Leute, neue Nachricht" : "Leute"}
                onClick={() => setzeFenster("leute")}
              >
                <Zeichen n="leute" />
                {neu && <b />}
              </button>
            )}
            <button type="button" className="rund" aria-label="Einstellungen" onClick={() => setzeFenster("einstellungen")}>
              <Zeichen n="regler" />
            </button>
          </nav>
        </div>
      </header>
      <Hinweise l={l} band={s && <Warnband s={s} zeige={() => oeffne({ art: "aussen", teil: "dienste" })} />} />
      {lehre && s && (
        <Suspense>
          <Einfuehrung
            blick={{ k: s.k, a, seiten: s.seiten, tafel, modus, ebene, laeuft: !server.pausiert }}
            zeige={zeige}
            zurueck={beende}
            lehre={lehre}
          />
        </Suspense>
      )}
      {modus && lehre ? null : modus ? (
        <div className="aufforderung frage-karte" role="status">
          <span>{frageText(modus)}</span>
          <button type="button" className="textknopf" onClick={beende}>
            {modus.art === "waehlen" || modus.art === "regionen" || (modus.art === "marsch" && modus.dann) || modus.art === "ziel"
              ? "Fertig"
              : "Abbrechen"}
          </button>
        </div>
      ) : (
        da && !mein && tafel === null && <p className="aufforderung">Tippe auf einen Staat und übernimm ihn</p>
      )}
      {s && mein && plant && <Planung s={s} t={plant} echt={echt} lohnlage={lohnlage} zug={zug} ruht={!!modus} />}
      {s && mein && !plant && (
        <div className={`unten${offen ? " verdeckt" : ""}${karteUnten ? " weicht" : ""}`}>
          <Armeeleiste
            s={s}
            wahl={armeenIm(tafel, modus, a)}
            befiehlt={!modus && tafel?.art === "armeen"}
            oben={
              modus ? null : tafel?.art === "truppen" && hand ? (
                <Truppenleiste s={s} ids={hand.ids} stapel={tafel.stapel} gruppen={kampfgruppen} merke={merkeGruppe} />
              ) : (tafel?.art === "kampf" || tafel?.art === "gefechte") && tafel.zelle !== undefined ? (
                <Kampfleiste key={tafel.zelle} s={s} zelle={tafel.zelle} />
              ) : null
            }
            vorn={
              <>
                <button type="button" className="planenknopf" aria-keyshortcuts="P" onClick={plane}>
                  <Zeichen n="planen" />
                  Planen
                  <i className="taste">P</i>
                </button>
                <Gefechtszaehler s={s} tafel={tafel} />
              </>
            }
            neben={<Gruppenknoepfe s={s} ids={hand?.ids ?? []} gruppen={kampfgruppen} merke={merkeGruppe} />}
            zu={leisteZu}
            setzeZu={(x) => {
              setzeLeisteZu(x);
              merke("leiste", x ? "zu" : "auf");
            }}
          />
        </div>
      )}
      <div className={`ebenenblock${ebenenAuf ? " auf" : ""}${karteUnten ? " weicht" : ""}`} id="ebenen">
        <Legende ebene={ebene} seiten={seiten} krieg={!!seiten?.includes(FEIND)} a={a} />
        {ebene === "staaten" && seiten?.includes(FEIND) && RUECKBLICKE.length > 1 && (
          <fieldset className="rueckblick">
            <legend>Vormarsch und Verluste der letzten</legend>
            {RUECKBLICKE.map((h) => (
              <label key={h}>
                <input
                  type="radio"
                  name="rueckblick"
                  checked={rueckblick === h}
                  onChange={() => {
                    setzeRueckblick(h);
                    merke("rueckblick", String(h));
                  }}
                />
                {h === 24 ? "24 Stunden" : `${Math.round(h / 24)} Tage`}
              </label>
            ))}
            {Object.keys(bewegt).length > 0 && (
              <button
                type="button"
                className="textknopf"
                onClick={() => {
                  oeffne(null);
                  setzeVergangen(spiel.angriff.rueckblickStunden);
                }}
              >
                Abspielen
              </button>
            )}
          </fieldset>
        )}
        <div className="ebenen" role="radiogroup" aria-label="Kartenebene">
          {EBENEN.filter(([x]) => mein || !["nachschub", "luft", "see"].includes(x)).map(([x, n]) => (
            // biome-ignore lint/a11y/useSemanticElements: Knöpfe mit Radiorolle, damit sie sich wie eine Leiste gestalten lassen
            <button
              key={x}
              type="button"
              role="radio"
              aria-checked={x === ebene}
              onClick={() => {
                setzeEbene(x);
                if (eigene && x !== eigene) oeffne(null);
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      {!plant && (
        <nav className={`tafeln${offen ? " verdeckt" : ""}`} aria-label="Führung">
          <button
            type="button"
            className="nur-schmal"
            aria-expanded={ebenenAuf}
            aria-controls="ebenen"
            onClick={() => setzeEbenenAuf(!ebenenAuf)}
          >
            <Zeichen n="ebenen" />
            Karte
          </button>
          {TAFELN.filter(([x]) => mein || x === "aussen").map(([x, n]) => {
            // Am Handy ist kein Platz für zwei Einträge, dort schaltet die Tafel zwischen Luft und See um
            if (x === "see" && !breit) return null;
            const beide = x === "luft" && !breit;
            const hier = !modus && (eigene === x || (beide && eigene === "see"));
            const zahl = x === "meldungen" ? ungelesen : x === "aussen" ? angebote : x === "heer" ? rat.length : 0;
            return (
              <button
                key={x}
                type="button"
                aria-pressed={tafel?.art === x || hier}
                aria-label={
                  beide
                    ? "Luft und See"
                    : !zahl
                      ? n
                      : x === "heer"
                        ? `${n}, ${zahl === 1 ? "1 Vorschlag" : `${zahl} Vorschläge`}`
                        : `${n}, ${zahl} neu`
                }
                onClick={() => oeffne(tafel?.art === x ? null : { art: x })}
              >
                <Zeichen n={x} />
                <span className="lang">{n}</span>
                <span className="kurz">{x === "aussen" ? "Außen" : x === "meldungen" ? "Neues" : beide ? "Luft, See" : n}</span>
                {zahl > 0 && <b className={x === "heer" ? "ziffern ruhig" : "ziffern"}>{zahl > 99 ? "99+" : zahl}</b>}
              </button>
            );
          })}
        </nav>
      )}
      {breit && (
        <div className="zoom">
          <button
            type="button"
            className="rund"
            aria-label="Karte"
            aria-expanded={ebenenAuf}
            aria-controls="ebenen"
            onClick={() => setzeEbenenAuf(!ebenenAuf)}
          >
            <Zeichen n="ebenen" />
          </button>
          <button type="button" className="rund" aria-label="Näher" onClick={() => da?.globus.zoome(0.7)}>
            <Zeichen n="plus" />
          </button>
          <button type="button" className="rund" aria-label="Weiter weg" onClick={() => da?.globus.zoome(1.4)}>
            <Zeichen n="minus" />
          </button>
        </div>
      )}
      {offen && s && tafel && (
        <aside className="auskunft" aria-label={tafelTitel}>
          {inhalt(s, tafel)}
        </aside>
      )}
      {blickt && (
        <Rueckblick
          a={a}
          hoechstens={spiel.angriff.rueckblickStunden}
          vor={vergangen}
          setze={setzeVergangen}
          zu={() => setzeVergangen(null)}
        />
      )}
      {s && modus?.art === "marsch" && modus.vorschau != null && <Marschkarte s={s} m={modus} setze={setzeModus} zeigeWege={zeigeWege} />}
      {s && modus?.art === "ziel" && modus.vorschau !== null && (
        <Zielkarte
          key={modus.vorschau}
          s={s}
          armeen={modus.armeen}
          zelle={modus.vorschau}
          see={!!modus.see}
          fertig={(voll) => {
            setzeModus(voll || plant ? null : { ...modus, vorschau: null });
            if (plant && modus.vorschau !== null) setzeTafel({ ...plant, ziel: modus.vorschau });
          }}
        />
      )}
      {s && modus?.art === "front" && <Frontkarte s={s} m={modus} setze={setzeModus} />}
      {s && modus?.art === "zeichnen" && <Zeichenkarte s={s} m={modus} setze={setzeModus} />}
      {s && a.welt.ausgang === "atomkrieg" && (
        <Schlussbild
          s={s}
          knopf={PROBE ? "Neue Partie" : "Zu meinen Partien"}
          weiter={PROBE ? () => sende("neu", { atom: true }) : zurListe}
        />
      )}
      {fenster === "suche" && da && <Suche karte={da.karte} waehle={geheZu} zu={zu} />}
      {fenster === "leute" && (
        <Leute a={a} server={server} karte={k ?? null} geheZu={(id) => k && geheZu({ art: "staat", nr: staatNr(k, id) })} zu={zu} />
      )}
      {fenster === "einstellungen" && (
        <Einstellungen
          a={a}
          server={server}
          karte={k ?? null}
          ruhig={ruhig}
          setzeRuhig={(x) => {
            setzeRuhig(x ? "1" : "0");
            merke("ruhig", x ? "1" : "0");
          }}
          zurListe={zurListe}
          lerne={lerne}
          lehre={lehre}
          zu={zu}
        />
      )}
    </div>
  );
}
