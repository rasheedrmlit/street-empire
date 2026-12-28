// The sea surface: one mesh from horizon to beach, dense around the surfer.
import * as THREE from 'three';
import { WAVE_GLSL } from './wave.js';
import { SKY, SKY_GLSL, AIR_GLSL } from './sky.js';

export class Ocean {
  constructor(scene, wave, rip, mat, quality = 1) {
    this.wave = wave; this.scene = scene;
    const N = THREE.UniformsUtils.merge([THREE.UniformsLib.lights]);
    this.u = { ...N, ...SKY, tRip: { value: rip }, tProf: { value: wave.tex }, uH: { value: 2 }, uDir: { value: 1 }, uPeel: { value: 0 }, uMature: { value: 0 }, uAmp: { value: 1 }, uScroll: { value: 0 }, uX: { value: 0 }, uChop: { value: 0.4 }, uDeep: { value: new THREE.Color() }, uShal: { value: new THREE.Color() }, uShore: { value: 500 }, uSoft: { value: 0 }, uRain: { value: 0 }, uOff: { value: 1 }, uDeck: { value: new THREE.Matrix4() }, uDeckS: { value: new THREE.Vector2() } };
    const mtl = this.mat = new THREE.ShaderMaterial({ lights: true, side: THREE.DoubleSide, uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, defines: { NEAR: '0.12', FAR: '9000.0' } /* the game camera's range */ });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mtl); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; scene.add(this.mesh); this.quality = quality;
  }
  build(h) {
    const q = this.quality, cell = (0.1 + 0.036 * h) / q, nd = Math.round(250 * q), X = []; for (let i = 0; i <= nd; i++) X.push((i - nd / 2) * cell); let s = cell, x = X[nd]; while (x < 5200) { s *= 1.085; x += s; X.push(x); X.unshift(-x); }
    const R = [], nb = Math.round(46 * q), nw = Math.round(150 * q), nf = Math.round(48 * q); for (let i = nb; i > 0; i--) R.push([0, 5200 * ((Math.exp(6 * i / nb) - 1) / (Math.exp(6) - 1)) * 0.9 + (i / nb) * 90]); for (let i = 0; i <= nw; i++) R.push([1, i / nw]); for (let i = 1; i <= nf; i++) R.push([2, 900 * (i / nf) ** 2.4 + (i / nf) * 30]);
    const c = X.length, r = R.length, P = new Float32Array(c * r * 3), I = new Uint32Array((c - 1) * (r - 1) * 6); let k = 0; for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) P.set([X[i], R[j][0], R[j][1]], (j * c + i) * 3);
    for (let j = 0; j < r - 1; j++) for (let i = 0; i < c - 1; i++) { const a = j * c + i; I.set([a, a + c, a + 1, a + 1, a + c, a + c + 1], k); k += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); this.mesh.geometry.dispose(); this.mesh.geometry = g; this.cell = cell; this.tris = I.length / 3;
  }
  set(spot, weather) { this.build(spot.h); const u = this.u; u.uH.value = spot.h; u.uDir.value = spot.dir; u.uDeep.value.setRGB(...spot.deep); u.uShal.value.setRGB(...spot.shallow); u.uSoft.value = 1 - spot.hollow; u.uChop.value = weather.chop; u.uRain.value = weather.rain; u.uOff.value = weather.wind > 0 ? 1 : 0; }
  update(camX) { const w = this.wave, u = this.u; u.uPeel.value = w.peel; u.uMature.value = w.mature; u.uAmp.value = w.amp; u.uScroll.value = w.scroll; u.uX.value = Math.round(camX / (this.cell * 4)) * this.cell * 4; }
}

