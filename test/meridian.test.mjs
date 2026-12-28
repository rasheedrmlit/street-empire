import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { damage, fly, penetrate, recoil, ricochets, solveAim } from '../public/meridian/js/ballistics.js';
import { CHECKPOINT, COMPOUND, EXIT, Nav, RADAR, START, buildLayout, clearLine, wave } from '../public/meridian/js/layout.js';
import { Mission, Vitals } from '../public/meridian/js/mission.js';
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

const boxes = buildLayout(), nav = new Nav(boxes);
test('every objective and enemy can be reached on foot', () => {
  const go = (x, z) => nav.path(START.x, START.z, x, z).length; assert.ok(go(RADAR.x - 4, RADAR.z) && go(EXIT.x, EXIT.z) && go(28, 24) && go(70, -14) && go(112, -13));
  for (const [x, z] of [...CHECKPOINT, ...COMPOUND, ...wave(0), ...wave(2)]) assert.ok(!nav.blocked[nav.cell(x, z)] && go(x, z), `spawn ${x},${z}`);
});
test('the player starts out of sight', () => { for (const [x, z] of [...CHECKPOINT, ...COMPOUND]) assert.ok(!clearLine(boxes, { x, y: 1.6, z }, { x: START.x, y: 1.65, z: START.z }), `${x},${z}`); });
test('defenders find cover', () => { const c = nav.cover(50, -6, { x: 30, y: 1.6, z: 0 }, 18); assert.ok(c && c.x > 46); });

test('mission rules', () => {
  const m = new Mission(), s = { checkpointAlive: 4, nearRadar: true, use: true }; m.update(10, s); assert.equal(m.phase, 'clear'); s.checkpointAlive = 0; m.update(.1, s); m.update(3, s); m.update(.1, { ...s, use: false }); assert.equal(m.plant, 0);
  m.update(4, s); assert.equal(m.phase, 'defend'); s.atExit = true; let n = 0; for (let i = 0; i < 890; i++) n += m.update(.1, s) >= 0; assert.equal(n, 3); assert.equal(m.phase, 'defend'); for (let i = 0; i < 20; i++) m.update(.1, s); assert.equal(m.phase, 'won');
  const v = new Vitals(100, 4, 35); v.hit(60); v.update(3); assert.equal(v.hp, 40); for (let i = 0; i < 40; i++) v.update(.1); assert.equal(v.hp, 100); v.hit(500); v.update(9); assert.ok(v.dead);
});

test('walls block the player, crates can be climbed', () => {
  const s = new Sim({ rnd: seeded() }); s.soldiers = []; s.mission.update = () => -1; run(s, 4, () => ({ y: 1 })); assert.ok(s.player.pos.x < 10.5, `stopped at ${s.player.pos.x}`);
  s.player.pos = { x: 18.6, y: 0, z: -7.1 }; s.player.yaw = 0; run(s, 1, (q, t) => ({ y: 1, jump: t < .02 })); assert.ok(s.player.pos.y > .9 || s.player.pos.x > 20.5, `at ${JSON.stringify(s.player.pos)}`);
});
test('stacked crates rest quietly, then fly when a grenade goes off', () => {
  const s = new Sim({ rnd: seeded() }); s.soldiers = []; s.mission.update = () => -1; run(s, 2); for (const l of s.loose) assert.ok(Math.abs(l.body.position.x - l.box.x) < .05 && Math.abs(l.body.position.y - l.box.y - .5) < .06, 'crate drifted');
  s.explode({ x: 65, y: .1, z: 2.2 }, 150, 15, 11, true); run(s, 1); assert.ok(s.loose.some((l) => Math.hypot(l.body.position.x - l.box.x, l.body.position.z - l.box.z) > .5));
});
test('squadmates keep up with the player', () => { const s = new Sim({ rnd: seeded(3) }); s.soldiers = s.soldiers.filter((q) => q.team === 'us'); s.mission.update = () => -1; const go = nav.path(START.x, START.z, 112, -13); run(s, 40, (q, t) => { const w = go[Math.min(go.length - 1, Math.floor(t * 4))]; q.player.pos.x = w.x; q.player.pos.z = w.z; return {}; }); for (const q of s.soldiers) assert.ok(q.far() < 8, `${q.name} is ${q.far().toFixed(0)} m away`); });
test('grenades stay in the world', () => { const s = new Sim({ rnd: seeded() }); s.soldiers = []; s.mission.update = () => -1; for (let k = 0; k < 24; k++) { s.player.pos = { x: 70, y: 0, z: -14 }; s.player.yaw = k; s.player.pitch = (k % 5) * .2 - .3; s.player.frags = 1; s.throwFrag(); for (let i = 0; i < 200; i++) { s.updateGrenades(1 / 60); for (const g of s.grenades) assert.ok(g.p.y > -.02 && g.p.x > 0 && g.p.x < 180, JSON.stringify(g.p)); } s.grenades = []; } });

test('the mission can be finished', async () => {
  const play = (seed) => new Promise((done, fail) => { const w = new Worker(new URL('./meridian-bot.mjs', import.meta.url), { workerData: { seed } }); w.once('message', done); w.once('error', fail); });
  const queue = [1, 2, 3, 4, 5, 6], log = []; await Promise.all([1, 2, 3].map(async () => { while (queue.length) { const seed = queue.shift(); log[seed - 1] = await play(seed); } }));
  assert.ok(log.filter((g) => g.phase === 'won').length >= 2, `bot never wins: ${JSON.stringify(log)}`); console.log(JSON.stringify(log));
});
