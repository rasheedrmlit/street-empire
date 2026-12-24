import * as THREE from 'three';

// Everything outdoors shares these, so night falls on the whole scene at once.
export const U = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uScroll: { value: 0 },
  uLamp: { value: new THREE.Color(0xffb066) }, uSpot: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLit: { value: 0.1 }, uNeon: { value: 1 },
  tMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }
};

export const LAMP_GAP = 28;
export const HOUSE_X = -400, HIGHWAY_X = 900, DOCK_X = 440;

const NOISE = /* glsl */`
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.; a *= .5; } return s; }
`;

// Street lamps sit on a fixed grid, so their light is computed rather than
// stored: hundreds of lamps for the price of four.
const LAMPS = /* glsl */`
  uniform float uTime, uNight, uWet, uRain, uScroll, uLit, uNeon; uniform vec3 uLamp; uniform vec4 uSpot;
  varying vec3 vW; varying vec3 vNw;
  vec3 lampLight(vec3 w, vec3 n){
    float cx = w.x < -250. ? ${HOUSE_X}. : (w.x > 700. ? ${HIGHWAY_X}. : (w.x > 330. ? ${DOCK_X}. : 0.)); float hw = cx == ${DOCK_X}. ? 6.4 : cx == ${HOUSE_X}. ? 4.7 : 9.4;
    float x = w.x - cx, z = w.z - uScroll * step(700., w.x);
    float reach = 1. - smoothstep(26., 40., abs(x));
    float sum = 0.;
    if (reach > 0. && uNight > 0.01) {
      float i0 = floor(z / ${LAMP_GAP}.);
      for (int s = 0; s < 2; s++) for (int j = 0; j < 2; j++) {
        vec3 d = vec3(x - (s == 0 ? -hw : hw), w.y - 8.1, z - (i0 + float(j)) * ${LAMP_GAP}.);
        float r2 = dot(d, d) + 1.5; vec3 l = d / sqrt(r2);
        float cone = smoothstep(.28, .92, -l.y);
        sum += cone * (.25 + .75 * max(dot(n, -l), 0.)) * 60. / r2;
      }
    }
    vec3 c = uLamp * sum * reach * uNight;
    if (uSpot.w > 0.) { float r = length(w.xz - uSpot.xy); c += vec3(.85, .93, 1.) * (1. - smoothstep(uSpot.z * .55, uSpot.z, r)) * uSpot.w; }
    return c;
  }
`;

/** Splice GLSL into a standard material and hook it to the shared uniforms. */
export function weave(mat, key, p = {}) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, p.uniforms || {});
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vNw; uniform float uTime; ${p.vHead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vMain || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.); vec3 nn = objectNormal;
        #ifdef USE_INSTANCING
          q = instanceMatrix * q; nn = mat3(instanceMatrix) * (nn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        #endif
        vW = (modelMatrix * q).xyz; vNw = normalize(mat3(modelMatrix) * nn); }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}\n${LAMPS}\n${p.fHead || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.fColor || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.fRough || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.fMetal || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.fNormal || ''}`)
      // Wet ground mirrors a strobe straight at the lens; keep it a glint, not a hole in the picture.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.1));')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * lampLight(vW, normalize(vNw)) * ${p.lampGain || '2.6'};\n${p.fGlow || ''}`);
  };
  return mat;
}

