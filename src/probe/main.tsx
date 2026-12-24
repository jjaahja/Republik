/**
 * Soloversion ohne Server: dieselbe Oberfläche und dieselbe Simulation als Spielabend gegen die KI. Den Server ersetzt
 * eine Leitung im Browser. "npm run probe" baut daraus die Probierseite, "npm run app" den Inhalt der Apps.
 */
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ausgang, StatusAntwort } from "../shared/nachrichten.ts";
import heere from "../shared/streitkraefte.json" with { type: "json" };
import type { Streitkraft } from "../shared/streitkraefte.ts";
import { Merker } from "../shared/teilsendung.ts";
import { erstelleSim, type Sim, Spielfehler, type Zustand } from "../sim/index.ts";
import { ladeZellen } from "../web/globus/laden.ts";
import { APP } from "../web/huelle.ts";
import "./probe.css";

declare const __BAU__: string;
const FACH = "weltlage-probe-2";
const NAME = APP ? "Partie gegen die KI" : "Probepartie";
const STUFEN = spiel.zeit.abendStufen;

/** Entsteht mit dem ersten Verbindungsaufbau, sobald die Karte geladen ist */
let spielstand: { sim: Sim; z: Zustand } | null = null;
let stufe = 0;
let gesichert = 0;
let leitung: Leitung | null = null;

function neu(sim: Sim, atom = true): Zustand {
  const z = sim.neueWelt({ seed: 1 + Math.floor(Math.random() * 1e6), art: "spielabend", atom });
  sim.applySystem(z, { typ: "beitreten", name: "Du" });
  return z;
}
const ich = (z: Zustand) => Object.keys(z.spieler)[0] as string;
async function lade() {
  if (spielstand) return spielstand;
  const sim = erstelleSim(spiel, await ladeZellen(), heere as unknown as Record<string, Streitkraft>);
  let z: Zustand | null = null;
  try {
    const text = localStorage.getItem(FACH);
    if (text) z = sim.entpacke(text);
  } catch {
    // Kein oder ein fremder Spielstand: neu anfangen
  }
  spielstand = { sim, z: z && ich(z) ? z : neu(sim) };
  return spielstand;
}
function sichere() {
  if (!spielstand) return;
  gesichert = Date.now();
  try {
    localStorage.setItem(FACH, spielstand.sim.packe(spielstand.z));
  } catch {
    // Ohne Speicher gilt der Stand nur für diesen Besuch
  }
}
addEventListener("pagehide", sichere);
// Handys beenden Apps im Hintergrund ohne weitere Meldung
document.addEventListener("visibilitychange", () => document.hidden && sichere());

class Leitung {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  private uhr = 0;
  private merker = new Merker();
  constructor() {
    leitung = this;
    lade().then(
      () => {
        if (this.readyState) return;
        this.readyState = 1;
        this.onopen?.();
        this.stand();
        this.stelleUhr();
      },
      () => {
        this.readyState = 3;
        this.onclose?.({ code: 1006 });
      },
    );
  }
  private get vorbei() {
    return !spielstand || spielstand.z.stunde >= spielstand.z.ende;
  }
  private stelleUhr() {
    clearTimeout(this.uhr);
    if (stufe && !this.vorbei && this.readyState === 1)
      this.uhr = window.setTimeout(() => this.takt(), 1000 / (STUFEN[stufe - 1] as number));
  }
  private takt() {
    if (!spielstand) return;
    // Im Hintergrund steht die Zeit, sonst wäre der Krieg beim Zurückkommen vorbei
    if (!document.hidden) {
      spielstand.sim.tick(spielstand.z);
      if (Date.now() - gesichert > spiel.zeit.abendSichernSekunden * 1000) sichere();
      this.stand();
    }
    this.stelleUhr();
  }
  private sende(n: Ausgang) {
    this.onmessage?.({ data: JSON.stringify(n) });
  }
  /** Nach einem Neuanfang bekommt die Oberfläche wieder alles */
  neu() {
    this.merker = new Merker();
    this.stand();
    this.stelleUhr();
  }
  private stand() {
    if (!spielstand) return;
    const { sim, z } = spielstand;
    const id = ich(z);
    const ms = 1000 / (STUFEN[Math.max(0, stufe - 1)] as number);
    this.sende({
      t: "stand",
      ...this.merker.vergleiche(sim.viewFor(z, id)),
      server: {
        bau: __BAU__,
        partie: NAME,
        admin: false,
        pausiert: !stufe || this.vorbei,
        aufholen: false,
        online: [id],
        msProStunde: ms,
        bisNaechste: ms,
        abend: { stufe, stufen: STUFEN, wunsch: { [id]: stufe } },
      },
    });
  }
  send(roh: string) {
    if (roh === "ping") {
      this.onmessage?.({ data: "pong" });
      return;
    }
    if (!spielstand) return;
    const { sim, z } = spielstand;
    const n = JSON.parse(roh) as { t: string; id: string; stufe: number; aktion: Aktion };
    let text: string | null = null;
    let ok = true;
    if (n.t === "tempo") {
      stufe = n.stufe;
      if (!stufe) sichere();
      this.stelleUhr();
    } else
      try {
        text = sim.applyAction(z, ich(z), n.aktion) ?? null;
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
    clearTimeout(this.uhr);
  }
}
Object.assign(window, { WebSocket: Leitung });
const echt = window.fetch.bind(window);
window.fetch = async (ziel, o) => {
  if (ziel === "/api/neu") {
    const { sim } = await lade();
    stufe = 0;
    const { atom } = JSON.parse(String(o?.body ?? "{}")) as { atom?: boolean };
    spielstand = { sim, z: neu(sim, atom ?? true) };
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
