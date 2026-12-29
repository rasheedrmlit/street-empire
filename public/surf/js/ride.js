// One wave, start to finish: paddle, pop up, ride, kick out or get worked. No drawing in here.
// S runs down the line. f is height on the face: 0 trough, 1 lip. phi is heading: 0 down the line, + up the face.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const scoreOf = (pts) => 10 * (1 - Math.exp(-pts / 3400));
export const NONE = { steer: 0, drive: false, stall: false, jump: false };

export class Ride {
  constructor(wave, spot, board, surfer, weather, rand = Math.random) {
    Object.assign(this, { wave, spot, board, surfer, weather, rand }); const H = this.H = spot.h; this.phase = 'wait'; this.t = 0; this.pts = 0; this.events = []; this.tricks = []; this.balance = 1; this.S = 0; this.f = 0; this.phi = 0; this.V = 0; this.turn = 0; this.pw = 0; this.tube = 0; this.tubeBest = 0; this.nose = 0; this.top = 0; this.rideT = 0; this.stroke = 0; this.dist = 0; this.lift = 0; this.spin = 0; this.count = {}; this.link = 0; this.sw = { a: 0, f: 0, q: 0, s: 0 };
    wave.set(spot); wave.mature = 0; wave.peel = -3 * H; wave.scroll = 0; wave.amp = 1; this.m = 6 * H + wave.speed * (H > 6 ? 2.2 : 3.4); this.m0 = this.m; this.over = Math.max(0, H / board.best[1] - 1); this.under = Math.max(0, board.best[0] / H - 1); this.seed = rand() * 100;
    this.need = clamp((0.62 + 0.25 * Math.min(1, this.over)) / (board.paddle * surfer.paddle), 0.35, 0.9);
  }
  say(type, o = {}) { this.events.push({ type, ...o }); }
  award(name, base, big = false) { const n = this.count[name] = (this.count[name] || 0) + 1, fresh = [1, 0.8, 0.62, 0.5][Math.min(3, n - 1)], chain = 1 + Math.min(0.5, this.link * 0.1), pts = Math.round(base * fresh * chain); this.pts += pts; this.link++; this.linkT = 3.6; this.tricks.push({ name, pts }); this.say('trick', { name, pts, big }); return pts; }
  get q() { return (this.S - this.wave.peel) / this.H; }
  step(dt, inp) {
    this.t += dt; const w = this.wave; w.scroll += w.speed * dt; const press = inp.jump && !this.held; this.held = inp.jump;
    if (this.phase === 'wait') this.wait(dt, inp, press); else if (this.phase === 'caught') this.caught(dt, inp, press); else if (this.phase === 'ride') this.ride(dt, inp, press); else if (this.phase === 'air') this.air(dt, inp); else if (this.phase === 'wipe') this.wiped(dt); else if (this.phase === 'out') this.out(dt);
  }
  wait(dt, inp, press) {
    const w = this.wave, H = this.H; this.pw = clamp(this.pw + (inp.drive ? 0.62 : -0.4) * dt); this.stroke += dt * (0.35 + 0.75 * this.pw) * (this.pw > 0.03 ? 1 : 0);
    const v = this.pw * (1.2 + 0.3 * w.speed * this.board.paddle * this.surfer.paddle); this.V = v; this.m -= (w.speed - v) * dt; w.mature = 0.95 * sm(7 * H, 1.6 * H, this.m);
    this.f = this.m >= 6 * H ? -1.6 : this.faceAt(w.uAt(this.S, this.m)); if (press && this.f > 0.1) this.early = true;
    if (this.f > 0.5) { if (this.pw >= this.need) { this.phase = 'caught'; this.pt = 0; this.say('caught'); } else if (this.f > 1.25) { this.phase = 'done'; this.why = 'missed'; this.say('done', { why: 'missed' }); } }
  }
  faceAt(u) { let a = -1.6, b = 1.6; for (let i = 0; i < 14; i++) { const c = (a + b) / 2, x = c <= 1 ? this.wave.uOf(this.S, c) : this.wave.uOf(this.S, 1) - (c - 1) * 0.3; if (x > u) a = c; else b = c; } return (a + b) / 2; }
  caught(dt, inp, press) {
    this.pt += dt; const w = this.wave, k = this.H > 6 ? 1.35 : 1; w.mature = Math.min(1.3, w.mature + dt * 0.3); this.f += (clamp(0.6 + this.pt * 0.12, 0, 0.9) - this.f) * dt * 3; this.V += (w.speed * 0.8 - this.V) * dt * 2; this.stroke += dt * 0.8;
    if (press) this.queued = true; if (this.queued && this.pt > 0.08) { const p = this.pt / k, g = p < 0.75 ? (this.early ? 0.75 : 1) : p < 1.25 ? 0.75 : 0.45; this.grade = g; this.phase = 'ride'; this.phi = this.H > 6 ? -0.85 : -0.7; this.V = Math.max(this.V, this.spot.peel * (0.8 + 0.3 * g)); this.balance = 0.55 + 0.45 * g; w.peel = this.S - 2.7 * this.H; this.say('up', { grade: g }); this.award(g === 1 ? (this.H > 6 ? 'Clean drop' : 'Clean take-off') : g > 0.6 ? 'Take-off' : 'Late drop', (28 + 17 * this.H) * (g > 0.6 ? g : 0.9), this.H > 6); }
    else if (this.pt > 2.1 * k) this.wipe('Over the falls', 'You waited too long to stand up.');
  }
  ride(dt, inp, press) {
    const w = this.wave, H = this.H, B = this.board, vp0 = this.spot.peel, T = this.rideT += dt; w.mature = Math.min(6, w.mature + dt * (T < 1 ? 0.7 : 2.1));
    // Sections: the wave speeds up, slows down and stands up as it runs over the bottom
    const sec = 0.09 * Math.sin(T * 0.55 + this.seed) + 0.08 * Math.sin(T * 0.93 + this.seed * 2.3) + 0.14 * Math.max(0, Math.sin(T * 0.37 + this.seed * 1.7)) ** 6; this.section = sec; const vp = this.vp = vp0 * (1 + sec) * sm(0, 1.6, T + 0.35); w.peel += vp * dt;
    const L = this.L = Math.max(1.2, w.frame(this.S, clamp(this.f, 0, 1)).len), vs = clamp(0.3 + L * 0.055, 0.36, 1), c = -inp.steer * w.dir, q = this.q, st = w.stage(this.S - w.peel); this.climb = c; this.st = st;
    // Heading
    const tf = Math.min(1.25, 0.45 + 0.6 * this.V / vp0) / (1 + H * 0.022) * (this.nose > 0.3 ? 0.5 : 1); let rate;
    if (Math.abs(c) > 0.08) rate = c * B.turn * tf; else { const want = clamp((0.5 - this.f) * 1.15, -0.55, 0.5); rate = clamp((want - this.phi) * 3.2, -B.turn * tf, B.turn * tf); }
    this.turn += (rate - this.turn) * Math.min(1, dt * 11); this.phi = clamp(this.phi + this.turn * dt, -2.7, 2.7); if (Math.abs(this.phi) >= 2.7) this.turn = 0;
    // Speed: the wave feeds you mid-face near the pocket, gravity pays on the way down, turns cost
    const face = Math.exp(-(((this.f - 0.55) / 0.55) ** 2)), pocket = 1 - 0.55 * sm(5.5, 13, q), trim = vp0 * B.speed * (0.84 + 0.24 * face) * pocket * (1 - 0.12 * Math.min(1, this.under)); let a = (trim - this.V) * 0.75 - Math.sin(this.phi) * 9.8 * 0.36 * sm(-0.15, 0.35, this.f) * clamp(L / 6, 0.45, 1.25) - Math.abs(this.turn) * this.V * 0.035;
    const pump = inp.drive && this.f > -0.1 && q < 11; if (pump) a += vp0 * 0.42 * sm(1.6, 1.15, this.V / vp0); if (inp.stall) a -= this.V * 0.95; if (this.f < -0.05) a -= this.V * 0.28 * clamp(-this.f * 2); this.V = clamp(this.V + a * dt, vp0 * 0.25, vp0 * 1.75);
    this.S += Math.cos(this.phi) * this.V * dt; this.f += Math.sin(this.phi) * this.V * vs / L * dt; this.dist += this.V * dt; this.top = Math.max(this.top, this.V);
    if (this.f < -0.75) { this.f = -0.75; this.phi += (0.35 - this.phi) * Math.min(1, dt * 4); }
    // Balance
    let drain = 0; const low = inp.stall || this.crouch ? 0.6 : 1; const inTube = st > 2.15 && st < 4.3 && this.spot.hollow >= 0.28 && this.f > -0.05 && this.f < 0.92 && q > -0.14 && q < 1.2 && Math.abs(this.phi) < 1.1;
    if (q < -0.16 && T > 1.4) { const deep = clamp(-q - 0.1, 0, 2); drain += (0.3 + 0.055 * H) * (0.6 + deep) * low; this.f += (0.12 - this.f) * dt * 1.8; this.V += (vp * 0.96 - this.V) * dt * 0.9; this.foam = true; } else this.foam = false;
    if (inTube) { this.tube += dt; if (this.tube > 0.35 && !this.inT) { this.inT = true; this.say('tube'); } if (this.f > 0.74) drain += 0.75; if (q < 0.05) drain += 0.3 * low; } else if (this.tube > 0) { this.offT = (this.offT || 0) + dt; if (this.offT > 0.35) this.endTube(); } if (inTube) this.offT = 0;
    drain += this.over * 0.16 * (0.35 + Math.abs(this.turn) * 0.5) + (this.weather.chop > 0.9 ? 0.035 * this.weather.chop * this.V / vp0 : 0); if (this.f < -0.02 && this.phi < -1.15 && this.V > vp0 * 1.15) drain += 0.9 / B.hold;
    this.balance += (drain > 0.02 ? -drain / (this.surfer.balance * B.hold) : 0.2 * this.surfer.balance) * dt; this.balance = Math.min(1, this.balance);
    if (this.balance <= 0) return this.wipe(this.foam ? 'Caught by the foam' : inTube ? 'Clipped by the lip' : this.f < 0 ? 'Dug the nose' : 'Lost it', this.foam ? 'Pump early to stay ahead of the white water.' : inTube ? 'Hold a line low on the face inside the tube.' : this.over > 0.3 ? 'That board is too small for this wave.' : 'Ease off before your balance runs out.');
    if (q < -2.4 && T > 2) return this.wipe('Swallowed', 'The wave outran you. Pump to keep speed.');
    // Longboard: trim, then walk to the nose
    if (B.nose10) { const on = inp.drive && Math.abs(this.phi) < 0.42 && Math.abs(c) < 0.1 && this.f > 0.2 && T > 2; this.nose = clamp(this.nose + (on ? 1.05 : -2.2) * dt); if (this.nose > 0.92) { this.noseT = (this.noseT || 0) + dt; } else if (this.noseT > 0.6) { this.award(this.noseT > 1.8 ? 'Hang ten' : 'Cheater five', 70 + 85 * Math.min(4, this.noseT), this.noseT > 1.8); this.noseT = 0; } else if (this.nose < 0.5) this.noseT = 0; }
    this.judge(dt, c, q, st, L);
    if (this.f >= 0.985) this.atTop(c, press, q, st, H, vp0); else if (press && this.f > 0.72 && this.phi > 0.25) this.launch();
    if (this.linkT > 0) { this.linkT -= dt; if (this.linkT <= 0) this.link = 0; }
    if (this.phase !== 'ride') return; const left = this.spot.len - T; if (left < 5 && !this.warned) { this.warned = true; this.say('closing'); } if (left < 0) { w.amp = Math.max(0.12, w.amp - dt * 0.3); if (left < -2.2) this.finish('rode', 'Rode it to the end'); }
  }
  /** Turns are judged once they finish: how far, how fast, how close to the breaking lip. */
  judge(dt, c, q, st, L) {
    const s = this.sw, d = this.turn * dt, sg = Math.sign(this.turn); if (Math.abs(this.turn) > 0.5 && (sg === s.s || !s.s)) { s.s = sg; s.a += Math.abs(d); if (Math.abs(this.turn) > (s.pk || 0)) { s.pk = Math.abs(this.turn); s.f = this.f; s.q = q; s.v = this.V; } return; }
    if (s.a > 1.05) { const crit = 0.65 + 0.6 * sm(5, 0.8, s.q), size = 0.75 + 0.16 * Math.sqrt(this.H), p = Math.min(2, s.a / 1.7) * (s.v / this.spot.peel) * crit * size * this.surfer.power * (this.board.big ? 1.12 : 1);
      if (s.s < 0 && s.f > 0.45) { if (s.a > 2.0 && s.q > 2.2) this.award('Roundhouse cutback', 125 * p, true); else if (s.f > 0.78 && s.q < 3) this.award('Snap', 105 * p); else this.award('Cutback', 82 * p); } else if (s.s > 0 && s.f < 0.42) this.award('Bottom turn', 34 * p); else if (s.a > 1.4) this.award('Carve', 55 * p); this.carved = 0.5; }
    s.a = 0; s.s = 0; s.pk = 0;
  }
  atTop(c, press, q, st, H, vp) {
    if (press && this.phi > 0.1) return this.launch();
    if (st >= 1.85 && st < 4.4 && q > -0.2) {
      if (c < -0.1 || this.phi < 0.55) { if (this.phi > 0.12 && this.V > vp * 0.75) { this.award('Off the lip', 118 * (0.75 + 0.16 * Math.sqrt(H)) * this.surfer.power * (this.V / vp), true); this.carved = 0.7; this.sw.a = 0; } this.phi = -0.55; this.turn = -1.5; this.V *= 0.94; this.f = 0.95; this.balance -= 0.05; }
      else if (H < 3.2 && this.balance > 0.42) { this.balance -= 0.36; this.phi = -0.7; this.f = 0.93; this.V *= 0.8; this.say('hit'); } else this.wipe('Pitched with the lip', 'Turn back down before you reach the lip, or launch off it.');
    } else if (c > 0.1 && this.rideT > 2.5 && (this.phi > 0.62 || this.pushing())) this.finish('kick', 'Kicked out clean'); else { this.f = 0.985; this.phi = Math.min(this.phi, 0.12); }
  }
  /** Holding up against the lip takes you over the back after half a second, however shallow you arrived. */
  pushing() { if (this.rideT - (this.lipT ?? -9) > 0.1) this.lip0 = this.rideT; this.lipT = this.rideT; return this.rideT - this.lip0 > 0.5; }
  launch() { this.endTube(); const B = this.board, up = Math.sin(Math.max(0.35, this.phi)) * this.V; this.phase = 'air'; this.at = 0; this.aT = clamp(0.5 + 0.06 * up * B.air, 0.5, 1.35); this.aH = clamp(0.25 * up * B.air * 0.62, 0.35, 3.2); this.spin = 0; this.lift = 0; this.f0 = this.f; this.nose = 0; this.sw.a = 0; this.say('air'); }
  air(dt, inp) {
    const w = this.wave; this.at += dt; const k = this.at / this.aT; w.peel += (this.vp || this.spot.peel) * dt; this.rideT += dt; this.S += this.V * 0.85 * dt; const c = -inp.steer * w.dir; this.spin += c * 6.4 * Math.min(1.15, this.board.air) * dt; this.lift = this.aH * 4 * k * (1 - k); this.f = this.f0 + (0.6 - this.f0) * sm(0.2, 1, k); this.phi += (-0.35 - this.phi) * Math.min(1, dt * 2.6);
    if (k < 1) return; this.lift = 0; const turns = Math.abs(this.spin) / (2 * Math.PI), n = Math.round(turns), err = Math.abs(turns - n) * 2 * Math.PI; if (err > 1.55 || this.q < -0.9) return this.wipe('Missed the landing', 'Bring the nose back round before you touch down.');
    this.phase = 'ride'; this.spin = 0; this.balance -= 0.12 + err * 0.22; this.V *= 0.92; const base = 95 + 85 * this.aH; this.award(n >= 2 ? '720 air' : n === 1 ? 'Air 360' : this.aH > 1.5 ? 'Big air' : 'Air', (base + 190 * n) * (0.8 + 0.1 * Math.sqrt(this.H)), true); this.say('land'); if (this.balance <= 0) this.wipe('Heavy landing', 'Land with more balance in hand.');
  }
  endTube() { if (this.tube > 0.55) { const s = this.tube; this.tubeBest = Math.max(this.tubeBest, s); this.award(s > 3 ? 'Deep barrel' : 'Barrel', (90 + 150 * s) * (0.7 + 0.18 * Math.sqrt(this.H)) * (0.55 + 0.45 * this.spot.hollow), true); } this.tube = 0; this.inT = false; }
  wipe(title, tip) { if (this.phase === 'wipe' || this.phase === 'done') return; this.tube = 0; this.phase = 'wipe'; this.wt = 0; this.wv = this.V; this.why = 'wipe'; this.title = title; this.tip = tip; this.pts *= 0.85; this.say('wipe', { title, tip }); }
  wiped(dt) { this.wt += dt; const w = this.wave; w.mature = Math.min(6, w.mature + dt * 2); w.peel += this.spot.peel * dt; this.wv *= Math.exp(-dt * 1.4); this.S += this.wv * 0.5 * dt; if (this.wt > 3.1) { this.phase = 'done'; this.say('done', { why: 'wipe' }); } }
  finish(why, title) { this.endTube(); if (this.noseT > 0.6) this.award('Cheater five', 110); this.why = why; this.title = title; this.award(why === 'kick' ? 'Kick out' : 'Full ride', why === 'kick' ? 35 : 90); this.phase = 'out'; this.ot = 0; this.f0 = this.f; }
  out(dt) { this.ot += dt; const w = this.wave; w.peel += this.spot.peel * dt; this.V *= Math.exp(-dt * 1.1); this.S += this.V * 0.6 * dt; if (this.why === 'kick') { this.phi *= Math.exp(-dt * 2); this.f = Math.min(1, this.f); this.back = (this.back || 0) + dt; } if (this.ot > 2.4) { this.phase = 'done'; this.say('done', { why: this.why }); } }
  get score() { return scoreOf(this.pts); }
}

/** A steady hand for the menu backdrop and the tests: draws S turns, tucks in when the wave throws. */
export function pilot(r, style = 1) {
  const o = { steer: 0, drive: false, stall: false, jump: false }; if (r.phase === 'wait') { o.drive = true; return o; } if (r.phase === 'caught') { o.jump = r.pt > 0.3; return o; } if (r.phase !== 'ride') return o;
  const q = r.q, T = r.rideT, d = r.wave.dir; let want; if (T < 1.3 && r.f > 0.12 && !r.bt) want = -0.8; else { r.bt = true; const deep = q < 1.1; if (r.mode === undefined) r.mode = 1; if (r.mode > 0 && r.f > (q > 3 ? 0.8 : 0.7)) r.mode = -1; if (r.mode < 0 && r.f < 0.2) r.mode = 1; want = deep ? (0.38 - r.f) * 1.6 : r.mode > 0 ? 0.95 * style : q > 4.5 ? -2.2 : -0.95 * style; }
  const e = want - r.phi; o.steer = -d * Math.max(-1, Math.min(1, e * 2.5)); if (Math.abs(e) < 0.12) o.steer = 0; o.drive = q < 2.2; o.stall = q > 6; return o;
}
