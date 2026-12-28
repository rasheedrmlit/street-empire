// Magazines, rate of fire and reloading, shared by everyone who carries a weapon.
import { WEAPONS } from './weapons.js';
export class Arms {
  constructor(ids) { this.guns = ids.map((id) => ({ id, spec: WEAPONS[id], loaded: WEAPONS[id].mag, reserve: WEAPONS[id].reserve })); this.index = 0; this.trigger = false; this.cool = 0; this.reloading = 0; this.raise = 0; }
  get gun() { return this.guns[this.index]; }
  get spec() { return this.gun.spec; }
  equip(i) { if (i === this.index || !this.guns[i]) return false; this.index = i; this.reloading = 0; this.trigger = false; this.cool = this.raise = .45; return true; }
  reload() { const g = this.gun; if (this.reloading > 0 || g.reserve <= 0 || g.loaded >= g.spec.mag) return false; this.reloading = g.spec.reload; return true; }
  /** Calls shoot() once per round due, which can be more than once per frame. Returns true when a reload starts. */
  update(dt, shoot) {
    this.cool -= dt; this.raise = Math.max(0, this.raise - dt); const g = this.gun, s = g.spec;
    if (this.reloading > 0 && (this.reloading -= dt) <= 0) { const n = Math.min(s.mag - g.loaded, g.reserve); g.loaded += n; g.reserve -= n; this.reloading = 0; }
    while (this.trigger && this.cool <= 0 && !this.reloading && g.loaded > 0) { g.loaded--; this.cool += 60 / s.rpm; if (!s.auto) this.trigger = false; shoot(s); }
    this.cool = Math.max(0, this.cool); return !g.loaded && this.reload();
  }
}
