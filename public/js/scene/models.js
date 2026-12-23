import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const part = (geo, id) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
  return g;
};
const box = (w, h, d, x, y, z, id) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), id);
const cyl = (r1, r2, h, n, x, y, z, id) => part(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), id);

// Side profile in metres (length, height), extruded across the car's width.
function extrude(points, width, bevel, id, smooth) {
  const s = new THREE.Shape();
  if (smooth) { s.moveTo(...points[0]); s.splineThru(points.slice(1).map((p) => new THREE.Vector2(...p))); }
  else points.forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(width - bevel * 2) / 2).rotateY(Math.PI / 2);
  return part(toCreasedNormals(g, 0.55), id);
}

// Parts: 0 paint, 1 glass, 2 rubber/trim, 3 headlamp, 4 tail lamp, 5 rim, 6 red beacon, 7 blue beacon, 8 taxi sign
// Cars point towards -z.
function car({ body, glass, w, wheelR, axles, lampY, front, rear, extras = [] }) {
  const g = [extrude(body, w, 0.09, 0), extrude(glass, w - 0.2, 0.12, 1)];
  // Pillars and roof skin over the glass
  const roof = glass.filter((p) => p[1] > Math.max(...glass.map((q) => q[1])) - 0.12);
  const x0 = Math.min(...roof.map((p) => p[0])), x1 = Math.max(...roof.map((p) => p[0])), ry = Math.max(...roof.map((p) => p[1]));
  g.push(box(w - 0.32, 0.06, x1 - x0 + 0.06, 0, ry + 0.005, -(x0 + x1) / 2, 0));
  g.push(box(w - 0.17, ry - 0.98, 0.09, 0, (ry + 0.96) / 2, -(x0 + x1) / 2 + 0.05, 0));
  axles.forEach((z) => [-1, 1].forEach((s) => {
    g.push(part(new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 18).rotateZ(Math.PI / 2).translate(s * (w / 2 - 0.1), wheelR, -z), 2));
    g.push(part(new THREE.CylinderGeometry(wheelR * 0.64, wheelR * 0.64, 0.26, 10).rotateZ(Math.PI / 2).translate(s * (w / 2 - 0.095), wheelR, -z), 5));
  }));
  [-1, 1].forEach((s) => {
    g.push(box(0.42, 0.13, 0.1, s * (w / 2 - 0.34), lampY, -front + 0.03, 3));
    g.push(box(0.44, 0.13, 0.08, s * (w / 2 - 0.32), lampY + 0.09, -rear - 0.01, 4));
    g.push(box(0.16, 0.1, 0.12, s * (w / 2 + 0.05), 1.0, -(front * 0.28), 0));
  });
  g.push(box(w * 0.5, 0.18, 0.06, 0, lampY - 0.16, -front + 0.02, 2), box(w - 0.3, 0.1, 0.1, 0, 0.34, -front + 0.06, 2), box(w - 0.3, 0.1, 0.1, 0, 0.36, -rear - 0.04, 2));
  g.push(...extras);
  return mergeGeometries(g);
}

const SEDAN = {
  w: 1.84, wheelR: 0.33, axles: [1.42, -1.38], lampY: 0.68, front: 2.38, rear: -2.34,
  body: [[-2.34, 0.3], [-2.38, 0.62], [-2.3, 0.96], [-1.5, 1.02], [0.95, 1.0], [2.0, 0.86], [2.36, 0.7], [2.38, 0.42], [2.3, 0.28]],
  glass: [[-1.95, 0.96], [-1.25, 1.4], [-0.5, 1.46], [0.2, 1.42], [1.15, 0.96]]
};
const SUV = {
  w: 1.98, wheelR: 0.39, axles: [1.5, -1.42], lampY: 0.86, front: 2.4, rear: -2.36,
  body: [[-2.36, 0.38], [-2.4, 0.8], [-2.36, 1.12], [1.05, 1.14], [2.16, 1.04], [2.4, 0.9], [2.4, 0.48], [2.3, 0.36]],
  glass: [[-2.3, 1.08], [-2.05, 1.7], [-1.4, 1.78], [0.1, 1.74], [1.2, 1.08]]
};
const VAN = {
  w: 2.05, wheelR: 0.37, axles: [1.75, -1.6], lampY: 0.84, front: 2.76, rear: -2.76,
  body: [[-2.76, 0.4], [-2.78, 2.2], [-2.6, 2.32], [1.0, 2.32], [1.5, 2.1], [2.05, 1.2], [2.66, 1.02], [2.78, 0.8], [2.74, 0.4]],
  glass: [[1.0, 1.24], [1.02, 1.98], [1.42, 2.0], [1.96, 1.24]]
};

