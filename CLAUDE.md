# Weltlage

Geopolitisches Kriegsspiel im Mehrspieler für 2 bis 50 Freunde: echte Staaten ab 2026 auf einem 3D-Globus, Kriegsmechaniken nach dem Vorbild von Hearts of Iron 4. Läuft auf Cloudflare. Oberfläche, Texte und Doku auf Deutsch. „Weltlage“ ist ein Arbeitstitel.

Das Repository heißt noch „Republik“, nach dem Vorgängerprojekt. Dessen letzter Stand ist Commit `67e7075`.

## Zuerst lesen

1. `docs/FORTSCHRITT.md`: Was ist fertig, was ist dran?
2. `docs/KONZEPT.md`: Teil A Auftrag, Teil B Entwurf, Teil C Entscheidungen
3. `docs/KOSTEN.md`: Limits und Verbrauch
4. `docs/DATEN.md`: Herkunft, Lizenzen und Schwächen der Karten- und Militärdaten
5. `docs/REALISMUS.md`: Bandbreiten mit Quellen und Messergebnis
6. `docs/APPS.md`: Apps für Handy und PC bauen
7. `docs/DEPLOY.md`: Online stellen, Schritt für Schritt

## Arbeitsregeln

- Die Phasen nacheinander bauen, ohne auf eine Freigabe zu warten: kurz planen, bauen, testen, sichern, Ergebnis zeigen, weiter. Nie zwei Phasen vermischen.
- Keine Attrappen. Was sichtbar ist, funktioniert. Was später kommt, bleibt unsichtbar.
- Kleine Entscheidungen selbst treffen und in `docs/KONZEPT.md`, Teil C, notieren. Bestätigung nur für neue Pläne einholen, sonst ohne Rückfrage durcharbeiten. Online stellen, Geld ausgeben und Daten löschen bleibt ohne ausdrückliches Ja verboten.
- Cloudflare-APIs, Limits und Preise in der aktuellen Doku prüfen, nicht aus dem Gedächtnis. Ist `developers.cloudflare.com` gesperrt: `cloudflare/cloudflare-docs` von GitHub lesen.
- **Nie ohne Zustimmung deployen.** Worker-Name ist `weltlage`. Keinen bestehenden Worker im Account überschreiben. Bescheid geben, bevor ein bezahlter Tarif nötig wird.
- Texte, Grafiken, Namen und Daten aus Hearts of Iron 4 oder kommerziellen Militärdatenbanken nicht übernehmen.
- Ehrlich berichten, was nicht funktioniert oder nicht getestet wurde. Schätzungen als solche kennzeichnen.
- Am Ende jeder Sitzung `docs/FORTSCHRITT.md` aktualisieren.

## Harte technische Regeln

