// The wave. A cross-section goes through seven stages, from open swell to foam. It is stored once
// as a table that both the water shader and the surfer read, so what you see is what you ride.
// Units are wave heights. z points to the beach, y up. u runs 0 (behind) to 1 (flat water in front).
import * as THREE from 'three';

const BACK = [[-7, 0], [-4.6, 0.03], [-3, 0.14], [-1.9, 0.4], [-0.95, 0.78], [-0.33, 0.97]];
const HOLLOW = [
  [...BACK, [0, 1], [0.2, 0.985], [0.38, 0.94], [0.55, 0.87], [0.72, 0.77], [0.92, 0.63], [1.25, 0.42], [1.75, 0.17], [2.7, 0], [6, 0]],
  [...BACK, [0.02, 1.02], [0.16, 1.02], [0.27, 0.99], [0.34, 0.93], [0.4, 0.84], [0.5, 0.68], [0.68, 0.42], [1.02, 0.13], [1.9, -0.05], [6, 0]],
  [...BACK, [0.08, 1.03], [0.34, 1.03], [0.58, 0.93], [0.5, 0.88], [0.4, 0.8], [0.4, 0.61], [0.54, 0.34], [0.9, 0.07], [1.8, -0.07], [6, 0]],
  [...BACK, [0.15, 1.03], [0.64, 1.0], [1.12, 0.66], [1.0, 0.7], [0.62, 0.84], [0.33, 0.6], [0.45, 0.28], [0.86, 0.04], [1.85, -0.07], [6, 0]],
  [...BACK, [0.22, 1.0], [0.84, 0.9], [1.52, 0.02], [1.4, 0.14], [0.84, 0.75], [0.35, 0.58], [0.43, 0.26], [0.84, 0.02], [1.85, -0.06], [6, 0]],
  [[-7, 0], [-4.6, 0.02], [-3, 0.1], [-1.9, 0.3], [-0.9, 0.58], [-0.3, 0.72], [0.2, 0.75], [0.75, 0.69], [1.2, 0.5], [1.45, 0.36], [1.6, 0.24], [1.72, 0.15], [1.84, 0.08], [1.98, 0.03], [2.4, 0], [6, 0]],
  [[-7, 0], [-4.6, 0.02], [-3, 0.07], [-1.9, 0.19], [-1, 0.33], [-0.3, 0.44], [0.2, 0.48], [0.6, 0.46], [0.95, 0.39], [1.2, 0.3], [1.38, 0.21], [1.5, 0.13], [1.6, 0.07], [1.75, 0.02], [2.3, 0], [6, 0]]
];
const SOFT = [HOLLOW[0],
  [...BACK, [0, 1], [0.18, 0.985], [0.33, 0.94], [0.46, 0.87], [0.6, 0.77], [0.78, 0.62], [1.06, 0.4], [1.5, 0.15], [2.4, -0.02], [6, 0]],
  [...BACK, [0.02, 1], [0.2, 0.98], [0.36, 0.92], [0.48, 0.84], [0.6, 0.73], [0.75, 0.58], [1.0, 0.36], [1.42, 0.13], [2.3, -0.03], [6, 0]],
  [...BACK.slice(0, 4), [-0.95, 0.75], [-0.33, 0.92], [0.05, 0.94], [0.28, 0.92], [0.5, 0.85], [0.66, 0.76], [0.78, 0.65], [0.92, 0.5], [1.12, 0.31], [1.5, 0.11], [2.3, -0.02], [6, 0]],
  [...BACK.slice(0, 3), [-1.9, 0.36], [-0.95, 0.68], [-0.33, 0.83], [0.1, 0.85], [0.42, 0.81], [0.72, 0.72], [0.92, 0.6], [1.06, 0.48], [1.2, 0.35], [1.36, 0.21], [1.6, 0.08], [2.3, 0], [6, 0]],
  HOLLOW[5], HOLLOW[6]];
export const NU = 128, NS = 7;
// Where each stage happens, measured in wave heights ahead of the point where the lip lands
const AT = [[7.5, 0], [3.5, 1], [1.9, 2], [1.05, 3], [0.2, 4], [-1, 5], [-4, 6]];
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function curve(P, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) * (P.length - 1), k = Math.min(P.length - 2, Math.floor(t)), f = t - k, p = [P[Math.max(0, k - 1)], P[k], P[k + 1], P[Math.min(P.length - 1, k + 2)]];
    out.push([0, 1].map((j) => { const [a, b, c, d] = p.map((q) => q[j]); return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }));
  }
  return out;
}

