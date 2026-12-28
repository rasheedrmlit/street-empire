// Small geometry toolkit: coloured boxes, cylinders and bevelled side profiles merged into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const col = new THREE.Color();
export class Kit {
  constructor() { this.list = []; }
  add(g, color, m) { if (m) g.applyMatrix4(m); g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new Float32Array(n * 3); col.set(color); for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); this.list.push(g); return this; }
  /** Box with UVs in metres so textures keep one scale everywhere. */
  box(x, y, z, sx, sy, sz, color = 0xffffff, uv = 1, rot) {
    const g = new THREE.BoxGeometry(sx, sy, sz), t = g.attributes.uv, d = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]], o = (x * .37 + z * .61) % 1; for (let i = 0; i < 24; i++) { const [a, b] = d[i >> 2]; t.setXY(i, t.getX(i) * a * uv + o, t.getY(i) * b * uv + (i >> 2 === 2 || i >> 2 === 3 ? 0 : y - sy / 2) * uv); }
    if (rot) { g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); } g.translate(x, y, z); return this.add(g, color);
  }
  /** Cylinder along an axis. */
  tube(x, y, z, r, len, color, axis = 'y', r2 = r, seg = 14, open = false) { const g = new THREE.CylinderGeometry(r2, r, len, seg, 1, open); if (axis === 'z') g.rotateX(-Math.PI / 2); if (axis === 'x') g.rotateZ(-Math.PI / 2); g.translate(x, y, z); return this.add(g, color); }
  /** Side profile given as [forward, up] points, extruded to a width. Forward is -z. */
  side(points, width, color, bevel = .003, x = 0, holes = []) {
    const path = (p, P) => { const s = new P(); p.forEach(([f, u], i) => (i ? s.lineTo(-f, u) : s.moveTo(-f, u))); s.closePath(); return s; }, s = path(points, THREE.Shape); holes.forEach((h) => s.holes.push(path(h, THREE.Path)));
    const w = Math.max(.001, width - bevel * 2), g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 }); g.rotateY(-Math.PI / 2); g.translate(x + w / 2, 0, 0); return this.add(g, color);
  }
  done() { const g = mergeGeometries(this.list); this.list.forEach((q) => q.dispose()); this.list = []; return g; }
  mesh(material, shadow = true) { const m = new THREE.Mesh(this.done(), material); m.castShadow = m.receiveShadow = shadow; return m; }
}
