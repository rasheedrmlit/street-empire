import * as THREE from 'three';
import { SURFERS, BOARDS, SPOTS, WEATHER, TIMES, feet } from './data.js';
import { Wave } from './wave.js';
import { ripples, matter } from './noise.js';
import { Sky, SKY } from './sky.js';
import { Ocean } from './ocean.js';
import { Spray } from './spray.js';
import { Place } from './places.js';
import { Surfer, POSES, blend, mirror } from './surfer.js';
import { makeBoard, boardSVG } from './boards.js';
import { Ride, NONE, pilot } from './ride.js';
import { Sound } from './sound.js';
import { LESSONS, School } from './lessons.js';
import * as C from './career.js';
import { CLUB, club, purse } from './clubhouse.js';

const $ = (id) => document.getElementById(id), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), by = (l, id) => l.find((x) => x.id === id) || l[0], damp = (k, dt) => 1 - Math.exp(-k * dt);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('groundswell-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('groundswell-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const pick = { surfer: 'koa', board: 'short', spot: 'pipeline', weather: 'trade', time: 'morning', ...store.get('pick', {}) }, best = store.get('best', {});
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, 1, 0.12, 9000), sound = new Sound();
let ratio = Math.min(devicePixelRatio || 1, 1.75), phone = Math.min(innerWidth, innerHeight) < 560;
const matTex = matter(256); SKY.tMat.value = matTex;
const wave = new Wave(), sky = new Sky(renderer, scene), ocean = new Ocean(scene, wave, ripples(256), matTex, phone ? 0.6 : 1), spray = new Spray(scene, wave, matTex), place = new Place(scene, matTex);
sky.onThunder = () => sound.thunder();
const rider = new THREE.Group(), deck = new THREE.Group(); scene.add(rider, deck);
let surfer = null, board = null, mode = 'menu', ride = null, heat = null, t = 0, view = 0, shore = 100, phiV = -1.4, up = 0, carve = 0, popped = 0, flying = null, crouch = 0.35, windV = 0, stroking = 0, last = 0, paused = false; const S = () => by(SURFERS, pick.surfer), B = () => by(BOARDS, pick.board), P = () => by(SPOTS, pick.spot), W = () => by(WEATHER, pick.weather);
// hub is what the panel shows: quick surf, career or lessons. school is the lesson being taught, career the saved surfer.
let hub = 'quick', career = store.get('career', null), school = null, picked = null, pace = 1; if (career?.v !== 1) career = null;
const eye = V(0, 3, 10), aim = V(), cache = {};

function size() { phone = Math.min(innerWidth, innerHeight) < 560; renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; spray.pts.material.uniforms.uPx.value = innerHeight * ratio * 0.95; frameMenu(); }
function frameMenu() { const w = innerWidth, h = innerHeight; if (mode !== 'menu') camera.clearViewOffset(); else if (w > 860) camera.setViewOffset(w, h, Math.min(250, w * 0.17), 0, w, h); else camera.setViewOffset(w, h, 0, h * 0.27, w, h); camera.updateProjectionMatrix(); }
addEventListener('resize', size);

// ---- Setting the scene ---------------------------------------------------------------------
async function setSurfer() { const id = pick.surfer; const s = cache[id] ||= await Surfer.load(id); if (pick.surfer !== id) return; if (surfer) rider.remove(surfer.root); surfer = s; rider.add(s.root); s.snap(standing()); }
function setBoard() { if (board) { deck.remove(board); board.userData.dispose(); } board = makeBoard(B(), (hub === 'career' && career && C.decal(career)) || undefined); deck.add(board); }
function setSky() { sky.set(W(), by(TIMES, pick.time), P().dir); ocean.u.uChop.value = W().chop; ocean.u.uRain.value = W().rain; ocean.u.uOff.value = W().wind > 0 ? 1 : 0; }
function setSpot() { wave.set(P()); ocean.set(P(), W()); place.build(P()); setSky(); if (mode === 'menu') beach(); }
function beach() { wave.scroll = 0; wave.mature = 6; wave.amp = 1; wave.peel = -30; shore = 34 + P().h * 9; spray.cut(); }
const standing = () => (S().goofy ? mirror : (x) => x)(POSES.stand({ t }));

// ---- Water height the way the shader sees it, for floating things ---------------------------
const sea = (x, y) => { const c = W().chop, s = Math.sin; return c * (0.1 * s(y * 0.55 + x * 0.11 + t * 1.5) + 0.07 * s(y * 0.9 - x * 0.43 + t * 1.9) + 0.045 * s(x * 1.1 + y * 0.7 - t * 1.6) + 0.03 * s(x * 2.1 - y * 1.7 + t * 2.4) + 0.06 * s(y * 0.33 - x * 0.19 + t * 1.15) + 0.022 * s(x * 2.7 + y * 2.9 + t * 3.1)) + 0.05 * s(y * 0.21 + x * 0.03 + t * 0.7); };
const lifted = (p) => { p.y += sea(p.x, p.m + wave.scroll) * (1 - 0.8 * soft(clamp((p.y / wave.h - 0.02) / 0.28))); return p; }, soft = (k) => k * k * (3 - 2 * k);