- **Simulation:** `src/sim` importiert nichts von Cloudflare, kein `Date.now()`, kein `Math.random()`. Zeit, Seed und Konfiguration kommen von außen. Ein Tick ist eine Spielstunde. Gleicher Startwert und gleiche Befehle ergeben denselben Zustand.
- **Material:** Gerät und Munition entstehen nur in der Produktion und verschwinden nur durch Verbrauch oder Verlust. Die Bilanz geht nach jedem Tick exakt auf.
- **Konfiguration:** Jede Spielzahl steht in `spiel.config.ts`, nie im übrigen Code. Neue Werte mit deutschem Namen, Kommentar, erlaubtem Bereich und Wirkung (`[sofort]`, `[neue Partie]`), dazu ein Eintrag in `src/sim/config-pruefung.ts`. Raten pro Spieltag oder Spielstunde, nie pro echter Zeit.
- **Sichtrechte:** Daten gehen nur über `viewFor(z, spielerId)` an den Browser. Verborgenes verlässt den Server nie.
- **Speichern vor Senden.** Aktionen prüfen (Schema, Grenzen, Berechtigung) und über eindeutige ID nur einmal ausführen. `applyAction` prüft alles, bevor es etwas ändert.
- **Durable Object:** ein Objekt pro Partie, SQLite, Hibernation API, kein `setInterval`. Alarme können doppelt kommen, also idempotent arbeiten.
- **Arbeitsspeicher:** 128 MB je Prozess, auch für mehrere Partien zusammen. Große Felder über alle Zellen nicht je Staat oder Spieler aufheben.
- **Schreiblimit:** 100.000 Zeilen pro Tag. Zustand pro Tick gebündelt schreiben, Aktionen nur ins Journal. Eine Zeile fasst höchstens 8 MB.
- **Atomwaffen:** Die Entscheidung der KI hängt nur vom Zustand ab und ruft nie den Zufall auf. Für Menschen schlägt niemand zu. Nach Änderungen an `abschreckung.ts` oder `ki.ts` den Dauertest wiederholen.
- **Neue Fähigkeiten der KI:** Mit `scripts/gegner.ts` an und aus messen, auf Startwerten, die beim Einstellen nicht dabei waren. Was nichts bringt, bleibt aus.
- **Vorteil des Spielers:** Klug eingreifen bringt 20 bis 50 % mehr Gelände als der Stab oder ein Plan allein, viele Klicks höchstens das Doppelte. Nach Änderungen am Landkampf, an der KI oder an `schwachstellen.ts` neu messen (`scripts/fuehrung.ts`).
- **Planspiel:** Es bekommt nur die `Ansicht`, nie den Zustand. Nach Änderungen am Nachbau oder am Landkampf neu messen (`scripts/planspiel.ts`).
- **Aussicht:** Nach Änderungen am Landkampf oder an der KI neu prüfen (`scripts/aussicht.ts`): Wo 60 % steht, müssen rund 60 % gelingen.
- **Daten überleben Updates:** Jede Änderung am gespeicherten Zustand braucht eine versionierte Migration. Zellnummern sind Teil des Spielstands, sobald Verbände auf Zellen stehen: Danach darf ein neuer Kartenbau die Reihenfolge der Zellen nicht ändern.
- **Sicherheit:** Spielertexte nur als Text ausgeben, nie als HTML. WebSocket-Herkunft prüfen. Sitzungsgeheimnisse nur als Hash speichern. Geheimnisse nur über `wrangler secret`, nie ins Repository.
- **Erster Aufruf:** Die Oberfläche lädt aus `src/sim` nur kleine Dateien ohne Abhängigkeiten (`sichtfelder.ts`, `soll.ts`, `netz.ts`, `ansturm.ts`, `zustand.ts`). Die ganze Simulation laden nur Einführung, Planspiel und Varianten, und die erst auf Wunsch.
- **React:** Ein Effekt gibt nur Aufräumfunktionen zurück. `scrollTo` und `scrollIntoView` liefern in neuen Browsern ein Promise und bringen React sonst zum Absturz.

## Aufbau

