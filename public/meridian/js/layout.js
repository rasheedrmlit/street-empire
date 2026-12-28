// The port of Dravnik. x runs from the start (0) to the far gate (180), z from the quay (-40) inland (40), y is up.
// Every box here is what bullets, boots and AI collide with; the renderer dresses it.
export const LENGTH = 180, HALF = 40;
export const START = { x: 6, z: 0 }, RADAR = { x: 115, z: 10, r: 4.5 }, EXIT = { x: 160, z: -26, r: 5 };

function box(list, x, z, y, sx, sz, sy, s, look = s, extra = {}) {
  const b = { x, z, y, sx, sz, sy, s, look, x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2, y0: y, y1: y + sy, ...extra };
  list.push(b); return b;
}
// A straight wall along x or z with openings [centre, width, sill, top].
function wall(list, axis, fixed, from, to, h, t, s, openings = [], look = s, tint) {
  const put = (a, b, y, height) => {
    if (b - a < .01 || height < .01) return;
    const mid = (a + b) / 2;
    if (axis === 'x') box(list, mid, fixed, y, b - a, t, height, s, look, { tint }); else box(list, fixed, mid, y, t, b - a, height, s, look, { tint });
  };
  let at = from;
  for (const [c, w, sill, top] of openings) {
    put(at, c - w / 2, 0, h); put(c - w / 2, c + w / 2, 0, sill); put(c - w / 2, c + w / 2, top, h - top); at = c + w / 2;
  }
  put(at, to, 0, h);
}
function building(list, x, z, w, d, h, t, s, { windows = true, look = s, tint } = {}) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, door = [[z, 2.4, 0, Math.min(2.4, h - .15)]];
  const glass = windows ? (w > 9 ? [[x - w / 4, 1.8, 1.1, 2.1], [x + w / 4, 1.8, 1.1, 2.1]] : [[x, 1.8, 1.1, 2.1]]) : [];
  wall(list, 'x', z0, x0, x1, h, t, s, glass, look, tint); wall(list, 'x', z1, x0, x1, h, t, s, glass, look, tint);
  wall(list, 'z', x0, z0, z1, h, t, s, door, look, tint); wall(list, 'z', x1, z0, z1, h, t, s, door, look, tint);
  box(list, x, z, h, w + t * 2, d + t * 2, .2, s, look === 'container' ? 'container' : s === 'wood' ? 'tinroof' : 'concrete', { tint });
}

