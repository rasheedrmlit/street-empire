import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const part = (geo, id) => {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(id), 1));
  return g;
};
const box = (w, h, d, x, y, z, id) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), id);
const cyl = (r1, r2, h, n, x, y, z, id) => part(new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), id);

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
