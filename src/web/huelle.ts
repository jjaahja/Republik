/**
 * Die Apps für Handy (Capacitor) und PC (Tauri) zeigen dieselbe Oberfläche. Ohne Server spielt man gegen die KI, für
 * Mehrspieler öffnet das App-Fenster die Adresse des Servers. Dort gelten Cookie und Herkunftsprüfung wie im Browser.
 */
declare const __APP__: boolean;
/** Diese Seite liegt in der App selbst */
export const APP = __APP__;

const SERVER = "weltlage-server";
const AUS_APP = "weltlage-app";
const lies = (s: () => Storage, fach: string) => {
  try {
    return s().getItem(fach);
  } catch {
    return null;
  }
};
export const letzterServer = () => lies(() => localStorage, SERVER) ?? "";

/** Prüft Adresse oder Einladungslink. Nur verschlüsselt, außer beim Ausprobieren auf dem eigenen Rechner. */
export function serverAdresse(text: string): URL | null {
  const t = text.trim();
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    const lokal = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (u.username || u.password || (u.protocol !== "https:" && !lokal) || !(lokal || u.hostname.includes("."))) return null;
    return u;
  } catch {
    return null;
  }
}
/** Wechselt im selben Fenster zum Server. Die Einladung hinter der Raute bleibt dabei erhalten. */
export function zumServer(u: URL) {
  try {
    localStorage.setItem(SERVER, u.origin);
  } catch {
    // Dann gibt man die Adresse beim nächsten Mal wieder ein
  }
  location.assign(`${u.origin}/?app=1${u.hash}`);
}

/** Beim Start auf der Seite des Servers: merken, dass sie in der App offen ist, solange das Fenster lebt */
export function merkeHerkunft() {
  if (APP || new URLSearchParams(location.search).get("app") !== "1") return;
  try {
    sessionStorage.setItem(AUS_APP, "1");
  } catch {
    // Dann fehlt nur der Rückweg in der Oberfläche
  }
  history.replaceState(null, "", `/${location.hash}`);
}
export const ausApp = () => !APP && lies(() => sessionStorage, AUS_APP) === "1";
/** Das Spiel legt selbst keine Einträge im Verlauf an, also liegt davor immer die App */
export const zurApp = () => history.back();

interface Zurueck {
  addListener(name: "backButton", f: () => void): void;
  minimizeApp(): void;
}
/** Zurücktaste von Android: schließt, was offen ist, sonst wandert die App in den Hintergrund */
export function zuruecktaste() {
  const app = (window as { Capacitor?: { Plugins?: { App?: Zurueck } } }).Capacitor?.Plugins?.App;
  app?.addListener("backButton", () => {
    const offen = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Zurück"], [aria-label="Schließen"]')];
    const oben = offen.filter((x) => x.closest("dialog[open]")).at(-1) ?? offen[0];
    if (oben) oben.click();
    else app.minimizeApp();
  });
}
