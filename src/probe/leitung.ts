/** Leitung im Browser: verhält sich wie der WebSocket zum Server, rechnet aber selbst. Für Soloversion und Einführung. */
import { spiel } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ausgang } from "../shared/nachrichten.ts";
import { Merker } from "../shared/teilsendung.ts";
import { type Sim, Spielfehler, type Zustand } from "../sim/index.ts";

declare const __BAU__: string;
const STUFEN = spiel.zeit.abendStufen;

export interface Spielstand {
  sim: Sim;
  z: Zustand;
}
/** Woher der Spielstand kommt und was mit ihm geschieht. Das Tempo gehört dazu, damit es eine neue Leitung übersteht. */
export interface Quelle {
  name: string;
  stand: Spielstand | null;
  stufe: number;
  lade: () => Promise<unknown>;
  /** Nach jeder Spielstunde und bei Pause. Ohne diese Funktion wird nichts gesichert. */
  sichere?: (pause: boolean) => void;
}
export const ich = (z: Zustand) => Object.keys(z.spieler)[0] as string;

export class Leitung {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  private uhr = 0;
  private merker = new Merker();
  private q: Quelle;
  constructor(q: Quelle) {
    this.q = q;
    q.lade().then(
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
    return !this.q.stand || this.q.stand.z.stunde >= this.q.stand.z.ende;
  }
  private stelleUhr() {
    clearTimeout(this.uhr);
    if (this.q.stufe && !this.vorbei && this.readyState === 1)
      this.uhr = window.setTimeout(() => this.takt(), 1000 / (STUFEN[this.q.stufe - 1] as number));
  }
  private takt() {
    if (!this.q.stand) return;
    // Im Hintergrund steht die Zeit, sonst wäre der Krieg beim Zurückkommen vorbei
    if (!document.hidden) {
      this.q.stand.sim.tick(this.q.stand.z);
      this.q.sichere?.(false);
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
    if (!this.q.stand) return;
    const { sim, z } = this.q.stand;
    const { stufe } = this.q;
    const id = ich(z);
    const ms = 1000 / (STUFEN[Math.max(0, stufe - 1)] as number);
    this.sende({
      t: "stand",
      ...this.merker.vergleiche(sim.viewFor(z, id)),
      server: {
        bau: __BAU__,
        partie: this.q.name,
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
    if (!this.q.stand) return;
    const { sim, z } = this.q.stand;
    const n = JSON.parse(roh) as { t: string; id: string; stufe: number; aktion: Aktion };
    let text: string | null = null;
    let ok = true;
    if (n.t === "tempo") {
      this.q.stufe = n.stufe;
      if (!n.stufe) this.q.sichere?.(true);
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
