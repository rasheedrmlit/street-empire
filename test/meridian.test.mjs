import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { damage, fly, penetrate, recoil, ricochets, solveAim } from '../public/meridian/js/ballistics.js';
import { Nav, clearLine } from '../public/meridian/js/layout.js';
import { OPS } from '../public/meridian/js/ops.js';
import { Mission, Vitals, crowd } from '../public/meridian/js/mission.js';
import { WEAPONS } from '../public/meridian/js/weapons.js';
import { Sim } from '../public/meridian/js/sim.js';
import { run, seeded } from './meridian-bot.mjs';

const m4 = WEAPONS.m4.round, m110 = WEAPONS.m110.round;

test('trajectories match the py-ballisticcalc reference solver', () => {
  // [round, metres, drop cm, m/s, seconds] fired level in the ICAO standard atmosphere
  for (const [r, d, drop, v, t] of [[m4, 100, 6.5, 801, .117], [m4, 300, 70.2, 614, .403], [m4, 600, 393.6, 379, 1.024], [m110, 300, 85.9, 607, .436], [m110, 600, 418.4, 456, 1.006]]) {
    const f = fly(r, d); assert.ok(Math.abs(-f.height * 100 - drop) < .3, `drop ${-f.height * 100} vs ${drop}`); assert.ok(Math.abs(f.speed - v) < 2); assert.ok(Math.abs(f.time - t) < .003);
  }
});
test('aim solver lands on target for every weapon', () => {
  for (const w of Object.values(WEAPONS)) for (const d of [5, 50, 200]) for (const rise of [-3, 0, 6]) assert.ok(Math.abs(fly(w.round, d, solveAim(w.round, d, rise).elevation).height - rise) < .02);
});
test('walls stop what they should', () => {
  assert.ok(penetrate(m4, 900, 'wood', .1) > 500); assert.ok(penetrate(m4, 900, 'tin', .05) > 500);
  assert.equal(penetrate(m4, 900, 'concrete', .25), 0); assert.equal(penetrate(m110, 780, 'bag', .7), 0);
  assert.ok(ricochets('steel', 5) && !ricochets('steel', 45) && !ricochets('wood', 5)); assert.ok(recoil(m110, 5) > recoil(m4, 3.4));
  assert.ok(damage(m4, 36, 905, 'body') * 3 >= 100 && damage(m4, 36, 905, 'head') >= 100);
});

for (const op of Object.values(OPS)) {
  const boxes = op.build(), nav = new Nav(boxes, op), everyone = [...Object.values(op.groups).flatMap((g) => g.list), ...op.steps.flatMap((s) => (s.waves || []).flatMap((w) => w.list)), ...op.endless.spawns];
  test(`${op.name}: every objective, spawn and ammo box can be reached on foot`, () => {
    const go = (x, z, near = 0) => { const p = nav.path(op.start.x, op.start.z, x, z), e = p.at(-1); return e && Math.hypot(e.x - x, e.z - z) <= (near || 1); };
    for (const s of op.steps) { if (s.spot) { assert.ok(!nav.blocked[nav.cell(s.spot.x, s.spot.z)] && go(s.spot.x, s.spot.z), `${s.id} spot`); assert.ok(clearLine(boxes.filter((b) => b.strike !== s.mark), { x: s.spot.x, y: 1.65, z: s.spot.z }, s.at), `${s.id} cannot be marked`); } if (s.r) assert.ok(go(s.at.x, s.at.z, s.r - .3), `${s.id} target`); if (s.start) assert.ok(!nav.blocked[nav.cell(s.start.x, s.start.z)] && go(s.start.x, s.start.z), `${s.id} start`); }
    for (const [x, z] of everyone) assert.ok(!nav.blocked[nav.cell(x, z)] && go(x, z), `spawn ${x},${z}`);
    for (const b of boxes) if (b.ammo) assert.ok(go(b.x, b.z, 2), `ammo ${b.x},${b.z}`); assert.equal(boxes.filter((b) => b.target).length, op.steps.some((s) => s.effect === 'blast') || op.finale ? 1 : 0);
    for (const { z, marks } of [...op.steps.map((s) => s.vehicle), op.endless.armor].filter(Boolean)) for (const b of boxes) assert.ok(b.y1 < .3 || b.look === 'none' || b.x1 < Math.min(...marks) - 4 || Math.abs(b.z - z) > b.sz / 2 + 1.6, `${b.look} at ${b.x},${b.z} blocks the vehicle`);
  });
  test(`${op.name}: the player starts out of sight`, () => { for (const [x, z] of Object.values(op.groups).flatMap((g) => g.list)) assert.ok(!clearLine(boxes, { x, y: 1.6, z }, { x: op.start.x, y: 1.65, z: op.start.z }), `${x},${z}`); });
  test(`${op.name}: every retry point starts cleanly`, () => { for (let step = 0; step < op.steps.length; step++) { const s = new Sim({ op: op.id, step, rnd: seeded() }); run(s, .5); assert.equal(s.mission.index, step); assert.ok(!s.player.dead); } });
}
test('defenders find cover', () => { const boxes = OPS.port.build(), c = new Nav(boxes, OPS.port).cover(50, -6, { x: 30, y: 1.6, z: 0 }, 18); assert.ok(c && c.x > 46); });

