// Every surface is generated in code: colour, height-derived normals and roughness.
import * as THREE from 'three';
const N = 256, hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => smooth(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** Tileable noise lookups, precomputed once. */
function field(cells, octaves, seed) {
  const f = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, a = .5, c = cells; for (let o = 0; o < octaves; o++, a /= 2, c *= 2) { const u = x / N * c, w = y / N * c, i = Math.floor(u), j = Math.floor(w), s = smooth(u - i), t = smooth(w - j), q = (p, r) => hash(((i + p) % c), ((j + r) % c), seed + o); v += a * mix(mix(q(0, 0), q(1, 0), s), mix(q(0, 1), q(1, 1), s), t); }
    f[y * N + x] = v / (1 - a * 2 + 1e-9 > 0 ? 1 - .5 ** octaves : 1);
  }
  return (u, v) => { const x = ((u % 1) + 1) % 1 * N, y = ((v % 1) + 1) % 1 * N, i = x | 0, j = y | 0, s = x - i, t = y - j, k = (i + 1) % N, l = (j + 1) % N; return mix(mix(f[j * N + i], f[j * N + k], s), mix(f[l * N + i], f[l * N + k], s), t); };
}
let A, B, C;
function bake(size, bump, fn, extra = {}) {
  const col = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4), nor = new Uint8Array(size * size * 4), h = new Float32Array(size * size), o = {};
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x; o.metal = 0; fn(x / size, y / size, o); h[i] = o.h; for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.max(0, Math.min(255, o.c[k] * 255)); col[i * 4 + 3] = 255; rough[i * 4 + 1] = Math.max(0, Math.min(255, o.r * 255)); rough[i * 4 + 2] = o.metal * 255; rough[i * 4] = rough[i * 4 + 3] = 255; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const dx = (h[y * size + (x + 1) % size] - h[y * size + (x + size - 1) % size]) * bump, dy = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * bump, l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4; nor[i] = (-dx / l * .5 + .5) * 255; nor[i + 1] = (-dy / l * .5 + .5) * 255; nor[i + 2] = (1 / l * .5 + .5) * 255; nor[i + 3] = 255; }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }, rm = tex(rough);
  return grime(new THREE.MeshStandardMaterial({ map: tex(col, true), normalMap: tex(nor), roughnessMap: rm, metalnessMap: rm, roughness: 1, metalness: 1, vertexColors: true, ...extra }));
}
/** 1 when snow lies on everything that faces up. */
export const snowfall = { value: 0 };
/** Large-scale variation breaks up tiling, and dirt gathers near the ground. */
export function grime(m, foot = true) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uSnow = snowfall; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvWp = (modelMatrix * wq).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uSnow; float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }')
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec2 q = vWp.xz + vWp.y * .7; float n = nn(q * .35) * .6 + nn(q * 1.1) * .4; diffuseColor.rgb *= ${foot === 'snow' ? '.93 + .1 * n' : '.72 + .5 * n'}; ${foot === 'snow' ? '' : foot ? 'float low = 1. - smoothstep(0., .5 + n * .5, vWp.y); diffuseColor.rgb *= 1. - .5 * low;' : 'vec2 slab = floor(vWp.xz / vec2(7.3, 4.6)); diffuseColor.rgb *= 1. - .2 * step(.8, hh(slab)); diffuseColor.rgb *= 1. - .34 * smoothstep(.66, .82, nn(vWp.xz * .23 + 40.) * .7 + nn(vWp.xz * 1.7) * .3);'} ${foot === 'snow' ? '' : 'if (uSnow > .5) { vec3 gn = normalize(cross(dFdx(vWp), dFdy(vWp))); float s = smoothstep(.45, .75, gn.y + (n - .5) * .5) * step(.12, vWp.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .82, .88), s * .95); }'} }`);
  };
  m.customProgramCacheKey = () => 'grime' + foot; return m;
}
let made;
export function makeMaterials() {
  if (made) return made;
  A = field(4, 6, 1); B = field(16, 4, 9); C = field(64, 2, 23); const speck = (u, v) => C(u * 3, v * 3);
  const M = {};
  M.concrete = bake(512, 5, (u, v, o) => { const a = A(u, v), b = B(u, v), s = speck(u, v), crack = 1 - step(.0, .012, Math.abs(A(u + .3, v + .1) - .5)) * 1, stain = step(.52, .7, A(u * 1, v * 1 + .4)), pit = step(.72, .8, C(u, v)); const l = .47 + (a - .5) * .22 + (b - .5) * .12 + (s - .5) * .08 - stain * .1 - crack * .13 - pit * .08; o.c = [l * 1.02, l, l * .95]; o.h = a * .4 + b * .25 + s * .06 - crack * .3 - pit * .25; o.r = .86 + (b - .5) * .2 - stain * .12; });
  M.asphalt = grime(bake(512, 3.2, (u, v, o) => { const a = A(u, v), s = C(u * 2, v * 2), b = B(u, v), crack = 1 - step(.0, .009, Math.abs(A(u + .6, v) - .5)), wet = step(.6, .72, A(u, v + .5)); let l = .43 + (a - .5) * .1 + (s - .5) * .16 + (b - .5) * .05 - crack * .1; l *= 1 - wet * .42; o.c = [l * 1.03, l, l * .95]; o.h = s * .35 * (1 - wet) + a * .3 * (1 - wet) - crack * .25 * (1 - wet); o.r = mix(.93 - (s - .5) * .1, .16, wet); }), false);
  M.container = bake(512, 26, (u, v, o) => { const p = (u * 8) % 1, h = step(.08, .22, p) - step(.58, .72, p), a = A(u, v), b = B(u, v), rust = step(.64, .76, a + (b - .5) * .45 + step(.75, 1, v) * .05), l = .82 + (b - .5) * .12 + h * .05; o.c = [mix(l, .36 + b * .12, rust), mix(l, .17 + b * .08, rust), mix(l, .08 + b * .04, rust)]; o.h = h * .42 + (rust ? b * .05 : 0); o.r = mix(.5 + (b - .5) * .3, .95, rust); o.metal = .25 * (1 - rust); });
  M.wood = bake(512, 7, (u, v, o) => { const n = 5, p = v * n, i = Math.floor(p), f = p - i, gap = 1 - step(.0, .035, Math.min(f, 1 - f)), k = hash(i, 3, 5), g = B(u * .25 + k, v * 3), g2 = C(u * .12 + k * 3, v * 2.5), nail = Math.hypot((((u + k * .1) * 2) % 1) - .06, (f - .5) * .4) < .012 ? 1 : 0, l = (.36 + k * .14 + (g - .5) * .26 + (g2 - .5) * .22) * (1 - gap * .75) * (1 - nail * .7); o.c = [l * 1.12, l * .9, l * .68]; o.h = g2 * .22 + g * .15 - gap * .8; o.r = .88; });
  M.metal = bake(256, 4, (u, v, o) => { const a = A(u, v), b = B(u, v), s = speck(u, v), chip = step(.62, .7, a + (b - .5) * .4), l = .85 + (b - .5) * .16 + (s - .5) * .06; o.c = [mix(l, .4, chip), mix(l, .27, chip), mix(l, .18, chip)]; o.h = b * .12 - chip * .1; o.r = mix(.52, .9, chip); o.metal = .35 * (1 - chip); });
  M.paint = bake(256, 2, (u, v, o) => { const b = B(u, v), streak = B(u, v * .1), l = .86 + (b - .5) * .1 - step(.55, .85, streak) * .16; o.c = [l, l * .985, l * .96]; o.h = b * .1; o.r = .6; o.metal = .1; });
  M.bag = bake(256, 6, (u, v, o) => { const w = .5 + .5 * Math.sin(u * 402) * Math.sin(v * 402), a = A(u, v), b = B(u, v), l = .78 + (a - .5) * .25 + (w - .5) * .12 + (b - .5) * .12; o.c = [l * 1.05, l * .92, l * .68]; o.h = w * .25 + a * .8 + b * .2; o.r = .96; });
  M.earth = bake(512, 7, (u, v, o) => { const a = A(u, v), b = B(u, v), s = C(u * 2, v * 2), g = step(.5, .62, A(u + .2, v + .7)), l = .3 + (a - .5) * .2 + (s - .5) * .18; o.c = [mix(l * 1.12, l * .75, g), mix(l * .96, l * .82, g), mix(l * .74, l * .42, g)]; o.h = s * .5 + b * .5; o.r = .97; });
  const wave = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N); { const d = wave.image.data, H = (x, y) => A(x / N, y / N) * .7 + B(x / N, y / N) * .3; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 9, dy = (H(x, y + 1) - H(x, y - 1)) * 9, l = Math.hypot(dx, dy, 1); d.set([(-dx / l * .5 + .5) * 255, (-dy / l * .5 + .5) * 255, (.5 / l + .5) * 255, 255], (y * N + x) * 4); } } wave.wrapS = wave.wrapT = THREE.RepeatWrapping; wave.magFilter = THREE.LinearFilter; wave.minFilter = THREE.LinearMipmapLinearFilter; wave.generateMipmaps = true; wave.anisotropy = 8; wave.needsUpdate = true;
  M.water = new THREE.MeshStandardMaterial({ color: 0x1b3a42, roughness: .16, metalness: .1, normalMap: wave, normalScale: new THREE.Vector2(.7, .7) });
  M.gravel = bake(256, 9, (u, v, o) => { const s = C(u * 1.3, v * 1.3), b = B(u, v), l = .3 + (s - .5) * .42 + (b - .5) * .12; o.c = [l * 1.05, l, l * .95]; o.h = s * 1.1; o.r = .92; });
  M.snow = grime(bake(512, 3.4, (u, v, o) => { const a = A(u, v), b = B(u, v), s = C(u * 2, v * 2), l = .82 + (a - .5) * .1 + (s - .5) * .04; o.c = [l * .965, l * .985, l * 1.02]; o.h = a * .9 + b * .4 + s * .07; o.r = .82; }), 'snow');
  M.sand = grime(bake(512, 3, (u, v, o) => { const a = A(u, v), b = B(u, v), s = C(u * 2, v * 2), w = .5 + .5 * Math.sin((v * 22 + (A(u + .4, v) - .5) * 9) * 6.2832), l = .56 + (a - .5) * .12 + (s - .5) * .09 + (w - .5) * .035; o.c = [l * 1.17, l * .97, l * .7]; o.h = a * .7 + w * .16 + s * .16 + b * .2; o.r = .95; }), 'snow');
  M.ice = grime(bake(256, 1.6, (u, v, o) => { const a = A(u, v), crack = 1 - step(.0, .014, Math.abs(A(u + .3, v + .1) - .5)), l = .5 + (a - .5) * .3 + crack * .22; o.c = [l * .78, l * .95, l * 1.06]; o.h = a * .2 + crack * .1; o.r = .16 + crack * .5 + step(.55, .7, a) * .55; }), 'snow');
  M.lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  M.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  return (made = M);
}
/** Soft round and smoke sprites. */
export function sprite(kind) {
  const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), d = g.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = (x + .5) / s * 2 - 1, v = (y + .5) / s * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u), i = (y * s + x) * 4; let k;
    if (kind === 'smoke') k = Math.max(0, 1 - r) ** 1.1 * Math.max(0, (A(x / s * .5, y / s * .5) * 1.5 + B(x / s * .4, y / s * .4) * .7 - .55)) * 1.6; else if (kind === 'flash') { const p = Math.abs(Math.cos(a * 2.5 + .4)) ** 5; k = Math.max(0, 1 - r / (.28 + .7 * p)) ** 1.3 * 1.6; } else if (kind === 'hole') k = r < .3 ? 1 : Math.max(0, 1 - (r - .3) / (.3 + .35 * hash(Math.floor((a + 3.2) * 4), 1, 2))) * .55; else k = Math.max(0, 1 - r) ** 2;
    d.data.set([255, 255, 255, Math.min(1, k) * 255], i); }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
