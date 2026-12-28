import test from 'node:test';
import assert from 'node:assert/strict';
import { Wave } from '../public/surf/js/wave.js';
import { Ride, NONE, pilot, scoreOf } from '../public/surf/js/ride.js';
import { SPOTS, BOARDS, SURFERS, WEATHER } from '../public/surf/js/data.js';
import { REST, KEYS, mirror, POSES } from '../public/surf/js/surfer.js';
import { rng } from '../public/surf/js/noise.js';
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