spray.lift = lifted;
/** How far q is under the water, measured square to the face near u0. */
function depth(q, u0) { const S = q.x * wave.dir, o = V(), o2 = V(); let b = 1e9, bu = u0; for (let i = -9; i <= 9; i++) { const u = clamp(u0 + i * 0.013); wave.at(S, u, o); const e = (q.y - o.y) ** 2 + (q.z - o.z) ** 2; if (e < b) { b = e; bu = u; } } wave.at(S, bu - 0.006, o); wave.at(S, bu + 0.006, o2); const ty = o2.y - o.y, tz = o2.z - o.z, l = Math.hypot(ty, tz) || 1; lifted(o); return ((q.z - o.z) * ty - (q.y - o.y) * tz) / l; }
function place3(dt) {
  const r = ride, d = wave.dir, sp = P(), H = sp.h, b = B(); let pos, fwd, n, u;
  const flat = r.phase === 'wait' && r.m >= 6 * H; phiV += ((r.phase === 'wait' ? -1.5 : r.phase === 'caught' ? -1.2 : r.phi) - phiV) * damp(r.phase === 'ride' ? 14 : 5, dt);
  if (flat) { pos = V(r.S * d, 0, r.m); pos.m = r.m; lifted(pos); { let top = pos.y; for (const k of [0.42, 0.2, -0.2, -0.42]) top = Math.max(top, 0.75 * sea(pos.x, r.m + k * b.len + wave.scroll) + 0.25 * pos.y); r.ride0 = (r.ride0 ?? top) + (top - (r.ride0 ?? top)) * damp(9, dt); pos.y = Math.max(pos.y, r.ride0) + 0.05; } n = UP.clone(); fwd = V(0.12 * d, 0, 1).normalize(); r.fr = null; } else {
    const f = r.phase === 'wait' ? r.f : r.f, fr = r.fr = wave.frame(r.S, clamp(f, -1.5, 1)); u = r.back ? Math.max(0.2, fr.u - r.back * 0.16) : r.phase === 'wait' ? wave.uAt(r.S, r.m) : fr.u; pos = lifted(wave.at(r.S, u)); const hl = b.len * 0.36, c = Math.cos(phiV), s = Math.sin(phiV), at = (k) => (r.back || r.phase === 'wait' && f > 1 ? wave.at(r.S + c * k, clamp(u - s * k / fr.len * 0.33)) : wave.at(r.S + c * k, wave.uOf(r.S + c * k, clamp(f + s * k / fr.len, -1.5, 1.02))));
    const a = at(hl), z = at(-hl); fwd = a.clone().sub(z).normalize(); n = fr.n.clone(); const sag = lifted(a).add(lifted(z)).multiplyScalar(0.5).sub(pos).dot(n); pos.addScaledVector(n, clamp(sag, 0, 0.5) * 0.85); const cs = clamp(n.dot(fr.n), -1, 1); pos.addScaledVector(fr.n, b.wide * 0.45 * Math.sqrt(1 - cs * cs)); if (n.y < 0) n.y *= -0.3; n.lerp(UP, 0.42 + 0.18 * clamp(1 - n.y)).addScaledVector(fwd, -n.dot(fwd)).normalize(); r.m1 = wave.at(r.S, u).m; }
  if (r.phase === 'air') { pos.y += r.lift; n.lerp(UP, 0.5).normalize(); fwd.applyAxisAngle(n, r.spin * d); fwd.y += 0.5 * (0.5 - r.at / r.aT); fwd.normalize(); }
  if (r.phase === 'out') { const top = Math.max(0, wave.surface(r.S, pos.z)) + sea(pos.x, pos.z + wave.scroll); pos.y = Math.max(pos.y, top + 0.05); n.lerp(UP, 0.8).normalize(); fwd.addScaledVector(n, -fwd.dot(n)).normalize(); }
  // Lean the board onto its rail
  const roll = clamp(-r.turn * 0.17, -0.55, 0.55) * d * (r.phase === 'ride' ? 1 : 0); n.applyAxisAngle(fwd, -roll * -1); const x = V().crossVectors(n, fwd).normalize(), z = V().crossVectors(x, n).normalize(), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, n, z));
  if (r.fr && (r.phase === 'ride' || r.phase === 'caught')) { let dp = 0; for (const [a, c] of [[0, 0], [0.4, 0], [-0.4, 0], [0.12, 0.45], [0.12, -0.45], [-0.25, 0.4], [-0.25, -0.4]]) dp = Math.max(dp, depth(pos.clone().addScaledVector(z, a * b.len).addScaledVector(x, c * b.wide), u)); r.up = (r.up || 0) + (clamp(dp - 0.02, 0, 0.6) - (r.up || 0)) * damp(25, dt); pos.addScaledVector(r.fr.n, r.up); }
  r.pos = pos; r.n = n; r.fwd = fwd; return { pos: pos.clone().addScaledVector(n, b.thick * 0.4 - 0.03 - Math.abs(roll) * b.wide * 0.3), q };
}

/** Tell the sea where the deck is, so it leaves it dry. */
function dry(on) { const u = ocean.u; u.uDeckS.value.set(on ? B().len * 0.47 : 0, B().wide * 0.45); if (on) { deck.updateMatrixWorld(); u.uDeck.value.copy(deck.matrixWorld).invert(); } }

function animate(dt) {
  const r = ride, s = S(), b = B(), flip = s.goofy ? mirror : (p) => p; let p;
  if (r.phase === 'wipe' || (r.phase === 'done' && r.why === 'wipe')) return tumble(dt);
  const T = place3(dt); ride.deckPos = T.pos; deck.position.copy(T.pos); deck.quaternion.copy(T.q); rider.position.copy(T.pos); rider.quaternion.copy(T.q); rider.visible = true; dry(true);
  const side = clamp(r.turn / (b.turn * 0.85), -1, 1) * wave.dir, sd = s.goofy ? -side : side; windV += (sd - windV) * damp(7, dt); const rough = clamp(W().chop * r.V / 26 + (r.foam ? 0.8 : 0) + (1 - r.balance) * 0.9);
  if (r.phase === 'wait' || r.phase === 'caught') { up = 0; p = r.pw < 0.04 && r.f < -1 ? POSES.sit({ t, len: b.len }) : POSES.paddle({ phase: r.stroke, effort: 0.4 + 0.6 * r.pw, len: b.len }); if (r.phase === 'caught') p = blend(p, POSES.push(), clamp((r.pt - 0.05) * 3)); }
  else {
    up = Math.min(1, up + dt * 2.6); const inT = r.tube > 0.05, small = wave.h < 2 ? 0.08 : 0, want = clamp(0.32 + small + Math.abs(r.turn) / b.turn * 0.35 + (r.f < 0.1 ? 0.2 : 0) + (1 - r.balance) * 0.25 + (r.stall ? 0.4 : 0) + (r.phi < -0.7 && wave.h > 6 ? 0.3 : 0) - (b.id === 'log' ? 0.12 : 0) + 0.07 * Math.sin(t * 1.7)); crouch += (want - crouch) * damp(6, dt);
    p = POSES.ride({ t, crouch, lean: -windV, wind: windV, rough, wide: wave.h > 6 ? 1.3 : 1, len: b.len }); if (inT) p = POSES.tube({ t, drag: 1 }); if (r.nose > 0.02) p = blend(p, POSES.hang({ t, len: b.len }), r.nose * r.nose * (3 - 2 * r.nose)); if (r.phase === 'air') p = POSES.air({ t }); if (r.phase === 'out' && r.pts > 900) p = POSES.claim({ t }); if (up < 1) p = blend(POSES.push(), p, up * up * (3 - 2 * up));
  }
  const pull = r.phase === 'wait' || r.phase === 'caught'; stroking = pull && p.pitch > 40 ? Math.min(1, stroking + dt * 1.4) : 0; surfer.ease(flip(p), dt, pull ? 160 : r.phase === 'air' ? 170 : 120, pull ? 0.6 + 1.6 * stroking : up < 1 ? 1.1 : r.phase === 'air' ? 0.6 : 0.42); surfer.setWet(Math.min(1, surfer.wet + dt * 0.2));
  // Trail and spray
  if (r.phase === 'ride' && r.fr) {
    const tail = r.pos.clone().addScaledVector(r.fwd, -b.len * 0.36), tn = Math.abs(r.turn), k = tn * r.V / P().peel; spray.mark(r.S - Math.cos(phiV) * b.len * 0.3, r.m1 + Math.sin(phiV) * b.len * 0.3 * -1, 0.13 + b.wide * 0.18 + k * 0.05 + wave.h * 0.012, clamp(0.55 + k * 0.2)); const sg = Math.sign(r.turn), o = r.fr.up.clone().multiplyScalar(-sg * (0.8 + k * 1.4)).addScaledVector(r.fr.n, 0.8 + k * 0.7).addScaledVector(r.fwd, -0.3 * r.V * 0.2); if (sg < 0 && r.f > 0.6) o.y += 1.6;
    carve = k; const amt = Math.min(16, Math.max(0, k - 0.75) * 9 + 0.5 + r.V * 0.05 + (r.carved > 0 ? 8 : 0)); spray.fan(tail, o, Math.floor(amt * dt * 60 + Math.random()), 0.8 + wave.h * 0.05); r.carved = Math.max(0, (r.carved || 0) - dt); if (k > 1.5 && !r.sl) { sound.slash(); r.sl = true; } if (k < 0.7) r.sl = false;
  } else carve = 0;
}
function tumble(dt) {
  dry(false); const r = ride; if (!flying) { flying = { p: rider.position.clone(), v: r.fwd.clone().multiplyScalar(r.V * 0.55).addScaledVector(r.n, 2.4), q: rider.quaternion.clone(), w: V(Math.random() - 0.3, Math.random() - 0.5, Math.random() - 0.5).normalize(), wet: false, bp: deck.position.clone(), bv: r.fwd.clone().multiplyScalar(r.V * 0.4).add(V(0, 4.2, 1)), t: 0 }; flying.v.y += 1.6; }
  const F = flying; F.t += dt; const wat = (p) => Math.max(0, wave.surface(p.x * wave.dir, p.z)) + sea(p.x, p.z + wave.scroll);
  if (!F.wet) { F.v.y -= 9.8 * dt; F.p.addScaledVector(F.v, dt); F.q.premultiply(new THREE.Quaternion().setFromAxisAngle(F.w, dt * 5)); if (F.t > 0.18 && F.p.y < wat(F.p) + 0.15 || F.t > 2) { F.wet = true; F.wt = 0; spray.splash(F.p, 90, 2 + wave.h * 0.22); sound.splash(1 + wave.h * 0.04); } } else { F.wt += dt; F.p.z += dt * 1.2; const s = wat(F.p); if (F.wt < 1.5) F.p.y = s - 0.6 - F.wt * 1.6; else { F.q.slerp(new THREE.Quaternion().setFromAxisAngle(UP, 0.4), damp(8, dt)); F.p.y += (s - 1.28 * surfer.s - F.p.y) * damp(3.2, dt); } }
  F.bv.y -= 9.8 * dt; F.bp.addScaledVector(F.bv, dt); const bs = wat(F.bp); if (F.bp.y < bs) { F.bp.y = bs; F.bv.multiplyScalar(0.9); F.bv.y = Math.abs(F.bv.y) * 0.3; } deck.position.copy(F.bp); deck.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.25 + 0.15 * Math.sin(t * 3), 1 + F.t * 0.4, 0.3 * Math.sin(t * 2.3))), damp(3, dt));
  rider.position.copy(F.p); rider.quaternion.copy(F.q); rider.visible = !(F.wet && F.wt < 1.4); const tread = F.wet && F.wt > 1.4; surfer.ease(tread ? { ...POSES.fall({ t: t * 0.4 }), bend: 6, look: 10, twist: 0, side: 0, nod: -4, lhx: 0.8, lhy: 0.12, lhz: 0.35, rhx: -0.8, rhy: 0.12, rhz: 0.35 } : POSES.fall({ t }), dt, 80);
}

