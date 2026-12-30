# Fortschritt

**Alle Phasen von 0 bis 20 sind gebaut.** Der Branch `live` steht seit dem 30.12.2026 auf Phase 20 bereit, online geht er erst über das Cloudflare-Dashboard (`DEPLOY.md`). Das ist der größte offene Punkt: Erst online können mehrere miteinander spielen.

Die Phasen werden nacheinander ohne Zwischenfreigabe gebaut: kurz planen, bauen, testen, sichern, zeigen, weiter.

| Phase | Inhalt | Fertig, wenn | Stand |
| --- | --- | --- | --- |
| **0. Umbau und Karte** | Republik entfernen, neues Konzept, Datenbau, Globus mit Staaten und Zellen | Karte läuft flüssig bei 360 und 1280 px, 3.000 Brigaden unter 25 ms pro Tick | gebaut, siehe „Offen“ |
| 1. Landkrieg | Brigaden, Fronten und Pläne, Kampf, Nachschub, einfache Aufklärung und Rüstung, KI, Kriegserklärung, Bündnis, Waffenstillstand, beide Spielarten | Fünf Freunde spielen einen Abend und starten eine Dauerwelt | gebaut, noch nicht mit Freunden gespielt |
| 2. Luft und Fernwaffen | Luftzonen, Luftabwehr, Raketen, Drohnen, elektronische Kampfführung, Handy- und PC-Apps | Sättigungsangriffe und Luftüberlegenheit wirken wie in den Vergleichsfällen | gebaut, Apps nicht auf echten Geräten getestet |
| 3. See | Flotten, U-Boote, Blockaden, Landungen, Seehandel | Blockade trifft die Versorgung messbar | gebaut |
| 4. Industrie | Rohstoffe, Chips, Energie, Handel, Sanktionen, Mobilmachung, Forschung, Instandsetzung | Langer Krieg wird an der Industrie entschieden | gebaut |
| 5. Politik | Allianzen mit Beistandspflicht, Verhandlungen, Friedensschluss, Rückhalt, Besatzung und Widerstand | Partien enden durch Verträge, nicht nur durch Eroberung | gebaut |
| 6. Eskalation | Cyber, Satelliten, Geheimdienste, Abschreckung mit Atomwaffen | Zufälliger Atomkrieg der KI ist im Dauertest ausgeschlossen | gebaut |
| 7. Landkrieg vertiefen | Schwerpunkt, Reserven, Zange, Kessel, Aussicht vor dem Angriff, KI bündelt Kräfte | Eine Operation lässt sich als Ganzes planen, die angezeigte Aussicht stimmt | gebaut |
| 8. Fronten und Schlachtplan | Fronten wählen, die mitwandern, Angriffslinien, Stoßkeile und Rückfalllinien zeichnen, Plan ausführen | Eine Operation lässt sich auf der Karte zeichnen, die Front bleibt lückenlos | gebaut |
| 9. Operationen vertiefen | Wenn-dann-Befehle, Verteidigungsarten, Generäle, Auswertung | Eine Armee handelt auch ohne den Spieler sinnvoll weiter, und danach sieht man, woran es lag | gebaut |
| 10. Schwächen beheben | Bergkarabach, Ausbruch mit Entsatz, Kriegsenden, Rechenzeit bei 50 Staaten, Aussicht neu geeicht | Die offenen Punkte aus Phase 7 bis 9 sind behoben oder stehen begründet im Bericht | gebaut |
| 11. Einstieg und Führung | Spielbare Einführung, Vorschläge des Stabs, Lagebericht, Erklärungen | Wer das Spiel nicht kennt, führt nach zehn Minuten einen Angriff und schließt Frieden | gebaut, noch von keinem neuen Spieler ausprobiert |
| 12. Große Operationen | Operation in Phasen, Zeitleiste, Planspiel, gemeinsam mit Verbündeten | Mehrere Armeegruppen lassen sich als Ganzes planen, vorher durchspielen und führen | gebaut |
| 13. Luft und See im selben Plan | Luftunterstützung, Fernschläge und Landungen als eigene Zeilen der Zeitleiste | Eine Operation führt Heer, Luft und See gemeinsam | gebaut |
| 14. Gefechte führen | Verlauf je Gefecht, Feuer auf eine Stelle zusammenziehen, Vorgaben für Ablösung und Verluste je Armeegruppe | Man sieht, wann und warum ein Gefecht kippte, und kann es rechtzeitig beeinflussen | gebaut |
| 15. Ein Gegner, der mitdenkt | Die KI zieht Feuer zusammen, deutet Vorbereitungen, plant Operationen in Phasen und achtet auf Verluste | Wer vor einer KI aufmarschiert, trifft auf Reserven, und sie greift selbst mit Plan an | **nur teilweise erreicht:** Abwehrfeuer ist an, der Rest gebaut, aber ohne messbaren Nutzen, seit Phase 20 entfernt |
| 16. Führen auf der Karte | Leiste der Armeen mit Befehlen und Tasten, Front mit Farbe und Richtung, Geländegewinn, Gefechte auf der Front | Eine Armeegruppe greift mit höchstens halb so vielen Klicks an wie vorher, und man sieht ohne Menü, wo es gut oder schlecht läuft | gebaut |
| 17. Das Gefecht vertiefen | Angriffsweise, Kampf um Städte in Abschnitten, Erfahrung der Brigaden | Jede Angriffsweise gewinnt mindestens eine Lage und verliert eine andere | gebaut |
| 18. Front lesen und Truppen führen | Liste der Gefechte, Kilometer, Rückblick zum Abspielen, Vorschau, Ziehen, Kampfgruppen, gemeinsame Angriffe | Man sieht den Fortschritt der Front ohne Suchen und führt einzelne Brigaden, ohne eine Tafel zu öffnen | gebaut |
| 19. Angriffe auf der Karte planen | Planungsansicht, lohnende Stellen, Pläne verschieben, Vorgabe je Ziel, zwei Varianten vergleichen | Ein zweiphasiger Angriff mit zwei Gruppen braucht höchstens halb so viele Klicks | gebaut, am PC erreicht, am Handy knapp verfehlt |
| 20. Bekannte Schwächen beheben | Bergkarabach, streuende Szenarien, 50 Staaten, KI, Absturz am Spielabend | Behoben oder mit Messwert begründet | gebaut |

## Phase 20: Ergebnis

| Schwäche | Vorher | Jetzt |
| --- | --- | --- |
| Absturz am Spielabend | bis 20 Sekunden zurück | höchstens rund 2 Sekunden, im Servertest geprüft, auch mit Befehlen dazwischen und mit einem Fehler mitten in der Stunde |
| 50 Staaten im Krieg | langsamste Stunde 28 bis 30 ms | langsamste Stunde rund 25 ms (24,6 und 25,2 in zwei Läufen), 99 von 100 unter 21 ms. Das Ziel ist damit gerade so erreicht |
| Aussicht für Angriffslinien um 60 % | 59 % gezeigt, 46 bis 48 % gelungen, wenige Fälle | 60 % gezeigt, 61 % gelungen, 103 frische Fälle |
| Bergkarabach | 168 bis 224 schwere Geräte, Band ab 200 | 306 bis 365, im Band |
| Falkland | Sieg teils nach dem Band | 36 von 40 Läufen in der belegten Zeit, versenkte Schiffe in allen 40 |
| Kesselausbruch | streute unter das Band | 44 bis 57 % entkommen, zehn von zehn frischen Läufen im Band |
| Eingreifreserve | 2 von 10 Läufen daneben | 19 von 20 frischen Läufen im Band |
| Stellungskrieg | Ukraine verlor 71 % so viel wie Russland | 46 bis 49 %, geschätzt wird meist ein Drittel bis die Hälfte |
| Schwarzes Meer | 13 bis 15 Schiffe verloren, teils über dem Band | 6 bis 10, belegt sind rund 6 |
| KI-Fähigkeiten aus Phase 15 | gebaut, ohne Nutzen, aus | Je ein zweiter Versuch, auf frischen Startwerten wieder ohne Nutzen. Entfernt, das Abwehrfeuer bleibt |

**Was dahinter steckte:**

- Auf der Karte fehlten 315 Städte mit 300.000 bis 400.000 Einwohnern, die laut Regel Nachschubdepots sind. Fronten ohne sie waren zu schlecht versorgt
- Hubschrauber standen ohne Flugplatz in der Nähe am Boden. Jetzt nutzen sie Städte hinter der Front
- Eingegrabene Verteidiger verloren durch Drohnen fast so viel wie Angreifer im Offenen
- Zerschlagene Brigaden im Kessel hielten aus, bis alle gefangen waren, statt sich in kleinen Gruppen durchzuschlagen
- Die russische Flotte fuhr immer wieder in dieselben Raketen. Jetzt meidet der Flottenstab Seegebiete, in denen Schiffe sanken

**Bleibt offen:** Bei Falkland dauert jeder zehnte Lauf zu lange, wenn eine Brigade auf See verloren geht. Bei Orten mit rund 75 % Aussicht gelingen nur 62 % der Angriffe, und Orte im Hinterland zeigt „Lohnt es?“ zu günstig.

**Prüfungen auf frischen Startwerten**

