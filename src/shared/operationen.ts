/** Operation: mehrere Armeen, die in Phasen angreifen. Server und Oberfläche lesen dieselben Nummern. */
/** Eine Phase beginnt … */
/** … so viele Stunden nach dem Start der Operation */
export const P_START = 0;
/** … so viele Stunden nach dem Beginn der vorigen */
export const P_STUNDEN = 1;
/** … wenn die vorige so viel Prozent ihrer Ziele genommen hat */
export const P_ZIELE = 2;
/** … erst auf Befehl */
export const P_BEFEHL = 3;

/** Bleibt eine Phase stecken: Die späteren warten, sie beginnen trotzdem, oder alles hält an */
export const S_WARTEN = 0;
export const S_TROTZDEM = 1;
export const S_ANHALTEN = 2;

export interface Phase {
  /** Art und Wert. Die erste Phase beginnt immer mit der Operation. */
  beginn: [number, number];
  armeen: number[];
  /** Spielstunde des Beginns, sonst -1 */
  ab: number;
  /** Genommene Ziele in Prozent. -1: Diese Phase hat keine, sie fesselt nur. */
  stand: number;
  /** Spielstunde, in der alles genommen war, sonst -1 */
  fertig: number;
  /** Zuletzt Gelände genommen oder noch in der Vorbereitung */
  zuletzt: number;
  /** Seit dieser Spielstunde geht es nicht mehr voran, sonst -1 */
  steckt: number;
}
/** Was eine Armee in einer beendeten Operation erreicht hat */
export interface Anteil {
  name: string;
  staat: number;
  phase: number;
  /** Genommene Ziele in Prozent, -1 ohne eigenes Ziel */
  stand: number;
}
export interface Operation {
  id: number;
  /** Wer sie anlegt, führt sie */
  staat: number;
  name: string;
  /** Was geschieht, wenn eine Phase steckt */
  steckt: number;
  phasen: Phase[];
  /** Spielstunde des Starts, -1 in der Planung. Kann in der Zukunft liegen. */
  seit: number;
  /** Angehalten seit dieser Spielstunde, sonst -1 */
  halt: number;
  /** Beendet in dieser Spielstunde, sonst -1 */
  bis: number;
  /** Verbündete: Staat, 0 eingeladen oder 1 dabei, und seit welcher Spielstunde */
  gaeste: [number, number, number][];
  /** Summe aus den Berichten der Armeen: genommene und verlorene Zellen, eigene Verluste, Verluste des Gegners */
  summe: [number, number, number, number];
  /** Erst am Ende gefüllt */
  anteile: Anteil[];
}
/** Steht noch auf dem Papier oder läuft */
export const offen = (o: Pick<Operation, "bis">) => o.bis < 0;
/** Phase ab 1, in der eine Armee gerade steht, 0 ohne Operation */
export function phaseVon(l: Readonly<Record<string, Pick<Operation, "bis" | "phasen">>>, armee: number): number {
  for (const o of Object.values(l)) {
    const nr = offen(o) ? o.phasen.findIndex((p) => p.armeen.includes(armee)) : -1;
    if (nr >= 0) return nr + 1;
  }
  return 0;
}
/** Worauf eine Phase wartet, in Worten */
export const wartet = (nr: number, [art, wert]: readonly [number, number]): string =>
  nr === 0 || (art === P_START && !wert)
    ? "Mit dem Start der Operation"
    : art === P_START
      ? `${wert} Stunden nach dem Start`
      : art === P_STUNDEN
        ? `${wert} Stunden nach Phase ${nr}`
        : art === P_ZIELE
          ? `Wenn Phase ${nr} ${wert} % genommen hat`
          : "Erst auf deinen Befehl";