function shoot(dt) {
  const r = ride, sp = P(), d = wave.dir, H = wave.h, p = rider.position, wait = r.phase === 'wait' || r.phase === 'caught', port = innerWidth < innerHeight, far = port ? 1.35 : 1; let e = V(), a = V(), k = 5, fov = port ? 66 : 54;
  if (wait) { e.set(p.x - d * (3.4 + H * 0.12), p.y + 1.5 + H * 0.1, p.z + (5 + H * 0.5) * far); a.set(p.x + d * 1.4, p.y + 0.5 + Math.min(4, H * 0.24), p.z - 3); k = 3.5; }
  else if (r.phase === 'wipe') { e.set(p.x - d * (5 + H * 0.4), Math.max(2.4, p.y + 1.6) + H * 0.12, p.z + 7 + H * 0.7); a.copy(p); k = 2; }
  else if (r.inT && view !== 1) { const q = clamp((r.S - wave.peel) / H - Math.max(0.55, 2.6 / H), 0.12, 1), c = wave.at(wave.peel + q * H, wave.uOf(wave.peel + q * H, 0.28)); e.set(c.x, c.y + H * 0.05, c.z + H * (0.16 + 0.16 * sp.hollow)); a.set(p.x + d * 2, p.y + 0.7, p.z + 0.3); k = 9; fov = 76; }
  else if (view === 2) { e.copy(p).addScaledVector(r.fwd, -1.7).addScaledVector(r.n, 2.05); a.copy(p).addScaledVector(r.fwd, 6).addScaledVector(r.n, 0.8); k = 16; fov = 78; }
  else if (view === 1) { e.set(p.x + d * (5 + H * 0.5), 1.6 + H * 0.42, p.z + (9 + H * 1.7) * far); a.set(p.x + d * 1.5, p.y + 0.6, p.z); k = 4; fov = 44; }
  else { // Stay on the open side of the falling lip, or it hides the surfer
    const b0 = (3.7 + H * 0.34) * far, bk = Math.min(b0, Math.max(-0.35 * H, r.S - wave.peel - (0.35 + 0.75 * sp.hollow) * H)); e.set(p.x - d * bk, p.y + 1.25 + H * 0.17, p.z + (2.3 + H * 0.5) * far + (b0 - bk) * 0.8); a.set(p.x + d * (3.2 + H * 0.45) * clamp(bk / b0, 0.15, 1) * (port ? 0.4 : 1), p.y + 0.55 - H * 0.02, p.z - 0.2 + H * 0.04); if (r.phase === 'out' && r.why === 'kick') { e.y += H * 0.9; } }
  const wy = wave.surface(e.x * d, e.z) + sea(e.x, e.z + wave.scroll) + 0.45; const inside = !!r.inT && view !== 1; if (!inside) e.y = Math.max(e.y, wy + 0.15);
  if (![e.x, e.y, e.z, a.x, a.y, a.z].every(Number.isFinite)) return; // one bad frame must never stick in the camera and black out the picture
  if (!Number.isFinite(eye.x + eye.y + eye.z + aim.x + aim.y + aim.z + camera.fov)) { last = null; camera.fov = fov; }
  const c = damp(k, dt), lead = r.V * dt * (r.phase === 'ride' || r.phase === 'air' ? 1 : 0); if (last !== r || r.inside !== inside) { eye.copy(e); aim.copy(a); last = r; r.inside = inside; } eye.x += lead * d * Math.cos(phiV); aim.x += lead * d * Math.cos(phiV); eye.lerp(e, c); aim.lerp(a, damp(k * 1.7, dt)); if (!inside) eye.y = Math.max(eye.y, wave.surface(eye.x * d, eye.z) + sea(eye.x, eye.z + wave.scroll) + 0.35); camera.position.copy(eye);
  const jolt = calm ? 0 : clamp((r.foam ? 0.05 : 0) + (r.tube > 0.1 ? 0.012 : 0) + r.V * 0.0004 * W().chop) * (1 + H * 0.05); camera.position.x += jolt * Math.sin(t * 31); camera.position.y += jolt * Math.sin(t * 27 + 1); camera.lookAt(aim); camera.rotation.z += calm ? 0 : clamp(r.turn * 0.012, -0.04, 0.04) * d; camera.fov += (fov + clamp(r.V - 8, 0, 14) * 0.35 - camera.fov) * damp(3, dt); camera.updateProjectionMatrix();
  sky.blocked = wave.surface(eye.x * d, eye.z - H * 0.8) > eye.y + H * 0.15;
}