| Was | Ergebnis |
| --- | --- |
| Alle 22 Szenarien, je drei Startwerte | zwei Werte neben dem Band: einmal ein britisches Schiff statt mindestens zwei, einmal 42 statt höchstens 40 % Kapitulationen. Über 16 weitere Startwerte sind es 34 % |
| Dauertest, 40 Partien über je ein Jahr | kein Atomschlag, keine Drohung |
| Aussicht für Orte, 2.520 Angriffe | bei 50 bis 70 % im Mittel 60 % gezeigt, 59 % gelungen |
| Vorschau für Brigaden, 2.031 Angriffe | 14,1 % gezeigt, 14,4 % gelungen |
| „Lohnt es?“ an der Front, 367 Angriffe | 24,7 % gezeigt, 25,6 % gelungen |
| „Lohnt es?“ im Hinterland, 299 Angriffe | weiter zu günstig: 19,1 % gezeigt, 12,0 % gelungen |
| Planspiel, 168 Operationen | Fehlermaß 0,065 gegen 0,071 bei der einfachen Aussicht |
| Rechenzeit mit 5, 20 und 50 Staaten, 99 von 100 Stunden | unter 11, 17 und 21 ms |

Alle Startwerte, Ursachen und geänderten Werte stehen in `REALISMUS.md`.

**Tests:** 398 für Regeln und Karte (vorher 407: elf für die entfernten KI-Fähigkeiten fielen weg, zwei kamen dazu), 23 für den Server, 62 Browserschritte bei 360 und 1280 px.

## Phase 19: Ergebnis

- [x] **Vorgabe je Ziel:** nehmen, einschließen oder umgehen
- [x] **Planungsansicht** (Taste P): alle Armeegruppen in eigener Farbe auf der freien Karte, einzeln ausblendbar. Werkzeuge gelten nur für die gewählte Gruppe oder einzelne ihrer Armeen, jede startet und hält für sich
- [x] **Pläne anfassen:** Ziele, Linien, Keile, Treffpunkte und Grenzen haben Griffe zum Ziehen. Vor dem Loslassen steht da, was gilt. Alles geht auch über Knöpfe, Tasten und die Suche
- [x] **Rückgängig und Wiederholen** für jede Änderung, auch mit Strg+Z und Strg+Y
- [x] **Lohnt es?** (Taste W): Aussicht je Stück Front mit Zahl, dazu lohnende Orte mit Grund, Weg und gesichtetem Gegner. Gerechnet nur aus eigener Aufklärung
- [x] **Zwei Varianten:** Plan kopieren, Kopie ändern, beide durchspielen und nebeneinander sehen. Erst „Diese Variante nehmen“ schickt sie ab
- [x] `SCHEMA` 20, Spielstände von `SCHEMA` 19 laufen weiter. Ungenutzt enden drei Partien über je 120 Tage Bit für Bit wie in Phase 18

**Klicks** für einen zweiphasigen Angriff mit zwei Armeen, mit echten Klicks gezählt: am PC 18 vorher, 9 jetzt. Am Handy 12, das Ziel von 9 ist dort verfehlt, weil jeder Schritt eigens angetippt wird.

**Messungen:** Die Aussicht an der Front stimmt auf 1.435 frischen Angriffen (24,8 % gezeigt, 25,2 % gelungen). Bei Orten im Hinterland ist sie etwas zu günstig (1.240 Angriffe, 17,9 % gezeigt, 14,7 % gelungen). Das Planspiel kennt die Vorgaben und liegt damit deutlich näher am Ausgang als die einfache Aussicht (122 Operationen, Fehlermaß 0,050 gegen 0,079).

**Weniger Wirkung als erwartet:** Einschließen spart keine Verluste, und Umgehen kommt mit 43 statt 38 km nur etwas weiter als Nehmen (je 130 gleiche Lagen, Zahlen in `REALISMUS.md`). Die KI nutzt die Vorgaben deshalb nicht.

**Klickregel:** Wer Pläne ständig verschiebt, gewann im Test mit zehnmal so vielen Befehlen 57 statt 30 Zellen, das 1,9-Fache. In der ersten Woche lagen beide gleichauf.

**Beim Messen gefunden und behoben:** Die Aussicht zählte Brigaden mit, die noch tausende Kilometer entfernt marschierten. An der Front stand dadurch 31 %, wo 20 % gelangen.

**Tests:** 407 für Regeln und Karte, 21 für den Server, 62 Browserschritte bei 360 und 1280 px.

**Offen aus Phase 19:** Ziehen mit dem Finger ist nur mit nachgestellten Eingaben geprüft, nicht auf einem echten Handy.

## Phase 18: Ergebnis

**Front lesen**

- [x] **Liste aller laufenden Gefechte,** die schlechtesten zuerst, mit Aussicht, Trend, Dauer, Kräften und Armee. Zähler in der Leiste, Filter nach Armeegruppe, Klick fährt hin, Taste N springt reihum
- [x] **Kilometer vor oder zurück** je Gegner und je Armee, dazu der Weg bis zum nächsten Ziel. Grob geschätzt aus gewonnenen Zellen und Breite der Front
- [x] **Rückblick zum Abspielen** über 7 Tage, unter „Karte“. Er zeigt nur, was der Spieler ohnehin schon weiß
- [x] **Freie Punkte:** Marken weichen aus. Weit weg gibt es einen Punkt je Armee, nah steht dabei, wer dort kämpft
- [x] **Restdauer eines Gefechts: gemessen und weggelassen.** Auf 8.537 Messwerten erklärt eine Schätzung nur 14 % der Schwankung, kaum besser als der Durchschnitt

**Truppen führen**

- [x] **Vorschau vor dem Befehl** mit Weg, Ankunft und bei Feinden der Aussicht. Am Handy zeigt sie das erste Tippen, das zweite bestätigt
- [x] **Ziehen** vom gewählten Schild zum Ziel, mit Maus und Finger
- [x] **Befehlsleiste für Brigaden** mit Tasten, die Tafel öffnet sich nur auf Wunsch
- [x] **Stapel auffächern** und **eigene Kampfgruppen** (Strg und Zahl merkt, Alt und Zahl ruft auf, nur im Browser gespeichert)
- [x] **Gemeinsam angreifen:** Brigaden sammeln sich vor dem Ziel und greifen zugleich aus mehreren Richtungen an, auf Wunsch zu einer festen Stunde
- [x] **Am Gefechtspunkt eingreifen:** verstärken, ablösen, Feuer, abbrechen
- [x] `SCHEMA` 19, Spielstände von `SCHEMA` 18 laufen weiter. Ungenutzt enden drei Partien über je 120 Tage Bit für Bit wie in Phase 17

**Handgriffe:** Gleichzeitig angreifen ließ sich vorher gar nicht befehlen. Jetzt sind es am PC drei Handgriffe (Rahmen, G, Klick aufs Ziel), am Handy mit gemerkter Kampfgruppe vier.

**Messungen:** Die Aussicht der Vorschau stimmt auf 2.004 frischen Angriffen im Mittel (13,2 % angezeigt, 13,7 % eingetreten). Die Ankunft im eigenen Land liegt in 90 % der Fälle zwischen 24 % früher und 31 % später als angezeigt, im Mittel genau richtig. Zehnmal so viele Befehle mit gemeinsamen Angriffen bringen das 1,5-fache an Gelände.

**Tests:** 372 für Regeln und Karte, 21 für den Server, 60 Browserschritte bei 360 und 1280 px. Ziehen mit dem Finger ist mit nachgestellten Berührungen geprüft, nicht auf einem echten Handy.

**Beim Prüfen gefunden und behoben:** Am Handy war die Befehlsleiste breiter als der Bildschirm, dadurch rutschte die ganze Seite zur Seite.

**Einschränkungen:** Die Aussicht der Vorschau unterscheidet nicht, ob gemeinsam oder einzeln angegriffen wird. Wechselte eine Zelle in 7 Tagen mehrmals den Besitzer, zeigt der Rückblick davor einen ungenauen Stand, denn der Server nennt nur den letzten Wechsel.

## Phase 17: Ergebnis

- [x] **Angriffsweise** je Armeegruppe, Armee oder nur für ein Gefecht: breite Front, Stoßtrupps, Feuerwalze, Panzerkeil. Ohne Vorgabe wählt der General. Das Gefechtsfenster zeigt für alle vier, was sie etwa bringen, was passt, was stört und was uns an Aufklärung fehlt
- [x] **Kampf um Großstädte** in 2 bis 8 Abschnitten, sichtbar im Gefecht. Panzer kommen dort schlecht voran, Stoßtrupps gut. Eine eingeschlossene Stadt fällt in 30 bis 45 % der Zeit
- [x] **Erfahrung der Brigaden** in vier Stufen. Sie wächst im Kampf, Ersatz verdünnt sie. Erfahrene und Veteranen tragen goldene Winkel am Schild
- [x] **Rückblick über 7 Tage** auf der Karte, aus Phase 16 nachgeholt
- [x] Die KI nutzt dieselbe Wahl des Generals. Die Angriffsweise des Gegners sieht nur, wer ihn aufgeklärt hat
- [x] Jede der drei Neuerungen ist in `spiel.config.ts` einzeln abschaltbar. Alles aus: drei Partien über je 120 Tage enden Bit für Bit wie in Phase 16
- [x] `SCHEMA` 18, Spielstände von `SCHEMA` 17 laufen weiter, Test vorhanden
- [x] **Selbst führen lohnt sich:** Wer die Vorschläge des Stabs annimmt, gewinnt 43 bis 48 % mehr Gelände als der Stab allein und 17 bis 25 % mehr als ein bloßer Schlachtplan, gemessen an 264 Kriegen nach Phase 20. Ein Test sichert Unter- und Obergrenze
- [x] **Neue Vorschläge des Stabs:** Lücken und schwache Stellen beim Gegner mit Pfeilen auf der Karte, Abbruch scheiternder Angriffe, Rückgabe wartender Brigaden an ihren General. Dazu der Ausbau eigener Stellungen in der Tafel „Diese Zelle“

