import test from 'node:test';
import assert from 'node:assert/strict';
import { Wave } from '../public/surf/js/wave.js';
import { Ride, NONE, pilot, scoreOf } from '../public/surf/js/ride.js';
import { SPOTS, BOARDS, SURFERS, WEATHER } from '../public/surf/js/data.js';
import { REST, KEYS, mirror, POSES } from '../public/surf/js/surfer.js';
import { rng } from '../public/surf/js/noise.js';
import { LESSONS, School } from '../public/surf/js/lessons.js';
import * as C from '../public/surf/js/career.js';
import { Surfer } from '../public/surf/js/surfer.js';
import { Spray } from '../public/surf/js/spray.js';

const best = (h) => BOARDS.reduce((a, b) => { const d = (q) => Math.max(0, q.best[0] - h, h - q.best[1]); return d(b) < d(a) ? b : a; });
function run(spot, board, seed, input = pilot, weather = WEATHER[0], sec = 70) { const r = new Ride(new Wave(), spot, board, SURFERS[seed % 5], weather, rng(seed)); let t = 0; for (; t < sec && r.phase !== 'done'; t += 1 / 60) { r.step(1 / 60, input(r)); for (const k of ['S', 'f', 'phi', 'V', 'balance', 'pts']) assert.ok(Number.isFinite(r[k]), `${spot.id} ${k} at ${t}`); } r.time = t; return r; }

test('a steady surfer can ride every break on a sensible board', () => {
  for (const s of SPOTS) { let up = 0, long = 0, sum = 0; const why = {}; for (let i = 1; i <= 12; i++) { const r = run(s, best(s.h), i); assert.equal(r.phase, 'done'); up += r.rideT > 0; long += r.rideT > 10; sum += r.score; why[r.title] = (why[r.title] || 0) + 1; } console.log(s.id.padEnd(10), best(s.h).id.padEnd(6), 'stood', up, 'past 10s', long, 'avg', (sum / 12).toFixed(1), JSON.stringify(why)); assert.equal(up, 12, s.id); assert.ok(long >= 7, `${s.id}: ${long} of 12 rides lasted ten seconds`); }
});
test('doing nothing misses the wave, and standing up late goes over the falls', () => {
  const idle = run(SPOTS[0], BOARDS[0], 1, () => ({ steer: 0 })); assert.equal(idle.why, 'missed'); assert.equal(idle.pts, 0);
  const late = run(SPOTS[0], BOARDS[2], 1, () => ({ steer: 0, drive: true })); assert.equal(late.title, 'Over the falls');
});
test('hands off after standing up still trims for a while', () => { for (const s of SPOTS) { const r = run(s, best(s.h), 3, (r) => (r.phase === 'ride' ? { steer: 0 } : pilot(r))); assert.ok(r.rideT > 5, `${s.id} ${r.rideT}`); } });
test('a longboard catches waves with less paddling than a shortboard, and turns slower', () => { const w = (b) => new Ride(new Wave(), SPOTS[0], b, SURFERS[0], WEATHER[0]); assert.ok(w(BOARDS[2]).need < w(BOARDS[0]).need); assert.ok(BOARDS[2].turn < BOARDS[0].turn); });
test('hollow waves throw over the surfer, soft ones do not', () => {
  const lip = (id) => { const w = new Wave(), s = SPOTS.find((x) => x.id === id); w.set(s); w.mature = 6; let reach = -9; for (let i = 0; i < 40; i++) { const u = 0.4 + i / 40 * 0.3, p = w.at(0.5 * s.h, u); if (p.y > 0.55 * s.h) reach = Math.max(reach, p.z / s.h); } const mid = w.at(0.5 * s.h, w.uOf(0.5 * s.h, 0.45)); return reach - mid.z / s.h; };
  assert.ok(lip('pipeline') > 0.25, `pipeline ${lip('pipeline')}`); assert.ok(lip('waikiki') < 0.15, `waikiki ${lip('waikiki')}`);
});
test('water distance is monotonic, so foam trails stay on the wave', () => { const w = new Wave(); for (const s of SPOTS) { w.set(s); w.mature = 6; for (const d of [-3, 0, 1, 4]) for (let i = 1; i < 60; i++) assert.ok(w.at(d * s.h, i / 60).m >= w.at(d * s.h, (i - 1) / 60).m - 1e-6); } });
test('scores run from 0 toward 10', () => { assert.equal(scoreOf(0), 0); assert.ok(scoreOf(3000) > 5 && scoreOf(1e5) <= 10); });
test('poses are complete and goofy mirrors back to regular', () => { for (const [n, f] of Object.entries(POSES)) { const p = f({ t: 1.3 }); for (const k of KEYS) assert.ok(Number.isFinite(p[k]), `${n}.${k}`); assert.equal(Object.keys(p).length, Object.keys(REST).length, n); const q = mirror(mirror(p)); for (const k of KEYS) assert.ok(Math.abs(q[k] - p[k]) < 1e-9, `${n}.${k}`); } });

