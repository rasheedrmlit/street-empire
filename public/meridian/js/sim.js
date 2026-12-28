// The whole game with no graphics: player, bullets, soldiers, loose objects and mission. The renderer reads its state and events.
import { Box, Body as Rigid, Material, ContactMaterial, SAPBroadphase, Vec3, World } from 'cannon-es';
import { MAX_STEP, damage, penetrate, recoil, ricochets, solveAim, stepBullet } from './ballistics.js';
import { CHECKPOINT, COMPOUND, EXIT, Nav, RADAR, START, buildLayout, clearLine, rayBox, wave } from './layout.js';
import { Mission, Vitals } from './mission.js';
import { Arms } from './guns.js';
import { Soldier } from './soldier.js';
import { DIFFICULTY, LOADOUT } from './weapons.js';

const RAD = Math.PI / 180, STAND = 1.65, CROUCH = 1.0, RADIUS = .35, WIND = { x: 0, y: 0, z: 2 };
const STARTS = { clear: START, plant: { x: 58, z: 3 }, defend: { x: 110, z: 10 }, extract: { x: 122, z: 6 } };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), approach = (v, to, step) => v + clamp(to - v, -step, step);

export class Sim {
  constructor({ phase = 'clear', difficulty = 'regular', rnd = Math.random } = {}) {
    this.rnd = rnd; this.level = DIFFICULTY[difficulty]; this.boxes = buildLayout(); this.nav = new Nav(this.boxes); this.events = []; this.bullets = []; this.grenades = []; this.soldiers = []; this.time = 0;
    this.solid = this.boxes.filter((b) => !b.loose); this.mission = new Mission(phase); this.stats = { shots: 0, hits: 0, kills: 0, heads: 0 };
    this.physics(); const at = STARTS[phase];
    this.player = {
      team: 'us', pos: { x: at.x, y: 0, z: at.z }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, height: STAND, aim: 0, crouched: false, sprinting: false, sliding: 0, ground: true, step: 0, recover: 0, frags: 3, use: false,
      vitals: new Vitals(100, 4, 35), arms: new Arms(LOADOUT), get dead() { return this.vitals.dead; }, get out() { return this.dead; }, get low() { return this.crouched; }, get eye() { return { x: this.pos.x, y: this.pos.y + this.height, z: this.pos.z }; }
    };
    const add = (list, checkpoint) => list.forEach(([x, z, w]) => this.soldiers.push(new Soldier(this, 'kar', x, z, w, { checkpoint })));
    if (phase === 'clear') add(CHECKPOINT, true); if (phase === 'clear' || phase === 'plant') add(COMPOUND, false);
    this.soldiers.push(new Soldier(this, 'us', at.x - 2, at.z - 2, 'm4', { name: 'Cole', slot: 0 }), new Soldier(this, 'us', at.x - 2, at.z + 2, 'm249', { name: 'Reyes', slot: 1 }));
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  say(who, text) { this.emit('say', { who, text }); }
  drain() { const e = this.events; this.events = []; return e; }
  foes(team) { return team === 'us' ? this.soldiers.filter((s) => s.team === 'kar' && !s.dead) : [this.player, ...this.soldiers.filter((s) => s.team === 'us')].filter((s) => !s.out); }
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
  fire(spec, o, d, shooter) {
    const mine = shooter === this.player; this.bullets.push({ r: spec.round, dmg: spec.damage * (shooter.team === 'kar' ? this.level.damage : mine ? 1 : .45), p: { ...o }, v: { x: d.x * spec.round.mps, y: d.y * spec.round.mps, z: d.z * spec.round.mps }, age: 0, team: shooter.team, mine, shooter, from: { x: shooter.pos.x, y: 1.5, z: shooter.pos.z }, skip: [], warned: [], id: this.shotId = (this.shotId || 0) + 1 });
    this.emit('shot', { shooter, weapon: spec, mine, p: { ...o }, d }); if (shooter.team === 'us') this.noise(shooter.pos, 65);
  }
  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) { const b = this.bullets[i]; b.last = { ...b.p }; let left = dt, live = true; while (live && left > 1e-6) { const h = Math.min(left, MAX_STEP); left -= h; live = this.advance(b, h); } if (!live) { b.done = true; this.bullets.splice(i, 1); this.emit('trail', { b }); } }
  }
  advance(b, dt) {
    const o = { ...b.p }; stepBullet(b.r, b.p, b.v, WIND, dt); b.age += dt; const x = b.p.x - o.x, y = b.p.y - o.y, z = b.p.z - o.z, len = Math.hypot(x, y, z), d = { x: x / len, y: y / len, z: z / len };
    const wall = this.ray(o, d, len), body = this.hitBody(b, o, d, wall ? wall.t : len); this.near(b, o, d, body ? body.t : wall ? wall.t : len);
    if (body) return this.hitSoldier(b, body, o, d); if (wall) return this.hitWall(b, wall, o, d); return b.age < 3 && b.p.y > -3 && Math.abs(b.p.z) < 200 && b.p.x > -100 && b.p.x < 300;
  }
  hitBody(b, o, d, max) {
    let best = null; const test = (who, t, zone) => { if (t >= 0 && t <= max && (!best || t < best.t)) best = { who, t, zone }; };
    for (const f of this.foes(b.team)) {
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
    if (who.out || this.mission.phase === 'won') return; who.vitals.hit(hp);
    if (who === this.player) { this.emit('hurt', { from: by.from, hp }); if (who.dead) { who.arms.trigger = false; this.emit('died'); } return; }
    who.flinch = 1; if (who.team === 'us') { if (who.dead) { who.vitals.hp = 1; who.down = 9; this.say(who.name, "I'm hit! Give me a second."); } return; }
    if (by.mine) { this.stats.hits++; this.emit('mark', { kill: who.dead, head }); }
    if (who.dead) { who.arms.trigger = false; who.vel.x = d.x * 1.6; who.vel.z = d.z * 1.6; who.fallSide = this.rnd() < .5 ? -1 : 1; if (by.mine) { this.stats.kills++; if (head) this.stats.heads++; } this.emit('kill', { who, mine: by.mine, head }); this.noise(by.from, 18, who.pos); } else who.notice(by.from);
  }

  // ---- Grenades: M67, 400 g, 4.5 s fuse, 5 m lethal, 15 m casualty radius -------
  throwFrag() { const p = this.player, f = this.forward(p.yaw, p.pitch), e = p.eye; p.frags--; this.grenades.push({ p: { x: e.x + f.x * .4, y: e.y, z: e.z + f.z * .4 }, v: { x: f.x * 17 + p.vel.x, y: f.y * 17 + 3.2, z: f.z * 17 + p.vel.z }, fuse: 4.5, spin: 0 }); this.emit('throw'); }
  updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]; g.fuse -= dt; g.v.y -= 9.81 * dt; let left = dt; g.spin += dt * Math.hypot(g.v.x, g.v.z) * 2;
      for (let k = 0; k < 3 && left > 1e-5; k++) {
        const s = Math.hypot(g.v.x, g.v.y, g.v.z); if (s < .02) break; const d = { x: g.v.x / s, y: g.v.y / s, z: g.v.z / s }, h = this.ray(g.p, d, s * left + .05);
        if (!h) { for (const a of ['x', 'y', 'z']) g.p[a] += g.v[a] * left; break; }
        const go = Math.max(0, h.t - .05); for (const a of ['x', 'y', 'z']) g.p[a] += d[a] * go; left -= go / s; const n = { x: h.nx, y: h.ny, z: h.nz }, vn = g.v.x * n.x + g.v.y * n.y + g.v.z * n.z;
        if (vn < -1.2) this.emit('clink', { p: { ...g.p }, v: -vn }); const e = vn < -1 ? .38 : 0; for (const a of ['x', 'y', 'z']) g.v[a] = (g.v[a] - vn * n[a]) * (n.y > .5 ? .8 : .9) - vn * e * n[a];
      }
      if (g.fuse <= 0) { this.grenades.splice(i, 1); this.explode(g.p, 150, 15, 11, true); }
    }
  }
  explode(at, power, radius, push, mine) {
    const p = { x: at.x, y: at.y + .15, z: at.z }; this.emit('explode', { p, big: power > 200 }); this.noise(p, 50); const by = { from: p, mine };
    for (const s of [this.player, ...this.soldiers]) { const e = s.eye, d = { x: e.x - p.x, y: e.y - .6 - p.y, z: e.z - p.z }, l = Math.hypot(d.x, d.y, d.z); if (l > radius || s.dead || !(this.clear(p, e) || this.clear(p, { x: e.x, y: e.y - .8, z: e.z }))) continue; const f = l < 5 ? 1 : ((radius - l) / (radius - 5)) ** 2; if (s.team === 'us' && s !== this.player && !mine) continue; this.hurt(s, power * f * (s !== this.player ? 1 : mine ? .8 : .25), { x: d.x / l * 3, y: 0, z: d.z / l * 3 }, by, false); }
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
    p.yaw += i.turn || 0; p.pitch = clamp(p.pitch + (i.look || 0), -1.5, 1.5);
    if (i.crouch) { if (p.sprinting && p.ground && !p.crouched) { p.sliding = .75; this.emit('slide'); } p.crouched = !p.crouched; }
    const mx = i.x || 0, mz = i.y || 0, ml = Math.hypot(mx, mz), aiming = i.aim && !a.reloading && !a.raise; if (i.sprint && mz > .3 && p.crouched && !p.sliding) p.crouched = false; p.sprinting = !!i.sprint && mz > .3 && !aiming && !i.fire && !p.crouched && !p.use; p.sliding = Math.max(0, p.sliding - dt);
    let speed = (p.sliding ? 7.6 * (p.sliding / .75) + 1.5 : p.crouched ? 2.3 : aiming ? 2.7 : p.sprinting ? 7.1 : 4.7) * handling; if (p.use && this.nearRadar()) speed = 0; const c = Math.cos(p.yaw), n = Math.sin(p.yaw), k = ml > 1 ? 1 / ml : 1, fx = (c * mz - n * mx) * k * speed, fz = (n * mz + c * mx) * k * speed, grip = p.ground ? (p.sliding ? 3 : 14) : 2.5, e = 1 - Math.exp(-grip * dt); p.vel.x += (fx - p.vel.x) * e; p.vel.z += (fz - p.vel.z) * e;
    if (i.jump && p.ground) { const top = this.ledge(p.pos, p.yaw); p.vel.y = Math.sqrt(2 * 9.81 * (top ? top + .12 : .62)); if (top) { p.vel.x += c * 2; p.vel.z += n * 2; } p.ground = false; p.crouched = false; this.emit('jump'); }
    const before = { ...p.pos }; p.vel.y -= 9.81 * 1.25 * dt; p.pos.y += p.vel.y * dt; const floor = this.slide(p.pos, p.vel, dt, RADIUS, p.height + .12);
    if (p.pos.y <= floor && p.vel.y <= 0) { if (!p.ground && p.vel.y < -3) this.emit('land', { v: -p.vel.y }); p.pos.y = floor; p.vel.y = 0; p.ground = true; } else if (p.pos.y > floor + .05) p.ground = false; else if (p.ground) p.pos.y = floor;
    const moved = Math.hypot(p.pos.x - before.x, p.pos.z - before.z); if (p.ground && !p.sliding) { p.step += moved; if (p.step > (p.sprinting ? 1.9 : 1.35)) { p.step = 0; this.emit('step', { run: p.sprinting, quiet: p.crouched }); if (p.sprinting) this.noise(p.pos, 7); } }
    p.moved = (p.moved || 0) + (p.ground ? moved : 0); this.pusher.position.set(p.pos.x, p.pos.y + .85, p.pos.z); this.pusher.velocity.set(p.vel.x, 0, p.vel.z);
    p.height = approach(p.height, p.crouched ? CROUCH : STAND, dt * 4.2); p.aim = approach(p.aim, aiming ? 1 : 0, dt * 5.2 * handling);
    if (i.weapon != null && a.equip(i.weapon)) this.emit('swap'); if (i.reload && a.reload()) this.emit('reload', { mine: true }); if (i.frag && p.frags > 0) this.throwFrag();
    if (i.fire && !this.held && a.gun.loaded === 0) this.emit('empty'); if (i.fire !== this.held) { a.trigger = !!i.fire; this.held = i.fire; } if (!i.fire) a.trigger = false; if (p.use && this.nearRadar()) a.trigger = false;
    if (a.update(dt, (spec) => this.playerShot(spec))) this.emit('reload', { mine: true });
    const back = p.recover * Math.min(1, 6 * dt); p.recover -= back; p.pitch -= back;
  }
  playerShot(s) {
    const p = this.player; s.lift ??= solveAim(s.round, s.zero, 0).elevation; this.stats.shots++; this.fire(s, p.eye, this.cone(this.forward(p.yaw, p.pitch + s.lift), this.spread()), p);
    // Kick is the real momentum of the round and its gas, divided by the weight of the weapon
    const k = recoil(s.round, s.kg) * .27 * RAD * (p.crouched ? .75 : 1); p.pitch = Math.min(1.5, p.pitch + k); p.yaw += (this.rnd() - .5) * .7 * k; p.recover += k * .6;
  }
  nearRadar() { return this.mission.phase === 'plant' && Math.hypot(this.player.pos.x - RADAR.x, this.player.pos.z - RADAR.z) < RADAR.r; }

  step(dt, input = {}) {
    dt = Math.min(dt, .05); this.time += dt; this.updatePlayer(dt, input); for (const s of this.soldiers) s.update(dt);
    // Keep living soldiers from standing inside each other
    for (let i = 0; i < this.soldiers.length; i++) for (let j = i + 1; j < this.soldiers.length; j++) { const a = this.soldiers[i], b = this.soldiers[j]; if (a.dead || b.dead) continue; const x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, d = Math.hypot(x, z); if (d < .75 && d > .001) { const k = (.75 - d) / d * .25; a.pos.x -= x * k; a.pos.z -= z * k; b.pos.x += x * k; b.pos.z += z * k; } }
    this.updateBullets(dt); this.updateGrenades(dt); this.world.step(1 / 60, dt, 3); this.updateMission(dt);
  }
  updateMission(dt) {
    const m = this.mission, p = this.player, was = m.phase, n = m.update(dt, { checkpointAlive: this.checkpointAlive(), nearRadar: this.nearRadar(), use: p.use, atExit: Math.hypot(p.pos.x - EXIT.x, p.pos.z - EXIT.z) < EXIT.r, dead: p.dead });
    if (n >= 0) { for (const [x, z, w] of wave(n)) { const s = new Soldier(this, 'kar', x, z, w); this.soldiers.push(s); s.notice(p.pos); } this.emit('wave', { n }); this.say('Reyes', ['Contact east! They want that radar back.', 'More of them, east gate. Machine gun!', 'Last push! Watch for a marksman.'][n]); }
    if (m.phase === 'defend' && m.left < 12 && !this.warned) { this.warned = true; this.say('Cole', 'Charge is about to blow. Get clear of the radar!'); }
    if (m.phase === was) return; this.emit('phase', { phase: m.phase });
    if (m.phase === 'plant') this.say('Cole', 'Checkpoint clear. Radar is through the container yard.');
    if (m.phase === 'defend') this.say('Anvil', 'Good arm on the charge. Hold ninety seconds.');
    if (m.phase === 'extract') { this.destroyRadar(); this.say('Anvil', 'Radar is down. Birds inbound to the quay. Move!'); }
    if (m.phase === 'won') this.say('Anvil', 'Wheels up. Outstanding work, Rangers.');
  }
  checkpointAlive() { return this.soldiers.filter((s) => s.checkpoint && !s.dead).length; }
  destroyRadar() {
    const b = this.boxes.find((q) => q.radar); b.gone = true; this.world.removeBody(b.body); this.wreck = [];
    for (const [sx, sy, sz, x, y, z] of [[2.4, 1.1, 2.8, -1.2, .6, 0], [2.4, 1, 2.8, 1.2, .6, 0], [.5, 2, .5, 0, 2.4, 0], [.3, 2.6, 2.8, 0, 4.6, -1.5], [.3, 2.6, 2.8, 0, 4.6, 1.5]]) this.wreck.push(this.addLoose({ x: b.x + x, y, z: b.z + z, sx, sy, sz, s: 'steel', look: 'radar' }, 220));
    this.explode({ x: b.x, y: 1.4, z: b.z }, 320, 11, 9, false);
  }
}