function menuScene(dt) {
  wave.peel += P().peel * dt * 0.8; if (wave.peel > 90 + wave.h * 14) wave.amp = Math.max(0, wave.amp - dt * 0.3); if (wave.amp <= 0) { wave.peel = -30 - wave.h * 6; wave.mature = 0; } if (wave.peel < 60) { wave.amp = Math.min(1, wave.amp + dt * 0.3); wave.mature = Math.min(6, wave.mature + dt * 1.4); } wave.scroll += dt * 1.2;
  const d = 5.5, z = shore + d, y = place.y(0, d), c = Math.cos(0.12), wide = innerWidth > 860; rider.visible = true; rider.position.set(0, y, z); rider.rotation.set(0, 0.25 + 0.05 * Math.sin(t * 0.2), 0); const b = B(), g = S().goofy ? 1 : -1; surfer.ease(standing(), dt, 60); surfer.setWet(Math.max(0.25, surfer.wet - dt * 0.05));
  // Board stands on its tail beside the surfer, deck to the camera
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI)); deck.quaternion.copy(rider.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), g * -0.05)).multiply(q); deck.position.copy(V(g * (0.4 + b.wide * 0.32), b.len / 2 - 0.05, -0.04).applyQuaternion(rider.quaternion)).add(rider.position); void c;
  const far = (wide ? 3.7 : 5.1) + Math.max(0, b.len - 1.9) * 1.1, sway = calm ? 0 : Math.sin(t * 0.13) * 0.35; camera.fov = 40; camera.position.set(sway + 0.35, y + 1.5, z + far); camera.lookAt(-0.12, y + 1.12 + Math.max(0, b.len - 2.2) * 0.22, z); camera.updateProjectionMatrix(); sky.blocked = false;
}

// ---- Input -----------------------------------------------------------------------------------
const keys = {}, held = {}, input = { ...NONE }, MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'drive', KeyW: 'drive', ArrowDown: 'stall', KeyS: 'stall', Space: 'jump' }; let stick = 0;
addEventListener('keydown', (e) => { if (mode !== 'surf' || $('box').open) return; if (e.code === 'KeyC' && !e.repeat) $('cam').click(); if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) { e.preventDefault(); pauseBox(); } if (MAP[e.code]) { keys[MAP[e.code]] = true; e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } });
addEventListener('keyup', (e) => { if (MAP[e.code]) keys[MAP[e.code]] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in held) held[k] = false; stick = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'surf' && !$('box').open) pauseBox(); });
const read = () => { input.steer = clamp((keys.r ? 1 : 0) - (keys.l ? 1 : 0) + stick, -1, 1); for (const k of ['drive', 'stall', 'jump']) input[k] = !!(keys[k] || held[k]); return input; };
{ const el = $('stick'), nub = el.firstElementChild, mv = (e) => { const b = el.getBoundingClientRect(); stick = clamp((e.clientX - b.left - b.width / 2) / 44, -1, 1); nub.style.transform = `translateX(${stick * 40}px)`; }; el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); mv(e); }); el.addEventListener('pointermove', (e) => { if (el.hasPointerCapture(e.pointerId)) mv(e); }); const off = () => { stick = 0; nub.style.transform = ''; }; el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off);
  $('pads').querySelectorAll('button').forEach((b) => { const k = b.dataset.k, set = (v) => { held[k] = v; b.classList.toggle('held', v); }; b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false)); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }); if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch'); }

