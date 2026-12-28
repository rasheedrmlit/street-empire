// Final image: soft contact shadows, bloom, colour grade, grain and night vision, in one place.
import * as THREE from 'three';
const VERT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
const target = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

export class Post {
  constructor(renderer) {
    this.r = renderer; this.tier = ''; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad); this.a = target(); this.b = target(); this.c = target(); this.d = target(); this.ao = target({ type: THREE.UnsignedByteType });
    this.bright = pass('varying vec2 vU; uniform sampler2D A, B; uniform vec2 px; uniform float night; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 u = vU + px * vec2(float(i % 2) * 2. - 1., float(i / 2) * 2. - 1.); vec4 h = texture2D(B, u); c += min(texture2D(A, u).rgb * (1. - h.a) + h.rgb, vec3(10.)); } c *= .25; float l = max(c.r, max(c.g, c.b)), t = mix(1.5, .5, night); gl_FragColor = vec4(c * max(0., l - t) / max(l, .001), 1.); }', { A: { value: null }, B: { value: null }, px: { value: new THREE.Vector2() }, night: { value: 0 } });
    this.blur = pass('varying vec2 vU; uniform sampler2D A; uniform vec2 px; void main(){ vec3 c = texture2D(A, vU).rgb * .227; c += (texture2D(A, vU + px * 1.385).rgb + texture2D(A, vU - px * 1.385).rgb) * .316; c += (texture2D(A, vU + px * 3.231).rgb + texture2D(A, vU - px * 3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }', { A: { value: null }, px: { value: new THREE.Vector2() } });
    this.occ = pass(`varying vec2 vU; uniform sampler2D D; uniform vec2 clip, half_; uniform float px;
      float Z(vec2 u){ float z = texture2D(D, u).x; return clip.x * clip.y / ((clip.y - clip.x) * z - clip.y); } vec3 P(vec2 u){ float z = Z(u); return vec3((u * 2. - 1.) * half_ * -z, z); }
      void main(){ vec3 p = P(vU); if (p.z < -55.) { gl_FragColor = vec4(1.); return; } vec3 n = normalize(cross(dFdx(p), dFdy(p))); float a = fract(sin(dot(mod(gl_FragCoord.xy, 4.), vec2(12.9898, 78.233))) * 43758.5) * 6.283, o = 0.;
        for (int i = 0; i < 10; i++) { float f = (float(i) + .5) / 10., s = a + f * 15.; vec2 u = vU + vec2(cos(s), sin(s) * px) * f * min(.09, .42 / -p.z); vec3 v = P(u) - p; float l = length(v); o += max(0., dot(v / max(l, .001), n) - .12) * smoothstep(.95, .1, l); }
        gl_FragColor = vec4(vec3(mix(clamp(1. - o * .24, .25, 1.), 1., smoothstep(35., 55., -p.z))), 1.); }`, { D: { value: null }, clip: { value: new THREE.Vector2() }, half_: { value: new THREE.Vector2() }, px: { value: 1 } });
    this.out = pass(`varying vec2 vU; uniform sampler2D A, B, C, W, O; uniform vec2 aopx; uniform float bloom, hasAO, nvg, t, hurt, night, asp, fade;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec4 hands = texture2D(B, vU); vec3 c = texture2D(A, vU).rgb; if (hasAO > .5) { float o = 0.; for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) o += texture2D(O, vU + (vec2(float(x), float(y)) - 1.5) * aopx).r; c *= o / 16.; }
        c = c * (1. - hands.a) + hands.rgb; vec3 g = texture2D(C, vU).rgb, w = texture2D(W, vU).rgb; c += (g * .45 + w * .55) * bloom; vec2 q = vU - .5; float v = dot(q, q), n = h(gl_FragCoord.xy * .37 + fract(t) * 91.7) - .5;
        if (nvg > .01) { vec2 k = vec2(q.x * asp, q.y); float l = dot(c, vec3(.35, .5, .25)) * nvg; l = 1. - exp(-l * 1.25); l += n * (.16 - l * .08); l *= .93 + .07 * sin(gl_FragCoord.y * 1.6); vec3 e = mix(vec3(.02, .055, .045), vec3(.72, 1., .84), clamp(l, 0., 1.)); e *= smoothstep(1.15, .5, length(k)); gl_FragColor = vec4(e * fade, 1.);
          #include <colorspace_fragment>
          return; }
        #ifdef TONE_MAPPING
          c = toneMapping(c);
        #endif
        float l = dot(c, vec3(.21, .72, .07)); c = mix(vec3(l), c, mix(1.12, .3, hurt)); c = mix(c, c * c * (3. - 2. * c), .3); c *= mix(mix(vec3(.94, .98, 1.06), vec3(1.05, 1., .94), smoothstep(.04, .55, l)), mix(vec3(.9, .98, 1.1), vec3(1.03, 1., .97), smoothstep(.04, .5, l)), night); c *= 1. - v * .62; c += n * .014; gl_FragColor = vec4(max(c, 0.) * fade, 1.);
        #include <colorspace_fragment>
      }`, Object.fromEntries(['A', 'B', 'C', 'W', 'O'].map((k) => [k, { value: null }]).concat(['bloom', 'hasAO', 'nvg', 't', 'hurt', 'night', 'asp', 'fade'].map((k) => [k, { value: k === 'fade' ? 1 : 0 }]), [['aopx', { value: new THREE.Vector2() }]])));
  }
  size(w, h, tier) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (tier !== this.tier) { this.main?.depthTexture?.dispose(); this.main?.dispose(); this.hands?.dispose(); const samples = tier === 'low' ? 0 : 4; this.main = target({ depthBuffer: true, samples }); if (tier === 'high') { this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); } this.hands = target({ depthBuffer: true, samples }); this.tier = tier; }
    this.w = w; this.h = h; this.main.setSize(w, h); this.hands.setSize(w, h); this.a.setSize(w >> 2, h >> 2); this.b.setSize(w >> 2, h >> 2); this.c.setSize(w >> 4, h >> 4); this.d.setSize(w >> 4, h >> 4); this.ao.setSize(w >> 1, h >> 1);
  }
  run(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  soften(from, tmp, src = from) { const u = this.blur.uniforms; u.A.value = src.texture; u.px.value.set(1 / from.width, 0); this.run(this.blur, tmp); u.A.value = tmp.texture; u.px.value.set(0, 1 / from.height); this.run(this.blur, from); }
  render(scene, camera, first, look) {
    const r = this.r, o = this.out.uniforms, high = this.tier === 'high', bloom = this.tier !== 'low'; r.setRenderTarget(this.main); r.setClearColor(0, 1); r.clear(); r.render(scene, camera); r.setClearColor(0, 0); r.setRenderTarget(this.hands); r.clear(); if (first) r.render(first.scene, first.camera);
    if (high) { const u = this.occ.uniforms, t = Math.tan(camera.fov * Math.PI / 360); u.D.value = this.main.depthTexture; u.clip.value.set(camera.near, camera.far); u.half_.value.set(t * camera.aspect, t); u.px.value = camera.aspect; this.run(this.occ, this.ao); }
    if (bloom) { const u = this.bright.uniforms; u.A.value = this.main.texture; u.B.value = this.hands.texture; u.px.value.set(1 / this.w, 1 / this.h); u.night.value = look.night; this.run(this.bright, this.a); this.soften(this.a, this.b); this.soften(this.c, this.d, this.a); this.soften(this.c, this.d); }
    o.A.value = this.main.texture; o.B.value = this.hands.texture; o.C.value = this.a.texture; o.W.value = this.c.texture; o.O.value = this.ao.texture; o.aopx.value.set(2 / this.w, 2 / this.h); o.hasAO.value = high ? 1 : 0; o.bloom.value = bloom ? 1 : 0; o.asp.value = this.w / this.h; Object.entries(look).forEach(([k, v]) => { if (o[k]) o[k].value = v; }); this.run(this.out, null);
  }
}
