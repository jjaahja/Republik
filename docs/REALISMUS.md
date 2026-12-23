# Realismus: Woran sich der Landkrieg messen lassen muss

Die Bandbreiten standen fest, bevor an den Werten gedreht wurde. `npm run realismus` spielt die Szenarien durch und vergleicht. Alle Kriegszahlen sind umstritten: Beide Seiten zählen parteiisch, unabhängige Schätzungen liegen weit auseinander. Darum sind die Bänder breit.

Eine Zelle umfasst im Mittel rund 1.770 km². Kleinere Verschiebungen kann das Spiel nicht zeigen.

## 1. Stellungskrieg: Russland gegen Ukraine ab Januar 2026

Beide Seiten führt die KI, 180 Spieltage, Waffenruhe ausgeschlossen.

| Größe | Vorbild | Zielband |
|---|---|---|
| Geländegewinn | 2025 nach ISW je nach Zählung 4.800 bis 5.600 km² im ganzen Jahr [1][2], also etwa 1,5 Zellen im halben Jahr | Saldo höchstens 8 Zellen, egal für wen |
| Russische Verluste am Tag | britisches Verteidigungsministerium 2025: 950 bis 1.600 Gefallene und Verwundete [3]; Meduza: rund 900 unwiederbringliche [4] | 400 bis 1.600 |
| Ukrainische Verluste am Tag | keine belastbare Zahl, meist auf ein Drittel bis die Hälfte geschätzt | 200 bis 900 |
| Russische Granaten am Tag | 10.000 (Anfang 2024, CNN) bis 27.000 (Mitte 2025, ukrainische Angabe) [5][6] | 5.000 bis 30.000 |
| Ukrainische Granaten am Tag | 2.000 Anfang 2024, Verhältnis Anfang 2025 etwa 1 zu 2 [5][6] | 1.500 bis 12.000 |

## 2. Bewegungskrieg: Angriff auf ein Land, das noch nicht aufmarschiert ist

Nachgestellt nach Februar und März 2022: rund 55 russische Brigaden gegen 33 ukrainische, von denen die meisten im Hinterland stehen. Start ist die Frontlinie von 2026, nicht die von 2022. Das Szenario prüft also Tempo und Größenordnung, nicht den Verlauf.

| Größe | Vorbild | Zielband |
|---|---|---|
| Geländegewinn in 30 Tagen | Russland hielt Ende März 2022 rund 155.000 km² [7], davon etwa 43.000 schon vorher (eigene Rechnung): rund 63 Zellen | 25 bis 100 Zellen |
| Schnellster Vormarsch in 10 Tagen | nach den ersten Tagen höchstens 10 km am Tag [8], davor deutlich mehr | 5 bis 45 km am Tag |

## 3. Faustregeln am einzelnen Gefecht

Gleiche mechanisierte Brigaden, flaches Land, voll eingegraben, volle Versorgung. Vorbereiteter Angriff aus zwei Richtungen über 10 Tage. (Nachträglich geändert: Der erste Entwurf ließ die Vorbereitung weg, die im Spiel jeder geplante Angriff hat.)

| Größe | Vorbild | Zielband |
|---|---|---|
| 1 gegen 1 | Angriff auf vorbereitete Stellung scheitert | Verteidigung hält |
| 3 gegen 1 | verbreitete Faustregel für den Durchbruch | Zelle fällt in 1 bis 10 Tagen |
| Verluste Angreifer zu Verteidiger bei 1 gegen 1 | Angriff auf Stellungen ist teurer | 1,5 bis 5 zu 1 |

## Ergebnis

Stand Phase 1, je Szenario drei Startwerte. Nachmessen: `npm run realismus -- 3`.

- Stellungskrieg: Saldo 0 bis 3 Zellen in 180 Tagen. Verluste 435 bis 651 (Russland) und 462 bis 623 (Ukraine) am Tag, rund 11.000 und 7.300 Granaten am Tag. Alles im Band. Während der Abstimmung gab es bei anderen Startwerten auch Läufe knapp außerhalb.
- **Bekannte Abweichung:** Beide Seiten verlieren im Spiel etwa gleich viel. Die meisten Schätzungen sehen die russischen Verluste deutlich höher. Der Grund: Russland verschießt im Spiel fast doppelt so viele Granaten, und Kleinangriffe ohne Aussicht, wie sie die echte Front prägen, kennt die KI nicht.
- Bewegungskrieg: 67 bis 82 Zellen in 30 Tagen, höchstens 18 bis 22 km am Tag.
- Einzelgefecht: 1 gegen 1 hält, 3 gegen 1 bricht nach rund 3,4 Tagen durch, Verluste 4 zu 1 bei 1 gegen 1.

## Was fehlt

Luftwaffe, Marschflugkörper und Drohnenschwärme kommen in Phase 2. Bis dahin steckt ihre Wirkung pauschal in den Werten für Artillerie. Golfkrieg und Bergkarabach taugen deshalb erst ab Phase 2 als Prüfstein.

## Quellen

1. [RBC Ukraine zur ISW-Jahresauswertung 2025](https://newsukraine.rbc.ua/news/russia-s-new-tactics-accelerate-its-2025-1767256518.html)
2. [Moscow Times, 2. Januar 2026](https://www.themoscowtimes.com/2026/01/02/russian-army-makes-biggest-territorial-gains-in-2025-since-first-year-of-full-scale-invasion-a91601)
3. [Ukrajinska Prawda zum britischen Lagebericht, Oktober 2025](https://www.pravda.com.ua/eng/news/2025/10/14/8002743)
4. [Meduza, Februar 2026](https://meduza.io/en/feature/2026/02/25/western-analysts-say-russia-is-losing-50-000-soldiers-a-month-a-meduza-investigation-suggests-those-estimates-are-based-on-manipulated-data)
5. [Ukrajinska Prawda zu CNN, März 2024](https://www.pravda.com.ua/eng/news/2024/03/11/7445934)
6. [LIGA zu Granaten 2025](https://news.liga.net/en/amp/politics/news/russians-use-27-000-artillery-shells-every-day-a-year-ago-it-was-one-and-a-half-times-more)
7. [Nowaja Gaseta Europa, Februar 2023](https://novayagazeta.eu/en/articles/2023/02/28/dead-end-en)
8. [Meduza, März 2022](https://meduza.io/en/feature/2022/03/12/has-russia-s-invasion-stalled)

Ausgewertet wurden Zusammenfassungen der Suchmaschine, nicht jeder Artikel im Volltext.
