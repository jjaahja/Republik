/** Der Stab für die Geheimdienste: führt für die KI und für alle, die es ihm überlassen. */
import { Spielfehler } from "./basis.ts";
import { menschlich } from "./diplomatie.ts";
import { abwehrplaetze, cyberangriff, gruendeNetz, netzeVon, plaetze } from "./dienste.ts";
import type { Lage } from "./lage.ts";

/** Einmal am Spieltag je Staat */
export function dienststab(l: Lage, s: number) {
  const { z } = l;
  const st = l.staat(s);
  if (st.kapituliert) return;
  const mensch = menschlich(l, s) && !st.vertretung;
  if (mensch && !st.dienststab) return;
  const eigene = netzeVon(l, s);
  // Einmal in der Woche genügt für neue Netze
  if ((Math.floor(z.stunde / 24) + s) % 7 === 0) {
    const wichtig = ziele(l, s);
    const fremd = eigene.find((x) => !wichtig.includes(x.in));
    // Wo es nichts mehr zu erfahren gibt, wird ein Platz frei, aber nur, wenn ein Gegner wartet
    const offen = wichtig.filter((x) => !eigene.some((y) => y.in === x));
    if (offen.length && l.verfeindet(s, offen[0] as number) && fremd && abwehrplaetze(l, s) < 1)
      z.netze = z.netze.filter((x) => x !== fremd);
    // Mindestens ein Platz bleibt für die Abwehr, sofern es mehr als einen gibt
    const frei = abwehrplaetze(l, s) - (plaetze(l, s) > 1 ? 1 : 0);
    if (frei > 0 && offen.length) gruendeNetz(l, s, offen[0] as number);
  }
  if (mensch || !l.imKrieg[s]) return;
  const greiftAn = z.armeen.some((a) => a.staat === s && a.los);
  for (const x of eigene) {
    if (!l.verfeindet(s, x.in) || x.staerke < l.r.c.dienste.cyberAb || x.bereit > z.stunde || !z.netze.includes(x)) continue;
    try {
      cyberangriff(l, s, x, greiftAn ? 1 : 0);
    } catch (e) {
      if (!(e instanceof Spielfehler)) throw e;
    }
  }
}
/** Gegner zuerst, dann wer droht, dann der größte Nachbar, mit dem uns nichts verbindet */
function ziele(l: Lage, s: number): number[] {
  const { z, r } = l;
  const da: number[] = [];
  const bip = (x: number) => r.k.staaten[x]?.bip ?? 0;
  if (l.imKrieg[s]) for (let x = 0; x < l.S; x++) if (l.verfeindet(s, x) && !l.staat(x).kapituliert) da.push(x);
  da.sort((a, b) => bip(b) - bip(a) || a - b);
  for (const u of z.ultimaten) if (u.an === s && !da.includes(u.von)) da.push(u.von);
  const nachbar = [...(r.see.nachbarstaaten[s] ?? [])]
    .filter((x) => !l.freund[s * l.S + x] && !l.staat(x).kapituliert && !da.includes(x))
    .sort((a, b) => bip(b) - bip(a) || a - b)[0];
  if (nachbar !== undefined) da.push(nachbar);
  return da;
}
