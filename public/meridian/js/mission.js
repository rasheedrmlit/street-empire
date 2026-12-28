// Objectives and health rules.
export const PLANT_SECONDS = 4, DEFEND_SECONDS = 90, WAVES = 3, WAVE_GAP = 28;
export const PHASES = ['clear', 'plant', 'defend', 'extract', 'won'];

export class Mission {
  constructor(phase = 'clear') { this.phase = phase; this.plant = 0; this.left = DEFEND_SECONDS; this.waves = phase === 'extract' ? WAVES : 0; }
  get over() { return this.phase === 'won' || this.phase === 'lost'; }
  /** Returns the number of a counterattack wave to send now, or -1. */
  update(dt, s) {
    if (this.over) return -1;
    if (s.dead) { this.failedAt = this.phase; this.phase = 'lost'; return -1; }
    if (this.phase === 'clear') { if (!s.checkpointAlive) this.phase = 'plant'; }
    else if (this.phase === 'plant') { this.plant = s.nearRadar && s.use ? this.plant + dt : 0; if (this.plant >= PLANT_SECONDS) this.phase = 'defend'; }
    else if (this.phase === 'defend') {
      this.left = Math.max(0, this.left - dt);
      if (this.waves < WAVES && DEFEND_SECONDS - this.left >= this.waves * WAVE_GAP) return this.waves++;
      if (!this.left) this.phase = 'extract';
    } else if (this.phase === 'extract' && s.atExit) this.phase = 'won';
    return -1;
  }
}

export class Vitals {
  constructor(max = 100, delay = Infinity, rate = 0) { this.max = this.hp = max; this.delay = delay; this.rate = rate; this.since = 99; }
  get dead() { return this.hp <= 0; }
  hit(n) { this.hp = Math.max(0, this.hp - n); this.since = 0; }
  update(dt) { this.since += dt; if (!this.dead && this.since > this.delay) this.hp = Math.min(this.max, this.hp + this.rate * dt); }
}
