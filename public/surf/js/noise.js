// Textures made at start-up: ripples, foam and cloud noise. All of them tile.
import * as THREE from 'three';
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const finish = (d, n) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };

/** Ripple slopes in RG and height in B, summed from wind-aligned wave trains. */
export function ripples(n = 256) {
  const r = rng(5), h = new Float32Array(n * n), sx = new Float32Array(n * n), sy = new Float32Array(n * n), TAU = Math.PI * 2, tab = new Float32Array(n * 2); let max = 0;
  for (let w = 0; w < 70; w++) {
    const k = 1.5 + 26 * r() ** 1.7, a = (r() + r() + r() - 1.5) * 1.5 + Math.PI / 2, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), q = Math.hypot(kx, ky); if (!q) continue;
    const amp = q ** -1.35, ph = Math.floor(r() * n); for (let i = 0; i < n; i++) { tab[i] = Math.sin(TAU * i / n); tab[n + i] = Math.cos(TAU * i / n); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = (((kx * x + ky * y + ph) % n) + n) % n, i = y * n + x; h[i] += amp * tab[p]; sx[i] += amp * kx * tab[n + p]; sy[i] += amp * ky * tab[n + p]; }
  }
  for (let i = 0; i < n * n; i++) max = Math.max(max, Math.abs(sx[i]), Math.abs(sy[i]));
  const d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) d.set([127.5 + 127.5 * sx[i] / max, 127.5 + 127.5 * sy[i] / max, Math.min(255, Math.max(0, 128 + h[i] * 45)), 255], i * 4);
  return finish(d, n);
}
/** R cloud noise, G lacy foam, B dense bubbles, A fine noise. */
export function matter(n = 256) {
  const layer = (c, seed) => { const r = rng(seed), g = Float32Array.from({ length: c * c }, r); return (x, y) => { x *= c; y *= c; const i = Math.floor(x), j = Math.floor(y); let f = x - i, k = y - j; f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k); const G = (a, b) => g[((b % c) + c) % c * c + ((a % c) + c) % c]; return (G(i, j) * (1 - f) + G(i + 1, j) * f) * (1 - k) + (G(i, j + 1) * (1 - f) + G(i + 1, j + 1) * f) * k; }; };
  const fb = (c, o, seed) => { const L = Array.from({ length: o }, (_, i) => layer(c << i, seed + i)); return (x, y) => { let a = 0.5, s = 0, t = 0; for (const l of L) { s += a * l(x, y); t += a; a *= 0.52; } return s / t; }; };
  const cells = (c, seed) => { const r = rng(seed), p = Array.from({ length: c * c }, () => [r(), r()]); return (x, y) => { x *= c; y *= c; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = p[((j + v + c) % c) * c + (i + u + c) % c], d = Math.hypot(i + u + q[0] - x, j + v + q[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; }; };
  const A = fb(4, 6, 1), W = fb(6, 3, 21), F = fb(24, 3, 31), C1 = cells(9, 3), C2 = cells(22, 4), C3 = cells(48, 6), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, wx = u + (W(u, v) - 0.5) * 0.09 + 1, wy = v + (W(v, u) - 0.5) * 0.09 + 1, [a, b] = C1(wx % 1, wy % 1), [e, g] = C2(wx % 1, wy % 1), [p] = C3(u, v);
    const lace = Math.max(1 - (b - a) * 2.6, (1 - (g - e) * 2.4) * 0.72), bub = 0.5 * (1 - e) + 0.5 * (1 - p);
    d.set([A(u, v), Math.max(0, lace) * (0.55 + 0.6 * W(u + 0.3, v)), Math.max(0, bub) * (0.7 + 0.5 * F(u, v)), F(u, v)].map((q) => Math.min(255, Math.max(0, q * 255))), (y * n + x) * 4);
  }
  return finish(d, n);
}
