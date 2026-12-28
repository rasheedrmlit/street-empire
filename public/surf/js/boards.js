// Surfboards, shaped from an outline, a rocker line and a rail, then painted.
import * as THREE from 'three';
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Half width at t, 0 tail to 1 nose. */
const outline = (b, t) => { const w = t < 0.52 ? 1 - (1 - t / 0.52) ** 2.4 * (1 - b.tail * 0.62) : 1 - ((t - 0.52) / 0.48) ** (1.7 + b.nose * 1.5) * 1; return Math.max(0, w) * (1 - (1 - sm(0, 0.03 + 0.02 * b.tail, t)) * (b.swallow ? 0.25 : 0.6)) * b.wide / 2; };
export const rocker = (b, z) => { const q = z / (b.len / 2); return q > 0 ? b.rocker * q ** 2.6 : b.rocker * 0.45 * (-q) ** 2.2; };

function paint(b, logo) {
  const W = 512, H = 2048, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, c = mk(), g = c.getContext('2d'), [base, a, d] = b.paint; g.fillStyle = base; g.fillRect(0, 0, W, H);
  // Deck fills the left half, bottom the right; the nose is at the top
  const half = (x0) => { g.save(); g.beginPath(); g.rect(x0, 0, W / 2, H); g.clip(); g.translate(x0, 0);
    if (b.art === 'tip') { g.fillStyle = a; g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 0); g.lineTo(256, 420); g.lineTo(0, 640); g.fill(); g.fillStyle = d; g.beginPath(); g.moveTo(0, 665); g.lineTo(256, 445); g.lineTo(256, 500); g.lineTo(0, 720); g.fill(); }
    if (b.art === 'split') { g.fillStyle = d; g.fillRect(0, 0, 256, 760); g.fillStyle = a; g.fillRect(0, 760, 256, 70); g.fillRect(0, 860, 256, 24); }
    if (b.art === 'classic') { g.fillStyle = a; g.fillRect(0, 0, 34, H); g.fillRect(222, 0, 34, H); g.fillRect(0, 520, 256, 120); g.fillStyle = d; g.fillRect(0, 556, 256, 14); g.fillRect(0, 590, 256, 14); }
    if (b.art === 'bands') { g.fillStyle = a; g.fillRect(0, 300, 256, 210); g.fillStyle = d; g.fillRect(0, 340, 256, 40); g.fillRect(0, 1500, 256, 548); }
    g.restore(); }; half(0); half(256);
  for (const x of [128, 384]) { g.fillStyle = 'rgba(120,84,48,.85)'; g.fillRect(x - 1.5, 0, 3, H); }
  g.save(); g.translate(128, 900); g.rotate(-Math.PI / 2); g.fillStyle = b.art === 'classic' ? a : '#14363b'; g.font = '700 44px "Saira", sans-serif'; g.textAlign = 'center'; g.fillText(logo, -40, 62); g.restore();
  // Wax: a dull, slightly bumpy patch where the feet go
  const r = mk(), h = r.getContext('2d'); h.fillStyle = 'rgb(0,42,0)'; h.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { const y = 560 + Math.random() * 1340, x = 26 + Math.random() * 204; h.fillStyle = `rgba(0,${150 + Math.random() * 60},0,.5)`; h.beginPath(); h.arc(x, y, 3 + Math.random() * 6, 0, 7); h.fill(); g.fillStyle = 'rgba(255,255,250,.10)'; g.beginPath(); g.arc(x, y, 3 + Math.random() * 5, 0, 7); g.fill(); }
  // Tail pad on the performance boards
  if (b.id === 'short' || b.id === 'gun') { g.fillStyle = '#1c2224'; g.fillRect(52, 1720, 152, 210); h.fillStyle = 'rgb(0,225,0)'; h.fillRect(52, 1720, 152, 210); g.fillStyle = 'rgba(255,255,255,.07)'; for (let y = 1726; y < 1926; y += 12) g.fillRect(56, y, 144, 4); }
  const t = new THREE.CanvasTexture(c), q = new THREE.CanvasTexture(r); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = q.anisotropy = 8; return [t, q];
}
export function makeBoard(b, logo = 'GROUNDSWELL') {
  const nz = 72, nr = 28, P = [], U = [], I = [];
  for (let j = 0; j <= nz; j++) { const e = j / nz, t = e < 0.5 ? 2 * e * e : 1 - 2 * (1 - e) ** 2, w = outline(b, t), z = (t - 0.5) * b.len, th = b.thick * (0.28 + 0.72 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.96 + 0.02))) ** 0.6), y = rocker(b, z);
    for (let i = 0; i <= nr; i++) { const top = i <= nr / 2, k = top ? i / (nr / 2) : (i - nr / 2) / (nr / 2), x = Math.cos(Math.PI * k) * (top ? 1 : -1), s = Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 3.2)), yy = top ? s * th * 0.55 : -s * th * 0.45, cut = b.swallow && t < 0.09 ? (1 - Math.abs(x)) * (0.09 - t) / 0.09 * b.swallow : 0; P.push(x * w, y + yy - th * 0.55, z + cut); U.push(top ? 0.25 - x * w / b.wide * 0.96 * 0.5 : 0.75 + x * w / b.wide * 0.96 * 0.5, t); } }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const a = j * (nr + 1) + i, c = a + nr + 1; I.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const [map, rough] = paint(b, logo), m = new THREE.MeshPhysicalMaterial({ map, roughnessMap: rough, roughness: 1, clearcoat: 0.55, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), o = new THREE.Group(), body = new THREE.Mesh(g, m); body.castShadow = body.receiveShadow = true; o.add(body);
  const fin = (x, z, s, cant) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(-0.02, -0.075, -0.105, -0.115); sh.quadraticCurveTo(-0.083, -0.05, -0.095, 0); const q = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1, curveSegments: 10 }); q.rotateY(-Math.PI / 2); q.scale(1, s, s); const f = new THREE.Mesh(q, FIN); f.position.set(x, rocker(b, z) - b.thick * 0.85, z); f.rotation.z = cant; f.castShadow = true; o.add(f); };
  const tail = -b.len / 2; if (b.fins === 1) fin(0, tail + 0.42, 1.9, 0); if (b.fins === 2) [1, -1].forEach((s) => fin(s * 0.17, tail + 0.36, 1.25, s * 0.1)); if (b.fins >= 3) { [1, -1].forEach((s) => fin(s * 0.13, tail + 0.42, 1.05, s * 0.12)); if (b.fins === 3) fin(0, tail + 0.2, 1, 0); else [1, -1].forEach((s) => fin(s * 0.075, tail + 0.24, 0.9, s * 0.06)); }
  o.userData.dispose = () => { map.dispose(); rough.dispose(); m.dispose(); o.traverse((q) => q.geometry && q.geometry.dispose()); }; return o;
}
const FIN = new THREE.MeshPhysicalMaterial({ color: 0x1a2a2e, roughness: 0.3, clearcoat: 0.6 });
/** Side-on outline for the menu. */
export function boardSVG(b) { const n = 40, pts = (s) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [(1 - t) * b.len * 100, 31 + s * outline(b, t) * 100]; }), a = pts(1), c = pts(-1).reverse(), d = 'M' + [...a, ...c].map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L') + 'Z'; return `<svg viewBox="0 0 312 62" aria-hidden="true"><path d="${d}" fill="${b.paint[0]}" stroke="#14363b" stroke-width="1.5"/><path d="M4 31H${b.len * 100 - 4}" stroke="${b.paint[1]}" stroke-width="3"/></svg>`; }
