/** Punkte: Was hat ein Staat aus seiner Ausgangslage gemacht? 100 = unverändert. */
import type { Lage } from "./lage.ts";

export interface Stand {
  staat: number;
  /** Wirtschaft und Einwohner im beherrschten Gebiet gegenüber dem Start, 1 = unverändert */
  wirtschaft: number;
  einwohner: number;
  zellen: number;
  punkte: number;
  kapituliert: boolean;
}
/** `mitVerlusten` nur für den eigenen Staat oder nach dem Ende, sonst verriete die Tabelle fremde Verluste. */
export function werte(l: Lage, staat: number, mitVerlusten: boolean): Stand {
  const { startWert, startBev, c } = l.r;
  const jetzt = l.zaehlung();
  const s = l.staat(staat);
  const wirtschaft = (jetzt.wert[staat] as number) / Math.max(1, startWert[staat] as number);
  const einwohner = (jetzt.bev[staat] as number) / Math.max(1, startBev[staat] as number);
  const verlust = mitVerlusten ? (c.wertung.verlustGewicht * s.gefallen) / Math.max(1000, s.anfangstruppe) : 0;
  return {
    staat,
    wirtschaft: Math.round(wirtschaft * 1000) / 1000,
    einwohner: Math.round(einwohner * 1000) / 1000,
    zellen: jetzt.zellen[staat] as number,
    // Einen Atomkrieg gewinnt niemand
    punkte: s.kapituliert || l.z.ausgang ? 0 : Math.max(0, Math.round((wirtschaft + einwohner) * 500 - verlust * 10) / 10),
    kapituliert: s.kapituliert,
  };
}
