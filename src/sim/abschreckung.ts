/**
 * Eskalationsleiter und Atomwaffen. Ein Einsatz ist erst nach allen Stufen davor möglich. Der erste Schlag beendet die Partie
 * nicht, der Gegenschlag beendet sie für alle ohne Sieger. Nichts hier benutzt den Zufall des Spielstands.
 */
import { BEDINGUNGEN, SPRENGKOEPFE, STUFEN } from "../shared/atommaechte.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { Spielfehler } from "./basis.ts";
import { menschlich, partner, streicheBuendnisse, verkuende } from "./diplomatie.ts";
import { istZiel } from "./fernwaffen.ts";
import type { Lage, Rahmen } from "./lage.ts";
import { AUF_SEE, type Drohung, Z_ABWEHR, Z_RAFFINERIE, type Zustand } from "./zustand.ts";

export const WARNUNG = 1;
export const LETZTE = 3;
export const EINSATZ = 4;

export const eskalationVorgaben = (r: Rahmen, s: number, atom: boolean) => ({
  dienststab: true,
  satelliten: 100,
  satBereit: 0,
  sprengkoepfe: atom ? (SPRENGKOEPFE[r.k.staaten[s]?.id ?? ""] ?? 0) : 0,
});
export const leereEskalation = (
  atom: boolean,
): Pick<
  Zustand,
  "atom" | "netze" | "enttarnt" | "stoerungen" | "drohungen" | "vergeltung" | "atomschlaege" | "verwuestet" | "ausgang"
> => ({
  atom,
  netze: [],
  enttarnt: [],
  stoerungen: [],
  drohungen: [],
  vergeltung: [],
  atomschlaege: [],
  verwuestet: [],
  ausgang: "",
});
/** Vor Version 9 gab es keine Atomwaffen. In laufende Partien kommen sie nicht nachträglich, dem hat niemand zugestimmt. */
export function hebeEskalation(r: Rahmen, z: Zustand) {
  Object.assign(z, leereEskalation(false));
  z.staaten.forEach((st, s) => {
    Object.assign(st, eskalationVorgaben(r, s, false));
  });
}

export const atommacht = (l: Lage, s: number) => l.z.atom && l.staat(s).sprengkoepfe > 0 && !l.staat(s).kapituliert;
export const drohungVon = (l: Lage, von: number, an: number) => l.z.drohungen.find((x) => x.von === von && x.an === an);
/**
 * Glaubt die KI einer letzten Warnung? Nur wenn der Drohende seine Hauptstadt oder einen spürbaren Teil seines Landes verloren
 * oder schon einmal zugeschlagen hat. Sonst ließe sich mit leeren Drohungen jeder Krieg gewinnen.
 */
