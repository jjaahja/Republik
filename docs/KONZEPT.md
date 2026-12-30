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
| Tempo     | 1 echte Stunde = 1 Spieltag, ein Tick (1 Spielstunde) alle 2,5 min              | 0,5 bis 4 Spielstunden pro Sekunde, Pause     |
| Dauer     | etwa 8 Wochen, rund 3,7 Spieljahre                                              | 3 bis 5 Stunden, speicher- und fortsetzbar    |
| Abwesende | Generäle führen Pläne und Dauerbefehle aus, Verbündete dürfen vertreten         | KI übernimmt oder Pause                       |
| Schutz    | Ultimatum und Mobilmachung brauchen Vorlauf, Meldung aufs Handy später          | Tempo gilt nur, wenn niemand Veto einlegt     |

Beides ist dieselbe Simulation. Nur ein Profil in `spiel.config.ts` unterscheidet Tempo, Vorlauf und Vertretung.

## B2. Karte

Drei Ebenen: Zellen (H3-Sechsecke) für Bewegung und Fronten, Regionen für Industrie und Bevölkerung, Staaten. Jede Zelle kennt Gelände, Höhe, Einwohner, Straßen, Schienen und Flüsse je Kante sowie Häfen und Flughäfen. Rechtliche Zugehörigkeit hängt an der Region, tatsächliche Kontrolle an der Zelle. Herkunft und Schwächen: `DATEN.md`.

## B3. Kriegsmechaniken (ab Phase 1)

**Nach dem Vorbild von HOI4:** Brigaden aus Bataillonen mit Vorlagen-Editor. Armeen mit Frontlinien, Angriffspfeilen, Rückfalllinien und Planungsbonus. Organisation getrennt von Stärke. Frontbreite, Reserven, Eingraben, Durchbruch, Einkesselung. Luftüberlegenheit nach Zonen, Flottenverbände mit Missionen. Rüstungsbetriebe mit Produktionslinien und Effizienzgewinn.

**Fronten und Schlachtplan:** Eine Front ist ein eigener Eintrag: Staat, Gegner, Zellen und welche Armee welche Zelle hält. Verschiebt sich die Linie, erbt jede neue Frontzelle die Armee der nächsten früheren. Zerfällt die Front, geht jedes Stück für sich weiter. Mehrere Armeen teilen sich eine Front lückenlos nach Stärke, die Grenze zwischen zweien lässt sich verschieben. Eine Angriffslinie ist eine Etappe in der Breite: Jede Armee bekommt ihren Streifen und rückt auf ganzer Breite darauf vor. Sie gilt als genommen, wenn 80 % davon in eigener Hand sind. Ein Stoßkeil ist ein gezeichneter Weg für eine Armee. Auf eine Rückfalllinie geht die Truppe auf Befehl zurück, gedeckt von einer Nachhut, oder baut sie vorher aus.

**Operationen vertiefen:** Jede Armee hat einen erfundenen General mit zwei oder drei Eigenschaften und Erfahrung aus Gefechten. Sie verteidigt nach Lage, starr, beweglich mit Gegenstoß oder hinhaltend. Bis zu vier Wenn-dann-Befehle handeln auch ohne den Spieler: Etappe genommen, andere Armee am Ziel, Einbruch, Erschöpfung oder drohender Kessel lösen Angriff, Halt, Rückzug, Reserve oder Schwerpunkt aus. Nach dem letzten Ziel hält die Armee, teilt die Front neu auf oder rückt weiter vor, solange die Aussicht reicht. Jede Operation endet mit einer Auswertung: Gelände, Verluste, Dauer, Vergleich mit der Aussicht und was in den Gefechten den Ausschlag gab.

**Große Operationen:** Mehrere Armeen und Armeegruppen kommen in bis zu vier Phasen unter einen Namen. Eine Phase beginnt mit der Operation, einige Stunden nach der vorigen, nach einem Teil ihrer Ziele oder auf Befehl. Eine Zeitleiste zeigt jede Armee mit frühestem und spätestem Ende, im Lauf Plan und Wirklichkeit übereinander. Verbündete lassen sich einladen und stellen eigene Armeen. Vor dem Start spielt das Planspiel die Operation zwölfmal über 14 Tage durch und färbt auf der Karte, wie oft jede Zelle genommen wurde.

**Truppen von Hand führen:** Brigaden lassen sich auf der Karte wählen, ziehen und als Kampfgruppe merken. Vor dem Befehl zeigt eine Vorschau Weg, Ankunft und Aussicht. Mehrere Brigaden greifen auf Wunsch gemeinsam an: Sie sammeln sich vor dem Ziel und schlagen zugleich los, sobald alle da sind oder zur festen Stunde.

**Gefechte führen:** Jedes Gefecht mit Spielerbeteiligung hat einen Verlauf: eine Kurve, wie es stand, und Wendepunkte mit dem gemessenen Grund. Er bleibt nach dem Ende mit Ergebnis und Verlusten nachlesbar. Artillerie lässt sich auf eine Stelle zusammenziehen, beim Gegner oder in ein Gefecht um eigenes Gebiet, auch als Vorbereitungsfeuer im Plan. Armeegruppen und einzelne Armeen bekommen Vorgaben: ab welcher Kampffähigkeit abgelöst wird, was ein Angriff kosten darf und wie viele Granaten für die Abwehr bleiben.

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

**See:** Schiffe fahren zwischen Seezonen und bekommen einen Auftrag: Seeherrschaft, Blockade, Geleit, U-Jagd, Landung decken. Gerechnet wird alle sechs Stunden. Wer entdeckt ist, kann beschossen werden. Raketen treffen auf eine Bordabwehr mit begrenztem Vorrat. Küstenraketen, Flugzeuge und Seedrohnen wirken vom Land aus. Eine Blockade senkt den Seehandel, und mit Verzögerung sinken Rüstung und Versorgung. Gelandete Truppen leben vom Seeweg.

**Vereinfacht auf See:** Bordabwehrraketen beschädigter Schiffe gehen verloren. U-Boote halten wenig Handel auf, solange sie Unbeteiligte verschonen. Häfen an Binnenseen sind keine Seehäfen. Minen gibt es nicht. Atom-U-Boote mit Atomwaffen stehen nur rechnerisch hinter dem Teil der Sprengköpfe, der einen Erstschlag übersteht.

**Industrie:** Jeder Staat verbraucht Öl, Stahl und Chips und braucht Strom. Was er nicht selbst herstellt, kauft er bei Staaten ein, mit denen er weder Krieg noch Handelssperre hat und zu denen ein Weg offen ist. Fehlt etwas, leert sich erst der Vorrat, dann bremst der Mangel: Öl den Nachschub und den Flugbetrieb, Stahl und Chips die Rüstung je nach Gut. Vier Stufen der Mobilmachung tauschen Rüstung gegen Wirtschaft. Forschung in sechs Feldern kostet Rüstung und wirkt nach Monaten. Beschädigtes Gerät kommt in die Werkstatt. Kraftwerke und Raffinerien sind Ziele für Fernschläge.

