import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITIES, rng } from './cities.js';
import { U, LAMP_GAP, HOUSE_X, HIGHWAY_X, DOCK_X, facadeMaterial, roadMaterial, pavementMaterial, partMaterial, weave } from './materials.js';
import * as M from './models.js';

const tmp = new THREE.Object3D(), col = new THREE.Color();

/** Collects transforms, then becomes one draw call. */
class Batch {
  constructor(geo, mat, { colors = true, shadow = true, info = 0, name = 'aInfo' } = {}) { Object.assign(this, { geo, mat, colors, shadow, info, name, items: [] }); }
  add(x, y, z, sx, sy, sz, ry = 0, color = 0xffffff, info = null, rx = 0, rz = 0) { this.items.push({ x, y, z, sx, sy, sz, ry, rx, rz, color, info }); }
  build(parent) {
    if (!this.items.length) return null;
    const geo = this.info ? this.geo.clone() : this.geo, mesh = new THREE.InstancedMesh(geo, this.mat, this.items.length), extra = this.info ? new Float32Array(this.items.length * this.info) : null;
    this.items.forEach((o, i) => {
      tmp.position.set(o.x, o.y, o.z); tmp.rotation.set(o.rx, o.ry, o.rz); tmp.scale.set(o.sx, o.sy, o.sz); tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      if (this.colors) mesh.setColorAt(i, col.set(o.color));
      if (extra && o.info) extra.set(o.info, i * this.info);
    });
    if (extra) geo.setAttribute(this.name, new THREE.InstancedBufferAttribute(extra, this.info));
    mesh.castShadow = mesh.receiveShadow = this.shadow; mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }
}

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
let shared = null;

function kit() {
  if (shared) return shared;
  const plain = (key, props, extra) => weave(new THREE.MeshStandardMaterial(props), key, extra);
  shared = {
    facade: facadeMaterial(), avenue: roadMaterial(0), side: roadMaterial(1), highway: roadMaterial(2), pave: pavementMaterial(),
    car: partMaterial('car', M.CAR_KINDS), walker: partMaterial('walker', M.WALKER_KINDS, { vHead: 'attribute vec2 aGait;', vMain: M.WALKER_SWING, lampGain: '1.6' }),
    tree: partMaterial('tree', M.TREE_KINDS), furniture: partMaterial('furn', M.FURNITURE_KINDS),
    metal: plain('metal', { color: 0x8b9095, roughness: 0.45, metalness: 0.7 }), matte: plain('matte', { roughness: 0.9 }),
    cars: M.buildCars(), palm: M.buildPalm(), leaf: M.buildTree(), lamp: M.buildLamp(), signal: M.buildSignal(), walkerGeo: M.buildWalker(), armedGeo: M.buildWalker(true)
  };
  shared.tree.side = THREE.DoubleSide;
  return shared;
}

// ---- Signs ---------------------------------------------------------------

