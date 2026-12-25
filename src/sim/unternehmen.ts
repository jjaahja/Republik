/** Operationen in Phasen: Wer wann losschlägt, was bei einer steckenden Phase geschieht und die gemeinsame Bilanz am Ende. */
import type { Aktion } from "../shared/aktionen.ts";
import {
  type Operation,
  offen,
  P_BEFEHL,
  P_START,
  P_STUNDEN,
  P_ZIELE,
  type Phase,
  S_ANHALTEN,
  S_TROTZDEM,
  S_WARTEN,
} from "../shared/operationen.ts";
import { Spielfehler } from "./basis.ts";
import { etappenstand } from "./frontlinie.ts";
import type { Lage } from "./lage.ts";
import { hatPlan, stoppe } from "./operation.ts";
import { andererArm } from "./zange.ts";
import { type Armee, FESSELN, NACH_ARMEE, NACH_STUNDEN } from "./zustand.ts";

const armeenVon = (l: Lage, p: Phase): Armee[] => p.armeen.flatMap((id) => l.armeen.get(id) ?? []);
/**
 * Armeen mit Plan bekommen den Befehl zum Angriff, frühestens zur Stunde `ab`. Eine Zange schlägt mit beiden Armen zugleich los.
 * weiter: nach einer Pause, ohne von vorn zu zählen. Liefert, wer den Befehl bekam.
 */
export function schlageLos(l: Lage, armeen: readonly Armee[], ab: number, weiter = false): Armee[] {
  const alle = new Set(armeen);
  for (const x of armeen) {
    const y = andererArm(l, x);
    if (y) alle.add(y);
  }
  const dran = [...alle].filter((x) => hatPlan(x) && !x.los);
  for (const x of dran) {
    if (!weiter) x.erreicht = 0;
    Object.assign(x, { fertig: -1, pause: false, feuerBis: -1, ab: ab + (!weiter && x.start[0] === NACH_STUNDEN ? x.start[1] : 0) });
  }
  return dran;
}
/** Greift an, bereitet den Angriff gerade vor oder holt dabei Luft */
const aktiv = (a: Armee) => a.los || a.ab >= 0 || a.pause;
const beteiligt = (o: Operation) => [o.staat, ...o.gaeste.filter((g) => g[1]).map((g) => g[0])];

function melde(l: Lage, o: Operation, text: string) {
  const ort = l.armeen.get(o.phasen.find((p) => p.armeen.length)?.armeen[0] ?? 0)?.anker ?? -1;
  for (const s of beteiligt(o)) l.melde(s, "kampf", `${o.name}: ${text}`, ort);
}
/** Teil der Ziele, den eine Armee genommen hat. Nichts, wenn sie keine hat. */
function anteil(l: Lage, a: Armee): number | undefined {
  if (a.fertig >= 0) return 1;
  if (!hatPlan(a) || a.ziel < 0) return undefined;
  return (a.erreicht + (a.linien[a.ziel] ? etappenstand(l, a, a.ziel) : 0)) / (a.erreicht + 1 + a.etappen.length);
}
function phasenstand(l: Lage, p: Phase): number {
  const da = armeenVon(l, p);
  const n = da.flatMap((a) => anteil(l, a) ?? []);
  if (n.length) return Math.round((100 * n.reduce((x, y) => x + y, 0)) / n.length);
  return da.some((a) => a.art === FESSELN && hatPlan(a)) ? -1 : Math.max(0, p.stand);
}

