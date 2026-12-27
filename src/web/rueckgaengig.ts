/** Rückgängig und Wiederholen für alles, was den Plan ändert. Die Liste liegt nur im Browser und gilt für diese Sitzung. */
import { useSyncExternalStore } from "react";
import type { Aktion } from "../shared/aktionen.ts";
import type { Ansicht } from "../sim/index.ts";
import type { Lagebild } from "./frontlage.ts";
import { juengste, mitNummer, umkehr } from "./planung.ts";
import { welt } from "./welt.ts";

/** Was zusammen geschah, geht auch zusammen zurück */
interface Schritt {
  hin: Aktion[];
  zurueck: Aktion[];
}
interface Stand {
  zurueck: number;
  vor: number;
  /** Gerade wird etwas zurückgenommen oder wiederholt */
  laeuft: boolean;
}
const HOECHSTENS = 60;

class Planverlauf {
  stand: Stand = { zurueck: 0, vor: 0, laeuft: false };
  private davor: Schritt[] = [];
  private danach: Schritt[] = [];
  private offen: Schritt | null = null;
  private laeuft: "zurueck" | "vor" | null = null;
  /** Operationen, die zurückgenommen wurden. Beim Wiederholen bekommen sie eine neue Nummer. */
  private weg = new Set<number>();
  private hoerer = new Set<() => void>();

  abonniere = (f: () => void) => {
    this.hoerer.add(f);
    return () => void this.hoerer.delete(f);
  };
  private melde() {
    this.stand = { zurueck: this.davor.length, vor: this.danach.length, laeuft: this.laeuft !== null };
    for (const h of this.hoerer) h();
  }
  leere() {
    this.davor = [];
    this.danach = [];
    this.melde();
  }
  /** Nach jedem gelungenen Befehl */
  merke(s: Lagebild & { a: Ansicht }, aktion: Aktion) {
    if (this.laeuft === "zurueck") return;
    const u = umkehr(s, aktion);
    if (u === null) return;
    if (u === "sperre") return this.leere();
    const schritt = this.offen;
    if (schritt) {
      schritt.hin.push(aktion);
      schritt.zurueck.unshift(...u);
    } else this.davor = [...this.davor, { hin: [aktion], zurueck: u }].slice(-HOECHSTENS);
    if (!this.laeuft) this.danach = [];
    this.melde();
  }
  /** Mehrere Befehle, die ein einziger Schritt sind */
  async zusammen<X>(tu: () => Promise<X>): Promise<X> {
    if (this.offen) return tu();
    const schritt: Schritt = { hin: [], zurueck: [] };
    this.offen = schritt;
    try {
      return await tu();
    } finally {
      this.offen = null;
      if (schritt.hin.length) this.davor = [...this.davor, schritt].slice(-HOECHSTENS);
      this.melde();
    }
  }
  zurueck = () => this.fuehreAus("zurueck");
  vor = () => this.fuehreAus("vor");
  private async fuehreAus(was: "zurueck" | "vor") {
    const l = was === "zurueck" ? this.davor : this.danach;
    const x = l.at(-1);
    if (!x || this.laeuft || this.offen) return;
    this.laeuft = was;
    l.pop();
    this.melde();
    const alle = async () => {
      for (const aktion of was === "zurueck" ? x.zurueck : x.hin) {
        const { a } = welt.lage;
        if (!a) return false;
        if (aktion.typ === "operation.ende") this.weg.add(juengste(a));
        const nummer = "operation" in aktion ? aktion.operation : 0;
        const neu = this.weg.has(nummer) && !a.operationen[nummer] ? { ...aktion, operation: 0 } : aktion;
        const kommt = welt.naechsterStand();
        if (!(await welt.tu(mitNummer(a, [neu as Aktion])[0] as Aktion)).ok) return false;
        // Die Nummer einer neuen Operation und der nächste Rückweg stehen erst in der neuen Ansicht
        if (was === "vor" || neu.typ.startsWith("operation.")) await kommt;
      }
      return true;
    };
    try {
      // Beim Wiederholen entsteht der Rückweg neu, denn die Lage kann inzwischen eine andere sein
      const ok = was === "vor" ? await this.zusammen(alle) : await alle();
      if (ok && was === "zurueck") this.danach.push(x);
      if (ok) welt.hinweis(was === "zurueck" ? "Zurückgenommen." : "Wiederholt.");
    } finally {
      this.laeuft = null;
      this.melde();
    }
  }
}
export const planverlauf = new Planverlauf();
export const usePlanverlauf = () => useSyncExternalStore(planverlauf.abonniere, () => planverlauf.stand);
/** Schickt mehrere Befehle als einen Schritt. Hält beim ersten Fehler an. */
export const alsEins = (l: readonly Aktion[], text?: string) =>
  planverlauf.zusammen(async () => {
    for (const x of l) if (!(await welt.tu(x, text)).ok) return false;
    return true;
  });
