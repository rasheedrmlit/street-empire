// Cars: smooth lofted bodies. Panel gaps, lamps, grilles, wheel arches and cabins are drawn per pixel,
// so they stay sharp up close and cost nothing far away. Cars point towards -z; s below is metres forward.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weave } from './materials.js';

const lerp = (a, b, t) => a + (b - a) * t, sat = (x) => Math.max(0, Math.min(1, x)), sm = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const keyed = (k) => (x) => { if (x <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (x <= k[i][0]) return lerp(k[i - 1][1], k[i][1], sm(k[i - 1][0], k[i][0], x) * 0.5 + 0.5 * (x - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k[k.length - 1][1]; };

// deck: height of the bonnet, belt and boot. cab: [cowl, rear base, roof front, roof rear, base width, roof width, roof height].
const SPECS = {
  sedan: { f: 2.44, r: -2.42, w: 0.93, bot: 0.25, R: 0.345, ax: [1.5, -1.38], deck: [[-2.42, 0.94], [-1.8, 1.02], [-0.8, 0.98], [0.95, 0.95], [1.7, 0.87], [2.2, 0.76], [2.44, 0.68]], cab: [1.28, -1.86, 0.22, -0.92, 0.82, 0.58, 1.44],
    lamp: [0.68, 0.055, 0.5], tail: [0.82, 0.06, 0.4, 1], doors: [0.98, -0.1, -1.12], glass: [-0.13, 1.86], cut: [2.0, -1.7], style: 0 },
  coupe: { f: 2.36, r: -2.24, w: 0.97, bot: 0.2, R: 0.36, ax: [1.42, -1.28], deck: [[-2.24, 0.93], [-1.7, 0.97], [-0.9, 0.93], [0.7, 0.87], [1.5, 0.8], [2.1, 0.67], [2.36, 0.57]], cab: [0.92, -1.86, -0.12, -0.72, 0.82, 0.54, 1.27],
    lamp: [0.6, 0.04, 0.52], tail: [0.8, 0.045, 0.3, 1], doors: [0.72, -0.62, -9], glass: [-9, 1.8], cut: [1.72, -1.6], style: 1 },
  hatch: { f: 2.0, r: -1.98, w: 0.89, bot: 0.25, R: 0.32, ax: [1.3, -1.25], deck: [[-1.98, 0.92], [-1.5, 0.98], [0.9, 0.96], [1.5, 0.89], [1.85, 0.78], [2.0, 0.7]], cab: [1.2, -1.93, 0.32, -1.46, 0.79, 0.6, 1.5],
    lamp: [0.74, 0.07, 0.5], tail: [0.93, 0.1, 0.56, 0], doors: [0.88, -0.12, -1.0], glass: [-0.14, 1.84], cut: [1.6, -9], style: 0 },
  suv: { f: 2.42, r: -2.4, w: 0.99, bot: 0.34, R: 0.395, ax: [1.5, -1.44], deck: [[-2.4, 1.06], [-1.8, 1.12], [1.0, 1.1], [1.7, 1.06], [2.2, 0.98], [2.42, 0.88]], cab: [1.24, -2.32, 0.5, -1.98, 0.88, 0.7, 1.76],
    lamp: [0.86, 0.055, 0.5], tail: [1.0, 0.11, 0.6, 0], doors: [1.0, -0.08, -1.12], glass: [-0.1, 1.95], cut: [1.95, -9], style: 2, rails: 1 },
  pickup: { f: 2.78, r: -2.8, w: 1.0, bot: 0.42, R: 0.42, ax: [1.78, -1.72], deck: [[-2.8, 1.12], [-0.9, 1.14], [1.3, 1.14], [2.2, 1.1], [2.6, 1.05], [2.78, 0.95]], cab: [1.5, -0.86, 0.74, -0.66, 0.88, 0.68, 1.84],
    lamp: [0.94, 0.075, 0.55], tail: [0.96, 0.15, 0.78, 0], doors: [1.22, 0.2, -0.74], glass: [0.18, 1.94], cut: [2.4, -9], style: 2, bed: -0.96 },
  van: { f: 2.8, r: -2.76, w: 1.02, bot: 0.34, R: 0.37, ax: [1.86, -1.66], deck: [[-2.76, 1.18], [1.5, 1.18], [2.1, 1.1], [2.55, 0.98], [2.8, 0.84]], cab: [2.12, -2.72, 1.22, -2.66, 0.97, 0.84, 2.26],
    lamp: [0.88, 0.085, 0.56], tail: [1.12, 0.22, 0.84, 0], doors: [1.42, 0.42, -0.8], glass: [0.34, 1.95], cut: [2.4, -9], style: 3 }
};
SPECS.taxi = { ...SPECS.sedan, style: 4, sign: 1 };
SPECS.police = { ...SPECS.sedan, style: 5, bar: 1 };
export const CAR_KINDS = Object.keys(SPECS);

/** Half outline seen from above, front centre to rear centre: [x, s, normal x, normal s, edge]. */
function outline(w, f, r, rc, bow, taper, n) {
  const p = [], face = Math.max(2, Math.round(n * 0.12)), arc = Math.max(2, Math.round(n * 0.14)), side = n - 2 * (face + arc), mid = (f + r) / 2, half = (f - r) / 2;
  const at = (x, s, e) => { const u = (s - mid) / half, k = 1 - taper * u ** 4 - (u < 0 ? taper * 0.4 * u * u : 0); return [x * k, s - bow * Math.sign(u) * (x / w) ** 2 * Math.abs(u) ** 6, 0, 0, e]; };
  for (let i = 0; i < face; i++) p.push(at((w - rc) * i / face, f, 0.94 * i / face));
  for (let i = 0; i < arc; i++) { const a = i / arc * Math.PI / 2; p.push(at(w - rc + rc * Math.sin(a), f - rc + rc * Math.cos(a), 0.94 + 0.12 * i / arc)); }
  for (let i = 0; i <= side; i++) p.push(at(w, lerp(f - rc, r + rc, i / side), 1.06 + 0.88 * i / side));
  for (let i = 1; i <= arc; i++) { const a = i / arc * Math.PI / 2; p.push(at(w - rc + rc * Math.cos(a), r + rc - rc * Math.sin(a), 1.94 + 0.12 * i / arc)); }
  for (let i = 1; i <= face; i++) p.push(at((w - rc) * (1 - i / face), r, 2.06 + 0.94 * i / face));
  p.forEach((q, i) => { const a = p[i - 1] || [-p[1][0], p[1][1]], b = p[i + 1] || [-p[i - 1][0], p[i - 1][1]], dx = b[0] - a[0], ds = b[1] - a[1], l = Math.hypot(dx, ds) || 1; q[2] = -ds / l; q[3] = dx / l; });
  return p;
}
class Shell {
  constructor(part) { this.p = []; this.q = []; this.i = []; this.part = part; }
  v(x, y, s, a = 0, b = 0) { this.p.push(x, y, -s); this.q.push(a, b, 0, 0); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  done() { const g = new THREE.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.q, 4)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(this.part), 1)); g.setIndex(this.i); g.computeVertexNormals(); return g.toNonIndexed(); }
}
/** Stack rings of a mirrored outline, then close the top with a cambered lid. */
function loft(part, rings, lid) {
  const S = new Shell(part), n = rings[0].length, L = rings.map((R) => R.map((p) => S.v(...p))), M = rings.map((R, k) => R.map((p, i) => (i === 0 || i === n - 1 ? L[k][i] : S.v(-p[0], p[1], p[2], p[3], p[4]))));
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i + 1 < n; i++) { S.quad(L[k][i], L[k][i + 1], L[k + 1][i + 1], L[k + 1][i]); S.quad(M[k][i + 1], M[k][i], M[k + 1][i], M[k + 1][i + 1]); }
  const T = rings[rings.length - 1], t = L.length - 1, rows = T.map((p, i) => (i === 0 || i === n - 1 ? null : lid.map(([u, c]) => (u === 1 ? L[t][i] : u === -1 ? M[t][i] : S.v(p[0] * u, p[1] + c(p[2]), p[2], p[3], 2)))));
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < lid.length; j++) { const a = rows[i], b = rows[i + 1]; if (a && b) S.quad(a[j], b[j], b[j + 1], a[j + 1]); else if (b) S.i.push(L[t][i], b[j], b[j + 1]); else if (a) S.i.push(a[j], L[t][i + 1], a[j + 1]); }
  for (let i = 0; i < S.i.length; i += 3) { const a = S.i[i]; S.i[i] = S.i[i + 1]; S.i[i + 1] = a; }
  return S.done();
}
const tag = (g, part) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count; g.setAttribute('aQ', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1)); return g; };
const box = (w, h, d, x, y, s, part) => tag(new THREE.BoxGeometry(w, h, d).translate(x, y, -s), part);
function pod(w, h, d, x, y, s, part, seg) { return tag(new THREE.SphereGeometry(1, seg, Math.max(5, seg - 3)).scale(w, h, d).translate(x, y, -s), part); }