export const buildCars = () => ({
  sedan: car(SEDAN), suv: car(SUV), van: car(VAN),
  taxi: car({ ...SEDAN, extras: [box(0.62, 0.17, 0.2, 0, 1.58, 0.42, 8)] }),
  police: car({ ...SEDAN, extras: [box(0.56, 0.13, 0.26, -0.33, 1.56, 0.4, 6), box(0.56, 0.13, 0.26, 0.33, 1.56, 0.4, 7)] })
});

export const CAR_KINDS = /* glsl */`
  if (k == 0) { gR = .22; gM = .35; diffuseColor.rgb = vColor; }
  else if (k == 1) { diffuseColor.rgb = vec3(.012,.015,.018); gR = .05; gM = .2; }
  else if (k == 2) { diffuseColor.rgb = vec3(.018); gR = .85; }
  else if (k == 3) { diffuseColor.rgb = vec3(.8); gR = .1; gE = vec3(1.,.93,.8) * mix(.5, 7., uNight); }
  else if (k == 4) { diffuseColor.rgb = vec3(.25,.01,.01); gR = .2; gE = vec3(1.,.04,.02) * mix(.15, 3.2, uNight); }
  else if (k == 5) { diffuseColor.rgb = vec3(.36); gR = .3; gM = .9; }
  else if (k == 6) { float f = step(.5, fract(uTime * 1.9)) * step(.4, fract(uTime * 9.)); diffuseColor.rgb = vec3(.3,0.,0.); gE = vec3(1.,.03,.05) * f * 8.; }
  else if (k == 7) { float f = step(fract(uTime * 1.9), .5) * step(.4, fract(uTime * 9.)); diffuseColor.rgb = vec3(0.,.02,.3); gE = vec3(.05,.15,1.) * f * 8.; }
  else { diffuseColor.rgb = vec3(.8,.7,.3); gE = vec3(1.,.82,.4) * mix(.2, 2.2, uNight); }`;

