/**
 * Die Simulation. Kennt weder Cloudflare noch echte Zeit: Ein Tick ist genau eine Spielstunde,
 * wann er fällig ist, entscheidet der Server. Gleicher Startwert und gleiche Befehle ergeben denselben Zustand.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Karte } from "../shared/karte.ts";
import { WEITER } from "../shared/regeln.ts";
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { drohkosten, eskalationsstunde, hebeEskalation, leiterstab } from "./abschreckung.ts";
import { diensttag } from "./dienste.ts";
import { dienststab } from "./dienststab.ts";
import { buendele } from "./schwerpunkt.ts";
import { satellitentag } from "./satelliten.ts";
import { merke } from "./aufklaerung.ts";
import { Spielfehler } from "./basis.ts";
import { fuehreAus, vonHand } from "./befehle.ts";
import { verlangeGueltigeConfig } from "./config-pruefung.ts";
import { fristen, kapitulationen } from "./diplomatie.ts";
import { ordne } from "./front.ts";
import { fuehreAusbrueche, kesseltag } from "./kessel.ts";
import { lenkeFeuer } from "./kifeuer.ts";
import { denke } from "./ki.ts";
import { baueRahmen, Lage, OFFEN } from "./lage.ts";
import { stadttag } from "./kampfweise.ts";
import { baueStellungen, bewegeUndKaempfe } from "./kampf.ts";
import { frischeAuf, versorge } from "./nachschub.ts";
import { plane } from "./operation.ts";
import { bilanzfehler, tagesarbeit } from "./ruestung.ts";
import { fliege, repariere } from "./fernwaffen.ts";
import { luftkrieg } from "./luft.ts";
import { hebeIndustrie, industriestab, industrietag } from "./industrie.ts";
import { besatzungstag } from "./besatzung.ts";
import { hebePolitik, rueckhaltstag } from "./rueckhalt.ts";
import { hebeLuft } from "./luftstart.ts";
import { luftstab } from "./luftstab.ts";
import { angebunden } from "./nachschub.ts";
import { pflegeKoepfe } from "./landung.ts";
import { fahreFlotten, seekrieg } from "./see.ts";
import { seestab } from "./seestab.ts";
import { hebeSee } from "./seestart.ts";
import { handelstag, zaehleDurchfahrt } from "./seewege.ts";
import { sicht } from "./sicht.ts";
import { neueWelt } from "./start.ts";
import { hebeFronten } from "./frontstart.ts";
import { raeumeFronten } from "./frontlinie.ts";
import { hebeFuehrung } from "./generaele.ts";
import { pruefeRegeln, rueckeWeiter } from "./regeln.ts";
import { schliesseBerichte } from "./bericht.ts";
import { fuehreOperationen } from "./unternehmen.ts";
import { entpacke, packe, SCHEMA, type Spielart, type Vorrat, type Zustand } from "./zustand.ts";

export type { Aktion };
export type { Ansicht, ArmeeSicht, Fremde, HeerSicht, Operationssicht, Partnersicht } from "./sicht.ts";
export { G, type Kampf, T, type Truppe } from "./sichtfelder.ts";
export type { DienstSicht, NetzSicht } from "./dienstsicht.ts";
export type { Stand } from "./wertung.ts";
export type { Verlaufsicht } from "./verlaufsicht.ts";
export type {
  Angebot,
  Bataillone,
  Bund,
  Drohung,
  Krieg,
  Material,
  Meldung,
  Spieler,
  Spielart,
  Vorlage,
  Vorrat,
  Zustand,
} from "./zustand.ts";
export { SCHEMA, Spielfehler };
export type SystemAktion = { typ: "beitreten"; name: string } | { typ: "entfernen"; id: string };

export function erstelleSim(config: SpielConfig, karte: Karte, heere: Record<string, Streitkraft>) {
  const c = verlangeGueltigeConfig(config);
  const r = baueRahmen(c, karte, heere);
  /** Übersicht zum zuletzt benutzten Spielstand, bis sich etwas ändert */
  let merk: { z: Zustand; l: Lage } | null = null;
  const lage = (z: Zustand) => {
    if (merk?.z !== z) merk = { z, l: new Lage(r, z) };
    return merk.l;
  };

  function tick(z: Zustand) {
    if (z.stunde >= z.ende) return;
    merk = null;
    z.stunde++;
    const l = new Lage(r, z);
    const t = z.stunde;
    fristen(l);
    eskalationsstunde(l);
    if (z.stunde >= z.ende) return;
    fuehreOperationen(l);
    for (const a of z.armeen) {
      if (a.regeln.length && (t + a.id) % c.armee.befehlAlleStunden === 0) pruefeRegeln(l, a);
      if (a.danach === WEITER && (t + a.id) % 24 === 0) rueckeWeiter(l, a);
      plane(l, a);
      if ((t + a.id) % (l.imKrieg[a.staat] ? c.armee.befehlAlleStunden : 24) === 0) ordne(l, a);
    }
    fuehreAusbrueche(l);
    bewegeUndKaempfe(l);
    fliege(l);
    fahreFlotten(l);
    if (t % c.luft.alleStunden === 0) luftkrieg(l);
    // Versetzt zum Luftkrieg und zu den Stunden, in denen die größten Heere versorgt werden
    if ((t + 1) % c.see.alleStunden === 0) seekrieg(l);
    // Versetzt über den Tag, damit keine Spielstunde viel teurer ist als die anderen
    for (let s = 0; s < l.S; s++) {
      if ((t + (r.takt[s] as number)) % c.nachschub.alleStunden === 0) {
        versorge(l, s);
        if (l.imKrieg[s] || vonHand(l, s) || z.ultimaten.length) merke(l, s);
      }
      if (l.imKrieg[s] && (t + (r.takt[s] as number)) % c.ki.feuerAlleStunden === 0) lenkeFeuer(l, s);
      if ((t + (r.takt[s] as number)) % 24 === 0) {
        rueckhaltstag(l, s);
        drohkosten(l, s);
        satellitentag(l, s);
        diensttag(l, s);
        dienststab(l, s);
        handelstag(l, s);
        industrietag(l, s);
        tagesarbeit(l, s);
        frischeAuf(l, s);
        luftstab(l, s);
        seestab(l, s);
        kesseltag(l, s);
        denke(l, s);
        buendele(l, s);
        industriestab(l, s, vonHand(l, s));
        leiterstab(l, s);
      }
    }
    if (t % 24 === 0) {
      raeumeFronten(l);
      schliesseBerichte(l);
      stadttag(l);
      baueStellungen(l);
      repariere(l);
      zaehleDurchfahrt(l);
      pflegeKoepfe(l, (s) =>
        angebunden(
          l,
          s,
          r.netz.depots.filter((d) => l.darf(s, d) === OFFEN),
        ),
      );
      // Die Karte zeigt sie nur kurz, der Stab merkt sie sich länger
      const merken = Math.max(c.see.meldenStunden, c.ki.seeRueckzugTage * 24);
      z.versenkungen = z.versenkungen.filter((x) => t - x[1] < merken);
      z.bewegt = z.bewegt.filter((x) => t - x[1] < c.angriff.rueckblickStunden);
      kapitulationen(l);
      besatzungstag(l);
    }
    l.raeumeAuf();
    l.bewahre();
    // Ohne Verluste stimmen alle Nummern noch, dann nutzt die Sicht dieselbe Übersicht weiter
    if (!l.tot.size) merk = { z, l };
  }

  return {
    rahmen: r,
    neueWelt: (o: { seed: number; art?: Spielart; atom?: boolean }): Zustand => neueWelt(r, o),
    /** Eine Spielstunde weiter. Nach dem Ende der Partie passiert nichts mehr. */
    tick,
    applyAction(z: Zustand, spieler: string, a: Aktion): string | undefined {
      const s = z.spieler[spieler];
      if (!s) throw new Spielfehler("Unbekannter Spieler.");
      const l = lage(z);
      merk = null;
      return fuehreAus(l, s, a);
    },
    applySystem(z: Zustand, a: SystemAktion): string | undefined {
      merk = null;
      switch (a.typ) {
        case "beitreten": {
          const l = Object.values(z.spieler);
          if (l.length >= c.grenzen.hoechstensSpieler) throw new Spielfehler("Diese Partie ist voll.");
          if (l.some((x) => x.name.toLocaleLowerCase("de") === a.name.toLocaleLowerCase("de")))
            throw new Spielfehler("Diesen Namen gibt es schon.");
          const id = `s${++z.zaehler}`;
          z.spieler[id] = { id, name: a.name, staat: null, aktionen: [] };
          return id;
        }
        case "entfernen":
          delete z.spieler[a.id];
          return undefined;
      }
    },
    /** Einziger Weg, auf dem Spieldaten den Server verlassen. */
    viewFor: (z: Zustand, id: string) => sicht(lage(z), id),
    packe: (z: Zustand) => packe(z, karte.kontrolle, r.recht),
    /** Liest einen gespeicherten Stand, auch aus früheren Versionen */
    entpacke: (text: string): Zustand =>
      entpacke(
        JSON.parse(text),
        karte.kontrolle,
        r.recht,
        (alt) => neueWelt(r, { seed: alt.seed, alt }),
        (z) => hebeLuft(r, z),
        (z) => hebeSee(r, z),
        (z) => hebeIndustrie(r, z),
        (z) => hebePolitik(r, z),
        (z) => hebeEskalation(r, z),
        (z) => hebeFronten(r, z),
        hebeFuehrung,
      ),
    /** Abweichung der Materialbilanz je Staat, muss immer null sein */
    bilanz: (z: Zustand): Vorrat[] => {
      const l = lage(z);
      return z.staaten.map((_, s) => bilanzfehler(l, s));
    },
  };
}
export type Sim = ReturnType<typeof erstelleSim>;