function wheel(R, x, s, seg) {
  const k = Math.sign(x), prof = [[0.6, -0.11], [0.94, -0.118], [1, -0.085], [1, 0.085], [0.94, 0.118], [0.735, 0.108], [0.71, 0.1], [0.68, 0.06], [0.3, 0.035], [0.16, 0.05], [0, 0.055]], S = new Shell(3), rows = prof.map(([r, o]) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2, y = Math.cos(a) * r * R, z = Math.sin(a) * r * R, v = S.v(x + o * k, R + y, s - z); S.q[v * 4] = y; S.q[v * 4 + 1] = z; S.q[v * 4 + 2] = r; S.q[v * 4 + 3] = k; return v; }));
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < seg; i++) (k > 0 ? S.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]) : S.quad(rows[j][i + 1], rows[j][i], rows[j + 1][i], rows[j + 1][i + 1]));
  return S.done();
}

function build(c, near) {
  const n = near ? 54 : 24, deck = keyed(c.deck), g = [];
  const side = near ? [[0, 0.075], [0.05, 0.04], [0.16, 0.018], [0.36, 0], [0.58, 0], [0.68, 0.012], [0.8, 0.02], [0.9, 0.042], [0.965, 0.08], [1, 0.135]] : [[0, 0.07], [0.2, 0.01], [0.62, 0], [0.9, 0.04], [1, 0.12]];
  const nose = keyed([[0, 0.17], [0.12, 0.05], [0.3, 0], [0.55, 0.005], [0.8, 0.055], [0.93, 0.12], [1, 0.2]]), O = outline(c.w, c.f, c.r, c.style === 3 ? 0.26 : 0.4, c.style === 3 ? 0.1 : 0.17, 0.055, n);
  const body = side.map(([f, inset]) => O.map(([x, s, nx, ns, e]) => {
    const end = Math.abs(ns), flare = c.ax.reduce((a, z) => a + Math.exp(-(((s - z) / (c.R + 0.1)) ** 2)), 0) * 0.026 * sm(0.05, 0.35, f) * sm(1, 0.6, f) * (1 - end), d = lerp(inset, nose(f), end * end) - flare;
    const s1 = s - ns * d; return [Math.max(0, x - nx * d), lerp(c.bot + 0.04 * end, deck(s), f), s1, e, f];
  }));
  const camber = (h) => () => h, bed = (y) => (s) => (c.bed && s < c.bed && s > c.r + 0.2 ? y : 0);
  g.push(loft(0, body, c.bed ? [[1, camber(0)], [0.9, camber(0.004)], [0.87, bed(-0.5)], [0, bed(-0.5)], [-0.87, bed(-0.5)], [-0.9, camber(0.004)], [-1, camber(0)]] : [[1, camber(0)], [0.86, camber(0.014)], [0.72, camber(0.012)], [0.36, camber(0.034)], [0, camber(0.04)], [-0.36, camber(0.034)], [-0.72, camber(0.012)], [-0.86, camber(0.014)], [-1, camber(0)]]));
  const [cf, cr, rf, rr, bw, rw, top] = c.cab, A = outline(bw, cf, cr, 0.13, 0.16, 0.05, n), B = outline(rw, rf, rr, 0.13, 0.07, 0.04, n), hs = near ? [0, 0.16, 0.34, 0.52, 0.7, 0.85, 0.94, 1, 1.05, 1.08] : [0, 0.4, 0.8, 1, 1.08];
  g.push(loft(1, hs.map((h) => A.map((a, i) => { const b = B[i], t = Math.min(1, h), o = 0.04 * Math.sin(Math.PI * t) - Math.max(0, h - 1) * 0.9; return [Math.max(0, lerp(a[0], b[0], t) + a[2] * o), lerp(deck(a[1]) - 0.05, top - 0.045, t) + Math.max(0, h - 1) * 0.4, lerp(a[1], b[1], t) + a[3] * o, a[4], h]; })), [[1, camber(0)], [0.6, camber(0.018)], [0, camber(0.028)], [-0.6, camber(0.018)], [-1, camber(0)]]));
  // Wheel wells and floor, so nothing shows daylight through the arches
  g.push(box((c.w - 0.27) * 2, 0.5, c.f - c.r - 0.5, 0, c.bot + 0.22, (c.f + c.r) / 2, 2));
  c.ax.forEach((s) => [-1, 1].forEach((k) => g.push(wheel(c.R, k * (c.w - 0.13), s, near ? 26 : 12))));
  const my = deck(cf) + 0.09, ms = cf - 0.42; [-1, 1].forEach((k) => g.push(pod(0.1, 0.066, 0.055, k * (c.w + 0.06), my, ms, 4, near ? 12 : 6), box(0.16, 0.025, 0.05, k * (c.w - 0.06), my - 0.055, ms, 2)));
  if (c.rails) [-1, 1].forEach((k) => g.push(box(0.035, 0.035, 2.1, k * 0.61, top + 0.02, -0.75, 8)));
  if (c.sign) g.push(box(0.62, 0.15, 0.2, 0, top + 0.07, -0.3, 5));
  if (c.bar) g.push(box(1.1, 0.04, 0.26, 0, top + 0.02, -0.3, 2), box(0.5, 0.085, 0.24, -0.29, top + 0.075, -0.3, 6), box(0.5, 0.085, 0.24, 0.29, top + 0.075, -0.3, 7), box(0.06, 0.4, 0.07, -0.3, 0.46, c.f + 0.0, 2), box(0.06, 0.4, 0.07, 0.3, 0.46, c.f + 0.0, 2), box(0.84, 0.05, 0.06, 0, 0.63, c.f - 0.0, 2), box(0.84, 0.05, 0.06, 0, 0.43, c.f + 0.01, 2));
  return mergeGeometries(g);
}

