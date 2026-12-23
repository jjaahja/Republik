/** Shader des Globus. Alles liegt auf der Einheitskugel, deshalb genügt statt eines Tiefenpuffers die Prüfung auf den Horizont. */

const GEMEINSAM = /* glsl */ `
precision highp float;
precision highp sampler2D;
const float PI = 3.14159265359;
uniform vec3 kamera, sonne;
uniform sampler2D land, relief;
/** 0: heller Tag, 1: Nachtansicht mit leuchtenden Daten */
uniform float nacht;
vec2 uvVon(vec3 p) { return vec2(atan(p.x, p.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(p.y, -1.0, 1.0)) / PI); }
/** Am Datumswechsel springt u von 1 auf 0. Ohne Korrektur entstünde dort eine Naht. */
vec2 glatt(vec2 d) { return vec2(d.x - floor(d.x + 0.5), d.y); }
vec4 probe(sampler2D t, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(t, uv, dx, dy); }
float rand(vec3 p, vec3 blick) { return 1.0 - clamp(dot(p, -blick), 0.0, 1.0); }
/** Berge: Hänge im Schatten werden dunkler, Hänge im Licht laufen ins Helle */
vec3 schattiere(vec3 c, float v) {
  float s = (v - 0.66) * mix(2.1, 1.5, nacht);
  return s < 0.0 ? c * (1.0 + s * vec3(1.05, 0.98, 0.9)) : mix(c, vec3(1.0, 0.995, 0.97), min(s * mix(0.62, 0.16, nacht), 0.8));
}
/** Sonne von links oben, dazu Luft, die zum Rand der Kugel dichter wird */
vec3 beleuchte(vec3 c, vec3 n, vec3 blick) {
  c *= mix(0.56, 1.05, smoothstep(-0.15, 0.95, dot(n, sonne)));
  float r = rand(n, blick);
  return mix(c, mix(vec3(0.42, 0.70, 0.80), vec3(0.16, 0.36, 0.45), nacht), pow(r, 3.2) * 0.62);
}
float korn(vec2 p) { return (fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }
`;

