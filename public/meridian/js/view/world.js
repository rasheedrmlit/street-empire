// Dresses a map: every collision box gets a believable object, plus sky, weather, light and the country beyond the walls.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Kit } from './build.js';
import { makeMaterials, snowfall } from './textures.js';
import { VehicleView } from './vehicle.js';
import { SITE } from './site.js';
import { TRACKS } from '../ops.js';
import { building, clearLine } from '../layout.js';

const ENV = {
  dusk: { sun: [-.66, .36, -.66], light: 0xffc48a, power: 6.6, up: 0xc4c8d4, down: 0x7a644c, fill: .5, env: .7, fog: 0xcdb294, haze: .0046, wet: 1 },
  dawn: { sun: [.52, .3, -.62], light: 0xffd3a6, power: 4.4, up: 0xb9cbe4, down: 0xc9d3e2, fill: 1.7, env: .85, fog: 0xb9c6d6, haze: .0042, wet: 1, snow: 1 },
  noon: { sun: [-.5, .8, .42], light: 0xfff0d6, power: 6, up: 0xbdd0ea, down: 0xc9a878, fill: .95, env: .6, fog: 0xdccbb0, haze: .0032, wet: 1, sand: 1 },
  night: { sun: [-.5, .62, .6], light: 0x9fb8e0, power: 1.5, up: 0x7488ac, down: 0x30343e, fill: 1.15, env: 1, fog: 0x141a24, haze: .011, wet: .5 },
};
const rnd = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();

