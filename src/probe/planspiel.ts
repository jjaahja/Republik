/**
 * Planspiel: eine Operation vorher mit der echten Simulation durchspielen. Die Lage entsteht allein aus der eigenen Ansicht. Gegner kommen
 * aus den Meldungen der Aufklärung, was unbekannt ist, nimmt jeder Lauf anders an. Schlechte Aufklärung ergibt deshalb breite Spannen.
 */
import type { SpielConfig } from "../../spiel.config.ts";
import type { Aktion } from "../shared/aktionen.ts";
import { offen, P_BEFEHL, P_STUNDEN } from "../shared/operationen.ts";
import type { Ansicht, Sim, Zustand } from "../sim/index.ts";
import { sichtfeld } from "../sim/aufklaerung.ts";
import { Lage, OFFEN, soll } from "../sim/lage.ts";
import { neueArmee, streuePunkte } from "../sim/start.ts";
import { G, T } from "../sim/sichtfelder.ts";
import { type Armee, armeeVorgaben, type Brigade, type Material, type StaatLage } from "../sim/zustand.ts";
import type { Lauf } from "../web/planspiel.ts";

/** Im Planspiel fängt niemand neue Kriege an und niemand macht Frieden, sonst ginge es um etwas anderes als den Plan */
export const spielConfig = (c: SpielConfig): SpielConfig => ({ ...c, ki: { ...c.ki, faengtKriegeAn: false, friedenswille: 0 } });

