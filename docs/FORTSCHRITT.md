# Fortschritt

**Jetzt: Phase 1 ist in Arbeit.** Es ist nichts deployt.

Die Phasen werden nacheinander ohne Zwischenfreigabe gebaut: kurz planen, bauen, testen, sichern, zeigen, weiter.

| Phase | Inhalt | Fertig, wenn | Stand |
| --- | --- | --- | --- |
| **0. Umbau und Karte** | Republik entfernen, neues Konzept, Datenbau, Globus mit Staaten und Zellen | Karte läuft flüssig bei 360 und 1280 px, 3.000 Brigaden unter 25 ms pro Tick | gebaut, siehe „Offen“ |
| 1. Landkrieg | Brigaden, Fronten und Pläne, Kampf, Nachschub, einfache Aufklärung und Rüstung, KI, Kriegserklärung, Bündnis, Waffenstillstand, beide Spielarten | Fünf Freunde spielen einen Abend und starten eine Dauerwelt | offen |
| 2. Luft und Fernwaffen | Luftzonen, Luftabwehr, Raketen, Drohnen, elektronische Kampfführung, Handy- und PC-Apps | Sättigungsangriffe und Luftüberlegenheit wirken wie in den Vergleichsfällen | offen |
| 3. See | Flotten, U-Boote, Blockaden, Landungen, Seehandel | Blockade trifft die Versorgung messbar | offen |
| 4. Industrie | Rohstoffe, Chips, Energie, Handel, Sanktionen, Mobilmachung, Forschung, Instandsetzung | Langer Krieg wird an der Industrie entschieden | offen |
| 5. Politik | Allianzen mit Beistandspflicht, Verhandlungen, Friedensschluss, Rückhalt, Besatzung und Widerstand | Partien enden durch Verträge, nicht nur durch Eroberung | offen |
| 6. Eskalation | Cyber, Satelliten, Geheimdienste, Abschreckung mit Atomwaffen | Zufälliger Atomkrieg der KI ist im Dauertest ausgeschlossen | offen |

## Phase 0: Ergebnis

- [x] Republik entfernt, Zugang, Journal, Sicherungen und Mehrspieler übernommen
- [x] Karte aus offenen Daten: 78.172 Zellen, 1.695 Regionen, 195 Staaten
- [x] 3D-Globus mit vier Ebenen (Staaten, Gelände, Menschen, Verkehr), Suche, Auskunft, Staat wählen, Chat
- [x] Belastungsprobe: 3.000 Brigaden im Mittel 5 ms, 99 % der Ticks unter 10 ms, höchstens 23 ms. Mit 10.000 Brigaden im Mittel 8 ms
- [x] Neue Gestaltung der Karte: eigenes Relief mit Meeresboden, Erdtöne, gebogene Ländernamen, Nachtansichten
- [x] Tests: 11 für Regeln und Karte, 13 für den Server, 9 Browserschritte je Bildschirmgröße

**Gefundene Fehler:**

- Alter Hänger im Browsertest: Nicht der Einladungslink war schuld, sondern der Chat. `scrollTo` liefert in neuen Chrome-Versionen ein Promise, React hielt es für eine Aufräumfunktion und die Seite stürzte bei der nächsten Nachricht ab. In der alten Fassung stand an derselben Stelle `scrollIntoView`.
- Die Krim zählte bei den Einwohnern Russlands und der Ukraine doppelt.

## Offen

- **Bildrate auf echter Grafikkarte** ist nicht gemessen. Hier gibt es nur Grafik in Software. Gemessen ist der Skriptanteil: rund 2 ms je Bild bei vierfach gebremstem Prozessor. Zum Messen auf echten Geräten gibt es eine Soloversion ohne Server (`npm run probe`, Ordner `src/probe`), die die Bildrate anzeigt.
- Belastungsprobe lief nicht auf Cloudflare, und ihre Regeln sind vereinfacht.
- Umstrittene Gebiete außer der Ukraine sind nicht einzeln geprüft (`DATEN.md`).
- Kein Test mit 50 gleichzeitigen Verbindungen. Der kommt mit Phase 1.
- Safari und Firefox sind nicht getestet.

## Verlauf

- **22.12.2026:** Vorgängerprojekt „Die Republik“ gebaut und verworfen. Plan für „Weltlage“ freigegeben.
- **23.12.2026:** Phase 0 gebaut. Soloversion zum Ausprobieren als private Seite angelegt. Karte neu gestaltet. Freigabe, alle weiteren Phasen am Stück zu bauen.
