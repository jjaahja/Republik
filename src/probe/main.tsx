/**
 * Soloversion ohne Server: dieselbe Oberfläche und dieselbe Simulation als Spielabend gegen die KI. Den Server ersetzt
 * eine Leitung im Browser. "npm run probe" baut daraus die Probierseite, "npm run app" den Inhalt der Apps.
 */
import { spiel } from "../../spiel.config.ts";
import type { StatusAntwort } from "../shared/nachrichten.ts";
import heere from "../shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { erstelleSim, type Sim, type Zustand } from "../sim/index.ts";
import { ladeZellen } from "../web/globus/laden.ts";
import { APP } from "../web/huelle.ts";
import { ich, Leitung, type Quelle } from "./leitung.ts";
import "./probe.css";

declare const __BAU__: string;
const FACH = "weltlage-probe-2";
const NAME = APP ? "Partie gegen die KI" : "Probepartie";

let gesichert = 0;
let leitung: Leitung | null = null;
/** Der Spielstand entsteht mit dem ersten Verbindungsaufbau, sobald die Karte geladen ist */
const quelle: Quelle = {
  name: NAME,
  stand: null,
  stufe: 0,
  lade,
  sichere: (pause) => {
    if (pause || Date.now() - gesichert > spiel.zeit.abendSichernSekunden * 1000) sichere();
  },
};

function neu(sim: Sim, atom = true): Zustand {
  const z = sim.neueWelt({ seed: 1 + Math.floor(Math.random() * 1e6), art: "spielabend", atom });
  sim.applySystem(z, { typ: "beitreten", name: "Du" });
  return z;
}
async function lade() {
  if (quelle.stand) return quelle.stand;
  const sim = erstelleSim(spiel, await ladeZellen(), heere as unknown as Record<string, Streitkraft>);
  let z: Zustand | null = null;
  try {
    const text = localStorage.getItem(FACH);
    if (text) z = sim.entpacke(text);
  } catch {
    // Kein oder ein fremder Spielstand: neu anfangen
  }
  quelle.stand = { sim, z: z && ich(z) ? z : neu(sim) };
  return quelle.stand;
}
function sichere() {
  if (!quelle.stand) return;
  gesichert = Date.now();
  try {
    localStorage.setItem(FACH, quelle.stand.sim.packe(quelle.stand.z));
  } catch {
    // Ohne Speicher gilt der Stand nur für diesen Besuch
  }
}
addEventListener("pagehide", sichere);
// Handys beenden Apps im Hintergrund ohne weitere Meldung
document.addEventListener("visibilitychange", () => document.hidden && sichere());

/** Die Oberfläche öffnet einen WebSocket und bekommt diese Leitung */
class Sololeitung extends Leitung {
  constructor() {
    super(quelle);
    leitung = this;
  }
  /** Während der Einführung steht die eigene Partie, auch danach geht sie erst auf Wunsch weiter */
  override close() {
    super.close();
    quelle.stufe = 0;
  }
}
Object.assign(window, { WebSocket: Sololeitung });
const echt = window.fetch.bind(window);
window.fetch = async (ziel, o) => {
  if (ziel === "/api/neu") {
    const { sim } = await lade();
    quelle.stufe = 0;
    const { atom } = JSON.parse(String(o?.body ?? "{}")) as { atom?: boolean };
    quelle.stand = { sim, z: neu(sim, atom ?? true) };
    sichere();
    leitung?.neu();
    return Response.json({ ok: true });
  }
  if (ziel !== "/api/status") return echt(ziel, o);
  const s: StatusAntwort = {
    bau: __BAU__,
    eingerichtet: true,
    konto: { name: "Du" },
    partien: [{ id: "probe", name: NAME, art: "spielabend", leitung: false, seit: 0 }],
  };
  return Response.json(s);
};
try {
  localStorage.setItem("partie", "probe");
  // Wer schon einen Spielstand hat, kennt das Spiel und wird nicht gefragt
  if (localStorage.getItem(FACH)) localStorage.setItem("einfuehrung", "gefragt");
} catch {
  // Dann beginnt es bei der Liste
}

// ---------- Bildrate, gemessen nur während die Karte bewegt wird ----------

const anzeige = document.createElement("output");
anzeige.className = "bildrate";
anzeige.hidden = true;
document.body.append(anzeige);
let bewegtBis = 0;
let davor = 0;
let weg = 0;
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
    anzeige.hidden = false;
    clearTimeout(weg);
    // Nur kurz zeigen, sonst verdeckt sie Knöpfe
    weg = window.setTimeout(() => {
      anzeige.hidden = true;
    }, 2500);
    anzeige.textContent = `${Math.round(1000 / mittel)} Bilder/s, langsamste ${Math.round(1000 / schlecht)}`;
  }
  if (t < bewegtBis) requestAnimationFrame(miss);
}
if (!APP) for (const a of ["pointermove", "wheel"]) window.addEventListener(a, bewegt, { capture: true, passive: true });

await import("../web/main.tsx");
