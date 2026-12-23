# Weltlage: Konzept

Teil A ist der Auftrag, Teil B der freigegebene Entwurf, Teil C hält Entscheidungen fest. Bei Widersprüchen gilt A vor C vor B.

# Teil A: Auftrag

> Entwickle einen Plan für ein hyperrealistisches geopolitisches Kriegsspiel (Multiplayer) orientiere dich bspw. an HOI4 von den Kriegsmechaniken.

Dazu entschieden:

- **Vorgängerprojekt „Die Republik“:** ersetzen, Technik behalten. Letzter Stand: Commit `67e7075`.
- **Epoche:** Gegenwart ab 2026.
- **Ablauf:** Dauerwelt über Wochen und Spielabend mit Pause und Tempo, beides parallel.
- **Schwerpunkt:** Simulation zuerst, auf einer 3D-Weltkarte.
- **Plattform:** als Browser-App und als native App.

Aus dem ersten Auftrag gelten weiter:

- Freunde treten per Link bei. Ein zufälliges Sitzungsgeheimnis liegt auf dem Server nur als Hash, im Browser als HttpOnly-Cookie. Ein einmaliger Code dient zum Gerätewechsel. Admin ist, wer die Partie erstellt.
- Der Server verschickt nie Werte, die ein Spieler nicht kennen darf.
- Alle wichtigen Parameter stehen in einer Konfigurationsdatei und wirken ohne Änderung an anderem Code.
- Keine Login-Serien, keine künstliche Verknappung, keine Käufe. Zehnfache Klickzahl bringt höchstens doppelten Erfolg.
- Keine Attrappen. Kein Deploy ohne Zustimmung. Bescheid, bevor ein bezahlter Tarif nötig wird.
- Falls KI eingesetzt wird: Spielertext ist für sie Eingabe, nie Anweisung.

# Teil B: Entwurf

## B1. Spielprinzip

Ein Spieler führt einen Staat, große Staaten können sich später mehrere teilen (Oberbefehl, Rüstung, Diplomatie). Alle übrigen Staaten steuert die KI.

**Sieg:** Jeder Staat hat eigene Ziele im Verhältnis zu seiner Ausgangslage. So kann Finnland gewinnen, ohne die USA zu besiegen. Krieg kostet Menschen, Wirtschaft und Rückhalt. Abschreckung ist eine vollwertige Strategie.

|           | Dauerwelt                                                                       | Spielabend                                    |
| --------- | ------------------------------------------------------------------------------- | --------------------------------------------- |
| Tempo     | 1 echte Stunde = 1 Spieltag, ein Tick (1 Spielstunde) alle 2,5 min              | 0,5 bis 6 Spielstunden pro Sekunde, Pause     |
| Dauer     | etwa 8 Wochen, rund 3,7 Spieljahre                                              | 3 bis 5 Stunden, speicher- und fortsetzbar    |
| Abwesende | Generäle führen Pläne und Dauerbefehle aus, Verbündete dürfen vertreten         | KI übernimmt oder Pause                       |
| Schutz    | Ultimatum und Mobilmachung brauchen Vorlauf, Meldung aufs Handy später          | Tempo gilt nur, wenn niemand Veto einlegt     |

Beides ist dieselbe Simulation. Nur ein Profil in `spiel.config.ts` unterscheidet Tempo, Vorlauf und Vertretung.

## B2. Karte

Drei Ebenen: Zellen (H3-Sechsecke) für Bewegung und Fronten, Regionen für Industrie und Bevölkerung, Staaten. Jede Zelle kennt Gelände, Höhe, Einwohner, Straßen, Schienen und Flüsse je Kante sowie Häfen und Flughäfen. Rechtliche Zugehörigkeit hängt an der Region, tatsächliche Kontrolle an der Zelle. Herkunft und Schwächen: `DATEN.md`.

## B3. Kriegsmechaniken (ab Phase 1)

**Nach dem Vorbild von HOI4:** Brigaden aus Bataillonen mit Vorlagen-Editor. Armeen mit Frontlinien, Angriffspfeilen, Rückfalllinien und Planungsbonus. Organisation getrennt von Stärke. Frontbreite, Reserven, Eingraben, Durchbruch, Einkesselung. Luftüberlegenheit nach Zonen, Flottenverbände mit Missionen. Rüstungsbetriebe mit Produktionslinien und Effizienzgewinn.

**Neu für die Gegenwart:**

- **Aufklärung entscheidet.** Drohnen, Satelliten und Radar ergeben je Zelle eine Lagequalität. Man sieht Schätzungen mit Alter, nicht die Wahrheit.
- **Munition als Engpass.** Artillerie, Lenkwaffen und Abfangraketen sind einzelne Bestände mit langsamer Nachproduktion.
- **Gestaffelte Luftabwehr**, die sich mit billigen Drohnen sättigen lässt.
- **Drohnen und elektronische Kampfführung** machen Truppenansammlungen teuer und führen zu Stellungskrieg, wenn keine Seite die Oberhand hat.
- **Eskalationsleiter** von Sanktionen bis Atomwaffen. Ein Atomkrieg beendet die Partie für alle ohne Sieger.