// ---- Heat ------------------------------------------------------------------------------------
const f1 = (x) => x.toFixed(1), touch = () => document.body.classList.contains('touch');
function begin(free, o = {}) { sound.start(); school = o.lesson === undefined ? null : new School(o.lesson); document.body.classList.toggle('school', !!school); heat = { free, n: o.career ? career.event.waves.length : 0, of: o.career ? C.WAVES : 4, waves: o.career ? [...career.event.waves] : [], career: !!o.career }; $('lesson').hidden = !school; $('cue').hidden = !!school; light(); mode = 'surf'; $('menu').hidden = true; $('hud').hidden = false; camera.clearViewOffset(); sound.horn(); next(); }
function next() {
  heat.n++; { const [s, b] = heat.career ? C.tuned(career, S(), B()) : [S(), B()]; ride = new Ride(wave, school ? { ...P(), len: 80 } : P(), b, s, W()); if (school && school.i > 1) ride.m = Math.min(ride.m, 8 * wave.h); } flying = null; up = 0; phiV = -1.5; spray.cut(); shore = wave.speed * ((school ? 60 : P().len) + (P().h > 6 ? 26 : 16)) + 80 + P().h * 4; $('wavno').textContent = heat.career ? `${C.ROUNDS[career.event.round]}, wave ${heat.n} of ${heat.of}` : heat.free ? `Wave ${heat.n}` : `Wave ${heat.n} of ${heat.of}`; $('pop').textContent = ''; cueText = null; list(); { const n = heat.career ? C.needed(career) : 0, e = $('need'); e.hidden = !heat.career || !career.event.waves.length; e.textContent = n === null ? 'Two good waves could still do it' : n ? `Need ${f1(n)} to go through` : 'You are going through'; if (heat.career && career.event.round === 2) e.textContent = n === null ? 'Out of reach on one wave' : n ? `Need ${f1(n)} to lead` : 'You are leading'; } if (document.activeElement) document.activeElement.blur();
}
function list() { const top = [...heat.waves].sort((a, b) => b - a).slice(0, 2); $('heatlist').replaceChildren(...heat.waves.slice(-6).map((s) => { const l = document.createElement('li'); l.textContent = f1(s); const i = top.indexOf(s); if (i >= 0) { l.className = 'top'; top.splice(i, 1); } return l; })); }
let cueText = null; const cue = (s, now = false) => { if (s === cueText) return; cueText = s; $('cue').textContent = s; $('cue').className = now ? 'now' : ''; };
function pop(name, pts, big) { const p = document.createElement('p'); p.textContent = pts ? `${name}  +${pts}` : name; if (big) p.className = 'big'; $('pop').append(p); while ($('pop').children.length > 3) $('pop').firstChild.remove(); setTimeout(() => p.remove(), 1900); }
function prompts() {
  const r = ride, tc = touch(), k = (a, b) => (tc ? b : a);
  if (r.phase === 'wait') cue(r.f > 0 || r.m < 6 * wave.h + 2 ? (r.pw >= r.need ? 'Here it comes. Get ready to stand.' : k('Keep paddling: hold W', 'Keep paddling')) : r.pw > 0.1 ? 'Match the speed of the wave' : k('Wave coming. Hold W to paddle', 'Wave coming. Hold Paddle')); else if (r.phase === 'caught') cue(k('Space: stand up!', 'Stand up!'), true);
  else if (r.phase === 'ride') { if (r.foam) cue(k('White water! Pump with W', 'White water! Pump')); else if (r.tube > 0.3) cue('Hold your line'); else if (r.warned) cue('Closing out. Turn up and over the back to finish clean'); else if (heat.n === 1 && r.rideT < 9 && !heat.free) { const wall = wave.dir > 0 ? k('A', 'left') : k('D', 'right'), sand = wave.dir > 0 ? k('D', 'right') : k('A', 'left'); cue(r.rideT < 4.5 ? (tc ? `Steer ${wall} to climb, ${sand} to drop` : `${wall} turns up the face, ${sand} turns down`) : k('W pumps for speed. S stalls into the barrel', 'Pump for speed. Stall for the barrel')); } else if (r.q > 7) cue(k('Out on the shoulder. Cut back, or stall with S', 'Out on the shoulder. Cut back or stall')); else cue(''); }
  else if (r.phase === 'air') cue(''); else if (r.phase === 'wipe') cue(r.tip || ''); else cue('');
}
function react() {
  for (const e of ride.events.splice(0)) {
    if (e.type === 'trick') { pop(e.name, e.pts, e.big); if (e.big) sound.chime(true); else sound.chime(false); } if (e.type === 'tube') pop('In the barrel', 0, true); if (e.type === 'air') sound.slash(); if (e.type === 'land') sound.splash(0.5); if (e.type === 'hit') pop('Bounced off the lip', 0); if (e.type === 'wipe') pop(e.title, 0, true);
    if (e.type === 'up') { spray.splash(ride.pos || rider.position, 14, 1); } if (e.type === 'done') { landed(); return; } }
}
// ---- Lessons ---------------------------------------------------------------------------------
/** Ring the control the lesson is about, on the touch pads or as key caps on the card. */
function light() {
  const on = school && !school.over ? school.keys(wave.dir) : [], st = $('stick'), side = school && on.length > 1 && on.includes('l') && on.includes('r') ? (school.memo.hi || (school.now.id === 'turn' && ride?.f > 0.6) ? on[1] : on[0]) : on.find((k) => k === 'l' || k === 'r'); if (side) st.dataset.lit = side; else delete st.dataset.lit;
  $('pads').querySelectorAll('button').forEach((b) => b.classList.toggle('lit', on.includes(b.dataset.k) && (b.dataset.k !== 'jump' || school.now.id !== 'air' || ride?.f > 0.6))); if (!school || school.over) return; const k = $('lkeys'), names = { l: 'A', r: 'D', drive: 'W', stall: 'S', jump: 'Space' }, id = on.join();
  if (k.dataset.id !== id) { k.dataset.id = id; k.replaceChildren(...on.map((q) => { const e = document.createElement('kbd'); e.textContent = names[q]; e.dataset.k = q; return e; })); } for (const e of k.children) e.classList.toggle('held', !!keys[e.dataset.k]);
}
let goodT = 0;
function teach(dt, real, i) {
  const r = ride, L = school; School.ease(r, L.over ? 'finish' : L.now.id); if (goodT > 0) { goodT -= real; if (goodT <= 0) { $('lesson').classList.remove('good'); if (L.over) $('lesson').hidden = true; } }
  if (L.over) return; const was = L.now, res = L.step(r, i, dt, real, r.events); if (res) { sound.chime(true); goodT = 1.1; $('lesson').classList.add('good'); $('lname').textContent = `${was.title}: done`; $('ltext').textContent = L.over ? 'That is every move. Enjoy the last of this wave.' : `Next: ${L.now.title.toLowerCase()}.`; $('lbar').style.transform = 'scaleX(1)'; $('lkeys').hidden = true; const d = store.get('lessons', []); if (!d.includes(was.id)) { d.push(was.id); store.set('lessons', d); } L.fresh = 0; light(); return; }
  if (goodT > 0) { L.fresh = 0; return; } $('lkeys').hidden = false; $('lstep').textContent = `Lesson ${L.i + 1} of ${LESSONS.length}`; $('lname').textContent = L.now.title; const tx = L.now.at.includes(r.phase) ? L.text(touch(), wave.dir) : r.phase === 'wipe' ? 'You fell. No harm done, here comes another wave.' : L.i > 1 ? 'Catching a wave for you. Get ready.' : 'Another wave is on its way.'; if ($('ltext').textContent !== tx) $('ltext').textContent = tx; $('lbar').style.transform = `scaleX(${L.p.toFixed(3)})`; light();
}
$('lskip').onclick = () => { if (!school || school.over) return; school.i++; school.start(); if (school.over) graduate(); document.activeElement.blur(); }; $('lend').onclick = () => { toMenu(); };
function graduate() {
  const d = store.get('lessons', []), all = d.length >= LESSONS.length; school = null; ride = null; $('lesson').hidden = true; document.body.classList.remove('school'); light(); store.set('learned', true);
  box(all ? 'You know the moves' : 'End of the lesson', [all ? 'Everything else is choosing the right one at the right moment. Turns near the breaking lip score most.' : `${d.length} of ${LESSONS.length} moves done. Come back for the rest any time.`], '', [], [['Back to menu', toMenu], ['Start a career', () => { toMenu(); go('career'); }, 1]]);
}