**Beim Messen gefunden und behoben:** Die erste Wahl des Generals schadete ihm. Er rechnete nur mit Kampfkraft und schickte langsame Stoßtrupps dorthin, wo kaum jemand stand. Seit er bei dünner Linie auch auf das Tempo achtet, ist er auf 72 unbenutzten Startwerten etwas besser als eine Armee, die immer auf breiter Front angreift. Der Nutzen ist klein: 0,1 bis 0,2 Zellen je Angriff.

**Tests:** 348 für Regeln und Karte, 21 für den Server, 58 Browserschritte bei 360 und 1280 px. Neu im Browser: die Angriffsweise einer Gruppe und eines Gefechts wählen und wieder dem General überlassen.

**Prüfungen:** Dauertest über 40 Partien ohne Atomschlag. Bei 50 bis 70 % Aussicht gelingen 57 von 100 Angriffen (angezeigt 59). Rechenzeit je Tick unverändert (5,4 und 5,4 ms gegen 5,5 und 5,4 ms). Städte fallen in 16 von 16 Läufen im belegten Band. Alle 22 Szenarien erneut gelaufen, daneben liegen nur bekannte Werte, Bergkarabach jetzt in allen drei Läufen (`REALISMUS.md`).

**Einschränkungen:** Um wie viel Einschließen den Kampf verkürzt, ist geschätzt, dazu fand sich keine Quelle. Ob ein Ort in 30 Tagen fällt, hängt messbar nicht von der Angriffsweise ab, sie wirkt auf das einzelne Gefecht, auf Verluste und Granaten.

**Verworfen:** Ein Zuschlag für Angriffe in die Flanke wurde gebaut, gemessen und wieder entfernt (W202).

## Phase 16: Ergebnis

- [x] **Leiste der Armeen** am unteren Rand, nach Armeegruppen geordnet: Brigaden, Kampffähigkeit, Vorbereitung, Stand der Gefechte, gewonnene und verlorene Orte. Einklappbar, am Handy eine wischbare Zeile
- [x] **Befehle direkt daneben:** Front, Ziel, Linie, Keil, Rückfall, Feuer, Start, Halt, Gruppe. Sie gelten genau für die Auswahl. Was gerade nicht geht, nennt den Grund
- [x] **Tasten am PC:** 1 bis 9 wählt, F Z L K R B S H befiehlt, Umschalt nimmt dazu, Escape geht eine Ebene zurück. Rechtsklick setzt das Ziel
- [x] **Ziel setzen und angreifen in einem Schritt.** Vorher 8 Klicks, jetzt 3 am PC und 4 am Handy (mit echten Klicks im alten und im neuen Stand gezählt)
- [x] **Front mit Farbe und Richtung:** grün, wo wir vorrücken, rot, wo wir weichen, dazu Winkel für die Richtung. Gewonnenes Gelände ist grün gefüllt, verlorenes rot schraffiert, wahlweise für 24 Stunden oder 3 Tage
- [x] **Gefechtspunkte liegen auf der Front,** Truppenzeichen weichen aus. Größe nach Brigaden, ein Keil zeigt, wer angreift
- [x] **Pfeile mit demselben Ziel verschmelzen** und füllen sich mit dem Weg, den die Armee geschafft hat
- [x] **Hinweis am Mauszeiger** zu Gefecht und Truppenzeichen, ohne Klick
- [x] **Beim Öffnen im Krieg** zeigt die Karte die Front, nicht mehr die Mitte des Landes
- [x] Kein neues `SCHEMA`, keine neuen Daten vom Server

**Tests:** 333 für Regeln und Karte, 21 für den Server, 58 Browserschritte bei 360 und 1280 px. Neu: eine Gruppe ganz über die Leiste führen, am PC mit Tasten.

**Bildrate:** Im selben Krieg, beim Ziehen und mit Grafik in Software, braucht das Skript 0,5 bis 2,1 ms je Bild, vorher 0,5 bis 3,9 ms. Weil sich der Startausschnitt geändert hat, belegt das nur: nicht langsamer. Auf echter Grafikkarte ist weiter nichts gemessen.

**Verschoben:** Der Rückblick über 7 Tage kam mit Phase 17.

## Phase 15: Ergebnis

**Das Ziel ist nur zum kleinen Teil erreicht.** Vorher war festgelegt: Was der KI messbar nichts bringt, bleibt aus. Drei von vier Fähigkeiten fielen durch.

- [x] **Abwehrfeuer, an:** Steht ein Abwehrgefecht nach ihrer eigenen Schätzung auf der Kippe, zieht die KI freie Artillerie zusammen, mit derselben Granatenreserve und denselben Grenzen wie ein Mensch. Der Nutzen ist klein: Bei überraschenden Angriffen verliert der Angreifer rund 3 % mehr und der Verteidiger rund 2 % weniger Leute, beim Gelände ändert sich nichts Messbares
- [x] **Vorbereitungen deuten, aus:** Die KI erkennt gemeldeten Aufmarsch, Artilleriefeuer und verratene Pläne und verlegt ihre Reserve. Regeln und Tests stimmen, sie hält damit aber nicht mehr Gelände
- [x] **Operationen in Phasen, aus:** Fesseln, Hauptstoß und Ausweiten mit Luft und Fernschlägen. Beide Seiten verlieren weniger, Gelände gewinnt sie keines dazu. Sechs Bauarten gemessen
- [x] **Verlustgrenze, aus:** Sie spart nichts
- [x] Jede Fähigkeit ist in `spiel.config.ts` unter `ki` einzeln schaltbar, neues Messskript `scripts/gegner.ts`, alle Zahlen in `REALISMUS.md`
- [x] `SCHEMA` 17, Spielstände von `SCHEMA` 16 laufen weiter, Test vorhanden
- [x] Alles aus: drei Partien über je 120 Tage enden Bit für Bit wie in Phase 14

**Prüfungen:** Dauertest über 48 Partien ohne Atomschlag. Bei 50 bis 70 % Aussicht gelingen 54 von 100 Angriffen auf Orte (angezeigt 59). Alle 21 Szenarien erneut gelaufen, daneben liegen nur schon bekannte Werte, Bergkarabach allerdings öfter als vorher (`REALISMUS.md`). Planspiel an 55 Operationen nachgemessen: Fehler (Brier) 0,047 gegen 0,096 bei der Aussicht. Rechenzeit je Tick unverändert (5,3 und 5,5 ms gegen 5,4 und 5,4 ms).

**Dabei gefunden:** Der Test „KI vor dem Untergang“ hing an einem einzigen Zufallswurf. Das frühe Angebot kommt mit und ohne Abwehrfeuer in 12 von 16 Partien. Der Test prüft die Regel jetzt ohne Zufall.

**Tests:** 312 für Regeln und Karte, 21 für den Server, 56 Browserschritte bei 360 und 1280 px.

**Offen aus Phase 15:** Ein Gegner, der einen Aufmarsch wirklich beantwortet und in Phasen besser angreift, fehlt weiterhin. Ob sich die KI klug anfühlt, zeigt erst eine Runde mit Menschen.

## Phase 14: Ergebnis

- [x] **Verlauf je Gefecht:** Kurve seit Beginn, grün über und rot unter der Mitte, mit genauem Wert beim Antippen. Darunter die Wendepunkte mit Uhrzeit und gemessenem Grund, etwa Verstärkung, aufgebrauchte Vorbereitung, knappe Granaten oder verlorener Himmel
- [x] **Nach dem Ende** bleiben Ergebnis, Verluste und Kurve nachlesbar, erreichbar über „Heer“, die Zeichen auf der Karte und die Auswertung
- [x] **Feuer zusammenziehen:** Armee oder Armeegruppe wählen, Stelle antippen, Dauer festlegen, oder aus dem Gefecht „Feuer hierher“. Wirkt beim Gegner auf Truppe und Stellung, auf eigenem Gebiet auf die Angreifer. Kostet Granaten, warnt den Gegner und zieht Gegenfeuer auf sich. Endet von selbst und nennt den Grund
- [x] **Vorbereitungsfeuer** eines Plans geht wahlweise auf eine feste Stelle
- [x] **Vorgaben je Armeegruppe:** ablösen ab, Verlustgrenze mit Pause oder Ende, Granatenreserve. Eine Armee darf abweichen. Die Tafel zeigt, wie nah ein Angriff an seiner Grenze ist
- [x] **Vorschlag des Stabs,** wenn ein Gefecht auf der Kippe steht und freie Artillerie hinreicht
- [x] **Planspiel** spielt Feuer und Vorgaben mit und nennt beim Vergleich den Unterschied
- [x] Sichtrechte: Vom Gegner steht nur Geschätztes im Verlauf, auch nach dem Ende. Test über `viewFor`
- [x] `SCHEMA` 16, Spielstände von `SCHEMA` 15 laufen weiter, Test vorhanden

**Das Planspiel hat die Bedingung erfüllt.** Gemessen an 163 Operationen mit 357 Feuerbefehlen und Vorgaben: Fehler (Brier) 0,060 gegen 0,090 bei der bisherigen Aussicht. Schwach bleibt es bei mittleren Werten, siehe `REALISMUS.md`.

**Klickregel:** Ständig neue Feuerbefehle und Vorgaben bringen höchstens doppelten Erfolg. Test vorhanden.

