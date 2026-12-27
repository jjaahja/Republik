/** Kräfte bündeln und Reserven führen: Schwerpunkt einer Armeegruppe, zweite Staffel, Eingreifreserve. */
import { KEIN_NACHBAR } from "../shared/karte.ts";
import { hinter, ordne, teileAuf, verteile } from "./front.ts";
import { FEIND, type Lage, OFFEN } from "./lage.ts";
import { type Armee, AUF_SEE, AUSBRUCH, type Brigade, DURCHBRUCH, FESSELN, NORMAL } from "./zustand.ts";

/** Gemeldete feindliche Soldaten direkt vor einer Zelle */
export function gegenueber(l: Lage, s: number, i: number): number {
  const { sichtungen } = l.staat(s);
  const nb = l.r.k.nachbarn;
  let n = 0;
  for (let e = i * 6; e < i * 6 + 6; e++) {
    const x = nb[e] === KEIN_NACHBAR ? undefined : sichtungen[nb[e] as number];
    if (x && l.verfeindet(s, x[1])) n += x[3];
  }
  return n;
}
const verfuegbar = (l: Lage, b: Brigade) =>
  !b.hand && b.lage === NORMAL && b.menschen > 0 && b.bereit <= l.z.stunde && b.befehl !== AUSBRUCH && !l.tot.has(b);

/**
 * Was jede Armee entbehren kann, ohne ihren Teil der Front zu entblößen: Brigaden über der Mindestbesetzung.
 * Maßstab sind die Länge des Abschnitts und die Soldaten, die ihm gegenüber gemeldet sind.
 */
export function entbehrlich(l: Lage, s: number, armeen: readonly Armee[]): number[] {
  const { c, netz } = l.r;
  const zellen = armeen.map(() => 0);
  const sie = armeen.map(() => 0);
  for (const i of l.front(s, -1)) {
    let nah = -1;
    let min = Infinity;
    armeen.forEach((a, j) => {
      const km = a.auftrag === "reserve" ? Infinity : netz.km(i, a.anker);
      if (km < min) {
        min = km;
        nah = j;
      }
    });
    if (nah < 0 || min > c.armee.kmVonFrontAnker * 1.5) continue;
    zellen[nah] = (zellen[nah] as number) + 1;
    // Wer zwei Frontzellen gegenübersteht, zählt für jede zur Hälfte
    sie[nah] = (sie[nah] as number) + gegenueber(l, s, i) / 2;
  }
  return armeen.map((a, j) => {
    const br = l.jeArmee.get(a.id) ?? [];
    const leute = br.reduce((n, b) => n + b.menschen, 0) / Math.max(1, br.length);
    const mindest = Math.max(
      1,
      Math.ceil((zellen[j] as number) * c.operation.mindestJeZelle),
      Math.ceil((c.operation.mindestGegen * (sie[j] as number)) / Math.max(500, leute)),
    );
    return Math.max(0, br.length - mindest);
  });
}

/** Täglich: Die anderen Armeen der Gruppe geben dem Schwerpunkt Brigaden ab, bis er seinen Anteil hat */
export function buendele(l: Lage, s: number) {
  const { c, netz } = l.r;
  for (const g of l.z.gruppen) {
    if (g.staat !== s || !g.schwer) continue;
    const alle = l.z.armeen.filter((a) => a.gruppe === g.id);
    const ziel = alle.find((a) => a.id === g.schwer);
    if (!ziel) {
      g.schwer = 0;
      continue;
    }
    const zahl = (a: Armee) => l.jeArmee.get(a.id)?.length ?? 0;
    const soll = Math.ceil(alle.reduce((n, a) => n + zahl(a), 0) * (c.operation.anteil[g.stufe] as number));
    let fehlt = Math.min(c.operation.abgabeAmTag, soll - zahl(ziel));
    if (fehlt <= 0) continue;
    const frei = entbehrlich(l, s, alle);
    for (; fehlt > 0; fehlt--) {
      let von = -1;
      alle.forEach((a, j) => {
        // Wer selbst angreift oder als Reserve eingeteilt ist, gibt nichts ab
        if (a === ziel || (a.los && a.art !== FESSELN) || a.auftrag === "staffel" || a.auftrag === "eingreif" || !frei[j]) return;
        if (von < 0 || (frei[j] as number) > (frei[von] as number)) von = j;
      });
      if (von < 0) break;
      const a = alle[von] as Armee;
      const b = (l.jeArmee.get(a.id) ?? [])
        .filter((x) => verfuegbar(l, x) && x.orga > 0.6)
        .reduce<Brigade | null>((p, q) => (!p || netz.km(q.ort, ziel.anker) < netz.km(p.ort, ziel.anker) ? q : p), null);
      if (!b) {
        frei[von] = 0;
        fehlt++;
        continue;
      }
      frei[von] = (frei[von] as number) - 1;
      wechsle(l, b, a, ziel);
    }
  }
}
export function wechsle(l: Lage, b: Brigade, von: Armee, nach: Armee) {
  Object.assign(b, { armee: nach.id, posten: -1 });
  const alt = l.jeArmee.get(von.id) ?? [];
  l.jeArmee.set(
    von.id,
    alt.filter((x) => x !== b),
  );
  l.jeArmee.get(nach.id)?.push(b);
}

