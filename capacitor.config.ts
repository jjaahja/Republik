import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Adressen, die das App-Fenster am Handy öffnen darf. Alles andere geht in den Browser des Geräts.
 * Bei eigener Domain hier eintragen und die App neu bauen. Nur den eigenen Server, denn seine Seite
 * darf in der App die Zurücktaste bedienen.
 */
const SERVER = ["weltlage.*.workers.dev"];

const config: CapacitorConfig = {
  appId: "de.weltlage.spiel",
  appName: "Weltlage",
  webDir: "dist-app",
  backgroundColor: "#061a26",
  android: { path: "native/android" },
  ios: { path: "native/ios" },
  server: { allowNavigation: SERVER },
};
export default config;
