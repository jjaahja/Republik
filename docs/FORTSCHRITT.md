# Fortschritt

**Jetzt: Phase 1 ist geplant, noch nicht gebaut. Wartet auf Okay zum Plan.**

Es wird immer nur die nächste offene Phase gebaut: kurz planen, bauen, testen, zeigen, anhalten. Jede Phase endet spielbar, getestet und mit kurzer Anleitung zum Ausprobieren. Neue Systeme erscheinen in der laufenden Welt als Ereignis, zum Beispiel „Die Börse eröffnet“.

| Phase                       | Inhalt                                                                                                                                                                                                                                       | Stand   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1. Kern                     | Eine Welt, Beitritt per Link, Firma in vier Branchen, simulierte Kunden, Arbeitsmarkt, Handel und Chat zwischen Spielern, KI-Firmen, Live-Aktualisierung, Offline-Fortschritt, erste 15 Minuten. Test mit fünf Freunden, bevor es weitergeht | geplant |
| 2. Kapital                  | Banken, Kredite, Aktien, Börse, Auktionen, Übernahmen, Insolvenz, Zentralbank                                                                                                                                                                | offen   |
| 3. Politik                  | Politischer Einstieg, Bevölkerungsgruppen mit Gedächtnis, Parteien, Wahlen, Parlament, Gesetze aus Vorlagen, Haushalt, Ämter                                                                                                                 | offen   |
| 4. Verträge und Information | Vertragsbaukasten, freie Organisationen, unsichere Daten, Zeitungen, Recherche, Leaks                                                                                                                                                        | offen   |
| 5. Ausland                  | Karte, KI-Länder, Handel, Wechselkurse, Diplomatie, Spionage, Auswandern, mehrere Spielerländer                                                                                                                                              | offen   |
| 6. Offene Welt              | Gesetzesbaukasten, Verfassungen, Umsturz, Abspaltung, freie Aktionen, KI-Spielleiter, Prozesse, Wettmärkte                                                                                                                                   | offen   |
| 7. Generationen             | Alter, Familie, Erbschaft, Epochen, eigene Währungen, Chronik                                                                                                                                                                                | offen   |

## Phase 1: Schritte

- [ ] 1. Grundgerüst: TypeScript, Vite, Worker, Tests, Lint, `spiel.config.ts` mit Prüfung
- [ ] 2. Simulation `src/sim`: Konten, Nachfrage, Produktion, Arbeitsmarkt, KI-Firmen, Geldregel, Kalibrierung
- [ ] 3. Bots und Langzeittests mit Verlaufsgrafiken
- [ ] 4. Durable Object: Journal, Zustand, Terminwarteschlange, Nachholen, Sicherung, Migrationen
- [ ] 5. Zugang, WebSocket, Sichtrechte, Rate-Limits, Admin-Seite
- [ ] 6. Oberfläche: Startansicht, Firma, Markt, Handel, Chat, erste 15 Minuten
- [ ] 7. Abnahme und Anleitung, danach Deploy nur nach Zustimmung

## Abnahme jeder Phase

- [ ] Typprüfung, Lint und alle Tests laufen fehlerfrei
- [ ] **Konfiguration:** Alle Spielzahlen der Phase stehen in `spiel.config.ts`. Geänderte Werte wirken ohne weitere Codeänderung, ungültige werden mit klarer Meldung abgelehnt
- [ ] **Geldtest:** Die Bilanz geht nach jedem Tick exakt auf
- [ ] **Langzeittest:** 100 Spieltage (E5: 28.800 Ticks) mit 5, 20 und 50 Bots ohne Absturz, ungültige Zahlen, dauerhafte Hyperinflation oder Alleinherrscher. Verläufe von Preisen, Beschäftigung, Vermögensverteilung und Insolvenzen zeigen
- [ ] **Balancetest:** Ein Bot mit zehnfacher Aktivität schneidet im Schnitt höchstens doppelt so gut ab. Politischer und wirtschaftlicher Einstieg sind ähnlich erfolgreich (ab Phase 3)
- [ ] **Mehrspielertest:** 50 gleichzeitige WebSocket-Verbindungen lokal, mit Abbruch, Wiederverbindung und Neustart des Durable Objects
- [ ] **Sichtrechte:** Automatischer Test, dass geheime Daten bei keinem Unbefugten ankommen
- [ ] **Oberfläche:** Kernablauf mit Playwright bei 360 px und 1280 px prüfen, Screenshots ansehen und Fehler beheben
- [ ] Ehrlich berichten, was nicht funktioniert oder nicht getestet wurde

## Verlauf

- **22.12.2026:** Konzept, Kostenrechnung und Plan für Phase 1 angelegt. Formeln in einem Wegwerf-Prototyp geprüft, Ergebnisse und offene Punkte in KONZEPT.md, B9.
- **22.12.2026:** Plan geändert: zentrale Konfigurationsdatei `spiel.config.ts` (KONZEPT.md, B10).