test('pressing stand the instant the wave picks you up still counts', () => {
  const w = new Wave(), spot = SPOTS[1]; w.set(spot); const r = new Ride(w, spot, BOARDS[0], SURFERS[0], WEATHER[0], () => 0.5);
  for (let i = 0; i < 60 * 30 && r.phase === 'wait'; i++) r.step(1 / 60, { ...NONE, drive: true });
  assert.equal(r.phase, 'caught'); r.step(1 / 60, { ...NONE, jump: true }); for (let i = 0; i < 12; i++) r.step(1 / 60, NONE); assert.equal(r.phase, 'ride');
});

test('a clock that steps backwards never asks for a negative amount of spray', () => {
  // A negative count would make the emitters' countdown loops run for ever and freeze the page
  const s = { acc: {} }; for (const dt of [-0.02, -0.5, 0, 0.016, NaN]) { const n = Spray.prototype.rate.call(s, 'x', 110, dt); assert.ok(Number.isInteger(n) && n >= 0, `${n} for ${dt}`); }
});

// ---- Movement ------------------------------------------------------------------------------
test('arm strokes and riding poses never jump from one frame to the next', () => {
  for (const [f, lim] of [[(t) => POSES.paddle({ phase: t * 1.1, effort: 1 }), 0.14], [(t) => POSES.ride({ t, crouch: 0.5, lean: Math.sin(t * 2), wind: Math.sin(t * 2), rough: 1 }), 0.05]]) for (let i = 1; i < 400; i++) { const a = f((i - 1) / 60), b = f(i / 60); for (const k of KEYS) if (/^[lr]h[xyz]$/.test(k)) assert.ok(Math.abs(a[k] - b[k]) < lim, `${k} moved ${Math.abs(a[k] - b[k]).toFixed(3)}`); }
});
test('limbs stay defined when they point straight along their bend direction', async () => {
  const { Vector3: V } = await import('three'); const two = (t, p) => Surfer.prototype.two.call({ soft: {}, dt: 0.016 }, new V(), t, [0.4, 0.4], p); let old = null; for (let i = -40; i <= 40; i++) { const r = two(new V(i * 0.002, -0.6, 0.02), new V(0, -1, 0.05)); for (const v of r) assert.ok(Math.abs(v.length() - 1) < 1e-6); if (old) r.forEach((v, k) => assert.ok(v.angleTo(old[k]) < 0.3, `joint ${k} spun`)); old = r; }
});

