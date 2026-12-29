// Loads a surfer and poses the skeleton in code: planted feet, balanced hips, reaching arms.
// Board space: origin on the deck, +z to the nose, +y up. +x is the surfer's left when facing the nose.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const M = new THREE.Matrix4();
/** Rotation that carries one direction-and-pole pair onto another. */
const basis = (d, p) => { const y = d.clone().normalize(), z = p.clone().addScaledVector(y, -p.dot(y)); if (z.lengthSq() < 1e-8) z.set(0.01, 0.02, 1).addScaledVector(y, -y.z); z.normalize(); const x = V().crossVectors(y, z); return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(x, y, z)); };

/** Neutral standing pose. Everything is a plain number so poses blend and spring freely. */
export const REST = {
  px: 0, py: 0.93, pz: 0, yaw: 0, pitch: 0, roll: 0, bend: 3, twist: 0, side: 0, look: 0, nod: 0, tilt: 0,
  // feet in board space, yaw turns the toes; knees point along kx,kz in the hips' frame
  lfx: 0.1, lfy: 0, lfz: 0, lfw: 8, lfp: 0, rfx: -0.1, rfy: 0, rfz: 0, rfw: -8, rfp: 0, lk: 0.1, rk: -0.1,
  // hands relative to the shoulder in arm lengths, chest frame; e* is where the elbow points; w* bends the wrist
  lhx: 0.12, lhy: -0.93, lhz: 0.1, lex: 0.3, ley: 0, lez: -1, lc: 24, lpx: -1, lpy: 0, lpz: 0,
  rhx: -0.12, rhy: -0.93, rhz: 0.1, rex: -0.3, rey: 0, rez: -1, rc: 24, rpx: 1, rpy: 0, rpz: 0
};
export const KEYS = Object.keys(REST);
// How briskly each part answers, relative to the hips. Anything not listed belongs to the arms.
const RATE = { px: 1, py: 1, pz: 1, yaw: 0.9, pitch: 0.9, roll: 1, bend: 0.72, twist: 0.62, side: 0.72, look: 0.55, nod: 0.55, tilt: 0.6, lk: 1, rk: 1 }; for (const s of 'lr') for (const k of ['fx', 'fy', 'fz', 'fw', 'fp']) RATE[s + k] = 1.25;
export const pose = (o) => ({ ...REST, ...o });
export const blend = (a, b, t) => { const o = {}; for (const k of KEYS) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
const SIDED = new Set(['px', 'yaw', 'roll', 'twist', 'side', 'look', 'tilt']);
export function mirror(p) { const o = {}; for (const k of KEYS) { if (SIDED.has(k)) o[k] = -p[k]; else if (k[0] === 'l' && k !== 'look') { const r = 'r' + k.slice(1), s = /(x|w|k)$/.test(k) ? -1 : 1; o[k] = s * p[r]; o[r] = s * p[k]; } else if (!(k in o)) o[k] = p[k]; } return o; }

export class Surfer {
  static async load(id, loader = new GLTFLoader()) {
    // Decode textures through <img>: a strict content security policy blocks fetching blob: links
    loader.register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'img-textures' }; });
    const g = await loader.loadAsync(new URL(`../models/${id}.glb`, import.meta.url).href); return new Surfer(g.scene, id); }
  constructor(scene, id) {
    this.id = id; this.root = new THREE.Group(); this.root.add(scene); this.b = {}; this.J = {}; this.G = {}; this.P = {}; this.mats = {};
    scene.traverse((o) => { if (o.isBone) this.b[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.mats[o.name] = this.dress(o); } });
    scene.updateMatrixWorld(true); const inv = scene.matrixWorld.clone().invert(); for (const n in this.b) this.J[n] = V().setFromMatrixPosition(this.b[n].matrixWorld).applyMatrix4(inv);
    this.par = {}; this.order = []; const go = (o) => { this.order.push(o.name); o.children.forEach((c) => { if (c.isBone) { this.par[c.name] = o.name; go(c); } }); }; go(this.b.hips);
    const J = this.J, dist = (a, b) => J[a].distanceTo(J[b]); this.leg = [dist('thighL', 'shinL'), dist('shinL', 'footL')]; this.arm = [dist('armL', 'foreL'), dist('foreL', 'handL')]; this.ankle = J.footL.y; this.hip = J.thighL.y; this.s = this.hip / 0.93;
    this.rest = {}; for (const s of 'LR') {
      const d = (a, b) => J[b].clone().sub(J[a]).normalize(); this.rest['thigh' + s] = basis(d('thigh' + s, 'shin' + s), V(0, 0, 1)); this.rest['shin' + s] = basis(d('shin' + s, 'foot' + s), V(0, 0, 1)); this.rest['arm' + s] = basis(d('arm' + s, 'fore' + s), V(0, 0, -1)); this.rest['fore' + s] = basis(d('fore' + s, 'hand' + s), V(0, 0, -1));
      const f = d('hand' + s, 'f31' + s), side = J['f51' + s].clone().sub(J['f21' + s]), palm = V().crossVectors(f, side).multiplyScalar(s === 'L' ? 1 : -1).normalize(); this['palm' + s] = palm; this['fwd' + s] = f; this.rest['hand' + s] = basis(f, palm);
      this['curl' + s] = V().crossVectors(f, palm).normalize();
      // The scan holds its fingers spread wide. Draw them together into a relaxed hand.
      const mid = d('f31' + s, 'f32' + s); for (let k = 2; k <= 5; k++) { const a = d(`f${k}1${s}`, `f${k}2${s}`); this[`close${k}${s}`] = new THREE.Quaternion().setFromAxisAngle(V().crossVectors(a, mid).normalize(), a.angleTo(mid) * 0.7); }
    }
    for (const n in this.rest) this.rest[n].invert(); this.now = pose({}); this.vel = {}; KEYS.forEach((k) => { this.vel[k] = 0; });
    this.soft = {}; this.dt = 0; this.wet = 0.6; this.setWet(0.6);
  }
  dress(o) {
    const m = o.material; m.envMapIntensity = 1;
    if (o.name === 'body') {
      // Skin lets a little light through: soften the edge of the shadow and warm it
      m.onBeforeCompile = (s) => { s.uniforms.uWet = this.uWet ||= { value: 0 };
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= mix(1., .58, uWet); diffuseColor.rgb *= mix(1., .86, uWet);')
          .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
            #if NUM_DIR_LIGHTS > 0
            { float isSkin = smoothstep(.02, .12, diffuseColor.r - diffuseColor.b) * smoothstep(1.1, 1.6, (diffuseColor.r + .02) / (diffuseColor.g + .02) + .35), nl = dot(normal, directionalLights[0].direction); vec3 w = clamp((nl + vec3(.38, .16, .1)) / (1. + vec3(.38, .16, .1)), 0., 1.); reflectedLight.directDiffuse += directionalLights[0].color * max(vec3(0.), w - max(nl, 0.)) * diffuseColor.rgb * RECIPROCAL_PI * isSkin * .75; }
            #endif`); }; }
    if (o.name === 'hair' || o.name === 'lashes' || o.name === 'brows') { m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.shadowSide = THREE.DoubleSide; if (o.name === 'hair') { m.roughness = 0.42; this.hair = m; } else o.castShadow = false; }
    if (o.name === 'eyes') { m.roughness = 0.08; m.color.setScalar(0.72); m.envMapIntensity = 0.6; o.castShadow = false; }
    if (o.name === 'shorts') this.cloth = m;
    return m;
  }
  setWet(w) { this.wet = w; if (this.uWet) this.uWet.value = w; else this.uWet = { value: w }; if (this.hair) this.hair.roughness = 0.55 - 0.27 * w; if (this.cloth) { this.cloth.roughness = 0.85 - 0.4 * w; this.cloth.color.setScalar(1 - 0.3 * w); } }

  /**
   * Drive toward a pose with springs. The hips lead, the torso follows, the head stays steadier and the
   * arms trail behind and settle last, the way a body really moves. arm speeds the hands up for quick, deliberate work.
   */
  ease(target, dt, stiff = 90, arm = 0.42) {
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, g = { ...target }, v = this.vel;
    // Hands have weight: they lag when the shoulders whip round and float when the body drops
    const w = clamp((v.yaw + v.twist * 0.8) * D * 0.075, -0.4, 0.4), up = clamp(v.py * 0.16, -0.16, 0.16); if (arm < 1) for (const k of 'lr') { const x = g[k + 'hx'], z = g[k + 'hz']; g[k + 'hx'] = x - w * z; g[k + 'hz'] = z + w * x; g[k + 'hy'] -= up; }
    for (const k of KEYS) { const f = RATE[k] || arm, K = stiff * f, c = 2 * Math.sqrt(K) * (RATE[k] ? 0.92 : 0.84); for (let i = 0; i < n; i++) { v[k] += ((g[k] - this.now[k]) * K - v[k] * c) * h; this.now[k] += v[k] * h; } }
    this.dt = dt; this.solve(this.now);
  }
  snap(target) { this.now = { ...target }; KEYS.forEach((k) => { this.vel[k] = 0; }); this.soft = {}; this.dt = 0; this.solve(this.now); }
  /** Follow q smoothly from frame to frame; the first call after a snap takes it as it is. */
  follow(key, q, rate) { const o = this.soft[key]; if (!o) return (this.soft[key] = q.clone()); if (q.isQuaternion) return o.slerp(q, 1 - Math.exp(-this.dt * rate)); return o.lerp(q, 1 - Math.exp(-this.dt * rate)).normalize(); }

  solve(p) {
    const { J, G, P, s: S } = this, E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D, y * D, z * D, 'YXZ'));
    G.hips = E(p.pitch, p.yaw, p.roll); P.hips = V(p.px, p.py * S, p.pz).add(J.hips.clone().sub(V(0, this.hip, J.thighL.z)).applyQuaternion(G.hips));
    const put = (n) => { const q = this.par[n]; return (P[n] = J[n].clone().sub(J[q]).applyQuaternion(G[q]).add(P[q])); };
    for (const [n, k] of [['spine1', 0.3], ['spine2', 0.38], ['chest', 0.32]]) { put(n); G[n] = G[this.par[n]].clone().multiply(E(p.bend * k, p.twist * k, p.side * k)); }
    // The head looks where it is told in board space, within what a neck can do
    const want = E(p.nod, p.look, p.tilt), rel = G.chest.clone().invert().multiply(want), id = new THREE.Quaternion(), an = 2 * Math.acos(clamp(Math.abs(rel.w), 0, 1)), lim = 78 * D; if (an > lim) rel.copy(id.clone().slerp(rel, lim / an)); put('neck'); G.neck = G.chest.clone().multiply(id.clone().slerp(rel, 0.45)); put('head'); G.head = G.chest.clone().multiply(rel);
    for (const s of 'LR') {
      const l = s.toLowerCase(), th = put('thigh' + s), foot = V(p[l + 'fx'], p[l + 'fy'] * S, p[l + 'fz']); G['foot' + s] = E(p[l + 'fp'], p[l + 'fw'], 0);
      const ankle = foot.add(V(0, this.ankle, -0.05).applyQuaternion(G['foot' + s])), pole = V(p[l + 'k'], 0, 1).applyQuaternion(G.hips), [d1, d2, f1, f2] = this.two(th, ankle, this.leg, pole);
      G['thigh' + s] = basis(d1, f1).multiply(this.rest['thigh' + s]); put('shin' + s); G['shin' + s] = basis(d2, f2).multiply(this.rest['shin' + s]); put('foot' + s); put('toes' + s); G['toes' + s] = G['foot' + s];
      const sh = P['collar' + s] = put('collar' + s), hx = V(p[l + 'hx'], p[l + 'hy'], p[l + 'hz']), lift = clamp(hx.y + 0.15, 0, 1) * 24 * (s === 'L' ? 1 : -1), fwd = clamp(hx.z, -0.5, 1) * 14 * (s === 'L' ? -1 : 1); G['collar' + s] = G.chest.clone().multiply(E(0, fwd, lift)); const a = put('arm' + s), len = this.arm[0] + this.arm[1];
      const h = hx.multiplyScalar(len).applyQuaternion(G.chest).add(a), ep = this.follow('elbow' + s, V(p[l + 'ex'], p[l + 'ey'], p[l + 'ez']).normalize(), 14).clone().applyQuaternion(G.chest), [e1, e2, u1, u2] = this.two(a, h, this.arm, ep, 'arm' + s, G.chest); G['arm' + s] = basis(e1, u1).multiply(this.rest['arm' + s]); put('fore' + s); G['fore' + s] = basis(e2, u2).multiply(this.rest['fore' + s]); put('twist' + s); P['hand' + s] = J['hand' + s].clone().sub(J['fore' + s]).applyQuaternion(G['fore' + s]).add(P['fore' + s]);
      this.wrist(s, V(p[l + 'px'], p[l + 'py'], p[l + 'pz']).applyQuaternion(G.chest), e2); void sh;
      for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) { const n = `f${f}${k}${s}`; if (!this.b[n]) continue; put(n); const c = p[l + 'c'] * (f === 1 ? 0.4 : 0.8 + f * 0.07) * (k === 1 ? 0.8 : 1); G[n] = G[this.par[n]].clone(); if (k === 1 && f > 1) G[n].multiply(this[`close${f}${s}`]); G[n].multiply(new THREE.Quaternion().setFromAxisAngle(this['curl' + s], c * D)); }
    }
    for (const n of this.order) { const q = this.par[n], b = this.b[n]; if (!G[n]) G[n] = G[q].clone(); if (q) b.quaternion.copy(G[q]).invert().multiply(G[n]); else { b.quaternion.copy(G[n]); b.position.copy(P.hips); } }
  }
  /** Turn the palm by rolling the forearm, within what a wrist can do, and share that roll along the forearm so the skin does not wring. */
  wrist(s, pal, axis) {
    const G = this.G, Q = (a, x) => new THREE.Quaternion().setFromAxisAngle(a, x), at = this['palm' + s].clone().applyQuaternion(G['fore' + s]); at.addScaledVector(axis, -axis.dot(at)).normalize(); const go = pal.clone().addScaledVector(axis, -axis.dot(pal)), key = 'roll' + s, was = this.soft[key];
    let a = was ?? 0; if (go.lengthSq() > 0.03) { go.normalize(); a = Math.atan2(V().crossVectors(at, go).dot(axis), at.dot(go)); if (was !== undefined) a -= Math.round((a - was) / (2 * Math.PI)) * 2 * Math.PI; } a = clamp(a, -1.7, 1.7); a = this.soft[key] = was === undefined ? a : was + (a - was) * (1 - Math.exp(-this.dt * 7));
    G['twist' + s] = Q(axis, a * 0.55).multiply(G['fore' + s]); const palm = at.applyQuaternion(Q(axis, a)); G['hand' + s] = Q(V().crossVectors(axis, palm).normalize(), 0.2).multiply(Q(axis, a)).multiply(G['fore' + s]);
  }
  /**
   * Two-bone reach. Returns both bone directions, and for each the way its joint faces, taken from the hinge itself:
   * that stays defined when a limb lines up with its pole, which used to spin thighs and upper arms right round.
   */
  two(a, t, [l1, l2], pole, key, frame) {
    const v = t.clone().sub(a), d = clamp(v.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.985); v.normalize(); let q = pole.clone().addScaledVector(v, -pole.dot(v));
    if (key) { const o = this.soft[key], inv = frame.clone().invert(); if (o) { const was = o.clone().applyQuaternion(frame); was.addScaledVector(v, -was.dot(v)); q.addScaledVector(was, 0.25); } q.normalize(); if (o) { const l = q.clone().applyQuaternion(inv); o.lerp(l, 1 - Math.exp(-this.dt * 16)).normalize(); q = o.clone().applyQuaternion(frame); q.addScaledVector(v, -q.dot(v)).normalize(); } else this.soft[key] = q.clone().applyQuaternion(inv); } else q.normalize();
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), h = Math.sqrt(Math.max(0, 1 - c * c)), d1 = v.clone().multiplyScalar(c).addScaledVector(q, h), d2 = a.clone().addScaledVector(v, d).sub(d1.clone().multiplyScalar(l1).add(a)).normalize(), hinge = V().crossVectors(v, q); return [d1, d2, V().crossVectors(hinge, d1), V().crossVectors(hinge, d2)];
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) o.material[k]?.dispose(); o.material.dispose(); } }); }
}