**Vereinfacht in der Industrie:** Eine Bezahlung gibt es nicht, nur Mengen. Was nicht gebaut werden kann, weil Rohstoff fehlt, ist verloren und wird nicht umgeplant. Die Standorte der Raffinerien sind Spielgrößen in großen Städten, keine echten Anlagen. Kriegsschiffe fahren auch ohne Treibstoff. Die KI verschickt keine Waffen.

**Gefecht:** Eine Armee greift auf eine von vier Arten an. *Breite Front* ist der Maßstab. *Stoßtrupps* sind stark gegen Stellungen, in Städten und im Gebirge, verlieren weniger Leute und kommen langsamer voran. Die *Feuerwalze* bricht dicht besetzte Stellungen, frisst Granaten, kündigt sich an und verpufft gegen einen Gegner, der ausweicht. Der *Panzerkeil* gewinnt in offenem Gelände gegen dünne Linien und stößt schneller nach, leidet aber unter Frontdrohnen. Ohne Vorgabe wählt der General vor jedem Gefecht selbst, nach Gelände, eigener Truppe und Zahl der Gegner. Stellungen, Drohnen und Taktik des Gegners schätzt er nur, mit guter Aufklärung weiß es der Spieler besser. Ist `angriffsweise.general.waehlt` aus, greifen alle auf breiter Front an, in Großstädten mit Stoßtrupps (W206).

**Großstädte** fallen in zwei bis acht Abschnitten, je nach Einwohnern. Statt zu weichen, sammelt sich der Verteidiger im nächsten Abschnitt, solange er Vorrat hat. Einschließen verkürzt den Kampf. Ohne Kampf kommt alle drei Tage ein Abschnitt zurück.

**Erfahrung:** Brigaden lernen im Gefecht und kämpfen damit bis zu 12 % besser. Neulinge kämpfen bis zu 12 % schlechter, und Ersatz verdünnt das Gelernte.

**Politik:** Jede Zelle hat einen Besitzer und einen rechtmäßigen Staat. Eroberung ändert nur den Besitz, erst ein Vertrag ändert das Recht. Bis dahin nutzt besetztes Land nur zum Teil, und Widerstand kostet Truppen und Nachschub. Ein Krieg endet durch Kapitulation, Waffenruhe oder Friedensvertrag. Der Rückhalt im Land sinkt mit Dauer, Verlusten, Mangel und verlorenem Gebiet und bremst Rekruten, Rüstung und Kampfkraft. Allianzen verpflichten alle Mitglieder zum Beistand, über neue Mitglieder wird abgestimmt.

**Vereinfacht in der Politik:** Der Rückhalt erzwingt nie einen Vertrag. Regierungswechsel, Wahlen, Bürgerkriege und Flucht gibt es nicht. Im Vertrag verhandeln nur die beiden Hauptgegner, ihre Verbündeten sind mitgebunden.

**Dienste:** Jeder Staat hat ein bis sechs Gruppen, je nach Wirtschaftskraft. Eine Gruppe baut ein Netz in einem fremden Staat auf oder sucht im eigenen Land nach fremden Netzen. Ein Netz wächst über Monate und meldet je nach Stärke Truppen, Rüstung und Rückhalt, zuletzt auch Angriffspläne. Ab Stärke 60 kann es für ein bis sieben Tage Strom, Aufklärung oder Handel stören und riskiert dabei seine Entdeckung.

**Satelliten:** Sie zeigen Truppen von Kriegsgegnern weit hinter der Front, grob und nur mit einer Wahrscheinlichkeit je Lagebild. Man kann sie für drei Tage stören. Abschießen können vier Staaten. Das schadet durch Trümmer allen, und viele Staaten verkaufen dem Schützen danach keine Technik mehr.

**Abschreckung:** Die Leiter hat fünf öffentliche Stufen: Normal, Warnung, Bereitschaft, letzte Warnung, Einsatz. Jede Stufe nennt Adressat und Forderung, braucht Zeit und lässt sich zurücknehmen. Ein Schlag verwüstet eine Stadt. Danach brechen alle Staaten der KI den Handel mit dem Angreifer ab, seine Bündnisse zerfallen, sein Rückhalt bricht ein. Das Opfer und seine Verbündeten mit Atomwaffen dürfen antworten. Der Gegenschlag beendet die Partie für alle ohne Sieger. Beim Anlegen der Partie lassen sich Atomwaffen abschalten.

**Vereinfacht in der Eskalation:** Sprengköpfe sind alle gleich, ihre Träger werden nicht simuliert und nicht abgefangen. Strahlung und Folgen für das Klima fehlen. Bestände wachsen nicht. Spionage im eigenen Bündnis und Doppelagenten gibt es nicht. Cyberangriffe sind Aufträge ohne technische Einzelheiten.

**Streitkräfte:** eigene Schätzungen aus frei zugänglichen Angaben, je Wert mit Quelle und Unsicherheit.

## B4. Technik

- **Ein Durable Object je Partie.** Zusätzlich ein Objekt „Verzeichnis“ für Konten, Sitzungen und Partienliste.
- **Zwei Taktgeber, eine Simulation:** Dauerwelt per Wecker mit Ruhezustand, Spielabend per `setTimeout`-Kette, solange jemand verbunden ist.
- **Journal nach Spielstunde.** Jede Aktion wird mit der Spielstunde gespeichert, zu der sie galt. Nach einem Neustart spielt der Server das Journal nach und erreicht exakt denselben Zustand, auch wenn das Tempo gewechselt hat.
- **Karte als statische Datei.** Im Spielstand steht nur, was sich ändert.
- **Apps:** Capacitor (Android, iOS) und Tauri (Windows, macOS, Linux) zeigen dieselbe Oberfläche. Bauen: `APPS.md`.
- **Globus:** Der Schattierer berechnet für jeden Bildpunkt Länge und Breite auf der Kugel und liest dort Relief und Zelle. Grenzen und Wege sind Linien mit fester Bildschirmbreite. Gezeichnet wird nur, wenn sich etwas ändert.

# Teil C: Entscheidungen

