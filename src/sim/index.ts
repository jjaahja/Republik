/**
 * Die Simulation. Kennt weder Cloudflare noch echte Zeit: Ein Tick ist genau eine Spielstunde,
 * wann er fällig ist, entscheidet der Server. Gleicher Startwert und gleiche Befehle ergeben denselben Zustand.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { verlangeGueltigeConfig } from "./config-pruefung.ts";

export type { Aktion };
/** Verständliche Ablehnung für Spielende. Alles andere gilt als Programmfehler. */
export class Spielfehler extends Error {}

export interface Spieler {
  id: string;
  name: string;
  /** Kürzel des geführten Staats */
  staat: string | null;
  /** Zuletzt ausgeführte Aktions-IDs, damit jede nur einmal wirkt */
  aktionen: string[];
}
export interface Zustand {
  version: number;
  seed: number;
  /** Erster Spieltag, JJJJ-MM-TT */
  start: string;
  /** Vergangene Spielstunden */
  stunde: number;
  zaehler: number;
  spieler: Record<string, Spieler>;
}
export type SystemAktion = { typ: "beitreten"; name: string } | { typ: "entfernen"; id: string };

/** Was eine Person über die Partie wissen darf. */
export interface Ansicht {
  zeit: { start: string; stunde: number };
  ich: { id: string; name: string; staat: string | null };
  spieler: { id: string; name: string; staat: string | null }[];
  regeln: { spielerJeStaat: number };
}

export const SCHEMA = 1;
/** Bringt alte Spielstände auf den heutigen Aufbau. Jede Änderung an `Zustand` braucht hier einen Schritt. */
export function migriere(roh: unknown): Zustand {
  const z = roh as Zustand;
  if (!z || typeof z !== "object" || !Number.isInteger(z.version) || !Number.isInteger(z.stunde) || !z.spieler)
    throw new Spielfehler("Das ist kein Spielstand von Weltlage.");
  if (z.version > SCHEMA) throw new Spielfehler("Dieser Spielstand stammt aus einer neueren Version.");
  return z;
}

export function erstelleSim(config: SpielConfig, staaten: readonly { id: string; name: string }[]) {
  const c = verlangeGueltigeConfig(config);
  const name = new Map(staaten.map((s) => [s.id, s.name]));

  function sicht(z: Zustand, id: string): Ansicht {
    const s = z.spieler[id];
    if (!s) throw new Spielfehler("Unbekannter Spieler.");
    return {
      zeit: { start: z.start, stunde: z.stunde },
      ich: { id: s.id, name: s.name, staat: s.staat },
      spieler: Object.values(z.spieler).map((x) => ({ id: x.id, name: x.name, staat: x.staat })),
      regeln: { spielerJeStaat: c.staaten.spielerJeStaat },
    };
  }

  return {
    neueWelt: (o: { seed: number }): Zustand => ({
      version: SCHEMA,
      seed: o.seed >>> 0,
      start: c.zeit.start,
      stunde: 0,
      zaehler: 0,
      spieler: {},
    }),
    /** Eine Spielstunde weiter. */
    tick(z: Zustand) {
      z.stunde++;
    },
    applyAction(z: Zustand, spieler: string, a: Aktion): string | undefined {
      const s = z.spieler[spieler];
      if (!s) throw new Spielfehler("Unbekannter Spieler.");
      switch (a.typ) {
        case "staat": {
          if (a.staat !== null) {
            const n = name.get(a.staat);
            if (!n) throw new Spielfehler("Diesen Staat gibt es nicht.");
            const andere = Object.values(z.spieler).filter((x) => x.staat === a.staat && x !== s);
            if (andere.length >= c.staaten.spielerJeStaat)
              throw new Spielfehler(`${n} ist schon vergeben, an ${andere.map((x) => x.name).join(" und ")}.`);
          }
          s.staat = a.staat;
          return undefined;
        }
      }
    },
    applySystem(z: Zustand, a: SystemAktion): string | undefined {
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
    viewFor: sicht,
  };
}
