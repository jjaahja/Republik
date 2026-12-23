/** Verbindung zum Server und Abbild der eigenen Sicht. React liest nur über `useWelt`. */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ausgang, ChatZeile, ServerStand } from "../shared/nachrichten.ts";
import type { Ansicht } from "../sim/index.ts";

declare const __BAU__: string;

export type Verbindung = "verbindet" | "offen" | "getrennt";
export interface Lage {
  a: Ansicht | null;
  server: ServerStand | null;
  verbindung: Verbindung;
  chat: ChatZeile[];
  hinweis: { id: number; text: string; gut: boolean } | null;
  raus: boolean;
  neueVersion: boolean;
}
export interface Kosten {
  kosten: number;
  technik: number;
  dauer: number;
}

const zufallsId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

class Welt {
  lage: Lage = { a: null, server: null, verbindung: "verbindet", chat: [], hinweis: null, raus: false, neueVersion: false };
  /** Serveruhr minus Browseruhr */
  private uhrfehler = 0;
  private hoerer = new Set<() => void>();
  private ws: WebSocket | null = null;
  private versuch = 0;
  private timer = 0;
  private puls = 0;
  private letztesZeichen = 0;
  private aktiv = false;
  private offen = new Map<string, { roh: string; fertig: (r: { ok: boolean; text: string | null }) => void }>();
  private kostenHoerer = new Map<string, (k: Kosten) => void>();
  private hinweisNr = 0;

  abonniere = (f: () => void) => {
    this.hoerer.add(f);
    return () => this.hoerer.delete(f);
  };
  private setze(teil: Partial<Lage>) {
    this.lage = { ...this.lage, ...teil };
    for (const h of this.hoerer) h();
  }
  /** Jetzige Spielzeit in Millisekunden. */
  jetzt() {
    if (this.lage.server?.pausiert) return this.lage.a?.zeit.jetzt ?? 0;
    return Date.now() + this.uhrfehler;
  }
  /** Vergangene Spielmonate seit dem letzten Serverstand, für das Hochrechnen im Browser. */
  monateSeit() {
    const z = this.lage.a?.zeit;
    if (!z || this.lage.verbindung !== "offen") return 0;
    return Math.max(0, Math.min(z.tickMs * 1.5, this.jetzt() - z.jetzt)) * z.monateProMs;
  }

  start() {
    if (this.aktiv) return;
    this.aktiv = true;
    this.verbinde();
    window.addEventListener("online", this.sofort);
    document.addEventListener("visibilitychange", this.sofort);
    this.puls = window.setInterval(() => {
      const ws = this.ws;
      if (ws?.readyState !== 1 || document.hidden) return;
      if (Date.now() - this.letztesZeichen > 50_000) ws.close();
      else ws.send("ping");
    }, 20_000);
  }
  stopp() {
    this.aktiv = false;
    clearTimeout(this.timer);
    clearInterval(this.puls);
    window.removeEventListener("online", this.sofort);
    document.removeEventListener("visibilitychange", this.sofort);
    this.ws?.close();
    this.ws = null;
  }
  private sofort = () => {
    if (document.hidden || !this.aktiv) return;
    if (!this.ws || this.ws.readyState > 1) {
      this.versuch = 0;
      clearTimeout(this.timer);
      this.verbinde();
    } else if (this.ws.readyState === 1) this.ws.send("ping");
  };
  private verbinde() {
    if (!this.aktiv) return;
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ws`);
    this.ws = ws;
    let warOffen = false;
    ws.onopen = () => {
      warOffen = true;
      this.versuch = 0;
      this.letztesZeichen = Date.now();
      // Unbeantwortete Aktionen noch einmal schicken. Der Server führt jede ID nur einmal aus.
      for (const o of this.offen.values()) ws.send(o.roh);
    };
    ws.onmessage = (e) => {
      this.letztesZeichen = Date.now();
      if (e.data !== "pong") this.empfange(JSON.parse(e.data as string) as Ausgang);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || !this.aktiv) return;
      if (e.code === 4001) {
        this.setze({ raus: true, verbindung: "getrennt" });
        return;
      }
      this.setze({ verbindung: "getrennt" });
      const warte = Math.min(20_000, 600 * 2 ** this.versuch) * (0.6 + Math.random() * 0.8);
      this.versuch++;
      this.timer = window.setTimeout(async () => {
        // Kam nie eine Verbindung zustande, prüfen, ob wir überhaupt noch angemeldet sind
        if (!warOffen && this.versuch > 1) {
          const r = await fetch("/api/status").then(
            (x) => x.json() as Promise<{ spieler: unknown }>,
            () => null,
          );
          if (r && !r.spieler) {
            this.setze({ raus: true });
            return;
          }
        }
        this.verbinde();
      }, warte);
    };
  }
  private empfange(n: Ausgang) {
    switch (n.t) {
      case "stand": {
        this.uhrfehler = n.uhr - Date.now();
        if (!n.voll && !this.lage.a) return;
        const a = (n.voll ? n.d : { ...this.lage.a, ...n.d }) as Ansicht;
        this.setze({ a, server: n.server, verbindung: "offen", neueVersion: n.server.bau !== __BAU__ });
        break;
      }
      case "chat":
        this.setze({ chat: (n.voll ? n.zeilen : [...this.lage.chat, ...n.zeilen]).slice(-300) });
        break;
      case "antwort": {
        const o = this.offen.get(n.id);
        this.offen.delete(n.id);
        o?.fertig(n);
        if (!n.ok) this.hinweis(n.text ?? "Das hat nicht geklappt.", false);
        break;
      }
      case "kosten":
        this.kostenHoerer.get(`${n.art}${n.anzahl}`)?.(n);
        break;
      case "raus":
        this.setze({ raus: true });
    }
  }
  hinweis(text: string, gut = true) {
    const id = ++this.hinweisNr;
    this.setze({ hinweis: { id, text, gut } });
    setTimeout(() => {
      if (this.lage.hinweis?.id === id) this.setze({ hinweis: null });
    }, 4500);
  }
  private schicke(daten: Record<string, unknown>): Promise<{ ok: boolean; text: string | null }> {
    const id = zufallsId();
    const roh = JSON.stringify({ ...daten, id });
    return new Promise((fertig) => {
      this.offen.set(id, { roh, fertig });
      if (this.ws?.readyState === 1) this.ws.send(roh);
      else this.hinweis("Keine Verbindung. Wird gesendet, sobald sie wieder da ist.", false);
    });
  }
  async tu(aktion: Aktion, erfolg?: string) {
    const r = await this.schicke({ t: "aktion", aktion });
    if (r.ok && erfolg) this.hinweis(erfolg);
    return r;
  }
  schreibe = (an: string | null, text: string) => this.schicke({ t: "chat", an, text });
  frageKosten(art: "maschine" | "anlage" | "lager", anzahl: number, f: (k: Kosten) => void) {
    const k = `${art}${anzahl}`;
    this.kostenHoerer.set(k, f);
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t: "kosten", art, anzahl }));
    return () => this.kostenHoerer.delete(k);
  }
}
export const welt = new Welt();
export const useLage = () => useSyncExternalStore(welt.abonniere, () => welt.lage);

/** Rendert regelmäßig neu, damit Uhren und hochgerechnete Zahlen laufen. */
export function useTakt(ms = 1000) {
  const [, setze] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) setze((x) => x + 1);
    }, ms);
    return () => clearInterval(t);
  }, [ms]);
}
