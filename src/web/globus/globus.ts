/** Der Globus: Kamera, Bedienung, Zeichnen und Beschriftung. Gezeichnet wird nur, wenn sich etwas ändert. */
import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  DataTexture,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  type PixelFormat,
  RawShaderMaterial,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";
import { breite, GELAENDE, KEIN_NACHBAR, KEINE_SEE, type Karte, laenge } from "../../shared/karte.ts";
import type { Weltdaten } from "./laden.ts";
import {
  DICHTE,
  dichteStufe,
  farbeVon,
  type Bewegung,
  type Frontkante,
  frontkanten,
  frontlinien,
  GELAENDEFARBE,
  grenzen,
  grenzsaum,
  punkt,
  NACHTLAND,
  type Rgb,
  type Schriftzug,
  SCHRIFTPROBE,
  SEITENFARBE,
  schriftzug,
  type Strecken,
  staatsfarben,
  Umrisse,
  umriss,
  VERSORGUNG,
  VORHERSAGE,
  verkehr,
} from "./netz.ts";
import {
  type Luftbild,
  OHNE,
  PLATZHOCH,
  type PlatzDa,
  ring,
  stelle,
  zeichneEinschlag,
  zeichneFlug,
  zeichneHimmel,
  zeichneKreis,
  zeichnePlatz,
} from "./luftbild.ts";
import { breiteVon, buendle, gruppiere, HOCH, type Marke, type Pfeil, raeume, type Trupp, zeichne, zeichnePfeil } from "./marken.ts";
import {
  RUHIG,
  type Seebild,
  type SchiffeDa,
  SCHIFFHOCH,
  stelleSchiffe,
  type Versenkt,
  zeichneEnge,
  zeichneHandel,
  zeichneKopf,
  zeichneKurs,
  zeichneSchiffe,
  zeichneVersenkt,
} from "./seebild.ts";
import {
  formeKessel,
  KESSELHOCH,
  type Kesselform,
  type Kesselzeichen,
  kesseltext,
  zeichneKesselflaeche,
  zeichneKesselschild,
} from "./kesselbild.ts";
import {
  type Eingabe,
  formePlan,
  GRIFFWEITE,
  LEERER_PLAN,
  type Planform,
  SCHILDHOCH,
  schildbreite,
  zeichneFadenkreuz,
  zeichneFront,
  zeichneGriff,
  zeichneLinie,
  zeichneSchild,
  zeichneSpur,
  zeichneStreifen,
  zeichneStufe,
} from "./planbild.ts";
import { KUGEL, LINIEN, ZELLEN } from "./shader.ts";
import {
  type Gefechtsgruppe,
  type Gefechtszeichen,
  radius,
  sammle,
  type Wechsel,
  type Weg,
  mitteVon,
  zeichneEtappe,
  namensbreite,
  zeichneKaempfer,
  zeichnePhase,
  zeichneGefecht,
  zeichneAtomschlag,
  zeichneGelaende,
  zeichneSchub,
  zeichneWechsel,
  zeichneWeg,
} from "./zeichen.ts";

