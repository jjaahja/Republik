# Online stellen

**Stand 27.12.2026: vorbereitet, noch nichts hochgeladen.** Hochgeladen wird nur nach ausdrücklicher Zustimmung. Regeln und Limits gelesen im Quell-Repository der Cloudflare-Doku, Stand 25.12.2026.

## Was du brauchst

- Ein Cloudflare-Konto, der Gratis-Tarif genügt. Die Limits gelten für das ganze Konto: Laufen dort schon andere Projekte, teilen sie sich 100.000 Aufrufe und 100.000 geschriebene Zeilen am Tag (`KOSTEN.md`)
- Einen Rechner mit Node.js ab Version 22.19 und Git
- Rund 15 Minuten

## Erstes Mal

Projekt holen und in den Ordner wechseln:

```bash
git clone -b claude/trusting-allen-tzw9gb https://github.com/jjaahja/republik.git weltlage
```

```bash
cd weltlage
```

```bash
npm ci
```

Bei Cloudflare anmelden, es öffnet sich der Browser:

```bash
npx wrangler login
```

Hochladen:

```bash
npm run deploy
```

Der Befehl baut das Spiel, zeigt das angemeldete Konto und sieht nach, ob es dort schon einen Worker „weltlage“ gibt. Gibt es einen, bricht er ab und überschreibt nichts. Vor dem Hochladen fragt er noch einmal.

Dabei erscheint der **Einrichtungsschlüssel**, einmalig. Leg ihn im Passwortmanager ab, damit legst du das erste Konto an. Hatte dein Cloudflare-Konto noch nie einen Worker, fragt Wrangler außerdem nach einem Namen für deine Adresse `….workers.dev`.

Danach die Adresse prüfen, die am Ende ausgegeben wurde:

```bash
npm run live -- https://weltlage.DEIN-NAME.workers.dev
```

Sind alle sechs Punkte gut: Seite öffnen, mit dem Schlüssel ein Konto anlegen, Partie gründen, Einladungslink verschicken. Eine ganz neue Adresse kann einige Minuten brauchen, bis sie überall antwortet.

## Am ersten Tag nachsehen

Das lässt sich nur online messen, im Cloudflare-Dashboard beim Worker „weltlage“:

| Was | Wo | Erwartet | Handeln, wenn |
| --- | --- | --- | --- |
| Rechenzeit je Tick | Logs, CPU-Zeit der Alarme | unter 25 ms für 99 % | dauerhaft darüber, oder „Exceeded CPU limit“ |
| Arbeitsspeicher | Metriken der Durable Objects | 50 bis 80 MB | über 110 MB, oder „Exceeded memory limit“ |
| Geschriebene Zeilen | im Spiel unter Spielleitung | rund 6.000 am Tag | die Warnung ab 80 % erscheint |
| Laufzeit | Metriken der Durable Objects | unter 13.000 GB-s am Tag | der Wert kommt in die Nähe |

**Offene Frage zur Rechenzeit:** Für Durable Objects nennt die Doku 30 Sekunden je Aufruf, ohne Unterschied zwischen den Tarifen. An anderer Stelle steht, es gälten dieselben Grenzen wie für Worker, und das wären im Gratis-Tarif 10 ms. Trifft das Zweite zu, läuft das Spiel gratis nicht zuverlässig, dann wäre Workers Paid (ab 5 $ im Monat) nötig. Umgestellt wird nur nach Zustimmung.

## Neue Fassung hochladen

```bash
git pull
```

```bash
npm ci
```

```bash
npm run deploy -- --aktualisieren
```

Laufende Partien bleiben erhalten, verbundene Spieler verbinden sich neu.

## Zurück zur vorigen Fassung

```bash
npx wrangler rollback --name weltlage
```

Spielstände werden dabei nicht zurückgesetzt. Hat die neue Fassung das Format der Spielstände geändert (`SCHEMA`), kann die alte sie nicht lesen. Dann besser eine korrigierte Fassung hochladen.

## Schlüssel ändern

```bash
npx wrangler secret put EINRICHTUNGSSCHLUESSEL --name weltlage
```

## Was geprüft ist und was nicht

- Geprüft: Build, Probelauf (`npm run deploy -- --probe`), alle Tests gegen den fertigen Build, die Prüfung `npm run live` gegen einen lokalen Server, Abbruch bei ungesicherten Änderungen
- Nicht geprüft: der echte Upload samt Anmeldung, Namensprüfung und Schlüssel, der Datenort EU, Rechenzeit und Speicher auf Cloudflare. Das geht erst mit einem Konto
