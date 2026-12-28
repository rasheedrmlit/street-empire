// Keyboard and mouse, with a drag fallback where the browser refuses to lock the pointer, and touch controls.
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint', KeyE: 'use', KeyF: 'use' };
const TAPS = { Space: 'jump', KeyC: 'crouch', ControlLeft: 'crouch', KeyR: 'reload', KeyG: 'frag', Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
export class Input {
  constructor(surface, { onPause, onUnlock }) {
    this.el = surface; this.held = {}; this.taps = {}; this.dx = this.dy = 0; this.fire = this.aim = false; this.active = false; this.locked = false; this.free = false; this.sens = 1; this.touch = matchMedia('(pointer: coarse)').matches; this.stick = null; this.onUnlock = onUnlock;
    addEventListener('keydown', (e) => { if (!this.active) return; if (e.code === 'Escape' || e.code === 'KeyP') { onPause(); return; } if (e.code in KEYS) this.held[KEYS[e.code]] = true; else if (e.code in TAPS) { if (!e.repeat) this.tap(TAPS[e.code]); } else return; if (!e.metaKey) e.preventDefault(); });
    addEventListener('keyup', (e) => { if (e.code in KEYS) this.held[KEYS[e.code]] = false; }); addEventListener('blur', () => { this.reset(); if (this.active) onPause(); });
    surface.addEventListener('mousedown', (e) => { if (!this.active || this.touch) return; if (!this.locked && !this.free) this.lock(); if (e.button === 0) this.fire = true; if (e.button === 2) this.aim = true; e.preventDefault(); });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; }); surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.active || this.touch) return; if (this.locked || this.free) { this.dx += Math.max(-250, Math.min(250, e.movementX)); this.dy += Math.max(-250, Math.min(250, e.movementY)); } this.mx = e.clientX / innerWidth; });
    addEventListener('wheel', (e) => { if (this.active && Math.abs(e.deltaY) > 3 && !(performance.now() - this.wheeled < 180)) { this.wheeled = performance.now(); this.scroll = Math.sign(e.deltaY); } }, { passive: true });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === surface; if (was && !this.locked && this.active) onPause(); });
    document.addEventListener('pointerlockerror', () => this.unlockable()); this.pads();
  }
  tap(k) { if (typeof k === 'number') this.weapon = k; else this.taps[k] = true; }
  unlockable() { if (this.locked || this.free) return; this.free = true; this.onUnlock(); }
  lock() { if (this.touch || this.locked) return; try { const p = this.el.requestPointerLock?.(); if (p?.catch) p.catch(() => this.unlockable()); else if (!this.el.requestPointerLock) this.unlockable(); } catch { this.unlockable(); } }
  release() { this.active = false; this.reset(); if (this.locked) document.exitPointerLock(); }
  reset() { this.held = {}; this.taps = {}; this.fire = this.aim = false; this.dx = this.dy = 0; this.stick = null; document.querySelectorAll('#pads .on').forEach((b) => b.dataset.pad !== 'aim' && b.classList.remove('on')); }
  pads() {
    const root = document.getElementById('pads'), knob = document.getElementById('knob'), base = document.getElementById('stick'); let look = null; root.hidden = !this.touch; const each = (e, f) => { for (const t of e.changedTouches) f(t); e.preventDefault(); };
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; root.hidden = false; document.body.classList.add('touch'); } }, { once: true, passive: true }); if (this.touch) document.body.classList.add('touch');
    root.addEventListener('touchstart', (e) => each(e, (t) => { const b = t.target.closest('[data-pad]')?.dataset.pad; if (b) { t.target.closest('[data-pad]').classList.add('on'); if (b === 'fire') { this.fire = true; look = { id: t.identifier, x: t.clientX, y: t.clientY }; } else if (b === 'aim') { this.aim = !this.aim; t.target.closest('[data-pad]').classList.toggle('on', this.aim); } else if (b === 'use') this.held.use = true; else if (b === 'swap') this.scroll = 1; else if (b === 'pause') document.getElementById('pause-key').click(); else this.tap(b); } else if (t.clientX < innerWidth * .42 && !this.stick) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, dy: 0 }; base.style.cssText = `left:${t.clientX}px;top:${t.clientY}px;opacity:1`; } else look = { id: t.identifier, x: t.clientX, y: t.clientY }; }), { passive: false });
    root.addEventListener('touchmove', (e) => each(e, (t) => { if (this.stick?.id === t.identifier) { const x = (t.clientX - this.stick.x) / 52, y = (t.clientY - this.stick.y) / 52, l = Math.max(1, Math.hypot(x, y)); this.stick.dx = x / l; this.stick.dy = y / l; this.stick.far = Math.hypot(x, y) > 1.35; knob.style.transform = `translate(${x / l * 34}px,${y / l * 34}px)`; } else if (look?.id === t.identifier) { this.dx += (t.clientX - look.x) * 2.6; this.dy += (t.clientY - look.y) * 2.2; look.x = t.clientX; look.y = t.clientY; } }), { passive: false });
    const end = (e) => each(e, (t) => { const b = t.target.closest?.('[data-pad]'); if (b && b.dataset.pad !== 'aim') b.classList.remove('on'); if (b?.dataset.pad === 'fire') this.fire = false; if (b?.dataset.pad === 'use') this.held.use = false; if (this.stick?.id === t.identifier) { this.stick = null; base.style.opacity = 0; knob.style.transform = ''; } if (look?.id === t.identifier) look = null; }); root.addEventListener('touchend', end, { passive: false }); root.addEventListener('touchcancel', end, { passive: false });
  }
  /** Controls for this frame. zoom scales sensitivity to the current field of view. */
  read(dt, zoom, weapon, count) {
    const h = this.held, k = .0021 * this.sens * zoom, s = this.stick; let turn = this.dx * k, look = -this.dy * k; if (this.free && !this.touch && this.mx != null) { if (this.mx > .93) turn += dt * 2.4 * zoom; if (this.mx < .07) turn -= dt * 2.4 * zoom; } let pick = this.weapon ?? null; if (this.scroll) pick = (weapon + this.scroll + count) % count;
    const o = { x: s ? s.dx : (h.right ? 1 : 0) - (h.left ? 1 : 0), y: s ? -s.dy : (h.up ? 1 : 0) - (h.down ? 1 : 0), sprint: h.sprint || !!s?.far, use: h.use, fire: this.fire, aim: this.aim, turn, look, weapon: pick, ...this.taps }; this.dx = this.dy = 0; this.taps = {}; this.weapon = null; this.scroll = 0; return o;
  }
}
