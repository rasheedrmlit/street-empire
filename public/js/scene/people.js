// People: real human bodies, skinned on the GPU, with procedural skin, cloth and hair.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weave } from './materials.js';
import { Body } from './poses.js';

const KINDS = /* glsl */`
  float look3(float v, int i){ int n = int(v + .5); return pow(float((n >> (16 - 8 * i)) & 255) / 255., 2.2); }
  vec3 unpack(float v){ return vec3(look3(v, 0), look3(v, 1), look3(v, 2)); }
  vec3 skinTone(float t){ vec3 a = vec3(.72, .46, .34), b = vec3(.52, .29, .18), c = vec3(.27, .135, .075), d = vec3(.095, .045, .027);
    return t < .33 ? mix(a, b, t * 3.) : t < .66 ? mix(b, c, (t - .33) * 3.) : mix(c, d, (t - .66) * 3.); }`;

// aC: lip or trim, brow, occlusion, stubble or cloth type. vMat picks the surface.
const COLOR = /* glsl */`
  { float ao = vC.z; vec3 q = vR; float mm = 1. - smoothstep(.0006, .004, fwidth(q.y) + fwidth(q.x)); int m = int(vMat + .5), ty = int(vC.w * 255. + .5);
    vec3 topC = unpack(vLook.y), botC = unpack(vLook.z), hairC = unpack(vLook.w); gSkin = 0.; gBump = vec3(0.);
    if (m == 0) {
      vec3 s = skinTone(vLook.x); float pale = 1. - smoothstep(.1, .9, vLook.x);
      float face = fall(.0, .05, abs(q.y - uHead.y + .03)) * fall(-.1, -.06, q.z);
      float mott = fbm(q.xz * 55. + q.y * 41.) - .5; s *= 1. + mott * .2; vec3 hd = q - uHead; vec2 hp = vec2(abs(hd.x), hd.y);
      float cheek = exp(-dot(vec2(hp.x - .042, hd.y + .028), vec2(hp.x - .042, hd.y + .028)) * 650.) * face, tip = exp(-dot(hd.xy + vec2(0., .02), hd.xy + vec2(0., .02)) * 3500.) * face, socket = exp(-dot(vec2(hp.x - .034, hd.y - .004) * vec2(.8, 1.3), vec2(hp.x - .034, hd.y - .004) * vec2(.8, 1.3)) * 2600.) * face;
      s = mix(s, s * vec3(1.18, .74, .68), (.16 * face + .24 * cheek + .22 * tip + .12 * mott) * (.35 + .65 * pale)); s *= 1. - .2 * socket; s *= mix(vec3(1.), vec3(1.05, .93, .88), smoothstep(.62, .7, abs(q.x)));
      float spot = vnoise(q.xy * 420. + q.z * 390.); s *= 1. - .16 * smoothstep(.78, .95, spot) * mm * (.3 + pale);
      float strand = vnoise(vec2(q.x * 900. + q.y * 260., q.y * 500.)); float brow = vC.y * mix(.65, .25 + .75 * smoothstep(.2, .75, strand * .8 + vC.y * .25), mm);
      float st = vC.w * mix(.62, .35 + .65 * vnoise(q.xy * 1500. + q.z * 900.), mm);
      s = mix(s, mix(s * vec3(.95, .52, .5), vec3(.42, .13, .12), .42 * pale), vC.x * .8);
      s = mix(s, hairC * .7 + .004, brow * .9); s = mix(s, mix(s * .35, hairC * .8 + .005, .6), st * .8);
      diffuseColor.rgb = s; gR = mix(.54, .34, vC.x) + mott * .14 + .15 * st; gSkin = 1. - max(brow, st * .7); gBump = vec3(vnoise(q.xy * 1300. + q.z * 700.) - .5, vnoise(q.yz * 1300. + q.x * 700.) - .5, 0.) * .22 * mm;
    } else if (m == 1 || m == 2 || m == 6) {
      vec3 c = m == 1 ? topC : m == 2 ? botC : mix(vec3(.62), topC.bgr, .12) * (vLook.y > 8e6 ? .06 : 1.);
      float back = step(0., q.z), arm = smoothstep(.2, .26, abs(q.x)) * step(1.05, q.y); float pick_ = h21(vec2(vLook.y * .00013, 7.3));
      if (m == 1 && ty == 0 && uPrint < .5 && uChest > .5) { // printed tops
        vec3 ink = dot(topC, vec3(.33)) > .22 ? vec3(.02, .025, .035) : vec3(.72, .69, .6); vec2 p = vec2(q.x, q.y - uHead.y + .36);
        if (pick_ < .2) c = mix(c, ink, .85 * (1. - smoothstep(.014, .015, abs(fract(q.y * 11.) - .5) * .09)) * (1. - arm));
        else if (pick_ < .42) { float d = max(abs(p.x) - .1, abs(p.y) - .034), bars = step(.32, h21(floor(vec2(p.x * 70., p.y * 28. + .5)))) * step(.12, fract(p.x * 70.)); c = mix(c, ink, step(d, 0.) * bars * .8 * (1. - back)); }
        else if (pick_ < .6) { float d = length(p + vec2(0., .02)), r = abs(d - .07), ray = step(.5, fract(atan(p.x, p.y + .02) * 2.546)); c = mix(c, mix(ink, vec3(.55, .09, .06), step(d, .045)), (1. - back) * .85 * max(1. - smoothstep(.006, .007, r), step(d, .06) * max(step(d, .045), ray))); }
        else if (pick_ < .8) c = mix(c, ink, (1. - back) * .9 * step(length(vec2(p.x + .075, p.y - .03)), .012)); }
      float weaveT = .5 + .5 * sin(q.x * 5200.) * sin(q.y * 5200.); float n = fbm(q.xy * 30. + q.z * 27.); gR = .92; c *= .86 + .28 * n;
      if (ty == 1) { float tw = vnoise(vec2((q.x + q.z + q.y) * 1700., (q.x - q.y) * 260.)); c = mix(c, c * 2.1 + .04, (.18 + .3 * smoothstep(.35, .75, fbm(q.xy * vec2(7., 4.) + 3.))) * fall(.75, 1.02, q.y) * smoothstep(.15, .5, q.y)); c *= mix(1., .75 + .5 * tw, mm);
        float ax = abs(q.x), w = .0014, th = 0.; // seams, fly, pockets, picked out in thread
        if (back < .5) { th = max(th, step(abs(length(vec2(ax - .165, q.y - 1.035)) - .085), w) * step(ax, .165) * step(q.y, 1.03)); th = max(th, step(abs(q.x - .017 - .9 * max(0., .93 - q.y) * .0), w) * step(.93, q.y)); }
        else { vec2 pk = abs(vec2(ax - .085, q.y - .9)) - vec2(.055, .06 - .12 * max(0., .03 - abs(ax - .085)) * step(q.y, .9) * -1.); th = max(th, step(abs(max(pk.x, pk.y)), w)); }
        c = mix(c, c * .35 + vec3(.2, .11, .035), th * .75 * mm); }
      else if (ty == 2) { gR = .36 + .22 * n; float cr = vnoise(q.xy * 420. + q.z * 390.); gBump = vec3(cr - .5, vnoise(q.yz * 420. + 9.) - .5, 0.) * .25 * mm; }
      else if (ty == 3) { c *= mix(1., .82 + .3 * vnoise(q.xy * vec2(1500., 500.)), mm); gR = .8; }
      else if (ty == 4) { gR = .5; gBump = vec3(n - .5) * .12; }
      else if (ty == 5) { float a = atan(q.x, q.z); float rb = sin(a * 90.); c *= mix(1., .82 + .18 * rb, mm); }
      else c *= mix(1., .92 + .16 * weaveT, mm);
      // Soft cloth wrinkles carried in the shading, finer than the mesh can hold
      { float waist = exp(-pow((q.y - 1.06) / .1, 2.)), knee = exp(-pow((q.y - .5) / .09, 2.)), ankle = exp(-pow((q.y - .13) / .07, 2.)), elbow = exp(-pow((abs(q.x) - .42) / .08, 2.));
        vec2 u = arm > .5 ? vec2(abs(q.x) * 17. + q.y * 5., q.y * 9. + q.z * 9.) : vec2(q.y * 13. + abs(q.x) * 9. * (m == 1 ? 1. : .4), q.x * 7. + q.z * 6.);
        vec2 warp = vec2(vnoise(u * .7 + 3.), vnoise(u * .7 + 19.)); float r1 = 1. - abs(2. * vnoise(u + warp * 1.6) - 1.), r2 = 1. - abs(2. * vnoise(u * 2.3 + warp * 2.2 + 11.) - 1.); float amp = arm > .5 ? .35 + .9 * elbow : m == 2 ? .3 + 1. * knee + 1.2 * ankle : .4 + .75 * waist;
        gH = (r1 * r1 * .0062 + r2 * r2 * .0026) * amp * (ty == 5 ? .3 : ty == 3 ? .6 : ty == 2 ? .8 : 1.); c *= .9 + .13 * mix(1., r1, min(1., amp)); }
      if (uPrint > .5 && m == 1 && ty == 0) { vec2 p = q.xy * 13. + vec2(q.z * 9., 0.); vec2 id = floor(p), g = fract(p) - .5; float r = h21(id + vLook.x), a = atan(g.y, g.x) + r * 6.; float leaf = fall(-.03, .02, length(g) - .22 - .2 * abs(cos(a * 2.5))) * step(.25, r); c = mix(c, mix(vec3(.75, .72, .62), topC.brg * 1.4 + .05, step(.62, r)), leaf * .85); }
      { float edge = pow(1. - clamp(abs(dot(normalize(vNw), normalize(cameraPosition - vW))), 0., 1.), 3.); c = c * .97 + .007 + edge * (ty == 2 || ty == 4 ? .0 : .03) * (.3 + c); } // lint and fuzz: no cloth is truly black
      diffuseColor.rgb = c;
    } else if (m == 3) { vec3 c = vShoe > .5 ? vec3(.62, .6, .56) : vec3(.02); float w = vC.x; float lp = vC.y, sd = vC.w; c *= .9 + .2 * fbm(q.xz * 60. + q.y * 50.);
      if (vShoe > .5) { float lace = smoothstep(.4, .44, lp) * fall(.68, .72, lp) * step(sd, .3); c = mix(c, topC * .5 + .02, fall(.0, .02, abs(lp - .36 - q.y * 1.1) - .025) * step(.4, sd)); c = mix(c, vec3(.86) * smoothstep(.2, .6, fract(lp * 34.)) + .06, lace); c *= mix(1., .45, fall(.004, .012, abs(lp - .76))); }
      else c *= mix(1., .3, fall(.003, .01, abs(lp - .74)));
      diffuseColor.rgb = mix(c, vShoe > .5 ? vec3(.68) : vec3(.012), w); gR = vShoe > .5 ? .7 : .32; }
    else if (m == 4) { // strands: root to tip flow, thinned to nothing at the hairline
      vec3 h = q - uHead; float a = atan(h.x, -h.z), up = smoothstep(.05, .11, h.y); vec2 st = mix(vec2(a * 150., q.y * 13. + q.z * 6.), vec2(h.x * 1300., h.z * 30.), up); float tipN = vnoise(vec2(h.x * 1500. + h.z * 900., h.y * 40.)) * .6 + vnoise(vec2(h.x * 620. + h.z * 480., h.y * 25.)) * .4;
      float s1 = vnoise(st), s2 = vnoise(st * .31 + 7.), s3 = vnoise(st * 2.3 + 3.); if (vC.y < .62 && vC.y < .08 + tipN * .55) discard;
      vec3 v = normalize(cameraPosition - vW), t = normalize(vec3(.1, 1., .1)); float k = dot(normalize(vNw + t * (s1 - .5) * .8), v), sheen = pow(max(0., 1. - abs(k - .74) * 2.8), 5.);
      diffuseColor.rgb = (hairC + .003) * mix(.8, .25 + 1.1 * (s1 * .6 + s3 * .4), mm) * (.75 + .5 * s2) * (1. + sheen * .7); gR = .78; gBump = vec3(s1 - .5, s3 - .5, s1 - .5) * mix(.2, .9, mm); }
    else if (m == 5) { float r = vC.x; vec3 iris = mix(vec3(.09, .045, .02), vec3(.16, .2, .17), step(vLook.x, .12) * step(.5, vShoe)); vec3 c = mix(vec3(.66, .6, .56), vec3(.6, .38, .34), smoothstep(.5, .9, r)); c = mix(iris * (.5 + 1.2 * smoothstep(.06, .24, r)), c, smoothstep(.25, .29, r)); c = mix(vec3(.004), c, smoothstep(.09, .12, r)); diffuseColor.rgb = c * (.45 + .6 * vC.y); gR = .05; ao = max(ao, .55); }
    else if (m == 7) { float n = fbm(q.xy * 40. + q.z * 33.); diffuseColor.rgb = uGear * (.8 + .4 * n); gR = .8; }
    else if (m == 8) { diffuseColor.rgb = vec3(.012); gR = ty == 2 ? .4 : ty == 4 ? .75 : .08; }
    else if (m == 9) { diffuseColor.rgb = vC.x > .5 ? vec3(.8, .8, .82) : vec3(.86, .58, .2); gR = .22; gM = 1.; }
    else if (m == 10) { diffuseColor.rgb = vec3(.01); gR = .9; }
    else { diffuseColor.rgb = vec3(.022); gR = .34; gM = .7; }
    diffuseColor.rgb *= mix(vec3(1.), mix(gSkin > .5 ? vec3(.55, .28, .22) : vec3(.3), vec3(1.), ao), .95); gAo = ao; }`;

