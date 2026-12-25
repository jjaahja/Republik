/** Kriege, Bündnisse und Waffenruhen. */
import { verliere } from "./fernwaffen.ts";
import { Spielfehler } from "./basis.ts";
import { heimat } from "./front.ts";
import { type Lage, OFFEN } from "./lage.ts";
import { streiche } from "./operation.ts";
import { streicheFlotte } from "./see.ts";
import { pruefeVertrag, vollziehe } from "./frieden.ts";
import { AUF_SEE, type Angebot, type Bund, type Krieg } from "./zustand.ts";

export const paar = (a: number, b: number, x: number, y: number) => (a === x && b === y) || (a === y && b === x);

export const paktVon = (l: Lage, a: number, b: number) => l.z.pakte.find((p) => paar(p[0], p[1], a, b));
/** Allianz, der beide angehören */
export const bundVon = (l: Lage, a: number, b: number) => l.z.buende.find((x) => x.mitglieder.includes(a) && x.mitglieder.includes(b));
export const verbuendet = (l: Lage, a: number, b: number) => a !== b && (!!paktVon(l, a, b) || !!bundVon(l, a, b));
/** Alle, die beistehen müssen: aus Pakten und Allianzen */
export const partner = (l: Lage, a: number): number[] => {
  const m = new Set(l.z.pakte.filter((p) => p[0] === a || p[1] === a).map((p) => (p[0] === a ? p[1] : p[0])));
  for (const b of l.z.buende) if (b.mitglieder.includes(a)) for (const x of b.mitglieder) if (x !== a) m.add(x);
  return [...m].sort((x, y) => x - y);
};
export const neutralBis = (l: Lage, s: number) => l.z.neutral.find((x) => x[0] === s)?.[1] ?? 0;
/** Wer sich zur Neutralität verpflichtet hat, darf kein Bündnis eingehen */
export function pruefeNeutral(l: Lage, ...wer: number[]) {
  for (const s of wer) {
    const bis = neutralBis(l, s);
    if (bis > l.z.stunde)
      throw new Spielfehler(`${l.name(s)} hat sich zur Neutralität verpflichtet, noch ${Math.ceil((bis - l.z.stunde) / 24)} Tage.`);
  }
}
/** Löst alle Pakte und Mitgliedschaften eines Staats sofort */
export function streicheBuendnisse(l: Lage, s: number) {
  const { z } = l;
  z.pakte = z.pakte.filter((p) => p[0] !== s && p[1] !== s);
  z.antraege = z.antraege.filter((x) => x.staat !== s);
  const da = z.buende.filter((b) => b.mitglieder.includes(s));
  for (const b of da) verlasse(l, b, s);
  z.buende = z.buende.filter((b) => b.mitglieder.length > 1 || !da.includes(b));
}
function verlasse(l: Lage, b: Bund, s: number) {
  b.mitglieder = b.mitglieder.filter((x) => x !== s);
  b.austritt = b.austritt.filter((x) => x[0] !== s);
  for (const x of l.z.antraege) {
    x.ja = x.ja.filter((y) => x.bund !== b.id || y !== s);
    x.nein = x.nein.filter((y) => x.bund !== b.id || y !== s);
  }
  if (b.mitglieder.length < 2) {
    l.z.antraege = l.z.antraege.filter((x) => x.bund !== b.id);
    l.z.angebote = l.z.angebote.filter((x) => x.bund !== b.id);
  }
}
export const kriegGegen = (l: Lage, a: number, b: number) =>
  l.z.kriege.find((w) => (w.a.includes(a) && w.b.includes(b)) || (w.b.includes(a) && w.a.includes(b)));
export const ruheBis = (l: Lage, a: number, b: number) => l.z.ruhe.find((r) => paar(r[0], r[1], a, b))?.[2] ?? 0;

