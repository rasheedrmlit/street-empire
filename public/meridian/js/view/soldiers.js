// Skinned soldiers, posed live from joint targets. Body forward is -z.
import * as THREE from 'three';
import { Body } from '../../shared/poses.js';
import { gunModel } from './weapons.js';

export const CAMO = { us: [0x6d6a4a, 0x4c5232, 0x3a3224, 0x8b8163], kar: [0x57594f, 0x34383a, 0x23272a, 0x74766c], winter: [0xaeb4b8, 0x7d858b, 0x3c4348, 0xd2d6d8], pilot: [0x59614a, 0x535b45, 0x4b523f, 0x616a52] };
const GEAR = { us: 0x4e4a34, kar: 0x23271f, winter: 0x2b3033, pilot: 0x34382c };
export async function loadBody(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Soldier model ' + r.status); const h = await r.json(), body = new Body(h.bones, h.joints), bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  const lods = h.lods.map((l) => {
    const v = bytes(l.v), x = bytes(l.x), index = l.n < 65536 ? new Uint16Array(x.buffer) : new Uint32Array(x.buffer);
    const s = new Int16Array(v.buffer), n8 = new Int8Array(v.buffer), g = new THREE.BufferGeometry(), P = new Float32Array(l.n * 3), N = new Float32Array(l.n * 3), M = new Float32Array(l.n), u = (o) => { const a = new Uint8Array(l.n * 4); for (let i = 0; i < l.n; i++) for (let j = 0; j < 4; j++) a[i * 4 + j] = v[i * 24 + o + j]; return a; };
    for (let i = 0; i < l.n; i++) { for (let j = 0; j < 3; j++) { P[i * 3 + j] = s[i * 12 + j] / 15000; N[i * 3 + j] = n8[i * 24 + 8 + j] / 127; } M[i] = s[i * 12 + 3]; }
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(u(12), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(u(16), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(u(20), 4, true)); return g;
  });
  return { body, lods, arms: armsOnly(lods[0], h.bones) };
}
function armsOnly(g, bones) {
  const keep = new Set(bones.map((n, i) => (/ForeArm|Hand|(Left|Right)Arm/.test(n) ? i : -1))), I = g.index.array, S = g.attributes.skinIndex, W = g.attributes.skinWeight, main = (v) => { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (W.getComponent(v, k) > w) { w = W.getComponent(v, k); b = S.getComponent(v, k); } return b; }, out = [];
  for (let i = 0; i < I.length; i += 3) if ([0, 1, 2].every((k) => keep.has(main(I[i + k])))) out.push(I[i], I[i + 1], I[i + 2]); const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(out); return q;
}
export function soldierMaterial(team, tone = .3, gloves = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), c = CAMO[team].map((h) => new THREE.Color(h));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uCamo: { value: c }, uGear: { value: new THREE.Color(GEAR[team]) }, uTone: { value: tone }, uGlove: { value: gloves ? 1 : 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMat; attribute vec4 aC; flat varying float vM; varying vec4 vC; varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aMat; vC = aC; vR = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      flat varying float vM; varying vec4 vC; varying vec3 vR; uniform vec3 uCamo[4], uGear; uniform float uTone, uGlove; float gR, gM, gAo;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); } float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 camo(vec3 p){ float a = n3(p * vec3(9., 14., 9.)) * .65 + n3(p * 34.) * .35, b = n3(p * vec3(12., 20., 12.) + 7.) * .65 + n3(p * 41. + 3.) * .35; vec3 c = uCamo[0]; c = mix(c, uCamo[1], smoothstep(.5, .54, a)); c = mix(c, uCamo[2], smoothstep(.6, .63, b)); return mix(c, uCamo[3], smoothstep(.34, .31, a) * .8); }`)
      .replace('#include <color_fragment>', `{ int m = int(vM + .5); float n = n3(vR * 60.), w = .93 + .14 * n3(vR * 900.); gR = .92; gM = 0.; gAo = vC.z;
        vec3 skin = mix(vec3(.62, .38, .27), vec3(.16, .08, .045), uTone); if (m == 0) { bool hand = vR.y < 1.35 || abs(vR.x) > .3; if (uGlove > .5 && hand) { diffuseColor.rgb = uGear * (.62 + .5 * n) * w; } else { diffuseColor.rgb = skin * (.9 + .2 * n) * mix(vec3(1.), vec3(.6, .45, .42), vC.x + vC.y * .8); gR = .55; } }
        else if (m == 1 || m == 2 || m == 6) diffuseColor.rgb = camo(vR) * (.86 + .28 * n) * w;
        else if (m == 3) { diffuseColor.rgb = vec3(.17, .125, .08) * (.8 + .4 * n); gR = .8; } else if (m == 4) diffuseColor.rgb = vec3(.02, .014, .01);
        else if (m == 5) { diffuseColor.rgb = mix(vec3(.02), vec3(.6), smoothstep(.2, .3, vC.x)); gR = .1; } else if (m == 7) diffuseColor.rgb = mix(uGear, camo(vR), .12) * (.75 + .5 * n) * w;
        else if (m == 9) { diffuseColor.rgb = vec3(.08); gR = .5; } else if (m == 8) { diffuseColor.rgb = vec3(.015); gR = .3; } else { diffuseColor.rgb = vec3(.03) + .03 * n; gR = .6; }
        diffuseColor.rgb *= mix(.4, 1., gAo); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.35, 1., gAo); reflectedLight.indirectSpecular *= gAo;');
  };
  m.customProgramCacheKey = () => 'soldier'; return m;
}
const BONES = 52, spare = new Float32Array(BONES * 3 * 4);
/** A skinned mesh whose bones are written directly from a pose. */
export class Figure {
  constructor(kit, material, geos = kit.lods) {
    this.kit = kit; this.group = new THREE.Group(); const bones = Array.from({ length: BONES }, () => new THREE.Bone()); this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); this.skeleton.computeBoneTexture(); const sk = this.skeleton; sk.update = () => { sk.boneTexture.needsUpdate = true; };
    this.meshes = geos.map((g) => { const m = new THREE.SkinnedMesh(g, material); m.bindMode = THREE.DetachedBindMode; m.bind(this.skeleton, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; }); this.lod(0);
  }
  lod(n) { this.meshes.forEach((m, i) => { m.visible = i === n; }); }
  pose(p, ground = true) {
    const w = this.kit.body.write(spare, 0, BONES * 3, p, ground), M = this.skeleton.boneMatrices;
    for (let i = 0; i < BONES; i++) { const o = i * 12, k = i * 16; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) M[k + c * 4 + r] = spare[o + r * 4 + c]; M[k + 3] = M[k + 7] = M[k + 11] = 0; M[k + 15] = 1; } return w;
  }
  dispose() { this.group.removeFromParent(); this.skeleton.dispose(); }
}
const mats = {}, T = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export class SoldierView {
  constructor(kit, scene, s, i) {
    const look = s.pilot ? 'pilot' : s.team === 'kar' && s.sim.op.sky === 'dawn' ? 'winter' : s.team, key = look + (i % 3); mats[key] ||= soldierMaterial(look, [.15, .45, .85][i % 3], true); this.s = s; this.fig = new Figure(kit, mats[key]); const g = gunModel(s.weapon); this.gun = g.mesh; this.info = g.info; this.fig.group.add(this.gun); this.scene = scene; scene.add(this.fig.group); this.t = i * .37; this.run = 0; this.fall = 0; this.muzzle = new THREE.Vector3(); this.skip = i; this.lift = 0;
  }
  update(dt, eye) {
    const s = this.s, B = this.fig.kit.body, d = Math.hypot(s.pos.x - eye.x, s.pos.z - eye.z), grp = this.fig.group; this.t += dt; grp.position.set(s.pos.x, s.pos.y, s.pos.z); grp.rotation.y = -s.yaw - Math.PI / 2;
    const speed = Math.hypot(s.vel.x, s.vel.z); this.dist = (this.dist || 0) + speed * dt; if (s.dead && this.fall >= 1) return; if (d > 45 && (this.skip++ % 2)) return; this.fig.lod(d > 28 ? 1 : 0); this.gun.visible = !s.held;
    const run = !s.dead && speed > .5 ? 1 : 0; this.run += (run - this.run) * Math.min(1, dt * 9); const ready = s.alert || s.dead ? 1 : 0; this.lift += (ready - this.lift) * Math.min(1, dt * 7);
    const aimPose = () => B.aim({ duck: s.crouch * (s.held ? 1.7 : 1.35), kick: s.kick, flinch: s.held ? .9 : s.flinch * .6, sway: Math.sin(this.t * 1.7) * .5, pistol: s.weapon === 'm17' });
    let p; if (this.run > .02) { const st = speed > 2 || s.dead ? 'run' : 'walk', legs = B.gait(st, this.dist / (st === 'run' ? B.runStride : B.stride)), a = aimPose(); for (let i = 0; i < B.n; i++) if (/Arm|Hand|Shoulder/.test(B.names[i])) legs.q[i] = a.q[i]; p = this.run > .98 ? legs : B.blend(a, legs, this.run); } else p = aimPose();
    if (s.dead) { this.fall = Math.min(1, this.fall + dt * 2); const f = this.fall ** 1.7; this.low ||= B.fallen(s.fallSide || 1); p = B.blend(p, this.low, f); } else if (s.down > 0) p = B.blend(p, B.aim({ duck: 1.5, flinch: .8 }), .7);
    const w = this.fig.pose(p, this.fall < .02); hold(B, w, this.gun, T, 0); const drop = 1 - this.lift, low = Q.setFromEuler(E.set(-.55 * drop - .35 * this.run * (1 - s.kick) * (s.sees ? 0 : 1) + s.kick * .03, .35 * drop, 0)); this.gun.quaternion.copy(low);
    if (this.fall > .02) { this.gun.position.lerp(T.set(.55, .04, .25), this.fall); this.gun.quaternion.slerp(Q.setFromEuler(E.set(0, .9, 1.5)), this.fall); }
    grp.updateMatrixWorld(); this.muzzle.set(0, this.info.y, -this.info.muzzle).applyMatrix4(this.gun.matrixWorld);
  }
  dispose() { this.fig.dispose(); }
}
/** Put a weapon in the right hand. */
export function hold(B, w, gun) { const h = B.I.RightHand, G = w.G[h], p = B.at('RightHandMiddle1').sub(B.at('RightHand')).multiplyScalar(.72).applyQuaternion(G).add(w.P[h]).addScaledVector(B.palm.Right.clone().applyQuaternion(G), .03); p.y += w.dy; gun.position.copy(p); }
