// AI soldiers. Karsovans defend and push; the two Rangers follow the player and fight alongside.
import { Vitals } from './mission.js';
import { Arms } from './guns.js';
import { solveAim } from './ballistics.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const EYE = { stand: 1.6, crouch: .98 };

export class Soldier {
  constructor(sim, team, x, z, weapon, extra = {}) {
    Object.assign(this, { sim, team, weapon, pos: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, yaw: team === 'us' ? 0 : Math.PI, crouch: 0, wantCrouch: false, name: '', slot: 0 }, extra);
    this.vitals = team === 'us' ? new Vitals(160, 5, 25) : new Vitals(100); this.arms = new Arms([weapon]);
    this.alert = false; this.known = null; this.target = null; this.sees = false; this.spot = 0; this.settle = 0; this.path = []; this.peeks = 0; this.peeking = false;
    this.cycle = 0; this.burst = 0; this.pause = 0; this.stuck = 0; this.look = sim.rnd() * .15; this.kick = 0; this.flinch = 0; this.deadFor = 0; this.lastSeen = 99; this.down = 0; this.repath = 0;
  }
  get dead() { return this.vitals.dead; }
  get out() { return this.dead || this.down > 0 || !!this.held; }
  get eye() { return { x: this.pos.x, y: this.pos.y + EYE.stand + (EYE.crouch - EYE.stand) * this.crouch, z: this.pos.z }; }
  get moving() { return Math.hypot(this.vel.x, this.vel.z) > .4; }

  notice(at) {
    this.known = { ...at }; this.lastSeen = 0; if (this.alert) return;
    this.alert = true; this.cycle = .25 + this.sim.rnd() * .7; this.peeks = 99;
  }
  suppress(from) { if (!this.alert) this.notice(from); else if (!this.path.length && this.peeking) { this.peeking = false; this.cycle = .8 + this.sim.rnd(); } this.flinch = Math.max(this.flinch, .35); }

