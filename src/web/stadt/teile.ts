/** Bausteine: Jedes Gebäude wird zu zwei Netzen verschmolzen (Mauerwerk und Fenster). Das spart Zeichenaufrufe. */
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const FARBEN = {
  nahrung: "#cc7a00",
  energie: "#2272cc",
  technik: "#1f9e77",
  luxus: "#a83279",
} as const;
export type Branche = keyof typeof FARBEN;

const PUTZ = ["#efe7d4", "#e6dcc6", "#f3ede0", "#dfd6c4", "#e9dccb"];
const ZIEGEL = "#b5583c";

export const wandstoff = new T.MeshLambertMaterial({ vertexColors: true });
export const fensterstoff = new T.MeshLambertMaterial({ color: "#5d7f86", emissive: "#ffc46b", emissiveIntensity: 0 });

/** Sammelt Teile eines Gebäudes. Ursprung ist die Bodenmitte, vorne ist +z. */
export class Bau {
  private wand: T.BufferGeometry[] = [];
  private glas: T.BufferGeometry[] = [];
  hoehe = 0;

  private farbe(g: T.BufferGeometry, farbe: string) {
    const c = new T.Color(farbe);
    const n = g.getAttribute("position").count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    return g;
  }
  private rein(g: T.BufferGeometry, farbe: string, x: number, y: number, z: number, ry = 0) {
    const k = g.index ? g.toNonIndexed() : g;
    k.deleteAttribute("uv");
    if (ry) k.rotateY(ry);
    k.translate(x, y, z);
    k.computeBoundingBox();
    this.hoehe = Math.max(this.hoehe, k.boundingBox?.max.y ?? 0);
    this.wand.push(this.farbe(k, farbe));
    return this;
  }
  /** Quader, `y` ist die Unterkante. */
  kasten(b: number, h: number, t: number, farbe: string, x = 0, y = 0, z = 0) {
    return this.rein(new T.BoxGeometry(b, h, t), farbe, x, y + h / 2, z);
  }
  zylinder(r1: number, r2: number, h: number, farbe: string, x = 0, y = 0, z = 0, ecken = 16) {
    return this.rein(new T.CylinderGeometry(r2, r1, h, ecken), farbe, x, y + h / 2, z);
  }
  kugel(r: number, farbe: string, x: number, y: number, z: number, halb = false) {
    return this.rein(new T.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, halb ? Math.PI / 2 : Math.PI), farbe, x, y, z);
  }
  /** Satteldach, First entlang x. */
  dach(b: number, h: number, t: number, farbe: string, x = 0, y = 0, z = 0, ry = 0) {
    const s = new T.Shape([new T.Vector2(-t / 2, 0), new T.Vector2(t / 2, 0), new T.Vector2(0, h)]);
    const g = new T.ExtrudeGeometry(s, { depth: b, bevelEnabled: false });
    g.translate(0, 0, -b / 2);
    g.rotateY(Math.PI / 2);
    return this.rein(g, farbe, x, y, z, ry);
  }
  /** Sheddach: Sägezahn mit Glasfront. */
  saege(b: number, h: number, t: number, farbe: string, x: number, y: number, z: number) {
    const s = new T.Shape([new T.Vector2(-t / 2, 0), new T.Vector2(t / 2, 0), new T.Vector2(t / 2, h)]);
    const g = new T.ExtrudeGeometry(s, { depth: b, bevelEnabled: false });
    g.translate(0, 0, -b / 2);
    g.rotateY(-Math.PI / 2);
    this.rein(g, farbe, x, y, z);
    this.scheibe(b * 0.92, h * 0.7, x, y + h * 0.5, z + t / 2 + 0.02);
    return this;
  }
  scheibe(b: number, h: number, x: number, y: number, z: number, seite = false) {
    const g = new T.BoxGeometry(seite ? 0.06 : b, h, seite ? b : 0.06).toNonIndexed();
    g.deleteAttribute("uv");
    g.translate(x, y, z);
    this.glas.push(g);
    return this;
  }
  /** Fensterraster auf allen vier Seiten eines Quaders. */
  fenster(b: number, h: number, t: number, x = 0, y = 0, z = 0, je = 1.3, etage = 1.25) {
    const reihen = Math.max(1, Math.floor(h / etage));
    for (let r = 0; r < reihen; r++) {
      const fy = y + (r + 0.55) * (h / reihen);
      const nx = Math.max(1, Math.floor(b / je));
      for (let i = 0; i < nx; i++) {
        const fx = x - b / 2 + ((i + 0.5) * b) / nx;
        this.scheibe(0.55, 0.62, fx, fy, z + t / 2 + 0.02).scheibe(0.55, 0.62, fx, fy, z - t / 2 - 0.02);
      }
      const nz = Math.max(1, Math.floor(t / je));
      for (let i = 0; i < nz; i++) {
        const fz = z - t / 2 + ((i + 0.5) * t) / nz;
        this.scheibe(0.55, 0.62, x + b / 2 + 0.02, fy, fz, true).scheibe(0.55, 0.62, x - b / 2 - 0.02, fy, fz, true);
      }
    }
    return this;
  }
  fertig(): T.Group {
    const g = new T.Group();
    const w = mergeGeometries(this.wand);
    w.computeVertexNormals();
    const m = new T.Mesh(w, wandstoff);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    if (this.glas.length) g.add(new T.Mesh(mergeGeometries(this.glas), fensterstoff));
    for (const x of [...this.wand, ...this.glas]) x.dispose();
    g.userData.hoehe = this.hoehe;
    return g;
  }
}