// ---- Lessons -------------------------------------------------------------------------------
const learner = (id, r) => { const d = r.wave.dir, up = -d, o = { ...NONE }; if (id === 'paddle') o.drive = true; if (id === 'stand') { o.drive = true; o.jump = r.phase === 'caught'; } if (id === 'climb') o.steer = r.lsn.memo.hi ? -up : r.phi < 0.8 ? up : 0; if (id === 'pump') o.drive = true; if (id === 'turn') { if (r.f > 0.62) r.top2 = true; if (r.f < 0.3) r.top2 = false; o.steer = r.top2 ? -up : r.phi < 1 ? up : 0; } if (id === 'stall') o.stall = true; if (id === 'air') { o.steer = r.phase === 'ride' && r.phi < 1 ? up : 0; o.jump = r.f > 0.8 && r.phi > 0.3; } if (id === 'finish') o.steer = r.phi < 1.1 ? up : 0; return o; };
test('every lesson can be finished by doing what it says', () => {
  for (const seed of [1, 2, 3]) { const L = new School(), left = new Set(LESSONS.map((l) => l.id)); let t = 0, rides = 0, r = null; while (!L.over && t < 200) { if (!r || r.phase === 'done') { r = new Ride(new Wave(), { ...SPOTS[0], len: 80 }, BOARDS[1], SURFERS[seed], WEATHER[0], rng(seed + rides)); r.lsn = L; rides++; } const id = L.now.id, i = L.i > 1 && /wait|caught/.test(r.phase) ? pilot(r) : learner(id, r); School.ease(r, id); r.step(1 / 60, i); if (L.step(r, i, 1 / 60, 1 / 60, r.events.splice(0)) === 'done') left.delete(id); t += 1 / 60; } assert.equal(left.size, 0, `seed ${seed} stuck on ${[...left]} after ${rides} rides`); assert.ok(t < 75, `took ${t.toFixed(0)} s`); }
});
test('lessons name the right keys whichever way the wave breaks', () => { const L = new School(2); assert.match(L.text(false, 1), /Press A to climb/); assert.match(L.text(false, -1), /Press D to climb/); assert.match(L.text(true, 1), /left to climb/); for (const l of LESSONS) assert.ok(l.kb && l.tc && l.need); });

