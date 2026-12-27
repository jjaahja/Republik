/** Truppenzeichen und Angriffspfeile. Rechnet Gruppen nur bei neuen Daten oder anderem Maßstab, zeichnet aus vorgefertigten Bildern. */
import { PARTNERFARBE, FEIND, FREUND, ICH, NEUTRAL, punkt, type Rgb } from "./netz.ts";

/** Eine Brigade oder eine gemeldete fremde Gruppe in einer Zelle */
export interface Trupp {
  /** Nummer der eigenen Brigade, sonst 0 */
  nr: number;
  zelle: number;
  staat: number;
  seite: number;
  brigaden: number;
  soldaten: number;
  /** 0 Infanterie, 1 mechanisiert, 2 Panzer */
  art: number;
  /** Kampffähigkeit 0 bis 100 oder -1, wenn unbekannt */
  orga: number;
  armee: number;
  /** Aufgabe der eigenen Armee: 1 Schwerpunkt, 2 Reserve oder zweite Staffel, sonst 0 */
  rolle: number;
  /** Erfahrung in Stufen, 0 Neulinge bis 3 Veteranen, bei Fremden 1 */
  stufe: number;
  kampf: boolean;
  /** Geschätzt statt gezählt */
  geschaetzt: boolean;
  /** Nur von Satelliten oder Netzen gemeldet */
  fern: boolean;
  /** Alter der Sichtung in Tagen */
  alter: number;
}
export interface Marke {
  p: Rgb;
  seite: number;
  staat: number;
  brigaden: number;
  soldaten: number;
  art: number;
  orga: number;
  kampf: boolean;
  geschaetzt: boolean;
  /** Nur von Satelliten oder Netzen gemeldet */
  fern: boolean;
  alter: number;
  /** Zelle mit den meisten Brigaden dieser Gruppe */
  zelle: number;
  /** Eigene Armee mit den meisten Brigaden hier, sonst 0 */
  armee: number;
  rolle: number;
  /** Mittlere Erfahrung in Stufen, 0 bis 3 */
  stufe: number;
  /** Eigene Brigaden dieser Gruppe */
  ids: number[];
  gewaehlt: boolean;
}
export interface Pfeil {
  von: Rgb;
  nach: Rgb;
  /** Etappe, ab der zweiten nur als dünne Linie. 0 = Vorschau eines Ziels */
  nr: number;
  /** Nummer am Ziel zeigen */
  zaehlt: boolean;
  /** Vorbereitung 0 bis 1 */
  plan: number;
  los: boolean;
  gewaehlt: boolean;
  /** Arm einer Zange: auch spätere Etappen als voller Pfeil, nach außen gebogen (-1 links, 1 rechts), sonst 0 */
  zange: number;
  /** Vorstoß auf eine ganze Linie statt auf einen Ort */
  breit: boolean;
  /** Phase der Operation, 0 ohne */
  phase: number;
  /** Armee eines Verbündeten */
  fremd: boolean;
  /** Schon zurückgelegter Anteil des Wegs, 0 bis 1 */
  weit: number;
  /** So viele Armeen stehen hinter diesem Pfeil */
  zahl: number;
  /** Nummer des Ziels im Plan, wenn sie von `nr` abweicht, weil davor ein Ort umgangen wird */
  nummer?: number;
  /** Farbe der Armeegruppe in der Planungsansicht */
  farbe?: string;
}

const RAD = Math.PI / 180;
const einheit = (p: Rgb): Rgb => {
  const l = Math.hypot(...p) || 1;
  return [p[0] / l, p[1] / l, p[2] / l];
};
/**
 * Fasst Trupps eines Staats zusammen, die näher als `km` beieinander stehen. Die Fächer liegen fest auf der Kugel,
 * damit die Zeichen von Stunde zu Stunde ruhig stehen. Danach rücken Zeichen auseinander, die sich überdecken würden.
 */
