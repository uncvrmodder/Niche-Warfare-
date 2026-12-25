// Blood: a spray that flies on past whoever was hit, stains it leaves on walls and floors, pools, and bullet marks that stay on the body.
// Faces are never marked. How much there is follows the setting: full, low or off.
import * as THREE from 'three';
import { castWorld, groundAt } from './physics.js';
import { shared, LIGHT_GLSL } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), UP = V(0, 1, 0);
export const LEVELS = ['full', 'low', 'off'];
const STAINS = 224, KIND = { drop: 0, streak: 1, pool: 2, spatter: 3, run: 4 }, LIFE = 75, FADE = 20; // seconds
const NOISE = 'float bh(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(bh(i), bh(i + vec2(1., 0.)), f.x), mix(bh(i + vec2(0., 1.)), bh(i + 1.), f.x), f.y); }';
const PARTS = [['chest', 'neck'], ['hips', 'chest'], ...['R', 'L'].flatMap((s) => [['arm' + s, 'fore' + s], ['fore' + s, 'hand' + s], ['leg' + s, 'shin' + s], ['shin' + s, 'foot' + s]])];

export class Blood {
  constructor(scene, vfx, { phone = false } = {}) {
    this.vfx = vfx; this.level = 'full'; this.max = phone ? 110 : STAINS; this.next = 0; this.count = 0; this.now = 0; this.due = []; this.pools = new Map();
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.instanceCount = 0; this.geo = geo; this.a = {};
    for (const k of ['at', 'nor', 'tan', 'how']) { const b = new THREE.InstancedBufferAttribute(new Float32Array(STAINS * 4), 4); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, this.a[k] = b); }
    this.clock = { value: 0 };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...shared, now: this.clock }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 at, nor, tan, how; uniform float now; varying vec2 q; varying vec3 P, N, T, B; varying vec4 h; varying float age, far; void main() { N = nor.xyz; T = tan.xyz; B = cross(T, N); q = position.xy; h = vec4(nor.w, how.x, how.y, how.z); age = now - tan.w; vec2 s = vec2(at.w * how.y, at.w); if (age < 0. || age > ${(LIFE + FADE).toFixed(1)}) s *= 0.; P = at.xyz + B * q.x * s.x + T * q.y * s.y + N * .004; vec4 m = viewMatrix * vec4(P, 1.); far = length(m.xyz); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 q; varying vec3 P, N, T, B; varying vec4 h; varying float age, far; uniform samplerCube uEnv; uniform float uEnvOn;\n${LIGHT_GLSL}\n${NOISE}
      // How thick the blood is at a point, 0 where there is none
      float thick(vec2 p) { float s = h.y * 91.7, r = length(p);
        if (h.x < .5) { float a = atan(p.y, p.x), e = .5 + .09 * bn(vec2(a * 2.2 + 9., s)) + .13 * pow(bn(vec2(a * 4.5 + 20., s + 4.)), 3.); float d = 1. - r / e; vec2 c = p * 4.2 + s; vec2 i = floor(c), f = fract(c) - .5; float z = bh(i), k = 1. - length(f - (vec2(bh(i + 3.), bh(i + 7.)) - .5) * .5) / (.05 + .2 * z * z); return max(d, k * step(.62, z) * step(r, .96) * .6); }
        if (h.x < 1.5) { float y = p.y * .5 + .5, w = .1 + .62 * pow(y, 1.5) * sqrt(max(0., 1. - pow(max(y - .72, 0.) / .28, 2.))); w *= .8 + .4 * bn(vec2(y * 5., s)); return y < .03 ? 0. : 1. - abs(p.x) / max(w, .001); }
        if (h.x < 2.5) { float g = 1. - exp(-age / max(h.w, .01) * 2.6), a = atan(p.y, p.x), e = g * (.5 + .3 * bn(p / max(r, .001) * .9 + s) + .16 * bn(p / max(r, .001) * 2.3 + s * 1.7)) + (bn(p * 7. + s) - .5) * .07 * g; vec2 c = p * 5. + s * 2.; vec2 i = floor(c); float z = bh(i), sat = 1. - length(fract(c) - .5) / (.06 + .24 * z * z); return max((1. - r / max(e, .001)) * 7., sat * step(.72, z) * step(r, g * .93) * .7); }
        if (h.x < 3.5) { float t = 0.; for (int k = 0; k < 3; k++) { float z = 3.5 + float(k) * 4.; vec2 c = vec2(p.x * z, p.y * z * .55) + s + float(k) * 13.; vec2 i = floor(c), f = fract(c) - .5; float b = bh(i + float(k)), reach = 1. - smoothstep(.15, .98, length(vec2(i + .5 - s - float(k) * 13.) / vec2(z, z * .55))); f -= (vec2(bh(i + 5.), bh(i + 9.)) - .5) * .46; float R = (.07 + .4 * b * b) * reach; t = max(t, (1. - length(f * vec2(1., .82)) / max(R, .001)) * step(.36, b) * step(.05, reach)); } float core = 1. - length(p * vec2(1.5, 1.05)) / (.2 + .16 * bn(vec2(atan(p.y, p.x) * 3., s))); return max(t, core); }
        float t = 0.; for (int k = 0; k < 4; k++) { float i = float(k), x = (bh(vec2(i, s)) - .5) * 1.5, l = (.35 + 1.5 * bh(vec2(i + 4., s))) * (1. - exp(-age / (2.5 + 3. * bh(vec2(i, s + 2.))))), w = .05 + .05 * bh(vec2(i + 8., s)); float y = 1. - p.y, wob = (bn(vec2(y * 3., i + s)) - .5) * .12, inside = step(y, l) * step(0., y); float head = 1. - length(vec2((p.x - x - wob) / (w * 1.5), (y - l) / (w * 1.9))); t = max(t, max(inside * (1. - abs(p.x - x - wob) / w) * .7, head)); } return t; }
      void main() { float t = thick(q); if (t <= .0) discard; float old = smoothstep(${LIFE.toFixed(1)}, ${(LIFE + FADE).toFixed(1)}, age), edge = max(fwidth(t), .02); float pool = step(1.5, h.x) * step(h.x, 2.5);
        float dry = 1. - exp(-age / (pool > .5 ? 38. : 14.)), film = clamp(t * 1.6, 0., 1.), a = smoothstep(0., edge * 1.5, t) * mix(.8, .985, film); 
        vec2 g = vec2(dFdx(t), dFdy(t)); vec3 px = dFdx(P), py = dFdy(P); float rim = smoothstep(.5, .0, t) * (1. - dry * .6); vec3 nn = normalize(N - (normalize(px) * g.x / max(length(px), 1e-5) + normalize(py) * g.y / max(length(py), 1e-5)) * .0035 * rim + (vec3(bn(P.xz * 60. + P.y * 50.), 0., bn(P.zx * 57. + 9.)) - .4) * .07 * dry);
        vec3 fresh = mix(vec3(.30, .012, .010), pool > .5 ? vec3(.05, .0012, .0018) : vec3(.105, .003, .004), film), brown = mix(vec3(.15, .032, .018), vec3(.05, .010, .008), film), col = mix(fresh, brown, dry); col *= 1. - .35 * dry * smoothstep(.3, .05, t);
        vec3 E, D; volumeLight(P, N, E, D); float len = min(1., length(D)); vec3 l = D / max(len, .001), v = normalize(cameraPosition - P), H = normalize(l + v); vec3 fl = flashLight(P, nn); vec3 diff = col * (E * max(.35, 1. + 1.3 * dot(nn, D)) + fl) * .3183;
        float wet = (1. - dry) * (.25 + .75 * film), nh = max(dot(nn, H), 0.), fr = .05 + .95 * pow(clamp(1. - dot(nn, v), 0., 1.), 5.); vec3 spec = (E * len * 2. + fl) * (pow(nh, mix(24., 260., wet)) * mix(.15, 4., wet) + pow(nh, 18.) * wet * .5) * (fr + .02); if (uEnvOn > 0.) spec += textureLod(uEnv, reflect(-v, nn), mix(5., .8, wet)).rgb * fr * wet * (pool > .5 ? 3.2 : 1.8) * smoothstep(0., .4, dot(E, vec3(.4)) + .1);
        gl_FragColor = vec4((diff + spec) * uLift, a * (1. - old));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  set(level) { this.level = LEVELS.includes(level) ? level : 'full'; if (this.level === 'off') this.clear(); }
  clear() { this.next = this.count = 0; this.geo.instanceCount = 0; this.due = []; this.pools.clear(); shared.uWoundN.value = 0; }
  // One stain. size is half its height in metres, wide its width against that, grow how long a pool takes to spread.
  stain(kind, p, n, along, size, wide = 1, grow = 0, delay = 0) {
    const i = this.next++ % this.max, t = along.clone().addScaledVector(n, -along.dot(n)); if (t.lengthSq() < 1e-6) t.copy(Math.abs(n.y) > 0.9 ? V(1, 0, 0) : UP).addScaledVector(n, -n.dot(Math.abs(n.y) > 0.9 ? V(1, 0, 0) : UP)); t.normalize();
    this.a.at.setXYZW(i, p.x, p.y, p.z, size); this.a.nor.setXYZW(i, n.x, n.y, n.z, KIND[kind]); this.a.tan.setXYZW(i, t.x, t.y, t.z, this.now + delay); this.a.how.setXYZW(i, Math.random(), wide, grow, 0); for (const k in this.a) this.a[k].needsUpdate = true; this.geo.instanceCount = Math.min(this.max, this.next); return i;
  }
  // The spray behind a hit. dir is the way the bullet flew.
  spray(p, dir, power = 1, down = false) {
    if (this.level === 'off') return; const low = this.level === 'low', few = this.vfx.few, k = (low ? 0.4 : 1) * (few ? 0.6 : 1), fx = this.vfx, out = p.clone().addScaledVector(dir, 0.1), side = (j) => V(rnd(-j, j), rnd(-j * 0.6, j), rnd(-j, j));
    for (let i = 0; i < Math.round(3 * k * power) + 1; i++) fx.add('smoke', i ? out : p, { v: dir.clone().multiplyScalar(i ? rnd(1.2, 4.2) : -rnd(0.3, 0.9)).add(side(0.5)), life: rnd(0.16, 0.38), s0: 0.018, s1: rnd(0.07, 0.15) * (0.8 + 0.3 * power), c: [0.42, 0.025, 0.02], a: 0.42, add: 0, drag: 6, spin: rnd(-3, 3), g: 1.2 });
    const n = Math.round((down ? 20 : 11) * k * power);
    for (let i = 0; i < n; i++) { // each drop flies its own arc and marks what it lands on
      const back = i % 7 === 6, v = dir.clone().multiplyScalar(back ? -rnd(0.5, 1.6) : rnd(1.4, 6.8)).add(side(back ? 0.8 : rnd(0.3, 1.5))).add(V(0, rnd(-0.2, 1.1), 0)), big = Math.random() ** 2, from = back ? p : out, a = from.clone(), w = v.clone(); let t = 0, hit = null;
      for (let s = 0; s < 9 && !hit; s++) { const h = 0.05 + s * 0.012, d = w.clone().multiplyScalar(h).add(V(0, -4.9 * h * h, 0)), L = d.length(); d.divideScalar(L); const c = castWorld(a, d, L); if (c) { hit = { p: a.clone().addScaledVector(d, c.t), n: V(c.nx, c.ny, c.nz), d }; t += h * c.t / L; } else { a.addScaledVector(d, L); t += h; w.y -= 9.8 * h; } }
      fx.add('streak', from, { v, life: Math.max(0.05, t), s0: 0.0026 + big * 0.0045, s1: 0.0022 + big * 0.004, len: 0.014, c: [0.34, 0.012, 0.012], a: 0.95, add: 0, g: 9.8, fade: 0 });
      if (hit) { const flat = Math.abs(hit.d.dot(hit.n)), size = 0.008 + big * 0.026; if (flat > 0.55) this.stain('drop', hit.p, hit.n, hit.d, size * 1.7, 1, 0, t); else this.stain('streak', hit.p, hit.n, hit.d, size * (1.6 + (1 - flat) * 2.6), 0.42, 0, t); if (Math.abs(hit.n.y) < 0.3 && big > 0.55 && !low) this.stain('run', hit.p.clone().add(V(0, -size * 2.2, 0)), hit.n, UP, size * 3, 0.34, 0, t); }
    }
    // What the bullet itself carried through: a burst on the wall behind, if there is one close by
    const w = castWorld(p, dir, down ? 3.6 : 2.6); if (w && !(low && !down)) { const q = p.clone().addScaledVector(dir, w.t), nn = V(w.nx, w.ny, w.nz), s = (0.1 + w.t * 0.085) * (0.75 + 0.3 * power) * (low ? 0.6 : 1), slant = 1 - Math.abs(dir.dot(nn)); this.stain('spatter', q, nn, Math.abs(nn.y) > 0.6 || slant > 0.3 ? dir : UP, s * (1 + slant * 0.9), 0.92 / (1 + slant * 0.9), 0, w.t / 9); if (Math.abs(nn.y) < 0.4 && !low) this.stain('run', q.clone().add(V(0, -s * 0.55, 0)), nn, UP, s * 0.8, 0.6, 0, w.t / 9 + 0.1); }
  }
  // A mark on a character that moves with the body from then on. Never on the head.
  mark(a, p, dir, power = 1, zone = 'body') {
    if (this.level === 'off' || !a?.bones) return; a.holder.updateMatrixWorld(true); const low = this.level === 'low', at = (n) => a.bones[n] && V().setFromMatrixPosition(a.bones[n].matrixWorld), neck = at('neck'); let q = p.clone(), soak = 1;
    if (zone === 'head') { if (low || !neck) return; q = neck.clone().add(V(rnd(-0.05, 0.05), -0.12, 0)).addScaledVector(dir, -0.1); soak = 0; } // a head shot only stains the collar
    let best = null; for (const [A, B] of soak ? PARTS : PARTS.slice(0, 1)) { const x = at(A), y = at(B); if (!x || !y) continue; const e = y.clone().sub(x), t = Math.min(1, Math.max(0, q.clone().sub(x).dot(e) / (e.lengthSq() || 1))), c = x.clone().addScaledVector(e, t), off = q.clone().sub(c); off.addScaledVector(dir, -off.dot(dir) * 0.8); const d = off.length() - (A === 'chest' || A === 'hips' ? 0.08 : 0); if (!best || d < best.d) best = { d, c, A, off }; } if (!best) return;
    if (best.d > 0.1) q.add(best.off.clone().multiplyScalar(-(best.d - 0.05) / best.off.length())); if (neck && q.y > neck.y - 0.075 && best.A === 'chest') q.y = neck.y - 0.075 - Math.random() * 0.03; // stay clear of the chin
    q.addScaledVector(dir, best.c.clone().sub(q).dot(dir) - 0.06); const z = dir.clone().negate(), y = UP.clone().addScaledVector(z, -UP.dot(z)); if (y.lengthSq() < 0.01) y.set(0, 0, 1); y.normalize(); const x = y.clone().cross(z), bone = a.bones[best.A], m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(q);
    const list = (a.wounds ??= []); if (list.length > 7) list.shift(); list.push({ bone, local: bone.matrixWorld.clone().invert().multiply(m), born: this.now, size: (low ? 0.35 : 1) * rnd(0.055, 0.085) * (0.75 + 0.35 * power), hole: soak, seed: Math.random() * 50 });
  }
  hit(a, p, dir, zone, power = 1) { if (this.level === 'off') { this.vfx.tag(p, dir, zone === 'head'); return; } this.spray(p, dir, power * (zone === 'head' ? 1.15 : 1)); if (a) this.mark(a, p, dir, power, zone); }
  // avatars: everyone who might carry marks. bodies: the fallen, who leave a pool once they lie still.
  update(dt, avatars, bodies, from) {
    this.now += dt; this.clock.value = this.now; const all = []; if (this.now > 4000) { this.now = 0; this.clear(); }
    for (const a of avatars) if (a?.wounds?.length && a.holder.visible && a.holder.parent) for (const w of a.wounds) all.push(w);
    if (all.length > 12) { for (const w of all) w.d = V().setFromMatrixPosition(w.bone.matrixWorld).distanceToSquared(from) + (this.now - w.born) * 0.02; all.sort((x, y) => x.d - y.d); all.length = 12; }
    all.forEach((w, i) => { shared.uWoundM.value[i].multiplyMatrices(w.bone.matrixWorld, w.local).invert(); shared.uWoundI.value[i].set(w.size, this.now - w.born, w.hole, w.seed); }); shared.uWoundN.value = all.length;
    if (this.level === 'full') for (const b of bodies) if (b.t > 0.75 && !this.pools.has(b) && b.a.wounds?.length) {
      const c = b.doll.p.chest.clone().lerp(b.doll.p.hips, 0.3), y = groundAt(c.x, c.z, c.y + 0.1); if (c.y - y > 0.45) { if (b.t > 2.5) this.pools.set(b, true); continue; } let r = rnd(0.3, 0.44); for (let i = 0; i < 12; i++) { const t = i / 12 * 6.283; while (r > 0.1 && Math.abs(groundAt(c.x + Math.cos(t) * r * 0.9, c.z + Math.sin(t) * r * 0.9, y + 0.15) - y) > 0.02) r *= 0.85; }
      this.pools.set(b, true); this.stain('pool', V(c.x, y, c.z), UP, V(Math.random() - 0.5, 0, Math.random() - 0.5), r / 0.9, 1, 5.5);
    }
    for (const b of this.pools.keys()) if (!bodies.includes(b)) this.pools.delete(b);
  }
}
