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
import { breite, GELAENDE, KEIN_NACHBAR, type Karte, laenge } from "../../shared/karte.ts";
import type { Weltdaten } from "./laden.ts";
import {
  DICHTE,
  dichteStufe,
  EIGEN,
  farbeVon,
  GELAENDEFARBE,
  glaetteEcken,
  grenzen,
  grenzsaum,
  punkt,
  NACHTLAND,
  type Rgb,
  type Schriftzug,
  SCHRIFTPROBE,
  schriftzug,
  type Strecken,
  staatsfarben,
  umriss,
  verkehr,
} from "./netz.ts";
import { KUGEL, LINIEN, ZELLEN } from "./shader.ts";

export type Ebene = "staaten" | "gelaende" | "menschen" | "verkehr";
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
const NACHTS: Ebene[] = ["menschen", "verkehr"];
const START = { b: 47, l: 14, h: 2.2 };
const grenze = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const weich = (a: number, b: number, x: number) => {
  const t = grenze((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rundum = (l: number) => ((((l + 180) % 360) + 360) % 360) - 180;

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
  private ecken: Int16Array;
  private palette: Rgb[];
  /** Zellen im Hauptgebiet eines Staats, also ohne Übersee. Bestimmt die Größe des Namens. */
  private flaeche: number[];
  private zuege: (Schriftzug | null)[];
  /** Große Staaten zuerst, sie bekommen ihren Namen vor den kleinen */
  private staatenreihe: number[];
  private eigen: string | null = null;
  private gewaehlt = -1;
  private angekommen = false;
  private sonne = new Vector3();
  private nacht = { value: 0 };
  private gitter = new Map<number, number[]>();
  private ebene: Ebene = "staaten";
  private fuehrung = new Map<string, string>();

  private blick: Blick = { b: 18, l: -42, h: 99 };
  private kamera = new Vector3();
  private rechts = new Vector3();
  private oben = new Vector3();
  private vorn = new Vector3();
  private bild = new Matrix4();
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
  private tippe: (zelle: number | null) => void;

  static neuerRenderer(l: HTMLCanvasElement) {
    return new WebGLRenderer({ canvas: l, antialias: true, alpha: false, depth: false, stencil: false });
  }

  constructor(l: HTMLCanvasElement, tafel: HTMLCanvasElement, r: WebGLRenderer, d: Weltdaten, tippe: (zelle: number | null) => void) {
    this.leinwand = l;
    this.schrift = tafel.getContext("2d") as CanvasRenderingContext2D;
    this.r = r;
    this.tippe = tippe;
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

    this.kugel = material(KUGEL, {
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

    this.ecken = glaetteEcken(k, k.kontrolle);
    this.palette = staatsfarben(k);
    this.saum = grenzsaum(k, k.kontrolle);
    const rand = k.randZelle.length;
    const alle = k.n + rand;
    const p = new Int16Array(alle * 18);
    const index = new Uint32Array(alle * 12);
    for (let i = 0; i < alle; i++) {
      for (let e = 0; e < 6; e++) {
        const v = (i < k.n ? k.zellEcken[i * 6 + e] : k.randEcken[(i - k.n) * 6 + e]) as number;
        for (let c = 0; c < 3; c++) p[i * 18 + e * 3 + c] = this.ecken[v * 3 + c] as number;
      }
      for (let t = 0; t < 4; t++) index.set([i * 6, i * 6 + t + 1, i * 6 + t + 2], i * 12 + t * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(p, 3, true));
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
    dazu(this.streckenNetz(grenzen(k, k.kontrolle, this.ecken)), this.grenzlinien, 3);

    for (let i = 0; i < k.n; i++) {
      const f = this.fach(breite(k, i), laenge(k, i));
      const e = this.gitter.get(f);
      if (e) e.push(i);
      else this.gitter.set(f, [i]);
    }
    const gebiete = k.staaten.map((s) => this.hauptgebiet(this.zelleBei(...s.mitte) ?? s.haupt));
    this.flaeche = gebiete.map((g) => g.length);
    this.schrift.font = LANDSCHRIFT.replace("SIZE", String(SCHRIFTPROBE));
    const breiten = new Map<string, number>();
    const messe = (z: string) => {
      const b = breiten.get(z) ?? this.schrift.measureText(z).width;
      breiten.set(z, b);
      return b;
    };
    this.staatenreihe = k.staaten.map((_, i) => i).sort((a, b) => (this.flaeche[b] ?? 0) - (this.flaeche[a] ?? 0));
    this.zuege = k.staaten.map((s, i) => schriftzug(k, gebiete[i] ?? [], s.name, messe));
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
        if (n !== KEIN_NACHBAR && k.kontrolle[n] === k.kontrolle[start]) da.add(n);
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
  /** Kürzel des eigenen Staats, er wird blau */
  setzeEigen(id: string | null) {
    if (id === this.eigen) return;
    this.eigen = id;
    this.faerbe();
  }
  private faerbe() {
    const k = this.karte;
    const f = this.farben.image.data as Uint8Array;
    const s = this.streifen.image.data as Uint8Array;
    const gelaende = GELAENDE.map((g) => farbeVon(GELAENDEFARBE[g.id] ?? "#ffffff"));
    const dichte = DICHTE.map((x) => farbeVon(x.farbe));
    const alle = k.n + k.randZelle.length;
    const eigen = k.staaten.findIndex((x) => x.id === this.eigen);
    const nachts = NACHTS.includes(this.ebene);
    const misch = (a: Rgb, b: Rgb, t: number) => a.map((x, i) => x + ((b[i] as number) - x) * t) as Rgb;
    // Ist ein Staat gewählt, tritt der Rest der Welt zurück
    const ton = this.palette.map((p, i) => {
      const c = i === eigen ? EIGEN : p;
      if (this.ebene === "verkehr") return misch(NACHTLAND, c, i === eigen ? 0.3 : 0.1);
      return this.gewaehlt < 0 || i === this.gewaehlt ? c : misch(c, [38, 66, 76], 0.42);
    });
    s.fill(0);
    for (let i = 0; i < alle; i++) {
      const z = i < k.n ? i : (k.randZelle[i - k.n] as number);
      const st = k.kontrolle[z] as number;
      const c =
        this.ebene === "gelaende"
          ? gelaende[k.gelaende[z] as number]
          : this.ebene === "menschen"
            ? dichte[dichteStufe(k.bev[z] as number)]
            : ton[st];
      f.set([...(c as Rgb), 255], i * 4);
      const recht = k.regionen[k.region[z] as number]?.staat;
      if (this.ebene === "staaten" && recht !== undefined && recht !== st) s.set([...(ton[recht] as Rgb), 255], i * 4);
    }
    this.nacht.value = nachts ? 1 : 0;
    const stifte = this.grenzlinien.uniforms.stifte;
    if (stifte) stifte.value = [...(nachts ? NACHT : TAG), LEER, LEER];
    this.farben.needsUpdate = true;
    this.streifen.needsUpdate = true;
    const st = this.staerke.array as Uint8Array;
    if (this.ebene === "staaten" && this.gewaehlt < 0) st.set(this.saum);
    else st.fill(this.ebene === "gelaende" ? 245 : 255);
    this.staerke.needsUpdate = true;
    if (this.ebene === "verkehr" && !this.wegeNetz) {
      this.wegeNetz = new Mesh(this.streckenNetz(verkehr(k)), this.wege);
      this.wegeNetz.frustumCulled = false;
      this.wegeNetz.renderOrder = 2;
      this.szene.add(this.wegeNetz);
    }
    if (this.wegeNetz) this.wegeNetz.visible = this.ebene === "verkehr";
    this.male();
  }
  zeigeAuswahl(zelle: number | null) {
    const vorher = this.gewaehlt;
    this.gewaehlt = zelle === null ? -1 : (this.karte.kontrolle[zelle] as number);
    if (vorher !== this.gewaehlt) this.faerbe();
    if (this.auswahlNetz) {
      this.szene.remove(this.auswahlNetz);
      this.auswahlNetz.geometry.dispose();
      this.auswahlNetz = null;
    }
    if (zelle !== null) {
      const k = this.karte;
      const st = k.kontrolle[zelle];
      const re = k.region[zelle];
      const inStaat: number[] = [];
      const inRegion: number[] = [];
      for (let i = 0; i < k.n; i++) {
        if (k.kontrolle[i] === st) inStaat.push(i);
        if (k.region[i] === re) inRegion.push(i);
      }
      const l = [
        umriss(k, (i) => k.kontrolle[i] === st, inStaat, 0, this.ecken),
        umriss(k, (i) => k.kontrolle[i] === st, inStaat, 1, this.ecken),
        umriss(k, (i) => k.region[i] === re, inRegion, 2, this.ecken),
        umriss(k, () => false, [zelle], 3, this.ecken, true),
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
        if (e.pointerType === "mouse" && e.button !== 0) return;
        l.setPointerCapture(e.pointerId);
        this.zeiger.set(e.pointerId, ort(e));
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
        if (!alt) return;
        const neu = ort(e);
        this.zug.weit += Math.hypot(neu.x - alt.x, neu.y - alt.y);
        if (this.zeiger.size === 2) {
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
      if (!this.zeiger.delete(e.pointerId)) return;
      const jetzt = performance.now();
      if (e.type === "pointerup" && this.zug.weit <= 6 && jetzt - this.zug.start < 600) {
        const t = this.treffer(ort(e).x, ort(e).y);
        this.tippe(t && this.zelleBei(t.b, t.l));
      } else if (!this.zeiger.size && !this.ruhig && jetzt - this.zug.zuletzt < 60) {
        this.schwung = { b: this.zug.vb, l: this.zug.vl };
        this.zug.zuletzt = jetzt;
        this.male();
      }
      this.zug.weit = 99;
    };
    l.addEventListener("pointerup", los, o);
    l.addEventListener("pointercancel", los, o);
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
        else if (e.key === "Enter") this.tippe(this.zelleBei(this.blick.b, this.blick.l));
        else return;
        e.preventDefault();
      },
      o,
    );
    l.addEventListener("webglcontextrestored", () => this.male(), o);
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
    setze(this.auswahlLinien, [9 + 7 * nah, 2.2, 0.8 + 0.6 * nah, 2 * weich(0.12, 0.3, km)]);
    const punktgroesse = this.zellen.uniforms.punkt;
    if (punktgroesse) punktgroesse.value = d;
    this.r.render(this.szene, this.leer);
    this.beschrifte(km);
  };
  /** 1: Man schaut senkrecht auf den Ort, 0: Er liegt genau am Rand der Kugel */
  private aufsicht(p: Rgb): number {
    const c = this.kamera;
    const s = p[0] * c.x + p[1] * c.y + p[2] * c.z;
    return (s - 1) / Math.sqrt(c.lengthSq() - 2 * s + 1);
  }
  private aufBild(p: Rgb): { x: number; y: number } | null {
    const c = this.kamera;
    if (p[0] * c.x + p[1] * c.y + p[2] * c.z < 1.02) return null;
    const v = new Vector4(...p, 1).applyMatrix4(this.bild);
    if (v.w <= 0) return null;
    const x = (v.x / v.w / 2 + 0.5) * this.b;
    const y = (0.5 - v.y / v.w / 2) * this.hoehe;
    return x < -80 || y < -40 || x > this.b + 80 || y > this.hoehe + 40 ? null : { x, y };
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
      if (chef) schilder.push([chef, st.id === this.eigen, m.x, m.y + (sicht > 0.1 ? Math.min(px, 60) * 0.75 + 13 : 0)]);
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
    s.font = `650 12px ${ORTSCHRIFT}`;
    for (const [name, ich, x, y] of schilder) {
      const b = s.measureText(name).width + 18;
      belegt.push([x - b / 2, y - 11, x + b / 2, y + 11]);
      s.fillStyle = ich ? "#80e0ff" : "#f3f8f8";
      s.beginPath();
      s.roundRect(x - b / 2, y - 11, b, 22, 11);
      s.fill();
      s.fillStyle = "#0b2a39";
      s.fillText(name, x, y + 1);
    }
    if (km < 0.09) return;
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
    cancelAnimationFrame(this.anfrage);
    this.anfrage = 1;
    for (const m of this.szene.children) if (m instanceof Mesh) m.geometry.dispose();
    for (const m of [this.kugel, this.zellen, this.grenzlinien, this.wege, this.auswahlLinien]) {
      for (const u of Object.values(m.uniforms)) if (u.value instanceof Texture) u.value.dispose();
      m.dispose();
    }
    this.r.dispose();
  }
}
