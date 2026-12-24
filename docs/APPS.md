# Apps für Handy und PC

Die Apps zeigen dieselbe Oberfläche wie der Browser. Ohne Server spielt man darin allein gegen die KI, der Spielstand liegt auf dem Gerät. Für Partien mit Freunden gibt man in den Einstellungen die Adresse des Servers ein, die App öffnet dann dessen Seite.

| Teil | Ort |
| --- | --- |
| Inhalt | `npm run app` baut `src/probe` nach `dist-app/` |
| Android und iOS | Capacitor, `capacitor.config.ts`, `native/android`, `native/ios` |
| PC | Tauri, `native/pc` |
| Unterschiede zwischen App und Browser | `src/web/huelle.ts` |

## Stand

| System | Gebaut | Gestartet |
| --- | --- | --- |
| Linux | ja, `.deb` | ja, in einem virtuellen Bildschirm |
| Android | ja, Testpaket mit 11 MB | nein, es gab hier kein Gerät und keinen Emulator |
| iOS | nein, braucht einen Mac mit Xcode | nein |
| Windows, macOS | nein, muss auf dem jeweiligen System gebaut werden | nein |

Kein Paket ist für einen App-Store signiert.

## Android

Gebraucht werden Node ab Version 24 (verlangt die Capacitor-CLI, das übrige Projekt läuft auch mit 22), JDK 21 und das Android-SDK mit `platforms;android-37.0` und `build-tools;36.0.0`. `ANDROID_HOME` zeigt auf das SDK.

```
npm run app:handy
cd native/android
./gradlew assembleDebug
```

Das Testpaket liegt danach unter `native/android/app/build/outputs/apk/debug/app-debug.apk`. Zum Installieren muss am Handy die Installation aus dieser Quelle erlaubt sein. Es läuft ab Android 8.

Meldet Gradle „429 Too Many Requests“, bremst Maven Central. Dann hilft ein langsamer Lauf, notfalls mehrmals:

```
./gradlew assembleDebug --max-workers=1 -Dorg.gradle.internal.repository.max.retries=8 -Dorg.gradle.internal.repository.initial.backoff=4000
```

## iOS

Auf einem Mac `npm run app:handy`, dann `native/ios/App` in Xcode öffnen, ein Team für die Signatur wählen und auf dem Gerät starten.

## PC

Gebraucht wird Rust. Unter Linux dazu `libwebkit2gtk-4.1-dev`, `librsvg2-dev` und `patchelf`, unter Windows die C++-Buildtools, unter macOS die Xcode-Befehlszeilenwerkzeuge.

```
npm run app:pc
```

Die Pakete liegen unter `native/pc/target/release/bundle/`.

## Serveradresse

Die PC-App öffnet jede `https`-Adresse, die man eingibt. Am Handy öffnet die App nur Adressen aus `SERVER` in `capacitor.config.ts` im eigenen Fenster, alles andere geht in den Browser des Geräts. Vorbelegt ist `weltlage.*.workers.dev`. Bei eigener Domain dort eintragen und neu bauen.

Seiten vom Server bekommen in den Apps keinen Zugriff auf das Gerät. Die einzige Ausnahme ist die Zurücktaste unter Android.

## Nach Änderungen

Die Apps enthalten die Oberfläche fest eingebaut. Nach jeder Änderung an Spiel oder Karte müssen sie neu gebaut werden. Partien mit Freunden laufen auf der Seite des Servers und sind immer aktuell.