**KI ohne Spieler unverändert:** drei Partien über je 120 Tage enden Bit für Bit wie in Phase 13. Dauertest, Eichung und Szenarien aller Kriege wurden deshalb nicht wiederholt. Das Szenario für zusammengezogenes Feuer liegt mit drei Startwerten im Band.

**Rechenzeit:** im Wechsel mit dem Stand davor 6,5 und 6,0 ms je Tick gegen 5,8 und 6,3 ms. Eine Sendung wächst von 16,1 auf 16,5 KB, ein Spielstand von 948 auf 1.000 KB.

**Dabei gefunden und behoben:** Hatte der Stab die Produktion einmal verteilt, lehnte der Server jede Änderung von Hand ab, weil die Anteile Nachkommastellen haben. Der Fehler war älter als diese Phase. Test vorhanden.

**Tests:** 299 für Regeln und Karte, 21 für den Server, 56 Browserschritte bei 360 und 1280 px.

**Offen aus Phase 14:** Ob die vielen Angaben im Gefecht auf einem echten Handy übersichtlich bleiben, ist nicht ausprobiert.

## Phase 13: Ergebnis

- [x] **Einsätze in einer Phase:** Geschwader, Fernschläge und Flotten, je Phase höchstens acht. Sie beginnen mit der Phase oder Stunden später. Unterstützung folgt auf Wunsch einer Armee und wechselt mit ihr die Luftzone
- [x] **Fernschläge** mit der Stunde des Einschlags, der Start wird zurückgerechnet. Was eingeplant ist, verschießt der Stab nicht. Fehlt etwas, fliegt der Rest, und eine Meldung nennt die Lücke
- [x] **Landungen** zeigen Sammeln, Übersetzen und Kampf am Strand. Auf Wunsch schifft die Armee erst ein, wenn wir die See beherrschen
- [x] **Zeitleiste und Karte:** eigene Zeile je Einsatz, verschieben durch Ziehen oder mit genauem Wert, Nummer der Phase auf der Karte, Warnungen vor dem Start, Bilanz am Ende
- [x] **Planspiel** spielt die Einsätze mit und nennt beim Vergleich den geänderten
- [x] **Vorschlag des Stabs** für Operationen ohne Luftunterstützung
- [x] Sichtrechte: Gegner und nicht eingeladene Verbündete sehen nie einen geplanten Einsatz, Test vorhanden
- [x] `SCHEMA` 15, Spielstände von `SCHEMA` 14 laufen weiter, Test vorhanden

**Das Planspiel hat die Bedingung erfüllt.** Gemessen an 162 Operationen mit 429 Einsätzen: Fehler (Brier) 0,073 gegen 0,103 bei der bisherigen Aussicht. Schwach ist es bei mittleren Werten, siehe `REALISMUS.md`. Flotten kamen in der Messung nicht vor.

**Klickregel:** Wer Einsätze ständig umplant, gewinnt höchstens doppelt so viel wie jemand, der einmal plant. Test vorhanden.

**KI ohne Spieler unverändert:** drei Partien über je 120 Tage enden Bit für Bit wie in Phase 12. Dauertest, Eichung und Szenarien wurden deshalb nicht wiederholt.

**Rechenzeit:** im Wechsel mit dem Stand davor 7,1 und 6,4 ms je Tick gegen 6,5 und 6,1 ms, 99 % unter 14 ms.

**Offen aus Phase 13:** Das Planspiel mit Flotten ist nicht gemessen. Auf echten Handys, in Safari und in Firefox ist nichts davon ausprobiert.

**Tests:** 265 für Regeln und Karte, 21 für den Server, 54 Browserschritte bei 360 und 1280 px.

## Phase 12: Ergebnis

- [x] **Operation in Phasen:** Name, bis zu vier Phasen mit Armeen oder ganzen Armeegruppen. Eine Phase beginnt mit der Operation, Stunden nach der vorigen, nach einem Teil ihrer Ziele oder auf Befehl. Starten, anhalten und abbrechen geht für alles, eine Phase, eine Gruppe oder eine Armee
- [x] **Zeitleiste** mit einer Zeile je Armee. Der Beginn lässt sich ziehen oder genau eingeben. Im Lauf stehen Plan und Wirklichkeit übereinander, auf der Karte tragen die Pläne die Nummer ihrer Phase
- [x] **Gemeinsam mit Verbündeten:** einladen, mitmachen, absagen, aussteigen, ausladen. Staaten der KI entscheiden selbst und nennen bei einer Absage den Grund. Test über `viewFor`: Ohne Einladung, nach der Absage und nach Ende des Bündnisses ist nichts davon zu sehen
- [x] **Planspiel:** spielt die Operation zwölfmal über 14 Tage mit der echten Simulation durch. Die Karte zeigt, wie oft jede Zelle genommen oder verloren wurde, mit einem Regler für den Tag. Zwei Fassungen eines Plans lassen sich vergleichen
- [x] **Vorschlag des Stabs:** fasst einzelne Pläne gegen denselben Gegner zu einer Operation zusammen
- [x] `SCHEMA` 14, Spielstände von `SCHEMA` 13 laufen weiter, Test vorhanden

**Das Planspiel war an eine Bedingung geknüpft:** Es kommt nur ins Spiel, wenn es besser vorhersagt als die bisherige Aussicht. Gemessen an 234 simulierten Operationen mit 494 Armeen, auf Startwerten, die beim Bauen nicht dabei waren:

| | Aussicht bisher | Planspiel |
| --- | --- | --- |
| Fehler der Vorhersage (Brier, kleiner ist besser) | 0,106 | 0,068 |
| Trennt Erfolg von Misserfolg (AUC, 1 wäre perfekt) | 0,84 | 0,88 |

- Es ist bei sicheren Siegen etwas zu zuversichtlich: im Mittel 94 % vorhergesagt, 82 % eingetreten. Das steht auch im Spiel
- Gelände nach 14 Tagen: 2,6 Zellen vorhergesagt, 2,7 genommen, in 74 % der Fälle innerhalb der Spanne
- Verluste: Die Spanne der Durchläufe enthielt den wahren Wert nur in 35 % der Fälle. Sie wird deshalb doppelt so weit angezeigt, dann sind es 80 %

**Dauer eines Planspiels:** hier 9 Sekunden, mit zwei statt vier Kernen 13. Mit einem viermal langsameren Prozessor und nur einem Kern sind es 53. Auf einem Handy erwarte ich 15 bis 40 Sekunden, geschätzt. Bedienen lässt sich das Spiel dabei weiter, nur im langsamsten Fall stockt es bis zu gut 2 Sekunden

**Klickregel:** Wer eine Operation einmal plant (7 Befehle), nahm im Test 26 Zellen. Wer zehnmal so viele Befehle gab, nahm 19. Test vorhanden.

**KI ohne Spieler unverändert:** Drei Partien über je 120 Tage enden Bit für Bit wie in Phase 11. Dauertest (kein Atomschlag) und Eichung der Aussicht wurden deshalb nicht wiederholt.

**Szenarien:** alle 20 mit drei Startwerten. Neben dem Band liegen dieselben vier Einzelwerte mit denselben Zahlen wie in Phase 10 (Falkland, ein Ausbruch, zweimal Gerät bei Bergkarabach).

**Rechenzeit:** im Wechsel mit dem Stand davor gemessen, 7,3 und 7,4 ms je Tick gegen 7,0 und 7,8 ms. Kein Unterschied.

**Größe des ersten Aufrufs** (Programmcode, komprimiert): 185 statt 172 kB. Die Simulation für das Planspiel lädt erst beim ersten Durchspielen.

**Offen aus Phase 12:**

- Dauer auf echten Handys ist nicht gemessen
- Ob sich gemeinsames Planen mit Freunden gut anfühlt, ist nicht geprüft
- Das Planspiel kennt weder Pläne noch Vorräte des Gegners. Ein Überraschungsangriff kommt darin nicht vor

**Tests:** 239 für Regeln und Karte, 21 für den Server, 54 Browserschritte bei 360 und 1280 px.

## Phase 11: Ergebnis

- [x] **Spielbare Einführung:** acht Schritte in einer echten kleinen Partie, Spanien gegen Portugal. Jeder Schritt gilt erst, wenn er im Spiel geschehen ist. Eine Karte sagt, was fehlt, ein Ring zeigt den nächsten Knopf
- [x] Start beim ersten Öffnen der Soloversion, in der Partienliste und in den Einstellungen. Jederzeit zu beenden und zu wiederholen
- [x] Sie läuft ganz im Browser und wird nie gespeichert. Der eigene Spielstand bleibt unberührt, Test vorhanden
- [x] **Vorschläge des Stabs** oben im „Heer“: eingeschlossene Truppen, Lücken in der Front, Armeen ohne Auftrag, lohnende Angriffe, erfüllte Pläne. „Ansehen“ zeigt die Stelle, „Übernehmen“ gibt den Befehl
- [x] **Lagebericht** nach einer Pause: Gelände, Verluste, wichtige Meldungen und höchstens drei Stellen, an denen man gebraucht wird. Sonst über „Meldungen“
- [x] **Erklärungen:** Ein Fragezeichen neben Begriffen wie Kampffähigkeit oder Frontbreite klappt zwei Sätze auf, mit den Zahlen aus der Konfiguration

**Szenario der Einführung** auf fünf Startwerten: Mit einer Armee kommt das erste Gefecht nach rund 26 Spielstunden (einmal nach 104), drei Zellen Gelände nach rund 77 Stunden, Frieden 20 bis 23 Stunden nach dem Angebot. Wer drei Tage nichts tut, verliert kein Land.

