// Keyboard and mouse, gamepad and touch. Falls back to an unlocked mouse where the browser refuses to capture it.
import { settings } from './settings.js';
const HOLD = new Set(['up', 'down', 'left', 'right', 'sprint', 'use']), ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const curve = (v) => { const a = Math.abs(v); return a < .13 ? 0 : Math.sign(v) * ((a - .13) / .87) ** 1.8; };
export class Input {
  constructor(surface, { onPause, onUnlock }) {
    this.el = surface; this.held = {}; this.taps = {}; this.dx = this.dy = 0; this.fire = this.aim = false; this.active = false; this.locked = false; this.free = false; this.touch = matchMedia('(pointer: coarse)').matches; this.stick = null; this.onUnlock = onUnlock; this.onPause = onPause; this.was = []; this.pad = false;
    addEventListener('keydown', (e) => { if (!this.active) return; this.pad = false; if (e.code === 'Escape' || e.code === 'KeyP') { onPause(); return; } const a = ARROWS[e.code] || Object.keys(settings.keys).find((k) => settings.keys[k] === e.code); if (/^Digit[1-4]$/.test(e.code)) this.weapon = +e.code[5] - 1; else if (!a) return; else if (HOLD.has(a)) this.held[a] = true; else if (!e.repeat) this.taps[a] = true; if (!e.metaKey) e.preventDefault(); });
    addEventListener('keyup', (e) => { const a = ARROWS[e.code] || Object.keys(settings.keys).find((k) => settings.keys[k] === e.code); if (a) this.held[a] = false; }); addEventListener('blur', () => { this.reset(); if (this.active) onPause(); });
    surface.addEventListener('mousedown', (e) => { if (!this.active || this.touch) return; this.pad = false; if (!this.locked && !this.free) this.lock(); if (e.button === 0) this.fire = true; if (e.button === 2) this.aim = settings.toggleAim ? !this.aim : true; e.preventDefault(); });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2 && !settings.toggleAim) this.aim = false; }); surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.active || this.touch) return; if (this.locked || this.free) { this.dx += Math.max(-250, Math.min(250, e.movementX)); this.dy += Math.max(-250, Math.min(250, e.movementY)); } this.mx = e.clientX / innerWidth; });
    addEventListener('wheel', (e) => { if (this.active && Math.abs(e.deltaY) > 3 && !(performance.now() - this.wheeled < 180)) { this.wheeled = performance.now(); this.scroll = Math.sign(e.deltaY); } }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === surface; if (was && !this.locked && this.active) onPause(); });
    document.addEventListener('pointerlockerror', () => this.unlockable()); this.pads();
  }
  unlockable() { if (this.locked || this.free) return; this.free = true; this.onUnlock(); }
  lock() { if (this.touch || this.locked || this.pad) return; try { const p = this.el.requestPointerLock?.(); if (p?.catch) p.catch(() => this.unlockable()); else if (!this.el.requestPointerLock) this.unlockable(); } catch { this.unlockable(); } }
  release() { this.active = false; this.reset(); if (this.locked) document.exitPointerLock(); }
  reset() { this.held = {}; this.taps = {}; this.fire = this.aim = false; this.dx = this.dy = 0; this.stick = null; document.querySelectorAll('#pads .on').forEach((b) => b.classList.remove('on')); }
  pads() {
    const root = document.getElementById('pads'), knob = document.getElementById('knob'), base = document.getElementById('stick'); let look = null; root.hidden = !this.touch; const each = (e, f) => { for (const t of e.changedTouches) f(t); e.preventDefault(); };
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; root.hidden = false; document.body.classList.add('touch'); } }, { once: true, passive: true }); if (this.touch) document.body.classList.add('touch');
    root.addEventListener('touchstart', (e) => each(e, (t) => { const el = t.target.closest('[data-pad]'), b = el?.dataset.pad; if (b) { el.classList.add('on'); if (b === 'fire') { this.fire = true; look = { id: t.identifier, x: t.clientX, y: t.clientY }; } else if (b === 'aim') { this.aim = !this.aim; el.classList.toggle('on', this.aim); } else if (b === 'use') this.held.use = true; else if (b === 'swap') this.scroll = 1; else if (b === 'pause') this.onPause(); else this.taps[b] = true; } else if (t.clientX < innerWidth * .42 && !this.stick) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, dy: 0 }; base.style.cssText = `left:${t.clientX}px;top:${t.clientY}px;opacity:1`; } else look = { id: t.identifier, x: t.clientX, y: t.clientY }; }), { passive: false });
    root.addEventListener('touchmove', (e) => each(e, (t) => { if (this.stick?.id === t.identifier) { const x = (t.clientX - this.stick.x) / 52, y = (t.clientY - this.stick.y) / 52, l = Math.max(1, Math.hypot(x, y)); this.stick.dx = x / l; this.stick.dy = y / l; this.stick.far = Math.hypot(x, y) > 1.35; knob.style.transform = `translate(${x / l * 34}px,${y / l * 34}px)`; } else if (look?.id === t.identifier) { this.dx += (t.clientX - look.x) * 2.6; this.dy += (t.clientY - look.y) * 2.2; look.x = t.clientX; look.y = t.clientY; } }), { passive: false });
    const end = (e) => each(e, (t) => { const b = t.target.closest?.('[data-pad]'); if (b && b.dataset.pad !== 'aim') b.classList.remove('on'); if (b?.dataset.pad === 'fire') this.fire = false; if (b?.dataset.pad === 'use') this.held.use = false; if (this.stick?.id === t.identifier) { this.stick = null; base.style.opacity = 0; knob.style.transform = ''; } if (look?.id === t.identifier) look = null; }); root.addEventListener('touchend', end, { passive: false }); root.addEventListener('touchcancel', end, { passive: false });
  }
  /** First connected gamepad as { x, y, lx, ly, down(i), hit(i) }, or null. */
  gamepad() {
    let g = null; try { g = [...navigator.getGamepads?.() || []].find((q) => q?.connected && q.mapping === 'standard'); } catch { /* blocked by the host page */ } if (!g) { this.was = []; return null; }
    const now = g.buttons.map((b) => b.pressed || b.value > .4), was = this.was; this.was = now; if (now.some(Boolean) || g.axes.some((a) => Math.abs(a) > .3)) this.pad = true; this.device = g; return { x: curve(g.axes[0]), y: -curve(g.axes[1]), lx: curve(g.axes[2]), ly: curve(g.axes[3]), down: (i) => !!now[i], hit: (i) => !!now[i] && !was[i] };
  }
  rumble(strong, ms) { if (this.pad) this.device?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * .6 })?.catch?.(() => {}); }
  /** Controls for this frame. zoom scales sensitivity to the current field of view; aiming is 0 to 1. */
  read(dt, zoom, weapon, count, aiming) {
    const h = this.held, slow = zoom * (1 + (settings.aimSens - 1) * aiming), k = .0021 * settings.sens * slow, s = this.stick, flip = settings.invert ? -1 : 1; let turn = this.dx * k, look = -this.dy * k * flip; if (this.free && !this.touch && this.mx != null) { if (this.mx > .93) turn += dt * 2.4 * zoom; if (this.mx < .07) turn -= dt * 2.4 * zoom; } let pick = this.weapon ?? null; if (this.scroll) pick = (weapon + this.scroll + count) % count;
    const o = { x: s ? s.dx : (h.right ? 1 : 0) - (h.left ? 1 : 0), y: s ? -s.dy : (h.up ? 1 : 0) - (h.down ? 1 : 0), sprint: h.sprint || !!s?.far, use: h.use, fire: this.fire, aim: this.aim, turn, look, weapon: pick, ...this.taps }; this.dx = this.dy = 0; this.taps = {}; this.weapon = null; this.scroll = 0;
    const g = this.gamepad(); if (g) {
      if (g.x || g.y) { o.x = g.x; o.y = g.y; } if (g.hit(10)) this.run = true; if (Math.hypot(g.x, g.y) < .4) this.run = false; o.sprint ||= this.run; o.turn += g.lx * dt * 3.6 * settings.sens * slow; o.look -= g.ly * dt * 2.5 * settings.sens * slow * flip; o.fire ||= g.down(7); o.aim ||= g.down(6); o.use ||= g.down(2);
      for (const [i, a] of [[0, 'jump'], [1, 'crouch'], [2, 'reload'], [5, 'frag'], [4, 'order'], [11, 'melee'], [12, 'nvg']]) if (g.hit(i)) o[a] = true; if (g.hit(3) || g.hit(15)) o.weapon = (weapon + 1) % count; if (g.hit(14)) o.weapon = (weapon - 1 + count) % count; if (g.hit(9)) this.onPause();
    }
    o.assist = settings.assist && (this.touch || this.pad) ? 1 : 0; return o;
  }
  /** Let a gamepad drive the menus: move focus with the d-pad or stick, press with A, back with B. */
  menu(root, dt) {
    const g = this.gamepad(); if (!g || !root) return; this.rest = (this.rest || 0) - dt; const v = g.down(13) || g.down(15) || g.y < -.5 || g.x > .5 ? 1 : g.down(12) || g.down(14) || g.y > .5 || g.x < -.5 ? -1 : 0, all = [...root.querySelectorAll('button:not([disabled]),input,select')].filter((e) => e.offsetParent), at = all.indexOf(document.activeElement); if (!v) this.rest = 0;
    const el = all[at]; if (v && this.rest <= 0) { this.rest = .22; const side = g.down(14) || g.down(15) || Math.abs(g.x) > .5; if (side && el?.type === 'range') { el.value = +el.value + v * +el.step * 2; el.dispatchEvent(new Event('input', { bubbles: true })); } else all[(at + v + all.length) % all.length]?.focus(); }
    if (g.hit(0)) (el || all[0])?.click(); if (g.hit(1)) root.querySelector('[data-back]')?.click();
  }
}