export function buildLayout() {
  const b = [], bag = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.15, 'bag'), barrier = (x, z, sx, sz) => box(b, x, z, 0, sx, sz, 1.1, 'concrete', 'barrier');
  const tin = (x, z, tint) => building(b, x, z, 12, 5, 2.6, .05, 'tin', { windows: false, look: 'container', tint });
  const shut = (x, z, tint, sx = 12, sz = 2.5, y = 0) => box(b, x, z, y, sx, sz, 2.6, 'steel', 'container', { tint });
  const crate = (x, z, y = 0) => box(b, x, z, y, 1, 1, 1, 'wood', 'crate', { loose: true });
  box(b, LENGTH / 2, 0, -2, LENGTH + 60, HALF * 2, 2, 'earth', 'ground');
  // Quay edge is open to the sea behind an invisible barrier; the other sides are walled.
  box(b, LENGTH / 2, -HALF - .5, 0, LENGTH, 1, 12, 'steel', 'none');
  box(b, LENGTH / 2, HALF, 0, LENGTH, .5, 4, 'concrete', 'perimeter');
  box(b, 0, 0, 0, .5, HALF * 2, 4, 'concrete', 'perimeter'); box(b, LENGTH, 0, 0, .5, HALF * 2, 4, 'concrete', 'perimeter');

  // Approach road
  box(b, 12, 0, 0, 2.5, 8, 3, 'steel', 'truck'); shut(12, 9.5, 0x35506b, 6); box(b, 12, -7.5, 0, 3, 3, 2, 'wood', 'crate');
  barrier(18, -4, .6, 4); barrier(23, 6, .6, 5); box(b, 30, -9, 0, 4.6, 2, 1.45, 'steel', 'car'); barrier(35, 3, .6, 4);
  building(b, 28, 24, 12, 9, 3.4, .25, 'concrete'); building(b, 30, -26, 10, 8, 3, .1, 'wood');
  crate(20, -6); crate(20, -7.1); crate(20, -6.5, 1); crate(36, 14); crate(37.2, 14.3);

  // Checkpoint
  bag(46, -6, .7, 6); bag(46, 7, .7, 6); bag(49, 10.3, 6, .7); building(b, 54, 14, 6, 6, 2.8, .1, 'wood');
  shut(56, -10, 0x6b3a2a, 6); box(b, 60, -3.4, 0, .7, 4, 1.15, 'bag'); barrier(52, -20, 5, .6);

  // Container yard
  tin(70, -14, 0x8a3b26); tin(76, 8, 0x2f5d62); tin(84, -26, 0x9a7a2c); shut(68, 24, 0x3d4b57); shut(68, 27, 0x7b3024); shut(68, 24, 0x9a7a2c, 12, 2.5, 2.6);
  shut(90, -8, 0x54606a, 2.5, 6); barrier(84, -3, .6, 5); shut(64, -30, 0x2f5d62); shut(84, 30, 0x8a3b26); shut(84, 30, 0x3d4b57, 12, 2.5, 2.6);
  for (const i of [0, 1, 2]) { crate(64 + i * 1.3, 1); crate(90, 18 + i * 1.4); } crate(64.6, 1, 1); crate(90, 18.7, 1);

  // Radar compound, gates on three sides
  wall(b, 'z', 98, -22, 34, 3, .4, 'concrete', [[1, 10, 0, 3]], 'compound'); wall(b, 'x', -22, 98, 136, 3, .4, 'concrete', [], 'compound');
  wall(b, 'x', 34, 98, 136, 3, .4, 'concrete', [[104, 3, 0, 3]], 'compound'); wall(b, 'z', 136, -22, 34, 3, .4, 'concrete', [[4, 8, 0, 3]], 'compound');
  box(b, RADAR.x, RADAR.z, 0, 5, 3, 2.2, 'steel', 'radar', { radar: true });
  bag(106, 2, .7, 5); bag(107, 18, 5, .7); bag(123, 4, .7, 5); bag(124, 14, .7, 5); barrier(114, 1, 5, .6);
  building(b, 112, -13, 11, 8, 3.2, .25, 'concrete'); building(b, 126, 26, 10, 8, 3.2, .25, 'concrete');
  crate(119, 17); crate(120.1, 17.2); crate(119.4, 17, 1); shut(130, -16, 0x4a5540, 6);

  // Counterattack route and landing zone
  barrier(146, 5, .6, 6); shut(150, 20, 0x54606a, 6); barrier(148, -14, 5, .6); barrier(164, 6, .6, 8); shut(166, 30, 0x7b3024); shut(172, -12, 0x35506b, 2.5, 6);
  b.forEach((q, i) => { q.id = i; });
  return b;
}

export const CHECKPOINT = [[49, -6, 'ak12'], [49, 7, 'ak12'], [62, -3, 'pkp'], [59, 19, 'ak12']];
export const COMPOUND = [[80, -9, 'ak12'], [82, 14, 'ak12'], [109, 2, 'pkp'], [107, 21, 'ak12'], [120, -5, 'ak12'], [127, 14, 'svd'], [95, -14, 'ak12']];
export const wave = (n) => [[176, 12, 'ak12'], [176, 4, 'ak12'], [176, -4, n ? 'pkp' : 'ak12'], [174, 28, 'ak12'], ...(n === 2 ? [[176, 22, 'svd']] : [])];

/** Distance along a ray (0..max) to a box, or -1. Fills hit.nx/ny/nz with the face normal. */
export function rayBox(b, ox, oy, oz, dx, dy, dz, max, hit) {
  let t0 = 0, t1 = max, ax = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    const o = i ? (i === 1 ? oy : oz) : ox, d = i ? (i === 1 ? dy : dz) : dx, lo = i ? (i === 1 ? b.y0 : b.z0) : b.x0, hi = i ? (i === 1 ? b.y1 : b.z1) : b.x1;
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return -1; continue; }
    let n = (lo - o) / d, f = (hi - o) / d, s = -1; if (n > f) { const q = n; n = f; f = q; s = 1; }
    if (n > t0) { t0 = n; ax = i; sign = s; } if (f < t1) t1 = f; if (t0 > t1) return -1;
  }
  if (hit) { hit.nx = ax === 0 ? sign : 0; hit.ny = ax === 1 ? sign : 0; hit.nz = ax === 2 ? sign : 0; hit.exit = t1; hit.inside = ax < 0; }
  return t0;
}
export function clearLine(boxes, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  for (const q of boxes) if (!q.gone && rayBox(q, a.x, a.y, a.z, dx, dy, dz, 1) >= 0) return false;
  return true;
}

