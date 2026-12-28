// Tracers, flashes, dust, holes, casings, explosions and smoke. Everything is pooled.
import * as THREE from 'three';
import { sprite } from './textures.js';
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 0, 1), r = () => Math.random() - .5;
const DUST = { concrete: [.72, .68, .6], earth: [.42, .34, .25], wood: [.6, .46, .3], steel: [.5, .5, .5], tin: [.45, .35, .3], bag: [.68, .58, .42] };

/** Camera-facing particles in one draw call. */
class Puffs {
  constructor(scene, map, max, additive) {
    this.max = max; this.list = []; const g = new THREE.InstancedBufferGeometry(); g.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.w = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('at', this.a); g.setAttribute('tint', this.c); g.setAttribute('spin', this.w);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: map } }, vertexShader: 'attribute vec4 at, tint; attribute float spin; varying vec4 vT; varying vec2 vU; void main(){ vT = tint; vU = position.xy * .5 + .5; float c = cos(spin), s = sin(spin); vec4 p = viewMatrix * vec4(at.xyz, 1.); p.xy += mat2(c, s, -s, c) * position.xy * at.w; gl_Position = projectionMatrix * p; }', fragmentShader: `uniform sampler2D map; varying vec4 vT; varying vec2 vU; void main(){ gl_FragColor = vec4(vT.rgb, vT.a * texture2D(map, vU).a); if (gl_FragColor.a < .004) discard; \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2; this.geo = g; scene.add(this.mesh);
  }
  add(p, v, size, grow, life, color, alpha = 1, drag = 1, lift = 0) { if (this.night) color = color.map((q) => q * .16); if (this.list.length >= this.max) this.list.shift(); this.list.push({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, size, grow, life, t: 0, color, alpha, drag, lift, spin: Math.random() * 6.3, w: r() * .8 }); }
  update(dt) {
    let n = 0; for (const p of this.list) { p.t += dt; if (p.t >= p.life) continue; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vz *= k; p.vy = p.vy * k + p.lift * dt; p.x += p.vx * dt; p.y = Math.max(.02, p.y + p.vy * dt); p.z += p.vz * dt; const f = p.t / p.life; this.list[n] = p; this.a.array.set([p.x, p.y, p.z, p.size + p.grow * Math.sqrt(f)], n * 4); this.c.array.set([...p.color, p.alpha * (1 - f) * Math.min(1, f * 14 + .4)], n * 4); this.w.array[n] = p.spin + p.w * p.t; n++; } this.list.length = n; this.geo.instanceCount = n; this.mesh.visible = n > 0; if (n) this.a.needsUpdate = this.c.needsUpdate = this.w.needsUpdate = true;
  }
}
export class Effects {
  constructor(scene, night) {
    this.scene = scene; this.night = night; const smoke = sprite('smoke'); this.smoke = new Puffs(scene, smoke, 420); this.smoke.night = night; this.fire = new Puffs(scene, smoke, 160, true); this.flash = new Puffs(scene, sprite('flash'), 60, true); this.spark = new Puffs(scene, sprite('glow'), 260, true);
    const hole = new THREE.MeshBasicMaterial({ map: sprite('hole'), color: 0x0b0a09, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }); this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), hole, 260); this.holes.count = 0; this.holeAt = 0; this.holes.frustumCulled = false; scene.add(this.holes);
    this.tracer = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }), 90); this.tracer.count = 0; this.tracer.frustumCulled = false; scene.add(this.tracer);
    this.brass = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0045, .0045, .04, 7), new THREE.MeshStandardMaterial({ color: 0xc89a45, metalness: .9, roughness: .3 }), 70); this.brass.count = 0; this.brass.frustumCulled = false; scene.add(this.brass); this.shells = [];
    this.light = new THREE.PointLight(0xffb060, 0, 14, 1.8); this.boom = new THREE.PointLight(0xff9040, 0, 45, 1.6); scene.add(this.light, this.boom); this.columns = [];
  }
  muzzle(p, d, big = 1, own = false) { const g = .8 + Math.random() * .4; this.flash.add(V.set(p.x + d.x * .08, p.y + d.y * .08, p.z + d.z * .08), { x: 0, y: 0, z: 0 }, (own ? .1 : .2) * big * g, .05, .045, [5, 2.9, 1.2], own ? .75 : 1); if (!own || Math.random() < .5) this.smoke.add(p, { x: d.x * 2 + r(), y: d.y * 2 + .3, z: d.z * 2 + r() }, .05, .4, .6, [.6, .58, .54], .13, 3, .4); this.light.position.set(p.x, p.y, p.z); this.light.intensity = (this.night ? 60 : 26) * big; }
  shell(p, side) { this.shells.push({ p: V.set(p.x, p.y, p.z).clone(), v: new THREE.Vector3(side.x * (1.8 + Math.random()), 1.6 + Math.random(), side.z * (1.8 + Math.random())), q: new THREE.Quaternion().random(), a: new THREE.Vector3(r(), r(), r()).normalize(), t: 0 }); if (this.shells.length > 70) this.shells.shift(); }
  impact(e) {
    const c = DUST[e.s] || DUST.concrete, { p, n } = e, metal = e.s === 'steel' || e.s === 'tin', k = e.exit ? .5 : 1; for (let i = 0; i < (metal ? 2 : 4) * k; i++) this.smoke.add(p, { x: n.x * (1 + Math.random() * 2.5) + r() * 1.2, y: n.y * 2 + r() + .5, z: n.z * (1 + Math.random() * 2.5) + r() * 1.2 }, .04, metal ? .25 : .5, .35 + Math.random() * .5, c, metal ? .3 : .55, 4, -.4);
    for (let i = 0; i < (metal ? 9 : 3); i++) this.spark.add(p, { x: n.x * 3 + r() * 6, y: n.y * 3 + r() * 5 + 1.5, z: n.z * 3 + r() * 6 }, metal ? .014 : .018, -.008, .12 + Math.random() * .25, metal ? [6, 3.4, 1.2] : c.map((x) => x * .8), 1, 1, -12); if (!e.loose) this.hole(p, n, metal ? .055 : .08);
  }
  hole(p, n, size) { V.set(n.x, n.y, n.z); Q.setFromUnitVectors(UP, V); Q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.random() * 6)); S.setScalar(size * (.8 + Math.random() * .5)); M.compose(V2.set(p.x + n.x * .006, p.y + n.y * .006, p.z + n.z * .006), Q, S); this.holes.setMatrixAt(this.holeAt, M); this.holeAt = (this.holeAt + 1) % 260; this.holes.count = Math.max(this.holes.count, this.holeAt || 260); this.holes.instanceMatrix.needsUpdate = true; }
  flesh(p, d) { for (let i = 0; i < 4; i++) this.smoke.add(p, { x: d.x * 1.5 + r(), y: r() + .3, z: d.z * 1.5 + r() }, .03, .16, .3, [.2, .025, .02], .5, 4, -2); }
  explode(p, big) {
    const k = big ? 2.2 : 1; this.boom.position.set(p.x, p.y + 1, p.z); this.boom.intensity = 900 * k; this.flash.add(V.set(p.x, p.y + .6, p.z), { x: 0, y: 0, z: 0 }, 2.4 * k, 1, .09, [6, 4, 2], 1); for (let i = 0; i < 16 * k; i++) this.fire.add(V.set(p.x + r() * k, p.y + .3 + Math.random() * k, p.z + r() * k), { x: r() * 9 * k, y: Math.random() * 6 * k, z: r() * 9 * k }, .5 * k, 1.2 * k, .25 + Math.random() * .4, [4, 1.5, .35], 1, 5, 2);
    for (let i = 0; i < 26 * k; i++) this.smoke.add(V.set(p.x + r() * k, p.y + .2, p.z + r() * k), { x: r() * 13 * k, y: Math.random() * 7 * k, z: r() * 13 * k }, .5 * k, 2.4 * k, 1.6 + Math.random() * 2.4, i % 3 ? [.2, .18, .16] : [.46, .4, .32], .7, 3, .9); for (let i = 0; i < 40; i++) this.spark.add(p, { x: r() * 26, y: Math.random() * 16, z: r() * 26 }, .03, -.01, .4 + Math.random() * .6, [6, 3, 1], 1, .8, -10); this.hole({ x: p.x, y: 0, z: p.z }, { x: 0, y: 1, z: 0 }, 3 * k);
  }
  column(p, color, rate, size) { this.columns.push({ p, color, rate, size, t: 0 }); }
  tracers(sim, muzzle) {
    let n = 0; const T = this.tracer, col = new THREE.Color(); for (const b of [...sim.bullets, ...this.ended || []]) { if (n >= 90 || !b.last) continue; if (b.id % (b.mine ? 2 : 1.0) && b.mine) continue; b.start ||= b.mine && muzzle ? { ...muzzle } : { ...b.last }; const back = b.mine && b.age < .04 ? b.start : null, sp = Math.hypot(b.v.x, b.v.y, b.v.z) || 1, len = Math.min(back ? 60 : 9, b.age * sp), tail = back ? V.set(back.x, back.y, back.z) : V.set(b.p.x - b.v.x / sp * len, b.p.y - b.v.y / sp * len, b.p.z - b.v.z / sp * len); V2.set(b.p.x, b.p.y, b.p.z); const l = V2.distanceTo(tail); if (l < .5) continue; Q.setFromUnitVectors(UP, S.copy(V2).sub(tail).normalize()); M.compose(tail.lerp(V2, .5), Q, S.set(.018, .018, l)); T.setMatrixAt(n, M); T.setColorAt(n, b.team === 'us' ? col.setRGB(2.4, .9, .35) : col.setRGB(.5, 2.2, .6)); n++; }
    this.ended = []; T.count = n; T.visible = n > 0; if (n) { T.instanceMatrix.needsUpdate = true; T.instanceColor.needsUpdate = true; }
  }
  update(dt) {
    this.light.intensity *= Math.exp(-dt * 45); this.boom.intensity *= Math.exp(-dt * 9); for (const p of [this.smoke, this.fire, this.flash, this.spark]) p.update(dt);
    for (const c of this.columns) for (c.t += dt * c.rate; c.t > 1; c.t--) this.smoke.add(c.p, { x: r() * .5 + .35, y: 1.5 + Math.random(), z: r() * .5 + .7 }, c.size, c.size * 4, 5 + Math.random() * 3, c.color, .42, .12, .12);
    let n = 0; for (const s of this.shells) { s.t += dt; if (s.t > 5) continue; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < .01) { s.p.y = .01; s.v.multiplyScalar(.4); s.v.y = Math.abs(s.v.y) > .3 ? -s.v.y : 0; } else s.q.multiply(Q.setFromAxisAngle(s.a, dt * 20)); this.shells[n] = s; M.compose(s.p, s.q, S.set(1, 1, 1)); this.brass.setMatrixAt(n++, M); } this.shells.length = n; this.brass.count = n; this.brass.visible = n > 0; this.brass.instanceMatrix.needsUpdate = true;
  }
}
