// Dresses the layout: every collision box gets a believable object, plus the harbour beyond the walls.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Kit } from './build.js';
import { makeMaterials } from './textures.js';
import { EXIT, HALF, LENGTH } from '../layout.js';

export const SUN = new THREE.Vector3(-.66, .36, -.66).normalize();
const rnd = (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();

export class Port {
  constructor(renderer, scene, sim) {
    this.scene = scene; this.mats = makeMaterials(); this.loose = new Map(); this.time = 0; const K = this.kits = {}; for (const k in this.mats) K[k] = new Kit();
    this.sky(renderer); this.bags = []; for (const b of sim.boxes) if (!b.loose) (this[b.look] || this.plain).call(this, b, K); this.scenery(K);
    for (const k in K) if (K[k].list.length) { const m = K[k].mesh(this.mats[k]); if (k === 'asphalt' || k === 'earth') m.castShadow = false; m.matrixAutoUpdate = false; scene.add(m); } this.sandbags(); this.sea(); this.crates(sim); this.lights();
  }
  sky(renderer) {
    const sky = new Sky(); sky.scale.setScalar(4000); Object.assign(sky.material.uniforms.turbidity, { value: 9 }); sky.material.uniforms.rayleigh.value = 2.3; sky.material.uniforms.mieCoefficient.value = .006; sky.material.uniforms.mieDirectionalG.value = .82; sky.material.uniforms.sunPosition.value.copy(SUN);
    // The stock sky is far brighter than the scene; scale it and lay thin cloud over it
    sky.material.fragmentShader = sky.material.fragmentShader.replace('void main() {', 'float ch(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(ch(i), ch(i+vec2(1,0)), f.x), mix(ch(i+vec2(0,1)), ch(i+vec2(1,1)), f.x), f.y); } float cf(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * cn(p); p = p * 2.03 + 7.1; a *= .5; } return v; }\nvoid main() {')
      .replace(/gl_FragColor = vec4\( (\w+), 1\.0 \);/, 'vec3 cd = normalize(vWorldPosition - cameraPosition); vec3 cc = $1; if (cd.y > .01) { vec2 q = cd.xz / (cd.y + .12) * 1.3; float c = smoothstep(.46, .82, cf(q + cf(q * 1.7) * .5)); float s = pow(max(0., dot(cd, normalize(vSunDirection))), 6.); cc = mix(cc, vec3(.62, .52, .46) + vec3(.9, .55, .3) * s, c * .62 * smoothstep(.01, .16, cd.y)); } gl_FragColor = vec4(cc, 1.0);');
    sky.material.toneMapped = true; const env = new THREE.Scene(); env.add(sky); const pm = new THREE.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(env, .02, 1, 6000).texture; this.scene.environmentIntensity = .7; pm.dispose(); this.scene.add(sky); this.skyMesh = sky;
    this.scene.fog = new THREE.FogExp2(0xcdb294, .0046);
  }
  lights() {
    const s = this.sun = new THREE.DirectionalLight(0xffc48a, 6.6); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); const c = s.shadow.camera; c.left = c.bottom = -38; c.right = c.top = 38; c.near = 1; c.far = 160; s.shadow.bias = -.0004; s.shadow.normalBias = .035; this.scene.add(s, s.target);
    this.scene.add(new THREE.HemisphereLight(0xc4c8d4, 0x7a644c, .5));
  }
  follow(p, yaw) { // shadows cover the area in view, snapped to whole texels so edges do not crawl
    const t = this.sun.target.position, g = 76 / 2048 * 4; t.set(Math.round((p.x + Math.cos(yaw) * 22) / g) * g, 0, Math.round((p.z + Math.sin(yaw) * 22) / g) * g); this.sun.position.copy(t).addScaledVector(SUN, 80);
  }

  // ---- One method per look ------------------------------------------------------
  plain(b, K) { const k = { concrete: 'concrete', wood: 'wood', tin: 'container', steel: 'metal', earth: 'earth' }[b.s]; K[k].box(b.x, b.y + b.sy / 2, b.z, b.sx, b.sy, b.sz, b.tint ? shade(b.tint, 1.4) : b.s === 'concrete' ? 0xf1e6d2 : 0xffffff, k === 'wood' ? .45 : k === 'container' ? .4 : .33); }
  none() {}
  ground(b, K) {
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
  radar(b) {
    const G = 0x565c48, D = 0x2a2d28, base = new Kit(), top = new Kit(); base.box(0, .75, 0, 5, .3, 2.6, D).box(-1.1, 1.55, 0, 2.5, 1.3, 2.7, G).box(1.4, 1.2, 0, 1.9, .6, 2.4, G).tube(1.3, 2.4, 0, .32, 2, G).box(-1.1, 2.24, 0, 2.3, .08, 2.5, D); for (const x of [-1.7, 1.7]) for (const s of [-1, 1]) base.tube(x, .5, s * 1.15, .5, .32, 0x151515, 'z', .5, 18); for (const x of [-2.3, 2.3]) for (const s of [-1, 1]) base.box(x, .4, s * 1.42, .12, .8, .12, D).box(x, .04, s * 1.42, .5, .08, .5, D); for (let i = 0; i < 5; i++) base.box(-2.36, 1.2 + i * .17, .3, .03, .06, 1.4, D);
    top.box(0, 0, 0, .3, 2.7, 6, G, 1).box(-.5, 0, 0, .5, 1.2, 1.4, D); for (let i = 0; i < 9; i++) top.box(.18, -1.2 + i * .3, 0, .05, .06, 5.8, 0x8d917c); for (let i = 0; i < 13; i++) top.box(.2, 0, -2.8 + i * .467, .04, 2.6, .05, 0x767a68); const g = this.radarView = new THREE.Group(), m = this.mats.metal, a = base.mesh(m), t = this.dish = top.mesh(m); t.position.set(1.3, 4.6, 0); t.rotation.order = 'YXZ'; g.add(a, t); g.position.set(b.x, 0, b.z); this.scene.add(g);
  }

  // ---- Everything beyond reach -----------------------------------------------------
  scenery(K) {
    const Y = 0xb98a2f, crane = (x, z) => { const k = new Kit(), H = 34; for (const a of [-7, 7]) for (const s of [-1, 1]) k.box(a, H / 2, s * 8, 1.1, H, 1.1, Y, .3); for (const s of [-1, 1]) k.box(0, 10, s * 8, 15, 1.1, 1, Y, .3).box(0, H, s * 8, 15, 1.3, 1, Y, .3); for (const a of [-7, 7]) k.box(a, H, 0, 1.1, 1.3, 17, Y, .3).box(a, 2, 0, 1.4, 1.4, 17, 0x3a3c3e, .3); for (const a of [-2, 2]) k.box(a, H + 3, -14, .9, 1.4, 74, Y, .3); k.box(0, H + 9, 0, .8, 14, .8, Y, .3).box(0, H + 5, 12, 6, 5, 9, 0xcfc8ba, .3); for (let i = 0; i < 12; i++) k.box(0, H + 3, -48 + i * 6, 4, .5, .4, Y, .3); for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(.12, .12, 38, 6); g.rotateX(s * 1.2); g.translate(0, H + 10, s * 17); k.add(g, 0x333333); } this.merge(K.paint, k.done().translate(x, 0, z)); };
    crane(36, -56); crane(98, -58); crane(196, -55); crane(-60, -56);
    // Cargo ship with its deck stacked
    const s = new Kit(), S = [0x8a3b26, 0x2f5d62, 0x9a7a2c, 0x54606a, 0x35506b, 0x7b3024, 0x8d8577]; s.side([[98, 13], [-92, 11], [-96, 4], [-90, -3], [80, -3], [88, 4]], 28, 0x23303a, .1).side([[88, -1], [-92, -1], [-90, -3], [80, -3]], 28.4, 0x6a2a22, .05).box(0, 24, 78, 26, 26, 14, 0xd9d3c6, .2).box(0, 38, 76, 30, 3.4, 9, 0xcfc8ba, .2).box(0, 38.2, 71.4, 28, 1.6, .3, 0x10161b).tube(5, 42, 84, 3, 10, 0x9b3b2a); for (let i = 0; i < 11; i++) for (let j = 0; j < 9; j++) { const n = 2 + Math.floor(rnd() * 4); for (let h = 0; h < n; h++) s.box(-11 + j * 2.75, 13.2 + h * 2.6, -78 + i * 13, 2.5, 2.5, 12, shade(S[Math.floor(rnd() * 7)], 1.2), .3); } this.merge(K.paint, s.done().rotateY(Math.PI / 2).translate(70, 0, -128));
    // Town and silos inland
    for (let i = 0; i < 46; i++) { const x = -90 + i * 8 + rnd() * 5, h = 5 + rnd() * 15, z = 54 + rnd() * 50, w = 8 + rnd() * 12; K.concrete.box(x, h / 2, z, w, h, 9 + rnd() * 10, [0xb9ab96, 0xa39b8f, 0xc7b49a, 0x8f8a83][i % 4], .12); for (let f = 2.2; f < h - 1; f += 3) K.paint.box(x, f, z - 9.6, w * .84, 1, .3, 0x20262b); } for (let i = 0; i < 5; i++) K.paint.tube(146 + i * 11, 11, 66, 5, 22, 0xc9c2b2, 'y', 5, 26).tube(146 + i * 11, 23, 66, 5, 2.5, 0xb5ae9f, 'y', .6, 26);
    for (let i = 0; i < 18; i++) K.earth.add(new THREE.SphereGeometry(1, 18, 10).scale(120 + rnd() * 90, 26 + rnd() * 44, 60).translate(-420 + i * 65, -8, 330 + rnd() * 130), 0x8a8478);
    for (const [x, z] of [[-60, 0], [LENGTH + 46, 14], [LENGTH + 70, -20]]) K.concrete.box(x, 7, z, 30, 14, 34, 0xa99d8b, .12);
    // Floodlight masts, cable reels, oil drums, pallets
    for (const [x, z] of [[2, 38], [62, 38], [98, 37], [140, 38], [178, 38], [40, -37], [96, -36.4], [140, -37]]) { K.paint.tube(x, 6, z, .13, 12, 0x6d6f6c, 'y', .07).box(x, 12, z, .3, .4, 2.4, 0x3b3d3e); for (const o of [-.8, 0, .8]) K.metal.box(x + (x < 90 ? .2 : -.2), 11.9, z + o, .25, .4, .5, 0xe8e0c8); }
    for (const [x, z, c] of [[38, -36.6, 0x2f5d62], [38.7, -36.4, 0x8a3b26], [38.2, -35.9, 0x8a3b26], [88, 38.6, 0x9a7a2c], [88.8, 38.9, 0x2f5d62], [133, 32.8, 0x8a3b26], [133.7, 32.5, 0x54606a]]) { K.metal.tube(x, .45, z, .29, .88, c, 'y', .29, 18); for (const y of [.3, .6]) K.metal.tube(x, y, z, .3, .03, shade(c, .7), 'y', .3, 18); }
  }
  sea() { const g = new THREE.PlaneGeometry(1800, 700); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 150, uv.getY(i) * 58); const m = new THREE.Mesh(g, this.mats.water); m.position.set(90, -2, -HALF - 350.2); m.receiveShadow = true; this.scene.add(m); }

  // ---- Loose objects follow the physics engine ---------------------------------------
  crates(sim) { for (const o of sim.loose) this.addLoose(o); }
  addLoose(o) {
    const [x, y, z] = o.half.map((v) => v * 2), k = new Kit(); if (o.box.look === 'crate') { k.box(0, 0, 0, x - .05, y - .05, z - .05, 0xc9b89c, .9); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (x / 2 - .05), b * (y / 2 - .05), 0, .1, .1, z, 0xa8957a, .9).box(0, a * (y / 2 - .05), b * (z / 2 - .05), x, .1, .1, 0xa8957a, .9).box(a * (x / 2 - .05), 0, b * (z / 2 - .05), .1, y, .1, 0xa8957a, .9); } else k.box(0, 0, 0, x, y, z, 0x2b2a27);
    const m = k.mesh(this.mats[o.box.look === 'crate' ? 'wood' : 'metal']); this.scene.add(m); this.loose.set(o, m);
  }
  update(dt, sim) {
    this.time += dt; if (this.dish) this.dish.rotation.y += dt * .7; this.mats.water.normalMap.offset.set(this.time * .012, this.time * .02);
    if (sim.wreck && this.radarView) { this.radarView.removeFromParent(); this.radarView = this.dish = null; for (const o of sim.wreck) this.addLoose(o); }
    for (const [o, m] of this.loose) { m.position.copy(o.body.position); m.quaternion.copy(o.body.quaternion); }
  }
}
/** UH-60 style transport for the extraction. */
export function helicopter(mat) {
  const G = 0x3b3f36, D = 0x1a1c1b, k = new Kit(); k.side([[5.2, 1], [4.9, 1.75], [3.9, 2.5], [2.6, 2.85], [-2.6, 2.85], [-3.4, 2.5], [-9.2, 2.15], [-9.2, 1.7], [-3.6, .85], [-2.8, .55], [4.2, .5]], 2.3, G, .16).side([[4.75, 1.7], [3.85, 2.4], [2.9, 2.55], [2.9, 1.55], [4.7, 1.45]], 2.62, 0x0b1013, .02).side([[2.2, 3.5], [1.6, 3.7], [-1.6, 3.6], [-2.8, 2.8], [2.6, 2.8]], 1.5, G, .1).side([[-8.4, 1.8], [-9.6, 4.6], [-10.4, 4.6], [-9.8, 1.7]], .22, G, .03).box(0, 2, 9.5, 4.2, .1, .9, G).tube(0, 3.9, 0, .16, .7, D);
  for (const s of [-1, 1]) k.box(s * 1.32, 1.65, .4, .06, 1.6, 1.9, 0x0a0c0c).tube(s * 1.35, .38, -2.6, .38, .26, 0x111111, 'x', .38, 16).tube(s * .85, 3.1, .5, .38, 2.4, D, 'z'); k.tube(0, .3, 7.8, .28, .2, 0x111111, 'x');
  const g = new THREE.Group(), body = k.mesh(mat); g.add(body); const r = new Kit(); for (let i = 0; i < 4; i++) r.box(0, 0, 0, .01, .01, .01, D).add(new THREE.BoxGeometry(8, .05, .5).translate(4.1, 0, 0).rotateY(i * Math.PI / 2), D); g.rotor = r.mesh(mat); g.rotor.position.y = 4.25; const t = new Kit(); for (let i = 0; i < 4; i++) t.add(new THREE.BoxGeometry(.05, 1.5, .22).translate(0, .75, 0).rotateX(i * Math.PI / 2), D); g.tail = t.mesh(mat); g.tail.position.set(.35, 4.3, 10); g.add(g.rotor, g.tail); return g;
}
