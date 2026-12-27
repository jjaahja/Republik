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
    spieltageProStunde: 1, //           Dauerwelt: 1 = eine echte Stunde ist ein Spieltag, erlaubt 0.1 bis 24 [sofort]
    nachholStundenProPaket: 200, //     nach einem Ausfall so viele Spielstunden am Stück, erlaubt 1 bis 5000 [sofort]
    dauerweltTage: 1344, //             Laufzeit in Spieltagen, danach zählt die Wertung, erlaubt 30 bis 10000 [neue Partie]
    abendTage: 365, //                  Laufzeit eines Spielabends in Spieltagen, erlaubt 10 bis 5000 [neue Partie]
    abendStufen: [0.5, 1, 2, 4], //     wählbare Tempi am Spielabend in Spielstunden je Sekunde, erlaubt 0.1 bis 10 [sofort]
    abendSichernSekunden: 20, //        so oft wird am Spielabend der ganze Stand gesichert, erlaubt 5 bis 300 [sofort]
  },

  staaten: {
    spielerJeStaat: 1, //               so viele dürfen sich einen Staat teilen, erlaubt 1 bis 10 [sofort]
  },

  /** Was ein Bataillon mitbringt. Reihenfolge überall: Infanterie, mechanisiert, Panzer, Artillerie, Aufklärung, Drohnen, Störung */
  bataillone: {
    menschen: [700, 700, 450, 450, 300, 300, 200], // Soldaten je Bataillon, erlaubt 100 bis 2000 [sofort]
    fahrzeuge: [0, 45, 10, 0, 12, 4, 10], //    Schützen- und Transportpanzer, erlaubt 0 bis 200 [sofort]
    panzer: [0, 0, 31, 0, 0, 0, 0], //          Kampfpanzer, erlaubt 0 bis 100 [sofort]
    geschuetze: [0, 0, 0, 18, 0, 0, 0], //      Rohr- und Raketenartillerie, erlaubt 0 bis 100 [sofort]
    tonnen: [15, 45, 70, 25, 15, 10, 15], //    Treibstoff und Verpflegung je Tag, erlaubt 0 bis 500 [sofort]
    breite: [2, 2, 2, 1, 1, 0, 0], //           Platzbedarf an der Front, erlaubt 0 bis 10 [sofort]
    stabMenschen: 600, //                       Stab, Pioniere, Versorger je Brigade, erlaubt 0 bis 3000 [sofort]
    hoechstens: 10, //                          Bataillone je Brigade, erlaubt 3 bis 20 [sofort]
    leicht: [4, 0, 0, 1, 1, 0, 0], //           Startvorlage „Leichte Brigade“, erlaubt 0 bis 10 [neue Partie]
    mechanisiert: [0, 3, 1, 1, 1, 0, 0], //     Startvorlage „Mechanisierte Brigade“, erlaubt 0 bis 10 [neue Partie]
    gepanzert: [0, 2, 2, 1, 1, 0, 0], //        Startvorlage „Panzerbrigade“, erlaubt 0 bis 10 [neue Partie]
  },

  armee: {
    brigadenJeArmee: 16, //             so groß sind Armeen beim Start höchstens, erlaubt 2 bis 60 [neue Partie]
    planStunden: 96, //                 Vorbereitung bis zum vollen Planungsbonus, erlaubt 1 bis 1000 [sofort]
    planVerfallJeStunde: 0.008, //      so schnell verbraucht ein Angriff den Bonus, erlaubt 0 bis 1 [sofort]
    planBonus: 0.5, //                  0.5 = 50 % mehr Wirkung bei voller Vorbereitung, erlaubt 0 bis 2 [sofort]
    zellenJeBrigade: 0.7, //            so viele Frontzellen hält eine Armee je Brigade höchstens, erlaubt 0.1 bis 1 [sofort]
    bauStart: 80, //                    ausgebaute Stellungen an alten Fronten beim Start, erlaubt 0 bis 100 [neue Partie]
    bauTiefeStart: 4, //                so viele Zellen tief, erlaubt 0 bis 20 [neue Partie]
    bauJeTag: 2, //                     so schnell baut stehende Truppe Stellungen aus, erlaubt 0 bis 100 [sofort]
    bauSofort: 0.7, //                  so viel davon schützt auch gerade Angekommene, erlaubt 0 bis 1 [sofort]
    bauErobert: 0.3, //                 so viel davon nützt dem Eroberer, erlaubt 0 bis 1 [sofort]
    besetzenStunden: 12, //             bis Truppen vorhandene Stellungen bezogen haben, erlaubt 1 bis 500 [sofort]
    abloesenUnter: 0.4, //              mit weniger Kampffähigkeit geht eine Brigade hinter die Front, erlaubt 0 bis 1 [sofort]
    brigadenJeZelle: 5, //              so viele stellt ein General höchstens in eine Zelle, erlaubt 1 bis 50 [sofort]
    brigadenJeZelleAngriff: 9, //       im Angriff, erlaubt 1 bis 50 [sofort]
    befehlAlleStunden: 4, //            so oft ordnet ein General im Krieg seine Brigaden neu, erlaubt 1 bis 24 [sofort]
    kmVonFrontAnker: 250, //            so weit vom Ankerpunkt gehört eine Frontzelle noch zur Armee, erlaubt 50 bis 5000 [sofort]
    /** Bündelung vor dem Ziel je Angriffsart: ausgewogen, Durchbruch, breit. 0 = gleichmäßig verteilt */
    schwerpunkt: [3, 9, 0.4], //        erlaubt 0 bis 50 [sofort]
    /** Je Haltung vorsichtig, normal, entschlossen */
    mindestVerhaeltnis: [1.5, 1.05, 0.7], //    geschätzte Übermacht, ab der angegriffen wird, erlaubt 0 bis 10 [sofort]
    mindestOrga: [0.75, 0.55, 0.35], //         Kampffähigkeit, ab der angegriffen wird, erlaubt 0 bis 1 [sofort]
    angriffVorrat: 0.25, //             mit weniger Vorrat greift eine Brigade nur bei erdrückender Übermacht an, erlaubt 0 bis 1 [sofort]
    knappFaktor: 3, //                  das Vielfache der sonst nötigen Übermacht, erlaubt 1 bis 100 [sofort]
  },

  /** Fronten, die mit dem Gelände wandern, und gezeichnete Linien */
  front: {
    erbeKm: 250, //                     so weit von der alten Linie übernimmt eine Armee neue Frontzellen von selbst, erlaubt 20 bis 5000 [sofort]
    ausgleichAb: 2.5, //                hält eine Armee so viel mehr Front je Brigade als ihr Nachbar, rückt die Grenze nach, erlaubt 1.2 bis 100 [sofort]
    linieGenommen: 0.8, //              ab diesem Teil gilt eine Angriffslinie als erreicht, erlaubt 0.1 bis 1 [sofort]
    linieErreicht: 0.5, //              steht der Gegner vor diesem Teil der Rückfalllinie, wird sie zur Front, erlaubt 0.05 bis 1 [sofort]
    nachhutAnteil: 0.35, //             dieser Teil deckt das Zurückgehen an der alten Front, erlaubt 0 bis 0.9 [sofort]
    nachhutStunden: 24, //              so lange, erlaubt 0 bis 240 [sofort]
    ausbauAnteil: 0.15, //              dieser Teil baut auf Wunsch die Rückfalllinie aus, erlaubt 0 bis 0.8 [sofort]
  },

  /** Verteidigungsarten je Armee: starr, beweglich mit Gegenstoß, hinhaltend. Ohne Vorgabe gilt kampf.rueckzugOrga, alle stehen vorn. */
  verteidigung: {
    weichtUnter: [0.04, 0.2, 0.45], //  unter dieser Kampffähigkeit räumt eine Brigade ihre Zelle, erlaubt 0 bis 0.95 [sofort]
    geraet: [1.5, 0.6, 0.2], //         liegen gebliebenes Gerät dabei gegenüber sonst, erlaubt 0 bis 10 [sofort]
    tiefe: [0, 0.25, 0.4], //           Teil der Truppe in der zweiten Stellung oder auf der Rückfalllinie, erlaubt 0 bis 0.9 [sofort]
    starrBonus: 0.08, //                so viel zäher ist die starre Linie, erlaubt 0 bis 1 [sofort]
    starrVerluste: 0.4, //              so viel mehr eigene Verluste kostet sie, erlaubt 0 bis 5 [sofort]
    gegenstossStunden: 96, //           so lange nach dem Verlust einer Zelle stoßen die Reserven dorthin, erlaubt 1 bis 500 [sofort]
    gegenstossKm: 120, //               so nah muss sie am eigenen Abschnitt liegen, erlaubt 20 bis 1000 [sofort]
    gegenstossOrga: 0.5, //             Kampffähigkeit, die eine Brigade dafür braucht, erlaubt 0 bis 1 [sofort]
  },

  /** Erfundene Generäle, einer je Armee */
  generaele: {
    wirken: true, //                    false = sie stehen nur auf dem Papier [sofort]
    /** Angreifer, Verteidiger, Bergführer, Häuserkämpfer, Waldläufer, Versorger, Planer, Umsichtig, Fürsorglich */
    wirkung: [0.06, 0.06, 0.08, 0.08, 0.08, 0.15, 0.25, 0.4, 0.15], // erlaubt 0 bis 1 [sofort]
    erfahrung: 0.06, //                 mehr Wirkung im Gefecht bei voller Erfahrung, erlaubt 0 bis 1 [sofort]
    lernenJeStunde: 0.0008, //          so viel vom Fehlenden lernt ein General je Gefechtsstunde, erlaubt 0 bis 1 [sofort]
    einarbeitungStunden: 120, //        nach einem Tausch wirkt ein General so lange nicht, erlaubt 0 bis 2000 [sofort]
  },

  angriff: {
    abschnittAnteil: [0.35, 0.65, 1], // schmaler, mittlerer, breiter Abschnitt als Teil von kmVonFrontAnker, erlaubt 0.1 bis 3 [sofort]
    abschnittFangKm: 200, //            so nah an der Front muss man tippen, um einen Abschnitt zu ziehen, erlaubt 10 bis 5000 [sofort]
    korridorStunden: 8, //              Durchbruch: nur Zellen, die höchstens so viele Marschstunden weiter vom Ziel liegen, erlaubt 0 bis 200 [sofort]
    fesselnVerhaeltnis: 0.5, //         ab dieser geschätzten Stärke greift eine Armee an, die nur binden soll, erlaubt 0 bis 10 [sofort]
    weiterAbOrga: 0.8, //               nach einer Pause geht der Angriff ab dieser Kampffähigkeit weiter, erlaubt 0 bis 1 [sofort]
    feuerGranaten: 0.9, //              Vorbereitungsfeuer: Schuss je Geschütz und Stunde, erlaubt 0 bis 50 [sofort]
    feuerOrga: 0.00025, //              Kampffähigkeit, die ein Schuss kostet, erlaubt 0 bis 0.1 [sofort]
    feuerOrgaRest: 0.35, //             tiefer drückt Feuer allein die Kampffähigkeit nicht, erlaubt 0 bis 1 [sofort]
    feuerStellung: 0.0004, //           Teil der Stellung, den ein Schuss der getroffenen Brigade nimmt, erlaubt 0 bis 0.1 [sofort]
    feuerBau: 0.008, //                 Punkte von 100, die ein Schuss vom Ausbau der Zelle nimmt, erlaubt 0 bis 1 [sofort]
    verlustPause: 72, //                so viele Stunden ruht ein Angriff, der seine Verlustgrenze erreicht hat, erlaubt 1 bis 1000 [sofort]
    haltenOrga: 0.02, //                „Halten um jeden Preis“ weicht erst hier statt bei rueckzugOrga, erlaubt 0 bis 0.9 [sofort]
    gefechtEnde: 3, //                  so viele Stunden ohne Angriff, dann gilt ein Gefecht als beendet, erlaubt 1 bis 100 [sofort]
    gelaendeStunden: 72, //             so lange zählen Geländegewinne für Entscheidungen der KI, erlaubt 0 bis 1000 [sofort]
    rueckblickStunden: 168, //          so lange zeigt die Karte sie, mindestens so lang wie gelaendeStunden, erlaubt 0 bis 1000 [sofort]
  },

  /** Wie angegriffen wird. „kraft“ ist grund plus alles, was in der Lage passt, 1 = Angriff auf breiter Front */
  angriffsweise: {
    wirken: true, //                    false = alle greifen auf breiter Front an [sofort]
    /** Wie offen das Gelände ist: Flachland, Hügel, Gebirge, Wald, Großstadt, Wüste, Sumpf, Tundra, Eis */
    offen: [1, 0.6, 0.1, 0.3, 0, 1, 0.3, 0.9, 0.6], // erlaubt 0 bis 1 [sofort]
    panzerVoll: 0.4, //                 ab diesem Anteil gepanzerter Kräfte wirkt der Panzerkeil voll, erlaubt 0.05 bis 1 [sofort]
    nachstossStunden: 48, //            so lange nach einem Gefecht gilt „vormarsch“, danach marschieren alle gleich schnell, erlaubt 0 bis 1000 [sofort]
    stosstrupps: {
      grund: 0.86, //                   erlaubt 0.3 bis 2 [sofort]
      stellung: 0.28, //                mehr gegen voll ausgebaute Stellungen, erlaubt 0 bis 2 [sofort]
      gelaende: 0.16, //                mehr in Stadt und Gebirge, erlaubt 0 bis 2 [sofort]
      verlust: 0.8, //                  eigene Verluste, erlaubt 0.1 bis 5 [sofort]
      takt: 0.65, //                    so schnell zehren sich beide Seiten auf, erlaubt 0.1 bis 5 [sofort]
      vormarsch: 0.6, //                Tempo in freies Feindgebiet, erlaubt 0.1 bis 5 [sofort]
    },
    feuerwalze: {
      grund: 0.88, //                   erlaubt 0.3 bis 2 [sofort]
      stellung: 0.45, //                mehr gegen dicht besetzte Stellungen, erlaubt 0 bis 2 [sofort]
      ausweichen: 0.35, //              weniger gegen bewegliche und hinhaltende Verteidigung, erlaubt 0 bis 2 [sofort]
      mangel: 0.25, //                  weniger ohne Granaten, erlaubt 0 bis 2 [sofort]
      granaten: 2.5, //                 Verbrauch, erlaubt 1 bis 20 [sofort]
      plan: 0.7, //                     sie kündigt sich an: So viel bleibt vom Planungsbonus, erlaubt 0 bis 1 [sofort]
    },
    panzerkeil: {
      grund: 0.95, //                   erlaubt 0.3 bis 2 [sofort]
      offen: 0.5, //                    mehr in offenem Gelände gegen dünne Linien, erlaubt 0 bis 2 [sofort]
      gelaende: 0.35, //                weniger in Stadt und Gebirge, erlaubt 0 bis 2 [sofort]
      drohnen: 0.25, //                 weniger gegen Frontdrohnen, erlaubt 0 bis 2 [sofort]
      mangel: 0.2, //                   weniger ohne Panzer, erlaubt 0 bis 2 [sofort]
      fahrzeuge: 1.5, //                Verluste an Fahrzeugen gegen Frontdrohnen, erlaubt 0.1 bis 10 [sofort]
      takt: 1.2, //                     erlaubt 0.1 bis 5 [sofort]
      vormarsch: 1.4, //                erlaubt 0.1 bis 5 [sofort]
    },
    general: {
      waehlt: true, //                  ohne Vorgabe wählt der General nach Lage, false = alle greifen auf breiter Front an [sofort]
      stadt: true, //                   nur wenn waehlt aus ist: in Großstädten trotzdem Stoßtrupps, sonst fallen sie kaum [sofort]
      mehrAls: 0.1, //                  erst ab diesem Vorteil weicht ein General von der breiten Front ab, erlaubt 0 bis 1 [sofort]
      grab: 0.5, //                     für so ausgebaut hält er fremde Stellungen, erlaubt 0 bis 1 [sofort]
      tempo: 1, //                      so sehr zählt für ihn der Vormarsch, wenn kaum jemand gegenübersteht, erlaubt 0 bis 5 [sofort]
    },
  },

  /** Großstädte fallen Abschnitt für Abschnitt */
  haeuserkampf: {
    wirken: true, //                    false = eine Stadt fällt wie jede andere Zelle [sofort]
    einwohnerJeAbschnitt: 500_000, //   erlaubt 10000 bis 10000000 [sofort]
    abschnitte: [2, 8], //              mindestens und höchstens, erlaubt 0 bis 50 [sofort]
    erholt: 0.4, //                     Kampffähigkeit, die jeder Verteidiger im nächsten Abschnitt bei vollem Vorrat gewinnt, erlaubt 0 bis 1 [sofort]
    vorrat: 10, //                      abgeschnitten reicht der Vorrat in der Stadt so viel länger, erlaubt 1 bis 50 [sofort]
    panzer: 0.3, //                     so viel schwächer greift eine reine Panzertruppe an, erlaubt 0 bis 0.9 [sofort]
    stosstrupps: 0.1, //                so viel stärker greifen Stoßtrupps an, erlaubt 0 bis 2 [sofort]
    zurueckStunden: 72, //              ohne Kampf fällt so oft ein Abschnitt an den Verteidiger zurück, erlaubt 1 bis 5000 [sofort]
  },

  /** Brigaden lernen im Kampf, Ersatz verdünnt */
  erfahrung: {
    wirken: true, //                    false = alle kämpfen gleich gut [sofort]
    start: 0.5, //                      Truppen beim Start der Partie, 0.5 wirkt neutral, erlaubt 0 bis 1 [neue Partie]
    neue: 0.2, //                       Neuaufstellungen und Ersatz, erlaubt 0 bis 1 [sofort]
    lernenJeStunde: 0.0012, //          so viel vom Fehlenden lernt eine Brigade je Gefechtsstunde, erlaubt 0 bis 1 [sofort]
    wirkung: 0.12, //                   so viel stärker kämpfen Truppen mit voller Erfahrung, so viel schwächer ohne, erlaubt 0 bis 0.9 [sofort]
    stufen: [0.35, 0.6, 0.8], //        ab hier geübt, erfahren, Veteranen, erlaubt 0 bis 1 [sofort]
  },

  /** Feuer zusammenziehen: Die Artillerie einer Armee schießt auf eine gewählte Stelle, mit den Werten feuer… aus „angriff“ */
  feuer: {
    reichweite: 2, //                   in Zellen von rund 45 km, erlaubt 1 bis 4 [sofort]
    anteilFern: 0.3, //                 über mehr als eine Zelle schießt nur dieser Teil, das ist die Raketenartillerie, erlaubt 0 bis 1 [sofort]
    verlustJeGranate: 0.12, //          Verluste je wirksamem Schuss, erlaubt 0 bis 1 [sofort]
    wirkung: 2.4, //                    so viel stärker zermürbt er als Vorbereitungsfeuer auf breiter Front, erlaubt 0 bis 50 [sofort]
    saettigung: 100, //                 bei so vielen Schuss je Stunde auf eine Stelle bringt jeder nur noch halb so viel, erlaubt 1 bis 100000 [sofort]
    angreiferOffen: 1.6, //             wer angreift, liegt ohne Deckung im Feuer, erlaubt 0.1 bis 10 [sofort]
    reserve: 0.2, //                    ohne eigene Vorgabe endet ein Feuerbefehl bei diesem Teil des Granatenvorrats, erlaubt 0 bis 1 [sofort]
    hoechstensStunden: 72, //           so lange gilt ein Feuerbefehl höchstens, erlaubt 1 bis 1000 [sofort]
    gegenGranaten: 0.3, //              Schuss je Geschütz und Stunde, mit denen der Gegner die gebündelten Batterien bekämpft, erlaubt 0 bis 50 [sofort]
    gegenVerlust: 0.004, //             Geschütze, die ein solcher Schuss kostet, erlaubt 0 bis 1 [sofort]
    bedienung: 4, //                    Verluste je zerstörtem Geschütz, erlaubt 0 bis 50 [sofort]
    warnpause: 24, //                   so lange gilt eine Warnung des Gegners vor derselben Stelle, erlaubt 0 bis 1000 [sofort]
  },

  /** Verlauf je Gefecht: Kurve und Wendepunkte, nur wenn ein Mensch beteiligt ist */
  verlauf: {
    punkte: 48, //                      so viele Punkte hat eine Kurve höchstens, danach wird sie gröber, erlaubt 8 bis 500 [sofort]
    alleStunden: 3, //                  so oft wird nach Gründen gesucht, erlaubt 1 bis 100 [sofort]
    wendepunkte: 24, //                 so viele bleiben je Gefecht stehen, erlaubt 1 bis 200 [sofort]
    abStunden: 6, //                    kürzere Gefechte ohne Ergebnis bleiben nicht nachlesbar, erlaubt 0 bis 1000 [sofort]
    kippt: 0.08, //                     so weit über der Mitte liegt eine Seite klar vorn, erlaubt 0 bis 0.45 [sofort]
    kipptGrund: 0.08, //                so stark muss sich ein Grund dafür bewegt haben, erlaubt 0 bis 5 [sofort]
    /**
     * Änderung der Kampfkraft, ab der ein Grund als Wendepunkt gilt (0.1 = rund 10 %): Vorbereitung, Stellungen, Himmel, Aufklärung,
     * Frontdrohnen, danach je Angreifer und Verteidiger Granaten, Vorrat, Brigaden, Kampffähigkeit, zusammengezogenes Feuer
     */
    schwelle: [0.12, 0.2, 0.12, 0.08, 0.15, 0.2, 0.2, 0.25, 0.25, 0.25, 0.25, 0.7, 0.7, 0.5, 0.5], // erlaubt 0.01 bis 10 [sofort]
  },

  bewegung: {
    kmJeStundeStrasse: 8, //            Marsch auf der Straße im Tagesschnitt, erlaubt 1 bis 40 [sofort]
    fernFaktor: 1.4, //                 Fernstraße gegenüber Straße, erlaubt 0.5 bis 5 [sofort]
    bahnFaktor: 2.5, //                 Bahn gegenüber Straße, nur im eigenen Hinterland, erlaubt 0.5 bis 10 [sofort]
    querfeldein: 0.4, //                ohne Straße, erlaubt 0.05 bis 1 [sofort]
    feindesland: 0.3, //                Vormarsch durch unverteidigtes Feindgebiet, erlaubt 0.05 bis 1 [sofort]
    feindNaehe: 1, //                   je Feindbrigade neben einer Lücke dauert der Vorstoß so viel länger (bis vier), erlaubt 0 bis 20 [sofort]
    gebunden: 0.25, //                  so viel davon zählt, wer selbst angegriffen wird, erlaubt 0 bis 1 [sofort]
    flussStunden: 6, //                 Aufenthalt an einem großen Fluss, erlaubt 0 bis 100 [sofort]
    /** Tempo im Gelände: Flachland, Hügel, Gebirge, Wald, Großstadt, Wüste, Sumpf, Tundra, Eis */
    gelaende: [1, 0.75, 0.4, 0.65, 0.7, 0.85, 0.4, 0.6, 0.3], // erlaubt 0.05 bis 1 [sofort]
    seeLadenStunden: 72, //             Ein- und Ausladen bei Fahrten über See zusammen, erlaubt 0 bis 500 [sofort]
    seeBrigadenGrund: 2, //             so viele Brigaden kann jeder Staat gleichzeitig verschiffen, erlaubt 0 bis 100 [sofort]
    seeBrigadenJeBillion: 0.5, //       zusätzlich je Billion US-Dollar Wirtschaftsleistung, erlaubt 0 bis 20 [sofort]
    wartenHoechstens: 72, //            so viele Stunden warten Brigaden beim gemeinsamen Angriff auf Nachzügler, erlaubt 1 bis 1000 [sofort]
    vormerkenHoechstens: 720, //        so viele Stunden voraus lässt sich ein Angriff von Hand festlegen, erlaubt 1 bis 10000 [sofort]
    richtungVorteil: 24, //             so viele Stunden Umweg nimmt eine Brigade in Kauf, um aus einer freien Richtung anzugreifen, erlaubt 0 bis 200 [sofort]
  },

  kampf: {
    /** Wirkung je Stück gegen weiche Ziele (Menschen) und harte Ziele (Fahrzeuge) */
    feuerMensch: [0.002, 0.0006], //    erlaubt 0 bis 1 [sofort]
    feuerFahrzeug: [0.03, 0.02], //     erlaubt 0 bis 1 [sofort]
    feuerPanzer: [0.05, 0.09], //       erlaubt 0 bis 1 [sofort]
    feuerGeschuetz: [0.25, 0.06], //    nur mit Granaten, erlaubt 0 bis 5 [sofort]
    verlustMenschen: 0.65, //           Gefallene und Verwundete je Stunde und Feuereinheit, erlaubt 0 bis 5 [sofort]
    verlustFahrzeuge: 0.012, //         verlorene Fahrzeuge je Stunde und Feuereinheit, erlaubt 0 bis 1 [sofort]
    verlustGeschuetze: 0.0012, //       durch Gegenfeuer je Stunde und feindlichem Geschütz, erlaubt 0 bis 1 [sofort]
    angreiferOffen: 1, //             so viel verlustreicher ist der Angriff, erlaubt 0.5 bis 10 [sofort]
    deckungEingegraben: 0.5, //         Anteil der Verluste, den volle Stellungen verhindern, erlaubt 0 bis 0.95 [sofort]
    orgaJeStunde: 0.013, //             Verlust an Kampffähigkeit bei gleicher Stärke, erlaubt 0 bis 0.5 [sofort]
    orgaAngriff: 0.012, //               kostet jede Angriffsstunde zusätzlich, auch bei Erfolg, erlaubt 0 bis 0.5 [sofort]
    orgaErholung: 0.004, //             je Stunde Ruhe bei voller Versorgung, erlaubt 0 bis 0.5 [sofort]
    orgaOhneVorrat: 0.4, //             bis hierher erholt sich eine Brigade ganz ohne Vorrat, erlaubt 0 bis 1 [sofort]
    rueckzugOrga: 0.1, //               darunter weicht eine Brigade, erlaubt 0 bis 0.9 [sofort]
    eingrabenStunden: 120, //           bis zur vollen Stellung, erlaubt 1 bis 2000 [sofort]
    eingrabenBonus: 1.2, //             volle Stellung: 1.2 = 120 % mehr Abwehr, erlaubt 0 bis 5 [sofort]
    frontbreite: 36, //                 Platz für Angreifer aus einer Richtung, erlaubt 4 bis 200 [sofort]
    frontbreiteWeitere: 4, //          je weiterer Richtung, erlaubt 0 bis 200 [sofort]
    flussAngriff: 0.7, //               Angriff über einen großen Fluss, erlaubt 0.1 bis 1 [sofort]
    gueteAnteil: 0.8, //                so stark zählt die Güte der Truppe, erlaubt 0 bis 2 [sofort]
    /** Abwehrvorteil im Gelände, gleiche Reihenfolge wie oben */
    gelaende: [1, 1.2, 1.6, 1.3, 1.8, 1, 1.3, 1.05, 1.3], // erlaubt 0.5 bis 5 [sofort]
    /** Nutzbare Frontbreite im Gelände */
    platz: [1, 0.85, 0.5, 0.75, 0.7, 1, 0.6, 0.9, 0.6], // erlaubt 0.1 bis 2 [sofort]
    granatenKampf: 1.2, //              Schuss je Geschütz und Stunde im Gefecht, erlaubt 0 bis 50 [sofort]
    granatenStellung: 0.15, //          Schuss je Geschütz und Stunde an ruhiger Front, erlaubt 0 bis 50 [sofort]
    verlustJeGranate: 0.01, //          Verluste je Schuss an ruhiger Front, Stoßtrupps eingerechnet, erlaubt 0 bis 1 [sofort]
    drohnenRuhig: 3.5, //               Frontdrohnen je Drohnenbataillon und Stunde an ruhiger Front, erlaubt 0 bis 200 [sofort]
    drohnenKampf: 6, //                 im Gefecht, erlaubt 0 bis 200 [sofort]
    drohneMenschen: 0.24, //            Verluste je Frontdrohne, erlaubt 0 bis 10 [sofort]
    drohneGeraet: 0.012, //             zerstörtes schweres Gerät je Frontdrohne, erlaubt 0 bis 1 [sofort]
    drohnenSperre: 0.6, //              so viel stärker wehrt sich, wer Frontdrohnen hat, erlaubt 0 bis 5 [sofort]
    stoerung: 0.75, //                   so viele Frontdrohnen fängt ein Störbataillon ab, erlaubt 0 bis 1 [sofort]
    granatenJeGeschuetz: 120, //        Vorrat bei der Truppe, erlaubt 1 bis 1000 [sofort]
    erschoepftAnteil: 0.35, //          Wirkung ohne Nachschub, erlaubt 0 bis 1 [sofort]
    orgaWirkung: 0.4, //                so stark drückt schwindende Kampffähigkeit die Wirkung, erlaubt 0 bis 1 [sofort]
    grabVerlustAngriff: 0.03, //        so viel Stellung geht je Angriffsstunde verloren, erlaubt 0 bis 1 [sofort]
    rueckzugVerlust: 0.03, //           Gerät, das beim Rückzug liegen bleibt, erlaubt 0 bis 1 [sofort]
    aufDerFlucht: 0.5, //               Abwehr einer weichenden Brigade, erlaubt 0 bis 1 [sofort]
    kapitulationAnteil: 0.6, //         verliert ein Staat Hauptstadt und diesen Teil der Einwohner, gibt er auf, erlaubt 0.1 bis 1 [sofort]
  },

  luft: {
    alleStunden: 6, //                  so oft wird der Luftkrieg gerechnet, erlaubt 1 bis 24 [sofort]
    /** Kampfflugzeuge, Kampfhubschrauber */
    reichweite: [1100, 300], //         Einsatzradius ab Flugplatz in Kilometern, erlaubt 50 bis 20000 [sofort]
    fluegeJeTag: [1.4, 1.4], //         Einsätze je Maschine und Tag bei bester Truppe, erlaubt 0 bis 10 [sofort]
    geschwaderGroesse: [48, 24], //     Maschinen je Geschwader, erlaubt 4 bis 500 [sofort]
    flugGuete: 3, //                    so stark drückt schwache Ausbildung die Zahl der Einsätze, erlaubt 0 bis 10 [sofort]
    kampfGuete: 2.5, //                 so stark zählt Ausbildung und Technik im Luftkampf, erlaubt 0 bis 10 [sofort]
    ausfallJeFlug: 0.03, //             Anteil, der nach dem Flug in die Werkstatt muss, erlaubt 0 bis 1 [sofort]
    instandsetzungTage: 6, //           mittlere Reparaturdauer, erlaubt 1 bis 500 [sofort]
    verlegenStunden: 24, //             Umzug eines Geschwaders, erlaubt 0 bis 1000 [sofort]
    luftkampfVerlust: 0.002, //         Abschüsse je feindlichem Einsatz bei gleicher Güte, erlaubt 0 bis 1 [sofort]
    abwehrDichte: 0.25, //              so stark hält eine weitreichende Batterie feindliche Flugzeuge fern, erlaubt 0 bis 10 [sofort]
    abwehrVerlust: 0.0007, //            Abschüsse je Einsatz über dichter Flugabwehr, erlaubt 0 bis 1 [sofort]
    abfangJeFlug: 0.02, //              verschossene Abfangraketen je Einsatz über dichter Flugabwehr, erlaubt 0 bis 10 [sofort]
    abwehrKraft: 1.2, //                so sehr macht eine Batterie den Himmel umkämpft, gemessen in Einsätzen, erlaubt 0 bis 100 [sofort]
    grund: 8, //                       so viele Einsätze je Runde braucht es, um den Himmel überhaupt zu beherrschen, erlaubt 0 bis 1000 [sofort]
    traegheit: 0.35, //                 so viel vom Neuen zählt je Runde, erlaubt 0.01 bis 1 [sofort]
    bodenMenschen: 2.5, //              Verluste je wirksamem Einsatz am Boden, erlaubt 0 bis 100 [sofort]
    bodenGeraet: 0.13, //               zerstörtes schweres Gerät je wirksamem Einsatz, erlaubt 0 bis 10 [sofort]
    panzerVorrang: 3.5, //                Kampfpanzer werden so viel eher angegriffen als andere Fahrzeuge, erlaubt 0.1 bis 20 [sofort]
    unfall: 0.0003, //                  Totalverluste je Einsatz ohne Zutun des Gegners, erlaubt 0 bis 0.1 [sofort]
    bodenOrga: 0.006, //                verlorene Kampffähigkeit je wirksamem Einsatz, erlaubt 0 bis 1 [sofort]
    deckung: 0.6, //                    so viel davon verhindern Stellungen und schweres Gelände, erlaubt 0 bis 1 [sofort]
    schlagWirkung: 0.6, //              Schaden je wirksamem Einsatz im Hinterland, erlaubt 0 bis 100 [sofort]
    kampfBonus: 0.3, //                 Mehrwirkung im Gefecht bei voller Luftüberlegenheit, erlaubt 0 bis 3 [sofort]
    marschBremse: 0.4, //               so viel langsamer marschiert, wer den Himmel verloren hat, erlaubt 0 bis 0.95 [sofort]
    nachschubBremse: 0.25, //            so viel weniger Nachschub kommt dann an, erlaubt 0 bis 1 [sofort]
    batterienJeStellung: 3, //          so viele Batterien stehen beim Start zusammen, erlaubt 1 bis 50 [neue Partie]
    /** Startvorrat an Abwehrmunition je Einheit: nah, mittel, weit */
    startAbfang: [60, 24, 24], //       erlaubt 0 bis 1000 [neue Partie]
    frontdrohnenAb: 1000, //            ab so vielen Frontdrohnen je Brigade haben die Startvorlagen Drohnen- und Störbataillone, erlaubt 0 bis 1000000 [neue Partie]
    hoechstensVerlegenAmTag: 4, //      so viele Geschwader verlegt der Stab täglich, erlaubt 0 bis 100 [sofort]
  },

  fern: {
    /** Reihenfolge überall: Angriffsdrohne, Marschflugkörper, ballistische Rakete */
    reichweite: [1600, 1500, 800], //   in Kilometern, erlaubt 50 bis 20000 [sofort]
    hoechstensJeSchlag: [300, 60, 30], // so viele lassen sich zugleich starten, erlaubt 1 bis 10000 [sofort]
    kmJeStunde: [180, 800, 6000], //    erlaubt 50 bis 30000 [sofort]
    vorbereitungStunden: 6, //          vom Befehl bis zum Start, erlaubt 0 bis 200 [sofort]
    wirkung: [0.06, 1.3, 1.4], //         Schaden in Prozentpunkten je Treffer, erlaubt 0 bis 100 [sofort]
    wirkungRaffinerie: [3, 14, 14], //  dasselbe bei Raffinerien, die schon nach wenigen Treffern brennen, erlaubt 0 bis 100 [sofort]
    /** Ziele, die eine Einheit je Angriff bekämpfen kann: nah, mittel, weit */
    kanaele: [5, 10, 8], //             erlaubt 0 bis 200 [sofort]
    /** Trefferquote gegen Drohne, Marschflugkörper, ballistische Rakete */
    quoteNah: [0.84, 0.3, 0], //        erlaubt 0 bis 1 [sofort]
    quoteMittel: [0.85, 0.75, 0.05], // erlaubt 0 bis 1 [sofort]
    quoteWeit: [0.9, 0.8, 0.55], //     erlaubt 0 bis 1 [sofort]
    quoteJaeger: 0.25, //               je Einsatz zum Schutz, nicht gegen ballistische Raketen, erlaubt 0 bis 1 [sofort]
    versuche: 2, //                     so oft wird ein Ziel höchstens beschossen, erlaubt 1 bis 20 [sofort]
    drohnenZeit: 3, //                  langsame Drohnen lassen sich mit so viel weniger Kanälen bekämpfen, erlaubt 1 bis 20 [sofort]
    schuesse: [3, 2, 2], //             verbrauchte Munition je Ziel: nah, mittel, weit, erlaubt 1 bis 50 [sofort]
    reichweiteAbwehr: [60, 100], //     Schutzkreis gegen Drohnen und Raketen in Kilometern: mittel, weit, erlaubt 10 bis 1000 [sofort]
    nahAnteil: 0.05, //                 dieser Teil der nahen Flugabwehr liegt auf der Flugbahn, erlaubt 0 bis 1 [sofort]
    ueberlastAb: 0.3, //                ab dieser Auslastung aller Kanäle beginnt das, erlaubt 0 bis 5 [sofort]
    ueberlast: 0.7, //                  so stark sinkt die Trefferquote höchstens, wenn viel zugleich anfliegt, erlaubt 0 bis 1 [sofort]
    /** Reparatur je Tag in Prozentpunkten: Depot, Bahn, Flugplatz, Rüstungsbetriebe, Luftabwehr (ohne Wirkung), Hafen, Kraftwerke, Raffinerie */
    reparatur: [5, 12, 15, 2, 0, 5, 0.4, 0.4], // erlaubt 0 bis 100 [sofort]
    punkteJeBatterie: 5, //             Schadenspunkte, die eine Batterie zerstören, erlaubt 0.1 bis 1000 [sofort]
    lagerVerlust: 0.15, //               so viel vom Lagerbestand eines Depots geht bei völliger Zerstörung verloren, erlaubt 0 bis 1 [sofort]
    amBoden: 0.25, //                   so viele abgestellte Flugzeuge gehen bei völliger Zerstörung des Platzes verloren, erlaubt 0 bis 1 [sofort]
    verlegenStunden: 48, //             Umzug von Batterien, erlaubt 0 bis 1000 [sofort]
    einschlagStunden: 72, //            so lange bleiben Einschläge auf der Karte, erlaubt 1 bis 1000 [sofort]
    stabAnteil: 0.008, //               so viel vom Vorrat verschießt der Stab im Krieg täglich, dazu die laufende Produktion, erlaubt 0 bis 1 [sofort]
    planAnteil: 0.12, //                so viel setzt eine Operation beim Beginn ein, erlaubt 0 bis 1 [sofort]
  },

  see: {
    alleStunden: 6, //                  so oft wird der Seekrieg gerechnet, erlaubt 1 bis 24 [sofort]
    /** Reihenfolge überall: Flugzeugträger, großes Kampfschiff, Korvette oder Boot, U-Boot, Landungsschiff */
    kraft: [45, 10, 2, 6, 0.5], //      Kampfkraft je Schiff, erlaubt 0 bis 1000 [sofort]
    jagd: [8, 4, 1, 1.5, 0], //         Wirkung gegen U-Boote je Schiff, erlaubt 0 bis 100 [sofort]
    salve: [6, 1.6, 0.8, 0, 0], //      Seezielraketen je Schiff und Runde im vollen Gefecht, erlaubt 0 bis 100 [sofort]
    bord: [60, 40, 6, 0, 6], //         Bordabwehrraketen je Schiff, erlaubt 0 bis 500 [sofort]
    kanaele: [10, 6, 1, 0, 1], //       so viele Raketen wehrt ein Schiff zugleich ab, erlaubt 0 bis 100 [sofort]
    groesse: [4, 3, 1, 0, 2], //        so oft wird eine Klasse gegenüber einem Boot getroffen, erlaubt 0 bis 20 [sofort]
    sinkt: [0.04, 0.3, 0.45, 0.8, 0.4], // so oft sinkt ein getroffenes Schiff, sonst muss es in die Werft, erlaubt 0 bis 1 [sofort]
    reparaturTage: [180, 90, 50, 120, 90], // mittlere Zeit in der Werft, erlaubt 1 bis 2000 [sofort]
    dockStart: [0.35, 0.3, 0.3, 0.4, 0.45], // Anteil, der beim Start in der Werft liegt, erlaubt 0 bis 0.9 [neue Partie]
    schiffeJeFlotte: 22, //             so groß sind Flotten beim Start ungefähr, erlaubt 2 bis 200 [neue Partie]
    flottenJeStaat: 8, //               so viele Flotten bildet der Stab beim Start höchstens, dazu U-Boote, erlaubt 1 bis 50 [neue Partie]
    kmJeStunde: 30, //                  Marschfahrt einer Flotte, erlaubt 5 bis 100 [sofort]
    guete: 1.5, //                      so stark zählen Ausbildung und Technik, erlaubt 0 bis 10 [sofort]
    begegnung: 0.2, //                  Wahrscheinlichkeit je Runde, dass sich Gegner in einer Seezone finden und schießen, erlaubt 0 bis 1 [sofort]
    /** Wirkung je Auftrag: Hafen, Seeherrschaft, Geleit, Blockade, U-Jagd, Landung decken */
    sperrkraft: [0, 0.5, 0.1, 1, 0.1, 0.2], //  gegen feindlichen Seeverkehr, erlaubt 0 bis 10 [sofort]
    schutzkraft: [0, 1, 1.8, 0.6, 0.8, 0.6], // zum Schutz des eigenen, erlaubt 0 bis 10 [sofort]
    eifer: [0, 1, 0.5, 0.7, 0.5, 0.7], //      Bereitschaft, selbst anzugreifen, erlaubt 0 bis 10 [sofort]
    flaeche: 9, //                      so viel Kampfkraft braucht es, um 200.000 Quadratkilometer zu überwachen, erlaubt 0.1 bis 1000 [sofort]
    traegheit: 0.35, //                 so viel vom Neuen zählt je Runde, erlaubt 0.01 bis 1 [sofort]
    sperreHoechstens: 0.96, //          mehr hält auch eine lückenlose Blockade nicht auf, erlaubt 0 bis 1 [sofort]
    kuestenKraft: 14, //                Kampfkraft der Küstenraketen eines Staats in einer Seezone, erlaubt 0 bis 1000 [sofort]
    kuestenSalve: 1.1, //                               so viele Raketen verschießt sie dort je Runde höchstens, erlaubt 0 bis 200 [sofort]
    kuestenVorrat: 60, //               mit weniger Raketen im Lager wirkt sie schwächer, erlaubt 1 bis 10000 [sofort]
    fliegerKm: 700, //                  so weit wirken Kampfflugzeuge vom Flugplatz über See, erlaubt 0 bis 5000 [sofort]
    fliegerAnteil: 0.08, //             Teil der Maschinen, der gegen Schiffe fliegt, erlaubt 0 bis 1 [sofort]
    fliegerKraft: 2.5, //               Kampfkraft je Maschine über See, erlaubt 0 bis 100 [sofort]
    fliegerSalve: 0.6, //               Seezielraketen je Maschine und Runde, erlaubt 0 bis 10 [sofort]
    bordQuote: 0.8, //                  Trefferquote der Bordabwehr bei bester Truppe, geschätzt, erlaubt 0 bis 1 [sofort]
    bordJeZiel: 1.5, //                 Bordabwehrraketen je anfliegender Rakete, erlaubt 0.5 bis 10 [sofort]
    treffer: 0.6, //                    Anteil der durchgekommenen Raketen, der trifft, erlaubt 0 bis 1 [sofort]
    torpedo: 0.012, //                  Angriffe je U-Boot und Runde ohne Gegenwehr, erlaubt 0 bis 1 [sofort]
    ubootVerlust: 0.02, //              Verluste je Runde unter völliger Überwachung, erlaubt 0 bis 1 [sofort]
    ubootSperre: 0.3, //                so viel Verkehr halten U-Boote auf, solange sie Unbeteiligte verschonen, erlaubt 0 bis 1 [sofort]
    ubootBekannt: 24, //                so viele Stunden bleibt ein entdecktes U-Boot bekannt, erlaubt 0 bis 1000 [sofort]
    drohnenJeRunde: 2, //               so viele Seedrohnen greifen je Seezone und Runde an, erlaubt 0 bis 200 [sofort]
    drohnenTreffer: 0.017, //                       davon treffen fahrende Schiffe, erlaubt 0 bis 1 [sofort]
    drohnenHafen: 0.35, //              so gut kommen sie im Vergleich dazu in Häfen, erlaubt 0 bis 5 [sofort]
    punkteJeSchiff: 4, //               Schadenspunkte eines Fernschlags je getroffenem Schiff im Hafen, erlaubt 0.1 bis 1000 [sofort]
    nachladenHafen: 0.5, //             so viel der Bordabwehr füllt ein Tag im Hafen, erlaubt 0 bis 1 [sofort]
    nachladenSee: 0.04, //              und ein Tag auf See, erlaubt 0 bis 1 [sofort]
    /** Welthandel: Seezone und Gewicht der großen Handelsräume. Eigene Schätzung. */
    handelsraeume: [
      ["Ostchinesisches Meer, Shanghai", 30],
      ["Nordsee, Den Haag", 20],
      ["Nordatlantik, Philadelphia", 11],
      ["Golf von Mexiko, Houston", 9],
      ["Nordpazifik, Los Angeles", 8],
      ["Südchinesisches Meer, Singapur", 9],
      ["Persischer Golf", 7],
      ["Südatlantik, São Paulo", 6],
    ] as [string, number][], //         Name aus der Karte, Gewicht erlaubt 0 bis 1000 [sofort]
    handelKm: 3000, //                  je größer, desto weniger zählt die Entfernung bei der Wahl der Partner, erlaubt 1 bis 100000 [sofort]
    hafenReserve: 1.5, //               so viel mehr als üblich können die verbliebenen Häfen umschlagen, erlaubt 1 bis 10 [sofort]
    meiden: 8, //                       so viel länger darf ein sicherer Umweg sein, erlaubt 0 bis 100 [sofort]
    hafenKm: 6000, //                   Liegezeit in Häfen als Strecke gerechnet, mildert Umwege, erlaubt 0 bis 100000 [sofort]
    gefahrVerlust: 0.15, //             Anteil der Schiffe, der bei höchster Gefahr nicht ankommt, erlaubt 0 bis 1 [sofort]
    kaperMunition: 0.08, //             Raketen oder Seedrohnen je Zone und Runde beim Beschuss von Handelsschiffen, erlaubt 0 bis 50 [sofort]
    kaperWirkung: 0.6, //              so gefährlich wird die Durchfahrt höchstens, erlaubt 0 bis 1 [sofort]
    einfuhrTage: 45, //                 so träge folgen Rüstung und Versorgung dem Seehandel, erlaubt 1 bis 1000 [sofort]
    landErsatz: 0.3, //                 so viel vom Ausfall kommt über befreundete Nachbarn an Land, erlaubt 0 bis 1 [sofort]
    versorgungAnteil: 0.2, //           so stark drückt fehlende Einfuhr die Versorgung der Truppe, gemessen an der Rüstung, erlaubt 0 bis 1 [sofort]
    /** Diese Engstellen sind im Krieg für fremde Kriegsschiffe zu, solange ihr Anrainer unbeteiligt ist (Vertrag von Montreux) */
    engenMitVertrag: ["Bosporus und Dardanellen"], // Namen aus der Karte [sofort]
    versorgungAb: 0.3, //               kommt über See weniger durch, gilt ein Hafen als abgeschnitten, erlaubt 0 bis 1 [sofort]
    transportVerlust: 0.1, //           Wahrscheinlichkeit je Runde, dass ein Transport in voll gesperrter See getroffen wird, erlaubt 0 bis 1 [sofort]
    transportSchaden: 0.45, //          Teil der Brigade, der dabei im Mittel verloren geht, erlaubt 0 bis 1 [sofort]
    transportRisiko: 0.5, //            der General verschifft nur, wenn höchstens so viel des Verkehrs aufgehalten wird, erlaubt 0 bis 1 [sofort]
    landerJeBrigade: 2, //              einsatzbereite Landungsschiffe je landender Brigade, erlaubt 0.1 bis 50 [sofort]
    landungAngriff: 0.55, //            Kampfkraft beim Sturm vom Wasser aus, erlaubt 0.05 bis 1 [sofort]
    landungAbVorteil: 0.3, //           „erst bei Seeherrschaft“: nötiger Vorteil zur See vor der Küste, erlaubt -1 bis 1 [sofort]
    landungFeuer: 0.6, //               so viel mehr bei voller Seeherrschaft durch Feuer von See, erlaubt 0 bis 5 [sofort]
    landungStunden: 18, //              Ausladen an einem unverteidigten Strand, erlaubt 1 bis 500 [sofort]
    strandTonnen: 1500, //               Nachschub am Tag über einen Strand, erlaubt 0 bis 100000 [sofort]
    hafenTonnen: 8000, //               Nachschub am Tag über einen eroberten Hafen, erlaubt 0 bis 200000 [sofort]
    mehrFracht: 2.5, //                 so viel mehr als nötig schickt der Nachschub los, wenn unterwegs Schiffe verloren gehen, erlaubt 1 bis 20 [sofort]
    meldenStunden: 240, //              so lange zeigt die Karte versenkte Schiffe, erlaubt 0 bis 5000 [sofort]
  },

  /** „Wo lohnt es sich?“ in der Planungsansicht: wo die Oberfläche einen Angriff vorschlägt. Auf das Spiel selbst wirkt nichts davon. */
  lohnt: {
    stueckZellen: 4, //                 so viele Frontzellen bekommen gemeinsam eine Zahl, erlaubt 1 bis 20 [sofort]
    tiefeZellen: 2, //                  so tief ist der Einbruch, für den sie gilt, eine Zelle sind rund 45 km, erlaubt 1 bis 6 [sofort]
    weitKm: 350, //                     weiter weg sucht die Oberfläche keine Ziele, erlaubt 50 bis 2000 [sofort]
    geprueft: 14, //                    so viele Orte rechnet sie durch, erlaubt 1 bis 50 [sofort]
    gezeigt: 5, //                      so viele zeigt sie, erlaubt 1 bis 20 [sofort]
    knotenAb: 4, //                     Bahnlinien, die sich an einem Bahnknoten treffen, erlaubt 2 bis 6 [sofort]
    grossstadtAb: 500_000, //           Einwohner, erlaubt 10000 bis 20000000 [sofort]
    /** Gewicht je Grund für die Reihenfolge, erlaubt 0 bis 20 [sofort] */
    gewichte: { hauptstadt: 4, grossstadt: 3, depot: 2, bahnknoten: 1, hafen: 1.5, kessel: 3 },
  },

  /** Einschätzung vor einem Angriff: Wahrscheinlichkeit, dass das Ziel in dieser Zeit fällt */
  aussicht: {
    tage: 30, //                        erlaubt 5 bis 365 [sofort]
    nahKm: 400, //                      Brigaden, die weiter vom Standort ihrer Armee weg sind, zählen nicht, sie marschieren noch, erlaubt 50 bis 5000 [sofort]
    /** Gewichte der logistischen Rechnung, geeicht mit scripts/aussicht.ts. Nach Änderungen am Kampf neu eichen, erlaubt -20 bis 20 [sofort] */
    gewichte: {
      grund: -1.67,
      tor: 0.36, //                     Übermacht an der Einbruchstelle
      weg: 0.22, //                     am Weg
      umkreis: 0.42, //                 im weiten Umkreis
      zellen: -1.01, //                 Länge des Wegs
      gelaende: 0.5,
      fluss: -0.75,
      plan: 0.15,
      orga: 0.43,
      vorrat: 0.43,
      unbekannt: 1.19, //               Wo niemand gesehen wird, steht meist auch weniger
      vorsichtig: -0.1,
      entschlossen: 0.16,
      durchbruch: -0.4,
      breit: 0,
      umgeht: -1.4, //                  Vorbei an einem Ort mit Vorgabe „umgehen“, geeicht mit scripts/umgang.ts
    },
    /**
     * Zuschlag für gezeichnete Linien: Grundwert, Länge der Linie, Übermacht über die Gegner auf der Linie, Länge des Wegs,
     * erlaubt -20 bis 20. Zuletzt die Faktoren für Dauer und Verluste, erlaubt 0.1 bis 10 [sofort]
     */
    linie: [0.35, -1.11, 0.58, -0.87, 1.7, 1.4],
    /**
     * Dauer bis zum Ziel, logarithmisch: Grundwert, Länge des Wegs, Übermacht an der Einbruchstelle, Vorrat, erlaubt -20 bis 20.
     * Zuletzt der Faktor von der Mitte zum Rand der Spanne, in der die Hälfte aller Fälle liegt, erlaubt 1 bis 20 [sofort]
     */
    dauer: [2.15, 0.6, -0.25, -0.68, 1.6],
    /** Verlustanteil ebenso: Grundwert, Länge des Wegs, Übermacht im weiten Umkreis, Vorrat, Faktor zum Rand [sofort] */
    verluste: [-4.16, 0.3, -0.6, 1.56, 3.5],
    /**
     * Angriff von Hand auf die Zelle nebenan, geeicht mit scripts/truppen.ts: Fällt sie binnen so vieler Tage (erlaubt 1 bis 60)?
     * Übermacht über die Gegner im Ziel und daneben, über die im weiten Umkreis, dazu Umstände, erlaubt -20 bis 20 [sofort]
     */
    hand: {
      tage: 7,
      grund: -1.01,
      tor: 0.74,
      umkreis: 0.2,
      gelaende: -0.96,
      fluss: -0.86,
      vorrat: 1.11,
      unbekannt: 1.91, //               wo niemand gemeldet ist, steht oft auch niemand
      anmarsch: -0.74, //               je Tag, bis die Letzten da sind
    },
    spanne: 0.4, //                     halbe Breite der angezeigten Spanne bei voller Aufklärung, erlaubt 0 bis 5 [sofort]
    spanneUnbekannt: 0.7, //            zusätzlich, wenn vom Weg nichts bekannt ist, erlaubt 0 bis 5 [sofort]
  },
  /** Planspiel: Was jeder Lauf für das annimmt, was die eigene Aufklärung nicht weiß. Spannen, geeicht mit scripts/planspiel.ts */
  planspiel: {
    laeufe: 12, //                      so oft wird eine Operation durchgespielt, erlaubt 2 bis 100 [sofort]
    tage: 14, //                        so weit reicht es, erlaubt 3 bis 30 [sofort]
    staerkeGegner: [0.5, 1] as [number, number], //   Stärke des Gegners gegenüber dem Kartenstart, erlaubt 0 bis 3 [sofort]
    reserveNah: 0.5, //                 Teil seiner ungesehenen Truppen nahe der Front, erlaubt 0 bis 1 [sofort]
    reserveKm: 300, //                  so nah, erlaubt 0 bis 3000 [sofort]
    orgaGegner: [0.6, 1] as [number, number], //      seine Kampffähigkeit, erlaubt 0 bis 1 [sofort]
    vorratGegner: [0.6, 1] as [number, number], //    sein Vorrat, erlaubt 0 bis 1 [sofort]
    stellungGegner: [0.4, 1] as [number, number], //  wie tief er eingegraben ist, erlaubt 0 bis 1 [sofort]
    verlustSpanne: 2, //                um so viel weiter als die Durchläufe ist die Spanne der Verluste, erlaubt 1 bis 10 [sofort]
    altVeraltet: 0.8, //                so oft stimmt eine Meldung kurz vor dem Vergessen nicht mehr, erlaubt 0 bis 1 [sofort]
  },
  /** Schwerpunkt, Staffeln, Eingreifreserve und Zange */
  operation: {
    abgabeAmTag: 4, //                  so viele Brigaden bekommt der Schwerpunkt einer Armeegruppe täglich, erlaubt 0 bis 50 [sofort]
    /** Teil aller Brigaden der Gruppe, der am Schwerpunkt stehen soll: leicht, deutlich, alles auf eine Karte */
    anteil: [0.35, 0.5, 0.65], //       erlaubt 0.05 bis 0.95 [sofort]
    mindestJeZelle: 0.4, //             so viele Brigaden je Frontzelle behält, wer abgibt, erlaubt 0 bis 10 [sofort]
    mindestGegen: 1, //               und mindestens diesen Teil der Soldaten, die ihm gegenüber gesichtet sind, erlaubt 0 bis 5 [sofort]
    staffelTiefe: 2, //                 so viele Zellen hinter der Front stehen Staffel und Eingreifreserve, erlaubt 1 bis 10 [sofort]
    abloesenJeBefehl: 2, //             so viele erschöpfte Brigaden löst eine Staffel auf einmal ab, erlaubt 0 bis 50 [sofort]
    durchbruchZellen: 3, //             so viele Zellen muss die vordere Armee nehmen, damit die Staffel nachstößt, erlaubt 1 bis 50 [sofort]
    durchbruchStunden: 48, //           in dieser Zeit, erlaubt 1 bis 1000 [sofort]
    eingreifKm: 300, //                 so weit fährt eine Eingreifreserve, erlaubt 50 bis 5000 [sofort]
    eingreifStand: 0.6, //              sie kommt, sobald der Angreifer in einem Gefecht so klar vorn liegt, erlaubt 0.5 bis 1 [sofort]
    zangeAbstandKm: 60, //              so weit müssen die Arme einer Zange mindestens auseinander beginnen, erlaubt 0 bis 2000 [sofort]
    einbruchStunden: 24, //             Wenn-dann-Befehle: verlorene Zellen aus dieser Zeit zählen als Einbruch, erlaubt 1 bis 500 [sofort]
    einbruchKm: 90, //                  so nah an einer Brigade der Armee, erlaubt 20 bis 1000 [sofort]
    kesselAnteil: 0.3, //               „Kessel droht“: Teil der Armee, der nur noch an einem schmalen Schlauch hängt, erlaubt 0.05 bis 1 [sofort]
    /** „Weiter vorrücken“: Umkreis für das nächste Ziel, nötige Aussicht, Vorbereitung in Prozent, verglichene Städte */
    weiterKm: 300, //                   erlaubt 50 bis 3000 [sofort]
    weiterAb: 0.4, //                   erlaubt 0 bis 1 [sofort]
    weiterVorbereitung: 60, //          erlaubt 0 bis 100 [sofort]
    weiterProbe: 4, //                  erlaubt 1 bis 20 [sofort]
    /** Ein Angriffsplan lässt sich verschieben. Je weiter das erste Ziel wandert, desto mehr Vorbereitung geht verloren. */
    verschiebenKm: 150, //              nach dieser Strecke sind noch 37 % übrig, weiter weg hält ein laufender Angriff an, erlaubt 1 bis 5000 [sofort]
    stecktStunden: 72, //               so lange ohne Geländegewinn, dann gilt eine Phase als stecken geblieben, erlaubt 6 bis 1000 [sofort]
    zieleVorgabe: 60, //                eine neue Phase beginnt, wenn die vorige so viel Prozent ihrer Ziele hat, erlaubt 1 bis 100 [sofort]
    zangeEtappeAbKm: 120, //            ab dieser Länge bekommt ein Arm eine Zwischenetappe, erlaubt 20 bis 5000 [sofort]
  },
  kessel: {
    aufgabeAb: 0.1, //                  unter diesem Vorrat beginnen Eingeschlossene aufzugeben, erlaubt 0 bis 1 [sofort]
    aufgabeJeTag: 0.08, //              Wahrscheinlichkeit je Brigade und Tag bei mittlerer Güte, erlaubt 0 bis 1 [sofort]
    aufgabeStadt: 0.3, //               in einer Großstadt nur dieser Teil davon, erlaubt 0 bis 1 [sofort]
    ausbruchGeraet: 0.5, //             Teil der Fahrzeuge, Panzer und Geschütze, der beim Ausbruch zurückbleibt, erlaubt 0 bis 1 [sofort]
    ausbruchVerbrauch: 0.4, //          ohne Tross verbrauchen Ausbrechende nur diesen Teil des Nachschubs, erlaubt 0 bis 5 [sofort]
    ausbruchTempo: 0.7, //              Marsch durch die Lücke, wie feindesland. Wer nur durch will, sichert kein Gelände, erlaubt 0.05 bis 1 [sofort]
    ausbruchNaehe: 0.25, //             wie feindNaehe, für Ausbrechende, erlaubt 0 bis 20 [sofort]
    sammelStunden: 18, //               so lange sammeln sich die Ausbrechenden höchstens vor dem Stoß, erlaubt 0 bis 500 [sofort]
    lueckenTempo: 1, //               so schnell kommt ein Ausbruch durch einen Ring, in dem kaum jemand steht, gemessen am freien Marsch. Je dichter der Riegel, desto langsamer, erlaubt 0 bis 5 [sofort]
    korridorVerlust: 0.06, //           Teil der Leute, der auf jeder Zelle des Wegs hinaus liegen bleibt, je kampffähiger Feindbrigade daneben (höchstens vier), erlaubt 0 bis 1 [sofort]
    korridorGeraet: 0.22, //             dasselbe für Fahrzeuge, Panzer und Geschütze, erlaubt 0 bis 1 [sofort]
    abloesenUnter: 0.35, //             darunter wird eine Brigade an der Spitze des Ausbruchs abgelöst, erlaubt 0 bis 1 [sofort]
    entsatzStunden: 36, //              so lange stellt sich eine Armee bereit, bevor sie von außen zu einem Kessel durchstößt, erlaubt 0 bis 500 [sofort]
    entsatzVerhaeltnis: 0.5, //         Kräfteverhältnis, ab dem sie angreift. Wer Eingeschlossene holt, wagt mehr als sonst, erlaubt 0 bis 10 [sofort]
    ausbruchGegner: 3, //               so viele Marschstunden Umweg ist jede gesichtete Brigade im Ring wert, erlaubt 0 bis 200 [sofort]
    ausbruchEinzeln: 12, //             Umweg in Stunden, den ein Tor wert ist, das aus mehreren Richtungen angreifbar ist, erlaubt 0 bis 200 [sofort]
    ausbruchJeKm: 0.25, //              Umweg in Stunden, den jeder Kilometer zwischen Truppe und Tor zählt, erlaubt 0 bis 10 [sofort]
    ausbruchEnde: 0.4, //               Wahrscheinlichkeit je Tag, dass sich eine Brigade ohne jeden Vorrat beim Ausbruch auflöst, erlaubt 0 bis 1 [sofort]
    sickernKm: 150, //                  so nah an der eigenen Linie schlagen sich Reste zu Fuß durch, erlaubt 0 bis 1000 [sofort]
    sickernAnteil: 0.75, //              so viele von ihnen kommen an, erlaubt 0 bis 1 [sofort]
  },
  nachschub: {
    alleStunden: 6, //                  so oft wird Nachschub verteilt, erlaubt 1 bis 24 [sofort]
    tonnenJeGranate: 0.05, //           erlaubt 0 bis 1 [sofort]
    kampfFaktor: 2, //                  Mehrbedarf im Gefecht, erlaubt 1 bis 10 [sofort]
    bahnTonnen: 12000, //               Kapazität je Zelle und Tag, erlaubt 0 bis 200000 [sofort]
    fernTonnen: 5000, //                erlaubt 0 bis 200000 [sofort]
    strasseTonnen: 1800, //             erlaubt 0 bis 200000 [sofort]
    querfeldeinTonnen: 250, //          erlaubt 0 bis 200000 [sofort]
    kesselZellen: 80, //                abgeschnittene Gebiete bis zu dieser Größe bekommen keinen Nachschub, erlaubt 0 bis 2000 [sofort]
    reichweite: 40, //                  Wegstunden ab Depot, bei denen noch ein Drittel ankommt, erlaubt 5 bis 500 [sofort]
    depotAb: 300000, //                 Städte ab so vielen Einwohnern sind Depots, erlaubt 10000 bis 10000000 [sofort]
    auffuellenJeTag: 1, //              so schnell füllen sich Vorräte bei voller Versorgung, erlaubt 0.05 bis 10 [sofort]
    vorratTage: 5, //                   so lange hält eine abgeschnittene Brigade durch, erlaubt 1 bis 60 [sofort]
  },

  aufklaerung: {
    grund: 1, //                        Sichtweite jeder Brigade in Zellen zu 45 km, erlaubt 0 bis 5 [sofort]
    mitAufklaerern: 2, //               Sichtweite mit Aufklärungsbataillon, erlaubt 0 bis 6 [sofort]
    fehlerNah: 0.1, //                  Schätzfehler direkt vor der Front, erlaubt 0 bis 1 [sofort]
    fehlerFern: 0.4, //                 Schätzfehler am Rand der Sicht, erlaubt 0 bis 1 [sofort]
    behalten: 240, //                   so viele Stunden bleiben alte Sichtungen auf der Karte, erlaubt 0 bis 5000 [sofort]
    fehlerStoerung: 0.1, //             zusätzlicher Fehler, wenn dort ein Störbataillon steht, erlaubt 0 bis 1 [sofort]
    luftbildAb: 0.2, //                 ab diesem Vorteil in der Luft sieht man Flugplätze und Flugabwehr einer Zone, erlaubt -1 bis 1 [sofort]
    lageBonus: 0.15, //                 Wirkung mit guter gegen ohne Aufklärung, erlaubt 0 bis 1 [sofort]
  },

  ruestung: {
    anteil: 0.3, //                     Teil des Militäretats für Gerät und Munition, erlaubt 0 bis 1 [sofort]
    friedensanteil: 0.15, //            davon im Frieden ausgelastet, erlaubt 0 bis 1 [sofort]
    kriegswirtschaftTage: 365, //       bis zur vollen Auslastung im Krieg, erlaubt 1 bis 3000 [sofort]
    /**
     * Kosten je Stück in Millionen US-Dollar: Ausrüstung je Soldat, Fahrzeug, Panzer, Geschütz, Granate,
     * Kampfflugzeug, Kampfhubschrauber, Flugabwehr nah, mittel, weit (je Batterie),
     * Abwehrmunition nah, Abfangrakete mittel, Abfangrakete weit, Angriffsdrohne, Marschflugkörper, ballistische Rakete, Frontdrohne,
     * Flugzeugträger, großes Kampfschiff, Korvette oder Boot, U-Boot, Landungsschiff, Seedrohne, Seezielrakete, Bordabwehrrakete
     */
    kosten: [0.012, 2.5, 5, 3, 0.005, 70, 30, 8, 80, 400, 0.02, 0.8, 3, 0.08, 1.5, 4, 0.001, 9000, 1100, 120, 1200, 450, 0.3, 1.8, 1.5], // erlaubt 0.0001 bis 50000 [sofort]
    /** Aufteilung der Rüstung in Prozent, gleiche Reihenfolge */
    startLinien: [10, 17, 10, 10, 20, 9, 2, 2, 2, 2, 2, 2, 3, 3, 2, 2, 2, 1, 3, 2, 2, 1, 1, 1, 1], // erlaubt 0 bis 100 [neue Partie]
    anlaufTage: 120, //                 bis eine neue Linie voll läuft, erlaubt 1 bis 1000 [sofort]
    kaufkraftBezug: 50000, //           Wirtschaftsleistung je Kopf in US-Dollar ohne Preisvorteil, erlaubt 1000 bis 500000 [sofort]
    kaufkraftHoechstens: 5, //          so viel günstiger wird es höchstens, erlaubt 1 bis 50 [sofort]
    kaufkraft: 0.45, //                 so viel günstiger bauen ärmere Staaten, 0 = gar nicht, erlaubt 0 bis 1 [sofort]
    startLager: 0.2, //                 Gerät im Depot beim Start, Anteil am Bestand der Truppe, erlaubt 0 bis 5 [neue Partie]
  },

  /** Rohstoffe immer in der Reihenfolge Öl, Stahl, Chips. Mengen je Staat: src/shared/rohstoffe.ts */
  industrie: {
    /** Mobilmachung: Frieden, Vorrang für Rüstung, Kriegswirtschaft, alles für den Krieg */
    auslastung: [0, 0.5, 1, 1.25], //   Ziel der Kriegswirtschaft je Stufe, erlaubt 0 bis 3 [sofort]
    verschleiss: [-0.0003, 0.00005, 0.00025, 0.0012], // so viel Wirtschaftsleistung kostet ein Tag, negativ = Erholung, erlaubt -0.1 bis 0.1 [sofort]
    verschleissHoechstens: 0.5, //      mehr geht dadurch nie verloren, erlaubt 0 bis 0.9 [sofort]
    zivilSparen: [0, 0.1, 0.25, 0.4], // so viel Mangel fängt die Bevölkerung je Stufe ab, erlaubt 0 bis 0.9 [sofort]
    traege: 60, //                      Tage, in denen die Wirtschaft auf eine neue Lage reagiert, erlaubt 1 bis 1000 [sofort]
    vorratTage: [75, 60, 90], //        Vorrat an Rohstoffen in Tagen, erlaubt 0 bis 2000 [sofort]
    auffuellen: 0.25, //                Tage Vorrat, die an einem Tag dazukommen, erlaubt 0 bis 10 [sofort]
    kriegsbedarf: [0.15, 0.3, 0.25], // Mehrbedarf bei voller Kriegswirtschaft, Anteil am üblichen Verbrauch, erlaubt 0 bis 5 [sofort]
    umlenkung: 2, //                    so viel mehr als üblich verkaufen offene Märkte, erlaubt 0 bis 20 [sofort]
    schleichhandel: [0.4, 0.45, 0.5], // Teil des Fehlenden, der über Dritte kommt, erlaubt 0 bis 1 [sofort]
    kraftstoffEinfuhr: 0.9, //          Teil der Öleinfuhr, der auch ohne eigene Raffinerie als fertiger Kraftstoff kommt, erlaubt 0 bis 1 [sofort]
    landweg: 0.85, //                    so viel Handel läuft über Nachbarn, wenn die See zu ist, erlaubt 0 bis 1 [sofort]
    vorprodukte: 0.7, //                Gewicht der übrigen Einfuhr für die Rüstung, erlaubt 0 bis 2 [sofort]
    handelsverlust: 0.12, //            Wirtschaftsleistung, die ein Handelsabbruch mit aller Welt kostet, erlaubt 0 bis 1 [sofort]
    mangelWirkung: [0.5, 0.15, 0.15], // so stark drückt fehlender Rohstoff die Wirtschaft, erlaubt 0 bis 1 [sofort]
    oelWirkung: 0.8, //                 so stark bremst fehlender Treibstoff Nachschub und Flugbetrieb, erlaubt 0 bis 1 [sofort]
    stromReserve: 0.25, //              so viel Kraftwerksleistung darf ohne Folgen ausfallen, erlaubt 0 bis 0.9 [sofort]
    stromWirkung: 0.6, //               so stark bremst Strommangel Betriebe, erlaubt 0 bis 1 [sofort]
    raffinerieReserve: 0.15, //         dasselbe für Raffinerien, erlaubt 0 bis 0.9 [sofort]
    raffinerieAb: 150, //               Tausend Barrel am Tag, ab denen ein Staat eigene Raffinerien hat, erlaubt 10 bis 5000 [neue Partie]
    /** Anteil von Stahl und Chips an jedem Gut, gleiche Reihenfolge wie bei den Kosten in `ruestung` */
    stahlAnteil: [
      0.1, 0.6, 0.8, 0.8, 0.8, 0.3, 0.3, 0.4, 0.3, 0.3, 0.3, 0.2, 0.2, 0.1, 0.2, 0.3, 0, 0.8, 0.7, 0.7, 0.7, 0.8, 0.2, 0.2, 0.2,
    ], // erlaubt 0 bis 1 [sofort]
    chipAnteil: [
      0.05, 0.1, 0.3, 0.1, 0, 0.8, 0.6, 0.5, 0.8, 0.9, 0.7, 0.9, 0.9, 0.6, 0.9, 0.7, 0.7, 0.4, 0.5, 0.4, 0.5, 0.2, 0.6, 0.9, 0.9,
    ], // erlaubt 0 bis 1 [sofort]
    beschaedigtJeVerlust: 0.6, //       beschädigte Fahrzeuge und Geschütze je zerstörtem, erlaubt 0 bis 10 [sofort]
    werkstattTage: 30, //               mittlere Zeit in der Werkstatt, erlaubt 1 bis 1000 [sofort]
    schrott: 0.25, //                   Teil, der sich nicht mehr lohnt, erlaubt 0 bis 1 [sofort]
    lieferTage: 7, //                   Waffenlieferung unterwegs, erlaubt 0 bis 300 [sofort]
    lieferungAb: 0.2, //                so offen muss der Weg für Lieferungen sein, erlaubt 0 bis 1 [sofort]
    /** Forschung: Einsatz aus, niedrig, mittel, hoch */
    forschungTempo: [0, 1, 1.6, 2.2], // erlaubt 0 bis 20 [sofort]
    forschungKostet: [0, 0.03, 0.08, 0.16], // Anteil der Rüstung, erlaubt 0 bis 1 [sofort]
    forschungTage: 120, //              Tage für die erste Stufe, jede weitere dauert entsprechend länger, erlaubt 1 bis 5000 [sofort]
    forschungStufen: 5, //              erlaubt 1 bis 20 [sofort]
    fertigungJeStufe: 0.05, //          mehr Rüstung, erlaubt 0 bis 1 [sofort]
    werkstoffeSparen: 0.07, //          weniger Stahl und Chips, erlaubt 0 bis 0.15 [sofort]
    wartungJeStufe: 0.12, //            schnellere Werkstatt, weniger Schrott, erlaubt 0 bis 0.2 [sofort]
    heerJeStufe: 0.02, //               mehr Feuerkraft am Boden, erlaubt 0 bis 1 [sofort]
    abwehrJeStufe: 0.03, //             höhere Trefferquote der Luftabwehr, erlaubt 0 bis 1 [sofort]
    drohnenJeStufe: 0.06, //            wirksamere Frontdrohnen, erlaubt 0 bis 1 [sofort]
  },

  menschen: {
    /** Aushebung je Million Einwohner und Tag: Freiwillige, begrenzt, Wehrpflicht, alles */
    aushebung: [1, 8, 24, 60], //       erlaubt 0 bis 1000 [sofort]
    /** So viel Rüstung kostet die Stufe */
    aushebungKostet: [0, 0.03, 0.1, 0.25], // erlaubt 0 bis 1 [sofort]
    ausbildungTage: 60, //              Rekruten bis zur Truppe, erlaubt 1 bis 1000 [sofort]
    brigadeTage: 90, //                 Aufstellung einer neuen Brigade, erlaubt 1 bis 1000 [sofort]
    startReserve: 0.15, //              ausgebildete Reserve beim Start, Anteil an der Truppe, erlaubt 0 bis 5 [neue Partie]
    inAufstellung: 0.25, //             höchstens so viele Brigaden gleichzeitig im Aufbau, Anteil am Bestand, erlaubt 0 bis 5 [sofort]
    auffrischenProTag: 0.05, //         höchstens so viel Ersatz am Tag, Anteil am Soll, erlaubt 0 bis 1 [sofort]
  },

  diplomatie: {
    vorlaufStunden: 72, //              von der Kriegserklärung bis zum Krieg, erlaubt 0 bis 1000 [sofort]
    kuendigungStunden: 240, //          so lange gilt ein gekündigtes Bündnis weiter, erlaubt 0 bis 5000 [sofort]
    angebotStunden: 240, //             danach verfällt ein Angebot, erlaubt 1 bis 5000 [sofort]
    rueckkehrStunden: 240, //           Heimweg von Truppen, die nach einer Waffenruhe im Ausland stehen, erlaubt 1 bis 5000 [sofort]
    ruheTage: 90, //                    nach einer Waffenruhe kein neuer Krieg, erlaubt 0 bis 3000 [sofort]
    abstimmungStunden: 240, //          so lange stimmen die Mitglieder über einen Beitritt ab, erlaubt 1 bis 5000 [sofort]
    beitrittMehrheit: 0.67, //          nötiger Anteil der abgegebenen Stimmen, erlaubt 0 bis 1 [sofort]
    buendeJeStaat: 3, //                so vielen Allianzen kann ein Staat angehören, erlaubt 1 bis 20 [sofort]
  },

  frieden: {
    anteilHoechstens: 30, //            Reparationen: höchster Anteil der Rüstung in Prozent, erlaubt 0 bis 90 [sofort]
    tageHoechstens: 1095, //            Reparationen: längste Dauer, erlaubt 0 bis 5000 [sofort]
    ruheMindestens: 90, //              kürzeste Friedenspflicht in Tagen, erlaubt 0 bis 3000 [sofort]
    ruheHoechstens: 3650, //            längste Friedenspflicht, erlaubt 1 bis 10000 [sofort]
    regionenHoechstens: 40, //          so viele Regionen lassen sich einzeln regeln, erlaubt 1 bis 200 [sofort]
    // So wägt die KI ab, in Punkten. 100 Punkte sind die ganze Wirtschaft des kleineren der beiden Staaten.
    grundwunsch: 2, //                  so viel ist ihr Frieden immer wert, erlaubt 0 bis 100 [sofort]
    muedigkeit: 25, //                  dazu je nach fehlendem Rückhalt, erlaubt 0 bis 200 [sofort]
    lage: 8, //                         mehr, wenn sie zurückweicht, weniger, wenn sie vorrückt, erlaubt 0 bis 200 [sofort]
    untergang: 40, //                   dazu, wenn ihr die Kapitulation droht, erlaubt 0 bis 200 [sofort]
    anspruch: 0.35, //                  Wert eines verlorenen, aber noch beanspruchten Gebiets, erlaubt 0 bis 1 [sofort]
    titel: 0.4, //                      Mehrwert, wenn besetztes Land rechtmäßig wird, erlaubt 0 bis 1 [sofort]
    reparationen: 25, //                Punkte für ein Jahr lang die ganze Rüstung, erlaubt 0 bis 200 [sofort]
    neutralitaet: 3, //                 so ungern gibt sie ihre Bündnisse auf, erlaubt 0 bis 100 [sofort]
  },

  rueckhalt: {
    grund: 75, //                       Rückhalt im Frieden, 0 bis 100 [sofort]
    startKrieg: 62, //                  Rückhalt in Staaten, die beim Start im Krieg sind, erlaubt 0 bis 100 [neue Partie]
    muedigkeit: 0.012, //               Verlust an jedem Kriegstag, erlaubt 0 bis 5 [sofort]
    verluste: 0.0016, //                Verlust je Gefallenem und Million Einwohner, erlaubt 0 bis 1 [sofort]
    mangel: 0.03, //                    Verlust am Tag, wenn ein Rohstoff ganz fehlt oder der Strom ganz ausfällt, erlaubt 0 bis 5 [sofort]
    landVerlust: 0.6, //                Verlust je Prozent verlorener Wirtschaft im eigenen Land, erlaubt 0 bis 10 [sofort]
    landGewinn: 0.3, //                 Gewinn je Prozent dazugewonnener Wirtschaft, erlaubt 0 bis 10 [sofort]
    verteidiger: 0.7, //                wer angegriffen wurde, ermüdet nur mit diesem Teil, erlaubt 0 bis 1 [sofort]
    erholung: 0.08, //                  Punkte am Tag zurück zum Grundwert im Frieden, erlaubt 0 bis 10 [sofort]
    voll: 45, //                        darunter leiden Aushebung, Rüstung und Truppe, erlaubt 1 bis 100 [sofort]
    /** So viel fehlt bei Rückhalt 0: Rekruten, Rüstung, Kampfkraft */
    wirkung: [0.6, 0.45, 0.3], //       erlaubt 0 bis 1 [sofort]
  },

  besatzung: {
    /** Selbstverwaltung, Militärverwaltung, harte Hand */
    ertrag: [0.25, 0.45, 0.6], //       so viel vom Wert des Landes nutzt der Besatzer, erlaubt 0 bis 1 [sofort]
    widerstand: [40, 65, 90], //        dahin strebt der Widerstand ohne Truppen vor Ort, erlaubt 0 bis 100 [sofort]
    start: 25, //                       Widerstand in frisch erobertem Land, erlaubt 0 bis 100 [sofort]
    halbeJeTausend: 10, //              so viele Soldaten je 1.000 Einwohner halbieren ihn, erlaubt 0.1 bis 500 [sofort]
    tempo: 0.02, //                     tägliche Annäherung, erlaubt 0 bis 1 [sofort]
    ohneStaat: 0.7, //                  Rest des Widerstands, wenn der rechtmäßige Staat kapituliert hat, erlaubt 0 bis 1 [sofort]
    anschlaege: 5, //                   Verluste des Besatzers am Tag je Million Einwohner bei vollem Widerstand, erlaubt 0 bis 1000 [sofort]
    nachschub: 0.6, //                  so viel Transport geht bei vollem Widerstand verloren, erlaubt 0 bis 1 [sofort]
    ertragBremse: 0.5, //               so viel Ertrag geht bei vollem Widerstand verloren, erlaubt 0 bis 1 [sofort]
    warnungAb: 50, //                   ab hier meldet der Stab wachsenden Widerstand, erlaubt 1 bis 100 [sofort]
  },

  ki: {
    faengtKriegeAn: false, //           true = die KI erklärt auch von sich aus Krieg [sofort]
    kriegslust: 0.002, //               Wahrscheinlichkeit je Staat und Tag, wenn erlaubt, erlaubt 0 bis 1 [sofort]
    angriffAb: 1.75, //                 geschätzte Übermacht für einen Großangriff, erlaubt 0.5 bis 10 [sofort]
    eiferAngreifer: 0.6, //            wer den Krieg begann, greift schon bei diesem Teil davon an, erlaubt 0.1 bis 2 [sofort]
    hilfsanteil: 0.35, //               Teil der Truppen für Verbündete, erlaubt 0 bis 1 [sofort]
    verschiebenAmTag: 6, //             so viele Brigaden schickt sie täglich in bedrohte Abschnitte, erlaubt 0 bis 50 [sofort]
    gegnerJeGrundlast: 8000, //         so viele gesichtete Feinde wiegen so viel wie eine Zelle Front, erlaubt 100 bis 1000000 [sofort]
    buendelt: true, //                  true = sie bildet Schwerpunkte statt überall gleich stark zu stehen [sofort]
    schwerpunktAb: 1.1, //              so viel mehr als für einen Angriff nötig muss die gebündelte Übermacht versprechen, erlaubt 0.1 bis 10 [sofort]
    schwerpunktStufe: 0, //             wie stark sie bündelt: 0 leicht, 1 deutlich, 2 alles auf eine Karte [sofort]
    schwerpunktTage: 21, //             so oft prüft sie den Schwerpunkt neu, erlaubt 1 bis 1000 [sofort]
    haeltReserve: true, //              true = sie hält eine Eingreifreserve hinter der Front [sofort]
    /** Große Angriffe als Operation in Phasen: fesseln, durchstoßen, ausweiten, mit Luftwaffe und Fernschlägen */
    plantOperationen: false, //         true = sie plant sie. Gemessen kostet das beide Seiten weniger, bringt ihr aber kein Gelände, darum aus [sofort]
    operationArmeen: 2, //              ab so vielen freien Armeen an der Front, erlaubt 2 bis 100 [sofort]
    operationAb: 0.2, //               ab dieser Aussicht für den Hauptstoß, erlaubt 0 bis 1 [sofort]
    operationKm: 700, //                so nah am Schwerpunkt müssen die anderen stehen, erlaubt 50 bis 5000 [sofort]
    operationVorbereitung: 0.5, //      Start, sobald der Plan des Hauptstoßes so weit ist, erlaubt 0 bis 1 [sofort]
    operationVorlauf: 0, //            und dann nach so vielen Stunden, erlaubt 0 bis 720 [sofort]
    operationFeuer: 12, //              Stunden Vorbereitungsfeuer auf die Einbruchstelle, 0 = keins, erlaubt 0 bis 96 [sofort]
    operationTage: 45, //               länger dauert keine, erlaubt 1 bis 1000 [sofort]
    operationSteckt: 7, //              Abbruch, wenn der Hauptstoß so viele Tage feststeckt, erlaubt 0 bis 1000 [sofort]
    operationLuft: 0.5, //              dieser Teil der erreichbaren Geschwader hilft, erlaubt 0 bis 1 [sofort]
    operationFern: 0.4, //              dieser Teil der Fernwaffen im Lager, erlaubt 0 bis 1 [sofort]
    operationFernKm: 350, //            Schläge gelten Orten so nah am Ziel, erlaubt 10 bis 5000 [sofort]
    operationZiele: 3, //               höchstens so viele Orte, erlaubt 0 bis 6 [sofort]
    fesselnArmeen: 2, //                so viele Nachbarn binden den Gegner, erlaubt 0 bis 10 [sofort]
    fesselnAb: 0.8, //                  aber nur ab dieser geschätzten Übermacht, erlaubt 0 bis 10 [sofort]
    fesselnStunden: 24, //              so lange vor dem Hauptstoß, erlaubt 0 bis 720 [sofort]
    ziehtFeuerZusammen: true, //        true = sie lenkt Artillerie auf Abwehrgefechte, die auf der Kippe stehen [sofort]
    feuerBeimAngriff: false, //         true = auch für eigene Angriffe. Das trieb die Verluste im Stellungskrieg über das Band, ohne Gelände zu bringen [sofort]
    feuerAlleStunden: 6, //             so oft sieht sie danach, erlaubt 1 bis 1000 [sofort]
    feuerSpanne: [35, 60], //           zwischen diesen geschätzten Ständen in Prozent lohnt es, erlaubt 0 bis 100 [sofort]
    feuerJeStunde: 40, //               ab so vielen Schuss je Stunde einer Armee, erlaubt 0 bis 100000 [sofort]
    feuerStunden: 24, //                so lange schießt sie, erlaubt 1 bis 1000 [sofort]
    verlustgrenze: 0, //                nach so viel Prozent Verlusten macht ihr Angriff Pause, 0 = nie (bringt ihr gemessen nichts), erlaubt 0 bis 100 [sofort]
    /** Vorbereitungen des Gegners deuten: Aufmarsch, Artilleriefeuer, verratene Pläne */
    deutet: false, //                   true = sie verlegt danach Reserven. Gemessen hält sie damit nicht mehr Gelände, darum aus [sofort]
    alarmWachstum: 1.3, //              so stark müssen die gemeldeten Truppen vor einer Armee über das Gewohnte wachsen, erlaubt 1 bis 10 [sofort]
    alarmSoldaten: 8000, //             und mindestens um so viele Soldaten, erlaubt 0 bis 1000000 [sofort]
    alarmGewoehnung: 14, //             nach so vielen Tagen gilt ein Aufmarsch als gewohnt, erlaubt 1 bis 365 [sofort]
    alarmTage: 5, //                    so lange wirkt das letzte Zeichen nach, erlaubt 1 bis 100 [sofort]
    alarmKm: 120, //                    so weit um die Stelle reicht ein Alarm, erlaubt 30 bis 1000 [sofort]
    alarmGewicht: 1.6, //               so viel mehr Truppen bekommt ein bedrohter Abschnitt, erlaubt 1 bis 20 [sofort]
    reserveAbArmeen: 4, //              sobald so viele Armeen an der Front stehen, erlaubt 2 bis 100 [sofort]
    zieleProbe: 4, //                   so viele Städte vergleicht sie nach der Aussicht, bevor sie ein Ziel wählt. 1 = nur nach Größe, erlaubt 1 bis 20 [sofort]
    zange: true, //                     true = sie plant Zangenangriffe, wo der Frontverlauf es anbietet [sofort]
    zangeAb: 1.4, //                    so viel mehr Übermacht als für einen einfachen Angriff verlangt sie für beide Arme, erlaubt 0.1 bis 20 [sofort]
    zangeKm: 250, //                    so lang darf ein Arm höchstens sein, erlaubt 50 bis 2000 [sofort]
    gemeinsamAb: 0.35, //               ab dieser Aussicht macht sie bei der Operation eines Verbündeten mit, erlaubt 0 bis 1 [sofort]
    gemeinsamKm: 400, //                so weit darf ihr Ziel dafür entfernt sein, erlaubt 50 bis 3000 [sofort]
    gemeinsamTage: 14, //               so lange wartet sie dann auf den Start, erlaubt 1 bis 365 [sofort]
    beweglichUnter: 0.6, //             unter dieser geschätzten Stärke gegenüber dem Gegner verteidigt sie beweglich, 0 = nie, erlaubt 0 bis 10 [sofort]
    tauschtGeneraele: true, //          true = sie gibt dem Schwerpunkt einen Angreifer als General [sofort]
    ausbruchBisKm: 150, //              so nah an der eigenen Linie brechen eingeschlossene Truppen aus, erlaubt 0 bis 2000 [sofort]
    entsatzBisKm: 250, //               so weit entfernten Eingeschlossenen kommt sie von außen entgegen, erlaubt 0 bis 2000 [sofort]
    entsatzAb: 0.6, //                  dafür genügt dieser Teil der Übermacht, ab der sie sonst angreift, erlaubt 0 bis 5 [sofort]
    raeumenAb: 1.5, //                  Übermacht, ab der sie einen Kessel räumt statt ihn auszuhungern, erlaubt 0 bis 20 [sofort]
    frontanteil: 0.95, //               höchstens so viel der Truppe steht an der Front, erlaubt 0.1 bis 1 [sofort]
    brigadenJeFrontzelle: 3, //         so dicht will sie eine Front besetzen, erlaubt 0.2 bis 20 [sofort]
    pausenOrga: 0.5, //                 unter dieser mittleren Kampffähigkeit bricht sie Angriffe ab, erlaubt 0 bis 1 [sofort]
    friedenswille: 0.004, //            tägliche Wahrscheinlichkeit, bei festgefahrener Front Waffenruhe anzubieten, erlaubt 0 bis 1 [sofort]
    bewegungFest: 0.15, //              so viele Zellen am Tag gelten noch als festgefahren, erlaubt 0 bis 100 [sofort]
    paktBereitschaft: 0.25, //          Anteil der Staaten, die auch ohne gemeinsame Verbündete einen Pakt schließen, erlaubt 0 bis 1 [sofort]
    totalAb: 0.1, //                    ab diesem Verlust an Wirtschaft im eigenen Land setzt sie alles auf den Krieg, erlaubt 0 bis 1 [sofort]
    luftanteil: 0.33, //                Teil der Rüstung für Luftwaffe, Flugabwehr und Fernwaffen, erlaubt 0 bis 0.9 [sofort]
    /** Angriffsdrohnen, Marschflugkörper, ballistische Raketen: So viele Startvorräte bestellt der Stab im Krieg je Planungszeitraum nach */
    fernNachbau: [6, 0.8, 0.8], //      erlaubt 0 bis 100 [sofort]
    seeUebermacht: 1.4, //              geschätzte Übermacht, ab der eine Flotte vor feindliche Küsten geht, erlaubt 0.5 bis 20 [sofort]
    seeMeiden: 0.6, //                  unter diesem Verhältnis bleibt sie im Hafen, erlaubt 0 bis 5 [sofort]
    landet: true, //                    true = die KI plant auch Landungen an feindlichen Küsten [sofort]
    landungVorteil: 0.35, //            dafür nötiger Vorteil zur See vor der Küste, erlaubt -1 bis 1 [sofort]
    landungBrigaden: 3, //              dafür nötiger Platz auf Landungsschiffen in Brigaden, erlaubt 1 bis 50 [sofort]
    friedenAbTagen: 30, //              vorher nimmt sie keine Waffenruhe an, erlaubt 0 bis 3000 [sofort]
    friedenFruehestens: 4, //           so früh verhandelt sie, wenn ihr die Kapitulation droht, erlaubt 0 bis 3000 [sofort]
    trendTage: 20, //                   so weit rechnet sie ihre Geländeverluste dafür voraus, erlaubt 0 bis 365 [sofort]
  },

  dienste: {
    plaetzeHoechstens: 6, //            so viele Gruppen hat der größte Staat, für Netze und Abwehr zusammen, erlaubt 1 bis 20 [sofort]
    plaetzeJeZehnfach: 1.5, //          mehr Gruppen je Verzehnfachung der Wirtschaft, erlaubt 0 bis 5 [sofort]
    plaetzeAb: 5000, //                 Wirtschaftsleistung in Millionen US-Dollar, ab der gezählt wird, erlaubt 1 bis 1000000 [sofort]
    wachstum: 0.0061, //                so viel vom Fehlenden baut ein Netz am Tag auf, erlaubt 0 bis 1 [sofort]
    startNetz: 45, //                   Stärke der Netze zwischen Staaten, die beim Start im Krieg sind, erlaubt 0 bis 100 [neue Partie]
    entdeckung: 0.0057, //              Wahrscheinlichkeit am Tag, dass ein Netz bei mittlerer Abwehr auffliegt, erlaubt 0 bis 1 [sofort]
    abwehrGrund: 0.5, //                Teil davon ohne eigene Abwehrgruppen, erlaubt 0 bis 5 [sofort]
    abwehrJePlatz: 0.25, //             zusätzlich je freier Gruppe, erlaubt 0 bis 5 [sofort]
    /** Nötige Stärke für Truppen, für Rüstung und Rückhalt, für Angriffspläne */
    bildAb: [20, 40, 70], //            erlaubt 0 bis 100 [sofort]
    bildAnteil: 0.5, //                 Teil der Verbände, von denen ein volles Netz am Tag erfährt, erlaubt 0 bis 1 [sofort]
    bildFehler: 0.3, //                 Fehler der gemeldeten Stärke, erlaubt 0 bis 1 [sofort]
    cyberAb: 60, //                     Stärke, ab der ein Netz einen Cyberangriff trägt, erlaubt 0 bis 100 [sofort]
    cyberRisiko: 0.35, //               Wahrscheinlichkeit, dass der Angriff zugeordnet wird und das Netz auffliegt, erlaubt 0 bis 1 [sofort]
    cyberPauseTage: 45, //              Pause danach, erlaubt 0 bis 1000 [sofort]
    cyberVerschleiss: 0.25, //          so viel seiner Stärke verliert das Netz dabei, erlaubt 0 bis 1 [sofort]
    /** Strom, Aufklärung, Handel */
    cyberStunden: [36, 120, 168], //    Dauer der Störung, erlaubt 1 bis 1000 [sofort]
    cyberKraft: [0.5, 1, 0.4], //       Ausfall bei voller Stärke, erlaubt 0 bis 1 [sofort]
    cyberFehler: 0.4, //                zusätzlicher Fehler eigener Sichtungen bei gestörter Aufklärung, erlaubt 0 bis 2 [sofort]
  },
  satelliten: {
    bezug: 300, //                      so viele Satelliten sehen eine Gegend mit 63 % Wahrscheinlichkeit je Lagebild, erlaubt 1 bis 10000 [sofort]
    fehler: 0.4, //                     Fehler der geschätzten Stärke, erlaubt 0 bis 1 [sofort]
    stoerenAb: 8, //                    so viele eigene Satelliten setzt das Stören voraus, erlaubt 0 bis 1000 [sofort]
    stoerenStunden: 72, //              Dauer einer Störung, erlaubt 1 bis 1000 [sofort]
    stoerenPauseTage: 14, //            Pause danach, erlaubt 0 bis 1000 [sofort]
    abschussAnteil: 0.25, //            so viel verliert der Gegner durch einen Abschuss, erlaubt 0 bis 1 [sofort]
    abschussPauseTage: 30, //           Pause danach, erlaubt 0 bis 1000 [sofort]
    truemmer: 0.03, //                  so viel verlieren dabei alle Staaten, erlaubt 0 bis 1 [sofort]
    empoerung: 0.5, //                  Teil der übrigen Staaten, die danach keine Technik mehr verkaufen, erlaubt 0 bis 1 [sofort]
    ersatzAmTag: 0.1, //                Ersatz in Prozent des Anfangsbestands, erlaubt 0 bis 100 [sofort]
  },
  abschreckung: {
    /** Wartezeit nach Warnung, Bereitschaft und letzter Warnung bis zum nächsten Schritt, in Spielstunden */
    stufenStunden: [48, 72, 96], //     erlaubt 1 bis 2000 [sofort]
    /** Rückhalt, den eine Drohung am Tag kostet: Warnung, Bereitschaft, letzte Warnung */
    rueckhaltAmTag: [0, 0.05, 0.25], // erlaubt 0 bis 10 [sofort]
    ruheStunden: 72, //                 so lange kein Vormarsch, dann gilt er als eingestellt, erlaubt 1 bis 1000 [sofort]
    pauseStunden: 48, //                Abstand zwischen zwei Einsätzen, erlaubt 1 bis 1000 [sofort]
    gegenschlagStunden: 6, //           danach schlägt eine Atommacht der KI zurück, erlaubt 1 bis 200 [sofort]
    bedenkStunden: 48, //               so lange können Menschen über den Gegenschlag entscheiden, erlaubt 1 bis 1000 [sofort]
    ueberlebt: 0.6, //                  Teil der Sprengköpfe, der einen Erstschlag übersteht, mindestens einer, erlaubt 0 bis 1 [sofort]
    verwuestung: 0.8, //                so viel von Einwohnern und Wirtschaft der getroffenen Stadt fehlt danach, erlaubt 0 bis 1 [sofort]
    orgaDanach: 0.2, //                 Kampffähigkeit von Brigaden in der Umgebung, erlaubt 0 bis 1 [sofort]
    rueckhaltVerlust: 40, //            so viel Rückhalt verliert der Angreifer, erlaubt 0 bis 100 [sofort]
    /** Rest der Einwohner, unter dem die KI warnt, in Bereitschaft geht, zuletzt warnt und ohne Hauptstadt zuschlägt */
    kiAb: [0.85, 0.75, 0.6, 0.55], //   erlaubt 0 bis 1 [sofort]
    kiVerlust: 0.05, //                 Verlust, ab dem die KI einer letzten Warnung glaubt und ein Feind vor der Hauptstadt zur Bereitschaft führt, erlaubt 0 bis 1 [sofort]
    hauptstadtKm: 150, //               so nah gilt als vor der Hauptstadt, erlaubt 0 bis 2000 [sofort]
  },
  /** Was der Stab dem Spieler vorschlägt. Ausgeführt wird nur, was jemand annimmt. */
  vorschlaege: {
    hoechstens: 5, //                   so viele auf einmal, erlaubt 0 bis 30 [sofort]
    jeAnlass: 2, //                     davon höchstens so viele aus demselben Anlass, erlaubt 1 bis 30 [sofort]
    planAb: 0.5, //                     ab dieser mittleren Aussicht lohnt ein Angriff, erlaubt 0 bis 1 [sofort]
    planKm: 300, //                     Umkreis für das Ziel, erlaubt 50 bis 3000 [sofort]
    planProbe: 3, //                    verglichene Orte je Armee, erlaubt 1 bis 10 [sofort]
    planOrga: 0.65, //                  nötige mittlere Kampffähigkeit, erlaubt 0 bis 1 [sofort]
    planVorbereitung: 60, //            der Angriff beginnt ab dieser Vorbereitung in Prozent, erlaubt 0 bis 100 [sofort]
    operationAb: 2, //                  ab so vielen einzelnen Plänen gegen denselben Gegner lohnt eine Operation, erlaubt 2 bis 50 [sofort]
    marschTage: 6, //                   so lange darf eine Reserve zur Front brauchen, erlaubt 0.5 bis 100 [sofort]
    lueckeZellen: 2, //                 ab so vielen unbesetzten Frontzellen nebeneinander gilt es als Lücke, erlaubt 1 bis 50 [sofort]
    lueckeFeindKm: 100, //              und nur, wenn so nah ein Gegner gesichtet ist, erlaubt 0 bis 2000 [sofort]
    entsatzKm: 200, //                  so nah am Kessel muss die Armee für einen Entsatz stehen, erlaubt 0 bis 2000 [sofort]
    luftGeschwader: 2, //               so viele freie Geschwader schlägt er einer Phase ohne Luftunterstützung vor, 0 heißt nie, erlaubt 0 bis 20 [sofort]
    feuerSpanne: [35, 60], //           zwischen diesen Ständen in Prozent steht ein Gefecht auf der Kippe und Feuer lohnt, erlaubt 0 bis 100 [sofort]
    feuerJeStunde: 40, //               ab so vielen Schuss je Stunde in Reichweite schlägt er Feuer vor, 0 heißt nie, erlaubt 0 bis 100000 [sofort]
    feuerStunden: 24, //                so lange soll es dauern, erlaubt 1 bis 1000 [sofort]
    schwachAb: 3, //                    ab dieser Übermacht gilt eine Zelle des Gegners als schwache Stelle, 0 heißt nie, erlaubt 0 bis 20 [sofort]
    schwachZugleich: 2, //              so viele Angriffe von Hand dürfen dabei zugleich laufen, erst danach kommen neue Vorschläge, erlaubt 1 bis 100 [sofort]
    schwachUnbekannt: 800, //           so viele Soldaten rechnet er zu den gemeldeten dazu, erlaubt 1 bis 100000 [sofort]
    schwachStellung: 0.35, //           so weit eingegraben nimmt er den Gegner mindestens an, dazu kommt der Ausbau der eigenen Front, erlaubt 0 bis 1 [sofort]
    schwachFestung: 0.45, //            ist die eigene Front dort stärker ausgebaut, rät er nicht zum Angriff auf die gegenüber, erlaubt 0 bis 1 [sofort]
    schwachOrga: 0.65, //               nur Brigaden mit dieser Kampffähigkeit greifen an, erlaubt 0 bis 1 [sofort]
    schwachVorrat: 0.4, //              und mit diesem Vorrat, erlaubt 0 bis 1 [sofort]
    schwachJeSeite: 5, //               höchstens so viele aus einer Zelle, erlaubt 1 bis 50 [sofort]
    schwachRuhe: 10, //                 nach einem gescheiterten Angriff bleibt die Stelle so viele Spieltage außen vor, erlaubt 0 bis 1000 [sofort]
    abbruchUnter: 45, //                steht ein Angriff von Hand schlechter, rät er zum Abbruch, in Prozent, erlaubt 0 bis 100 [sofort]
    abbruchNach: 12, //                 aber erst nach so vielen Stunden, erlaubt 0 bis 1000 [sofort]
    abbruchOrga: 0.25, //               Brigaden unter dieser Kampffähigkeit sollen zurück zum General, erlaubt 0 bis 1 [sofort]
    ausblendenTage: 5, //               so lange bleibt ein ausgeblendeter Vorschlag weg, in Spieltagen, erlaubt 0 bis 1000 [sofort]
  },
  /** Spielbare Einführung: eine kleine Partie gegen die KI, nur im Speicher des Geräts */
  einfuehrung: {
    wir: "ESP", //                      Staat des Spielers, Kürzel aus drei Buchstaben [neue Partie]
    gegner: "PRT", //                   muss an ihn grenzen [neue Partie]
    /** Brigaden beider Seiten: leicht, mechanisiert, gepanzert */
    brigadenWir: [12, 8, 4], //         erlaubt 0 bis 100 [neue Partie]
    brigadenGegner: [10, 4, 1], //      erlaubt 0 bis 100 [neue Partie]
    seed: 1, //                         Startwert, damit jede Einführung gleich beginnt, erlaubt 1 bis 1000000 [neue Partie]
    friedenAbTagen: 1, //               ab diesem Kriegstag redet der Gegner über Frieden, erlaubt 0 bis 1000 [neue Partie]
    vornAb: 0.6, //                     ab diesem Teil der Truppe an der Front geht es weiter, erlaubt 0 bis 1 [sofort]
    gelaende: 3, //                     so viele Zellen gewinnen, erlaubt 1 bis 50 [sofort]
  },

  /** Lagebericht nach einer Pause */
  lagebericht: {
    /** Erscheint von selbst, wenn seit dem letzten Blick so viele Spielstunden vergangen sind: Dauerwelt, Spielabend */
    abStunden: [72, 240], //            erlaubt 1 bis 10000 [sofort]
    stellen: 3, //                      so viele Orte, an denen du gebraucht wirst, erlaubt 0 bis 20 [sofort]
    meldungen: 5, //                    so viele wichtige Meldungen, erlaubt 0 bis 60 [sofort]
  },

  wertung: {
    verlustGewicht: 40, //              so stark drücken eigene Verluste die Punkte, erlaubt 0 bis 1000 [sofort]
  },

  grenzen: {
    lieferungenJeStaat: 30, //          Waffenlieferungen, die zugleich unterwegs sind, erlaubt 1 bis 500 [sofort]
    aktionenProSekunde: 5, //           je Spieler, erlaubt 1 bis 50 [sofort]
    aktionenStoss: 20, //               kurzzeitig erlaubt, erlaubt 1 bis 200 [sofort]
    brigadenJeStaat: 400, //            erlaubt 10 bis 2000 [sofort]
    operationenJeStaat: 8, //           geplante und laufende Operationen je Staat, erlaubt 1 bis 100 [sofort]
    phasenJeOperation: 4, //            erlaubt 1 bis 10 [sofort]
    einsaetzeJePhase: 8, //             Einsätze von Luft, Fernwaffen und Flotte je Phase und Staat, erlaubt 0 bis 50 [sofort]
    operationenBehalten: 6, //          so viele beendete Operationen bleiben nachlesbar, erlaubt 0 bis 100 [sofort]
    gruppenJeStaat: 20, //              Armeegruppen je Staat, erlaubt 1 bis 200 [sofort]
    flottenJeStaat: 40, //              Flotten, die ein Staat führen kann, erlaubt 1 bis 200 [sofort]
    zellenJeLinie: 400, //              Länge einer gezeichneten Linie in Zellen (rund 45 km), erlaubt 10 bis 2000 [sofort]
    etappenJeArmee: 6, //               Ziele nacheinander in einem Angriffsplan, erlaubt 1 bis 20 [sofort]
    regelnJeArmee: 4, //                Wenn-dann-Befehle, erlaubt 0 bis 20 [sofort]
    berichteJeStaat: 12, //             so viele abgeschlossene Operationen bleiben nachlesbar, erlaubt 0 bis 200 [sofort]
    gefechteJeStaat: 24, //             so viele beendete Gefechte bleiben nachlesbar, erlaubt 0 bis 200 [sofort]
    armeenJeStaat: 40, //               erlaubt 1 bis 200 [sofort]
    vorlagenJeStaat: 12, //             erlaubt 3 bis 50 [sofort]
    meldungenJeStaat: 60, //            erlaubt 5 bis 500 [sofort]
    chatZeichen: 400, //                erlaubt 20 bis 2000 [sofort]
    chatBehalten: 300, //               Nachrichten im Verlauf, erlaubt 20 bis 5000 [sofort]
    hoechstensSpieler: 60, //           erlaubt 1 bis 200 [sofort]
    sicherungenBehalten: 14, //         tägliche Sicherungen, erlaubt 1 bis 60 [sofort]
    sendenProSekunde: 2, //             Aktualisierungen an jeden Browser, erlaubt 0.2 bis 10 [sofort]
    partienGesamt: 12, //               so viele Partien gibt es höchstens gleichzeitig, erlaubt 1 bis 100 [sofort]
    partienJeKonto: 3, //               davon höchstens so viele je Person, erlaubt 1 bis 100 [sofort]
    warnungAbSchreibanteil: 0.8, //     Warnung an die Spielleitung ab diesem Anteil des Tageslimits, erlaubt 0.1 bis 1 [sofort]
  },
};

export type SpielConfig = typeof spiel;