// ---- Career --------------------------------------------------------------------------------
function play(seed, talent, seasons = 3) {
  const c = C.newCareer(SURFERS[0], seed), r = rng(seed + 5), out = []; let safety = 0; while (c.season <= seasons && safety++ < 200) {
    for (const s of C.offers(c)) if (!c.deals.some((d) => C.SPONSORS.find((x) => x.id === d.id).cat === s.cat)) C.sign(c, s.id); while (c.sp) { const k = C.SKILLS.map((s) => s.id).sort((a, b) => c.skills[a] - c.skills[b])[0]; if (!C.train(c, k, 'point')) break; } if (c.cash > 6000) { const k = C.SKILLS.map((s) => s.id).sort((a, b) => c.skills[a] - c.skills[b])[0]; C.train(c, k, 'coach'); } if (c.fans > 80000) C.buy(c, 'gun');
    const open = C.stops(c).filter((e) => !C.barred(c, e)); assert.ok(open.length, 'there is always an event to enter'); const e = open.at(-1), avg = C.SKILLS.reduce((a, s) => a + C.skill(c, s.id), 0) / 5; assert.ok(C.enter(c, e)); let res; do { res = C.wave(c, Math.max(0, Math.min(10, talent + avg * 0.22 + (r() - 0.5) * 3)), { counts: { Cutback: 2, Air: r() > 0.8 ? 1 : 0 }, tube: r() * 1.5 }); } while (!res.over); out.push(`${e.tier}:${res.place}`); assert.ok(c.cash >= 0 && Number.isFinite(c.cash + c.fans)); JSON.parse(JSON.stringify(c)); if (res.season) out.push(`[S${res.season.season} rank ${res.season.rank} ${C.money(c.cash)} ${C.fansText(c.fans)} L${c.level}]`);
  } return { c, out };
}
test('a career grows: better surfers climb further, and nobody gets stuck', () => {
  const weak = play(3, 1.5), mid = play(3, 3), strong = play(3, 5.5); if (process.env.SHOW) for (const q of [weak, mid, strong]) console.log(q.out.join(' ')); assert.ok(strong.c.fans > mid.c.fans && mid.c.fans > weak.c.fans); assert.ok(strong.c.wins > 3, `${strong.c.wins} wins`); assert.ok(weak.c.level >= 4); assert.ok(weak.c.fans > 3000, 'even a beginner earns the next tier');
});
test('sponsors pay per event, reward goals and leave when a goal is missed', () => {
  const c = C.newCareer(SURFERS[0], 9), cash = c.cash; assert.ok(C.sign(c, 'brackish')); assert.equal(c.cash, cash + 250); assert.ok(!C.sign(c, 'cormorant'), 'too few followers'); C.enter(c, C.stops(c)[0]); let r; do r = C.wave(c, 9); while (!r.over); assert.ok(r.paid.some((p) => p.text === 'Goal bonus')); assert.equal(c.deals[0].paid, true);
  const d = C.newCareer(SURFERS[1], 9); C.sign(d, 'brackish'); for (let i = 0; i < 3; i++) C.rest(d); assert.equal(d.deals.length, 0); assert.ok(d.passed.includes('brackish'));
});
test('reloading the save gives the same rivals, and the needed score really is enough', () => {
  const c = C.newCareer(SURFERS[2], 77); C.enter(c, C.stops(c)[0]); const copy = JSON.parse(JSON.stringify(c)); assert.deepEqual(copy, c); C.wave(c, 2); C.wave(c, 1.5); const n = C.needed(c); if (n) { const e = JSON.parse(JSON.stringify(c)), seen = C.board(e).filter((q) => !q.me)[1].total; e.event.waves.push(n); assert.ok(C.board(e).find((q) => q.me).total >= seen - 0.11); }
});
test('training costs what it says and stops at ten', () => { const c = C.newCareer(SURFERS[0], 4); c.cash = 1e6; for (let i = 0; i < 12; i++) C.train(c, 'air', 'coach'); assert.equal(c.skills.air, 10); assert.ok(!C.train(c, 'air', 'coach')); const [s, b] = C.tuned(c, SURFERS[0], BOARDS[0]); assert.ok(b.air > BOARDS[0].air && s.balance < SURFERS[0].balance); });
test('holding up at the lip always takes you over the back', () => { const r = new Ride(new Wave(), SPOTS[0], BOARDS[1], SURFERS[0], WEATHER[0], rng(2)); for (let i = 0; i < 60 * 40 && r.phase !== 'done'; i++) { const go = r.phase === 'ride'; if (go) School.ease(r, 'finish'); r.step(1 / 60, go ? { ...NONE, steer: -r.wave.dir } : pilot(r)); } assert.equal(r.why, 'kick'); assert.ok(r.rideT < 12, `took ${r.rideT}`); });
test('taking off never gives the camera a bad number, from the first frame in the air', () => {
  for (let seed = 1; seed <= 8; seed++) { const r = new Ride(new Wave(), SPOTS[0], BOARDS[1], SURFERS[0], WEATHER[0], rng(seed)); let flew = 0;
    for (let i = 0; i < 60 * 60 && r.phase !== 'done'; i++) { const go = r.phase === 'ride' || r.phase === 'air'; if (go) School.ease(r, 'air'); r.step(1 / 60, go ? { ...NONE, steer: r.phase === 'ride' && r.phi < 1 ? -r.wave.dir : 0, jump: r.f > 0.8 && r.phi > 0.3 } : pilot(r)); if (r.phase === 'air') flew++; for (const k of ['lift', 'spin', 'f', 'phi', 'S', 'V']) assert.ok(Number.isFinite(r[k]), `${k} is ${r[k]} in ${r.phase}`); }
    assert.ok(flew > 10, 'took off'); }
});
