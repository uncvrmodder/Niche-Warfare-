// The hands: one modelled hand, in the poses that were fitted to every gun.
import * as THREE from 'three';
import { HANDS } from './assets/hands.js';
import { JOINTS as J, HAND_REST } from './body.js';
import { IDX } from './shapes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const raw = (s, T) => { const a = atob(s), b = new Uint8Array(a.length); for (let i = 0; i < b.length; i++) b[i] = a.charCodeAt(i); return new T(b.buffer); };
const { n: N, lo, hi } = HANDS, once = {}, lazy = (k, f) => (once[k] ??= f());
const base = () => lazy('base', () => ({ map: raw(HANDS.map, Uint16Array), uv: raw(HANDS.uv, Uint16Array), tri: raw(HANDS.tri, Uint16Array), weld: raw(HANDS.weld, Uint16Array), wrist: raw(HANDS.wrist, Uint8Array), edge: raw(HANDS.edge, Uint8Array), nor: raw(HANDS.nor, Int8Array), finger: raw(HANDS.finger, Uint16Array) }));
const unpack = (p) => { const q = raw(p, Uint16Array), o = new Float32Array(q.length); for (let i = 0; i < o.length; i++) o[i] = lo[i % 3] + (q[i] / 65535) * (hi[i % 3] - lo[i % 3]); return o; };
function points(name) { // where every point of the right hand is in this pose, seen from the wrist
  return lazy('p' + name, () => {
    const o = HANDS.pose[name]; if (!/[TU]$/.test(name)) return unpack(o.p);
    const all = points(name.slice(0, -1) + 'R').slice(), f = base().finger, q = unpack(o.p); for (let i = 0; i < f.length; i++) for (let j = 0; j < 3; j++) all[f[i] * 3 + j] = q[i * 3 + j]; return all; // only the finger moves
  });
}
function normals(name) {
  return lazy('n' + name, () => {
    const p = points(name), { weld: t, edge, nor } = base(), o = new Float32Array(N * 3), a = V(), b = V(), c = V();
    for (let i = 0; i < t.length; i += 3) { a.fromArray(p, t[i] * 3); b.fromArray(p, t[i + 1] * 3).sub(a); c.fromArray(p, t[i + 2] * 3).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const v = t[i + k] * 3; o[v] += b.x; o[v + 1] += b.y; o[v + 2] += b.z; } }
    for (let i = 0; i < N; i++) { a.fromArray(o, i * 3).normalize(); b.fromArray(nor, i * 3).normalize(); a.lerp(b, edge[i] / 255).normalize().toArray(o, i * 3); } return o; // the wrist keeps the arm's own shading, so there is no crease
  });
}
// The whole hand in body space: `first` as the shape, the rest as morphs of it.
export function handShape(k, first, morphs = []) {
  return lazy(['g', k, first, ...morphs].join(), () => {
    const { map, uv, tri, wrist } = base(), s = k === 'R' ? 1 : -1, n = map.length, g = new THREE.BufferGeometry(), v = V();
    const lay = (name) => { const p = points(name), q = normals(name), P = new Float32Array(n * 3), M = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const j = map[i] * 3; v.set(p[j] * s, p[j + 1], p[j + 2]).applyQuaternion(HAND_REST[k]).add(J['hand' + k]).toArray(P, i * 3); v.set(q[j] * s, q[j + 1], q[j + 2]).applyQuaternion(HAND_REST[k]).toArray(M, i * 3); } return [P, M]; };
    const [P, M] = lay(first); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
    const si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), col = new Uint8Array(n * 3), shade = raw(HANDS.pose[first].a, Uint8Array);
    for (let i = 0; i < n; i++) { si[i * 4] = IDX['hand' + k]; si[i * 4 + 1] = IDX['fore' + k]; sw[i * 4] = wrist[map[i]]; sw[i * 4 + 1] = 255 - wrist[map[i]]; col.fill(255 * (0.3 + 0.7 * (shade[map[i]] / 255) ** 0.8), i * 3, i * 3 + 3); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    const ix = tri.slice(); if (s < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(new THREE.BufferAttribute(ix, 1));
    if (morphs.length) { g.morphTargetsRelative = true; const all = morphs.map(lay), less = (a, b) => a.map((x, i) => x - b[i]); g.morphAttributes.position = all.map(([p]) => new THREE.BufferAttribute(less(p, P), 3)); g.morphAttributes.normal = all.map(([, m]) => new THREE.BufferAttribute(less(m, M), 3)); }
    return g;
  });
}
// How this gun is held. R: the wrist and palm seen from the grip. S: the same for the hand under a long gun, seen from the support point.
// Guns whose grip has the same shape share a fitted hand.
const SAME = { headliner: 'nightshift', loudmouth: 'redwood', heartthrob: 'deadweight', nightowl: 'redwood', afterparty: 'nightshift' };
export const fitted = (gun) => (HANDS.guns[gun] ? gun : SAME[gun]);
export function hold(gun) { gun = fitted(gun);
  return lazy('h' + gun, () => { const { R, S } = HANDS.guns[gun]; return { R: { p: V(...R[0]), q: Q().set(...R[1]) }, S: S ? { p: V(-S[0][0], S[0][1], S[0][2]), q: Q().set(S[1][0], -S[1][1], -S[1][2], S[1][3]) } : null }; });
}
// The right hand closes on the grip, with a finger that finds the trigger and pulls it. The left rests, holds up a long gun or makes a fist.
export const MORPHS = { R: ['trigger', 'pull', 'rest'], L: ['hold', 'fist'] };
export const handFor = (k, id, gun = fitted(id)) => (k === 'R' ? handShape('R', gun + 'R', [gun + 'T', gun + 'U', 'rest']) : handShape('L', 'rest', [HANDS.guns[gun].S ? gun + 'S' : 'rest', 'fist']));