export class Wave {
  constructor() {
    this.data = new Float32Array(NU * NS * 4);
    this.tex = new THREE.DataTexture(this.data, NU, NS, THREE.RGBAFormat, THREE.FloatType);
    this.h = 2; this.dir = 1; this.peel = 0; this.mature = 0; this.amp = 1; this.scroll = 0; this.speed = 6; this.hollow = 0.5;
  }
  set(spot) {
    this.h = spot.h; this.dir = spot.dir; this.hollow = spot.hollow; this.speed = 2.6 + 2.9 * Math.sqrt(spot.h); this.amp = 1;
    for (let s = 0; s < NS; s++) {
      const P = SOFT[s].map((p, i) => [lerp(p[0], HOLLOW[s][i][0], spot.hollow), lerp(p[1], HOLLOW[s][i][1], spot.hollow)]), c = curve(P, NU); let m = 6;
      // Third channel: distance measured along the water itself, so foam and ripples ride up the face
      for (let i = NU - 1; i >= 0; i--) { if (i < NU - 1) m -= Math.hypot(c[i][0] - c[i + 1][0], c[i][1] - c[i + 1][1]); this.data.set([c[i][0], c[i][1], m, 0], (s * NU + i) * 4); }
    }
    this.tex.needsUpdate = true;
  }
  /** d: metres along the line ahead of the breaking point. */
  stage(d) {
    const q = d / this.h; let s = 0;
    if (q <= AT[6][0]) s = 6; else for (let i = 0; i < 6; i++) if (q > AT[i + 1][0]) { s = q >= AT[i][0] ? AT[i][1] : lerp(AT[i + 1][1], AT[i][1], (q - AT[i + 1][0]) / (AT[i][0] - AT[i + 1][0])); break; }
    return Math.min(s, this.mature);
  }
  /** The swell stands tallest at the peak and tapers down the shoulder. */
  tall(d) { const q = d / this.h, a = clamp((q - 5) / 26), b = clamp((-q - 12) / 60); return this.amp * (1 - 0.6 * a * a * (3 - 2 * a)) * (1 - 0.65 * b); }
  raw(s, u, o) {
    const x = clamp(u) * (NU - 1), i = Math.min(NU - 2, Math.floor(x)), f = x - i, r = Math.min(NS - 2, Math.floor(s)), g = s - r, D = this.data, k = (r * NU + i) * 4, l = k + NU * 4;
    for (let c = 0; c < 3; c++) o[c] = lerp(lerp(D[k + c], D[k + 4 + c], f), lerp(D[l + c], D[l + 4 + c], f), g);
    return o;
  }
  /** Point on the water. S is distance along the line (always increasing down the wave). */
  at(S, u, out = new THREE.Vector3()) {
    const d = S - this.peel, t = this.tall(d); this.raw(this.stage(d), u, T); out.set(S * this.dir, T[1] * this.h * t, T[0] * this.h); out.m = T[2] * this.h; return out;
  }
  /** The rideable face: f 0 in the trough, 1 at the top (under the lip once it throws). */
  uOf(S, f) {
    const s = this.stage(S - this.peel), top = [7, 7, lerp(7.6, 9.2, this.hollow), lerp(8, 10.4, this.hollow), lerp(8.4, 10.7, this.hollow), 6.6, 6.2], r = Math.min(5, Math.floor(s)), a = lerp(top[r], top[r + 1], s - r) / 15, b = 13.75 / 15;
    return f >= 0 ? lerp(b, a, f) : lerp(b, 1, clamp(-f / 1.6));
  }
  frame(S, f) {
    const e = 0.03, u = this.uOf(S, f), p = this.at(S, u), a = this.at(S, this.uOf(S, f + e)), b = this.at(S, this.uOf(S, f - e)), dx = Math.min(0.5, this.h * 0.12), c = this.at(S + dx, u), g = this.at(S - dx, u);
    const up = a.clone().sub(b), len = up.length() / (2 * e), along = c.sub(g).normalize(); up.normalize(); const n = new THREE.Vector3().crossVectors(up, along).normalize(); if (this.dir > 0) n.negate();
    // n points out of the water, toward the beach and sky
    if (n.z < 0 && n.y < 0) n.negate(); along.crossVectors(n, up).normalize(); if (along.x * this.dir < 0) along.negate();
    return { p, up, along, n, len, u, stage: this.stage(S - this.peel) };
  }
  /** Height of the sea near a point, for keeping cameras dry. */
  surface(S, z) {
    let y = 0; for (let i = 0; i <= 40; i++) { const p = this.at(S, i / 40, V); if (Math.abs(p.z - z) < this.h * 0.3) y = Math.max(y, p.y); } return y;
  }
  /** Find u for a bit of water by its distance along the surface. */
  uAt(S, m) { let a = 0, b = 1; const s = this.stage(S - this.peel); m /= this.h; for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (this.raw(s, c, T)[2] < m) a = c; else b = c; } return (a + b) / 2; }
}
const T = [0, 0, 0], V = new THREE.Vector3();

export const WAVE_GLSL = /* glsl */`
  uniform sampler2D tProf; uniform float uH, uDir, uPeel, uMature, uAmp, uScroll;
  float stageOf(float d){ float q = d / uH; float s;
    if (q > 3.5) s = mix(1., 0., clamp((q - 3.5) / 4., 0., 1.)); else if (q > 1.9) s = mix(2., 1., (q - 1.9) / 1.6); else if (q > 1.05) s = mix(3., 2., (q - 1.05) / .85); else if (q > .2) s = mix(4., 3., (q - .2) / .85); else if (q > -1.) s = mix(5., 4., (q + 1.) / 1.2); else s = mix(6., 5., clamp((q + 4.) / 3., 0., 1.));
    return min(s, uMature); }
  float tallOf(float d){ float q = d / uH, a = clamp((q - 5.) / 26., 0., 1.), b = clamp((-q - 12.) / 60., 0., 1.); return uAmp * (1. - .6 * a * a * (3. - 2. * a)) * (1. - .65 * b); }
  vec3 prof(float s, float u){ float x = clamp(u, 0., 1.) * ${NU - 1}., i = min(${NU - 2}., floor(x)), r = min(${NS - 2}., floor(s)); ivec2 k = ivec2(int(i), int(r)); float f = x - i;
    return mix(mix(texelFetch(tProf, k, 0).xyz, texelFetch(tProf, k + ivec2(1, 0), 0).xyz, f), mix(texelFetch(tProf, k + ivec2(0, 1), 0).xyz, texelFetch(tProf, k + ivec2(1, 1), 0).xyz, f), s - r); }`;