export class World {
  constructor(renderer, scene, sim) {
    const O = this.op = sim.op, E = this.env = ENV[O.sky]; this.night = O.sky === 'night'; this.sunDir = new THREE.Vector3(...E.sun).normalize(); this.L = O.length; this.H = O.half; this.scene = scene; this.mats = makeMaterials(); this.mats.asphalt.roughness = this.mats.earth.roughness = E.wet; if (E.sand) { this.mats.asphalt.roughnessMap = null; this.mats.asphalt.roughness = .92; this.mats.asphalt.color.setRGB(1.75, 1.6, 1.36); this.mats.concrete.color.setRGB(1.62, 1.55, 1.42); } this.pines = []; this.flaks = []; this.doors = []; this.strips = []; this.jets = []; this.drones = new Map(); this.rnd = rnd; this.inside = 0; this.vehicles = new Map(); snowfall.value = E.snow ? 1 : 0; this.lamps = []; this.loose = new Map(); this.time = 0; const K = this.kits = {}; for (const k in this.mats) K[k] = new Kit();
    if (this.night) this.nightSky(renderer); else this.sky(renderer); this.bags = []; for (const b of sim.boxes) if (!b.loose) (this[b.look] || this.plain).call(this, b, K); this['scenery_' + O.id](K);
    for (const k in K) if (K[k].list.length) { const m = K[k].mesh(this.mats[k]); if (k === 'asphalt' || k === 'earth' || k === 'glow' || k === 'lit' || k === 'gravel' || k === 'ice' || k === 'snow' || k === 'sand') m.castShadow = false; if (k === 'glow') this.lampMesh = m; m.matrixAutoUpdate = false; scene.add(m); } this.sandbags(); if (O.id === 'port') this.sea(); this.crates(sim); this.lights(); if (this.night) this.rain(); if (E.snow) { this.forest(); this.flakes(); } if (sim.dark) this.dark();
  }
  sky(renderer) {
    const sky = new Sky(); sky.scale.setScalar(4000); Object.assign(sky.material.uniforms.turbidity, { value: 9 }); sky.material.uniforms.rayleigh.value = 2.3; sky.material.uniforms.mieCoefficient.value = .006; sky.material.uniforms.mieDirectionalG.value = .82; sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    // The stock sky is far brighter than the scene; scale it and lay thin cloud over it
    sky.material.fragmentShader = sky.material.fragmentShader.replace('void main() {', 'float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(ch(i), ch(i+vec2(1,0)), f.x), mix(ch(i+vec2(0,1)), ch(i+vec2(1,1)), f.x), f.y); } float cf(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * cn(p); p = p * 2.03 + 7.1; a *= .5; } return v; }\nvoid main() {')
      .replace(/gl_FragColor = vec4\( (\w+), 1\.0 \);/, 'vec3 cd = normalize(vWorldPosition - cameraPosition); vec3 cc = $1; if (cd.y > .01) { vec2 q = cd.xz / (cd.y + .12) * 1.3; float c = smoothstep(.46, .82, cf(q + cf(q * 1.7) * .5)); float s = pow(max(0., dot(cd, normalize(vSunDirection))), 6.); cc = mix(cc, vec3(.62, .52, .46) + vec3(.9, .55, .3) * s, c * .62 * smoothstep(.01, .16, cd.y)); } gl_FragColor = vec4(cc, 1.0);');
    this.finishSky(renderer, sky);
  }
  finishSky(renderer, sky) {
    const env = new THREE.Scene(); env.add(sky); const pm = new THREE.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(env, .02, 1, 6000).texture; this.scene.environmentIntensity = this.env.env; pm.dispose(); this.scene.add(sky); this.skyMesh = sky;
    this.scene.fog = new THREE.FogExp2(this.env.fog, this.env.haze);
  }
  nightSky(renderer) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, flash: { value: 0 }, moon: { value: this.sunDir } }, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 vD; uniform float t, flash; uniform vec3 moon;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); } float fb(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
      void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.); vec2 q = d.xz / (y + .18) * 1.1 + t * .012; float c = fb(q + fb(q * 1.6) * .6), m = max(0., dot(d, moon)); vec3 col = mix(vec3(.022, .029, .043), vec3(.008, .012, .022), smoothstep(0., .5, y)); col += vec3(.1, .055, .022) * exp(-y * 9.) * (.6 + .4 * d.x);
        col = mix(col, vec3(.03, .037, .052) * (.35 + c * 1.6), smoothstep(.02, .2, y) * .85); col += vec3(.16, .2, .28) * pow(m, 24.) * smoothstep(.75, .35, c) + vec3(.05, .065, .09) * pow(m, 5.); col += vec3(.5, .56, .75) * flash * (.25 + c) * (1. - y * .5); gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 20), m); sky.frustumCulled = false; this.finishSky(renderer, sky); this.storm = 9;
  }
  /** Streaks that wrap around the camera, so a small number fills the air. */
  rain() {
    const n = 1700, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 3 }, () => Math.random()), 3)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, lit: { value: 1 } }, vertexShader: 'attribute vec3 seed; uniform float t; varying float vA; void main(){ vec3 S = vec3(26., 13., 26.), p = seed * S + vec3(1.6, -15. - seed.x * 4., .8) * t; p = mod(p - cameraPosition, S) - S * .5 + cameraPosition; vec3 dir = normalize(vec3(.1, -1., .05)), side = normalize(cross(dir, p - cameraPosition)); float d = distance(p, cameraPosition); p += side * position.x * (.0035 + d * .0006) - dir * position.y * .42; vA = smoothstep(.6, 2.5, d) * smoothstep(13., 7., d) * step(0., p.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'varying float vA; uniform float lit; void main(){ gl_FragColor = vec4(vec3(.42, .48, .56) * lit, vA * .2);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    const r = this.rainMesh = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 4; this.scene.add(r);
  }
  /** Slow flakes, drawn the same wrap-around way as the rain. */
  flakes() {
    const n = 1500, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 3 }, () => Math.random()), 3)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, lit: { value: 1 } }, vertexShader: 'attribute vec3 seed; uniform float t; varying float vA; varying vec2 vP; void main(){ vec3 S = vec3(24., 11., 24.), p = seed * S + vec3(1.1, -1.1 - seed.x * .7, .5) * t + .35 * sin(t * (.7 + seed.yzx) + seed.zxy * 6.3); p = mod(p - cameraPosition, S) - S * .5 + cameraPosition; float d = distance(p, cameraPosition); vec4 q = viewMatrix * vec4(p, 1.); q.xy += position.xy * (.008 + .009 * seed.z); vP = position.xy; vA = smoothstep(.5, 1.6, d) * smoothstep(12., 7., d) * step(0., p.y); gl_Position = projectionMatrix * q; }', fragmentShader: 'varying float vA; varying vec2 vP; uniform float lit; void main(){ float a = smoothstep(1., .25, length(vP)) * vA; if (a < .01) discard; gl_FragColor = vec4(vec3(1.25) * lit, a * .85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
    const r = this.flakeMesh = new THREE.Mesh(g, m); r.frustumCulled = false; r.renderOrder = 4; this.scene.add(r);
  }
  /** Every pine in one draw call: those on the map and the forest behind them. */
  forest() {
    const k = new Kit(); k.tube(0, 1.6, 0, .2, 3.4, 0x4a3a2c, 'y', .15, 7); for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(2.15 - i * .38, 2.5, 9, 1).rotateY(i * .5), p = g.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) p.setY(j, p.getY(j) + (j % 2 ? .22 : -.18)); g.computeVertexNormals(); k.add(g.translate(0, 4 + i * 1.35, 0), [0x25382c, 0x2a3f31][i % 2]); } const geo = k.done();
    const m = new THREE.InstancedMesh(geo, this.mats.paint, this.pines.length), o = new THREE.Object3D(); this.pines.forEach(([x, z, s, y = 0], i) => { o.position.set(x, y, z); o.rotation.y = i * 1.7; o.scale.set(s, s * (.9 + (i % 5) * .07), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
  }
  /** Lamp heads glow; a few of them cast real light. */
  lamp(K, x, y, z, tx, tz, live) {
    K.glow.box(x, y, z, .34, .12, .5, this.night ? 0xffffff : 0xe8e0c8); if (!live || !this.night) return; const l = new THREE.SpotLight(0xffd9a0, 1000, 60, .95, .7, 1.7); l.position.set(x, y - .1, z); l.target.position.set(tx, 0, tz); this.scene.add(l, l.target); this.lamps.push(l);
  }
  dark() { for (const l of this.lamps) l.intensity = 0; this.lampsOut = true; if (this.lampMesh) this.lampMesh.visible = false; }
  lights() {
    const E = this.env;
    const s = this.sun = new THREE.DirectionalLight(E.light, E.power); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); const c = s.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 1; c.far = 160; s.shadow.bias = -.0004; s.shadow.normalBias = .035; this.scene.add(s, s.target);
    this.hemi = new THREE.HemisphereLight(E.up, E.down, E.fill); this.scene.add(this.hemi);
  }
  /** How strongly the lamps light this spot, 0 to 1. */
  lampAt(p) { let k = 0; for (const l of this.lamps) if (l.intensity) k = Math.max(k, 1 - Math.hypot(p.x - l.target.position.x, p.z - l.target.position.z) / 15); return k; }
  follow(p, yaw) { // shadows cover the area in view, snapped to whole texels so edges do not crawl
    const t = this.sun.target.position, g = 76 / 2048 * 4; t.set(Math.round((p.x + Math.cos(yaw) * 22) / g) * g, 0, Math.round((p.z + Math.sin(yaw) * 22) / g) * g); this.sun.position.copy(t).addScaledVector(this.sunDir, 80);
  }

  // ---- One method per look ------------------------------------------------------
  plain(b, K) { const k = { concrete: 'concrete', wood: 'wood', tin: 'container', steel: 'metal', earth: 'earth' }[b.s]; K[k].box(b.x, b.y + b.sy / 2, b.z, b.sx, b.sy, b.sz, b.tint ? shade(b.tint, 1.4) : b.s === 'concrete' ? 0xf1e6d2 : 0xffffff, k === 'wood' ? .45 : k === 'container' ? .4 : .33); }
  none() {}
  ground(b, K) { this['ground_' + this.op.id](K); }
  ground_rail(K) {
    const L = this.L, H = this.H; K.earth.box(L / 2, -.56, 0, 1000, 1, 700, 0xb8b0a4, .1); for (const [z, w] of [[-24.5, 21], [-1, 6.6], [27, 15.5]]) K.asphalt.box(L / 2, -.5, z, L, 1, w, 0xd6d8dc, .16); K.asphalt.box(170, -.495, 6, 58, 1, 20, 0xd6d8dc, .16);
    for (const z of TRACKS) { const to = z > 0 ? 141 : L; K.gravel.box(to / 2, -.47, z, to, 1, 3.6, 0xffffff, .45); for (let x = 1; x < to; x += .72) K.wood.box(x, .035, z, .24, .06, 2.4, 0x8d8378, .5); for (const s of [-.76, .76]) K.metal.box(to / 2, .11, z + s, to, .12, .07, 0x9aa0a6, .2); if (z > 0) K.metal.box(to, .5, z, .4, 1, 2.4, 0x8a3b26); }
    for (let x = 4; x < L; x += 7) K.metal.box(x, .006, -20, 2.4, .012, .12, 0xb9b4a4);
  }
  ground_port(K) {
    const LENGTH = this.L, HALF = this.H, EXIT = this.op.steps.at(-1).at;
    K.asphalt.box(LENGTH / 2, -.5, 0, LENGTH, 1, HALF * 2, 0xffffff, .16); K.earth.box(LENGTH / 2, -.55, HALF + 60, 900, 1, 120, 0xffffff, .1); K.earth.box(-160, -.55, 0, 320, 1, HALF * 2, 0xffffff, .1); K.earth.box(LENGTH + 160, -.55, 0, 320, 1, HALF * 2, 0xffffff, .1);
    K.concrete.box(LENGTH / 2, -.9, -HALF + .4, LENGTH + 600, 2.2, 1.2, 0xe8dfd0, .3);
    for (let x = 3; x < LENGTH; x += 6) if (x < 44 || x > 138) K.metal.box(x, .006, 0, 2.4, .012, .14, 0xb9b4a4); for (const z of [-5.6, 5.6]) { K.metal.box(22, .006, z, 42, .012, .1, 0xa39d8c); K.metal.box(160, .006, z, 38, .012, .1, 0xa39d8c); }
    for (let x = 4; x < LENGTH; x += 7.5) { K.metal.tube(x, .28, -38.6, .17, .56, 0x2a2c2e).tube(x, .6, -38.6, .26, .14, 0x34373a); } for (const z of [-34.6, -31.8]) K.metal.box(LENGTH / 2, .02, z, LENGTH, .05, .09, 0x6a5648);
    // Landing zone marking
    const g = new THREE.RingGeometry(4.6, 5, 48).rotateX(-Math.PI / 2).translate(EXIT.x, .012, EXIT.z); K.metal.add(g, 0xd8d2bd); K.metal.box(EXIT.x - 1, .012, EXIT.z, 3.4, .012, .45, 0xd8d2bd).box(EXIT.x - 1, .012, EXIT.z + 1.9, .01, .01, .01, 0xffffff); K.metal.box(EXIT.x, .013, EXIT.z - 1.3, 3.4, .012, .45, 0xd8d2bd).box(EXIT.x, .013, EXIT.z + 1.3, 3.4, .012, .45, 0xd8d2bd);
  }
  barrier(b, K) { const along = b.sz > b.sx, L = along ? b.sz : b.sx, n = Math.max(1, Math.round(L / 2)), w = Math.min(b.sx, b.sz), P = [[-w / 2, 0], [w / 2, 0], [w / 2, .12], [w * .2, .42], [w * .16, b.sy], [-w * .16, b.sy], [-w * .2, .42], [-w / 2, .12]]; for (let i = 0; i < n; i++) { const g = new Kit().side(P, L / n - .04, 0xffffff, .012).done(); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * .5, uv.getY(j) * .5); if (along) g.rotateY(Math.PI / 2); const o = (i + .5) * L / n - L / 2; g.translate(b.x + (along ? 0 : o), 0, b.z + (along ? o : 0)); K.concrete.add(g, i % 2 ? 0xe9dfcd : 0xd9cfbd); } }
  bag(b) { const along = b.sz > b.sx, L = along ? b.sz : b.sx, rows = 6, h = b.sy / rows, n = Math.round(L / .58); for (let r = 0; r < rows; r++) for (let i = 0; i < n + (r % 2 ? 0 : 1) - 1 + 1; i++) for (const s of [-1, 1]) { const o = (i + (r % 2 ? .5 : 0) + .02) * (L / n) - L / 2 + .27; if (o > L / 2 - .1) continue; this.bags.push([b.x + (along ? s * .17 : o), h * (r + .5), b.z + (along ? o : s * .17), along ? Math.PI / 2 : 0]); } }
  sandbags() {
    const g = new THREE.SphereGeometry(1, 12, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = (v, e) => Math.sign(v) * Math.abs(v) ** e; p.setXYZ(i, f(x, .55) * .3, f(y, .75) * .112, f(z, .6) * .185); } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    const m = new THREE.InstancedMesh(g, this.mats.bag, this.bags.length), o = new THREE.Object3D(), c = new THREE.Color(); this.bags.forEach(([x, y, z, r], i) => { o.position.set(x + (rnd() - .5) * .04, y, z + (rnd() - .5) * .04); o.rotation.set((rnd() - .5) * .12, r + (rnd() - .5) * .14, (rnd() - .5) * .1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(.1, .22, .6 + rnd() * .22)); }); m.castShadow = m.receiveShadow = true; this.scene.add(m);
  }
  container(b, K) {
    const c = shade(b.tint || 0x777777, 1.55), D = shade(b.tint || 0x777777, .85); K.container.box(b.x, b.y + b.sy / 2, b.z, b.sx - .02, b.sy - .02, b.sz - .02, c, .42); if (b.sy < 2 || Math.min(b.sx, b.sz) < 1) return;
    for (const x of [b.x0 + .05, b.x1 - .05]) for (const z of [b.z0 + .05, b.z1 - .05]) K.metal.box(x, b.y + b.sy / 2, z, .16, b.sy, .16, D); for (const y of [b.y0 + .07, b.y1 - .05]) { for (const z of [b.z0 + .04, b.z1 - .04]) K.metal.box(b.x, y, z, b.sx, .14, .12, D); for (const x of [b.x0 + .04, b.x1 - .04]) K.metal.box(x, y, b.z, .12, .14, b.sz, D); }
    const end = b.sx > b.sz; for (const s of [-1, 1]) for (const o of [-.75, -.3, .3, .75]) { if (end) K.metal.tube(b.x + s * (b.sx / 2 + .03), b.y + 1.3, b.z + o, .022, 2.3, 0x9a9a94); else K.metal.tube(b.x + o, b.y + 1.3, b.z + s * (b.sz / 2 + .03), .022, 2.3, 0x9a9a94); }
  }
  tinroof(b, K) { K.container.box(b.x, b.y + .1, b.z, b.sx + .5, .1, b.sz + .5, 0x9a8f82, .5); K.wood.box(b.x, b.y - .02, b.z, b.sx, .12, b.sz, 0xb0a08c, .45); }
  concrete(b, K) { K.concrete.box(b.x, b.y + b.sy / 2, b.z, b.sx, b.sy, b.sz, 0xf1e6d2, .33); if (b.sy === .2 && b.y > 3) { for (const z of [b.z0, b.z1]) K.concrete.box(b.x, b.y1 + .18, z + (z < b.z ? .1 : -.1), b.sx, .4, .2, 0xd9cdb8, .33); for (const x of [b.x0, b.x1]) K.concrete.box(x + (x < b.x ? .1 : -.1), b.y1 + .18, b.z, .2, .4, b.sz, 0xd9cdb8, .33); K.metal.box(b.x + 1.5, b.y1 + .4, b.z - 1, 1.3, .8, 1, 0xa8aaa6).tube(b.x - 2, b.y1 + 1.4, b.z + 1.2, .03, 2.8, 0x55585a); } }
  compound(b, K) { K.concrete.box(b.x, b.y + b.sy / 2, b.z, b.sx, b.sy, b.sz, 0xe2d6c0, .33); this.wire(b, K); this.panels(b, K); }
  perimeter(b, K) { K.concrete.box(b.x, b.y + b.sy / 2, b.z, b.sx, b.sy, b.sz, 0xd8ccb8, .33); this.wire(b, K); this.panels(b, K); }
  panels(b, K) { const along = b.sz > b.sx, L = along ? b.sz : b.sx; for (let o = 1.5; o < L; o += 3) K.concrete.box(along ? b.x : b.x0 + o, b.sy / 2, along ? b.z0 + o : b.z, along ? b.sx + .12 : .22, b.sy + .06, along ? .22 : b.sz + .12, 0xc4b8a4, .33); }
  wire(b, K) { const along = b.sz > b.sx, L = along ? b.sz : b.sx, pts = [], n = Math.round(L * 14); for (let i = 0; i <= n; i++) { const t = i / n * L, a = t * 9; pts.push(new THREE.Vector3(along ? b.x + Math.cos(a) * .2 : b.x0 + t, b.y1 + .22 + Math.sin(a) * .2, along ? b.z0 + t : b.z + Math.cos(a) * .2)); } if (L > 100) return; K.metal.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.round(L * 28), .006, 3), 0x9a9c9c); }
  truck(b, K) {
    const G = 0x4a4d3a, D = 0x24261f, k = new Kit(), L = b.sz; // built facing -z, cab first
    k.side([[4, .95], [4, 1.7], [3.55, 2.75], [2.1, 2.8], [2.1, .8], [3.9, .8]], 2.35, G, .05).box(0, .75, .1, 1, .3, L - .3, D).box(0, 1.25, 1.1, 2.45, .5, L - 2.3, G).box(0, 2.25, 1.1, 2.4, 1.5, L - 2.4, 0x5a5540).box(0, 2.3, -3.86, 1.9, .62, .05, 0x11161a, 1, [-.4, 0, 0]).box(0, 1.05, -4.03, 2.4, .32, .16, D);
    for (const z of [-2.8, 1.2, 2.6]) for (const s of [-1, 1]) k.tube(s * 1.06, .55, z, .55, .36, 0x141414, 'x', .55, 20).tube(s * 1.25, .55, z, .2, .03, 0x4a4a44, 'x'); for (const z of [-.6, .6, 1.8, 3.0]) k.box(0, 2.3, z, 2.46, 1.52, .06, 0x4b4736); for (const s of [-1, 1]) k.box(s * .85, 1.35, -4.02, .28, .2, .04, 0xc9c2a8).box(s * 1.35, 2.1, -3.5, .1, .4, .2, D);
    this.merge(K.metal, k.done().translate(b.x, 0, b.z));
  }
  car(b, K) { const P = [[2.25, .4], [2.25, .82], [1.2, .98], [.55, 1.42], [-1.5, 1.45], [-2.2, .95], [-2.28, .4]], k = new Kit().side(P, 1.85, 0x3b4148, .06).side([[1.05, .98], [.5, 1.36], [-1.45, 1.38], [-1.95, .98]], 1.9, 0x0d1114, .01); for (const f of [-1.45, 1.4]) for (const s of [-1, 1]) k.tube(s * .85, .34, -f, .34, .24, 0x121212, 'x', .34, 18); k.box(0, .62, -2.3, 1.7, .16, .08, 0x1b1d1f); this.merge(K.metal, k.done().rotateY(-Math.PI / 2 + .0).translate(b.x, 0, b.z)); }
  /** Add geometry that already has its own colours. */
  merge(kit, g) { kit.list.push(g.index ? g.toNonIndexed() : g); }
  ammo(b, K) { const G = 0x4d5638; for (const [x, y, r] of [[-.28, .16, 0], [.27, .16, .08], [0, .46, -.1]]) { const g = new Kit().box(0, 0, 0, .5, .29, .5, G).box(0, .1, 0, .53, .03, .53, 0x3a4129).box(0, 0, .256, .3, .1, .01, 0xd9b545).box(0, .16, 0, .2, .03, .04, 0x24261f).done().rotateY(r); this.merge(K.metal, g.translate(b.x + x, y, b.z)); } }
  wagon(b, K) { const c = shade(b.tint, 1.35), D = shade(b.tint, .8); K.wood.box(b.x, b.y + b.sy / 2, b.z, b.sx - .1, b.sy - .1, b.sz - .12, c, .4); K.metal.box(b.x, b.y1 + .02, b.z, b.sx + .1, .1, b.sz + .1, 0x4a4c4e).box(b.x, b.y + .08, b.z, b.sx, .26, b.sz, 0x2a2c2e); for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) K.metal.box(b.x - b.sx / 2 + .06 + i * (b.sx - .12) / 8, b.y + b.sy / 2, b.z + s * (b.sz / 2 - .03), .12, b.sy, .09, D); for (const s of [-1, 1]) { K.metal.box(b.x, b.y + 1.45, b.z + s * (b.sz / 2 + .02), 2.3, 2.3, .08, shade(b.tint, 1.05)).box(b.x, b.y1 - .22, b.z + s * (b.sz / 2 + .06), 4.8, .1, .08, 0x2a2c2e); K.metal.box(b.x + s * (b.sx / 2 + .45), 1.05, b.z, .9, .2, .3, 0x1d1e20); } }
  tanker(b, K) { const c = shade(b.tint, 1.5); K.metal.tube(b.x, b.y + 1.5, b.z, 1.38, b.sx - 1, c, 'x', 1.38, 26).box(b.x, b.y + .1, b.z, b.sx, .24, 2.2, 0x26282a).tube(b.x, b.y + 2.95, b.z, .4, .3, c); for (const s of [-1, 1]) { K.metal.add(new THREE.SphereGeometry(1.38, 22, 12).scale(.32, 1, 1).translate(b.x + s * (b.sx / 2 - .5), b.y + 1.5, b.z), c); for (const t of [-3.4, 0, 3.4]) K.metal.tube(b.x + t, b.y + 1.5, b.z, 1.41, .14, 0x2f3133, 'x', 1.41, 26); K.metal.box(b.x + s * (b.sx / 2 + .45), 1.05, b.z, .9, .2, .3, 0x1d1e20).box(b.x + .5, b.y + 1.6, b.z + s * 1.42, .06, 2.8, .05, 0x8a8d8f).box(b.x + .95, b.y + 1.6, b.z + s * 1.42, .06, 2.8, .05, 0x8a8d8f); } }
  bogie(b, K) { for (const s of [-1, 1]) { for (const t of [-.8, .8]) K.metal.tube(b.x + t, .5, b.z + s * .76, .42, .13, 0x3c3e40, 'z', .42, 20).tube(b.x + t, .5, b.z + s * .84, .1, .2, 0x1e1f20, 'z'); K.metal.box(b.x, .56, b.z + s * .98, 2.3, .3, .14, 0x232527).box(b.x, .8, b.z + s * .98, .6, .34, .2, 0x232527); } K.metal.box(b.x, .72, b.z, .5, .4, 1.9, 0x1c1d1e); }
  sleepers(b, K) { for (let y = 0; y < 5; y++) for (let i = 0; i < 6; i++) K.wood.box(b.x + (rnd() - .5) * .14, .12 + y * .24, b.z - b.sz / 2 + .12 + i * b.sz / 6, b.sx, .22, .21, 0x7b7064, .4); }
  cabinet(b, K) { K.metal.box(b.x, b.sy / 2, b.z, b.sx, b.sy, b.sz, 0x6f7a72).box(b.x, b.sy + .04, b.z, b.sx + .16, .08, b.sz + .2, 0x454d47); for (const s of [-1, 1]) K.metal.box(b.x + s * .55, 1, b.z + .42, .98, 1.75, .04, 0x7f8b82).box(b.x + s * .12, 1.05, b.z + .46, .04, .3, .05, 0x1c1d1e).box(b.x + s * .55, 1.55, b.z + .45, .34, .3, .02, 0xd9b545); for (const s of [-.6, 0, .6]) K.metal.tube(b.x + s, 3, b.z, .05, 2.1, 0x2a2c2e); K.glow.box(b.x + .8, 1.9, b.z + .47, .06, .06, .03, 0xff3018); }
  silo(b, K) { K.metal.tube(b.x, b.sy / 2, b.z, b.sx / 2, b.sy, 0xb9b6ac, 'y', b.sx / 2, 34).tube(b.x, b.sy + .5, b.z, b.sx / 2, 1, 0xa5a298, 'y', .6, 34); for (const y of [1.6, 3.4, 5.2]) K.metal.tube(b.x, y, b.z, b.sx / 2 + .04, .12, 0x8b8980, 'y', b.sx / 2 + .04, 34); for (let y = .4; y < b.sy; y += .4) K.metal.box(b.x - b.sx / 2 - .1, y, b.z, .04, .04, .5, 0x55585a); }
  humvee(b, K) {
    const G = 0x6a6248, k = new Kit(); k.side([[2.3, .75], [2.3, 1.12], [1.05, 1.26], [.75, 1.86], [-1.2, 1.9], [-1.3, 1.36], [-2.3, 1.3], [-2.3, .72]], 1.96, G, .04).side([[.96, 1.3], [.72, 1.76], [-1.1, 1.8], [-1.18, 1.36]], 2, 0x0e1215, .01).box(0, .62, 0, 1.5, .3, 4.3, 0x24261f).box(0, .92, -2.36, 1.8, .26, .1, 0x24261f); for (const s of [-1, 1]) { for (const z of [-1.5, 1.45]) k.tube(s * .9, .48, z, .48, .32, 0x121212, 'x', .48, 20).tube(s * 1.07, .48, z, .2, .03, 0x4a4a40, 'x'); k.box(s * .02, 1.56, -.1, .1, .5, .1, G).box(s * 1.01, 1.56, -.08, .03, .52, .09, G).box(s * .74, 1.03, -2.33, .2, .14, .05, 0xefe6cc); }
    k.tube(.8, 2.5, 1.9, .012, 2.4, 0x1c1d1e); this.merge(K.metal, k.done().rotateY(-Math.PI / 2).translate(b.x, 0, b.z)); for (const s of [-1, 1]) K.glow.box(b.x + b.sx / 2 - .02, 1.03, b.z + s * .74, .06, .12, .18, 0xffe9b8);
  }
  launcher(b) {
    const G = 0x4b5240, D = 0x22251f, k = new Kit(); k.box(0, 1.05, 0, 11, .5, 2.4, D).side([[1.4, 1.1], [1.4, 1.9], [1.05, 2.75], [-1, 2.8], [-1, 1.1]], 3, G, .06).box(0, 2.3, -1.32, 2.6, .66, .05, 0x0f1417, 1, [-.36, 0, 0]); const cab = k.done().rotateY(Math.PI / 2).translate(-4.1, 0, 0), t = new Kit(); // cab faces west
    for (const x of [-4.4, -2.7, 1.6, 3.2, 4.8]) for (const s of [-1, 1]) t.tube(x, .62, s * 1.22, .62, .44, 0x131414, 'z', .62, 20).tube(x, .62, s * 1.45, .24, .03, 0x44463f, 'z'); t.box(.8, 1.15, 0, 9.2, .5, 2.6, D).box(-2.1, 2, 0, 1.3, 1.6, 2.8, G);
    const tube = new Kit(); for (const [y, z] of [[-.46, -.68], [-.46, .68], [.46 * 1.75, -.68], [.46 * 1.75, .68]]) { tube.tube(0, y, z, .6, 7.4, G, 'x', .6, 22); for (const x of [-3.6, -1.2, 1.2, 3.6]) tube.tube(x, y, z, .65, .2, D, 'x', .65, 22); tube.tube(-3.75, y, z, .52, .1, 0x8a3b26, 'x', .52, 22); } const g = this.targetView = new THREE.Group(), m = this.mats.metal, T = tube.mesh(m); T.position.set(1.7, 3.1, 0); T.rotation.z = -.28;
    const base = new THREE.Mesh(cab, m), rest = t.mesh(m); base.castShadow = base.receiveShadow = true; g.add(base, rest, T); g.position.set(b.x, 0, b.z); this.scene.add(g);
  }
  radar(b) {
    const G = 0x565c48, D = 0x2a2d28, base = new Kit(), top = new Kit(); base.box(0, .75, 0, 5, .3, 2.6, D).box(-1.1, 1.55, 0, 2.5, 1.3, 2.7, G).box(1.4, 1.2, 0, 1.9, .6, 2.4, G).tube(1.3, 2.4, 0, .32, 2, G).box(-1.1, 2.24, 0, 2.3, .08, 2.5, D); for (const x of [-1.7, 1.7]) for (const s of [-1, 1]) base.tube(x, .5, s * 1.15, .5, .32, 0x151515, 'z', .5, 18); for (const x of [-2.3, 2.3]) for (const s of [-1, 1]) base.box(x, .4, s * 1.42, .12, .8, .12, D).box(x, .04, s * 1.42, .5, .08, .5, D); for (let i = 0; i < 5; i++) base.box(-2.36, 1.2 + i * .17, .3, .03, .06, 1.4, D);
    top.box(0, 0, 0, .3, 2.7, 6, G, 1).box(-.5, 0, 0, .5, 1.2, 1.4, D); for (let i = 0; i < 9; i++) top.box(.18, -1.2 + i * .3, 0, .05, .06, 5.8, 0x8d917c); for (let i = 0; i < 13; i++) top.box(.2, 0, -2.8 + i * .467, .04, 2.6, .05, 0x767a68); const g = this.targetView = new THREE.Group(), m = this.mats.metal, a = base.mesh(m), t = this.dish = top.mesh(m); t.position.set(1.3, 4.6, 0); t.rotation.order = 'YXZ'; g.add(a, t); g.position.set(b.x, 0, b.z); this.scene.add(g);
  }

  // ---- The mountain village -------------------------------------------------------------
  ground_pass(K) {
    const L = this.L, H = this.H; for (let x = -240; x < L + 240; x += 40) { for (const s of [-1, 1]) K.snow.box(x + 20, -.5, s * 102.7, 40, 1, 200, 0xffffff, .16).box(x + 20, -.495, s * 1.15, 40, 1.04, .62, 0x7d736a, .5); K.snow.box(x + 20, -.5, 0, 40, 1, 5.4, 0xb4aca3, .22); }
    for (let z = -200; z < 200; z += 40) K.ice.box(103, -.475, z + 20, 9, 1, 40, 0xffffff, .12); K.concrete.box(103, -.46, 0, 13, 1, 8.6, 0xcfd2d6, .3); const spot = (x, z, r, c, y) => { const g = new THREE.CircleGeometry(r, 40), p = g.attributes.position; for (let i = 1; i < p.count - 1; i++) { const a = i / (p.count - 2) * Math.PI * 2, k = 1 + .13 * Math.sin(a * 3 + x + r) + .07 * Math.sin(a * 8 + z); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } p.setXY(p.count - 1, p.getX(1), p.getY(1)); K.snow.add(g.rotateX(-Math.PI / 2).translate(x, y, z), c); }; spot(78, -20, 8, 0xc4bcb4, .015); spot(78.5, -20, 6, 0x958c84, .03); spot(75, -20.4, 3.6, 0x5e5650, .045);
    for (const [x, z, w, d] of [[54, 13, 8, 7], [80, 21, 13, 10], [119, -14, 9, 8], [119, 14, 9, 8], [137, 21, 10, 8], [155, 14, 9, 8], [145, -21, 14, 10], [165, -13, 8, 7]]) K.wood.box(x, .02, z, w, .06, d, 0x8f7c68, .4);
    for (let i = 0; i < 46; i++) { const t = i / 45, x = 84 + t * 50, z = -16 + 13 * Math.sin(t * 2.2) - t * 5; K.earth.box(x, .008, z + (i % 2 ? .14 : -.14), .28, .012, .11, 0x8a8f98); }
    const E = this.op.steps.at(-1).at; for (let i = 0; i < 4; i++) K.lit.box(E.x + 9 + (i % 2 ? 4 : -4), .06, E.z - 6 + (i < 2 ? 4 : -4), .5, .1, .5, 0xff5a1f);
  }
  /** A box-shaped lump: bulged like a boulder, but still filling its collision box. */
  lump(b, k, color, e, detail, grow, rough) { const g = new THREE.SphereGeometry(1, 8 + detail * 6, 6 + detail * 4), p = g.attributes.position, uv = new Float32Array(p.count * 2), f = (v) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + rough * (Math.sin(x * 5 + b.x) * Math.sin(y * 4 + b.z) + .6 * Math.sin(z * 9 + x * 7)), X = f(x) * b.sx / 2 * grow * n, Y = f(y) * b.sy / 2 * grow * n, Z = f(z) * b.sz / 2 * grow * n; p.setXYZ(i, b.x + X, b.y + b.sy / 2 + Y, b.z + Z); uv.set([(X + Z) * .3, Y * .3], i * 2); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); k.add(g, color); }
  rock(b, K) { this.lump({ ...b, y: -b.sy * .5, sy: b.sy * 1.5 }, K.concrete, this.env.sand ? 0xe0bd90 : 0xb5b1ab, .6, 3, 1.07, .075); }
  drift(b, K) { const along = b.sz > b.sx, L = along ? b.sz : b.sx, n = Math.round(L / 5); for (let i = 0; i < n; i++) { const o = (i + .5) * L / n, x = along ? b.x : b.x0 + o, z = along ? b.z0 + o : b.z, s = 1 + rnd() * .5; this.lump({ x, z, y: -.5, sx: along ? 3.4 * s : 7.5, sz: along ? 7.5 : 3.4 * s, sy: 2.3 + rnd() * .5 }, this.env.sand ? K.sand : K.snow, 0xffffff, .8, 2, 1, .05); } }
  pine(b) { this.pines.push([b.x, b.z, .95 + rnd() * .35]); }
  log(b, K) { const along = b.sz > b.sx, r = .155, w = along ? b.sz : b.sx; if (w < .3) return; for (let y = b.y0 + r; y < b.y1 - .05; y += .285) K.wood.add(new THREE.CylinderGeometry(r, r, w + (w > 2 ? .3 : 0), 9).rotateX(along ? Math.PI / 2 : 0).rotateZ(along ? 0 : Math.PI / 2).translate(b.x, Math.min(y, b.y1 - r), b.z), Math.round(y / .285) % 2 ? 0x9a7d62 : 0x8a6f57); }
  gable(b, K) {
    const long = b.sx >= b.sz, A = (long ? b.sz : b.sx) / 2 + .35, W = (long ? b.sx : b.sz) + .5, rise = A * .62, put = (k, P, w, c) => { const g = new Kit().side(P, w, c, .02).done(), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .35, uv.getY(i) * .35); if (!long) g.rotateY(Math.PI / 2); g.translate(b.x, b.y, b.z); this.merge(k, g); };
    put(K.wood, [[A - .12, -.02], [0, rise], [-A + .12, -.02]], W - .7, 0x9b836b); put(K.wood, [[A + .1, -.06], [A + .1, .06], [0, rise + .16], [-A - .1, .06], [-A - .1, -.06], [0, rise + .02]], W + .5, 0x5f4c3c); put(K.snow, [[A + .04, .07], [A - .04, .3], [.3, rise + .4], [-.3, rise + .4], [-A + .04, .3], [-A - .04, .07], [0, rise + .17]], W + .36, 0xffffff);
    K.concrete.box(b.x + (long ? b.sx * .28 : .6), b.y + rise + .1, b.z + (long ? .6 : b.sz * .28), .7, 1.7, .7, 0x9a8f88, .4);
  }
  logs(b, K) { const along = b.sz > b.sx, W = along ? b.sx : b.sz, L = along ? b.sz : b.sx, r = .2; for (let row = 0; row < 3; row++) { const n = Math.floor(W / (r * 2)) - row; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * r * 2.02, x = b.x + (along ? o : 0), z = b.z + (along ? 0 : o), y = r + row * .37, g = new THREE.CylinderGeometry(r, r, L + (rnd() - .5) * .3, 11).rotateX(along ? Math.PI / 2 : 0).rotateZ(along ? 0 : Math.PI / 2); K.wood.add(g.translate(x, y, z), i % 2 ? 0x8d7a68 : 0x7a6655); } } for (const s of [-1, 1]) for (const o of [-L * .32, L * .32]) K.wood.box(b.x + (along ? s * W / 2 : o), .65, b.z + (along ? o : s * W / 2), .1, 1.35, .1, 0x6b5a4a); }
  fence(b, K) { const along = b.sz > b.sx, L = along ? b.sz : b.sx, n = Math.round(L / 2); for (let i = 0; i <= n; i++) { const o = i * L / n - L / 2; K.wood.box(b.x + (along ? 0 : o), .55, b.z + (along ? o : 0), .14, 1.2, .14, 0x7d6c5b); } for (const y of [.35, .68, 1]) K.wood.box(b.x, y, b.z, along ? .06 : L, .16, along ? L : .06, 0x8d7a68, .5); }
  well(b, K) { K.concrete.tube(b.x, .55, b.z, 1.12, 1.15, 0x9a9691, 'y', 1.05, 20).tube(b.x, 1.14, b.z, .82, .04, 0x14181b, 'y', .82, 20); for (const s of [-1, 1]) K.wood.box(b.x + s * .95, 1.7, b.z, .14, 1.5, .14, 0x6b5a4a); K.wood.tube(b.x, 2, b.z, .09, 2, 0x7d6c5b, 'x').box(b.x, 2.5, b.z, 2.4, .08, 1.5, 0x6b5a4a, .5); }
  crashed(b, K) {
    const g = helicopter(this.mats.paint); g.rotation.set(0, -Math.PI / 2, 0); g.position.set(b.x - .8, -.75, b.z); const body = new THREE.Group(); body.add(g); g.rotor.rotation.set(.12, .5, .06); g.rotor.position.y -= .15; g.rotor.scale.set(.62, 1, .8); this.scene.add(body); for (const m of [g.children[0]]) m.rotation.z = .1;
    for (const [x, z, w, r] of [[88.6, -23, 3.4, .4], [77, -15.4, 2.4, 1.2], [70, -17, 1.6, 2.2], [84, -25, 2, .9]]) this.merge(K.metal, new Kit().box(0, 0, 0, w, .06, .5, 0x2c2f2b).done().rotateZ(.05).rotateY(r).translate(x, .1, z));
  }
  /** Hills on every side. Steep ground and flat ground each get a colour. */
  ridges(mat, steep, flat, height, cap = 1e9) { const L = this.L;
    // Ridges on both sides, snow above and bare rock where it is steep
    const h2 = (x, y) => { const f = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b; }, ridge = (x, y) => { let v = 0, a = 1, w = 0; for (let o = 0; o < 5; o++) { v += a * (1 - Math.abs(h2(x, y) * 2 - 1)); w += a; a *= .5; x = x * 2.03 + 5; y = y * 2.03 + 9; } return v / w; };
    for (const side of [-1, 1, 2, 3]) { const g = new THREE.PlaneGeometry(1500, 420, 110, 30).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3), uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), d = p.getZ(i) + 210, r = Math.min(1, d / 150); p.setY(i, r * r * (3 - 2 * r) * (24 + Math.min(cap, height * ridge(x * .0062 + side * 7, d * .0062) ** 2.6 * Math.min(1, d / 260))) + Math.min(d, 60) * .2); uv.setXY(i, x * .03, d * .03); } g.computeVertexNormals(); const N = g.attributes.normal; for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (N.getY(i) - .62) * 5)); c.set(steep.map((v, j) => v + (flat[j] - v) * k), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      if (side === -1) g.rotateY(Math.PI).translate(L / 2, 0, -270); else if (side === 1) g.translate(L / 2, 0, 270); else g.rotateY(side === 2 ? Math.PI / 2 : -Math.PI / 2).translate(side === 2 ? L + 420 : -200, 0, 0); const m = new THREE.Mesh(g, mat); m.receiveShadow = false; this.scene.add(m); }
  }
  scenery_pass(K) {
    const L = this.L; for (let i = 0; i < 300; i++) { const s = i % 2 ? 1 : -1, d = rnd() ** 1.4, z = s * (43.5 + d * 62); this.pines.push([-60 + rnd() * 350, z, 1 + rnd() * .75, Math.max(0, d * 62 - 14) * .22]); } for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, z = s * (6 + rnd() * 38); this.pines.push([i % 4 < 2 ? -4 - rnd() * 50 : L + 5 + rnd() * 45, z, 1 + rnd() * .7]); }
    this.ridges(this.mats.snow, [.2, .215, .25], [1, 1, 1], 210);
    for (const [x, z, w, d] of [[-14, 14, 8, 7], [128, 52, 10, 8], [150, -53, 9, 8], [232, -18, 9, 8], [168, 50, 8, 7]]) { const list = []; building(list, x, z, w, d, 2.9, .14, 'wood', { look: 'log', roof: 'gable' }); for (const b of list) this[b.look](b, K); }
    for (let x = 10; x < L + 60; x += 26) { K.wood.tube(x, 4, 7.6, .13, 8, 0x5f5247, 'y', .1, 8).box(x, 7.4, 7.6, .1, .12, 1.7, 0x5f5247); for (const s of [-.7, .7]) K.paint.box(x + 13, 7.45, 7.6 + s, 26, .022, .022, 0x1a1b1c); }
  }

  // ---- Everything beyond reach -----------------------------------------------------
  scenery_rail(K) {
    const live = new Set(['30,-16', '74,-16', '110,21', '150,-9', '176,18']); for (const [x, z, tx, tz] of [[30, -16, 38, -20], [74, -16, 80, -21], [150, -9, 158, 2], [110, 21, 100, 18], [176, 18, 166, 8], [52, 21, 50, 14], [126, -32, 126, -20], [10, 21, 14, 10], [190, -8, 180, 0]]) { K.paint.tube(x, 5, z, .14, 10, 0x6d6f6c, 'y', .08).box(x, 10, z, .3, .3, 1.9, 0x3b3d3e); for (const o of [-.6, .6]) this.lamp(K, x, 9.8, z + o, tx, tz, o > 0 && live.has(x + ',' + z)); }
    for (let x = 14; x < this.L; x += 26) { for (const z of [-9, 7]) K.paint.box(x, 3.7, z, .26, 7.4, .26, 0x5d6360); K.paint.box(x, 7.3, -1, .2, .3, 17, 0x5d6360).box(x, 6.7, -1, .1, .1, 17, 0x5d6360); for (const z of TRACKS.slice(0, 4)) K.paint.tube(x, 6.9, z, .06, .7, 0x7a4a30); } for (const z of TRACKS.slice(0, 4)) K.paint.box(this.L / 2, 6.5, z, this.L, .025, .025, 0x1a1b1c);
    const win = (x, y, z, w) => { if (rnd() < .3) K.lit.box(x, y, z, w, 1.1, .2, [0xffc27a, 0xffd9a8, 0xbfd4e8][Math.floor(rnd() * 3)]); };
    for (let i = 0; i < 40; i++) { const side = i % 2 ? 1 : -1, x = -70 + i * 9 + rnd() * 6, h = 7 + rnd() * 20, z = side * (58 + rnd() * 50), w = 9 + rnd() * 11; K.paint.box(x, h / 2, z, w, h, 10, 0x8f8a83, .12); for (let f = 2.4; f < h - 1; f += 3) for (let q = -w / 2 + 1.4; q < w / 2 - 1; q += 2.4) win(x + q, f, z - side * 5.05, 1.2); }
    for (const [x, z, h] of [[230, -44, 46], [246, -38, 46], [262, 30, 38], [-40, 60, 40]]) { K.paint.tube(x, h / 2, z, 3.2, h, 0x8f8a83, 'y', 2.1, 20); K.lit.box(x, h + .2, z, .5, .5, .5, 0xff2a18); } for (const [x, z] of [[-34, 0], [this.L + 40, 6]]) K.paint.box(x, 6, z, 30, 12, 50, 0x7d7a75, .12);
    for (let i = 0; i < 22; i++) K.earth.add(new THREE.SphereGeometry(1, 18, 10).scale(110 + rnd() * 80, 24 + rnd() * 40, 60).translate(-420 + i * 55, -8, (i % 2 ? 1 : -1) * (300 + rnd() * 120)), 0x4a4d4a);
    for (const [x, z, c] of [[34, -31, 0x2f5d62], [34.7, -31.2, 0x8a3b26], [60, -24, 0x54606a], [100, 21, 0x8a3b26], [100.7, 21.2, 0x9a7a2c], [140, -30, 0x2f5d62], [156, 20, 0x8a3b26]]) { K.metal.tube(x, .45, z, .29, .88, c, 'y', .29, 18); for (const y of [.3, .6]) K.metal.tube(x, y, z, .3, .03, shade(c, .7), 'y', .3, 18); }
    for (const [x, z] of [[24, -14.4], [64, 1.2], [118, -15], [138, 1]]) { K.paint.tube(x, 2.2, z, .07, 4.4, 0x55585a).box(x, 4.2, z, .3, .9, .3, 0x17181a); K.lit.box(x - .17, 4.4, z, .04, .16, .16, 0xff3018); }
  }
  scenery_port(K) {
    const LENGTH = this.L;
    const Y = 0xb98a2f, crane = (x, z) => { const k = new Kit(), H = 34; for (const a of [-7, 7]) for (const s of [-1, 1]) k.box(a, H / 2, s * 8, 1.1, H, 1.1, Y, .3); for (const s of [-1, 1]) k.box(0, 10, s * 8, 15, 1.1, 1, Y, .3).box(0, H, s * 8, 15, 1.3, 1, Y, .3); for (const a of [-7, 7]) k.box(a, H, 0, 1.1, 1.3, 17, Y, .3).box(a, 2, 0, 1.4, 1.4, 17, 0x3a3c3e, .3); for (const a of [-2, 2]) k.box(a, H + 3, -14, .9, 1.4, 74, Y, .3); k.box(0, H + 9, 0, .8, 14, .8, Y, .3).box(0, H + 5, 12, 6, 5, 9, 0xcfc8ba, .3); for (let i = 0; i < 12; i++) k.box(0, H + 3, -48 + i * 6, 4, .5, .4, Y, .3); for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(.12, .12, 38, 6); g.rotateX(s * 1.2); g.translate(0, H + 10, s * 17); k.add(g, 0x333333); } this.merge(K.paint, k.done().translate(x, 0, z)); };
    crane(36, -56); crane(98, -58); crane(196, -55); crane(-60, -56);
    // Cargo ship with its deck stacked
    const s = new Kit(), S = [0x8a3b26, 0x2f5d62, 0x9a7a2c, 0x54606a, 0x35506b, 0x7b3024, 0x8d8577]; s.side([[98, 13], [-92, 11], [-96, 4], [-90, -3], [80, -3], [88, 4]], 28, 0x23303a, .1).side([[88, -1], [-92, -1], [-90, -3], [80, -3]], 28.4, 0x6a2a22, .05).box(0, 24, 78, 26, 26, 14, 0xd9d3c6, .2).box(0, 38, 76, 30, 3.4, 9, 0xcfc8ba, .2).box(0, 38.2, 71.4, 28, 1.6, .3, 0x10161b).tube(5, 42, 84, 3, 10, 0x9b3b2a); for (let i = 0; i < 11; i++) for (let j = 0; j < 9; j++) { const n = 2 + Math.floor(rnd() * 4); for (let h = 0; h < n; h++) s.box(-11 + j * 2.75, 13.2 + h * 2.6, -78 + i * 13, 2.5, 2.5, 12, shade(S[Math.floor(rnd() * 7)], 1.2), .3); } this.merge(K.paint, s.done().rotateY(Math.PI / 2).translate(70, 0, -128));
    // Town and silos inland
    for (let i = 0; i < 46; i++) { const x = -90 + i * 8 + rnd() * 5, h = 5 + rnd() * 15, z = 54 + rnd() * 50, w = 8 + rnd() * 12; K.paint.box(x, h / 2, z, w, h, 9 + rnd() * 10, [0xb9ab96, 0xa39b8f, 0xc7b49a, 0x8f8a83][i % 4], .12); for (let f = 2.2; f < h - 1; f += 3) K.paint.box(x, f, z - 9.6, w * .84, 1, .3, 0x20262b); } for (let i = 0; i < 5; i++) K.paint.tube(146 + i * 11, 11, 66, 5, 22, 0xc9c2b2, 'y', 5, 26).tube(146 + i * 11, 23, 66, 5, 2.5, 0xb5ae9f, 'y', .6, 26);
    for (let i = 0; i < 18; i++) K.earth.add(new THREE.SphereGeometry(1, 18, 10).scale(120 + rnd() * 90, 26 + rnd() * 44, 60).translate(-420 + i * 65, -8, 330 + rnd() * 130), 0x8a8478);
    for (const [x, z] of [[-60, 0], [LENGTH + 46, 14], [LENGTH + 70, -20]]) K.paint.box(x, 7, z, 30, 14, 34, 0xa99d8b, .12);
    // Floodlight masts, cable reels, oil drums, pallets
    for (const [x, z] of [[2, 38], [62, 38], [98, 37], [140, 38], [178, 38], [40, -37], [96, -36.4], [140, -37]]) { K.paint.tube(x, 6, z, .13, 12, 0x6d6f6c, 'y', .07).box(x, 12, z, .3, .4, 2.4, 0x3b3d3e); for (const o of [-.8, 0, .8]) this.lamp(K, x, 11.75, z + o); }
    for (const [x, z, c] of [[38, -36.6, 0x2f5d62], [38.7, -36.4, 0x8a3b26], [38.2, -35.9, 0x8a3b26], [88, 38.6, 0x9a7a2c], [88.8, 38.9, 0x2f5d62], [133, 32.8, 0x8a3b26], [133.7, 32.5, 0x54606a]]) { K.metal.tube(x, .45, z, .29, .88, c, 'y', .29, 18); for (const y of [.3, .6]) K.metal.tube(x, y, z, .3, .03, shade(c, .7), 'y', .3, 18); }
  }
  sea() { const g = new THREE.PlaneGeometry(1800, 700); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 150, uv.getY(i) * 58); const m = new THREE.Mesh(g, this.mats.water); m.position.set(90, -2, -this.H - 350.2); m.receiveShadow = true; this.scene.add(m); }

  // ---- Loose objects follow the physics engine ---------------------------------------
  crates(sim) { for (const o of sim.loose) this.addLoose(o); }
  addLoose(o) {
    const [x, y, z] = o.half.map((v) => v * 2), k = new Kit(); if (o.box.look === 'crate') { k.box(0, 0, 0, x - .05, y - .05, z - .05, 0xc9b89c, .9); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (x / 2 - .05), b * (y / 2 - .05), 0, .1, .1, z, 0xa8957a, .9).box(0, a * (y / 2 - .05), b * (z / 2 - .05), x, .1, .1, 0xa8957a, .9).box(a * (x / 2 - .05), 0, b * (z / 2 - .05), .1, y, .1, 0xa8957a, .9); } else k.box(0, 0, 0, x, y, z, 0x2b2a27);
    const m = k.mesh(this.mats[o.box.look === 'crate' ? 'wood' : 'metal']); this.scene.add(m); this.loose.set(o, m);
  }
  update(dt, sim) {
    for (const v of sim.vehicles) { if (!this.vehicles.has(v)) this.vehicles.set(v, new VehicleView(this.scene, this.mats.metal, v)); this.vehicles.get(v).update(dt); } for (const [v, q] of this.vehicles) if (!sim.vehicles.includes(v)) { q.dispose(); this.vehicles.delete(v); } if (this.flakeMesh) this.flakeMesh.material.uniforms.t.value = this.time; if ((this.roofT = (this.roofT || 0) - dt) <= 0) { this.roofT = .15; const e = sim.player.eye, m = this.flakeMesh || this.rainMesh; const open = clearLine(sim.solid, e, { x: e.x, y: e.y + 9, z: e.z }); if (m) m.visible = open; this.roofed = !open; } // no weather indoors
    if (this.op.indoor) { this.inside += ((this.roofed ? 1 : 0) - this.inside) * Math.min(1, dt * 2.5); this.hemi.intensity = this.env.fill * (1 - .35 * this.inside); this.scene.environmentIntensity = this.env.env * (1 - .4 * this.inside); }
    this.time += dt; if (this.dish) this.dish.rotation.y += dt * .7; this.mats.water.normalMap.offset.set(this.time * .012, this.time * .02);
    if (this.rainMesh) { const u = this.skyMesh.material.uniforms; this.rainMesh.material.uniforms.t.value = u.t.value = this.time; this.rainMesh.material.uniforms.lit.value = this.lampsOut ? .5 : 1; u.flash.value *= Math.exp(-dt * 7); if ((this.storm -= dt) < 0) { this.storm = Math.random() < .35 ? .16 : 11 + Math.random() * 20; u.flash.value = .5 + Math.random() * .5; this.thunder = true; } this.sun.intensity = this.env.power + u.flash.value * 5; }
    if (sim.wreck && this.targetView) { this.targetView.removeFromParent(); this.targetView = this.dish = null; for (const o of sim.wreck) this.addLoose(o); }
    for (const [o, m] of this.loose) { m.position.copy(o.body.position); m.quaternion.copy(o.body.quaternion); }
  }
}
/** UH-60 style transport for the extraction. */
export function helicopter(mat) {
  const G = 0x3b3f36, D = 0x1a1c1b, k = new Kit(); k.side([[5.2, 1], [4.9, 1.75], [3.9, 2.5], [2.6, 2.85], [-2.6, 2.85], [-3.4, 2.5], [-9.2, 2.15], [-9.2, 1.7], [-3.6, .85], [-2.8, .55], [4.2, .5]], 2.3, G, .16).side([[4.75, 1.7], [3.85, 2.4], [2.9, 2.55], [2.9, 1.55], [4.7, 1.45]], 2.62, 0x0b1013, .02).side([[2.2, 3.5], [1.6, 3.7], [-1.6, 3.6], [-2.8, 2.8], [2.6, 2.8]], 1.5, G, .1).side([[-8.4, 1.8], [-9.6, 4.6], [-10.4, 4.6], [-9.8, 1.7]], .22, G, .03).box(0, 2, 9.5, 4.2, .1, .9, G).tube(0, 3.9, 0, .16, .7, D);
  for (const s of [-1, 1]) k.box(s * 1.32, 1.65, .4, .06, 1.6, 1.9, 0x0a0c0c).tube(s * 1.35, .38, -2.6, .38, .26, 0x111111, 'x', .38, 16).tube(s * .85, 3.1, .5, .38, 2.4, D, 'z'); k.tube(0, .3, 7.8, .28, .2, 0x111111, 'x');
  const g = new THREE.Group(), body = k.mesh(mat); g.add(body); const r = new Kit(); for (let i = 0; i < 4; i++) r.box(0, 0, 0, .01, .01, .01, D).add(new THREE.BoxGeometry(8, .05, .5).translate(4.1, 0, 0).rotateY(i * Math.PI / 2), D); g.rotor = r.mesh(mat); g.rotor.position.y = 4.25; const t = new Kit(); for (let i = 0; i < 4; i++) t.add(new THREE.BoxGeometry(.05, 1.5, .22).translate(0, .75, 0).rotateX(i * Math.PI / 2), D); g.tail = t.mesh(mat); g.tail.position.set(.35, 4.3, 10); g.add(g.rotor, g.tail); return g;
}
Object.assign(World.prototype, SITE);
