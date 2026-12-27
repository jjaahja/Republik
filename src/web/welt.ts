/** Verbindung zum Server und Abbild der eigenen Sicht. React liest nur über `useWelt`. */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ausgang, ChatZeile, ServerStand, StatusAntwort } from "../shared/nachrichten.ts";
import { setzeZusammen } from "../shared/teilsendung.ts";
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
const zufallsId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

const LEER: Lage = { a: null, server: null, verbindung: "verbindet", chat: [], hinweis: null, raus: false, neueVersion: false };

/** Was die Oberfläche von einer Verbindung braucht: ein WebSocket oder eine Leitung im Browser */
export interface Draht {
  readonly readyState: number;
  onopen: ((e: never) => void) | null;
  onmessage: ((e: never) => void) | null;
  onclose: ((e: never) => void) | null;
  send: (text: string) => void;
  close: () => void;
}

class Welt {
  lage: Lage = LEER;
  /** Kennung der offenen Partie */
  partie = "";
  /** Browserzeit, zu der die nächste Spielstunde beginnt */
  private naechste = 0;
  private hoerer = new Set<() => void>();
  private ws: Draht | null = null;
  /** Baut die Verbindung. Ohne Angabe geht sie zum Server. */
  private baue: (() => Draht) | null = null;
  private versuch = 0;
  private timer = 0;
  private puls = 0;
  private letztesZeichen = 0;
  private aktiv = false;
  private offen = new Map<string, { roh: string; fertig: (r: { ok: boolean; text: string | null }) => void }>();
  private hinweisNr = 0;

  /** Erfährt von jedem gelungenen Befehl, zusammen mit der Ansicht davor */
  private zeugen = new Set<(aktion: Aktion, vorher: Ansicht) => void>();
  bezeuge = (f: (aktion: Aktion, vorher: Ansicht) => void) => {
    this.zeugen.add(f);
    return () => void this.zeugen.delete(f);
  };
  /** Wartet auf die nächste Ansicht. Sie kommt gleich nach der Antwort auf einen Befehl, höchstens eine halbe Sekunde lang. */
  naechsterStand = () =>
    new Promise<void>((fertig) => {
      const { a } = this.lage;
      const ende = () => {
        clearTimeout(t);
        aus();
        fertig();
      };
      const t = setTimeout(ende, 500);
      const aus = this.abonniere(() => this.lage.a !== a && ende());
    });
  abonniere = (f: () => void) => {
    this.hoerer.add(f);
    return () => this.hoerer.delete(f);
  };
  private setze(teil: Partial<Lage>) {
    this.lage = { ...this.lage, ...teil };
    for (const h of this.hoerer) h();
  }
  /** Spielzeit als Datum. Zwischen zwei Serverständen läuft die Uhr im Browser weiter, höchstens bis zur nächsten Stunde. */
  spielzeit(): Date {
    const { a, server } = this.lage;
    if (!a || !server) return new Date(0);
    const rest = server.pausiert ? server.bisNaechste : Math.max(0, this.naechste - Date.now());
    const anteil = 1 - Math.min(1, rest / server.msProStunde);
    return new Date(Date.parse(`${a.zeit.start}T00:00Z`) + (a.zeit.stunde + anteil * 0.999) * 3_600_000);
  }

  /** Pfad zu dieser Partie auf dem Server */
  pfad = (was: string) => `p/${this.partie}/${was}`;
  start(partie: string, baue: (() => Draht) | null = null) {
    if (this.aktiv) return;
    this.aktiv = true;
    this.partie = partie;
    this.baue = baue;
    this.versuch = 0;
    this.offen.clear();
    this.setze(LEER);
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
    this.setze(LEER);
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
    const ws: Draht =
      this.baue?.() ?? new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/${this.pfad("ws")}`);
    this.ws = ws;
    let warOffen = false;
    ws.onopen = () => {
      warOffen = true;
      this.versuch = 0;
      this.letztesZeichen = Date.now();
      // Unbeantwortete Aktionen noch einmal schicken. Der Server führt jede ID nur einmal aus.
      for (const o of this.offen.values()) ws.send(o.roh);
    };
    ws.onmessage = (e: MessageEvent) => {
      this.letztesZeichen = Date.now();
      if (e.data !== "pong") this.empfange(JSON.parse(e.data as string) as Ausgang);
    };
    ws.onclose = (e: CloseEvent) => {
      if (this.ws !== ws || !this.aktiv) return;
      if (e.code === 4001) {
        this.setze({ raus: true, verbindung: "getrennt" });
        return;
      }
      this.setze({ verbindung: "getrennt" });
      const warte = Math.min(20_000, 600 * 2 ** this.versuch) * (0.6 + Math.random() * 0.8);
      this.versuch++;
      this.timer = window.setTimeout(async () => {
        // Kam nie eine Verbindung zustande, prüfen, ob wir überhaupt noch dabei sind
        if (!warOffen && this.versuch > 1 && !this.baue) {
          const r = await fetch("/api/status").then(
            (x) => (x.ok ? (x.json() as Promise<StatusAntwort>) : null),
            () => null,
          );
          if (!this.aktiv) return;
          if (r && !r.partien.some((x) => x.id === this.partie)) {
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
        if (!n.voll && !this.lage.a) return;
        this.naechste = Date.now() + n.server.bisNaechste;
        const a = setzeZusammen(this.lage.a, n);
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
  /** Solange jemand an einer Variante arbeitet, gehen Befehle an sie statt an den Server */
  umleitung: ((aktion: Aktion) => Promise<{ ok: boolean; text: string | null }>) | null = null;
  async tu(aktion: Aktion, erfolg?: string) {
    if (this.umleitung) {
      const r = await this.umleitung(aktion);
      if (r.text) this.hinweis(r.text, r.ok);
      return r;
    }
    const vorher = this.lage.a;
    const r = await this.schicke({ t: "aktion", aktion });
    if (r.ok && vorher) for (const f of this.zeugen) f(aktion, vorher);
    const text = r.text ?? erfolg;
    if (r.ok && text) this.hinweis(text);
    return r;
  }
  /** Gewünschtes Tempo am Spielabend, 0 = Pause */
  tempo = (stufe: number) => this.schicke({ t: "tempo", stufe });
  schreibe = (an: string | null, text: string) => this.schicke({ t: "chat", an, text });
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
