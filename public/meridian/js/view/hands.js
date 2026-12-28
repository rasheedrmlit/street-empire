// First-person arms and weapon, drawn in their own pass so they never poke through walls.
import * as THREE from 'three';
import { Figure, hold, soldierMaterial } from './soldiers.js';
import { gunModel } from './weapons.js';
const lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
export class Hands {
  constructor(kit, world) {
    const env = world.scene.environment, E = world.env; this.sunDir = world.sunDir; this.bright = E.power * .75; this.dim = world.night ? .1 : .2;
    this.scene = new THREE.Scene(); this.scene.environment = env; this.scene.environmentIntensity = E.env * 1.3; this.sun = new THREE.DirectionalLight(E.light, 1); this.flash = new THREE.PointLight(0xffb060, 0, 3, 1.5); this.flash.position.set(.05, .02, -.75); this.scene.add(this.flash); this.warm = new THREE.DirectionalLight(0xffd9a0, 0); this.warm.position.set(-.5, 1, .35); this.scene.add(this.warm); if (world.night) this.scene.add(new THREE.HemisphereLight(0x8fa3c8, 0x3a3d45, .9)); this.jab = this.toss = 0; this.scene.add(this.sun, this.sun.target); this.camera = new THREE.PerspectiveCamera(54, 1, .01, 5); this.root = new THREE.Group(); this.scene.add(this.root);
    this.kit = kit; const mat = soldierMaterial('us', .3, true); mat.side = THREE.DoubleSide; this.fig = new Figure(kit, mat, [kit.arms]); this.fig.meshes[0].castShadow = false; this.root.add(this.fig.group); this.guns = {}; this.off = new THREE.Vector3(.03, .03, -.07); this.kick = 0; this.sway = new THREE.Vector2(); this.muzzle = new THREE.Vector3(); this.port = new THREE.Vector3(); this.lit = 1; this.bob = 0;
    const g = new THREE.SphereGeometry(.0011, 8, 8); this.dot = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff2a18, toneMapped: false })); this.root.add(this.dot);
  }
  gun(id) { if (this.now === id) return this.guns[id]; for (const k in this.guns) this.guns[k].mesh.visible = false; const g = this.guns[id] ||= (() => { const m = gunModel(id); m.mesh.castShadow = false; this.fig.group.add(m.mesh); return m; })(); g.mesh.visible = true; this.now = id; return g; }
  update(dt, p, aspect, lit, lamp = 0) { this.warm.intensity += (lamp * 2.6 - this.warm.intensity) * Math.min(1, dt * 6);

    const a = p.arms, spec = a.spec, g = this.gun(a.gun.id), B = this.kit.body, I = g.info, aim = ease(p.aim); this.camera.aspect = aspect; this.camera.fov = aspect < 1 ? 66 : 54; this.camera.updateProjectionMatrix(); this.root.visible = !(spec.scope && aim > .82) && !p.dead;
    this.kick *= Math.exp(-dt * 15); const speed = Math.hypot(p.vel.x, p.vel.z); this.bob += speed * dt * 1.35; const b = Math.min(1, speed / 5) * (1 - aim * .85) * (p.ground ? 1 : .2), bx = Math.sin(this.bob * 2) * .011 * b, by = -Math.abs(Math.cos(this.bob * 2)) * .012 * b;
    this.sway.x += ((p.lookX || 0) * .5 - this.sway.x) * Math.min(1, dt * 10); this.sway.y += ((p.lookY || 0) * .5 - this.sway.y) * Math.min(1, dt * 10); const sx = THREE.MathUtils.clamp(this.sway.x, -.05, .05) * (1 - aim * .8), sy = THREE.MathUtils.clamp(this.sway.y, -.05, .05) * (1 - aim * .8);
    const rl = a.reloading ? 1 - a.reloading / spec.reload : 0, dip = a.reloading ? Math.sin(Math.min(1, rl * 1.25) * Math.PI) ** .6 : 0, up = Math.max(0, a.raise / .45), run = this.run = lerp(this.run || 0, p.sprinting ? 1 : 0, Math.min(1, dt * 9)); const pistol = spec.pistol;
    this.toss = Math.max(0, this.toss - dt * 2.2); this.flash.intensity *= Math.exp(-dt * 45); const jab = p.melee > .2 ? Math.sin((.7 - p.melee) / .5 * Math.PI) : 0, toss = Math.sin(this.toss * Math.PI);
    // Gun position relative to the eye: at the hip, then with the sight on the optical axis
    const tube = spec.recoilless, hx = pistol ? .1 : tube ? .2 : .115, hy = pistol ? -.15 : tube ? -.25 : -.17, hz = pistol ? -.42 : tube ? -.3 : -.25, ax = 0, ay = -I.sight, az = pistol ? -.46 : -.31; let x = lerp(hx, ax, aim) + bx - sx, y = lerp(hy, ay, aim) + by + sy - dip * .05 - up * .25 - run * .05, z = lerp(hz, az, aim) + this.kick * (pistol ? .03 : .045); x -= run * .04 + jab * .1; z -= jab * .2; y += jab * .07 - toss * .16;
    const eye = B.at('Head'); eye.y += .1; eye.z -= .1; const chest = B.at('Spine2'), want = new THREE.Vector3(x, y, z).add(eye), wr = want.clone().sub(this.off).sub(chest), f = pistol ? new THREE.Vector3(-.012, -.045, .0) : new THREE.Vector3(-.03, I.foreY - .075, -I.fore + .1), magT = Math.max(toss, dip * (rl < .8 ? 1 : .4)), lf = want.clone().add(f).lerp(want.clone().add(new THREE.Vector3(-.06, -.2 - .08 * Math.sin(rl * 9), -.09)), magT).sub(chest);
    const pose = B.pose({ L: { hand: lf.toArray(), elbow: [.7, -1, .15], point: pistol ? [.45, .35, -.85] : [.42, .3, -.85], palm: [.5, .95, 0], curl: pistol ? 62 : 50 }, R: { hand: wr.toArray(), elbow: [.75, -1, .1], point: [-.1, .2, -1], palm: [-1, 0, 0], curl: 58, trigger: 1 } }), w = this.fig.pose(pose, false); hold(B, w, g.mesh); this.off.copy(g.mesh.position).sub(w.P[B.I.RightHand]);
    this.fig.group.position.copy(eye).negate(); g.mesh.rotation.set(this.kick * (pistol ? .1 : .035) * (1 - aim * .5) - sy * .6 + dip * .32 - run * .25, sx * 1.2 + run * .55 + dip * .12, dip * .5 + run * .1 + sx + jab * .7 - toss * .4, 'YXZ');
    this.dot.visible = !pistol && !spec.scope && !spec.recoilless && aim > .3; this.dot.position.copy(g.mesh.position).sub(eye).add(new THREE.Vector3(0, I.sight, -I.sightF).applyEuler(g.mesh.rotation)); 
    this.lit += (lit - this.lit) * Math.min(1, dt * 7); this.sun.intensity = this.dim + this.bright * this.lit; const c = Math.cos(p.yaw), n = Math.sin(p.yaw), s = this.sunDir, fwd = s.x * c + s.z * n, right = -s.x * n + s.z * c, cp = Math.cos(p.pitch), sp = Math.sin(p.pitch); this.sun.position.set(right, s.y * cp - fwd * sp, -(fwd * cp + s.y * sp)); this.scene.environmentRotation.y = p.yaw + Math.PI / 2;
    this.root.updateMatrixWorld(); this.muzzle.set(0, I.y, -I.muzzle).applyMatrix4(g.mesh.matrixWorld); this.port.set(.02, .055, -.06).applyMatrix4(g.mesh.matrixWorld);
  }
}
