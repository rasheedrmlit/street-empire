// Ocean, wind, rain and board noise, all synthesised.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(), n = c.createBuffer(2, c.sampleRate * 4, c.sampleRate); for (let k = 0; k < 2; k++) { const d = n.getChannelData(k); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.985 * b + 0.12 * w; d[i] = b * 0.7 + w * 0.12; } }
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0; const comp = c.createDynamicsCompressor(); this.master.connect(comp).connect(c.destination); this.noise = n;
    const lay = (type, f, q) => { const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; s.loopStart = Math.random(); F.type = type; F.frequency.value = f; F.Q.value = q; g.gain.value = 0; s.connect(F).connect(g).connect(this.master); s.start(0, Math.random() * 3); return { F, g }; };
    this.sea = lay('lowpass', 420, 0.3); this.roar = lay('lowpass', 160, 0.7); this.hiss = lay('bandpass', 2600, 0.5); this.air = lay('bandpass', 620, 0.8); this.board = lay('bandpass', 1500, 0.9); this.rain = lay('highpass', 3800, 0.4);
  }
  mute(v) { this.on = !v; if (this.master) this.master.gain.setTargetAtTime(v ? 0 : 0.8, this.c.currentTime, 0.05); }
  set({ size = 1, near = 0, speed = 0, carve = 0, wind = 0, rain = 0, tube = 0, under = 0 }) {
    if (!this.c) return; const t = this.c.currentTime, s = (p, v) => p.setTargetAtTime(v * (1 - under * 0.85), t, 0.12), big = Math.min(1, size / 12); s(this.sea.g.gain, 0.34); s(this.roar.g.gain, near * (0.5 + 1.5 * big)); this.roar.F.frequency.setTargetAtTime(under ? 90 : 150 + 260 * tube + 80 * near, t, 0.2); s(this.hiss.g.gain, near * 0.16 + tube * 0.12); s(this.air.g.gain, Math.min(0.5, Math.abs(wind) * 0.018 + speed * 0.012)); s(this.board.g.gain, Math.min(0.5, speed * 0.008 + carve * 0.22)); this.board.F.frequency.setTargetAtTime(1100 + speed * 60, t, 0.1); s(this.rain.g.gain, rain * 0.2);
  }
  burst(f, len, vol, type = 'lowpass') { if (!this.c) return; const c = this.c, s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; F.type = type; F.frequency.setValueAtTime(f, t); F.frequency.exponentialRampToValueAtTime(Math.max(60, f * 0.3), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(F).connect(g).connect(this.master); s.start(t, Math.random() * 2, len); }
  tone(f, len, vol, at = 0) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(this.master); o.start(t); o.stop(t + len); }
  splash(k = 1) { this.burst(1800, 0.9 * k, 0.9); this.burst(380, 1.6 * k, 1.1); }
  slash() { this.burst(4200, 0.35, 0.35, 'highpass'); }
  thunder() { setTimeout(() => { this.burst(180, 3.4, 1.8); this.burst(420, 1.1, 0.7); }, 500 + Math.random() * 1800); }
  chime(big) { [523, 659, 784].slice(0, big ? 3 : 1).forEach((f, i) => this.tone(f, 0.5, 0.1, i * 0.07)); }
  horn() { this.tone(311, 0.9, 0.16); this.tone(233, 0.9, 0.14); }
}
