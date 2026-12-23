/**
 * Die Republik: alle Stellschrauben des Spiels.
 *
 * Werte hier ändern genügt, anderer Code muss nicht angefasst werden.
 *
 * Wann wirkt ein Wert?
 *   [sofort]        auch in der laufenden Welt, nach dem nächsten Deploy
 *   [neue Spieler]  für alle, die danach beitreten oder neu gründen
 *   [neue Welt]     nur beim Anlegen einer Welt
 *
 * Raten gelten pro Spielmonat (bei 6 Spielmonaten pro Tag sind das 4 echte Stunden).
 * 0.03 heißt 3 %. Hinter "erlaubt" steht der geprüfte Bereich.
 *
 * Ausprobieren, bevor es live geht:  npm run config:test
 */
export const spiel = {
  zeit: {
    spielmonateProTag: 6, //            6 = ein echter Tag ist ein halbes Spieljahr, erlaubt 0.5 bis 60 [sofort]
    tickMinuten: 5, //                  Abstand der Wirtschafts-Ticks, erlaubt 1 bis 60 [sofort]
    nachholTicksProPaket: 48, //        nach einem Ausfall so viele Ticks am Stück, erlaubt 1 bis 500 [sofort]
  },

  land: {
    name: "Valdora", //                 Name des Landes [sofort]
    waehrung: "Taler", //               Anzeigename der Währung [sofort]
    waehrungKurz: "T", //               Kurzzeichen [sofort]
  },

  start: {
    startkapitalTaler: 25_000, //       Geld für die erste Firma, wächst mit dem Preisniveau, erlaubt 1000 bis 10 Mio. [neue Spieler]
    maschinen: 8, //                    erlaubt 1 bis 1000 [neue Spieler]
    beschaeftigte: 3, //                erlaubt 0 bis 1000 [neue Spieler]
    lagerMonate: 0.05, //               Anfangslager in Monatsproduktionen, erlaubt 0 bis 2 [neue Spieler]
    alterJahre: 25, //                  erlaubt 18 bis 60 [neue Spieler]
    neugruendungSperreMonate: 12, //    so lange kein zweites Startkapital vom Staat, erlaubt 0 bis 120 [sofort]
    preisabschlag: 0.0, //              Startpreis unter dem Marktdurchschnitt, erlaubt -0.5 bis 0.5 [neue Spieler]
  },

  herkunft: {
    erbeZusatzkapital: 0.4, //          Erbe: 0.4 = 40 % mehr Startkapital, erlaubt 0 bis 3 [neue Spieler]
    oekonomGenauigkeit: 0.1, //         Ökonom: Schätzfehler der eigenen Gutachten, erlaubt 0 bis 1 [sofort]
  },

  bevoelkerung: {
    grundstock: 300, //                 Erwerbspersonen ohne Spieler, erlaubt 50 bis 5000 [sofort]
    proAktivemSpieler: 60, //           zusätzlich je aktivem Spieler, erlaubt 0 bis 1000 [sofort]
    aktivTage: 7, //                    aktiv ist, wer in so vielen echten Tagen da war, erlaubt 1 bis 60 [sofort]
    anpassungProMonat: 0.08, //         Tempo von Zu- und Abwanderung, erlaubt 0 bis 1 [sofort]
    gruppen: [
      // Anteil an der Bevölkerung, relativer Lohn, Anteil an den Gewinnen der KI-Firmen [sofort]
      { name: "Einfache Einkommen", anteil: 0.4, lohnfaktor: 0.7, gewinnanteil: 0.05 },
      { name: "Mittlere Einkommen", anteil: 0.4, lohnfaktor: 1.0, gewinnanteil: 0.25 },
      { name: "Hohe Einkommen", anteil: 0.2, lohnfaktor: 1.6, gewinnanteil: 0.7 },
    ],
  },

  nachfrage: {
    sparpufferMonate: 2, //             gewünschte Reserve der Haushalte in Monatseinkommen, erlaubt 0.2 bis 24 [sofort]
    pufferTempo: 0.15, //               wie schnell sie darauf zusteuern, erlaubt 0.01 bis 2 [sofort]
    einkommensgewoehnung: 0.1, //         wie schnell Haushalte ihre Ausgaben an neues Einkommen anpassen, pro Monat, erlaubt 0.02 bis 5 [sofort]
    branchenElastizitaet: 1.5, //       Austauschbarkeit zwischen den Branchen, erlaubt 1.01 bis 5 [sofort]
    laufkundschaft: 0.5, //             Anteil der Kunden, der sofort reagiert, erlaubt 0 bis 1 [sofort]
    stammkundenTempo: 2, //             Wechselrate der übrigen pro Monat, erlaubt 0.05 bis 50 [sofort]
    qualitaetsWirkung: 1.5, //          Exponent der Qualität, erlaubt 0 bis 5 [sofort]
    groessenWirkung: 0.6, //            größere Betriebe sind bekannter, erlaubt 0 bis 1 [sofort]
    ausweichAnteil: 0.5, //             nicht bediente Kunden, die woanders kaufen, erlaubt 0 bis 1 [sofort]
  },

  kleingewerbe: {
    // Haushalte, die andere Haushalte beliefern. Teurer und schlechter, begrenzt aber Monopole.
    gewicht: 0.12, //                   erlaubt 0 bis 1 [sofort]
    preisaufschlag: 1.55, //            gegenüber dem Grundpreis, erlaubt 1 bis 5 [sofort]
  },

  produktion: {
    maschinenAnteil: 0.3, //            Produktionselastizität der Maschinen, erlaubt 0.1 bis 0.6 [neue Welt]
    lohnanteil: 0.6, //                 Lohnkosten am Grundpreis, legt die Produktivität fest, erlaubt 0.3 bis 0.9 [neue Welt]
    maschinenProKopf: 6, //             übliche Ausstattung, erlaubt 1 bis 50 [neue Welt]
    verschleissProMonat: 0.012, //      erlaubt 0 bis 0.2 [sofort]
    lagerMonate: 0.4, //                Lagerplatz in üblichen Monatsproduktionen, erlaubt 0.05 bis 6 [sofort]
  },

  branchen: {
    // grundpreisTaler [neue Welt], alles andere [sofort]
    //   ausgabenanteil        Gewicht im Budget der Haushalte
    //   grundbedarfProKopf    Menge pro Monat, die immer zuerst gekauft wird
    //   preiselastizitaet     wie stark Kunden zwischen Firmen wechseln, größer als branchenElastizitaet
    //   energieProStueck      Energiebedarf der Produktion
    nahrung: {
      name: "Nahrung",
      einheit: "Korb",
      mehrzahl: "Körbe",
      grundpreisTaler: 5,
      ausgabenanteil: 0.24,
      grundbedarfProKopf: 45,
      preiselastizitaet: 5,
      verderbProMonat: 0.25,
      energieProStueck: 0.02,
    },
    energie: {
      name: "Energie",
      einheit: "MWh",
      mehrzahl: "MWh",
      grundpreisTaler: 20,
      ausgabenanteil: 0.12,
      grundbedarfProKopf: 2,
      preiselastizitaet: 7,
      verderbProMonat: 0.8,
      energieProStueck: 0,
    },
    technik: {
      name: "Technik",
      einheit: "Gerät",
      mehrzahl: "Geräte",
      grundpreisTaler: 200,
      ausgabenanteil: 0.28,
      grundbedarfProKopf: 0,
      preiselastizitaet: 4,
      verderbProMonat: 0.02,
      energieProStueck: 0.8,
    },
    luxus: {
      name: "Luxus",
      einheit: "Stück",
      mehrzahl: "Stück",
      grundpreisTaler: 100,
      ausgabenanteil: 0.36,
      grundbedarfProKopf: 0,
      preiselastizitaet: 3,
      verderbProMonat: 0.02,
      energieProStueck: 0.4,
    },
  },

  arbeitsmarkt: {
    startlohnTaler: 2_000, //           Monatslohn beim Anlegen der Welt, erlaubt 100 bis 100000 [neue Welt]
    matching: 1.6, //                   Tempo, mit dem Arbeitslose Stellen finden, erlaubt 0.1 bis 20 [sofort]
    lohnElastizitaet: 4, //             wie stark Bewerber und Kündigungen auf den Lohn reagieren, erlaubt 0 bis 15 [sofort]
    kuendigungProMonat: 0.03, //        bei Durchschnittslohn, erlaubt 0 bis 0.5 [sofort]
    entlassungstempo: 2, //            Abbau überzähliger Stellen pro Monat, wenn die Automatik entscheidet, erlaubt 0.1 bis 50 [sofort]
    abfindungMonate: 0.5, //            Kosten einer Entlassung in Monatslöhnen, erlaubt 0 bis 12 [sofort]
    mindestlohnTaler: 0, //             0 = keiner, erlaubt 0 bis 100000 [sofort]
    normaleArbeitslosigkeit: 0.07, //   darunter steigen Löhne schneller, erlaubt 0.01 bis 0.3 [sofort]
    lohnkurve: 0.06, //                 Reaktion der Löhne auf Arbeitslosigkeit, erlaubt 0 bis 1 [sofort]
  },

  staat: {
    lohnsteuer: 0.15, //                erlaubt 0 bis 0.9 [sofort]
    gewinnsteuer: 0.15, //              auf Ausschüttungen und Entnahmen, erlaubt 0 bis 0.9 [sofort]
    arbeitslosengeld: 0.5, //           Anteil am Durchschnittslohn, erlaubt 0 bis 1 [sofort]
    reserveMonate: 0.3, //              Kassenreserve in Monatslöhnen aller, erlaubt 0 bis 5 [sofort]
    ausschreibungen: true, //           Staat kauft per Ausschreibung ein [sofort]
    preisdeckelTaler: { nahrung: 0, energie: 0, technik: 0, luxus: 0 }, // 0 = keiner [sofort]
  },

  zentralbank: {
    // Vorläufige Geldregel bis Phase 2: Konsumausgaben und Preise sollen stetig und langsam wachsen.
    aktiv: true, //                     [sofort]
    zielInflationProJahr: 0.02, //      erlaubt -0.05 bis 0.2 [sofort]
    reaktion: 0.1, //                  Stärke der Gegensteuerung, erlaubt 0 bis 2 [sofort]
    preisreaktion: 0.25, //                Gegensteuerung, wenn das Preisniveau vom Zielpfad abweicht, erlaubt 0 bis 2 [sofort]
    kreditausgleich: 1, //              so viel neuer oder getilgter Förderkredite gleicht sie aus, erlaubt 0 bis 1 [sofort]
    hoechstanteilProMonat: 0.15, //     höchstens so viel der Konsumausgaben, erlaubt 0 bis 0.5 [sofort]
  },

  kredit: {
    grundrahmenTaler: 20_000, //        Förderkredit für jede Firma, wächst mit dem Preisniveau, erlaubt 0 bis 10 Mio. [sofort]
    anteilAmEigenkapital: 0.4, //       zusätzlicher Rahmen, erlaubt 0 bis 5 [sofort]
    zinsProJahr: 0.06, //               erlaubt 0 bis 1 [sofort]
    laufzeitMonate: 48, //              erlaubt 1 bis 240 [sofort]
    tilgungsfreiMonate: 3, //           erlaubt 0 bis 24 [sofort]
  },

  bauen: {
    maschineTechnik: 25, //             Geräte je Maschine, erlaubt 1 bis 1000 [sofort]
    maschineGrundMinuten: 6, //         erlaubt 0 bis 1440 [sofort]
    maschineMinutenJeStueck: 2, //      erlaubt 0 bis 1440 [sofort]
    anlageMaschinen: 10, //             eine Anlage zählt wie so viele Maschinen, erlaubt 2 bis 1000 [sofort]
    anlageRabatt: 0.15, //              Ersparnis gegenüber einzelnen Maschinen, erlaubt 0 bis 0.8 [sofort]
    anlageStunden: 4, //                erlaubt 0.1 bis 240 [sofort]
    lagerTechnik: 12, //                Geräte je Lagerhalle, erlaubt 1 bis 1000 [sofort]
    lagerWirktWieMaschinen: 6, //       Lagerplatz einer Halle in Maschinen gerechnet, erlaubt 1 bis 1000 [sofort]
    lagerMinuten: 20, //                erlaubt 0 bis 1440 [sofort]
    hoechstensGleichzeitig: 5, //       Baustellen je Firma, erlaubt 1 bis 50 [sofort]
  },

  forschung: {
    grundkostenTaler: 3_000, //         erste Stufe, wächst mit dem Preisniveau, erlaubt 10 bis 10 Mio. [sofort]
    kostenFaktor: 1.55, //              jede weitere Stufe teurer, erlaubt 1 bis 5 [sofort]
    grundMinuten: 25, //                erste Stufe, erlaubt 1 bis 10000 [sofort]
    dauerFaktor: 1.45, //               erlaubt 1 bis 5 [sofort]
    hoechstStunden: 24, //              erlaubt 1 bis 240 [sofort]
    verfahrenSchritt: 0.05, //          mehr Ausstoß je Stufe, erlaubt 0 bis 1 [sofort]
    qualitaetSchritt: 0.06, //          bessere Qualität je Stufe, erlaubt 0 bis 1 [sofort]
    veraltenProMonat: 0.004, //         Vorsprung schmilzt, erlaubt 0 bis 0.2 [sofort]
  },

  werbung: {
    wirkung: 0.12, //                   Stärke einer Kampagne, erlaubt 0 bis 2 [sofort]
    vergessenProMonat: 0.08, //         erlaubt 0 bis 1 [sofort]
    hoechstMarke: 2.5, //               Obergrenze, 1 = unbekannt, erlaubt 1 bis 10 [sofort]
  },

  extras: {
    // Was man mit den Gütern anderer Branchen im eigenen Betrieb anfangen kann
    kantineKoerbeJeKopf: 15, //         Nahrung je Beschäftigtem und Monat, erlaubt 1 bis 500 [sofort]
    kantineLohnwirkung: 0.08, //        wirkt auf Beschäftigte wie so viel mehr Lohn, erlaubt 0 bis 1 [sofort]
    geschenkeAnteilUmsatz: 0.01, //     Luxusgeschenke in Prozent vom Umsatz, erlaubt 0.001 bis 0.2 [sofort]
    geschenkeMarkenschutz: 0.7, //      so viel weniger vergessen Kunden die Marke, erlaubt 0 bis 1 [sofort]
  },

  grosskunden: {
    proStunde: 2.5, //                  Anfragen je Firma und echter Stunde, erlaubt 0 bis 60 [sofort]
    hoechstensOffen: 3, //              erlaubt 0 bis 20 [sofort]
    mengeMin: 0.015, //                 in Monatsproduktionen, erlaubt 0.001 bis 2 [sofort]
    mengeMax: 0.06, //                  in Monatsproduktionen, erlaubt 0.001 bis 2 [sofort]
    grenzeMin: 0.82, //                 Schmerzgrenze gegenüber dem Marktpreis, erlaubt 0.2 bis 3 [sofort]
    grenzeMax: 1.12, //                 erlaubt 0.2 bis 3 [sofort]
    gewoehnung: 0.06, //                jeder Abschluss im Monat drückt die nächste Grenze, erlaubt 0 bis 1 [sofort]
    offenMinuten: 45, //                erlaubt 1 bis 10000 [sofort]
    liefertempo: 1.5, //                1 = gleichmäßig bis zur Frist, höher = früher fertig, erlaubt 1 bis 20 [sofort]
    lieferMinuten: 60, //               erlaubt 1 bis 10000 [sofort]
    vertragsstrafe: 0.1, //             auf nicht gelieferte Ware, erlaubt 0 bis 1 [sofort]
  },

  ausschreibung: {
    proStunde: 2.5, //                  im ganzen Land, erlaubt 0 bis 60 [sofort]
    dauerMinuten: 12, //                erlaubt 1 bis 1000 [sofort]
    verlaengerungSekunden: 60, //       bei Geboten kurz vor Schluss, erlaubt 0 bis 600 [sofort]
    anteilStaatskasse: 0.12, //         höchster Auftragswert, erlaubt 0.001 bis 1 [sofort]
    mengeMonate: 0.15, //               Umfang in Monatsproduktionen einer mittleren Firma, erlaubt 0.01 bis 3 [sofort]
    hoechstpreis: 1.15, //              gegenüber dem Marktpreis, erlaubt 0.5 bis 5 [sofort]
    mindestschritt: 0.01, //            so viel muss ein Gebot unterbieten, erlaubt 0 bis 0.5 [sofort]
    lieferMinuten: 90, //               erlaubt 1 bis 10000 [sofort]
  },

  handel: {
    angebotStunden: 12, //              Laufzeit eines Angebots, erlaubt 0.1 bis 240 [sofort]
    hoechstensOffen: 10, //             offene Angebote je Spieler, erlaubt 1 bis 100 [sofort]
    hoechstVerkaufAnteile: 0.49, //     so viel der eigenen Firma darf in andere Hände, erlaubt 0 bis 0.49 [sofort]
  },

  kiFirmen: {
    proBranche: 3, //                   beim Anlegen der Welt, erlaubt 1 bis 20 [neue Welt]
    spielerJeZusatzfirma: 12, //        je so viele erwartete Spieler eine mehr pro Branche, erlaubt 1 bis 100 [neue Welt]
    hoechstensProBranche: 6, //         ohne Spielerzuschlag, erlaubt 1 bis 50 [sofort]
    entscheidungProTick: 0.06, //       Wahrscheinlichkeit zu handeln, erlaubt 0.01 bis 1 [sofort]
    produktivitaetsSchock: 0.02, //     Zufallsschwankung pro Monat, erlaubt 0 bis 0.3 [sofort]
    preisschritt: 0.02, //              größte Preisänderung je Entscheidung, erlaubt 0.001 bis 0.5 [sofort]
    investitionstempo: 0.03, //         höchster Zubau je Entscheidung, Anteil der Maschinen, erlaubt 0 bis 1 [sofort]
    gewinnausschuettung: 0.25, //       vom überschüssigen Geld pro Monat, erlaubt 0 bis 1 [sofort]
    gruendungAbKonzentration: 0.3, //   Herfindahl-Index, erlaubt 0.05 bis 1 [sofort]
    gruendungAbKnappheit: 0.04, //      unbediente Nachfrage, erlaubt 0 bis 1 [sofort]
    aufgabeNachMonaten: 12, //          Kleinstbetriebe geben frühestens dann auf, erlaubt 0 bis 240 [sofort]
    aufgabeProMonat: 0.04, //           Wahrscheinlichkeit, erlaubt 0 bis 1 [sofort]
    pleiteNachMonaten: 0.5, //          offene Löhne in Monaten, erlaubt 0.05 bis 12 [sofort]
  },

  ruf: {
    start: 50, //                       erlaubt 0 bis 100 [neue Spieler]
    abschluss: 1.5, //                  Gewinn je erfülltem Auftrag oder Handel, erlaubt 0 bis 20 [sofort]
    bruch: 8, //                        Verlust je geplatzter Lieferung, erlaubt 0 bis 100 [sofort]
    lohnausfall: 4, //                  Verlust, wenn Löhne ausbleiben, erlaubt 0 bis 100 [sofort]
    normalisierungProMonat: 0.03, //    zurück Richtung 50, erlaubt 0 bis 1 [sofort]
  },

  wohnen: [
    // Kaufpreis und Unterhalt in Taler beim Startpreisniveau, Ruf wirkt dauerhaft [sofort]
    { name: "Zimmer zur Untermiete", preisTaler: 0, unterhaltTaler: 0, ruf: 0 },
    { name: "Kleine Wohnung", preisTaler: 8_000, unterhaltTaler: 200, ruf: 3 },
    { name: "Altbauwohnung", preisTaler: 40_000, unterhaltTaler: 800, ruf: 7 },
    { name: "Stadthaus", preisTaler: 200_000, unterhaltTaler: 3_000, ruf: 12 },
    { name: "Villa am Hang", preisTaler: 1_000_000, unterhaltTaler: 12_000, ruf: 20 },
  ],

  grenzen: {
    aktionenProSekunde: 5, //           je Verbindung, erlaubt 1 bis 50 [sofort]
    aktionenStoss: 20, //               kurzzeitig erlaubt, erlaubt 1 bis 200 [sofort]
    chatZeichen: 400, //                erlaubt 20 bis 2000 [sofort]
    chatBehalten: 300, //               Nachrichten im Verlauf, erlaubt 20 bis 5000 [sofort]
    hoechstensSpieler: 60, //           erlaubt 1 bis 200 [sofort]
    sicherungenBehalten: 14, //         tägliche Sicherungen, erlaubt 1 bis 60 [sofort]
    sendenProSekunde: 2, //             Aktualisierungen an jeden Browser, erlaubt 0.2 bis 10 [sofort]
    warnungAbSchreibanteil: 0.8, //     Admin-Warnung ab diesem Anteil des Tageslimits, erlaubt 0.1 bis 1 [sofort]
  },
};

export type SpielConfig = typeof spiel;