const VERT = /* glsl */`
  #include <common>
  #include <shadowmap_pars_vertex>
  uniform float uX, uChop, uTime, uSoft; uniform sampler2D tMat; varying vec3 vW, vNg; varying vec2 vUv; varying float vFoam, vHgt, vStage, vU, vTube, vFace, vCrest;
  ${WAVE_GLSL}
  // Ordinary wind chop and swell lines, everywhere
  float sea(vec2 p){ float t = uTime; return uChop * (.10 * sin(p.y * .55 + p.x * .11 + t * 1.5) + .07 * sin(p.y * .9 - p.x * .43 + t * 1.9) + .045 * sin(p.x * 1.1 + p.y * .7 - t * 1.6) + .03 * sin(p.x * 2.1 - p.y * 1.7 + t * 2.4) + .06 * sin(p.y * .33 - p.x * .19 + t * 1.15) + .022 * sin(p.x * 2.7 + p.y * 2.9 + t * 3.1)) + .05 * sin(p.y * .21 + p.x * .03 + t * .7); }
  // The rest of the set: swells queuing behind, and spent foam running in ahead
  float others(vec2 q){ float L = uH * 15. + 34., z = q.y, y = 0.; if (z < -uH * 6.) { float k = (-z - L + 6. * sin(q.x * .006)) / L, f = fract(k + .5) - .5, i = floor(k + .5); if (i >= 0.) y = uH * .62 * exp(-i * .22) * exp(-pow(abs(f) * L / (uH * 1.55 + 1.), 2.)) * smoothstep(uH * 6., uH * 9., -z); } return y; }
  vec3 place(float x, vec2 r, out float m, out float st){ float d = x * uDir - uPeel; st = stageOf(d); vec3 p;
    if (r.x < .5) { vec3 a = prof(st, 0.); p = vec3(x, 0., -7. * uH - r.y); m = a.z * uH - r.y; } else if (r.x < 1.5) { vec3 a = prof(st, r.y); p = vec3(x, a.y * uH * tallOf(d), a.x * uH); m = a.z * uH; } else { p = vec3(x, 0., 6. * uH + r.y); m = p.z; }
    float calm = r.x > .5 && r.x < 1.5 ? 1. - .8 * smoothstep(.02, .3, p.y / uH) : 1.; p.y += (sea(vec2(x, m + uScroll)) * calm + others(vec2(x, p.z))); return p; }
  void main(){
    float x = position.x + uX, m, st, a, b; vec2 r = position.yz; vec3 p = place(x, r, m, st); float far = abs(position.x), ex = max(.12, .02 * uH) + far * .02, er = r.x < .5 ? .3 + r.y * .02 : r.x < 1.5 ? .006 : .3 + r.y * .02;
    vec3 px = place(x + ex, r, a, b) - place(x - ex, r, a, b); vec2 r1 = r, r2 = r; if (r.x > .5 && r.x < 1.5) { r1.y = min(1., r.y + er); r2.y = max(0., r.y - er); } else { r1.y += r.x < .5 ? -er : er; r2.y = max(0., r2.y + (r.x < .5 ? er : -er)); }
    vec3 pz = place(x, r1, a, b) - place(x, r2, a, b); vec3 n = normalize(cross(pz, px));
    float d = x * uDir - uPeel, q = d / uH, u = r.x < .5 ? 0. : r.x < 1.5 ? r.y : 1.;
    // Where the water is white: the collapse, the lip's feathering edge, and the trail left behind
    float broke = smoothstep(3.7, 4.7, st), band = smoothstep(.26, .42, u) * smoothstep(1.02, .86, u); vFoam = broke * band * 1.25;
    vFoam = max(vFoam, smoothstep(1.35, 2.6, st) * smoothstep(.5, .55, u) * smoothstep(.62, .565, u) * .8);
    float spill = smoothstep(1.2, 2.6, st) * uSoft; vFoam = max(vFoam, spill * smoothstep(.36, .44, u) * smoothstep(mix(.52, .84, smoothstep(1.6, 4., st)), mix(.44, .7, smoothstep(1.6, 4., st)), u) * 1.2);
    float past = max(0., -d) / uH; if (d < 0. && uMature > 4.) { float back = r.x < .5 ? r.y / uH + 2. : max(0., -(p.z / uH) - .4); vFoam = max(vFoam, smoothstep(0., 1.2, past) * exp(-back * .16) * step(p.z, 0.) * .62); vFoam = max(vFoam, smoothstep(0., 2., past) * step(0., p.z) * .3 * exp(-max(0., p.z / uH - 2.) * .5)); }
    float lump = textureLod(tMat, vec2(x, m + uScroll * .3 - uTime * uH * .35) / (uH * 3.4), 0.).r * .65 + textureLod(tMat, vec2(x + uTime * .4, m - uTime * uH * .5) / (uH * 1.1), 0.).r * .35;
    p += n * max(0., vFoam - .5) * broke * (lump - .36) * uH * .5;
    vTube = smoothstep(2., 3.2, st) * smoothstep(5.2, 4.2, st) * smoothstep(.56, .62, u) * smoothstep(.93, .8, u) * (1. - uSoft); vFace = r.x > .5 && r.x < 1.5 ? smoothstep(.45, .6, u) * smoothstep(.98, .86, u) : 0.;
    vCrest = sea(vec2(x, m + uScroll)) / (.12 + uChop * .2); vW = p; vNg = n; vUv = vec2(x, m + uScroll); vHgt = p.y / uH; vStage = st; vU = u;
    vec4 worldPosition = vec4(p, 1.); vec3 transformedNormal = normalMatrix * n; gl_Position = projectionMatrix * viewMatrix * worldPosition;
    #include <shadowmap_vertex>
  }`;