// Walkers: 0 trousers, 1 jacket, 2 skin, 3 shoes. aPart fraction-free; limbs swing in the vertex shader.
export function buildWalker(armed) {
  const cap = (r, l, x, y, z, id) => part(new THREE.CapsuleGeometry(r, l, 3, 8).translate(x, y, z), id);
  const g = [];
  [-1, 1].forEach((s) => {
    g.push(cap(0.085, 0.66, s * 0.1, 0.5, 0, 0));
    g.push(box(0.11, 0.09, 0.27, s * 0.1, 0.06, -0.05, 3));
    if (armed) { // both hands forward on a gun; faces -z
      g.push(part(new THREE.CapsuleGeometry(0.06, 0.46, 3, 8).rotateX(Math.PI / 2 - 0.12).rotateY(s * 0.4).translate(s * 0.15, 1.36, -0.27), 1));
      g.push(part(new THREE.SphereGeometry(0.055, 6, 5).translate(s * 0.045, 1.4, -0.54), 2)); return;
    }
    g.push(cap(0.062, 0.48, s * 0.265, 1.14, 0, 1));
    g.push(part(new THREE.SphereGeometry(0.055, 6, 5).translate(s * 0.265, 0.8, 0), 2));
  });
  g.push(part(new THREE.CapsuleGeometry(0.19, 0.36, 4, 10).scale(1.08, 1, 0.68).translate(0, 1.2, 0), 1));
  g.push(part(new THREE.SphereGeometry(0.115, 10, 8).scale(0.92, 1.15, 1).translate(0, 1.66, 0), 2));
  g.push(part(new THREE.SphereGeometry(0.122, 10, 6, 0, 6.3, 0, 1.5).scale(0.95, 1.1, 1.05).translate(0, 1.685, 0.012), 3));
  g.push(cyl(0.05, 0.06, 0.12, 6, 0, 1.52, 0, 2));
  if (armed) g.push(box(0.045, 0.09, 0.5, 0, 1.44, -0.72, 3), box(0.04, 0.17, 0.06, 0, 1.36, -0.6, 3));
  return mergeGeometries(g);
}
export const WALKER_KINDS = `
  vec3 s1 = mix(vec3(.62,.42,.3), vec3(.16,.09,.06), fract(vColor.r * 13.7 + vColor.g * 5.));
  if (k == 0) diffuseColor.rgb = vColor.bgr * .28 + .015; else if (k == 1) diffuseColor.rgb = vColor; else if (k == 2) diffuseColor.rgb = s1; else diffuseColor.rgb = vec3(.02);
  gR = .85;`;
export const WALKER_SWING = `
  { float ph = uTime * 6.2 * aGait.x + aGait.y; float side = sign(position.x + 1e-4);
    float leg = step(position.y, .98) * step(abs(position.x), .22), arm = step(.225, abs(position.x)) * step(position.y, 1.5);
    float a = sin(ph) * side * (leg * .52 - arm * .42) * step(.01, aGait.x), py = leg > .5 ? .92 : 1.4;
    vec2 q = vec2(transformed.y - py, transformed.z); float amt = leg + arm;
    if (amt > .5) { transformed.y = py + q.x * cos(a) - q.y * sin(a); transformed.z = q.x * sin(a) + q.y * cos(a); }
    transformed.y += abs(cos(ph)) * .035 * step(.01, aGait.x); }`;

// Trees: 0 bark, 1 foliage
export function buildPalm() {
  const g = [], H = 9, bend = (y) => 0.9 * (y / H) ** 2;
  const trunk = new THREE.CylinderGeometry(0.13, 0.24, H, 8, 10).translate(0, H / 2, 0), p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + 0.08 * Math.sin(y * 9)) + bend(y)); }
  trunk.computeVertexNormals(); g.push(part(trunk, 0));
  for (let f = 0; f < 17; f++) {
    const a = f * 2.399, lift = 0.75 - (f / 17) * 1.35, len = 2.9 + (f % 3) * 0.25, v = [], idx = [];
    const at = (t) => { const r = len * t; return [r, H + r * lift * (1 - t * 0.55) - 1.55 * t * t * len * 0.42]; };
    const N = 12;
    for (let i = 0; i < N; i++) { // paired leaflets off a drooping spine
      const t0 = 0.08 + (i / N) * 0.92, [r, y] = at(t0), [r1, y1] = at(Math.min(1, t0 + 0.055)), L = 0.62 * Math.sin(Math.PI * (0.18 + t0 * 0.78));
      for (const s of [-1, 1]) {
        const b = v.length / 3;
        v.push(r, y, 0, r1, y1, 0, r1 + L * 0.42, y1 - L * 0.5, s * L); idx.push(b, b + 1, b + 2);
      }
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.setIndex(idx); G.computeVertexNormals();
    G.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2));
    G.rotateY(a).translate(bend(H), 0, 0); g.push(part(G, 1));
  }
  return mergeGeometries(g);
}

