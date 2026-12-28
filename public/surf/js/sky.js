// Sky, sun, cloud, haze, rain and lightning. The water reflects the same sky function you see.
import * as THREE from 'three';

export const SKY = {
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uDark: { value: new THREE.Color() },
  uCover: { value: 0.2 }, uGrey: { value: 0 }, uWind: { value: new THREE.Vector2() }, uTime: { value: 0 }, uHaze: { value: 0.0002 }, uFlash: { value: 0 }, tMat: { value: null }, uSunVis: { value: 1 }
};
export const SKY_GLSL = /* glsl */`
  uniform vec3 uSun, uSunCol, uZen, uHor, uLit, uDark; uniform float uCover, uGrey, uTime, uHaze, uFlash, uSunVis; uniform vec2 uWind; uniform sampler2D tMat;
  vec3 skyBase(vec3 d){ float y = max(d.y, 0.), mu = max(dot(d, uSun), 0.); vec3 c = mix(uHor, uZen, 1. - exp(-y * 4.2)); float low = exp(-y * 9.);
    vec3 s = uSunCol * (1. - uGrey * .9); c += s * (pow(mu, 6.) * (.018 + .05 * low) + pow(mu, 48.) * .07 + pow(mu, 420.) * .28); return c; }
  vec4 cloudAt(vec3 d, float detail){ if (d.y < .004) return vec4(0.); vec2 p = d.xz / (d.y + .1) * .085 + uWind * uTime * .00022; float n = texture2D(tMat, p).r * .62 + texture2D(tMat, p * 2.7 + .31 + uWind * uTime * .0001).r * .28; if (detail > .5) n += (texture2D(tMat, p * 8.3 + .7).r - .5) * .16 + (texture2D(tMat, p * 21.).a - .5) * .05; n += .05;
    float th = mix(.74, .26, uCover), a = smoothstep(th, th + mix(.17, .26, uCover), n); if (a < .002) return vec4(0.);
    float to = texture2D(tMat, p + normalize(uSun.xz + 1e-4) * .022).r * .62 + texture2D(tMat, (p + normalize(uSun.xz + 1e-4) * .022) * 2.7 + .31).r * .28 + .05, thick = smoothstep(th, th + .45, n), sh = clamp((n - to) * 5. + .55 - thick * .45, 0., 1.), mu = max(dot(d, uSun), 0.);
    vec3 c = mix(uDark, uLit, sh); c += uSunCol * pow(mu, 10.) * (1. - thick) * .3 * (1. - uGrey); return vec4(c, a * smoothstep(.004, .09, d.y)); }
  vec3 skyFull(vec3 d){ vec3 c = skyBase(d); vec4 k = cloudAt(d, 1.); c = mix(c, k.rgb, k.a * .96); c = mix(c, uHor, exp(-max(d.y, 0.) * 26.) * .85); return c + uFlash * vec3(.5, .55, .7) * (.4 + k.a); }
  vec3 skySoft(vec3 d){ d.y = abs(d.y); vec3 c = skyBase(d); vec4 k = cloudAt(d, 0.); return mix(c, k.rgb, k.a * .85) + uFlash * vec3(.3, .33, .42); }`;