/** Buildings: windows, frames, rooms behind glass and shopfronts, all procedural. */
export function facadeMaterial() {
  return weave(new THREE.MeshStandardMaterial({ roughness: 0.9 }), 'facade', {
    vHead: 'attribute vec4 aInfo; flat varying vec4 vInfo; varying vec3 vL; flat varying vec3 vSize;',
    vMain: `vInfo = aInfo; vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vL = position * vSize;`,
    fHead: `flat varying vec4 vInfo; varying vec3 vL; flat varying vec3 vSize;
      float gWin, gLit; vec3 gRoom; float gShop; vec3 gShopC;`,
    // vInfo: seed, style, occupancy, shopfront flag
    fColor: `
      gWin = 0.; gLit = 0.; gRoom = vec3(0.); gShop = 0.; gShopC = vec3(0.);
      { vec3 n = normalize(vNw); float seed = vInfo.x, style = vInfo.y;
        float grime = fbm(vL.xz * .35 + vL.y * .22 + seed * 9.);
        diffuseColor.rgb *= .72 + .5 * grime;
        if (abs(n.y) > .5) { diffuseColor.rgb = mix(vec3(.13,.13,.14), diffuseColor.rgb * .4, .3) * (.7 + .6 * grime); }
        else {
          bool xf = abs(n.x) > .5;
          float along = xf ? vL.z : vL.x, width = xf ? vSize.z : vSize.x;
          vec3 tang = xf ? vec3(0,0,1) : vec3(1,0,0);
          float u = along + width * .5, v = vL.y;
          float fh = style == 2. ? 3.9 : style == 3. ? 3.7 : 3.3;
          float bay = style == 2. ? 1.7 : style == 1. ? 3.4 : style == 3. ? 2.3 : 2.7;
          bay = width / max(1., floor(width / bay + .5));
          float base = vInfo.w > .5 ? 4.8 : 0.;
          vec2 fw = vec2(fwidth(u), fwidth(v));
          if (v > base && v < vSize.y - 1.1) {
            vec2 cell = vec2(bay, fh), g = vec2(u, v - base) / cell, id = floor(g), f = fract(g);
            vec4 r = style == 2. ? vec4(.035,.965,.05,.95) : style == 1. ? vec4(.02,.98,.3,.82) : style == 3. ? vec4(.24,.76,.14,.86) : vec4(.24,.76,.22,.8);
            vec2 px = fw / cell, a = clamp(px, vec2(.004), vec2(.5));
            float wx = smoothstep(r.x - a.x, r.x + a.x, f.x) * (1. - smoothstep(r.y - a.x, r.y + a.x, f.x));
            float wy = smoothstep(r.z - a.y, r.z + a.y, f.y) * (1. - smoothstep(r.w - a.y, r.w + a.y, f.y));
            gWin = wx * wy;
            float far = smoothstep(.3, 1.1, max(px.x, px.y));
            gWin = mix(gWin, (r.y - r.x) * (r.w - r.z), far);
            float roll = h21(id + seed * 37.), occ = vInfo.z * uLit;
            // Offices light whole floors; homes light rooms.
            if (style == 2. || style == 1.) roll = mix(roll, h21(vec2(floor(id.x / 5.), id.y) + seed * 11.), .65);
            float on = step(roll, occ);
            gLit = mix(on, occ, far * .75);
            // Rooms behind the glass: intersect the view ray with a box.
            vec3 rd = normalize(vW - cameraPosition);
            vec3 q = vec3(dot(rd, tang), rd.y, max(.05, -dot(rd, n)));
            q += (1. - step(1e-4, abs(q))) * 2e-4; // looking straight along a wall
            vec3 p0 = vec3(f * cell, 0.), rm = vec3(cell, 4.5);
            vec3 t = (step(0., q) * rm - p0) / q; float tm = min(min(t.x, t.y), t.z);
            vec3 hit = (p0 + q * tm) / rm;
            float shade = tm == t.y ? (q.y > 0. ? 1.15 + 1.4 * step(.7, fract(hit.x * 2.)) * step(1., style) * step(style, 2.) : .22) : tm == t.z ? .62 : .42;
            shade *= 1.2 - .5 * hit.z; if (tm == t.z) shade *= mix(1., .3, step(hit.y, .22 + .3 * h21(vec2(floor(hit.x * 4.), id.x + id.y * 7.) + seed)));
            float k = h21(id * 1.7 + seed * 5.);
            vec3 tone = k < .62 ? vec3(1., .72, .42) : k < .86 ? vec3(1., .87, .7) : k < .95 ? vec3(.72, .85, 1.) : vec3(.55, .65, 1.);
            if (style == 2. || style == 1.) tone = mix(tone, vec3(.95, .93, .82), .6) * .62;
            float blind = step(.55, h21(id * 3.1 + seed)) * step(1. - .55 * h21(id + 7.7), f.y);
            gRoom = tone * mix(shade, .75, far) * mix(1., .55, blind) * (.55 + .7 * h21(id + 3.3));
            // Sills, piers and slab lines give the wall some depth.
            if (style == 3.) diffuseColor.rgb *= mix(1., .78, wx * (1. - wy) * (1. - far));
            if (style == 0.) { float br = step(.12, fract(v * 7.)) * step(.05, fract(u * 3. + .5 * floor(v * 7.))); diffuseColor.rgb *= mix(mix(.8, 1., br), .97, smoothstep(.05, .2, fw.y)); }
            if (style < 1. || style == 4.) diffuseColor.rgb *= 1. + .35 * (1. - far) * smoothstep(r.z - .1, r.z - .02, f.y) * step(f.y, r.z) * step(r.x - .04, f.x) * step(f.x, r.y + .04);
            vec3 glass = style == 2. ? diffuseColor.rgb * .22 + vec3(.01,.02,.03) : vec3(.035,.042,.05);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, gWin);
          } else if (v <= base) {
            float sb = width / max(1., floor(width / 6.5 + .5)); float si = floor(u / sb), sf = fract(u / sb);
            float shop = h21(vec2(si, seed * 71.)), open = step(shop, .35 + .4 * (1. - uNight));
            if (v > 3.6) { // fascia
              vec3 hue = .5 + .5 * cos(6.283 * (h21(vec2(si, seed)) + vec3(0., .33, .67)));
              diffuseColor.rgb = mix(diffuseColor.rgb * .45, hue * .3, .7);
              gShopC = hue; gShop = open * .9 * smoothstep(3.6, 3.8, v) * (1. - smoothstep(4.5, 4.7, v)) * step(.08, sf) * step(sf, .92) * step(.35, h21(floor(vec2(u * 2.6, 1.)) + si));
            } else {
              float gl = step(.06, sf) * step(sf, .94) * step(.5, v) * step(v, 3.3);
              float mull = step(.04, fract(sf * 3.)); gl *= mull;
              diffuseColor.rgb = mix(diffuseColor.rgb * .5, vec3(.03), gl);
              gWin = gl;
              if (open > .5) { vec2 gc = vec2(u * 3.4, v * 2.1); vec2 gi = floor(gc), gf = fract(gc); float it = h21(gi + si * 9.);
                float goods = mix(.75, .18 + .8 * it * step(.12, gf.x) * step(gf.y, .35 + .5 * h21(gi + 4.)), step(v, 2.35) * (1. - smoothstep(.25, .7, fw.x * 3.4))); gShopC = mix(vec3(1.,.8,.55), vec3(.8,.92,1.), step(.6, h21(vec2(si, 3.)))); gShopC = mix(gShopC, .5 + .5 * cos(6.283 * (it + vec3(0., .33, .67))), .4 * step(v, 2.35)); gShop = gl * (.2 + .7 * goods) * (.6 + .4 * v / 3.); }
              else { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.2,.21) * (.75 + .25 * step(.5, fract(v * 6.))), gl); gWin = 0.; }
            }
          }
        }
      }`,
    fRough: 'roughnessFactor = mix(mix(.92, .55, uWet), vInfo.y == 2. ? .07 : .12, gWin);',
    fMetal: 'metalnessFactor = vInfo.y == 2. ? gWin * .55 : 0.;',
    fGlow: `totalEmissiveRadiance += gRoom * gWin * gLit * mix(.12, 1.15, uNight);
      totalEmissiveRadiance += gShopC * gShop * mix(.18, 1.7, uNight) * uNeon;`
  });
}