| Nr. | Entscheidung | Grund |
| --- | --- | --- |
| W1 | H3-Auflösung 4 mit 78.172 Landzellen | Fein genug für Fronten. Die Rechenzeit pro Tick bleibt bis etwa 20 Staaten im Krieg unter 25 ms |
| W2 | Staat wählen schon in Phase 0, sonst erst Phase 1 | Ohne diese Aktion ließe sich der übernommene Mehrspielerteil nicht prüfen |
| W3 | 1.695 statt rund 1.000 Regionen | Folgt echten Verwaltungsgrenzen. Kleine Regionen werden zusammengelegt |
| W4 | Seezonen erst mit Phase 3 (erledigt) | Vorher hätten sie keine Funktion |
| W5 | Zwergstaaten beim Nachbarn, abhängige Gebiete beim Mutterland | Sie sind kleiner als eine Zelle oder führen keine eigene Außenpolitik |
| W6 | Ein Objekt „Verzeichnis“ für Konten, Sitzungen und Partienliste, ein Objekt je Partie | Seit Phase 1. Bis dahin gab es nur eine einzige Partie |
| W7 | Krim und besetzte Gebiete: rechtlich Ukraine, Kontrolle Russland, schraffiert | Anspruch und Kontrolle sind getrennte Größen |
| W8 | Rechenkern in TypeScript, kein WebAssembly | Einfacher zu prüfen. Reicht auch mit Luftkrieg bis etwa 20 Staaten im Krieg. Darüber liegen die langsamsten Ticks über 25 ms |
| W9 | Sobald man einen Staat führt, zeigen Farben die Seiten: eigene blau, Verbündete türkis, Feinde rot | Löst die Regel aus Phase 0 ab, nach der Farben keine Bündnisse zeigten |
| W10 | Regionswirtschaft nach Einwohneranteil | Einfach und offen als Schätzung gekennzeichnet, Rohstoffe gelten je Staat |
| W11 | Eigener Staat blau, alle anderen in gedeckten Erdtönen. Dunkles Bedienfeld über heller Karte, „Menschen“ und „Verkehr“ als Nachtansicht | Blau steht auf Lagekarten für eigene Kräfte und fällt so sofort auf |
| W12 | Schattierung und Meeresboden aus Höhendaten selbst gerechnet statt fertigem Rasterbild | Schärfer, kleiner, Farben frei wählbar |
| W13 | Ländernamen laufen gebogen durch ihr Land | Lesbar in jeder Größe ohne Kästen über der Karte |
| W14 | Phasen werden ohne Zwischenfreigabe nacheinander gebaut (Wunsch vom 23.12.2026) | Nach jeder Phase: testen, sichern, zeigen, weiterbauen. Deployment braucht weiter Zustimmung |
| W15 | Kampfzeichen, Verbände und Pfeile auf einer 2D-Ebene über dem Globus | Schrift bleibt scharf und Zeichen lassen sich nach Bedarf zusammenfassen |
| W16 | Fünfte Ebene „Nachschub“ | Versorgung entscheidet Feldzüge, darum muss man sie sehen |
| W17 | Stellungen werden je Zelle ausgebaut und bleiben, wenn die Truppe wechselt | Erklärt den Stellungskrieg besser als Eingraben je Brigade |
| W18 | Verbündete teilen ihre Aufklärung | Üblich, und es macht Bündnisse sofort nützlich |
| W19 | Am Spielabend gilt das langsamste gewünschte Tempo | Niemand wird überfahren |
| W20 | Spielabend sichert den ganzen Stand alle 20 Sekunden | Spart Schreibzeilen. Seit W167 kostet ein Absturz trotzdem nur rund 2 Sekunden |
| W21 | Brigaden lassen sich einzeln führen, der General übernimmt den Rest | Feinsteuerung ist möglich, aber nicht nötig: zehnfache Klicks bringen das 1,2-Fache an Gelände. Gezieltes Eingreifen bringt mehr, siehe W201 |
| W22 | Angriffsplan mit bis zu sechs Etappen, Startbedingungen und Bezug auf andere Armeen | Mehrstufige Operationen lassen sich vorbereiten und gemeinsam auslösen |
| W23 | Eine Feindbrigade neben einer Lücke bremst den Vorstoß, wer selbst angegriffen wird, nur zu einem Viertel (`gebunden`) | Fesselnde Angriffe öffnen so Lücken, ohne den Stellungskrieg zu kippen |
| W24 | Selbst gezogene Abschnitte werden über zwei Frontzellen beschrieben | Zieht die Front weiter, rücken die Enden auf die nächste Frontzelle. Mehrere Armeen teilen sich die Linie nach Stärke |
| W25 | 742 Luftzonen von rund 600 km, benannt nach ihrer größten Stadt | Groß genug für den Überblick, klein genug, um Schwerpunkte zu bilden |
| W26 | Neue Güter liegen in einem eigenen Bestand je Staat, Brigaden kennen weiter nur fünf | Brigaden und alte Vorlagen bleiben gültig, die Bilanz bleibt exakt |
| W27 | Der Stab führt Geschwader, Luftabwehr und Fernschläge, bis man selbst befiehlt. Danach gehört das Geschwader dem Spieler, bis er es zurückgibt | Wie bei den Brigaden: Feinsteuerung möglich, nicht nötig |
| W28 | Fremde Luftwaffe sieht man nur, wo aufgeklärt ist, Flugzeuge auf 5 gerundet und mit Fehler. Anfliegende Waffen meldet das Spiel erst beim Einschlag | Der Server verschickt nichts, was ein Spieler nicht wissen kann |
| W29 | Vor einem Fernschlag steht nur, was er ohne Abwehr anrichten würde, dazu die bisherige Quote | Die Stärke der fremden Abwehr ist geheim |
| W30 | Beim Antippen zählt der nächste passende Ort im Umkreis | Eine Zelle ist am Handy nur wenige Punkte groß |
| W31 | Apps sind Hüllen um dieselbe Oberfläche: Capacitor am Handy, Tauri am PC. Ohne Server gegen die KI, für Mehrspieler öffnet das Fenster den Server | Ein Code für alles. Cookie und Herkunftsprüfung gelten unverändert |
| W32 | Am Handy darf das App-Fenster nur den eigenen Server öffnen (`capacitor.config.ts`) | Seiten im App-Fenster erreichen die Brücke zum Gerät |
| W33 | 169 Seezonen auf demselben Sechseckraster, 14 Engstellen von Hand | Enge Meere haben kleinere Zonen, weil dort um jede Küste gekämpft wird |
| W34 | Fünf Schiffsklassen, eine Flotte führt alle gemeinsam. U-Boote bilden eigene Flotten | Überschaubar, und U-Boote brauchen eigene Regeln beim Entdecken |
| W35 | Im Krieg sperrt ein Anrainer seine Engstelle für Gegner, abschaltbar. Am Bosporus bleiben Kriegsschiffe draußen, solange die Türkei unbeteiligt ist | Entspricht dem Vertrag von Montreux in einfacher Form |
| W36 | Unbeteiligte Handelsschiffe werden nur auf ausdrücklichen Befehl beschossen | Das trifft alle, die dort fahren, und soll eine bewusste Entscheidung sein |
| W37 | Seehandel ist ein Anteil in Prozent, keine Handelsflotte mit einzelnen Schiffen | Reicht, damit Blockaden Rüstung und Rohstoffe treffen |
| W38 | Eine Landung ist eine Angriffsart im selben Plan wie an Land | Armeegruppen, Zeitplan und Luftunterstützung gelten ohne neue Bedienung. Nach dem Strand geht es an Land weiter |
| W39 | Landungsschiffe zählen für den ganzen Staat, nicht je Flotte. Truppentransport zwischen eigenen Häfen braucht keine | Weniger Verwaltung. Die Reederei stellt gewöhnliche Schiffe |
| W40 | Abgeriegelte Inseln bekommen höchstens so viel, wie durchkommt, mal `mehrFracht` | Vorher ernährte ein großer Hafen eine kleine Besatzung auch bei 94 % Verlust |
| W41 | Am Handy teilen sich Luft und See einen Eintrag in der Leiste, umgeschaltet wird in der Tafel | Sieben Einträge passen bei 360 px nicht |
| W42 | Häfen heißen nach der größten Stadt in der Nähe, sonst nach dem Hafen aus Natural Earth | Der Name der Region führte in die Irre |
| W43 | Drei Rohstoffe (Öl, Stahl, Chips) und Strom, keine lange Liste | Diese vier entscheiden über Rüstung und Bewegung und bleiben überschaubar |
| W44 | Einkauf ohne Geld: Es zählt, wer verkauft, wer sperrt und ob der Weg offen ist | Sanktionen und Blockaden wirken dadurch direkt und nachvollziehbar |
| W45 | Ein Teil des Fehlenden kommt immer über Dritte ins Land (`schleichhandel`) | Sanktionen bremsen, sie schneiden nicht ab. So war es auch bei Russland ab 2022 |
| W46 | Sanktionen in zwei Stufen: nur Technik oder ganzer Handel. Sie gelten in beide Richtungen und sind öffentlich | Mehr Stufen brächten nur Verwaltung |
| W47 | Nur neue Sanktionen kosten Wirtschaftsleistung, die vom Spielbeginn nicht | Ihre Folgen stecken schon in den Ausgangszahlen |
| W48 | Die Bevölkerung verzichtet zuerst, je nach Mobilmachung auf bis zu 40 % der Rohstoffe | Das Heer spürt Mangel erst danach. Höhere Stufen haben so einen zweiten Nutzen |
| W49 | Treibstoff wird überwiegend fertig eingeführt (`kraftstoffEinfuhr`). Eigene Raffinerien zählen vor allem bei eigener Förderung | Sonst brach die ukrainische Front nach vier Monaten zusammen, weil ihre Raffinerien ausfielen |
| W50 | Raffinerien haben eigene Trefferwirkung | Sie fallen schon nach wenigen Treffern aus, anders als Depots |
| W51 | Waffenlieferungen gehen aus dem Lager, brauchen eine Woche und einen offenen Weg. Schiffe lassen sich nicht liefern | Die Bilanz beider Staaten bleibt exakt |
| W52 | Rüstung, Wirtschaft und Forschung teilen sich eine Tafel | Die Leiste am Handy ist voll |
| W53 | Niedriger Rückhalt erzwingt keinen Frieden, er macht den Krieg nur teurer. Die KI sucht dann selbst Verträge | Niemand soll seine Partie durch einen Schwellenwert verlieren |
| W54 | Reparationen und Neutralität gesteht nur zu, wer den Frieden nötiger hat. Maßstab ist die Wirtschaft des kleineren Staats | Sonst zahlte der Sieger, und große Staaten gaben Eroberungen für nichts zurück |
| W55 | Besetztes Land bleibt besetzt, bis ein Vertrag es überträgt. Auch eine Waffenruhe ändert das Recht nicht | So lohnt sich der Friedensschluss nach dem Ende der Kämpfe |
| W56 | Allianzen entscheiden mit Mehrheit über neue Mitglieder. Wer austritt, bleibt bis zum Ende der Frist gebunden | Kein Austritt in dem Moment, in dem der Beistand fällig wird |
| W57 | Weit überlegene Angreifer rücken auch mit knappem Nachschub vor | Sonst blieben Siege gegen kleine Staaten aus |
| W58 | Die Tagesarbeit der Staaten verteilt sich über 24 Stunden | Keine Spielstunde wird viel teurer als die anderen |
| W59 | Der Vertragsentwurf zeigt die neuen Grenzen sofort auf der Karte | Regionsnamen allein sagen wenig |
| W60 | Ein einzelner Atomschlag beendet die Partie nicht, erst der Gegenschlag | Eine Person allein kann den anderen das Spiel nicht nehmen (freigegeben mit dem Plan für Phase 6) |
| W61 | Atomwaffen sind beim Anlegen einer Partie wählbar, Standard ist an. Partien von vor Phase 6 laufen ohne weiter | Wer schon spielt, hat dem nicht zugestimmt |
| W62 | Die KI entscheidet über Atomwaffen ohne Zufallszahl und schlägt nur zuerst zu, wenn Hauptstadt und fast die Hälfte der Einwohner verloren sind | Zufälliger Atomkrieg soll ausgeschlossen sein, nicht nur selten |
| W63 | Stab und Vertretung schlagen für einen Menschen nie zu. Ohne Antwort in 48 Spielstunden gilt der Gegenschlag als Verzicht | Diese Entscheidung nimmt niemand einem Menschen ab |
| W64 | Die KI glaubt einer letzten Warnung nur, wenn der Drohende Land oder Hauptstadt verloren oder schon einmal zugeschlagen hat | Sonst gewinnt jede Atommacht jeden Krieg mit einer leeren Drohung |
| W65 | Die KI greift Atommächte nicht von sich aus an | Abschreckung wirkt schon vor der ersten Drohung |
| W66 | Netze gehören nur ihrem Besitzer. Das Ziel erfährt erst davon, wenn es sie aufdeckt | Verdecktes bleibt verdeckt, auch in den Nachrichten des Servers |
| W67 | Ein Schwerpunkt verschiebt Brigaden schrittweise und nie unter die Stärke, die dem gesichteten Gegner entspricht (`mindestGegen` 1) | Mit weniger brach die russische Front in den Messungen zusammen |
| W68 | Zweite Staffel und Eingreifreserve sind Aufträge wie „Front“ und „Reserve“, keine eigene Truppenart | Keine neue Bedienung, jede Armee kann alles |
| W69 | Eine Zange sind zwei gewöhnliche Angriffspläne mit gemeinsamem Treffpunkt und Beginn | Alles daran lässt sich ändern wie bei jedem Plan |
| W70 | Gefangene kehren nicht zurück, ihr Gerät gilt als verloren | Mit dem Plan für Phase 7 freigegeben. Ein Austausch wäre ein eigenes System |
| W71 | Beim Ausbruch bleibt die Hälfte des schweren Geräts sofort stehen. Wer scheitert, schlägt sich nahe der eigenen Linie zu 60 % ohne Gerät durch | Nach den Kesseln von Tscherkassy und Ilowajsk |
| W72 | Fremde Kessel erscheinen nur, soweit dort Truppen gesichtet sind. Vorrat und Ausbruchsbefehl sieht nur der Eingeschlossene | Sonst verriete die Karte, was die Aufklärung nicht weiß |
| W73 | Die Aussicht ist eine Spanne und gilt für 30 Tage. Dauer und Verluste nennen den Bereich, in dem die Hälfte der gemessenen Fälle liegt | Eine einzelne Zahl täuscht Sicherheit vor |
| W74 | Für Fesseln und Landungen gibt es keine Aussicht | Dafür ist die Rechnung nicht geeicht, und Fesseln hat kein Ziel, das fallen soll |
| W75 | Oberfläche und KI rechnen mit derselben Aussicht, jede mit dem Wissen ihrer eigenen Aufklärung | Die KI weiß nicht mehr als ein Mensch an ihrer Stelle |
| W76 | Die KI plant Zangen nur mit klarer Übermacht (`zangeAb` 1,4) und bricht nur nahe der eigenen Front aus | Mit niedrigerer Schwelle verlor sie ganze Fronten |
| W77 | Neue Brigaden gehen in der Aufstellung von selbst zum Schwerpunkt, wenn es einen gibt | Ein Handgriff weniger, änderbar |
| W78 | Die KI verhandelt schon nach 30 statt 60 Kriegstagen | Seit sie besser angreift, endeten sonst zu viele Kriege durch Kapitulation |
| W79 | Eine Front ist ein eigener Eintrag und wandert Zelle für Zelle mit. Die KI führt weiter über Ankerpunkte | Vorher rechnete jede Armee für sich, dabei entstanden Lücken. Die geeichte KI bleibt so unberührt |
| W80 | Werden die Teile einer Front sehr ungleich (Faktor 2,5), teilt das Spiel sie neu auf, aber nicht, wenn jemand die Grenze selbst gezogen hat | Die Handarbeit des Spielers geht vor |
| W81 | Eine Angriffslinie gilt ab 80 % als genommen | Sonst hängt der ganze Plan an einer einzelnen befestigten Stadt |
| W82 | Der Stoßkeil ist ein gewöhnlicher Plan mit mehreren Etappen, die aus dem gezeichneten Weg entstehen | Keine zweite Art von Plan, alles bleibt einzeln änderbar |
| W83 | Verbündete halten ihre Front selbst, außer man zeigt ausdrücklich in ihr Land. Grenzen von Verbündeten, die nicht mitkämpfen, zählen nicht | Ein Tipp auf Kiew soll nicht die Grenze von Belarus mitnehmen |
| W84 | Ein Tipp wählt die Front zu einem Gegner. „Gegen alle Feinde zugleich“ ist ein Schalter und erscheint nur bei mehreren Feinden | Der häufige Fall braucht einen Tipp |
| W85 | Beim Zeichnen bewegen zwei Finger oder die rechte Maustaste die Karte. Statt zu zeichnen, kann man Stützpunkte antippen | Zeichnen am Handy ist fummelig |
| W86 | Generäle sind erfunden und wirken klein (6 bis 8 % im Gefecht), abschaltbar mit `generaele.wirken` | Keine echten Personen. Ein guter General hilft, ersetzt aber keine Truppe |
| W87 | Wer Generäle tauscht, verliert fünf Tage lang die Wirkung beider | Sonst lohnte es sich, vor jedem Angriff zu tauschen |
| W88 | Nach dem letzten Ziel hält die Armee von sich aus. „Weiter vorrücken“ muss man wählen | Mit dem Plan freigegeben. Niemand soll überrascht werden, dass seine Armee weit im Feindesland steht |
| W89 | Starr hält zäher und kostet mehr Leute, beweglich braucht eine zweite Stellung, hinhaltend rettet Gerät und gibt Land auf | Jede Art hat im Vergleich einen eigenen Vor- und Nachteil, siehe `REALISMUS.md` |
| W90 | Ein ausgelöster Wenn-dann-Befehl gilt erst wieder, wenn man ihn neu scharf stellt. Ist die Folge gerade nicht möglich, wartet er | Kein Hin und Her ohne Zutun, und kein Befehl verpufft unbemerkt |
| W91 | Auswertungen gibt es nur für Staaten, die ein Mensch führt, höchstens zwölf je Staat | Spart Speicher und Rechenzeit |
| W92 | Die Auswertung zeigt die gemessenen Faktoren der Gefechte, auch solche, die vorher niemand kannte, aber nur für die eigene Operation | Danach weiß die Truppe, woran es lag |
| W93 | Beim Ausbruch reißt nach und nach eine Lücke auf, durch die ganze Brigaden entkommen, mit Verlusten an Leuten und Gerät. Wer nicht durchkommt, schlägt sich im Umkreis von 150 km zu 75 % ohne Gerät durch (ändert W71) | Eine Brigade kann keine 45 km breite Zelle gegen einen ganzen Kessel sperren |
| W94 | Ein Entsatzangriff ist ein eigener Befehl an Armeen außerhalb. Er greift dieselbe Stelle an wie der Ausbruch, beide beginnen gemeinsam. Auch Verbündete können helfen | Tscherkassy 1944: Nur mit Hilfe von außen kam ein Verband durch |
| W95 | Eine KI, die der Kapitulation entgegengeht und unterlegen ist, verhandelt schon ab Tag 4 und gesteht mehr zu. Sie rechnet dafür ihre Verluste an Land 20 Tage voraus | Vorher brachen viele Staaten zusammen, bevor sie überhaupt verhandelten |
| W96 | Das Szenario Bergkarabach stellt die Linie von 1994 nach. Karte und Startlage des Spiels bleiben beim heutigen Stand | Das Spiel beginnt 2026, der Vergleichsfall liegt davor |
| W97 | Die Gewichte der Aussicht bleiben, wie sie sind, obwohl sie auf altem Stand geeicht wurden | An 6.070 neuen Angriffen stimmten sie noch. Neue Gewichte halfen nicht messbar und hätten die KI verändert |
| W98 | Der Stab rechnet im Browser und nur aus dem, was der Spieler ohnehin sieht. Er schlägt vor, führt aber nie selbst aus | Verrät nichts, belastet den Server nicht, und die Entscheidung bleibt beim Spieler |
| W99 | Höchstens fünf Vorschläge, höchstens zwei aus demselben Anlass. Ausgeblendetes bleibt fünf Spieltage weg, bis man das Spiel neu öffnet | Eine kurze Liste hilft, eine lange ist Arbeit |
| W100 | Eine Front gilt als besetzt, sobald die zugewiesene Armee genug Brigaden dafür hat, auch wenn sie noch marschiert | Sonst käme derselbe Vorschlag gleich nach dem Annehmen wieder |
| W101 | Der Lagebericht erscheint nach 72 Spielstunden Abwesenheit in der Dauerwelt und 240 im Spielabend. Der Stand des letzten Besuchs liegt nur auf dem Gerät | Keine Belohnung für tägliches Einloggen, kein Eintrag auf dem Server |
| W102 | Die Einführung ist eine echte Partie Spanien gegen Portugal mit kleineren Heeren als in den Daten. Portugal redet schon nach einem Tag über Frieden | In zehn Minuten soll jeder Schritt einmal vorkommen. Für das Spiel selbst gelten diese Zahlen nicht |
| W103 | Ein Schritt der Einführung gilt nur, wenn er im Spiel geschehen ist. Ein „Weiter“ gibt es nicht, beenden geht immer | Wer nur weiterklickt, lernt nichts |
| W104 | Die Einführung läuft auch bei Partien mit Server ganz im Browser und wird nie gespeichert. Die Simulation lädt erst beim Start | Kostet auf Cloudflare nichts, und der erste Aufruf bleibt klein |
| W105 | Eine Operation hat höchstens vier Phasen, jede Armee gehört zu höchstens einer. Einzelne Pläne ohne Operation bleiben der einfache Weg | Vier Phasen passen auf einen Blick, und niemand muss Operationen benutzen |
| W106 | Bleibt eine Phase stecken, entscheidet der Spieler schon beim Planen: spätere Phasen warten, beginnen trotzdem oder alles hält an | Dann läuft die Operation auch weiter, wenn niemand zusieht |
| W107 | Wer eine gemeinsame Operation anlegt, gibt Start, Halt und Abbruch für alle Phasen. Ziele und Pläne einer Armee ändert nur ihr eigener Staat | Einer führt, aber niemand befehligt fremde Truppen |
| W108 | Eingeladene sehen nur diese Operation und die Armeen darin. Mit Absage, Ausladung oder Ende des Bündnisses endet der Einblick im selben Moment | Der Server verschickt nichts, was ein Spieler nicht wissen darf |
| W109 | Staaten der KI machen mit, wenn sie gegen denselben Gegner an der Front stehen und ihre eigene Aussicht reicht. Sonst sagen sie mit Grund ab | Ein Verbündeter ist kein Werkzeug |
| W110 | Das Planspiel baut die Lage allein aus der Ansicht des Spielers nach und rechnet im Browser. Was die Aufklärung nicht kennt, nimmt jeder Durchlauf anders an | Verrät nichts und kostet auf Cloudflare nichts |
| W111 | Im Planspiel beginnt eine Phase, die auf Befehl wartet, einen Tag nach der vorigen | Ein Durchlauf kann nicht nachfragen |
| W112 | Die Spanne der Verluste im Planspiel ist um den Faktor 2 weiter als die der Durchläufe | Ohne ihn lag der wahre Wert nur in 35 % der Fälle darin, mit ihm in 80 % (gemessen an Startwerten, die beim Einstellen nicht dabei waren) |
| W113 | Der Stab fasst einzelne Pläne gegen denselben Gegner zu einer Operation zusammen. Wer nur fesselt, kommt in Phase 1 | Der Gegner soll gebunden sein, wenn der Durchbruch beginnt |
| W114 | Einsätze von Luftwaffe, Fernwaffen und Flotte gehören zu einer Phase und sind freiwillig. Höchstens acht je Phase | Wer nur das Heer führen will, sieht davon nichts |
| W115 | Beim Fernschlag plant man die Stunde des Einschlags, den Start rechnet das Spiel zurück. Reicht die Zeit nicht, schlägt es später ein, und die Zeitleiste zeigt das vorher | Es zählt, wann es trifft, nicht wann es startet |
| W116 | Was eingeplant ist, verschießt der Stab nicht. Fehlt am Ende etwas, fliegt der Rest, und eine Meldung nennt die Lücke | Ein Plan soll nicht am eigenen Stab scheitern |
| W117 | Hand vor Operation vor Stab: Ein Befehl von Hand nimmt Geschwader und Flotten aus der Operation. Nach der Phase gehen sie an den zurück, der sie vorher führte | Es muss immer klar sein, wer führt |
| W118 | Eingeplant werden darf auch gegen Staaten, mit denen noch kein Krieg herrscht. Geschossen wird erst im Krieg, sonst fällt der Einsatz aus | Wer einen Angriff vorbereitet, plant vorher |
| W119 | Atomwaffen lassen sich nicht einplanen | Dafür bleibt die Eskalationsleiter |
| W120 | „Erst einschiffen, wenn wir die See beherrschen“ ist ein Schalter an der Landung und steht zuerst auf Aus | Sonst wartet eine Landung, ohne dass jemand weiß, warum |
| W121 | Warnungen halten niemanden auf. Sie stehen oben in der Operation und bei der Phase, jede mit Grund | Die Entscheidung bleibt beim Spieler |
| W122 | Der Stab schlägt für eine Operation ohne Luftunterstützung zwei freie Geschwader vor. Selbst geführte rührt er nicht an | Die häufigste Lücke in einem Plan, mit einem Tipp geschlossen |
| W123 | Den Verlauf eines Gefechts zeichnet der Server nur auf, wenn ein Mensch beteiligt ist, mit fester Obergrenze für Punkte, Wendepunkte und aufgehobene Gefechte | Kriege der KI liest niemand nach, und der Spielstand bleibt klein |
| W124 | Ein Wendepunkt nennt nur einen gemessenen Grund. Was der Gegner tut, steht dort gerundet oder ohne Zahl, sein Vorrat, seine Granaten und seine Vorbereitung gar nicht | Sonst verriete die Kurve, was die Aufklärung nicht weiß |
| W125 | Zusammengezogenes Feuer bindet die Artillerie der ganzen Armee, warnt den Gegner und zieht Gegenfeuer an. Die Wirkung flacht ab, Feuer allein nimmt kein Gelände | Ein Befehl mit Preis, kein Knopf, den man immer drückt |
| W126 | Auf eigenes Gebiet geht Feuer nur in ein laufendes Gefecht und trifft dort nur die Angreifer | Eigene Truppen zu treffen wäre für den Spieler nicht vorhersehbar |
| W127 | Ohne Vorgabe gilt alles wie bisher. Eine Vorgabe der Armee geht vor, sonst gilt die der Gruppe, sonst die übliche | Die neuen Felder sind freiwillig, wer sie nicht kennt, verliert nichts |
| W128 | Ist die Verlustgrenze erreicht, macht die Armee eine Pause oder beendet den Angriff, je nach Wahl. Üblich ist die Pause | Ein Angriff soll nicht still verschwinden |
| W129 | Der Stab schlägt Feuer nur vor, wenn ein eigenes Gefecht zwischen 35 und 60 % steht und eine Armee genug freie Rohre und Granaten in Reichweite hat | Bei klaren Gefechten ändert Feuer wenig |
| W130 | Die KI zieht Feuer zusammen, aber nur in der Abwehr, auf Gefechte zwischen 35 und 60 % ihrer eigenen Schätzung | Angriffsfeuer trieb die Verluste im Stellungskrieg in vier von zwölf Läufen über das Band, ohne ihr Gelände zu bringen |
| W131 | Vorbereitungen deuten, Operationen in Phasen und Verlustgrenze kann die KI, sie sind aber ab Werk aus (`ki.deutet`, `ki.plantOperationen`, `ki.verlustgrenze`) | Vorher festgelegte Regel: Was messbar nichts bringt, bleibt aus. Keines der drei half ihr auf unbenutzten Startwerten. Seit W175 entfernt |
| W132 | Die KI deutet nur, was ein Mensch auch sähe: gemeldete Truppen, Artilleriefeuer mit Warnung und Pläne, die ein eigenes Netz verrät. Wächst der Gegner überall gleich, zählt das nicht | Sonst gäbe es zu Kriegsbeginn überall Alarm |
| W133 | Übernimmt ein Mensch einen Staat der KI, fallen deren Vorgaben für seine Armeen weg | Niemand soll Grenzen erben, die er nicht gesetzt hat |
| W134 | Armeen und Armeegruppen stehen immer in einer Leiste am unteren Rand. Ein Klick wählt, die Befehle stehen direkt daneben, eine Tafel öffnet sich nur auf Wunsch | Vorher lagen Armeegruppen zwei bis drei Ebenen tief in der Tafel „Heer“ |
| W135 | Ein Befehl, der gerade nicht geht, bleibt sichtbar und nennt seinen Grund | Verschwindende Knöpfe machen ratlos |
| W136 | Kartenebenen und Legende liegen auch am PC hinter dem Knopf „Karte“ | Der Platz unten gehört den Armeen |
| W137 | Die Front ist grün, wo wir in der gewählten Zeit Gelände gewonnen haben, rot, wo wir es verloren haben, sonst hell. Ohne Wechsel zählt nur ein klar laufendes Gefecht. Winkel an der Linie zeigen die Richtung | Farbe allein reicht bei Farbenblindheit nicht |
| W138 | Der Rückblick reicht 24 Stunden oder 3 Tage. 7 Tage kommen erst mit Phase 17 | Der Spielstand hebt Wechsel nur 3 Tage auf, und dieselbe Frist steuert die Friedensbereitschaft der KI. Eine längere Frist braucht ein neues `SCHEMA` |
| W139 | Gefechtspunkte liegen auf der Front, Truppenzeichen weichen ihnen aus. Pfeile mit demselben Ziel verschmelzen, bis man heranzoomt oder die Armee auswählt | Vorher verdeckten sich Punkte, Zeichen und Pfeile gegenseitig |
| W140 | Vier Angriffsweisen: breite Front, Stoßtrupps, Feuerwalze, Panzerkeil. Wählbar je Gruppe, Armee oder nur für ein Gefecht. Ohne Wahl entscheidet der General | Jede gewinnt eine Lage und verliert eine andere (Regeltest). Niemand muss etwas einstellen |
| W141 | Die Wirkung hängt nur von Wahl, Truppe, Gelände und Gegner ab, nie vom Zufall. Das Gefechtsfenster zeigt sie vorher für alle vier und nennt, was unbekannt ist | Eine Entscheidung soll nachvollziehbar sein |
| W142 | Der General kennt Gelände, eigene Truppe und Zahl der Gegner. Stellungen schätzt er pauschal, Frontdrohnen und ausweichende Verteidiger berücksichtigt er nicht. Für die KI gilt dasselbe | So lohnt es sich, die Aufklärung zu lesen |
| W143 | Der General weicht erst von der breiten Front ab, wenn er 10 % mehr Kampfkraft erwartet (`general.mehrAls`) | Mit 5 % wählte er im Falkland-Szenario zu oft die Feuerwalze, zwei von fünf Landungen blieben stecken |
| W144 | Großstädte fallen in 2 bis 8 Abschnitten, je nach Einwohnern. Räumt der Verteidiger einen, sammelt er sich im nächsten, so gut es sein Vorrat erlaubt | Einschließen verkürzt den Kampf und wird zur echten Wahl. Um wie viel, ist eine Annahme, siehe `REALISMUS.md` |
| W145 | Abgeschnitten reicht der Vorrat in einer Großstadt zehnmal so lange wie im Feld | Sonst fiel jede eingeschlossene Stadt in gut fünf Tagen |
| W146 | Brigaden haben Erfahrung in vier Stufen. Mittlere wirkt neutral, das Schild zeigt nur Erfahrene und Veteranen mit Winkeln. Ersatz verdünnt sie | Schonen lohnt sich, ohne dass jedes Schild ein weiteres Zeichen trägt |
| W147 | Aussicht rechnet die Angriffsweise nicht ein | An 2.358 Angriffen mit zufälliger Angriffsweise lag jede Abweichung im Messfehler |
| W148 | Der Rückblick auf der Karte reicht 1, 3 oder 7 Tage. Für Entscheidungen der KI zählen weiter 3 Tage | Löst W138 ab |
| W149 | Je dünner die Linie, desto mehr zählt für den General auch der Vormarsch (`general.tempo`) | Vorher wählte er im Wald Stoßtrupps, wo kaum jemand stand, und kam langsamer voran als auf breiter Front (gemessen, siehe `REALISMUS.md`) |
| W150 | Die Vorschau eines Befehls nennt bei Feinden die Aussicht, nie einen Zeitpunkt der Eroberung | Nur 19 % der Angriffe von Hand nahmen ihr Ziel in 7 Tagen, ein Datum hätte falsche Sicherheit gegeben |
| W151 | Für Angriffe von Hand gibt es eine eigene Eichung (`aussicht.hand`) | Einzelne Brigaden schneiden schlechter ab als ein Plan des Generals |
| W152 | Ziehen befiehlt nur vom Schild einer gewählten eigenen Truppe aus, sonst bewegt es die Karte | Am Handy ließe sich beides sonst nicht unterscheiden |
| W153 | Kampfgruppen liegen nur im Browser | Sie ändern keine Regel und belasten weder Server noch Spielstand |
| W154 | Kilometer einer Armee sind gewonnene minus verlorene Zellen, verteilt auf die Breite ihrer Front. Verlorene zählen für die nächste eigene Armee | Ein Durchbruch auf schmaler Front sieht so kleiner aus, als er ist. Die Orte stehen darum daneben |
| W155 | Die Restdauer eines Gefechts wird nicht angezeigt | Gemessen, eine Schätzung taugt nicht (14 % der Schwankung erklärt) |
| W156 | Während des Rückblicks sind Truppen und Pläne ausgeblendet | Ihre früheren Orte kennt der Browser nicht, heutige Zeichen auf alter Karte wären falsch |
| W157 | Bestätigung holt die Entwicklung nur für neue Pläne ein. Online stellen, Geld ausgeben und Daten löschen bleiben davon ausgenommen | Vorgabe des Auftraggebers vom 27.12.2026 |
| W158 | Jedes Ziel trägt eine Vorgabe: nehmen, einschließen oder umgehen. Eingeschlossen ist ein Ort, wenn alle Nachbarzellen an Land genommen sind. Umgehen geht nur mit einem weiteren Ziel dahinter | So lässt sich sagen, was mit einer Stadt geschehen soll, ohne jede Armee von Hand zu führen |
| W159 | Der Unterschied zwischen den Vorgaben ist klein (gemessen, siehe `REALISMUS.md`). Die KI nutzt sie deshalb nicht | Der Plan hatte mehr erwartet. Verstärkt wird nichts, damit die Vorgabe besser aussieht |
| W160 | Ein Befehl setzt den ganzen Plan (`plan.stand`). Verschieben, Rückgängig und Varianten bauen darauf auf | Eine Prüfung auf dem Server statt vieler |
| W161 | Ein verschobenes Ziel kostet Vorbereitung, je weiter, desto mehr. Auch Rückgängig bringt sie nicht ganz zurück | Sonst lohnte es sich, Ziele ständig hin und her zu schieben |
| W162 | Griffe gibt es nur in der Planungsansicht und nur für die gewählte Gruppe | Sonst verschiebt man am Handy Pläne statt der Karte |
| W163 | „Lohnt es?“ zeigt je Stück Front, wie oft dort binnen 30 Tagen ein Einbruch von rund 90 km gelingt. Ist nichts gemeldet, steht ein Fragezeichen dabei | Eine Farbe allein sagt zu wenig, und fehlende Aufklärung ist kein leeres Feld |
| W164 | Brigaden, die noch weiter als 400 km von ihrer Armee entfernt sind, zählen für die Aussicht nicht mit (`aussicht.nahKm`) | Vorher war die Aussicht zu günstig, sobald ein großes Land noch aufmarschierte |
| W165 | Eine Variante ist eine Kopie im Browser und ändert nur Ziele, Linien und Phasen. Sie läuft durch dieselben Regeln wie der echte Plan. Beide werden mit denselben Annahmen über den Gegner durchgespielt | Nur so sagt der Vergleich etwas über den Plan und nicht über Glück |
| W166 | Wer eine Gruppe in Phase 2 stellt, bekommt Phase 1 aus allen übrigen Gruppen, die schon einen Plan haben und noch nicht angreifen | Der häufigste Fall braucht so einen Klick |
| W167 | Am Spielabend notiert der Server alle 2 Sekunden die erreichte Spielstunde. Nach einem Absturz rechnet er ab der letzten Sicherung nach | Löst W20 ab. Die Simulation ist wiederholbar, deshalb genügt eine kleine Zeile statt des ganzen Stands |
| W168 | Städte ab 300.000 Einwohnern sind auf der Karte. Luft- und Seezonen richten sich weiter nach Städten über 400.000 | Die Regel für Depots stand schon so in der Konfiguration, die Karte enthielt die kleineren Städte nur nicht. Die Nummern der Zonen bleiben gleich, alte Spielstände laufen weiter |
| W169 | Hubschrauber landen auch in Städten, wenn kein Flugplatz in Reichweite liegt | Vorher standen sie bei 127 von 349 verfeindeten Nachbarn nutzlos am Boden |
| W170 | Eingegrabene Verteidiger sind gegen Drohnen und Störfeuer voll gedeckt, angreifende Stoßtrupps nicht (`kampf.deckungDrohnen`, `kampf.stosstruppOffen`) | Beide Seiten verloren vorher fast gleich viel, belegt ist ein deutlicher Unterschied |
| W171 | Ist der Ausbruch einer Brigade aus einem Kessel zerschlagen, schlägt sie sich in kleinen Gruppen durch, auch wenn noch Munition da ist | Vorher hielten zerschlagene Brigaden aus, bis alle gefangen waren |
| W172 | Ein Durchbruch nimmt neben seinem Korridor mit, was niemand verteidigt | Sonst blieb er schmal stehen, obwohl daneben niemand mehr war |
| W173 | Sinken in einem Seegebiet zwei eigene Schiffe, meidet der Flottenstab es 60 Tage lang (`ki.seeRueckzugAb`, `ki.seeRueckzugTage`), außer zum Schutz einer Landung | Vorher fuhr die russische Flotte immer wieder in dieselben Raketen. Tatsächlich zog sie sich zurück |
| W174 | In Szenarien gelten Vorgaben, die ein Spieler setzen würde: Die Landung auf den Falklandinseln führt eine entschlossene Armee | Mit vorsichtiger Haltung standen die gelandeten Brigaden wochenlang vor einem gleich starken Gegner |
| W175 | Vorbereitungen deuten, eigene Operationen in Phasen und Verlustgrenze der KI sind entfernt. W131 und W132 gelten nicht mehr | Auch der zweite Versuch half ihr auf frischen Startwerten nicht. Abgeschalteter Code kostet Pflege, ohne dass jemand etwas davon hat |
| W176 | Die Gewichte der Aussicht bleiben | Mit 103 statt 41 Fällen um 60 % passen gezeigt und gelungen bei Linien zusammen, neues Einstellen brachte auf frischen Startwerten fast nichts |
| W201 | Selbst führen soll 20 bis 50 % mehr Gelände bringen als Überlassen oder ein bloßer Plan, nie mehr als das Doppelte. Beides sichert ein Test (`vorteil-stab.test.ts`, `vorteil-plan.test.ts`, `klicks.test.ts`) | Vorher war nur die Obergrenze geprüft. Gemessen sind es nach Phase 20 43 und 48 % gegenüber dem Stab, 17 und 25 % gegenüber dem Plan, an 264 Kriegen und ohne Änderung der Kampfregeln |
| W202 | Kein Zuschlag für Angriffe in Flanke und Rücken | Gebaut, gemessen und wieder entfernt: Der Vorteil des Spielers wuchs damit nicht (0,3 ± 0,5 Zellen weniger), auch nicht mit gezieltem Flankieren (0,1 ± 0,5 weniger) |
| W203 | Der Stab nennt schwache Stellen beim Gegner, scheiternde Angriffe von Hand und Brigaden, die auf Befehle warten. „Angreifen“ prüft die Lage noch einmal und nimmt, wer jetzt da ist | Die guten Gelegenheiten waren da, aber auf der Karte schwer zu finden. Ohne Rückgabe an den General stünden von Hand geführte Brigaden für immer herum |
| W204 | Schwache Stelle heißt dreifache Übermacht nach Meldung, Gelände und Ausbau. Höchstens drei solche Angriffe laufen zugleich (bis Phase 20 zwei), nach einem Fehlschlag ruht die Stelle zehn Tage | Nur Vorschläge, die meist gelingen. Ohne Grenze brachte Dauerklicken über das Doppelte. Drei statt zwei, weil der Plan mit den neuen Städten selbst weiter kommt |
| W205 | Die Ansicht enthält den Ausbau der eigenen Zellen am Gegner, auf Zwanziger gerundet. Den des Gegners schätzt der Stab danach | Eigenes Wissen, das bisher fehlte. Ohne es riet er zu Angriffen auf ausgebaute Linien |
| W206 | Der General wählt die Angriffsweise selbst, mit Blick auf das Tempo (W149). Der Schalter `general.waehlt` bleibt, ausgeschaltet greifen alle auf breiter Front an, in Großstädten mit Stoßtrupps | Zwei Messungen kamen zu verschiedenen Ergebnissen: ohne Tempo kein Nutzen (74 Angriffe je Art), mit Tempo 0,1 bis 0,2 Zellen mehr (rund 300 bis 370 je Art). Die größere zählt |
| W207 | Das Band für den Sturm auf eine Großstadt bleibt, seine Quellen sind nachgetragen | Fünf Schlachten seit 2004 passen hinein. Die Reihenfolge war falsch herum und steht so in `REALISMUS.md` |
| W208 | Der Klicktest zu den Vorschlägen des Stabs zählt sechs Startwerte zusammen statt einem. Die Grenze bleibt das Doppelte | An einem einzelnen Tag ging es um 25 gegen 12 Zellen, da entschied eine einzige Zelle. Am Ende desselben Kriegs waren es 46 gegen 34 |
| W209 | Alle Partien eines Prozesses teilen sich Karte und Simulation, und von den Marschgebieten bleiben höchstens 128 liegen | Cloudflare gibt einem Prozess 128 MB. Vorher brauchte eine große Partie schon 105. Der Spielverlauf ist nachweislich derselbe |
| W210 | `npm run deploy` prüft vor dem Hochladen Konto, Namen und Arbeitsstand, erzeugt den Einrichtungsschlüssel und fragt nach | Ohne Schlüssel lehnt Cloudflare den ersten Upload ab, und ein gleichnamiger Worker würde sonst überschrieben |
| W211 | Ohne eigenen Rechner baut Cloudflare aus GitHub, und nur der Branch `live` geht online | Gearbeitet wird auf mehreren Branches gleichzeitig. Ohne Sperre ginge jeder Zwischenstand sofort online |
