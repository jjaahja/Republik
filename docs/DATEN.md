# Karten- und Militärdaten

`npm run karte` baut aus offenen Rohdaten die Dateien in `public/karte/` und `src/shared/staaten.json`. Die Namensnennung steht im Spiel unter Einstellungen, „Quellen der Karte“, und muss dort bleiben.

## Quellen

| Inhalt | Quelle | Lizenz |
| --- | --- | --- |
| Grenzen, Bezirke, Orte, Straßen, Schienen, Flüsse, Häfen, Flughäfen | [Natural Earth](https://github.com/nvkelso/natural-earth-vector) | gemeinfrei |
| Einwohner je Zelle, Stand November 2023 | [Kontur Population](https://data.humdata.org/dataset/kontur-population-dataset-22km), H3-Auflösung 4 | CC BY |
| Bodenbedeckung 2021 | [ESA WorldCover](https://github.com/awslabs/open-data-registry/blob/main/datasets/esa-worldcover-vito.yaml) | CC BY 4.0 |
| Höhen, Meerestiefen, daraus Schattierung und Meeresboden | [Terrain Tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) von Mapzen | eigene Namensnennung je Quelle |
| Einwohner je Staat | [Weltbank SP.POP.TOTL](https://github.com/datasets/population) | CC BY 4.0 |
| Soldaten und Militärausgaben je Staat | Weltbank, letzter verfügbarer Wert je Staat | CC BY 4.0 |
| Wirtschaftsleistung je Staat | [Weltbank NY.GDP.MKTP.CD](https://github.com/datasets/gdp) | CC BY 4.0 |

## Ergebnis

78.172 Landzellen (H3, Auflösung 4, im Mittel rund 1.770 km²), 1.695 Regionen, 195 Staaten, 1.549 Orte. Bis Phase 19 fehlten 315 Städte mit 300.000 bis 400.000 Einwohnern, obwohl sie laut Regel Nachschubdepots sind. Die Zelldaten sind 2,4 MB groß, die Bilder bis zu 2,1 MB. Handys laden kleinere Bilder. Der Browser speichert alles zwischen.

## Eigene Schätzungen und Entscheidungen

Alle stehen in `scripts/karte/lage-2026.ts`:

- **Front in der Ukraine:** Umriss von Hand geschätzt, 71 Zellen unter russischer Kontrolle. Eine Zelle ist rund 45 km breit, genauer ist die Linie nicht. Sie wurde nicht gegen eine Lagekarte vom 1. Januar 2026 geprüft.
- **Krim:** rechtlich Ukraine, kontrolliert von Russland. Die Rohdaten zählen sie zu Russland.
- **Wirtschaftsleistung** von Taiwan, Nordkorea und Somaliland: gerundet geschätzt, weil die Weltbank nichts liefert.
- **Wirtschaft je Region:** Anteil an den Einwohnern des Staats. Reiche und arme Regionen unterscheiden sich dadurch noch nicht.
- **Zwergstaaten** sind dem Nachbarn zugeordnet: Vatikan und San Marino zu Italien, Monaco zu Frankreich, Liechtenstein zur Schweiz. Überseegebiete gehören zum Mutterland.

## Streitkräfte

`scripts/karte/streitkraefte.ts` baut `src/shared/streitkraefte.json`. Soldaten und Ausgaben kommen von der Weltbank, wo kein Eintrag etwas anderes festlegt. **Zahl und Art der Brigaden, Güte und Granatenvorrat sind eigene Schätzungen** aus allgemein bekannten Größenordnungen, nicht aus einer Militärdatenbank. Jeder Staat trägt eine geschätzte Unsicherheit, bei Syrien, Jemen und Nordkorea liegt sie bei 50 bis 60 %.

**Luft und Fernwaffen** stehen in derselben Datei: Kampfflugzeuge, Hubschrauber, Luftabwehr in drei Reichweiten, Abfangraketen, Angriffsdrohnen, Marschflugkörper und ballistische Raketen. Auch das sind eigene Schätzungen. Am unsichersten sind Raketenvorräte, die kein Staat veröffentlicht. Boden-Luft-Systeme einzelner Typen sind zu Klassen zusammengefasst.

**Luftzonen** entstehen beim Kartenbau aus den Zellen (`scripts/karte/zonen.ts`) und sind reine Spielgrößen, keine echten Lufträume.

**Flotten** stehen ebenfalls dort: Flugzeugträger, Kampfschiffe, Korvetten und Boote, U-Boote, Landungsschiffe, Seedrohnen und Seezielraketen. Es sind eigene Schätzungen, auf Klassen zusammengefasst. Am unsichersten sind Zahl und Zustand kleiner Boote sowie die Vorräte. Beim Start liegt je nach Klasse ein Drittel bis fast die Hälfte in der Werft. Auch das ist geschätzt.

**Seehandel:** Welcher Teil der Rüstung an Einfuhren über See hängt, ist je Staat eine grobe Schätzung und steht so im Spiel. Die acht großen Handelsräume und ihre Gewichte stehen in `spiel.config.ts`.

**Seezonen** (169) entstehen aus den Meeresnamen von Natural Earth (`scripts/karte/seezonen.ts`), große Meere sind geteilt und nach einem Ort in der Nähe benannt. **Häfen** (948) kommen aus Natural Earth. Küstenstaaten ohne Eintrag bekommen ihre größte Küstenstadt. Namen: größte Stadt im Umkreis von 32 km, sonst der Hafen selbst.

**Rohstoffe** stehen in `src/shared/rohstoffe.ts`: Herstellung und Verbrauch von Öl, Stahl und Chips für die wichtigsten Staaten, Stand etwa 2024. Es sind gerundete eigene Schätzungen aus allgemein bekannten Größenordnungen, keine übernommene Statistik. Wer dort fehlt, verbraucht nach seiner Wirtschaftsleistung und stellt nichts her. Am unsichersten sind Chips, weil Herstellung, Verpackung und Einbau oft in drei Ländern liegen. **Raffinerien** sind Spielgrößen: Ihre Zahl folgt der Ölmenge, ihre Orte sind große Städte. Vorräte in Tagen sind für alle Staaten gleich.

## Politische Ausgangslage

`src/shared/politik.ts` enthält nur Verträge mit ausdrücklicher Beistandspflicht, dazu den Krieg zwischen Russland und der Ukraine und Truppen, die schon im Frieden an einer Grenze stehen. **Lücken:** Partnerschaften ohne Beistandspflicht, Garantien einzelner Staaten und Bürgerkriege fehlen. Milizen und nichtstaatliche Gruppen kommen nicht vor. Bekannte Bündnisse starten als Allianz mit gemeinsamer Beistandspflicht, einzelne Verträge als Pakt zwischen zwei Staaten.

**Rückhalt:** Alle Staaten beginnen mit demselben Wert, kriegführende etwas darunter. Umfragen je Land sind nicht eingearbeitet.

**Sanktionen** (`src/shared/rohstoffe.ts`) sind stark vereinfacht: westliche Staaten gegen Russland, Belarus, Nordkorea und Iran sowie Technikbeschränkungen einzelner Staaten gegen China. Ausnahmen, Fristen und kleinere Regelwerke fehlen.

## Atomwaffen und Satelliten

`src/shared/atommaechte.ts`, Stand Januar 2026.

**Sprengköpfe** folgen den Schätzungen von SIPRI für Militärbestände: Russland rund 4.400, China 620, Frankreich 290, Großbritannien 225, Indien 190, Pakistan 170, Israel 90, Nordkorea 60. Für die USA ist 3.700 aus der Gesamtsumme von 9.745 abgeleitet und gerundet. Die Seite von SIPRI war hier nicht erreichbar, gelesen wurden Zusammenfassungen der Suchmaschine. Die Zahlen aller Staaten sind auch bei SIPRI Schätzungen, am unsichersten sind Israel und Nordkorea. Ausgemusterte Sprengköpfe zählen nicht mit.

**Satelliten** zur Aufklärung: Belegt sind nur Größenordnungen für die USA (643 einschließlich Wetterbeobachtung), China (über 510) und Russland (23 im Jahr 2018). Die Werte der übrigen Staaten sind eigene Schätzungen. Wie oft ein Staat eine Gegend sieht, ist aus der Zahl der Satelliten gerechnet und keine Messung. Kommerzielle Bilder, die Staaten kaufen, fehlen. Deshalb sieht etwa die Ukraine im Spiel weniger als in Wirklichkeit.

**Geheimdienste:** Es gibt keine Daten je Staat. Die Zahl der Gruppen folgt allein der Wirtschaftsleistung.

## Bekannte Schwächen

- Andere Gebiete mit umstrittener oder geteilter Kontrolle folgen Natural Earth und sind nicht einzeln geprüft, etwa Syrien, Jemen, Libyen, Sudan, Myanmar, Gaza und der Osten des Kongo. Dort herrscht im Spiel der anerkannte Staat.
- 4,0 Millionen der rund 8 Milliarden Einwohner aus den Rohdaten liegen in Zellen, die keinem Land zugeordnet wurden, meist an Küsten und auf Inseln. Die Summe je Staat wird danach auf die Zahl der Weltbank gebracht.
- 18 Zellen haben keine Angabe zur Bodenbedeckung, 12 keine zur Höhe.
- Straßen und Schienen von Natural Earth sind in Europa und Nordamerika vollständiger als anderswo. Fernstraßen fehlen teils auch in Europa.
- Regionsnamen stehen in manchen Ländern noch in der Landessprache.
- Kontur mischt Daten bis 2023 mit Schätzungen. Fluchtbewegungen seither sind nicht abgebildet.
- Welche Meerengen es gibt und wer sie sperren kann, ist von Hand festgelegt (`scripts/karte/seezonen.ts`). Das ist eine Spielregel, keine Aussage zum Seerecht.
