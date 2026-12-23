/**
 * Die 3D-Stadt. Alles darin steht für echte Spieldaten:
 *   Gebäudegröße = Beschäftigte, Fahne = Firma eines Spielers, Fußgänger = Kunden nach Marktanteil,
 *   Menschen vor dem Arbeitsamt = Arbeitslose, Kran = eigene Baustelle, Lieferwagen = eigene Aufträge,
 *   leeres Grundstück mit Schild = Firma hat geschlossen.
 */
import * as T from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import type { Ansicht } from "../../sim/index.ts";
import {
  baum,
  type Branche,
  Bau,
  fahne,
  FARBEN,
  fensterstoff,
  firmengebaeude,
  geruest,
  kran,
  platz,
  spielerhaus,
  wohnblock,
  wuerfel,
} from "./teile.ts";

export interface Schild {
  id: string;
  art: "firma" | "haus";
  text: string;
  zusatz: string;
  eigen: boolean;
  farbe: string;
  ort: T.Vector3;
}
export interface Ziel {
  art: "firma" | "spieler" | "arbeitsamt";
  id: string;
}
interface Lot {
  x: number;
  z: number;
}
interface Figur {
  weg: { x: number; z: number; l: number }[];
  laenge: number;
  s: number;
  tempo: number;
}

const RASTER = 14;
const START = 12;
const REIHEN = 8;
const VIERTEL: Record<Branche, [number, number]> = { nahrung: [-1, 1], energie: [-1, -1], technik: [1, -1], luxus: [1, 1] };
const BRANCHEN = Object.keys(VIERTEL) as Branche[];
/** Beschäftigte zu Gebäudestufe */
const stufe = (n: number) => (n <= 0 ? 0 : n <= 2 ? 1 : n <= 5 ? 2 : n <= 10 ? 3 : n <= 25 ? 4 : n <= 60 ? 5 : 6);
const SPIELERFARBEN = ["#b3261e", "#1f5fae", "#137a5c", "#8a4fae", "#c26a12", "#0f7f8e", "#a83279", "#5c6b1f"];
export const spielerfarbe = (id: string) => SPIELERFARBEN[Number(id.slice(1)) % SPIELERFARBEN.length] as string;

/** Plätze eines Viertels, von innen nach außen. Firmen und Wohnblöcke wechseln sich ab. */
const plaetze = (() => {
  const l: { i: number; j: number; wohnen: boolean }[] = [];
  for (let i = 0; i < REIHEN; i++) for (let j = 0; j < REIHEN; j++) l.push({ i, j, wohnen: (i + j) % 2 === 1 });
  return l.sort((a, b) => Math.hypot(a.i, a.j) - Math.hypot(b.i, b.j) || a.i - b.i);
})();
const FIRMENPLAETZE = plaetze.filter((p) => !p.wohnen);
const WOHNPLAETZE = plaetze.filter((p) => p.wohnen);
const ort = (b: Branche, p: { i: number; j: number }): Lot => ({
  x: VIERTEL[b][0] * (START + p.i * RASTER),
  z: VIERTEL[b][1] * (START + p.j * RASTER),
});

const FIGUREN = 170;
const WAGEN = 14;
const RAUCH = 60;

export class Stadt {
  private szene = new T.Scene();
  private kamera = new T.PerspectiveCamera(30, 1, 5, 900);
  private maler: T.WebGLRenderer;
  private steuer: MapControls;
  private sonne = new T.DirectionalLight("#fff2dc", 2.6);
  private himmel = new T.HemisphereLight("#dcecf0", "#8f9a76", 1.5);
  private wasser: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private boden = new T.Group();
  private bauten = new Map<string, { schluessel: string; g: T.Group; lot: Lot }>();
  private belegt = new Map<string, number>();
  private leer = new Map<string, number>();
  private figurNetz: T.InstancedMesh;
  private wagenNetz: T.InstancedMesh;
  private rauchNetz: T.InstancedMesh;
  private wartende: T.InstancedMesh;
  private figuren: Figur[] = [];
  private wagen: Figur[] = [];
  private schlote: T.Vector3[] = [];
  private zielliste: { gewicht: number; lot: Lot }[] = [];
  private haeuser: Lot[] = [];
  private baustelle: T.Group | null = null;
  private fahnen: T.Mesh[] = [];
  private schilder: Schild[] = [];
  private eigene = "";
  private radius = 0;
  private gruen: T.Group | null = null;
  private gruenSchluessel = "";
  private a: Ansicht | null = null;
  private laeuft = false;
  private letzte = 0;
  private uhr = 0;
  private flug: { von: T.Vector3; nach: T.Vector3; vonK: T.Vector3; nachK: T.Vector3; t: number } | null = null;
  private versatzY = 0;
  private versatzX = 0;
  private masse = { b: 1, h: 1 };
  private bildGebraucht = true;
  private ersteAnsicht = true;
  private leinwand: HTMLCanvasElement;
  private malSchilder: (l: { s: Schild; x: number; y: number }[]) => void;
  /** Weniger Bewegung und Auflösung, für schwache Geräte oder auf Wunsch */
  ruhig = false;

