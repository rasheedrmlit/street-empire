// The surf school: eight short lessons, each finished by doing the move. No drawing in here, so it can be tested.
const TURNS = new Set(['Cutback', 'Snap', 'Roundhouse cutback', 'Off the lip', 'Carve']);
/** key names what lights up. kb and tc are the words for keyboard and touch. need(r, i, m, dt) adds up progress 0..1; ev sees ride events. */
export const LESSONS = [
  { id: 'paddle', title: 'Paddle', keys: ['drive'], kb: 'Hold W to paddle. Match the speed of the wave before it reaches you.', tc: 'Hold Paddle. Match the speed of the wave before it reaches you.', at: ['wait'], need: (r) => r.pw / r.need },
  { id: 'stand', title: 'Stand up', keys: ['jump'], kb: 'Keep paddling. When the wave lifts you, press Space.', tc: 'Keep paddling. When the wave lifts you, tap Stand.', at: ['wait', 'caught', 'ride'], need: (r) => (r.phase === 'ride' ? 1 : 0) },
  { id: 'climb', title: 'Climb and drop', keys: ['up', 'down'], kb: 'Press {up} to climb near the top, then {down} to drop back down.', tc: 'Push the pad {up} to climb near the top, then {down} to drop.', at: ['ride'], need: (r, i, m) => { if (r.f > 0.62) m.hi = 1; if (m.hi && r.f < 0.34) m.lo = 1; return m.lo ? 1 : m.hi ? 0.5 + 0.45 * Math.min(1, Math.max(0, (0.62 - r.f) / 0.28)) : Math.min(0.5, Math.max(0, r.f) * 0.8); } },
  { id: 'pump', title: 'Pump for speed', keys: ['drive'], kb: 'Hold W to pump. Speed is what every other move is made of.', tc: 'Hold Pump. Speed is what every other move is made of.', at: ['ride'], need: (r, i, m, dt) => (m.s = (m.s || 0) + (i.drive ? dt : 0)) / 1.4 },
  { id: 'turn', title: 'Turn off the top', keys: ['up', 'down'], kb: 'Climb with {up}. Near the lip, hold {down} hard and swing back down.', tc: 'Climb {up}. Near the lip, push hard {down} and swing back down.', at: ['ride'], ev: (e) => e.type === 'trick' && TURNS.has(e.name), need: () => 0 },
  { id: 'stall', title: 'Stall', keys: ['stall'], kb: 'Hold S to slow down. On a hollow wave this lets the barrel catch you.', tc: 'Hold Stall to slow down. On a hollow wave this lets the barrel catch you.', at: ['ride'], need: (r, i, m, dt) => (m.s = (m.s || 0) + (i.stall ? dt : 0)) / 1.2 },
  { id: 'air', title: 'Take off', keys: ['up', 'jump'], kb: 'Climb fast with {up}. As you reach the lip, press Space.', tc: 'Climb fast {up}. As you reach the lip, tap Air.', at: ['ride', 'air'], ev: (e) => e.type === 'land', need: (r) => (r.phase === 'air' ? 0.7 : 0) },
  { id: 'finish', title: 'Kick out', keys: ['up'], kb: 'Hold {up} and ride up over the back of the wave. That ends a ride with style.', tc: 'Hold {up} and ride up over the back of the wave to finish.', at: ['ride', 'out'], need: (r) => (r.phase === 'out' ? 1 : 0) }
];
export class School {
  constructor(from = 0) { this.i = from; this.start(); }
  get now() { return LESSONS[this.i]; } get over() { return this.i >= LESSONS.length; }
  start() { this.memo = {}; this.p = 0; this.fresh = 0; this.tried = false; this.hold = 0; }
  text(touch, dir) { const l = this.now, wall = dir > 0 ? (touch ? 'left' : 'A') : (touch ? 'right' : 'D'), sand = dir > 0 ? (touch ? 'right' : 'D') : (touch ? 'left' : 'A'); return (touch ? l.tc : l.kb).replaceAll('{up}', wall).replaceAll('{down}', sand); }
  /** Which control to light up: l, r, drive, stall or jump. */
  keys(dir) { return this.over ? [] : this.now.keys.map((k) => (k === 'up' ? (dir > 0 ? 'l' : 'r') : k === 'down' ? (dir > 0 ? 'r' : 'l') : k)); }
  /** Time runs slowly until you try the control, so there is a moment to read. */
  get pace() { return this.over ? 0.5 : !this.tried && this.fresh < 6 && this.now.id !== 'paddle' ? 0.22 : 0.72; }
  /** Returns 'done' the moment a lesson is finished. real is wall-clock time, dt is game time. */
  step(ride, inp, dt, real, events) {
    if (this.over) return null; const l = this.now; this.fresh += real; const k = this.keys(ride.wave.dir); if (k.some((q) => (q === 'l' ? inp.steer < -0.3 : q === 'r' ? inp.steer > 0.3 : inp[q]))) this.tried = true;
    if (!l.at.includes(ride.phase) && !events.length) return null; if (l.ev && events.some(l.ev)) this.p = 1; else this.p = Math.max(this.p, Math.min(1, l.need(ride, inp, this.memo, dt))); if (this.p >= 1) { this.i++; this.start(); return 'done'; } return null;
  }
  /** A patient wave: it never outruns the learner, and balance never runs out. */
  static ease(ride, id) { const near = id === 'finish' ? 4 : id === 'air' ? 1.5 : 2.4; ride.balance = Math.max(ride.balance, 0.6); if (ride.phase !== 'ride' && ride.phase !== 'air') return; const w = ride.wave, q = ride.q; if (ride.rideT > 1.2) { if (q < near) w.peel += Math.max(-0.08 * ride.H, ride.S - near * ride.H - w.peel); if (q > 6) w.peel = ride.S - 6 * ride.H; } }
}