/** Hat ein Mensch diesen Staat übernommen? Anders als `vonHand` auch dann, wenn die KI ihn gerade vertritt. */
export function menschlich(l: Lage, s: number): boolean {
  const id = l.r.k.staaten[s]?.id;
  return Object.values(l.z.spieler).some((x) => x.staat === id);
}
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
  const bund = bundVon(l, von, an);
  if (bund) throw new Spielfehler(`Ihr gehört beide zur Allianz „${bund.name}“.`);
  if (l.freund[von * l.S + an]) throw new Spielfehler(`Ihr kämpft auf derselben Seite wie ${l.name(an)}.`);
  const r = ruheBis(l, von, an);
  if (r > l.z.stunde) throw new Spielfehler(`Die Waffenruhe mit ${l.name(an)} gilt noch ${Math.ceil((r - l.z.stunde) / 24)} Tage.`);
}

function beginne(l: Lage, von: number, an: number) {
  const w: Krieg = { id: ++l.z.zaehler, seit: l.z.stunde, angreifer: von, verteidiger: an, a: [von], b: [an], bewegung: 0 };
  l.z.kriege.push(w);
  l.beziehungen();
  // Beistand: Wer mit dem Angegriffenen einen Pakt hat, zieht mit. Wer auch mit dem Angreifer einen hat, hält sich heraus.
  const helfer = partner(l, an).filter((x) => !verbuendet(l, x, von) && x !== von && !l.staat(x).kapituliert && !l.freund[x * l.S + von]);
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
  if (!freunde.some((x) => verbuendet(l, wer, x))) throw new Spielfehler("Beistehen könnt ihr nur Verbündeten.");
  for (const g of gegner) {
    if (verbuendet(l, wer, g)) throw new Spielfehler(`Auf der anderen Seite steht euer Verbündeter ${l.name(g)}.`);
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
export function beendeKrieg(l: Lage, w: Krieg, grund: string, ruheTage = l.r.c.diplomatie.ruheTage) {
  const bis = l.z.stunde + ruheTage * 24;
  for (const x of w.a)
    for (const y of w.b) {
      l.z.ruhe = l.z.ruhe.filter((r) => !paar(r[0], r[1], x, y));
      l.z.ruhe.push([x, y, bis]);
    }
  l.z.kriege = l.z.kriege.filter((x) => x !== w);
  l.z.angebote = l.z.angebote.filter((g) => !((w.a.includes(g.von) && w.b.includes(g.an)) || (w.b.includes(g.von) && w.a.includes(g.an))));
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
  if (g.art === "frieden") {
    if (!g.vertrag) return;
    pruefeVertrag(l, g.von, g.an, g.vertrag);
    vollziehe(l, g.von, g.an, g.vertrag);
    return;
  }
  if (l.verfeindet(g.von, g.an)) return;
  if (g.art === "bund") {
    const b = z.buende.find((x) => x.id === g.bund);
    if (b?.mitglieder.includes(g.von)) beantrage(l, b, g.an, g.von);
    return;
  }
  if (g.art === "pakt") {
    pruefeNeutral(l, g.von, g.an);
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

/** Ein Staat will in eine Allianz. Wer ihn eingeladen hat, stimmt schon dafür. */
export function beantrage(l: Lage, b: Bund, s: number, fuer = -1) {
  const { z } = l;
  if (b.mitglieder.includes(s)) throw new Spielfehler(`${l.name(s)} gehört schon zu „${b.name}“.`);
  if (z.antraege.some((x) => x.bund === b.id && x.staat === s)) throw new Spielfehler("Über diesen Beitritt wird schon abgestimmt.");
  pruefeNeutral(l, s);
  if (z.buende.filter((x) => x.mitglieder.includes(s)).length >= l.r.c.diplomatie.buendeJeStaat)
    throw new Spielfehler("Mehr Allianzen kann ein Staat nicht angehören.");
  for (const m of b.mitglieder) if (l.verfeindet(s, m)) throw new Spielfehler(`${l.name(s)} ist im Krieg mit dem Mitglied ${l.name(m)}.`);
  const ja = fuer < 0 ? [] : [fuer];
  z.antraege.push({ id: ++z.zaehler, bund: b.id, staat: s, bis: z.stunde + l.r.c.diplomatie.abstimmungStunden, ja, nein: [] });
  for (const m of b.mitglieder) if (m !== fuer) l.melde(m, "diplomatie", `${l.name(s)} möchte „${b.name}“ beitreten. Ihr könnt abstimmen.`);
}
/** Stimmen aus, wenn alle abgestimmt haben oder die Frist um ist */
function zaehleAus(l: Lage) {
  const { z } = l;
  for (const x of [...z.antraege]) {
    const b = z.buende.find((y) => y.id === x.bund);
    if (b && x.bis > z.stunde && x.ja.length + x.nein.length < b.mitglieder.length) continue;
    z.antraege = z.antraege.filter((y) => y !== x);
    if (!b) continue;
    const feind = b.mitglieder.some((m) => l.verfeindet(m, x.staat));
    const gut = !feind && neutralBis(l, x.staat) <= z.stunde && x.ja.length > 0;
    if (gut && x.ja.length >= (x.ja.length + x.nein.length) * l.r.c.diplomatie.beitrittMehrheit - 1e-9) {
      b.mitglieder = [...b.mitglieder, x.staat].sort((p, q) => p - q);
      l.beziehungen();
      verkuende(l, `${l.name(x.staat)} tritt der Allianz „${b.name}“ bei.`, [x.staat, ...b.mitglieder]);
    } else
      for (const m of [x.staat, ...b.mitglieder]) l.melde(m, "diplomatie", `Die Allianz „${b.name}“ nimmt ${l.name(x.staat)} nicht auf.`);
  }
}
/** Stündlich: Fristen */
export function fristen(l: Lage) {
  const { z } = l;
  if (z.antraege.length) zaehleAus(l);
  if (z.reparationen.some((x) => x[3] <= z.stunde || l.verfeindet(x[0], x[1])))
    z.reparationen = z.reparationen.filter((x) => x[3] > z.stunde && !l.verfeindet(x[0], x[1]));
  if (z.neutral.some((x) => x[1] <= z.stunde)) z.neutral = z.neutral.filter((x) => x[1] > z.stunde);
  if (z.buende.some((b) => b.austritt.some((x) => x[1] <= z.stunde))) {
    const fort = new Set<Bund>();
    for (const b of z.buende)
      for (const [s, bis] of b.austritt) {
        if (bis > z.stunde) continue;
        fort.add(b);
        const alle = b.mitglieder;
        verlasse(l, b, s);
        verkuende(l, `${l.name(s)} gehört nicht mehr zur Allianz „${b.name}“.`, [s, ...alle]);
      }
    z.buende = z.buende.filter((b) => b.mitglieder.length > 0 && (b.mitglieder.length > 1 || !fort.has(b)));
    l.beziehungen();
    holeHeim(l);
  }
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
  l.landVeraltet();
  streicheBuendnisse(l, s);
  z.reparationen = z.reparationen.filter((x) => x[0] !== s && x[1] !== s);
  z.neutral = z.neutral.filter((x) => x[0] !== s);
  z.durchmarsch = z.durchmarsch.filter((p) => p[0] !== s && p[1] !== s);
  z.ultimaten = z.ultimaten.filter((u) => u.von !== s && u.an !== s);
  z.angebote = z.angebote.filter((u) => u.von !== s && u.an !== s);
  z.netze = z.netze.filter((x) => x.staat !== s && x.in !== s);
  z.drohungen = z.drohungen.filter((x) => x.von !== s && x.an !== s);
  z.vergeltung = z.vergeltung.filter((x) => x.von !== s && x.an !== s);
  l.staat(s).sprengkoepfe = 0;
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
