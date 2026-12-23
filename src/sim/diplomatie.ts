/** Kriege, Bündnisse und Waffenruhen. */
import { verliere } from "./fernwaffen.ts";
import { Spielfehler } from "./basis.ts";
import { heimat } from "./front.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { streiche } from "./operation.ts";
import { streicheFlotte } from "./see.ts";
import { AUF_SEE, type Angebot, type Krieg } from "./zustand.ts";

const paar = (a: number, b: number, x: number, y: number) => (a === x && b === y) || (a === y && b === x);

export const paktVon = (l: Lage, a: number, b: number) => l.z.pakte.find((p) => paar(p[0], p[1], a, b));
export const partner = (l: Lage, a: number) => l.z.pakte.filter((p) => p[0] === a || p[1] === a).map((p) => (p[0] === a ? p[1] : p[0]));
export const kriegGegen = (l: Lage, a: number, b: number) =>
  l.z.kriege.find((w) => (w.a.includes(a) && w.b.includes(b)) || (w.b.includes(a) && w.a.includes(b)));
export const ruheBis = (l: Lage, a: number, b: number) => l.z.ruhe.find((r) => paar(r[0], r[1], a, b))?.[2] ?? 0;

/** Nachricht an alle Staaten, die von Spielern geführt werden, und an die Beteiligten */
export function verkuende(l: Lage, text: string, beteiligte: number[]) {
  const an = new Set(beteiligte);
  for (const s of Object.values(l.z.spieler)) {
    const n = s.staat ? l.r.nr.get(s.staat) : undefined;
    if (n !== undefined) an.add(n);
  }
  for (const x of [...an].sort((a, b) => a - b)) l.melde(x, "diplomatie", text, l.r.k.staaten[beteiligte[0] ?? 0]?.haupt ?? -1);
}

export function pruefeKriegsgrund(l: Lage, von: number, an: number) {
  if (von === an) throw new Spielfehler("Gegen den eigenen Staat geht das nicht.");
  if (l.staat(an).kapituliert) throw new Spielfehler(`${l.name(an)} hat schon kapituliert.`);
  if (l.verfeindet(von, an)) throw new Spielfehler(`Ihr seid mit ${l.name(an)} schon im Krieg.`);
  if (paktVon(l, von, an)) throw new Spielfehler(`Mit ${l.name(an)} besteht ein Bündnis. Es muss erst gekündigt und ausgelaufen sein.`);
  if (l.freund[von * l.S + an]) throw new Spielfehler(`Ihr kämpft auf derselben Seite wie ${l.name(an)}.`);
  const r = ruheBis(l, von, an);
  if (r > l.z.stunde) throw new Spielfehler(`Die Waffenruhe mit ${l.name(an)} gilt noch ${Math.ceil((r - l.z.stunde) / 24)} Tage.`);
}

function beginne(l: Lage, von: number, an: number) {
  const w: Krieg = { id: ++l.z.zaehler, seit: l.z.stunde, angreifer: von, verteidiger: an, a: [von], b: [an], bewegung: 0 };
  l.z.kriege.push(w);
  l.beziehungen();
  // Beistand: Wer mit dem Angegriffenen einen Pakt hat, zieht mit. Wer auch mit dem Angreifer einen hat, hält sich heraus.
  const helfer = partner(l, an).filter((x) => !paktVon(l, x, von) && x !== von && !l.staat(x).kapituliert && !l.freund[x * l.S + von]);
  for (const x of helfer) w.b.push(x);
  l.beziehungen();
  l.frontVeraltet();
  const mit = helfer.length ? ` Beistand leisten: ${aufzaehlung(helfer.map((x) => l.name(x)))}.` : "";
  verkuende(l, `Krieg: ${l.name(von)} greift ${l.name(an)} an.${mit}`, [an, von, ...helfer]);
}
export const aufzaehlung = (t: string[], hoechstens = 6) => {
  if (t.length > hoechstens) return `${t.slice(0, hoechstens - 1).join(", ")} und ${t.length - hoechstens + 1} weitere`;
  return t.length < 2 ? (t[0] ?? "") : `${t.slice(0, -1).join(", ")} und ${t.at(-1)}`;
};