const FRAG = /* glsl */`
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  varying vec3 vW, vNg; varying vec2 vUv; varying float vFoam, vHgt, vStage, vU, vTube, vFace, vCrest; uniform sampler2D tRip; uniform vec3 uDeep, uShal; uniform float uH, uChop, uShore, uRain, uScroll, uDir, uOff; uniform mat4 uDeck; uniform vec2 uDeckS;
  ${SKY_GLSL}
  ${AIR_GLSL}
  vec2 rip(vec2 p){ return texture2D(tRip, p).rg * 2. - 1.; }
  void main(){
    // The board floats: over the deck the water is painted behind it, so it can never cover the board or leave a hole
    gl_FragDepth = gl_FragCoord.z; if (uDeckS.x > 0.) { vec3 b = (uDeck * vec4(vW, 1.)).xyz; float e = abs(b.z) / uDeckS.x, k = abs(b.x) / (uDeckS.y * max(.02, 1. - pow(e, 2.2))); if (e < 1. && k < 1. && b.y > -.03 && b.y < .06 + .8 * (1. - k * k)) gl_FragDepth = (1. / NEAR - 1. / (1. / gl_FragCoord.w + 1.1)) / (1. / NEAR - 1. / FAR); }
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; vec3 n = normalize(vNg); if (dot(n, V) < 0.) n = -n;
    float t = uTime; vec2 p = vUv; float rough = .35 + uChop * .75, smoothFace = mix(1., .5, vFace * uOff);
    float nearby = exp(-dist * .02); vec2 s = rip(mat2(.94, .34, -.34, .94) * p * .0113 + vec2(.002, .004) * t) * .3 + rip(p * .043 + vec2(.004, .011) * t) * .3 + rip(p.yx * .13 + vec2(-.013, .02) * t) * .3 + rip(p * .41 + vec2(.05, -.03) * t) * .26 + rip(mat2(.8, .6, -.6, .8) * p * 1.3 + vec2(-.07, .06) * t) * .26 * (.35 + .65 * nearby) + rip(p * 3.7 + vec2(.11, .13) * t) * .2 * exp(-dist * .05);
    // On the face the ripples stretch into the long streaks of water being drawn up
    vec2 k = rip(vec2(p.x * .32, p.y * .045)) * .5 + rip(vec2(p.x * 1.1, p.y * .12)) * .3; s = mix(s, k * .8 + s * .5, vFace);
    float gust = texture2D(tMat, p * vec2(.0031, .0047) + t * .0012).r, slick = smoothstep(.62, .4, gust + (texture2D(tMat, p * .0137).r - .5) * .4); float fade = 1. / (1. + dist * .004); s *= mix(1.15, .5, slick * (1. - vFace)); s *= rough * smoothFace * mix(.5, 1., fade); if (uRain > 0.) s += (texture2D(tMat, p * 1.7 + floor(t * 14.) * .37).ga - .4) * .35 * uRain * exp(-dist * .05);
    vec3 tx = normalize(vec3(1., 0., 0.) - n * n.x), tz = cross(tx, n); vec3 N = normalize(n - tx * s.x - tz * s.y);
    float NV = mix(max(dot(N, V), 0.02), max(dot(n, V), 0.02), .35), F = .02 + .98 * pow(1. - NV, 5.); F *= mix(1., .82, smoothstep(0., 200., dist));
    vec3 R = reflect(-V, N); float cloud = cloudShade(vW), sun = getShadowMask() * uSunVis * cloud;
    vec3 refl = skySoft(normalize(vec3(R.x, abs(R.y) + .015, R.z)));
    float g = max(dot(R, uSun), 0.); vec3 glint = uSunCol * (pow(g, 900.) * 20. + pow(g, 160.) * .5 + pow(g, 24.) * .03) * sun * (1. - uGrey);
    // Water colour: deep looking down, lit green where the wave is thin and the sun is behind it
    vec3 amb = (uZen * .55 + uHor * .6); float lum = dot(amb, vec3(.33)); vec3 L = uSun; float sunUp = clamp(L.y * 1.4 + .25, 0., 1.);
    vec3 col = uDeep * (amb * 1.5 + uSunCol * .34 * sunUp * sun); // Near the beach the bottom shows: pale sand, dark reef, and a net of focused light sliding over it
    float deepAt = max(0., uShore - vW.z), shoal = smoothstep(300., 15., deepAt); if (shoal > .01) { float bot = texture2D(tMat, (p + n.xz * 3.) * .0082 + .4).r * .7 + texture2D(tMat, p * .037).r * .3, reef = smoothstep(.5, .62, bot); vec2 cp = p + s * 2.5; float net = min(texture2D(tMat, cp * .14 + vec2(.013, .02) * t).g, texture2D(tMat, cp.yx * .11 + vec2(-.017, .011) * t).g) * 2.;
    vec3 bed = uShal * (amb * .55 + uSunCol * (.15 + .22 * net * net * nearby) * sunUp * sun); bed = mix(bed, bed * vec3(.35, .55, .6), reef * .75); bed += vec3(.5, .42, .28) * (amb * .3 + uSunCol * .1 * sun) * smoothstep(60., 6., deepAt); bed = mix(bed, dot(bed, vec3(.33)) * vec3(.72, .95, 1.02), uGrey * .55); col = mix(col, bed, shoal * .75); }
    col += uShal * (amb * .1 + uSunCol * .07 * sun) * smoothstep(.2, 1.3, vCrest) * (1. - vFace);
    float up = smoothstep(.12, 1., vHgt), thin = smoothstep(.3, 1.05, vHgt) * smoothstep(5.4, 3.2, vStage), back = pow(max(dot(-V, normalize(L + n * .35)), 0.), 2.), face = max(vFace, up);
    col += uShal * uSunCol * sun * thin * (.05 + .5 * back) * (1. - uGrey * .8); float mott = texture2D(tMat, p * vec2(.045, .02) + t * .003).r * .6 + texture2D(tMat, p * vec2(.21, .07)).a * .4; col *= .72 + .5 * mott; col += uShal * amb * face * (.07 + .26 * thin) * (.45 + 1.1 * mott); col += uShal * (uSunCol * .15 * sun + amb * .3) * vTube * (.35 + .65 * smoothstep(.72, .56, vU)); col *= 1. - vTube * .28 * smoothstep(.6, .8, vU);
    // Foam
    vec2 fp = p * vec2(1., mix(1., .55, vFace)); fp += (vec2(texture2D(tMat, p * .031).r, texture2D(tMat, p.yx * .027 + .4).r) - .5) * 5.; float far = smoothstep(30., 170., dist), lace = texture2D(tMat, fp * .062).g * .42 + texture2D(tMat, mat2(.8, .6, -.6, .8) * fp * .17 + .3).g * .42 + texture2D(tMat, fp * .47 + .1).g * .28; lace = mix(lace, .44 + .4 * (texture2D(tMat, p * .012).r - .5), far * .7);
    float bub = texture2D(tMat, p * .5 - vec2(0., t * .08)).b * .4 + texture2D(tMat, p * 1.7).b * .4 + texture2D(tMat, mat2(.6, .8, -.8, .6) * p * 4.3).b * .25, big = texture2D(tMat, p * .021).r * .6 + texture2D(tMat, p * .0071 + .6).r * .4;
    float streak = texture2D(tMat, vec2(p.x * .5, p.y * .05)).g * texture2D(tMat, p * .05).r; float f = max(vFoam, 0.), cap = smoothstep(.6, 1.5, uChop) * smoothstep(.62, .75, texture2D(tMat, p * vec2(.018, .045) + t * .004).r) * .7; f = max(f, cap);
    float wash = smoothstep(120., 5., uShore - vW.z) * (.35 + .55 * smoothstep(.45, .7, sin(vW.z * .16 + sin(vW.x * .05) * 1.4 - t * .5) * .5 + big * .8)); f = max(f, wash);
    float cover = smoothstep(1. - f, 1.22 - f * .62, lace * .62 + big * .28 + .1) * step(.02, f); cover = max(cover, smoothstep(.72, 1.05, f + (bub - .5) * .5)); cover = max(cover, vFace * smoothstep(.2, .42, streak) * .14 * smoothstep(.4, 1.8, vStage)); cover = clamp(cover, 0., 1.);
    vec3 fn = normalize(N + (texture2D(tMat, p * .5 + .02).b - texture2D(tMat, p * .5).b) * vec3(1.6, 0., 1.6) + (texture2D(tMat, p * .16 + .03).r - texture2D(tMat, p * .16).r) * vec3(3., .8, 3.)); float fl = max(dot(fn, L) * .75 + .25, 0.);
    vec3 foam = (.56 + .44 * bub) * (amb * 1.05 + uSunCol * .5 * fl * sun * (1. - uGrey * .5)) * .92; foam = mix(foam * vec3(.72, .9, .92), foam, smoothstep(.35, .95, cover));
    vec3 c = mix(col, refl, F) + glint; c = mix(c, foam, cover * .96); c += uFlash * .05;
    float hz = 1. - exp(-dist * uHaze - pow(dist * .00016, 2.)); vec3 hd = normalize(vec3(-V.x, .02, -V.z)); c = mix(c, skyBase(hd), clamp(hz, 0., 1.));
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