```
spiel.config.ts   alle Stellschrauben des Spiels
src/sim/          reine Simulation: erstelleSim(config, staaten) mit tick, applyAction, viewFor
                  front.ts verteilt Brigaden, operation.ts führt Angriffspläne, ki.ts denkt für Staaten ohne Spieler
                  frontlinie.ts Fronten, die mitwandern, Angriffs- und Rückfalllinien, frontstart.ts hebt alte Spielstände
                  regeln.ts Wenn-dann-Befehle und Weitervorrücken, verteidigung.ts Verteidigungsarten
                  generaele.ts Eigenschaften und Erfahrung, bericht.ts Auswertung von Operationen
                  ansturm.ts wer von wo aus wann angreift, damit alle zugleich ankommen (Oberfläche und Simulation rechnen gleich)
                  schwerpunkt.ts Umverteilung, Staffel, Eingreifreserve, zange.ts, kessel.ts erkennen, ausbrechen, aufgeben
                  unternehmen.ts Operationen in Phasen, auch gemeinsam mit Verbündeten
                  feuer.ts Feuer auf eine Stelle, vorgaben.ts Ablösen, Verlustgrenze, Granatenreserve je Gruppe und Armee
                  kampfweise.ts Angriffsweisen, Kampf um Städte in Abschnitten, Erfahrung der Brigaden
                  gefechtsbuch.ts Kurve und Wendepunkte je Gefecht, verlaufsicht.ts was ein Staat davon sieht
                  einsatz.ts Luft, Fernschläge und Flotten in einer Phase, Vormerken und Rückgabe
                  kifeuer.ts Abwehrfeuer der KI. Ab Werk aus: kilage.ts deutet Vorbereitungen, kiplan.ts plant Operationen in Phasen
                  kioperation.ts dasselbe für die KI, einschaetzung.ts Aussicht aus Sicht eines Staats
                  see.ts, seewege.ts, landung.ts Seekrieg, Handel und Landungen, seestab.ts führt ohne Spieler
                  industrie.ts Rohstoffe, Handel, Sanktionen, Mobilmachung, Forschung, Werkstätten, Lieferungen
                  frieden.ts Verträge, rueckhalt.ts, besatzung.ts, diplomatie.ts Kriege und Allianzen
                  dienste.ts Netze und Cyber, satelliten.ts, abschreckung.ts Leiter und Atomwaffen, dienststab.ts, dienstsicht.ts
                  luft.ts, fernwaffen.ts Luftkrieg und Schläge, luftstab.ts führt beides ohne Spieler, luftbefehle.ts Aktionen
src/worker/       Worker, Durable Objects „Partie“ und „Verzeichnis“ (Konten, Partienliste), Zugang, Speicher
src/shared/       Aktionsschema, Nachrichten, Deltas (teilsendung.ts), Kartenformat, Frontabschnitte, Politik,
                  Rohstoffe und Sanktionen (rohstoffe.ts), Friedensverträge (vertrag.ts),
                  Vorgabe je Ziel (umgang.ts: nehmen, einschließen, umgehen),
                  Wenn-dann-Befehle und Berichte (regeln.ts), Generäle (generaele.ts), Phasen (operationen.ts),
                  Angriffsweisen und ihre Wirkung (angriffsweise.ts, Oberfläche und Simulation rechnen gleich),
                  Aussicht eines Angriffs (aussicht.ts, Oberfläche und KI rechnen gleich),
                  Sprengköpfe, Satelliten und Stufen der Leiter (atommaechte.ts),
                  Staatenliste und Streitkräfte (erzeugt)
src/web/          React-Oberfläche: Spiel.tsx (Karte und Kartenmodi), Heer, Angriff, Verband, Gefecht, Ruestung, Aussen.
                  Truppenleiste.tsx mit truppenlage.ts für Brigaden: Vorschau, Ziehen, Auffächern, gemeinsam angreifen, eingriff.ts am Gefecht.
                  Befehlszeile.tsx Befehle mit Tasten für beide Leisten, kampfgruppen.ts gemerkte Auswahlen im Browser.
                  Gefechtsliste.tsx mit frontstand.ts für laufende Gefechte und Kilometer, Rueckblick.tsx spielt die Front ab.
                  Armeeleiste.tsx mit armeeleiste.ts für Auswahl, Befehle und Tasten am unteren Rand, Kurzinfo.tsx für Hinweise am Mauszeiger.
                  Schlachtplan.tsx mit frontlage.ts für Front wählen, Linien und Keile, globus/planbild.ts zeichnet sie.
                  Planung.tsx mit planung.ts für die Planungsansicht: Gruppen, Griffe, Befehle aus Planständen.
                  rueckgaengig.ts Verlauf der Planänderungen, lohnlage.ts wo sich ein Angriff lohnt (nur aus der Ansicht).
                  Variante.tsx mit variante.ts für eine Kopie des Plans im Browser, umleitung in welt.ts lenkt Befehle auf sie.
                  Operation.tsx mit aussicht.ts für Schwerpunkt, Bereitschaft, Zange, Kessel und Aussicht.
                  Unternehmen.tsx mit zeitleiste.ts für Operationen in Phasen, Planspiel.tsx mit planspiel.ts zum Durchspielen.
                  Gefecht.tsx mit Verlauf.tsx und verlaufslage.ts zeigt Kurve und Wendepunkte, Feuer.tsx mit feuerlage.ts zieht Feuer zusammen.
                  weisenlage.ts rechnet im Gefechtsfenster vor, was jede Angriffsweise bringt.
                  Einsatz.tsx mit einsatzlage.ts plant Luft, Fernschläge und Flotten in einer Phase.
                  Fuehrung.tsx für General, Angriffsweise, Verteidigung und Wenn-dann-Befehle, Auswertung.tsx für Operationen.
                  Luft.tsx mit luftlage.ts für Geschwader, Abwehr und Fernschläge. huelle.ts verbindet App und Server.
                  Industrie.tsx für Wirtschaft, Forschung, Sanktionen und Waffenlieferungen.
                  See.tsx mit seelage.ts für Flotten, Seezonen und Seehandel. Aussen.tsx und Frieden.tsx für Politik.
                  Stab.tsx mit vorschlaege.ts für Vorschläge des Stabs, begriffe.tsx erklärt Begriffe.
                  schwachstellen.ts findet schwache Stellen beim Gegner, auch für den Spieler in scripts/spieler.ts.
                  Lagebericht.tsx mit besuch.ts für den Bericht nach einer Pause.
                  Einfuehrung.tsx mit schritte.ts für die spielbare Einführung, lädt erst auf Wunsch.
                  Dienste.tsx für Netze, Satelliten, Leiter, Warnband und Schlussbild nach einem Atomkrieg.
                  src/web/globus/ zeichnet die Karte mit Three.js und die Zeichen darüber auf einer 2D-Ebene
src/probe/        Soloversion ohne Server: Probierseite und Inhalt der Apps
                  leitung.ts ersetzt den Server im Browser, szenario.ts und einfuehrung.ts bauen die Einführung
                  planspiel.ts baut die Lage aus der Ansicht nach, planspielwerk.ts und planspielwerker.ts rechnen im Hintergrund
native/           Hüllen der Apps: android, ios (Capacitor), pc (Tauri)
scripts/karte/    baut public/karte aus offenen Rohdaten
scripts/belastung.ts  Rechenzeit der echten Simulation im Krieg
scripts/dauertest.ts  spielt KI-Partien über ein Jahr und zählt Atomschläge (Ziel: 0)
scripts/aussicht.ts   sammelt simulierte Angriffe, um die Aussicht zu eichen
scripts/planspiel.ts  vergleicht Planspiel und Aussicht mit dem Ausgang simulierter Operationen
scripts/umgang.ts     vergleicht nehmen, einschließen und umgehen in gleichen Lagen
scripts/lohnlage.ts   vergleicht die Anzeige „Lohnt es?“ mit dem Ausgang
scripts/truppen.ts    vergleicht die Vorschau für Brigaden mit dem Ausgang
scripts/gegner.ts     misst Fähigkeiten der KI im Vergleich an und aus, auf denselben Spielständen
scripts/fuehrung.ts   misst, was selbst führen gegenüber Stab und Plan bringt, scripts/spieler.ts ist der Spieler dazu
scripts/realismus.ts  spielt Szenarien und vergleicht mit docs/REALISMUS.md
tests/            sim (Regeln, Karte), worker (Durable Object), e2e (Playwright)
```