export function trittBei(l: Lage, wer: number, w: Krieg, seite: "a" | "b") {
  const freunde = w[seite];
  const gegner = w[seite === "a" ? "b" : "a"];
  if (w.a.includes(wer) || w.b.includes(wer)) throw new Spielfehler("Ihr seid schon an diesem Krieg beteiligt.");
  if (!freunde.some((x) => paktVon(l, wer, x))) throw new Spielfehler("Beistehen könnt ihr nur Verbündeten.");
  for (const g of gegner) {
    if (paktVon(l, wer, g)) throw new Spielfehler(`Auf der anderen Seite steht euer Verbündeter ${l.name(g)}.`);
    if (ruheBis(l, wer, g) > l.z.stunde) throw new Spielfehler(`Mit ${l.name(g)} gilt noch eine Waffenruhe.`);
  }
  freunde.push(wer);
  l.beziehungen();
  l.frontVeraltet();
  verkuende(l, `${l.name(wer)} tritt in den Krieg ein, an der Seite von ${l.name(freunde[0] as number)}.`, [wer, ...w.a, ...w.b]);
}

/** Truppen, die nach Kriegsende auf fremdem Boden stehen, kehren heim. */
export function holeHeim(l: Lage) {
  for (let nr = 0; nr < l.z.brigaden.length; nr++) {
    const b = l.z.brigaden[nr];
    if (!b || b.lage === AUF_SEE || l.tot.has(b) || l.darf(b.staat, b.ort) === OFFEN) continue;
    const h = heimat(l, b.staat, b.ort);
    if (h < 0) {
      l.vernichte(nr);
      continue;
    }
    l.nimm(nr);
    b.lage = AUF_SEE;
    b.fort = l.r.c.diplomatie.rueckkehrStunden;
    b.ort = h;
    b.weg = [];
    b.posten = -1;
    b.grab = 0;
  }
}
export function beendeKrieg(l: Lage, w: Krieg, grund: string) {
  const bis = l.z.stunde + l.r.c.diplomatie.ruheTage * 24;
  for (const x of w.a)
    for (const y of w.b) {
      l.z.ruhe = l.z.ruhe.filter((r) => !paar(r[0], r[1], x, y));
      l.z.ruhe.push([x, y, bis]);
    }
  l.z.kriege = l.z.kriege.filter((x) => x !== w);
  l.beziehungen();
  l.frontVeraltet();
  for (const a of l.z.armeen) if (w.a.includes(a.staat) || w.b.includes(a.staat)) streiche(a);
  holeHeim(l);
  verkuende(l, grund, [...w.a, ...w.b]);
}

export function schliesse(l: Lage, g: Angebot) {
  const { z } = l;
  z.angebote = z.angebote.filter((x) => x.id !== g.id);
  if (g.art === "waffenruhe") {
    const w = kriegGegen(l, g.von, g.an);
    if (w)
      beendeKrieg(l, w, `Waffenruhe zwischen ${l.name(w.angreifer)} und ${l.name(w.verteidiger)}. Die Front wird zur Demarkationslinie.`);
    return;
  }
  if (l.verfeindet(g.von, g.an)) return;
  if (g.art === "pakt") {
    const p = paktVon(l, g.von, g.an);
    if (p) p[2] = 0;
    else z.pakte.push([g.von, g.an, 0]);
    verkuende(l, `${l.name(g.von)} und ${l.name(g.an)} schließen ein Verteidigungsbündnis.`, [g.von, g.an]);
  } else {
    // Wer annimmt, öffnet sein Land
    if (!z.durchmarsch.some(([x, y]) => x === g.an && y === g.von)) z.durchmarsch.push([g.an, g.von]);
    l.melde(g.von, "diplomatie", `${l.name(g.an)} erlaubt euren Truppen den Durchmarsch.`);
    l.melde(g.an, "diplomatie", `${l.name(g.von)} darf jetzt durch euer Land marschieren.`);
  }
  l.beziehungen();
}