export function buildTree() {
  const g = [cyl(0.1, 0.17, 3.2, 7, 0, 1.6, 0, 0)];
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4; i++) g.push(part(new THREE.CylinderGeometry(0.03, 0.08, 1.8, 5).translate(0, 0.9, 0).rotateZ(0.5 + r() * 0.4).rotateY(i * 1.7).translate(0, 2.6, 0), 0));
  const v = [], n = [];
  for (let i = 0; i < 1100; i++) { // loose leaf cards fill a lumpy crown
    const a = r() * 6.283, b = Math.acos(2 * r() - 1), lob = 0.75 + 0.35 * Math.sin(a * 3 + b * 4), R = (0.62 + 0.38 * r()) * lob;
    const d = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b) * 0.9, Math.sin(b) * Math.sin(a)), c = d.clone().multiplyScalar(R * 2.05).add(new THREE.Vector3(0, 4.7, 0));
    const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), w = new THREE.Vector3().crossVectors(u, d).normalize(), z = 0.12 + r() * 0.15;
    [[-1, -0.5], [1, -0.5], [0, 1]].forEach(([p, q]) => { v.push(c.x + (u.x * p + w.x * q) * z, c.y + (u.y * p + w.y * q) * z, c.z + (u.z * p + w.z * q) * z); n.push(d.x, d.y * 0.8 + 0.35, d.z); });
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.push(part(G, 1));
  return mergeGeometries(g);
}
export const TREE_KINDS = `if (k == 0) { diffuseColor.rgb = vec3(.13,.095,.07); gR = .95; } else { diffuseColor.rgb = vColor * (.65 + .6 * vnoise(vW.xz * 2. + vW.y)); gR = .8; }`;

// Street furniture: 0 metal, 1 lamp head, 2 red signal, 3 green signal, 4 amber, 5 galvanised
export function buildLamp() {
  return mergeGeometries([
    cyl(0.07, 0.12, 8, 8, 0, 4, 0, 0), cyl(0.17, 0.2, 0.7, 8, 0, 0.35, 0, 0),
    part(new THREE.CylinderGeometry(0.045, 0.06, 2.9, 6).rotateZ(Math.PI / 2 - 0.1).translate(-1.4, 8.12, 0), 0),
    box(0.85, 0.12, 0.3, -2.85, 8.24, 0, 0), box(0.68, 0.05, 0.22, -2.85, 8.16, 0, 1)
  ]);
}
export function buildSignal() {
  const g = [cyl(0.1, 0.14, 6.4, 8, 0, 3.2, 0, 0), part(new THREE.CylinderGeometry(0.06, 0.09, 6.4, 6).rotateZ(Math.PI / 2).translate(-3.2, 6.1, 0), 0)];
  [-3.6, -6].forEach((x) => {
    g.push(box(0.36, 1.1, 0.3, x, 5.85, 0, 0));
    [[6.2, 2], [5.86, 4], [5.52, 3]].forEach(([y, id]) => g.push(part(new THREE.CylinderGeometry(0.115, 0.115, 0.06, 12).rotateX(Math.PI / 2).translate(x, y, 0.17), id)));
  });
  return mergeGeometries(g);
}
export const FURNITURE_KINDS = `
  float cyc = fract(uTime / 26.); gR = .55; gM = .5; diffuseColor.rgb = vec3(.045,.05,.05);
  if (k == 1) gE = uLamp * mix(.05, 13., uNight);
  else if (k == 2) { diffuseColor.rgb = vec3(.1,0.,0.); gE = vec3(1.,.05,.02) * 7. * step(.55, cyc); }
  else if (k == 3) { diffuseColor.rgb = vec3(0.,.08,.03); gE = vec3(.05,1.,.45) * 5. * step(cyc, .47); }
  else if (k == 4) { diffuseColor.rgb = vec3(.1,.05,0.); gE = vec3(1.,.5,.05) * 6. * step(.47, cyc) * step(cyc, .55); }
  else if (k == 5) diffuseColor.rgb = vec3(.35,.36,.37);`;
