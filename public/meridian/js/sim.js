// The whole game with no graphics: player, bullets, soldiers, loose objects and mission. The renderer reads its state and events.
import { Box, Body as Rigid, Material, ContactMaterial, SAPBroadphase, Vec3, World } from 'cannon-es';
import { MAX_STEP, damage, penetrate, recoil, ricochets, solveAim, stepBullet } from './ballistics.js';
import { Nav, clearLine, rayBox } from './layout.js';
import { OPS } from './ops.js';
import { Mission, Vitals, crowd } from './mission.js';
import { Arms } from './guns.js';
import { Soldier } from './soldier.js';
import { DIFFICULTY } from './weapons.js';
import { Vehicle } from './vehicle.js';
import { Drone } from './drone.js';

const RAD = Math.PI / 180, STAND = 1.65, CROUCH = 1.0, RADIUS = .35, WIND = { x: 0, y: 0, z: 2 };
const CROWD = 9, POINTS = { kill: 100, head: 50, melee: 50, blast: 25, wave: 250 }, ARMOR_WAVE = 4;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), approach = (v, to, step) => v + clamp(to - v, -step, step);

export class Sim {
  constructor({ op = 'port', step = 0, endless = false, difficulty = 'regular', rnd = Math.random } = {}) {
    const O = this.op = OPS[op]; this.endless = endless; this.score = 0; this.dark = false; this.order = null; this.waiting = []; this.fragCool = 8; this.ammoCool = 0;
    this.vehicles = []; this.drones = []; this.pending = []; this.rnd = rnd; this.level = DIFFICULTY[difficulty]; this.boxes = O.build(); this.nav = new Nav(this.boxes, O); this.events = []; this.bullets = []; this.grenades = []; this.soldiers = []; this.time = 0;
    this.solid = this.boxes.filter((b) => !b.loose); this.mission = new Mission(endless ? [{ id: 'endless', kind: 'endless', goal: 'Hold out as long as you can', lost: 'Overrun.' }] : O.steps, step); this.stats = { shots: 0, hits: 0, kills: 0, heads: 0 };
    this.physics(); const at = endless ? O.endless.start : this.mission.step.start || O.start;
    this.player = {
      team: 'us', pos: { x: at.x, y: 0, z: at.z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, height: STAND, aim: 0, crouched: false, sprinting: false, sliding: 0, ground: true, step: 0, recover: 0, frags: 3, use: false, melee: 0, camp: 0, anchor: { x: at.x, z: at.z },
      vitals: new Vitals(100, 4, 35), arms: new Arms(O.loadout), get dead() { return this.vitals.dead; }, get out() { return this.dead; }, get low() { return this.crouched; }, get eye() { return { x: this.pos.x, y: this.pos.y + this.height, z: this.pos.z }; }
    };
    if (!endless) for (const [group, g] of Object.entries(O.groups)) if (step <= g.until && !(g.from > step)) for (const [x, z, w] of g.list) this.soldiers.push(new Soldier(this, 'kar', x, z, w, { group }));
    this.soldiers.push(new Soldier(this, 'us', at.x - 2, at.z - 2, O.loadout[0], { name: 'Cole', slot: 0 }), new Soldier(this, 'us', at.x - 2, at.z + 2, 'm249', { name: 'Reyes', slot: 1 }));
    if (O.pilot && !endless) { this.pilot = new Soldier(this, 'us', O.pilot.x, O.pilot.z, 'm17', { name: O.pilot.name, slot: 2, pilot: true, held: true }); this.soldiers.push(this.pilot); }
    if (endless) for (const b of this.boxes) if (b.door) this.open(b);
    if (!endless) this.enterStep();
    if (!endless) for (const s of O.steps.slice(0, step)) { if (s.effect === 'free') { this.pilot.held = false; this.pilot.pos = { x: at.x - 1, y: 0, z: at.z + 1 }; } if (s.effect === 'dark') this.dark = true; if (s.effect === 'strike') this.boxes.find((b) => b.strike === s.mark).hit = true; if (s.effect === 'breach' || s.effect === 'open') this.open(this.boxes.find((b) => b.door === s.mark)); if (s.effect === 'blast') this.wreckTarget(); }
  }
  open(b) { b.gone = true; this.world.removeBody(b.body); }
  /** Is the player holding the laser on the gun the jets need marked? */
  painting() { const q = this.mission.step, p = this.player; if (q.kind !== 'paint' || this.mission.over || p.dead) return false; const e = p.eye, f = this.forward(p.yaw, p.pitch), x = q.at.x - e.x, y = q.at.y - e.y, z = q.at.z - e.z, l = Math.hypot(x, y, z); if (l > 130 || (x * f.x + y * f.y + z * f.z) / l < .9988) return false; const b = this.boxes.find((o) => o.strike === q.mark); b.gone = true; const ok = this.clear(e, q.at); b.gone = false; return ok; }
  /** Timed bangs the player has set in motion: airstrikes and breaching charges. */
  fuses(dt) { for (const f of this.pending.splice(0)) { if ((f.t -= dt) > 0) { this.pending.push(f); continue; } const b = f.box; if (f.kind === 'strike') { b.hit = true; this.explode({ x: b.x, y: 1.2, z: b.z }, 420, 13, 10, false); } else { this.open(b); this.explode({ x: b.x - .8, y: 1.2, z: b.z }, 130, 7, 7, false); } } }
  /** Whatever a step brings with it when it begins. */
  enterStep() { const v = this.mission.step.vehicle; if (v) this.armor(v); }
  armor(v) { for (const o of this.vehicles) if (o.dead) { o.box.gone = true; this.world.removeBody(o.box.body); } this.vehicles = this.vehicles.filter((o) => !o.dead); this.vehicles.push(new Vehicle(this, v)); }
  /** Where the player should be heading, or null. */
  get goal() { const v = this.mission.step.kind === 'destroy' && this.vehicles.find((q) => !q.dead); return v ? { x: v.pos.x, y: 3.4, z: v.pos.z } : this.mission.step.at; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  say(who, text) { this.emit('say', { who, text }); }
  drain() { const e = this.events; this.events = []; return e; }
  foes(team) { return team === 'us' ? [...this.soldiers.filter((s) => s.team === 'kar' && !s.dead), ...this.drones.filter((q) => !q.dead)] : [this.player, ...this.soldiers.filter((s) => s.team === 'us')].filter((s) => !s.out); }
  clear(a, b) {
    if (!clearLine(this.solid, a, b)) return false; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    for (const { body: { aabb: { lowerBound: l, upperBound: u } } } of this.loose) if (rayBox({ x0: l.x, x1: u.x, y0: l.y, y1: u.y, z0: l.z, z1: u.z }, a.x, a.y, a.z, dx, dy, dz, 1) >= 0) return false;
    return true;
  }
  noise(at, radius, heard = at) { for (const s of this.soldiers) if (s.team === 'kar' && !s.dead && Math.hypot(s.pos.x - heard.x, s.pos.z - heard.z) < radius) s.notice(at); }
  /** Is this one of the few closest enemies allowed to aim properly at the player? */
  focused(who) { let closer = 0; const d = who.far(); for (const s of this.soldiers) if (s !== who && s.team === 'kar' && !s.dead && s.sees && s.target === this.player && s.far() < d) closer++; return closer < this.level.focus; }
  /** Random direction inside a cone, half-angle in degrees. */
  cone(d, deg) {
    const a = this.rnd() * Math.PI * 2, r = Math.tan(deg * RAD) * Math.sqrt(this.rnd()), h = Math.hypot(d.x, d.z) || 1, rx = -d.z / h, rz = d.x / h, ux = -d.y * rz, uy = rz * d.x - rx * d.z, uz = d.y * rx;
    const c = Math.cos(a) * r, s = Math.sin(a) * r, x = d.x + rx * c + ux * s, y = d.y + uy * s, z = d.z + rz * c + uz * s, l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l };
  }

  // ---- Rigid bodies: crates and wreckage --------------------------------------
  physics() {
    const w = this.world = new World({ gravity: new Vec3(0, -9.81, 0), allowSleep: true }); w.broadphase = new SAPBroadphase(w); w.solver.iterations = 8; const m = new Material('m'); w.addContactMaterial(new ContactMaterial(m, m, { friction: .5, restitution: .12 })); this.mat = m;
    const fixed = (b) => { const r = new Rigid({ type: Rigid.STATIC, material: m, shape: new Box(new Vec3(b.sx / 2, b.sy / 2, b.sz / 2)), position: new Vec3(b.x, b.y + b.sy / 2, b.z) }); w.addBody(r); return r; };
    this.loose = []; for (const b of this.boxes) if (b.loose) this.addLoose(b, 60); else b.body = fixed(b);
    this.pusher = new Rigid({ type: Rigid.KINEMATIC, material: m, shape: new Box(new Vec3(.42, .8, .42)) }); w.addBody(this.pusher);
  }
  bodyFor(b) { b.body = new Rigid({ type: Rigid.KINEMATIC, material: this.mat, shape: new Box(new Vec3(b.sx / 2, b.sy / 2, b.sz / 2)), position: new Vec3(b.x, b.y + b.sy / 2, b.z) }); this.world.addBody(b.body); }
  addLoose(b, mass) { const r = new Rigid({ mass, material: this.mat, shape: new Box(new Vec3(b.sx / 2, b.sy / 2, b.sz / 2)), position: new Vec3(b.x, b.y + b.sy / 2 + .002, b.z), allowSleep: true, sleepSpeedLimit: .15, sleepTimeLimit: .4, linearDamping: .05, angularDamping: .1 }); this.world.addBody(r); const o = { box: b, body: r, s: b.s, half: [b.sx / 2, b.sy / 2, b.sz / 2] }; this.loose.push(o); return o; }
  blast(p, radius, power) { for (const { body } of this.loose) { const d = body.position.vsub(new Vec3(p.x, p.y - .5, p.z)), l = d.length(); if (l > radius) continue; body.wakeUp(); const k = power * (1 - l / radius) / (l || 1); body.velocity.vadd(d.scale(k), body.velocity); body.angularVelocity.set((this.rnd() - .5) * k * 3, (this.rnd() - .5) * k * 3, (this.rnd() - .5) * k * 3); } }

  /** Nearest thing along a ray: { t, nx, ny, nz, exit, s, loose }. */
  ray(o, d, max) {
    let best = null; const h = {};
    for (const b of this.solid) { if (b.gone) continue; const t = rayBox(b, o.x, o.y, o.z, d.x, d.y, d.z, max, h); if (t >= 0 && !h.inside && (!best || t < best.t)) { best = { ...h, t, s: b.s, box: b }; if (h.exit >= max) best.exit = rayBox(b, o.x + d.x * (t + 3), o.y + d.y * (t + 3), o.z + d.z * (t + 3), -d.x, -d.y, -d.z, 3, h) > 0 && !h.inside ? t + 3 - rayBox(b, o.x + d.x * (t + 3), o.y + d.y * (t + 3), o.z + d.z * (t + 3), -d.x, -d.y, -d.z, 3) : t + 3; } }
    for (const l of this.loose) {
      const q = l.body.quaternion.inverse(), a = q.vmult(new Vec3(o.x, o.y, o.z).vsub(l.body.position)), v = q.vmult(new Vec3(d.x, d.y, d.z)), [x, y, z] = l.half, lb = { x0: -x, x1: x, y0: -y, y1: y, z0: -z, z1: z }, t = rayBox(lb, a.x, a.y, a.z, v.x, v.y, v.z, max + 3, h);
      if (t >= 0 && t <= max && !h.inside && (!best || t < best.t)) { const n = l.body.quaternion.vmult(new Vec3(h.nx, h.ny, h.nz)); best = { t, nx: n.x, ny: n.y, nz: n.z, exit: h.exit, s: l.s, loose: l }; }
    }
    return best;
  }

  // ---- Bullets ----------------------------------------------------------------
  fire(spec, o, d, shooter, silent) {
    const mine = shooter === this.player; this.bullets.push({ r: spec.round, dmg: spec.damage * (shooter.team === 'kar' ? this.level.damage : mine ? 1 : .45), p: { ...o }, v: { x: d.x * spec.round.mps, y: d.y * spec.round.mps, z: d.z * spec.round.mps }, age: 0, team: shooter.team, mine, shooter, from: { x: shooter.pos.x, y: 1.5, z: shooter.pos.z }, skip: [], warned: [], id: this.shotId = (this.shotId || 0) + 1 });
    if (silent) return; this.emit('shot', { shooter, weapon: spec, mine, p: { ...o }, d }); if (shooter.team === 'us') this.noise(shooter.pos, spec.quiet ? 16 : 65);
  }
  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) { const b = this.bullets[i]; b.last = { ...b.p }; let left = dt, live = true; while (live && left > 1e-6) { const h = Math.min(left, MAX_STEP); left -= h; live = this.advance(b, h); } if (!live) { b.done = true; this.bullets.splice(i, 1); this.emit('trail', { b }); } }
  }
  advance(b, dt) {
    const o = { ...b.p }; stepBullet(b.r, b.p, b.v, WIND, dt); b.age += dt; const x = b.p.x - o.x, y = b.p.y - o.y, z = b.p.z - o.z, len = Math.hypot(x, y, z), d = { x: x / len, y: y / len, z: z / len };
    const wall = this.ray(o, d, len), body = this.hitBody(b, o, d, wall ? wall.t : len); this.near(b, o, d, body ? body.t : wall ? wall.t : len);
    if (b.r.boom && (body || wall)) return this.detonate(b, body, wall, o, d);
    if (body?.who.drone) { this.emit('impact', { p: { x: o.x + d.x * body.t, y: o.y + d.y * body.t, z: o.z + d.z * body.t }, n: { x: -d.x, y: -d.y, z: -d.z }, s: 'steel', loose: true }); body.who.damage(b.dmg, b.mine); return false; }
    if (body) return this.hitSoldier(b, body, o, d); if (wall) return this.hitWall(b, wall, o, d); return b.age < 3 && b.p.y > -3 && Math.abs(b.p.z) < 200 && b.p.x > -100 && b.p.x < 300;
  }
  /** Rockets and cannon shells burst on whatever they touch first. */
  detonate(b, body, wall, o, d) {
    const t = Math.max(0, (body || wall).t - .15), B = b.r.boom; if (!body && wall.box?.vehicle && B.armor) wall.box.vehicle.damage(B.armor, b.mine);
    this.explode({ x: o.x + d.x * t, y: Math.max(.05, o.y + d.y * t - .15), z: o.z + d.z * t }, B.power, B.radius, B.power / 14, b.mine, b.team === 'kar'); return false;
  }
  hitBody(b, o, d, max) {
    let best = null; const test = (who, t, zone) => { if (t >= 0 && t <= max && (!best || t < best.t)) best = { who, t, zone }; };
    for (const f of this.foes(b.team)) {
      if (f.drone) { const x = f.pos.x - o.x, y = f.pos.y - o.y, z = f.pos.z - o.z, m = x * d.x + y * d.y + z * d.z, c = x * x + y * y + z * z - m * m; if (c < .15) test(f, m - Math.sqrt(.15 - c), 'body'); continue; }
      if (b.skip.includes(f)) continue; const px = f.pos.x - o.x, pz = f.pos.z - o.z, along = px * d.x + pz * d.z; if (along < -2 || along > max + 2) continue;
      const you = f === this.player, h = you ? f.height + .12 : lerp(1.76, 1.2, f.crouch), fwd = you ? 0 : .14 + f.crouch * .1, hx = px + Math.cos(f.yaw) * fwd, hz = pz + Math.sin(f.yaw) * fwd, hy = f.pos.y + h - .13 - o.y;
      const m = hx * d.x + hy * d.y + hz * d.z, c = hx * hx + hy * hy + hz * hz - m * m; if (c < .0196) test(f, Math.max(0, m - Math.sqrt(.0196 - c)), 'head');
      const A = d.x * d.x + d.z * d.z; if (A < 1e-6) continue; const cx = px + Math.cos(f.yaw) * fwd * .5, cz = pz + Math.sin(f.yaw) * fwd * .5, B = cx * d.x + cz * d.z, D = B * B - A * (cx * cx + cz * cz - .0625); if (D < 0) continue; const t = (B - Math.sqrt(D)) / A, y = o.y + d.y * t - f.pos.y; if (y > 0 && y < h - .25) test(f, t, y < h * .45 ? 'legs' : 'body');
    }
    return best;
  }
  hitSoldier(b, hit, o, d) {
    const v = Math.hypot(b.v.x, b.v.y, b.v.z), p = { x: o.x + d.x * hit.t, y: o.y + d.y * hit.t, z: o.z + d.z * hit.t }, hp = damage(b.r, b.dmg, v, hit.zone); this.emit('flesh', { p, d, you: hit.who === this.player }); this.hurt(hit.who, hp, d, b, hit.zone === 'head');
    b.skip.push(hit.who); const after = penetrate(b.r, v, 'flesh', .25); for (const k of ['x', 'y', 'z']) { b.v[k] *= after / v; b.p[k] = p[k]; } return after > 60;
  }
  hitWall(b, w, o, d) {
    const v = Math.hypot(b.v.x, b.v.y, b.v.z), p = { x: o.x + d.x * w.t, y: o.y + d.y * w.t, z: o.z + d.z * w.t }, dot = d.x * w.nx + d.y * w.ny + d.z * w.nz, n = { x: w.nx, y: w.ny, z: w.nz }; b.p = { ...p };
    const bounce = ricochets(w.s, Math.asin(Math.min(1, Math.abs(dot))) / RAD); this.emit('impact', { p, n, s: w.s, bounce, loose: w.loose });
    if (bounce) { for (const k of ['x', 'y', 'z']) { b.v[k] = (b.v[k] - 2 * v * dot * n[k]) * .6; b.p[k] += n[k] * .01; } return true; }
    const thick = Math.max(.001, w.exit - w.t), after = thick > 1 ? 0 : penetrate(b.r, v, w.s, thick);
    if (w.loose) { const r = w.loose.body, j = b.r.kg * (v - after); r.wakeUp(); r.applyImpulse(new Vec3(d.x * j, d.y * j, d.z * j), new Vec3(p.x, p.y, p.z).vsub(r.position)); }
    if (after < 60) return false; for (const k of ['x', 'y', 'z']) { b.v[k] *= after / v; b.p[k] = p[k] + d[k] * (thick + .005); } this.emit('impact', { p: { ...b.p }, n: d, s: w.s, exit: true, loose: w.loose }); return true;
  }
  /** Rounds passing close: enemies duck, the player hears the crack. */
  near(b, o, d, len) {
    const pass = (f, r) => { const e = f.eye, x = e.x - o.x, y = e.y - .3 - o.y, z = e.z - o.z, t = clamp(x * d.x + y * d.y + z * d.z, 0, len), q = Math.hypot(x - d.x * t, y - d.y * t, z - d.z * t); return q < r ? q : 0; };
    if (b.team === 'us') { for (const s of this.soldiers) if (s.team === 'kar' && !s.dead && !b.warned.includes(s) && pass(s, 1.6)) { b.warned.push(s); s.suppress(b.from); } }
    else if (!b.warned.length && !this.player.dead) { const q = pass(this.player, 2.2); if (q) { b.warned.push(1); this.emit('whiz', { p: { ...b.p }, q }); } }
  }
  hurt(who, hp, d, by, head) {
    if (who.out || this.mission.state === 'won') return; who.vitals.hit(hp);
    if (who === this.player) { this.emit('hurt', { from: by.from, hp }); if (who.dead) { who.arms.trigger = false; this.emit('died'); } return; }
    who.flinch = 1; if (who.team === 'us') { if (who.dead) { who.vitals.hp = 1; who.down = 9; this.say(who.name, "I'm hit! Give me a second."); } return; }
    if (by.mine) { this.stats.hits++; this.emit('mark', { kill: who.dead, head }); }
    if (who.dead) { who.arms.trigger = false; who.vel.x = d.x * 1.6; who.vel.z = d.z * 1.6; who.fallSide = this.rnd() < .5 ? -1 : 1; if (by.mine) { this.stats.kills++; if (head) this.stats.heads++; const n = POINTS.kill + (head ? POINTS.head : by.melee ? POINTS.melee : by.blast ? POINTS.blast : 0); this.score += n; this.emit('points', { n, why: head ? 'Head shot' : by.melee ? 'Knife' : by.blast ? 'Grenade' : 'Enemy down' }); } this.emit('kill', { who, mine: by.mine, head }); this.noise(by.from, by.melee ? 5 : 18, who.pos); } else who.notice(by.from);
  }

  // ---- Grenades: M67, 400 g, 4.5 s fuse, 5 m lethal, 15 m casualty radius -------
  throwFrag() { const p = this.player, f = this.forward(p.yaw, p.pitch), e = p.eye; p.frags--; this.grenades.push({ p: { x: e.x + f.x * .4, y: e.y, z: e.z + f.z * .4 }, v: { x: f.x * 17 + p.vel.x, y: f.y * 17 + 3.2, z: f.z * 17 + p.vel.z }, fuse: 4.5, spin: 0 }); this.emit('throw'); }
  updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]; g.fuse -= dt; g.v.y -= 9.81 * dt; if (g.low) { const k = Math.exp(-2.6 * dt); g.v.x *= k; g.v.z *= k; } let left = dt; g.spin += dt * Math.hypot(g.v.x, g.v.z) * 2;
      for (let k = 0; k < 3 && left > 1e-5; k++) {
        const s = Math.hypot(g.v.x, g.v.y, g.v.z); if (s < .02) break; const d = { x: g.v.x / s, y: g.v.y / s, z: g.v.z / s }, h = this.ray(g.p, d, s * left + .05);
        if (!h) { for (const a of ['x', 'y', 'z']) g.p[a] += g.v[a] * left; break; }
        const go = Math.max(0, h.t - .05); for (const a of ['x', 'y', 'z']) g.p[a] += d[a] * go; left -= go / s; const n = { x: h.nx, y: h.ny, z: h.nz }, vn = g.v.x * n.x + g.v.y * n.y + g.v.z * n.z;
        if (n.y > .5 && vn > -1.5) g.low = true; if (vn < -1.2) this.emit('clink', { p: { ...g.p }, v: -vn }); const e = vn < -1 ? .38 : 0; for (const a of ['x', 'y', 'z']) g.v[a] = (g.v[a] - vn * n[a]) * (n.y > .5 ? .55 : .85) - vn * e * n[a];
      }
      if (g.fuse <= 0) { this.grenades.splice(i, 1); this.explode(g.p, 150, 15, 11, !g.foe, g.foe); if (!g.foe) for (const v of this.vehicles) if (Math.hypot(g.p.x - clamp(g.p.x, v.box.x0, v.box.x1), g.p.z - clamp(g.p.z, v.box.z0, v.box.z1)) < 2.5) v.damage(15, true); }
    }
  }
  /** An enemy lobs a grenade at someone who has stayed put too long. */
  lob(who) {
    const p = this.player, x = who.known.x - who.pos.x, z = who.known.z - who.pos.z, d = Math.hypot(x, z); if (this.fragCool > 0 || p.camp < 5 || p.dead || who.target !== p || who.lastSeen > 6 || d < 12 || d > 32) return false;
    const T = 1.15 + d / 28, short = (d - 3) / d, e = who.eye, r = () => (this.rnd() - .5) * 2.6; this.fragCool = this.level.frags * (.8 + this.rnd() * .5); this.grenades.push({ p: { x: e.x + x / d * .5, y: e.y + .3, z: e.z + z / d * .5 }, v: { x: (x * short + r()) / T, y: (.5 * 9.81 * T * T - e.y - .3) / T, z: (z * short + r()) / T }, fuse: T + 1.9, spin: 0, foe: true }); this.emit('throw', { p: e }); this.say(this.rnd() < .5 ? 'Cole' : 'Reyes', 'Grenade! Move!'); return true;
  }
  explode(at, power, radius, push, mine, foe) {
    const p = { x: at.x, y: at.y + .15, z: at.z }; this.emit('explode', { p, big: power > 200 }); this.noise(p, 50); const by = { from: p, mine, blast: true };
    for (const s of [this.player, ...this.soldiers]) { const e = s.eye, d = { x: e.x - p.x, y: e.y - .6 - p.y, z: e.z - p.z }, l = Math.hypot(d.x, d.y, d.z); if (l > radius || s.dead || !(this.clear(p, e) || this.clear(p, { x: e.x, y: e.y - .8, z: e.z }))) continue; const f = l < 5 ? 1 : ((radius - l) / (radius - 5)) ** 2; if (s.team === 'us' && s !== this.player && !mine) continue; this.hurt(s, power * f * (s !== this.player ? 1 : mine ? .8 : foe ? .3 + .45 * this.level.damage : .25), { x: d.x / l * 3, y: 0, z: d.z / l * 3 }, by, false); }
    if (!foe) for (const q of this.drones) if (Math.hypot(q.pos.x - p.x, q.pos.y - p.y, q.pos.z - p.z) < 5) q.damage(60, mine);
    this.blast(p, 8, push);
  }

  // ---- Movement ---------------------------------------------------------------
  forward(yaw, pitch) { const c = Math.cos(pitch); return { x: c * Math.cos(yaw), y: Math.sin(pitch), z: c * Math.sin(yaw) }; }
  /** Slide a standing cylinder against the world. Returns the floor height under it. */
  slide(p, v, dt, radius, height) {
    p.x += v.x * dt; p.z += v.z * dt; let floor = 0; const hit = (x0, x1, y0, y1, z0, z1) => {
      const nx = clamp(p.x, x0, x1), nz = clamp(p.z, z0, z1), dx = p.x - nx, dz = p.z - nz, q = dx * dx + dz * dz; if (q >= radius * radius) return; if (y1 <= p.y + .36) { floor = Math.max(floor, y1); return; } if (y0 >= p.y + height) return;
      if (q > 1e-9) { const l = Math.sqrt(q), k = (radius - l) / l; p.x += dx * k; p.z += dz * k; } else { const o = [[p.x - x0, -1, 0], [x1 - p.x, 1, 0], [p.z - z0, 0, -1], [z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += o[1] * (o[0] + radius); p.z += o[2] * (o[0] + radius); }
    };
    for (let k = 0; k < 2; k++) { for (const b of this.solid) if (!b.gone) hit(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1); for (const { body } of this.loose) { const a = body.aabb; hit(a.lowerBound.x + .03, a.upperBound.x - .03, a.lowerBound.y, a.upperBound.y, a.lowerBound.z + .03, a.upperBound.z - .03); } }
    return floor;
  }
  /** Height of something climbable right in front, or 0. */
  ledge(p, yaw) { let top = 0; const x = p.x + Math.cos(yaw) * .7, z = p.z + Math.sin(yaw) * .7, on = (x0, x1, y1, z0, z1) => { if (x > x0 - .1 && x < x1 + .1 && z > z0 - .1 && z < z1 + .1) top = Math.max(top, y1 - p.y); }; for (const b of this.solid) if (b.y0 < p.y + 1) on(b.x0, b.x1, b.y1, b.z0, b.z1); for (const { body: { aabb: a } } of this.loose) on(a.lowerBound.x, a.upperBound.x, a.upperBound.y, a.lowerBound.z, a.upperBound.z); return top > .4 && top < 1.5 ? top : 0; }

  spread() { const p = this.player, s = p.arms.spec; return lerp(s.hip * (p.crouched ? .7 : 1) * (1 + Math.hypot(p.vel.x, p.vel.z) / 6) * (p.ground ? 1 : 1.6), s.moa / 120, p.aim); }
  updatePlayer(dt, i) {
    const p = this.player, a = p.arms, s = a.spec, handling = clamp(1.1 - s.kg * .03, .75, 1.1); p.vitals.update(dt); p.use = !!i.use && !p.dead; if (p.dead) { p.height = approach(p.height, .35, dt * 2.4); p.aim = 0; return; }
    if (i.assist) this.assist(dt, i);
    p.yaw += i.turn || 0; p.pitch = clamp(p.pitch + (i.look || 0), -1.5, 1.5);
    if (i.crouch) { if (p.sprinting && p.ground && !p.crouched) { p.sliding = .75; this.emit('slide'); } p.crouched = !p.crouched; }
    const mx = i.x || 0, mz = i.y || 0, ml = Math.hypot(mx, mz), aiming = i.aim && !a.reloading && !a.raise; if (i.sprint && mz > .3 && p.crouched && !p.sliding) p.crouched = false; p.sprinting = !!i.sprint && mz > .3 && !aiming && !i.fire && !p.crouched && !p.use; p.sliding = Math.max(0, p.sliding - dt);
    let speed = (p.sliding ? 7.6 * (p.sliding / .75) + 1.5 : p.crouched ? 2.3 : aiming ? 2.7 : p.sprinting ? 7.1 : 4.7) * handling; if (p.use && this.usable()) speed = 0; const c = Math.cos(p.yaw), n = Math.sin(p.yaw), k = ml > 1 ? 1 / ml : 1, fx = (c * mz - n * mx) * k * speed, fz = (n * mz + c * mx) * k * speed, grip = p.ground ? (p.sliding ? 3 : 14) : 2.5, e = 1 - Math.exp(-grip * dt); p.vel.x += (fx - p.vel.x) * e; p.vel.z += (fz - p.vel.z) * e;
    if (i.jump && p.ground) { const top = this.ledge(p.pos, p.yaw); p.vel.y = Math.sqrt(2 * 9.81 * (top ? top + .12 : .62)); if (top) { p.vel.x += c * 2; p.vel.z += n * 2; } p.ground = false; p.crouched = false; this.emit('jump'); }
    const before = { ...p.pos }; p.vel.y -= 9.81 * 1.25 * dt; p.pos.y += p.vel.y * dt; const floor = this.slide(p.pos, p.vel, dt, RADIUS, p.height + .12);
    if (p.pos.y <= floor && p.vel.y <= 0) { if (!p.ground && p.vel.y < -3) this.emit('land', { v: -p.vel.y }); p.pos.y = floor; p.vel.y = 0; p.ground = true; } else if (p.pos.y > floor + .05) p.ground = false; else if (p.ground) p.pos.y = floor;
    const moved = Math.hypot(p.pos.x - before.x, p.pos.z - before.z); if (p.ground && !p.sliding) { p.step += moved; if (p.step > (p.sprinting ? 1.9 : 1.35)) { p.step = 0; this.emit('step', { run: p.sprinting, quiet: p.crouched }); if (p.sprinting) this.noise(p.pos, 7); } }
    p.moved = (p.moved || 0) + (p.ground ? moved : 0); this.pusher.position.set(p.pos.x, p.pos.y + .85, p.pos.z); this.pusher.velocity.set(p.vel.x, 0, p.vel.z);
    p.height = approach(p.height, p.crouched ? CROUCH : STAND, dt * 4.2); p.aim = approach(p.aim, aiming ? 1 : 0, dt * 5.2 * handling);
    if (i.weapon != null && a.equip(i.weapon)) this.emit('swap'); if (i.reload && a.reload()) this.emit('reload', { mine: true }); if (i.frag && p.frags > 0) this.throwFrag(); p.melee = Math.max(0, p.melee - dt); if (i.melee && !p.melee) this.knife(); if (i.order) this.command();
    if (Math.hypot(p.pos.x - p.anchor.x, p.pos.z - p.anchor.z) > 4) { p.anchor = { x: p.pos.x, z: p.pos.z }; p.camp = 0; } else p.camp += dt;
    if (i.fire && !this.held && a.gun.loaded === 0) this.emit('empty'); if (i.fire !== this.held) { a.trigger = !!i.fire; this.held = i.fire; } if (!i.fire) a.trigger = false; if (p.melee > .3 || p.use && this.usable()) a.trigger = false;
    if (a.update(dt, (spec) => this.playerShot(spec))) this.emit('reload', { mine: true });
    const back = p.recover * Math.min(1, 6 * dt); p.recover -= back; p.pitch -= back;
  }
  playerShot(s) {
    const p = this.player; s.lift ??= solveAim(s.round, s.zero, 0).elevation; this.stats.shots++; for (let k = 0; k < (s.pellets || 1); k++) this.fire(s, p.eye, this.cone(this.forward(p.yaw, p.pitch + s.lift), s.pellets ? s.cone + this.spread() * .3 : this.spread()), p, k > 0);
    // Kick is the real momentum of the round and its gas, divided by the weight of the weapon
    const k = (s.recoilless ? 3 : recoil(s.round, s.kg) * (s.pellets || 1) * (s.pellets ? .8 : 1)) * .27 * RAD * (p.crouched ? .75 : 1); p.pitch = Math.min(1.5, p.pitch + k); p.yaw += (this.rnd() - .5) * .7 * k; p.recover += k * .6;
  }
  near() { const q = this.mission.step, p = this.player.pos; return this.arrived() && (!q.escort || !this.pilot.out && Math.hypot(this.pilot.pos.x - q.at.x, this.pilot.pos.z - q.at.z) < q.r + 1); }
  /** Is the player at the objective, whoever else still has to get there? */
  arrived() { const q = this.mission.step, p = this.player.pos; return !!q.r && !this.mission.over && Math.hypot(p.x - q.at.x, p.z - q.at.z) < q.r; }
  /** What the use key would do here: 'step', 'ammo' or null. */
  usable() {
    if (this.mission.step.kind === 'use' && this.near() || this.painting()) return 'step'; const p = this.player; if (this.ammoCool > 0 || p.arms.guns.every((g) => g.reserve >= g.spec.reserve) && p.frags >= 3) return null;
    return this.boxes.some((b) => b.ammo && Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < 2.2) ? 'ammo' : null;
  }
  resupply(dt) {
    this.ammoCool = Math.max(0, this.ammoCool - dt); const p = this.player; p.stock = p.use && this.usable() === 'ammo' ? (p.stock || 0) + dt : 0; if (p.stock < 1) return;
    p.stock = 0; this.ammoCool = 20; p.frags = 3; for (const g of p.arms.guns) g.reserve = g.spec.reserve; this.emit('resupply');
  }
  knife() {
    const p = this.player, f = this.forward(p.yaw, 0); p.melee = .7; p.arms.reloading = 0; let best = null, bd = 2.3; for (const s of this.foes('us')) { const x = s.pos.x - p.pos.x, z = s.pos.z - p.pos.z, d = Math.hypot(x, z); if (d < bd && (x * f.x + z * f.z) / (d || 1) > .72 && this.clear(p.eye, s.eye)) { best = s; bd = d; } }
    this.emit('melee', { hit: !!best }); if (best?.drone) { best.damage(200, true); return; } if (best) { this.emit('flesh', { p: { x: best.pos.x, y: 1.3, z: best.pos.z }, d: f }); this.hurt(best, 200, f, { from: { ...p.pos }, mine: true, melee: true }, false); }
  }
  /** Send the squad to where the player is looking, or call them back. */
  command() {
    if (this.order) { this.order = null; this.say('Cole', 'Back on you.'); this.emit('order'); return; } const p = this.player, h = this.ray(p.eye, this.forward(p.yaw, p.pitch), 70), e = p.eye, f = this.forward(p.yaw, p.pitch); if (!h) return;
    const c = this.nav.center(this.nav.open(e.x + f.x * h.t + h.nx * .8, e.z + f.z * h.t + h.nz * .8)); this.order = { ...c, yaw: p.yaw }; for (const s of this.soldiers) if (s.team === 'us') { s.repath = 0; s.path = []; } this.say('Cole', 'Moving up.'); this.emit('order');
  }
  /** Slow the view across a target and lean gently towards it. For thumbs, never for a mouse. */
  assist(dt, i) {
    const p = this.player, e = p.eye, wide = .11 - .05 * p.aim; let best = null, ba = wide; for (const s of this.foes('us')) { const x = s.pos.x - e.x, z = s.pos.z - e.z, d = Math.hypot(x, z); if (d > 75) continue; const a = Math.atan2(z, x) - p.yaw, t = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(t) < ba) { const h = Math.atan2(s.eye.y - .25 - e.y, d) - p.pitch; if (Math.abs(h) < wide) { best = [t, h, s]; ba = Math.abs(t); } } }
    if (!best || !this.clear(e, best[2].eye)) return; const live = i.fire || p.aim > .3 || Math.hypot(i.turn || 0, i.look || 0) > 1e-4 ? i.assist : 0, k = 1 - .45 * i.assist, pull = Math.min(1, dt * 3.2) * live; i.turn = (i.turn || 0) * k + best[0] * pull; i.look = (i.look || 0) * k + best[1] * pull;
  }

  step(dt, input = {}) {
    dt = Math.min(dt, .05); this.time += dt; this.updatePlayer(dt, input); for (const s of this.soldiers) s.update(dt); for (const v of this.vehicles) v.update(dt); for (const q of this.drones) q.update(dt); this.drones = this.drones.filter((q) => !q.dead); this.fuses(dt);
    // Keep living soldiers from standing inside each other
    for (let i = 0; i < this.soldiers.length; i++) for (let j = i + 1; j < this.soldiers.length; j++) { const a = this.soldiers[i], b = this.soldiers[j]; if (a.dead || b.dead) continue; const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, d = Math.hypot(x, z); if (d < .75 && d > .001) { const k = (.75 - d) / d * .25; a.pos.x -= x * k; a.pos.z -= z * k; b.pos.x += x * k; b.pos.z += z * k; } }
    this.fragCool -= dt; this.resupply(dt); this.updateBullets(dt); this.updateGrenades(dt); this.world.step(1 / 60, dt, 3); this.updateMission(dt); if (this.fuse > 0 && (this.fuse -= dt) <= 0) this.destroyTarget();
  }
  spawn(x, z, w) { if (w === 'drone') { this.drones.push(new Drone(this, x, z)); return; } const s = new Soldier(this, 'kar', x, z, w); this.soldiers.push(s); s.notice(this.player.pos); }
  /** How many of n reinforcements turn up at this difficulty. */
  crew(n) { return Math.max(1, Math.round(n * this.level.crew)); }
  updateMission(dt) {
    const m = this.mission, p = this.player, was = m.index, before = m.state, q = m.step;
    for (const w of m.update(dt, { alive: this.groupAlive(), near: this.near(), armor: this.vehicles.filter((v) => !v.dead).length, use: p.use, paint: this.painting(), dead: p.dead })) {
      if (w.n) { if (w.n > 1) { this.score += POINTS.wave * (w.n - 1); this.emit('points', { n: POINTS.wave * (w.n - 1), why: 'Wave held' }); } this.waiting = crowd(w.n).slice(-this.crew(3 + w.n)); const heavy = this.op.endless.armor && w.n % ARMOR_WAVE === 0; if (heavy) this.armor(this.op.endless.armor); const fly = this.op.endless.drones && w.n % 3 === 0; if (fly) for (let i = 0; i < Math.min(6, 1 + w.n / 3); i++) this.spawn(this.op.endless.start.x - 60, (i - 2) * 9, 'drone'); this.say('Reyes', fly ? 'Drones! Shoot them down before they dive.' : heavy ? 'Armor on the road! Get the AT4 up!' : w.n % 5 ? 'Here they come again.' : 'Big one this time. Make every round count.'); } else { w.list.slice(0, this.crew(w.list.length)).forEach((e) => this.spawn(...e)); if (w.say) this.say(...w.say); } this.emit('wave', { n: w.n || m.sent });
    }
    // Endless crowds arrive in turns, from doors the player cannot see
    if (this.waiting.length && (this.gap = (this.gap || 0) - dt) <= 0 && this.foes('us').length < CROWD) { const open = this.op.endless.spawns.filter(([x, z]) => Math.hypot(x - p.pos.x, z - p.pos.z) > (m.wave < 3 ? 40 : 28) && !this.clear({ x, y: 1.6, z }, p.eye)), list = open.length ? open : this.op.endless.spawns.filter(([x, z]) => Math.hypot(x - p.pos.x, z - p.pos.z) > (m.wave < 3 ? 40 : 28)), [x, z] = list[Math.floor(this.rnd() * list.length)]; this.gap = .9; this.spawn(x + this.rnd() - .5, z + this.rnd() - .5, this.waiting.shift()); }
    if (q.warn && m.index === was && m.left < 12 && !this.warned) { this.warned = true; this.say('Cole', 'Charge is about to blow. Get clear of the radar!'); }
    if (this.order && Math.hypot(this.order.x - p.pos.x, this.order.z - p.pos.z) > 50) this.order = null;
    if (m.index === was && m.state === before) return;
    if (m.index !== was || m.state === 'won') { if (q.effect === 'dark') { this.dark = true; this.emit('dark'); } if (q.effect === 'blast') this.destroyTarget(); if (q.effect === 'free') { this.pilot.held = false; this.emit('freed'); } if (q.effect === 'strike' || q.effect === 'breach') { const box = this.boxes.find((b) => (b.strike || b.door) === q.mark); this.pending.push({ kind: q.effect, box, t: q.effect === 'strike' ? 3.2 : 2.6 }); this.emit(q.effect, { p: { x: box.x, y: 1.5, z: box.z } }); } if (q.effect === 'open') this.open(this.boxes.find((b) => b.door === q.mark)); if (m.state === 'play') { this.enterStep(); for (const [group, g] of Object.entries(this.op.groups)) if (g.from === m.index) for (const [x, z, w] of g.list) this.soldiers.push(new Soldier(this, 'kar', x, z, w, { group })); } }
    if (m.state === 'won') { this.score += this.op.par > this.time ? Math.round((this.op.par - this.time) * 10) : 0; this.say(...this.op.won); if (this.op.finale) this.fuse = 1.6; } else if (m.state === 'lost' && !p.dead) { if (this.op.launch) this.emit('launch'); else this.destroyTarget(); } else if (m.state === 'play' && m.step.say) this.say(...m.step.say);
    this.emit('phase', { phase: m.phase });
  }
  /** Enemies who matter to the current step. */
  groupAlive() { const g = this.mission.step.group; return this.soldiers.filter((s) => s.team === 'kar' && !s.dead && (!g || s.group === g)).length + this.waiting.length + (this.endless ? this.vehicles.filter((v) => !v.dead).length + this.drones.length : 0); }
  wreckTarget() {
    const b = this.boxes.find((q) => q.target); b.gone = true; this.world.removeBody(b.body); this.wreck = []; const w = b.sx / 2, h = b.sy;
    for (const [sx, sy, sz, x, y, z] of [[w * .95, h * .5, b.sz * .9, -w / 2, h * .28, 0], [w * .95, h * .45, b.sz * .9, w / 2, h * .28, 0], [.5, 2, .5, 0, h + .2, 0], [.3, 2.6, 2.4, 0, h + 2.4, -1.4], [.3, 2.6, 2.4, 0, h + 2.4, 1.4]]) this.wreck.push(this.addLoose({ x: b.x + x, y, z: b.z + z, sx, sy, sz, s: 'steel', look: 'radar' }, 220)); return b;
  }
  destroyTarget() {
    if (this.wreck || !this.boxes.some((q) => q.target)) return; const b = this.wreckTarget();
    this.explode({ x: b.x, y: 1.4, z: b.z }, 320, 11, 9, false);
  }
}