/** One-metre walk grid with A* and cover search. */
export class Nav {
  constructor(boxes) {
    this.boxes = boxes; this.low = boxes.filter((b) => b.y1 > .3 && b.y0 < 1.8); this.W = LENGTH; this.H = HALF * 2; this.blocked = new Uint8Array(this.W * this.H);
    for (const b of boxes) {
      if (b.y1 < .3 || b.y0 > 1.8) continue;
      for (let i = 0; i < this.blocked.length; i++) { const c = this.center(i); if (Math.abs(c.x - b.x) < b.sx / 2 + .4 && Math.abs(c.z - b.z) < b.sz / 2 + .4) this.blocked[i] = 1; }
    }
    this.cost = new Float32Array(this.blocked.length); this.prev = new Int32Array(this.blocked.length);
  }
  center(i) { return { x: i % this.W + .5, z: Math.floor(i / this.W) + .5 - HALF }; }
  cell(x, z) { const c = Math.max(0, Math.min(this.W - 1, Math.floor(x))), r = Math.max(0, Math.min(this.H - 1, Math.floor(z + HALF))); return r * this.W + c; }
  open(x, z) {
    const s = this.cell(x, z); if (!this.blocked[s]) return s; let best = -1, bd = 1e9;
    for (let i = 0; i < this.blocked.length; i++) if (!this.blocked[i]) { const c = this.center(i), d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  /** Can someone walk straight from a to b? */
  straight(a, b) {
    const r = .32, dx = b.x - a.x, dz = b.z - a.z;
    for (const q of this.low) if (rayBox({ x0: q.x0 - r, x1: q.x1 + r, y0: 0, y1: 2, z0: q.z0 - r, z1: q.z1 + r }, a.x, 1, a.z, dx, 0, dz, 1) >= 0) return false;
    return true;
  }
  path(ax, az, bx, bz) {
    const from = this.open(ax, az), to = this.open(bx, bz), { cost, prev, blocked, W, H } = this, g = this.center(to); cost.fill(1e9); prev.fill(-1);
    const h = (i) => Math.hypot(i % W + .5 - g.x, Math.floor(i / W) + .5 - HALF - g.z), heap = [];
    const push = (f, i) => { let k = heap.push([f, i]) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return top; };
    cost[from] = 0; push(h(from), from);
    while (heap.length) {
      const [f, cur] = pop(); if (cur === to) break; if (f > cost[cur] + h(cur) + 1e-3) continue; const cx = cur % W, cy = Math.floor(cur / W);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, y = cy + dy; if ((!dx && !dy) || x < 0 || y < 0 || x >= W || y >= H) continue; const n = y * W + x;
        if (blocked[n] || blocked[cy * W + x] || blocked[y * W + cx]) continue;   // no cutting corners
        const c = cost[cur] + (dx && dy ? 1.4142 : 1); if (c < cost[n] - 1e-4) { cost[n] = c; prev[n] = cur; push(c + h(n), n); }
      }
    }
    if (cost[to] >= 1e9) return []; const out = []; for (let i = to; i !== -1; i = prev[i]) out.push(this.center(i)); return out.reverse();
  }
  /** Nearest spot that hides a crouching soldier from the threat but lets them stand up and shoot. */
  cover(x, z, eye, radius, taken = []) {
    const spots = [];
    for (let i = 0; i < this.blocked.length; i++) { if (this.blocked[i]) continue; const c = this.center(i), d = Math.hypot(c.x - x, c.z - z); if (d <= radius && Math.hypot(c.x - eye.x, c.z - eye.z) > 9) spots.push([d, c]); }
    spots.sort((a, b) => a[0] - b[0]);
    for (const [, c] of spots) {
      if (taken.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < 1.6)) continue;
      if (!clearLine(this.boxes, { x: c.x, y: .95, z: c.z }, eye) && clearLine(this.boxes, { x: c.x, y: 1.55, z: c.z }, eye)) return c;
    }
    return null;
  }
}