/** Warteraum hinter der Front, die Zellen nahe am Ankerpunkt zuerst */
function warte(l: Lage, a: Armee, br: Brigade[]): boolean {
  const { netz, c } = l.r;
  const f = l.front(a.staat, a.gegner);
  if (!f.length) return false;
  const nah = f.filter((i) => netz.km(i, a.anker) <= c.armee.kmVonFrontAnker / 2);
  const ring = hinter(
    l,
    a.staat,
    nah.length ? nah : [f.reduce((p, q) => (netz.km(q, a.anker) < netz.km(p, a.anker) ? q : p))],
    c.operation.staffelTiefe,
  );
  const zellen = [...ring].sort((x, y) => netz.km(x, a.anker) - netz.km(y, a.anker) || x - y).slice(0, Math.ceil(br.length / 2));
  verteile(
    l,
    a.staat,
    br,
    teileAuf(zellen, br.length, () => 1),
  );
  return true;
}
/** Hat diese Armee gerade eine Bresche geschlagen? */
export function durchbrochen(l: Lage, a: Armee): boolean {
  const { durchbruchZellen, durchbruchStunden } = l.r.c.operation;
  let n = 0;
  for (const x of l.z.bewegt) if (x[3] === a.id && x[1] > l.z.stunde - durchbruchStunden && l.darf(a.staat, x[0]) === OFFEN) n++;
  return n >= durchbruchZellen;
}

/** Zweite Staffel: löst ab und stößt nach. Falsch, wenn es hier nichts zu tun gibt. */
export function fuehreStaffel(l: Lage, a: Armee, br: Brigade[]): boolean {
  const { c, netz } = l.r;
  const v = l.armeen.get(a.folgt);
  if (!v || v.staat !== a.staat || v === a) {
    Object.assign(a, { auftrag: "reserve", folgt: 0 });
    return false;
  }
  a.anker = v.anker;
  a.gegner = v.gegner;
  // Tausch Brigade gegen Brigade: Beide Armeen behalten ihre Größe
  const muede = (l.jeArmee.get(v.id) ?? [])
    .filter((b) => !b.hand && b.lage !== AUF_SEE && b.orga < c.armee.abloesenUnter && b.befehl !== AUSBRUCH && !l.tot.has(b))
    .sort((x, y) => x.orga - y.orga || x.id - y.id)
    .slice(0, c.operation.abloesenJeBefehl);
  const frisch = br
    .filter((b) => verfuegbar(l, b) && b.orga > 0.8 && netz.km(b.ort, v.anker) < c.armee.kmVonFrontAnker)
    .sort((x, y) => y.orga - x.orga || x.id - y.id);
  for (const b of muede) {
    const f = frisch.shift();
    if (!f) break;
    wechsle(l, f, a, v);
    wechsle(l, b, v, a);
  }
  if (v.los && v.ziel >= 0 && v.art !== FESSELN && durchbrochen(l, v)) {
    // Führt den Stoß mit eigenem Plan, bleibt aber Staffel
    ordne(l, { ...v, id: a.id, art: DURCHBRUCH, haltung: Math.max(1, v.haltung), front: 0, plan: a.plan, raeumt: 0 });
    return true;
  }
  return warte(
    l,
    a,
    l.jeArmee.get(a.id)?.filter((b) => !b.hand && b.lage !== AUF_SEE && b.bereit <= l.z.stunde && b.befehl !== AUSBRUCH && !l.tot.has(b)) ??
      [],
  );
}

/** Eingreifreserve: fährt dorthin, wo der Gegner eingebrochen ist oder gleich einbricht */
export function fuehreReserve(l: Lage, a: Armee, br: Brigade[]): boolean {
  const { z } = l;
  const { c, netz } = l.r;
  const { eingreifKm, eingreifStand } = c.operation;
  const wir = (s: number) => l.freund[a.staat * l.S + s] === 1;
  let ort = -1;
  let wert = 0;
  let verloren = false;
  for (const [i, , vorher] of l.frisch()) {
    const km = netz.km(i, a.anker);
    if (km > eingreifKm || !wir(vorher) || l.darf(a.staat, i) !== FEIND) continue;
    const w = 3 - km / eingreifKm;
    if (w > wert) [ort, wert, verloren] = [i, w, true];
  }
  for (const g of z.gefechte) {
    const km = netz.km(g.zelle, a.anker);
    if (km > eingreifKm || g.stand < eingreifStand || !g.d.some(wir)) continue;
    const w = 1 + g.stand - km / eingreifKm;
    if (w > wert) [ort, wert, verloren] = [g.zelle, w, false];
  }
  // Erwartet die KI hier einen Angriff, steht die Reserve schon vorher in der Stellung
  if (ort < 0 && l.staat(a.staat).alarme.some((x) => netz.km(x[0], a.anker) < c.ki.alarmKm / 2)) ort = a.anker;
  if (ort < 0) return warte(l, a, br);
  // Gegenstoß in den Einbruch, sonst dorthin, wo es eng wird
  ordne(l, {
    ...a,
    auftrag: "front",
    gegner: -1,
    anker: ort,
    ziel: verloren ? ort : -1,
    los: verloren,
    plan: 0,
    art: 0,
    haltung: 1,
    abschnitt: 0,
    front: 0,
    linien: {},
  });
  return true;
}