/** Wiederholbarer Zufall aus einem Namen, nur für Aussehen. */
export function wuerfel(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
const eines = <X>(r: () => number, l: X[]) => l[Math.floor(r() * l.length)] as X;

/** Firmengebäude. `groesse` 0 bis 6 folgt der Zahl der Beschäftigten. */
export function firmengebaeude(branche: Branche, groesse: number, id: string): T.Group {
  const r = wuerfel(id);
  const b = new Bau();
  const g = Math.max(0, Math.min(6, groesse));
  const putz = eines(r, PUTZ);
  const akzent = FARBEN[branche];
  b.kasten(11, 0.25, 11, "#c9c8bb");
  if (branche === "nahrung") {
    // Backstube, wächst zur Mühle mit Silos
    const w = 4.6 + g * 0.55;
    const h = 2.2 + g * 0.55;
    b.kasten(w, h, 4.2, putz, 0, 0.25, 0.6)
      .fenster(w, h, 4.2, 0, 0.35, 0.6)
      .dach(w + 0.6, 1.7, 5, ZIEGEL, 0, h + 0.25, 0.6);
    b.kasten(w * 0.9, 0.14, 1.2, akzent, 0, 1.75, 3.2).kasten(0.8, 1.7, 0.5, putz, w * 0.28, h + 0.7, -0.4);
    for (let i = 0; i < Math.min(4, g); i++)
      b.zylinder(0.95, 0.95, 4.2 + g * 0.5, "#d9d4c5", -3.3 + i * 2.15, 0.25, -3.3).zylinder(
        1,
        0.12,
        0.8,
        akzent,
        -3.3 + i * 2.15,
        4.45 + g * 0.5,
        -3.3,
      );
  } else if (branche === "energie") {
    // Kraftwerk mit Schloten, später Kühltürme
    const w = 4.4 + g * 0.5;
    const h = 2.6 + g * 0.45;
    b.kasten(w, h, 4, "#cfd6d6", 1, 0.25, 1.4)
      .fenster(w, h * 0.8, 4, 1, 0.4, 1.4, 1.5)
      .kasten(w + 0.2, 0.35, 4.2, akzent, 1, h + 0.25, 1.4);
    const n = 1 + Math.floor(g / 2.5);
    for (let i = 0; i < n; i++) {
      const x = 3.2 - i * 1.9;
      const hs = 6 + g * 0.7;
      b.zylinder(0.55, 0.38, hs, "#e8e2d5", x, 0.25, -2.3).zylinder(0.46, 0.44, 0.7, "#b3402e", x, hs - 0.9, -2.3);
    }
    if (g >= 2) {
      const profil = [2.1, 1.75, 1.45, 1.32, 1.4, 1.55].map((x, i) => new T.Vector2(x * (0.7 + g * 0.07), i * (0.75 + g * 0.09)));
      const l = new T.LatheGeometry(profil, 20);
      (b as unknown as { rein: (g: T.BufferGeometry, f: string, x: number, y: number, z: number) => void }).rein(
        l,
        "#dcdcd3",
        -3,
        0.25,
        -2.4,
      );
    }
  } else if (branche === "technik") {
    // Werkhalle mit Sheddach, dazu ein Büroturm
    const n = 2 + Math.floor(g / 2);
    const t = 7.6 / n;
    const h = 2 + g * 0.2;
    b.kasten(6.4, h, 7.6, "#d5dad2", -1.4, 0.25, 0).fenster(6.4, h, 7.6, -1.4, 0.25, 0, 1.6, 2);
    for (let i = 0; i < n; i++) b.saege(6.4, 1.3, t, "#8fa39b", -1.4, h + 0.25, -3.8 + (i + 0.5) * t);
    const ht = 3.4 + g * 1.5;
    b.kasten(2.7, ht, 2.7, putz, 3.6, 0.25, -2.2)
      .fenster(2.7, ht, 2.7, 3.6, 0.35, -2.2, 0.9)
      .kasten(3, 0.3, 3, akzent, 3.6, ht + 0.25, -2.2);
    b.zylinder(0.07, 0.04, 2.6, "#7d8783", 3.6, ht + 0.5, -2.2, 6).kugel(0.24, akzent, 3.6, ht + 3.1, -2.2);
  } else {
    // Kaufhaus mit Säulen und Kuppel
    const w = 5.4 + g * 0.55;
    const h = 3 + g * 0.95;
    b.kasten(w, h, 5.4, putz, 0, 0.25, -0.6)
      .fenster(w, h, 5.4, 0, 0.35, -0.6, 1.1)
      .kasten(w + 0.5, 0.35, 5.9, "#f6f1e4", 0, h + 0.25, -0.6);
    for (let i = 0; i < 5; i++) b.zylinder(0.17, 0.15, 2.4, "#f6f1e4", -w / 2 + 0.5 + (i * (w - 1)) / 4, 0.25, 2.9, 10);
    b.kasten(w, 0.3, 1.2, akzent, 0, 2.65, 2.6);
    b.zylinder(1.25 + g * 0.12, 1.25 + g * 0.12, 0.7, "#f6f1e4", 0, h + 0.6, -0.6, 20).kugel(
      1.2 + g * 0.12,
      akzent,
      0,
      h + 1.3,
      -0.6,
      true,
    );
    b.zylinder(0.06, 0.03, 1.1, "#c8a349", 0, h + 2.4 + g * 0.12, -0.6, 6);
  }
  return b.fertig();
}

/** Wohnblock, `hoehe` in Stockwerken. */
export function wohnblock(id: string, etagen: number): T.Group {
  const r = wuerfel(id);
  const b = new Bau();
  b.kasten(11, 0.2, 11, "#a9bd8b");
  for (const [x, z] of [
    [-2.8, -2.8],
    [2.8, -2.8],
    [-2.8, 2.8],
    [2.8, 2.8],
  ] as const) {
    if (r() < 0.12) {
      baum(b, x, z, r);
      baum(b, x + 1.4, z - 0.9, r);
      continue;
    }
    const w = 3 + r() * 0.9;
    const t = 2.8 + r() * 0.7;
    const h = Math.max(1, etagen + Math.round(r() * 2 - 1)) * 1.15 + 0.5;
    b.kasten(w, h, t, eines(r, PUTZ), x, 0.2, z).fenster(w, h, t, x, 0.25, z, 1.05, 1.15);
    b.dach(w + 0.35, 1.15, t + 0.35, eines(r, [ZIEGEL, "#9f4a35", "#6c7472", "#c06a48"]), x, h + 0.2, z, r() < 0.5 ? Math.PI / 2 : 0);
  }
  baum(b, 0, 0, r);
  baum(b, 0.2, 4.4, r);
  baum(b, -4.7, 0.2, r);
  return b.fertig();
}
export function baum(b: Bau, x: number, z: number, r: () => number, y = 0.2) {
  const h = 1.3 + r() * 0.9;
  b.zylinder(0.13, 0.1, 0.8, "#7a5a3e", x, y, z, 6);
  if (r() < 0.4) b.zylinder(0.75, 0.02, h * 1.7, "#4f7f5b", x, y + 0.6, z, 7);
  else b.kugel(0.55 + h * 0.22, eines(r, ["#6b9a58", "#7fa75f", "#5a8c58"]), x, y + 0.8 + h * 0.45, z);
}

/** Spielerhaus: fünf Stufen vom Untermietzimmer bis zur Villa. */
export function spielerhaus(stufe: number, id: string): T.Group {
  const r = wuerfel(id);
  const b = new Bau();
  b.kasten(8, 0.2, 8, "#b7c796");
  const putz = eines(r, PUTZ);
  if (stufe <= 0) b.kasten(2.6, 1.7, 2.4, "#cbb492", 0, 0.2, 0).fenster(2.6, 1.6, 2.4, 0, 0.2, 0).dach(3, 0.9, 2.8, "#80685a", 0, 1.9, 0);
  else if (stufe === 1) b.kasten(3, 2.6, 2.8, putz, 0, 0.2, 0).fenster(3, 2.6, 2.8, 0, 0.2, 0).dach(3.4, 1.2, 3.2, ZIEGEL, 0, 2.8, 0);
  else if (stufe === 2)
    b.kasten(3.8, 4.8, 3.2, putz, 0, 0.2, 0)
      .fenster(3.8, 4.8, 3.2, 0, 0.2, 0, 1.1)
      .kasten(4.1, 0.3, 3.5, "#f6f1e4", 0, 5, 0)
      .dach(3.9, 1.3, 3.3, "#6c7472", 0, 5.3, 0);
  else if (stufe === 3)
    b.kasten(4.6, 4, 3.8, putz, 0, 0.2, 0)
      .fenster(4.6, 4, 3.8, 0, 0.2, 0)
      .dach(5.1, 1.9, 4.4, ZIEGEL, 0, 4.2, 0)
      .kasten(1.7, 5.4, 1.7, putz, 1.8, 0.2, 1.6)
      .dach(2, 1.4, 2, ZIEGEL, 1.8, 5.6, 1.6);
  else {
    b.kasten(6.2, 3.4, 3.8, "#f7f2e6", 0, 0.2, -0.6).fenster(6.2, 3.4, 3.8, 0, 0.2, -0.6).kasten(6.6, 0.3, 4.2, "#dcd3bd", 0, 3.6, -0.6);
    for (let i = 0; i < 4; i++) b.zylinder(0.18, 0.16, 3.2, "#fffaf0", -2.1 + i * 1.4, 0.2, 1.8, 10);
    b.kasten(5.2, 0.35, 1.5, "#dcd3bd", 0, 3.4, 1.6).kugel(1.1, "#c8a349", 0, 3.9, -0.6, true).kasten(3, 0.1, 1.2, "#58a7b8", 0, 0.2, 3.1);
  }
  baum(b, -3.1, 2.6, r);
  if (stufe >= 2) baum(b, 3.2, 2.7, r);
  if (stufe >= 3) baum(b, 3.2, -2.9, r);
  return b.fertig();
}

/** Zentraler Platz: Rathaus, Arbeitsamt, Kiosk. Beschriftet werden sie im Bild erst, wenn sie eine Funktion haben. */
export function platz(): T.Group {
  const r = wuerfel("platz");
  const b = new Bau();
  b.kasten(15, 0.3, 15, "#d8d3c3").kasten(12.6, 0.06, 12.6, "#e4dfd0", 0, 0.3, 0);
  b.kasten(6.4, 3.6, 3.4, "#f1e9d7", 0, 0.3, -4.2).fenster(6.4, 3.6, 3.4, 0, 0.3, -4.2, 1.05).dach(7, 1.8, 4, "#4f7a70", 0, 3.9, -4.2);
  b.kasten(1.7, 6.6, 1.7, "#f1e9d7", 0, 0.3, -3.4)
    .fenster(1.7, 6.6, 1.7, 0, 0.3, -3.4, 1.4, 2.2)
    .zylinder(1.2, 0.05, 2.4, "#4f7a70", 0, 6.9, -3.4, 4);
  b.zylinder(1.5, 1.5, 0.45, "#cfc9b8", 0, 0.3, 2.2, 24)
    .zylinder(1.25, 1.25, 0.08, "#58a7b8", 0, 0.72, 2.2, 24)
    .zylinder(0.2, 0.32, 1.5, "#cfc9b8", 0, 0.4, 2.2);
  b.kasten(3.4, 2.6, 2.6, "#dfcdb1", 5, 0.3, 4.6).fenster(3.4, 2.4, 2.6, 5, 0.3, 4.6).kasten(3.7, 0.3, 2.9, "#7c6b57", 5, 2.9, 4.6);
  b.zylinder(0.8, 0.8, 1.7, "#4f7a70", -5, 0.3, 4.6, 8).zylinder(1.15, 0.1, 0.8, "#b3261e", -5, 2, 4.6, 8);
  for (const [x, z] of [
    [-6, -1],
    [6, -1],
    [-6, 1.6],
    [6, 1.4],
  ] as const)
    baum(b, x, z, r, 0.3);
  return b.fertig();
}
export function kran(): T.Group {
  const g = new T.Group();
  const b = new Bau();
  b.kasten(0.9, 0.5, 0.9, "#8b8f8a").kasten(0.32, 8.5, 0.32, "#e0a91b", 0, 0.5, 0);
  g.add(b.fertig());
  const a = new Bau();
  a.kasten(6.4, 0.28, 0.28, "#e0a91b", 1.7, 0, 0)
    .kasten(0.9, 0.7, 0.5, "#6f7470", -1.4, -0.5, 0)
    .kasten(0.05, 3.2, 0.05, "#3c423f", 3.9, -3.2, 0)
    .kasten(0.9, 0.5, 0.6, "#c9a36a", 3.9, -3.7, 0);
  const arm = a.fertig();
  arm.position.y = 9;
  arm.name = "arm";
  g.add(arm);
  return g;
}
export function geruest(): T.Group {
  const b = new Bau();
  for (const x of [-3, 0, 3]) for (const z of [-1.5, 1.5]) b.kasten(0.12, 3.6, 0.12, "#c9a36a", x, 0.25, z);
  for (const y of [1.2, 2.4, 3.6]) b.kasten(6.3, 0.1, 3.2, "#d9b981", 0, y, 0);
  return b.fertig();
}
export function fahne(farbe: string): T.Group {
  const b = new Bau();
  b.zylinder(0.08, 0.06, 5.4, "#f4efe2", 0, 0, 0, 8).kugel(0.16, "#c8a349", 0, 5.5, 0);
  const g = b.fertig();
  const tuch = new T.PlaneGeometry(2.3, 1.35, 10, 1);
  tuch.translate(1.18, 0, 0);
  const m = new T.Mesh(tuch, new T.MeshLambertMaterial({ color: farbe, side: T.DoubleSide }));
  m.position.y = 4.6;
  m.name = "tuch";
  g.add(m);
  return g;
}
