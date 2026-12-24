// Draws Depot 9: baked light, bumpy surfaces with moving highlights, signs, lamps, haze and the locker-room mirror.
import * as THREE from 'three';
import { build, lightUV, VOLUME } from './geometry.js';
import { MIRROR, DECK, solids } from './arena.js';
import { boxes, groundAt } from './physics.js';
import { PICS, PLACED, ON, ATLAS } from './decals.js';

const media = (f) => new URL('./media/' + f, import.meta.url).href;
const SCALE = 6, MATS = ['floor', 'concrete', 'brick', 'block', 'tile', 'ribbed', 'paint', 'plate', 'gravel', 'wood', 'crate', 'card'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const HAZE = [0.020, 0.024, 0.027];

// Light shared by everything: two muzzle flashes, the light volume and the reflections.
export const shared = {
  uVol: { value: null }, uVolDir: { value: null }, uFlashP: { value: [V(), V()] }, uFlashC: { value: [V(), V()] }, uEnv: { value: null }, uEnvOn: { value: 0 }, uTime: { value: 0 }, uLift: { value: 1 },
  uTouch: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, -99, 0, 0)) }, uTouchN: { value: 0 }, // where feet and fallen bodies meet the ground
  uStage: { value: 0 }, uKey: { value: V(0, 3.4, 0) }, uKeyC: { value: V(1, 0.93, 0.82) }, // the front screen: the depot goes dark except for one lamp over the character
};
const n = VOLUME.n, vol0 = [VOLUME.x0, VOLUME.y0, VOLUME.z0], size = n.map((k, i) => k * VOLUME.step[i]), f3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;
const LIGHT_GLSL = /* glsl */`
precision highp sampler3D;
uniform sampler3D uVol, uVolDir; uniform vec3 uFlashP[2]; uniform vec3 uFlashC[2]; uniform float uLift, uStage; uniform vec3 uKey, uKeyC;
void volumeLight(vec3 p, vec3 n, out vec3 E, out vec3 D) {
  vec3 q = (p + n * .16 - ${f3(vol0)} + .5 * ${f3(VOLUME.step)}) / ${f3(size)}; q = clamp(q, .5 / ${f3(n)}, 1. - .5 / ${f3(n)});
  vec3 a = texture(uVol, q).rgb; E = a * a * ${SCALE.toFixed(1)}; D = texture(uVolDir, q).rgb * 2. - 1.;
  if (uStage > .0) { vec3 d = uKey - p; float r2 = dot(d, d); d /= sqrt(r2); E = E * mix(1., .05, uStage) + uStage * uKeyC * smoothstep(.5, .93, d.y) / (r2 + .4); D = mix(D, d * .97, uStage); }
}
vec3 flashLight(vec3 p, vec3 n) {
  vec3 s = vec3(0.);
  for (int i = 0; i < 2; i++) { vec3 d = uFlashP[i] - p; float r = dot(d, d) + .02; s += uFlashC[i] * (max(dot(n, d) / sqrt(r), 0.) * .85 + .15) / (r + .45) * smoothstep(110., 10., r); }
  return s;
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
uniform samplerCube uEnv; uniform float uEnvOn;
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
  float h = vP.y > ${(DECK - 0.05).toFixed(2)} && vP.x < -11.3 ? vP.y - ${DECK.toFixed(2)} : vP.y, edge = 1.32 + (b.b - .6) * .06;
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
  float fr = pow(1. - nv, 5.); vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * fr;
  vec3 spec = L * nl * min(r2 * r2 / (3.1416 * k * k), 14.) * .25 / max(.18, mix(nv, 1., r2 * .5)) * F * 3.;
  float lum = dot(E, vec3(.3, .59, .11));
  if (uEnvOn > 0.) { vec3 R = reflect(-view, nrm), c = vec3(${((-11 + 11) / 2).toFixed(1)}, 2.6, -3.), lo = vec3(-21., -.2, -15.), hi2 = vec3(21., 7., 15.); vec3 tt = max((hi2 - vP) / R, (lo - vP) / R); float d = min(min(tt.x, tt.y), tt.z); R = vP + R * d - c; vec3 env = textureLod(uEnv, R, rough * 6.5).rgb; spec += env * F * (1. - rough * .75) * smoothstep(.0, .5, lum + .12) * 1.4; }
  vec3 outc = col * (1. - uMetal * .75) * E * .3183 * uLift + spec * uLift + fl * F * .1;
  outc = mix(${f3(HAZE)}, outc, exp(-vDepth * .013)); outc = mix(outc, vec3(dot(outc, vec3(.3, .59, .11))) * vec3(.93, 1., 1.03), uStage * .62);
  gl_FragColor = vec4(outc, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const loader = new THREE.TextureLoader();
const tex = (file, srgb, wrap = true, aniso = 4) => new Promise((ok, no) => loader.load(media(file), (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; ok(t); }, undefined, no));
async function volume(file) { // unpack the slices into a real 3D texture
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
  m.customProgramCacheKey = () => (key ? key() : '') + 'depot';
  m.onBeforeCompile = function (s, r) {
    before?.call(this, s, r); for (const k of ['uVol', 'uVolDir', 'uFlashP', 'uFlashC', 'uLift', 'uStage', 'uKey', 'uKeyC']) s.uniforms[k] = shared[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDepotP; varying float vDepotM;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 dw = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n dw = instanceMatrix * dw;\n#endif\n dw = modelMatrix * dw; vDepotM = determinant(mat3(modelMatrix)) < 0. ? 1. : 0.; vDepotP = dw.xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDepotP; varying float vDepotM;' + LIGHT_GLSL)
      .replace('#include <lights_fragment_maps>', /* glsl */`
      { vec3 dn = normalize((vec4(normal, 0.) * viewMatrix).xyz), dp = vDepotP, E, D; if (vDepotM > .5) { dn.z = -dn.z; dp.z = ${(2 * MIRROR.z).toFixed(3)} - dp.z; }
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

export async function createWorld(renderer, scene, { software = false } = {}) {
  const [light, lightDir, vol, volDir, decals, ...pairs] = await Promise.all([tex('light.jpg', false, false), tex('lightdir.jpg', false, false), volume('volume.png'), volume('volumedir.png'), tex('decals.png', true, false, 8), ...MATS.flatMap((m) => [tex(m + '.jpg', true), tex(m + '_n.jpg', false)])]);
  light.generateMipmaps = lightDir.generateMipmaps = false; light.minFilter = lightDir.minFilter = THREE.LinearFilter;
  shared.uVol.value = vol; shared.uVolDir.value = volDir;
  const g = build(), group = new THREE.Group(), twin = new THREE.Group(), textures = Object.fromEntries(MATS.map((m, i) => [m, [pairs[i * 2], pairs[i * 2 + 1]]])); textures.metal = textures.paint;
  scene.add(group);
  const blank = new THREE.CubeTexture(); shared.uEnv.value = blank;
  // One light from straight above gives moving people a shadow. Its brightness is 0: the light itself is baked.
  const sun = new THREE.DirectionalLight(0xffffff, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(software ? 512 : 1024); sun.shadow.radius = 5; sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.1, far: 9 }); scene.add(sun, sun.target);

  const LOW = { brick: [0.17, 0.26, 0.22], block: [0.2, 0.29, 0.26] }, HIGH = { brick: [0.86, 0.83, 0.7], block: [0.88, 0.86, 0.76] };
  const ROUGH = { plate: 0.8, paint: 0.95, floor: 0.9, ribbed: 0.95 }, eyeU = { value: V() }, eyeM = { value: V() };
  function material(m, flat, mirror) {
    const u = THREE.UniformsUtils.merge([THREE.UniformsLib.lights, { map: { value: null }, bumps: { value: null }, uRough: { value: ROUGH[m] ?? 1 }, uMetal: { value: m === 'plate' || m === 'metal' ? 0.65 : 0 }, uClip: { value: mirror ? MIRROR.z - 0.004 : -100 }, uLight: { value: null }, uLightDir: { value: null } }]);
    Object.assign(u, shared); [u.map.value, u.bumps.value] = textures[m]; u.uLight.value = light; u.uLightDir.value = lightDir; u.uEye = mirror ? eyeM : eyeU;
    const defines = { STAIN: m === 'ribbed' || m === 'paint' || m === 'metal' || m === 'brick' ? '1.' : '0.' }; if (flat) defines.FLAT = 1; if (flat && LOW[m]) { defines.DADO = 1; defines.DADO_LOW = f3(LOW[m]); defines.DADO_HIGH = f3(HIGH[m]); }
    const mat = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader: vertex, fragmentShader: fragment, lights: true });
    if (mirror) Object.assign(mat, STENCIL); return mat;
  }
  const STENCIL = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc };
  const F = THREE.Float32BufferAttribute, add = (m, geo, flat) => {
    geo.computeBoundingSphere(); const a = new THREE.Mesh(geo, material(m, flat, false)); a.receiveShadow = true; a.matrixAutoUpdate = false; a.renderOrder = 1; group.add(a);
    const b = new THREE.Mesh(geo, material(m, flat, true)); b.receiveShadow = true; b.renderOrder = 4; twin.add(b); return a;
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
    boxes.forEach((b, at) => {
      const S = solids[at]; if (!b.shoot || b.y1 - b.y0 < 0.12 || S.k === 'bench' || S.k === 'rail') return; const P = (x, z) => [b.x + x * b.c + z * b.s, b.z - x * b.s + z * b.c];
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
      fragmentShader: `varying vec3 vP, vN; varying vec2 vUv; varying float vDepth; uniform sampler2D map;\n#include <common>\n${LIGHT_GLSL}\nvoid main() { vec4 c = texture2D(map, vUv); if (c.a < .02) discard; vec3 E, D; volumeLight(vP, vN * 1.6, E, D); E = E * max(.25, 1. + 1.6 * dot(vN, D)) + flashLight(vP, vN); vec3 o = mix(${f3(HAZE)}, c.rgb * E * .3183 * uLift * .9, exp(-vDepth * .013)); gl_FragColor = vec4(o, c.a * .92);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 5; group.add(m);
  }

  // ---- Lamps: glowing parts, soft halos, light shafts and drifting dust ---------------------------------
  const halos = [], shafts = { pos: [], a: [], idx: [], col: [] }, bulbs = { pos: [], col: [], idx: [] };
  const push = (bag, geo, x, y, z, c) => { const b = bag.pos.length / 3, P = geo.attributes.position; for (let i = 0; i < P.count; i++) { bag.pos.push(P.getX(i) + x, P.getY(i) + y, P.getZ(i) + z); bag.col.push(...c); } for (const i of geo.index.array) bag.idx.push(i + b); };
  for (const l of g.glow) {
    const hot = l.c.map((c) => (0.35 + 0.65 * c) * 9), sky = l.g === 'sky';
    const geo = l.g === 'disc' ? new THREE.CircleGeometry(l.s, 18).rotateX(Math.PI / 2) : l.g === 'bar' ? new THREE.CylinderGeometry(0.022, 0.022, l.s, 6).rotateZ(Math.PI / 2) : l.g === 'panel' ? new THREE.BoxGeometry(l.s, 0.02, 0.18) : sky ? new THREE.PlaneGeometry(l.w, l.d).rotateX(Math.PI / 2) : new THREE.SphereGeometry(l.s, 10, 8);
    push(bulbs, geo, l.x, l.y + (l.g === 'disc' ? 0.03 : 0), l.z, sky ? l.c.map((c) => c * 1.6) : hot); if (!sky) halos.push([l.x, l.y - 0.02, l.z, l.g === 'disc' ? 2.6 : l.g === 'bar' ? 1.5 : l.g === 'panel' ? 1.9 : 0.8, ...l.c.map((c) => c * (l.g === 'bulb' ? 0.32 : 0.4))]);
    if (l.g === 'disc' || sky || l.g === 'panel') { // a cone of lit haze
      const top = sky ? [l.w / 2, l.d / 2] : [0.3, 0.3], bot = sky ? [l.w / 2 + 0.5, l.d / 2 + 0.5] : l.g === 'panel' ? [1.5, 1.5] : [2.7, 2.7], y0 = l.y - 0.12, y1 = l.g === 'panel' ? 0.6 : 0.4, N = sky ? 4 : 20, b = shafts.pos.length / 3, k = sky ? 0.16 : l.g === 'panel' ? 0.05 : 0.055;
      for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2 + (sky ? Math.PI / 4 : 0), c = sky ? Math.sign(Math.cos(t)) : Math.cos(t), s = sky ? Math.sign(Math.sin(t)) : Math.sin(t); shafts.pos.push(l.x + c * top[0], y0, l.z + s * top[1], l.x + c * bot[0], y1, l.z + s * bot[1]); shafts.a.push(1, 0); shafts.col.push(...l.c.map((q) => q * k), ...l.c.map((q) => q * k)); if (i < N) shafts.idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3); }
    }
  }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new F(bulbs.pos, 3)); bg.setAttribute('color', new F(bulbs.col, 3)); bg.setIndex(bulbs.idx);
  const bulbMesh = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); group.add(bulbMesh);
  const TONE = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';
  { const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new F([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(halos.flatMap((h) => h.slice(0, 4))), 4)); geo.setAttribute('col', new THREE.InstancedBufferAttribute(new Float32Array(halos.flatMap((h) => h.slice(4))), 3));
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 at; attribute vec3 col; varying vec2 q; varying vec3 c; void main() { q = position.xy; c = col; vec4 m = viewMatrix * vec4(at.xyz, 1.); float d = length(m.xyz); m.xyz *= 1. - min(.25 / d, .4); m.xy += q * at.w * (.35 + .035 * d); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 q; varying vec3 c; void main() { float r = length(q); float a = pow(max(0., 1. - r), 3.) * .55 + pow(max(0., 1. - r), 14.) * 1.4; gl_FragColor = vec4(c * a, 1.); }' })); m.frustumCulled = false; m.renderOrder = 8; group.add(m); }
  { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new F(shafts.pos, 3)); geo.setAttribute('a', new F(shafts.a, 1)); geo.setAttribute('col', new F(shafts.col, 3)); geo.setIndex(shafts.idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float a; attribute vec3 col; varying float v, f; varying vec3 c, w; void main() { v = a; c = col; w = position; vec4 m = modelViewMatrix * vec4(position, 1.); f = abs(dot(normalize(m.xyz), normalize(normalMatrix * normal))); gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform float uTime; varying float v, f; varying vec3 c, w; void main() { float n = .8 + .2 * sin(w.x * 1.7 + w.y * 2.3 + uTime * .35) * sin(w.z * 2.1 - w.y * 1.1 - uTime * .27); gl_FragColor = vec4(c * pow(v, 1.3) * smoothstep(.02, .75, f) * n, 1.); }' })); m.renderOrder = 9; group.add(m); }
  { const N = software ? 120 : 420, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const h = i % 3 ? [-10, 21, -14, 22] : [12, 8, -12, 24]; p[i * 3] = h[0] + Math.random() * h[1]; p[i * 3 + 1] = Math.random() * 6; p[i * 3 + 2] = h[2] + Math.random() * h[3]; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, uPix: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `precision highp sampler3D; uniform float uTime, uPix; varying vec3 c; ${LIGHT_GLSL.replace('precision highp sampler3D;', '')} void main() { vec3 p = position; p.x += sin(uTime * .13 + position.z * 3.) * .5; p.y = mod(position.y + uTime * .035 + sin(uTime * .3 + position.x * 5.) * .12, 6.); p.z += cos(uTime * .11 + position.x * 2.) * .5; vec3 E, D; volumeLight(p, vec3(0.), E, D); vec4 m = modelViewMatrix * vec4(p, 1.); float d = -m.z; c = min(E, vec3(1.5)) * .1 * smoothstep(.3, 1.2, d) * smoothstep(9., 4., d); gl_PointSize = clamp(9. / d, 1.5, 5.); gl_Position = projectionMatrix * m; }`, fragmentShader: 'varying vec3 c; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(c * smoothstep(.5, .1, r), 1.); }' })); m.frustumCulled = false; m.renderOrder = 10; group.add(m); }

  // ---- Mirror: cut a window with the stencil buffer and draw the flipped room (and flipped player) in it ----
  const mirror = new THREE.Group(), flip = new THREE.Group(); flip.scale.z = -1; flip.position.z = 2 * MIRROR.z; flip.add(twin); scene.add(mirror, flip);
  const pane = new THREE.PlaneGeometry(MIRROR.w, MIRROR.h), centre = V(MIRROR.x, MIRROR.y + MIRROR.h / 2, MIRROR.z);
  const cut = new THREE.Mesh(pane, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.); }', colorWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })); cut.position.copy(centre); cut.renderOrder = 2;
  const wipe = new THREE.Mesh(pane, new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }', fragmentShader: 'void main() { gl_FragColor = vec4(.01, .012, .013, 1.); }', depthFunc: THREE.AlwaysDepth, ...STENCIL })); wipe.position.copy(centre); wipe.renderOrder = 3;
  const seal = new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ color: 0x9fb8b4, transparent: true, opacity: 0.05 })); seal.position.copy(centre); seal.renderOrder = 6; mirror.add(cut, wipe, seal);
  const glassy = new WeakMap(); // the mirror's copy needs its own materials, because characters share theirs
  const copy = (m) => { let c = glassy.get(m); if (!c) { c = m.clone(); if (patched.has(m)) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; patched.add(c); } if (m.normalScale) c.normalScale = m.normalScale; Object.assign(c, STENCIL); glassy.set(m, c); } return c; };
  function reflect(root) { root.traverse((o) => { if (o.isMesh && !o.userData.glass) { o.userData.glass = true; o.renderOrder = 4; o.castShadow = false; o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material); } }); flip.add(root); return root; }

  // ---- Reflections: photograph the hall once ----------------------------------------------------------------
  if (!software) {
    mirror.visible = flip.visible = false; const rt = new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.1, 60, rt), tone = renderer.toneMapping; cam.position.set(0, 2.6, -3); renderer.toneMapping = THREE.NoToneMapping; scene.add(cam); eyeU.value.copy(cam.position); cam.update(renderer, scene); scene.remove(cam); renderer.toneMapping = tone; shared.uEnv.value = rt.texture; shared.uEnvOn.value = 1;
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromCubemap(rt.texture).texture; scene.environmentIntensity = 2.6; pm.dispose();
  }
  return {
    group, flip, mirror, reflect, sun, stats: g,
    // eye: where the camera is. focus: the middle of the shadowed area.
    update(time, eye, focus) {
      shared.uTime.value = time; eyeU.value.copy(eye); eyeM.value.set(eye.x, eye.y, 2 * MIRROR.z - eye.z); // the flipped room sees the eye from behind the glass
      const near = eye.x < -11 && eye.z > MIRROR.z && eye.z < 9.2 && eye.y < 3.2; mirror.visible = flip.visible = near;
      const y = focus.y > DECK - 0.6 ? 6.6 : focus.x < -11.2 || focus.z > 9.2 ? 3.1 : 5.3; sun.position.set(Math.round(focus.x * 4) / 4, y, Math.round(focus.z * 4) / 4); sun.target.position.set(sun.position.x + 0.35, y - 3, sun.position.z + 0.5); sun.target.updateMatrixWorld();
    },
    flash(i, p, r, gg, b) { shared.uFlashP.value[i].copy(p); shared.uFlashC.value[i].set(r, gg, b); },
  };
}
