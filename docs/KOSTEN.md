# Kosten

Ziel ist der Gratis-Tarif von Cloudflare. Limits gelesen im Quell-Repository der Doku ([cloudflare/cloudflare-docs](https://github.com/cloudflare/cloudflare-docs)) am 22. und 23.12.2026.

**Ergebnis: Eine Dauerwelt und mehrere Spielabende passen in den Gratis-Tarif.** Das ist eine Rechnung, keine Messung auf Cloudflare. Es ist noch nichts deployt.

## Verbrauch pro Tag, eine Dauerwelt mit 50 aktiven Spielern

Annahmen: 576 Ticks (einer alle 2,5 Minuten), je Spieler 20 Aktionen, 40 Chatnachrichten, 30 Verbindungen und 4 Stunden offene Seite.

| Größe | Erwartet | Gratis-Limit | Rechnung |
| --- | ---: | ---: | --- |
| Geschriebene Zeilen | rund 6.000 | 100.000 | 576 × 3 + 1.000 Aktionen × 2 + 2.000 Chat + Reserve |
| Durable-Object-Anfragen | rund 2.400 | 100.000 | 1.500 Verbindungen + 576 Wecker + 3.000 Nachrichten ÷ 20 + Reserve. Ausgehende Nachrichten sind frei, Lebenszeichen beantwortet Cloudflare ohne Laufzeit |
| Laufzeit nur für Ticks | rund 740 GB-s | 13.000 GB-s | 576 × 10 s bis zum Ruhezustand × 0,128 GB |
| Laufzeit, schlimmster Fall | 11.059 GB-s | 13.000 GB-s | Objekt schläft nie: 86.400 s × 0,128 GB |

Statische Dateien wie Karte und Bilder zählen nicht als Worker-Anfragen.

## Ausblick

- **Spielabend:** Er schläft nicht, solange jemand spielt. Das sind rund 460 GB-s je Stunde (3.600 s × 0,128 GB) oder 1.850 GB-s für vier Stunden. Eine schlafende Dauerwelt und mehrere Abende passen zusammen, eine nie schlafende Dauerwelt plus Spielabend wird knapp.
- **Rechenzeit:** Der echte Landkrieg braucht mit Luftkrieg und 5 Staaten im Krieg im Mittel 7 bis 9 ms pro Tick, 99 % der Ticks liegen unter 18 bis 31 ms, je nach Störungen der Maschine. Mit 20 Staaten sind es 11 bis 13 ms und 23 bis 32 ms, mit 50 Staaten 16 bis 20 ms und 31 bis 42 ms. Gemessen ist das hier und nicht auf Cloudflare. Beim ersten Deploy wird dort nachgemessen.
  Mit Seekrieg liegen 99 % der Ticks bei 5 Staaten unter 18 bis 22 ms, bei 20 Staaten unter 25 bis 34 ms, bei 50 Staaten unter 30 bis 44 ms.
  Die Industrie (Phase 4) kostet im Mittel rund 1 ms je Tick. Direkt nacheinander gemessen lagen 99 % der Ticks mit 20 Staaten vorher unter 27 bis 29 ms und nachher unter 28 bis 30 ms.
  Mit Politik (Phase 5), im Wechsel mit dem Stand davor gemessen: 5 Staaten unter 19 ms (vorher 22), 20 Staaten unter 25 bis 27 ms (vorher 22), 50 Staaten unter 36 ms (vorher 36).
  Mit Eskalation (Phase 6), wieder im Wechsel und ohne Störungen der Maschine: 5 Staaten unter 18 ms (vorher 17), 20 Staaten unter 21 bis 24 ms (vorher 21), 50 Staaten unter 33 ms (vorher 32). Mit den Störungen dieser Maschine waren es 24, 36 bis 38 und 58 ms.
  Mit vertieftem Landkrieg (Phase 7), Mittel aus drei Durchläufen im Wechsel: 5 Staaten unter 16 ms (vorher 16), 20 Staaten unter 21 ms (vorher 20), 50 Staaten unter 26 ms (vorher 26).
  Nach Phase 10, Mittel aus zwei Durchläufen im Wechsel und ohne Störungen der Maschine: 20 Staaten unter 15 ms (vorher 17), 50 Staaten unter 20 ms (vorher 23).
  Nach Phase 20, zwei Durchläufe ohne Störungen der Maschine: 5 Staaten unter 11 ms, 20 Staaten unter 17 ms, 50 Staaten unter 21 ms, die langsamste Stunde mit 50 Staaten bei 25 ms. Mit den Störungen dieser Maschine liegen 99 % der Ticks bei 19, 24 und 26 ms.
- **Arbeitsspeicher:** Ein Prozess hat 128 MB, und Cloudflare darf mehrere Partien in denselben legen. Gemessen in Node, davon 12 MB Grundlast, nach dem Aufräumen: Eine Partie mit 50 Spielern und 24 Kriegen braucht 54 MB, vier solche zusammen 76 MB. Vorher waren es 105 und 127 MB. Der Preis sind rund 2 ms mehr je Tick. Auf Cloudflare ist das noch nicht gemessen. Gegengeprüft am 30.12.2026: Drei Partien mit je rund 2.850 Brigaden und 16 Kriegen brauchen zusammen 58 MB (nach 15 Spieltagen, mit Grundlast). Laufen sie abwechselnd, dauert ein Tick rund 20 % länger als einzeln, weil jede Partie die Zwischenspeicher der anderen verdrängt. Spielstände und Ansichten sind dabei exakt dieselben.
- **Zustand:** In der Dauerwelt wird er nach jedem Tick in einer gebündelten Zeile gesichert, am Spielabend alle 20 Sekunden. Dazwischen notiert der Spielabend alle 2 Sekunden die erreichte Spielstunde (`zeit.abendNotizSekunden`), eine Zeile je Notiz. Das sind 1.800 Zeilen je Stunde und 7.200 an einem Abend von vier Stunden, dazu rund 2.000 für die ganzen Sicherungen, also etwa ein Zehntel des Tageslimits.
- **Nachrichten:** Je Tick gehen im Schnitt rund 12 KB an jeden Spieler. Ausgehende Nachrichten sind frei.
- **Geteilte Limits:** Alle Limits gelten pro Cloudflare-Konto, nicht pro Projekt.

Wird ein Limit gerissen, schlagen Aufrufe bis 00:00 UTC fehl. Die Partie steht dann und holt die Zeit danach nach. Ab 80 % der Schreibzeilen sieht die Spielleitung eine Warnung.

## Bezahlter Tarif

Workers Paid kostet mindestens 5 $ pro Monat. Er ist derzeit nicht nötig. Umgestellt wird nur nach ausdrücklicher Zustimmung.

## Quellen

- Durable Objects: [Preise](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Limits](https://developers.cloudflare.com/durable-objects/platform/limits/), [Ruhezustand](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/)
- Workers: [Limits](https://developers.cloudflare.com/workers/platform/limits/), [Statische Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
