// The BTR: hull, eight turning wheels and a turret that tracks its target.
import * as THREE from 'three';
import { Kit } from './build.js';
const G = 0xa3aba2, D = 0x24272a, R = 0x141516;
export class VehicleView {
  constructor(scene, mat, v) {
    this.v = v; this.mat = mat; const k = new Kit(), g = this.group = new THREE.Group(); // built facing -z
    k.side([[3.7, 1.05], [3.05, 1.72], [2.2, 1.98], [-3.45, 1.98], [-3.7, 1.7], [-3.6, .78], [3.1, .62]], 2.5, G, .07).side([[3.2, 1.05], [2.75, 1.36], [-3.4, 1.36], [-3.5, 1.02]], 2.9, G, .05);
    for (const s of [-1, 1]) { k.box(s * .62, 1.72, -2.92, .62, .3, .06, 0x0c1013, 1, [-.62, 0, 0]).box(s * .98, 1.28, -3.42, .24, .16, .1, 0xd9d2b8).box(s * 1.47, 1.2, .2, .05, .16, 5.6, D).box(s * .9, 2.02, 2, .7, .05, .8, D).box(s * 1.28, 1.62, -.1, .05, .5, .8, 0x6d746c).tube(s * 1.12, 1.76, 2.9, .11, 1.3, D, 'z'); for (let i = 0; i < 4; i++) k.box(s * 1.29, 1.72, .9 + i * .55, .04, .1, .16, D); }
    k.box(0, 1.55, -3.35, 1.9, .06, .5, D, 1, [.5, 0, 0]).box(0, 2.03, -1.75, .7, .06, .6, D); const hull = k.mesh(mat); g.add(hull);
    this.wheels = []; for (const z of [-2.55, -1.15, .75, 2.2]) for (const s of [-1, 1]) { const w = new Kit().tube(0, 0, 0, .57, .4, R, 'x', .57, 22).tube(s * .19, 0, 0, .27, .06, G, 'x', .27, 14); for (let i = 0; i < 6; i++) w.box(s * .2, Math.cos(i * 1.047) * .4, Math.sin(i * 1.047) * .4, .03, .1, .1, 0x2b2d2f); const m = w.mesh(mat); m.position.set(s * 1.24, .57, z); g.add(m); this.wheels.push(m); }
    const t = new Kit(); t.side([[.95, .05], [.8, .52], [-.75, .56], [-1, .1]], 1.7, G, .06).box(.55, .68, .05, .3, .26, .34, D).box(-.5, .62, .3, .42, .1, .42, D); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) t.tube(s * .92, .34, -.35 + i * .2, .05, .26, D, 'z'); t.tube(-.6, 1.3, .7, .012, 1.6, D); this.turret = t.mesh(mat); this.turret.position.set(0, 1.98, .15);
    const b = new Kit(); b.box(0, 0, -.7, .3, .3, .7, G).tube(0, 0, -1.9, .05, 2, D, 'z', .042).tube(0, 0, -2.95, .068, .26, D, 'z').tube(.19, -.02, -1.15, .022, .6, D, 'z'); this.gun = b.mesh(mat); this.gun.position.set(0, .3, 0); this.turret.add(this.gun); g.add(this.turret); this.muzzle = new THREE.Vector3(); this.kick = 0; scene.add(g);
  }
  update(dt) {
    const v = this.v, g = this.group; g.position.set(v.pos.x, 0, v.pos.z); g.rotation.y = -v.yaw - Math.PI / 2; this.kick *= Math.exp(-dt * 9); const sway = v.dead ? 0 : Math.sin(performance.now() * .021) * .0025; g.rotation.z = sway; for (const w of this.wheels) w.rotation.x += v.vel.x * dt / .57;
    if (v.dead) { if (!this.burnt) { this.burnt = this.mat.clone(); this.burnt.onBeforeCompile = this.mat.onBeforeCompile; this.burnt.customProgramCacheKey = this.mat.customProgramCacheKey; this.burnt.color.set(0x2c2826); g.traverse((m) => { if (m.isMesh) m.material = this.burnt; }); this.turret.position.x += .35; this.turret.position.y += .08; this.turret.rotation.set(.1, this.turret.rotation.y, .24); this.gun.rotation.x = -.16; } return; }
    this.turret.rotation.y = -(v.turret - v.yaw); this.gun.rotation.x = v.lift; this.gun.position.z = this.kick * .25; g.updateMatrixWorld(); this.muzzle.set(0, 0, -3.1).applyMatrix4(this.gun.matrixWorld);
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((m) => m.geometry?.dispose()); this.burnt?.dispose(); }
}