/** Asphalt with markings, puddles and a planar reflection. mode: 0 avenue, 1 side street, 2 highway */
export function roadMaterial(mode) {
  return weave(new THREE.MeshStandardMaterial({ roughness: 0.95, color: 0xffffff }), 'road' + mode, {
    fHead: `uniform sampler2D tMirror; uniform mat4 uMirrorMat; uniform float uMirrorOn; float gPud; vec2 gRip;`,
    fColor: `{
      float x = vW.x - ${[0, HOUSE_X, HIGHWAY_X][mode].toFixed(1)}, z = vW.z ${mode === 2 ? '- uScroll' : ''};
      vec2 p = vec2(x, z); float ax = abs(x), fz = fwidth(z), dist = length(vW - cameraPosition);
      float n = fbm(p * .5), fine = mix(vnoise(p * 14.), .5, smoothstep(10., 45., dist));
      vec3 c = vec3(.062, .063, .067) * (.72 + .45 * n + .3 * fine);
      c *= 1. - .16 * (1. - smoothstep(.2, 1.1, abs(abs(ax - ${mode === 2 ? '3.6' : '4.5'}) - 1.7))); // tyre polish
      float seam = abs(x - 1.3 * sin(z * .11) - 5. * (vnoise(vec2(floor(z / 19.), 3.)) - .5) * 3.);
      c = mix(c, vec3(.025), (1. - smoothstep(.02, .05, seam)) * step(.45, vnoise(vec2(z * .05, 9.))) * .8);
      float wear = .55 + .45 * smoothstep(.25, .65, fbm(p * 1.7 + 4.));
      vec3 white = vec3(.62) * wear, yellow = vec3(.6, .4, .06) * wear;
      ${mode === 0 ? `
      float cz = mod(z + 45., 90.) - 45.; float inter = 1. - smoothstep(8.9, 9.1, abs(cz));
      float dl = (1. - smoothstep(.04, .07, abs(ax - .16))); c = mix(c, yellow, dl * (1. - inter));
      float dash = step(mod(z, 9.), 3.) ; c = mix(c, white, (1. - smoothstep(.045, .075, abs(ax - 4.5))) * dash * (1. - inter));
      c = mix(c, white, (1. - smoothstep(.03, .06, abs(ax - 8.1))) * (1. - inter) * .7);
      float cw = step(9.6, abs(cz)) * step(abs(cz), 12.4); c = mix(c, white, cw * step(.5, fract(x * .85)) * step(ax, 10.6));
      c = mix(c, white, step(13.4, abs(cz)) * step(abs(cz), 13.9) * step(ax, 8.1));` : mode === 1 ? '' : `
      float dash = step(mod(z, 12.), 3.6); c = mix(c, white, (1. - smoothstep(.05, .08, min(ax, abs(ax - 3.6)))) * dash);
      c = mix(c, x < 0. ? yellow : white, (1. - smoothstep(.06, .09, abs(ax - 7.3))));`}
      float low = fbm(p * .11 + 31.); 
      gPud = (1. - smoothstep(.4, .52, low)) * smoothstep(.1, .8, uWet) ;
      float gutter = smoothstep(9.2, 10.8, ax) * uWet * ${mode === 0 ? '.8' : '0.'};
      gPud = clamp(max(gPud, gutter), 0., 1.);
      c *= mix(1., .55, uWet * .8);
      diffuseColor.rgb = c;
      gRip = vec2(0.);
      if (uRain > .01 && dist < 45.) { for (int i = 0; i < 2; i++) { vec2 q = p * (1.3 + float(i) * .7) + float(i) * 13.; vec2 id = floor(q); vec2 o = fract(q) - .5 - .5 * (vec2(h21(id), h21(id + 5.)) - .5);
        float t = fract(uTime * 1.3 + h21(id + 9.)), r = length(o); gRip += normalize(o + 1e-4) * sin((r - t * .5) * 60.) * (1. - smoothstep(0., .08, abs(r - t * .5))) * (1. - t) * uRain; } }
    }`,
    lampGain: '4.6', fRough: 'roughnessFactor = mix(mix(.93, .42, uWet), .04, gPud);',
    fNormal: 'normal = normalize(normal + (viewMatrix * vec4(gRip.x, 0., gRip.y, 0.)).xyz * .18);',
    fGlow: `if (uMirrorOn > 0.) {
      vec4 mp = uMirrorMat * vec4(vW, 1.); vec2 uv = mp.xy / max(mp.w, 1e-3);
      float rough = mix(1., .06, gPud);
      vec2 jit = vec2(vnoise(vW.xz * 5.) - .5, (vnoise(vW.xz * 3. + 7.) - .5) * 2.) * .035 * rough + gRip * .012;
      vec3 refl = vec3(0.);
      for (int i = 0; i < 5; i++) { float k = (float(i) - 2.) * rough; refl += texture2D(tMirror, clamp(uv + jit + vec2(k * .0018, k * .018), .001, .999)).rgb; }
      refl /= 5.; if (!(refl.r + refl.g + refl.b < 1e4)) refl = vec3(0.);
      vec3 vd = normalize(cameraPosition - vW); float fres = .03 + .97 * pow(1. - clamp(vd.y, 0., 1.), 5.);
      totalEmissiveRadiance += min(refl, vec3(6.)) * fres * mix(.06 + .42 * uWet, 1., gPud);
    }`
  });
}

