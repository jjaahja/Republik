/** Aussicht eines Angriffs aus der eigenen Ansicht. Dieselbe Rechnung wie in der Simulation, nur mit dem, was wir wissen. */
import { spiel } from "../../spiel.config.ts";
import { aussicht, type Aussicht } from "../shared/aussicht.ts";
import type { Ansicht } from "../sim/index.ts";
import { baueGebiet } from "../sim/netz.ts";
import { T } from "../sim/sichtfelder.ts";
import { amFeind, besitzFeld, FEIND, ICH, netzVon } from "./lage.ts";
import type { Karte } from "../shared/karte.ts";
import { gesperrt, umgeht, wegpunkte } from "../shared/umgang.ts";

/** Einsatzfähige Brigaden dieser Armeen, die nah genug am Standort ihrer Armee sind. Wer noch weit weg marschiert, hilft in den nächsten Wochen kaum. */
function vorOrt({ k, a }: { k: Karte; a: Ansicht }, armeen: readonly number[]) {
  const n = netzVon(k);
  const anker = new Map(armeen.flatMap((i) => (a.armeen[i] ? [[i, a.armeen[i].anker] as const] : [])));
  return Object.values(a.truppen).filter((t) => {
    const da = anker.get(t[T.armee] as number);
    return da !== undefined && t[T.lage] !== 2 && !t[T.bereit] && n.km(t[T.ort] as number, da) < spiel.aussicht.nahKm;
  });
}
/** Noch keine Brigade dieser Armeen ist dort, wo sie kämpfen soll */
export const unterwegs = (s: { k: Karte; a: Ansicht }, armeen: readonly number[]) => !vorOrt(s, armeen).length;
/** Für eine gezeichnete Linie gehört `linie` dazu, dann zählt nur die erste Etappe. Ziele der Reihe nach: Das Ergebnis gilt für das letzte und schließt alle davor ein. Leer, wenn kein Landweg hinführt. `umgang` gilt statt der Vorgaben im Plan der ersten Armee. */
export function aussichtVon(
  s: { k: Karte; a: Ansicht; seiten: Uint8Array },
  armeen: readonly number[],
  ziele: readonly number[],
  linie?: readonly number[] | null,
  umgang?: Readonly<Record<string, number>>,
): Aussicht | null {
  const { k, a, seiten } = s;
  const x = a.armeen[armeen[0] as number];
  if (!x || !ziele.length) return null;
  const n = netzVon(k);
  const br = vorOrt(s, armeen);
  if (!br.length) return null;
  const besitz = besitzFeld(k, a);
  const wem = besitz[ziele.at(-1) as number] as number;
  const feindlich = (i: number) => seiten[besitz[i] as number] === FEIND || besitz[i] === wem;
  const front: number[] = [];
  for (let i = 0; i < k.n; i++)
    if (seiten[besitz[i] as number] === ICH && n.km(i, x.anker) < spiel.armee.kmVonFrontAnker) {
      if (seiten[wem] === FEIND ? amFeind(k, a, seiten, i) : k.nachbarn.subarray(i * 6, i * 6 + 6).some((m) => besitz[m] === wem))
        front.push(i);
    }
  if (!front.length) return null;
  const recht = seiten.map((y, i) => (y || i === wem ? 1 : 0));
  for (const y of a.durchmarsch.wir) recht[y] = 1;
  const gebiet = baueGebiet(k, recht, besitz, null);
  // Was eingeschlossen oder umgangen wird, betritt die Armee nicht. Ob dort jemand steht, wissen wir nicht sicher.
  let [orte, streifen] = [ziele, linie ?? []];
  const wie = umgang ?? x.umgang;
  if (ziele.some((z) => wie[z])) {
    const plan = { ziel: ziele[0] as number, etappen: ziele.slice(1), linien: {}, umgang: wie };
    const zu = gesperrt(plan, feindlich, () => true).filter((z) => ziele.includes(z));
    const w = wegpunkte(k.nachbarn, plan, feindlich, zu, (i) => n.km(i, x.anker));
    if (!w.ziele.length) return null;
    orte = w.ring.length ? w.ziele.slice(0, 1) : w.ziele;
    if (w.ring.length) streifen = w.ring;
    for (const z of zu) gebiet[z] = 0;
  }
  n.feld([orte[0] as number], gebiet, { ziele: front });
  let von = -1;
  for (const i of front) if (n.dauer(i) >= 0 && (von < 0 || n.dauer(i) < n.dauer(von))) von = i;
  if (von < 0) return null;
  const weg = [von, ...n.zurueck(von)];
  for (const z of orte.slice(1)) {
    const ab = weg.at(-1) as number;
    n.feld([z], gebiet, { ziele: [ab] });
    if (n.dauer(ab) < 0) return null;
    weg.push(...n.zurueck(ab));
  }
  const feind = new Map<number, number>();
  for (const [i, staat, , soldaten] of Object.values(a.fremde))
    if (seiten[staat] === FEIND || staat === wem) feind.set(i, (feind.get(i) ?? 0) + soldaten);
  const ich = seiten.indexOf(ICH);
  return aussicht(spiel, k, {
    weg: [...new Set(weg)],
    truppe: br.map((t) => ({
      ort: t[T.ort] as number,
      menschen: t[T.menschen] as number,
      vorrat: (t[T.vorrat] as number) / 100,
      orga: (t[T.orga] as number) / 100,
      fahrzeuge: t[T.fahrzeuge] as number,
      panzer: t[T.panzer] as number,
    })),
    feind,
    feindlich,
    plan: x.plan,
    linie: streifen,
    umgeht: umgeht({ ziel: ziele[0] as number, etappen: ziele.slice(1), umgang: wie }),
    haltung: x.haltung,
    art: x.art,
    guete: a.guete[ich] ?? 40,
    gueteFeind: a.guete[wem] ?? 40,
    km: (p, q) => n.km(p, q),
  });
}
