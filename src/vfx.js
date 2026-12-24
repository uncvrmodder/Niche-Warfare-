// Everything that flies, flashes or gets left behind when a gun goes off. Two draw calls for particles and holes, one for shells.
import * as THREE from 'three';
import { groundAt, castWorld } from './physics.js';
import { shared, lit } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
const MAX = 512, HOLES = 128, SHELLS = 40;
const SURF = ['concrete', 'metal', 'wood', 'brick', 'gravel', 'card', 'tile'];
const DUST = { concrete: [0.55, 0.53, 0.49], brick: [0.5, 0.45, 0.4], tile: [0.75, 0.76, 0.72], wood: [0.48, 0.41, 0.32], card: [0.5, 0.44, 0.35], gravel: [0.33, 0.3, 0.27], metal: [0.35, 0.35, 0.36] };
const KIND = { smoke: 0, streak: 1, star: 2, glow: 3, chip: 4, ring: 5 };
const volume = /* glsl */`precision highp sampler3D; uniform sampler3D uVol; uniform vec3 uVol0, uVolS; vec3 room(vec3 p) { vec3 q = clamp((p - uVol0) / uVolS, .01, .99); vec3 a = texture(uVol, q).rgb; return a * a * 6. + vec3(.03); }`;

export class Vfx {
  constructor(scene, world, sfx, { software = false } = {}) {
    this.world = world; this.sfx = sfx; this.list = []; this.lights = [{ t: 0 }, { t: 0 }]; this.nextLight = 0; this.few = software;
    // ---- Particles
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {}; for (const [k, n] of [['at', 4], ['dir', 4], ['tone', 4], ['info', 3]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, this.a[k] = b); } geo.instanceCount = 0;
    const s = 64, d = new Uint8Array(s * s * 4); { const f = (o) => { const g = Array.from({ length: o * o }, Math.random), q = (x) => x * x * (3 - 2 * x); return (x, y) => { const X = x / s * o, Y = y / s * o, i = X | 0, j = Y | 0, a = q(X - i), b = q(Y - j), h = (u, v) => g[(u % o) + (v % o) * o]; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }; }, L = [f(4), f(8), f(16), f(32)]; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const v = L[0](x, y) * 0.5 + L[1](x, y) * 0.26 + L[2](x, y) * 0.15 + L[3](x, y) * 0.09; d.fill(v * 255, (y * s + x) * 4, (y * s + x) * 4 + 4); } }
    const cloud = new THREE.DataTexture(d, s, s); cloud.wrapS = cloud.wrapT = THREE.RepeatWrapping; cloud.minFilter = THREE.LinearMipmapLinearFilter; cloud.magFilter = THREE.LinearFilter; cloud.generateMipmaps = true; cloud.needsUpdate = true;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uVol: shared.uVol, uVol0: shared.uVol0, uVolS: shared.uVolS, cloud: { value: cloud } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${volume} attribute vec4 at, dir, tone; attribute vec3 info; varying vec2 q; varying vec4 c; varying vec3 i;
        void main() { q = position.xy; i = info; vec4 m = viewMatrix * vec4(at.xyz, 1.); vec3 light = info.y > .5 ? vec3(1.) : room(at.xyz); if (info.y < .5) light = mix(light, vec3(dot(light, vec3(.3, .59, .11))), .6) * .42 / (1. + .28 * max(light.r, max(light.g, light.b))); c = vec4(tone.rgb * light, tone.a);
          if (dir.w > .5) { vec3 e = (viewMatrix * vec4(at.xyz + dir.xyz, 1.)).xyz, a = m.xyz, ax = e - a; vec3 side = normalize(cross(ax + vec3(1e-5), a)); float w = max(at.w, -a.z * .0011); m.xyz = mix(a, e, q.y * .5 + .5) + side * q.x * w; }
          else { float r = dir.x, s = sin(r), k = cos(r); m.xy += mat2(k, s, -s, k) * q * at.w; }
          gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform sampler2D cloud; varying vec2 q; varying vec4 c; varying vec3 i;
        void main() { float r = length(q), a = 0., add = i.y; vec3 col = c.rgb; float k = i.x;
          if (k < .5) { float n = texture2D(cloud, q * .22 + i.z).r + .5 * texture2D(cloud, q * .47 - i.z * 1.7).r; a = smoothstep(1., .1, r + (n - .72) * 1.7) * smoothstep(1., .6, r); col *= .55 + .62 * n * (1. - .35 * q.y); }
          else if (k < 1.5) { a = exp(-q.x * q.x * 3.5) * smoothstep(-1., .7, q.y) * smoothstep(1., .92, q.y); }
          else if (k < 2.5) { float t = atan(q.y, q.x), p = pow(abs(sin(t * 2.5 + i.z * 6.)), 5.) * .6 + pow(abs(sin(t * 4. - i.z * 9.)), 9.) * .35, n = texture2D(cloud, q * .35 + i.z).r; a = smoothstep(.1, 1., (.34 + p * .75) * (.6 + .8 * n) - r * .85) * 1.7 + exp(-r * r * 22.) * 1.4; col = mix(col, vec3(1., .93, .8) * max(col.r, 1.), clamp(a - .7, 0., 1.)); }
          else if (k < 3.5) { a = pow(max(0., 1. - r), 2.5); }
          else if (k < 4.5) { vec2 z = abs(q) + .12 * sin(q.yx * 5. + i.z * 40.); a = step(max(z.x, z.y * 1.4), .62); col *= .8 + .4 * q.y; }
          else { a = smoothstep(.16, .0, abs(r - .8)); }
          a *= c.a; if (a < .003) discard; gl_FragColor = vec4(col * a, a * (1. - add));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          if (add < .5) gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(gl_FragColor.a)); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; scene.add(this.mesh);
    // ---- Bullet holes
    const h = new THREE.InstancedBufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); h.setIndex([0, 1, 2, 0, 2, 3]);
    this.h = { at: new THREE.InstancedBufferAttribute(new Float32Array(HOLES * 4), 4), nor: new THREE.InstancedBufferAttribute(new Float32Array(HOLES * 4), 4) }; h.setAttribute('at', this.h.at); h.setAttribute('nor', this.h.nor); h.instanceCount = 0; this.holeGeo = h; this.hole = 0;
    this.holes = new THREE.Mesh(h, new THREE.ShaderMaterial({ uniforms: { uVol: shared.uVol, uVol0: shared.uVol0, uVolS: shared.uVolS, uLift: shared.uLift, cloud: { value: cloud } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: `${volume} attribute vec4 at, nor; varying vec2 q; varying float k; varying vec3 E; varying float s; void main() { vec3 n = nor.xyz, t = normalize(abs(n.y) > .9 ? cross(n, vec3(1., 0., 0.)) : cross(vec3(0., 1., 0.), n)), b = cross(n, t); float a = fract(at.x * 7.13 + at.z * 3.7) * 6.28; q = position.xy; s = a; k = floor(nor.w); E = room(at.xyz + n * .2); vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * q * at.w; gl_Position = projectionMatrix * viewMatrix * vec4(at.xyz + t * r.x + b * r.y + n * .003, 1.); }`,
      fragmentShader: `uniform sampler2D cloud; uniform float uLift; varying vec2 q; varying float k, s; varying vec3 E; void main() { float r = length(q), t = atan(q.y, q.x), n = texture2D(cloud, q * .3 + s).r, core = smoothstep(.24, .16, r + (n - .5) * .1), a; vec3 c;
          if (k == 1.) { float rim = smoothstep(.2, .3, r) * smoothstep(.46, .32, r); c = mix(vec3(.02), vec3(.75, .73, .7) * (.6 + .5 * sin(t + 1.)), rim); a = max(core, rim * .85); a = max(a, smoothstep(.9, .3, r) * .3 * n); }
          else if (k == 2. || k == 5.) { float sp = pow(abs(sin(t * 3. + s)), 6.) * .35; c = mix(vec3(.6, .44, .27), vec3(.03, .02, .015), core); a = max(core, smoothstep(.36 + sp, .26 + sp, r) * .8); }
          else { float cr = smoothstep(.55, .32, r + (n - .5) * .75); vec3 raw = k == 3. ? vec3(.45, .2, .13) : k == 6. ? vec3(.6, .58, .53) : vec3(.52, .5, .46); c = mix(raw * (.6 + .7 * n), vec3(.03), core); a = max(core, cr * .95); float ln = smoothstep(.03, .0, abs(sin(t * 2.5 + s * 3. + n * 1.6)) * r) * smoothstep(1., .4, r); c = mix(c, vec3(.05), ln * .6); a = max(a, ln * .55); a = max(a, smoothstep(1., .2, r) * .28 * n); }
          if (a < .02) discard; gl_FragColor = vec4(c * E * .32 * uLift, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); this.holes.frustumCulled = false; this.holes.renderOrder = 6; scene.add(this.holes);
    // ---- Shell cases
    const body = new THREE.CylinderGeometry(0.0048, 0.005, 0.019, 9); this.brass = new THREE.MeshStandardMaterial({ color: 0xd1a045, metalness: 0.9, roughness: 0.3 });
    this.shells = new THREE.InstancedMesh(body, this.brass, SHELLS); this.shells.frustumCulled = false; this.shells.castShadow = false; this.shells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SHELLS * 3).fill(1), 3); lit(this.shells); scene.add(this.shells); this.cases = []; const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SHELLS; i++) this.shells.setMatrixAt(i, zero); this.caseAt = 0;
  }
  setWorld(world) { this.world = world; this.clear(); }
  clear() { // sweep the floor
    this.list = []; this.hole = 0; this.holes.geometry.instanceCount = 0; this.cases = this.cases.map(() => null); this.caseAt = 0; const far = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SHELLS; i++) this.shells.setMatrixAt(i, far); this.shells.instanceMatrix.needsUpdate = true; }
  add(kind, p, o = {}) { if (this.list.length >= MAX) this.list.shift(); const q = { k: KIND[kind], p: p.clone(), v: V(), age: 0, life: 0.3, s0: 0.02, s1: 0.02, c: [1, 1, 1], a: 1, add: 1, g: 0, drag: 0, rot: rnd(0, 6.28), spin: 0, len: 0, seed: Math.random(), fade: 1, ...o }; this.list.push(q); return q; }

  muzzle(p, dir, flash = 'small', own = false) {
    const k = { small: 1, medium: 1.35, large: 1.9 }[flash] ?? 1, up = dir.clone(); const hot = [7, 4.2, 1.7], m = own ? 0.72 : 1; // your own flash is right in your eyes, so it is smaller
    this.add('star', p.clone().addScaledVector(dir, 0.03 * k), { life: 0.045, s0: 0.085 * k * m, s1: 0.12 * k * m, c: hot, fade: 0.5 }); this.add('star', p.clone().addScaledVector(dir, 0.09 * k), { life: 0.035, s0: 0.05 * k * m, s1: 0.075 * k * m, c: hot, fade: 0.5 });
    this.add('streak', p, { life: 0.04, s0: 0.022 * k, s1: 0.03 * k, dir: dir.clone().multiplyScalar(0.24 * k), c: [6, 3.4, 1.3] }); this.add('glow', p, { life: 0.06, s0: 0.3 * k * m, s1: 0.38 * k * m, c: [1.1, 0.62, 0.25], a: own ? 0.26 : 0.5 });
    const n = this.few ? 1 : own ? 3 : 2; for (let i = 0; i < n; i++) this.add('smoke', p.clone().addScaledVector(dir, 0.04 + i * 0.05), { v: dir.clone().multiplyScalar(rnd(0.7, 1.7)).add(V(rnd(-0.2, 0.2), rnd(0.1, 0.35), rnd(-0.2, 0.2))), life: rnd(0.45, 0.95), s0: 0.03 * k, s1: rnd(0.14, 0.24) * k, c: [0.62, 0.62, 0.64], a: own ? 0.16 : 0.22, add: 0, drag: 4, spin: rnd(-1, 1) });
    for (let i = 0; i < (this.few ? 2 : 4 * k); i++) this.add('streak', p, { v: up.clone().multiplyScalar(rnd(5, 13)).add(V(rnd(-2, 2), rnd(-1.5, 2), rnd(-2, 2))), life: rnd(0.05, 0.13), s0: 0.0028, s1: 0.001, len: 0.02, c: [6, 3.2, 1], g: 6 });
    const l = this.lights[this.nextLight ^= 1]; Object.assign(l, { t: 1, p: p.clone().addScaledVector(dir, 0.15), k: k * (own ? 2.5 : 4.4) });
  }
  tracer(a, b, speed = 170) { const d = V().subVectors(b, a), L = d.length(); if (L < 1.4) return; d.divideScalar(L); this.add('streak', a.clone().addScaledVector(d, 0.5), { v: d.clone().multiplyScalar(speed), life: (L - 0.5) / speed, s0: 0.0075, s1: 0.0075, stretch: Math.min(3.2, L * 0.4), c: [4.4, 2.9, 1.5], a: 0.85, fade: 0, until: L }); }
  impact(p, n, surf, power = 1) {
    const c = DUST[surf] ?? DUST.concrete, few = this.few, out = (s, j) => n.clone().multiplyScalar(s).add(V(rnd(-j, j), rnd(-j, j), rnd(-j, j)));
    if (surf === 'metal') { this.add('star', p.clone().addScaledVector(n, 0.01), { life: 0.05, s0: 0.05, s1: 0.09, c: [6, 4.4, 2.4] }); for (let i = 0; i < (few ? 4 : 11); i++) this.add('streak', p, { v: out(rnd(1.5, 5), 2.6), life: rnd(0.14, 0.5), s0: 0.0032, s1: 0.0012, len: 0.024, c: [7, 3.9, 1.3], g: 9.8, bounce: 1 }); this.add('smoke', p, { v: out(0.5, 0.15), life: 0.5, s0: 0.02, s1: 0.13, c, a: 0.25, add: 0, drag: 3 }); }
    else {
      const soft = surf === 'card' || surf === 'wood', up = V(0, 1, 0), hard = surf === 'tile' || surf === 'concrete' || surf === 'brick';
      for (let i = 0; i < (few ? 2 : 6); i++) { const f = i / 6; this.add('smoke', p.clone().addScaledVector(n, 0.01 + f * 0.03), { v: out(rnd(1.6, 5.5) * (soft ? 0.6 : 1), 0.7), life: rnd(0.16, 0.42), s0: 0.012, s1: rnd(0.06, 0.13) * power, c, a: soft ? 0.34 : 0.6, add: 0, drag: 9, spin: rnd(-3, 3), g: 0.4 }); } // the jet that leaves the hole
      for (let i = 0; i < (few ? 1 : 2); i++) this.add('smoke', p.clone().addScaledVector(n, 0.05), { v: out(rnd(0.2, 0.7), 0.22).add(up.clone().multiplyScalar(0.08)), life: rnd(0.8, 1.7), s0: 0.05, s1: rnd(0.18, 0.32) * power, c, a: soft ? 0.12 : 0.22, add: 0, drag: 2.4, spin: rnd(-0.7, 0.7), g: 0.12 }); // and the haze it leaves
      for (let i = 0; i < (few ? 3 : hard ? 13 : 8); i++) { const big = hard && i < 4; this.add('chip', p, { v: out(rnd(1, big ? 3 : 4.6), 1.6), life: big ? rnd(0.8, 1.5) : rnd(0.3, 0.8), s0: big ? rnd(0.009, 0.017) : rnd(0.003, 0.009), s1: big ? 0.009 : 0.003, c: c.map((x) => x * rnd(0.35, 0.85)), add: 0, g: 9.8, spin: rnd(-14, 14), bounce: 1 }); }
      if (surf !== 'card' && surf !== 'wood') for (let i = 0; i < (few ? 1 : 3); i++) this.add('streak', p, { v: out(rnd(2, 5), 2), life: rnd(0.05, 0.16), s0: 0.0026, s1: 0.001, len: 0.018, c: [5, 3, 1.2], g: 6 });
    }
    const i = this.hole++ % HOLES; this.h.at.setXYZW(i, p.x, p.y, p.z, (surf === 'metal' ? 0.032 : surf === 'wood' || surf === 'card' ? 0.034 : 0.05) * rnd(0.85, 1.2)); this.h.nor.setXYZW(i, n.x, n.y, n.z, Math.max(0, SURF.indexOf(surf))); this.h.at.needsUpdate = this.h.nor.needsUpdate = true; this.holeGeo.instanceCount = Math.min(HOLES, this.hole);
  }
  tag(p, dir, head) { // a hit on a person: cloth dust and a clean spark, never blood
    this.add('star', p, { life: 0.07, s0: head ? 0.09 : 0.06, s1: head ? 0.17 : 0.1, c: [5, 4.6, 4] }); for (let i = 0; i < (this.few ? 1 : 3); i++) this.add('smoke', p, { v: dir.clone().multiplyScalar(-rnd(0.3, 1.1)).add(V(rnd(-0.4, 0.4), rnd(0, 0.5), rnd(-0.4, 0.4))), life: rnd(0.35, 0.7), s0: 0.03, s1: rnd(0.12, 0.2), c: [0.75, 0.73, 0.7], a: 0.34, add: 0, drag: 4 });
    for (let i = 0; i < (this.few ? 2 : 6); i++) this.add('streak', p, { v: V(rnd(-2.4, 2.4), rnd(-0.6, 2.8), rnd(-2.4, 2.4)), life: rnd(0.1, 0.26), s0: 0.003, s1: 0.001, len: 0.02, c: [4.5, 4.2, 3.8], g: 8 });
  }
  burst(p) { for (let i = 0; i < (this.few ? 10 : 34); i++) { const q = p.clone().add(V(rnd(-0.5, 0.5), rnd(-0.1, 0.4), rnd(-0.5, 0.5))); this.add('chip', q, { v: V(rnd(-0.3, 0.3), rnd(0.4, 1.8), rnd(-0.3, 0.3)), life: rnd(0.5, 1.2), s0: rnd(0.006, 0.014), s1: 0.001, c: [3.2, 0.8, 0.5], spin: 6, drag: 1 }); } this.add('smoke', p, { life: 0.8, s0: 0.3, s1: 0.8, c: [0.4, 0.4, 0.42], a: 0.35, add: 0, v: V(0, 0.4, 0) }); }
  shell(p, v, kind = 'pistol') { const big = kind === 'shotgun', long = kind === 'rifle'; this.cases[this.caseAt] = { p: p.clone(), v: v.clone(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))), w: V(rnd(-22, 22), rnd(-22, 22), rnd(-22, 22)), n: 0, t: 0, s: big ? V(2, 3, 2) : long ? V(1, 2.1, 1) : V(1, 1, 1), hull: big }; this.shells.setColorAt(this.caseAt, new THREE.Color(big ? 0xc03a2a : 0xffffff)); this.shells.instanceColor.needsUpdate = true; this.caseAt = (this.caseAt + 1) % SHELLS; }

  update(dt) {
    const { at, dir, tone, info } = this.a, keep = []; let i = 0;
    for (const q of this.list) {
      q.age += dt; if (q.age >= q.life) continue; keep.push(q); const t = q.age / q.life, k = 1 - Math.exp(-q.drag * dt); q.v.multiplyScalar(1 - k); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); q.rot += q.spin * dt;
      if (q.bounce && q.v.y < 0) { const g = groundAt(q.p.x, q.p.z, q.p.y + 0.1); if (q.p.y < g + 0.005) { q.p.y = g + 0.005; q.v.y *= -0.35; q.v.x *= 0.5; q.v.z *= 0.5; } }
      const s = q.s0 + (q.s1 - q.s0) * (q.k === 0 ? 1 - (1 - t) ** 2 : t), a = q.a * (q.fade ? (q.k === 0 ? (1 - t) * Math.min(1, t * 10) : 1 - t ** (1 / q.fade)) : 1);
      at.setXYZW(i, q.p.x, q.p.y, q.p.z, s); const line = q.k === 1; if (q.dir) dir.setXYZW(i, q.dir.x, q.dir.y, q.dir.z, 1); else if (line) { const l = q.stretch ? q.stretch / (q.v.length() || 1) : q.len; dir.setXYZW(i, q.v.x * l, q.v.y * l, q.v.z * l, 1); } else dir.setXYZW(i, q.rot, 0, 0, 0);
      tone.setXYZW(i, q.c[0], q.c[1], q.c[2], a); info.setXYZ(i, q.k, q.add, q.seed); i++;
    }
    this.list = keep; this.mesh.geometry.instanceCount = i; at.needsUpdate = dir.needsUpdate = tone.needsUpdate = info.needsUpdate = true;
    this.lights.forEach((l, j) => { l.t = Math.max(0, l.t - dt * 17); if (l.t > 0) this.world.flash(j, l.p, 1 * l.k * l.t, 0.62 * l.k * l.t, 0.28 * l.k * l.t); else if (l.on !== 0) this.world.flash(j, V(0, -50, 0), 0, 0, 0); l.on = l.t; });
    let moved = false; const m = new THREE.Matrix4(), dq = new THREE.Quaternion();
    this.cases.forEach((c, j) => { if (!c || c.n > 5) return; moved = true; c.t += dt; c.v.y -= 9.8 * dt; const step = c.v.clone().multiplyScalar(dt), l = step.length(); if (l > 1e-5 && Math.abs(step.x) + Math.abs(step.z) > 1e-4) { const w = castWorld(c.p, step.clone().divideScalar(l), l + 0.01); if (w && Math.abs(w.ny) < 0.5) { const nn = V(w.nx, 0, w.nz), d = c.v.dot(nn); if (d < 0) c.v.addScaledVector(nn, -1.4 * d); step.set(0, step.y, 0); } }
      c.p.add(step); const g = groundAt(c.p.x, c.p.z, c.p.y + 0.15); if (c.p.y < g + 0.006 && c.v.y < 0) { if (c.n < 3 && -c.v.y > 0.7) this.sfx?.play(c.hull ? 'hull' : 'brass', { at: c.p, gain: 0.32 / (c.n + 1), wet: 0.12, rate: c.s.y > 2 ? 0.8 : 1, vary: 0.12 }); c.p.y = g + 0.006; c.v.set(c.v.x * 0.55, -c.v.y * 0.38, c.v.z * 0.55); c.w.multiplyScalar(0.55); c.n += c.v.y < 0.25 ? 3 : 1; if (c.n > 5) c.q.setFromEuler(new THREE.Euler(Math.PI / 2, rnd(0, 6), 0)); }
      const w = c.w.length(); if (w > 0.01) c.q.premultiply(dq.setFromAxisAngle(c.w.clone().divideScalar(w), w * dt)); this.shells.setMatrixAt(j, m.compose(c.p, c.q, c.s)); });
    if (moved) this.shells.instanceMatrix.needsUpdate = true;
  }
}