function zufall(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const anteile = (l: readonly number[]) => l.map((x) => x / 100) as [number, number, number];

/** Baut aus der Ansicht einen Spielstand. `seed` bestimmt, was für Unbekanntes angenommen wird. */
export function baueNach(sim: Sim, c: SpielConfig, a: Ansicht, seed: number): Zustand {
  const r = sim.rahmen;
  const { netz } = r;
  const p = c.planspiel;
  const w = zufall(seed * 7919 + 17);
  const zwischen = ([von, bis]: readonly [number, number]) => von + (bis - von) * w();
  const ich = r.nr.get(a.ich.staat ?? "") ?? -1;
  const z = sim.neueWelt({ seed: (seed * 2654435761) >>> 0, art: a.zeit.art as Zustand["art"], atom: false });

  z.start = a.zeit.start;
  z.stunde = a.zeit.stunde;
  z.ende = Math.max(a.zeit.ende, z.stunde + 1);
  z.spieler = { [a.ich.id]: { id: a.ich.id, name: a.ich.name, staat: a.ich.staat, aktionen: [] } };
  for (const [i, s] of Object.entries(a.besitz)) z.besitz[Number(i)] = s;
  for (const [i, s] of Object.entries(a.recht)) z.recht[Number(i)] = s;
  const { kriege, pakte, buende, neutral, ruhe, kapituliert, sanktionen } = structuredClone(a.welt);
  z.kriege = kriege.filter((x) => x.a.includes(ich) || x.b.includes(ich)).map((x) => ({ ...x, bewegung: 0 }));
  Object.assign(z, { pakte, buende, neutral, ruhe });
  z.sanktionen = sanktionen.map(([x, y, wie]) => [x, y, wie, 0]);
  z.durchmarsch = [
    ...a.durchmarsch.wir.map((x): [number, number] => [x, ich]),
    ...a.durchmarsch.uns.map((x): [number, number] => [ich, x]),
  ];
  for (const s of kapituliert) (z.staaten[s] as StaatLage).kapituliert = true;
  const dabei = new Set(z.kriege.flatMap((x) => [...x.a, ...x.b]));
  dabei.add(ich);
  // Wer nicht beteiligt ist, spielt keine Rolle und kostet nur Rechenzeit
  z.geschwader = z.geschwader.filter((x) => dabei.has(x.staat) && x.staat !== ich);
  z.stellungen = z.stellungen.filter((x) => dabei.has(x.staat) && x.staat !== ich);
  z.flotten = z.flotten.filter((x) => dabei.has(x.staat) && x.staat !== ich);
  z.netze = [];
  z.schaeden = structuredClone(a.schaeden);
  z.staedte = Object.entries(a.gefechte).flatMap(([n, g]) =>
    (g[G.stadtWeg] as number) > 0 ? [{ zelle: Number(n), weg: g[G.stadtWeg] as number, zuletzt: z.stunde }] : [],
  );
  const vorher = { brigaden: z.brigaden, armeen: z.armeen };
  z.brigaden = [];
  z.armeen = [];

  eigenes(z, a, ich);
  z.zaehler =
    Math.max(
      z.zaehler,
      ...[a.armeen, a.truppen, a.fronten, a.operationen, a.geschwader, a.stellungen, a.flotten, a.partner].flatMap((x) =>
        Object.keys(x).map(Number),
      ),
      ...a.gruppen.map((g) => g.id),
      ...kriege.map((x) => x.id),
      ...buende.map((x) => x.id),
    ) + 1;

  // Fremde Truppen
  let l = new Lage(r, z);
  const feld = sichtfeld(l, ich);
  const st = z.staaten[ich] as StaatLage;
  const tag = z.stunde / 24;
  for (const s of dabei) {
    if (s === ich || kapituliert.includes(s)) continue;
    const freund = l.freund[ich * l.S + s] === 1;
    const lage = z.staaten[s] as StaatLage;
    lage.wirtschaft = Math.max(lage.wirtschaft, Math.min(1, tag / c.ruestung.kriegswirtschaftTage));
    lage.aushebung = Math.max(1, lage.aushebung);
    const gemeldet = Object.values(a.fremde).filter((x) => x[1] === s && x[2] > 0);
    const neu = (ort: number, art: number, menschen: number, stand: number, grab: number): Brigade => {
      const vorlage = lage.vorlagen[art] ?? lage.vorlagen[0];
      const voll = soll(c, (vorlage as StaatLage["vorlagen"][number]).bat);
      const teil = Math.min(1, menschen / voll.menschen);
      const b: Brigade = {
        ...{ id: ++z.zaehler, staat: s, armee: 0, vorlage: vorlage?.id ?? 1, ort, posten: -1, weg: [], fort: 0 },
        ...{ menschen: Math.round(voll.menschen * teil), mat: voll.mat.map((x) => Math.round(x * teil)) as Material },
        ...{
          orga: stand,
          grab,
          vorrat: freund ? 0.9 : zwischen(p.vorratGegner),
          versorgt: 0.9,
          bereit: 0,
          lage: 0,
          hand: 0,
          kampf: -1,
          befehl: 0,
          erf: c.erfahrung.start,
          takt: 0,
          warte: 0,
        },
      };
      z.brigaden.push(b);
      return b;
    };
    const vorn: Brigade[] = [];
    for (const [ort, , brigaden, soldaten, art, gesehen] of gemeldet) {
      // Alte Meldungen: Die Truppe kann längst woanders sein
      const alt = (z.stunde - gesehen) / Math.max(1, c.aufklaerung.behalten);
      if (!freund && alt > 0.1 && w() < alt * p.altVeraltet) continue;
      const fehler = freund ? 0 : (feld[ort] as number) === 2 ? c.aufklaerung.fehlerNah : c.aufklaerung.fehlerFern;
      const echt = soldaten / Math.max(0.3, 1 + (w() - 0.5) * 2 * fehler);
      const n = Math.max(1, Math.round((brigaden * echt) / Math.max(1, soldaten)));
      for (let i = 0; i < n; i++)
        vorn.push(neu(ort, art, Math.max(300, echt / n), freund ? 0.9 : zwischen(p.orgaGegner), freund ? 0.7 : zwischen(p.stellungGegner)));
    }
    // Was wir nicht sehen: So viele hatte der Staat einmal, ein Teil davon steht irgendwo, wo niemand hinsieht
    const anfang = vorher.brigaden.filter((b) => b.staat === s);
    const rest = freund ? 0 : Math.max(0, Math.round(anfang.length * zwischen(p.staerkeGegner)) - vorn.length);
    const front = l.front(s, -1).filter((i) => z.besitz[i] === s);
    const hinten = netz.depots.filter((d) => z.besitz[d] === s && !feld[d]);
    const nah = hinten.filter((d) => front.some((i) => netz.km(i, d) < p.reserveKm));
    const versteckt: Brigade[] = [];
    for (let i = 0; i < rest; i++) {
      const wo = nah.length && w() < p.reserveNah ? nah : hinten;
      if (!wo.length) break;
      const b = anfang[Math.floor(w() * anfang.length)] as Brigade;
      versteckt.push(neu(wo[Math.floor(w() * wo.length)] as number, b.vorlage - 1, 1e9, 1, 0));
    }
    // Generäle: Wer vorn steht, hält die Front, der Rest ist Reserve
    for (const [truppe, auftrag] of [
      [vorn, "front"],
      [versteckt, "reserve"],
    ] as const) {
      if (!truppe.length) continue;
      const orte = [...new Set(truppe.map((b) => b.ort))];
      const zahl = Math.ceil(truppe.length / c.armee.brigadenJeArmee);
      const anker = streuePunkte(r, orte, orte[0] as number, Math.min(zahl, orte.length));
      const neue = anker.map((i, n) => neueArmee(z, s, `${n + 1}. Armee`, auftrag, i));
      const platz = new Map(neue.map((x) => [x, Math.ceil(truppe.length / neue.length) + 2]));
      for (const b of truppe) {
        const x = neue
          .filter((y) => (platz.get(y) as number) > 0)
          .reduce((q, y) => (netz.km(y.anker, b.ort) < netz.km(q.anker, b.ort) ? y : q));
        b.armee = x.id;
        platz.set(x, (platz.get(x) as number) - 1);
      }
    }
    for (const x of gemeldet) if (!freund) st.sichtungen[x[0]] = [x[5], s, x[2], x[3]];
  }
  partner(z, a, r.netz.km.bind(r.netz));
  // Jeder Gegner sieht uns so, wie wir dort stehen
  l = new Lage(r, z);
  // Vor der Front haben sich beide Seiten eingegraben
  const stellung = Math.min(100, c.armee.bauJeTag * tag);
  for (const s of dabei) for (const i of l.front(s, -1)) if (l.darf(s, i) === OFFEN) z.bau[i] = Math.max(z.bau[i] as number, stellung);
  return z;
}

/** Alles, was uns gehört, kennen wir genau. Anteile sind auf Prozent gerundet. */
function eigenes(z: Zustand, a: Ansicht, ich: number) {
  const st = z.staaten[ich] as StaatLage;
  const { heer, industrie: ind, luft, see } = structuredClone(a);
  st.meldungen = [];
  st.sichtungen = {};
  if (heer) {
    const { reserve, ausbildung, lager, linien, anlauf, wirtschaft, aushebung, stab, vertretung, vorlagen, gefallen, kapituliert } = heer;
    Object.assign(st, {
      reserve,
      ausbildung,
      lager,
      linien,
      anlauf,
      wirtschaft,
      aushebung,
      stab,
      vertretung,
      vorlagen,
      gefallen,
      kapituliert,
    });
    st.rueckhalt = heer.rueckhalt;
    st.verwaltung = heer.verwaltung;
  }
  if (ind) {
    const { mobil, leistung, verschleiss, forschung } = ind;
    Object.assign(st, { mobil, leistung, verschleiss });
    st.forschung = { feld: forschung.feld, anteil: forschung.anteil, stand: forschung.stand };
    st.vorrat = ind.vorrat as typeof st.vorrat;
    st.werkstatt = ind.werkstatt as typeof st.werkstatt;
    st.zufuhr = anteile(ind.zufuhr);
    st.mangel = anteile(ind.mangel);
  }
  if (luft) Object.assign(st, luft);
  if (see)
    Object.assign(st, {
      seestab: see.seestab,
      sperren: see.sperren,
      kaper: see.kaper,
      handel: see.handel / 100,
      einfuhr: see.einfuhr / 100,
    });
  const eigen = structuredClone({ g: a.geschwader, s: a.stellungen, f: a.flotten });
  for (const [n, x] of Object.entries(eigen.g)) z.geschwader.push({ ...x, id: Number(n), staat: ich });
  for (const [n, x] of Object.entries(eigen.s)) z.stellungen.push({ ...x, id: Number(n), staat: ich });
  for (const [n, x] of Object.entries(eigen.f)) z.flotten.push({ ...x, id: Number(n), staat: ich, bekannt: 0 });
  for (const [n, t] of Object.entries(a.truppen)) {
    const g = (i: number) => t[i] as number;
    const see = g(T.lage) === 2;
    const weg = a.wege[n] ?? (g(T.naechste) >= 0 ? [g(T.naechste)] : []);
    // Unterwegs auf See lässt sich nicht nachstellen: Solche Brigaden gelten als angekommen, wenn der Hafen uns gehört
    if (see && z.besitz[g(T.ziel)] !== ich) continue;
    z.brigaden.push({
      id: Number(n),
      staat: ich,
      armee: g(T.armee),
      vorlage: g(T.vorlage),
      ort: see ? g(T.ziel) : g(T.ort),
      posten: -1,
      weg: see ? [] : [...weg],
      fort: g(T.vorstoss) / 100,
      menschen: g(T.menschen),
      mat: [g(T.ausruestung), g(T.fahrzeuge), g(T.panzer), g(T.geschuetze), g(T.granaten)],
      orga: g(T.orga) / 100,
      grab: g(T.grab) / 100,
      vorrat: g(T.vorrat) / 100,
      versorgt: g(T.versorgt) / 100,
      bereit: g(T.bereit),
      lage: see ? 0 : g(T.lage),
      hand: g(T.hand),
      kampf: g(T.kampf) ? z.stunde : -1,
      befehl: g(T.befehl),
      erf: g(T.erf) / 100,
      // Wer auf andere wartet, tut das auch im Nachbau, aber nur bis zur spätesten Stunde
      takt: 0,
      warte: g(T.warte),
    });
  }
  const { armeen, linien, fuehrung, fronten, gruppen, operationen } = structuredClone(a);
  for (const [n, x] of Object.entries(armeen))
    z.armeen.push({
      ...armeeVorgaben(),
      ...x,
      ...linien[n],
      ...(fuehrung[n] as Pick<Armee, "regeln" | "general">),
      id: Number(n),
      staat: ich,
      lauf: null,
    });
  z.fronten = Object.entries(fronten).map(([n, x]) => ({ ...x, id: Number(n), staat: ich }));
  z.gruppen = gruppen.map((x) => ({ ...x, staat: ich }));
  z.operationen = Object.entries(operationen).flatMap(([n, x]) => (offen(x) ? [{ ...x, id: Number(n) }] : []));
}
/** Verbündete in gemeinsamen Operationen: ihre Armeen mit Plan, dazu die Brigaden in ihrer Nähe */
function partner(z: Zustand, a: Ansicht, km: (x: number, y: number) => number) {
  for (const [n, x] of Object.entries(a.partner)) {
    const { tage: _t, bericht: _b, ...plan } = structuredClone(x);
    const id = Number(n);
    const truppe = z.brigaden
      .filter((b) => b.staat === x.staat && km(b.ort, x.anker) < 400)
      .sort((p, q) => km(p.ort, x.anker) - km(q.ort, x.anker));
    if (!truppe.length) continue;
    Object.assign(neueArmee(z, x.staat, x.name, x.auftrag, x.anker), plan, { id });
    for (const b of truppe.slice(0, 16)) b.armee = id;
  }
}

/** Eine Operation einmal durchspielen, vorher auf Wunsch noch Befehle ausführen. Gibt nach jedem Spieltag die Kontrolle zurück, damit die Oberfläche nicht stehen bleibt. */
export function* spieleDurch(
  sim: Sim,
  c: SpielConfig,
  a: Ansicht,
  nummer: number,
  nr: number,
  aktionen: readonly Aktion[] = [],
): Generator<void, Lauf> {
  const { tage } = c.planspiel;
  const z = baueNach(sim, c, a, nr + 1);
  for (const x of aktionen) sim.applyAction(z, a.ich.id, x);
  // Ohne eigene Nummer gilt die Operation, die eben mit den Befehlen entstand
  const operation = nummer || (z.operationen.at(-1)?.id ?? 0);
  const ich = sim.rahmen.nr.get(a.ich.staat ?? "") ?? -1;
  const wir = new Set([ich]);
  for (const w of z.kriege) for (const x of [w.a, w.b]) if (x.includes(ich)) for (const s of x) wir.add(s);
  const o = () => z.operationen.find((x) => x.id === operation);
  const plan = o();
  // Auf einen Befehl von Hand wartet hier niemand: Solche Phasen beginnen einen Tag nach der vorigen
  for (const p of plan?.phasen ?? []) if (p.ab < 0 && p.beginn[0] === P_BEFEHL) p.beginn = [P_STUNDEN, 24];
  if (plan) {
    // Im Durchlauf führt der eigene Staat, auch wenn ein Verbündeter eingeladen hat
    plan.halt = -1;
    if (plan.seit < 0) plan.seit = z.stunde;
  }
  const anfang = z.besitz.slice();
  const st = z.staaten[ich] as StaatLage;
  const vorher = st.gefallen;
  const gewonnen = new Map<number, number>();
  const verloren = new Map<number, number>();
  for (let tag = 0; tag < tage; tag++) {
    for (let h = 0; h < 24; h++) sim.tick(z);
    for (let i = 0; i < anfang.length; i++) {
      if (z.besitz[i] === anfang[i]) continue;
      const war = wir.has(anfang[i] as number);
      const ist = wir.has(z.besitz[i] as number);
      if (war === ist) continue;
      const m = ist ? gewonnen : verloren;
      m.set(i, (m.get(i) ?? 0) | (1 << tag));
    }
    yield;
  }
  const x = o();
  return {
    gewonnen: [...gewonnen],
    verloren: [...verloren],
    phasen: (x?.phasen ?? []).map((p) => ({
      stand: p.stand,
      begonnen: p.ab >= 0,
      tag: p.fertig < 0 ? -1 : (p.fertig - a.zeit.stunde) / 24,
    })),
    verluste: st.gefallen - vorher,
    offen: (x?.phasen ?? []).flatMap((p, i) =>
      p.ab < 0 || p.stand === 100
        ? []
        : p.armeen.flatMap((n): [number, number][] => {
            const y = z.armeen.find((q) => q.id === n);
            return y && y.ziel >= 0 ? [[i, y.ziel]] : [];
          }),
    ),
  };
}