const HEAD = 'attribute vec4 aBone, aWeight, aC, aLook, aPose; attribute float aMat; uniform sampler2D tPose; varying vec4 vC; flat varying vec4 vLook; varying vec3 vR; varying float vShoe; flat varying float vMat; mat4 gPose;';
const POSE = /* glsl */`
  mat4 bonesAt(int row){ mat4 m = mat4(0.); for (int i = 0; i < 4; i++) { float w = aWeight[i]; if (w > 0.) { int c = int(aBone[i] + .5) * 3; m += w * transpose(mat4(texelFetch(tPose, ivec2(c, row), 0), texelFetch(tPose, ivec2(c + 1, row), 0), texelFetch(tPose, ivec2(c + 2, row), 0), vec4(0., 0., 0., 1.))); } } return m; }
  mat4 poseNow(){ mat4 a = bonesAt(int(aPose.x + .5)); return aPose.z > .001 ? a * (1. - aPose.z) + bonesAt(int(aPose.y + .5)) * aPose.z : a; }`;

export function peopleMaterial(tex, info = {}) {
  const uniforms = { tPose: { value: tex }, uHead: { value: new THREE.Vector3(...(info.head || [0, 1.6, 0])) }, uGear: { value: new THREE.Color(info.gear ?? 0x0b0c0e) }, uPrint: { value: info.print ? 1 : 0 }, uChest: { value: info.chest ? 1 : 0 } };
  const m = weave(new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), 'people', {
    uniforms, lampGain: '2.5', vHead: HEAD + POSE, vMain: 'transformed = (gPose * vec4(position, 1.)).xyz; vC = aC; vLook = aLook; vR = position; vMat = aMat; vShoe = aPose.w;',
    fHead: `float fall(float lo, float hi, float x) { return 1. - smoothstep(lo, hi, x); }
      varying vec4 vC; flat varying vec4 vLook; varying vec3 vR; varying float vShoe; flat varying float vMat; uniform vec3 uHead, uGear; uniform float uPrint; float gR, gM, gSkin, gAo, gH; vec3 gBump, gE; uniform float uChest; ${KINDS}`,
    fColor: `gR = .6; gM = 0.; gH = 0.; gE = vec3(0.); ${COLOR}`, fRough: 'roughnessFactor = gR;', fMetal: 'metalnessFactor = gM;',
    fNormal: `normal = normalize(normal + (viewMatrix * vec4(gBump, 0.)).xyz);
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a); vec2 dh = clamp(vec2(dFdx(gH), dFdy(gH)), -.004, .004); vec3 g = sign(det) * (dh.x * a + dh.y * b); vec3 nn = abs(det) * normal - g; float l = dot(nn, nn); if (l > 1e-20) normal = nn / sqrt(l); }`,
    // Light bleeding through skin: warm the edge where light falls away
    fGlow: 'if (gSkin > 0.) { float rim = pow(1. - clamp(dot(normalize(vNw), normalize(cameraPosition - vW)), 0., 1.), 3.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .34, .2) * gSkin * (.05 + .1 * rim) * uSkinLight; }'
  });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { base(s); s.uniforms.uSkinLight = SKIN_LIGHT; s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\ngPose = poseNow(); objectNormal = normalize(mat3(gPose) * objectNormal);')
      // Layers sort by what is worn over what, so a shirt never lets the jeans beneath it through
      .replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n{ float under = aMat < .5 || aMat > 9.5 && aMat < 10.5 || abs(aMat - 5.) < .5 ? .024 * (1. - smoothstep(.5, .6, abs(position.x))) : abs(aMat - 2.) < .5 ? .017 : abs(aMat - 6.) < .5 ? .009 : 0.; float d = max(.2, -mvPosition.z); vec4 back = projectionMatrix * vec4(mvPosition.xyz * (1. + under / d), 1.); gl_Position.z = back.z / back.w * gl_Position.w; }');
    s.fragmentShader = s.fragmentShader.replace('uniform float uPrint;', 'uniform float uPrint, uSkinLight;')
      // Skin wraps light past the terminator with a red falloff
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n#undef RE_Direct\nvoid RE_People(const in IncidentLight L, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial mt, inout ReflectedLight r){ RE_Direct_Physical(L, p, n, v, cn, mt, r); if (gSkin > 0.) { float d = dot(n, L.direction); vec3 w = clamp((d + vec3(.42, .18, .12)) / (1. + vec3(.42, .18, .12)), 0., 1.); r.directDiffuse += L.color * max(vec3(0.), w - max(d, 0.)) * mt.diffuseColor * RECIPROCAL_PI * gSkin * .8; } }\n#define RE_Direct RE_People')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.35, 1., gAo); reflectedLight.indirectSpecular *= gAo * gAo; reflectedLight.directSpecular *= mix(.3, 1., gAo);'); };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.customProgramCacheKey = () => 'people-depth';
  depth.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aBone, aWeight, aPose; uniform sampler2D tPose; ${POSE}`).replace('#include <begin_vertex>', 'vec3 transformed = (poseNow() * vec4(position, 1.)).xyz;'); };
  return { material: m, depth };
}
export const SKIN_LIGHT = { value: 1 };

// ---- Loading ----------------------------------------------------------------
const CLIPS = { walk: 24, run: 16, stand: 8, cross: 8, talk: 20, phone: 4 };
const WIDTH = 52 * 3;
export const TONE = { tee: [0.28, 0.5], hoodie: [0.68, 0.98], suit: [0.05, 0.2], leather: [0.18, 0.42], tank: [0.45, 0.7], bomber: [0.14, 0.3], shirt: [0.42, 0.66], cap: [0.66, 0.95], beanie: [0.06, 0.2], crop: [0.25, 0.48], dress: [0.62, 0.92], active: [0.12, 0.3], blazer: [0.05, 0.2], ftee: [0.6, 0.95], cop: [0.06, 0.24], copf: [0.25, 0.45], swat: [0.06, 0.2] };
export const FEMALE = ['crop', 'dress', 'active', 'blazer', 'ftee', 'copf'];
const TOPS = { tee: [0xd9d5ca, 0x15171b, 0x5c6b73, 0x7c2f2a, 0x2f4a3c], hoodie: [0x555b62, 0x121417, 0x6b1f23, 0x23344e, 0xb7a98a], suit: [0x20242c, 0x111214, 0x3b3d42, 0x5a4a3a, 0xb9ac94], leather: [0x0c0c0d, 0x24140d], tank: [0xdedad0, 0x111214, 0x6d7276], bomber: [0x47553a, 0x15171b, 0x5a1d22, 0x1d2f45], shirt: [0x1f6f78, 0x8f2f3f, 0x20365c, 0xc7862f, 0x14161a], cap: [0xe0dcd2, 0x1a1c20, 0x9b2d2a, 0x31506f], beanie: [0x33383c, 0x4a3b2a, 0x1c2a38], crop: [0xa92a35, 0xe2ddd2, 0x141518, 0x2f7d74], dress: [0xc2922c, 0x8d1f2c, 0x15161a, 0x1d5b66, 0xd8cfc0], active: [0x3a2f55, 0x15161c, 0x8b3a4a, 0x2a5a58], blazer: [0xb8a98f, 0x23262d, 0x7b2b34, 0x30455c], ftee: [0xe0dcd2, 0xb0563c, 0x20242a, 0x54708a], cop: [0x18223a], copf: [0x18223a], swat: [0x1d2126] };
const LEGS = { denim: [0x2b3f5e, 0x1a2436, 0x4d6788, 0x15171b], cloth: [0x15171b, 0x4a4a46, 0x847659, 0x2a2f38] };
const HAIR = [0x070504, 0x0d0805, 0x1a0e08, 0x2e1a0d], FAIR = [0x1a0e08, 0x3a2413, 0x6a4a26, 0x5e564c];
const DENIM = ['tee', 'cap', 'beanie', 'bomber', 'leather', 'crop', 'ftee'];
/** Clothes, skin and hair for one figure. r is a random source. */
export function dressUp(kind, r = Math.random) {
  const pick = (l) => l[Math.floor(r() * l.length)], [a, b] = TONE[kind], tone = a + (b - a) * r(), top = pick(TOPS[kind]), cop = ['cop', 'copf', 'swat'].includes(kind);
  return { tone, top, legs: cop ? 0x131a2b : ['suit', 'blazer'].includes(kind) ? (r() < 0.75 ? top : 0x1a1c20) : pick(DENIM.includes(kind) ? LEGS.denim : LEGS.cloth), hair: kind === 'suit' && r() < 0.5 ? 0x5e564c : pick(tone < 0.22 ? FAIR : HAIR), shoes: cop || ['suit', 'blazer', 'dress', 'leather'].includes(kind) || r() < 0.3 ? 0 : 1 };
}

let loading = null;
export function loadPeople() {
  if (loading) return loading;
  const go = async () => {
    const { MeshoptDecoder: D } = await import('three/addons/libs/meshopt_decoder.module.js'); await D.ready;
    const res = await fetch('/models/people.bin'); if (!res.ok) throw new Error(`people ${res.status}`);
    const b = await res.arrayBuffer(), L = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), base = 4 + L, out = {};
    for (const [k, p] of Object.entries(h.people)) {
      const body = new Body(h.bones, p.joints), geo = p.lods.map((l) => {
        const v = new Uint8Array(l.n * 24), x = new Uint8Array(l.i * 4); D.decodeVertexBuffer(v, l.n, 24, new Uint8Array(b, base + l.v[0], l.v[1])); D.decodeIndexBuffer(x, l.i, 4, new Uint8Array(b, base + l.x[0], l.x[1]));
        const s = new Int16Array(v.buffer), i8 = new Int8Array(v.buffer), P = new Float32Array(l.n * 3), M = new Float32Array(l.n), N = new Int8Array(l.n * 4), u = (o) => { const a = new Uint8Array(l.n * 4); for (let i = 0; i < l.n; i++) for (let j = 0; j < 4; j++) a[i * 4 + j] = v[i * 24 + o + j]; return a; };
        for (let i = 0; i < l.n; i++) { for (let j = 0; j < 3; j++) { P[i * 3 + j] = s[i * 12 + j] / 15000; N[i * 4 + j] = i8[i * 24 + 8 + j]; } M[i] = s[i * 12 + 3]; }
        return { index: new THREE.BufferAttribute(new Uint16Array(new Uint32Array(x.buffer)), 1), position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 4, true), aMat: new THREE.BufferAttribute(M, 1), aBone: new THREE.BufferAttribute(u(12), 4), aWeight: new THREE.BufferAttribute(u(16), 4, true), aC: new THREE.BufferAttribute(u(20), 4, true) };
      });
      out[k] = { kind: k, body, geo };
    }
    return out;
  };
  loading = go().catch(() => new Promise((r) => setTimeout(r, 1500)).then(go)).catch((e) => { loading = null; throw e; });
  return loading;
}
const headOf = (p) => { const j = p.body.at('Head'); return [j.x, j.y + 0.09, j.z]; };
const poseTexture = (data, rows) => { const t = new THREE.DataTexture(data, WIDTH, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
function instanced(p, lod, cap, mat) {
  const g = new THREE.BufferGeometry(), { index, ...rest } = p.geo[lod]; g.setIndex(index); Object.entries(rest).forEach(([k, a]) => g.setAttribute(k, a));
  const look = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), pose = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); [look, pose].forEach((a) => a.setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aLook', look); g.setAttribute('aPose', pose);
  const m = new THREE.InstancedMesh(g, mat.material, cap); m.count = 0; m.customDepthMaterial = mat.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.look = look.array; m.pose = pose.array; m.flush = () => { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = look.needsUpdate = pose.needsUpdate = true; }; return m;
}
const material = (p, tex) => peopleMaterial(tex, { head: headOf(p), print: p.kind === 'shirt', chest: ['tee', 'cap', 'ftee', 'hoodie'].includes(p.kind), gear: { cop: 0x0d1016, copf: 0x0d1016, swat: 0x1b1e20, cap: 0x101214, beanie: 0x2a1a14 }[p.kind] });
const tmp = new THREE.Object3D();
const add = (m, x, y, z, ry, s, o, a, b, mix) => { if (m.count >= m.instanceMatrix.count) return; const i = m.count++; tmp.position.set(x, y, z); tmp.rotation.set(0, ry, 0); tmp.scale.setScalar(s); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); m.look.set([o.tone, o.top, o.legs, o.hair], i * 4); m.pose.set([a, b, mix, o.shoes], i * 4); };

/** Everyone on the pavement. Poses are baked once into a texture per build, then played on the GPU. */
export class Crowd {
  constructor(scene) { this.scene = scene; this.kinds = {}; this.near = 15; this.ready = loadPeople().then((all) => this.bake(all)).catch((e) => console.warn('People could not be loaded:', e)); }
  async bake(all) {
    const rows = Object.values(CLIPS).reduce((a, b) => a + b, 0); let t0 = performance.now();
    for (const p of Object.values(all)) {
      const data = new Float32Array(WIDTH * rows * 4), at = {}, lady = FEMALE.includes(p.kind), style = lady ? { narrow: 1, sway: p.kind.startsWith('cop') ? 1 : 1.5, swing: 1.1 } : ['hoodie', 'tank', 'cap', 'leather'].includes(p.kind) ? { wide: 1, sway: 1.15, swing: 1.15 } : {}; let row = 0;
      for (const [clip, n] of Object.entries(CLIPS)) { at[clip] = [row, n]; for (let i = 0; i < n; i++) { p.body.write(data, row++, WIDTH, clip === 'walk' || clip === 'run' ? p.body.gait(clip, i / n, style) : p.body.idle(clip, i / n)); if (performance.now() - t0 > 7) { await new Promise((r) => setTimeout(r, 4)); t0 = performance.now(); } } }
      const mat = material(p, poseTexture(data, rows)), lods = [instanced(p, 0, 14, mat), instanced(p, 1, 40, mat)]; lods.forEach((m) => this.scene.add(m));
      this.kinds[p.kind] = { p, at, lods };
    }
  }
  begin(eye) { this.eye = eye; for (const k in this.kinds) this.kinds[k].lods.forEach((m) => { m.count = 0; }); }
  /** phase runs 0 to 1 over a clip */
  put(kind, clip, phase, x, y, z, ry, s, look) {
    const k = this.kinds[kind]; if (!k) return; const [r, n] = k.at[clip], f = (phase - Math.floor(phase)) * n, i = Math.floor(f), d = Math.hypot(x - this.eye.x, y + 1 - this.eye.y, z - this.eye.z);
    add(k.lods[d < this.near && k.lods[0].count < 14 ? 0 : 1], x, y, z, ry, s, look, r + i % n, r + (i + 1) % n, f - i);
  }
  /** Metres walked per clip, so feet match the ground. */
  stride(kind, clip = 'walk') { const k = this.kinds[kind]; return k ? (clip === 'run' ? k.p.body.runStride : k.p.body.stride) : 1.4; }
  end() { for (const k in this.kinds) this.kinds[k].lods.forEach((m) => m.flush()); }
}

function gunGeometry(type) {
  const g = [], b = (w, h, d, x, y, z, r = 0) => { const q = new THREE.BoxGeometry(w, h, d); q.rotateX(r); q.translate(x, y, z); g.push(q); }, c = (r, l, y, z) => g.push(new THREE.CylinderGeometry(r, r, l, 10).rotateX(Math.PI / 2).translate(0, y, z));
  if (type === 'pistol') { b(0.026, 0.034, 0.19, 0, 0.052, -0.07); b(0.022, 0.02, 0.15, 0, 0.026, -0.06); b(0.026, 0.11, 0.045, 0, -0.018, 0.012, -0.22); c(0.007, 0.02, 0.054, -0.17); }
  else if (type === 'shotgun') { c(0.013, 0.56, 0.058, -0.42); c(0.012, 0.44, 0.03, -0.37); b(0.04, 0.062, 0.2, 0, 0.042, -0.06); b(0.044, 0.044, 0.15, 0, 0.026, -0.36); b(0.03, 0.09, 0.05, 0, -0.03, 0.03, -0.35); b(0.034, 0.075, 0.24, 0, 0.012, 0.17, -0.12); }
  else { b(0.042, 0.062, 0.26, 0, 0.045, -0.06); b(0.046, 0.05, 0.2, 0, 0.05, -0.28); c(0.0085, 0.2, 0.052, -0.47); c(0.013, 0.05, 0.052, -0.57); b(0.026, 0.16, 0.055, 0, -0.05, -0.115, 0.2); b(0.03, 0.095, 0.04, 0, -0.025, 0.03, -0.3); b(0.022, 0.022, 0.14, 0, 0.05, 0.13); b(0.032, 0.1, 0.06, 0, 0.028, 0.215); b(0.03, 0.04, 0.09, 0, 0.1, -0.06); b(0.01, 0.034, 0.012, 0, 0.085, -0.36); }
  return mergeGeometries(g);
}

/** Up to sixteen fighters, posed live so they aim, recoil, duck and drop. */
export class Fighters {
  constructor(scene) {
    this.scene = scene; this.data = new Float32Array(WIDTH * 16 * 4); this.tex = poseTexture(this.data, 16); this.kinds = {};
    const steel = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.42, metalness: 0.65 }); this.guns = {}; ['rifle', 'pistol', 'shotgun'].forEach((t) => { const m = new THREE.InstancedMesh(gunGeometry(t), steel, 16); m.count = 0; m.visible = false; m.castShadow = true; m.frustumCulled = false; scene.add(m); this.guns[t] = m; });
    this.ready = loadPeople().then((all) => { this.all = all; }).catch((e) => console.warn('Fighters could not be loaded:', e));
  }
  begin() { this.row = 0; for (const k in this.kinds) this.kinds[k].count = 0; for (const t in this.guns) this.guns[t].count = 0; }
  put(o, x, z, ry, s, st) {
    const p = this.all && this.all[o.kind]; if (!p || this.row >= 16) return null; const B = p.body, row = this.row++;
    const m = this.kinds[o.kind] ||= (() => { const k = instanced(p, 0, 16, material(p, this.tex)); this.scene.add(k); return k; })();
    let pose = st.run ? B.gait('run', st.run / B.runStride) : B.aim({ ...st, pistol: o.gun === 'pistol' }); const f = st.fall || 0; if (f > 0.001) { const k = f * f * (3 - 2 * f); pose = B.blend(pose, o.fallen ||= B.fallen(o.lean || 1), k); }
    const w = B.write(this.data, row, WIDTH, pose, f < 0.02), i = B.I; if (f >= 0.02) { const y = (1 - f) * 0; for (let q = 0; q < B.n; q++) this.data[(row * WIDTH + q * 3 + 1) * 4 + 3] += y; }
    add(m, x, 0, z, ry, s, o.look, row, row, 0);
    // The weapon sits in the right hand and falls beside the body
    const h = w.P[i.RightHand], G = w.G[i.RightHand], grip = B.at('RightHandMiddle1').sub(B.at('RightHand')).multiplyScalar(0.72).applyQuaternion(G).add(h).addScaledVector(B.palm.Right.clone().applyQuaternion(G), 0.03); grip.y += w.dy;
    const gun = this.guns[o.gun], q = new THREE.Quaternion().setFromEuler(new THREE.Euler((st.kick || 0) * 0.09 - (st.flinch || 0) * 0.3, st.run ? 0.5 : 0, 0)); if (st.run) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.5));
    if (f > 0.02) { grip.lerp(new THREE.Vector3(0.62, 0.03, 0.2), f); q.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.9, 1.5)), f); }
    tmp.position.set(x, 0, z); tmp.rotation.set(0, ry, 0); tmp.scale.setScalar(s); tmp.updateMatrix(); const muzzle = new THREE.Vector3(0, 0.05, o.gun === 'pistol' ? -0.2 : -0.68).applyQuaternion(q).add(grip).applyMatrix4(tmp.matrix);
    gun.setMatrixAt(gun.count++, tmp.matrix.clone().multiply(new THREE.Matrix4().compose(grip, q, new THREE.Vector3(1, 1, 1))));
    const hd = w.P[i.Head]; return { muzzle, head: new THREE.Vector3(hd.x, hd.y + w.dy + 0.3, hd.z).applyMatrix4(tmp.matrix) };
  }
  end() { this.tex.needsUpdate = true; for (const k in this.kinds) this.kinds[k].flush(); for (const t in this.guns) { const g = this.guns[t]; g.visible = g.count > 0; if (g.count) g.instanceMatrix.needsUpdate = true; } }
}
