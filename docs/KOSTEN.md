# Kosten

Ziel ist der Gratis-Tarif von Cloudflare. Stand der Preise: 22.12.2026, gelesen im offiziellen Quell-Repository der Doku ([cloudflare/cloudflare-docs](https://github.com/cloudflare/cloudflare-docs), Commit `2aaac52`), weil `developers.cloudflare.com` in der Entwicklungsumgebung gesperrt war.

**Ergebnis: Phase 1 passt mit 50 sehr aktiven Spielern in den Gratis-Tarif.** Das ist eine Rechnung, keine Messung. Vor dem ersten Deploy wird sie mit gemessenen Werten ersetzt.

## Annahmen

- 50 Spieler, jeder jeden Tag aktiv: 300 Aktionen, 100 sonstige Nachrichten, 30 Verbindungsaufbauten, 40 Chat- oder Nachrichteneinträge
- 288 Wirtschafts-Ticks und 500 fertige Bauten oder Termine pro Tag
- Eine Spielwelt

## Verbrauch pro Tag

| Größe                      |     Erwartet |                    Gratis-Limit |   Anteil | Rechnung                                                                      |
| -------------------------- | -----------: | ------------------------------: | -------: | ----------------------------------------------------------------------------- |
| Worker-Anfragen            |        2.000 |                         100.000 |      2 % | 1.500 Verbindungen + 500 API. Statische Dateien zählen nicht                  |
| Durable-Object-Anfragen    |        3.800 |                         100.000 |      4 % | 20.000 eingehende Nachrichten ÷ 20 + 2.000 + 788 Alarme. Ausgehende sind frei |
| Laufzeit (GB-s)            |        1.500 |                          13.000 |     12 % | 20.000 × 0,6 s × 0,128 GB                                                     |
| Laufzeit, schlimmster Fall |       11.059 |                          13.000 |     85 % | Objekt schläft nie: 86.400 s × 0,128 GB                                       |
| **Geschriebene Zeilen**    |   **38.500** |                     **100.000** | **39 %** | siehe unten                                                                   |
| Gelesene Zeilen            |      484.000 |                          5 Mio. |     10 % | höchstens 8.640 Aufwachvorgänge × 56 Zeilen                                   |
| Speicher                   | unter 0,2 GB | 1 GB pro Objekt, 5 GB pro Konto |          | Zustand, 14 Sicherungen, Verlauf, Chat (Schätzung)                            |

**Geschriebene Zeilen im Einzelnen:** Aktionen 30.000 (Journal: eine Zeile schreiben, eine löschen), Chat und Nachrichten 4.000, Ticks 2.016 (7 pro Tick), Termine 1.500, Reserve 1.000.

## Wo es eng wird

1. **Schreiblimit.** Es reißt bei etwa 900 Aktionen pro Spieler und Tag, wenn alle 50 das tun. Würde jede Aktion Firma, Spieler, Markt und Protokoll einzeln schreiben und Indizes pflegen, wäre das Limit schon bei rund einem Drittel davon erreicht. Deshalb das Journal (E6).
2. **CPU-Zeit.** Im Gratis-Tarif hat eine HTTP-Anfrage 10 ms. Für Durable Objects nennt die Doku 30 Sekunden pro Aufruf und keinen eigenen Gratis-Wert. Beide Seiten verweisen aufeinander, ganz eindeutig ist das nicht. Wir planen vorsichtig: Ein Tick samt Speichern soll unter 10 ms bleiben. Der Prototyp brauchte mit 50 Spielern rund 0,6 ms, ohne Speichern und auf anderer Hardware.
3. **Geteilte Limits.** Alle Limits gelten pro Cloudflare-Konto, nicht pro Projekt. Andere Worker im selben Konto verbrauchen dasselbe Kontingent.

**Wird ein Limit gerissen,** schlagen Aufrufe bis 00:00 UTC fehl. Die Welt steht dann und holt die Ticks danach in Paketen nach. Der Server zählt seine geschriebenen Zeilen mit. Ab 80 % sieht der Admin eine Warnung.

## KI (erst ab Phase 6)

Gratis sind 10.000 Neuronen pro Tag und Konto. Eine freie Aktion braucht geschätzt 1.200 Eingabe- und 250 Ausgabe-Token:

| Modell                                | Neuronen pro Aktion | Aktionen pro Tag |
| ------------------------------------- | ------------------: | ---------------: |
| `@cf/qwen/qwen3-30b-a3b-fp8`          |                13,2 |         rund 760 |
| `@cf/ibm-granite/granite-4.0-h-micro` |                 4,4 |       rund 2.280 |

Vorgesehenes Limit: 10 freie Aktionen pro Spieler und Tag. Bei 50 Spielern sind das 500 Aktionen und rund 6.600 Neuronen. Welches Modell die Absicht zuverlässig versteht, wird in Phase 6 getestet.

## Bezahlter Tarif

Workers Paid kostet mindestens 5 $ pro Monat und enthält unter anderem 50 Mio. geschriebene Zeilen und 400.000 GB-s pro Monat. Er ist für Phase 1 nicht nötig. Umgestellt wird nur nach ausdrücklicher Zustimmung.

## Quellen

- [Durable Objects: Preise](https://developers.cloudflare.com/durable-objects/platform/pricing/) und [Limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [Durable Objects: Lebenszyklus und Ruhezustand](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)
- [Workers: Limits](https://developers.cloudflare.com/workers/platform/limits/) und [Preise](https://developers.cloudflare.com/workers/platform/pricing/)
- [Statische Assets: Abrechnung](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Workers AI: Preise](https://developers.cloudflare.com/workers-ai/platform/pricing/)
