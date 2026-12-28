import * as THREE from 'three';

const c = (h) => new THREE.Color(h);
// Colours are linear-light targets; `sun` is [azimuth, elevation] in degrees, azimuth 0 looking down the avenue.
const TIMES = {
  Morning: { sun: [62, 21], sunCol: 0xffd2a0, sunI: 3.3, top: 0x3f6f9f, mid: 0x9db6c4, low: 0xe2c6a4, hemiI: 2.3, ground: 0x7d6e5e, night: 0, lit: 0.18, stars: 0, exp: 1.12, env: 0.65, cloudLit: 0xfff0dc, cloudDark: 0x8c93a0 },
  Afternoon: { sun: [-52, 34], sunCol: 0xffe2ba, sunI: 5.2, top: 0x2d62a8, mid: 0x86aecd, low: 0xc7d3d6, hemiI: 2.7, ground: 0x8a8278, night: 0, lit: 0.12, stars: 0, exp: 1.08, env: 0.6, cloudLit: 0xffffff, cloudDark: 0x9aa4b0 },
  Dusk: { sun: [14, 3.5], sunCol: 0xff8a48, sunI: 2.0, top: 0x182b52, mid: 0x70557a, low: 0xf08a4e, hemiI: 0.8, ground: 0x4a3a38, night: 0.62, lit: 0.55, stars: 0.12, exp: 1.02, env: 0.75, cloudLit: 0xff9a68, cloudDark: 0x3c3450 },
  Night: { sun: [-38, 42], sunCol: 0x93acd8, sunI: 0.2, top: 0x060b16, mid: 0x141d2f, low: 0x5c4029, hemiI: 0.6, ground: 0x2a211b, night: 1, lit: 0.5, stars: 0.9, exp: 1.25, env: 0.7, cloudLit: 0x2a2523, cloudDark: 0x0c1018 }
};
const WEATHER = {
  clear: { cover: 0.28, fog: 0.00042, grey: 0, wet: 0, rain: 0 },
  cloudy: { cover: 0.74, fog: 0.0008, grey: 0.5, wet: 0.08, rain: 0 },
  rain: { cover: 0.95, fog: 0.0024, grey: 0.82, wet: 1, rain: 0.7 },
  storm: { cover: 1, fog: 0.0036, grey: 0.92, wet: 1, rain: 1 },
  fog: { cover: 0.85, fog: 0.0105, grey: 0.75, wet: 0.35, rain: 0 }
};

export function target(time, weather) {
  const t = TIMES[time] || TIMES.Night, w = WEATHER[weather] || WEATHER.clear, n = t.night;
  const lum = (h, k) => { const a = c(h), g = a.r * 0.3 + a.g * 0.55 + a.b * 0.15; return a.lerp(new THREE.Color(g * 0.93, g, g * 1.06), w.grey * k); };
  const az = THREE.MathUtils.degToRad(t.sun[0]), el = THREE.MathUtils.degToRad(t.sun[1]);
  const low = lum(t.low, 0.8 * (1 - n * 0.6)), mid = lum(t.mid, 0.85);
  return {
    dir: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)),
    sunCol: lum(t.sunCol, 0.6), sunI: t.sunI * (1 - 0.86 * w.grey), top: lum(t.top, 0.95).multiplyScalar(1 - 0.25 * w.grey), mid: mid.multiplyScalar(1 - 0.18 * w.grey), low: low.multiplyScalar(1 - 0.22 * w.grey),
    hemi: lum(t.mid, 0.6).lerp(c(0xfff0e0), 0.5 * (1 - n)), ground: c(t.ground), hemiI: t.hemiI * (1 + 0.3 * w.grey), night: Math.max(n, w.grey > 0.8 ? 0.22 : 0), lit: Math.max(t.lit, w.grey * 0.34), stars: t.stars * (1 - Math.min(1, w.grey * 1.6)),
    exp: t.exp * (1 + 0.12 * w.grey), env: t.env, cloudLit: lum(t.cloudLit, 0.9).multiplyScalar(1 - 0.35 * w.grey), cloudDark: lum(t.cloudDark, 0.9).multiplyScalar(1 - 0.3 * w.grey),
    cover: w.cover, fog: w.fog * (n ? 1 : 0.85), wet: Math.max(w.wet, n > 0.9 ? 0.45 : n > 0.5 ? 0.3 : 0), rain: w.rain, storm: weather === 'storm' ? 1 : 0
  };
}
export function blend(a, b, k) {
  for (const key in b) { const v = b[key]; if (typeof v === 'number') a[key] += (v - a[key]) * k; else { a[key].lerp(v, k); if (key === 'dir') a[key].normalize(); } }
  return a;
}
export const clone = (a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'number' ? v : v.clone()]));