  update(dt) {
    const s = this.sim; this.kick *= Math.exp(-14 * dt); this.flinch *= Math.exp(-6 * dt);
    if (this.dead) { this.deadFor += dt; this.vel.x *= Math.exp(-5 * dt); this.vel.z *= Math.exp(-5 * dt); s.slide(this.pos, this.vel, dt, .3, .4); return; }
    if (this.held) { this.crouch = 1; return; }
    if (this.down > 0) { this.down -= dt; this.crouch = Math.min(1, this.crouch + dt * 3); this.vel.x = this.vel.z = 0; this.arms.trigger = false; if (this.down <= 0) { this.vitals.hp = this.vitals.max; s.say(this.name, 'Back up. Still in it.'); } return; }
    this.vitals.update(dt); this.lastSeen += dt; this.repath -= dt;
    if ((this.look -= dt) <= 0) { this.look = .15; this.search(); }
    if (!this.alert) { this.vel.x = this.vel.z = 0; if (this.team === 'us') this.follow(dt); else this.arms.trigger = false; this.stance(dt); this.move(dt); this.arms.update(dt, () => {}); return; }
    if (this.team === 'us' && (this.lastSeen > 5 || this.far() > 26)) { this.alert = false; this.path = []; this.arms.trigger = false; return; }
    if (this.target && this.sees) { this.known = { x: this.target.pos.x, y: this.target.pos.y, z: this.target.pos.z }; this.settle += dt; } else this.settle = Math.max(0, this.settle - dt * 1.5);

    const walking = this.walk(4.4); if (!walking) this.fight(dt);
    const a = walking && !this.sees ? Math.atan2(this.vel.z, this.vel.x) : Math.atan2(this.known.z - this.pos.z, this.known.x - this.pos.x); this.yaw += wrap(a - this.yaw) * Math.min(1, dt * 9);
    this.stance(dt); this.move(dt);
    const near = Math.hypot(this.known.x - this.pos.x, this.known.z - this.pos.z) < 35;
    this.triggers(dt, this.sees && Math.abs(wrap(a - this.yaw)) < .3 && this.crouch < .4 && (walking ? near : this.peeking));
    if (this.arms.update(dt, (spec) => this.shoot(spec))) s.emit('reload', { p: this.pos });
  }
  /** Where a squadmate belongs: with the player, or where they were sent. */
  get home() { return !this.pilot && this.sim.order || this.sim.player.pos; }
  far() { const p = this.team === 'us' ? this.home : this.sim.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  stance(dt) { const want = this.wantCrouch && !this.path.length ? 1 : 0; this.crouch += Math.max(-dt * 3.6, Math.min(dt * 3.6, want - this.crouch)); }

  search() {
    const s = this.sim, eye = this.eye; let best = null, bd = 1e9; const dim = this.team === 'us' ? 1 : s.op.sight * (s.dark ? .65 : 1) * (this.alert && s.op.sight < 1 ? 1.5 : 1);
    for (const f of s.foes(this.team)) {
      const d = Math.hypot(f.pos.x - eye.x, f.pos.z - eye.z), score = d * (f === s.player ? .8 : 1) * (f === this.target ? .8 : 1);
      if (d > 110 * dim || score > bd) continue;
      if (!this.alert) { const c = Math.cos(wrap(Math.atan2(f.pos.z - eye.z, f.pos.x - eye.x) - this.yaw)); if (c < (this.team === 'us' ? -.2 : .4)) continue; if (this.team === 'us' && (d > 55 || !f.alert)) continue; }
      if (s.clear(eye, f.eye)) { best = f; bd = score; }
    }
    this.sees = !!best; if (best) { if (this.target !== best) this.settle *= .4; this.target = best; this.lastSeen = 0; }
    if (this.alert) return;
    // Distant intruders take longer to notice, and crouching helps
    this.spot = best ? this.spot + .15 : 0; const d = best ? Math.hypot(best.pos.x - eye.x, best.pos.z - eye.z) : 0;
    if (best && this.spot > (this.team === 'us' ? .3 : (.45 + d * .028) / dim * (best.low ? 1.7 : 1))) { this.notice(best.pos); if (this.team === 'kar') s.noise(best.pos, s.op.sight < 1 ? 16 : 25, this.pos); }
  }

  follow() {
    const o = !this.pilot && this.sim.order, p = o ? { pos: o, yaw: o.yaw, low: true } : this.sim.player, back = o ? .4 : [3.4, 2.6, 1.8][this.slot], side = [-1, 1, -.3][this.slot] * (o ? 1.5 : 2.4), c = Math.cos(p.yaw), n = Math.sin(p.yaw), goal = { x: p.pos.x - c * back - n * side, z: p.pos.z - n * back + c * side };
    const d = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z);
    if (this.repath <= 0 && d > (this.path.length ? 1.5 : 3.2)) { this.repath = .7; this.path = this.sim.nav.path(this.pos.x, this.pos.z, goal.x, goal.z).slice(1); }
    const going = this.walk(d > 9 ? 6 : 3.8); this.wantCrouch = !going && p.low; this.arms.trigger = false;
    const a = going ? Math.atan2(this.vel.z, this.vel.x) : p.yaw + (this.slot ? .5 : -.5); this.yaw += wrap(a - this.yaw) * .1;
  }

  walk(speed) {
    this.vel.x = this.vel.z = 0;
    while (this.path.length) {
      // Skip ahead to the furthest visible waypoint so routes look natural
      while (this.path.length > 1 && this.sim.nav.straight(this.pos, this.path[1])) this.path.shift();
      const t = this.path[0], x = t.x - this.pos.x, z = t.z - this.pos.z, d = Math.hypot(x, z);
      if (d > .35) { this.vel.x = x / d * speed; this.vel.z = z / d * speed; return true; }
      this.path.shift();
    }
    return false;
  }
  move(dt) {
    const x = this.pos.x, z = this.pos.z; this.sim.slide(this.pos, this.vel, dt, .3, 1.7);
    if (this.path.length) { this.stuck = Math.hypot(this.pos.x - x, this.pos.z - z) < .3 * dt * 4 ? this.stuck + dt : 0; if (this.stuck > .8) { const c = this.sim.nav.center(this.sim.nav.open(this.pos.x + (this.sim.rnd() - .5) * 4, this.pos.z + (this.sim.rnd() - .5) * 4)); this.path = [c]; this.stuck = 0; this.repath = .9; } }
  }