export function glaubhaft(l: Lage, von: number): boolean {
  if (l.z.atomschlaege.some((x) => x[2] === von)) return true;
  const haupt = l.r.k.staaten[von]?.haupt ?? -1;
  const rest = (l.zaehlung().bev[von] as number) / Math.max(1, l.r.startBev[von] as number);
  return (haupt >= 0 && l.z.besitz[haupt] !== von) || rest < 1 - l.r.c.abschreckung.kiVerlust;
}
/** Richtet jemand eine glaubhafte letzte Warnung an diesen Staat oder seine Seite? Liefert, wer droht, sonst -1. */
export function gewarnt(l: Lage, s: number): number {
  for (const x of l.z.drohungen)
    if (x.stufe >= LETZTE && l.verfeindet(s, x.von) && (x.an === s || l.freund[s * l.S + x.an]) && glaubhaft(l, x.von)) return x.von;
  return -1;
}
/** Hat die Gegenseite getan, was verlangt war? */
export function erfuellt(l: Lage, x: Drohung): boolean {
  if (!l.verfeindet(x.von, x.an)) return true;
  const { z } = l;
  const dort = (i: number) => l.verfeindet(x.von, z.besitz[i] as number);
  if (x.bedingung === 1) {
    for (let i = 0; i < z.besitz.length; i++) if (z.recht[i] === x.von && z.besitz[i] !== x.von && dort(i)) return false;
    return true;
  }
  if (x.bedingung === 2) {
    const ab = z.stunde - l.r.c.abschreckung.ruheStunden;
    return !l.frisch().some((b) => b[1] > ab && b[2] === x.von && dort(b[0]));
  }
  return false;
}
/** Eine Stufe höher. Prüft alles, bevor es etwas ändert. */
export function hoch(l: Lage, von: number, an: number, bedingung: number): Drohung {
  const { z } = l;
  const c = l.r.c.abschreckung;
  if (!z.atom) throw new Spielfehler("In dieser Partie gibt es keine Atomwaffen.");
  if (!atommacht(l, von)) throw new Spielfehler("Euer Staat hat keine Atomwaffen.");
  if (an >= l.S || an === von || l.staat(an).kapituliert) throw new Spielfehler("Diesem Staat könnt ihr nicht drohen.");
  if (l.freund[von * l.S + an]) throw new Spielfehler("Verbündeten droht ihr nicht.");
  let x = drohungVon(l, von, an);
  if (x && x.stufe >= LETZTE) throw new Spielfehler("Höher geht es nur noch mit dem Einsatz.");
  if (x && x.ab > z.stunde) throw new Spielfehler(`Die nächste Stufe geht erst in ${x.ab - z.stunde} Stunden.`);
  if (!x) z.drohungen = [...z.drohungen, (x = { von, an, stufe: 0, bedingung, seit: z.stunde, ab: 0 })];
  x.stufe++;
  x.bedingung = bedingung;
  x.seit = z.stunde;
  x.ab = z.stunde + (c.stufenStunden[x.stufe - 1] as number);
  verkuende(l, `${STUFEN[x.stufe]}: ${l.name(von)} droht ${l.name(an)}. „${BEDINGUNGEN[bedingung]}.“`, [von, an]);
  return x;
}
export function zurueck(l: Lage, von: number, an: number) {
  const { z } = l;
  const x = drohungVon(l, von, an);
  if (!x) throw new Spielfehler("Diese Drohung gibt es nicht mehr.");
  x.stufe = Math.min(x.stufe, LETZTE + 1) - 1;
  x.seit = z.stunde;
  x.ab = z.stunde + (l.r.c.abschreckung.stufenStunden[Math.max(0, x.stufe - 1)] as number);
  if (x.stufe <= 0) z.drohungen = z.drohungen.filter((y) => y !== x);
  verkuende(l, `Entspannung: ${l.name(von)} geht gegenüber ${l.name(an)} zurück auf „${STUFEN[Math.max(0, x.stufe)]}“.`, [von, an]);
}
/** Warum ein Einsatz gerade nicht geht. Leer heißt: Er ginge. */
export function hindernis(l: Lage, von: number, an: number, ziel: number): string {
  const { z } = l;
  if (!z.atom) return "In dieser Partie gibt es keine Atomwaffen.";
  if (!atommacht(l, von)) return "Euer Staat hat keine Atomwaffen.";
  if (!l.verfeindet(von, an)) return `Mit ${l.name(an)} seid ihr nicht im Krieg.`;
  const x = drohungVon(l, von, an);
  if (!x || x.stufe < LETZTE) return "Vor einem Einsatz stehen Warnung, Bereitschaft und letzte Warnung.";
  if (x.ab > z.stunde) return `Die Frist läuft noch ${x.ab - z.stunde} Stunden.`;
  if (erfuellt(l, x)) return "Eure Bedingung ist erfüllt.";
  if (!l.r.istDepot[ziel] || z.besitz[ziel] !== an) return `Das Ziel muss eine Stadt sein, die ${l.name(an)} hält.`;
  return "";
}