export function gruppiere(
  trupps: readonly Trupp[],
  ort: (zelle: number) => [number, number],
  km: number,
  wahl: ReadonlySet<number>,
): Marke[] {
  const grad = km / 111;
  interface Sammlung {
    t: Trupp;
    s: Rgb;
    n: number;
    soldaten: number;
    orga: number;
    bekannt: number;
    kampf: boolean;
    geschaetzt: boolean;
    fern: boolean;
    alter: number;
    arten: [number, number, number];
    zellen: Map<number, number>;
    armeen: Map<number, number>;
    rollen: Map<number, number>;
    stufen: number;
    ids: number[];
    gewaehlt: boolean;
  }
  const m = new Map<string, Sammlung>();
  for (const t of trupps) {
    const [b, l] = ort(t.zelle);
    const gewaehlt = t.nr > 0 && wahl.has(t.nr);
    let fach = `z${t.zelle}`;
    if (km > 45) {
      const reihe = Math.floor(b / grad);
      fach = `${reihe}/${Math.floor((l * Math.max(0.05, Math.cos((reihe + 0.5) * grad * RAD))) / grad)}`;
    }
    const key = `${t.staat}/${fach}/${gewaehlt}`;
    let x = m.get(key);
    if (!x) {
      x = {
        t,
        s: [0, 0, 0],
        n: 0,
        soldaten: 0,
        orga: 0,
        bekannt: 0,
        kampf: false,
        geschaetzt: false,
        fern: true,
        alter: Infinity,
        arten: [0, 0, 0],
        zellen: new Map(),
        armeen: new Map(),
        rollen: new Map(),
        stufen: 0,
        ids: [],
        gewaehlt,
      };
      m.set(key, x);
    }
    const p = punkt(b, l);
    for (let i = 0; i < 3; i++) x.s[i] = (x.s[i] as number) + (p[i] as number) * t.brigaden;
    x.n += t.brigaden;
    if (t.nr) x.ids.push(t.nr);
    x.soldaten += t.soldaten;
    if (t.orga >= 0) {
      x.orga += t.orga * t.brigaden;
      x.bekannt += t.brigaden;
    }
    x.kampf ||= t.kampf;
    x.geschaetzt ||= t.geschaetzt;
    x.fern &&= t.fern;
    x.alter = Math.min(x.alter, t.alter);
    x.arten[t.art] = (x.arten[t.art] ?? 0) + t.brigaden;
    x.zellen.set(t.zelle, (x.zellen.get(t.zelle) ?? 0) + t.brigaden);
    if (t.armee) x.armeen.set(t.armee, (x.armeen.get(t.armee) ?? 0) + t.brigaden);
    x.stufen += t.stufe * t.brigaden;
    x.rollen.set(t.rolle, (x.rollen.get(t.rolle) ?? 0) + t.brigaden);
  }
  const groesster = (a: Map<number, number>) => [...a].reduce((x, y) => (y[1] > x[1] ? y : x), [0, 0])[0];
  const l: Marke[] = [...m.values()].map((x) => ({
    p: einheit(x.s),
    seite: x.t.seite,
    staat: x.t.staat,
    brigaden: x.n,
    soldaten: x.soldaten,
    // Ein Drittel Panzer genügt, damit eine Gruppe als Panzerverband gilt
    art: (x.arten[2] ?? 0) * 3 > x.n ? 2 : ((x.arten[1] ?? 0) + (x.arten[2] ?? 0)) * 2 > x.n ? 1 : 0,
    orga: x.bekannt ? x.orga / x.bekannt : -1,
    kampf: x.kampf,
    geschaetzt: x.geschaetzt,
    fern: x.fern,
    alter: x.alter,
    zelle: groesster(x.zellen),
    armee: groesster(x.armeen),
    rolle: groesster(x.rollen),
    stufe: Math.round(x.stufen / x.n),
    ids: x.ids,
    gewaehlt: x.gewaehlt,
  }));
  if (km > 45) ruecke(l, (km / 6371) * 0.92);
  return l;
}
/** Schiebt zu nahe Zeichen auseinander, über ein Raumgitter, damit auch tausend schnell gehen */
function ruecke(l: Marke[], d: number) {
  for (let runde = 0; runde < 5; runde++) {
    const g = new Map<string, Marke[]>();
    const f = (x: number) => Math.floor(x / d);
    for (const m of l) {
      const key = `${f(m.p[0])},${f(m.p[1])},${f(m.p[2])}`;
      const e = g.get(key);
      if (e) e.push(m);
      else g.set(key, [m]);
    }
    let bewegt = false;
    for (const m of l)
      for (let x = -1; x <= 1; x++)
        for (let y = -1; y <= 1; y++)
          for (let z = -1; z <= 1; z++)
            for (const o of g.get(`${f(m.p[0]) + x},${f(m.p[1]) + y},${f(m.p[2]) + z}`) ?? []) {
              if (o === m || o.staat > m.staat || (o.staat === m.staat && o.zelle >= m.zelle)) continue;
              const v: Rgb = [m.p[0] - o.p[0], m.p[1] - o.p[1], m.p[2] - o.p[2]];
              const w = Math.hypot(...v);
              if (w >= d || w < 1e-9) continue;
              const s = (d - w) / 2 / w;
              m.p = einheit([m.p[0] + v[0] * s, m.p[1] + v[1] * s, m.p[2] + v[2] * s]);
              o.p = einheit([o.p[0] - v[0] * s, o.p[1] - v[1] * s, o.p[2] - v[2] * s]);
              bewegt = true;
            }
    if (!bewegt) return;
  }
}