// ---- Career ----------------------------------------------------------------------------------
const saveCareer = () => store.set('career', career);
/** Finish a career wave: the rules decide what happens, this tells the story. */
function careerWave(sc) {
  const r = ride, me = S().name, res = C.wave(career, r.why === 'missed' ? 0 : sc, { counts: r.count, tube: r.tubeBest }); saveCareer(); const lv = res.up ? [`Level ${career.level}. You have ${career.sp} skill point${career.sp > 1 ? 's' : ''} to spend.`] : [], table = (t) => t.map((q, i) => [`${i + 1}. ${q.me ? me : q.name}`, f1(q.total)]), said = r.why === 'missed' ? 'You missed that one. ' : r.why === 'wipe' ? `${r.title}. ` : '';
  if (res.more) { const n = C.needed(career), fin = career.event.round === 2; box(`${f1(career.event.waves.at(-1))} for that wave`, [said + (n === null ? 'You cannot catch the leaders with one wave now, so make them both count.' : n ? `You need ${f1(n)} to ${fin ? 'take the lead' : 'go through'}.` : fin ? 'You are leading the final.' : 'You are in a qualifying place.'), ...lv], '', table(C.board(career)), [['Save and leave', toMenu], ['Next wave', next, 1]]); return; }
  if (res.through) { const w = C.ROUNDS[career.event.round]; box(`Through to the ${w.toLowerCase()}`, [`${said}You finished ${C.nth(res.place)} in the heat.`, ...lv], '', table(res.table), [['Save and leave', toMenu], [`Surf the ${w.toLowerCase()}`, () => begin(false, { career: true }), 1]]); return; }
  sound.horn(); const rows = [['Prize money', C.money(res.prize)], ['New followers', C.fansText(res.fans)], ['Ranking points', String(res.points)], ...res.paid.map((p) => [`${p.name}: ${p.text.toLowerCase()}`, p.cash ? C.money(p.cash) : ''])], home = () => { toMenu(); if (res.season) seasonOver(res.season); };
  box(res.place === 1 ? `You won the ${res.event.name}` : `${C.nth(res.place)} at the ${res.event.name}`, [res.place === 1 ? 'Nobody on the beach will forget that final.' : res.place <= 4 ? 'You made the final. That gets noticed.' : `${said}Out in the ${res.place <= 6 ? 'semifinal' : 'quarterfinal'}. Train up, then try the next stop.`, ...lv], '', rows, [['See the tour', home, 1]]);
}
function seasonOver(q) { box(q.rank === 1 ? `Season ${q.season} champion` : `Season ${q.season}: ${C.nth(q.rank)}`, [q.prize ? `Season bonus: ${C.money(q.prize)}.` : 'The top three share the season bonus. Bigger events carry more points.'], '', q.table.map((x, i) => [`${i + 1}. ${x.me ? S().name : x.name}`, String(x.points)]), [[`Start season ${career.season}`, () => draw(), 1]]); }
/** Put a whole set-up on the beach at once without touching the quick-surf choice. */
async function dress(o) { const ch = Object.keys(o).filter((k) => o[k] !== undefined && pick[k] !== o[k]); Object.assign(pick, Object.fromEntries(ch.map((k) => [k, o[k]]))); const logo = (hub === 'career' && career && C.decal(career)) || ''; if (ch.includes('board') || logo !== dress.logo) { dress.logo = logo; setBoard(); } if (ch.includes('spot')) setSpot(); else if (ch.includes('weather') || ch.includes('time')) setSky(); if (ch.includes('surfer')) await setSurfer(); }
const lessonSet = () => ({ ...store.get('pick', {}), board: 'fish', spot: 'waikiki', weather: 'clear', time: 'morning' });
async function go(k) { hub = k; tab = k === 'career' ? 'tour' : k === 'quick' ? 'surfer' : ''; if (k === 'quick') await dress({ surfer: 'koa', board: 'short', spot: 'pipeline', weather: 'trade', time: 'morning', ...store.get('pick', {}) }); if (k === 'learn') await dress(lessonSet()); if (k === 'career') await clubSet(); draw(); }
function clubSet() { if (!career) return dress({ spot: 'waikiki', weather: 'clear', time: 'morning' }); const open = career.event ? [C.eventOf(career)] : C.stops(career); if (!open.some((e) => e.id === picked)) picked = (open.filter((e) => career.event || !C.barred(career, e)).at(-1) || open[0]).id; const e = open.find((q) => q.id === picked); return dress({ surfer: career.surfer, board: e.only && career.boards.includes(e.only) ? e.only : career.board, spot: e.spot, weather: e.weather, time: e.time }); }
async function act(kind, id) {
  const c = career; if (kind === 'event') { picked = id; await clubSet(); } if (kind === 'point' || kind === 'coach') C.train(c, id, kind); if (kind === 'sign' && C.sign(c, id)) { sound.start(); sound.chime(true); await clubSet(); } if (kind === 'buy' && C.buy(c, id)) await clubSet(); if (kind === 'board') { c.board = id; await clubSet(); }
  if (kind === 'retire') { box('Start a new career?', [`${S().name}'s career, money and boards will be gone for good.`], '', [], [['Start over', () => { career = null; store.set('career', null); picked = null; go('career'); }], ['Keep this one', () => {}, 1]]); return; } saveCareer(); draw(); const back = { point: 'pt-', coach: 'co-', event: 'ev-', board: 'bd-' }[kind]; if (back) $(back + id)?.focus({ preventScroll: true });
}

function landed() {
  const r = ride, sc = r.score; if (school) { if (school.over) graduate(); else next(); return; } if (heat.career) { careerWave(sc); return; } if (r.why === 'missed') { heat.miss = (heat.miss || 0) + 1; heat.waves.push(0); } else heat.waves.push(sc); list(); const two = [...heat.waves].sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0), over = !heat.free && heat.n >= heat.of, id = pick.spot, old = best[id] || { wave: 0, heat: 0 }, rec = sc > old.wave && sc > 0.5; best[id] = { wave: Math.max(old.wave, sc), heat: over ? Math.max(old.heat, two) : old.heat }; store.set('best', best);
  const sum = {}; r.tricks.forEach((q) => { const s = sum[q.name] ||= [0, 0]; s[0]++; s[1] += q.pts; }); const rows = Object.entries(sum).sort((a, b) => b[1][1] - a[1][1]).slice(0, 5), title = r.why === 'missed' ? 'Missed it' : r.why === 'wipe' ? r.title : sc > 8.5 ? 'Excellent wave' : sc > 6.5 ? 'Great wave' : sc > 4 ? 'Solid wave' : r.title;
  const note = r.why === 'missed' ? 'Start paddling as soon as the wave shows, and do not let up.' : r.why === 'wipe' ? r.tip : `${Math.round(r.dist)} m ridden, top speed ${Math.round(r.top * 3.6)} km/h${rec ? '. Your best wave here' : ''}.`;
  box(over ? 'Heat over' : title, [over ? `${title}. ${note}` : note], over ? `${f1(two)}<small> of 20, best two waves</small>` : `${f1(r.why === 'missed' ? 0 : sc)}<small> of 10</small>`, over ? heat.waves.map((s, i) => [`Wave ${i + 1}`, f1(s)]).concat(best[id].heat > two + 0.05 ? [['Your best heat here', f1(best[id].heat)]] : [['Your best heat here', 'This one']]) : rows.map(([n, [c, p]]) => [c > 1 ? `${n} × ${c}` : n, String(p)]), over ? [['Change setup', toMenu], ['Surf again', () => begin(false), 1]] : [['Change setup', toMenu], ['Next wave', next, 1]]);
}
function box(title, paras, total, rows, acts) {
  const b = $('box'); b.replaceChildren(); const h = document.createElement('h2'); h.textContent = title; b.append(h); if (total) { const p = document.createElement('p'); p.className = 'total'; p.innerHTML = total; b.append(p); } for (const s of paras) { const p = document.createElement('p'); p.textContent = s; b.append(p); }
  if (rows.length) { const d = document.createElement('dl'); rows.forEach(([a, c]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = a; y.textContent = c; d.append(x, y); }); b.append(d); } const g = document.createElement('div'); g.className = 'go'; acts.forEach(([n, f, m]) => { const q = document.createElement('button'); q.type = 'button'; q.textContent = n; if (m) { q.className = 'main'; q.autofocus = true; } q.onclick = () => { b.close(); f(); }; g.append(q); }); b.append(g); b.oncancel = (e) => { e.preventDefault(); if (paused) { b.close(); paused = false; } }; b.showModal();
}
function pauseBox() { if (mode !== 'surf' || $('box').open) return; paused = true; const go = () => { paused = false; }; box('Paused', [], '', touch() ? [['Steer', 'Left pad'], ['Paddle, pump', 'Paddle'], ['Stand, jump off the lip', 'Stand'], ['Slow into the barrel', 'Stall']] : [['Turn', 'A D or ← →'], ['Paddle, then pump', 'W or ↑'], ['Slow into the barrel', 'S or ↓'], ['Stand, then air off the lip', 'Space'], ['Spin in the air', 'A D'], ['Longboard: walk to the nose', 'Trim and hold W'], ['Camera', 'C']], [[heat.career && ride && !/wait|done/.test(ride.phase) ? 'End this wave' : 'Quit to setup', () => { paused = false; if (heat.career && ride && !/wait|done/.test(ride.phase)) { ride.why = 'quit'; landed(); } else toMenu(); }], ['Keep surfing', go, 1]]); }
function toMenu() { dry(false); mode = 'menu'; ride = null; school = null; $('lesson').hidden = true; $('cue').hidden = false; document.body.classList.remove('school'); if (hub === 'career' && career) { picked = null; clubSet().then(draw); } $('hud').hidden = true; $('menu').hidden = false; beach(); frameMenu(); surfer.snap(standing()); draw(); }
$('cam').onclick = () => { view = (view + 1) % 3; $('cam').textContent = ['Camera', 'Camera: beach', 'Camera: surfer'][view]; }; $('mute').onclick = () => { sound.mute(sound.on); $('mute').textContent = sound.on ? 'Sound on' : 'Sound off'; }; $('pause').onclick = pauseBox; $('heat').onclick = async () => {
  if (hub === 'learn') { const d = store.get('lessons', []), n = LESSONS.findIndex((l) => !d.includes(l.id)); return begin(true, { lesson: n < 0 ? 0 : n }); } if (hub === 'quick') return begin(false);
  if (!career) { career = C.newCareer(by(SURFERS, pick.surfer)); saveCareer(); picked = null; await clubSet(); return draw(); } if (!career.event) { const e = C.stops(career).find((q) => q.id === picked); if (!e || !C.enter(career, e)) return; saveCareer(); await clubSet(); } begin(false, { career: true });
};
$('free').onclick = () => { if (hub === 'quick') return begin(true); if (hub === 'learn') { store.set('lessons', []); return begin(true, { lesson: 0 }); } const q = C.rest(career); saveCareer(); picked = null; clubSet().then(draw); box('A stop at home', ['You skipped the contest to surf and train. You have a new skill point to spend.'], '', q.paid.filter((p) => p.text).map((p) => [`${p.name}: ${p.text.toLowerCase()}`, '']), [['Back to the tour', () => q.season && seasonOver(q.season), 1]]); };

