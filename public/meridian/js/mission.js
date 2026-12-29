// Objectives and health rules. An operation is a list of steps; see ops.js.
export const REST = 12;
export class Mission {
  constructor(steps, index = 0) { this.steps = steps; this.index = index; this.state = 'play'; this.enter(); }
  enter() { const s = this.step; this.done = 0; this.time = 0; this.sent = 0; this.left = s.seconds && s.kind === 'hold' ? s.seconds : s.limit || 0; this.rest = 5; this.wave = 0; }
  get step() { return this.steps[this.index]; }
  get phase() { return this.state === 'play' ? this.step.id : this.state; }
  get over() { return this.state !== 'play'; }
  /** s: { dead, near, use, alive }. Returns waves to send now: scripted ones, or { n } in endless mode. */
  update(dt, s) {
    if (this.over) return [];
    const q = this.step, out = []; if (s.dead) { this.state = 'lost'; return out; }
    this.time += dt; while (q.waves && this.sent < q.waves.length && this.time >= q.waves[this.sent].t) out.push(q.waves[this.sent++]);
    if (this.left) this.left = Math.max(0, this.left - (q.kind === 'hold' && q.r && !s.near ? 0 : dt)); // leaving the ground you hold stops the clock
    let next = false;
    if (q.kind === 'clear') next = !s.alive; else if (q.kind === 'destroy') next = !s.armor; else if (q.kind === 'paint') { this.done = s.paint && s.use ? this.done + dt : 0; next = this.done >= q.seconds; } else if (q.kind === 'use') { this.done = s.near && s.use ? this.done + dt : 0; next = this.done >= q.seconds; }
    else if (q.kind === 'hold') next = !this.left; else if (q.kind === 'reach') next = s.near;
    else if (q.kind === 'endless') { if (s.alive) this.rest = REST; else if ((this.rest -= dt) <= 0) { this.rest = REST; out.push({ n: ++this.wave }); } }
    if (!next && q.limit && !this.left) { this.state = 'lost'; return out; }
    if (next) { if (this.index === this.steps.length - 1) this.state = 'won'; else { this.index++; this.enter(); } }
    return out;
  }
}
/** The crowd for one endless wave: more of them each time, with heavier weapons mixed in. */
export const crowd = (n) => Array.from({ length: Math.min(18, 3 + n) }, (_, i) => (n > 1 && i % 5 === 3 ? 'pkp' : n > 2 && i % 7 === 5 ? 'svd' : 'ak12'));

export class Vitals {
  constructor(max = 100, delay = Infinity, rate = 0) { this.max = this.hp = max; this.delay = delay; this.rate = rate; this.since = 99; }
  get dead() { return this.hp <= 0; }
  hit(n) { this.hp = Math.max(0, this.hp - n); this.since = 0; }
  update(dt) { this.since += dt; if (!this.dead && this.since > this.delay) this.hp = Math.min(this.max, this.hp + this.rate * dt); }
}