  constructor(
    leinwand: HTMLCanvasElement,
    klick: (z: Ziel | null) => void,
    malSchilder: (l: { s: Schild; x: number; y: number }[]) => void,
  ) {
    this.leinwand = leinwand;
    this.malSchilder = malSchilder;
    this.maler = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: "low-power" });
    this.maler.shadowMap.enabled = true;
    this.maler.shadowMap.type = T.PCFShadowMap;
    this.maler.shadowMap.autoUpdate = false;
    this.szene.add(this.sonne, this.sonne.target, this.himmel, this.boden);
    this.sonne.castShadow = true;
    this.sonne.shadow.mapSize.set(2048, 2048);
    this.sonne.shadow.bias = -0.0006;
    this.sonne.shadow.normalBias = 0.05;

    // Wasser als feine Wellenlinien, wie die Guillochen auf einem Geldschein
    this.wasser = new T.Mesh(
      new T.PlaneGeometry(1600, 1600),
      new T.ShaderMaterial({
        uniforms: {
          t: { value: 0 },
          tief: { value: new T.Color() },
          linie: { value: new T.Color() },
          dunst: { value: new T.Color() },
          r: { value: 100 },
        },
        vertexShader: "varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: `varying vec2 p; uniform float t; uniform vec3 tief, linie, dunst; uniform float r;
          float l(float v){ float f=abs(fract(v)-.5); float w=fwidth(v); return (1.-smoothstep(.06,.06+w*1.5,f))*(1.-smoothstep(.25,.6,w)); }
          void main(){ float d=length(p);
            float a=l((p.y+2.2*sin(p.x*.06+t*.35)+1.1*sin(p.x*.13-t*.22))/5.);
            float b=l((p.y-2.2*sin(p.x*.06+1.6+t*.3)+1.1*sin(p.x*.11+t*.18))/5.);
            vec3 c=mix(tief,linie,.5*a+.32*b); c=mix(c,dunst,smoothstep(r*1.3,r*1.3+330.,d)); gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.wasser.rotation.x = -Math.PI / 2;
    this.wasser.position.y = -1.4;
    this.szene.add(this.wasser);

    const koerper = new T.CapsuleGeometry(0.26, 0.62, 2, 6);
    koerper.translate(0, 0.62, 0);
    this.figurNetz = new T.InstancedMesh(koerper, new T.MeshLambertMaterial(), FIGUREN);
    this.wartende = new T.InstancedMesh(koerper, new T.MeshLambertMaterial(), 120);
    const w = new T.BoxGeometry(1.3, 1.25, 2.6);
    w.translate(0, 0.85, 0);
    this.wagenNetz = new T.InstancedMesh(w, new T.MeshLambertMaterial({ color: "#f4efe2" }), WAGEN);
    this.rauchNetz = new T.InstancedMesh(
      new T.IcosahedronGeometry(0.8, 1),
      new T.MeshLambertMaterial({ color: "#f2f1ec", transparent: true, opacity: 0.55, depthWrite: false }),
      RAUCH,
    );
    const r = wuerfel("leute");
    const c = new T.Color();
    for (let i = 0; i < FIGUREN; i++)
      this.figurNetz.setColorAt(
        i,
        c.set(["#7d3c34", "#2f5d73", "#cda255", "#4e6b4a", "#8d5f86", "#d8d2c2", "#3a4350"][Math.floor(r() * 7)] as string),
      );
    for (let i = 0; i < 120; i++)
      this.wartende.setColorAt(i, c.set(["#5a5f63", "#6d625a", "#47525a", "#7a7268"][Math.floor(r() * 4)] as string));
    for (const n of [this.figurNetz, this.wagenNetz, this.rauchNetz, this.wartende]) {
      n.count = 0;
      n.frustumCulled = false;
      this.szene.add(n);
    }
    const p = platz();
    p.userData.ziel = { art: "arbeitsamt", id: "" } satisfies Ziel;
    this.szene.add(p);

    this.steuer = new MapControls(this.kamera, leinwand);
    Object.assign(this.steuer, {
      enableDamping: true,
      dampingFactor: 0.1,
      minDistance: 38,
      maxDistance: 330,
      minPolarAngle: 0.35,
      maxPolarAngle: 1.2,
      zoomToCursor: true,
    });
    this.kamera.position.set(70, 78, 118);
    this.steuer.addEventListener("start", () => {
      this.flug = null;
    });
    this.steuer.addEventListener("change", () => {
      this.bildGebraucht = true;
      const g = this.radius + 5;
      this.steuer.target.set(T.MathUtils.clamp(this.steuer.target.x, -g, g), 0, T.MathUtils.clamp(this.steuer.target.z, -g, g));
    });

    let unten = { x: 0, y: 0, t: 0 };
    leinwand.addEventListener("pointerdown", (e) => {
      unten = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    leinwand.addEventListener("pointerup", (e) => {
      if (Math.hypot(e.clientX - unten.x, e.clientY - unten.y) > 7 || performance.now() - unten.t > 600) return;
      klick(this.treffer(e));
    });
  }

  private treffer(e: PointerEvent): Ziel | null {
    const r = this.leinwand.getBoundingClientRect();
    const s = new T.Raycaster();
    s.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.kamera);
    for (const t of s.intersectObjects(this.szene.children, true)) {
      let o: T.Object3D | null = t.object;
      while (o && !o.userData.ziel) o = o.parent;
      if (o) return o.userData.ziel as Ziel;
      if (this.boden.children.includes(t.object)) return null;
    }
    return null;
  }

  /** `links`/`unten`: vom Fenster verdeckte Pixel. Die Bildmitte rückt in den freien Bereich. */
  groesse(b: number, h: number, links: number, unten: number) {
    this.masse = { b, h };
    this.versatzX = links;
    this.versatzY = unten;
    this.maler.setPixelRatio(Math.min(window.devicePixelRatio, this.ruhig ? 1 : 2));
    this.maler.setSize(b, h, false);
    this.kamera.aspect = b / h;
    this.kamera.setViewOffset(b, h, -links / 2, unten / 2, b, h);
    this.kamera.updateProjectionMatrix();
    this.bildGebraucht = true;
  }

  private platzFuer(id: string, b: Branche): number {
    const da = this.belegt.get(id);
    if (da !== undefined) return da;
    const benutzt = new Set<number>();
    for (const [k, v] of this.belegt) if (k.startsWith(b)) benutzt.add(v);
    let n = 0;
    while (benutzt.has(n) || (this.leer.has(`${b}${n}`) && n < 12)) n++;
    this.belegt.set(id, Math.min(n, FIRMENPLAETZE.length - 1));
    return n;
  }
  /** Tauscht ein Gebäude nur aus, wenn sich sein Aussehen ändert. */
  private setze(id: string, schluessel: string, lot: Lot, bauen: () => T.Group, ziel: Ziel | null) {
    const alt = this.bauten.get(id);
    if (alt?.schluessel === schluessel) return alt.g;
    if (alt) this.entferne(id);
    const g = bauen();
    g.position.set(lot.x, 0, lot.z);
    if (ziel) g.userData.ziel = ziel;
    this.szene.add(g);
    this.bauten.set(id, { schluessel, g, lot });
    this.maler.shadowMap.needsUpdate = true;
    return g;
  }
  private entferne(id: string) {
    const x = this.bauten.get(id);
    if (!x) return;
    this.szene.remove(x.g);
    x.g.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose();
    });
    this.bauten.delete(id);
    this.maler.shadowMap.needsUpdate = true;
  }

  zeige(a: Ansicht) {
    this.a = a;
    const gesehen = new Set<string>();
    this.schilder = [];
    this.schlote = [];
    this.zielliste = [];
    this.fahnen = [];
    let weiteste = 1;
    const namen = new Map(a.leute.map((l) => [l.id, l.name]));

    for (const b of BRANCHEN) {
      const firmen = [...a.maerkte[b].firmen].sort((x, y) => Number(x.id.slice(1)) - Number(y.id.slice(1)));
      const da = new Set(firmen.map((f) => `${b}:${f.id}`));
      for (const [k, n] of this.belegt)
        if (k.startsWith(`${b}:`) && !da.has(k)) {
          this.belegt.delete(k);
          this.leer.set(`${b}${n}`, a.zeit.tickMs * 24 + Date.now());
          this.setze(`leer${b}${n}`, "leer", ort(b, FIRMENPLAETZE[n] ?? { i: 7, j: 7 }), () => this.leeresGrundstueck(), null);
        }
      for (const f of firmen) {
        const n = this.platzFuer(`${b}:${f.id}`, b);
        const p = FIRMENPLAETZE[n];
        if (!p) continue;
        weiteste = Math.max(weiteste, p.i, p.j);
        const lot = ort(b, p);
        const s = stufe(f.personal);
        const g = this.setze(
          f.id,
          `${b}${s}${f.besitzer}${f.eigen}`,
          lot,
          () => {
            const h = firmengebaeude(b, s, f.id);
            if (f.besitzer) {
              const fa = fahne(spielerfarbe(f.besitzer));
              fa.position.set(-4.7, 0.25, 4.7);
              fa.scale.setScalar(f.eigen ? 1.5 : 1);
              h.add(fa);
            }
            if (f.eigen) h.add(ring());
            return h;
          },
          { art: "firma", id: f.id },
        );
        gesehen.add(f.id);
        const tuch = g.getObjectByName("tuch");
        if (tuch) this.fahnen.push(tuch as T.Mesh);
        const gewicht = Math.max(0.02, f.anteil) * (b === "nahrung" ? 1.3 : b === "luxus" ? 1 : 0.7);
        this.zielliste.push({ gewicht: f.personal > 0 || f.besitzer ? gewicht : 0, lot });
        if (b === "energie" && f.personal > 0) this.schlote.push(new T.Vector3(lot.x + 3.2, 6.6 + s * 0.7, lot.z - 2.3));
        if (f.besitzer || f.anteil >= 0.2)
          this.schilder.push({
            id: f.id,
            art: "firma",
            text: f.name,
            zusatz: f.besitzer && !f.eigen ? (namen.get(f.besitzer) ?? "") : "",
            eigen: f.eigen,
            farbe: FARBEN[b],
            ort: new T.Vector3(lot.x, (g.userData.hoehe as number) + 1.6, lot.z),
          });
      }
    }
    for (const [k, bis] of this.leer) {
      if (bis < Date.now()) this.leer.delete(k);
      else gesehen.add(`leer${k}`);
    }

    // Wohnblöcke: etwa 30 Menschen je Block, mehr Menschen heißt auch mehr Stockwerke
    const bloecke = Math.min(WOHNPLAETZE.length * 4, Math.max(4, Math.round(a.land.bevoelkerung / 30)));
    const etagen = Math.round(1.6 + a.land.bevoelkerung / 900);
    this.haeuser = [];
    for (let i = 0; i < bloecke; i++) {
      const p = WOHNPLAETZE[Math.floor(i / 4)];
      const b = BRANCHEN[i % 4];
      if (!p || !b) break;
      weiteste = Math.max(weiteste, p.i, p.j);
      const lot = ort(b, p);
      const id = `w${i}`;
      this.setze(id, `${etagen}`, lot, () => wohnblock(id, etagen), null);
      gesehen.add(id);
      this.haeuser.push(lot);
    }
    const radius = START + weiteste * RASTER + 9;
    if (radius !== this.radius) this.insel(radius, weiteste);
    this.begruenen(weiteste);

    // Uferpromenade: ein Haus je Spieler
    const leute = [...a.leute].sort((x, y) => Number(x.id.slice(1)) - Number(y.id.slice(1)));
    const reihe = Math.max(1, Math.floor((radius * 2 - 6) / 9));
    leute.forEach((l, i) => {
      const n = Math.min(reihe, leute.length - Math.floor(i / reihe) * reihe);
      const lot = { x: ((i % reihe) - (n - 1) / 2) * 9, z: radius + 6 + Math.floor(i / reihe) * 9 };
      const eigen = l.id === a.ich.id;
      const st = a.ich.wohnungen.findIndex((w) => w.name === l.wohnung);
      const g = this.setze(
        `p${l.id}`,
        `${st}${lot.x}${lot.z}`,
        lot,
        () => {
          const h = spielerhaus(st, l.id);
          const fa = fahne(spielerfarbe(l.id));
          fa.scale.setScalar(0.62);
          fa.position.set(-2.6, 0.2, 3.4);
          h.add(fa);
          return h;
        },
        { art: "spieler", id: l.id },
      );
      gesehen.add(`p${l.id}`);
      const tuch = g.getObjectByName("tuch");
      if (tuch) this.fahnen.push(tuch as T.Mesh);
      this.schilder.push({
        id: l.id,
        art: "haus",
        text: eigen ? "Dein Zuhause" : l.name,
        zusatz: "",
        eigen,
        farbe: spielerfarbe(l.id),
        ort: new T.Vector3(lot.x, (g.userData.hoehe as number) + 1.2, lot.z),
      });
    });

    for (const id of [...this.bauten.keys()]) if (!gesehen.has(id)) this.entferne(id);

    // Eigene Baustelle
    const lot = a.firma ? this.bauten.get(a.firma.id)?.lot : undefined;
    const baut = !!a.firma?.bauten.length && !!lot;
    if (baut !== !!this.baustelle) {
      if (this.baustelle) this.szene.remove(this.baustelle);
      this.baustelle = null;
      if (baut) {
        this.baustelle = new T.Group();
        const k = kran();
        k.position.set(4.6, 0.2, -4.6);
        const ge = geruest();
        ge.position.set(0, 0, 4.2);
        ge.scale.set(0.9, 0.8, 0.5);
        this.baustelle.add(k, ge);
        this.szene.add(this.baustelle);
      }
      this.maler.shadowMap.needsUpdate = true;
    }
    if (this.baustelle && lot) this.baustelle.position.set(lot.x, 0, lot.z);

    this.menschenPlanen(lot);
    this.licht();
    this.bildGebraucht = true;
    if (this.ersteAnsicht) {
      this.ersteAnsicht = false;
      if (lot) this.fliegeZu(a.firma?.id ?? "", true);
      else this.ueberblick(true);
    } else if (a.firma && a.firma.id !== this.eigene) this.fliegeZu(a.firma.id);
    this.eigene = a.firma?.id ?? "";
  }

  /** Freie Plätze werden Wiesen, Haine und Äcker. */
  private begruenen(weiteste: number) {
    const voll = new Set([...this.bauten.values()].map((x) => `${x.lot.x},${x.lot.z}`));
    const frei = BRANCHEN.flatMap((b) => plaetze.filter((p) => p.i <= weiteste && p.j <= weiteste).map((p) => ort(b, p))).filter(
      (l) => !voll.has(`${l.x},${l.z}`),
    );
    const schluessel = frei.map((l) => `${l.x},${l.z}`).join(";");
    if (schluessel === this.gruenSchluessel) return;
    this.gruenSchluessel = schluessel;
    if (this.gruen) {
      this.szene.remove(this.gruen);
      this.gruen.traverse((o) => {
        if (o instanceof T.Mesh) o.geometry.dispose();
      });
      this.gruen = null;
    }
    if (!frei.length) return;
    const b = new Bau();
    for (const l of frei) {
      const r = wuerfel(`g${l.x}/${l.z}`);
      const art = r();
      if (art < 0.3)
        for (let i = 0; i < 9; i++)
          b.kasten(0.75, 0.22 + (i % 2) * 0.12, 10.4, i % 2 ? "#d9bf62" : "#a8b45a", l.x - 5 + i * 1.25, 0.02, l.z);
      else for (let i = 0; i < (art < 0.7 ? 9 : 4); i++) baum(b, l.x + r() * 9.5 - 4.75, l.z + r() * 9.5 - 4.75, r, 0);
    }
    this.gruen = b.fertig();
    this.szene.add(this.gruen);
    this.maler.shadowMap.needsUpdate = true;
  }

  private leeresGrundstueck() {
    const b = new Bau();
    b.kasten(11, 0.2, 11, "#b9ab8e")
      .kasten(0.14, 2, 0.14, "#8a7356", -1.2, 0.2, 3.4)
      .kasten(0.14, 2, 0.14, "#8a7356", 1.2, 0.2, 3.4)
      .kasten(3.2, 1.1, 0.12, "#f4efe2", 0, 1.5, 3.45)
      .kasten(2.6, 0.16, 0.14, "#b3261e", 0, 2, 3.47)
      .kasten(2, 0.12, 0.14, "#6c7472", 0, 1.72, 3.47);
    const r = wuerfel("schutt");
    for (let i = 0; i < 9; i++) b.kasten(0.5 + r(), 0.2 + r() * 0.5, 0.5 + r(), "#a49a88", r() * 7 - 3.5, 0.2, r() * 5 - 4);
    return b.fertig();
  }

  /** Insel, Straßen und Ufer. */
  private insel(radius: number, weiteste: number) {
    this.radius = radius;
    for (const o of [...this.boden.children]) {
      this.boden.remove(o);
      if (o instanceof T.Mesh) o.geometry.dispose();
    }
    const flaeche = (b: number, t: number, ecke: number, farbe: string, y: number, h: number, z = 0) => {
      const s = new T.Shape();
      const x = b / 2 - ecke;
      const yy = t / 2 - ecke;
      s.absarc(x, yy, ecke, 0, Math.PI / 2, false)
        .absarc(-x, yy, ecke, Math.PI / 2, Math.PI, false)
        .absarc(-x, -yy, ecke, Math.PI, Math.PI * 1.5, false)
        .absarc(x, -yy, ecke, Math.PI * 1.5, Math.PI * 2, false);
      const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 });
      g.rotateX(-Math.PI / 2);
      const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: farbe }));
      m.position.set(0, y - h, z);
      m.receiveShadow = true;
      this.boden.add(m);
    };
    const tiefe = 20 + Math.floor(((this.a?.leute.length ?? 1) - 1) / Math.max(1, Math.floor((radius * 2 - 6) / 9))) * 9;
    flaeche(radius * 2 + 34, radius * 2 + 34 + tiefe, 30, "#e5d6ab", -0.75, 1.6, tiefe / 2 - 2);
    flaeche(radius * 2 + 22, radius * 2 + 22 + tiefe, 24, "#b3c48f", 0, 1.4, tiefe / 2 - 2);
    const bahn = (b: number, t: number, x: number, z: number, farbe = "#8f938c", y = 0.05) => {
      const g = new T.PlaneGeometry(b, t);
      g.rotateX(-Math.PI / 2);
      const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: farbe }));
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.boden.add(m);
    };
    const l = radius * 2 - 2;
    for (let i = 0; i <= weiteste + 1; i++) {
      const p = START - RASTER / 2 + i * RASTER;
      if (p > radius) break;
      for (const v of [-1, 1]) {
        bahn(2.8, l, v * p, 0);
        bahn(l, 2.8, 0, v * p, "#8f938c", 0.06);
      }
    }
    bahn(8, l + 2, 0, 0, "#cdc8b6", 0.03);
    bahn(l + 2, 8, 0, 0, "#cdc8b6", 0.035);
    bahn(l + 8, 2.4, 0, radius + 0.9, "#d9cfb4", 0.07);
    this.wasser.material.uniforms.r!.value = radius;
    const d = radius + 26;
    const k = this.sonne.shadow.camera;
    Object.assign(k, { left: -d, right: d, top: d, bottom: -d, near: 10, far: 420 });
    k.updateProjectionMatrix();
    this.steuer.maxDistance = radius * 4.6;
  }

  /** Weg über das Straßennetz von Tür zu Tür. */
  private route(von: Lot, nach: Lot): Figur["weg"] {
    const sx = von.x + (nach.x > von.x ? RASTER / 2 : -RASTER / 2) + (Math.random() - 0.5) * 1.8;
    const sz = nach.z + RASTER / 2 - 0.4 + (Math.random() - 0.5) * 1.4;
    const p = [
      { x: von.x + (Math.random() - 0.5) * 4, z: von.z + 5 },
      { x: sx, z: von.z + 5 },
      { x: sx, z: sz },
      { x: nach.x + (Math.random() - 0.5) * 2, z: sz },
      { x: nach.x + (Math.random() - 0.5) * 2, z: nach.z + 4.2 },
    ];
    let l = 0;
    return p.map((q, i) => {
      const v = p[i - 1];
      if (v) l += Math.hypot(q.x - v.x, q.z - v.z);
      return { ...q, l };
    });
  }
  private neueFigur(f?: Figur, frisch = false): Figur {
    const s = this.zielliste.reduce((a, x) => a + x.gewicht, 0);
    let w = Math.random() * s;
    const ziel = this.zielliste.find((x) => (w -= x.gewicht) <= 0) ?? this.zielliste[0];
    const nah = [0, 1, 2].map(() => this.haeuser[Math.floor(Math.random() * this.haeuser.length)] as Lot);
    const z = ziel?.lot ?? { x: 0, z: 0 };
    const haus = nah.sort((a, b) => Math.hypot(a.x - z.x, a.z - z.z) - Math.hypot(b.x - z.x, b.z - z.z))[0] ?? { x: 0, z: 0 };
    const hin = Math.random() < 0.5;
    const weg = hin ? this.route(haus, z) : this.route(z, haus);
    const laenge = weg.at(-1)?.l ?? 1;
    const neu = f ?? ({} as Figur);
    return Object.assign(neu, { weg, laenge, s: frisch ? Math.random() * laenge : 0, tempo: 2.4 + Math.random() * 1.3 });
  }
  private menschenPlanen(eigen: Lot | undefined) {
    const a = this.a;
    if (!a) return;
    const n = this.ruhig || !this.haeuser.length ? 0 : Math.min(FIGUREN, Math.round(40 + a.land.bevoelkerung / 14));
    while (this.figuren.length < n) this.figuren.push(this.neueFigur(undefined, true));
    this.figuren.length = n;
    this.figurNetz.count = n;

    const touren = !this.ruhig && eigen ? Math.min(WAGEN, a.firma?.lieferungen.filter((l) => l.rest > 0).length ?? 0) : 0;
    while (this.wagen.length < touren && eigen) this.wagen.push(this.neueTour(eigen, true));
    this.wagen.length = touren;
    this.wagenNetz.count = touren;

    // Eine Figur vor dem Arbeitsamt steht für fünf Arbeitslose
    const k = Math.min(120, Math.round((a.land.arbeitslos * a.land.bevoelkerung) / 5));
    const m = new T.Matrix4();
    for (let i = 0; i < k; i++)
      m.makeTranslation(5 - (i % 12) * 0.82 + (Math.floor(i / 12) % 2) * 0.4, 0.36, 6.7 + Math.floor(i / 12) * 0.75 - (k > 24 ? 0.4 : 0)) &&
        this.wartende.setMatrixAt(i, m);
    this.wartende.count = k;
    this.wartende.instanceMatrix.needsUpdate = true;
  }
  private neueTour(eigen: Lot, frisch = false): Figur {
    const ziel = this.haeuser[Math.floor(Math.random() * this.haeuser.length)] ?? { x: 0, z: 0 };
    const weg = this.route(eigen, ziel);
    const laenge = weg.at(-1)?.l ?? 1;
    return { weg, laenge, s: frisch ? Math.random() * laenge : 0, tempo: 9 };
  }

  /** Licht nach der echten Uhrzeit. */
  private licht() {
    const d = new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    const hoehe = Math.sin(((h - 6) / 13.5) * Math.PI);
    const tag = h > 6 && h < 19.5 ? T.MathUtils.smoothstep(hoehe, 0, 0.45) : 0;
    const w = ((h - 6) / 13.5) * Math.PI;
    const s = this.sonne;
    if (tag > 0.05) s.position.set(Math.cos(w) * 130, 70 + hoehe * 80, 70);
    else s.position.set(-70, 130, 60);
    const abend = tag > 0 ? 1 - T.MathUtils.smoothstep(hoehe, 0.15, 0.6) : 0;
    s.color.set(tag > 0.05 ? "#fff3e0" : "#9fb8e6").lerp(new T.Color("#ffb070"), abend * 0.7);
    s.intensity = 1.25 + tag * 1.6;
    this.himmel.intensity = 1.05 + tag * 0.65;
    this.himmel.color.set("#7f9bd0").lerp(new T.Color("#e2eff0"), tag);
    fensterstoff.emissiveIntensity = (1 - tag) * 1.15;
    const dunst = new T.Color("#243b55").lerp(new T.Color("#dbe8e2"), tag);
    this.szene.background = dunst;
    const u = this.wasser.material.uniforms;
    (u.dunst!.value as T.Color).copy(dunst);
    (u.tief!.value as T.Color).set("#16324a").lerp(new T.Color("#8fc0bd"), tag);
    (u.linie!.value as T.Color).set("#2f5a74").lerp(new T.Color("#3f8a86"), tag);
    this.maler.shadowMap.needsUpdate = true;
  }

  fliegeZu(id: string, sofort = false) {
    const x = this.bauten.get(id) ?? this.bauten.get(`p${id}`);
    if (x) this.fliege(new T.Vector3(x.lot.x, 0, x.lot.z), this.masse.b < 700 ? 118 : 84, sofort);
  }
  ueberblick(sofort = false) {
    this.fliege(new T.Vector3(0, 0, 4), this.radius * (this.masse.b < 700 ? 3.6 : 2.7), sofort);
  }
  private fliege(ziel: T.Vector3, weit: number, sofort: boolean) {
    const r = new T.Vector3(0.52, 0.72, 0.92).normalize().multiplyScalar(weit);
    if (sofort || this.ruhig) {
      this.steuer.target.copy(ziel);
      this.kamera.position.copy(ziel).add(r);
      this.steuer.update();
      this.bildGebraucht = true;
      return;
    }
    this.flug = { von: this.steuer.target.clone(), nach: ziel, vonK: this.kamera.position.clone(), nachK: ziel.clone().add(r), t: 0 };
  }

  start() {
    if (this.laeuft) return;
    this.laeuft = true;
    this.letzte = performance.now();
    const bild = (t: number) => {
      if (!this.laeuft) return;
      requestAnimationFrame(bild);
      // 40 Bilder je Sekunde reichen und schonen den Akku
      if (document.hidden || t - this.letzte < 23) return;
      const dt = Math.min(0.1, (t - this.letzte) / 1000);
      this.letzte = t;
      this.schritt(dt);
    };
    requestAnimationFrame(bild);
  }
  stopp() {
    this.laeuft = false;
    this.steuer.dispose();
    this.maler.dispose();
  }

  private schritt(dt: number) {
    this.uhr += dt;
    if (this.flug) {
      const f = this.flug;
      f.t = Math.min(1, f.t + dt / 1.1);
      const e = 1 - (1 - f.t) ** 4;
      this.steuer.target.lerpVectors(f.von, f.nach, e);
      this.kamera.position.lerpVectors(f.vonK, f.nachK, e);
      if (f.t >= 1) this.flug = null;
      this.bildGebraucht = true;
    }
    this.steuer.update();
    if (this.ruhig && !this.bildGebraucht) return;
    this.bildGebraucht = false;
    this.wasser.material.uniforms.t!.value = this.uhr;

    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const p = new T.Vector3();
    const g = new T.Vector3();
    const oben = new T.Vector3(0, 1, 0);
    const bewege = (netz: T.InstancedMesh, l: Figur[], neu: (f: Figur) => void, huepfen: number) => {
      l.forEach((f, i) => {
        f.s += f.tempo * dt;
        if (f.s >= f.laenge) neu(f);
        let k = 1;
        while (k < f.weg.length - 1 && (f.weg[k]?.l ?? 0) < f.s) k++;
        const a = f.weg[k - 1];
        const b = f.weg[k];
        if (!a || !b) return;
        const u = (f.s - a.l) / Math.max(0.01, b.l - a.l);
        p.set(a.x + (b.x - a.x) * u, 0.08 + Math.abs(Math.sin(f.s * 3.2)) * huepfen, a.z + (b.z - a.z) * u);
        q.setFromAxisAngle(oben, Math.atan2(b.x - a.x, b.z - a.z));
        g.setScalar(Math.min(1, f.s / 1.2, (f.laenge - f.s) / 1.2) * 1.15);
        netz.setMatrixAt(i, m.compose(p, q, g));
      });
      netz.instanceMatrix.needsUpdate = true;
    };
    bewege(this.figurNetz, this.figuren, (f) => this.neueFigur(f), 0.12);
    const eigen = this.a?.firma ? this.bauten.get(this.a.firma.id)?.lot : undefined;
    if (eigen) bewege(this.wagenNetz, this.wagen, (f) => Object.assign(f, this.neueTour(eigen)), 0);

    const rauch = this.ruhig ? 0 : Math.min(RAUCH, this.schlote.length * 6);
    this.rauchNetz.count = rauch;
    for (let i = 0; i < rauch; i++) {
      const o = this.schlote[i % this.schlote.length] as T.Vector3;
      const u = (this.uhr * 0.16 + i * 0.618) % 1;
      p.set(o.x + u * 3.4 + Math.sin(i + this.uhr) * 0.2, o.y + u * 6, o.z - u);
      m.compose(p, q.identity(), g.setScalar(0.35 + Math.sin(u * Math.PI) * 1.05));
      this.rauchNetz.setMatrixAt(i, m);
    }
    this.rauchNetz.instanceMatrix.needsUpdate = true;
    const arm = this.baustelle?.getObjectByName("arm");
    if (arm) arm.rotation.y = Math.sin(this.uhr * 0.35) * 1.3;
    if (!this.ruhig)
      for (const f of this.fahnen) {
        const a = f.geometry.getAttribute("position") as T.BufferAttribute;
        for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(this.uhr * 4 - a.getX(i) * 2.4) * 0.16 * a.getX(i) * 0.5);
        a.needsUpdate = true;
      }
    this.maler.render(this.szene, this.kamera);
    this.beschrifte();
  }

  /** Rechnet Schilder in Bildschirmpunkte um und lässt weg, was sich überdeckt. Eigene zuerst, dann nahe. */
  private beschrifte() {
    const v = new T.Vector3();
    const { b, h } = this.masse;
    const weit = this.kamera.position.distanceTo(this.steuer.target);
    const alle = this.schilder
      .filter((s) => s.eigen || s.art === "firma" || weit < this.radius * 2.2)
      .map((s) => {
        v.copy(s.ort).project(this.kamera);
        return { s, x: ((v.x + 1) / 2) * b, y: ((1 - v.y) / 2) * h, t: v.z };
      })
      .filter((x) => x.t < 1 && x.x > this.versatzX + 20 && x.x < b - 20 && x.y > 70 && x.y < h - this.versatzY - 4)
      .sort((x, y) => Number(y.s.eigen) - Number(x.s.eigen) || x.t - y.t);
    const frei: typeof alle = [];
    for (const x of alle) {
      const breite = Math.min(180, 26 + x.s.text.length * 7);
      if (
        frei.length < 16 &&
        !frei.some(
          (y) =>
            Math.abs(y.x - x.x) < (breite + Math.min(180, 26 + y.s.text.length * 7)) / 2 &&
            Math.abs(y.y - x.y) < (x.s.zusatz || y.s.zusatz ? 42 : 30),
        )
      )
        frei.push(x);
    }
    this.malSchilder(frei);
  }
}

/** Markierung um das eigene Grundstück */
function ring() {
  const g = new T.RingGeometry(7.6, 8.2, 4, 1, Math.PI / 4);
  g.rotateX(-Math.PI / 2);
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: "#b3261e" }));
  m.position.y = 0.3;
  return m;
}
