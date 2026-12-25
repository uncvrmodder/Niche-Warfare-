// Materials that read as cloth and skin: a fine weave on top of the baked folds, ribbed edges, a soft edge light on
// cotton, and light that bleeds a little red through skin. Each adds at most one texture read.
import * as THREE from 'three';
import { rng } from './textures.js';

const std = (o) => new THREE.MeshStandardMaterial(o), weaves = {};
const TAU = Math.PI * 2, wrap = (n, N) => ((n % N) + N) % N;

// A tile of cloth seen close up: slope in red and green, brightness in blue.
function weave(kind) {
  if (weaves[kind]) return weaves[kind];
  const N = 128, h = new Float32Array(N * N), r = rng(kind.length * 31 + 7), noise = Float32Array.from({ length: N * N }, () => r());
  const soft = (x, y, k) => { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += noise[wrap(y + j, N) * N + wrap(x + i, N)]; return s / k / k; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let q = 0;
    if (kind === 'denim') { const d = (u * 16 + v * 16) % 1; q = Math.sin(d * Math.PI) * (0.7 + 0.6 * soft(x, y, 3)) + 0.25 * Math.sin(u * 32 * TAU); }
    else if (kind === 'jersey') { const c = (u * 16) % 1, l = c < 0.5 ? 1 : -1; q = Math.abs(Math.sin((v * 16 + l * (c - 0.5) * 0.9) * Math.PI)) * 0.7 + Math.sin(c * TAU * 2 - 1.57) * 0.5 + soft(x, y, 3) * 0.7; }
    else if (kind === 'knit') { const c = (u * 8) % 1, l = c < 0.5 ? 1 : -1; q = Math.abs(Math.sin((v * 8 + l * (c - 0.5) * 1.2) * Math.PI)) * 1.1 + Math.abs(Math.sin(c * TAU)) * 0.9 + soft(x, y, 3) * 0.6; }
    else if (kind === 'fleece') q = soft(x, y, 3) * 2 + soft(x, y, 9) * 5;
    else if (kind === 'nylon') q = (Math.sin(u * 32 * TAU) + Math.sin(v * 32 * TAU)) * 0.14 + soft(x, y, 11) * 5;
    else if (kind === 'leather') { q = soft(x, y, 7) * 6; q = -Math.abs(q - 3) * 1.4; }
    else q = soft(x, y, 5) * 3 + soft(x, y, 2) * 0.5; // skin
    h[y * N + x] = q;
  }
  let mean = 0; for (const q of h) mean += q / h.length;
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[wrap(y, N) * N + wrap(x, N)], amp = { denim: 0.09, jersey: 0.07, knit: 0.12, fleece: 0.06, nylon: 0.02, leather: 0.1, skin: 0.03 }[kind];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    d[i] = 128 - (at(x + 1, y) - at(x - 1, y)) * 46; d[i + 1] = 128 - (at(x, y + 1) - at(x, y - 1)) * 46; d[i + 2] = 128 + (at(x, y) - mean) * 255 * amp; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return weaves[kind] = t;
}

// rib: [from v, to v, ribs round, depth] for a ribbed hem or cuff; stitch: v heights of sewn lines.
export function cloth(options, { kind = 'jersey', repeat = [50, 30], depth = 0.5, fuzz = 0.5, rib = null } = {}) {
  const m = std({ vertexColors: true, ...options }), map = m.normalMap, scale = options.normalScale ?? new THREE.Vector2(1, 1);
  if (map?.wait && !map.ready) { m.normalScale.set(0, 0); map.wait.push(() => m.normalScale.copy(scale)); } else m.normalScale.copy(scale); // smooth until the folds arrive
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { weave: { value: weave(kind) }, weaveSet: { value: new THREE.Vector4(repeat[0], repeat[1], depth, fuzz) }, rib: { value: new THREE.Vector4(...(rib ?? [2, 3, 1, 0])) } });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D weave; uniform vec4 weaveSet, rib;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 weft = texture2D(weave, vMapUv * weaveSet.xy).xyz; vec2 wide = fwidth(vMapUv * weaveSet.xy); weft = mix(weft, vec3(.5), smoothstep(.02, .055, max(wide.x, wide.y))); /* a weave finer than the pixels goes smooth instead of rippling */ float ribbed = (1. - smoothstep(1.1, 2.6, fwidth(vMapUv.x * rib.z * 6.28318))) * step(rib.x, vMapUv.y) * step(vMapUv.y, rib.y) * rib.w, ribAt = vMapUv.x * rib.z * 6.28318;\ndiffuseColor.rgb *= weft.z * 2. * (1. - ribbed * .28 * (1. - cos(ribAt)));')
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
vec3 fold = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.; float sunk = fold.z * min(1., normalScale.x); /* blue holds how deep the spot lies in a fold */ fold.z = sqrt(max(.05, 1. - dot(fold.xy, fold.xy))); fold.xy *= normalScale;
normal = normalize(tbn * fold); normal = normalize(normal + tbn * vec3((weft.xy * 2. - 1.) * weaveSet.z + vec2(sin(ribAt) * ribbed, 0.), 0.));
#else
float sunk = 0.;
#endif`)
      .replace('#include <opaque_fragment>', 'outgoingLight += (reflectedLight.indirectDiffuse * 1.6 + reflectedLight.directDiffuse * .5) * weaveSet.w * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.) * smoothstep(-.12, .06, dot(normal, normalize(vViewPosition)));\noutgoingLight *= 1. + sunk * (sunk < 0. ? .62 : .16);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'cloth'; m.userData.kind = kind;
  return m;
}

// Light wraps a little past the edge of the shadow, and more so in red, the way it does through real skin.
const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true;
export function skin(options, { strength = 1, pores = [44, 60], tone = 0.72 } = {}) {
  const m = std({ roughness: 0.56, normalMap: flat, ...options });
  m.onBeforeCompile = (s) => {
    s.uniforms.weave = { value: weave('skin') }; s.uniforms.tone = { value: tone }; s.uniforms.poreSet = { value: new THREE.Vector2(...pores) };
    s.uniforms.bleed = { value: new THREE.Vector3(0.34, 0.1, 0.05).multiplyScalar(strength) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D weave; uniform vec2 poreSet; uniform float tone;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 pore = texture2D(weave, vMapUv * poreSet).xyz; roughnessFactor *= .82 + .36 * pore.z; diffuseColor.rgb = diffuseColor.rgb * vec3(1., .965, .94) * tone * (.93 + .14 * pore.z);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + tbn * vec3((pore.xy * 2. - 1.) * .22, 0.));')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float facing = saturate(dot(geometryNormal, geometryViewDir) * 2.2); float rich = smoothstep(.03, .2, dot(diffuseColor.rgb, vec3(.3, .6, .1))); reflectedLight.indirectSpecular *= (.15 + .85 * facing) * (.45 + .55 * rich); reflectedLight.directSpecular *= .3 + .7 * facing; } // no bright line where skin turns away')
      .replace('#include <lights_physical_pars_fragment>', `uniform vec3 bleed;\n${THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * diffuseBRDF', 'reflectedLight.directDiffuse += saturate((dot(geometryNormal, directLight.direction) + bleed) / ((1. + bleed) * (1. + bleed))) * directLight.color * diffuseBRDF')}`);
  };
  m.customProgramCacheKey = () => 'skin';
  m.userData.kind = 'skin'; return m;
}
