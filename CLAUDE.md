# Die Republik

Dauerhaft laufendes Multiplayer-Browsergame für 5 bis 50 befreundete VWL-Studierende: ökonomische und politische Simulation auf Cloudflare. Oberfläche, Texte und Doku auf Deutsch.

## Zuerst lesen

1. `docs/FORTSCHRITT.md`: Was ist fertig, was ist dran?
2. `docs/KONZEPT.md`: Teil A ist der Auftrag im Wortlaut, Teil B Formeln, Teil C Entscheidungen
3. `docs/KOSTEN.md`: Limits und Verbrauch

## Arbeitsregeln

- Nur die nächste offene Phase bauen: kurz planen, bauen, testen, Ergebnis zeigen, anhalten.
- Keine Attrappen. Was sichtbar ist, funktioniert. Was später kommt, bleibt unsichtbar.
- Kleine Entscheidungen selbst treffen und in `docs/KONZEPT.md`, Teil C, notieren. Nur fragen, wenn etwas Geld kostet, Daten löscht oder das Spielprinzip ändert.
- Cloudflare-APIs, Limits und Preise in der aktuellen Doku prüfen, nicht aus dem Gedächtnis. Ist `developers.cloudflare.com` gesperrt: `cloudflare/cloudflare-docs` von GitHub lesen.
- **Nie ohne Zustimmung deployen.** Worker-Name ist `die-republik`. Keinen bestehenden Worker im Account überschreiben.
- Ehrlich berichten, was nicht funktioniert oder nicht getestet wurde.
- Am Ende jeder Sitzung `docs/FORTSCHRITT.md` aktualisieren.

## Harte technische Regeln

- **Geld:** Ganzzahlen in Groschen. Geld bewegt sich nur über die zentrale Buchungsfunktion mit Quelle und Ziel. Summe aller Konten ist immer genau 0. Geld entsteht nur bei Zentralbank und Förderbank.
- **Simulation:** `src/sim` importiert nichts von Cloudflare, kein `Date.now()`, kein `Math.random()`. Zeit, Seed und Konfiguration kommen von außen.
- **Konfiguration:** Jede Spielzahl steht in `spiel.config.ts`, nie im übrigen Code. Neue Parameter mit deutschem Namen, Einheit, Kommentar, erlaubtem Bereich und Wirkung (`[sofort]`, `[neue Spieler]`, `[neue Welt]`). Raten pro Spielmonat, nie pro Tick. Regeln in KONZEPT.md, B10.
- **Sichtrechte:** Daten gehen nur über `viewFor(state, playerId)` an den Browser.
- **Speichern vor Senden.** Aktionen prüfen (Schema, Grenzen, Berechtigung, Guthaben) und über eindeutige ID nur einmal ausführen.
- **Durable Object:** ein Objekt pro Welt, SQLite, Hibernation API, kein `setInterval`. Alarme können doppelt kommen, also idempotent arbeiten. Nur ein Alarm, deshalb Terminwarteschlange.
- **Schreiblimit:** 100.000 Zeilen pro Tag. Zustand pro Tick gebündelt schreiben, Aktionen nur ins Journal. Jeder Index kostet zusätzliche Zeilen.
- **Daten überleben Updates:** Jede Änderung am gespeicherten Zustand braucht eine versionierte Migration.
- **Sicherheit:** Spielertexte nur als Text ausgeben, nie als HTML. WebSocket-Herkunft prüfen. Geheimnisse nur über `wrangler secret`, nie ins Repository.

## Architektur (geplant, Phase 1)

```
spiel.config.ts   alle Stellschrauben des Spiels
src/sim/      reine Simulation: tick(state, dt), applyAction(state, playerId, action), viewFor
src/worker/   Worker, Durable Object „Welt“, Zugang, Speicher, Migrationen
src/shared/   Aktionsschema und Nachrichtentypen für Server und Browser
src/web/      React-Oberfläche
tests/        Simulation, Durable Object, Mehrspieler, Playwright
```

## Befehle

Noch keine. Sie kommen mit dem Grundgerüst (Phase 1, Schritt 1) und werden dann hier eingetragen.