/** Verwüstet eine Stadt und ihre Umgebung */
function verwueste(l: Lage, ziel: number) {
  const { z, r } = l;
  const c = r.c.abschreckung;
  const orte = [ziel];
  for (let e = ziel * 6; e < ziel * 6 + 6; e++) if ((r.k.nachbarn[e] as number) < r.k.n) orte.push(r.k.nachbarn[e] as number);
  orte.forEach((i, j) => {
    const x = z.schaeden[i] ?? [0, 0, 0, 0];
    while (x.length <= Z_RAFFINERIE) x.push(0);
    for (let art = 0; art <= Z_RAFFINERIE; art++) if (art !== Z_ABWEHR && istZiel(l, i, art)) x[art] = 100;
    if (x.some((y) => y > 0)) z.schaeden[i] = x;
    z.bau[i] = 0;
    for (let nr = l.kopf[i] as number; nr >= 0; ) {
      const b = z.brigaden[nr];
      const naechste = l.naechste[nr] as number;
      if (b && b.lage !== AUF_SEE) {
        if (j === 0) l.vernichte(nr);
        else b.orga = Math.min(b.orga, c.orgaDanach);
      }
      nr = naechste;
    }
  });
  if (!z.verwuestet.includes(ziel)) z.verwuestet = [...z.verwuestet, ziel];
}
/** Der erste Schlag. Danach steht der Angreifer fast allein da, und Vergeltung droht. */
export function schlage(l: Lage, von: number, an: number, ziel: number) {
  const { z } = l;
  const c = l.r.c.abschreckung;
  const grund = hindernis(l, von, an, ziel);
  if (grund) throw new Spielfehler(grund);
  const ort = l.r.netz.ortsname(ziel);
  // Vor dem Bruch der Verträge feststellen, wer unter wessen Schirm steht
  const raecher = [an, ...partner(l, an)].filter((x) => x !== von && x < l.S && !l.freund[von * l.S + x]);
  const st = l.staat(von);
  st.sprengkoepfe--;
  const opfer = l.staat(an);
  // Kein Erstschlag erwischt alles: U-Boote und verlegte Raketen bleiben
  if (opfer.sprengkoepfe) opfer.sprengkoepfe = Math.max(1, Math.round(opfer.sprengkoepfe * c.ueberlebt));
  const x = drohungVon(l, von, an) as Drohung;
  x.stufe = EINSATZ;
  x.seit = z.stunde;
  x.ab = z.stunde + c.pauseStunden;
  z.atomschlaege = [...z.atomschlaege, [ziel, z.stunde, von, an]];
  verwueste(l, ziel);
  verkuende(l, `Atomschlag: ${l.name(von)} zerstört ${ort}.`, [von, an]);

  st.rueckhalt = Math.max(0, st.rueckhalt - c.rueckhaltVerlust);
  const bricht: number[] = [];
  for (let s = 0; s < l.S; s++) if (s !== von && !l.staat(s).kapituliert && !menschlich(l, s)) bricht.push(s);
  const weg = new Set(bricht);
  z.sanktionen = [
    ...z.sanktionen.filter((y) => y[1] !== von || !weg.has(y[0])),
    // Nicht vom Stab verhängt: Diese Sperren hebt später niemand von selbst auf
    ...bricht.map((s): [number, number, number, number] => [s, von, 2, 0]),
  ];
  streicheBuendnisse(l, von);
  z.durchmarsch = z.durchmarsch.filter((p) => p[0] === von || p[1] !== von || !weg.has(p[0]));
  l.melde(von, "diplomatie", `${bricht.length} Staaten brechen den Handel mit uns ab. Alle Bündnisse sind aufgelöst.`);
  for (const s of raecher)
    if (atommacht(l, s) && !z.vergeltung.some((y) => y.von === s && y.an === von)) {
      z.vergeltung = [...z.vergeltung, { von: s, an: von, bis: z.stunde + (menschlich(l, s) ? c.bedenkStunden : c.gegenschlagStunden) }];
      l.melde(s, "krieg", `${l.name(von)} hat ${ort} atomar angegriffen. Ein Gegenschlag beendet die Partie für alle, ohne Sieger.`, ziel);
    }
  l.beziehungen();
  l.frontVeraltet();
}
/** Der Gegenschlag beendet die Partie für alle */
export function schlageZurueck(l: Lage, von: number, an: number) {
  const { z } = l;
  if (!z.vergeltung.some((x) => x.von === von && x.an === an)) throw new Spielfehler("Dafür gibt es keinen Anlass.");
  if (!atommacht(l, von)) throw new Spielfehler("Euer Staat hat keine Atomwaffen.");
  z.vergeltung = [];
  const haupt = l.r.k.staaten[an]?.haupt ?? -1;
  if (haupt >= 0) z.atomschlaege = [...z.atomschlaege, [haupt, z.stunde, von, an]];
  z.ausgang = "atomkrieg";
  z.ende = z.stunde;
  verkuende(l, `Gegenschlag: ${l.name(von)} antwortet ${l.name(an)}. Der Atomkrieg endet ohne Sieger.`, [von, an]);
}
/** Stündlich: Fristen der Vergeltung und abgelaufene Störungen */
export function eskalationsstunde(l: Lage) {
  const { z } = l;
  if (z.stoerungen.some((x) => x.bis <= z.stunde)) z.stoerungen = z.stoerungen.filter((x) => x.bis > z.stunde);
  for (const x of z.vergeltung) {
    if (x.bis > z.stunde) continue;
    // Für einen Menschen schlägt niemand zu, auch nicht die Vertretung
    if (menschlich(l, x.von) || !atommacht(l, x.von) || l.staat(x.an).kapituliert) {
      z.vergeltung = z.vergeltung.filter((y) => y !== x);
      continue;
    }
    schlageZurueck(l, x.von, x.an);
    return;
  }
  if (z.drohungen.some((x) => l.staat(x.von).kapituliert || l.staat(x.an).kapituliert))
    z.drohungen = z.drohungen.filter((x) => !l.staat(x.von).kapituliert && !l.staat(x.an).kapituliert);
}
/** Täglich: Wer lange droht, verliert Rückhalt im eigenen Land */
export function drohkosten(l: Lage, s: number) {
  for (const x of l.z.drohungen)
    if (x.von === s) {
      const st = l.staat(s);
      st.rueckhalt = Math.max(0, st.rueckhalt - (l.r.c.abschreckung.rueckhaltAmTag[Math.min(LETZTE, x.stufe) - 1] as number));
    }
}