const HUES = ['#ff3b6b', '#ffb03b', '#4de1ff', '#ff6a2b', '#8dff6a', '#c86bff', '#fff0c8'];
function signTexture(text, { hue, vertical, box }) {
  const c = document.createElement('canvas'), n = text.length;
  c.width = vertical ? 160 : Math.max(256, n * 74 + 80); c.height = vertical ? n * 118 + 70 : 190;
  const g = c.getContext('2d');
  g.fillStyle = box ? hue : '#07080a'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = box ? '#141414' : hue; g.lineWidth = 7; g.strokeRect(13, 13, c.width - 26, c.height - 26);
  g.font = `700 ${vertical ? 108 : 116}px "Barlow Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const draw = (t, x, y) => {
    if (box) { g.fillStyle = '#121212'; g.fillText(t, x, y, c.width - 50); return; }
    g.shadowColor = hue; g.shadowBlur = 24; g.strokeStyle = hue; g.lineWidth = 9; g.strokeText(t, x, y, c.width - 50);
    g.shadowBlur = 0; g.fillStyle = '#fff6ea'; g.fillText(t, x, y, c.width - 50);
  };
  if (vertical) [...text].forEach((ch, i) => draw(ch, c.width / 2, 35 + 59 + i * 118)); else draw(text, c.width / 2, c.height / 2 + 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { t, aspect: c.width / c.height };
}

const neonMats = new Set();
export function updateNeon(night, time) {
  neonMats.forEach((m) => { const f = m.userData.flicker && Math.sin(time * 31) * Math.sin(time * 7.3) > 0.72 ? 0.35 : 1; m.color.setScalar((0.55 + night * 1.5 * m.userData.gain) * f); });
}
function sign(parent, text, x, y, z, ry, size, opts) {
  const { t, aspect } = signTexture(text, opts), h = opts.vertical ? size : size / aspect, w = opts.vertical ? size * aspect : size;
  const m = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); m.userData = { gain: opts.gain || 1, flicker: opts.flicker }; neonMats.add(m);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.position.set(x, y, z); mesh.rotation.y = ry; parent.add(mesh);
  return mesh;
}

// ---- City ----------------------------------------------------------------

export function buildCity(name) {
  const cfg = CITIES[name] || CITIES['New York'], rand = rng(name), K = kit(), root = new THREE.Group();
  root.name = name;
  const pick = (a) => a[Math.floor(rand() * a.length)], R = (a, b) => a + rand() * (b - a);
  const blocks = new Batch(unitBox, K.facade, { info: 4 }), clutter = new Batch(unitBox, K.matte), tanks = new Batch(new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0), K.matte), cones = new Batch(new THREE.ConeGeometry(1, 1, 14).translate(0, 0.5, 0), K.matte);
  const beacons = [];
  const dim = cfg.dim || 1;
  U.uLamp.value.set(cfg.lamp); U.uNeon.value = cfg.neon || 1;

  const tower = (x, z, w, d, h, style, color, shop = 0) => {
    const occ = (0.55 + rand() * 0.5) * dim, seed = rand();
    blocks.add(x, 0, z, w, h, d, 0, color, [seed, style, occ, shop]);
    if (h > 70 && rand() < 0.75) { const k = R(0.55, 0.82), e = h * R(0.1, 0.3); blocks.add(x, h, z, w * k, e, d * k, 0, color, [seed, style, occ, 0]); h += e; w *= k; d *= k; }
    if (h > 110 && rand() < 0.5) { clutter.add(x, h, z, 0.7, R(12, 34), 0.7, 0, 0x777777); beacons.push([x, h + 26, z]); }
    // Parapet and rooftop plant
    clutter.add(x, h, z - d / 2 + 0.2, w, 0.7, 0.4, 0, color); clutter.add(x, h, z + d / 2 - 0.2, w, 0.7, 0.4, 0, color);
    clutter.add(x - w / 2 + 0.2, h, z, 0.4, 0.7, d, 0, color); clutter.add(x + w / 2 - 0.2, h, z, 0.4, 0.7, d, 0, color);
    for (let i = 0; i < 3; i++) clutter.add(x + R(-0.32, 0.32) * w, h, z + R(-0.32, 0.32) * d, R(1.5, 4), R(1, 2.8), R(1.5, 4), 0, 0x6c6e70);
    if (cfg.tanks && style === 0 && rand() < 0.5) { const tx = x + R(-0.25, 0.25) * w, tz = z + R(-0.25, 0.25) * d; tanks.add(tx, h + 2.4, tz, 1.7, 3.4, 1.7, 0, 0x4d3626); cones.add(tx, h + 5.8, tz, 1.9, 1.3, 1.9, 0, 0x33281f); [-1, 1].forEach((a) => [-1, 1].forEach((b) => clutter.add(tx + a, h, tz + b, 0.15, 2.5, 0.15, 0, 0x2b2b2b))); }
  };

  // Both sides of the avenue, thickening and rising towards downtown.
  const signs = [...cfg.signs];
  for (const side of [-1, 1]) {
    for (let bz = 90; bz > -690; bz -= 90) { // cross streets every 90 m, centred on multiples of 90 +/-45
      let z = bz - 9 - 3; const end = bz - 81;
      const down = THREE.MathUtils.smoothstep(-bz, 60, 520);
      while (z - 12 > end) {
        const w = Math.min(R(12, 24), z - end), d = R(16, 24), cz = z - w / 2;
        const h = Math.max(6.5, (R(8, 22) + cfg.tall * 0.42 * down * rand() ** 1.4) * (0.6 + cfg.density * 0.55));
        if (!(side < 0 && cz < 12 && cz > -14)) { // the club takes this lot
          tower(side * (17 + d / 2), cz, w - 0.25, d, h, pick(cfg.styles), pick(cfg.palette), 1);
          if (z > -230 && rand() < 0.5 && signs.length) {
            const text = signs.shift(), vertical = text.length < 9 && !text.includes(' ') && h > 13, hue = pick(HUES);
            if (vertical) sign(root, text, side * 15.6, Math.min(h - 2, 6 + text.length * 0.55), cz, 0, text.length * 1.15, { hue, vertical, gain: cfg.neon || 1, flicker: rand() < 0.3 });
            else sign(root, text, side * 15.4, 5.7, cz, 0, Math.min(4.2, text.length * 0.42 + 0.6), { hue, box: rand() < 0.3, gain: (cfg.neon || 1) * 0.8 });
          }
        }
        z -= w;
      }
      for (let row = 1; row < 4; row++) for (let k = 0; k < 3; k++) if (rand() < cfg.density + 0.25) {
        const h = R(10, 26) + cfg.tall * (0.2 + 0.4 * row / 3) * down * rand() ** 1.2;
        tower(side * (44 + row * 33 + R(-4, 4)), bz - 20 - k * 26, R(16, 24), R(16, 24), h, pick(cfg.styles), pick(cfg.palette));
      }
    }
  }
  for (let i = 0; i < 46 * (0.5 + cfg.density); i++) { // the core
    const a = rand(), x = (rand() < 0.5 ? -1 : 1) * R(42, 300) , z = R(-900, -470), h = cfg.tall * (0.25 + 0.75 * (1 - Math.abs(x) / 340) * a ** 0.8);
    tower(x, z, R(22, 40), R(22, 40), h, rand() < 0.55 ? 2 : pick(cfg.styles), pick(cfg.palette));
  }
  landmark(root, cfg, { blocks, clutter, tanks, cones, beacons, rand });

  // Ground
  const plane = (mat, w, d, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat); m.position.set(x, y, z); m.receiveShadow = true; root.add(m); return m; };
  const land = weave(new THREE.MeshStandardMaterial({ color: cfg.terrain === 'desert' ? 0x8a6f52 : 0x3c3d3c, roughness: 1 }), 'land', { fColor: 'diffuseColor.rgb *= .6 + .6 * fbm(vW.xz * .06);' });
  plane(land, 5200, 5200, 0, -0.25, -900);
  plane(K.avenue, 22, 1000, 0, 0, -380);
  for (const s of [-1, 1]) for (let z = 0; z > -800; z -= 90) plane(K.side, 58, 18.2, s * 40, -0.01, z);
  const kerb = new Batch(unitBox, K.pave, { colors: false });
  for (const s of [-1, 1]) for (let bz = 90; bz > -870; bz -= 90) kerb.add(s * 40, -0.02, bz - 45, 58, 0.18, 72, 0);
  kerb.build(root);

  // Street furniture and planting
  const lamps = new Batch(K.lamp, K.furniture, { colors: false }), trees = new Batch(cfg.tree === 'palm' ? K.palm : K.leaf, K.tree), signals = new Batch(K.signal, K.furniture, { colors: false });
  for (let i = -22; i < 4; i++) for (const s of [-1, 1]) {
    if (i || s > 0) lamps.add(s * 12.2, 0.15, i * LAMP_GAP, 1, 1, 1, s > 0 ? 0 : Math.PI);
    if (i > -7) lamps.add(DOCK_X + s * 9.3, 0, i * LAMP_GAP, 1, 1, 1, s > 0 ? 0 : Math.PI);
    if (i > -14 && rand() < 0.85) { const z = i * LAMP_GAP + 14 + R(-2, 2); if (Math.abs(((z + 45) % 90 + 90) % 90 - 45) > 13) { const k = R(0.85, 1.25); trees.add(s * (13 + R(0, 0.4)), 0.15, z, k, k, k, rand() * 6.3, cfg.tree === 'palm' ? pick([0x3d5a2c, 0x4a6530]) : pick([0x3e5526, 0x55682c, 0x6b6a2a, 0x37492a])); } }
  }
  for (let z = 0; z > -540; z -= 90) { signals.add(12.6, 0.15, z - 13.5, 1, 1, 1, 0); if (z < 0) signals.add(-12.6, 0.15, z + 13.5, 1, 1, 1, Math.PI); }

  if (cfg.tanks || cfg.steam) for (const s of [-1, 1]) for (let z = 40; z > -200; z -= 23) clutter.add(s * 12.6, 0.15, z, 0.5, 0.85, 0.5, 0, 0x7c2a20);

  club(root, K, clutter, cfg);
  houses(root, K, cfg, { blocks, lamps, trees, rand, R, pick, clutter });
  docks(root, K, { clutter, tanks, rand, R, pick, beacons });
  [blocks, clutter, tanks, cones, lamps, trees, signals].forEach((b) => b.build(root));
  terrain(root, cfg, rand);

  root.userData = { cfg, beacons };
  return root;
}

function landmark(root, cfg, { blocks, clutter, tanks, cones, beacons, rand }) {
  const K = kit(), Z = -560, info = (s, o = 0.8) => [rand(), s, o, 0];
  const glow = (color, gain = 1) => { const m = new THREE.MeshBasicMaterial({ color }); m.userData = { base: new THREE.Color(color), gain }; m.onBeforeRender = () => m.color.copy(m.userData.base).multiplyScalar(0.3 + U.uNight.value * 1.8 * gain); return m; };
  const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); root.add(m); return m; };
  const cyl = (a, b, h, n = 32) => new THREE.CylinderGeometry(a, b, h, n).translate(0, h / 2, 0);
  const glassy = weave(new THREE.MeshStandardMaterial({ color: 0x2c3a46, roughness: 0.12, metalness: 0.6 }), 'glassy', { fGlow: `{ float a = atan(vNw.x + 1e-5, vNw.z + 1e-5) * 9., f = floor(vW.y / 4.); vec2 id = vec2(floor(a * 1.4), f); totalEmissiveRadiance += vec3(1.,.86,.62) * step(h21(id), uLit * .7) * step(.25, fract(vW.y / 4.)) * step(.15, fract(a * 1.4)) * uNight * .8; }` });
  switch (cfg.landmark) {
    case 'empire': {
      const c = 0xb9ae9c; let y = 0;
      [[62, 46, 60], [46, 38, 90], [36, 30, 120], [24, 22, 34], [15, 15, 20]].forEach(([w, d, h]) => { blocks.add(-34, y, Z, w, h, d, 0, c, info(3, 0.6)); y += h; });
      mesh(cyl(3, 7, 26), glow(0xfff0d8, 0.8), -34, y, Z); mesh(cyl(0.4, 1.4, 60, 8), K.metal, -34, y + 26, Z); beacons.push([-34, y + 86, Z]); break;
    }
    case 'bundle': {
      [[0, 0, 330], [-22, 0, 330], [22, 0, 270], [0, 22, 270], [-22, 22, 200], [22, 22, 150], [0, -22, 270], [22, -22, 200], [-22, -22, 150]].forEach(([x, z, h]) => blocks.add(x + 40, 0, Z + z, 21.6, h, 21.6, 0, 0x2a2d31, info(2, 0.9)));
      [29, 40].forEach((x) => { mesh(cyl(0.7, 2, 70, 8), K.metal, x - 4, 330, Z); beacons.push([x - 4, 400, Z]); });
      mesh(new THREE.CylinderGeometry(24, 42, 260, 4).rotateY(Math.PI / 4).translate(0, 130, 0), glassy, -120, 0, Z - 90); break;
    }
    case 'crown': [[26, 90], [23, 90], [19, 60], [15, 24]].reduce((y, [r, h]) => { mesh(cyl(r, r, h, 24), glassy, -30, y, Z); mesh(cyl(r + 0.5, r + 0.5, 2, 24), glow(0xffffff, 0.6), -30, y + h - 1, Z); return y + h; }, 0); break;
    case 'steps': [[44, 40, 190], [40, 34, 225], [30, 28, 262]].forEach(([w, d, h]) => blocks.add(-36, 0, Z, w, h, d, 0, 0x35505c, info(2))); [[34, 160], [30, 200]].forEach(([w, h], i) => blocks.add(60 + i * 34, 0, Z - 40, w, h, w, 0, 0x8a5b48, info(3))); break;
    case 'rencen': { [[0, 0, 20, 220], [-34, -28, 15, 160], [34, -28, 15, 160], [-34, 28, 15, 160], [34, 28, 15, 160]].forEach(([x, z, r, h]) => mesh(cyl(r, r, h, 28), glassy, x - 10, 0, Z + z)); mesh(cyl(20.6, 20.6, 7, 28), glow(0x6fb7ff, 1), -10, 206, Z); break; }
    case 'lattice': { blocks.add(-30, 0, Z, 42, 240, 42, 0, 0x7a4a3a, info(3)); for (let i = 0; i < 9; i++) mesh(new THREE.CylinderGeometry(28 - i * 3, 29 - i * 3, 3.4, 4).rotateY(Math.PI / 4), glow(0xffb45c, 0.9), -30, 246 + i * 5.4, Z); mesh(cyl(0.5, 1.6, 34, 8), glow(0xffd9a0), -30, 290, Z); break; }
    case 'cityhall': { let y = 0; [[90, 80, 34], [26, 26, 70], [20, 20, 34]].forEach(([w, d, h]) => { blocks.add(0, y, Z + 60, w, h, d, 0, 0xc9bda6, info(3, 0.5)); y += h; }); mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.6, 24).rotateX(Math.PI / 2), glow(0xffe9a8, 1), 0, y - 13, Z + 70.4); mesh(cyl(5, 11, 26, 8), K.matte, 0, y, Z + 60); mesh(cyl(1, 1.6, 11, 8), K.matte, 0, y + 26, Z + 60); blocks.add(-70, 0, Z - 60, 40, 290, 40, 0, 0x60747f, info(2)); break; }
    case 'strip': {
      mesh(cyl(7, 15, 215, 16), K.matte, -46, 0, Z); mesh(cyl(27, 9, 18, 32), glassy, -46, 215, Z); mesh(cyl(28, 28, 5, 32), glow(0xff4fa0, 1.1), -46, 233, Z); mesh(cyl(0.6, 4, 70, 8), glow(0xffd27a), -46, 238, Z); beacons.push([-46, 310, Z]);
      const pyr = mesh(new THREE.ConeGeometry(70, 74, 4).rotateY(Math.PI / 4).translate(0, 37, 0), new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.08, metalness: 0.8 }), 118, 0, -330); pyr.userData.x = 1;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(34, 3, 900, 24, 1, true).translate(0, 450, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNight: U.uNight }, vertexShader: 'varying float h; void main(){ h = position.y / 900.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying float h; uniform float uNight; void main(){ gl_FragColor = vec4(vec3(.8,.9,1.) * uNight * .07 * pow(max(0., 1. - h), 3.), 1.); }' })); beam.position.set(118, 74, -330); root.add(beam);
      const wheel = new THREE.Group(); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(48, 1.1, 6, 64), glow(0xff5cc8, 1.2))); for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; const pod = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8), glow(i % 2 ? 0x7ad7ff : 0xffe08a, 0.9)); pod.position.set(Math.cos(a) * 48, Math.sin(a) * 48, 0); wheel.add(pod); } wheel.position.set(-92, 74, -230); root.add(wheel); root.userData.wheel = wheel; break;
    }
    case 'needle': {
      const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const a = i * 2.094, leg = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[15, 0], [6, 60], [3.4, 105], [8, 146]].map(([r, y]) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r))), 30, 1.3, 6), K.metal); g.add(leg); }
      const disc = (r1, r2, h, y, m) => { const d = new THREE.Mesh(cyl(r1, r2, h, 40), m); d.position.y = y; g.add(d); };
      disc(20, 10, 5, 146, K.metal); disc(21, 21, 2, 151, glow(0xffe6b8, 0.8)); disc(9, 20, 6, 153, K.metal); disc(0.3, 2.2, 32, 159, K.metal); g.position.set(-30, 0, -330); root.add(g); beacons.push([-30, 191, -330]); break;
    }
    case 'register': { blocks.add(-34, 0, Z, 56, 170, 34, 0, 0x7a4b3f, info(2)); mesh(new THREE.CylinderGeometry(28, 28, 34, 32, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), glassy, -34, 170, Z); blocks.add(44, 0, Z - 40, 34, 200, 34, 0, 0x7c8a94, info(2)); break; }
    case 'deco': { let y = 0; [[40, 34, 60], [26, 24, 50], [16, 16, 26]].forEach(([w, d, h]) => { blocks.add(-34, y, Z + 90, w, h, d, 0, 0xf4dcae, info(3)); y += h; }); mesh(cyl(4, 6, 12, 12), glow(0xffcf8a, 0.8), -34, y, Z + 90); mesh(cyl(0.2, 1, 16, 8), K.metal, -34, y + 12, Z + 90); [[-90, 150], [60, 170], [110, 130]].forEach(([x, h]) => blocks.add(x, 0, Z, 30, h, 24, 0, 0xe8f0f0, info(2))); break; }
    default: blocks.add(-36, 0, Z, 40, 130, 34, 0, 0x8a7a68, info(1)); blocks.add(40, 0, Z, 36, 112, 36, 0, 0x5f7480, info(2));
  }
  root.traverse((o) => { if (o.material && o.material.userData && o.material.userData.base) { const m = o.material; o.onBeforeRender = () => m.color.copy(m.userData.base).multiplyScalar(0.3 + U.uNight.value * 1.8 * m.userData.gain); } });
}

/** Mountains, hills or ocean beyond the city limits. */
function terrain(root, cfg, rand) {
  const kind = cfg.terrain; if (!kind) return;
  if (kind === 'ocean') { const m = new THREE.Mesh(new THREE.PlaneGeometry(2600, 5200).rotateX(-Math.PI / 2), waterMaterial()); m.position.set(1650, -0.15, -1500); root.add(m); return; }
  const top = kind === 'hills' ? 210 : kind === 'desert' ? 260 : 620, seg = 220, pos = [], cols = [], idx = [], o = rand() * 100;
  const n1 = (x) => { let s = 0, a = 1, f = 1; for (let i = 0; i < 6; i++) { s += a * Math.abs(Math.sin(x * f * 0.9 + o + Math.sin(x * f * 1.7 + i * 2.1))); a *= 0.5; f *= 2.05; } return s / 1.97; };
  const base = new THREE.Color(kind === 'desert' ? 0x8f5a3e : kind === 'hills' ? 0x6b6444 : 0x3f4a4c), snow = new THREE.Color(0xe6ecf2);
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= 14; j++) {
    const a = -Math.PI * 1.08 + (i / seg) * Math.PI * 1.16, t = j / 14, r = 1900 + t * 900, h = top * (0.3 + 0.7 * n1(i / seg * 9)) * Math.sin(Math.min(1, t * 1.25) * Math.PI / 2) * (0.82 + 0.3 * n1(i * 0.31 + j * 0.7));
    pos.push(Math.cos(a) * r, h - 8, Math.sin(a) * r); const c = base.clone().multiplyScalar(0.75 + 0.5 * n1(i * 0.9 + j * 1.3)); if (kind === 'snowcaps') c.lerp(snow, THREE.MathUtils.smoothstep(h + 60 * n1(i * 1.7 + j), top * 0.52, top * 0.72)); cols.push(c.r, c.g, c.b);
    if (i < seg && j < 14) { const k = i * 15 + j; idx.push(k, k + 1, k + 15, k + 1, k + 16, k + 15); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals();
  root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
}

function waterMaterial() {
  return weave(new THREE.MeshStandardMaterial({ color: 0x0b1a22, roughness: 0.12, metalness: 0.1 }), 'water', {
    fNormal: '{ vec2 p = vW.xz; float t = uTime * .5; vec2 g = vec2(vnoise(p*.5+t)-vnoise(p*.5+t+vec2(.6,0.)), vnoise(p*.5-t)-vnoise(p*.5-t+vec2(0.,.6))) + .6 * vec2(vnoise(p*1.7-t*1.3)-.5, vnoise(p*1.9+t)-.5); float far = 1. - smoothstep(60., 700., length(vW - cameraPosition)); normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz * (.06 + .2 * far)); }'
  });
}

/** The club lot: brick frontage, canopy, lit doorway. */
function club(root, K, clutter, cfg) {
  const x = -17, g = new THREE.Group();
  const brick = weave(new THREE.MeshStandardMaterial({ color: 0x9c6258, roughness: 0.9 }), 'clubbrick', { fColor: `if (abs(vNw.y) < .5) { float u = abs(vNw.x) > .5 ? vW.z : vW.x, row = floor(vW.y * 5.); vec2 q = vec2(u * 2. + .5 * mod(row, 2.), vW.y * 5.), id = floor(q), f = fract(q);
    float near = 1. - smoothstep(.15, .6, fwidth(q.y)); float mortar = max(step(f.x, .05), step(f.y, .13)); diffuseColor.rgb *= mix(1., mix(.82 + .36 * h21(id), 1.35, mortar), near) * (.8 + .4 * vnoise(vec2(u * .5, vW.y * .35))); } else diffuseColor.rgb = vec3(.24, .235, .23);` });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(18, 11, 25).translate(0, 5.5, 0), brick); shell.position.set(x - 9, 0, -1); shell.castShadow = shell.receiveShadow = true; g.add(shell);
  // Stone base, cornice, piers and tall shuttered windows break up the long wall.
  clutter.add(x + 0.05, 0, -1, 0.35, 0.9, 25.1, 0, 0x8b8379); clutter.add(x + 0.2, 4.6, -1, 0.5, 0.5, 25, 0, 0xb3a795); clutter.add(x - 8.9, 10.7, -1, 18.7, 0.55, 25.7, 0, 0xb3a795);
  [-13.1, -8.4, 6.4, 11.1].forEach((z) => clutter.add(x + 0.1, 0.9, z, 0.45, 9.8, 0.7, 0, 0x8a564d));
  [-10.8, 8.8].forEach((z) => [1.4, 6].forEach((y) => { clutter.add(x + 0.05, y - 0.15, z, 0.3, 3, 2.5, 0, 0xb3a795); clutter.add(x + 0.12, y, z, 0.3, 2.7, 2.1, 0, 0x3f5558); }));
  clutter.add(x + 1.6, 3.5, -1, 3.6, 0.32, 7.5, 0, 0x6e2437);
  const strip = (w, h, d, px, py, pz, c, gain) => { const m = new THREE.MeshBasicMaterial({ color: c }); const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); const b = new THREE.Color(c); o.onBeforeRender = () => m.color.copy(b).multiplyScalar(0.25 + U.uNight.value * gain); o.position.set(px, py, pz); g.add(o); };
  strip(0.08, 2.7, 3, x + 0.12, 1.5, -1, 0xff3f7f, 1.3);
  for (let i = 0; i < 11; i++) strip(0.13, 0.13, 0.13, x + 3.45, 3.42, -4.4 + i * 0.68, 0xffd9a0, 5);
  [-13, 11].forEach((z) => strip(0.1, 8.6, 0.12, x + 0.3, 5.2, z, 0x4de1ff, 2.6)); strip(0.1, 0.12, 24, x + 0.3, 9.6, -1, 0x4de1ff, 2.6);
  sign(g, { 'Las Vegas': 'THE HIGH ROLLER', 'Miami': 'CLUB FLAMINGO', 'New York': 'THE VELVET', 'Chicago': 'THE BLUE LINE', 'Los Angeles': 'THE LOUNGE' }[root.name] || 'THE VELVET', x + 0.42, 6.9, -1, Math.PI / 2, 11, { hue: '#ff3b86', gain: 1.5 });
  [[0.9], [2.9]].forEach(([dx]) => [-5, -7, -9].forEach((z) => { clutter.add(x + dx, 0.15, z, 0.07, 1, 0.07, 0, 0xc9a24a); }));
  root.add(g);
}

/** A residential street for traps and safe houses. */
function houses(root, K, cfg, { blocks, lamps, trees, rand, R, pick, clutter }) {
  const X = HOUSE_X, roof = new THREE.CylinderGeometry(0.5774, 0.5774, 1, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(0), roofs = new Batch(roof.clone(), K.matte);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(9, 420).rotateX(-Math.PI / 2), K.side); road.position.set(X, 0.01, -120); road.receiveShadow = true; root.add(road);
  const lawn = weave(new THREE.MeshStandardMaterial({ color: cfg.terrain === 'desert' ? 0x927552 : 0x34422a, roughness: 1 }), 'lawn', { fColor: 'diffuseColor.rgb *= (.55 + .8 * fbm(vW.xz * .8)) * (.8 + .4 * vnoise(vW.xz * 9.));' });
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(60, 420).rotateX(-Math.PI / 2), lawn); l.position.set(X + s * 36, 0.02, -120); l.receiveShadow = true; root.add(l); const w = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 420), K.pave); w.position.set(X + s * 6.1, 0.04, -120); w.receiveShadow = true; root.add(w); }
  const flat = cfg.terrain === 'desert' || cfg.tree === 'palm', dense = cfg.density > 0.7;
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) {
    const z = 40 - i * (dense ? 11 : 15), w = dense ? 10 : 9.5, d = R(9, 11), h = flat ? 3.6 : R(5.4, 6.4), x = X + s * (14.5 + d / 2), c = pick(cfg.palette);
    blocks.add(x, 0.2, z, d, h, w, 0, c, [rand(), 4, 0.75, 0]);
    if (flat || dense) { clutter.add(x, h + 0.2, z, d + 0.7, 0.3, w + 0.5, 0, 0x4b443c); } else { tmpRoof(roofs, x, h + 0.2, z, d + 1.2, w + 0.8, pick([0x3a3431, 0x4a3a32, 0x33383c])); }
    clutter.add(x - s * (d / 2 + 1.1), 0.02, z + 1.5, 2.2, 0.42, 3.6, 0, 0x77726a); clutter.add(x - s * (d / 2 + 1.2), 2.75, z + 1.5, 2.6, 0.14, 4, 0, 0x4a453f);
    [-0.2, 3.2].forEach((o) => clutter.add(x - s * (d / 2 + 2.1), 0.4, z + o, 0.12, 2.4, 0.12, 0, 0xb8b0a2));
    clutter.add(x - s * (d / 2 + 0.02), 0.45, z + 1.5, 0.12, 2.1, 1, 0, pick([0x5a2320, 0x243a48, 0x2f3b2c, 0x201d1b]));
    for (let k = 0; k < 9; k++) clutter.add(X + s * 8, 0.05, z - w / 2 + k * (w / 9), 0.05, 1.05, 0.05, 0, 0x8c8f91); clutter.add(X + s * 8, 1.05, z, 0.05, 0.05, w, 0, 0x8c8f91); clutter.add(X + s * 8, 0.35, z, 0.04, 0.05, w, 0, 0x8c8f91);
  }
  for (let i = -9; i < 3; i++) for (const s of [-1, 1]) { lamps.add(X + s * 7.5, 0.05, i * LAMP_GAP, 0.9, 0.95, 0.9, s > 0 ? 0 : Math.PI); if (rand() < 0.8) trees.add(X + s * 10, 0.05, i * LAMP_GAP + 9, R(0.7, 1), R(0.7, 1), R(0.7, 1), rand() * 6, 0x465a2c); }
  roofs.build(root);
}
function tmpRoof(b, x, y, z, d, w, c) { b.add(x, y + 0.62, z, w, 2.5, d * 1.0, Math.PI / 2, c); }

/** Container port with a gantry crane against the skyline. */
function docks(root, K, { clutter, rand, R, pick }) {
  const X = DOCK_X, colors = [0x8c2f24, 0x1f4a6b, 0x2f5a3c, 0xa8792c, 0x6a6d70, 0x7b3b1c];
  const cont = new Batch(unitBox, weave(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25 }), 'container', { fColor: 'if (abs(vNw.y) < .5) { float u = abs(vNw.x) > .5 ? vW.z : vW.x; diffuseColor.rgb *= .72 + .28 * smoothstep(-.4, .4, sin(u * 21.)); } diffuseColor.rgb *= .6 + .6 * fbm(vW.xy * .7 + vW.z * .4);' }));
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(240, 260).rotateX(-Math.PI / 2), K.side); slab.position.set(X, 0.02, -80); slab.receiveShadow = true; root.add(slab);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), waterMaterial()); water.position.set(X + 60, -0.12, -660); root.add(water);
  for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const n = 1 + Math.floor(rand() * 4); for (let k = 0; k < n; k++) cont.add(X + s * (11 + r * 9), k * 2.6, 14 - i * 13.4, 2.45, 2.58, 12.2, 0, pick(colors)); }
  const steel = 0xb4551f;
  [-60, -118].forEach((z, i) => {
    const x = X + (i ? 18 : -14); [-1, 1].forEach((a) => [-1, 1].forEach((b) => clutter.add(x + a * 13, 0, z + b * 8, 1.4, 44, 1.4, 0, steel)));
    [-1, 1].forEach((b) => { clutter.add(x, 43, z + b * 8, 28, 1.6, 1.2, 0, steel); clutter.add(x, 16, z + b * 8, 27, 1, 1, 0, steel); });
    [-1, 1].forEach((a) => clutter.add(x + a * 3, 45, z - 26, 1.2, 1.8, 92, 0, steel)); clutter.add(x, 45, z + 9, 9, 6, 9, 0, 0x7d8387); clutter.add(x, 40, z - 32, 4, 3.2, 4, 0, 0xd8d8d0); clutter.add(x, 26, z - 32, 0.1, 14, 0.1, 0, 0x222222); clutter.add(x, 23.4, z - 32, 2.45, 2.6, 12, Math.PI / 2, pick(colors));
  });
  cont.build(root);
}

/** Highway used for travel and getaways. The world scrolls past a parked camera. */
export function buildHighway() {
  const K = kit(), root = new THREE.Group(), X = HIGHWAY_X;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(17, 900).rotateX(-Math.PI / 2), K.highway); road.position.set(X, 0.03, -330); road.receiveShadow = true; root.add(road);
  const lamps = new THREE.InstancedMesh(K.lamp, K.furniture, 44), rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 900), K.metal), rail2 = rail.clone();
  rail.position.set(X - 9, 0.68, -330); rail2.position.set(X + 9, 0.68, -330); root.add(rail, rail2);
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.9, 0.14).translate(0, 0.45, 0), K.metal, 260);
  const scrub = new THREE.InstancedMesh(K.leaf, K.tree, 120), r = rng('highway');
  for (let i = 0; i < 120; i++) scrub.setColorAt(i, col.set([0x35442a, 0x4a4f2c, 0x2d3a26][i % 3]));
  const scrubs = [...Array(120)].map(() => ({ x: (r() < 0.5 ? -1 : 1) * (13 + r() ** 1.6 * 70), z: r() * 600, s: 0.6 + r() * 1.1, a: r() * 6 }));
  const gantry = new THREE.Group(); [-9.6, 9.6].forEach((x) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7.6, 8).translate(0, 3.8, 0), K.metal); p.position.x = x; gantry.add(p); }); const beam = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.3, 0.3), K.metal); beam.position.y = 7.2; gantry.add(beam); gantry.position.x = X;
  let panel = null;
  root.add(lamps, posts, scrub, gantry); [lamps, posts, scrub].forEach((m) => { m.frustumCulled = false; });
  const wrap = (z, span, near) => ((((z - near) % span) - span) % span) + near;
  return {
    root,
    setSign(city) {
      if (panel) { panel.geometry.dispose(); panel.material.map.dispose(); panel.material.dispose(); gantry.remove(panel); }
      const c = document.createElement('canvas'); c.width = 1024; c.height = 420; const g = c.getContext('2d');
      g.fillStyle = '#0b5a3a'; g.beginPath(); g.roundRect(6, 6, 1012, 408, 34); g.fill(); g.strokeStyle = '#f2f4ef'; g.lineWidth = 10; g.beginPath(); g.roundRect(20, 20, 984, 380, 26); g.stroke();
      g.fillStyle = '#f2f4ef'; g.font = '600 150px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left'; g.fillText(city, 70, 190, 880); g.font = '600 110px "Barlow Condensed", sans-serif'; g.fillText('City limits', 70, 340); g.textAlign = 'right'; g.fillText('↑', 940, 345);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      panel = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.45), weave(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.6 }), 'panel')); panel.position.set(2.2, 6.6, 0.25); gantry.add(panel);
    },
    update(scroll) {
      for (let i = 0; i < 44; i++) { const s = i % 2 ? 1 : -1; tmp.position.set(X + s * 12.2 - s * 0.6, 0, wrap(Math.floor(i / 2) * LAMP_GAP + scroll, 22 * LAMP_GAP, 30)); tmp.rotation.set(0, s > 0 ? 0 : Math.PI, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); lamps.setMatrixAt(i, tmp.matrix); }
      for (let i = 0; i < 260; i++) { const s = i % 2 ? 1 : -1; tmp.position.set(X + s * 9, 0, wrap(Math.floor(i / 2) * 3 + scroll, 390, 20)); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); posts.setMatrixAt(i, tmp.matrix); }
      scrubs.forEach((o, i) => { tmp.position.set(X + o.x, -0.3, wrap(o.z + scroll, 600, 25)); tmp.rotation.set(0, o.a, 0); tmp.scale.setScalar(o.s); tmp.updateMatrix(); scrub.setMatrixAt(i, tmp.matrix); });
      gantry.position.z = wrap(scroll - 330, 560, 30);
      lamps.instanceMatrix.needsUpdate = posts.instanceMatrix.needsUpdate = scrub.instanceMatrix.needsUpdate = true;
    }
  };
}

export function disposeCity(root) {
  root.traverse((o) => {
    if (o.isInstancedMesh) { o.dispose(); if (o.geometry.attributes.aInfo) o.geometry.dispose(); return; }
    if (o.isMesh) { if (o.material.map) { neonMats.delete(o.material); o.material.map.dispose(); o.material.dispose(); } if (o.geometry !== unitBox) o.geometry.dispose(); }
  });
}

export { kit, Batch, mergeGeometries };
