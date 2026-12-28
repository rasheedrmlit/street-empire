// Body language: every pose is built from joint directions and two-bone IK, so it fits any build.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), RAD = Math.PI / 180;
const arc = (a, b) => Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const axis = (x, y, z, a) => Q().setFromAxisAngle(V(x, y, z), a);
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
/** Periodic smooth curve through [phase, value] keys. */
const curve = (keys) => (t) => {
  t -= Math.floor(t); const n = keys.length; let i = keys.findIndex((k) => k[0] > t); if (i < 0) i = n;
  const at = (j) => { const w = Math.floor(j / n), k = keys[((j % n) + n) % n]; return [k[0] + w, k[1]]; }, [p0, p1, p2, p3] = [at(i - 2), at(i - 1), at(i), at(i + 1)], u = (t - p1[0]) / (p2[0] - p1[0]);
  const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]), m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]), a = u * u, b = a * u;
  return p1[1] * (2 * b - 3 * a + 1) + m1 * (b - 2 * a + u) + p2[1] * (3 * a - 2 * b) + m2 * (b - a);
};
const WALK = { hip: curve([[0, 27], [0.12, 22], [0.3, 6], [0.5, -11], [0.6, -3], [0.72, 19], [0.87, 30]]), knee: curve([[0, 5], [0.12, 16], [0.3, 7], [0.48, 9], [0.6, 38], [0.72, 61], [0.87, 24], [0.96, 5]]), foot: curve([[0, 18], [0.09, 1], [0.2, 0], [0.38, -1], [0.5, -20], [0.61, -52], [0.74, -34], [0.88, 4]]) };
const RUN = { hip: curve([[0, 38], [0.15, 18], [0.35, -14], [0.48, -8], [0.65, 38], [0.82, 58]]), knee: curve([[0, 22], [0.13, 40], [0.33, 16], [0.5, 72], [0.66, 104], [0.86, 46]]), foot: curve([[0, 8], [0.12, 0], [0.24, -8], [0.36, -48], [0.55, -88], [0.75, -40], [0.9, 2]]) };

export class Body {
  constructor(names, joints) {
    this.names = names; this.I = {}; names.forEach((n, i) => { this.I[n] = i; }); this.J = joints.map((j) => V(...j)); this.n = names.length;
    const p = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' };
    ['Left', 'Right'].forEach((s) => { Object.assign(p, { [s + 'Shoulder']: 'Spine2', [s + 'Arm']: s + 'Shoulder', [s + 'ForeArm']: s + 'Arm', [s + 'Hand']: s + 'ForeArm', [s + 'UpLeg']: 'Hips', [s + 'Leg']: s + 'UpLeg', [s + 'Foot']: s + 'Leg', [s + 'ToeBase']: s + 'Foot' });
      [...FINGERS, 'Thumb'].forEach((f) => [1, 2, 3].forEach((k) => { p[`${s}Hand${f}${k}`] = k > 1 ? `${s}Hand${f}${k - 1}` : s + 'Hand'; })); });
    this.parent = names.map((n) => (p[n] ? this.I[p[n]] : -1)); this.order = []; const go = (i) => { this.order.push(i); this.parent.forEach((q, c) => q === i && go(c)); }; go(this.I.Hips);
    this.leg = this.at('LeftUpLeg').distanceTo(this.at('LeftLeg')) + this.at('LeftLeg').distanceTo(this.at('LeftFoot')); this.hipY = this.at('LeftUpLeg').y; this.ankle = this.at('LeftFoot').y;
    this.palm = {}; ['Left', 'Right'].forEach((s) => { const h = this.at(s + 'Hand'); this.palm[s] = this.at(s + 'HandIndex1').sub(h).cross(this.at(s + 'HandPinky1').sub(h)).normalize().multiplyScalar(s === 'Left' ? -1 : 1); });
    this.stride = this.measure('walk'); this.runStride = this.measure('run');
  }
  at(n) { return this.J[this.I[n]].clone(); }
  dir(a, b) { return this.at(b).sub(this.at(a)).normalize(); }

