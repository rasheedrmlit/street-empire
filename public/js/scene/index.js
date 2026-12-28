import * as THREE from 'three';
import { GLOW } from './cars.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { U, skyMaterial, HOUSE_X, HIGHWAY_X, DOCK_X } from './materials.js';
import { buildCity, buildHighway, disposeCity, updateNeon, kit } from './builder.js';
import { Fleet, Street, makeRain, makeSteam, makeBeacons, Heli, Skirmish } from './life.js';
import * as Air from './atmosphere.js';
import { rng } from './cities.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// eye, look, field of view, drift (how far the camera breathes)
const VIEWS = {
  title: { eye: V(-1, 21, 74), look: V(0, 27, -200), fov: 46, sway: [7, 2.5, 5] },
  street: { eye: V(11.3, 2.15, 27), look: V(1.5, 5.4, -60), fov: 50, sway: [0.5, 0.2, 1] },
  aerial: { eye: V(58, 96, 120), look: V(-10, 34, -260), fov: 46, sway: [14, 3, 8] },
  club: { eye: V(-7.6, 1.9, 6.4), look: V(-17, 2.9, -4.6), fov: 52, sway: [0.5, 0.2, 0.8] },
  docks: { eye: V(DOCK_X + 2.4, 2.9, 26), look: V(DOCK_X - 1, 9.5, -70), fov: 54, sway: [0.8, 0.3, 1] },
  house: { eye: V(HOUSE_X + 3.1, 2.7, 27), look: V(HOUSE_X - 8.5, 3.1, -16), fov: 50, sway: [0.5, 0.25, 0.9] },
  confront: { eye: V(0.9, 1.5, 2.6), look: V(0.1, 1.35, -10), fov: 42, sway: [0.35, 0.1, 0.4] },
  battle: { eye: V(3.4, 3.25, 10.6), look: V(-0.5, 0.75, -5), fov: 52, sway: [0.5, 0.12, 0.4] },
  highway: { eye: V(HIGHWAY_X + 1.8, 3.4, 9.5), look: V(HIGHWAY_X + 1.8, 2.5, -24), fov: 58, sway: [0.25, 0.1, 0.2] }
};
const TIERS = [
  { name: 'low', dpr: 1, shadow: 0, mirror: 0, bloom: false, samples: 0 },
  { name: 'medium', dpr: 1.25, shadow: 1024, mirror: 0.3, bloom: true, samples: 2 },
  { name: 'high', dpr: 1.75, shadow: 2048, mirror: 0.5, bloom: true, samples: 4 }
];
const LANE = [-5.4, -1.8, 1.8, 5.4];
const ease = (t) => t * t * (3 - 2 * t);