## Befehle

```
npm run dev          Entwicklung, vorher .dev.vars.example nach .dev.vars kopieren
npm run typen        Typprüfung
npm run lint         Biome, "npm run format" behebt Formatierung
npm test             Simulation und Karte
npm run test:worker  Durable Object im echten Workers-Laufzeitsystem
npm run test:e2e     Build und Browsertests bei 360 und 1280 px
npm run belastung    Rechenzeit mit Kriegen, Grenze 25 ms pro Tick
node scripts/aussicht.ts 1 15 roh.jsonl linie   Aussicht eichen, ohne „linie“ mit einzelnen Zielen, mit „weise“ mit zufälliger Angriffsweise
node scripts/dauertest.ts 1 4   Atomschläge in KI-Partien, Startwerte 1 bis 4, „360 zwang“ für Kriege zwischen Atommächten
node scripts/planspiel.ts 30 34 roh.jsonl       Planspiel an simulierten Operationen messen, dahinter „einsatz“ mit Luft und Fernschlägen, „feuer“ mit Feuerbefehlen und Vorgaben oder „umgang“ mit Vorgabe je Ziel
node scripts/lohnlage.ts 501 520 roh.jsonl      Anzeige „Lohnt es?“ messen, node scripts/lohnlage.ts werte roh.jsonl wertet aus
node scripts/truppen.ts 201 224 roh.jsonl       Vorschau von Weg, Ankunft und Aussicht messen
node scripts/gegner.ts 1 8 ziehtFeuerZusammen roh.jsonl   Fähigkeit der KI messen, dahinter „angriff“, wenn die KI angreift. „general“ misst die Wahl der Angriffsweise
node scripts/fuehrung.ts 1 3 roh.jsonl   Vorteil des Spielers gegenüber Stab und Schlachtplan messen
npm run realismus    Szenarien gegen die Bandbreiten, „-- 3“ für drei Startwerte
npm run probe        Soloversion als statische Seite nach dist-probe/
npm run app          Inhalt der Apps nach dist-app/, bauen siehe docs/APPS.md
npm run deploy -- --probe   Build und Probelauf, lädt nichts hoch. Ohne „--probe“ nur nach Zustimmung
npm run live -- <Adresse>   prüft die echte Adresse nach einem Deploy
npm run karte        Karte neu bauen, lädt rund 250 MB Rohdaten nach .daten/
```