export type Ebene = "staaten" | "luft" | "see" | "nachschub" | "gelaende" | "menschen" | "verkehr";
export type { Eingabe, Kesselzeichen, Gefechtszeichen, Luftbild, Marke, Pfeil, Seebild, Trupp, Wechsel, Weg };
/** Was unter Finger oder Mauszeiger liegt */
export interface Tipp {
  zelle: number | null;
  marke: Marke | null;
  /** Umkämpfte Zelle, wenn ein Gefechtszeichen getroffen ist */
  gefecht: number | null;
  /** Nummer eines Kessels, dessen Schild getroffen ist */
  kessel: number | null;
  /** Flugplatz, nur auf der Ebene „Luft“ */
  platz: PlatzDa | null;
  /** Schiffe auf See oder im Hafen, nur auf der Ebene „See“ */
  schiffe: SchiffeDa | null;
  /** Seezone unter dem Finger, an Land die vor dieser Küste, sonst -1 */
  seezone: number;
  /** Mit Umschalt- oder Steuerungstaste */
  dazu: boolean;
  /** Mit Alt-Taste */
  alt: boolean;
  /** Nummer des Griffs, der getroffen ist */
  griff: number | null;
  /** Auf der rechten Hälfte der Karte */
  rechts: boolean;
  /** Mit der Maus gezeigt. Finger und Tastatur haben vorher keine Vorschau gesehen. */
  zeiger: boolean;
}
export interface Bedienung {
  tippe: (t: Tipp) => void;
  /** Rechte Maustaste */
  rechts: (t: Tipp) => void;
  /** Eigene Brigaden in einem aufgezogenen Rahmen */
  rahme: (ids: number[]) => void;
  /** Mit einem Finger gezeichnete Spur, Zelle für Zelle */
  zeichne: (zellen: number[]) => void;
  /** Ein Griff wird gezogen. fertig: Der Finger ist wieder oben. Zelle -1: abgebrochen */
  griff: (nr: number, zelle: number, fertig: boolean) => void;
  /** Der Mauszeiger ruht auf einem Zeichen, null: auf keinem mehr. Beim Zielen auch auf leerem Land. */
  schwebe: (x: Schwebe | null) => void;
  /** Gewählte Verbände werden auf eine Zelle gezogen, null: daneben. fertig: losgelassen */
  zieheTruppen: (x: Schwebe | null, fertig: boolean) => void;
}
/** Zeichen unter dem Mauszeiger und seine Stelle auf dem Bildschirm */
export interface Schwebe {
  x: number;
  y: number;
  marke: Marke | null;
  gefecht: Gefechtsgruppe | null;
  /** Gemeinte Zelle, nur beim Zielen, sonst -1 */
  zelle: number;
}
const KEINE: ReadonlySet<number> = new Set();
const ERDRADIUS = 6371;
const RAD = Math.PI / 180;
const OEFFNUNG = Math.tan(15 * RAD);
const NAEHE = 0.035;
const LEER = new Vector4(0, 0, 0, 0);
/** Linienfarben je Ansicht: Regionsgrenze, Staatsgrenze */
const TAG = [new Vector4(1, 1, 1, 0.42), new Vector4(0.05, 0.17, 0.23, 0.86)];
const NACHT = [new Vector4(0.72, 0.88, 0.92, 0.13), new Vector4(0.72, 0.88, 0.92, 0.55)];
const LANDSCHRIFT = '600 semi-expanded SIZEpx "Archivo Variable", sans-serif';
const ORTSCHRIFT = '"Archivo Variable", sans-serif';
export const SCHRIFTEN = [LANDSCHRIFT.replace("SIZE", "16"), `600 12px ${ORTSCHRIFT}`];
const NACHTS: Ebene[] = ["luft", "see", "menschen", "verkehr", "nachschub"];
const WEGE: Ebene[] = ["verkehr", "nachschub"];
/** So oft werden Farbsaum und Ländernamen nach Besitzwechseln höchstens nachgezogen */
const NACHZUG_MS = 6000;
/** Lufthoheit: Feind, umkämpft, wir */
const LUFTSCHLECHT = farbeVon("#d8705a");
const LUFTMITTE = farbeVon("#5f747c");
const LUFTGUT = farbeVon("#55a9d4");
/** Ebenen mit eigenen Zeichen statt der Truppen */
const OHNE_HEER: Ebene[] = ["luft", "see"];
const START = { b: 47, l: 14, h: 2.2 };
/** Buchstabenbreiten für Ländernamen, einmal gemessen */
function messeMit(s: CanvasRenderingContext2D) {
  const breiten = new Map<string, number>();
  return (z: string) => {
    let b = breiten.get(z);
    if (b === undefined) {
      s.save();
      s.font = LANDSCHRIFT.replace("SIZE", String(SCHRIFTPROBE));
      b = s.measureText(z).width;
      s.restore();
      breiten.set(z, b);
    }
    return b;
  };
}
const grenze = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const weich = (a: number, b: number, x: number) => {
  const t = grenze((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rundum = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

/** Holt die Nummern aus dem Bild, weil die Grafikkarte sie nicht zurückgibt */
function liesSeezonen(bild: ImageBitmap) {
  const l = document.createElement("canvas");
  l.width = bild.width;
  l.height = bild.height;
  const s = l.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" }) as CanvasRenderingContext2D;
  s.drawImage(bild, 0, 0);
  const { data } = s.getImageData(0, 0, bild.width, bild.height);
  const zone = new Uint8Array(bild.width * bild.height);
  for (let i = 0; i < zone.length; i++) zone[i] = data[i * 4] as number;
  return { b: bild.width, h: bild.height, zone };
}

/** Links, oben, rechts, unten in Bildpunkten */
type Rechteck = [number, number, number, number];
interface Blick {
  b: number;
  l: number;
  h: number;
}
export class Globus {
  readonly karte: Karte;
  private leinwand: HTMLCanvasElement;
  private schrift: CanvasRenderingContext2D;
  private r: WebGLRenderer;
  private szene = new Scene();
  private leer = new Camera();
  private kugel: RawShaderMaterial;
  private zellen: RawShaderMaterial;
  private grenzlinien: RawShaderMaterial;
  private wege: RawShaderMaterial;
  private auswahlLinien: RawShaderMaterial;
  private auswahlNetz: Mesh | null = null;
  private wegeNetz: Mesh | null = null;
  private farben: DataTexture;
  private streifen: DataTexture;
  private saum: Uint8Array;
  private staerke: BufferAttribute;
  /** Wer welche Zelle gerade beherrscht. Beginnt mit dem Stand der Karte. */
  readonly besitz: Uint8Array;
  private umrisse: Umrisse;
  /** Zu jeder Ecke die Randzellen im Meer, die sie mitbenutzen */
  private randAn = new Map<number, number[]>();
  private seiten: Uint8Array;
  private versorgung: Uint8Array | null = null;
  private vorhersage: Uint8Array | null = null;
  private trupps: Trupp[] = [];
  private wahl = KEINE;
  private gefechte: Gefechtszeichen[] = [];
  private gefechtsgruppen: Gefechtsgruppe[] = [];
  private wechsel: (Wechsel & { ecken: Rgb[] })[] = [];
  private kanten: Frontkante[] = [];
  private lage: Bewegung = () => 0;
  /** Stellen, an denen sich die Front bewegt, mit einem Schritt in diese Richtung */
  private schub: { p: Rgb; q: Rgb; vor: boolean }[] = [];
  /** Mauszeiger ohne gedrückte Taste */
  private maus: { x: number; y: number } | null = null;
  private schwebt: Marke | Gefechtsgruppe | null = null;
  private atomorte: readonly Rgb[] = [];
  private marschwege: Weg[] = [];
  private vorschau: Weg[] = [];
  /** Verbände sind gewählt: Unter dem Zeiger zählt auch leeres Land, und ihr Schild lässt sich ziehen */
  zielModus = false;
  private zieht: { zelle: number } | null = null;
  private unterZeiger = -1;
  private kessel: Kesselform[] = [];
  private kesselDa: { z: Kesselzeichen; x: number; y: number; b: number }[] = [];
  private gefechteDa: { g: Gefechtsgruppe; x: number; y: number }[] = [];
  /** Ein Finger zieht einen Rahmen statt die Karte zu drehen */
  rahmenModus = false;
  private rahmen: { x0: number; y0: number; x: number; y: number } | null = null;
  /** Ein Finger zeichnet statt die Karte zu drehen */
  zeichenModus = false;
  private spur: { orte: Rgb[]; zellen: number[] } | null = null;
  /** Mit dem Finger bedient, dann sind Griffe größer */
  private finger = matchMedia("(pointer: coarse)").matches;
  private griff: { nr: number; zelle: number } | null = null;
  private plan: Planform = { streifen: [], linien: [], griffe: [], stufen: [], fronten: [], zeichen: [] };
  private recht: Record<string, number> = {};
  private rechtsAb: { x: number; y: number; weit: number } | null = null;
  private pfeile: Pfeil[] = [];
  private marken: Marke[] = [];
  private markenStufe = -1;
  private aufBildschirm: { m: Marke; x: number; y: number; b: number }[] = [];
  private zellNetz: BufferAttribute;
  private grenzNetz: Mesh;
  private frontNetz: Mesh | null = null;
  private frontStift: RawShaderMaterial;
  private messe: (z: string) => number;
  private veraltet = new Set<number>();
  private nachzug = 0;
  private palette: Rgb[];
  /** Zellen im Hauptgebiet eines Staats, also ohne Übersee. Bestimmt die Größe des Namens. */
  private flaeche: number[];
  private zuege: (Schriftzug | null)[];
  /** Große Staaten zuerst, sie bekommen ihren Namen vor den kleinen */
  private staatenreihe: number[];
  private eigen = -1;
  private gewaehlt = -1;
  private angekommen = false;
  private sonne = new Vector3();
  private nacht = { value: 0 };
  private gitter = new Map<number, number[]>();
  private ebene: Ebene = "staaten";
  private luft: Luftbild | null = null;
  private plaetzeDa: PlatzDa[] = [];
  private see: Seebild | null = null;
  private schiffeDa: SchiffeDa[] = [];
  private versenkt: (Versenkt & { p: Rgb })[] = [];
  private seefarben: DataTexture;
  private seeAn = { value: 0 };
  /** Seezone plus 1 je Bildpunkt, zum Antippen */
  private seebild: { b: number; h: number; zone: Uint8Array };
  private fuehrung = new Map<string, string>();

  private blick: Blick = { b: 18, l: -42, h: 99 };
  private kamera = new Vector3();
  private rechts = new Vector3();
  private oben = new Vector3();
  private vorn = new Vector3();
  private bild = new Matrix4();
  private hilf = new Vector4();
  private b = 1;
  private hoehe = 1;
  private dichte = 1;
  private schubPx = { x: 0, y: 0 };
  private anfrage = 0;
  private flug: { von: Blick; nach: Blick; t0: number; dauer: number } | null = null;
  private schwung: { b: number; l: number } | null = null;
  private zeiger = new Map<number, { x: number; y: number }>();
  private zug = { weit: 0, zuletzt: 0, vb: 0, vl: 0, start: 0 };
  private weg = new AbortController();
  ruhig = false;
  private tun: Bedienung;

  static neuerRenderer(l: HTMLCanvasElement) {
    return new WebGLRenderer({ canvas: l, antialias: true, alpha: false, depth: false, stencil: false });
  }

  constructor(l: HTMLCanvasElement, tafel: HTMLCanvasElement, r: WebGLRenderer, d: Weltdaten, tun: Bedienung) {
    this.leinwand = l;
    this.schrift = tafel.getContext("2d") as CanvasRenderingContext2D;
    this.r = r;
    this.tun = tun;
    const k = d.karte;
    this.karte = k;
    r.autoClear = false;
    const textur = (b: ImageBitmap, format: PixelFormat) => {
      const t = new Texture(b, undefined, RepeatWrapping, undefined, LinearFilter, LinearMipmapLinearFilter, format);
      t.flipY = false;
      t.generateMipmaps = true;
      t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
      t.needsUpdate = true;
      return t;
    };
    const gemeinsam = {
      kamera: { value: this.kamera },
      sonne: { value: this.sonne },
      nacht: this.nacht,
      land: { value: textur(d.land, RedFormat) },
      relief: { value: textur(d.relief, RedFormat) },
      bild: { value: this.bild },
    };
    const material = (s: { vertexShader: string; fragmentShader: string }, uniforms: Record<string, { value: unknown }>) =>
      new RawShaderMaterial({
        ...s,
        glslVersion: GLSL3,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        uniforms: { ...gemeinsam, ...uniforms },
      });
    const dazu = (g: BufferGeometry, m: RawShaderMaterial, reihe: number) => {
      const netz = new Mesh(g, m);
      netz.frustumCulled = false;
      netz.renderOrder = reihe;
      this.szene.add(netz);
      return netz;
    };

    this.seefarben = new DataTexture(new Uint8Array(256 * 4), 256, 1, RGBAFormat);
    this.seefarben.minFilter = this.seefarben.magFilter = NearestFilter;
    this.seefarben.needsUpdate = true;
    const seezonen = new Texture(d.seezonen, undefined, undefined, undefined, NearestFilter, NearestFilter, RedFormat);
    seezonen.flipY = false;
    seezonen.generateMipmaps = false;
    seezonen.needsUpdate = true;
    this.seebild = liesSeezonen(d.seezonen);
    this.kugel = material(KUGEL, {
      seezonen: { value: seezonen },
      seefarben: { value: this.seefarben },
      see: this.seeAn,
      rechts: { value: this.rechts },
      oben: { value: this.oben },
      vorn: { value: this.vorn },
      oeffnung: { value: new Vector2() },
      schub: { value: new Vector2() },
      abstandQ: { value: 0 },
    });
    const voll = new BufferGeometry();
    voll.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    dazu(voll, this.kugel, 0);

    this.besitz = k.kontrolle.slice();
    this.seiten = new Uint8Array(k.staaten.length);
    this.umrisse = new Umrisse(k, this.besitz);
    const ecken = this.umrisse.ecken;
    this.palette = staatsfarben(k);
    this.saum = grenzsaum(k, this.besitz);
    const rand = k.randZelle.length;
    const alle = k.n + rand;
    const p = new Int16Array(alle * 18);
    const index = new Uint32Array(alle * 12);
    for (let i = 0; i < alle; i++) {
      for (let e = 0; e < 6; e++) {
        const v = (i < k.n ? k.zellEcken[i * 6 + e] : k.randEcken[(i - k.n) * 6 + e]) as number;
        for (let c = 0; c < 3; c++) p[i * 18 + e * 3 + c] = ecken[v * 3 + c] as number;
        if (i >= k.n) this.randAn.set(v, [...(this.randAn.get(v) ?? []), i * 6 + e]);
      }
      for (let t = 0; t < 4; t++) index.set([i * 6, i * 6 + t + 1, i * 6 + t + 2], i * 12 + t * 3);
    }
    const g = new BufferGeometry();
    this.zellNetz = new BufferAttribute(p, 3, true);
    g.setAttribute("position", this.zellNetz);
    this.staerke = new BufferAttribute(new Uint8Array(alle * 6), 1, true);
    g.setAttribute("staerke", this.staerke);
    g.setIndex(new BufferAttribute(index, 1));
    const h = Math.ceil(alle / 512);
    const tafelTextur = () => {
      const t = new DataTexture(new Uint8Array(512 * h * 4), 512, h, RGBAFormat);
      t.minFilter = t.magFilter = NearestFilter;
      return t;
    };
    this.farben = tafelTextur();
    this.streifen = tafelTextur();
    this.zellen = material(ZELLEN, { farben: { value: this.farben }, streifen: { value: this.streifen }, punkt: { value: 1 } });
    dazu(g, this.zellen, 1);

    const stift = (stifte: Vector4[], nurLand: number, schein = [0, 0, 0, 0]) =>
      material(LINIEN, {
        groesse: { value: new Vector2() },
        breite: { value: [0, 0, 0, 0] },
        stifte: { value: [0, 1, 2, 3].map((i) => stifte[i] ?? LEER) },
        schein: { value: schein },
        nurLand: { value: nurLand },
      });
    this.wege = stift([new Vector4(0.4, 0.58, 0.62, 0.7), new Vector4(1, 0.74, 0.36, 1), new Vector4(0.9, 0.97, 0.98, 0.9)], 0);
    this.grenzlinien = stift(TAG, 1);
    // Auswahl: dunkler Schein, darauf weiß der Staat, weiß die Region, blau die Zelle
    this.auswahlLinien = stift(
      [new Vector4(0.02, 0.1, 0.15, 0.75), new Vector4(1, 1, 1, 1), new Vector4(1, 1, 1, 0.9), new Vector4(0.5, 0.88, 1, 1)],
      0,
      [1, 0, 0, 0],
    );
    this.grenzNetz = dazu(this.streckenNetz(grenzen(k, this.besitz, ecken)), this.grenzlinien, 3);
    this.frontStift = stift(
      [
        new Vector4(0.42, 0.03, 0.02, 0.8),
        new Vector4(1, 0.93, 0.72, 1),
        new Vector4(0.16, 0.86, 0.5, 1),
        new Vector4(0.86, 0.09, 0.06, 1),
      ],
      0,
      [1, 0, 0, 0],
    );

    for (let i = 0; i < k.n; i++) {
      const f = this.fach(breite(k, i), laenge(k, i));
      const e = this.gitter.get(f);
      if (e) e.push(i);
      else this.gitter.set(f, [i]);
    }
    this.messe = messeMit(this.schrift);
    const gebiete = k.staaten.map((s) => this.hauptgebiet(this.zelleBei(...s.mitte) ?? s.haupt));
    this.flaeche = gebiete.map((g) => g.length);
    this.staatenreihe = k.staaten.map((_, i) => i).sort((a, b) => (this.flaeche[b] ?? 0) - (this.flaeche[a] ?? 0));
    this.zuege = k.staaten.map((s, i) => schriftzug(k, gebiete[i] ?? [], s.name, this.messe));
    this.faerbe();
    this.bediene();
  }

  private hauptgebiet(start: number): number[] {
    if (start < 0) return [];
    const k = this.karte;
    const da = new Set([start]);
    for (const i of da)
      for (let e = 0; e < 6; e++) {
        const n = k.nachbarn[i * 6 + e] as number;
        if (n !== KEIN_NACHBAR && this.besitz[n] === this.besitz[start]) da.add(n);
      }
    return [...da];
  }
  private streckenNetz(s: Strecken): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute("von", new InstancedBufferAttribute(s.von, 3, true));
    g.setAttribute("nach", new InstancedBufferAttribute(s.nach, 3, true));
    g.setAttribute("art", new InstancedBufferAttribute(s.art, 1));
    g.instanceCount = s.n;
    return g;
  }

  // ---------- Inhalt ----------

  setzeEbene(e: Ebene) {
    if (e === this.ebene) return;
    this.ebene = e;
    this.faerbe();
  }
  /** Name der führenden Person je Staatskürzel */
  setzeFuehrung(f: Map<string, string>) {
    this.fuehrung = f;
    this.male();
  }
  /** Wie jeder Staat zum eigenen steht: 0 neutral, 1 ich, 2 Freund, 3 Feind */
  setzeSeiten(s: Uint8Array) {
    if (s.every((x, i) => x === this.seiten[i])) return;
    this.seiten = s;
    this.eigen = s.indexOf(1);
    this.zieheFront();
    this.faerbe();
  }
  /** Zellen, die durch Verträge einem anderen Staat gehören. Hält sie jemand anderes, erscheinen sie schraffiert. */
  setzeRecht(neu: Record<string, number>) {
    this.recht = neu;
    this.faerbe();
  }
  /** Zellen, die nicht mehr dem Staat vom Kartenstart gehören */
  setzeBesitz(neu: Record<string, number>) {
    const k = this.karte;
    const anders: number[] = [];
    for (let i = 0; i < k.n; i++) {
      const x = neu[i] ?? (k.kontrolle[i] as number);
      if (x === this.besitz[i]) continue;
      this.veraltet.add(this.besitz[i] as number).add(x);
      this.besitz[i] = x;
      anders.push(i);
    }
    if (!anders.length) return;
    const p = this.zellNetz.array as Int16Array;
    const { ecken } = this.umrisse;
    for (const i of this.umrisse.aendere(anders))
      for (let e = 0; e < 6; e++) {
        const v = k.zellEcken[i * 6 + e] as number;
        for (const ziel of [i * 6 + e, ...(this.randAn.get(v) ?? [])])
          for (let c = 0; c < 3; c++) p[ziel * 3 + c] = ecken[v * 3 + c] as number;
      }
    this.zellNetz.needsUpdate = true;
    this.tausche(this.grenzNetz, grenzen(k, this.besitz, ecken));
    this.zieheFront();
    this.faerbe();
    if (!this.nachzug) this.nachzug = window.setTimeout(this.ziehNach, NACHZUG_MS);
  }
  /** Farbsaum und Ländernamen sind teurer und dürfen einen Moment hinterherhinken */
  private ziehNach = () => {
    this.nachzug = 0;
    if (this.zeiger.size || this.flug) {
      this.nachzug = window.setTimeout(this.ziehNach, 1000);
      return;
    }
    const k = this.karte;
    this.saum = grenzsaum(k, this.besitz);
    for (const s of this.veraltet) {
      const st = k.staaten[s];
      if (!st) continue;
      const mitte = this.zelleBei(...st.mitte);
      const start = [mitte ?? -1, st.haupt].find((i) => i >= 0 && this.besitz[i] === s) ?? this.besitz.indexOf(s);
      const g = this.hauptgebiet(start);
      this.flaeche[s] = g.length;
      this.zuege[s] = schriftzug(k, g, st.name, this.messe);
    }
    this.veraltet.clear();
    this.faerbe();
  };
  private tausche(m: Mesh, s: Strecken) {
    m.geometry.dispose();
    m.geometry = this.streckenNetz(s);
  }
  private zieheFront() {
    this.kanten = frontkanten(this.karte, this.besitz, (x) => this.seiten[x] as number);
    this.faerbeFront();
  }
  /** Bewegung an der Front: färbt die Linie, dazu Winkel in ihre Richtung */
  setzeBewegung(lage: Bewegung) {
    this.lage = lage;
    this.faerbeFront();
    this.male();
  }
  private faerbeFront() {
    const k = this.karte;
    const s = frontlinien(this.kanten, this.lage, this.umrisse.ecken);
    this.schub = this.kanten.flatMap(([hier, dort]) => {
      const vor = this.lage(hier, dort);
      if (!vor) return [];
      const [a, b] = [punkt(breite(k, hier), laenge(k, hier)), punkt(breite(k, dort), laenge(k, dort))];
      return [{ p: mitteVon(a, b), q: vor > 0 ? b : a, vor: vor > 0 }];
    });
    if (this.frontNetz) this.tausche(this.frontNetz, s);
    else if (s.n) {
      this.frontNetz = new Mesh(this.streckenNetz(s), this.frontStift);
      this.frontNetz.frustumCulled = false;
      this.frontNetz.renderOrder = 3.5;
      this.szene.add(this.frontNetz);
    }
    if (this.frontNetz) this.frontNetz.visible = s.n > 0;
  }
  setzeTrupps(t: Trupp[]) {
    this.trupps = t;
    this.markenStufe = -1;
    this.male();
  }
  /** Hebt die Zeichen dieser eigenen Brigaden hervor */
  setzeWahl(ids: ReadonlySet<number>) {
    if (ids === this.wahl || (!ids.size && !this.wahl.size)) return;
    this.wahl = ids;
    this.markenStufe = -1;
    this.male();
  }
  setzeGefechte(l: Gefechtszeichen[]) {
    this.gefechte = l;
    this.markenStufe = -1;
    this.male();
  }
  setzeWechsel(l: Wechsel[]) {
    this.wechsel = l.map((w) => ({
      ...w,
      ecken: [0, 1, 2, 3, 4, 5].map((j) => {
        const v = (this.karte.zellEcken[w.zelle * 6 + j] as number) * 3;
        const { ecken } = this.umrisse;
        const p = [ecken[v] as number, ecken[v + 1] as number, ecken[v + 2] as number];
        const n = Math.hypot(...p) || 1;
        return p.map((x) => x / n) as Rgb;
      }),
    }));
    this.male();
  }
  setzeAtomorte(l: readonly Rgb[]) {
    if (!l.length && !this.atomorte.length) return;
    this.atomorte = l;
    this.male();
  }
  setzeMarschwege(l: Weg[]) {
    this.marschwege = l;
    this.male();
  }
  /** Wege, die ein Befehl hätte, der noch nicht gegeben ist */
  setzeVorschau(l: Weg[]) {
    if (!l.length && !this.vorschau.length) return;
    this.vorschau = l;
    this.male();
  }
  setzeKessel(l: Kesselzeichen[]) {
    if (!l.length && !this.kessel.length) return;
    this.kessel = formeKessel(this.karte, this.umrisse.ecken, l);
    this.male();
  }
  setzePlan(e: Eingabe | null) {
    this.plan = formePlan(this.karte, this.umrisse.ecken, e ?? LEERER_PLAN);
    this.male();
  }
  setzePfeile(p: Pfeil[]) {
    this.pfeile = p;
    this.male();
  }
  /** Je Zelle: 0 = nicht zuständig, sonst Stufe aus VERSORGUNG plus 1 */
  setzeVersorgung(v: Uint8Array | null) {
    this.versorgung = v;
    if (this.ebene === "nachschub") this.faerbe();
  }
  /** Je Zelle: 0 = unverändert, sonst Stelle in VORHERSAGE plus 1 */
  setzeVorhersage(v: Uint8Array | null) {
    if (v === this.vorhersage) return;
    this.vorhersage = v;
    this.faerbe();
  }
  setzeLuft(l: Luftbild | null) {
    const vorher = this.luft;
    this.luft = l;
    if (this.ebene === "luft" && (vorher?.zone !== l?.zone || !l || l.himmel.some((x, i) => x !== vorher?.himmel[i]))) this.faerbe();
    else this.male();
  }
  setzeSee(x: Seebild | null) {
    this.see = x;
    this.versenkt = (x?.versenkt ?? []).map((v, i) => ({ ...v, p: this.inZone(v.zone, i) }));
    if (this.ebene === "see") this.faerbeSee();
    this.male();
  }
  /** Seezone an einem Ort, -1 ohne */
  seezoneBei(b: number, l: number): number {
    const s = this.seebild;
    const x = grenze(Math.floor(((rundum(l) + 180) / 360) * s.b), 0, s.b - 1);
    const y = grenze(Math.floor(((90 - b) / 180) * s.h), 0, s.h - 1);
    return (s.zone[y * s.b + x] as number) - 1;
  }
  /** Ein Punkt neben der Mitte einer Seezone, der noch in ihr liegt */
  private inZone(zone: number, nr: number): Rgb {
    const z = this.karte.seezonen[zone];
    if (!z) return punkt(0, 0);
    const [b, l] = z.mitte;
    const weit = Math.sqrt(z.gross * 1000) / 111;
    for (let i = 0; i < 12; i++) {
      const w = (nr * 5 + i) * 2.4;
      const d = weit * (0.3 - i * 0.02);
      const p = [b + Math.sin(w) * d, l + (Math.cos(w) * d) / Math.max(0.2, Math.cos(b * RAD))] as const;
      if (Math.abs(p[0]) < 88 && this.seezoneBei(...p) === zone) return punkt(...p);
    }
    return punkt(b, l);
  }
  /** Meer je Zone: blau, wo wir es beherrschen, rot, wo der Gegner. Ruhige Zonen behalten ihr Wasser. */
  private faerbeSee() {
    const f = this.seefarben.image.data as Uint8Array;
    f.fill(0);
    this.karte.seezonen.forEach((_, i) => {
      const x = this.see?.lage[i] ?? RUHIG;
      const da = i === this.see?.zone;
      const misch = (a: Rgb, b: Rgb, t: number) => a.map((y, j) => y + ((b[j] as number) - y) * t) as Rgb;
      const c = x === RUHIG ? ([150, 190, 200] as Rgb) : misch(LUFTMITTE, x > 0 ? LUFTGUT : LUFTSCHLECHT, Math.abs(x) / 100);
      const an = x === RUHIG ? (da ? 0.3 : 0) : da ? 0.85 : 0.66;
      f.set([...(da ? misch(c, [255, 255, 255], 0.12) : c), Math.round(an * 255)], (i + 1) * 4);
    });
    this.seefarben.needsUpdate = true;
  }
  /** Blau, wo der Himmel uns gehört, rot, wo dem Gegner. Zonengrenzen als hellere Zellen. */
  private luftfarbe(z: number, ton: Rgb): Rgb {
    const k = this.karte;
    const zone = k.zone[z] as number;
    const x = this.luft?.himmel[zone] ?? OHNE;
    const misch = (a: Rgb, b: Rgb, t: number) => a.map((y, i) => y + ((b[i] as number) - y) * t) as Rgb;
    const c =
      x === OHNE || !this.seiten[this.besitz[z] as number] ? ton : misch(LUFTMITTE, x > 0 ? LUFTGUT : LUFTSCHLECHT, Math.abs(x) / 100);
    if (this.luft?.zone === zone) return misch(c, [255, 255, 255], 0.28);
    for (let e = z * 6; e < z * 6 + 6; e++) {
      const m = k.nachbarn[e] as number;
      if (m !== KEIN_NACHBAR && k.zone[m] !== zone) return misch(c, [255, 255, 255], 0.13);
    }
    return c;
  }
  private faerbe() {
    const k = this.karte;
    const f = this.farben.image.data as Uint8Array;
    const s = this.streifen.image.data as Uint8Array;
    const gelaende = GELAENDE.map((g) => farbeVon(GELAENDEFARBE[g.id] ?? "#ffffff"));
    const dichte = DICHTE.map((x) => farbeVon(x.farbe));
    const alle = k.n + k.randZelle.length;
    const seite = SEITENFARBE;
    const stufen = VERSORGUNG.map((x) => farbeVon(x.farbe));
    const kommt = this.ebene === "staaten" || this.ebene === "gelaende" ? this.vorhersage : null;
    const wird = VORHERSAGE.map(farbeVon);
    const nachts = NACHTS.includes(this.ebene);
    const misch = (a: Rgb, b: Rgb, t: number) => a.map((x, i) => x + ((b[i] as number) - x) * t) as Rgb;
    // Ist ein Staat gewählt, tritt der Rest der Welt zurück
    const ton = this.palette.map((p, i) => {
      const c = this.seiten[i] ? (seite[this.seiten[i] as number] as Rgb) : p;
      if (WEGE.includes(this.ebene) || OHNE_HEER.includes(this.ebene))
        return misch(NACHTLAND, c, this.ebene === "nachschub" ? 0.04 : this.seiten[i] ? 0.3 : 0.1);
      return this.gewaehlt < 0 || i === this.gewaehlt ? c : misch(c, [38, 66, 76], 0.42);
    });
    s.fill(0);
    for (let i = 0; i < alle; i++) {
      const z = i < k.n ? i : (k.randZelle[i - k.n] as number);
      const st = this.besitz[z] as number;
      const v = this.ebene === "nachschub" ? (this.versorgung?.[z] ?? 0) : 0;
      const c = kommt?.[z]
        ? wird[kommt[z] - 1]
        : this.ebene === "gelaende"
          ? gelaende[k.gelaende[z] as number]
          : this.ebene === "menschen"
            ? dichte[dichteStufe(k.bev[z] as number)]
            : this.ebene === "luft"
              ? this.luftfarbe(z, ton[st] as Rgb)
              : v
                ? stufen[v - 1]
                : ton[st];
      f.set([...(c as Rgb), 255], i * 4);
      const recht = this.recht[z] ?? k.regionen[k.region[z] as number]?.staat;
      if (this.ebene === "staaten" && recht !== undefined && recht !== st) s.set([...(ton[recht] as Rgb), 255], i * 4);
    }
    this.nacht.value = nachts ? 1 : 0;
    this.seeAn.value = this.ebene === "see" ? 1 : 0;
    if (this.ebene === "see") this.faerbeSee();
    const stifte = this.grenzlinien.uniforms.stifte;
    if (stifte) stifte.value = [...(nachts ? NACHT : TAG), LEER, LEER];
    this.farben.needsUpdate = true;
    this.streifen.needsUpdate = true;
    const st = this.staerke.array as Uint8Array;
    if (this.ebene === "staaten" && this.gewaehlt < 0) st.set(this.saum);
    else st.fill(this.ebene === "gelaende" ? 245 : 255);
    if (kommt) for (let i = 0; i < alle; i++) if (kommt[i < k.n ? i : (k.randZelle[i - k.n] as number)]) st.fill(255, i * 6, i * 6 + 6);
    this.staerke.needsUpdate = true;
    if (WEGE.includes(this.ebene) && !this.wegeNetz) {
      this.wegeNetz = new Mesh(this.streckenNetz(verkehr(k)), this.wege);
      this.wegeNetz.frustumCulled = false;
      this.wegeNetz.renderOrder = 2;
      this.szene.add(this.wegeNetz);
    }
    if (this.wegeNetz) this.wegeNetz.visible = WEGE.includes(this.ebene);
    this.male();
  }
  zeigeAuswahl(zelle: number | null) {
    const vorher = this.gewaehlt;
    this.gewaehlt = zelle === null ? -1 : (this.besitz[zelle] as number);
    if (vorher !== this.gewaehlt) this.faerbe();
    if (this.auswahlNetz) {
      this.szene.remove(this.auswahlNetz);
      this.auswahlNetz.geometry.dispose();
      this.auswahlNetz = null;
    }
    if (zelle !== null) {
      const k = this.karte;
      const st = this.besitz[zelle];
      const re = k.region[zelle];
      const { ecken } = this.umrisse;
      const inStaat: number[] = [];
      const inRegion: number[] = [];
      for (let i = 0; i < k.n; i++) {
        if (this.besitz[i] === st) inStaat.push(i);
        if (k.region[i] === re) inRegion.push(i);
      }
      const l = [
        umriss(k, (i) => this.besitz[i] === st, inStaat, 0, ecken),
        umriss(k, (i) => this.besitz[i] === st, inStaat, 1, ecken),
        umriss(k, (i) => k.region[i] === re, inRegion, 2, ecken),
        umriss(k, () => false, [zelle], 3, ecken, true),
      ];
      const n = l.reduce((a, x) => a + x.n, 0);
      const s: Strecken = { von: new Int16Array(n * 3), nach: new Int16Array(n * 3), art: new Uint8Array(n), n };
      let o = 0;
      for (const x of l) {
        s.von.set(x.von, o * 3);
        s.nach.set(x.nach, o * 3);
        s.art.set(x.art, o);
        o += x.n;
      }
      this.auswahlNetz = new Mesh(this.streckenNetz(s), this.auswahlLinien);
      this.auswahlNetz.frustumCulled = false;
      this.auswahlNetz.renderOrder = 4;
      this.szene.add(this.auswahlNetz);
    }
    this.male();
  }

  // ---------- Kamera ----------

  groesse(b: number, h: number, links: number, unten: number) {
    this.b = b;
    this.hoehe = h;
    this.dichte = Math.min(window.devicePixelRatio || 1, b < 700 ? 2 : 1.75);
    this.r.setPixelRatio(this.dichte);
    this.r.setSize(b, h, false);
    const t = this.schrift.canvas;
    t.width = Math.round(b * this.dichte);
    t.height = Math.round(h * this.dichte);
    this.schubPx = { x: links / 2, y: -unten / 2 };
    this.blick.h = grenze(this.blick.h, NAEHE, this.weiteste());
    // Einmalig beim Öffnen: aus dem All heran nach Europa
    if (!this.angekommen) {
      this.angekommen = true;
      this.fliege(START.b, START.l, START.h, 2200);
    }
    this.male();
  }
  /** Höhe, bei der die ganze Kugel bequem ins Bild passt */
  private weiteste() {
    const w = Math.atan(OEFFNUNG * Math.min(1, (this.b - Math.abs(this.schubPx.x) * 2) / this.hoehe)) * 0.93;
    return 1 / Math.sin(w) - 1;
  }
  private rechneKamera() {
    const { b, l, h } = this.blick;
    const t = new Vector3(...punkt(b, l));
    const nord = new Vector3(-Math.sin(b * RAD) * Math.sin(l * RAD), Math.cos(b * RAD), -Math.sin(b * RAD) * Math.cos(l * RAD));
    // Nah am Boden kippt die Kamera nach vorn, dann sieht man bis zum Horizont
    const n = (1 - weich(0.05, 0.5, h)) * 38 * RAD;
    const zur = t.clone().multiplyScalar(Math.cos(n)).addScaledVector(nord, -Math.sin(n));
    this.kamera.copy(t).addScaledVector(zur, h);
    this.vorn.copy(zur).negate();
    this.oben.copy(t).multiplyScalar(Math.sin(n)).addScaledVector(nord, Math.cos(n));
    this.rechts.crossVectors(this.vorn, this.oben);
    this.sonne.copy(t).addScaledVector(this.rechts, -0.62).addScaledVector(this.oben, 0.55).normalize();
    const ox = (OEFFNUNG * this.b) / this.hoehe;
    const sx = (this.schubPx.x * 2) / this.b;
    const sy = (-this.schubPx.y * 2) / this.hoehe;
    const c = this.kamera;
    const { rechts: R, oben: U, vorn: F } = this;
    const zeile = (v: Vector3, s: number, schub: number) =>
      [v.x * s + F.x * schub, v.y * s + F.y * schub, v.z * s + F.z * schub, -(v.dot(c) * s) - F.dot(c) * schub] as const;
    const w = [F.x, F.y, F.z, -F.dot(c)] as const;
    this.bild.set(...zeile(R, 1 / ox, sx), ...zeile(U, 1 / OEFFNUNG, sy), 0, 0, 0, 0, ...w);
    const u = this.kugel.uniforms as Record<string, { value: unknown }>;
    (u.oeffnung as { value: Vector2 }).value.set(ox, OEFFNUNG);
    (u.schub as { value: Vector2 }).value.set(sx, sy);
    if (u.abstandQ) u.abstandQ.value = c.lengthSq() - 1;
  }
  /** Bildpunkte je Kilometer in der Bildmitte */
  private massstab() {
    return this.hoehe / (2 * OEFFNUNG * this.blick.h * ERDRADIUS);
  }
  /** Ort unter einem Bildpunkt oder null, wenn dort Himmel ist */
  private treffer(x: number, y: number): { b: number; l: number } | null {
    const qx = ((x - this.b / 2 - this.schubPx.x) / (this.hoehe / 2)) * OEFFNUNG;
    const qy = (-(y - this.hoehe / 2 - this.schubPx.y) / (this.hoehe / 2)) * OEFFNUNG;
    const d = this.vorn.clone().addScaledVector(this.rechts, qx).addScaledVector(this.oben, qy).normalize();
    const b = this.kamera.dot(d);
    const q = b * b - (this.kamera.lengthSq() - 1);
    if (q < 0 || b > 0) return null;
    const p = this.kamera.clone().addScaledVector(d, -b - Math.sqrt(q));
    return { b: Math.asin(grenze(p.y, -1, 1)) / RAD, l: Math.atan2(p.x, p.z) / RAD };
  }
  private fach = (b: number, l: number) => Math.floor(b + 90) * 360 + Math.floor(rundum(l) + 180);
  zelleBei(b: number, l: number): number | null {
    const k = this.karte;
    let best: number | null = null;
    // Etwas mehr als der Umkreis einer Zelle
    let min = (0.33 * RAD) ** 2;
    const spalten = Math.min(180, Math.ceil(0.6 / Math.max(0.02, Math.cos(b * RAD))));
    const p = punkt(b, l);
    for (let y = -1; y <= 1; y++)
      for (let x = -spalten; x <= spalten; x++)
        for (const i of this.gitter.get(this.fach(b + y, l + x)) ?? []) {
          const q = punkt(breite(k, i), laenge(k, i));
          const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
          if (d < min) {
            min = d;
            best = i;
          }
        }
    return best;
  }
  private markeBei(x: number, y: number, luft: number): Marke | null {
    let best: Marke | null = null;
    let min = Infinity;
    for (const z of this.aufBildschirm) {
      const dx = Math.abs(z.x - x);
      const dy = Math.abs(z.y - y);
      if (dx > z.b / 2 + luft || dy > HOCH / 2 + luft || dx + dy >= min) continue;
      min = dx + dy;
      best = z.m;
    }
    return best;
  }
  private gefechtBei(x: number, y: number, luft: number): number | null {
    let best: number | null = null;
    let min = Infinity;
    for (const z of this.gefechteDa) {
      const d = Math.hypot(z.x - x, z.y - y);
      if (d > radius(z.g) + luft || d >= min) continue;
      min = d;
      best = z.g.zelle;
    }
    return best;
  }
  private kesselBei(x: number, y: number, luft: number): number | null {
    const r = this.kesselDa.find((q) => Math.abs(q.x - x) <= q.b / 2 + luft && Math.abs(q.y - y) <= KESSELHOCH / 2 + luft);
    return r?.z.id ?? null;
  }
  private platzBei(x: number, y: number, luft: number): PlatzDa | null {
    return this.plaetzeDa.find((z) => Math.abs(z.x - x) <= z.b / 2 + luft && Math.abs(z.y - y) <= PLATZHOCH / 2 + luft) ?? null;
  }
  private unter(
    x: number,
    y: number,
    luft: number,
    e: { shiftKey: boolean; altKey: boolean; pointerType?: string },
    dazu = e.shiftKey,
  ): Tipp {
    const t = this.treffer(x, y);
    const zelle = t && this.zelleBei(t.b, t.l);
    const kueste = zelle === null ? KEINE_SEE : (this.karte.seezone[zelle] as number);
    const schiffe = this.schiffeDa.findLast((z) => Math.abs(z.x - x) <= z.b / 2 + luft && Math.abs(z.y - y) <= SCHIFFHOCH / 2 + luft / 2);
    return {
      zelle,
      schiffe: schiffe ?? null,
      seezone: zelle === null ? (t ? this.seezoneBei(t.b, t.l) : -1) : kueste === KEINE_SEE ? -1 : kueste,
      marke: this.markeBei(x, y, luft),
      gefecht: this.gefechtBei(x, y, luft / 2),
      kessel: this.kesselBei(x, y, luft / 2),
      platz: this.platzBei(x, y, luft),
      dazu,
      alt: e.altKey,
      zeiger: e.pointerType === "mouse",
      rechts: x > this.b / 2,
      griff: this.griffBei(x, y, e.pointerType !== "mouse")?.nr ?? null,
    };
  }
  /** Wohin ein Befehl an dieser Stelle ginge: Zeichen stehen auf kleinem Maßstab neben ihrer Zelle, gemeint ist, was sie zeigen */
  private gemeint(x: number, y: number, luft: number): Schwebe | null {
    const z = this.gefechteDa.findLast((q) => Math.hypot(q.x - x, q.y - y) <= radius(q.g) + luft);
    const m = z ? null : this.markeBei(x, y, luft);
    const t = this.treffer(x, y);
    const zelle = z?.g.zelle ?? m?.zelle ?? (t && this.zelleBei(t.b, t.l));
    return zelle === null || zelle === undefined ? null : { x, y, marke: m, gefecht: z?.g ?? null, zelle };
  }
  fliege(b: number, l: number, h?: number, dauer = 900) {
    const nach = {
      b: grenze(b, -85, 85),
      l: this.blick.l + rundum(l - this.blick.l),
      h: grenze(h ?? this.blick.h, NAEHE, this.weiteste()),
    };
    this.schwung = null;
    if (this.ruhig) {
      this.blick = nach;
      this.flug = null;
    } else this.flug = { von: { ...this.blick }, nach, t0: performance.now(), dauer };
    this.male();
  }
  fliegeZuZelle(i: number, h = 0.35) {
    this.fliege(breite(this.karte, i), laenge(this.karte, i), h);
  }
  fliegeZuStaat(s: number) {
    const st = this.karte.staaten[s];
    if (st) this.fliege(st.mitte[0], st.mitte[1], Math.sqrt(this.flaeche[s] ?? 1) * 0.018 + 0.12);
  }
  zoome(faktor: number, x = this.b / 2 + this.schubPx.x, y = this.hoehe / 2 + this.schubPx.y) {
    this.flug = null;
    const vor = this.treffer(x, y);
    this.blick.h = grenze(this.blick.h * faktor, NAEHE, this.weiteste());
    this.rechneKamera();
    // Der Ort unter dem Zeiger bleibt, wo er ist
    if (vor && this.blick.h < 1.6) this.schiebe(vor, x, y);
    this.male();
  }
  private schiebe(fest: { b: number; l: number }, x: number, y: number) {
    const da = this.treffer(x, y);
    if (!da) return;
    this.blick.b = grenze(this.blick.b + fest.b - da.b, -85, 85);
    this.blick.l = rundum(this.blick.l + rundum(fest.l - da.l));
    this.rechneKamera();
  }

  // ---------- Bedienung ----------

  private bediene() {
    const l = this.leinwand;
    const o = { signal: this.weg.signal };
    const ort = (e: PointerEvent | WheelEvent) => {
      const r = l.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    l.addEventListener(
      "pointerdown",
      (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) {
          this.rechtsAb = e.button === 2 ? { ...ort(e), weit: 0 } : null;
          if (this.rechtsAb) l.setPointerCapture(e.pointerId);
          return;
        }
        l.setPointerCapture(e.pointerId);
        const p = ort(e);
        this.zeiger.set(e.pointerId, p);
        // Mit zwei Fingern dreht und zoomt man auch, während ein Rahmen möglich ist
        this.rahmen =
          this.zeiger.size === 1 && (this.rahmenModus || (e.pointerType === "mouse" && e.shiftKey)) ? { x0: p.x, y0: p.y, ...p } : null;
        const schild =
          this.zielModus && this.zeiger.size === 1 && !this.rahmen ? this.markeBei(p.x, p.y, e.pointerType === "mouse" ? 2 : 8) : null;
        if (this.zieht) this.tun.zieheTruppen(null, true);
        this.zieht = schild?.gewaehlt ? { zelle: -1 } : null;
        // Kommt ein zweiter Finger dazu, bleibt der gezogene Griff, wo er war
        if (this.griff) this.tun.griff(this.griff.nr, -1, true);
        const allein = this.zeiger.size === 1;
        this.griff = allein && !this.rahmen ? this.griffBei(p.x, p.y, e.pointerType !== "mouse") : null;
        if (this.griff) this.zieht = null;
        this.spur = allein && this.zeichenModus && !this.griff ? { orte: [], zellen: [] } : null;
        if (this.spur) this.spure(p);
        this.flug = null;
        this.schwung = null;
        this.zug = { weit: this.zeiger.size > 1 ? 99 : 0, zuletzt: performance.now(), vb: 0, vl: 0, start: performance.now() };
      },
      o,
    );
    l.addEventListener(
      "pointermove",
      (e) => {
        const alt = this.zeiger.get(e.pointerId);
        const neu = ort(e);
        if (!alt) {
          // Mit gedrückter rechter Taste bewegt die Maus die Karte auch dann, wenn die linke zeichnet
          const r = this.rechtsAb;
          if (!r) {
            if (e.pointerType === "mouse") {
              this.maus = neu;
              this.schwebe(neu);
            }
            return;
          }
          const vorher = { x: r.x, y: r.y };
          r.weit += Math.hypot(neu.x - r.x, neu.y - r.y);
          Object.assign(r, neu);
          if (r.weit > 6) this.ziehe(vorher, neu);
          return;
        }
        this.zug.weit += Math.hypot(neu.x - alt.x, neu.y - alt.y);
        if (this.zieht && this.zeiger.size === 1) {
          if (this.zug.weit > 6) {
            const x = this.gemeint(neu.x, neu.y, 2);
            if ((x?.zelle ?? -1) !== this.zieht.zelle) {
              this.zieht.zelle = x?.zelle ?? -1;
              this.tun.zieheTruppen(x, false);
            }
          }
        } else if (this.griff && this.zeiger.size === 1) {
          const t = this.treffer(neu.x, neu.y);
          const zelle = t && this.zelleBei(t.b, t.l);
          if (this.zug.weit > 6 && zelle !== null && zelle !== this.griff.zelle) {
            this.griff.zelle = zelle;
            this.tun.griff(this.griff.nr, zelle, false);
          }
        } else if (this.spur && this.zeiger.size === 1) {
          this.spure(neu);
          this.male();
        } else if (this.rahmen) {
          Object.assign(this.rahmen, neu);
          this.male();
        } else if (this.zeiger.size === 2) {
          const [a, b] = [...this.zeiger].map(([id, p]) => (id === e.pointerId ? neu : p)) as [typeof neu, typeof neu];
          const [a0, b0] = [...this.zeiger.values()] as [typeof neu, typeof neu];
          const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 };
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          this.ziehe(m0, m);
          this.zoome(Math.hypot(a0.x - b0.x, a0.y - b0.y) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), m.x, m.y);
        } else if (this.zug.weit > 6) this.ziehe(alt, neu);
        this.zeiger.set(e.pointerId, neu);
      },
      o,
    );
    const los = (e: PointerEvent) => {
      if (!this.zeiger.delete(e.pointerId)) {
        const [r, o] = [this.rechtsAb, ort(e)];
        this.rechtsAb = null;
        if (r && e.type === "pointerup" && r.weit <= 6) this.tun.rechts(this.unter(o.x, o.y, 2, e));
        return;
      }
      const jetzt = performance.now();
      // Nach dem Ziehen steht der Mauszeiger woanders, als die Auskunft zuletzt wusste
      if (this.maus) this.maus = ort(e);
      const { rahmen, spur, griff, zieht } = this;
      this.zieht = null;
      this.rahmen = null;
      this.spur = null;
      this.griff = null;
      if (e.type === "pointerup" && this.zug.weit <= 6 && jetzt - this.zug.start < 600) {
        const o = ort(e);
        this.tun.tippe(this.unter(o.x, o.y, e.pointerType === "mouse" ? 2 : 8, e, e.shiftKey || e.ctrlKey || e.metaKey));
        if (rahmen || spur) this.male();
      } else if (zieht) {
        const o = ort(e);
        this.tun.zieheTruppen(e.type === "pointerup" ? this.gemeint(o.x, o.y, 2) : null, true);
      } else if (griff) {
        this.tun.griff(griff.nr, e.type === "pointerup" ? griff.zelle : -1, true);
      } else if (spur) {
        this.male();
        // Mit dem zweiten Finger wird aus dem Zeichnen ein Verschieben
        if (e.type === "pointerup" && spur.zellen.length && !this.zeiger.size) this.tun.zeichne(spur.zellen);
      } else if (rahmen) {
        this.male();
        if (e.type === "pointerup") this.tun.rahme(this.imRahmen(rahmen));
      } else if (!this.zeiger.size && !this.ruhig && jetzt - this.zug.zuletzt < 60) {
        this.schwung = { b: this.zug.vb, l: this.zug.vl };
        this.zug.zuletzt = jetzt;
        this.male();
      }
      this.zug.weit = 99;
    };
    l.addEventListener(
      "pointerleave",
      () => {
        this.maus = null;
        this.schwebe(null);
      },
      o,
    );
    l.addEventListener("pointerup", los, o);
    l.addEventListener("pointercancel", los, o);
    l.addEventListener("contextmenu", (e) => e.preventDefault(), o);
    l.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const p = ort(e);
        this.zoome(Math.exp(grenze(e.deltaY * (e.deltaMode ? 20 : 1), -200, 200) * 0.0022), p.x, p.y);
      },
      { ...o, passive: false },
    );
    l.addEventListener(
      "keydown",
      (e) => {
        const s = this.blick.h * 12;
        const z = { ArrowUp: [s, 0], ArrowDown: [-s, 0], ArrowLeft: [0, -s], ArrowRight: [0, s] }[e.key];
        if (z) this.fliege(this.blick.b + (z[0] ?? 0), this.blick.l + (z[1] ?? 0));
        else if (e.key === "+" || e.key === "-") this.zoome(e.key === "+" ? 0.75 : 1.33);
        else if (e.key === "Enter")
          this.tun.tippe({
            ...this.unter(this.b / 2 + this.schubPx.x, this.hoehe / 2 + this.schubPx.y, 22, e),
            zelle: this.zelleBei(this.blick.b, this.blick.l),
          });
        else return;
        e.preventDefault();
      },
      o,
    );
    l.addEventListener("webglcontextrestored", () => this.male(), o);
  }
  /** Meldet nur, wenn ein anderes Zeichen unter den Zeiger kommt */
  private schwebe(p: { x: number; y: number } | null) {
    const z = p && this.gefechteDa.findLast((q) => Math.hypot(q.x - p.x, q.y - p.y) <= radius(q.g) + 2);
    const m = p && !z ? this.markeBei(p.x, p.y, 1) : null;
    const neu = z?.g ?? m;
    const ziel = p && this.zielModus ? (this.gemeint(p.x, p.y, 1)?.zelle ?? -1) : -1;
    if (neu === this.schwebt && ziel === this.unterZeiger) return;
    this.schwebt = neu;
    this.unterZeiger = ziel;
    this.leinwand.style.cursor = neu ? "pointer" : "";
    const ort = z ?? this.aufBildschirm.find((q) => q.m === m);
    const wo = ort ?? (ziel >= 0 ? p : null);
    this.tun.schwebe(wo ? { x: wo.x, y: wo.y, marke: m, gefecht: z?.g ?? null, zelle: ziel } : null);
  }
  private griffBei(x: number, y: number, finger: boolean): { nr: number; zelle: number } | null {
    let best: { nr: number; zelle: number } | null = null;
    // Freie Griffe liegen oft dicht beieinander und neben Zeichen, die man auch antippen will
    const frei = finger ? GRIFFWEITE : 19;
    let min = GRIFFWEITE;
    this.plan.griffe.forEach(({ e, p }, nr) => {
      const o = this.sicher(p);
      const d = o ? Math.hypot(o.x - x, o.y - y) : Infinity;
      if (d < min && (d < frei || e.art === "ende" || e.art === "grenze")) {
        min = d;
        best = { nr, zelle: -1 };
      }
    });
    return best;
  }
  /** Hängt den Ort unter dem Finger an die Spur */
  private spure(p: { x: number; y: number }) {
    const t = this.treffer(p.x, p.y);
    if (!t || !this.spur) return;
    this.spur.orte.push(punkt(t.b, t.l));
    const zelle = this.zelleBei(t.b, t.l);
    if (zelle !== null && this.spur.zellen.at(-1) !== zelle) this.spur.zellen.push(zelle);
  }
  private imRahmen(r: { x0: number; y0: number; x: number; y: number }): number[] {
    const [l, o, b, u] = [Math.min(r.x0, r.x), Math.min(r.y0, r.y), Math.max(r.x0, r.x), Math.max(r.y0, r.y)];
    return this.aufBildschirm.filter((z) => z.x >= l && z.x <= b && z.y >= o && z.y <= u).flatMap((z) => z.m.ids);
  }
  private ziehe(alt: { x: number; y: number }, neu: { x: number; y: number }) {
    const vorher = { ...this.blick };
    const a = this.treffer(alt.x, alt.y);
    const n = this.treffer(neu.x, neu.y);
    // Der gegriffene Ort folgt dem Finger. Am Rand der Kugel wird stattdessen gleichmäßig gedreht.
    const nah = this.blick.h < 1.2 && a && n;
    if (nah) this.schiebe(a, neu.x, neu.y);
    else {
      const g = 1 / (this.massstab() * ERDRADIUS * RAD);
      this.blick.b = grenze(this.blick.b + (neu.y - alt.y) * g, -85, 85);
      this.blick.l = rundum(this.blick.l - ((neu.x - alt.x) * g) / Math.max(0.35, Math.cos(this.blick.b * RAD)));
    }
    const t = performance.now();
    const dt = Math.max(4, t - this.zug.zuletzt);
    this.zug.vb = 0.6 * this.zug.vb + (0.4 * (this.blick.b - vorher.b)) / dt;
    this.zug.vl = 0.6 * this.zug.vl + (0.4 * rundum(this.blick.l - vorher.l)) / dt;
    this.zug.zuletzt = t;
    this.male();
  }

  // ---------- Zeichnen ----------

  /** Bestellt ein neues Bild. Mehrere Bestellungen ergeben eins. */
  male = () => {
    this.anfrage ||= requestAnimationFrame(this.zeichne);
  };
  private zeichne = (jetzt: number) => {
    this.anfrage = 0;
    if (this.flug) {
      const f = this.flug;
      const t = grenze((jetzt - f.t0) / f.dauer, 0, 1);
      const s = weich(0, 1, t);
      // Bei weiten Flügen unterwegs etwas höher steigen, damit man sieht, wohin es geht
      const weit = Math.hypot(f.nach.b - f.von.b, f.nach.l - f.von.l) / 90;
      this.blick.b = f.von.b + (f.nach.b - f.von.b) * s;
      this.blick.l = f.von.l + (f.nach.l - f.von.l) * s;
      this.blick.h = Math.min(
        this.weiteste(),
        Math.exp(Math.log(f.von.h) + (Math.log(f.nach.h) - Math.log(f.von.h)) * s) + weit * Math.sin(Math.PI * s) * 0.8,
      );
      if (t < 1) this.male();
      else {
        this.flug = null;
        this.blick.l = rundum(this.blick.l);
      }
    } else if (this.schwung) {
      const dt = Math.min(40, jetzt - this.zug.zuletzt);
      this.zug.zuletzt = jetzt;
      this.blick.b = grenze(this.blick.b + this.schwung.b * dt, -85, 85);
      this.blick.l = rundum(this.blick.l + this.schwung.l * dt);
      const brems = Math.exp(-dt / 260);
      this.schwung.b *= brems;
      this.schwung.l *= brems;
      if (Math.hypot(this.schwung.b, this.schwung.l) * 1000 > this.blick.h * 0.6) this.male();
      else this.schwung = null;
    }
    this.rechneKamera();
    const km = this.massstab();
    const d = this.dichte;
    const setze = (m: RawShaderMaterial, b: number[]) => {
      const u = m.uniforms as Record<string, { value: unknown }>;
      (u.groesse as { value: Vector2 }).value.set(this.b * d, this.hoehe * d);
      if (u.breite) u.breite.value = b.map((x) => x * d);
    };
    const nah = weich(0.05, 0.35, km);
    setze(this.grenzlinien, [nah * 1.1, 0.6 + 1.1 * weich(0.03, 0.35, km), 0, 0]);
    setze(this.wege, [1.1 * weich(0.12, 0.5, km), 0.6 + 1.6 * weich(0.06, 0.6, km), 0.3 + 1.0 * weich(0.06, 0.6, km), 0]);
    const front = weich(0.03, 0.35, km);
    setze(this.frontStift, [9 + 8 * nah, 1.6 + 1.8 * front, 2.4 + 3.4 * front, 2.4 + 3.4 * front]);
    setze(this.auswahlLinien, [9 + 7 * nah, 2.2, 0.8 + 0.6 * nah, 2 * weich(0.12, 0.3, km)]);
    const punktgroesse = this.zellen.uniforms.punkt;
    if (punktgroesse) punktgroesse.value = d;
    this.r.render(this.szene, this.leer);
    this.beschrifte(km);
    // Unter dem Zeiger liegt danach vielleicht etwas anderes
    if (this.maus && !this.zeiger.size) this.schwebe(this.maus);
  };
  /** 1: Man schaut senkrecht auf den Ort, 0: Er liegt genau am Rand der Kugel */
  private aufsicht(p: Rgb): number {
    const c = this.kamera;
    const s = p[0] * c.x + p[1] * c.y + p[2] * c.z;
    return (s - 1) / Math.sqrt(c.lengthSq() - 2 * s + 1);
  }
  private aufBild(p: Rgb): { x: number; y: number } | null {
    const o = this.projiziere(p);
    return !o || o.x < -80 || o.y < -40 || o.x > this.b + 80 || o.y > this.hoehe + 40 ? null : o;
  }
  /** Bildpunkt eines Orts, auch außerhalb des Bilds, aber nicht hinter dem Horizont */
  private projiziere(p: Rgb): { x: number; y: number } | null {
    const c = this.kamera;
    if (p[0] * c.x + p[1] * c.y + p[2] * c.z < 1.02) return null;
    const v = this.hilf.set(...p, 1).applyMatrix4(this.bild);
    return v.w <= 0 ? null : { x: (v.x / v.w / 2 + 0.5) * this.b, y: (0.5 - v.y / v.w / 2) * this.hoehe };
  }
  /** Ländernamen laufen durch ihr Land, Orte und Schilder weichen einander aus. */
  private beschrifte(km: number) {
    const s = this.schrift;
    const k = this.karte;
    const d = this.dichte;
    const nachts = this.nacht.value > 0;
    s.setTransform(d, 0, 0, d, 0, 0);
    s.clearRect(0, 0, this.b, this.hoehe);
    s.lineJoin = "round";
    s.textBaseline = "middle";
    s.textAlign = "center";
    this.stelleMarken(km);
    const belegt: [number, number, number, number][] = [];
    const frei = (r: [number, number, number, number]) => !belegt.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    const schilder: [string, boolean, number, number][] = [];
    for (const i of this.staatenreihe) {
      const zug = this.zuege[i];
      const st = k.staaten[i];
      if (!zug || !st) continue;
      const m = this.aufBild(zug.mitte);
      const n = m && this.aufBild(zug.neben);
      if (!m || !n) continue;
      const echt = zug.hoch * (Math.hypot(n.x - m.x, n.y - m.y) / 0.01);
      // Etwas zu kleine Namen dürfen über ihr Land hinausragen, wenn dort Platz ist
      const px = echt > 5.8 ? Math.max(9.5, echt) : echt;
      const mal = px / echt;
      const sicht = (echt > 5.8 ? 1 : 0) * weich(0.12, 0.42, this.aufsicht(zug.mitte)) * (1 - 0.82 * weich(38, 95, px));
      const chef = this.fuehrung.get(st.id);
      if (chef) schilder.push([chef, i === this.eigen, m.x, m.y + (sicht > 0.1 ? Math.min(px, 60) * 0.75 + 13 : 0)]);
      if (sicht < 0.05 || px > 220) continue;
      s.font = LANDSCHRIFT.replace("SIZE", px.toFixed(1));
      s.fillStyle = nachts ? "#dcedf0" : i === this.gewaehlt || this.gewaehlt < 0 ? "#0b2a39" : "#e3eef0";
      s.globalAlpha = sicht * (nachts ? 0.72 : 0.84);
      const stellen: [string, number, number, number, number, number][] = [];
      let passt = true;
      for (const z of zug.buchstaben) {
        const a = this.aufBild(z.p);
        const e = a && this.aufBild(z.q);
        if (!a || !e) continue;
        const p = { x: m.x + (a.x - m.x) * mal, y: m.y + (a.y - m.y) * mal };
        const q = { x: p.x + (e.x - a.x) * mal, y: p.y + (e.y - a.y) * mal };
        const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        const cos = ((q.x - p.x) / l) * d;
        const sin = ((q.y - p.y) / l) * d;
        // Zum Rand der Kugel hin werden die Buchstaben mit der Fläche schmaler
        const eng = Math.min(1, l / (px / 2));
        if (!frei([p.x - px * 0.4, p.y - px * 0.42, p.x + px * 0.4, p.y + px * 0.42])) passt = false;
        stellen.push([z.z, cos, sin, eng, p.x, p.y]);
      }
      if (!passt) continue;
      for (const [z, cos, sin, eng, x, y] of stellen) {
        s.setTransform(cos * eng, sin * eng, -sin, cos, x * d, y * d);
        s.fillText(z, 0, px * 0.04);
        if (px < 60) belegt.push([x - px * 0.4, y - px * 0.42, x + px * 0.4, y + px * 0.42]);
      }
    }
    s.globalAlpha = 1;
    s.setTransform(d, 0, 0, d, 0, 0);
    // Schilder und Städte weichen den Truppenzeichen aus, Ländernamen laufen darunter durch
    for (const { g, x, y } of this.gefechteDa) belegt.push([x - radius(g), y - radius(g), x + radius(g), y + radius(g)]);
    for (const z of this.aufBildschirm) belegt.push([z.x - z.b / 2 - 2, z.y - HOCH / 2 - 2, z.x + z.b / 2 + 2, z.y + HOCH / 2 + 2]);
    for (const z of this.kesselDa) belegt.push([z.x - z.b / 2, z.y - KESSELHOCH / 2, z.x + z.b / 2, z.y + KESSELHOCH / 2]);
    s.font = `650 12px ${ORTSCHRIFT}`;
    for (const [name, ich, x, y0] of schilder) {
      const b = s.measureText(name).width + 18;
      const y = [y0, y0 + 26, y0 - 26, y0 + 52, y0 - 52].find((y) => frei([x - b / 2, y - 11, x + b / 2, y + 11])) ?? y0;
      belegt.push([x - b / 2, y - 11, x + b / 2, y + 11]);
      s.fillStyle = ich ? "#80e0ff" : "#f3f8f8";
      s.beginPath();
      s.roundRect(x - b / 2, y - 11, b, 22, 11);
      s.fill();
      s.fillStyle = "#0b2a39";
      s.fillText(name, x, y + 1);
    }
    for (const z of this.plaetzeDa) belegt.push([z.x - z.b / 2 - 2, z.y - PLATZHOCH / 2 - 2, z.x + z.b / 2 + 2, z.y + PLATZHOCH / 2 + 2]);
    for (const z of this.schiffeDa) belegt.push([z.x - z.b / 2 - 2, z.y - SCHIFFHOCH / 2 - 2, z.x + z.b / 2 + 2, z.y + SCHIFFHOCH / 2 + 2]);
    if (this.ebene === "see") {
      this.zeichneSee(km, belegt, frei);
      this.zeichneEinsaetze(km, belegt);
      return;
    }
    const inLuft = this.ebene === "luft";
    const zahlen: Rechteck[] = [];
    if (inLuft) this.zeichneLuft(km, zahlen);
    // Unter den Ortsnamen, damit sie lesbar bleiben
    if (km > 0.12 && !inLuft)
      zeichneGelaende(
        s,
        this.wechsel.filter((w) => this.aufsicht(w.p) > 0.05).map((w) => ({ gewonnen: w.gewonnen, ecken: w.ecken.map(this.sicher) })),
      );
    if (km >= 0.09) this.beschrifteOrte(km, belegt, frei);
    if (inLuft) {
      this.zeichneSchlaege(km);
      for (const z of this.plaetzeDa) zeichnePlatz(s, z);
      this.zeichneEinsaetze(km, zahlen);
      return;
    }
    for (const f of this.kessel) if (this.aufsicht(f.mitte) > 0.05) zeichneKesselflaeche(s, f, this.sicher);
    const { plan } = this;
    if (km > 0.03) for (const f of plan.streifen) zeichneStreifen(s, f, this.sicher, km > 0.3 ? 1 : km > 0.1 ? 0.8 : 0.55);
    for (const f of plan.stufen) zeichneStufe(s, f, this.sicher);
    for (const f of plan.fronten) zeichneFront(s, f, this.sicher);
    if (km > 0.05 && !plan.fronten.length) this.zeichneSchuebe();
    for (const f of plan.linien) zeichneLinie(s, f, this.sicher);
    const pfeile = buendle(
      this.pfeile.flatMap((f) => {
        const [von, nach] = [this.sicher(f.von), this.sicher(f.nach)];
        return von && nach ? [{ f, von, nach }] : [];
      }),
    );
    for (const { f, von, nach } of pfeile) zeichnePfeil(s, von, nach, f);
    for (const w of [...this.marschwege, ...this.vorschau])
      zeichneWeg(
        s,
        w,
        w.punkte.map((p) => (this.aufsicht(p) > 0.05 ? this.projiziere(p) : null)),
      );
    for (const z of this.aufBildschirm) zeichne(s, z.m, z.x, z.y, d);
    if (km > 0.05 && km <= 0.12)
      for (const w of this.wechsel) {
        const o = this.aufsicht(w.p) > 0.12 && this.aufBild(w.p);
        if (o) zeichneWechsel(s, w, o.x, o.y, 2.2);
      }
    this.zeichneSchlaege(km);
    for (const p of this.atomorte) {
      const o = this.aufsicht(p) > 0.12 && this.aufBild(p);
      if (o) zeichneAtomschlag(s, o.x, o.y, km > 0.35 ? 13 : 10);
    }
    for (const { g, x, y } of this.gefechteDa) zeichneGefecht(s, g, x, y, this.winkel(g.p, g.richtung));
    if (km > 0.8) this.nenneKaempfer();
    /** Punkte auf der Front bleiben frei: Nummern an Pfeilen rutschen daneben */
    const aufPunkt = (x: number, y: number) => this.gefechteDa.some((q) => Math.hypot(q.x - x, q.y - y) < radius(q.g) + 13);
    for (const { z, x, y, b } of this.kesselDa) zeichneKesselschild(s, z, x, y, b);
    for (const { f: p, von, nach } of pfeile) {
      const l = Math.hypot(nach.x - von.x, nach.y - von.y);
      if (p.zaehlt) {
        const quer =
          [0, 26, -26].find((d) => !aufPunkt(nach.x - ((nach.y - von.y) / (l || 1)) * d, nach.y + ((nach.x - von.x) / (l || 1)) * d)) ?? 0;
        zeichneEtappe(
          s,
          nach.x - ((nach.y - von.y) / (l || 1)) * quer,
          nach.y + ((nach.x - von.x) / (l || 1)) * quer,
          p.nummer ?? p.nr,
          p.gewaehlt,
        );
      }
      if (p.phase && l > 44) {
        const t = [0.5, 0.36, 0.64, 0.24].find((t) => !aufPunkt(von.x + (nach.x - von.x) * t, von.y + (nach.y - von.y) * t)) ?? 0.5;
        zeichnePhase(s, von.x + (nach.x - von.x) * t, von.y + (nach.y - von.y) * t, p.phase, p.gewaehlt);
      }
    }
    this.zeichneEinsaetze(km, null);
    if (km > 0.1) this.beschildere();
    if (this.spur && this.zug.weit > 6) zeichneSpur(s, this.spur.orte.map(this.sicher));
    plan.griffe.forEach(({ e, p }, nr) => {
      const o = e.weg ? null : this.sicher(p);
      if (o) zeichneGriff(s, o.x, o.y, this.griff?.nr === nr, e, this.finger);
    });
    const r = this.rahmen;
    if (r) {
      s.fillStyle = "rgb(102 205 245 / 0.18)";
      s.strokeStyle = "#ffffff";
      s.lineWidth = 2;
      s.fillRect(r.x0, r.y0, r.x - r.x0, r.y - r.y0);
      s.strokeRect(r.x0, r.y0, r.x - r.x0, r.y - r.y0);
    }
  }
  /** Aus der Nähe steht unter jedem Punkt, welche Armee dort kämpft, wo Platz dafür ist */
  private nenneKaempfer() {
    const s = this.schrift;
    const voll: Rechteck[] = [
      ...this.aufBildschirm.map((z) => [z.x - z.b / 2, z.y - HOCH / 2, z.x + z.b / 2, z.y + HOCH / 2] as Rechteck),
      ...this.gefechteDa.map(({ g, x, y }) => [x - radius(g), y - radius(g), x + radius(g), y + radius(g)] as Rechteck),
    ];
    for (const { g, x, y } of [...this.gefechteDa].reverse()) {
      if (!g.name) continue;
      const b = namensbreite(s, g);
      const weg = radius(g) + 10;
      const o = [
        [x, y + weg],
        [x, y - weg],
        [x + weg + b / 2 - 6, y],
        [x - weg - b / 2 + 6, y],
      ].find(([u = 0, v = 0]) => !voll.some((q) => u - b / 2 < q[2] && u + b / 2 > q[0] && v - 8 < q[3] && v + 8 > q[1]));
      if (!o) continue;
      const [u = 0, v = 0] = o;
      voll.push([u - b / 2, v - 8, u + b / 2, v + 8]);
      zeichneKaempfer(s, g, u, v, b);
    }
  }
  /** Geplante Einsätze: Fadenkreuz am Ziel und ein Schild mit der Phase. Ohne `voll` setzt beschildere() die Schilder. */
  private zeichneEinsaetze(km: number, voll: Rechteck[] | null) {
    if (km < 0.03) return;
    const { zeichen } = this.plan;
    for (const f of zeichen) {
      const o = f.e.ziel && this.aufsicht(f.p) > 0.12 && this.aufBild(f.p);
      if (o) zeichneFadenkreuz(this.schrift, o.x, o.y, km > 0.35 ? 11 : km > 0.12 ? 9 : 6, f.e.farbe, f.e.gewaehlt);
    }
    if (!voll || km < 0.07) return;
    for (const z of [...this.plaetzeDa, ...this.schiffeDa]) voll.push([z.x - z.b / 2, z.y - HOCH / 2, z.x + z.b / 2, z.y + HOCH / 2]);
    this.setzeSchilder(this.einsatzschilder(), voll);
  }
  private einsatzschilder = () =>
    this.plan.zeichen.map((f) => ({ p: f.p, text: f.e.text, farbe: f.e.farbe, wahl: f.e.gewaehlt, frei: f.e.ziel || !!f.e.neben }));
  /** Namen der Armeen an ihrem Streifen und der Stand ihrer Linien, wo neben Truppen und Gefechten Platz ist */
  private beschildere() {
    const voll: Rechteck[] = [
      ...this.aufBildschirm.map((z) => [z.x - z.b / 2, z.y - HOCH / 2, z.x + z.b / 2, z.y + HOCH / 2] as [number, number, number, number]),
      ...this.gefechteDa.map(
        ({ g, x, y }) => [x - radius(g), y - radius(g), x + radius(g), y + radius(g)] as [number, number, number, number],
      ),
      ...this.plan.griffe.flatMap(({ p }): Rechteck[] => {
        const o = this.aufBild(p);
        return o ? [[o.x - 14, o.y - 14, o.x + 14, o.y + 14]] : [];
      }),
    ];
    const schilder = [
      ...this.einsatzschilder(),
      ...this.plan.stufen.map((f) => ({ p: f.mitte, text: f.e.text, farbe: "#0b2a39", wahl: true })),
      ...this.plan.linien.filter((f) => f.e.text).map((f) => ({ p: f.mitte, text: f.e.text, farbe: f.e.farbe, wahl: f.e.gewaehlt })),
      ...this.plan.streifen.map((f) => ({ p: f.mitte, text: f.e.name, farbe: f.e.farbe, wahl: f.e.gewaehlt })),
    ];
    this.setzeSchilder(schilder, voll);
  }
  /** Schilder dort, wo Platz ist, gewählte zuerst. frei: Der Punkt selbst bleibt sichtbar */
  private setzeSchilder(schilder: { p: Rgb; text: string; farbe: string; wahl: boolean; frei?: boolean }[], voll: Rechteck[]) {
    const s = this.schrift;
    for (const { p, text, farbe, wahl, frei } of schilder.sort((x, y) => Number(y.wahl) - Number(x.wahl))) {
      const o = this.aufsicht(p) > 0.12 && this.aufBild(p);
      if (!o) continue;
      const b = schildbreite(s, text);
      for (const dy of frei ? [-27, 27, -44, 44] : [0, -26, 26, -44, 44]) {
        const r: Rechteck = [o.x - b / 2, o.y + dy - SCHILDHOCH / 2, o.x + b / 2, o.y + dy + SCHILDHOCH / 2];
        if (voll.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) {
          if (dy !== 44 || !wahl) continue;
        }
        zeichneSchild(s, text, farbe, o.x, o.y + dy, b);
        voll.push(r);
        break;
      }
    }
  }
  /** Richtung eines kurzen Schritts von hier auf dem Bildschirm */
  private winkel(p: Rgb, schritt: Rgb): number | null {
    const n = Math.hypot(...schritt);
    if (!n) return null;
    const m = 0.004 / n;
    const [a, b] = [this.projiziere(p), this.projiziere([p[0] + schritt[0] * m, p[1] + schritt[1] * m, p[2] + schritt[2] * m])];
    return a && b ? Math.atan2(b.y - a.y, b.x - a.x) : null;
  }
  /** Winkel an der Front mit etwas Abstand, damit sie eine Richtung zeigen und kein Muster */
  private zeichneSchuebe() {
    const da: { x: number; y: number }[] = this.gefechteDa.map(({ x, y }) => ({ x, y }));
    for (const { p, q, vor } of this.schub) {
      const o = this.aufsicht(p) > 0.12 && this.aufBild(p);
      if (!o || da.some((d) => Math.abs(d.x - o.x) + Math.abs(d.y - o.y) < 34)) continue;
      const w = this.winkel(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
      if (w === null) continue;
      da.push(o);
      zeichneSchub(this.schrift, o.x, o.y, w, vor);
    }
  }
  private sicher = (p: Rgb) => (this.aufsicht(p) > 0.05 ? this.projiziere(p) : null);
  /** Schutzkreise, Reichweiten und der Stand je Zone */
  private zeichneLuft(km: number, zahlen: Rechteck[]) {
    const s = this.schrift;
    const k = this.karte;
    const l = this.luft;
    if (!l) return;
    if (km > 0.05) for (const x of l.kreise) zeichneKreis(s, x, ring(x.mitte, x.km).map(this.sicher));
    if (km < 0.06) return;
    k.zonen.forEach((z, i) => {
      const wert = l.himmel[i] ?? OHNE;
      if (wert === OHNE) return;
      const o = this.sicher(punkt(breite(k, z.mitte), laenge(k, z.mitte)));
      if (!o) return;
      // Steht ein Flugplatz in der Mitte der Zone, rückt die Zahl darunter
      const eng = this.plaetzeDa.some((p) => Math.abs(p.x - o.x) < p.b / 2 + 24 && Math.abs(p.y - o.y) < 23);
      const y = o.y + (eng ? 27 : 0);
      zeichneHimmel(s, o.x, y, wert, i === l.zone);
      zahlen.push([o.x - 22, y - 12, o.x + 22, y + 12]);
    });
  }
  private zeichneSee(km: number, belegt: [number, number, number, number][], frei: (r: [number, number, number, number]) => boolean) {
    const s = this.schrift;
    const k = this.karte;
    const x = this.see;
    if (!x) {
      if (km >= 0.09) this.beschrifteOrte(km, belegt, frei);
      return;
    }
    if (km > 0.02) for (const w of x.wege) zeichneHandel(s, w, w.punkte.map(this.sicher));
    if (x.kurs.length > 1) zeichneKurs(s, x.kurs.map(this.sicher));
    if (km > 0.05)
      for (const v of this.versenkt) {
        const o = this.aufsicht(v.p) > 0.12 && this.aufBild(v.p);
        if (o) zeichneVersenkt(s, v, o.x, o.y, km > 0.35 ? 7 : km > 0.12 ? 5.5 : 4);
      }
    for (const e of x.engen) {
      const o = (km > 0.04 || e.stand) && this.aufsicht(e.p) > 0.12 && this.aufBild(e.p);
      if (!o) continue;
      const mitName = km > 0.16;
      zeichneEnge(s, e, o.x, o.y, mitName);
      belegt.push([o.x - 9, o.y - 9, o.x + (mitName ? 14 + e.name.length * 6.6 : 9), o.y + 9]);
    }
    if (km > 0.05)
      k.seezonen.forEach((z, i) => {
        const wert = x.lage[i] ?? RUHIG;
        if (wert === RUHIG) return;
        const o = this.sicher(punkt(...z.mitte));
        if (!o) return;
        // Über den Schiffen dieser Zone, nicht dahinter
        zeichneHimmel(s, o.x, o.y - 26, wert, i === x.zone);
        belegt.push([o.x - 22, o.y - 38, o.x + 22, o.y - 14]);
      });
    if (km >= 0.09) this.beschrifteOrte(km, belegt, frei);
    if (km > 0.05)
      for (const p of x.koepfe) {
        const o = this.aufsicht(p) > 0.12 && this.aufBild(p);
        if (o) zeichneKopf(s, o.x, o.y);
      }
    for (const z of this.schiffeDa) zeichneSchiffe(s, z, z.hafen < 0 && z.zone === x.zone);
  }
  private zeichneSchlaege(km: number) {
    const s = this.schrift;
    if (!this.luft || km < 0.03) return;
    for (const f of this.luft.fluege) zeichneFlug(s, f, f.punkte.map(this.sicher));
    for (const e of this.luft.einschlaege) {
      const o = this.aufsicht(e.p) > 0.12 && this.aufBild(e.p);
      if (o) zeichneEinschlag(s, e, o.x, o.y, km > 0.35 ? 10 : km > 0.12 ? 7.5 : 5);
    }
  }
  /** Gruppen gelten für eine Maßstabsstufe, dazwischen wird nur neu projiziert */
  private stelleMarken(km: number) {
    const stufe = Math.round(Math.log(km) / Math.log(1.45));
    if (stufe !== this.markenStufe) {
      this.markenStufe = stufe;
      const k = this.karte;
      this.marken = gruppiere(this.trupps, (i) => [breite(k, i), laenge(k, i)], 58 / 1.45 ** stufe, this.wahl);
      this.gefechtsgruppen = sammle(this.gefechte, 46 / 1.45 ** stufe).sort((a, b) => a.brigaden - b.brigaden);
      // Oben liegt, was wichtiger ist: die gewählte Armee, dann eigene, dann Feinde
      const rang = (m: Marke) => (m.gewaehlt ? 9 : ([0, 3, 1, 2][m.seite] ?? 0));
      this.marken.sort((a, b) => rang(a) - rang(b) || a.brigaden - b.brigaden);
    }
    this.aufBildschirm = [];
    this.gefechteDa = [];
    this.kesselDa = [];
    this.plaetzeDa = [];
    this.schiffeDa = [];
    // Auf den Ebenen „Luft“ und „See“ stehen Flugplätze und Flotten statt der Truppen
    if (this.ebene === "see") {
      if (km > 0.03 && this.see)
        this.schiffeDa = stelleSchiffe(this.see.schiffe, (p) => (this.aufsicht(p) > 0.12 ? this.aufBild(p) : null));
      return;
    }
    if (this.ebene === "luft") {
      if (km > 0.03 && this.luft) this.plaetzeDa = stelle(this.luft.plaetze, (p) => (this.aufsicht(p) > 0.12 ? this.aufBild(p) : null));
      return;
    }
    for (const m of this.marken) {
      const o = this.aufsicht(m.p) > 0.12 && this.aufBild(m.p);
      if (o) this.aufBildschirm.push({ m, ...o, b: breiteVon(m) });
    }
    this.schrift.font = '700 12.5px "Archivo Variable", sans-serif';
    if (km > 0.05)
      for (const f of this.kessel) {
        const o = this.aufsicht(f.mitte) > 0.12 && this.aufBild(f.mitte);
        // Das Schild steht über der Mitte, damit die Truppen darunter lesbar bleiben
        if (o) this.kesselDa.push({ z: f.zeichen, x: o.x, y: o.y - 30, b: this.schrift.measureText(kesseltext(f.zeichen)).width + 16 });
      }
    // Aus dem All wären es nur noch bunte Flecken
    if (km > 0.03)
      for (const g of this.gefechtsgruppen) {
        const o = this.aufsicht(g.p) > 0.12 && this.aufBild(g.p);
        if (o) this.gefechteDa.push({ g, ...o });
      }
    raeume(
      this.aufBildschirm,
      this.gefechteDa.map(({ g, x, y }) => ({ x, y, r: radius(g) })),
    );
  }
  private beschrifteOrte(km: number, belegt: [number, number, number, number][], frei: (r: [number, number, number, number]) => boolean) {
    const s = this.schrift;
    const k = this.karte;
    const nachts = this.nacht.value > 0;
    s.textAlign = "left";
    const ab = km > 0.9 ? 0 : km > 0.45 ? 1e6 : km > 0.2 ? 3e6 : 9e6;
    let gezeigt = 0;
    const tinte = nachts ? "#f2f8f9" : "#0b2a39";
    const hof = nachts ? "rgb(10 34 46 / 0.75)" : "rgb(255 255 255 / 0.7)";
    for (const o of k.orte) {
      if (o.bev < ab && !(o.haupt && km > 0.2)) continue;
      const ort = punkt(o.b, o.l);
      const p = this.aufsicht(ort) > 0.25 && this.aufBild(ort);
      if (!p) continue;
      s.font = `${o.haupt ? 650 : 500} 12px ${ORTSCHRIFT}`;
      const b = s.measureText(o.name).width;
      // Rechts vom Punkt, sonst links davon
      const seiten = [p.x + 8, p.x - 8 - b];
      const x = seiten.find((x) => frei([Math.min(x, p.x) - 5, p.y - 8, Math.max(x + b, p.x) + 5, p.y + 8]));
      if (x === undefined) continue;
      belegt.push([Math.min(x, p.x) - 5, p.y - 8, Math.max(x + b, p.x) + 5, p.y + 8]);
      s.beginPath();
      s.arc(p.x, p.y, o.haupt ? 3.6 : 2.6, 0, 7);
      s.fillStyle = o.haupt ? "#ffffff" : tinte;
      s.strokeStyle = o.haupt ? "#0b2a39" : hof;
      s.lineWidth = o.haupt ? 2.4 : 1.4;
      s.stroke();
      s.fill();
      s.strokeStyle = hof;
      s.lineWidth = 3;
      s.strokeText(o.name, x, p.y + 1);
      s.fillStyle = tinte;
      s.fillText(o.name, x, p.y + 1);
      if (++gezeigt > 60) break;
    }
  }

  stopp() {
    this.weg.abort();
    clearTimeout(this.nachzug);
    cancelAnimationFrame(this.anfrage);
    this.anfrage = 1;
    for (const m of this.szene.children) if (m instanceof Mesh) m.geometry.dispose();
    for (const m of [this.kugel, this.zellen, this.grenzlinien, this.wege, this.auswahlLinien, this.frontStift]) {
      for (const u of Object.values(m.uniforms)) if (u.value instanceof Texture) u.value.dispose();
      m.dispose();
    }
    this.r.dispose();
  }
}