  /** Build a pose. Angles in degrees; forward is -z, the figure's left is -x. */
  pose(o) {
    const G = {}, P = {}, J = (n) => this.at(n), root = Q().setFromEuler(new THREE.Euler((o.lean || 0) * -RAD, (o.yaw || 0) * RAD, (o.roll || 0) * RAD, 'YXZ'));
    const hips = V((o.x || 0), J('Hips').y - (o.drop || 0), J('Hips').z + (o.z || 0)); G.Hips = root; P.Hips = hips;
    const put = (n, par) => { P[n] = J(n).sub(J(par)).applyQuaternion(G[par]).add(P[par]); return P[n]; };
    const bend = [(o.bend || 0), (o.twist || 0), (o.side || 0)];
    ['Spine', 'Spine1', 'Spine2'].forEach((n, i) => { const par = ['Hips', 'Spine', 'Spine1'][i]; put(n, par); G[n] = G[par].clone().multiply(Q().setFromEuler(new THREE.Euler(-bend[0] * RAD / 3, bend[1] * RAD / 3, bend[2] * RAD / 3))); });
    const head = Q().setFromEuler(new THREE.Euler(-(o.nod || 0) * RAD, (o.turn || 0) * RAD, (o.tilt || 0) * RAD, 'YXZ')); put('Neck', 'Spine2'); G.Neck = G.Spine2.clone().slerp(head, 0.45); put('Head', 'Neck'); G.Head = o.dead ? G.Neck.clone() : head;
    for (const s of ['Left', 'Right']) {
      const k = s === 'Left' ? -1 : 1, L = o[s === 'Left' ? 'L' : 'R'] || {}, T = G.Spine2;
      // Leg: either angles or a planted foot
      const up = s + 'UpLeg', kn = s + 'Leg', an = s + 'Foot'; put(up, 'Hips'); const a1 = J(up).distanceTo(J(kn)), a2 = J(kn).distanceTo(J(an)); let d1, d2;
      if (L.foot) { const f = V(L.foot[0], this.ankle + (L.foot[1] || 0), L.foot[2] + J(an).z), v = f.clone().sub(P[up]), len = Math.min(v.length(), (a1 + a2) * 0.9995); v.normalize(); const c = (a1 * a1 + len * len - a2 * a2) / (2 * a1 * len), h = Math.sqrt(Math.max(0, 1 - c * c)), pole = V(k * (L.knee || 0.12), 0, -1).applyQuaternion(G.Hips); pole.addScaledVector(v, -pole.dot(v)).normalize(); d1 = v.clone().multiplyScalar(c).addScaledVector(pole, h); d2 = f.sub(d1.clone().multiplyScalar(a1).add(P[up])); }
      else { const h = (L.hip || 0) * RAD, q = h - (L.kn || 0) * RAD, ab = (L.ab ?? 2) * RAD * k; d1 = V(Math.sin(ab), -Math.cos(h), -Math.sin(h)); d2 = V(Math.sin(ab * 0.6), -Math.cos(q), -Math.sin(q)); if (o.free) { d1.applyQuaternion(G.Hips); d2.applyQuaternion(G.Hips); } }
      G[up] = arc(this.dir(up, kn).applyQuaternion(G.Hips), d1).multiply(G.Hips); put(kn, up); G[kn] = arc(this.dir(kn, an).applyQuaternion(G[up]), d2).multiply(G[up]); put(an, kn);
      G[an] = axis(0, 1, 0, -k * (L.out ?? 7) * RAD).multiply(axis(1, 0, 0, (L.toe || 0) * RAD)); if (o.free) G[an].premultiply(G.Hips); put(s + 'ToeBase', an); G[s + 'ToeBase'] = L.toe < -12 && !o.free ? axis(0, 1, 0, -k * (L.out ?? 7) * RAD).multiply(axis(1, 0, 0, (L.toe * 0.35) * RAD)) : G[an].clone();
      // Arm
      const sh = s + 'Shoulder', ua = s + 'Arm', fa = s + 'ForeArm', ha = s + 'Hand'; put(sh, 'Spine2'); G[sh] = T.clone().multiply(axis(0, 0, 1, k * (L.shrug || 0) * RAD)); put(ua, sh); const b1 = J(ua).distanceTo(J(fa)), b2 = J(fa).distanceTo(J(ha));
      if (L.hand) { const f = V(...L.hand).applyQuaternion(T).add(P.Spine2), v = f.clone().sub(P[ua]), len = Math.min(v.length(), (b1 + b2) * 0.995); v.normalize(); const c = (b1 * b1 + len * len - b2 * b2) / (2 * b1 * len), h = Math.sqrt(Math.max(0, 1 - c * c)), pole = V(k * (L.elbow?.[0] ?? 0.5), L.elbow?.[1] ?? -1, L.elbow?.[2] ?? 0.2).applyQuaternion(T); pole.addScaledVector(v, -pole.dot(v)).normalize(); d1 = v.clone().multiplyScalar(c).addScaledVector(pole, h); d2 = f.sub(d1.clone().multiplyScalar(b1).add(P[ua])); }
      else { const a = (L.arm || 0) * RAD, ab = (L.away ?? 9) * RAD, e = a + (L.el ?? 14) * RAD; d1 = V(k * Math.sin(ab), -Math.cos(a) * Math.cos(ab), -Math.sin(a) * Math.cos(ab)).applyQuaternion(T); d2 = V(k * Math.sin(ab) * 0.35 - k * (L.across || 0), -Math.cos(e), -Math.sin(e)).normalize().applyQuaternion(T); }
      G[ua] = arc(this.dir(ua, fa).applyQuaternion(G[sh]), d1).multiply(G[sh]); put(fa, ua); G[fa] = arc(this.dir(fa, ha).applyQuaternion(G[ua]), d2).multiply(G[ua]); put(ha, fa); G[ha] = G[fa].clone();
      if (!L.hand && !L.point) { // hanging arms: the palm turns in towards the thigh, shared between forearm and wrist
        const now = this.palm[s].clone().applyQuaternion(G[ha]), want = V(-k, 0, 0.3).applyQuaternion(T); [now, want].forEach((x) => x.addScaledVector(d2, -x.dot(d2)).normalize());
        const tw = arc(now, want); G[fa].premultiply(Q().slerp(tw, 0.45)); G[ha].premultiply(tw); }
      const fwd = this.at(s + 'HandMiddle1').sub(J(ha)).normalize();
      if (L.point) { G[ha] = arc(fwd.clone().applyQuaternion(G[ha]), V(...L.point).applyQuaternion(T)).multiply(G[ha]); if (L.palm) { const f = V(...L.point).normalize().applyQuaternion(T), now = this.palm[s].clone().applyQuaternion(G[ha]), want = V(...L.palm).applyQuaternion(T); [now, want].forEach((x) => x.addScaledVector(f, -x.dot(f)).normalize()); G[ha] = arc(now, want).multiply(G[ha]); } }
      const curl = L.curl ?? 22, m = this.palm[s];
      FINGERS.forEach((f, i) => [1, 2, 3].forEach((j) => { const n = `${s}Hand${f}${j}`, par = j > 1 ? `${s}Hand${f}${j - 1}` : ha, nx = j < 3 ? `${s}Hand${f}${j + 1}` : null; put(n, par); const b = nx ? this.dir(n, nx) : this.dir(`${s}Hand${f}2`, n), ax = b.clone().cross(m).normalize(); G[n] = G[par].clone().multiply(Q().setFromAxisAngle(ax, (i === 0 && L.trigger ? 28 : curl * (0.62 + i * 0.16)) * RAD * (j === 1 ? 0.75 : 1))); }));
      [1, 2, 3].forEach((j) => { const n = `${s}HandThumb${j}`, par = j > 1 ? `${s}HandThumb${j - 1}` : ha; put(n, par); const ax = this.dir(`${s}HandThumb1`, `${s}HandThumb3`).cross(m).normalize(); G[n] = G[par].clone().multiply(Q().setFromAxisAngle(ax, curl * 0.4 * RAD)); });
    }
    // Local rotations blend cleanly between poses
    return { root: hips, q: this.names.map((n, i) => { const p = this.parent[i]; return p < 0 ? G[n].clone() : G[this.names[p]].clone().invert().multiply(G[n]); }), lift: o.lift || 0 };
  }
  blend(a, b, t) { return { root: a.root.clone().lerp(b.root, t), q: a.q.map((x, i) => x.clone().slerp(b.q[i], t)), lift: a.lift + (b.lift - a.lift) * t }; }
  world(p) { const P = [], G = []; this.order.forEach((i) => { const k = this.parent[i]; if (k < 0) { G[i] = p.q[i]; P[i] = p.root.clone(); } else { G[i] = G[k].clone().multiply(p.q[i]); P[i] = this.J[i].clone().sub(this.J[k]).applyQuaternion(G[k]).add(P[k]); } }); return { P, G }; }
  /** Lowest point of either shoe, so the figure can stand on the ground. */
  sole(w) { let lo = 9; ['Left', 'Right'].forEach((s) => { const f = this.I[s + 'Foot'], j = this.J[f]; [[0, 0.06], [0, -0.1]].forEach(([, z]) => { lo = Math.min(lo, V(0, -j.y, z).applyQuaternion(w.G[f]).add(w.P[f]).y); }); const t = this.I[s + 'ToeBase'], jt = this.J[t]; lo = Math.min(lo, V(0, -jt.y, -0.07).applyQuaternion(w.G[t]).add(w.P[t]).y); }); return lo; }
  /** Write 3 texels per bone into a pose texture row. */
  write(out, row, width, p, ground = true) {
    const w = this.world(p), dy = ground ? -this.sole(w) + p.lift : p.lift, m = new THREE.Matrix4(), e = m.elements;
    for (let i = 0; i < this.n; i++) { m.makeRotationFromQuaternion(w.G[i]); const t = w.P[i].clone().sub(this.J[i].clone().applyQuaternion(w.G[i])), o = (row * width + i * 3) * 4; for (let r = 0; r < 3; r++) { out[o + r * 4] = e[r]; out[o + r * 4 + 1] = e[4 + r]; out[o + r * 4 + 2] = e[8 + r]; out[o + r * 4 + 3] = t.getComponent(r) + (r === 1 ? dy : 0); } }
    w.dy = dy; return w;
  }
  gait(kind, t, style = {}) {
    const c = kind === 'run' ? RUN : WALK, run = kind === 'run', s1 = Math.sin(t * 2 * Math.PI), c1 = Math.cos(t * 2 * Math.PI), sway = style.sway || 1, sw = style.swing || 1;
    const leg = (u) => ({ hip: c.hip(u), kn: c.knee(u), toe: c.foot(u), ab: run ? 1 : style.narrow ? -1.2 : 1.6, out: style.narrow ? 3 : 7 });
    const arm = (x) => (run ? { arm: x * 38 - 8, el: 88, away: 14, across: 0.12, curl: 55 } : { arm: x * 19 * sw - 3, el: 17 + (x + 1) * 9 * sw, away: style.wide ? 14 : 8, across: 0.05, curl: 24 });
    // Left heel strikes at 0; the opposite arm leads
    return this.pose({ lean: run ? 9 : 2, bend: run ? 4 : 1.5, yaw: -c1 * (run ? 7 : 4.5), roll: s1 * 2.6 * sway, twist: c1 * (run ? 17 : 10), side: -s1 * 2.4 * sway, nod: -1, turn: 0, x: -s1 * 0.018 * sway, L: { ...leg(t), ...arm(-c1) }, R: { ...leg(t + 0.5), ...arm(c1) }, lift: run ? 0.05 * Math.max(0, -Math.cos(t * 4 * Math.PI)) : 0 });
  }
  /** Ground covered in one full cycle, taken from the planted foot so shoes never skate. */
  measure(kind) { const z = (t) => { const w = this.world(this.gait(kind, t)); return w.P[this.I.LeftFoot].z; }, [a, b] = kind === 'run' ? [0.06, 0.22] : [0.12, 0.36]; return (z(b) - z(a)) / (b - a); }
  idle(kind, t) {
    const b = Math.sin(t * 2 * Math.PI), s = Math.sin(t * 2 * Math.PI + 1), w = 0.095, base = { drop: 0.012, bend: 1.5 + b * 0.7, nod: 2, turn: s * 7, side: -2.2, roll: 2.4, x: 0.022, L: { foot: [-w - 0.045, 0, -0.05], out: 16 }, R: { foot: [w, 0, 0.02], out: 9 } };
    if (kind === 'cross') { Object.assign(base.L, { hand: [0.085, 0.005 + b * 0.004, -0.215], elbow: [1, -0.9, 0.05], point: [0.9, 0.3, 0.12], palm: [0.1, -0.2, 1], curl: 26 }); Object.assign(base.R, { hand: [-0.075, -0.06 + b * 0.004, -0.25], elbow: [1, -0.9, 0.05], point: [-0.95, 0.1, 0.25], palm: [0, 0.1, 1], curl: 20 }); base.turn = s * 14; }
    else if (kind === 'talk') { const g = Math.sin(t * 6 * Math.PI) * 0.03, h = Math.sin(t * 4 * Math.PI + 1); Object.assign(base.R, { hand: [0.17 + g, -0.09 + h * 0.05, -0.33], elbow: [0.8, -1, 0.3], point: [-0.35, 0.45 + h * 0.2, -1], palm: [-0.5, 0.8, 0.2], curl: 26 }); Object.assign(base.L, { arm: 4, el: 24, away: 11 }); base.turn = 4 + h * 5; base.nod = 1 + g * 60; }
    else if (kind === 'phone') { Object.assign(base.R, { hand: [0.06, -0.06, -0.3], elbow: [0.7, -1, 0.1], point: [-0.45, 0.75, -0.6], palm: [-0.1, 0.35, 1], curl: 42 }); Object.assign(base.L, { arm: 0, el: 20, away: 9 }); base.nod = 30 + b; base.turn = 5; base.bend = 6; }
    else { Object.assign(base.L, { arm: -4, el: 16 + b, away: 9, curl: 24 }); Object.assign(base.R, { arm: 0, el: 13 + s, away: 8, curl: 26 }); }
    return this.pose(base);
  }
  /** Weapon up. aim 0 low ready, 1 shouldered; duck folds the legs behind cover. */
  aim({ duck = 0, kick = 0, flinch = 0, sway = 0, pistol = false, stance = 0 }) {
    const drop = 0.07 + duck * 0.36, r = kick * 0.05, gy = 0.1 + sway * 0.004 - duck * 0.03, g = { x: 0.075, y: gy, z: -0.3 + r };
    return this.pose({ drop, lean: 6 + duck * 14 - flinch * 16, bend: 7 + duck * 8 - flinch * 18, yaw: pistol ? -8 : -26, twist: pistol ? 6 : 20, nod: 3 + flinch * -14, turn: sway * 2 + flinch * 12, tilt: pistol ? 0 : -6, z: 0.02,
      L: { foot: [-0.15 - stance * 0.02, 0, -0.24 - duck * 0.05], out: 6, knee: 0.1, hand: pistol ? [g.x - 0.05, g.y - 0.02, -0.47 + r] : [g.x - 0.05, g.y - 0.005, -0.52 + r], elbow: [0.55, -1, 0], point: [0.5, 0.35, -0.8], palm: [0.6, 0.9, 0], curl: 52 },
      R: { foot: [0.17, 0, 0.2 + duck * 0.06], out: 28, knee: 0.45, toe: -duck * 34, hand: pistol ? [g.x, g.y, -0.49 + r] : [g.x + 0.035, g.y - 0.045, -0.2 + r], elbow: [0.9, -0.9, 0.1], point: [-0.12, 0.2, -1], palm: [-1, 0, 0], curl: 58, trigger: 1 } });
  }
  fallen(side = 1) { const y = this.J[this.I.Hips].y; return this.pose({ free: true, dead: true, lean: -86, roll: 7 * side, drop: y - 0.125, z: 0.55, bend: -4, twist: 14 * side, L: { hip: 12 + 14 * side, kn: 26 + 20 * side, ab: 10, toe: -28, arm: 30 + side * 40, away: 58, el: 34 }, R: { hip: 14 - 10 * side, kn: 22 - 16 * side, ab: 14, toe: -24, arm: -10 - side * 14, away: 44, el: 46 } }); }
}