function decals() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 118px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('POLICE', 256, 66, 480); g.fillText('TAXI', 256, 196, 300);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

const COLOR = /* glsl */`
  { vec3 p = vR, n = normalize(vNl); float s = -p.z, y = p.y, ax = abs(p.x), px = max(fwidth(s) + fwidth(y), .0004), pf = max(fwidth(p.x) + fwidth(y), .0004); int k = int(vPart + .5), st = int(uStyle + .5);
    vec3 paint = vColor; gR = .34; gM = .0; gCoat = 0.; gBump = vec3(0.);
    float lum = dot(paint, vec3(.33)); bool dark = false;
    if (k == 0 || k == 4) { gM = .3; gCoat = .7; float fl = h21(floor(p.xz * 900.) + floor(p.y * 900.)); paint *= .94 + .12 * fl; }
    if (k == 0) {
      float W = uDim.z, F = uDim.x, Rr = uDim.y, nose = smoothstep(.45, .75, -n.z) , tailF = smoothstep(.45, .75, n.z), sd = smoothstep(.55, .8, abs(n.x)), up = smoothstep(.55, .8, n.y);
      float dA = min(length(vec2(s - uAx.x, y - uAx.z)), length(vec2(s - uAx.y, y - uAx.z))), arch = uAx.z + .062;
      if (ax > W - .42 && dA < arch) discard;
      if (st == 4) { float ch = step(.5, fract(floor(s * 9.) * .5 + floor((y - .66) * 9.) * .5)) * step(.66, y) * step(y, .885) * sd * step(abs(s + .08), 1.12); paint = mix(paint, vec3(.01), ch * .0); }
      if (st == 5) { float door = step(s, uDoor.x) * step(uDoor.z, s) * step(ax, 9.); paint = mix(vec3(.006), vec3(.72), door * max(sd, step(.72, ax)) * step(n.y, .82)); }
      if (st >= 4) { float u = (s + .07) * (p.x > 0. ? 1. : -1.) / (st == 5 ? 1.5 : 1.0) + .5, v = (y - (st == 5 ? .62 : .64)) / .36 + .5; if (u > 0. && u < 1. && v > 0. && v < 1. && ax > W - .16) paint = mix(paint, st == 5 ? vec3(.01, .02, .06) : vec3(.012), texture2D(tDecal, vec2(u, v * .5 + (st == 5 ? .5 : .0))).r); }
      // Panel gaps
      float gap = 1e3, belt = uDoor.w; if (sd > .3) { float inD = step(uAx.w + .12, y);
        for (int i = 0; i < 3; i++) { float d = i == 0 ? uDoor.x : i == 1 ? uDoor.y : uDoor.z; d += (i == 2 ? .22 : .04) * smoothstep(.45, .95, y) * (i == 2 ? -1. : 1.); gap = min(gap, inD > .5 ? abs(s - d) : 1e3); }
        if (s < uDoor.x && s > max(uDoor.z, -1.4) ) gap = min(gap, abs(y - uAx.w - .12)); if (st == 3) gap = min(gap, s < .4 ? abs(y - 1.0) : 1e3); }
      if (n.y > .8) { gap = min(gap, s > uCut.x - 9. && s > .8 ? min(abs(ax - (W - .17)), abs(s - uCut.x - .12 + ax * ax * .22)) : 1e3); if (uCut.y > -5. && s < uCut.y + .02) gap = min(gap, min(abs(s - uCut.y), abs(ax - (W - .2)))); }
      if (tailF > .3 && uTail.w < .5) gap = min(gap, min(abs(ax - (W - .2)), abs(y - .5)));
      float ln = 1. - smoothstep(.0032, .0032 + px * 1.3, gap); ln *= clamp(.012 / px, .35, 1.); 
      // Handles
      if (sd > .5) for (int i = 0; i < 2; i++) { float h = (i == 0 ? uDoor.y : uDoor.z) + .17; if (h < -5.) continue; vec2 q = abs(vec2(s - h, y - (uTail.x > 1.05 ? 1.0 : belt - .13))) - vec2(.085, .009); float dd = length(max(q, 0.)) - .012; gBump.y += (1. - smoothstep(.0, .012, abs(dd))) * .5; paint *= mix(1., .45, 1. - smoothstep(.0, .02, abs(dd + .0))); }
      paint *= 1. - ln * .93; if (ln > .5) gCoat = .2;
      // Black trim: sills, arch lips, lower bumpers
      float sill = uAx.w + (st == 2 ? .15 : .055), trim = 1. - smoothstep(sill, sill + pf, y); if (st == 2 || st == 3) trim = max(trim, (1. - smoothstep(arch + .055, arch + .055 + px, dA)) * step(W - .3, ax)); else trim = max(trim, 1. - smoothstep(arch + .008, arch + .008 + px, dA));
      if (nose > .2 && s > F - .5) { // face of the car
        float gy = uBeam.x - (st == 1 ? .17 : .1), gh = st == 2 ? .15 : st == 1 ? .045 : st == 3 ? .1 : .085, gw = uBeam.z * (st == 1 ? 1.1 : .82) + (y - gy) * .5; vec2 q = abs(vec2(p.x, y - gy)) - vec2(gw - .04, gh - .03); float gr = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .03;
        float in1 = 1. - smoothstep(0., pf, gr), rim = 1. - smoothstep(.006, .006 + pf, abs(gr - .006)); float bars = st == 2 ? smoothstep(.25, .4, abs(fract((y - gy) * 17.) - .5)) : smoothstep(.2, .35, abs(fract((y - gy) * 34.) - .5)); bars = mix(bars, .6, smoothstep(.01, .03, pf));
        paint = mix(paint, vec3(.03 + .05 * bars), in1); gM = mix(gM, .3, in1); if (rim > .5) { paint = st == 1 ? vec3(.02) : vec3(.55); gM = .9; gR = .18; } if (in1 > .5 && rim < .5) dark = true;
        vec2 lq = abs(vec2(p.x, y - uAx.w - .105)) - vec2(W * .72 - (y - uAx.w) * .4, .032); float lo = length(max(lq, 0.)) - .02; trim = max(trim, 1. - smoothstep(0., pf, lo));
        vec2 pq = abs(vec2(p.x, y - uAx.w - .19)) - vec2(.17, .05); if (max(pq.x, pq.y) < 0. && st != 5) { paint = vec3(.62) - .5 * step(.5, h21(floor(vec2(p.x * 46., 1.)))) * step(abs(y - uAx.w - .19), .026) * step(.18, fract(p.x * 46.)); gM = 0.; gR = .5; }
        float em = length(vec2(p.x, y - gy - (st == 2 ? 0. : gh + .035))); if (em < .035) { paint = vec3(.7); gM = 1.; gR = .15; dark = false; trim = 0.; } }
      // Head lamps, swept back round the corner
      { float back = F - s, t = clamp((ax - uBeam.z) / (W - uBeam.z), 0., 1.2), cy = uBeam.x + t * .055 + back * .1, hh = uBeam.y * (st == 1 ? 1.1 - .3 * t : .72 + .5 * t); float d = max(abs(y - cy) - hh, max(uBeam.z - ax - (y - cy) * .5, back - (st == 3 ? .5 : .46))); float in0 = 1. - smoothstep(0., pf, d);
        if (in0 > 0. && nose + sd > .1 && s > 0.) { float e = smoothstep(.0, .02, -d); vec2 c = vec2(fract(t * 2.6 + .15) - .5, (y - cy) / hh); float len = length(c * vec2(1.25, .62)); float proj = 1. - smoothstep(.2, .3, len), ring = smoothstep(.3, .36, len) * (1. - smoothstep(.36, .44, len)); float drl = 1. - smoothstep(.006, .012, abs(-d - .012));
          paint = mix(paint, vec3(.05) + vec3(.35) * ring + vec3(.5) * proj, in0); gM = mix(gM, .3, in0); gR = mix(gR, .08, in0); gCoat = 1.; trim *= 1. - in0; dark = false; vec3 warm = vec3(1., .95, .86); gE += in0 * vLit.y * warm * (proj * mix(.7, 5.5, uNight) + drl * mix(1.6, 3.5, uNight)); gE += in0 * e * vLit.y * vec3(1.) * .12; } }
      // Tail lamps
      if (s < 0.) { float back = s - Rr, d = max(abs(y - uTail.x - back * .05) - uTail.y * (uTail.w > .5 ? mix(.55, 1., smoothstep(.2, .7, ax)) : 1.), max((uTail.w > .5 && st != 5 && st != 4 ? -1. : uTail.z - ax), back - .34)); float in0 = 1. - smoothstep(0., pf, d); if (in0 > 0. && tailF + sd > .1) {
          float seg = .55 + .45 * smoothstep(.2, .32, abs(fract(ax * 21.) - .5)), edge = 1. - smoothstep(.008, .016, abs(-d - .014)); bool rev = abs(ax - uTail.z - .1) < .05 && abs(y - uTail.x) < uTail.y * .5 && uTail.w < .5; paint = mix(paint, rev ? vec3(.6) : vec3(.23, .006, .008) * (.6 + seg), in0); gR = mix(gR, .1, in0); gM *= 1. - in0; gCoat = 1.; trim *= 1. - in0;
          gE += in0 * vec3(1., .03, .02) * (rev ? 0. : (edge * 1.4 + seg * .35) * vLit.y * mix(.35, 1.9, uNight) + vLit.x * seg * 3.2); } }
      if (tailF > .3) { float dy = uTail.w > .5 ? uTail.x - .2 : uTail.x - (uTail.x > .98 ? .02 : .17); vec2 q = abs(vec2(p.x, y - dy)) - vec2(.17, .055); if (max(q.x, q.y) < .02) { paint *= .3; if (max(q.x, q.y) < 0.) { paint = vec3(.6) - .5 * step(.5, h21(floor(vec2(p.x * 46., 3.)))) * step(abs(y - dy), .028) * step(.18, fract(p.x * 46.)); gM = 0.; gR = .5; gCoat = 0.; gE += vec3(.5, .48, .42) * .25 * uNight * vLit.y; } }
        trim = max(trim, 1. - smoothstep(uAx.w + .17, uAx.w + .17 + pf, y)); vec2 ex = vec2(ax - W * .66, (y - uAx.w - .07) * 1.6); float ed = length(ex); if (st < 2 && ed < .062) { trim = 0.; paint = ed > .046 ? vec3(.6) : vec3(.004); gM = ed > .046 ? 1. : 0.; gCoat = 0.; } }
      if (uBed < 0. && s < uBed + .2 && s > Rr + .1 && ax < W * .835 && y > .55) { trim = 1.; }
      if (trim > .5) dark = true; paint = mix(paint, vec3(.016), trim); if (dark) { gCoat = 0.; gR = .62; gM = 0.; }
    } else if (k == 1) { // cabin: roof, pillars, glass
      float e = vQ.x, h = vQ.y, pe = max(fwidth(h), .002), ph = 0.; gM = .3; gCoat = .7; float low = .1, hi = .9, g = 0., frame = 0.;
      float eb = max(fwidth(e), .002);
      if (e < 1.) { g = 1. - smoothstep(.9, .9 + eb, e); hi = .95; low = .03; }
      else if (e < 2.) { float back = uGlass.y; g = smoothstep(1.075, 1.075 + eb, e) * (1. - smoothstep(back - .06 + (1. - h) * .05, back - .06 + (1. - h) * .05 + eb, e)); if (int(uStyle + .5) == 3 && s < uGlass.x + .02) g = 0.; }
      else { g = smoothstep(2.09, 2.09 + eb, e); hi = .9; low = .08; if (int(uStyle + .5) == 3) low = .3; }
      float band = smoothstep(low, low + pe, h) * (1. - smoothstep(hi, hi + pe, h)); float B = e > 1. && e < 2. ? 1. - smoothstep(.034, .034 + px, abs(s - uGlass.x + (h - .5) * .05)) : 0.; float all = g * band, gl = all * (1. - B);
      float sideT = e > 1.05 && e < 1.95 ? smoothstep(low - .055, low - .05, h) * (1. - smoothstep(low - .012, low - .004, h)) * g : 0.; if (st == 5) paint = mix(vec3(.006), vec3(.72), smoothstep(.98, 1.0, h)); if (st == 3 && e > 1. && e < 2. && s < uGlass.x) { float pl = min(abs(s + .8), abs(s - .36)); paint *= 1. - .85 * (1. - smoothstep(.004, .004 + px, pl)) * clamp(.007 / px, .25, 1.); }
      if (sideT > .5) { paint = vec3(st == 1 || st == 5 ? .02 : .5); gM = .9; gR = .2; }
      float rail = h > 1.055 ? 1. - smoothstep(.004, .004 + px, abs(ax - (uDim.w - .1))) : 0.; paint *= 1. - rail * .8;
      if (st == 0 && h > 1.06 && s < uSun.x && s > uSun.y && ax < uSun.z) { paint = vec3(.012); gM = 0.; gR = .06; }
      if (all > .5) { paint = vec3(.008); gM = 0.; gR = .07; gCoat = 0.;
        float frit = e < 1. ? max(smoothstep(.85, .88, e), 1. - smoothstep(low + .02, low + .035, h)) : 0.;
        if (gl > .5 && frit < .5) { // look through the glass: seats, a driver, daylight from the far side
          vec3 ro = p, rd = normalize(vRay); vec3 inside = vec3(.012, .012, .013); float far = 9.; float tint = (e > 1.05 && s < uGlass.x) || e > 2. ? .35 : .8; float seatS = uDoor.x - .92 , yb = uDoor.w; vec3 sky = mix(vec3(.05), uGlow, .75);
          float through = 0.; { float tx = ((rd.x > 0. ? 1. : -1.) * uDim.z * .8 - ro.x) / (abs(rd.x) < .001 ? .001 : rd.x); vec3 q = ro + rd * tx; float tz = ((rd.z > 0. ? 1. : -1.) * 1.7 - ro.z) / (abs(rd.z) < .001 ? .001 : rd.z); vec3 q2 = ro + rd * tz; vec3 w = tx < tz ? q : q2; through = smoothstep(yb, yb + .03, w.y) * (1. - smoothstep(uSun.w - .13, uSun.w - .1, w.y)); } inside = mix(inside, sky * .55, through);
          for (int i = 0; i < 5; i++) { float sx = i == 0 || i == 2 ? -.38 : i == 4 ? -.38 : .38, ss = i < 2 || i == 4 ? seatS : seatS - .88; vec3 c = i == 4 ? vec3(sx, yb + .26, -ss - .12) : vec3(sx, yb - .02, -ss), r = i == 4 ? vec3(.085, .12, .1) : vec3(.23, .27, .1);
            for (int j = 0; j < 2; j++) { vec3 cc = c, rr = r; if (j == 1) { if (i == 4) { cc = vec3(sx, yb - .1, -ss - .14); rr = vec3(.22, .25, .13); } else { cc.y += .29; rr = vec3(.11, .075, .055); } } if (i == 4 && vLit.w < .5) continue; vec3 o = (ro - cc) / rr, d = rd / rr; float a = dot(d, d), b = dot(o, d), q = b * b - a * (dot(o, o) - 1.); if (q > 0.) { float t = (-b - sqrt(q)) / a; if (t > 0. && t < far) { far = t; vec3 nn = normalize(o + d * t); vec3 col = i == 4 ? (j == 0 ? (nn.y > .25 || nn.z > .35 ? vec3(.012) : mix(vec3(.33, .2, .14), vec3(.1, .055, .035), step(.5, fract(vLit.z * 7.)))) : mix(vec3(.05, .06, .08), vec3(.2, .19, .17), step(.6, fract(vLit.z * 13.)))) : vec3(.03, .028, .026); inside = col * (.35 + .65 * clamp(nn.y * .6 + .5, 0., 1.)) * (uGlow * 1.1 + .06); } } } }
          float f = pow(1. - clamp(dot(-rd, n), 0., 1.), 4.); gE += inside * tint * (1. - f) * .85; paint = vec3(.004); }
        else if (B > .5) { gR = .12; } }
    } else if (k == 2) { paint = vec3(.008); gR = .85; gM = 0.; }
    else if (k == 3) { float r = vQ.z, a = atan(vQ.y, vQ.x); gM = 0.;
      if (r > .735) { paint = vec3(.013); gR = .82; float tread = abs(n.x) < .5 ? smoothstep(.3, .45, abs(fract(p.x * 42.) - .5)) : 0.; paint *= 1. - .5 * tread; if (r < .93) paint *= .9 + .5 * (1. - smoothstep(.0, .012, abs(r - .87))); }
      else { float N = st == 1 ? 5. : st == 2 ? 6. : st == 3 ? 8. : st == 5 ? 8. : 10., half_ = abs(fract(a / 6.28318 * N) - .5) / N * 6.28318 * r; float sw = (st == 1 ? .085 : st == 2 ? .1 : st == 3 ? .07 : .047) * (1. + .35 * (1. - r)); float spoke = 1. - smoothstep(sw, sw + .02 + fwidth(r) * .5, half_); spoke = max(spoke, max(smoothstep(.635, .65, r), 1. - smoothstep(.2, .215, r)));
        vec2 w = vec2(s - (s > 0. ? uAx.x : uAx.y), y - uAx.z) / uAx.z; float disc = (1. - smoothstep(.5, .515, length(w))) * step(.24, length(w)), cal = step(.3, length(w)) * step(length(w), .54) * step(abs(atan(w.x, w.y) - 1.3), .42);
        vec3 back = mix(vec3(.004), vec3(.12), disc); if (cal > .5) back = st == 1 ? vec3(.35, .012, .01) : vec3(.06); vec3 rim = st == 1 || st == 5 ? vec3(.035) : fract(vLit.z * 5.) < .3 ? vec3(.03) : vec3(.2, .205, .215); if (st == 3) rim = vec3(.2); paint = mix(back, rim * (.75 + .5 * smoothstep(.2, .65, r)), spoke); gM = mix(.3, .85, spoke); gR = mix(.6, .3, spoke); gBump.x += 0.; if (r < .09) paint = vec3(.02); else if (abs(r - .14) < .02 && abs(fract(a / 6.28318 * 5.) - .5) < .09) paint *= .15; } }
    else if (k == 5) { gCoat = 0.; float t = abs(n.z) > .5 ? texture2D(tDecal, vec2(clamp((n.z > 0. ? p.x : -p.x) * 1.5 + .5, 0., 1.), clamp((y - uSun.w - .075) * 3.2 + .25, 0., .5))).r : 0.; paint = mix(vec3(.8, .6, .2), vec3(.02), t); gE = vec3(1., .78, .35) * mix(.25, 2., uNight) * (1. - t * .95); }
    else if (k == 6) { float f = step(.5, fract(uTime * 1.9)) * step(.4, fract(uTime * 9.)); paint = vec3(.3, 0., 0.); gR = .12; gE = vec3(1., .03, .05) * f * 8. * vLit.y; }
    else if (k == 7) { float f = step(fract(uTime * 1.9), .5) * step(.4, fract(uTime * 9.)); paint = vec3(0., .02, .3); gR = .12; gE = vec3(.05, .15, 1.) * f * 8. * vLit.y; }
    else if (k == 8) { paint = vec3(.3); gM = .9; gR = .3; }
    if (!gl_FrontFacing) { paint = vec3(.003); gR = 1.; gM = 0.; gCoat = 0.; gE = vec3(0.); }
    diffuseColor.rgb = paint; }`;

