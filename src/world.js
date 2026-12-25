// Draws a map: baked light, bumpy surfaces with moving highlights, signs, lamps, haze and a mirror if it has one.
import * as THREE from 'three';
import { build, lightUV } from './geometry.js';
import { groundAt, use } from './physics.js';
import { createSky } from './sky.js';

const media = (f) => new URL('./media/' + f, import.meta.url).href;
const SCALE = 6;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Light shared by everything: two muzzle flashes, the light volume and the reflections.
export const shared = {
  uVol: { value: null }, uVolDir: { value: null }, uFlashP: { value: [V(), V()] }, uFlashC: { value: [V(), V()] }, uEnv: { value: null }, uEnvOn: { value: 0 }, uTime: { value: 0 }, uLift: { value: 1 }, uNear: { value: 0 },
  uTouch: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, -99, 0, 0)) }, uTouchN: { value: 0 }, // where feet and fallen bodies meet the ground
  uVol0: { value: V() }, uVolS: { value: V(1, 1, 1) }, uVolN: { value: V(1, 1, 1) }, uHaze: { value: V() }, uGlassZ: { value: 0 }, // set by the map
  uWoundM: { value: Array.from({ length: 12 }, () => new THREE.Matrix4()) }, uWoundI: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, uWoundN: { value: 0 }, // bullet marks on bodies, see blood.js
  uStage: { value: 0 }, uKey: { value: V(0, 3.4, 0) }, uKeyC: { value: V(1, 0.93, 0.82) }, // the front screen: the depot goes dark except for one lamp over the character
};
const f3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;
export const LIGHT_GLSL = /* glsl */`
precision highp sampler3D;
uniform sampler3D uVol, uVolDir; uniform vec3 uVol0, uVolS, uVolN; uniform vec3 uFlashP[2]; uniform vec3 uFlashC[2]; uniform float uLift, uStage; uniform vec3 uKey, uKeyC;
void volumeLight(vec3 p, vec3 n, out vec3 E, out vec3 D) {
  vec3 q = clamp((p + n * .16 - uVol0) / uVolS, .5 / uVolN, 1. - .5 / uVolN);
  vec3 a = texture(uVol, q).rgb; E = a * a * ${SCALE.toFixed(1)}; D = texture(uVolDir, q).rgb * 2. - 1.;
  if (uStage > .0) { vec3 d = uKey - p; float r2 = dot(d, d); d /= sqrt(r2); E = E * mix(1., .05, uStage) + uStage * uKeyC * smoothstep(.5, .93, d.y) / (r2 + .4); D = mix(D, d * .97, uStage); }
}
vec3 flashLight(vec3 p, vec3 n) {
  vec3 s = vec3(0.);
  for (int i = 0; i < 2; i++) { vec3 d = uFlashP[i] - p; float r = dot(d, d) + .02; s += uFlashC[i] * (max(dot(n, d) / sqrt(r), 0.) * .85 + .15) / (r + .45) * smoothstep(110., 10., r); }
  return s;
}`;
// Bullet marks: a small dark hole where the shot went in, and blood that soaks outwards and down through cloth, or beads and runs on skin.
const WOUND_GLSL = /* glsl */`
uniform mat4 uWoundM[12]; uniform vec4 uWoundI[12]; uniform int uWoundN; float woundWet = 0.;
float wh(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1., 0.)), f.x), mix(wh(i + vec2(0., 1.)), wh(i + 1.), f.x), f.y); }
void wounds(vec3 p, vec3 n, inout vec3 col) {
  for (int i = 0; i < 12; i++) { if (i >= uWoundN) break; vec3 q = (uWoundM[i] * vec4(p, 1.)).xyz; vec4 w = uWoundI[i]; float R = w.x * 2.4; if (q.z > .3 || q.z < -.1 || abs(q.x) > R || abs(q.y) > R * 1.5) continue;
    float face = dot(normalize(mat3(uWoundM[i]) * n), vec3(0., 0., 1.)); if (face < -.1) continue; float age = w.y, grow = 1. - exp(-age * .55), dry = 1. - exp(-age / 26.), n1 = wn(q.xy * 34. + w.w), n2 = wn(q.xy * 120. + w.w * 3.), r = length(q.xy);
    vec2 e = vec2(q.x * 1.12, q.y < 0. ? q.y * mix(.95, .56, grow) : q.y * 1.2);
    #ifdef SKIN
    float s = w.x * .3 * (.45 + .55 * grow), k = smoothstep(s, s * .8, length(e) + (n1 - .5) * s * 1.1); float run = 0.; for (int j = 0; j < 2; j++) { float x = (float(j) - .4) * .011 + (wn(vec2(q.y * 40., w.w + float(j) * 9.)) - .5) * .006, l = w.x * (1.1 + float(j) * .8) * grow; run = max(run, smoothstep(.0034, .0018, abs(q.x - x)) * step(q.y, 0.) * smoothstep(-l, -l + .004, q.y)); } k = max(k, run);
    #else
    float s = w.x * (.22 + .98 * grow), d = length(e) + (n1 - .5) * s * .75 + (n2 - .5) * s * .16, k = smoothstep(s, s * .74, d) * (.8 + .2 * n2); k = max(k, smoothstep(s * 1.03, s * .97, d) * smoothstep(s * .82, s * .98, d) * .45);
    #endif
    k *= smoothstep(-.1, .2, face) * smoothstep(.3, .24, q.z) * smoothstep(-.1, -.05, q.z); vec3 blood = mix(mix(vec3(.21, .006, .006), vec3(.085, .014, .009), dry), vec3(.045, .003, .003), smoothstep(.5, 0., r / s) * .7); blood *= .42 + .58 * smoothstep(0., .25, dot(col, vec3(.33))); col = mix(col, blood, k * .95); woundWet = max(woundWet, k * (1. - dry * .75));
    if (w.z > .5) { float h = r + (n2 - .5) * .0028; col = mix(col, vec3(.028, .003, .003), smoothstep(.0105, .0062, h)); col = mix(col, vec3(.004), smoothstep(.0058, .0036, h)); woundWet *= smoothstep(.0036, .0062, h); }
  }
}`;
const dirShadow = /getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/.exec(THREE.ShaderChunk.lights_fragment_begin)?.[0] ?? '';
const SHADOW = dirShadow.replaceAll('directionalLightShadow.', 'directionalLightShadows[ 0 ].').replaceAll('[ i ]', '[ 0 ]');