  fight(dt) {
    if ((this.cycle -= dt) > 0) return; const r = this.sim.rnd; if (this.weapon === 'ak12' && this.team === 'kar' && this.sim.lob(this)) { this.cycle = 1.2; return; }
    if (this.peeking || !this.peeks) { this.peeking = false; this.wantCrouch = true; this.cycle = .7 + r() * 1.1; this.peeks++; }
    else if (this.peeks > (this.lastSeen > 4 ? 1 : this.weapon === 'ak12' ? 3 : 6)) this.relocate();
    else { this.peeking = true; this.wantCrouch = false; this.cycle = 1.6 + r() * 1.6; }
  }
  /** Move to better cover. Riflemen push; gunners and marksmen hold while they have a target. */
  relocate() {
    const s = this.sim, me = this.pos, k = this.known, eye = { x: k.x, y: 1.6, z: k.z }, range = Math.hypot(k.x - me.x, k.z - me.z); this.peeks = 0; this.peeking = false;
    let a = me, radius = 14;
    if (this.team === 'us') { a = this.home; radius = 11; } else if (range > 20 && (this.weapon === 'ak12' || this.lastSeen > 4)) {
      // Bound forward along the walkable route, further when nobody is in sight
      const way = s.nav.path(me.x, me.z, k.x, k.z); a = way[Math.min(way.length - 1, this.lastSeen > 4 ? 18 : 11)] || me; radius = 9;
    }
    let goal = s.nav.cover(a.x, a.z, eye, radius, s.soldiers.filter((o) => o !== this && !o.dead).map((o) => o.path[o.path.length - 1] || o.pos));
    if (!goal) { if (range < 18 || this.team === 'us') return; goal = a === me ? k : a; }
    this.path = s.nav.path(me.x, me.z, goal.x, goal.z).slice(1); this.path.length && (this.wantCrouch = false);
  }

  triggers(dt, want) {
    this.pause -= dt; this.burst -= dt; const a = this.arms, r = this.sim.rnd;
    if (!want) { a.trigger = false; this.burst = 0; return; } if (this.burst > 0) return; if (this.pause > 0) { a.trigger = false; return; }
    const w = this.weapon; this.burst = w === 'pkp' ? .6 + r() * .6 : w === 'svd' ? .1 : .2 + r() * .25; this.pause = this.burst + (w === 'svd' ? 1.6 + r() : .45 + r() * .7); a.trigger = true;
  }
  /** Same ballistics as the player: lead the target and hold over for drop. */
  shoot(spec) {
    const s = this.sim, o = this.eye, t = this.target; if (!t) return; o.x += Math.cos(this.yaw) * .35; o.z += Math.sin(this.yaw) * .35;
    let aim = { time: 0, elevation: 0 }, x, z; const y = t.eye.y - .28 - o.y;
    for (let i = 0; i < 2; i++) { x = t.pos.x + t.vel.x * aim.time - o.x; z = t.pos.z + t.vel.z * aim.time - o.z; aim = solveAim(spec.round, Math.hypot(x, z), y); }
    let error = 3.4 + (.85 - 3.4) * Math.min(1, this.settle / 3); if (this.weapon === 'svd') error *= .45; if (this.moving) error *= 1.8; error *= this.team === 'us' ? 1.1 : s.level.error * (t === s.player && !s.focused(this) ? 2.4 : 1);
    const a = Math.atan2(z, x), c = Math.cos(aim.elevation); s.fire(spec, o, s.cone({ x: Math.cos(a) * c, y: Math.sin(aim.elevation), z: Math.sin(a) * c }, error), this); this.kick = 1;
  }
}
