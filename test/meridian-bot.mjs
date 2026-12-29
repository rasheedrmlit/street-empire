// A simple bot that plays through using the same controls as a person. Each game runs in its own worker.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Sim } from '../public/meridian/js/sim.js';

export const seeded = (s = 7) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const run = (sim, seconds, input = () => ({})) => { for (let t = 0; t < seconds && !sim.mission.over; t += 1 / 60) { sim.step(1 / 60, input(sim, t)); sim.drain(); } return sim; };
export function bot(sim) {
  const p = sim.player, nav = sim.nav, m = sim.mission, q = m.step, eye = p.eye; let best = null, bd = 90; const d = (o) => Math.hypot(o.pos.x - eye.x, o.pos.z - eye.z); for (const f of sim.foes('us')) if (d(f) < bd && sim.clear(eye, f.eye)) { best = f; bd = d(f); }
  const i = { turn: 0, look: 0 }, face = (x, y, z) => { const a = Math.atan2(z - eye.z, x - eye.x) - p.yaw, t = Math.atan2(Math.sin(a), Math.cos(a)); i.turn = Math.max(-.12, Math.min(.12, t)); i.look = Math.max(-.1, Math.min(.1, Math.atan2(y - eye.y, Math.hypot(x - eye.x, z - eye.z)) - p.pitch)); return Math.abs(t); };
  const frag = sim.grenades.find((g) => g.foe && Math.hypot(g.p.x - eye.x, g.p.z - eye.z) < 9); if (frag) { face(eye.x * 2 - frag.p.x, eye.y, eye.z * 2 - frag.p.z); i.y = 1; i.sprint = true; return i; }
  const tank = sim.vehicles.find((v) => !v.dead), rocket = p.arms.guns.findIndex((g) => g.id === 'at4'), tube = p.arms.guns[rocket];
  if (tank && tube && bd > 15 && tube.loaded + tube.reserve > 0 && Math.hypot(tank.pos.x - eye.x, tank.pos.z - eye.z) < 60) { const T = { x: tank.pos.x, y: 1.3, z: tank.pos.z }; tank.box.gone = true; const open = sim.clear(eye, T); tank.box.gone = false; if (open) { if (p.arms.index !== rocket) { i.weapon = rocket; return i; } const off = face(T.x, T.y, T.z); i.aim = true; i.fire = off < .02 && p.aim > .9 && sim.time % .5 < .3; if (p.arms.reloading) i.x = Math.sin(sim.time * 2); return i; } }
  if (tank && tube && !tube.loaded && tube.reserve && bd > 30) { if (p.arms.index !== rocket) i.weapon = rocket; return i; } if (p.arms.index === rocket) { i.weapon = 0; return i; }
  const rushed = q.limit && m.left < 45;
  if (best && !(rushed && bd > 25)) { const off = face(best.pos.x, best.eye.y - .25, best.pos.z); i.aim = true; i.fire = off < .03 && sim.time % .5 < .3; if (bd < 2) i.melee = true; if (p.vitals.hp < 45) i.x = Math.sin(sim.time * 2); return i; }
  if (p.vitals.hp < 90 && !p.arms.reloading && !rushed) return i;
  if (p.arms.gun.loaded + p.arms.gun.reserve === 0) i.weapon = (p.arms.index + 1) % p.arms.guns.length;
  const near = sim.foes('us').filter((f) => q.kind === 'clear' ? f.group === q.group : q.kind === 'hold' || q.kind === 'endless').sort((a, b) => d(a) - d(b))[0], home = q.start || q.at || sim.op.endless.start;
  let g = q.kind === 'use' ? q.at : q.kind === 'reach' ? q.at : q.kind === 'clear' && near ? near.pos : q.warn && m.left < 12 ? { x: 104, z: -6 } : q.kind === 'paint' ? q.spot : tank ? tube && !tube.loaded && !tube.reserve ? sim.boxes.filter((b) => b.ammo).sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z))[0] : { x: Math.max(120, tank.pos.x - 25), z: 6 } : home; if (tank && sim.usable() === 'ammo') { i.use = true; return i; } const c = nav.center(nav.open(g.x, g.z)); if (q.kind === 'use' && sim.near() || Math.hypot(c.x - eye.x, c.z - eye.z) < 1) { if (q.kind === 'paint') { face(q.at.x, q.at.y, q.at.z); i.use = sim.painting(); return i; } i.use = q.kind === 'use'; if (q.kind === 'endless' && near) face(near.pos.x, 1.4, near.pos.z); return i; }
  const path = nav.path(eye.x, eye.z, c.x, c.z); let k = Math.min(1, path.length - 1); while (k + 1 < path.length && nav.straight(eye, path[k + 1])) k++; const w = path[k] || c; if (face(w.x, eye.y, w.z) < .5) { i.y = 1; i.sprint = !!rushed; } if (p.arms.gun.loaded < 12) i.reload = true; return i;
}
if (!isMainThread && workerData?.seed) {
  const { seed, op, endless } = workerData, s = run(new Sim({ op, endless, difficulty: 'recruit', rnd: seeded(seed) }), endless ? 240 : 500, bot), m = s.mission;
  parentPort.postMessage({ op, end: m.over ? m.state : 'time', step: m.step.id, wave: m.wave, time: Math.round(s.time), kills: s.stats.kills, score: s.score, at: [Math.round(s.player.pos.x), Math.round(s.player.pos.z)] });
}