**Klickregel:** Im Test nimmt jemand 16 Tage lang alle drei Stunden jeden Vorschlag an. Nach der ersten Woche hat er an keinem Tag mehr als doppelt so viel gewonnen wie jemand, der es einmal am Tag tut. Test vorhanden.

**Größe des ersten Aufrufs** (Programmcode, komprimiert): 172 statt 164 kB. Davon entfallen rund 2 kB auf die Einführung, der Rest auf Vorschläge, Lagebericht und Erklärungen. Die Simulation für die Einführung (95 kB) lädt erst beim Start.

**Gefundene Fehler:** Bei angehaltener Zeit bat die Einführung weiter darum, den Plan auszuführen, obwohl der Befehl schon gegeben war. Eine kleine gemeinsame Funktion zog Teile der Simulation in den ersten Aufruf. Beides behoben.

**Offen aus Phase 11:**

- Ob die Einführung neuen Spielern hilft, ist nicht geprüft. Dafür braucht es jemanden, der das Spiel nicht kennt
- Die zehn Minuten sind geschätzt, nicht mit Menschen gemessen
- Die Einführung behandelt nur den Landkrieg. Luft, See, Rüstung und Dienste erklären sich nur über Fragezeichen und Texte

**Tests:** 210 für Regeln und Karte, 21 für den Server, 50 Browserschritte bei 360 und 1280 px.

## Phase 10: Ergebnis

- [x] **Bergkarabach:** Das Szenario kämpft jetzt entlang der Linie von 1994. Aserbaidschan gewinnt in jedem von neun Läufen Gelände (vorher nie). Kein Spielwert wurde dafür geändert
- [x] **Ausbruch:** Im Ring reißt nach und nach eine Lücke auf, durch die ganze Verbände entkommen
- [x] **Entsatzangriff:** neuer Befehl an eine Armee außerhalb, auch für Verbündete. Sie greift dieselbe Stelle an, beide beginnen gemeinsam. Die KI nutzt ihn auch
- [x] **Kriegsenden:** Eine KI, die ihrem Untergang entgegengeht, verhandelt schon ab Tag 4 und gesteht mehr zu. Auf 16 unbenutzten Startwerten sank der Anteil der Kapitulationen von 42 auf 33 % (Band 15 bis 40 %)
- [x] **Rechenzeit:** rund ein Siebtel weniger bei gleichem Verhalten, siehe unten
- [x] Neues Szenario 20 „Ausbruch mit Entsatz“, Spielstände von `SCHEMA` 12 laufen weiter, Test vorhanden
- [x] **Aussicht nachgeprüft** an 6.070 neuen Angriffen auf 100 Startwerten. Die Eichung aus Phase 7 und 8 gilt weiter und bleibt unverändert

**Aussicht:** Von den Angriffen auf Orte mit 50 bis 70 % Aussicht gelangen 59 % (angezeigt im Mittel 60 %). Bei gezeichneten Linien waren es 48 % statt 59 %, aus nur 66 Fällen. Dort ist die Anzeige etwas zu günstig, neues Einstellen brachte keine Verbesserung.

**Szenarien:** alle 20 mit drei Startwerten. Neben dem Band liegen nur vier Einzelwerte: Falkland mit 68 statt höchstens 60 Tagen (wie in Phase 9), ein Ausbruch mit 38,75 statt 40 % und zweimal zu wenig verlorenes Gerät bei Bergkarabach (159 und 184 statt 200). Ukraine über ein Jahr mit acht Startwerten: 0 bis 3 Zellen (Band 0 bis 8).

**Gegenprobe auf unbenutzten Startwerten:** Kessel und Entsatz lagen in sechs von sechs Läufen im Band. Bei Bergkarabach stimmte das Gelände immer, das verlorene Gerät lag zweimal knapp darunter.

**Dauertest:** 40 Partien der KI über je ein Jahr, kein Atomschlag und keine Drohung.

**Rechenzeit**, 99 % der Ticks ohne Störungen, zwei Durchläufe im Wechsel mit dem Stand davor: 20 Staaten 14,2 und 14,8 ms (vorher 16,7 und 17,0), 50 Staaten **20,2 und 18,3 ms** (vorher 23,6 und 22,7, Grenze 25). Der Endzustand einer Partie ist Bit für Bit derselbe.

**Gefundener Fehler:** „Anhalten“ stoppte einen Räumungs- oder Entsatzbefehl nur für eine Stunde, danach lief er weiter. Behoben, Test vorhanden.

**Offen aus Phase 10:**

- Die Aussicht für Linien um 60 % ist etwas zu günstig, siehe oben
- Ein Ausbruch gelingt meist ganz oder gar nicht. Teilerfolge wie in Tscherkassy sind selten
- Bei Bergkarabach stimmt die Reihenfolge nicht: Schuscha fällt zuerst, 2020 fiel es zuletzt. Eine Zelle ist rund 45 km groß, die Stadt liegt dadurch direkt an der Front
- Die Belege zu Bergkarabach stammen aus Auszügen der Suchmaschine, die Seiten selbst waren von hier nicht lesbar

**Tests:** 196 für Regeln und Karte, 21 für den Server, 46 Browserschritte bei 360 und 1280 px.

## Phase 9: Ergebnis

- [x] **Wenn-dann-Befehle:** bis zu vier je Armee. Fünf Auslöser (Etappe genommen, andere Armee am Ziel, Einbruch, Erschöpfung, drohender Kessel), fünf Folgen (Plan starten, anhalten, Rückfalllinie, Reserve einsetzen, Schwerpunkt)
- [x] **Nach dem letzten Ziel:** halten (Voreinstellung), Front neu aufteilen oder weiter vorrücken, solange die Aussicht reicht
- [x] **Verteidigungsarten:** nach Lage, starr, beweglich mit Gegenstoß, hinhaltend
- [x] **Generäle:** erfunden, zwei bis drei von neun Eigenschaften, Erfahrung aus Gefechten, tauschbar mit fünf Tagen Einarbeitung
- [x] **Auswertung** jeder Operation, auch schon während sie läuft. Die Meldung am Ende führt dorthin
- [x] Die KI verteidigt sich beweglich, wenn sie unterlegen ist, und setzt Angriffsgeneräle am Schwerpunkt ein. Beides ist abschaltbar
- [x] Spielstände von `SCHEMA` 11 laufen weiter, Test vorhanden

**Klicks:** Ein einziger Plan mit „weiter vorrücken“ schlug Syrien im Test in zehn Tagen. Ohne diese Einstellung blieb derselbe Angriff nach einer Woche bei 20 Zellen stehen. Sechsmal so viele Befehle brachten nichts dazu.

**Verteidigungsarten im Vergleich** (Ukraine mit halber Truppe gegen Russland, 30 Tage, sechs Startwerte), siehe `REALISMUS.md`. Bei geringerer Unterlegenheit unterscheiden sie sich kaum, nur hinhaltend gibt dann unnötig Land auf.

**KI, einzeln abgeschaltet:** Ukraine über ein Jahr mit acht Startwerten: 0 bis 3 Zellen, ohne bewegliche Verteidigung 1 bis 3, ohne Generalstausch 0 bis 4, ganz ohne Generäle 0 bis 3 (Band 0 bis 8). Ein klarer Nutzen für die KI ist in dieser Messung nicht zu sehen, ein Schaden auch nicht. Dauertest: 40 Partien, kein Atomschlag, keine Drohung.

**Abweichungen in den Szenarien:** Bergkarabach wie bisher. Dazu liegt je ein Lauf knapp neben dem Band: Falkland mit 68 statt höchstens 60 Tagen (einer von zehn Startwerten, vorher keiner) und der Kessel mit 9,7 statt mindestens 10 Tagen (drei von zehn, vorher einer).

**Aussicht:** Seit es Generäle gibt, ist die Eichung aus Phase 7 und 8 nicht neu geprüft. Das ist für das Ende von Phase 10 geplant, damit nur einmal neu geeicht wird.

**Rechenzeit**, 99 % der Ticks ohne Störungen, zwei Durchläufe im Wechsel mit Phase 8: 20 Staaten 17,2 und 18,3 ms (vorher 17,1 und 17,3), 50 Staaten 23,1 und 24,4 ms (vorher 23,4 und 24,4).

**Tests:** 192 für Regeln und Karte, 21 für den Server, 46 Browserschritte bei 360 und 1280 px.

## Phase 8: Ergebnis

- [x] **Front wählen:** Alle eigenen Fronten leuchten. Ein Tipp nimmt die ganze Grenze zu einem Gegner, Griffe an den Enden kürzen sie, oder man fährt daran entlang. Bei mehreren Feinden gibt es „Gegen alle Feinde zugleich“
- [x] **Front teilen:** Mehrere Armeen teilen sich die Front lückenlos nach Stärke. Die Grenze zwischen zweien lässt sich verschieben
- [x] **Front wandert mit** dem Gebiet, auch bei Einbrüchen, Ausbuchtungen und zerfallener Front
- [x] **Angriffslinie, Stoßkeil, Rückfalllinie** auf der Karte zeichnen oder mit Stützpunkten antippen, mit Rückgängig
- [x] **Plan ausführen** für die Gruppe oder einzelne Armeen. Der Frontstreifen wird grün oder rot, wo es vor oder zurück geht, jede Armee zeigt den genommenen Teil ihrer Linie
- [x] **Aussicht für Linien**, geeicht an 2.700 simulierten Linienangriffen auf 120 Startwerten
- [x] Spielstände von `SCHEMA` 10 laufen weiter, Test vorhanden

