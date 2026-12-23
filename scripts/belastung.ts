/**
 * Belastungsprobe: Schafft ein Tick mit 3.000 Brigaden auf der echten Karte weniger als 25 ms?
 *
 *   npm run belastung [Brigaden] [Spielstunden]
 *
 * Das ist ein Messaufbau mit vereinfachten Regeln, nicht das Spiel. Er rechnet dieselben Arbeitsschritte in
 * derselben Menge, die der Landkrieg braucht: Aufklärung je Seite, Nachschubnetz, Befehle, Wege, Marsch, Kampf.
 * Seine Zahlen sind Platzhalter und stehen deshalb nicht in spiel.config.ts.
 */
import { KEIN_NACHBAR } from "../src/shared/karte.ts";
import { leseKarte } from "./karte/lesen.ts";

const BRIGADEN = Number(process.argv[2] ?? 3000);
const STUNDEN = Number(process.argv[3] ?? 1500);
const GRENZE_MS = 25;
const k = leseKarte();
const N = k.n;
let saat = 20260101;
const zufall = () => {
  saat = (saat + 0x6d2b79f5) >>> 0;
  let t = Math.imul(saat ^ (saat >>> 15), saat | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---------- Seiten: zehn Blöcke, sieben Kriegsschauplätze gleichzeitig ----------

const BLOECKE = [
  "USA CAN GBR FRA DEU POL ITA ESP NLD BEL DNK NOR SWE FIN EST LVA LTU CZE SVK HUN ROU BGR GRC UKR HRV SVN AUT CHE",
  "RUS BLR KAZ",
  "CHN PRK",
  "IND",
  "PAK",
  "IRN IRQ SYR",
  "SAU ISR JOR KWT ARE OMN EGY",
  "KOR JPN TWN",
  "SDN ETH ERI",
  "MMR THA LAO VNM KHM",
];
const FEINDE: [number, number][] = [
  [0, 1],
  [2, 3],
  [3, 4],
  [5, 6],
  [2, 7],
  [6, 8],
  [2, 9],
];
const S = BLOECKE.length;
const NEUTRAL = 255;
const staatSeite = k.staaten.map((s) => {
  const i = BLOECKE.findIndex((b) => b.split(" ").includes(s.id));
  return i < 0 ? NEUTRAL : i;
});
const feind = new Uint8Array(256 * 256);
for (const [a, b] of FEINDE) feind[a * 256 + b] = feind[b * 256 + a] = 1;
const besitz = Uint8Array.from(k.kontrolle, (s) => staatSeite[s] as number);
const nb = k.nachbarn;
const anFront = (i: number) => {
  for (let e = 0; e < 6; e++) {
    const n = nb[i * 6 + e] as number;
    if (n !== KEIN_NACHBAR && feind[(besitz[i] as number) * 256 + (besitz[n] as number)]) return true;
  }
  return false;
};

// ---------- Brigaden als typisierte Felder ----------

const ort = new Uint32Array(BRIGADEN);
const seite = new Uint8Array(BRIGADEN);
const ziel = new Uint32Array(BRIGADEN).fill(KEIN_NACHBAR); // Nachbarzelle, in die marschiert oder angegriffen wird
const weg = new Float32Array(BRIGADEN); // Anteil des Marschs zur Zielzelle
const staerke = new Float32Array(BRIGADEN).fill(1);
const orga = new Float32Array(BRIGADEN).fill(1);
const vorrat = new Float32Array(BRIGADEN).fill(1);
const eingraben = new Float32Array(BRIGADEN);
const schaden = new Float32Array(BRIGADEN);
const kopf = new Int32Array(N).fill(-1); // verkettete Liste: Brigaden je Zelle
const naechste = new Int32Array(BRIGADEN);
const angriffKopf = new Int32Array(N).fill(-1); // Brigaden, die diese Zelle angreifen
const angriffNaechste = new Int32Array(BRIGADEN);

{
  const front: number[][] = Array.from({ length: S }, () => []);
  const land: number[][] = Array.from({ length: S }, () => []);
  for (let i = 0; i < N; i++) {
    const s = besitz[i] as number;
    if (s === NEUTRAL) continue;
    land[s]?.push(i);
    if (anFront(i)) front[s]?.push(i);
  }
  for (let b = 0; b < BRIGADEN; b++) {
    const s = b % S;
    seite[b] = s;
    // Vier von fünf stehen an der Front, der Rest marschiert aus dem Hinterland an
    const l = (zufall() < 0.8 && front[s]?.length ? front[s] : land[s]) as number[];
    ort[b] = l[Math.floor(zufall() * l.length)] as number;
  }
}

const TEMPO = [1, 0.7, 0.35, 0.55, 0.6, 0.8, 0.4, 0.6, 0.3]; // nach Gelände
const DECKUNG = [1, 0.75, 0.5, 0.7, 0.45, 1, 0.8, 0.9, 0.8];
/** Aufwand für einen Schritt über Kante e, in ganzen Zahlen für die Fächerwarteschlange */
const aufwand = new Uint8Array(N * 6);
for (let i = 0; i < N; i++)
  for (let e = 0; e < 6; e++) {
    const bit = 1 << e;
    const g = TEMPO[k.gelaende[i] as number] as number;
    const grund = (k.schiene[i] as number) & bit ? 2 : (k.fern[i] as number) & bit ? 4 : (k.strasse[i] as number) & bit ? 6 : 10 / g;
    aufwand[i * 6 + e] = Math.round(grund + ((k.fluss[i] as number) & bit ? 3 : 0));
  }

// ---------- Aufklärung ----------

const lage = Array.from({ length: S }, () => new Uint8Array(N));
const marke = new Uint32Array(N);
let markenNr = 0;
const schlange = new Uint32Array(N);
function aufklaerung() {
  for (const l of lage) for (let i = 0; i < N; i++) l[i] = ((l[i] as number) * 243) >> 8;
  for (let b = 0; b < BRIGADEN; b++) {
    if ((staerke[b] as number) <= 0) continue;
    const l = lage[seite[b] as number] as Uint8Array;
    markenNr++;
    let ende = 1;
    let von = 0;
    schlange[0] = ort[b] as number;
    marke[ort[b] as number] = markenNr;
    for (let r = 0; r < 3; r++) {
      const wert = 255 - r * 80;
      const bis = ende;
      for (; von < bis; von++) {
        const i = schlange[von] as number;
        if ((l[i] as number) < wert) l[i] = wert;
        if (r === 2) continue;
        for (let e = 0; e < 6; e++) {
          const n = nb[i * 6 + e] as number;
          if (n !== KEIN_NACHBAR && marke[n] !== markenNr) {
            marke[n] = markenNr;
            schlange[ende++] = n;
          }
        }
      }
    }
  }
}

// ---------- Entfernungsfelder: Nachschub ab Depot und Weg zur Front ----------

const FAECHER = 64;
/** Dijkstra mit Fächern. Aufwände sind kleine ganze Zahlen, deshalb braucht es keinen Haufen. */
function felder(quellen: number[], s: number, kosten: Uint16Array, eltern: Uint32Array | null, reihe: Uint32Array | null): number {
  kosten.fill(65535);
  const f: number[][] = Array.from({ length: FAECHER }, () => []);
  for (const q of quellen) {
    kosten[q] = 0;
    f[0]?.push(q);
  }
  let offen = quellen.length;
  let n = 0;
  for (let d = 0; offen; d++) {
    const fach = f[d % FAECHER] as number[];
    while (fach.length) {
      const i = fach.pop() as number;
      offen--;
      if (kosten[i] !== d) continue;
      if (reihe) reihe[n++] = i;
      for (let e = 0; e < 6; e++) {
        const m = nb[i * 6 + e] as number;
        if (m === KEIN_NACHBAR || besitz[m] !== s) continue;
        const x = d + (aufwand[i * 6 + e] as number);
        if (x < (kosten[m] as number)) {
          kosten[m] = x;
          if (eltern) eltern[m] = i;
          f[x % FAECHER]?.push(m);
          offen++;
        }
      }
    }
  }
  return n;
}
const depots: number[][] = Array.from({ length: S }, () => []);
for (const o of k.orte) {
  let best = -1;
  let min = 1;
  for (let i = 0; i < N; i++) {
    const d = (((k.breite[i] as number) / 32767) * 90 - o.b) ** 2 + (((k.laenge[i] as number) / 32767) * 180 - o.l) ** 2;
    if (d < min) {
      min = d;
      best = i;
    }
  }
  const s = best < 0 ? NEUTRAL : (besitz[best] as number);
  if (s !== NEUTRAL && (o.haupt || o.bev > 1e6)) depots[s]?.push(best);
}
const zurFront = Array.from({ length: S }, () => new Uint16Array(N));
const kosten = new Uint16Array(N);
const eltern = new Uint32Array(N);
const reihe = new Uint32Array(N);
const bedarf = new Float32Array(N);
const versorgt = new Float32Array(N);
function nachschub(s: number) {
  const n = felder(
    (depots[s] as number[]).filter((i) => besitz[i] === s),
    s,
    kosten,
    eltern,
    reihe,
  );
  bedarf.fill(0);
  versorgt.fill(0);
  for (let b = 0; b < BRIGADEN; b++)
    if (seite[b] === s && (staerke[b] as number) > 0) bedarf[ort[b] as number] = (bedarf[ort[b] as number] as number) + 1;
  // Bedarf von außen zum Depot aufsummieren, dann Kapazität von innen nach außen verteilen
  for (let r = n - 1; r >= 0; r--) {
    const i = reihe[r] as number;
    if (kosten[i]) bedarf[eltern[i] as number] = (bedarf[eltern[i] as number] as number) + (bedarf[i] as number);
  }
  for (let r = 0; r < n; r++) {
    const i = reihe[r] as number;
    const kap = k.schiene[i] ? 60 : k.fern[i] ? 30 : k.strasse[i] ? 14 : 4;
    const hier = Math.min(1, kap / Math.max(1, bedarf[i] as number)) * Math.exp(-(kosten[i] as number) / 260);
    versorgt[i] = kosten[i] ? Math.min(versorgt[eltern[i] as number] as number, hier) : 1;
  }
  for (let b = 0; b < BRIGADEN; b++)
    if (seite[b] === s)
      vorrat[b] = Math.min(1, Math.max(0, (vorrat[b] as number) + 0.25 * ((versorgt[ort[b] as number] as number) - 0.35)));
}
function frontfeld(s: number) {
  const q: number[] = [];
  for (let i = 0; i < N; i++) if (besitz[i] === s && anFront(i)) q.push(i);
  if (q.length) felder(q, s, zurFront[s] as Uint16Array, null, null);
}

// ---------- Eine Spielstunde ----------

let gefechte = 0;
let eroberungen = 0;
const angegriffen: number[] = [];
function tick(t: number) {
  aufklaerung();
  // Die teuren Felder je Seite alle vier Stunden, reihum
  for (let s = 0; s < S; s++)
    if ((t + s) % 4 === 0) {
      nachschub(s);
      frontfeld(s);
    }
  kopf.fill(-1);
  angriffKopf.fill(-1);
  angegriffen.length = 0;
  for (let b = 0; b < BRIGADEN; b++) {
    if ((staerke[b] as number) <= 0) continue;
    const i = ort[b] as number;
    naechste[b] = kopf[i] as number;
    kopf[i] = b;
  }
  // Befehle
  for (let b = 0; b < BRIGADEN; b++) {
    if ((staerke[b] as number) <= 0) continue;
    const i = ort[b] as number;
    const s = seite[b] as number;
    const z = ziel[b] as number;
    if (z !== KEIN_NACHBAR && (besitz[z] === s || feind[s * 256 + (besitz[z] as number)]) && (orga[b] as number) > 0.3) continue;
    ziel[b] = KEIN_NACHBAR;
    weg[b] = 0;
    if ((orga[b] as number) < 0.6) continue;
    let best = KEIN_NACHBAR;
    let wert = 0.35;
    const sicht = lage[s] as Uint8Array;
    const f = zurFront[s] as Uint16Array;
    for (let e = 0; e < 6; e++) {
      const n = nb[i * 6 + e] as number;
      if (n === KEIN_NACHBAR) continue;
      if (feind[s * 256 + (besitz[n] as number)]) {
        let gegner = 0;
        for (let g = kopf[n] as number; g >= 0; g = naechste[g] as number) gegner += (staerke[g] as number) * (orga[g] as number);
        const x = (((sicht[n] as number) / 255) * (vorrat[b] as number)) / (0.4 + gegner) + zufall() * 0.2;
        if (x > wert) {
          wert = x;
          best = n;
        }
      } else if (besitz[n] === s && (f[n] as number) < (f[i] as number) && wert < 0.36) best = n;
    }
    ziel[b] = best;
  }
  // Marsch und Angriff
  for (let b = 0; b < BRIGADEN; b++) {
    const z = ziel[b] as number;
    if ((staerke[b] as number) <= 0) continue;
    if (z === KEIN_NACHBAR) {
      eingraben[b] = Math.min(1, (eingraben[b] as number) + 0.01);
      orga[b] = Math.min(1, (orga[b] as number) + 0.02 * (vorrat[b] as number));
      continue;
    }
    eingraben[b] = 0;
    if (feind[(seite[b] as number) * 256 + (besitz[z] as number)] && (kopf[z] as number) >= 0) {
      if ((angriffKopf[z] as number) < 0) angegriffen.push(z);
      angriffNaechste[b] = angriffKopf[z] as number;
      angriffKopf[z] = b;
      continue;
    }
    weg[b] = (weg[b] as number) + 0.12 * (TEMPO[k.gelaende[z] as number] as number);
    if ((weg[b] as number) >= 1) {
      if (besitz[z] !== seite[b]) {
        besitz[z] = seite[b] as number;
        eroberungen++;
      }
      ort[b] = z;
      ziel[b] = KEIN_NACHBAR;
      weg[b] = 0;
    }
  }
  // Kampf
  gefechte += angegriffen.length;
  for (const z of angegriffen) {
    const deckung = DECKUNG[k.gelaende[z] as number] as number;
    let an = 0;
    let ab = 0;
    let na = 0;
    let nd = 0;
    for (let b = angriffKopf[z] as number; b >= 0; b = angriffNaechste[b] as number) {
      if (++na > 8) continue; // Frontbreite, der Rest ist Reserve
      an += (staerke[b] as number) * (0.3 + 0.7 * (vorrat[b] as number)) * (0.4 + (lage[seite[b] as number]?.[z] ?? 0) / 425);
    }
    for (let b = kopf[z] as number; b >= 0; b = naechste[b] as number) {
      if (++nd > 8) continue;
      ab += (staerke[b] as number) * (0.3 + 0.7 * (vorrat[b] as number)) * (1 + (eingraben[b] as number));
    }
    for (let b = angriffKopf[z] as number; b >= 0; b = angriffNaechste[b] as number) schaden[b] = (0.02 * ab) / na;
    for (let b = kopf[z] as number; b >= 0; b = naechste[b] as number) schaden[b] = (0.02 * an * deckung) / nd;
  }
  for (let b = 0; b < BRIGADEN; b++) {
    const x = schaden[b] as number;
    if (!x) continue;
    schaden[b] = 0;
    staerke[b] = (staerke[b] as number) - x * 0.15;
    orga[b] = Math.max(0, (orga[b] as number) - x * 2);
    if ((orga[b] as number) > 0.1 && (staerke[b] as number) > 0.15) continue;
    // Rückzug in die beste eigene Nachbarzelle, eingekesselt heißt vernichtet. Ersatz kommt am Depot, damit die Last gleich bleibt.
    let flucht = -1;
    for (let e = 0; e < 6; e++) {
      const n = nb[(ort[b] as number) * 6 + e] as number;
      if (n !== KEIN_NACHBAR && besitz[n] === seite[b] && !((angriffKopf[n] as number) >= 0)) flucht = n;
    }
    ziel[b] = KEIN_NACHBAR;
    weg[b] = 0;
    if (flucht >= 0 && (staerke[b] as number) > 0.15) ort[b] = flucht;
    else {
      const d = (depots[seite[b] as number] as number[]).filter((i) => besitz[i] === seite[b]);
      staerke[b] = d.length ? 1 : 0;
      orga[b] = 0.7;
      vorrat[b] = 1;
      if (d.length) ort[b] = d[Math.floor(zufall() * d.length)] as number;
    }
  }
}

// ---------- Messen ----------

for (let t = 0; t < 40; t++) tick(t); // Aufwärmen für den Übersetzer von V8
gefechte = 0;
eroberungen = 0;
const zeiten: number[] = [];
for (let t = 40; t < 40 + STUNDEN; t++) {
  const t0 = performance.now();
  tick(t);
  zeiten.push(performance.now() - t0);
}
zeiten.sort((a, b) => a - b);
const mittel = zeiten.reduce((a, x) => a + x, 0) / zeiten.length;
const p = (q: number) => zeiten[Math.min(zeiten.length - 1, Math.floor(zeiten.length * q))] as number;
const t0 = performance.now();
const stand = [ort, seite, ziel, weg, staerke, orga, vorrat, eingraben, besitz].map((f) => new Uint8Array(f.buffer.slice(0)));
const sichern = performance.now() - t0;
console.log(`${BRIGADEN} Brigaden, ${S} Seiten, ${STUNDEN} Spielstunden, Karte mit ${N} Zellen`);
console.log(`Je Tick: ${(gefechte / STUNDEN).toFixed(0)} Gefechte, ${(eroberungen / STUNDEN).toFixed(1)} Zellen wechseln den Besitzer`);
console.log(
  `Mittel ${mittel.toFixed(2)} ms, 95 % unter ${p(0.95).toFixed(2)} ms, 99 % unter ${p(0.99).toFixed(2)} ms, höchstens ${p(1).toFixed(2)} ms`,
);
console.log(`Zustand ${(stand.reduce((a, x) => a + x.length, 0) / 1024).toFixed(0)} KB roh, kopiert in ${sichern.toFixed(2)} ms`);
const gut = p(0.99) < GRENZE_MS;
console.log(gut ? `Bestanden: unter ${GRENZE_MS} ms.` : `Nicht bestanden: Grenze ${GRENZE_MS} ms.`);
process.exit(gut ? 0 : 1);
