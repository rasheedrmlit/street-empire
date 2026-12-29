// Building blocks for maps, plus line-of-sight and route finding. x runs through the level, z across it, y is up.
// Every box is what bullets, boots and AI collide with; the renderer dresses it.

export function box(list, x, z, y, sx, sz, sy, s, look = s, extra = {}) {
  const b = { x, z, y, sx, sz, sy, s, look, x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2, y0: y, y1: y + sy, ...extra };
  list.push(b); return b;
}
// A straight wall along x or z with openings [centre, width, sill, top].
export function wall(list, axis, fixed, from, to, h, t, s, openings = [], look = s, tint) {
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
export function building(list, x, z, w, d, h, t, s, { windows = true, look = s, tint, roof } = {}) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, door = [[z, 2.4, 0, Math.min(2.4, h - .15)]];
  const glass = windows ? (w > 9 ? [[x - w / 4, 1.8, 1.1, 2.1], [x + w / 4, 1.8, 1.1, 2.1]] : [[x, 1.8, 1.1, 2.1]]) : [];
  wall(list, 'x', z0, x0, x1, h, t, s, glass, look, tint); wall(list, 'x', z1, x0, x1, h, t, s, glass, look, tint);
  wall(list, 'z', x0, z0, z1, h, t, s, door, look, tint); wall(list, 'z', x1, z0, z1, h, t, s, door, look, tint);
  box(list, x, z, h, w + t * 2, d + t * 2, .2, s, roof || (look === 'container' ? 'container' : s === 'wood' ? 'tinroof' : 'concrete'), { tint });
}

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
  constructor(boxes, { length, half }) {
    this.boxes = boxes; this.low = boxes.filter((b) => b.y1 > .3 && b.y0 < 1.8 && !b.door); this.W = length; this.half = half; this.H = half * 2; this.blocked = new Uint8Array(this.W * this.H);
    for (const b of boxes) {
      if (b.y1 < .3 || b.y0 > 1.8 || b.door) continue; const rx = Math.max(b.sx / 2 + .4, .51), rz = Math.max(b.sz / 2 + .4, .51); // a thin wall between two cells must still block
      for (let i = 0; i < this.blocked.length; i++) { const c = this.center(i); if (Math.abs(c.x - b.x) < rx && Math.abs(c.z - b.z) < rz) this.blocked[i] = 1; }
    }
    this.cost = new Float32Array(this.blocked.length); this.prev = new Int32Array(this.blocked.length);
  }
  center(i) { return { x: i % this.W + .5, z: Math.floor(i / this.W) + .5 - this.half }; }
  cell(x, z) { const c = Math.max(0, Math.min(this.W - 1, Math.floor(x))), r = Math.max(0, Math.min(this.H - 1, Math.floor(z + this.half))); return r * this.W + c; }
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
    const h = (i) => Math.hypot(i % W + .5 - g.x, Math.floor(i / W) + .5 - this.half - g.z), heap = [];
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