const C = (r, g, b) => new THREE.Color(r, g, b), mix = (a, b, t) => a.clone().lerp(b, t), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Sky {
  constructor(renderer, scene) {
    this.scene = scene; this.r = renderer; this.pm = new THREE.PMREMGenerator(renderer);
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...SKY, uDisc: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uDisc; ${SKY_GLSL} void main(){ vec3 d = normalize(vD); vec3 c = skyFull(d); float mu = dot(d, uSun); vec4 k = cloudAt(d, 1.);
        c += uSunCol * smoothstep(.99990, .99996, mu) * 26. * (1. - k.a) * (1. - uGrey) * uDisc * smoothstep(-.02, .01, d.y); if (d.y < 0.) c = mix(c, uHor * .55, smoothstep(0., -.25, d.y) * (1. - uDisc)); gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    // A twin of the dome lights people, boards and land. No sun disc: the lamp below already does that.
    this.bakeMat = mat.clone(); this.bakeMat.uniforms = { ...SKY, uDisc: { value: 0 } }; this.bakeMat.vertexShader = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'; this.bakeScene = new THREE.Scene(); this.bakeScene.add(new THREE.Mesh(this.dome.geometry, this.bakeMat));
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.normalBias = 0.012; this.sun.shadow.bias = -0.0004; this.sun.shadow.radius = 2.5; scene.add(this.sun, this.sun.target);
    this.fog = scene.fog = new THREE.FogExp2(0xffffff, 0.0002);
    this.makeGlare(); this.makeRain(); this.bolt = 4;
  }
  makeGlare() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), f = g.createRadialGradient(128, 128, 0, 128, 128, 128); f.addColorStop(0, 'rgba(255,255,255,.95)'); f.addColorStop(0.06, 'rgba(255,248,232,.5)'); f.addColorStop(0.25, 'rgba(255,238,205,.13)'); f.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = f; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter'; g.translate(128, 128); for (let i = 0; i < 14; i++) { g.rotate(Math.PI / 7 + (i % 2) * 0.05); const l = g.createLinearGradient(0, 0, 120, 0), a = 0.05 + (i * 37 % 10) / 140; l.addColorStop(0, `rgba(255,240,215,${a})`); l.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = l; g.beginPath(); g.moveTo(0, -1.6); g.lineTo(120, 0); g.lineTo(0, 1.6); g.fill(); }
    this.glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, fog: false })); this.glare.renderOrder = 50; this.scene.add(this.glare);
  }
  makeRain() {
    const n = 2600, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    this.rainU = { uAt: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uTime: SKY.uTime, uWindV: { value: new THREE.Vector3() }, uHor: SKY.uHor };
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.rainU, vertexShader: 'attribute float aEnd; uniform vec3 uAt, uWindV; uniform float uTime; varying float vA; void main(){ vec3 b = vec3(26., 18., 26.), v = vec3(uWindV.x, -17., uWindV.z); vec3 p = mod(position * b + v * uTime - uAt, b) - b * .5 + uAt - normalize(v) * aEnd * .7; vA = 1. - aEnd * .8; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform float uAmt; uniform vec3 uHor; varying float vA; void main(){ gl_FragColor = vec4(uHor * 1.5 + .12, vA * .34 * uAmt); \n#include <colorspace_fragment>\n}' })); this.rain.frustumCulled = false; this.scene.add(this.rain);
  }
  /** dir is the way the wave breaks, so the sun can sit out to sea ahead of the surfer. */
  set(weather, time, dir) {
    this.w = weather; const el = time.el * Math.PI / 180, az = time.az * Math.PI / 180, s = SKY.uSun.value.set(Math.sin(az) * dir * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const low = 1 - sm(4, 34, time.el), dusk = 1 - sm(3, 14, time.el), g = weather.grey, day = 0.35 + 0.65 * sm(0, 26, time.el);
    this.color = mix(mix(C(1, 0.95, 0.87), C(1, 0.72, 0.42), low), C(1, 0.44, 0.2), dusk); this.power = 3.9 * weather.sun * (0.45 + 0.55 * sm(1, 24, time.el));
    SKY.uSunCol.value.copy(this.color).multiplyScalar(2.6 * weather.sun * (0.55 + 0.45 * day));
    let zen = mix(mix(C(0.075, 0.2, 0.5), C(0.12, 0.2, 0.42), low), C(0.1, 0.13, 0.3), dusk), hor = mix(mix(C(0.5, 0.68, 0.86), C(0.86, 0.68, 0.52), low), C(0.98, 0.5, 0.27), dusk * 0.9);
    const dull = C(0.34, 0.385, 0.42).multiplyScalar(day * (weather.id === 'storm' ? 0.42 : 1)); zen = mix(zen, dull.clone().multiplyScalar(0.8), g); hor = mix(hor, dull.clone().multiplyScalar(1.35), g); if (weather.id === 'glass') hor = mix(hor, mix(C(0.8, 0.82, 0.82), C(1, 0.76, 0.56), low).multiplyScalar(0.9), 0.6);
    SKY.uZen.value.copy(zen); SKY.uHor.value.copy(hor); SKY.uLit.value.copy(mix(mix(C(1.15, 1.13, 1.1), C(1.25, 0.86, 0.6), low), dull.clone().multiplyScalar(1.45), g)); SKY.uDark.value.copy(mix(mix(C(0.46, 0.53, 0.62), C(0.42, 0.33, 0.4), low), dull.clone().multiplyScalar(0.62), g));
    SKY.uCover.value = weather.cover; SKY.uGrey.value = g; SKY.uHaze.value = weather.haze; SKY.uWind.value.set(weather.wind * 0.5 + 2, weather.wind + 1); this.fog.color.copy(hor); this.fog.density = Math.sqrt(weather.haze) * 0.028 + weather.haze * 0.25; this.sun.color.copy(this.color); this.sunDir = s.clone();
    const old = this.env; this.env = this.pm.fromScene(this.bakeScene, 0, 0.1, 100); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.95; if (old) old.dispose(); this.rain.visible = weather.rain > 0; this.rainU.uAmt.value = weather.rain; this.bolt = 3;
  }
  update(dt, t, cam, focus) {
    SKY.uTime.value = t; const w = this.w;
    // Clouds drifting across the sun
    let v = 1; if (w.drift) v = 0.42 + 0.58 * sm(0.3, 0.62, 0.5 + 0.32 * Math.sin(t * 0.11) + 0.2 * Math.sin(t * 0.27 + 1)); SKY.uSunVis.value += (v - SKY.uSunVis.value) * Math.min(1, dt); this.sun.intensity = this.power * SKY.uSunVis.value;
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 60); this.sun.target.position.copy(focus);
    if (w.bolts) { this.bolt -= dt; if (this.bolt < 0) { this.bolt = 5 + Math.random() * 11; this.flash = 1; this.onThunder && this.onThunder(); } } this.flash = Math.max(0, (this.flash || 0) - dt * 2.4); SKY.uFlash.value = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(t * 70)) * 1.6 : 0;
    const d = V.copy(this.sunDir), f = cam.getWorldDirection(V2), a = Math.max(0, d.dot(f)); this.glare.position.copy(cam.position).addScaledVector(d, 40); this.glare.scale.setScalar(26 + 16 * a); this.glare.material.opacity = Math.min(1, a ** 3 * (1 - w.grey) * w.sun * SKY.uSunVis.value * (this.blocked ? 0.12 : 0.75)); this.glare.material.color.copy(this.color); this.glare.visible = this.glare.material.opacity > 0.01;
    this.rainU.uAt.value.copy(cam.position); this.rainU.uWindV.value.set(1, 0, w.wind * -0.5);
  }
}
const V = new THREE.Vector3(), V2 = new THREE.Vector3();