class CityScene {
  constructor(canvas) {
    const q = new URLSearchParams(location.search).get('q'), saved = localStorage.getItem('streetEmpire_quality');
    const pinned = TIERS.findIndex((t) => t.name === (q || saved));
    this.pinned = pinned >= 0; this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 4) < 4;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer; r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, 0.0005);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.3, 6000);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMaterial()); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.skyScene = new THREE.Scene(); this.envSky = new THREE.Mesh(this.sky.geometry, this.sky.material); this.envSky.scale.setScalar(50); this.skyScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; s.bias = -0.0004; s.normalBias = 0.05; Object.assign(s.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 520 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.sun, this.sun.target, this.hemi);
    // Two police lights stay in the scene for good: adding lights later would force every shader to recompile.
    this.flash = [0xff1020, 0x2050ff].map((c, i) => { const l = new THREE.PointLight(c, 0, 46, 1.6); l.position.set(i ? 2 : -3, 2.4, -6); this.scene.add(l); return l; });
    this.mirrorCam = new THREE.PerspectiveCamera(); this.mirrorRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); U.tMirror.value = this.mirrorRT.texture;
    this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blank.needsUpdate = true;
    this.fleet = new Fleet(this.scene); this.street = new Street(this.scene); this.rain = makeRain(this.scene); this.steam = makeSteam(this.scene); this.heli = new Heli(this.scene); this.fight = new Skirmish(this.scene);
    this.highway = buildHighway(); this.highway.root.visible = false; this.scene.add(this.highway.root);
    this.air = Air.target('Night', 'clear'); this.goal = Air.clone(this.air); this.scroll = 0; this.speed = 0;
    this.insets = { l: 0, t: 0, r: 0, b: 0 }; this.offset = { x: 0, y: 0 }; this.mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    this.view = 'title'; this.eye = VIEWS.title.eye.clone(); this.look = VIEWS.title.look.clone(); this.fov = 46; this.move = null; this.shake = 0; this.fade = 1; this.fadeTo = 0; this.bolt = 0;
    this.setTier(pinned >= 0 ? pinned : small ? 1 : 2); this.scale = 1;
    addEventListener('resize', () => this.resize()); addEventListener('pointermove', (e) => { this.mouse.x = e.clientX / innerWidth - 0.5; this.mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });
    this.last = performance.now(); this.slow = 0; this.fast = 0; this.frame = 0;
    r.setAnimationLoop((t) => this.tick(t)); document.addEventListener('visibilitychange', () => { this.last = performance.now(); });
  }

  // ---- Quality -----------------------------------------------------------
  setTier(i) {
    this.tier = TIERS[i]; this.tierIndex = i; if (this.street) this.street.crowd.near = i ? 15 : 8; const t = this.tier, r = this.renderer;
    if (t.shadow) { this.sun.shadow.mapSize.set(t.shadow, t.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.sun.castShadow = !!t.shadow; U.uMirrorOn.value = t.mirror ? 1 : 0;
    if (this.composer) { this.composer.dispose(); this.composer = null; }
    if (t.bloom) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: t.samples });
      this.composer = new EffectComposer(r, rt); this.composer.addPass(new RenderPass(this.scene, this.camera));
      // One invalid pixel, blurred by the bloom, becomes a black hole over the picture. Patch any from their neighbours first.
      this.composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse;
          bool bad(vec3 c){ uvec3 e = floatBitsToUint(c) & 0x7f800000u; return e.r == 0x7f800000u || e.g == 0x7f800000u || e.b == 0x7f800000u; }
          void main(){ ivec2 p = ivec2(gl_FragCoord.xy), top = textureSize(tDiffuse, 0) - 1; vec3 c = texelFetch(tDiffuse, p, 0).rgb;
            if (bad(c)) { vec3 sum = vec3(0.); float n = 0.;
              for (int i = 0; i < 9; i++) { vec3 s = texelFetch(tDiffuse, clamp(p + ivec2(i % 3 - 1, i / 3 - 1) * 2, ivec2(0), top), 0).rgb; if (!bad(s)) { sum += s; n += 1.; } }
              c = n > 0. ? sum / n : vec3(0.); }
            gl_FragColor = vec4(clamp(c, 0., 100.), 1.); }` }));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.62, 1.0); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
      this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uFade: { value: 0 }, uHurt: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT, uFade, uHurt;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT) * 43758.5453); }
          void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 q = vUv - .5; float l = dot(c, vec3(.3, .59, .11));
            c = mix(c, c * mix(vec3(.93, .99, 1.07), vec3(1.05, 1., .94), smoothstep(.08, .6, l)), .7); c = mix(vec3(l), c, 1.07);
            c *= 1. - dot(q, q) * .62; c += (h(vUv * 937.) - .5) * .022; c = mix(c, vec3(.55, .02, .01), uHurt * dot(q, q) * 1.6); gl_FragColor = vec4(c * (1. - uFade), 1.); }` });
      this.composer.addPass(this.grade);
    }
    this.resize();
  }
  quality(name) {
    if (name === 'auto') { localStorage.removeItem('streetEmpire_quality'); this.pinned = false; } else { localStorage.setItem('streetEmpire_quality', name); this.pinned = true; this.scale = 1; this.setTier(TIERS.findIndex((t) => t.name === name)); }
  }
  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, this.tier.dpr) * (this.scale || 1);
    this.w = w; this.h = h; this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); }
    if (this.tier.mirror) this.mirrorRT.setSize(Math.max(64, Math.round(w * dpr * this.tier.mirror)), Math.max(64, Math.round(h * dpr * this.tier.mirror)));
  }
  // Trade pixels, then features, for a steady frame rate.
  adapt(ms) {
    if (this.pinned || this.frame < 40 || ms > 400) return;
    this.avg = this.avg ? this.avg * 0.94 + ms * 0.06 : ms;
    if (this.avg > 24) { this.slow++; this.fast = 0; } else if (this.avg < 13) { this.fast++; this.slow = 0; } else this.slow = this.fast = 0;
    if (this.slow > 45) { this.slow = 0; this.avg = 0; this.ceiling = this.scale; if (this.scale > 0.66) { this.scale -= 0.12; this.resize(); } else if (this.tierIndex > 0) { this.scale = 0.85; this.setTier(this.tierIndex - 1); } }
    if (this.fast > 400 && this.scale < 1 && this.scale + 0.12 < (this.ceiling || 2)) { this.fast = 0; this.scale = Math.min(1, this.scale + 0.12); this.resize(); }
  }

  // ---- What the game asks for ----------------------------------------------
  setInsets(l, t, r, b) { this.insets = { l, t, r, b }; }
  setCity(name) {
    if (this.city === name) return;
    if (this.root) { this.scene.remove(this.root); this.beacons.geometry.dispose(); disposeCity(this.root); }
    this.city = name; this.root = buildCity(name); this.beacons = makeBeacons(this.root.userData.beacons.length ? this.root.userData.beacons : [[0, -999, 0]]); this.root.add(this.beacons);
    this.steam.visible = !!this.root.userData.cfg.steam; this.scene.add(this.root); this.populated = ''; this.shadowDirty = 3; this.populate();
    this.root.visible = !this.highway.root.visible;
  }
  populate() { const k = `${this.city}|${this.goal.night > 0.9}|${this.weather}`; if (k !== this.populated) { this.populated = k; this.street.populate(this.city, this.goal.night > 0.9, this.weather); } }
  setAir(time, weather = 'clear', instant = false) {
    if (this.time === time && this.weather === weather && !instant) return;
    this.time = time; this.weather = weather; this.goal = Air.target(time, weather); this.envDirty = true; if (this.city) this.populate();
    if (instant) { this.air = Air.clone(this.goal); this.airT = 0; } else this.airT = 1;
  }
  setHeat(on) { if (this.heli.on !== on) this.heli.set(on); }
  setView(name, { cut = false, kind } = {}) {
    if (this.chasing || !VIEWS[name]) return;
    this.stage(name === 'confront' ? kind || 'street' : name === 'battle' ? 'battle' : null, kind === 'police'); if (name !== 'battle') this.fight.set(null);
    if (this.view === name && !cut) return;
    const jump = cut || Math.abs(VIEWS[name].eye.x - this.eye.x) > 200, from = this.view;
    this.view = name;
    const go = () => { this.highway.root.visible = name === 'highway'; if (this.root) this.root.visible = name !== 'highway'; this.eye.copy(VIEWS[name].eye); this.look.copy(VIEWS[name].look); this.fov = VIEWS[name].fov; this.move = null; this.shadowDirty = 3; };
    if (jump && from !== name) { clearTimeout(this.cutTimer); this.fadeTo = 1; this.cutTimer = setTimeout(() => { go(); this.fadeTo = 0; }, this.motion ? 260 : 60); }
    else if (!this.motion || cut) go();
    else { clearTimeout(this.cutTimer); this.fadeTo = 0; this.move = { t: 0, d: 1.7, e0: this.eye.clone(), l0: this.look.clone(), f0: this.fov }; }
  }
  stage(kind, police) {
    const s = this.street; s.props = []; s.figures = null; this.flashing = false; if (!kind) return;
    if (kind === 'battle') { const cops = police; s.props = cops ? [{ k: 'police', x: -5.2, z: -11, ry: 2.3, c: 0xe6e8ea }, { k: 'police', x: 1, z: -12.4, ry: 1.7, c: 0xe6e8ea }, { k: 'police', x: 6.4, z: -10.6, ry: -2.4, c: 0xe6e8ea }] : [{ k: 'suv', x: -5, z: -11, ry: 1.9, c: 0x0c0d0f }, { k: 'sedan', x: 1.4, z: -12, ry: 1.42, c: 0x5c5347 }, { k: 'van', x: 7, z: -10.4, ry: 2.6, c: 0x2f3437 }]; this.flashing = cops; return; }
    if (kind === 'police') { s.props = [{ k: 'police', x: -3.6, z: -8, ry: 2.3, c: 0xe6e8ea }, { k: 'police', x: 3.8, z: -10, ry: -2.5, c: 0xe6e8ea }]; s.figures = [{ x: -1, z: -4.6, ry: Math.PI + 0.15, k: 'cop', clip: 'stand' }, { x: 1.3, z: -5.4, ry: Math.PI - 0.2, k: 'copf', clip: 'cross' }]; this.flashing = true; }
    else { s.props = [{ k: 'suv', x: 0.8, z: -9.5, ry: 2.75, c: 0x08090a }]; s.figures = [{ x: -1.5, z: -4.2, ry: Math.PI + 0.2, k: 'leather', clip: 'cross', s: 1.04 }, { x: 0.2, z: -5, ry: Math.PI, k: 'suit', clip: 'talk' }, { x: 2.4, z: -5.6, ry: Math.PI - 0.35, k: 'tank', clip: 'stand', s: 1.04 }]; }
  }

  /** Drive out on the highway, load the next city behind the scenes, arrive. */
  async travel(city, { time, weather } = {}) {
    this.highway.setSign(city); this.drive = { speed: 38, police: false }; this.scroll = 0; this.travelSkip = null;
    this.setView('highway'); const wait = (ms) => new Promise((r) => { const id = setTimeout(r, ms); this.travelSkip = () => { clearTimeout(id); r(); }; });
    await new Promise((r) => setTimeout(r, 340)); if (time) this.setAir(time, weather);
    await wait(this.motion ? 5600 : 900);
    this.fadeTo = 1; await new Promise((r) => setTimeout(r, 280)); this.setCity(city);
    this.drive = null; this.setView('street', { cut: false }); await new Promise((r) => setTimeout(r, 420));
  }
  // Battle staging: the interface owns the rules and tells the scene what happened.
  setBattle(units, color) { this.fight.set(units, { them: color }); }
  battleFx(from, kind, hits) {
    if (kind === 'firebomb') { this.fight.explode(from); this.shake = this.motion ? 0.7 : 0; }
    else if (['shoot', 'heavy', 'suppress', 'ram'].includes(kind)) hits.forEach((h) => this.fight.shoot(from, h.target, h.miss, kind !== 'shoot'));
    if (kind === 'heavy' && this.motion) this.shake = Math.max(this.shake, 0.35);
  }
  project(id) { const v = this.fight.head(id); if (!v) return null; v.project(this.camera); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, on: v.z < 1 }; }
  skipTravel() { if (this.travelSkip) this.travelSkip(); }

  /** Playable getaway. Resolves with { escaped, hits }. */
  startChase(setup, onTick = () => {}) {
    clearTimeout(this.cutTimer); this.move = null; this.view = 'highway'; this.stage(null); this.fadeTo = 0; this.fade = 1;
    this.highway.root.visible = true; if (this.root) this.root.visible = false; this.scroll = 0;
    return new Promise((resolve) => {
      this.chasing = { ...setup, t: 0, lane: 2, x: LANE[2], hits: 0, safe: 2, next: 150, rows: [], grace: 0, onTick, resolve, count: 3.2, near: 0, streak: 0, rand: rng(String(Math.random())) };
    });
  }
  steer(d) { const c = this.chasing; if (c && !c.over) c.lane = THREE.MathUtils.clamp(c.lane + d, 0, 3); }
  endChase(escaped) { const c = this.chasing; if (!c || c.over) return; c.over = 1.1; c.escaped = escaped; }

  updateChase(dt) {
    const c = this.chasing, f = this.fleet;
    if (c.count > 0) { c.count -= dt; } else if (!c.over) c.t += dt;
    const ramp = Math.min(1, c.t / 9), v = c.over && !c.escaped ? Math.max(0, this.speed - 40 * dt) : c.speed * (0.82 + 0.26 * ramp) * (c.grace > 0.7 ? 0.62 : 1), flow = 17;
    this.speed += (v - this.speed) * Math.min(1, dt * 3); if (c.count > 2.8) this.speed = v;
    this.scroll += this.speed * dt;
    const px = c.x; c.x += THREE.MathUtils.clamp((LANE[c.lane] - c.x) * 9 * dt, -17 * dt, 17 * dt); const vx = (c.x - px) / Math.max(dt, 1e-3);
    c.grace = Math.max(0, c.grace - dt);
    // Rows of traffic. One lane is always open, never more than a lane from the last opening.
    const rel = Math.max(6, this.speed - flow);
    if (c.count <= 0 && !c.over) { c.next -= rel * dt; if (c.next <= 0) {
      c.safe = THREE.MathUtils.clamp(c.safe + Math.floor(c.rand() * 3) - 1, 0, 3);
      const n = c.rand() < c.traffic * 0.62 ? 3 : c.rand() < 0.62 ? 2 : 1; let lanes = [0, 1, 2, 3].filter((l) => l !== c.safe).sort(() => c.rand() - 0.5).slice(0, n);
      if (c.lane !== c.safe && !lanes.includes(c.lane) && c.rand() < 0.7) lanes[0] = c.lane;
      lanes.forEach((l) => c.rows.push({ l, z: -230 - c.rand() * 5, k: ['sedan', 'suv', 'van', 'hatch', 'pickup', 'taxi'][Math.floor(c.rand() * 6)], col: [0x0c0d0f, 0xc9ccce, 0x4b0f12, 0x14243c, 0xd8d8d2][Math.floor(c.rand() * 5)] }));
      c.next = rel * (1.02 - 0.24 * ramp) + 9;
    } }
    let near = false;
    c.rows = c.rows.filter((o) => {
      o.z += (this.speed - flow) * dt; const dx = Math.abs(LANE[o.l] + (o.push || 0) - c.x);
      if (!o.done && Math.abs(o.z) < 4.3 && dx < 1.75 && !c.over) {
        if (c.grace <= 0) { c.hits++; c.streak = 0; c.grace = 1.5; this.shake = this.motion ? 1 : 0.15; this.hurt = 1; o.push = Math.sign(LANE[o.l] - c.x || 1) * 1.4; c.onTick({ type: 'hit', hits: c.hits }); if (c.hits > c.hitsAllowed) this.endChase(false); } o.done = true;
      } else if (!o.done && o.z > 4.6) { o.done = true; c.streak++; if (dx < 3.7) near = true; }
      f.put(o.k, HIGHWAY_X + LANE[o.l] + (o.push || 0), 0, o.z, 0, o.k === 'taxi' ? 0xd99a12 : o.col); return o.z < 24;
    });
    if (near) c.onTick({ type: 'near' });
    if (!c.over && c.t >= c.duration) this.endChase(true);
    const roll = -vx * 0.007, yaw = -vx * 0.022; f.put('coupe', HIGHWAY_X + c.x, 0.02 + Math.sin(this.scroll * 0.7) * 0.012, 0, yaw, 0x3d0a0d, roll);
    // Pursuit hangs back when you drive clean and closes in with every hit.
    const press = c.escaped ? 60 * (1.2 - Math.max(0, c.over)) : -c.hits * 1.7 - (c.over ? (1.1 - c.over) * 6 : 0);
    [[-1.7, 11.5], [2.1, 14.5]].forEach(([dx, z], i) => { const tx = THREE.MathUtils.clamp(c.x + dx * 1.5, -5.6, 5.6); c['p' + i] = THREE.MathUtils.lerp(c['p' + i] ?? tx, tx, Math.min(1, dt * (2.4 - i * 0.7))); const pz = Math.max(6, z + press) + Math.sin(c.t * 1.3 + i * 2) * 0.6; f.put('police', HIGHWAY_X + c['p' + i], 0, pz, 0, 0xe6e8ea); this.flash[i].position.set(HIGHWAY_X + c['p' + i], 2.6, Math.min(pz - 2, 9)); });
    // Camera
    const k = Math.min(1, dt * 5), portrait = this.h > this.w; this.eye.set(HIGHWAY_X + THREE.MathUtils.lerp(this.eye.x - HIGHWAY_X, c.x * 0.72, this.eye.x < 700 ? 1 : k), portrait ? 5.4 : 3.7, portrait ? 12.5 : 9.2); this.look.set(HIGHWAY_X + c.x * 0.8, 1.7, -14); this.fov = (portrait ? 68 : 56) + this.speed * 0.17;
    c.onTick({ type: 'tick', t: c.t, left: Math.max(0, c.duration - c.t), progress: Math.min(1, c.t / c.duration), hits: c.hits, hitsAllowed: c.hitsAllowed, count: Math.ceil(c.count), mph: Math.round(this.speed * 2.6), streak: c.streak });
    if (c.over) { c.over -= dt; if (c.over < 0.35) this.fadeTo = 1; if (c.over <= 0) { this.chasing = null; this.fade = 1; this.view = ''; c.resolve({ escaped: c.escaped, hits: c.hits }); } }
  }

  updateDrive(dt) {
    this.speed = 38; this.scroll += this.speed * dt; const f = this.fleet, t = U.uTime.value;
    f.put('coupe', HIGHWAY_X + 1.8, 0.02 + Math.sin(this.scroll * 0.6) * 0.012, 0, 0, 0x3d0a0d);
    [[-1.8, 0.55, 40, 'suv', 0xc9ccce], [5.4, 0.35, 90, 'van', 0xd8d8d2], [-5.4, 0.72, 150, 'pickup', 0x0c0d0f], [1.8, 0.92, 260, 'hatch', 0x14243c], [5.4, 0.35, 210, 'suv', 0x4b0f12]].forEach(([x, s, z0, k, c]) => f.put(k, HIGHWAY_X + x, 0, ((this.scroll * (1 - s) - z0 + 300) % 320) - 300, 0, c));
    if (this.motion) { this.eye.x = HIGHWAY_X + 1.8 + Math.sin(t * 0.3) * 1.6; }
  }

  // ---- Frame -------------------------------------------------------------
  applyAir(dt) {
    if (this.airT > 0) { this.airT = Math.max(0, this.airT - dt / 2.4); Air.blend(this.air, this.goal, 1 - Math.exp(-dt * 2.6)); if (!this.airT) this.air = Air.clone(this.goal); this.shadowDirty = 2; }
    const a = this.air, u = this.sky.material.uniforms; this.bolt = Math.max(0, this.bolt - dt * 4);
    if (a.storm > 0.5 && this.motion && Math.random() < dt * 0.09) { this.bolt = 1; dispatchEvent(new CustomEvent('scene-thunder')); }
    u.uTop.value.copy(a.top); u.uMid.value.copy(a.mid); u.uLow.value.copy(a.low); u.uSunDir.value.copy(a.dir); u.uSunCol.value.copy(a.sunCol).multiplyScalar(Math.min(1, a.sunI) * (a.night > 0.9 ? 0.35 : 1)); u.uCover.value = a.cover; u.uStars.value = a.stars; u.uCloudLit.value.copy(a.cloudLit); u.uCloudDark.value.copy(a.cloudDark);
    this.scene.fog.color.copy(a.low).lerp(a.mid, 0.45); this.scene.fog.density = a.fog;
    this.sun.color.copy(a.sunCol); this.sun.intensity = a.sunI + this.bolt * 2.5; this.hemi.color.copy(a.hemi); this.hemi.groundColor.copy(a.ground); this.hemi.intensity = a.hemiI + this.bolt * 1.5;
    U.uNight.value = a.night; U.uWet.value = a.wet; U.uRain.value = a.rain; U.uLit.value = a.lit; this.rain.visible = a.rain > 0.02;
    this.renderer.toneMappingExposure = a.exp; GLOW.value.copy(a.hemi).multiplyScalar(0.5 * (1 - a.night * 0.9)); this.scene.environmentIntensity = a.env;
    if (this.envDirty && (this.airT || 0) < 0.4) { this.envDirty = false; const old = this.envRT; this.envRT = this.pmrem.fromScene(this.skyScene, 0, 1, 100); this.scene.environment = this.envRT.texture; if (old) old.dispose(); }
  }
  updateCamera(dt, t) {
    const v = VIEWS[this.view], cam = this.camera;
    if (this.move) { const m = this.move; m.t = Math.min(1, m.t + dt / m.d); const k = ease(m.t); this.eye.lerpVectors(m.e0, v.eye, k); this.look.lerpVectors(m.l0, v.look, k); this.fov = m.f0 + (v.fov - m.f0) * k; if (m.t >= 1) this.move = null; }
    const e = this.eye.clone(), l = this.look.clone(), upright = this.view === 'battle' && this.w < this.h; if (upright) { l.z += 2; e.sub(l).multiplyScalar(1.45).add(l); }
    const sw = v ? v.sway : [0, 0, 0], on = this.motion && !this.chasing ? 1 : 0;
    this.mouse.sx += (this.mouse.x - this.mouse.sx) * Math.min(1, dt * 3); this.mouse.sy += (this.mouse.y - this.mouse.sy) * Math.min(1, dt * 3);
    e.x += on * (Math.sin(t * 0.11) * sw[0] + this.mouse.sx * sw[0]); e.y += on * (Math.sin(t * 0.17 + 1) * sw[1] - this.mouse.sy * sw[1]); e.z += on * Math.sin(t * 0.083 + 2) * sw[2];
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 1.7); const s = this.shake * this.shake; e.x += Math.sin(t * 71) * 0.32 * s; e.y += Math.sin(t * 83) * 0.24 * s; }
    cam.position.copy(e); cam.lookAt(l); if (this.shake) cam.rotateZ(Math.sin(t * 59) * 0.03 * this.shake ** 2);
    // Keep the subject centred in whatever part of the screen the interface leaves open.
    const i = this.insets, k = this.chasing || this.view === 'title' ? 0 : 1, tx = k * (i.r - i.l) / 2, ty = k * (i.b - i.t) / 2, s = Math.min(1, dt * 4);
    this.offset.x += (tx - this.offset.x) * s; this.offset.y += (ty - this.offset.y) * s;
    const open = k ? (this.h - i.t - i.b) / this.h : 1, tall = this.w < this.h; cam.fov = Math.min(100, upright ? 66 : tall && !this.chasing ? this.fov / Math.max(0.55, open) * 1.05 : this.fov); cam.aspect = this.w / this.h;
    cam.setViewOffset(this.w, this.h, Math.round(this.offset.x), Math.round(this.offset.y), this.w, this.h); cam.updateMatrixWorld();
    const c = V(this.look.x, 0, this.look.z).sub(V(e.x, 0, e.z)).normalize().multiplyScalar(52).add(V(e.x, 0, e.z));
    c.x = Math.round(c.x / 4) * 4; c.z = Math.round(c.z / 4) * 4; this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.air.dir, 260);
  }
  renderMirror() {
    const m = this.mirrorCam, c = this.camera, r = this.renderer;
    // Reflect the camera in the road plane.
    const e = c.position, look = V(0, 0, -1).applyQuaternion(c.quaternion).add(e), up = V(0, 1, 0).applyQuaternion(c.quaternion);
    m.position.set(e.x, -e.y, e.z); m.up.set(-up.x, up.y, -up.z); m.lookAt(look.x, -look.y, look.z); m.far = 1500; m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrixInverse.copy(c.projectionMatrixInverse); m.updateMatrixWorld();
    U.uMirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const hide = [this.fleet.head, this.fleet.tail, this.fleet.shade, this.rain, this.steam], vis = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; });
    U.uMirrorOn.value = 0; U.tMirror.value = this.blank; const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.mirrorRT); r.clear(); r.render(this.scene, m); r.setRenderTarget(null); r.toneMapping = tm; U.tMirror.value = this.mirrorRT.texture; U.uMirrorOn.value = 1;
    hide.forEach((o, i) => { o.visible = vis[i]; });
  }
  tick(now) {
    const ms = now - this.last; this.last = now; if (document.hidden) return;
    const dt = Math.min(0.05, ms / 1000); this.frame++; this.adapt(ms);
    this.renderer.info.reset(); U.uTime.value += dt; const t = U.uTime.value; if (!this.root && !this.highway.root.visible) return;
    this.applyAir(dt); this.fleet.eye = this.camera.position; this.fleet.begin();
    const road = this.highway.root.visible;
    if (this.chasing) this.updateChase(dt); else if (road) this.updateDrive(dt);
    if (road) { U.uScroll.value = this.scroll; this.highway.update(this.scroll); this.rain.material.uniforms.uDrive.value = this.speed; } else { this.rain.material.uniforms.uDrive.value = 0; }
    this.street.group.visible = !road; this.street.eye = this.camera.position; if (!road) this.street.update(dt, this.fleet); this.fleet.end(); this.fight.update(dt);
    this.heli.g.visible = this.heli.beam.visible = this.heli.on && !road; if (!road) this.heli.update(t);
    if (this.root && this.root.userData.wheel) this.root.userData.wheel.rotation.z = t * 0.06;
    const on = this.flashing || this.chasing, k = (t * 1.9) % 1; if (this.flashing) { this.flash[0].position.set(-3, 2.6, -7); this.flash[1].position.set(3.4, 2.6, -8.6); }
    this.flash[0].intensity = on && k >= 0.5 && (t * 9) % 1 > 0.4 ? 110 : 0; this.flash[1].intensity = on && k < 0.5 && (t * 9) % 1 > 0.4 ? 130 : 0;
    updateNeon(U.uNight.value, t); this.updateCamera(dt, t);
    this.fade += (this.fadeTo - this.fade) * Math.min(1, dt * 11); this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.4);
    const sh = this.renderer.shadowMap; if (this.tier.shadow && (this.shadowDirty > 0 || this.frame % (this.air.night > 0.9 ? 6 : 2) === 0)) { sh.needsUpdate = true; this.shadowDirty = Math.max(0, (this.shadowDirty || 0) - 1); }
    if (this.tier.mirror && (U.uWet.value > 0.02 || U.uNight.value > 0.5)) this.renderMirror(); else U.uMirrorOn.value = 0;
    if (this.composer) { this.bloom.strength = 0.2 + 0.3 * U.uNight.value; this.grade.uniforms.uT.value = t % 10; this.grade.uniforms.uFade.value = this.fade; this.grade.uniforms.uHurt.value = this.hurt; this.composer.render(dt); this.canvas.style.opacity = 1; }
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); this.canvas.style.opacity = 1 - this.fade; }
  }
  stats() { return { tier: this.tier.name, scale: this.scale, ms: this.avg, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, time: this.time, view: this.view }; }
}

export async function start(canvas) {
  try { await Promise.all([document.fonts.load('700 100px "Barlow Condensed"'), document.fonts.load('600 100px "Barlow Condensed"')]); } catch (_) { /* signs fall back to a system face */ }
  return new CityScene(canvas);
}
