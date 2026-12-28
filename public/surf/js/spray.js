// Spray, mist and the white trail a board cuts into the face.
import * as THREE from 'three';
import { SKY } from './sky.js';
const N = 5200;
export class Spray {
  constructor(scene, wave, mat) {
    this.w = wave; this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.a = new Float32Array(N * 4); this.life = new Float32Array(N); this.max = new Float32Array(N); this.kind = new Uint8Array(N); this.i = 0; this.acc = {};
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...SKY, uPx: { value: 800 }, tMat: { value: mat } },
      vertexShader: 'attribute vec4 aA; uniform float uPx; varying vec4 vA; varying vec3 vW; void main(){ vA = aA; vW = position; vec4 q = viewMatrix * vec4(position, 1.); vA.y *= smoothstep(.5, 3.2, -q.z); gl_Position = projectionMatrix * q; gl_PointSize = aA.y > 0. ? clamp(aA.x * uPx / max(.3, -q.z), 1., 420.) : 0.; }',
      fragmentShader: `uniform sampler2D tMat; uniform vec3 uSun, uSunCol, uZen, uHor; uniform float uGrey, uSunVis, uHaze; varying vec4 vA; varying vec3 vW; void main(){ vec2 c = gl_PointCoord - .5; float r = length(c) * 2.; if (r > 1.) discard; vec2 q = c * .22 + vA.zw; float n = texture2D(tMat, q).r * .6 + texture2D(tMat, q * 2.7).b * .5; float a = vA.z > .5 ? smoothstep(1., .1, r + (n - .5) * 1.5) : smoothstep(1., .35, r); a *= vA.y; if (a < .01) discard;
        vec3 V = normalize(vW - cameraPosition); float b = pow(max(dot(V, uSun), 0.), 5.); vec3 col = (uZen * .5 + uHor * .62) * (.95 - .25 * (c.y + .5)) + uSunCol * uSunVis * (.34 + .9 * b + .12 * (.5 - c.y)) * (1. - uGrey * .5); col = mix(col, uHor, 1. - exp(-length(vW - cameraPosition) * uHaze)); gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.pts.frustumCulled = false; this.pts.renderOrder = 10; scene.add(this.pts);
    this.makeTrail(scene, mat);
  }
  /** soft: a puff of mist rather than a droplet */
  add(x, y, z, vx, vy, vz, size, life, alpha, soft = 0) { const i = this.i = (this.i + 1) % N, r = Math.random; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.life[i] = this.max[i] = life; this.a.set([size, 0, soft ? 0.51 + r() * 0.48 : r() * 0.49, r()], i * 4); this.kind[i] = soft; this.al ||= new Float32Array(N); this.al[i] = alpha; this.sz ||= new Float32Array(N); this.sz[i] = size; }
  rate(k, n, dt) { const v = (this.acc[k] || 0) + (dt > 0 ? n * dt : 0), c = Math.floor(v); this.acc[k] = v - c; return Math.min(c, 120); }
  update(dt, cam, wind) {
    const w = this.w, h = w.h, R = Math.random, rr = (a, b) => a + (b - a) * R(), o = this.tmp ||= new THREE.Vector3(), camS = cam.position.x * w.dir, k = 0.5 + 0.17 * h, hol = w.hollow;
    if (w.mature > 2.2) {
      // Explosion where the lip lands
      if (hol > 0.2 && w.mature > 3.6) for (let i = this.rate('hit', 130 * hol * Math.min(1, w.amp * 1.2), dt); i--;) { const S = w.peel - rr(-0.25, 1.7) * h, p = w.at(S, 8.2 / 15 + rr(-0.02, 0.07), o), soft = R() < 0.55; this.add(p.x, Math.max(0.1, p.y * rr(0.2, 0.8)), p.z + rr(0, 0.3) * h, w.dir * rr(-1, 2.4) * k, rr(1.8, 5.2) * k * (0.6 + hol * 0.5), rr(-0.4, 3) * k, soft ? rr(0.4, 1.0) * k * 1.5 : rr(0.04, 0.12) * (1 + h * 0.1), rr(0.5, 1.2) * (0.8 + h * 0.05), soft ? 0.34 : 0.8, soft); }
      // Rolling foam ball and bore
      for (let i = this.rate('bore', 110 * w.amp, dt); i--;) { const S = w.peel - rr(0.6, 15) * h; if (Math.abs(S - camS) > 18 * h + 30) continue; const p = w.at(S, rr(0.44, 0.78), o), soft = R() < 0.6; this.add(p.x, p.y + 0.05 * h, p.z, rr(-1, 1) * k * 0.7, rr(0.6, 2.6) * k * 0.8, rr(-0.5, 1.8) * k, soft ? rr(0.3, 0.8) * k * 1.5 : rr(0.03, 0.1) * (1 + h * 0.08), rr(0.4, 1.1), soft ? 0.24 : 0.75, soft); }
      // Lip falling
      for (let i = this.rate('lip', 60 * (0.3 + hol) * w.amp, dt); i--;) { const S = w.peel + rr(0, 1.6) * h, p = w.at(S, 8 / 15 + rr(-0.03, 0.005), o); this.add(p.x, p.y, p.z, rr(-0.3, 0.8) * w.dir, rr(-0.5, 0.9), rr(0, 1.4) * k, rr(0.03, 0.09) * (1 + h * 0.12), rr(0.3, 0.7), 0.7, 0); }
    }
    // Wind lifting spray off the crest
    if (w.mature > 0.6) { const f = Math.abs(wind); for (let i = this.rate('wind', (f > 2 ? f * 9 : 0) * Math.min(2.4, 0.5 + h * 0.12), dt); i--;) { const S = w.peel + rr(-1, 6) * h, p = w.at(S, rr(0.39, 0.47), o); if (Math.abs(S - camS) > 14 * h + 40) continue; const soft = R() < 0.5; this.add(p.x, p.y + 0.02, p.z, rr(-0.6, 0.6), rr(0.4, 1.8) * k * 0.7, -wind * rr(0.35, 0.8), soft ? rr(0.25, 0.7) * k * 1.3 : rr(0.02, 0.06) * (1 + h * 0.1), rr(0.5, 1.3), soft ? 0.12 : 0.5, soft); } }
    for (let i = 0; i < N; i++) { if (this.life[i] <= 0) continue; const l = this.life[i] -= dt, j = i * 3, s = this.kind[i], v = this.v; if (l <= 0) { this.a[i * 4 + 1] = 0; continue; } const dr = Math.exp(-dt * (s ? 1.5 : 0.35)); v[j] *= dr; v[j + 1] = v[j + 1] * dr - (s ? 2.2 : 9.8) * dt; v[j + 2] = v[j + 2] * dr - (s ? wind * 0.6 : wind * 0.1) * dt; for (let c = 0; c < 3; c++) this.p[j + c] += v[j + c] * dt; const t = 1 - l / this.max[i]; this.a[i * 4] = this.sz[i] * (s ? 1 + t * 1.6 : 1); this.a[i * 4 + 1] = this.al[i] * Math.min(1, t * 9) * (1 - t) ** (s ? 1.2 : 0.6); }
    this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true;
  }
  /** Rail and tail spray: from a point, thrown out along dir. */
  fan(p, dir, amt, size = 1) { const R = Math.random; for (let i = 0; i < amt; i++) { const s = R() < 0.3, k = 0.5 + R() * 0.9; this.add(p.x + (R() - 0.5) * 0.25, p.y + 0.04, p.z + (R() - 0.5) * 0.25, dir.x * k + (R() - 0.5) * 1.1, dir.y * k + (R() - 0.5) * 0.9, dir.z * k + (R() - 0.5) * 1.1, (s ? 0.22 + R() * 0.35 : 0.02 + R() * 0.05) * size, 0.35 + R() * 0.7, s ? 0.3 : 0.85, s); } }
  splash(p, n, k) { const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.28, q = R() * k, s = R() < 0.4; this.add(p.x, p.y, p.z, Math.cos(a) * q, k * (0.6 + R() * 1.4), Math.sin(a) * q, s ? 0.5 + R() * 0.7 : 0.03 + R() * 0.08, 0.6 + R() * 0.9, s ? 0.4 : 0.9, s); } }

  makeTrail(scene, mat) {
    const n = this.tn = 110, g = this.tg = new THREE.BufferGeometry(), I = []; this.tp = new Float32Array(n * 9); this.tu = new Float32Array(n * 9); for (let i = 0; i < n - 1; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.tp, 3)); g.setAttribute('aT', new THREE.BufferAttribute(this.tu, 3)); g.setIndex(I); this.trail = [];
    this.tm = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { ...SKY, tMat: { value: mat } }, vertexShader: 'attribute vec3 aT; varying vec3 vT; void main(){ vT = aT; vec4 q = viewMatrix * vec4(position, 1.); vT.z *= smoothstep(.8, 2.6, -q.z); gl_Position = projectionMatrix * q; }',
      fragmentShader: `uniform sampler2D tMat; uniform vec3 uSun, uSunCol, uZen, uHor; uniform float uGrey, uSunVis; varying vec3 vT; void main(){ float e = abs(vT.x), f = texture2D(tMat, vec2(vT.x * .1, vT.y * .16)).g * .7 + texture2D(tMat, vec2(vT.x * .3, vT.y * .5)).b * .5; float a = smoothstep(1., .5, e) * vT.z; a = smoothstep(1. - a, 1.35 - a * .75, f + .22 * (1. - e)) * min(1., vT.z * 3.); if (a < .01) discard; gl_FragColor = vec4(((uZen * .5 + uHor * .62) + uSunCol * .42 * uSunVis * (1. - uGrey * .5)) * (.75 + .3 * f), a * .92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.tm.frustumCulled = false; this.tm.renderOrder = 2; scene.add(this.tm);
  }
  /** Points are stored on the water, so the wave carries the trail up its face and over the back. */
  mark(S, m, width, power, age0 = 0) { const l = this.trail[0]; if (l && Math.hypot(l.S - S, l.m - m - this.w.scroll) < 0.22 + this.w.h * 0.02) { l.pw = Math.max(l.pw, power); return; } this.trail.unshift({ S, m: m + this.w.scroll, w: width, pw: power, t: age0, d: (l ? l.d + Math.hypot(l.S - S, l.m - m - this.w.scroll) : 0) }); if (this.trail.length > this.tn) this.trail.pop(); }
  cut() { this.trail.length = 0; }
  drawTrail(dt) {
    const w = this.w, n = this.tn, a = new THREE.Vector3(), b = new THREE.Vector3(), L = this.trail; for (const q of L) q.t += dt;
    for (let i = 0; i < n; i++) { const q = L[i]; if (!q) { for (let k = 0; k < 3; k++) { this.tp.copyWithin((i * 3 + k) * 3, Math.max(0, i * 3 - 3) * 3, Math.max(0, i * 3 - 3) * 3 + 3); this.tu[(i * 3 + k) * 3 + 2] = 0; } if (!i) this.tp.fill(0); continue; }
      const p = L[Math.max(0, i - 1)], r = L[Math.min(L.length - 1, i + 1)]; let ds = p.S - r.S, dm = p.m - r.m; const l = Math.hypot(ds, dm) || 1; ds /= l; dm /= l; const wd = q.w * (1 + Math.min(3, q.t * 0.9)), al = q.pw * Math.max(0, 1 - q.t / 3.4) ** 0.8 * Math.min(1, i / 2 + 0.4);
      for (let k = 0; k < 3; k++) { const e = (k - 1) * wd, m = q.m - w.scroll + ds * e, S = q.S - dm * e, pt = m < -7 * w.h ? a.set(S * w.dir, 0.02, m) : w.at(S, w.uAt(S, m), a); if (this.lift) { pt.m = m; this.lift(pt); } const j = (i * 3 + k) * 3; this.tp[j] = pt.x; this.tp[j + 1] = pt.y + 0.025; this.tp[j + 2] = pt.z + 0.02; this.tu[j] = k - 1; this.tu[j + 1] = q.d; this.tu[j + 2] = al; } void b; }
    this.tg.attributes.position.needsUpdate = this.tg.attributes.aT.needsUpdate = true; this.tm.visible = L.length > 2;
  }
}