// ---- Poses, all for a regular-footed surfer (left foot forward, chest to the right) --------
const wob = (t, a, b = 0) => Math.sin(t * a + b);
/** Slow, never-repeating drift: small corrections, breathing, nerves. */
const idle = (t, s) => 0.5 * Math.sin(t * 1.07 + s) + 0.3 * Math.sin(t * 1.93 + s * 2.3) + 0.2 * Math.sin(t * 3.11 + s * 3.7);
export const POSES = {
  /** crouch 0..1, lean -1 heel edge .. 1 toe edge, wind: shoulders leading the turn */
  ride({ t = 0, crouch = 0.35, lean = 0, wind = 0, wide = 1, rough = 0, nose = 0, len = 1.83 }) {
    const c = crouch, k = 0.31 + 0.05 * wide + c * 0.05, e = Math.abs(lean), a = 0.035 + rough * 0.1, u = t * (1 + rough * 1.6), z = nose * (len * 0.5 - 0.42), I = (s) => a * idle(u, s);
    return pose({ px: 0.03 - lean * 0.05 + I(1) * 0.3, py: 0.85 - c * 0.34 - e * 0.02 + I(2) * 0.16, pz: -0.03 + z + I(3) * 0.3, yaw: -60 + wind * 17 + I(4) * 30, pitch: 11 + c * 20, roll: 0, bend: 13 + c * 26 + I(5) * 30, twist: 24 + wind * 27 + I(6) * 40, side: lean * 11 + I(7) * 40, look: -12 + wind * 36, nod: 5 - c * 6 + I(8) * 20, tilt: -lean * 8,
      lfx: 0.0, lfz: k + z, lfw: -52, rfx: 0.01, rfz: -k - 0.02 + z, rfw: -84, rfp: 0, lk: 0.35 + I(9) * 0.6, rk: -0.05,
      // Lead hand carried ahead at chest height, trail hand low and wide; both open out as the turn loads up
      lhx: 0.4 + 0.16 * e + I(10), lhy: -0.36 + 0.16 * e + lean * 0.16 + I(11), lhz: 0.5 - wind * 0.2 + I(12), lex: 0.55, ley: -0.85, lez: -0.35, lc: 26, lpx: -0.35, lpy: -1, lpz: 0.05,
      rhx: -0.5 - 0.14 * e + I(13), rhy: -0.4 + 0.24 * e - lean * 0.18 + I(14), rhz: 0.2 + wind * 0.3 + I(15), rex: -0.5, rey: -0.8, rez: -0.5, rc: 30, rpx: 0.35, rpy: -1, rpz: 0.05 });
  },
  tube({ t = 0, drag = 1 }) { return { ...POSES.ride({ t, crouch: 1, wind: 0.15 }), py: 0.45, pitch: 36, bend: 42, twist: 34, nod: -8, look: 0, lhx: 0.28, lhy: -0.12 + 0.03 * idle(t, 1), lhz: 0.72, rhx: -0.76, rhy: 0.02 + 0.16 * drag + 0.03 * idle(t * 2, 2), rhz: 0.1 + 0.05 * idle(t * 2, 3), rc: 14, rpx: 0, rpy: -0.4, rpz: 1 }; },
  hang({ t = 0, len = 2.9 }) { const z = len / 2 - 0.2; return pose({ px: 0.0, py: 0.88 + 0.01 * wob(t, 2), pz: z - 0.12, yaw: -22, pitch: -8, bend: -14, twist: 12, look: 0, nod: 4, lfx: 0.07, lfz: z, lfw: -6, rfx: -0.08, rfz: z - 0.05, rfw: -14, lk: 0.1, rk: -0.1, lhx: 0.66, lhy: -0.35 + 0.05 * wob(t, 2.2), lhz: -0.34, rhx: -0.66, rhy: -0.3 + 0.05 * wob(t, 2, 1), rhz: -0.36, lpy: -1, lpx: 0, rpy: -1, rpx: 0, lc: 28, rc: 28 }); },
  /** Lying on the board, one arm pulling through the water while the other swings forward. phase is 0..1 per pair of strokes. */
  paddle({ phase = 0, effort = 1, len = 1.83 }) {
    // Hand path in the world: F toward the nose, U up, in arm lengths from the shoulder. Then into the arched chest's frame.
    const tilt = 54 * D, ch = (x, U, F) => [x, U * Math.cos(tilt) + F * Math.sin(tilt), -U * Math.sin(tilt) + F * Math.cos(tilt)];
    const arm = (u, k) => { const a = (u - Math.floor(u)) * Math.PI * 2, pull = Math.max(0, Math.sin(a)), back = Math.max(0, -Math.sin(a)), F = 0.02 + 0.68 * Math.cos(a) * (0.7 + 0.3 * effort), U = -0.56 - 0.38 * pull + 0.34 * back, x = 0.34 + 0.1 * back - 0.06 * pull, h = ch(k * x, U, F), e = ch(k * (0.8 + 0.5 * back), 0.75 + 0.3 * back, -0.25), p = ch(-k * 0.15, -0.55 - 0.4 * back, -1 * pull - 0.15); return { h, e, p, c: 10 + 22 * back }; };
    const l = arm(phase, 1), r = arm(phase + 0.5, -1), z = -Math.min(0.2, len * 0.06), sw = Math.sin(phase * Math.PI * 2);
    return pose({ px: 0, py: 0.13, pz: z - 0.1, yaw: sw * 2, pitch: 88, roll: 0, bend: -34, twist: sw * 8, side: 0, look: -sw * 3, nod: -4, lfx: 0.09, lfy: 0.05 + 0.02 * sw, lfz: z - 0.98, lfp: 78, lfw: 0, rfx: -0.09, rfy: 0.05 - 0.02 * sw, rfz: z - 0.98, rfp: 78, rfw: 0, lk: 0.1, rk: -0.1,
      lhx: l.h[0], lhy: l.h[1], lhz: l.h[2], lex: l.e[0], ley: l.e[1], lez: l.e[2], lpx: l.p[0], lpy: l.p[1], lpz: l.p[2], lc: l.c, rhx: r.h[0], rhy: r.h[1], rhz: r.h[2], rex: r.e[0], rey: r.e[1], rez: r.e[2], rpx: r.p[0], rpy: r.p[1], rpz: r.p[2], rc: r.c });
  },
  push() { return pose({ px: 0.02, py: 0.42, pz: -0.22, yaw: -24, pitch: 62, bend: 6, twist: 6, look: 0, nod: -4, lfx: 0.03, lfy: 0.05, lfz: 0.12, lfw: -46, rfx: -0.02, rfz: -0.5, rfw: -70, lk: 0.5, rk: -0.2, lhx: 0.16, lhy: -0.34, lhz: 0.82, lex: 0.7, ley: 0, lez: -0.6, rhx: -0.16, rhy: -0.34, rhz: 0.82, rex: -0.7, rey: 0, rez: -0.6, lc: 2, rc: 2, lpx: 0, lpy: -0.5, lpz: 1, rpx: 0, rpy: -0.5, rpz: 1 }); },
  sit({ t = 0, len = 1.83 }) { const z = -len * 0.14; return pose({ py: 0.12, pz: z, pitch: -6, bend: 16 + wob(t, 1.3), look: 14 * wob(t, 0.35), nod: 0, lfx: 0.36, lfy: -0.42, lfz: z + 0.3, lfp: 25, rfx: -0.36, rfy: -0.42, rfz: z + 0.3, rfp: 25, lk: 0.9, rk: -0.9, lhx: 0.1, lhy: -0.62, lhz: 0.52, rhx: -0.1, rhy: -0.62, rhz: 0.52, lpy: -1, lpx: 0, rpy: -1, rpx: 0, lc: 34, rc: 34 }); },
  air({ t = 0, grab = 1 }) { return { ...POSES.ride({ t, crouch: 1 }), py: 0.46, pitch: 30, bend: 44, twist: 6, rhx: -0.5, rhy: -0.62, rhz: 0.62 * grab, rc: 60, lhx: 0.86, lhy: 0.34, lhz: 0.1 }; },
  fall({ t = 0, seed = 0 }) { const q = (a, b) => wob(t * 1.3, a, b + seed); return pose({ py: 0.9, bend: 14 + 26 * q(3, 0), twist: 30 * q(4, 1), side: 20 * q(5, 2), pitch: 0, look: 30 * q(3, 2), nod: 10, lfx: 0.3 + 0.18 * q(6, 0), lfy: 0.24 + 0.2 * q(5, 1), lfz: 0.3 * q(4, 3), lfp: 40, rfx: -0.3 + 0.18 * q(5, 2), rfy: 0.3 + 0.2 * q(6, 3), rfz: 0.32 * q(5, 4), rfp: 35, lhx: 0.7, lhy: 0.3 + 0.5 * q(6, 1), lhz: 0.3 * q(5, 0), rhx: -0.7, rhy: 0.35 + 0.5 * q(5, 3), rhz: 0.3 * q(6, 2), lc: 12, rc: 12 }); },
  claim({ t = 0 }) { return { ...POSES.ride({ t, crouch: 0.05 }), py: 0.88, pitch: 2, bend: -4, twist: 40, nod: -12, lhx: 0.3, lhy: 0.86, lhz: 0.24, rhx: -0.3, rhy: 0.86, rhz: 0.24, lex: 0.8, rex: -0.8, ley: 0, rey: 0, lc: 70, rc: 70, lpx: 0, lpz: 1, lpy: 0, rpx: 0, rpz: 1, rpy: 0 }; },
  /** On the sand with the board upright at the right side */
  stand({ t = 0 }) { const b = wob(t, 1.4); return pose({ px: 0.03, py: 0.915 + b * 0.002, yaw: 4, roll: 2.4, bend: 2 + b * 0.8, twist: -4, side: -3, look: 10 * wob(t, 0.31) + 5 * wob(t, 0.17, 1), nod: 1 + 2 * wob(t, 0.23), lfx: 0.13, lfz: 0.09, lfw: 20, lk: 0.25, rfx: -0.1, rfz: -0.02, rfw: -10, lhx: 0.2, lhy: -0.94, lhz: 0.06, lc: 26, rhx: -0.62, rhy: -0.2, rhz: 0.42, rex: -0.3, rey: -1, rez: -0.2, rc: 24, rpx: -0.35, rpy: 0, rpz: 0.95 }); }
};