/** Light the cabin and the far window see; follows the sky. */
export const GLOW = { value: new THREE.Color(0.3, 0.35, 0.4) };
let decal = null;
function material(c, fancy) {
  const v = (...a) => ({ value: new THREE.Vector4(...a) }), deck = keyed(c.deck);
  const uniforms = { uDim: v(c.f, c.r, c.w, c.cab[5]), uAx: v(...c.ax, c.R, c.bot), uDoor: v(...c.doors, deck(0)), uBeam: v(...c.lamp, 0), uTail: v(...c.tail), uGlass: v(...c.glass, 0, 0), uCut: v(...c.cut, 0, 0), uSun: v(c.cab[2] - 0.16, c.cab[3] + 0.42, 0.36, c.cab[6]), uStyle: { value: c.style }, uBed: { value: c.bed || 1 }, tDecal: { value: (decal ||= decals()) }, uGlow: GLOW };
  const m = weave(fancy ? new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ roughness: 0.4, side: THREE.DoubleSide }), fancy ? 'car-coat' : 'car', {
    uniforms,
    vHead: `attribute float aPart; attribute vec4 aQ, aCar; uniform float uScroll; uniform vec4 uAx; varying float vPart; varying vec3 vR, vNl, vRay; varying vec4 vQ; flat varying vec4 vLit;
      vec2 roll(vec2 q){ vec3 w = instanceMatrix[3].xyz; if (w.x > 700.) w.z -= uScroll; float a = -mod(dot(w, -instanceMatrix[2].xyz) / uAx.z, 6.28318), c = cos(a), s = sin(a); return vec2(q.x * c - q.y * s, q.x * s + q.y * c); }`,
    vMain: `vPart = aPart; vQ = aQ; vLit = aCar; vNl = normal; if (aPart > 2.5 && aPart < 3.5) { transformed.yz += roll(aQ.xy) - aQ.xy; }
      vR = transformed; vRay = transformed - (inverse(instanceMatrix) * vec4(cameraPosition, 1.)).xyz;`,
    fHead: `varying float vPart; varying vec3 vR, vNl, vRay; varying vec4 vQ; flat varying vec4 vLit; uniform vec4 uDim, uAx, uDoor, uBeam, uTail, uGlass, uCut, uSun; uniform float uStyle, uBed; uniform vec3 uGlow; uniform sampler2D tDecal; float gR, gM, gCoat; vec3 gE, gBump;`,
    fColor: `gE = vec3(0.); ${COLOR}`, fRough: 'roughnessFactor = gR;', fMetal: 'metalnessFactor = gM;', fGlow: 'totalEmissiveRadiance += gE;', lampGain: '1.7'
  });
  if (fancy) { const base = m.onBeforeCompile; m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= gCoat;'); }; }
  return m;
}

/** Near and far mesh for every body, one draw call each. */
export function carMeshes(cap) {
  const out = {};
  CAR_KINDS.forEach((k) => { const c = SPECS[k]; out[k] = [true, false].map((near) => {
    const g = build(c, near), n = near ? Math.min(cap, 26) : cap, car = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); car.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCar', car);
    const m = new THREE.InstancedMesh(g, material(c, near), n); m.setColorAt(0, new THREE.Color(0)); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.car = car; return m;
  }); });
  return out;
}