interface Platz {
  x: number;
  y: number;
  b: number;
}
/**
 * Rückt Truppenzeichen von den Gefechtspunkten weg, damit die Punkte auf der Front frei liegen, und dann voneinander.
 * Weiter als `hoechstens` Bildpunkte verlässt kein Zeichen seinen Ort.
 */
export function raeume(l: readonly Platz[], punkte: readonly { x: number; y: number; r: number }[], hoechstens = 30) {
  const ort = l.map(({ x, y }) => ({ x, y }));
  const setze = (i: number, dx: number, dy: number) => {
    const [z, o] = [l[i] as Platz, ort[i] as { x: number; y: number }];
    z.x = Math.min(o.x + hoechstens, Math.max(o.x - hoechstens, z.x + dx));
    z.y = Math.min(o.y + hoechstens, Math.max(o.y - hoechstens, z.y + dy));
  };
  for (let runde = 0; runde < 5; runde++) {
    let bewegt = false;
    for (let i = 0; i < l.length; i++) {
      const z = l[i] as Platz;
      for (let j = i + 1; j < l.length; j++) {
        const o = l[j] as Platz;
        const oy = HOCH - Math.abs(o.y - z.y);
        if (oy <= 0) continue;
        const ox = (z.b + o.b) / 2 - Math.abs(o.x - z.x);
        if (ox <= 0) continue;
        bewegt = true;
        if (oy <= ox) {
          const s = (o.y >= z.y ? oy : -oy) / 2;
          setze(i, 0, -s);
          setze(j, 0, s);
        } else {
          const s = (o.x >= z.x ? ox : -ox) / 2;
          setze(i, -s, 0);
          setze(j, s, 0);
        }
      }
    }
    // Zuletzt die Punkte: Sie haben Vorrang
    for (const p of punkte)
      for (let i = 0; i < l.length; i++) {
        const z = l[i] as Platz;
        const oy = HOCH / 2 + p.r + 2 - Math.abs(z.y - p.y);
        const ox = z.b / 2 + p.r + 2 - Math.abs(z.x - p.x);
        if (ox <= 0 || oy <= 0) continue;
        bewegt = true;
        if (oy <= ox) setze(i, 0, z.y >= p.y ? oy : -oy);
        else setze(i, z.x >= p.x ? ox : -ox, 0);
      }
    if (!bewegt) return;
  }
}
/** Pfeil auf dem Bildschirm */
export interface Bildpfeil {
  f: Pfeil;
  von: { x: number; y: number };
  nach: { x: number; y: number };
}
/** Armeen mit demselben Ziel teilen sich einen breiten Pfeil, solange sie auf dem Bildschirm nah beieinander starten */
export function buendle(l: readonly Bildpfeil[], nah = 120): Bildpfeil[] {
  const frei: Bildpfeil[] = [];
  const buendel: { l: Bildpfeil[]; von: { x: number; y: number }; nach: { x: number; y: number } }[] = [];
  const mittel = (p: readonly { x: number; y: number }[]) => ({
    x: p.reduce((s, q) => s + q.x, 0) / p.length,
    y: p.reduce((s, q) => s + q.y, 0) / p.length,
  });
  for (const p of l) {
    if (p.f.nr !== 1 || p.f.zange || p.f.fremd) {
      frei.push(p);
      continue;
    }
    const da = buendel.find(
      ({ l: [erster], von, nach }) =>
        erster?.f.los === p.f.los &&
        erster.f.gewaehlt === p.f.gewaehlt &&
        erster.f.breit === p.f.breit &&
        erster.f.farbe === p.f.farbe &&
        Math.hypot(nach.x - p.nach.x, nach.y - p.nach.y) < nah / 4 &&
        Math.hypot(von.x - p.von.x, von.y - p.von.y) < nah,
    );
    if (!da) buendel.push({ l: [p], von: p.von, nach: p.nach });
    else {
      da.l.push(p);
      da.von = mittel(da.l.map((x) => x.von));
      da.nach = mittel(da.l.map((x) => x.nach));
    }
  }
  const schnitt = (l: readonly Bildpfeil[], was: "plan" | "weit") => l.reduce((s, p) => s + p.f[was], 0) / l.length;
  return [
    ...frei,
    ...buendel.map(({ l, von, nach }) => {
      const f = (l[0] as Bildpfeil).f;
      return {
        f: {
          ...f,
          plan: schnitt(l, "plan"),
          weit: schnitt(l, "weit"),
          phase: l.every((p) => p.f.phase === f.phase) ? f.phase : 0,
          zahl: l.length,
        },
        von,
        nach,
      };
    }),
  ];
}