// ---- Menu ------------------------------------------------------------------------------------
let tab = 'surfer'; const TABS = [['surfer', 'Surfer'], ['board', 'Board'], ['spot', 'Wave'], ['sky', 'Weather']];
const waveSVG = (s) => { const h = 6 + 32 * Math.sqrt(s.h / 16), k = s.hollow; return `<svg class="wv" viewBox="0 0 64 42" aria-hidden="true"><path fill="currentColor" d="M0 42V40C14 40 20 ${40 - h * 0.6} 30 ${40 - h}C${38 + 5 * k} ${40 - h} ${41 + 6 * k} ${40 - h * (0.85 - 0.25 * k)} ${40 + 7 * k} ${40 - h * (0.75 - 0.3 * k)}C${38 - 3 * k} ${40 - h * 0.8} ${36 - 5 * k} 39 64 40V42Z"/></svg>`; };
function item(kind, o, title, line, extra = '') { const b = document.createElement('button'); b.type = 'button'; b.className = 'pick'; b.id = `${kind}-${o.id}`; b.setAttribute('aria-pressed', String(pick[kind] === o.id)); b.innerHTML = `<b>${title}</b><span>${line}</span>${extra ? `<em>${extra}</em>` : ''}`; b.onclick = () => choose(kind, o.id); return b; }
async function choose(kind, id) { if (pick[kind] === id) return; pick[kind] = id; if (hub === 'quick') store.set('pick', pick); draw(); $(`${kind}-${id}`)?.focus({ preventScroll: true }); if (kind === 'surfer') await setSurfer(); if (kind === 'board') setBoard(); if (kind === 'spot') setSpot(); if (kind === 'weather' || kind === 'time') setSky(); }
function draw() {
  $('hubs').replaceChildren(...[['quick', 'Quick surf'], ['career', 'Career'], ['learn', 'Lessons']].map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.id = 'hub-' + k; b.textContent = n; b.setAttribute('aria-current', String(hub === k)); b.onclick = () => go(k).then(() => $('hub-' + k).focus()); return b; }));
  const mine = hub === 'career' && career, sets = hub === 'quick' ? TABS : mine ? CLUB : []; $('tabs').className = sets.length > 4 ? 'five' : ''; $('purse').hidden = !mine; $('purse').replaceChildren(...(mine ? [purse(career)] : []));
  $('tabs').replaceChildren(...sets.map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.role = 'tab'; b.id = 'tab-' + k; b.textContent = n; b.setAttribute('aria-selected', String(tab === k)); b.onclick = () => { tab = k; draw(); $('tab-' + k).focus(); }; return b; }));
  const free = $('free'), main = $('heat'); free.hidden = false; free.disabled = main.disabled = false;
  const L = $('picks'), H = (s) => { const h = document.createElement('h2'); h.textContent = s; return h; }, top = L.scrollTop, was = L.dataset.tab; L.replaceChildren(); const wrap = (a, b) => { L.scrollTop = was === hub + tab ? top : 0; L.dataset.tab = hub + tab; $('who').innerHTML = a; $('summary').innerHTML = b; };
  if (hub === 'learn') {
    const d = store.get('lessons', []), n = LESSONS.filter((l) => d.includes(l.id)).length; L.append(...LESSONS.map((l, i) => { const e = document.createElement('div'); e.className = 'less'; e.innerHTML = `<i>${d.includes(l.id) ? '✓' : i + 1}</i><b>${l.title}</b><span>${(touch() ? l.tc : l.kb).replaceAll('{up}', touch() ? 'left' : 'A').replaceAll('{down}', touch() ? 'right' : 'D')}</span>`; return e; }));
    free.hidden = !n || n === LESSONS.length; free.textContent = 'Start over'; main.textContent = !n ? 'Start lessons' : n === LESSONS.length ? 'Take them again' : 'Carry on'; return wrap('Eight short lessons on an easy wave. You cannot lose.', `A few minutes at Waikiki. ${n ? `${n} of ${LESSONS.length} done.` : 'Time slows down while you read.'}`);
  }
  if (hub === 'career' && !career) { free.hidden = true; main.textContent = 'Start career'; L.append(H('Choose who you will be'), ...SURFERS.map((s) => item('surfer', s, s.name, s.line, s.from))); const s = S(); return wrap(`<b>${s.name}</b>, ${s.age}, ${s.from}. ${s.line}`, 'Begin at small local contests with $500 and one board. Win heats, train your skills, sign sponsors and climb to the world tour.'); }
  if (mine) {
    const c = career, s = S(), ev = C.eventOf(c), e = ev || C.stops(c).find((q) => q.id === picked), why = ev ? '' : C.barred(c, e); L.append(...club(tab, c, picked, act)); free.textContent = 'Skip and train'; free.hidden = !!ev; main.textContent = ev ? `Surf the ${C.ROUNDS[ev && c.event.round].toLowerCase()}` : 'Enter event'; main.disabled = !!why;
    return wrap(`<b>${s.name}</b>, season ${c.season}. ${c.wins} event win${c.wins === 1 ? '' : 's'}.`, `<b>${e.name}</b>: ${why ? `${why}.` : `${B().name.toLowerCase()} on ${feet(P().h)} ft waves. ${P().h > B().best[1] * 1.15 ? 'That board is too small for this.' : 'Three heats, best two of three waves.'}`}`);
  }
  free.textContent = 'Free surf'; main.textContent = 'Start heat';
  if (tab === 'surfer') L.append(...SURFERS.map((s) => item('surfer', s, s.name, s.line, s.goofy ? 'Goofy' : 'Regular'))); if (tab === 'board') for (const [big, n] of [[false, 'Small boards'], [true, 'Big boards']]) L.append(H(n), ...BOARDS.filter((b) => b.big === big).map((b) => item('board', b, `${b.name} ${b.size}`, b.line, boardSVG(b)))); if (tab === 'spot') for (const [big, n] of [[false, 'Everyday waves'], [true, 'Big waves']]) L.append(H(n), ...SPOTS.filter((s) => s.big === big).map((s) => item('spot', s, s.name, `${s.where}. ${feet(s.h)} ft faces. ${s.line}`, waveSVG(s))));
  if (tab === 'sky') { const g = () => { const d = document.createElement('div'); d.className = 'grid'; return d; }, a = g(), b = g(); a.append(...WEATHER.map((w) => item('weather', w, w.name, w.wind > 0.9 ? `Offshore ${Math.round(w.wind * 1.94)} kt` : w.wind < 0 ? `Onshore ${Math.round(-w.wind * 1.94)} kt` : 'No wind'))); b.append(...TIMES.map((q) => item('time', q, q.name, `Sun at ${Math.round(q.el)}°`))); L.append(H('Weather'), a, H('Time of day'), b); }
  L.dataset.tab = hub + tab; L.scrollTop = was === hub + tab ? top : 0; const s = S(), b = B(), p = P(), over = p.h > b.best[1] * 1.15, under = p.h < b.best[0] * 0.8; $('who').innerHTML = `<b>${s.name}</b>, ${s.age}, ${s.from}. ${s.line}`; $('summary').innerHTML = `${p.name}, ${feet(p.h)} ft, on the ${b.name.toLowerCase()}. ${W().name}, ${by(TIMES, pick.time).name.toLowerCase()}. ` + (over ? '<b>That board is small for this wave: expect a fight.</b>' : under ? '<b>That board will feel slow on a wave this size.</b>' : best[p.id]?.wave ? `Your best wave here: ${f1(best[p.id].wave)}.` : '');
}