/** Gibt der Phase den Befehl zum Angriff. Wer schon angreift oder fertig ist, wird nicht gestört. */
function beginne(l: Lage, o: Operation, nr: number) {
  const p = o.phasen[nr] as Phase;
  const t = l.z.stunde;
  Object.assign(p, { ab: t, zuletzt: t, steckt: -1, fertig: -1 });
  const da = armeenVon(l, p);
  // Ein Erfolg von früher zählt hier nicht
  for (const a of da) if (a.fertig < o.seit) a.fertig = -1;
  schlageLos(l, da, t);
  p.stand = phasenstand(l, p);
  const mit = da.filter(aktiv).map((a) => a.name);
  const ohne = da.filter((a) => !aktiv(a) && a.fertig < 0).map((a) => a.name);
  melde(
    l,
    o,
    `Phase ${nr + 1} beginnt${mit.length ? ` mit ${mit.join(", ")}` : ""}.${ohne.length ? ` Ohne Angriffsplan bleibt ${ohne.join(", ")}.` : ""}`,
  );
}
function istDran(l: Lage, o: Operation, nr: number): boolean {
  const t = l.z.stunde;
  if (!nr) return true;
  const [art, wert] = (o.phasen[nr] as Phase).beginn;
  const vor = o.phasen[nr - 1] as Phase;
  if (vor.ab >= 0 && vor.steckt >= 0) {
    if (o.steckt === S_TROTZDEM && art !== P_BEFEHL) return true;
    if (o.steckt === S_WARTEN) return false;
  }
  if (art === P_START) return t >= o.seit + wert;
  if (vor.ab < 0) return false;
  if (art === P_STUNDEN) return t >= vor.ab + wert;
  return art === P_ZIELE && (vor.stand < 0 || vor.stand >= wert);
}
/** Kommt eine begonnene Phase noch voran? Wer sich vorbereitet oder Artillerie feuern lässt, steckt nicht. */
function verfolge(l: Lage, o: Operation, nr: number) {
  const p = o.phasen[nr] as Phase;
  const t = l.z.stunde;
  p.stand = phasenstand(l, p);
  if (p.stand === 100) {
    if (p.fertig < 0) {
      p.fertig = t;
      melde(l, o, `Phase ${nr + 1} hat alle Ziele genommen.`);
    }
    p.steckt = -1;
    return;
  }
  p.fertig = -1;
  if (armeenVon(l, p).some((a) => a.feuerBis >= 0 || (a.ab >= 0 && a.start[0] !== NACH_ARMEE))) p.zuletzt = t;
  const wer = new Set(p.armeen);
  for (const [, stunde, , armee] of l.z.bewegt) if (stunde > p.zuletzt && wer.has(armee)) p.zuletzt = stunde;
  if (t - p.zuletzt < l.r.c.operation.stecktStunden) {
    p.steckt = -1;
    return;
  }
  if (p.steckt >= 0 || p.stand < 0) return;
  p.steckt = t;
  const dann =
    o.steckt === S_ANHALTEN
      ? "Die ganze Operation hält an."
      : nr + 1 >= o.phasen.length || (o.phasen[nr + 1] as Phase).ab >= 0
        ? ""
        : o.steckt === S_TROTZDEM && (o.phasen[nr + 1] as Phase).beginn[0] !== P_BEFEHL
          ? "Die nächste beginnt trotzdem."
          : "Die nächste wartet.";
  melde(l, o, `Phase ${nr + 1} kommt nicht voran.${dann ? ` ${dann}` : ""}`);
  if (o.steckt === S_ANHALTEN) halte(l, o);
}
function halte(l: Lage, o: Operation) {
  o.halt = l.z.stunde;
  for (const p of o.phasen) for (const a of armeenVon(l, p)) if (aktiv(a)) stoppe(l, a);
}
/** Schließt die Operation ab und hält fest, was jede Armee erreicht hat. Von selbst endet sie erst, wenn nur noch gefesselt wird. */
function beende(l: Lage, o: Operation, warum: string, abbruch = false) {
  o.anteile = o.phasen.flatMap((p, nr) =>
    armeenVon(l, p).map((a) => ({
      name: a.name,
      staat: a.staat,
      phase: nr,
      stand: p.ab < 0 ? 0 : Math.round(100 * (anteil(l, a) ?? -0.01)),
    })),
  );
  for (const p of o.phasen) for (const a of armeenVon(l, p)) if (aktiv(a) && (abbruch || a.art === FESSELN)) stoppe(l, a);
  o.bis = l.z.stunde;
  o.halt = -1;
  melde(l, o, warum);
  const alt = l.z.operationen.filter((x) => x.staat === o.staat && !offen(x));
  const zuviel = new Set(alt.slice(0, Math.max(0, alt.length - l.r.c.grenzen.operationenBehalten)));
  l.z.operationen = l.z.operationen.filter((x) => !zuviel.has(x));
}
/** Stündlich, bevor die Armeen handeln */
export function fuehreOperationen(l: Lage) {
  const { z } = l;
  if (!z.operationen.length) return;
  for (const o of [...z.operationen]) {
    if (!offen(o)) continue;
    pflege(l, o);
    if (!o.phasen.length) {
      // Alle Armeen sind aufgelöst: Ohne Verlauf gibt es auch nichts auszuwerten
      if (o.seit < 0 || o.seit > z.stunde) z.operationen = z.operationen.filter((x) => x !== o);
      else beende(l, o, "Keine Armee ist mehr dabei. Die Operation ist beendet.");
      continue;
    }
    if (o.seit < 0 || o.seit > z.stunde || o.halt >= 0) continue;
    const begonnen = o.phasen.some((p) => p.ab >= 0);
    if (begonnen && beteiligt(o).every((s) => !l.imKrieg[s])) {
      beende(l, o, "Es herrscht Frieden. Die Operation ist beendet.", true);
      continue;
    }
    for (let nr = 0; nr < o.phasen.length && o.halt < 0; nr++) {
      if ((o.phasen[nr] as Phase).ab >= 0) verfolge(l, o, nr);
      else if (istDran(l, o, nr)) beginne(l, o, nr);
    }
    if (o.halt >= 0 || o.phasen.some((p) => p.ab < 0)) continue;
    const alle = o.phasen.flatMap((p) => armeenVon(l, p));
    const mitZiel = o.phasen.some((p) => p.stand >= 0);
    if (alle.some((a) => a.fertig < 0 && hatPlan(a) && (a.art !== FESSELN || !mitZiel))) continue;
    beende(l, o, o.phasen.every((p) => p.stand < 0 || p.stand === 100) ? "Alle Ziele sind genommen." : "Die Operation ist beendet.");
  }
}
/** Aufgelöste Armeen fallen heraus, leere Phasen vor ihrem Beginn auch */
function pflege(l: Lage, o: Operation) {
  for (const p of o.phasen) if (p.armeen.some((id) => !l.armeen.has(id))) p.armeen = p.armeen.filter((id) => l.armeen.has(id));
  if (o.phasen.some((p) => !p.armeen.length)) o.phasen = o.phasen.filter((p) => p.armeen.length);
}