**Kampf pro Spielstunde (Startformeln, werden kalibriert):**

```
Wirkung      = Σ Waffen × Eignung gegen Zieltyp × Munition × Einsatzbereitschaft × Lagequalität
Verluste     = Wirkung des Gegners × Exposition(Gelände, Eingraben, Dichte)
Organisation sinkt mit Verlusten und Dauerfeuer, erholt sich nur mit Nachschub und Ruhe
Rückzug      bei Organisation < 10 %, Zelle fällt, wenn der Angriffsfortschritt 100 % erreicht
```

**Nachschub:** Tonnen pro Tag für Munition, Treibstoff und Verpflegung fließen von Depots über Schiene, Häfen und Straße. Jede Strecke hat Kapazität und kann zerstört werden. Hinter dem letzten Depot nimmt die Versorgung mit der Lkw-Entfernung ab. Abgeschnittene Verbände zehren von ihrem Vorrat.

**„Hyperrealistisch“ wird messbar:** Nachgestellte Kriege (Golfkrieg 1991, Bergkarabach 2020, Ukraine ab 2022) müssen Vormarschtempo, Verlustraten und Munitionsverbrauch in belegten Bandbreiten treffen. Die Bandbreiten werden vor der Kalibrierung mit Quellen festgelegt.

**Streitkräfte:** eigene Schätzungen aus frei zugänglichen Angaben, je Wert mit Quelle und Unsicherheit.

## B4. Technik

- **Ein Durable Object je Partie.** Ab Phase 1 zusätzlich ein Objekt „Verzeichnis“ für Konten, Sitzungen und Partienliste.
- **Zwei Taktgeber, eine Simulation:** Dauerwelt per Wecker mit Ruhezustand, Spielabend per `setTimeout`-Kette, solange jemand verbunden ist (ab Phase 1).
- **Journal nach Spielstunde.** Jede Aktion wird mit der Spielstunde gespeichert, zu der sie galt. Nach einem Neustart spielt der Server das Journal nach und erreicht exakt denselben Zustand, auch wenn das Tempo gewechselt hat.
- **Karte als statische Datei.** Im Spielstand steht nur, was sich ändert.
- **Globus:** Der Schattierer berechnet für jeden Bildpunkt Länge und Breite auf der Kugel und liest dort Relief und Zelle. Grenzen und Wege sind Linien mit fester Bildschirmbreite. Gezeichnet wird nur, wenn sich etwas ändert.

# Teil C: Entscheidungen

| Nr. | Entscheidung | Grund |
| --- | --- | --- |
| W1 | H3-Auflösung 4 mit 78.172 Landzellen | Fein genug für Fronten, der Tick bleibt weit unter 25 ms |
| W2 | Staat wählen schon in Phase 0, sonst erst Phase 1 | Ohne diese Aktion ließe sich der übernommene Mehrspielerteil nicht prüfen |
| W3 | 1.695 statt rund 1.000 Regionen | Folgt echten Verwaltungsgrenzen. Kleine Regionen werden zusammengelegt |
| W4 | Seezonen erst mit Phase 3 | Vorher hätten sie keine Funktion |
| W5 | Zwergstaaten beim Nachbarn, abhängige Gebiete beim Mutterland | Sie sind kleiner als eine Zelle oder führen keine eigene Außenpolitik |
| W6 | Bis Phase 1 eine einzige Partie, nur mit der Uhr der Dauerwelt | Verzeichnis und Spielabend lohnen erst mit Spielinhalt |
| W7 | Krim und besetzte Gebiete: rechtlich Ukraine, Kontrolle Russland, schraffiert | Anspruch und Kontrolle sind getrennte Größen |
| W8 | Rechenkern in TypeScript, kein WebAssembly | Die Belastungsprobe lässt genug Reserve |
| W9 | Farben zeigen keine Bündnisse, nur Nachbarn unterscheidbar | Bündnisse kommen in Phase 1, vorher wäre es Dekoration mit falscher Aussage |
| W11 | Eigener Staat blau, alle anderen in gedeckten Erdtönen. Dunkles Bedienfeld über heller Karte, „Menschen“ und „Verkehr“ als Nachtansicht | Blau steht auf Lagekarten für eigene Kräfte und fällt so sofort auf |
| W12 | Schattierung und Meeresboden aus Höhendaten selbst gerechnet statt fertigem Rasterbild | Schärfer, kleiner, Farben frei wählbar |
| W13 | Ländernamen laufen gebogen durch ihr Land | Lesbar in jeder Größe ohne Kästen über der Karte |
| W14 | Phasen werden ohne Zwischenfreigabe nacheinander gebaut (Wunsch vom 23.12.2026) | Nach jeder Phase: testen, sichern, zeigen, weiterbauen. Deployment braucht weiter Zustimmung |
| W10 | Regionswirtschaft nach Einwohneranteil | Einfach und offen als Schätzung gekennzeichnet, genauer in Phase 4 |
