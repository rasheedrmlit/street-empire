import * as THREE from 'three';
import { U } from './materials.js';
import { rng, CITIES } from './cities.js';
import { kit } from './builder.js';
import { carMeshes, CAR_KINDS } from './cars.js';
import { Crowd, Fighters, dressUp, FEMALE } from './people.js';

const tmp = new THREE.Object3D(), col = new THREE.Color();
// Real car parks are mostly white, black and grey, with the odd colour
const PAINT = [0x08090a, 0x0b0c0e, 0x2a2d31, 0x4a4e52, 0x8f9498, 0xb9bcbe, 0xe2e1dc, 0xe2e1dc, 0x5a0d12, 0x8e1016, 0x10264a, 0x1c4a7a, 0x1d3a30, 0x6b5a43, 0xa8541a];

/** Every car on screen, redrawn from scratch each frame through one mesh per body type. */
export class Fleet {
  constructor(scene, cap = 64) {
this.meshes = carMeshes(cap); this.all = Object.values(this.meshes).flat(); this.all.forEach((m) => scene.add(m)); this.eye = new THREE.Vector3(); this.near = 42;
    const pool = (color, gain, shape) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: { uNight: U.uNight, uC: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uNight; void main(){ float x = (vU.x - .5) * 2., y = vU.y; ${shape} gl_FragColor = vec4(uC * a * uNight * ${gain}, 1.); }` });
    const make = (g, m) => { const o = new THREE.InstancedMesh(g, m, cap * 2); o.count = 0; o.frustumCulled = false; o.renderOrder = 2; scene.add(o); return o; };
    this.head = make(new THREE.PlaneGeometry(6.5, 17).rotateX(-Math.PI / 2).translate(0, 0.05, -10.4), pool(0xffe9c8, '.13', 'float w = .22 + .75 * y; float a = exp(-pow(abs(abs(x) - .16) / max(w, .05) * 1.9, 2.)) * smoothstep(0., .1, y) * pow(max(0., 1. - y), 1.5) * 1.6;'));
    this.tail = make(new THREE.PlaneGeometry(3.6, 4.2).rotateX(-Math.PI / 2).translate(0, 0.05, 3.9), pool(0xff1a10, '.3', 'float a = pow(max(0., 1. - length(vec2(x, y * 2. - 1.4))), 2.) ;'));
    // Soft contact shadow so cars sit on the road at any quality level
    const shade = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vU; void main(){ vec2 p = abs(vU - .5) * 2.; float a = (1. - smoothstep(.55, 1., p.x)) * (1. - smoothstep(.72, 1., p.y)); gl_FragColor = vec4(0., 0., 0., a * .8); }' });
    this.shade = make(new THREE.PlaneGeometry(2.7, 5.9).rotateX(-Math.PI / 2).translate(0, 0.035, 0), shade); this.shade.renderOrder = 1;
  }
  begin() { this.all.forEach((m) => { m.count = 0; }); this.head.count = this.tail.count = this.shade.count = 0; }
  put(kind, x, y, z, ry, color, roll = 0, lights = true, pitch = 0, brake = 0) {
    const [hi, lo] = this.meshes[kind], m = Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) < this.near && hi.count < hi.instanceMatrix.count ? hi : lo; if (m.count >= m.instanceMatrix.count) return;
    tmp.position.set(x, y, z); tmp.rotation.set(pitch, ry, roll, 'YXZ'); tmp.scale.setScalar(1); tmp.updateMatrix();
    m.setMatrixAt(m.count, tmp.matrix); m.setColorAt(m.count, col.set(color)); m.car.array.set([brake, lights ? 1 : 0, (color * 0.0137 + kind.length * 0.31) % 1, lights ? 1 : 0], m.count * 4); m.count++;
    tmp.rotation.set(0, ry, 0); tmp.updateMatrix(); this.shade.setMatrixAt(this.shade.count++, tmp.matrix);
    if (lights) { this.head.setMatrixAt(this.head.count++, tmp.matrix); this.tail.setMatrixAt(this.tail.count++, tmp.matrix); }
  }
  end() { this.all.forEach((m) => { m.visible = m.count > 0; m.car.needsUpdate = m.visible; }); [...this.all, this.head, this.tail, this.shade].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); }
}

const LANES = [[2.8, -1], [6.2, -1], [-2.8, 1], [-6.2, 1]];
const cyc = () => (U.uTime.value / 26) % 1;

export class Street {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.max = 150; this.crowd = new Crowd(this.group);
    this.people = []; this.cars = []; this.parked = []; this.props = [];
  }
  populate(city, night, weather) {
    const cfg = CITIES[city], r = rng(city + night), busy = (0.45 + cfg.density * 0.75) * (night ? 0.75 : 1);
    this.cars = []; this.parked = []; this.people = [];
    // Every city drives something different
    const mix = { sedan: 5, suv: 4, hatch: 2, coupe: 1.2, pickup: 1.2, van: 1.4, ...({ Houston: { pickup: 4.5 }, Phoenix: { pickup: 3.5 }, Denver: { pickup: 3, suv: 5 }, Detroit: { pickup: 2.6, coupe: 2.4 }, Miami: { coupe: 3.4 }, 'Los Angeles': { coupe: 3, hatch: 3 }, 'Las Vegas': { coupe: 3 }, 'New York': { van: 2.6, pickup: 0.3 }, Seattle: { hatch: 3.6 }, Atlanta: { suv: 5.5 } }[city]) }, sum = Object.values(mix).reduce((a, b) => a + b, 0);
    const own = () => { let a = r() * sum; for (const k in mix) if ((a -= mix[k]) <= 0) return k; return 'sedan'; }, kind = () => (r() < (cfg.taxis || 0.05) ? 'taxi' : own());
    const paint = (k) => (k === 'taxi' ? 0xd99a12 : k === 'police' ? 0xe6e8ea : k === 'van' && r() < 0.6 ? 0xd8d8d2 : PAINT[Math.floor(r() * PAINT.length)]);
    LANES.forEach(([x, d], i) => { let z = 70; while (z > -520) { z -= 11 + r() * 56 / busy; const k = r() < 0.03 ? 'police' : kind(); this.cars.push({ x, d, lane: i, z, k, c: paint(k), v: 8, top: 10 + r() * 5 }); } });
    for (const s of [-1, 1]) for (let z = 56; z > -260; z -= 6.4 + r() * 1.4) { const cz = ((z + 45) % 90 + 90) % 90 - 45; if (Math.abs(cz) > 17 && r() < 0.62 && !(s < 0 && z < 6 && z > -9) && !(s > 0 && z > 12 && z < 36)) // keep the club door and the camera's spot clear
        { const k = own(); this.parked.push([k, s * 9.75, z, s > 0 ? 0 : Math.PI, paint(k)]); } }
    const n = Math.min(this.max - 24, Math.round(95 * busy * (weather === 'rain' || weather === 'storm' ? 0.5 : 1)));
    const men = ['tee', 'hoodie', 'suit', 'leather', 'tank', 'bomber', 'shirt', 'cap', 'beanie'], cold = weather === 'rain' || weather === 'storm', person = (o, list) => { const k = (list || (r() < 0.46 ? FEMALE.slice(0, 5) : men)).filter((x) => !(cold && ['tank', 'crop', 'active', 'dress', 'shirt'].includes(x))); o.k = k[Math.floor(r() * k.length)]; o.look = dressUp(o.k, r); o.s = o.s || 0.96 + r() * 0.07; o.p = r(); this.people.push(o); return o; };
    for (let i = 0; i < n; i++) { const s = r() < 0.5 ? -1 : 1, d = r() < 0.5 ? -1 : 1, x = s * (13.4 + r() * 2.8), z = 60 - r() * 260;
      if (r() < 0.2) { const a = s > 0 ? 1.57 : -1.57, pair = r() < 0.6; person({ x, z, v: 0, turn: pair ? 0.2 : a + (r() - 0.5) * 2, clip: pair ? 'talk' : r() < 0.5 ? 'phone' : 'stand' }); if (pair) person({ x: x + 0.15 * s, z: z - 0.95, v: 0, turn: Math.PI - 0.15, clip: r() < 0.4 ? 'cross' : 'stand' }); }
      else { const o = person({ x, z, d, v: 1.1 + r() * 0.42 }); if (r() < 0.14 && z > -120) { o.s = 1; person({ x: x + 0.72, z: z + 0.1, d, v: o.v }); } } }
    // The line outside the club, and the doormen
    for (let i = 0; i < 9; i++) person({ x: -15.2 + (r() - 0.5) * 0.5, z: -4.6 - i * 0.95, v: 0, turn: Math.PI + (r() - 0.5) * 1.5, clip: ['talk', 'phone', 'stand', 'cross'][Math.floor(r() * 4)] }, i % 2 ? ['dress', 'crop', 'blazer'] : ['shirt', 'suit', 'leather', 'bomber']);
    [[-3.1, 'suit'], [1.2, 'leather']].forEach(([z, k]) => { const o = person({ x: -16, z, v: 0, turn: -1.57, clip: 'cross', s: 1.06 }, [k]); o.look.top = 0x0b0b0c; o.look.legs = 0x0b0b0c; });
    // House and dock hands
    [[-405.7, -6, 1.2], [-405.4, -7.3, -0.9], [-394.2, -21, 2], [436.5, -14, -1.4], [437.4, -15.2, 1.9], [443.6, -31, 2.6]].forEach(([x, z, t], i) => person({ x, z, v: 0, turn: t, clip: ['talk', 'cross', 'phone'][i % 3] }, ['hoodie', 'beanie', 'cap', 'tank']));
  }
  update(dt, fleet) {
    const c = cyc(), green = c < 0.5;
    for (const o of this.cars) {
      let gap = 200, lead = 99; const p = o.z * o.d; // progress along travel direction
      for (const q of this.cars) if (q !== o && q.lane === o.lane) { const g = q.z * q.d - p; if (g > 0 && g < gap) { gap = g; lead = q.v; } }
      gap -= 7;
      if (!green) { const line = Math.ceil((p + 14.8) / 90) * 90 - 14.8 - 2.6, g = line - p; if (g > 0 && g < 46 && g > (o.v * o.v) / 14 - 1 && g < gap) { gap = g; lead = 0; } }
      const want = Math.min(o.top, Math.max(0, lead * 0.8 + (gap - 1.5) * 0.55)), acc = THREE.MathUtils.clamp((want - o.v) * 1.6, -7.5, 2.6);
      o.v = Math.max(0, o.v + acc * dt); o.brake = THREE.MathUtils.lerp(o.brake || 0, acc < -0.6 || o.v < 0.3 ? 1 : 0, Math.min(1, dt * 10)); o.z += o.v * o.d * dt; o.pitch = THREE.MathUtils.lerp(o.pitch || 0, -acc * 0.0035, Math.min(1, dt * 6));
      if (o.d < 0 && o.z < -520) o.z = 76; else if (o.d > 0 && o.z > 76) o.z = -520;
      if (this.props.length && o.z > -30) continue;
      fleet.put(o.k, o.x, 0, o.z, o.d < 0 ? 0 : Math.PI, o.c, 0, true, -o.pitch, o.brake || 0);
    }
    this.parked.forEach((p) => !(this.props.length && p[2] > -16) && fleet.put(p[0], p[1], 0, p[2], p[3], p[4], 0, false));
    this.props.forEach((p) => fleet.put(p.k, p.x, 0, p.z, p.ry, p.c, 0, p.lights !== false));
    const c0 = this.crowd, T = U.uTime.value; c0.begin(this.eye || { x: 0, y: 2, z: 20 });
    for (const o of this.people) {
      if (o.v) { o.z += o.v * o.d * dt; if (o.z > 60) o.z = -200; if (o.z < -200) o.z = 60; o.p += o.v * dt / (c0.stride(o.k) * o.s); }
      if (Math.abs(o.x - c0.eye.x) > 120) continue;
      const cz = Math.abs(((o.z + 45) % 90 + 90) % 90 - 45), y = Math.abs(o.x) < 100 ? (cz < 9 ? 0 : 0.16) : 0;
      c0.put(o.k, o.v ? 'walk' : o.clip || 'stand', o.v ? o.p : o.p + T / 7, o.x, y, o.z, o.v ? (o.d < 0 ? 0 : Math.PI) : o.turn, o.s, o.look);
    }
    this.figures && this.figures.forEach((f, i) => c0.put(f.k, f.clip || 'stand', i * 0.37 + T / 7, f.x, 0, f.z, f.ry, f.s || 1.02, f.look ||= dressUp(f.k, rng(f.k + i))));
    c0.end();
  }
}

export function makeRain(scene) {
  const N = 5200, p = new Float32Array(N * 6), e = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uRain: U.uRain, uNight: U.uNight, uLamp: U.uLamp, uDrive: { value: 0 } },
    vertexShader: `attribute float aEnd; uniform float uTime, uRain, uDrive; varying float vA; varying float vH;
      void main(){ vec3 b = vec3(46., 26., 46.); float sp = 21. + 6. * fract(position.x * 91.);
        vec3 w = position * b; w.y -= uTime * sp; w.x += uTime * 1.6; w.z += uTime * uDrive;
        vec3 o = cameraPosition - b * .5; w = o + mod(w - o, b);
        w -= vec3(1.6, -sp, uDrive) * .021 * aEnd; vH = w.y;
        vA = step(fract(position.z * 57.), uRain) * (1. - aEnd * .8); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (w.y < 0.) gl_Position.z = 9e9; }`,
    fragmentShader: 'varying float vA, vH; uniform float uNight; uniform vec3 uLamp; void main(){ vec3 c = mix(vec3(.62,.68,.74), mix(vec3(.1,.12,.16), uLamp, .45 * (1. - smoothstep(2., 9., vH))), uNight); gl_FragColor = vec4(c, vA * .3); }' });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 5; l.visible = false; scene.add(l);
  return l;
}

/** Steam vents and the crane/tower beacons. */
export function makeSteam(scene) {
  const vents = [[3.9, -14], [-5.2, -52], [7.4, 8], [-1.5, -96], [5.4, -124]], per = 14, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uNight: U.uNight, uLamp: U.uLamp },
    vertexShader: 'attribute vec2 aS; varying vec2 vU; varying float vT, vS; uniform float uTime; void main(){ vU = uv - .5; float t = fract(uTime * .11 + aS.x); vT = t; vS = aS.y; vec3 w = (instanceMatrix * vec4(0.,0.,0.,1.)).xyz; w.y += t * 5.4; w.x += t * t * 2.6 + .5 * sin(uTime * .7 + aS.y * 9.) * t; vec4 v = viewMatrix * vec4(w, 1.); v.xy += position.xy * (.7 + t * 3.6); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'varying vec2 vU; varying float vT, vS; uniform float uNight, uTime; uniform vec3 uLamp; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float r = length(vU) * 2.; float a = (1. - smoothstep(.1, 1., r)) * smoothstep(0., .12, vT) * pow(max(0., 1. - vT), 1.4) * smoothstep(.2, .75, n(vU * 4. + vS * 20. + vec2(0., -uTime * .3)) * .6 + n(vU * 9. + vS * 9.) * .4 + .15); gl_FragColor = vec4(mix(vec3(.75), uLamp * .34, uNight), a * .34); }' });
  const g = new THREE.PlaneGeometry(1, 1), s = new Float32Array(vents.length * per * 2), mesh = new THREE.InstancedMesh(g, m, vents.length * per);
  vents.forEach(([x, z], v) => { for (let i = 0; i < per; i++) { const k = v * per + i; tmp.position.set(x, 0, z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); mesh.setMatrixAt(k, tmp.matrix); s[k * 2] = i / per; s[k * 2 + 1] = Math.random(); } });
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 2)); mesh.frustumCulled = false; mesh.renderOrder = 4; scene.add(mesh);
  return mesh;
}

export function makeBeacons(list) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
  const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uNight: U.uNight },
    vertexShader: 'uniform float uTime, uNight; varying float vA; void main(){ vec4 v = viewMatrix * vec4(position, 1.); vA = uNight * smoothstep(.2, 1., sin(uTime * 2.4 + position.x)); gl_Position = projectionMatrix * v; gl_PointSize = clamp(2600. / -v.z, 3., 22.); }',
    fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .07, .04) * pow(max(0., 1. - r), 2.) * vA * 6., 1.); }' }));
  p.frustumCulled = false; return p;
}

/** Search helicopter: strobes, a beam, and a pool of light on the street. */
export class Heli {
  constructor(scene) {
    const g = this.g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x14181d, roughness: 0.4, metalness: 0.4 });
    const add = (geo, x, y, z, m = dark) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
    add(new THREE.CapsuleGeometry(1.1, 2.6, 6, 14).rotateX(Math.PI / 2), 0, 0, 0); add(new THREE.CylinderGeometry(0.16, 0.42, 5.4, 8).rotateX(Math.PI / 2), 0, 0.3, 4.4); add(new THREE.BoxGeometry(0.12, 1.6, 0.9), 0, 0.9, 7);
    [-1, 1].forEach((s) => add(new THREE.CylinderGeometry(0.06, 0.06, 4, 6).rotateX(Math.PI / 2), s, -1.6, 0)); this.rotor = add(new THREE.BoxGeometry(10.6, 0.05, 0.3), 0, 1.6, 0);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 1, 1, 28, 1, true).translate(0, -0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight },
      vertexShader: 'varying float vY; varying float vF; void main(){ vY = -position.y; vec3 n = normalize(normalMatrix * normal); vec4 v = modelViewMatrix * vec4(position, 1.); vF = abs(dot(n, normalize(-v.xyz))); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying float vY, vF; uniform float uNight; void main(){ gl_FragColor = vec4(vec3(.8,.9,1.) * vF * vF * (1. - vY * .72) * .16 * uNight, 1.); }' }));
    scene.add(g, this.beam); this.on = false; this.set(false);
  }
  set(on) { this.on = on; this.g.visible = this.beam.visible = on; if (!on) U.uSpot.value.w = 0; }
  update(t) {
    if (!this.on) return;
    const x = Math.sin(t * 0.16) * 30, z = -70 + Math.cos(t * 0.11) * 46, sx = Math.sin(t * 0.37) * 11, sz = -44 + Math.sin(t * 0.23) * 38;
    this.g.position.set(x, 62, z); this.g.rotation.set(0.1, Math.atan2(sx - x, sz - z) + Math.PI, 0); this.rotor.rotation.y = t * 31;
    U.uSpot.value.set(sx, sz, 5.5, 4.2 * U.uNight.value);
    const to = new THREE.Vector3(sx, 0, sz), from = this.g.position, d = to.clone().sub(from), L = d.length();
    this.beam.position.copy(from); this.beam.scale.set(5.5, L, 5.5); this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
  }
}

const ROLE = { boss: 'suit', enforcer: 'leather', dealer: 'hoodie', chemist: 'bomber', grower: 'cap', hauler: 'beanie' };
const FOE = { officer: 'cop', tactical: 'swat', sergeant: 'copf', gunman: 'tee', runner: 'hoodie', shotgun: 'tank', captain: 'leather', boss: 'suit' };

/** Two sides in the street, with tracers, flashes and people going down. */
export class Skirmish {
  constructor(scene) {
    const K = kit(); this.scene = scene; this.units = new Map(); this.fx = [];
    this.cast = new Fighters(scene);
    this.light = new THREE.PointLight(0xffc27a, 0, 26, 1.6); scene.add(this.light);
    const add = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracers = [...Array(12)].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1).translate(0, 0, 0.5), add(0xffd9a0)); m.visible = false; scene.add(m); return m; });
    this.blast = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 }, uTime: U.uTime },
      vertexShader: 'varying vec3 vP; varying float vF; uniform float uK; void main(){ vP = position; vec3 n = normalize(normalMatrix * normal); vec4 v = modelViewMatrix * vec4(position, 1.); vF = max(0., dot(n, normalize(-v.xyz))); gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec3 vP; varying float vF; uniform float uK, uTime; void main(){ float n = .5 + .5 * sin(vP.x * 9. + uTime * 7.) * sin(vP.y * 8. - uTime * 11.) * sin(vP.z * 10.); gl_FragColor = vec4(mix(vec3(1., .22, .03), vec3(1., .75, .3), n) * pow(max(0., vF), 1.6) * (.4 + n) * pow(max(0., 1. - uK), 1.4) * 1.1, 1.); }' }));
    this.blast.visible = false; scene.add(this.blast); this.on = false;
    const wall = K.pave; this.walls = new THREE.Group(); this.walls.visible = false; scene.add(this.walls);
    [[-4.6, -5.5], [-1.4, -5.3], [1.9, -5.5], [5, -5.2], [-5, 2.1], [-1.6, 1.9], [1.8, 2.1], [5, 1.9]].forEach(([x, z], i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.86, 0.42), wall); m.position.set(x, 0.43, z); m.rotation.y = ((i * 37) % 7 - 3) * 0.05; m.castShadow = m.receiveShadow = true; this.walls.add(m); });
  }
  set(units, colors = {}) {
    if (!units && !this.on) return; this.on = !!units; this.walls.visible = this.on; if (!units) { this.units.clear(); this.cast.begin(); this.cast.end(); return; }
    ['us', 'them'].forEach((side) => { const l = units.filter((u) => u.side === side); l.forEach((u, i) => {
      const o = this.units.get(u.id) || { x: (i - (l.length - 1) / 2) * Math.min(2.7, 13 / l.length) + (side === 'us' ? -0.4 : 0.3), z: side === 'us' ? 3.2 + (i % 2) * 1.5 : -6.6 - (i % 2) * 1.6, fall: 0, duck: 0, kick: 0, flinch: 0 };
      Object.assign(o, { side, down: u.down, cover: u.cover, away: u.bought, s: u.kind === 'boss' || u.role === 'boss' ? 1.05 : u.kind === 'shotgun' ? 1.04 : 1, gun: u.kind === 'officer' || u.kind === 'runner' || u.kind === 'sergeant' || u.role === 'chemist' || u.role === 'grower' || u.role === 'dealer' ? 'pistol' : u.kind === 'shotgun' || u.role === 'hauler' ? 'shotgun' : 'rifle' });
      if (!o.kind) { const r = rng(String(u.id) + (u.name || '')); o.kind = (u.face && u.face.kind) || (side === 'us' ? ROLE[u.role] : FOE[u.kind]) || 'tee'; o.look = { ...dressUp(o.kind, r), ...(u.face && u.face.look) }; o.lean = i % 2 ? -1 : 1; o.p = r() * 6; if (side === 'them' && colors.them && !['cop', 'copf', 'swat'].includes(o.kind)) o.look.top = new THREE.Color(colors.them).multiplyScalar(0.55).getHex(); }
      this.units.set(u.id, o);
    }); });
  }
  head(id) { const o = this.units.get(id); return o && (o.top ? o.top.clone() : new THREE.Vector3(o.x, 2.1 * o.s - o.duck * 0.4, o.z)); }
  shoot(from, to, miss, heavy) {
    const a = this.units.get(from), b = this.units.get(to); if (!a || !b) return;
    a.kick = 1; const n = heavy ? 5 : 3;
    for (let i = 0; i < n; i++) this.fx.push({ at: i * (heavy ? 0.03 : 0.085), a, b, miss });
    this.flinchAt = { b, t: 0.14, miss };
  }
  explode(id) { const list = [...this.units.values()].filter((o) => o.side === 'them' && !o.down); const m = list.reduce((s, o) => s + o.x, 0) / (list.length || 1); this.boom = 0; this.blast.position.set(m, 0.6, -9.2); const a = this.units.get(id); if (a) a.kick = 1; }
  update(dt) {
    let light = 0;
    this.fx = this.fx.filter((f) => { f.at -= dt; if (f.at > 0) return true;
      if (!f.m) { f.m = this.tracers.find((m) => !m.visible); if (!f.m) return false; f.life = 0.07; const s = f.a.side === 'us' ? -1 : 1, p = f.a.muzzle ? f.a.muzzle.clone() : new THREE.Vector3(f.a.x, 1.45, f.a.z + s * 0.8), q = new THREE.Vector3(f.b.x + (Math.random() - 0.5) * (f.miss ? 2.4 : 0.3), 1.25 + (Math.random() - 0.5) * (f.miss ? 1.2 : 0.3), f.b.z - s * (f.miss ? -6 : 0)); f.m.position.copy(p); f.m.lookAt(q); f.m.scale.set(1, 1, p.distanceTo(q)); f.m.visible = true; this.light.position.copy(p); f.a.flash = 1; }
      f.life -= dt; f.m.material.opacity = Math.max(0, f.life / 0.07); light = 45; if (f.life <= 0) { f.m.visible = false; return false; } return true; });
    if (this.flinchAt && (this.flinchAt.t -= dt) <= 0) { if (!this.flinchAt.miss) this.flinchAt.b.flinch = 1; this.flinchAt = null; }
    if (this.boom !== undefined) { this.boom += dt / 0.75; const k = Math.min(1, this.boom); this.blast.visible = k < 1; this.blast.scale.setScalar(1 + 6 * Math.sqrt(k)); this.blast.scale.y *= 0.62; this.blast.material.uniforms.uK.value = k; this.light.position.set(this.blast.position.x, 2.5, -7); light = Math.max(light, 120 * (1 - k)); if (k >= 1) this.boom = undefined; }
    this.light.intensity = this.on ? light : 0;
    if (!this.on) return; const C = this.cast, T = U.uTime.value; C.begin();
    for (const o of this.units.values()) {
      const e = (k, v, s) => { o[k] += (v - o[k]) * Math.min(1, dt * s); }; e('fall', o.down && !o.away ? 1 : 0, 5); e('duck', o.cover && !o.down ? 1 : 0, 8); e('kick', 0, 11); e('flinch', 0, 6);
      let ry = o.side === 'us' ? 0 : Math.PI; if (o.away) { o.z -= dt * 5; o.ran = (o.ran || 0) + dt * 5; ry = 0; if (o.z < -60) continue; }
      const at = C.put(o, o.x, o.z, ry, o.s, { duck: o.duck, kick: o.kick, flinch: o.flinch, fall: o.fall, run: o.away ? o.ran + 0.01 : 0, sway: Math.sin(T * 1.3 + o.p) }); if (at) { o.muzzle = at.muzzle; o.top = at.head; }
    }
    C.end();
  }
}