const vertex = /* glsl */`
attribute vec3 tint; varying vec3 vP, vN, vTint; varying vec2 vUv; varying float vDepth;
#ifdef FLAT
attribute vec2 uv1; varying vec2 vL;
#endif
#include <common>
#include <shadowmap_pars_vertex>
void main() {
  vUv = uv; vTint = tint;
  #ifdef FLAT
  vL = uv1;
  #endif
  vec4 worldPosition = modelMatrix * vec4(position, 1.); vP = position; vN = normal;
  vec4 mvPosition = viewMatrix * worldPosition; vDepth = length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;
  vec3 transformedNormal = normalMatrix * normal;
  #define HAS_NORMAL
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * (vec4(position + normal * .03, 1.));
  #endif
}`;
const fragment = /* glsl */`
varying vec3 vP, vN, vTint; varying vec2 vUv; varying float vDepth;
uniform sampler2D map, bumps; uniform vec3 uEye; uniform float uRough, uMetal, uClip;
uniform vec4 uTouch[16]; uniform int uTouchN;
uniform samplerCube uEnv; uniform float uEnvOn; uniform vec3 uHaze, uProbe, uBoxLo, uBoxHi, uDado;
#ifdef FLAT
varying vec2 vL; uniform sampler2D uLight, uLightDir;
#endif
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${LIGHT_GLSL}
void main() {
  if (vP.z < uClip) discard;
  vec3 ng = normalize(vN), col = texture2D(map, vUv).rgb, b = texture2D(bumps, vUv).rgb, t = vTint;
  float hi = max(col.r, max(col.g, col.b)), sat = (hi - min(col.r, min(col.g, col.b))) / (hi + .02);
  #ifdef DADO
  float h = vP.y > uDado.y - .05 && vP.x < uDado.z ? vP.y - uDado.y : vP.y, edge = 1.32 + (b.b - .6) * .06;
  t = mix(DADO_LOW, DADO_HIGH, smoothstep(edge - .006, edge + .006, h)); t = mix(t, vec3(.12, .11, .1), smoothstep(.02, .0, abs(h - edge - .035)) * .8); t *= mix(.62, 1., smoothstep(-.05, .5, h));
  #endif
  col *= mix(t, vec3(1.), smoothstep(.22, .5, sat) * STAIN);
  // Bumps without stored tangents
  vec3 q0 = dFdx(vP), q1 = dFdy(vP); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv); vec3 T = cross(q1, ng) * s0.x + cross(ng, q0) * s1.x, B = cross(q1, ng) * s0.y + cross(ng, q0) * s1.y; float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  vec2 bn = b.rg * 2. - 1.; float fade = smoothstep(26., 6., vDepth) * .75 + .25; vec3 nrm = normalize(ng * sqrt(max(.05, 1. - dot(bn, bn))) + (T * bn.x + B * bn.y) * inv * fade);
  float rough = clamp(b.b * uRough, .06, 1.); vec3 E, D; vec3 view = normalize(uEye - vP);
  #ifdef FLAT
  vec3 a = texture2D(uLight, vL).rgb; E = a * a * ${SCALE.toFixed(1)}; D = texture2D(uLightDir, vL).rgb * 2. - 1.; float len = min(1., length(D)); vec3 l = D / max(len, .001); float gl = max(dot(ng, l), .18);
  E *= mix(1., clamp(dot(nrm, l), 0., 1.) / gl, len * .85); vec3 L = E * len / gl;
  if (uStage > .0) { vec3 E2, D2; volumeLight(vP, ng, E2, D2); l = normalize(mix(l, D2, uStage)); float shade = clamp(dot(E, vec3(.6)), .25, 1.); E2 *= max(.12, dot(nrm, D2)) * shade; E = mix(E, E * .05 + E2, uStage); L = mix(L, E2, uStage); }
  #else
  volumeLight(vP, ng, E, D); float len = min(1., length(D)); vec3 l = D / max(len, .001); vec3 L = E * len * 2.2; E = E * max(.3, 1. + 1.9 * dot(nrm, D)) + .02; 
  #endif
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  float sh = mix(.34, 1., getShadowMask()); E *= sh; L *= sh;
  #endif
  float ao = 1.; if (ng.y > .4) for (int i = 0; i < 16; i++) { if (i >= uTouchN) break; vec3 d = vP - uTouch[i].xyz; float r = uTouch[i].w; ao *= 1. - .84 * exp(-dot(d.xz, d.xz) / (r * r)) * smoothstep(.45, .06, abs(d.y)); } E *= ao; L *= ao; float peak = max(E.r, max(E.g, E.b)); if (peak > 1.5) E *= (1.5 + (peak - 1.5) / (1. + (peak - 1.5) / 1.6)) / peak;
  vec3 fl = flashLight(vP, nrm); E += fl;
  vec3 F0 = mix(vec3(.04), col, uMetal), H = normalize(view + l); float r2 = max(rough * rough, .004), nh = max(dot(nrm, H), 0.), k = nh * nh * (r2 * r2 - 1.) + 1., nv = max(dot(nrm, view), .02), nl = max(dot(nrm, l), 0.);
  float fr = pow(max(1. - nv, 0.), 5.); vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * fr;
  vec3 spec = L * nl * min(r2 * r2 / (3.1416 * k * k), 14.) * .25 / max(.18, mix(nv, 1., r2 * .5)) * F * 3.;
  float lum = dot(E, vec3(.3, .59, .11));
  if (uEnvOn > 0.) { vec3 R = reflect(-view, nrm), tt = max((uBoxHi - vP) / R, (uBoxLo - vP) / R); float d = min(min(tt.x, tt.y), tt.z); R = vP + R * d - uProbe; vec3 env = textureLod(uEnv, R, rough * 6.5).rgb; spec += env * F * (1. - rough * .75) * smoothstep(.0, .5, lum + .12) * 1.4; }
  vec3 outc = col * (1. - uMetal * .75) * E * .3183 * uLift + spec * uLift + fl * F * .1;
  outc = mix(uHaze, outc, exp(-vDepth * .013)); outc = mix(outc, vec3(dot(outc, vec3(.3, .59, .11))) * vec3(.93, 1., 1.03), uStage * .62);
  gl_FragColor = vec4(clamp(outc, 0., 60.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const loader = new THREE.TextureLoader();
const tex = (file, srgb, wrap = true, aniso = 4) => new Promise((ok, no) => loader.load(media(file), (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; ok(t); }, undefined, no));
async function volume(file, n) { // unpack the slices into a real 3D texture
  const t = await tex(file, false, false, 1), im = t.image, [nx, ny, nz] = n, c = document.createElement('canvas'); c.width = nx * ny; c.height = nz; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(nx * ny * nz * 4);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = (z * nx * ny + y * nx + x) * 4, b = (z * ny * nx + y * nx + x) * 4; o[a] = d[b]; o[a + 1] = d[b + 1]; o[a + 2] = d[b + 2]; o[a + 3] = 255; }
  t.dispose(); const v = new THREE.Data3DTexture(o, nx, ny, nz); v.minFilter = v.magFilter = THREE.LinearFilter; v.needsUpdate = true; return v;
}

// Make an ordinary three.js material (characters, guns) take its light from the depot.
const patched = new WeakSet();
export function lit(root) { root.traverse((o) => { for (const m of [o.material].flat()) if (m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial) && !patched.has(m)) patch(m); }); return root; }
function patch(m) {
  patched.add(m); const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  const kind = key?.() ?? '', clean = m.userData.clean || kind.startsWith('gun') || kind === 'hair' || kind === 'rope'; // guns and hair take no marks
  m.customProgramCacheKey = () => (key ? key() : '') + (clean ? 'depot-clean' : 'depot');
  m.onBeforeCompile = function (s, r) {
    before?.call(this, s, r); for (const k of ['uVol', 'uVolDir', 'uVol0', 'uVolS', 'uVolN', 'uGlassZ', 'uFlashP', 'uFlashC', 'uLift', 'uStage', 'uKey', 'uKeyC', ...(clean ? ['uNear'] : ['uWoundM', 'uWoundI', 'uWoundN'])]) s.uniforms[k] = shared[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDepotP; varying float vDepotM;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 dw = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n dw = instanceMatrix * dw;\n#endif\n dw = modelMatrix * dw; vDepotM = determinant(mat3(modelMatrix)) < 0. ? 1. : 0.; vDepotP = dw.xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDepotP; varying float vDepotM; uniform float uGlassZ;' + LIGHT_GLSL + (clean ? 'uniform float uNear;' : (kind === 'skin' ? '\n#define SKIN\n' : '\n') + WOUND_GLSL))
      .replace('#include <color_fragment>', clean ? '#include <color_fragment>\nif (vViewPosition.z < uNear && vViewPosition.z < uNear * (.95 + .05 * fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5))) discard; // the stock against your cheek does not block the view' : '#include <color_fragment>\nif (uWoundN > 0) { vec3 wp = vDepotP, wq = normalize((vec4(vNormal, 0.) * viewMatrix).xyz) * (gl_FrontFacing ? 1. : -1.); if (vDepotM > .5) { wp.z = 2. * uGlassZ - wp.z; wq = vec3(wq.xy, -wq.z); } wounds(wp, wq, diffuseColor.rgb); }')
      .replace('#include <roughnessmap_fragment>', clean ? '#include <roughnessmap_fragment>' : '#include <roughnessmap_fragment>\n' + (kind === 'skin' ? 'roughnessFactor = mix(roughnessFactor, .24, woundWet * .85);' : 'roughnessFactor = max(roughnessFactor, woundWet * .8);'))
      .replace('#include <lights_fragment_maps>', /* glsl */`
      { vec3 dn = normalize((vec4(normal, 0.) * viewMatrix).xyz), dp = vDepotP, E, D; if (vDepotM > .5) { dn.z = -dn.z; dp.z = 2. * uGlassZ - dp.z; }
        volumeLight(dp, vec3(0.), E, D); E *= uLift; float len = min(1., length(D)), sh = 1.;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        if (vDepotM < .5) sh = receiveShadow ? ${SHADOW || '1.'} : 1.;
        #endif
        float peak = max(E.r, max(E.g, E.b)); E *= peak > 1.1 ? (1.1 + (peak - 1.1) / (1. + (peak - 1.1) / 1.1)) / peak : 1.; // bright spots keep some colour in skin and pale cloth
        float up = dn.y * .5 + .5, under = mix(.6, 1., sh), edge = pow(1. - clamp(abs(dot(normalize(vNormal), geometryViewDir)), 0., 1.), 3.); irradiance += E * edge * .5 * (1. - uStage);
        #ifndef STANDARD
        reflectedLight.directDiffuse += E * (.0035 + edge * .02) * (dn.y * .5 + .6); // a little fuzz, so far-off black cloth keeps its shape
        #endif
        irradiance += E * mix(mix(.32, .84, up * up) * mix(1., .7, len) * under, .24, uStage);
        vec3 l = D / max(len, .001); if (vDepotM > .5) l.z = -l.z; directLight.direction = normalize((viewMatrix * vec4(l, 0.)).xyz); directLight.color = E * len * mix(2.7 * mix(.12, 1., sh), 1.9 * mix(.25, 1., sh), uStage); directLight.visible = true;
        RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        for (int i = 0; i < 2; i++) { vec3 d = uFlashP[i] - dp; float r = dot(d, d) + .02; if (vDepotM > .5) d.z = -d.z; directLight.direction = normalize((viewMatrix * vec4(d, 0.)).xyz); directLight.color = min(uFlashC[i] / (r + 1.1), vec3(1.5 + 4. * uStage)) * smoothstep(110., 10., r); RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
        if (uStage > .0) { float rim = pow(1. - clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 2.4) * smoothstep(-.25, .7, dn.y + dn.z * .5); reflectedLight.directSpecular += uStage * rim * vec3(.5, .66, .82) * (.05 + .5 * material.diffuseColor); }
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
        radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * clamp(dot(E, vec3(.6)), .22, 1.7);
        #endif
      }`);
  };
  m.needsUpdate = true;
}

// Surface pictures are shared between maps and stay loaded.
const surfaces = new Map(), surface = (m) => { const k = m === 'metal' ? 'paint' : m; if (!surfaces.has(k)) surfaces.set(k, Promise.all([tex(k + '.jpg', true), tex(k + '_n.jpg', false)])); return surfaces.get(k); };
export async function createWorld(renderer, scene, map, { software = false } = {}) {
  const g = build(map), at = map.id + '/', mats = [...new Set([...g.flats.map((f) => f.m), ...Object.keys(g.shapes)])], vol = map.volume, junk = [];
  const [light, lightDir, volA, volB, decals, ...pairs] = await Promise.all([tex(at + 'light.jpg', false, false), tex(at + 'lightdir.jpg', false, false), volume(at + 'volume.png', vol.n), volume(at + 'volumedir.png', vol.n), tex(at + 'decals.png', true, false, 8), ...mats.map(surface)]);
  light.generateMipmaps = lightDir.generateMipmaps = false; light.minFilter = lightDir.minFilter = THREE.LinearFilter; junk.push(light, lightDir, volA, volB, decals);
  use(map.space); const group = new THREE.Group(), twin = new THREE.Group(), textures = Object.fromEntries(mats.map((m, i) => [m, pairs[i]])), M = map.mirror, { ATLAS, PICS, PLACED, ON } = map.signs;
  const own = { uProbe: { value: V(...map.probe.at) }, uBoxLo: { value: V(...map.probe.lo) }, uBoxHi: { value: V(...map.probe.hi) }, uDado: { value: V(0, map.dado?.y[1] ?? 1e3, map.dado?.x ?? 1e3) } };
  function enter() { // point everything that is lit at this map
    use(map.space); shared.uVol.value = volA; shared.uVolDir.value = volB; shared.uVol0.value.set(vol.x0 - vol.step[0] / 2, vol.y0 - vol.step[1] / 2, vol.z0 - vol.step[2] / 2); shared.uVolS.value.set(...vol.n.map((k, i) => k * vol.step[i])); shared.uVolN.value.set(...vol.n); shared.uHaze.value.set(...map.haze); shared.uGlassZ.value = M?.z ?? 0; scene.background.setRGB(...map.haze); shared.uEnv.value = env ?? blank; shared.uEnvOn.value = env ? 1 : 0; if (pmrem) { scene.environment = pmrem.texture; scene.environmentIntensity = 2.6; } scene.add(group, mirror, flip);
  }
  let env = null, pmrem = null;
  const blank = new THREE.CubeTexture();
  // One light from straight above gives moving people a shadow. Its brightness is 0: the light itself is baked.
  const sun = new THREE.DirectionalLight(0xffffff, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(software ? 512 : 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.1, far: 9 }); group.add(sun, sun.target);

  const LOW = { brick: [0.17, 0.26, 0.22], block: [0.2, 0.29, 0.26] }, HIGH = { brick: [0.86, 0.83, 0.7], block: [0.88, 0.86, 0.76] };
  const ROUGH = { plate: 0.8, paint: 0.95, floor: 0.9, ribbed: 0.95 }, eyeU = { value: V() }, eyeM = { value: V() };
  function material(m, flat, mirror) {
    const u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { map: { value: null }, bumps: { value: null }, uRough: { value: ROUGH[m] ?? 1 }, uMetal: { value: m === 'plate' || m === 'metal' ? 0.65 : 0 }, uClip: { value: mirror ? M.z - 0.004 : -1000 }, uLight: { value: null }, uLightDir: { value: null } }]);
    Object.assign(u, shared, own); [u.map.value, u.bumps.value] = textures[m]; u.uLight.value = light; u.uLightDir.value = lightDir; u.uEye = mirror ? eyeM : eyeU;
    const defines = { STAIN: m === 'ribbed' || m === 'paint' || m === 'metal' || m === 'brick' ? '1.' : '0.' }; if (flat) defines.FLAT = 1; if (flat && LOW[m] && map.dado) { defines.DADO = 1; defines.DADO_LOW = f3(LOW[m]); defines.DADO_HIGH = f3(HIGH[m]); }
    const mat = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader: vertex, fragmentShader: fragment, lights: true });
    if (mirror) Object.assign(mat, STENCIL); return mat;
  }
  const STENCIL = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc };
  const F = THREE.Float32BufferAttribute, add = (m, geo, flat) => {
    geo.computeBoundingSphere(); const a = new THREE.Mesh(geo, material(m, flat, false)); a.receiveShadow = true; a.matrixAutoUpdate = false; a.renderOrder = 1; group.add(a);
    if (M) { const b = new THREE.Mesh(geo, material(m, flat, true)); b.receiveShadow = true; b.renderOrder = 4; twin.add(b); } return a;
  };
  const by = {}; for (const f of g.flats) (by[f.m] ??= []).push(f);
  for (const m in by) {
    const pos = [], nor = [], uv = [], uv1 = [], tint = [], idx = [];
    for (const f of by[m]) { const b = pos.length / 3; for (let k = 0; k < 4; k++) { const u = k === 1 || k === 2 ? 1 : 0, v = k >= 2 ? 1 : 0, p = f.O.clone().addScaledVector(f.U, u).addScaledVector(f.V, v), [lx, ly] = lightUV(f, k); pos.push(p.x, p.y, p.z); nor.push(f.N.x, f.N.y, f.N.z); uv.push(f.uv[0] + u * f.uv[2], f.uv[1] + v * f.uv[3]); uv1.push((lx) / g.light.w, 1 - ly / g.light.h); tint.push(...f.tint.map((c) => c ** 2.2)); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(pos, 3)); geo.setAttribute('normal', new F(nor, 3)); geo.setAttribute('uv', new F(uv, 2)); geo.setAttribute('uv1', new F(uv1, 2)); geo.setAttribute('tint', new F(tint, 3)); geo.setIndex(idx); add(m, geo, true);
  }
  for (const m in g.shapes) { const s = g.shapes[m], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(s.pos, 3)); geo.setAttribute('normal', new F(s.nor, 3)); geo.setAttribute('uv', new F(s.uv, 2)); geo.setAttribute('tint', new F(s.tint.map((c) => c ** 2.2), 3)); geo.setIndex(s.idx); add(m, geo, false); }

  // ---- Dark seams where things meet the floor -----------------------------------------------------------
  {
    const pos = [], a = [], idx = [], out = 0.17;
    map.space.boxes.forEach((b, at) => {
      const S = map.solids[at]; if (!b.shoot || b.y1 - b.y0 < 0.12 || S.k === 'bench' || S.k === 'rail') return; const P = (x, z) => [b.x + x * b.c + z * b.s, b.z - x * b.s + z * b.c];
      const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [P(i * b.hw, j * b.hd), P(i * (b.hw + out), j * (b.hd + out))]);
      for (let k = 0; k < 4; k++) { // each side in short pieces, left out where the floor beside it is missing or lower
        const [p0, q0] = ring[k], [p1, q1] = ring[(k + 1) % 4], n = Math.max(1, Math.ceil(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 0.8)), mix = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
        for (let i = 0; i < n; i++) { const A = mix(p0, p1, i / n), B = mix(p0, p1, (i + 1) / n), C = mix(q0, q1, (i + 1) / n), D = mix(q0, q1, i / n), m = [(A[0] + B[0] + C[0] + D[0]) / 4, (A[1] + B[1] + C[1] + D[1]) / 4]; if ([m, C, D].some((q) => Math.abs(groundAt(q[0], q[1], b.y0 + 0.02) - b.y0) > 0.03)) continue; const o = pos.length / 3; for (const q of [A, B, C, D]) pos.push(q[0], b.y0 + 0.004, q[1]); a.push(1, 1, 0, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      }
      if (S.hide && Math.abs(groundAt(b.x, b.z, b.y0 + 0.02) - b.y0) < 0.03) { const o = pos.length / 3; for (const [q] of ring) pos.push(q[0], b.y0 + 0.004, q[1]); a.push(1, 1, 1, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } // things a little smaller than the box around them
    });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(pos, 3)); geo.setAttribute('a', new F(a, 1)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: 'attribute float a; varying float k; void main() { k = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float k; void main() { gl_FragColor = vec4(0., 0., 0., k * k * .62); }' })); m.renderOrder = 4; group.add(m);
  }

  // ---- Signs, paint and graffiti ----------------------------------------------------------------------
  {
    const pos = [], nor = [], uv = [], idx = [], quad = (pic, c, r, u, w) => { const [px, py, pw, ph] = PICS[pic], h = w * ph / pw, N = r.clone().cross(u).normalize(), b = pos.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(r, i * w / 2).addScaledVector(u, j * h / 2); pos.push(p.x, p.y, p.z); nor.push(N.x, N.y, N.z); uv.push((px + (i > 0 ? pw - 1 : 1)) / ATLAS[0], 1 - (py + (j > 0 ? 1 : ph - 1)) / ATLAS[1]); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const right = { n: V(-1), s: V(1), e: V(0, 0, -1), w: V(0, 0, 1) };
    for (const [k, x, y, z, w, f, t = 0] of PLACED) f === 't' ? quad(k, V(x, y, z), V(Math.cos(t), 0, -Math.sin(t)), V(-Math.sin(t), 0, -Math.cos(t)), w) : quad(k, V(x, y, z), right[f], V(0, 1, 0), w);
    for (const [k, x, y0, z, r, along, up, side, w] of ON) { const R = V(Math.cos(r), 0, -Math.sin(r)), O = V(Math.sin(r), 0, Math.cos(r)); quad(k, V(x, y0 + up, z).addScaledVector(R, along * side).addScaledVector(O, side * 1.212), R.clone().multiplyScalar(side), V(0, 1, 0), w); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(pos, 3)); geo.setAttribute('normal', new F(nor, 3)); geo.setAttribute('uv', new F(uv, 2)); geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, map: { value: decals } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec3 vP, vN; varying vec2 vUv; varying float vDepth; void main() { vP = position; vN = normal; vUv = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vDepth = length(m.xyz); gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec3 vP, vN; varying vec2 vUv; varying float vDepth; uniform sampler2D map; uniform vec3 uHaze;\n#include <common>\n${LIGHT_GLSL}\nvoid main() { vec4 c = texture2D(map, vUv); if (c.a < .02) discard; vec3 E, D; volumeLight(vP, vN * 1.6, E, D); E = E * max(.25, 1. + 1.6 * dot(vN, D)) + flashLight(vP, vN); vec3 o = mix(uHaze, c.rgb * E * .3183 * uLift * .9, exp(-vDepth * .013)); gl_FragColor = vec4(o, c.a * .92);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 5; group.add(m);
  }

  const TONE = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
  // ---- Signs lit from inside ----------------------------------------------------------------------------
  const neon = map.signs.GLOW ?? [];
  if (neon.length) {
    const pos = [], uv = [], k = [], idx = [], right = { n: V(-1), s: V(1), e: V(0, 0, -1), w: V(0, 0, 1) };
    neon.forEach(([pic, x, y, z, w, f, power], n) => { const [px, py, pw, ph] = PICS[pic], h = w * ph / pw, b = pos.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = V(x, y + j * h / 2, z).addScaledVector(right[f], i * w / 2); pos.push(p.x, p.y, p.z); uv.push((px + (i > 0 ? pw - 1 : 1)) / ATLAS[0], 1 - (py + (j > 0 ? 1 : ph - 1)) / ATLAS[1]); k.push(power, n); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(pos, 3)); geo.setAttribute('uv', new F(uv, 2)); geo.setAttribute('k', new F(k, 2)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, map: { value: decals } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute vec2 k; varying vec2 vUv, vK; varying float d; void main() { vUv = uv; vK = k; vec4 m = modelViewMatrix * vec4(position, 1.); d = length(m.xyz); gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uHaze; uniform float uTime; varying vec2 vUv, vK; varying float d; void main() { vec4 c = texture2D(map, vUv); if (c.a < .01) discard; float t = uTime + vK.y * 13.7, f = 1. - .35 * step(.985, sin(t * 1.3) * sin(t * .37)) * step(0., sin(t * 71.)); vec3 o = c.rgb * vK.x * f * uLift; gl_FragColor = vec4(mix(uHaze, o, exp(-d * .009)), c.a);\n${TONE}\n}`.replace('uniform float uTime;', 'uniform float uTime, uLift;') })); m.renderOrder = 5; group.add(m);
  }
  // ---- Window panes you can see through ---------------------------------------------------------------
  if (g.panes.length) {
    const pos = [], nor = [], idx = [];
    for (const s of g.panes) { const ax = s.w > s.d, c = Math.cos(s.r ?? 0), q = Math.sin(s.r ?? 0), b = pos.length / 3, L = (ax ? s.w : s.d) / 2; for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const lx = ax ? i * L : 0, lz = ax ? 0 : i * L; pos.push(s.x + lx * c + lz * q, s.y + j * s.h, s.z - lx * q + lz * c); nor.push(ax ? q : c, 0, ax ? c : -q); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(pos, 3)); geo.setAttribute('normal', new F(nor, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, ...own }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec3 vP, vN, vE; void main() { vP = position; vN = normal; vE = cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vP, vN, vE; uniform samplerCube uEnv; uniform float uEnvOn; uniform vec3 uProbe, uBoxLo, uBoxHi;\n${LIGHT_GLSL}\nvoid main() { vec3 v = normalize(vE - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float f = .04 + .96 * pow(clamp(1. - dot(n, v), 0., 1.), 5.); vec3 E, D, c = vec3(0.); volumeLight(vP, n, E, D); if (uEnvOn > 0.) { vec3 R = reflect(-v, n), t = max((uBoxHi - vP) / R, (uBoxLo - vP) / R); R = vP + R * min(min(t.x, t.y), t.z) - uProbe; c = textureLod(uEnv, R, 1.5).rgb; } float dirt = .035 + .05 * smoothstep(.6, 0., fract(vP.y)) * step(vP.y, 1.) + .02 * sin(vP.x * 3.1 + vP.z * 4.7 + vP.y * 2.); c = c * f * 1.6 + E * dirt + flashLight(vP, n) * dirt; gl_FragColor = vec4(c * uLift, clamp(f * .75 + .06 + dirt, 0., .9));\n${TONE}\n}` })); m.renderOrder = 7; group.add(m);
  }
  const sky = map.night || map.day ? createSky(map, shared, software) : null; if (sky) group.add(sky);

  // ---- Lamps: glowing parts, soft halos, light shafts and drifting dust ---------------------------------
  const halos = [], shafts = { pos: [], a: [], idx: [], col: [] }, bulbs = { pos: [], col: [], idx: [] };
  const push = (bag, geo, x, y, z, c) => { const b = bag.pos.length / 3, P = geo.attributes.position; for (let i = 0; i < P.count; i++) { bag.pos.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); bag.col.push(...c); } for (const i of geo.index.array) bag.idx.push(i + b); };
  for (const l of g.glow) {
    const hot = l.c.map((c) => (0.35 + 0.65 * c) * 9), sky = l.g === 'sky';
    const geo = l.g === 'disc' ? new THREE.CircleGeometry(l.s, 18).rotateX(Math.PI / 2) : l.g === 'bar' ? new THREE.CylinderGeometry(l.thin ? 0.012 : 0.022, l.thin ? 0.012 : 0.022, l.s, 6).rotateZ(Math.PI / 2).rotateY(l.r ?? 0) : l.g === 'panel' ? new THREE.BoxGeometry(l.s, 0.02, 0.18) : sky ? new THREE.PlaneGeometry(l.w, l.d).rotateX(l.up ? -Math.PI / 2 : Math.PI / 2) : new THREE.SphereGeometry(l.s, 10, 8);
    push(bulbs, geo, l.x, l.y + (l.g === 'disc' ? 0.03 : 0), l.z, sky ? l.c.map((c) => c * (l.up ? 0.75 : 1.6)) : hot); if (!sky) halos.push([l.x, l.y - 0.02, l.z, l.g === 'disc' ? 2.6 : l.g === 'bar' ? 1.5 : l.g === 'panel' ? 1.9 : 0.8, ...l.c.map((c) => c * (l.g === 'bulb' ? 0.32 : 0.4))]);
    if (l.g === 'disc' || sky && !l.up || l.g === 'panel') { // a cone of lit haze
      const top = sky ? [l.w / 2, l.d / 2] : [0.3, 0.3], bot = sky ? [l.w / 2 + 0.5, l.d / 2 + 0.5] : l.g === 'panel' ? [1.5, 1.5] : [2.7, 2.7], y0 = l.y - 0.12, y1 = Math.max(l.g === 'panel' ? 0.6 : 0.4, l.y - 6) - (map.night && l.g === 'panel' && l.y > 5 ? 2 : 0), N = sky ? 4 : 20, b = shafts.pos.length / 3, k = sky ? 0.16 : l.g === 'panel' ? 0.05 : 0.055;
      for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2 + (sky ? Math.PI / 4 : 0), c = sky ? Math.sign(Math.cos(t)) : Math.cos(t), s = sky ? Math.sign(Math.sin(t)) : Math.sin(t); shafts.pos.push(l.x + c * top[0], y0, l.z + s * top[1], l.x + c * bot[0], y1, l.z + s * bot[1]); shafts.a.push(1, 0); shafts.col.push(...l.c.map((q) => q * k), ...l.c.map((q) => q * k)); if (i < N) shafts.idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3); }
    }
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new F(bulbs.pos, 3)); bg.setAttribute('color', new F(bulbs.col, 3)); bg.setIndex(bulbs.idx);
  const bulbMesh = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); group.add(bulbMesh);
  { const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new F([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(halos.flatMap((h) => h.slice(0, 4))), 4)); geo.setAttribute('col', new THREE.InstancedBufferAttribute(new Float32Array(halos.flatMap((h) => h.slice(4))), 3));
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 at; attribute vec3 col; varying vec2 q; varying vec3 c; void main() { q = position.xy; c = col; vec4 m = viewMatrix * vec4(at.xyz, 1.); float d = length(m.xyz); m.xyz *= 1. - min(.25 / d, .4); m.xy += q * at.w * (.35 + .035 * d); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 q; varying vec3 c; void main() { float r = length(q); float a = pow(max(0., 1. - r), 3.) * .55 + pow(max(0., 1. - r), 14.) * 1.4; gl_FragColor = vec4(c * a, 1.); }' })); m.frustumCulled = false; m.renderOrder = 8; group.add(m); }
  { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(shafts.pos, 3)); geo.setAttribute('a', new F(shafts.a, 1)); geo.setAttribute('col', new F(shafts.col, 3)); geo.setIndex(shafts.idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float a; attribute vec3 col; varying float v, f; varying vec3 c, w; void main() { v = a; c = col; w = position; vec4 m = modelViewMatrix * vec4(position, 1.); f = abs(dot(normalize(m.xyz), normalize(normalMatrix * normal + 1e-6))); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform float uTime; varying float v, f; varying vec3 c, w; void main() { float n = .8 + .2 * sin(w.x * 1.7 + w.y * 2.3 + uTime * .35) * sin(w.z * 2.1 - w.y * 1.1 - uTime * .27); gl_FragColor = vec4(c * pow(clamp(v, 0., 1.), 1.3) * smoothstep(.02, .75, f) * n, 1.); }' })); m.renderOrder = 9; group.add(m); }
  { const N = software ? 120 : 420, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const h = map.dust[i % 3 ? 0 : i % map.dust.length]; p[i * 3] = h[0] + Math.random() * h[1]; p[i * 3 + 1] = h[4] + Math.random() * h[5]; p[i * 3 + 2] = h[2] + Math.random() * h[3]; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, uPix: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `precision highp sampler3D; uniform float uTime, uPix; varying vec3 c; ${LIGHT_GLSL.replace('precision highp sampler3D;', '')} void main() { vec3 p = position; p.x += sin(uTime * .13 + position.z * 3.) * .5; p.y = mod(position.y + uTime * .035 + sin(uTime * .3 + position.x * 5.) * .12 - uVol0.y, 6.) + uVol0.y; p.z += cos(uTime * .11 + position.x * 2.) * .5; vec3 E, D; volumeLight(p, vec3(0.), E, D); vec4 m = modelViewMatrix * vec4(p, 1.); float d = -m.z; c = min(E, vec3(1.5)) * .1 * smoothstep(.3, 1.2, d) * smoothstep(9., 4., d); gl_PointSize = clamp(9. / d, 1.5, 5.); gl_Position = projectionMatrix * m; }`, fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(c * smoothstep(.5, .1, r), 1.); }' })); m.frustumCulled = false; m.renderOrder = 10; group.add(m); }

  // ---- Mirror: cut a window with the stencil buffer and draw the flipped room (and flipped player) in it ----
  const mirror = new THREE.Group(), flip = new THREE.Group(); flip.scale.z = -1; flip.position.z = 2 * (M?.z ?? 0); flip.add(twin); mirror.visible = flip.visible = false;
  if (M) {
  const pane = new THREE.PlaneGeometry(M.w, M.h), centre = V(M.x, M.y + M.h / 2, M.z);
  const cut = new THREE.Mesh(pane, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })); cut.position.copy(centre); cut.renderOrder = 2;
  const wipe = new THREE.Mesh(pane, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }', fragmentShader: 'void main() { gl_FragColor = vec4(.01, .012, .013, 1.); }', depthFunc: THREE.AlwaysDepth, ...STENCIL })); wipe.position.copy(centre); wipe.renderOrder = 3;
  const seal = new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ color: 0x9fb8b4, transparent: true, opacity: 0.05 })); seal.position.copy(centre); seal.renderOrder = 6; mirror.add(cut, wipe, seal);
  }
  const glassy = new WeakMap(); // the mirror's copy needs its own materials, because characters share theirs
  const copy = (m) => { let c = glassy.get(m); if (!c) { c = m.clone(); if (patched.has(m)) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; patched.add(c); } if (m.normalScale) c.normalScale = m.normalScale; Object.assign(c, STENCIL); glassy.set(m, c); } return c; };
  function reflect(root) { root.traverse((o) => { if (o.isMesh && !o.userData.glass) { o.userData.glass = true; o.renderOrder = 4; o.castShadow = false; o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material); } }); flip.add(root); return root; }

  enter();
  // ---- Reflections: photograph the place once -----------------------------------------------------------------
  if (!software) {
    const away = scene.children.filter((o) => o !== group && !o.isLight && o.visible); for (const o of away) o.visible = false; mirror.visible = flip.visible = false; const rt = new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.1, 400, rt), tone = renderer.toneMapping, stage = shared.uStage.value, xr = renderer.xr.enabled; renderer.xr.enabled = false; shared.uStage.value = 0; cam.position.set(...map.probe.at); renderer.toneMapping = THREE.NoToneMapping; group.add(cam); eyeU.value.copy(cam.position); cam.update(renderer, scene); group.remove(cam); renderer.toneMapping = tone; shared.uStage.value = stage;
    const pm = new THREE.PMREMGenerator(renderer); pmrem = pm.fromCubemap(rt.texture); env = rt.texture; pm.dispose(); renderer.xr.enabled = xr; for (const o of away) o.visible = true; junk.push(rt, pmrem); enter();
  }
  return {
    map, group, flip, mirror, reflect, sun, stats: g, enter, hide() { scene.remove(group, mirror, flip); },
    // eye: where the camera is. focus: the middle of the shadowed area.
    update(time, eye, focus) {
      shared.uTime.value = time; eyeU.value.copy(eye); if (M) { eyeM.value.set(eye.x, eye.y, 2 * M.z - eye.z); mirror.visible = flip.visible = map.mirrorSeen(eye); } // the flipped room sees the eye from behind the glass
      sun.position.set(Math.round(focus.x * 4) / 4, map.roof(focus), Math.round(focus.z * 4) / 4); sun.target.position.set(sun.position.x + 0.35, sun.position.y - 3, sun.position.z + 0.5); sun.target.updateMatrixWorld();
    },
    flash(i, p, r, gg, b) { shared.uFlashP.value[i].copy(p); shared.uFlashC.value[i].set(r, gg, b); },
    leave() { // give the memory back, but keep the surfaces that other maps use
      for (const o of [...flip.children]) if (o !== twin) flip.remove(o); this.hide(); for (const root of [group, mirror, twin]) root.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) m?.dispose(); }); sun.shadow.map?.dispose(); for (const t of junk) t.dispose();
    },
  };
}