**Eichung der Linien.** Jedes Fünftel der Startwerte wurde mit Gewichten aus den übrigen vier geprüft: Aus 14 % wurden 14 %, aus 24 % 24 %, aus 35 % 38 %, aus 45 % 43 %, aus 56 % 59 %, aus 64 % 50 % (20 Fälle), aus 75 % 76 %. Danach die Gegenprobe mit den fertigen Werten auf 928 Angriffen und 32 weiteren Startwerten: unter 5 % Aussicht 2 % gelungen, zwischen 20 und 50 % im Mittel 32 % angezeigt und 29 % gelungen (63 Fälle), darüber 66 % angezeigt und 66 % gelungen (29 Fälle). Eine einzelne Armee nimmt eine lange Linie selten: Im Schnitt gelangen 8 % der zufällig gezeichneten Linien binnen 30 Tagen. Kurze Linien gelingen viel öfter.

**Klicks:** Wer einmal vier Linien hintereinander zeichnet und dann nichts mehr tut, gewann im Test 57 Zellen in zwölf Tagen, danach gab der Gegner auf. Zehnmal so viele Befehle brachten 24 Zellen in 16 Tagen. In Phase 7 brachte einmal planen nur 17 Zellen.

**Gefundene Fehler:** Ein Tipp auf Kiew nahm die Grenze von Belarus mit, der Server lehnte die Front dann ab. Meldungen am oberen Rand fingen das Zeichnen ab. Beides ist behoben, für die Front gibt es einen Test, der Oberfläche und Server vergleicht.

**Ohne Spieler unverändert:** Eine KI-Partie über 40 Tage endet Bit für Bit wie in Phase 7, alle 19 Szenarien mit je drei Startwerten liefern dieselben Zahlen. Dauertest und Eichung der KI gelten deshalb weiter. Ukraine über ein Jahr, acht Startwerte: 1 bis 3 Zellen.

**Rechenzeit**, 99 % der Ticks ohne Störungen der Maschine, zwei Durchläufe im Wechsel mit Phase 7: 20 Staaten 17,2 ms (vorher 17,6), 50 Staaten 22,6 ms (vorher 22,8). Mit Störungen 25 bis 29 und 30 bis 38 ms. Die Maschine war heute schneller als bei früheren Messungen, vergleichbar ist nur der Wechsel.

**Tests:** 170 für Regeln und Karte, 21 für den Server, 46 Browserschritte bei 360 und 1280 px.

## Phase 7: Ergebnis

- [x] **Schwerpunkt:** Eine Armee der Gruppe bekommt nach und nach Brigaden der anderen, in drei Stufen. Ruhige Abschnitte behalten so viel, wie dem gesichteten Gegner entspricht
- [x] **Zweite Staffel und Eingreifreserve** als Aufträge: erschöpfte Brigaden ablösen, durchstoßen, Einbrüche abfangen
- [x] **Zange:** zwei Armeen, ein Treffpunkt. Das Spiel schlägt Arme, Etappen und gemeinsamen Beginn vor, alles ist änderbar
- [x] **Kessel:** auf der Karte sichtbar, mit Stärke und Vorrat. Der Belagerer riegelt ab oder räumt, der Eingeschlossene hält oder bricht aus. Ohne Vorrat geben Brigaden nach und nach auf
- [x] **Aussicht:** Jede Etappe zeigt vor dem Start eine Spanne, dazu Dauer, Verluste und Gründe. Sie rechnet nur mit dem, was die eigene Aufklärung kennt
- [x] Die KI bündelt Kräfte, hält Reserven, plant Zangen und bricht aus. Jeder Teil ist in `spiel.config.ts` abschaltbar
- [x] Spielstände von `SCHEMA` 9 laufen weiter, Test vorhanden

**Eichung der Aussicht:** 1.963 simulierte Angriffe auf 60 Startwerten, die beim Einstellen nicht dabei waren. Aus angezeigten 14 % wurden 12 %, aus 34 % 32 %, aus 55 % 58 %, aus 65 % 76 %, aus 75 % 63 %, aus 84 % 80 %. In jeder Gruppe lag die tatsächliche Quote in der angezeigten Spanne.

**Klicks:** Wer jeden Tag eingreift, gewinnt höchstens doppelt so viel Gelände wie jemand, der nur neu plant, wenn ein Plan erfüllt ist. **Wer einmal plant und nie wieder hinsieht, bleibt aber zurück:** Im Test waren es 17 Zellen statt 36 und mehr, weil eine Armee nach dem letzten Ziel stehen bleibt.

**Offen aus Phase 7:**

- Bergkarabach: Aserbaidschan gewinnt weiter kein Gelände. Die Gebirgszellen sind stärker, als eine Frontbreite an Angriffskraft aufnehmen kann. Bündeln hilft dort nicht
- Beim Ausbruch aus einem geschlossenen Ring kam im Szenario keine Brigade als Verband durch. Die Leute schlagen sich ohne Gerät durch. Gegen dünne Ringe gelingt der Ausbruch (Regeltest)
- KI-Kriege enden etwas zu oft mit einem Sieg statt einem Vertrag, siehe `REALISMUS.md`

**Dauertest:** 40 Partien der KI über je ein Jahr, 24 bis 54 Kriege je Partie, kein Atomschlag und keine Drohung.

**Rechenzeit**, 99 % der Ticks ohne Störungen der Maschine, Mittel aus drei Durchläufen im Wechsel mit Phase 6: 5 Staaten 15,6 ms (vorher 15,9), 20 Staaten 20,8 ms (vorher 20,1), 50 Staaten **26,3 ms** (vorher 25,6, Grenze 25). Mit den Störungen dieser Maschine waren es 21 bis 26, 31 bis 33 und 36 bis 40 ms.

**Tests:** 151 für Regeln und Karte, 21 für den Server, 46 Browserschritte bei 360 und 1280 px.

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

## Phase 1: Ergebnis

- [x] Landkrieg: Brigaden aus Bataillonen, Vorlagen, Armeen, Kampf, Nachschub, Aufklärung, Rüstung, KI für alle Staaten ohne Spieler
- [x] Politik für den Anfang: Ultimatum, Krieg, Beistandspflicht, Durchmarsch, Waffenruhe, Wertung am Ende
- [x] Zwei Spielarten: Dauerwelt und Spielabend mit Pause und vier Tempi. Konten und Partienliste liegen in einem eigenen Objekt
- [x] Realismus gegen belegte Bandbreiten geprüft (`REALISMUS.md`)
- [x] **Landkrieg vertieft (Wunsch vom 23.12.2026):**
  - Gefechte als runde Zeichen von 0 bis 100 in Grün, Gelb und Rot mit Trend, dazu Punkte und Rauten für gewonnenes und verlorenes Gelände
  - Brigaden einzeln führen: antippen oder einrahmen, Marsch über Wegpunkte, unterstützen, halten, zurückziehen
  - Armeegruppen mit gemeinsamem Start, jede Armee mit eigener Aufgabe
  - Angriffsplan: bis zu sechs Etappen, vier Angriffsarten, Zeitplan, Vorbereitungsfeuer, Abbruch bei Erschöpfung, Flankenschutz
  - Frontabschnitt mit zwei Tippern selbst ziehen, auch für mehrere Armeen zugleich. Er wandert mit der Front

**Rechenzeit**, gemessen in dieser Umgebung und nicht auf Cloudflare. Grenze sind 25 ms für 99 % der Ticks:

| Lage | im Mittel | 99 % unter |
| --- | ---: | ---: |
| 5 Staaten im Krieg | 5,9 ms | 13,9 ms |
| 20 Staaten im Krieg | 12,3 ms | 25,1 ms |
| 50 Staaten im Krieg | 14,8 ms | 28,4 ms |

Stand nach Schritt 1 von Phase 2, Störungen der Maschine herausgerechnet (kleinster Wert aus drei gleichen Durchläufen). Einzeln gemessen liegen 99 % mit fünf Kriegen unter 25,7 ms. Vorher waren es 30,2 ms. Sehr große Weltkriege liegen knapp über der Grenze.

**Klicks:** Zehnmal so viele Befehle bringen gemessen das 1,2-Fache an Gelände. Bei rund neunzigmal so vielen war es das 2,8-Fache.

## Phase 2: Ergebnis

- [x] Luftkrieg: Geschwader mit Flugplatz, Auftrag und Werkstatt, Luftüberlegenheit je Zone, Luftabwehr in drei Reichweiten mit eigenem Raketenvorrat
- [x] Fernschläge mit Drohnen, Marschflugkörpern und ballistischen Raketen auf fünf Zielarten. Sättigung wirkt: Billige Drohnen verbrauchen teure Abfangraketen
- [x] Frontdrohnen und Störsender als eigene Bataillone, 17 Güter in der Rüstung
- [x] Tafel und Kartenebene „Luft“, Luftunterstützung und Depotbeschuss als Teil eines Angriffsplans
- [x] Der Stab führt alles selbst, bis man eingreift. Die KI nutzt dieselben Mittel
- [x] Apps: PC-App unter Linux gebaut und hier gestartet, Testpaket für Android gebaut, aber noch auf keinem Gerät gestartet. Projekt für iOS angelegt. Bauanleitung und Stand: `APPS.md`

**Rechenzeit mit Luftkrieg**, gemessen in dieser Umgebung, Störungen der Maschine herausgerechnet, in Klammern der rohe Wert. Grenze 25 ms:

| Lage | im Mittel | 99 % unter |
| --- | ---: | ---: |
| 5 Staaten im Krieg | 6,9 ms (9,2) | 18,4 ms (30,8) |
| 20 Staaten im Krieg | 11,3 ms (13,3) | 22,7 ms (32,1) |
| 50 Staaten im Krieg (34 Kriege) | 15,9 ms (20,0) | **31,1 ms (41,9), über der Grenze** |

## Phase 2: Bauplan (erledigt)

1. [x] Rechenzeit senken, Ziel 18 ms, Ergebnis bitgleich
2. [x] Bandbreiten mit Quellen festlegen, bevor kalibriert wird
3. [x] Daten: Flugzeuge, Luftabwehr und Fernwaffen je Staat, Luftzonen
4. [x] Simulation: `src/sim/luft.ts` und `src/sim/fernwaffen.ts`. Neue Güter in einem eigenen Bestand je Staat mit exakter Bilanz
5. [x] KI und Kalibrierung. Die Szenarien aus Phase 1 bleiben im Band
6. [x] Sicht und Server
7. [x] Oberfläche: Tafel und Ebene „Luft“, Luftunterstützung und Schläge im Angriffsplan
8. [x] Apps für Handy und PC
9. [x] Abschluss: alle Prüfungen, Doku, Probierseite

## Phase 3: Ergebnis

- [x] Karte: 169 Seezonen, 14 Engstellen, 948 Häfen mit echten Namen. Reihenfolge der Zellen unverändert
- [x] Flotten in fünf Klassen mit fünf Aufträgen, Bordabwehr, Werft, U-Booten, Küstenraketen und Seedrohnen
- [x] Seehandel über echte Seewege. Eine vollständige Blockade senkt die Rüstung nach 120 Tagen um 11 bis 22 %
- [x] Landung vom Meer als Teil des Angriffsplans, Nachschub über Strand oder Hafen, Truppentransporte können versenkt werden
- [x] Der Seestab führt alles selbst, bis man eingreift
- [x] Tafel und Ebene „See“, Seezonen in der Suche, Fernschläge auf Häfen, am Handy ein Eintrag „Luft und See“
- [x] Alte Spielstände bekommen beim Laden die Startflotte ihres Staats

**Gefundene Fehler:** Eine abgeriegelte Inselbesatzung blieb trotz 94 % Verlust auf See voll versorgt, weil ihr großer Hafen den kleinen Bedarf immer deckte. Jetzt zählt, welcher Teil ankommt. Häfen hießen nach ihrer Region, etwa „Kreis Bacău“ am Schwarzen Meer.

**Rechenzeit mit Seekrieg**, 99 % der Ticks, Störungen herausgerechnet, Grenze 25 ms. Zwei Messungen am selben Tag, bei der zweiten war die Maschine langsamer: Der ältere Stand brauchte dann mit 20 Staaten ebenfalls 38 statt 25 ms.

| Lage | erste Messung | zweite Messung |
| --- | ---: | ---: |
| 5 Staaten im Krieg | 17,7 ms | 22,4 ms |
| 20 Staaten im Krieg | 24,6 ms | **33,6 ms** |
| 50 Staaten im Krieg (34 Kriege) | **30,1 ms** | **44,3 ms** |

## Phase 4: Ergebnis

- [x] Öl, Stahl, Chips und Strom für alle 195 Staaten, mit Vorräten, Einkauf, Schleichhandel und Mangel
- [x] Sanktionen in zwei Stufen, dazu die vom Spielbeginn. Die KI hilft damit angegriffenen Verbündeten
- [x] Vier Stufen der Mobilmachung, Forschung in sechs Feldern, Werkstätten für beschädigtes Gerät
- [x] Waffenlieferungen an andere Staaten mit exakter Bilanz auf beiden Seiten
- [x] Kraftwerke und Raffinerien als Ziele für Fernschläge
- [x] Tafel „Rüstung“ mit Produktion, Wirtschaft und Forschung, Handel in der Auskunft jedes Staats
- [x] **Ziel erreicht:** Ein Jahr Krieg mit Handel bewegt die Front um 4 bis 5 Zellen. Ohne Handel fällt die ukrainische Rüstung auf rund ein Viertel und Russland gewinnt 72 bis 118 Zellen

**Gefundene Fehler:** Die ukrainische Front brach zunächst nach vier Monaten zusammen, weil ausgefallene Raffinerien auch eingeführten Kraftstoff entwerteten. Japan konnte Waren über eine „Landgrenze“ mit Russland beziehen, weil zwei Zellen über die Meerenge aneinanderstoßen. Jetzt zählt nur ein Nachbar mit Straße oder Bahn.

**Rechenzeit**, 99 % der Ticks, Störungen herausgerechnet: 5 Staaten 20,9 ms, 20 Staaten 27,9 bis **30,9 ms**, 50 Staaten **39,8 ms**. Der Stand vor Phase 4 lag mit 20 Staaten am selben Tag bei 27,2 bis 29,4 ms. Die Maschine war also langsamer als bei früheren Messungen, die Grenze von 25 ms ist mit 20 Staaten hier trotzdem nicht eingehalten.

## Phase 4: Bauplan (erledigt)

1. [x] Bandbreiten mit Quellen (`REALISMUS.md`, Abschnitte 12 bis 15), Rohstoffdaten je Staat
2. [x] Simulation in `src/sim/industrie.ts`: Öl, Stahl, Chips und Strom, Handel und Schleichhandel, Sanktionen, vier Stufen der Mobilmachung, Forschung in sechs Feldern, Werkstätten für beschädigtes Gerät, Waffenlieferungen, Kraftwerke und Raffinerien als Ziele. `SCHEMA` 7 mit Migration
3. [x] KI, Kalibrierung, Rechenzeit
4. [x] Sicht und Oberfläche
5. [x] Abschluss: alle Prüfungen, Doku, Apps, Probierseite

## Phase 5: Ergebnis

- [x] Friedensverträge: Land je Region, Reparationen, Neutralität, Handel, Dauer der Waffenruhe. Angebot, Gegenangebot und Vorschau der neuen Grenzen auf der Karte
- [x] Rückhalt im Land: Verluste, Dauer, Mangel und verlorenes Gebiet zehren, sinkende Werte bremsen Rekruten, Rüstung und Truppe
- [x] Besatzung mit drei Arten der Verwaltung, Widerstand, Anschlägen und Ertrag
- [x] Allianzen mit Beistandspflicht, Einladung, Abstimmung und Austritt mit Frist
- [x] Tafel „Außenpolitik“ mit Lage, Verträgen und Besatzung
- [x] **Ziel erreicht:** Von 73 beendeten KI-Kriegen aus drei Läufen enden 32 % durch Sieg, 68 % durch Vertrag oder Waffenruhe

**Gefundene Fehler:** Verlor ein Staat im Krieg seine letzte Stadt, brach die Simulation ab, weil die KI dort Truppen aufstellen wollte. Die KI schloss anfangs Verträge, in denen der Sieger Reparationen zahlte.

**Rechenzeit**, 99 % der Ticks, im Wechsel mit dem Stand vor Phase 5 gemessen: 5 Staaten 19,1 ms (vorher 21,5), 20 Staaten 24,7 und **26,5 ms** (vorher 22,1 und 22,2), 50 Staaten **36,0 ms** (vorher 36,0). Mit 20 Staaten liegt das an der Grenze von 25 ms, mit 50 darüber.

## Phase 5: Bauplan (erledigt)

1. [x] Bandbreiten in `REALISMUS.md`, Abschnitte 17 bis 19
2. [x] Simulation: `frieden.ts` (Verträge), `rueckhalt.ts`, `besatzung.ts`, Allianzen in `diplomatie.ts`, rechtmäßiger Staat je Zelle, `SCHEMA` 8 mit Migration
3. [x] KI bewertet Verträge, macht Angebote und Gegenangebote. Alte Szenarien laufen mit
4. [x] Sicht und Oberfläche: Außenpolitik mit Verträgen, Allianzen und Besatzung, Regionen auf der Karte wählen
5. [x] Prüfungen, Doku, Apps, Probierseite

## Phase 6: Ergebnis

- [x] Geheimdienste: Netze wachsen über Monate, liefern ein Lagebild und können auffliegen. Eigene Gruppen suchen fremde Netze
- [x] Cyberangriffe auf Strom, Aufklärung und Handel, zeitlich begrenzt und mit dem Risiko, erkannt zu werden
- [x] Aufklärungssatelliten, die man stören oder abschießen kann
- [x] Eskalationsleiter mit fünf öffentlichen Stufen, Atomwaffen für neun Staaten, Gegenschlag, Ende ohne Sieger
- [x] Schalter „Mit Atomwaffen“ beim Anlegen einer Partie. Partien von vor Phase 6 laufen ohne weiter
- [x] Oberfläche: Reiter „Dienste“, Leiter in der Auskunft jedes Staats, Warnband, doppelte Bestätigung, Zeichen auf der Karte, Schlussbild
- [x] **Ziel erreicht:** 44 Partien der KI über je ein Jahr ohne Atomschlag, dazu zehn mit erzwungenen Kriegen von Atommächten. Im Szenario „Untergang einer Atommacht“ steigt und sinkt die Leiter in zehn von zehn Läufen Stufe für Stufe
- [x] Prüfungen: 138 Regeltests, 21 Servertests, 46 Browsertests bei 360 und 1280 px