export function pavementMaterial() {
  return weave(new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.95 }), 'pave', {
    fColor: `{ vec2 p = vW.xz; float fw = max(fwidth(p.x), fwidth(p.y));
      vec2 g = abs(fract(p / 1.6) - .5); float j = smoothstep(.485, .5, max(g.x, g.y)) * (1. - smoothstep(.03, .15, fw));
      diffuseColor.rgb *= (.42 + .5 * fbm(p * .6)) * (1. - .45 * j) * mix(1., .6, uWet) * mix(.9, 1.08, h21(floor(p / 1.6))); }`,
    fRough: 'roughnessFactor = mix(.95, .35, uWet);'
  });
}

/** Cars and people: one geometry, a per-vertex part id, a per-instance colour. */
export function partMaterial(key, kinds, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  return weave(m, key, {
    vHead: `attribute float aPart; varying float vPart; ${extra.vHead || ''}`,
    vMain: `vPart = aPart; ${extra.vMain || ''}`,
    fHead: 'varying float vPart; float gR, gM; vec3 gE;',
    fColor: `gR = .5; gM = 0.; gE = vec3(0.); { int k = int(vPart + .5);\n${kinds}\n }`,
    fRough: 'roughnessFactor = gR;', fMetal: 'metalnessFactor = gM;', fGlow: 'totalEmissiveRadiance += gE;', lampGain: extra.lampGain
  });
}

