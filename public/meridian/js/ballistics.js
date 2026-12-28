// Real-world exterior ballistics. SI units, y up. No graphics code, so it runs in tests.
export const GRAVITY = 9.80665;
const AIR = 1.225, SOUND = 340.29, BC_SI = 703.069579;   // kg/m^3, m/s, lb/in^2 -> kg/m^2
export const MAX_STEP = 1 / 240;

// Drag coefficient of the G7 standard projectile (modern boat-tail bullets), by Mach number.
const G7 = [[0, .1198], [.5, .1194], [.6, .1194], [.7, .1202], [.75, .1215], [.8, .1242], [.85, .1306], [.875, .1368], [.9, .1464], [.925, .166],
  [.95, .2054], [.975, .2993], [1, .3803], [1.025, .4015], [1.05, .4043], [1.1, .4014], [1.15, .3955], [1.2, .3884], [1.3, .3732], [1.4, .358],
  [1.5, .344], [1.6, .3315], [1.7, .3209], [1.8, .3117], [1.9, .3042], [2, .298], [2.1, .2922], [2.2, .2864], [2.3, .2807], [2.4, .2752],
  [2.5, .2697], [2.6, .2643], [2.7, .2588], [2.8, .2533], [2.9, .2479], [3, .2424]];
export function g7(mach) {
  for (let i = 1; i < G7.length; i++) if (mach <= G7[i][0]) {
    const [m0, c0] = G7[i - 1], [m1, c1] = G7[i];
    return c0 + (c1 - c0) * (mach - m0) / (m1 - m0);
  }
  return G7[G7.length - 1][1];
}

const NO_WIND = { x: 0, y: 0, z: 0 };
function accel(r, vx, vy, vz, wind, out) {
  const x = vx - wind.x, y = vy - wind.y, z = vz - wind.z, speed = Math.hypot(x, y, z);
  const k = AIR * speed * g7(speed / SOUND) * Math.PI / (8 * r.bc * BC_SI);
  out.x = -k * x; out.y = -k * y - GRAVITY; out.z = -k * z;
}
const a1 = {}, a2 = {};
/** Midpoint integration. Keep dt at or below MAX_STEP. */
export function stepBullet(r, p, v, wind, dt) {
  accel(r, v.x, v.y, v.z, wind, a1);
  const mx = v.x + a1.x * dt / 2, my = v.y + a1.y * dt / 2, mz = v.z + a1.z * dt / 2;
  p.x += mx * dt; p.y += my * dt; p.z += mz * dt;
  accel(r, mx, my, mz, wind, a2);
  v.x += a2.x * dt; v.y += a2.y * dt; v.z += a2.z * dt;
}

/** Fly a bullet along x and report where it crosses the given distance. */
export function fly(r, distance, elevation = 0, wind = NO_WIND) {
  const p = { x: 0, y: 0, z: 0 }, v = { x: r.mps * Math.cos(elevation), y: r.mps * Math.sin(elevation), z: 0 };
  for (let t = 0; t < 6; t += MAX_STEP) {
    const x = p.x, y = p.y, z = p.z, s = Math.hypot(v.x, v.y, v.z);
    stepBullet(r, p, v, wind, MAX_STEP);
    if (p.x >= distance) {
      const f = (distance - x) / (p.x - x);
      return { height: y + f * (p.y - y), drift: z + f * (p.z - z), speed: s + f * (Math.hypot(v.x, v.y, v.z) - s), time: t + f * MAX_STEP };
    }
  }
  return null;
}

/** Barrel elevation needed to hit something `rise` metres above the muzzle at a horizontal distance. */
export function solveAim(r, distance, rise) {
  let elevation = Math.atan2(rise, Math.max(distance, .01)), time = 0;
  if (distance < 1) return { elevation, time };
  for (let i = 0; i < 6; i++) {
    const f = fly(r, distance, elevation);
    if (!f) break;
    time = f.time;
    const miss = rise - f.height;
    if (Math.abs(miss) < .005) break;
    elevation += Math.atan2(miss, distance);
  }
  return { elevation, time };
}

/** Free recoil speed of the weapon in m/s, from the momentum of bullet and powder gas. */
export const recoil = (r, weaponKg) => (r.kg * r.mps + r.powder * 1220) / weaponKg;

// Joules absorbed per mm^2 of bullet per cm of material. Tuned for believable stopping depths, not lab data.
// "tin" is modelled as 5 cm panels equal to about 2 mm of steel.
export const RESIST = { earth: 4, concrete: 13, steel: 75, tin: 3, wood: 1.5, bag: 4, flesh: 1.2 };
/** Speed after passing through a material, or 0 if the bullet stops inside it. */
export function penetrate(r, speed, surface, metres) {
  const area = Math.PI / 4 * (r.diameter * 1000) ** 2;
  const left = .5 * r.kg * speed * speed - RESIST[surface] * area * metres * 100;
  return left > 0 ? Math.sqrt(2 * left / r.kg) : 0;
}
export const ricochets = (surface, grazingDeg) => (surface === 'steel' || surface === 'concrete') && grazingDeg < 10;

/** Arcade damage on top of real energy: a slowed round hurts less. */
export const ZONES = { head: 3, body: 1, legs: .75 };
export const damage = (r, base, speed, zone) => base * Math.max(.35, Math.min(1, speed / r.mps)) * ZONES[zone];