**Gefundene Fehler:** Jede Atommacht hätte die KI mit einer leeren Drohung zur Waffenruhe zwingen können. Jetzt glaubt die KI einer letzten Warnung nur, wenn der Drohende wirklich in Gefahr ist oder schon zugeschlagen hat.

**Grenzen des Dauertests:** In den 54 Partien kam es nie zu einer Drohung, weil keine Atommacht in Gefahr geriet. Die Leiter selbst prüfen nur das gestellte Szenario und die Regeltests.

**Rechenzeit**, 99 % der Ticks ohne Störungen der Maschine, im Wechsel mit Phase 5 gemessen: 5 Staaten 18,0 ms (vorher 16,7), 20 Staaten 20,6 und 23,9 ms (vorher 21,4 und 21,2), 50 Staaten **33,1 ms** (vorher 31,5).

## Phase 6: Bauplan (erledigt)

1. [x] Bandbreiten in `REALISMUS.md`, Abschnitte 20 bis 23, Startdaten in `src/shared/atommaechte.ts`
2. [x] Simulation: `dienste.ts`, `satelliten.ts`, `abschreckung.ts`, `SCHEMA` 9 mit Migration
3. [x] KI: `dienststab.ts`, Leiter und Gegenschlag ohne Zufallszahl, Dauertest (`scripts/dauertest.ts`)
4. [x] Sicht und Oberfläche
5. [x] Prüfungen, Doku, Apps, Probierseite

## Offen

- **Bildrate auf echter Grafikkarte** ist nicht gemessen. Hier gibt es nur Grafik in Software. Zum Messen auf echten Geräten gibt es eine Soloversion ohne Server (`npm run probe`, Ordner `src/probe`), die beim Ziehen der Karte die Bildrate anzeigt.
- **Rechenzeit und Speicher auf Cloudflare** sind nicht gemessen. Das geht erst mit einem Deploy. Die Doku ist nicht eindeutig, ob im Gratis-Tarif für Durable Objects 30 Sekunden oder 10 ms Rechenzeit je Aufruf gelten (`DEPLOY.md`).
- **Langer Krieg:** Der späte Einbruch der ukrainischen Front aus Phase 6 trat in Phase 7 mit acht Startwerten nicht mehr auf (1 bis 3 Zellen in einem Jahr). Ob er ganz verschwunden ist, lässt sich aus acht Läufen nicht sagen.
- **Werte neben dem Band:** Falkland dauert in 4 von 40 Läufen zu lange, die Eingreifreserve half in 1 von 20 Läufen kaum (`REALISMUS.md`).
- **Angriffsweisen im Feldzug:** Ob die richtige Wahl einem Spieler über Wochen etwas bringt, ist nicht belegt. Stoßtrupps sparten in einem einzelnen Krieg rund ein Viertel der eigenen Verluste, das ist noch breiter zu messen.
- **Schluss einer Partie durch Atomkrieg** ist mit gestellten Spielständen und in Regeltests geprüft, nicht in einer Runde mit echten Menschen.
- **Sehr große Weltkriege:** Mit 50 kriegführenden Staaten braucht die langsamste Stunde rund 25 ms, genau an der Grenze. Wie das auf Cloudflare aussieht, zeigt erst ein Deploy.
- **Apps** liefen noch auf keinem echten Handy, keinem Windows- und keinem Mac-Rechner.
- Umstrittene Gebiete außer der Ukraine sind nicht einzeln geprüft (`DATEN.md`).
- 50 gleichzeitige Verbindungen sind nur im Test auf einem Rechner geprüft, nicht über das Internet.
- Safari und Firefox sind nicht getestet.
- Beim Absturz des Servers kann ein Spielabend rund 2 Sekunden zurückspringen.

## Verlauf

- **22.12.2026:** Vorgängerprojekt „Die Republik“ gebaut und verworfen. Plan für „Weltlage“ freigegeben.
- **23.12.2026:** Phase 0 gebaut. Soloversion zum Ausprobieren als private Seite angelegt. Karte neu gestaltet. Freigabe, alle weiteren Phasen am Stück zu bauen.
- **23.12.2026:** Phase 1 gebaut. Danach auf Wunsch den Landkrieg vertieft: Gefechtszeichen, Führung einzelner Brigaden, Armeegruppen, mehrstufige Angriffspläne, selbst gezogene Front.
- **23.12.2026:** Phase 2 gebaut: Luftkrieg, Fernwaffen, Luftabwehr, Frontdrohnen, Apps.
- **23.12.2026:** Phase 3 gebaut: Flotten, Blockade, Seehandel, Engstellen, Landungen.
- **23.12.2026:** Phase 4 gebaut: Rohstoffe, Sanktionen, Mobilmachung, Forschung, Werkstätten, Waffenlieferungen.
- **24.12.2026:** Phase 5 gebaut: Friedensverträge, Rückhalt, Besatzung, Allianzen.
- **24.12.2026:** Phase 6 gebaut: Geheimdienste, Cyber, Satelliten, Eskalationsleiter, Atomwaffen. Damit sind alle geplanten Phasen gebaut.
- **24.12.2026:** Phase 7 gebaut: Schwerpunkt, Staffel, Eingreifreserve, Zange, Kessel, Aussicht vor dem Angriff.
- **24.12.2026:** Phase 8 gebaut: Fronten, die mitwandern, Angriffslinien, Stoßkeile, Rückfalllinien.
- **25.12.2026:** Phase 9 gebaut: Wenn-dann-Befehle, Verteidigungsarten, Generäle, Auswertung.
- **25.12.2026:** Phase 10 gebaut: Bergkarabach, Ausbruch mit Entsatz, Kriegsenden, Rechenzeit.
- **25.12.2026:** Phase 11 gebaut: spielbare Einführung, Vorschläge des Stabs, Lagebericht, Erklärungen.
- **26.12.2026:** Phase 14 gebaut: Verlauf je Gefecht, zusammengezogenes Feuer, Vorgaben je Armeegruppe.
- **26.12.2026:** Phase 13 gebaut: Luft, Fernschläge und Flotten in Operationen, Vorschlag des Stabs dazu.
- **26.12.2026:** Phase 12 gebaut: Operationen in Phasen, Zeitleiste, Planspiel, gemeinsame Operationen.
- **26.12.2026:** Phase 15 gebaut: Die KI zieht in der Abwehr Feuer zusammen. Deuten, Operationen in Phasen und Verlustgrenze sind fertig, aber ohne messbaren Nutzen und deshalb aus.
- **26.12.2026:** Phase 16 gebaut: Leiste der Armeen mit Befehlen und Tasten, Front mit Farbe und Richtung, Geländegewinn auf der Karte.
- **27.12.2026:** Vorteil des Spielers gegenüber Stab und Schlachtplan gemessen und mit einem Test abgesichert, Zuschlag für Flankenangriffe verworfen.
- **27.12.2026:** Der Stab schlägt schwache Stellen beim Gegner, Abbrüche und Rückgaben vor. Vorteil des Spielers damit neu gemessen.
- **27.12.2026:** Deploy vorbereitet: Speicherbedarf halbiert, sicherer Befehl zum Hochladen, Prüfung der echten Adresse, Anleitung. Auch ohne eigenen Rechner möglich, über GitHub und das Cloudflare-Dashboard.
- **27.12.2026:** Phase 17 gebaut: Angriffsweise, Kampf um Städte in Abschnitten, Erfahrung der Brigaden, Rückblick über 7 Tage.
- **27.12.2026:** Phase 18 gebaut: Liste der Gefechte, Kilometer, Rückblick zum Abspielen, Vorschau, Ziehen, Kampfgruppen, gemeinsame Angriffe.
- **27.12.2026:** Phase 19 gebaut: Angriffe auf der Karte planen, lohnende Stellen, Vorgabe je Ziel, zwei Varianten vergleichen.
- **27.12.2026:** Zwei parallele Stränge zusammengeführt: Phase 18 und 19 mit den Vorschlägen des Stabs und der Deploy-Vorbereitung. Die Simulation rechnet bitgleich zum Strang mit Phase 19. Tests: 421 für Regeln und Karte, 21 für den Server, 62 Browserschritte. Entscheidungen ab W201 stammen aus dem zweiten Strang.
- **27.12.2026:** Phase 20 gebaut: bekannte Schwächen behoben, Karte mit 315 weiteren Städten.
- **27.12.2026:** Phase 20 zusammengeführt. Die Simulation rechnet bitgleich zum anderen Strang. Eine Partie im Format von `live` (SCHEMA 20) lädt mit dem neuen Stand und läuft weiter, auch durch einen Wechsel des Servers mitten in der Partie. Wegen der neuen Städte schlägt der Stab jetzt bis zu drei Angriffe auf schwache Stellen zugleich vor statt zwei, sonst lohnte sich Eingreifen neben einem Schlachtplan kaum noch. Tests: 412 für Regeln und Karte, 23 für den Server, 62 Browserschritte.
- **30.12.2026:** Zusammenführung mit Phase 20 aus dem ersten Strang gegengeprüft und übernommen, es gibt wieder eine gemeinsame Fassung. 412 Tests für Regeln und Karte, 23 für den Server, 62 Browserschritte. Alle 22 Szenarien mit zwei Startwerten liefern dieselben Werte wie vor der Zusammenführung. Rechenzeit ohne Störungen der Maschine: 99 % der Spielstunden unter 14, 19 und 24 ms mit 5, 20 und 50 Staaten. Eine Partie im Format SCHEMA 20 läuft weiter, die Materialbilanz geht auf. Der Bau für Cloudflare läuft als Probelauf durch. Hochgeladen ist nichts.