/** Kugel mit Relief: ein Strahl je Bildpunkt, dadurch auch ganz nah vollkommen rund. */
export const KUGEL = {
  vertexShader: /* glsl */ `
in vec3 position;
out vec2 p;
void main() { p = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `${GEMEINSAM}
uniform vec3 rechts, oben, vorn;
uniform vec2 oeffnung, schub;
uniform float abstandQ;
/** Nummer der Seezone je Bildpunkt, dazu Farbe und Stärke je Zone. see: 1, solange die Ebene „See“ offen ist */
uniform sampler2D seezonen, seefarben;
uniform float see;
in vec2 p;
out vec4 farbe;
int zoneAn(ivec2 i, ivec2 g) { return int(texelFetch(seezonen, ivec2((i.x + g.x) % g.x, clamp(i.y, 0, g.y - 1)), 0).r * 255.0 + 0.5); }
/** Färbt das Meer nach Seezonen. Zwischen vier Bildpunkten wird gemischt, sonst wären die Grenzen Treppen. */
vec3 faerbeSee(vec3 c, vec2 uv, vec2 dx, vec2 dy) {
  ivec2 g = textureSize(seezonen, 0);
  vec2 o = uv * vec2(g) - 0.5;
  ivec2 i = ivec2(floor(o));
  vec2 f = fract(o);
  int z[4] = int[4](zoneAn(i, g), zoneAn(i + ivec2(1, 0), g), zoneAn(i + ivec2(0, 1), g), zoneAn(i + ivec2(1, 1), g));
  float w[4] = float[4]((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  float haupt = 0.0;
  int welche = 0;
  for (int a = 0; a < 4; a++) {
    float n = 0.0;
    for (int b = 0; b < 4; b++) if (z[b] == z[a]) n += w[b];
    if (n > haupt) { haupt = n; welche = z[a]; }
  }
  vec4 ton = texelFetch(seefarben, ivec2(welche, 0), 0);
  c = mix(c, ton.rgb, ton.a);
  // Grenze: so viele Bildschirmpunkte bis zum Wechsel der Zone
  float rand = (haupt - 0.5) / max(max(length(dx * vec2(g)), length(dy * vec2(g))), 1e-5);
  return mix(c, vec3(0.72, 0.88, 0.92), 0.42 * (1.0 - smoothstep(0.3, 1.3, rand)));
}
vec3 wasser(float v) {
  vec3 c = mix(vec3(0.030, 0.125, 0.185), vec3(0.055, 0.225, 0.300), smoothstep(0.12, 0.36, v));
  c = mix(c, vec3(0.130, 0.405, 0.475), smoothstep(0.34, 0.60, v));
  return mix(c, vec3(0.330, 0.640, 0.670), smoothstep(0.60, 0.95, v));
}
void main() {
  vec2 q = (p - schub) * oeffnung;
  vec3 blick = normalize(vorn + rechts * q.x + oben * q.y);
  float b = dot(kamera, blick);
  float d = b < 0.0 ? b * b - abstandQ : -1.0;
  vec3 ort = normalize(kamera + blick * (-b - sqrt(max(d, 0.0))));
  vec2 uv = uvVon(ort);
  vec2 dx = glatt(dFdx(uv)), dy = glatt(dFdy(uv));
  float kante = clamp(d / max(fwidth(d), 1e-7) + 0.5, 0.0, 1.0);
  // Himmel: tiefes Petrol, um die Kugel ein Schein, zur Sonne hin stärker
  vec3 nah = kamera - blick * b;
  float hoch = b < 0.0 ? max(length(nah) - 1.0, 0.0) : 9.0;
  float seite = 0.35 + 0.65 * smoothstep(-0.7, 0.9, dot(normalize(nah), sonne));
  vec3 himmel = mix(vec3(0.018, 0.070, 0.105), vec3(0.030, 0.115, 0.160), p.y * 0.5 + 0.5);
  himmel += (vec3(0.30, 0.62, 0.72) * exp(-hoch * 34.0) * 0.75 + vec3(0.10, 0.30, 0.38) * exp(-hoch * 7.0) * 0.55) * seite * mix(1.0, 0.7, nacht);
  if (kante <= 0.0) { farbe = vec4(himmel + korn(gl_FragCoord.xy), 1.0); return; }
  float v = probe(relief, uv, dx, dy).r;
  float l = probe(land, uv, dx, dy).r;
  vec3 meer = wasser(v) * mix(1.0, 0.58, nacht);
  if (see > 0.5 && l < 0.65) meer = faerbeSee(meer, uv, dx, dy);
  // Weicher Glanz der Sonne auf dem Wasser
  meer += vec3(0.16, 0.24, 0.26) * pow(max(dot(reflect(blick, ort), sonne), 0.0), 9.0) * mix(0.5, 0.15, nacht);
  vec3 grund = schattiere(mix(vec3(0.86, 0.90, 0.90), vec3(0.13, 0.24, 0.29), nacht), v);
  vec3 f = beleuchte(mix(meer, grund, smoothstep(0.35, 0.65, l)), ort, blick);
  farbe = vec4(mix(himmel, f, kante) + korn(gl_FragCoord.xy), 1.0);
}`,
};

/** Färbt die Zellen und schattiert sie mit demselben Relief wie den Untergrund. */
export const ZELLEN = {
  vertexShader: /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform mat4 bild;
uniform sampler2D farben, streifen;
in vec3 position;
in float staerke;
out vec3 ort;
out float kraft;
flat out vec4 ton, zweiter;
void main() {
  int z = gl_VertexID / 6;
  ivec2 t = ivec2(z & 511, z >> 9);
  ton = texelFetch(farben, t, 0);
  zweiter = texelFetch(streifen, t, 0);
  ort = position;
  kraft = staerke;
  gl_Position = bild * vec4(position, 1.0);
  gl_Position.z = 0.0;
}`,
  fragmentShader: /* glsl */ `${GEMEINSAM}
uniform float punkt;
in vec3 ort;
in float kraft;
flat in vec4 ton, zweiter;
out vec4 farbe;
void main() {
  vec3 n = normalize(ort);
  if (dot(n, kamera) < 1.0) discard;
  vec2 uv = uvVon(n);
  vec2 dx = glatt(dFdx(uv)), dy = glatt(dFdy(uv));
  float l = smoothstep(0.35, 0.65, probe(land, uv, dx, dy).r);
  vec3 c = ton.rgb;
  if (zweiter.a > 0.5) {
    float s = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / (8.0 * punkt)) - 0.5) * 8.0 * punkt;
    c = mix(zweiter.rgb, c, smoothstep(1.3 * punkt, 2.1 * punkt, s));
  }
  c = mix(vec3(0.95, 0.955, 0.93), c, kraft);
  c = schattiere(c, probe(relief, uv, dx, dy).r);
  farbe = vec4(beleuchte(c, n, normalize(ort - kamera)), l);
}`,
};

/** Linien mit fester Breite in Bildpunkten: Grenzen, Verkehrswege, Auswahl. */
export const LINIEN = {
  vertexShader: /* glsl */ `
precision highp float;
uniform mat4 bild;
uniform vec3 kamera;
uniform vec2 groesse;
uniform float breite[4];
uniform vec4 stifte[4];
/** Ab 0.5: weicher Schein statt fester Linie */
uniform float schein[4];
in vec3 position;
in vec3 von, nach;
in float art;
out vec3 ort;
flat out vec4 stift;
flat out float weich;
out float quer;
flat out float halb;
void main() {
  int k = int(art + 0.5);
  vec4 a = bild * vec4(von, 1.0), b = bild * vec4(nach, 1.0);
  float w = breite[k];
  if ((dot(von, kamera) < 1.0 && dot(nach, kamera) < 1.0) || a.w <= 0.0 || b.w <= 0.0 || w <= 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  vec2 p = a.xy / a.w * groesse * 0.5, q = b.xy / b.w * groesse * 0.5;
  vec2 d = normalize(q - p + vec2(1e-6, 0.0));
  halb = w * 0.5 + 0.7;
  quer = position.y * halb;
  vec2 x = mix(p, q, position.x) + vec2(-d.y, d.x) * quer + d * w * (stifte[k].a > 0.8 && schein[k] < 0.5 ? 0.35 : 0.0) * (position.x * 2.0 - 1.0);
  ort = mix(von, nach, position.x);
  stift = stifte[k];
  weich = schein[k];
  gl_Position = vec4(x / (groesse * 0.5), 0.0, 1.0);
}`,
  fragmentShader: /* glsl */ `${GEMEINSAM}
uniform float nurLand;
in vec3 ort;
flat in vec4 stift;
flat in float weich;
in float quer;
flat in float halb;
out vec4 farbe;
void main() {
  vec3 n = normalize(ort);
  if (dot(n, kamera) < 1.0) discard;
  vec2 uv = uvVon(n);
  float l = mix(1.0, smoothstep(0.3, 0.6, probe(land, uv, glatt(dFdx(uv)), glatt(dFdy(uv))).r), nurLand);
  float a = weich > 0.5 ? pow(1.0 - min(abs(quer) / halb, 1.0), 2.0) : clamp(halb - abs(quer), 0.0, 1.0);
  farbe = vec4(stift.rgb, stift.a * a * l * (1.0 - pow(rand(n, normalize(ort - kamera)), 3.0)));
}`,
};