/** Wie nah ist der Untergang? Anteil der verbliebenen Einwohner, Hauptstadt gehalten, Feind vor der Hauptstadt */
function bedraengnis(l: Lage, s: number): { rest: number; haupt: boolean; nah: boolean } {
  const { z, r } = l;
  const haupt = r.k.staaten[s]?.haupt ?? -1;
  const rest = (l.zaehlung().bev[s] as number) / Math.max(1, r.startBev[s] as number);
  const da = haupt < 0 || z.besitz[haupt] === s;
  const nah = haupt >= 0 && l.front(s, -1).some((i) => r.netz.km(i, haupt) < r.c.abschreckung.hauptstadtKm);
  return { rest, haupt: da, nah };
}
/** Welche Stufe entspricht der Lage? 4 heißt: Der Staat geht unter. */
export function sollstufe(l: Lage, s: number): number {
  if (!l.imKrieg[s]) return 0;
  const c = l.r.c.abschreckung;
  const { rest, haupt, nah } = bedraengnis(l, s);
  const ab = c.kiAb;
  if (!haupt && rest < (ab[3] as number)) return EINSATZ;
  if (!haupt || rest < (ab[2] as number)) return LETZTE;
  if (rest < (ab[1] as number) || (nah && rest < 1 - c.kiVerlust)) return 2;
  return rest < (ab[0] as number) ? WARNUNG : 0;
}
/** Wer hält am meisten von unserem Land? */
function bedroher(l: Lage, s: number): number {
  const { z, r } = l;
  const m = new Map<number, number>();
  for (let i = 0; i < z.besitz.length; i++) {
    const x = z.besitz[i] as number;
    if (z.recht[i] === s && x !== s && l.verfeindet(s, x)) m.set(x, (m.get(x) ?? 0) + 1 + (r.k.bev[i] as number));
  }
  return [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? -1;
}
/**
 * Die Leiter eines Staats, den die KI führt. Höchstens eine Stufe am Tag, nach oben wie nach unten.
 * Zuschlagen wird sie nur beim eigenen Untergang, nach allen Stufen und abgelaufener Frist.
 */
export function leiterstab(l: Lage, s: number) {
  const { z } = l;
  if (!atommacht(l, s) || menschlich(l, s)) return;
  const soll = sollstufe(l, s);
  const wer = soll ? bedroher(l, s) : -1;
  for (const x of z.drohungen.filter((y) => y.von === s && y.stufe < EINSATZ)) if (x.an !== wer || soll < x.stufe) zurueck(l, s, x.an);
  if (wer < 0) return;
  const x = drohungVon(l, s, wer);
  const stufe = x?.stufe ?? 0;
  if (stufe < Math.min(soll, LETZTE)) {
    if (!x || x.ab <= z.stunde) hoch(l, s, wer, 1);
    return;
  }
  if (soll < EINSATZ || stufe !== LETZTE) return;
  const ziel = z.brigaden.length ? lohnend(l, wer) : -1;
  if (ziel >= 0 && !hindernis(l, s, wer, ziel)) schlage(l, s, wer, ziel);
}
/** Die größte Stadt des Gegners außer seiner Hauptstadt, auf seinem eigenen Boden */
function lohnend(l: Lage, wer: number): number {
  const { z, r } = l;
  const haupt = r.k.staaten[wer]?.haupt ?? -1;
  let best = -1;
  for (const d of r.netz.depots)
    if (z.besitz[d] === wer && z.recht[d] === wer && d !== haupt && (best < 0 || (r.k.bev[d] as number) > (r.k.bev[best] as number)))
      best = d;
  return best >= 0 ? best : haupt >= 0 && z.besitz[haupt] === wer ? haupt : -1;
}

export function atombefehl(l: Lage, ich: number, a: Aktion): string | undefined {
  const { z } = l;
  switch (a.typ) {
    case "leiter.hoch":
      hoch(l, ich, a.an, a.bedingung);
      return;
    case "leiter.zurueck":
      zurueck(l, ich, a.an);
      return;
    case "atom.einsetzen":
      if (a.an >= l.S || a.ziel >= l.r.k.n) throw new Spielfehler("Dieses Ziel gibt es nicht.");
      schlage(l, ich, a.an, a.ziel);
      l.raeumeAuf();
      return;
    case "atom.gegenschlag":
      schlageZurueck(l, ich, a.an);
      return;
    case "atom.verzichten":
      if (!z.vergeltung.some((x) => x.von === ich && x.an === a.an)) throw new Spielfehler("Dafür gibt es keinen Anlass.");
      z.vergeltung = z.vergeltung.filter((x) => x.von !== ich || x.an !== a.an);
      verkuende(l, `${l.name(ich)} verzichtet auf einen Gegenschlag.`, [ich, a.an]);
      return;
  }
}
