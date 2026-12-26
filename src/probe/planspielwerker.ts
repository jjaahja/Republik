/** Eigener Faden für das Planspiel, damit Karte und Tafeln flüssig bleiben */
import type { Auftrag } from "../web/planspiel.ts";
import { rechne } from "./planspielwerk.ts";

self.onmessage = (e: MessageEvent<Auftrag>) => {
  for (const nr of e.data.laeufe) {
    const g = rechne(e.data, nr);
    for (;;) {
      const r = g.next();
      if (!r.done) continue;
      self.postMessage(r.value);
      break;
    }
  }
};