type Operationsaktion = Extract<Aktion, { typ: `operation.${string}` }>;
const neuePhase = (armeen: number[], beginn: [number, number]): Phase => ({
  beginn,
  armeen,
  ab: -1,
  stand: 0,
  fertig: -1,
  zuletzt: -1,
  steckt: -1,
});
/** Nimmt Armeen aus allen offenen Operationen, in denen sie stehen */
function loese(l: Lage, ids: readonly number[]) {
  for (const o of l.z.operationen)
    if (offen(o)) for (const p of o.phasen) if (p.armeen.some((x) => ids.includes(x))) p.armeen = p.armeen.filter((x) => !ids.includes(x));
}
const leereWeg = (l: Lage) => {
  for (const o of [...l.z.operationen])
    if (offen(o)) {
      pflege(l, o);
      if (!o.phasen.length) l.z.operationen = l.z.operationen.filter((x) => x !== o);
    }
};
/** Setzt nach einer Pause oder beim Start in Gang, was dran ist. Sonst täte sich bis zur nächsten Spielstunde nichts. */
function setzeFort(l: Lage, o: Operation) {
  const t = l.z.stunde;
  const pause = t - o.halt;
  o.halt = -1;
  o.seit += pause;
  for (const p of o.phasen)
    if (p.ab >= 0) {
      p.ab += pause;
      Object.assign(p, { zuletzt: t, steckt: -1 });
      schlageLos(
        l,
        armeenVon(l, p).filter((a) => a.fertig < 0),
        t,
        true,
      );
    }
}