test('mission rules', () => {
  const m = new Mission(OPS.port.steps), s = { alive: 4, near: true, use: true }; m.update(10, s); assert.equal(m.phase, 'clear'); s.alive = 0; m.update(.1, s); m.update(3, s); m.update(.1, { ...s, use: false }); assert.equal(m.done, 0);
  m.update(4, s); assert.equal(m.phase, 'defend'); let n = 0; for (let i = 0; i < 890; i++) n += m.update(.1, s).length; assert.equal(n, 3); assert.equal(m.phase, 'defend'); for (let i = 0; i < 20; i++) m.update(.1, s); assert.equal(m.phase, 'won');
  const late = new Mission(OPS.rail.steps, 3); late.update(74, { near: false }); assert.ok(!late.over); late.update(2, { near: false }); assert.equal(late.phase, 'lost');
  const e = new Mission([{ id: 'endless', kind: 'endless' }]); assert.equal(e.update(5, { alive: 0 })[0].n, 1); e.update(30, { alive: 3 }); assert.equal(e.update(11, { alive: 0 }).length, 0); assert.equal(e.update(1.1, { alive: 0 })[0].n, 2); assert.ok(crowd(9).length > crowd(1).length && crowd(9).includes('pkp'));
  const v = new Vitals(100, 4, 35); v.hit(60); v.update(3); assert.equal(v.hp, 40); for (let i = 0; i < 40; i++) v.update(.1); assert.equal(v.hp, 100); v.hit(500); v.update(9); assert.ok(v.dead);
});
const quiet = (o = {}) => { const s = new Sim({ rnd: seeded(), ...o }); s.mission.update = () => []; return s; };
test('knife, squad orders and resupply', () => {
  const s = quiet(), p = s.player, foe = s.soldiers.find((q) => q.team === 'kar'); s.soldiers = s.soldiers.filter((q) => q === foe || q.team === 'us'); p.pos = { x: foe.pos.x - 1.4, y: 0, z: foe.pos.z }; s.step(1 / 60, { melee: true }); assert.ok(foe.dead); assert.equal(s.score, 150);
  p.pos = { x: 40, y: 0, z: 0 }; p.pitch = -.12; s.step(1 / 60, { order: true }); const o = s.order; assert.ok(o && o.x > 48, 'no order'); for (const q of s.soldiers) if (q.team === 'us') q.pos = { x: 38, y: 0, z: 2 }; run(s, 9); for (const q of s.soldiers) if (q.team === 'us') assert.ok(Math.hypot(q.pos.x - o.x, q.pos.z - o.z) < 5, `${q.name} ignored the order`); s.step(1 / 60, { order: true }); assert.equal(s.order, null);
  p.arms.gun.reserve = 0; p.frags = 0; p.pos = { x: 58, y: 0, z: 17.2 }; assert.equal(s.usable(), 'ammo'); run(s, 1.2, () => ({ use: true })); assert.equal(p.arms.gun.reserve, 210); assert.equal(p.frags, 3);
});
test('enemies flush out a player who camps, and the grenade lands close', () => {
  const s = quiet(), foe = s.soldiers.find((q) => q.team === 'kar'); s.soldiers = [foe]; s.player.pos = { x: 30, y: 0, z: 0 }; foe.pos = { x: 50, y: 0, z: 0 }; foe.notice(s.player.pos); foe.target = s.player; s.fragCool = 0; assert.ok(!s.lob(foe)); s.player.camp = 9; assert.ok(s.lob(foe)); const g = s.grenades[0]; for (let i = 0; i < 300 && s.grenades.length; i++) s.updateGrenades(1 / 60); assert.ok(Math.hypot(g.p.x - 30, g.p.z) < 6, JSON.stringify(g.p));
});
test('suppressed shots carry less far', () => { for (const [op, heard] of [['port', true], ['rail', false]]) { const s = quiet({ op }), foe = s.soldiers.find((q) => q.team === 'kar'), p = s.player; s.soldiers = [foe]; p.pos = { x: foe.pos.x - 30, y: 0, z: foe.pos.z }; s.fire(p.arms.spec, p.eye, { x: 0, y: 1, z: 0 }, p); assert.equal(foe.alert, heard); } });
test('walls block the player, crates can be climbed', () => {
  const s = new Sim({ rnd: seeded() }); s.soldiers = []; s.mission.update = () => []; run(s, 4, () => ({ y: 1 })); assert.ok(s.player.pos.x < 10.5, `stopped at ${s.player.pos.x}`);
  s.player.pos = { x: 18.6, y: 0, z: -7.1 }; s.player.yaw = 0; run(s, 1, (q, t) => ({ y: 1, jump: t < .02 })); assert.ok(s.player.pos.y > .9 || s.player.pos.x > 20.5, `at ${JSON.stringify(s.player.pos)}`);
});
test('stacked crates rest quietly, then fly when a grenade goes off', () => {
  const s = new Sim({ rnd: seeded() }); s.soldiers = []; s.mission.update = () => []; run(s, 2); for (const l of s.loose) assert.ok(Math.abs(l.body.position.x - l.box.x) < .05 && Math.abs(l.body.position.y - l.box.y - .5) < .06, 'crate drifted');
  s.explode({ x: 65, y: .1, z: 2.2 }, 150, 15, 11, true); run(s, 1); assert.ok(s.loose.some((l) => Math.hypot(l.body.position.x - l.box.x, l.body.position.z - l.box.z) > .5));
});
test('squadmates keep up with the player', () => { const s = new Sim({ rnd: seeded(3) }); s.soldiers = s.soldiers.filter((q) => q.team === 'us'); s.mission.update = () => []; const go = s.nav.path(6, 0, 112, -13); run(s, 40, (q, t) => { const w = go[Math.min(go.length - 1, Math.floor(t * 4))]; q.player.pos.x = w.x; q.player.pos.z = w.z; return {}; }); for (const q of s.soldiers) assert.ok(q.far() < 8, `${q.name} is ${q.far().toFixed(0)} m away`); });
test('grenades stay in the world', () => { const s = new Sim({ rnd: seeded() }); s.soldiers = []; s.mission.update = () => []; for (let k = 0; k < 24; k++) { s.player.pos = { x: 70, y: 0, z: -14 }; s.player.yaw = k; s.player.pitch = (k % 5) * .2 - .3; s.player.frags = 1; s.throwFrag(); for (let i = 0; i < 200; i++) { s.updateGrenades(1 / 60); for (const g of s.grenades) assert.ok(g.p.y > -.02 && g.p.x > 0 && g.p.x < 180, JSON.stringify(g.p)); } s.grenades = []; } });