/** Stündlich: Fristen */
export function fristen(l: Lage) {
  const { z } = l;
  for (const u of z.ultimaten.filter((x) => x.ab <= z.stunde)) {
    z.ultimaten.splice(z.ultimaten.indexOf(u), 1);
    try {
      pruefeKriegsgrund(l, u.von, u.an);
    } catch (e) {
      if (e instanceof Spielfehler) continue;
      throw e;
    }
    beginne(l, u.von, u.an);
  }
  if (z.angebote.some((x) => x.bis <= z.stunde)) z.angebote = z.angebote.filter((x) => x.bis > z.stunde);
  if (z.pakte.some((p) => p[2] && p[2] <= z.stunde)) {
    for (const p of z.pakte)
      if (p[2] && p[2] <= z.stunde) verkuende(l, `Das Bündnis zwischen ${l.name(p[0])} und ${l.name(p[1])} ist ausgelaufen.`, [p[0], p[1]]);
    z.pakte = z.pakte.filter((p) => !p[2] || p[2] > z.stunde);
    l.beziehungen();
    holeHeim(l);
  }
}

/** Täglich: Hauptstadt und der größte Teil der Menschen verloren? Dann gibt ein Staat auf. */
export function kapitulationen(l: Lage) {
  const { z } = l;
  z.ruhe = z.ruhe.filter((r) => r[2] > z.stunde);
  for (const w of z.kriege) w.bewegung = Math.round(w.bewegung * 9000) / 10000;
  for (let s = 0; s < l.S; s++) {
    if (!l.imKrieg[s] || l.staat(s).kapituliert) continue;
    const haupt = l.r.k.staaten[s]?.haupt ?? -1;
    if (haupt < 0 || z.besitz[haupt] === s) continue;
    const rest = (l.zaehlung().bev[s] as number) / Math.max(1, l.r.startBev[s] as number);
    if (rest > 1 - l.r.c.kampf.kapitulationAnteil) continue;
    kapituliere(l, s, z.besitz[haupt] as number);
  }
}
function kapituliere(l: Lage, s: number, sieger: number) {
  const { z } = l;
  l.staat(s).kapituliert = true;
  for (let nr = 0; nr < z.brigaden.length; nr++) if (z.brigaden[nr]?.staat === s) l.vernichte(nr);
  z.armeen = z.armeen.filter((a) => a.staat !== s);
  for (const g of z.geschwader) if (g.staat === s) verliere(l, s, g.art, g.zahl + g.kaputt);
  for (const x of z.stellungen) if (x.staat === s) verliere(l, s, x.art, x.zahl);
  for (const f of z.flotten) if (f.staat === s) streicheFlotte(l, f);
  z.flotten = z.flotten.filter((f) => f.staat !== s);
  z.koepfe = z.koepfe.filter((x) => x[0] !== s);
  z.geschwader = z.geschwader.filter((g) => g.staat !== s);
  z.stellungen = z.stellungen.filter((x) => x.staat !== s);
  for (let i = 0; i < z.besitz.length; i++) if (z.besitz[i] === s) z.besitz[i] = sieger;
  z.pakte = z.pakte.filter((p) => p[0] !== s && p[1] !== s);
  z.durchmarsch = z.durchmarsch.filter((p) => p[0] !== s && p[1] !== s);
  z.ultimaten = z.ultimaten.filter((u) => u.von !== s && u.an !== s);
  z.angebote = z.angebote.filter((u) => u.von !== s && u.an !== s);
  verkuende(l, `${l.name(s)} kapituliert vor ${l.name(sieger)}.`, [s, sieger]);
  for (const w of [...z.kriege]) {
    const seite = w.a.includes(s) ? "a" : w.b.includes(s) ? "b" : null;
    if (!seite) continue;
    w[seite] = w[seite].filter((x) => x !== s);
    const erster = w[seite][0];
    if (erster === undefined) z.kriege = z.kriege.filter((x) => x !== w);
    else if (seite === "a") w.angreifer = erster;
    else w.verteidiger = erster;
  }
  l.beziehungen();
  l.frontVeraltet();
  holeHeim(l);
}