export function operationsbefehl(l: Lage, ich: number, a: Operationsaktion): string | undefined {
  const { z } = l;
  const { c } = l.r;
  const eigene = (ids: readonly number[]) =>
    [...new Set(ids)].map((id) => {
      const x = l.armeen.get(id);
      if (!x || x.staat !== ich) throw new Spielfehler("Diese Armee gibt es nicht mehr.");
      return x;
    });
  if (a.typ === "operation.neu") {
    if (z.operationen.filter((o) => o.staat === ich && offen(o)).length >= c.grenzen.operationenJeStaat)
      throw new Spielfehler(`Mehr als ${c.grenzen.operationenJeStaat} Operationen zugleich sind nicht möglich.`);
    if (a.phasen.length > c.grenzen.phasenJeOperation)
      throw new Spielfehler(`Mehr als ${c.grenzen.phasenJeOperation} Phasen sind nicht möglich.`);
    const ids = a.phasen.map((p) => eigene(p).map((x) => x.id));
    if (new Set(ids.flat()).size !== ids.flat().length) throw new Spielfehler("Jede Armee kann nur in einer Phase stehen.");
    loese(l, ids.flat());
    const id = ++z.zaehler;
    z.operationen = [
      ...z.operationen,
      {
        id,
        staat: ich,
        name: a.name,
        steckt: S_WARTEN,
        phasen: ids.map((p, nr) => neuePhase(p, nr ? [P_ZIELE, c.operation.zieleVorgabe] : [P_START, 0])),
        seit: -1,
        halt: -1,
        bis: -1,
        gaeste: [],
        summe: [0, 0, 0, 0],
        anteile: [],
      },
    ];
    leereWeg(l);
    return `${a.name} ist angelegt.`;
  }
  const o = z.operationen.find((x) => x.id === a.operation);
  if (!o || o.staat !== ich) throw new Spielfehler("Diese Operation gibt es nicht mehr.");
  if (a.typ === "operation.ende" && !offen(o)) {
    z.operationen = z.operationen.filter((x) => x !== o);
    return;
  }
  if (!offen(o)) throw new Spielfehler("Diese Operation ist schon beendet.");
  const phase = (nr: number) => {
    const p = o.phasen[nr];
    if (!p) throw new Spielfehler("Diese Phase gibt es nicht mehr.");
    return p;
  };
  const laeuft = o.seit >= 0 && o.seit <= z.stunde;
  switch (a.typ) {
    case "operation.zuteilen": {
      const ids = eigene(a.armeen).map((x) => x.id);
      if (a.phase > o.phasen.length) throw new Spielfehler("Diese Phase gibt es nicht mehr.");
      if (a.phase === c.grenzen.phasenJeOperation)
        throw new Spielfehler(`Mehr als ${c.grenzen.phasenJeOperation} Phasen sind nicht möglich.`);
      const ziel = a.phase < 0 ? null : (o.phasen[a.phase] ?? neuePhase([], [P_ZIELE, c.operation.zieleVorgabe]));
      const dran = ids.filter((id) => !ziel?.armeen.includes(id));
      if (ziel && !o.phasen.includes(ziel)) o.phasen = [...o.phasen, ziel];
      loese(l, ids);
      if (ziel) {
        ziel.armeen = [...ziel.armeen, ...ids];
        // Kommt eine Armee in eine laufende Phase, greift sie gleich mit an
        if (ziel.ab >= 0 && o.halt < 0)
          schlageLos(
            l,
            dran.map((id) => l.armeen.get(id) as Armee),
            z.stunde,
          );
      }
      leereWeg(l);
      return;
    }
    case "operation.beginn": {
      const p = phase(a.phase);
      if (!a.phase) throw new Spielfehler("Die erste Phase beginnt immer mit der Operation.");
      if (p.ab >= 0) throw new Spielfehler("Diese Phase hat schon begonnen.");
      if (a.beginn[0] === P_ZIELE && (a.beginn[1] < 1 || a.beginn[1] > 100))
        throw new Spielfehler("Gib an, wie viel Prozent der Ziele genommen sein sollen.");
      p.beginn = [a.beginn[0], a.beginn[0] === P_BEFEHL ? 0 : a.beginn[1]];
      return;
    }
    case "operation.setzen":
      if (a.name !== undefined) o.name = a.name;
      if (a.steckt !== undefined) o.steckt = a.steckt;
      return;
    case "operation.start": {
      if (o.halt >= 0) {
        setzeFort(l, o);
        return "Die Operation geht weiter.";
      }
      if (laeuft) throw new Spielfehler("Die Operation läuft schon.");
      if (!armeenVon(l, phase(0)).some(hatPlan)) throw new Spielfehler("In Phase 1 hat keine Armee ein Angriffsziel.");
      o.seit = z.stunde + a.in;
      return a.in ? `${o.name} beginnt in ${a.in} Stunden.` : `${o.name} beginnt.`;
    }
    case "operation.halt":
      if (o.seit < 0) throw new Spielfehler("Die Operation hat noch nicht begonnen.");
      if (!laeuft) {
        o.seit = -1;
        return "Der Start ist abgesagt.";
      }
      if (o.halt < 0) halte(l, o);
      return `${o.name} hält an.`;
    case "operation.phase": {
      const p = phase(a.phase);
      if (!laeuft || o.halt >= 0) throw new Spielfehler("Die Operation läuft gerade nicht.");
      if (!a.los) {
        for (const x of armeenVon(l, p)) if (aktiv(x)) stoppe(l, x);
        return `Phase ${a.phase + 1} hält an.`;
      }
      const da = armeenVon(l, p).filter((x) => hatPlan(x) && x.fertig < 0);
      if (!da.length) throw new Spielfehler("In dieser Phase hat keine Armee ein Angriffsziel.");
      if (p.ab < 0) beginne(l, o, a.phase);
      else {
        schlageLos(l, da, z.stunde, true);
        Object.assign(p, { zuletzt: z.stunde, steckt: -1 });
      }
      return `Phase ${a.phase + 1} greift an.`;
    }
    case "operation.ende":
      if (o.phasen.every((p) => p.ab < 0)) {
        z.operationen = z.operationen.filter((x) => x !== o);
        return `${o.name} ist aufgelöst. Die Pläne der Armeen bleiben.`;
      }
      beende(l, o, "Die Operation ist abgebrochen.", true);
      return;
  }
}