// ---------- Zeichnung ----------

export const TINTE = "#0b2a39";
/** Umriss, der erst beim ersten Zeichnen entsteht. So lässt sich die Rechnung daneben auch ohne Leinwand laden. */
export const pfad = (d: string): (() => Path2D) => {
  let p: Path2D | undefined;
  return () => (p ??= new Path2D(d));
};
export const GRUND = { [NEUTRAL]: "#f3ead0", [ICH]: "#c4ebff", [FREUND]: "#cdf0ea", [FEIND]: "#ffb09c" } as Record<number, string>;
export const HOCH = 24;
const SINNBILD = 27;
const anzahl = (m: Marke) => `${m.geschaetzt ? "~" : ""}${m.brigaden}`;
const bilder = new Map<string, HTMLCanvasElement>();
let bilderDichte = 0;

/** Rahmen eines Zeichens: eigene und verbündete rechteckig, feindliche mit Spitzen, damit man sie auch ohne Farbe unterscheidet */
export function rahmen(s: CanvasRenderingContext2D, x: number, y: number, b: number, h: number, feind: boolean) {
  s.beginPath();
  if (feind) {
    const e = 6;
    s.moveTo(x, y + h / 2);
    s.lineTo(x + e, y);
    s.lineTo(x + b - e, y);
    s.lineTo(x + b, y + h / 2);
    s.lineTo(x + b - e, y + h);
    s.lineTo(x + e, y + h);
    s.closePath();
  } else s.roundRect(x, y, b, h, 3.5);
}
/** Taktische Sinnbilder: gekreuzte Linien für Infanterie, Kettenlaufwerk für Panzer, beides für mechanisiert */
function sinnbild(s: CanvasRenderingContext2D, x: number, y: number, b: number, h: number, art: number) {
  s.lineWidth = 1.5;
  s.strokeStyle = TINTE;
  s.beginPath();
  if (art < 2) {
    s.moveTo(x, y);
    s.lineTo(x + b, y + h);
    s.moveTo(x + b, y);
    s.lineTo(x, y + h);
  }
  if (art > 0) {
    const e = 3;
    s.roundRect(x + e, y + h * 0.27, b - 2 * e, h * 0.46, h * 0.23);
  }
  s.stroke();
}
/** Breite des Zeichens in Bildpunkten */
export const breiteVon = (m: Marke) => SINNBILD + 9 + anzahl(m).length * 8 + (m.seite === FEIND ? 8 : 0);

