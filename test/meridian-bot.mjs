// A simple bot that plays through using the same controls as a person. Each game runs in its own worker.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { EXIT, Nav, RADAR, buildLayout } from '../public/meridian/js/layout.js';
import { Sim } from '../public/meridian/js/sim.js';

export const seeded = (s = 7) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const run = (sim, seconds, input = () => ({})) => { for (let t = 0; t < seconds && !sim.mission.over; t += 1 / 60) { sim.step(1 / 60, input(sim, t)); sim.drain(); } return sim; };
const nav = new Nav(buildLayout());
export function bot(sim) {
  const p = sim.player, phase = sim.mission.phase, eye = p.eye; let best = null, bd = 90; const d = (o) => Math.hypot(o.pos.x - eye.x, o.pos.z - eye.z); for (const f of sim.foes('us')) if (d(f) < bd && sim.clear(eye, f.eye)) { best = f; bd = d(f); }
  const i = { turn: 0, look: 0 }, face = (x, y, z) => { const a = Math.atan2(z - eye.z, x - eye.x) - p.yaw, t = Math.atan2(Math.sin(a), Math.cos(a)); i.turn = Math.max(-.12, Math.min(.12, t)); i.look = Math.max(-.1, Math.min(.1, Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z)) - p.pitch)); return Math.abs(t); };
  if (best) { const off = face(best.pos.x, best.eye.y - .25, best.pos.z); i.aim = true; i.fire = off < .03 && sim.time % .5 < .3; if (p.vitals.hp < 45) i.x = Math.sin(sim.time * 2); return i; }
  if (p.vitals.hp < 90 && !p.arms.reloading) return i;
  const near = sim.foes('us').filter((f) => phase === 'clear' ? f.checkpoint : phase === 'defend').sort((a, b) => d(a) - d(b))[0]; let g = phase === 'plant' ? { x: RADAR.x - 3.5, z: RADAR.z } : phase === 'extract' ? EXIT : phase === 'clear' && near ? near.pos : sim.mission.left < 12 ? { x: 104, z: -6 } : { x: 110, z: 8 }; if (Math.hypot(g.x - eye.x, g.z - eye.z) < 1) { i.use = phase === 'plant'; return i; }
  const path = nav.path(eye.x, eye.z, g.x, g.z); let k = Math.min(1, path.length - 1); while (k + 1 < path.length && nav.straight(eye, path[k + 1])) k++; const w = path[k] || g; if (face(w.x, eye.y, w.z) < .5) i.y = 1; if (p.arms.gun.loaded < 12) i.reload = true; return i;
}
if (!isMainThread && workerData?.seed) {
  const s = run(new Sim({ difficulty: 'recruit', rnd: seeded(workerData.seed) }), 600, bot), m = s.mission;
  parentPort.postMessage({ phase: m.phase, failedAt: m.failedAt, time: Math.round(s.time), kills: s.stats.kills });
}
