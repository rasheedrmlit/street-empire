// A wheeled armoured carrier. It shuttles along a straight road, shrugs off bullets, and hunts with a turret.
import { solveAim } from './ballistics.js';
import { Arms } from './guns.js';
import { WEAPONS } from './weapons.js';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), LENGTH = 7.4, WIDTH = 2.9, HEIGHT = 2.5;
export class Vehicle {
  /** marks: places along x to visit in turn; the first is where it appears. */
  constructor(sim, { z, marks }) {
    Object.assign(this, { sim, team: 'kar', z, marks, hp: 100, pos: { x: marks[0], y: 0, z }, vel: { x: 0, y: 0, z: 0 }, yaw: Math.PI, turret: Math.PI, lift: 0, next: 1, wait: 0, known: null, sees: false, seen: 99, look: 0, burst: 0, pause: 2, cool: 5, lock: 0, shells: 0, arms: new Arms(['pkp']) });
    this.box = { x: 0, z, y: 0, sx: LENGTH, sz: WIDTH, sy: HEIGHT, s: 'steel', look: 'none', y0: 0, y1: HEIGHT, z0: z - WIDTH / 2, z1: z + WIDTH / 2, vehicle: this }; sim.boxes.push(this.box); sim.solid.push(this.box); sim.bodyFor(this.box); this.place();
  }
  get dead() { return this.hp <= 0; }
  get eye() { return { x: this.pos.x, y: 2.3, z: this.pos.z }; }
  place() { const b = this.box, x = this.pos.x; b.x = x; b.x0 = x - LENGTH / 2; b.x1 = x + LENGTH / 2; b.body.position.x = x; b.body.velocity.x = this.vel.x; b.body.aabbNeedsUpdate = true; }
  clearTo(p) { this.box.gone = true; const ok = this.sim.clear(this.eye, p); this.box.gone = false; return ok; }
  update(dt) {
    if (this.dead) return; const s = this.sim, p = s.player; this.seen += dt; this.cool -= dt;
    if ((this.look -= dt) <= 0) { this.look = .2; this.sees = false; for (const f of [p, ...s.soldiers.filter((q) => q.team === 'us')]) if (!f.out && Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) < 95 && this.clearTo(f.eye)) { this.sees = true; this.target = f; this.seen = 0; break; } }
    if (this.sees) this.known = { ...this.target.pos };
    this.drive(dt); this.aim(dt);
  }
  drive(dt) {
    const goal = this.marks[this.next], d = goal - this.pos.x, ahead = this.sim.player.pos, blocked = Math.abs(ahead.z - this.z) < 2.2 && Math.sign(ahead.x - this.pos.x) === Math.sign(d) && Math.abs(ahead.x - this.pos.x) < 8; let want = 0;
    if (Math.abs(d) < .4) { this.wait += dt; if (this.wait > 6) { this.wait = 0; this.next = this.next + 1 < this.marks.length ? this.next + 1 : 1; } } else if (!blocked) want = Math.sign(d) * Math.min(5.5, .6 + Math.abs(d) * .7);
    this.vel.x += Math.max(-3 * dt, Math.min(3 * dt, want - this.vel.x)); this.pos.x += this.vel.x * dt; this.place();
  }
  aim(dt) {
    const s = this.sim, L = s.level, k = this.lock || this.shells ? this.mark : this.known; if (!k || this.seen > 7) { this.lock = 0; this.shells = 0; this.turret += wrap(Math.PI - this.turret) * dt; return; }
    const x = k.x - this.pos.x, z = k.z - this.pos.z, off = wrap(Math.atan2(z, x) - this.turret), turn = .75 + .25 / L.error; this.turret += Math.max(-turn * dt, Math.min(turn * dt, off)); this.lift = Math.atan2(1 - this.eye.y, Math.hypot(x, z));
    if (Math.abs(off) > .12) { this.lock = 0; return; }
    // The cannon fires at where you stood when it locked on, so moving always beats hiding behind thin cover
    if (this.shells) { if ((this.gap -= dt) <= 0) { this.gap = .24; this.shells--; this.shoot(WEAPONS.cannon, k, .5, .5 * L.error); } return; }
    if (this.cool <= 0 && this.seen < 5) { if (!this.lock) { this.mark = { ...k }; s.emit('lock', { p: this.eye }); } if ((this.lock += dt) > 1.2) { this.lock = 0; this.cool = 5 + 2 * L.error; this.shells = 2; this.gap = 0; } return; }
    this.pause -= dt; if (!this.sees) return; if (this.pause <= 0) { if ((this.burst += dt) > .9) { this.burst = 0; this.pause = 1.5 + s.rnd(); } this.tick = (this.tick || 0) - dt; if (this.tick <= 0) { this.tick = .09; this.shoot(this.arms.spec, this.target.pos, this.target.eye.y - .4, 2.7 * L.error); } }
  }
  shoot(spec, at, y, error) {
    const a = this.turret, o = this.eye; o.x += Math.cos(a) * 1.7; o.z += Math.sin(a) * 1.7; const x = at.x - o.x, z = at.z - o.z, r = solveAim(spec.round, Math.hypot(x, z), y - o.y), c = Math.cos(r.elevation), b = Math.atan2(z, x);
    this.sim.fire(spec, o, this.sim.cone({ x: Math.cos(b) * c, y: Math.sin(r.elevation), z: Math.sin(b) * c }, error), this);
  }
  /** Only rockets and grenades get through. */
  damage(n, mine) {
    if (this.dead) return; const s = this.sim; if (n > 30) n = Math.ceil(100 / s.level.rockets); this.hp -= n; if (mine) { s.stats.hits++; s.emit('mark', { kill: this.dead, head: true }); }
    if (!this.dead) { if (n > 30) s.say('Cole', 'Good hit! It is still running. Hit it again!'); return; }
    this.hp = 0; this.vel.x = 0; this.place(); if (mine) { s.score += 500; s.emit('points', { n: 500, why: 'Armor destroyed' }); } s.explode({ x: this.pos.x, y: 2.7, z: this.pos.z }, 320, 9, 8, false);
  }
}