function bildVon(m: Marke, d: number): HTMLCanvasElement {
  if (bilderDichte !== d || bilder.size > 1500) {
    bilder.clear();
    bilderDichte = d;
  }
  const orga = m.orga < 0 ? -1 : Math.round(m.orga / 10);
  const text = anzahl(m);
  const key = `${m.seite}|${m.art}|${text}|${orga}|${m.gewaehlt}|${m.kampf}|${m.fern}|${m.rolle}|${m.stufe}`;
  const da = bilder.get(key);
  if (da) return da;
  const b = breiteVon(m);
  const rand = 6;
  const c = document.createElement("canvas");
  c.width = Math.ceil((b + rand * 2) * d);
  c.height = Math.ceil((HOCH + rand * 2) * d);
  const s = c.getContext("2d") as CanvasRenderingContext2D;
  s.scale(d, d);
  s.translate(rand, rand);
  const feind = m.seite === FEIND;
  if (m.gewaehlt) {
    rahmen(s, -3.5, -3.5, b + 7, HOCH + 7, feind);
    s.fillStyle = "#ffffff";
    s.fill();
  }
  rahmen(s, 0, 0, b, HOCH, feind);
  s.fillStyle = GRUND[m.seite] ?? "#ffffff";
  s.shadowColor = "rgb(4 20 29 / 0.45)";
  s.shadowBlur = 5 * d;
  s.shadowOffsetY = 1.5 * d;
  s.fill();
  s.shadowColor = "transparent";
  s.save();
  s.clip();
  const x = feind ? 8 : 0;
  sinnbild(s, x, 0, SINNBILD, HOCH, m.art);
  s.fillStyle = TINTE;
  s.fillRect(x + SINNBILD, 0, 1.5, HOCH);
  if (orga >= 0) {
    s.fillStyle = "rgb(11 42 57 / 0.28)";
    s.fillRect(0, HOCH - 4, b, 4);
    s.fillStyle = orga >= 6 ? "#1d7f56" : orga >= 3 ? "#b36a00" : "#b3261e";
    s.fillRect(0, HOCH - 4, (b * orga) / 10, 4);
  }
  s.restore();
  s.lineWidth = m.kampf ? 2.6 : 1.6;
  s.strokeStyle = m.kampf ? "#b3261e" : TINTE;
  if (m.fern) s.setLineDash([4, 3]);
  rahmen(s, 0, 0, b, HOCH, feind);
  s.stroke();
  s.setLineDash([]);
  s.fillStyle = TINTE;
  s.font = '700 13.5px "Archivo Variable", sans-serif';
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.fillText(text, x + SINNBILD + 1 + (b - x * 2 - SINNBILD) / 2, HOCH / 2 - (orga >= 0 ? 1 : -0.5));
  if (m.rolle) {
    // Kleine Ecke oben links: Raute für den Schwerpunkt, Ring für Truppen in Bereitschaft
    s.beginPath();
    if (m.rolle === 1) {
      s.moveTo(0, -5.5);
      s.lineTo(5.5, 0);
      s.lineTo(0, 5.5);
      s.lineTo(-5.5, 0);
      s.closePath();
    } else s.arc(0, 0, 4.2, 0, 7);
    s.lineWidth = m.rolle === 1 ? 1.6 : 2.6;
    s.fillStyle = m.rolle === 1 ? "#f2c14e" : "#ffffff";
    s.strokeStyle = TINTE;
    s.fill();
    s.stroke();
  }
  if (m.stufe > 1) {
    // Winkel oben rechts: einer für erfahrene Truppen, zwei für Veteranen
    s.lineJoin = "miter";
    for (let i = 1; i < m.stufe; i++) {
      const y = i * 4.5 - 6;
      s.beginPath();
      s.moveTo(b - 13, y + 4);
      s.lineTo(b - 8, y);
      s.lineTo(b - 3, y + 4);
      s.strokeStyle = TINTE;
      s.lineWidth = 4.6;
      s.stroke();
      s.strokeStyle = "#f2c14e";
      s.lineWidth = 2;
      s.stroke();
    }
  }
  bilder.set(key, c);
  return c;
}
/** Zeichnet das Zeichen mittig auf den Punkt */
export function zeichne(s: CanvasRenderingContext2D, m: Marke, x: number, y: number, d: number) {
  const b = bildVon(m, d);
  // Alte Sichtungen verblassen
  s.globalAlpha = m.alter > 0 ? Math.max(0.4, 0.85 - m.alter * 0.06) : 1;
  s.drawImage(b, x - b.width / d / 2, y - b.height / d / 2, b.width / d, b.height / d);
  s.globalAlpha = 1;
}

/**
 * Gebogener Pfeil vom Frontabschnitt zum Ziel. Hell mit dünnem Rand: Der Plan wird vorbereitet, die Füllung zeigt wie weit.
 * Kräftig: Der Angriff läuft, dunkel ist der Weg, der schon geschafft ist. Je mehr Armeen, desto breiter.
 */