// ---- Loop ------------------------------------------------------------------------------------
let slow = 0, frames = 0, prev = 0, auto = false;
function tick(dt) {
  const real = dt; if (mode === 'surf' && school) { const L = school, want = L.over || !ride || !L.now.at.includes(ride.phase) || goodT > 0 ? 1 : L.now.id === 'stand' ? (ride.phase === 'caught' ? 0.3 : 1) : L.now.id === 'paddle' ? 1 : L.pace; pace += (want - pace) * damp(8, real); dt *= pace; } else pace = 1;
  t += dt;
  if (mode === 'menu') menuScene(dt); else { const n = Math.max(1, Math.ceil(dt / 0.017)), i = auto ? pilot(ride) : school && school.i > 1 && /wait|caught/.test(ride.phase) ? pilot(ride) : read(); ride.stall = i.stall; for (let k = 0; k < n; k++) ride.step(dt / n, i); animate(dt); if (school) teach(dt, real, i); react(); if (!ride) { ride = null; return; } if (mode === 'surf') { shoot(dt); if (!school) prompts(); const r = ride, w = r.phase === 'wait', v = w ? r.pw / r.need : r.balance; $('mname').textContent = w ? 'Paddle power' : 'Balance'; $('bal').style.transform = `scaleX(${clamp(v).toFixed(3)})`; $('meters').classList.toggle('low', !w && v < 0.35); $('spd').textContent = Math.round(r.V * 3.6); $('live').textContent = f1(r.score); const st = r.phase === 'wait' || r.phase === 'caught'; if ($('pads').dataset.st !== String(st)) { $('pads').dataset.st = st; $('pads').children[1].textContent = st ? 'Paddle' : 'Pump'; $('pads').children[2].textContent = st ? 'Stand' : 'Air'; } } }
  const land = mode === 'menu' ? shore : shore - wave.scroll; ocean.u.uShore.value = land; place.update(land, mode === 'menu' ? 0 : rider.position.x, t); ocean.update(mode === 'menu' ? 0 : rider.position.x); spray.update(dt, camera, W().wind); spray.drawTrail(dt);
  const big = mode !== 'menu', fc = V().copy(rider.position).add(V(0, 0.5, 0)), c = sky.sun.shadow.camera, R = big ? 3.4 : 2.6; if (c.right !== R) { Object.assign(c, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 130 }); c.updateProjectionMatrix(); } sky.update(dt, t, camera, fc);
  const r = ride; sound.set({ size: wave.h, near: mode === 'menu' ? 0.12 : r.phase === 'wait' ? 0.25 : clamp(1 - r.q / 9, 0.2, 1), speed: r ? r.V : 0, carve, wind: W().wind, rain: W().rain, tube: r && r.tube > 0.1 ? 1 : 0, under: r && r.phase === 'wipe' && flying?.wet && flying.wt < 1.5 ? 1 : 0 });
}
function loop(now) { requestAnimationFrame(loop); if (window.GS.hold) return; const real = Math.max(0, now - prev), dt = Math.min(0.05, real / 1000); prev = now; // the first frame can be stamped before loading finished
  if (!paused && !($('box').open && mode === 'surf' && !ride)) tick($('box').open && mode === 'surf' ? dt * 0.25 : dt); renderer.render(scene, camera);
  // Keep it smooth: drop resolution first, then sea detail
  if (real < 1500) { frames++; slow += real; } if (frames >= 50 || slow > 4000) { const m = slow / frames; frames = slow = 0; if (m > 24 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); size(); } else if (m > 30 && ocean.quality > 0.5) { ocean.quality *= 0.7; ocean.build(wave.h); } } }

const step = (m, p) => { $('loadmsg').textContent = m; $('loadbar').style.width = p + '%'; return new Promise((r) => setTimeout(r, 16)); };
(async () => {
  try {
    size(); draw(); await document.fonts?.load('700 40px Saira').catch(() => {}); await step('Waxing the board…', 25); setBoard(); await step('Raising the swell…', 45); setSpot(); await step('Suiting up…', 65); await setSurfer(); await step('Paddling out…', 90); frameMenu(); tick(0.016); renderer.compile(scene, camera); renderer.render(scene, camera); prev = performance.now(); document.body.classList.remove('loading'); window.GS.ready = true; requestAnimationFrame(loop);
    for (const s of SURFERS) if (!cache[s.id]) await new Promise((r) => setTimeout(r, 1200)).then(() => fetch(new URL(`../models/${s.id}.glb`, import.meta.url)).then((q) => q.blob()).catch(() => {}));
  } catch (e) { console.error(e); $('loadmsg').textContent = /webgl/i.test(e.message) ? 'This game needs WebGL 2. Try a current browser with graphics acceleration on.' : 'Something went wrong while loading. Reload to try again.'; }
})();
// For tests and for watching the autopilot from the console: GS.auto(true)
window.GS = { ready: false, hold: window.gsHold === true, tick, render: () => renderer.render(scene, camera), pick, choose, begin, get ride() { return ride; }, get school() { return school; }, get career() { return career; }, get hub() { return hub; }, go, get deckLen() { return B().len; }, auto: (v) => { auto = v; }, info: () => renderer.info.render, wave, camera, view: (v) => { view = v; }, get surfer() { return surfer; }, scene, ocean };