/** Sky dome: gradient, sun or moon, drifting cloud, stars. */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uTime: U.uTime, uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uCover: { value: 0.3 }, uStars: { value: 0 }, uCloudLit: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `${NOISE}
      varying vec3 vD; uniform float uTime, uCover, uStars; uniform vec3 uTop, uMid, uLow, uSunDir, uSunCol, uCloudLit, uCloudDark;
      void main(){
        vec3 d = normalize(vD); float h = max(d.y, 0.);
        vec3 c = mix(uLow, uMid, smoothstep(0., .22, h)); c = mix(c, uTop, smoothstep(.12, .75, h));
        float s = max(dot(d, uSunDir), 0.);
        c += uSunCol * (pow(s, 8.) * .16 + pow(s, 64.) * .35);
        vec2 sp = d.xz / (h + .25) * 60.; vec2 si = floor(sp); float st = h21(si);
        c += uStars * step(.988, st) * (1. - smoothstep(.0, .12, length(fract(sp) - .5))) * (.5 + .5 * sin(uTime * 2. + st * 400.)) * smoothstep(.05, .3, h);
        vec3 disc = uSunCol * smoothstep(.99935, .9996, dot(d, uSunDir)) * 14.;
        vec2 q = d.xz / (h + .13) * 1.15 + uTime * .0035;
        float n = fbm(q + fbm(q * 1.7) * .5), cl = smoothstep(1. - uCover - .18, 1. - uCover + .22, n + .12) * smoothstep(.0, .14, h);
        float lit = clamp(fbm(q + uSunDir.xz * .16) - n + .55, 0., 1.);
        vec3 cc = mix(uCloudDark, uCloudLit, lit) + uSunCol * pow(s, 6.) * .28 * (1. - n);
        c = mix(c + disc, cc, cl * .93);
        c *= mix(1., .3, (1. - smoothstep(-.12, 0., d.y)));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