test('every operation can be finished, and endless mode keeps coming', async () => {
  const play = (job) => new Promise((done, fail) => { const w = new Worker(new URL('./meridian-bot.mjs', import.meta.url), { workerData: job }); w.once('message', done); w.once('error', fail); });
  const queue = [...[1, 2, 3, 4].flatMap((seed) => [{ op: 'port', seed }, { op: 'rail', seed }, { op: 'pass', seed }, { op: 'site', seed }]), { op: 'site', endless: true, seed: 1 }, { op: 'pass', endless: true, seed: 3 }, { op: 'port', endless: true, seed: 1 }, { op: 'rail', endless: true, seed: 2 }], log = []; await Promise.all([1, 2, 3].map(async () => { while (queue.length) log.push(await play(queue.shift())); })); console.log(log.map((g) => JSON.stringify(g)).join('\n'));
  for (const op of ['port', 'rail', 'pass', 'site']) { assert.ok(log.filter((g) => g.op === op && g.end === 'won').length >= 2, `${op}: bot rarely wins`); assert.ok(log.find((g) => g.op === op && g.wave >= 3), `${op}: endless stalled`); }
});
test('armor shrugs off bullets and dies to two rockets', () => {
  const s = quiet({ op: 'pass', step: 4 }), v = s.vehicles[0], p = s.player; s.soldiers = []; v.update = () => {}; v.pos.x = 180; v.place(); p.pos = { x: 150, y: 0, z: 0 }; p.yaw = 0; p.pitch = 0;
  run(s, 2, () => ({ fire: true, aim: true })); assert.equal(v.hp, 100); p.pitch = 0; p.recover = 0; s.step(1 / 60, { weapon: 2 }); run(s, .6); for (const hp of [50, 0]) { p.pitch = 0; p.recover = 0; run(s, .5, () => ({ aim: true })); s.step(1 / 60, { aim: true, fire: true }); run(s, 4); assert.equal(v.hp, hp); }
  assert.ok(v.dead && s.score >= 500); assert.equal(s.mission.step.id, 'armor');
});
test('the pilot waits to be freed, then follows, and the landing zone needs him', () => {
  const s = quiet({ op: 'pass', step: 3 }), h = s.pilot; assert.ok(h.held && !s.foes('kar').includes(h)); const q = new Sim({ op: 'pass', step: 5, rnd: seeded() }), at = q.mission.step.at; q.soldiers = [q.pilot]; q.vehicles = []; assert.ok(!q.pilot.held); q.pilot.pos = { x: 150, y: 0, z: -12 }; q.player.pos = { x: at.x, y: 0, z: at.z }; assert.ok(q.arrived() && !q.near()); q.mission.update = () => []; run(q, 14); assert.ok(q.near(), JSON.stringify(q.pilot.pos));
});
test('leaving the landing zone stops the clock', () => { const m = new Mission(OPS.pass.steps, 6); m.update(5, { near: true }); m.update(20, { near: false }); assert.equal(m.left, 55); });
test('routes never pass through a wall', () => {
  for (const op of Object.values(OPS)) { const boxes = op.build(), nav = new Nav(boxes, op), low = boxes.filter((b) => !b.loose && !b.door && b.y0 < .5 && b.y1 > 1.6); for (let i = 0; i < nav.blocked.length; i++) if (!nav.blocked[i]) for (const k of [i + 1, i + nav.W]) if (k < nav.blocked.length && !nav.blocked[k] && k % nav.W) { const a = nav.center(i), b = nav.center(k); assert.ok(clearLine(low, { ...a, y: 1 }, { ...b, y: 1 }), `${op.id} ${JSON.stringify(a)}`); } }
});
test('drones dive, hurt, and can be shot down', () => {
  const s = quiet({ op: 'site' }), p = s.player; s.soldiers = []; p.pos = { x: 40, y: 0, z: 0 }; s.spawn(70, 0, 'drone'); run(s, 14); assert.equal(s.drones.length, 0); assert.ok(p.vitals.hp < 100 || p.vitals.since < 14, 'drone never reached the player');
  s.spawn(52, 0, 'drone'); const q = s.drones[0]; q.update = () => {}; q.pos.y = 2; const e = p.eye, x = q.pos.x - e.x, y = q.pos.y - e.y; p.yaw = Math.atan2(q.pos.z - e.z, x); p.pitch = Math.atan2(y, x); p.recover = 0; run(s, .8, () => ({ aim: true })); s.step(1 / 60, { aim: true, fire: true }); run(s, .3, () => ({ aim: true })); assert.ok(q.dead); assert.equal(s.score, 75);
});
test('flak guns fall to a held laser, and the bunker stays shut until it is breached', () => {
  const s = new Sim({ op: 'site', step: 1, rnd: seeded() }), q = s.mission.step, p = s.player, gun = s.boxes.find((b) => b.strike === 'a'); s.soldiers = []; p.vitals.max = p.vitals.hp = 1e9; p.pos = { x: q.spot.x, y: 0, z: q.spot.z }; const e = p.eye, x = q.at.x - e.x, z = q.at.z - e.z; p.yaw = Math.atan2(z, x); p.pitch = Math.atan2(q.at.y - e.y, Math.hypot(x, z)); assert.ok(s.painting()); run(s, 2.7, () => ({ use: true })); assert.equal(s.mission.step.id, 'south'); assert.ok(!gun.hit); run(s, 3.5); assert.ok(gun.hit); p.yaw += .3; assert.ok(!s.painting());
  const b = new Sim({ op: 'site', step: 3, rnd: seeded() }), door = b.boxes.find((o) => o.door === 'front'); b.soldiers = []; b.mission.update = () => []; b.player.pos = { x: 116, y: 0, z: 0 }; b.player.yaw = 0; run(b, 2, () => ({ y: 1 })); assert.ok(b.player.pos.x < 120 && !door.gone); b.open(door); run(b, 2, () => ({ y: 1 })); assert.ok(b.player.pos.x > 121);
});
test('the launch happens if the clock runs out', () => { const m = new Mission(OPS.site.steps, 4); m.update(149, {}); assert.ok(!m.over); m.update(2, {}); assert.equal(m.state, 'lost'); });
test('buckshot drops a man up close and fades with distance', () => { for (const [d, dead] of [[7, true], [60, false]]) { const s = quiet({ op: 'site' }), foe = s.soldiers.find((q) => q.team === 'kar'), p = s.player; s.soldiers = [foe]; foe.update = () => {}; foe.pos = { x: 4, y: 0, z: -30 }; p.pos = { x: 4, y: 0, z: -30 + d }; p.yaw = -Math.PI / 2; p.pitch = -Math.atan2(.4, d); s.step(1 / 60, { weapon: 1 }); run(s, 1, () => ({ aim: true })); s.step(1 / 60, { aim: true, fire: true }); run(s, .4); assert.equal(foe.dead, dead, `${d} m`); assert.equal(s.stats.shots, 1); } });
test('difficulty changes how many rockets a BTR takes and how many reinforcements come', () => {
  for (const [difficulty, hits, men] of [['recruit', 2, 2], ['regular', 2, 3], ['veteran', 3, 3]]) { const s = new Sim({ op: 'pass', step: 4, difficulty, rnd: seeded() }), v = s.vehicles[0]; let n = 0; while (!v.dead) { v.damage(40, true); n++; } assert.equal(n, hits, difficulty); assert.equal(s.crew(3), men, difficulty); }
});
test('the BTR cannon fires at where you stood when it locked on', () => {
  const s = quiet({ op: 'pass', step: 4 }), v = s.vehicles[0], p = s.player; s.soldiers = [s.pilot]; v.drive = () => {}; v.pos.x = 180; v.place(); p.pos = { x: 150, y: 0, z: 0 }; p.vitals.max = p.vitals.hp = 1e9; let mark = null, aimed = null; const shoot = v.shoot.bind(v); v.shoot = (spec, at, ...r) => { if (spec.id === 'cannon') aimed ||= { ...at }; shoot(spec, at, ...r); };
  for (let t = 0; t < 30 && !aimed; t += 1 / 60) { s.step(1 / 60, mark ? { x: 1 } : {}); if (s.drain().some((e) => e.type === 'lock')) mark = { ...p.pos }; } assert.ok(aimed && Math.hypot(aimed.x - mark.x, aimed.z - mark.z) < .2); assert.ok(Math.hypot(p.pos.x - aimed.x, p.pos.z - aimed.z) > 3);
});
test('a knife takes down a drone', () => { const s = quiet({ op: 'site' }), p = s.player; s.soldiers = []; s.spawn(p.pos.x + 1, p.pos.z, 'drone'); const q = s.drones[0]; q.update = () => {}; q.pos.y = 1.6; p.yaw = 0; s.step(1 / 60, { melee: true }); assert.ok(q.dead); assert.equal(s.score, 75); });
