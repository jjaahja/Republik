/**
 * Weltlage: alle Stellschrauben des Spiels.
 *
 * Werte hier ändern genügt, anderer Code muss nicht angefasst werden.
 *
 * Wann wirkt ein Wert?
 *   [sofort]        auch in der laufenden Partie, nach dem nächsten Deploy
 *   [neue Partie]   nur beim Anlegen einer Partie
 *
 * Raten gelten pro Spieltag oder Spielstunde, nie pro echter Zeit. Hinter "erlaubt" steht der geprüfte Bereich.
 * Die Datei wird beim Start und in den Tests geprüft. Bei einem Fehler startet nichts, und die Meldung nennt den Wert.
 */
export const spiel = {
  zeit: {
    start: "2026-01-01", //             Erster Spieltag, Format JJJJ-MM-TT [neue Partie]
    spieltageProStunde: 1, //           1 = eine echte Stunde ist ein Spieltag, erlaubt 0.1 bis 24 [sofort]
    nachholStundenProPaket: 500, //     nach einem Ausfall so viele Spielstunden am Stück, erlaubt 1 bis 5000 [sofort]
  },

  staaten: {
    spielerJeStaat: 1, //               so viele dürfen sich einen Staat teilen, erlaubt 1 bis 10 [sofort]
  },

  grenzen: {
    aktionenProSekunde: 5, //           je Spieler, erlaubt 1 bis 50 [sofort]
    aktionenStoss: 20, //               kurzzeitig erlaubt, erlaubt 1 bis 200 [sofort]
    chatZeichen: 400, //                erlaubt 20 bis 2000 [sofort]
    chatBehalten: 300, //               Nachrichten im Verlauf, erlaubt 20 bis 5000 [sofort]
    hoechstensSpieler: 60, //           erlaubt 1 bis 200 [sofort]
    sicherungenBehalten: 14, //         tägliche Sicherungen, erlaubt 1 bis 60 [sofort]
    sendenProSekunde: 2, //             Aktualisierungen an jeden Browser, erlaubt 0.2 bis 10 [sofort]
    warnungAbSchreibanteil: 0.8, //     Warnung an die Spielleitung ab diesem Anteil des Tageslimits, erlaubt 0.1 bis 1 [sofort]
  },
};

export type SpielConfig = typeof spiel;
