/**
 * Soloversion ohne Server, zum Ausprobieren der Karte: Dieselbe Oberfläche und dieselbe Simulation, aber der Server
 * wird durch eine Leitung im Browser ersetzt. Bauen mit "npm run probe". Kein Teil des ausgelieferten Spiels.
 */
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ausgang, StatusAntwort } from "../shared/nachrichten.ts";
import staaten from "../shared/staaten.json" with { type: "json" };
import { erstelleSim, migriere, Spielfehler, type Zustand } from "../sim/index.ts";
import "./probe.css";

declare const __BAU__: string;
const sim = erstelleSim(spiel, staaten);
const MS = 3_600_000 / 24 / spiel.zeit.spieltageProStunde;
const FACH = "weltlage-probe";

function lade(): Zustand {
  try {
    const z = migriere(JSON.parse(localStorage.getItem(FACH) ?? "null"));
    if (z.spieler.s1) return z;
  } catch {
    // Kein oder ein fremder Spielstand: neu anfangen
  }
  const z = sim.neueWelt({ seed: 1 });
  sim.applySystem(z, { typ: "beitreten", name: "Du" });
  return z;
}
const z = lade();
const sichere = () => {
  try {
    localStorage.setItem(FACH, JSON.stringify(z));
  } catch {
    // Ohne Speicher gilt der Stand nur für diesen Besuch
  }
};
let naechste = Date.now() + MS;

class Leitung {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  private uhr = 0;
  constructor() {
    setTimeout(() => {
      if (this.readyState) return;
      this.readyState = 1;
      this.onopen?.();
      this.stand();
      this.uhr = window.setInterval(() => {
        if (Date.now() < naechste) return;
        while (naechste <= Date.now()) {
          sim.tick(z);
          naechste += MS;
        }
        sichere();
        this.stand();
      }, 500);
    });
  }
  private sende(n: Ausgang) {
    this.onmessage?.({ data: JSON.stringify(n) });
  }
  private stand() {
    this.sende({
      t: "stand",
      voll: true,
      d: sim.viewFor(z, "s1"),
      server: {
        bau: __BAU__,
        admin: false,
        pausiert: false,
        aufholen: false,
        online: ["s1"],
        msProStunde: MS,
        bisNaechste: naechste - Date.now(),
      },
    });
  }
  send(roh: string) {
    if (roh === "ping") {
      this.onmessage?.({ data: "pong" });
      return;
    }
    const n = JSON.parse(roh) as { id: string; aktion: Aktion };
    let text: string | null = null;
    let ok = true;
    try {
      sim.applyAction(z, "s1", n.aktion);
      sichere();
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
      ok = false;
      text = e.message;
    }
    setTimeout(() => {
      this.sende({ t: "antwort", id: n.id, ok, text });
      this.stand();
    });
  }
  close() {
    this.readyState = 3;
    clearInterval(this.uhr);
  }
}
Object.assign(window, { WebSocket: Leitung });
const echt = window.fetch.bind(window);
window.fetch = (ziel, o) => {
  if (ziel !== "/api/status") return echt(ziel, o);
  const s: StatusAntwort = { bau: __BAU__, partie: true, spieler: { id: "s1", name: "Du", admin: false } };
  return Promise.resolve(Response.json(s));
};

// ---------- Bildrate, gemessen nur während die Karte bewegt wird ----------

const anzeige = document.createElement("output");
anzeige.className = "bildrate";
anzeige.textContent = "Karte ziehen zum Messen";
document.body.append(anzeige);
let bewegtBis = 0;
let davor = 0;
const abstaende: number[] = [];
const bewegt = (e: Event) => {
  const zieht = e.type === "wheel" || (e as PointerEvent).buttons > 0;
  if (!zieht || !(e.target instanceof HTMLCanvasElement)) return;
  if (performance.now() > bewegtBis) {
    davor = 0;
    requestAnimationFrame(miss);
  }
  bewegtBis = performance.now() + 250;
};
function miss(t: number) {
  if (davor) abstaende.push(t - davor);
  davor = t;
  if (abstaende.length > 120) abstaende.splice(0, 20);
  if (abstaende.length >= 10 && abstaende.length % 5 === 0) {
    const l = abstaende.slice(-120).sort((a, b) => a - b);
    const mittel = l.reduce((a, x) => a + x, 0) / l.length;
    const schlecht = l[Math.floor(l.length * 0.95)] ?? mittel;
    anzeige.textContent = `${Math.round(1000 / mittel)} Bilder/s, langsamste ${Math.round(1000 / schlecht)}`;
  }
  if (t < bewegtBis) requestAnimationFrame(miss);
}
for (const a of ["pointermove", "wheel"]) window.addEventListener(a, bewegt, { capture: true, passive: true });

await import("../web/main.tsx");
