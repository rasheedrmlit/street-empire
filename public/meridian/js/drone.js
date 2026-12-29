// A small attack drone. It circles until it has a clear run at you, then dives. One good burst brings it down.
const HEIGHT = 6.5, RING = 13;
export class Drone {
  constructor(sim, x, z) { Object.assign(this, { sim, team: 'kar', drone: true, alert: true, hp: 34, pos: { x, y: 9, z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, crouch: 0, turn: sim.rnd() < .5 ? -1 : 1, wait: 2 + sim.rnd() * 2.5, look: 0, open: false, diving: false }); }
  get dead() { return this.hp <= 0; }
  get out() { return this.dead; }
  get eye() { return { x: this.pos.x, y: this.pos.y + .1, z: this.pos.z }; }
  update(dt) {
    if (this.dead) return; const s = this.sim, p = this.pos, v = this.vel, t = s.player.dead ? s.soldiers.find((q) => q.team === 'us') || s.player : s.player, x = t.pos.x - p.x, z = t.pos.z - p.z, d = Math.hypot(x, z) || 1;
    if ((this.look -= dt) <= 0) { this.look = .2; this.open = s.clear(this.eye, t.eye); }
    let wx, wy, wz;
    if (this.diving) { const e = t.eye, y = e.y - .3 - p.y, l = Math.hypot(x, y, z) || 1; wx = x / l * 14; wy = y / l * 14; wz = z / l * 14; if (l < 1.2) { this.burst(); return; } if (!this.open && d > 5) { this.diving = false; this.wait = 2; } }
    else {
      const k = Math.max(-1, Math.min(1, (d - RING) / 4)), a = Math.abs(k) < 1 ? 5 * this.turn : 0; wx = x / d * k * 11 - z / d * a; wz = z / d * k * 11 + x / d * a; wy = (HEIGHT + Math.sin(s.time * 1.7 + this.turn) * .6 - p.y) * 2;
      if (d < RING + 4 && this.open && (this.wait -= dt) <= 0 && s.drones.filter((q) => q.diving && !q.dead).length < s.level.focus) { this.diving = true; s.emit('dive', { p: { ...p } }); }
    }
    const g = Math.min(1, dt * (this.diving ? 3.2 : 2)); v.x += (wx - v.x) * g; v.y += (wy - v.y) * g; v.z += (wz - v.z) * g; const l = Math.hypot(v.x, v.y, v.z);
    if (l > .1) { const h = s.ray(p, { x: v.x / l, y: v.y / l, z: v.z / l }, l * dt + .3); if (h) { if (this.diving) { this.burst(); return; } v.y = 5; v.x *= -.4; v.z *= -.4; } }
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; this.yaw = Math.atan2(z, x);
  }
  burst() { this.hp = 0; this.sim.explode({ ...this.pos, y: Math.max(.1, this.pos.y - .1) }, 95, 6.5, 6, false, true); }
  damage(n, mine) {
    if (this.dead) return; const s = this.sim; this.hp -= n; if (mine) { s.stats.hits++; s.emit('mark', { kill: this.dead }); } if (!this.dead) return;
    if (mine) { s.score += 75; s.emit('points', { n: 75, why: 'Drone down' }); } s.emit('drone', { p: { ...this.pos } });
  }
}