export function zeichnePfeil(s: CanvasRenderingContext2D, a: { x: number; y: number }, z: { x: number; y: number }, f: Pfeil) {
  const lang = Math.hypot(z.x - a.x, z.y - a.y);
  if (lang < 14) return;
  const farbe = f.fremd ? PARTNERFARBE : (f.farbe ?? "#0b5f92");
  const dx = (z.x - a.x) / lang;
  const dy = (z.y - a.y) / lang;
  const bauch = lang * (f.zange ? 0.28 * f.zange : 0.13);
  const m = { x: (a.x + z.x) / 2 - dy * bauch, y: (a.y + z.y) / 2 + dx * bauch };
  const kopf = Math.min(f.breit ? 34 : 18 + 4 * Math.min(f.zahl, 5), lang * 0.4);
  const n = 18;
  const bahn = (t: number) => {
    const u = 1 - t;
    return {
      x: u * u * a.x + 2 * u * t * m.x + t * t * z.x,
      y: u * u * a.y + 2 * u * t * m.y + t * t * z.y,
      rx: 2 * u * (m.x - a.x) + 2 * t * (z.x - m.x),
      ry: 2 * u * (m.y - a.y) + 2 * t * (z.y - m.y),
    };
  };
  if (f.nr !== 1 && !(f.zange && f.nr)) {
    // Spätere Etappen und Vorschau: schmale gestrichelte Linie
    s.beginPath();
    s.moveTo(a.x, a.y);
    s.quadraticCurveTo(m.x, m.y, z.x, z.y);
    s.lineCap = "round";
    s.strokeStyle = "rgb(255 255 255 / 0.85)";
    s.lineWidth = 6;
    s.stroke();
    s.setLineDash([3, 8]);
    s.strokeStyle = farbe;
    s.lineWidth = 3;
    s.stroke();
    s.setLineDash([]);
    s.lineCap = "butt";
    return;
  }
  const ende = 1 - kopf / lang;
  const [dick, spitz] = f.breit ? [Math.min(38, lang * 0.3), 0.35] : [Math.min(9 + 5 * Math.min(f.zahl, 5), lang * 0.2), 0.5];
  const breit = (t: number) => dick * (1 - spitz * (t / ende)) * 0.5 + 1.5;
  const links: [number, number][] = [];
  const rechts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * ende;
    const p = bahn(t);
    const l = Math.hypot(p.rx, p.ry) || 1;
    const w = breit(t);
    links.push([p.x - (p.ry / l) * w, p.y + (p.rx / l) * w]);
    rechts.push([p.x + (p.ry / l) * w, p.y - (p.rx / l) * w]);
  }
  const e = bahn(ende);
  const l = Math.hypot(e.rx, e.ry) || 1;
  const k = kopf * (f.breit ? 0.75 : 0.52);
  const form = new Path2D();
  form.moveTo(...(links[0] as [number, number]));
  for (const p of links) form.lineTo(...p);
  form.lineTo(e.x - (e.ry / l) * k, e.y + (e.rx / l) * k);
  form.lineTo(z.x, z.y);
  form.lineTo(e.x + (e.ry / l) * k, e.y - (e.rx / l) * k);
  for (const p of rechts.reverse()) form.lineTo(...p);
  form.closePath();
  s.lineJoin = "round";
  s.strokeStyle = f.gewaehlt ? "#ffffff" : "rgb(255 255 255 / 0.75)";
  s.lineWidth = f.gewaehlt ? 5 : 3.5;
  s.stroke(form);
  const anteil = f.los ? f.weit : f.plan;
  // In der Planungsansicht trägt jeder Pfeil die Farbe seiner Gruppe: hell, solange er nur geplant ist
  const eigen = !f.fremd && f.farbe !== undefined;
  s.fillStyle = eigen
    ? "rgb(255 255 255 / 0.72)"
    : f.fremd
      ? f.los
        ? farbe
        : "rgb(203 240 220 / 0.6)"
      : f.los
        ? "rgb(52 146 199 / 0.88)"
        : "rgb(196 235 255 / 0.5)";
  s.fill(form);
  if (eigen) {
    s.globalAlpha = f.los ? 0.75 : 0.35;
    s.fillStyle = farbe;
    s.fill(form);
    s.globalAlpha = 1;
  }
  if (anteil > 0) {
    s.save();
    s.clip(form);
    // Halbebene quer zur Richtung, wächst mit der Vorbereitung oder dem Weg
    const r = lang * anteil;
    s.translate(a.x, a.y);
    s.rotate(Math.atan2(dy, dx));
    s.fillStyle = f.los && !f.fremd && !eigen ? "#07415f" : farbe;
    s.fillRect(-20, -lang, r + 20, lang * 2);
    s.restore();
  }
  s.strokeStyle = TINTE;
  s.lineWidth = 1.4;
  s.stroke(form);
}
