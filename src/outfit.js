// Dresses a character: picks the garment meshes, paints them, and lays belts, chains and extras on top of the cloth.
import { handFor, handShape } from './hands.js';
import * as THREE from 'three';
import * as TX from './textures.js';
import { cloth, skin } from './fabric.js';
import { JOINTS as J, TWIST, mesh, mirrored, image, shell } from './body.js';
import { GUNS } from './guns.js';
import { V, X, Z, NAMES, IDX, sample, loft, vertical, band } from './shapes.js';

const { lerp, smoothstep } = THREE.MathUtils, std = (o) => new THREE.MeshStandardMaterial(o), cache = {}, once = (key, make) => cache[key] ??= make();
export const METAL = {
  silver: std({ color: 0xd3d6da, metalness: 1, roughness: 0.22 }), gold: std({ color: 0xe0b566, metalness: 1, roughness: 0.24 }), plate: std({ color: 0x5b564c, metalness: 0.85, roughness: 0.45 }),
};

const heights = new WeakMap(), byHeight = (geo) => { let h = heights.get(geo.attributes.position); if (!h) { const a = geo.attributes.position.array, id = Uint32Array.from({ length: a.length / 3 }, (_, i) => i).sort((m, n) => a[m * 3 + 1] - a[n * 3 + 1]); heights.set(geo.attributes.position, h = { a, id, y: Float32Array.from(id, (i) => a[i * 3 + 1]) }); } return h; };
// Gives a loose piece the skin weights of the cloth right under it, so it moves with it.
function bind(geo, ...refs) {
  const p = geo.attributes.position, si = new Uint8Array(p.count * 4), sw = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    let best = 1e9, g = null, at = 0; const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    for (const r of refs) { // searched outwards from its own height, so far-off points are never looked at
      const { a, id, y: Y } = byHeight(r); let lo = 0, hi = Y.length; while (lo < hi) { const m = (lo + hi) >> 1; if (Y[m] < y) lo = m + 1; else hi = m; }
      for (const s of [1, -1]) for (let k = s > 0 ? lo : lo - 1; k >= 0 && k < Y.length; k += s) { const dy = Y[k] - y; if (dy * dy > best) break; const j = id[k], d = (a[j * 3] - x) ** 2 + dy * dy + (a[j * 3 + 2] - z) ** 2; if (d < best || (d === best && g === r && j < at)) { best = d; g = r; at = j; } }
    }
    for (let k = 0; k < 4; k++) { si[i * 4 + k] = g.attributes.skinIndex.getComponent(at, k); sw[i * 4 + k] = g.attributes.skinWeight.getComponent(at, k); }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo;
}
// The same, but blended over the cloth nearby, so a loose leaf moves in one sweep instead of in patches.
function drape(geo, ref, reach = 0.022) {
  const p = geo.attributes.position, a = ref.attributes, q = a.position.array, si = new Uint8Array(p.count * 4), sw = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), sum = {}; let all = 0; for (let j = 0; j < q.length; j += 3) { const d = (q[j] - x) ** 2 + (q[j + 1] - y) ** 2 + (q[j + 2] - z) ** 2; if (d > reach * reach * 7) continue; const w = Math.exp(-d / (reach * reach)); all += w; for (let k = 0; k < 4; k++) { const b = a.skinIndex.array[(j / 3) * 4 + k]; sum[b] = (sum[b] ?? 0) + w * a.skinWeight.getComponent(j / 3, k); } }
    const top = Object.entries(sum).sort((m, n) => n[1] - m[1]).slice(0, 4), t = top.reduce((m, n) => m + n[1], 0); if (!all) { si[i * 4] = IDX.chest; sw[i * 4] = 1; } else top.forEach(([b, w], k) => { si[i * 4 + k] = +b; sw[i * 4 + k] = w / t; }); }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo;
}
// Moves the heights of a mesh, to raise a hem or let trousers hang low.
const raised = (key, geo, fn) => once(key, () => { const g = geo.clone(), p = g.attributes.position = geo.attributes.position.clone(); for (let i = 0; i < p.count; i++) p.setY(i, fn(p.getY(i), p.getX(i), p.getZ(i))); return g; });

// Pixels painted on a shirt must look square on the cloth, so measure how fast u runs across the chest.
const stretch = (cut) => once('stretch' + cut, () => {
  const g = mesh(cut, 'body'), p = g.attributes.position, t = g.attributes.uv; let xx = 0, xu = 0;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0 && p.getY(i) > 1.2 && p.getY(i) < 1.4 && Math.abs(p.getX(i)) < 0.09) { xx += p.getX(i) ** 2; xu += p.getX(i) * (t.getX(i) - 0.75); }
  return Math.abs(xu / xx) * 2048 / (TX.TOP_H / 0.72);
});
const thin = (t, cut) => cut === 'knit' && t.weave === 'jersey'; // a long-sleeved tee
// Where every point of a shirt's flat pattern lies on the body, so shapes can be cut on the wearer instead of on the pattern.
const flat = (cut) => once('flat' + cut, () => {
  const W = 1024, H = 650, at = new Float32Array(W * H * 3).fill(NaN), g = mesh(cut, 'body'), p = g.attributes.position, t = g.attributes.uv, I = g.index.array;
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [I[k], I[k + 1], I[k + 2]], ax = t.getX(a) * W, ay = (1 - t.getY(a)) * H, bx = t.getX(b) * W, by = (1 - t.getY(b)) * H, cx = t.getX(c) * W, cy = (1 - t.getY(c)) * H, D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(D) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1); y <= Math.min(H - 1, Math.max(ay, by, cy) + 1); y++) for (let x = Math.floor(Math.min(ax, bx, cx)) - 1; x <= Math.max(ax, bx, cx) + 1; x++) {
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D, w = 1 - u - v; if (u < -0.12 || v < -0.12 || w < -0.12) continue;
      const i = (y * W + (((x % W) + W) % W)) * 3; if (!Number.isNaN(at[i]) && Math.min(u, v, w) < 0) continue; at[i] = p.getX(a) * u + p.getX(b) * v + p.getX(c) * w; at[i + 1] = p.getY(a) * u + p.getY(b) * v + p.getY(c) * w; at[i + 2] = p.getZ(a) * u + p.getZ(b) * v + p.getZ(c) * w;
    }
  }
  return { W, H, at };
});
const WEAVE = { tee: ['jersey', [46, 30]], knit: ['knit', [40, 26]], hoodie: ['fleece', [40, 26]], jacket: ['nylon', [40, 26]] };
const RIB = { knit: [[0, 0.265, 190, 0.5], [0.75, 1, 46, 0.5]], hoodie: [[0, 0.205, 190, 0.6], [0.75, 1, 50, 0.6]], jacket: [[0, 0.222, 170, 0.55], [0.75, 1, 48, 0.55]] };

function rope(points, r, closed = false, n = 90, sides = 6) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), n, r, sides, closed); }
// Real links: flattened rings, each turned a quarter round from the last, in one mesh.
function links(points, size, wire, closed = true, hidden = null) {
  const curve = new THREE.CatmullRomCurve3(points, closed), n = Math.round(curve.getLength() / (size * 1.42)), unit = new THREE.TorusGeometry(size, wire, ...(size < 0.006 ? [4, 8] : [5, 10])), up = unit.attributes.position, un = unit.attributes.normal, pos = [], nor = [], idx = [];
  const m = new THREE.Matrix4(), N = new THREE.Matrix3(), v = V();
  for (let i = 0; i < n; i++) {
    const t = i / n, c = curve.getPointAt(t), T = curve.getTangentAt(t); if (hidden?.(c)) continue; const out = V(c.x, 0, c.z - 0.03).normalize(), side = T.clone().cross(out).normalize(), a = i % 2 ? 0.62 : -0.62, up2 = out.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), s2 = T.clone().cross(up2);
    m.makeBasis(T.clone().multiplyScalar(1.12), s2.multiplyScalar(0.72), up2).setPosition(c); N.getNormalMatrix(m); const base = pos.length / 3;
    for (let k = 0; k < up.count; k++) { v.fromBufferAttribute(up, k).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(un, k).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); }
    for (const k of unit.index.array) idx.push(base + k);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

function sweaterGeometries(S, over) { // worn over the right shoulder and tied across the front
  const g = [], F = (x, y, o) => S.face(x, y, true, o), B = (x, y, o) => S.face(x, y, false, o), top = (x, o) => V(x, over(x) + o, 0.03), none = () => ['chest', 1];
  const size = (a, b, d) => (t) => [lerp(a, b, t) * (1 + 0.09 * Math.sin(t * 23)), d * (1 + 0.16 * Math.sin(t * 31 + 1))];
  g.push(band([F(-0.02, 1.255, 0.016), F(0.05, 1.335, 0.014), F(0.1, 1.41, 0.015), top(0.12, 0.014), B(0.12, 1.4, 0.018), B(0.1, 1.33, 0.02)], false, size(0.03, 0.05, 0.014), none));
  g.push(band([F(-0.01, 1.255, 0.018), F(-0.08, 1.185, 0.018), F(-0.15, 1.13, 0.02), S.at(Math.PI, 1.11, 0.02), B(-0.15, 1.12, 0.022), B(-0.08, 1.15, 0.022), B(0, 1.21, 0.022), B(0.075, 1.28, 0.02)], false, size(0.032, 0.05, 0.015), none));
  g.push(band([F(0.02, 1.27, 0.026), F(0.055, 1.2, 0.024), F(0.09, 1.11, 0.016), F(0.115, 1.03, 0.012)], false, (t) => [0.027 + 0.008 * Math.sin(t * 5), 0.012], none)); // hanging sleeve
  g.push(band([F(0.025, 1.285, 0.03), F(-0.005, 1.255, 0.036), F(-0.035, 1.23, 0.028)], false, (t) => [0.02 + 0.016 * Math.sin(t * Math.PI), 0.016], none, 20)); // the knot
  g.push(band([B(0.105, 1.4, 0.022), B(0.075, 1.25, 0.034), B(0.055, 1.1, 0.036), B(0.05, 0.99, 0.036)], false, (t) => [lerp(0.05, 0.095, smoothstep(t, 0, 0.6)), 0.016 + 0.004 * Math.sin(t * 9)], none)); // body of the sweater down the back
  return g;
}
function hoodGeometries(S) { // hood lying down the back, crossed at the throat, with cords
  const ring = [], n = 14;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, back = (1 + Math.sin(a)) / 2; ring.push(V(Math.cos(a) * lerp(0.07, 0.108, back), lerp(1.468, 1.5, back ** 0.6), 0.03 + Math.sin(a) * lerp(0.088, 0.1, back))); }
  const hood = outward(band(ring, true, (t) => { const b = (1 - Math.cos(t * Math.PI * 2)) / 2, w = 1 + 0.06 * Math.sin(t * 40); return [lerp(0.022, 0.052, b) * w, lerp(0.013, 0.036, b) * w]; }, () => ['chest', 1], 80, 16));
  const cord = [-1, 1].map((s) => rope([1.455, 1.42, 1.38, 1.34, 1.3].map((y, i) => S.face(s * (0.026 + 0.004 * Math.sin(i * 1.7)), y, true, 0.006)), 0.0026, false, 24));
  return { hood, cord };
}
// Turns a closed solid right side out.
function outward(g) {
  const p = g.attributes.position, I = g.index.array, a = V(), b = V(), c = V(); let vol = 0; for (let i = 0; i < I.length; i += 3) vol += a.fromBufferAttribute(p, I[i]).dot(b.fromBufferAttribute(p, I[i + 1]).cross(c.fromBufferAttribute(p, I[i + 2])));
  if (vol < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.computeVertexNormals(); return g;
}
// The stand-up collar of a padded jacket: two swelling rows, open at the zip.
function puffCollar() {
  const row = (lift, out, high) => { const pts = []; for (let i = 0; i <= 16; i++) { const a = lerp(0.2, Math.PI * 2 - 0.2, i / 16), back = (1 - Math.cos(a)) / 2; pts.push(V(Math.sin(a) * (0.088 + out), lerp(1.45, 1.512, back ** 0.6) + lift, 0.03 - Math.cos(a) * (lerp(0.088, 0.086, back) + out))); }
    return outward(band(pts, false, (t) => { const e = Math.min(1, Math.min(t, 1 - t) / 0.03) ** 0.5; return [high * (0.55 + 0.45 * e), 0.0145 * (0.35 + 0.65 * e)]; }, () => ['chest', 1], 72, 14)); };
  const wall = (() => { const pts = []; for (let i = 0; i <= 18; i++) { const a = lerp(0.2, Math.PI * 2 - 0.2, i / 18), back = (1 - Math.cos(a)) / 2; pts.push(V(Math.sin(a) * 0.094, lerp(1.462, 1.512, back ** 0.6), 0.03 - Math.cos(a) * lerp(0.094, 0.092, back))); } return outward(band(pts, false, (t) => { const e = Math.min(1, Math.min(t, 1 - t) / 0.03) ** 0.5; return [0.05 * (0.6 + 0.4 * e), 0.0115 * (0.35 + 0.65 * e)]; }, () => ['chest', 1], 72, 14)); })(); // what the rows are sewn to, running down inside the jacket
  return [wall, row(-0.019, 0.026, 0.024), row(0.0135, 0.016, 0.021), row(0.043, 0.0105, 0.019)];
}
function restingHood() { // a hood folded behind that collar, gone by the time it reaches the shoulders' front
  const pts = []; for (let i = 0; i <= 14; i++) { const a = lerp(0.95, Math.PI * 2 - 0.95, i / 14), back = (1 - Math.cos(a)) / 2; pts.push(V(Math.sin(a) * lerp(0.115, 0.13, back), lerp(1.466, 1.5, back ** 0.6), 0.034 - Math.cos(a) * lerp(0.1, 0.143, back))); }
  return outward(band(pts, false, (t) => { const b = Math.sin(t * Math.PI) ** 0.8, w = 1 + 0.07 * Math.sin(t * 34) + 0.05 * Math.sin(t * 13 + 1); return [lerp(0.01, 0.041, b) * w, lerp(0.008, 0.043, b) * w]; }, () => ['chest', 1], 72, 16));
}
// A thick jersey hood fallen open behind the neck: an outer fold that stands off the shoulders, and the mouth of the hood inside it.
function openHood() {
  const ring = (inset, lift, w, d) => { const pts = []; for (let i = 0; i <= 20; i++) { const a = lerp(0.52, Math.PI * 2 - 0.52, i / 20), back = (1 - Math.cos(a)) / 2, b = back ** 0.8; pts.push(V(Math.sin(a) * (lerp(0.1, 0.136, Math.sin(Math.min(Math.PI, back * Math.PI)) ) - inset), lerp(1.412, 1.522, back ** 0.55) + lift, 0.03 - Math.cos(a) * (lerp(0.118, 0.142, b) - inset))); }
    return outward(band(pts, false, (t) => { const s = Math.sin(t * Math.PI) ** 0.55, k = 1 + 0.05 * Math.sin(t * 27 + 1) + 0.04 * Math.sin(t * 11); return [lerp(0.02, w, s) * k, lerp(0.007, d, s) * k]; }, () => ['chest', 1], 84, 16)); };
  return [ring(0, 0, 0.05, 0.021), ring(0.03, -0.012, 0.036, 0.016)];
}
// A chain resting on the shirt: high at the back of the neck, dipping `drop` below the collar in front.
// How far a garment reaches from a point inside the chest, along each direction: its outermost layer.
const HEART = V(0, 1.36, 0.02);
const reach = (cut) => once('reach' + cut, () => { const T = []; for (const g of [mesh(cut, 'body'), mesh(cut, 'armR'), mesh(cut, 'armL'), mesh('base', 'collar_' + cut)]) { const p = g.attributes.position, I = g.index.array, P = (i) => V().fromBufferAttribute(p, i).sub(HEART); for (let i = 0; i < I.length; i += 3) { const a = P(I[i]); if (a.y > -0.24 && Math.abs(a.x) < 0.2) T.push([a, P(I[i + 1]), P(I[i + 2])]); } }
  const ray = new THREE.Ray(V()), hit = V(); return (dir) => { ray.direction.copy(dir); let far = 0; for (const [a, b, c] of T) if (a.dot(dir) > 0 && ray.intersectTriangle(a, b, c, false, hit)) far = Math.max(far, hit.length()); return far; }; });
// A chain lies round the neck and falls to its lowest point in front, `off` above whatever the shirt does under it.
const necklace = (S, drop, wide = 0.074, cut = 'tee', off = 0.004) => {
  const N = 72, ways = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2, f = Math.max(0, -Math.sin(a)), x = Math.cos(a) * wide * (1 - 0.06 * Math.max(0, Math.sin(a))), y = 1.497 + 0.006 * Math.max(0, Math.sin(a)) - f ** 1.5 * drop, back = 0.03 + Math.sin(a) * 0.064; return V(x, y, f > 0.12 ? lerp(back, S.face(x, y, true, off).z, smoothstep(f, 0.12, 0.45)) : back).sub(HEART).normalize(); });
  const far = reach(cut), floor = ways.map((d, i) => far(d) + off); let R = [...floor]; for (let k = 0; k < 10; k++) R = R.map((v, i) => Math.max(floor[i], (R[(i + 1) % N] + R[(i + N - 1) % N] + v * 2) / 4)); return ways.map((d, i) => d.multiplyScalar(R[i]).add(HEART));
};

function bootGeometries(k) {
  const x = J['foot' + k].x, w = ['foot' + k, 1], up = V(0, 1, 0);
  const keys = [[-0.205, 0.024, 0.016, 0.022], [-0.19, 0.036, 0.024, 0.027], [-0.13, 0.044, 0.032, 0.034], [-0.06, 0.04, 0.045, 0.05], [0, 0.038, 0.058, 0.07], [0.045, 0.036, 0.055, 0.072], [0.062, 0.022, 0.035, 0.07]];
  const foot = loft((t) => { const z = lerp(-0.205, 0.062, t), [a, b, y] = sample(keys, z); return { c: V(x, y + 0.004, z), rx: a, rz: b, x: X, z: up, w }; }, 28, 24, [1, 1], [true, true], 2.5);
  const shaft = loft(vertical([[0.07, 0.044, 0.052, 0.012, x], [0.14, 0.042, 0.047, 0.006, x], [0.23, 0.048, 0.052, 0, x]], 0.07, 0.23, (y) => { const q = smoothstep(y, 0.08, 0.17); return ['foot' + k, 1 - q, 'shin' + k, q]; }), 10, 24);
  const heel = loft((t) => ({ c: V(x, lerp(0.001, 0.05, t), 0.036), rx: 0.034, rz: 0.028, x: X, z: Z, w }), 1, 20, [1, 1], [true, true], 4);
  return [foot, shaft, heel];
}
// Low sheepskin boots: a round toe, a soft shaft with the wool showing at the top, and a flat thick sole.
function sheepskinGeometries(k) {
  const x = J['foot' + k].x, w = ['foot' + k, 1], up = V(0, 1, 0), keys = [[-0.2, 0.02, 0.014, 0.034], [-0.192, 0.038, 0.027, 0.041], [-0.165, 0.05, 0.035, 0.049], [-0.11, 0.052, 0.041, 0.056], [-0.05, 0.048, 0.053, 0.068], [0.01, 0.045, 0.06, 0.076], [0.05, 0.042, 0.055, 0.073], [0.07, 0.024, 0.036, 0.062]];
  const foot = loft((t) => { const z = lerp(-0.2, 0.07, t), [a, b, y] = sample(keys, z); return { c: V(x, y, z), rx: a, rz: b, x: X, z: up, w }; }, 30, 28, [1, 1], [true, true], 2.3);
  const wave = (y) => 0.0022 * Math.sin(y * 210) + 0.0015 * Math.sin(y * 95 + 1), shaft = loft(vertical([[0.055, 0.05, 0.057, 0.014, x], [0.11, 0.05, 0.056, 0.012, x], [0.16, 0.055, 0.061, 0.008, x], [0.205, 0.058, 0.064, 0.006, x]].map(([y, a, b, z, q]) => [y, a + wave(y), b + wave(y), z, q]), 0.055, 0.205, (y) => { const q = smoothstep(y, 0.08, 0.18); return ['foot' + k, 1 - q, 'shin' + k, q]; }), 18, 32);
  const wool = loft((t) => { const a = t * Math.PI, r = 0.0045 * Math.cos(a) - 0.002; return { c: V(x, 0.205 + 0.007 * Math.sin(a), 0.006), rx: 0.057 + r, rz: 0.063 + r, x: X, z: Z, w: ['shin' + k, 1] }; }, 6, 40);
  const outline = [[-0.206, 0.012], [-0.2, 0.03], [-0.18, 0.046], [-0.14, 0.055], [-0.09, 0.054], [-0.03, 0.048], [0.03, 0.046], [0.06, 0.038], [0.076, 0.016]], slab = new THREE.Shape(); outline.forEach(([z, r], i) => slab[i ? 'lineTo' : 'moveTo'](r, -z)); [...outline].reverse().forEach(([z, r]) => slab.lineTo(-r, -z)); slab.closePath();
  const sole = new THREE.ExtrudeGeometry(new THREE.Shape(new THREE.SplineCurve(slab.getPoints()).getPoints(60)), { depth: 0.014, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 }); sole.rotateX(-Math.PI / 2); sole.translate(x, 0.0035, 0); const n = sole.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = IDX['foot' + k]; sw[i * 4] = 1; } sole.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); sole.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return [foot, shaft, wool, sole];
}
// The same boot cut off at the ankle: a closed clog with a padded rim.
function clogGeometries(k) {
  const [foot, , , sole] = sheepskinGeometries(k), x = J['foot' + k].x, w = ['foot' + k, 1], rim = loft((t) => { const a = t * Math.PI, r = 0.007 * Math.cos(a); return { c: V(x, 0.082 + 0.008 * Math.sin(a), 0.014), rx: 0.05 + r, rz: 0.058 + r, x: X, z: Z, w }; }, 8, 40), body = loft((t) => ({ c: V(x, lerp(0.04, 0.084, t), 0.014), rx: 0.0565 - 0.002 * t, rz: 0.0645 - 0.002 * t, x: X, z: Z, w }), 3, 36);
  return [foot, body, rim, sole];
}
// Knee-high leather boots with a square toe, a stacked heel and creases at the ankle.
function kneeGeometries(k) {
  const x = J['foot' + k].x, w = ['foot' + k, 1], up = V(0, 1, 0), keys = [[-0.212, 0.026, 0.016, 0.026], [-0.2, 0.036, 0.022, 0.03], [-0.15, 0.045, 0.03, 0.036], [-0.09, 0.044, 0.043, 0.052], [-0.03, 0.04, 0.056, 0.07], [0.03, 0.038, 0.06, 0.078], [0.062, 0.024, 0.045, 0.072]];
  const foot = loft((t) => { const z = lerp(-0.212, 0.062, t), [a, b, y] = sample(keys, z); return { c: V(x, y + 0.004, z), rx: a, rz: b, x: X, z: up, w }; }, 30, 28, [1, 1], [true, true], 3.2);
  const crease = (y) => (0.0022 * Math.sin(y * 92 + 1.4) + 0.0011 * Math.sin(y * 171 + 0.6)) * smoothstep(y, 0.08, 0.13) * (1 - 0.92 * smoothstep(y, 0.17, 0.27)), keyed = [[0.07, 0.043, 0.052, 0.012, x], [0.13, 0.043, 0.049, 0.008, x], [0.22, 0.05, 0.055, 0.008, x], [0.32, 0.059, 0.066, 0.016, x], [0.41, 0.058, 0.063, 0.01, x], [0.455, 0.063, 0.067, 0.004, x]];
  const shaft = loft((t) => { const y = lerp(0.07, 0.455, t), i = Math.max(0, keyed.findIndex((q) => q[0] >= y) - 1), a = keyed[i], b = keyed[Math.min(keyed.length - 1, i + 1)], q = Math.min(1, Math.max(0, (y - a[0]) / Math.max(1e-6, b[0] - a[0]))), s = q * q * (3 - 2 * q), v = (n) => lerp(a[n], b[n], s), m = smoothstep(y, 0.08, 0.17); return { c: V(x, y, v(3)), rx: v(1) + crease(y), rz: v(2) + crease(y + 0.01), x: X, z: Z, w: ['foot' + k, 1 - m, 'shin' + k, m] }; }, 44, 36);
  const heel = loft((t) => ({ c: V(x, lerp(0.001, 0.05, t), 0.036), rx: lerp(0.033, 0.037, t), rz: lerp(0.027, 0.032, t), x: X, z: Z, w }), 1, 20, [1, 1], [true, true], 4), sole = loft((t) => { const z = lerp(-0.214, 0.01, t), [a, , y] = sample(keys, z); return { c: V(x, lerp(0.006, 0.03, smoothstep(z, -0.09, 0)), z), rx: a + 0.003, rz: 0.005, x: X, z: up, w }; }, 20, 16, [1, 1], [true, true], 4);
  return [foot, shaft, heel, sole];
}
// A padded jacket: the baked folds are relaxed away, then every row of quilting swells between its stitch lines.
// Rows run round the body by height and round each sleeve by its length.
const relaxed = (geo, key, turns = 34) => once('relax' + key, () => {
  const p = geo.attributes.position, n = p.count, id = new Uint32Array(n), seen = new Map(), at = []; for (let i = 0; i < n; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => Math.round(q * 8000)).join(); let u = seen.get(k); if (u === undefined) { seen.set(k, u = at.length); at.push(V(p.getX(i), p.getY(i), p.getZ(i))); } id[i] = u; }
  const near = at.map(() => new Set()), sides = new Map(), I = geo.index.array; for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const a = id[I[i + k]], b = id[I[i + (k + 1) % 3]]; if (a === b) continue; near[a].add(b); near[b].add(a); const e = a < b ? a * 1e6 + b : b * 1e6 + a; sides.set(e, (sides.get(e) ?? 0) + 1); }
  const still = new Uint8Array(at.length); for (const [e, c] of sides) if (c < 2) { still[Math.floor(e / 1e6)] = 1; still[e % 1e6] = 1; }
  let now = at; for (let t = 0; t < turns; t++) { const f = t % 2 ? -0.42 : 0.44, next = now.map((v, i) => { if (still[i] || !near[i].size) return v; const m = V(); for (const k of near[i]) m.add(now[k]); return v.clone().lerp(m.divideScalar(near[i].size), f); }); now = next; }
  const g = geo.clone(), q = new Float32Array(n * 3); for (let i = 0; i < n; i++) now[id[i]].toArray(q, i * 3); g.setAttribute('position', new THREE.BufferAttribute(q, 3)); return g;
});
const puffed = (geo, key, sleeve, open, trim) => once('puff' + key + !!open + !!trim, () => {
  const src = relaxed(geo, key), g = src.clone(), s = src.attributes.position, n = s.count, out = new Float32Array(n * 3), step = TX.QUILT, k = sleeve && [J['arm' + sleeve], J['fore' + sleeve], J['hand' + sleeve]], up = k && k[0].distanceTo(k[1]);
  const uses = new Map(), J3 = src.index.array, k0 = (i) => `${Math.round(s.getX(i) * 8000)},${Math.round(s.getY(i) * 8000)},${Math.round(s.getZ(i) * 8000)}`, rim = []; for (let i = 0; i < J3.length; i += 3) for (let q = 0; q < 3; q++) { const a = k0(J3[i + q]), b = k0(J3[i + (q + 1) % 3]), e = a < b ? a + b : b + a; uses.has(e) ? uses.get(e).c++ : uses.set(e, { c: 1, i: J3[i + q] }); } for (const u of uses.values()) if (u.c < 2) rim.push(V(s.getX(u.i), s.getY(u.i), s.getZ(u.i)));
  for (let i = 0; i < n; i++) {
    const v = V(s.getX(i), s.getY(i), s.getZ(i)); let row, away, edge, off = 1; for (const q of rim) off = Math.min(off, q.distanceToSquared(v)); off = Math.sqrt(off);
    if (k) { const seg = (a, b) => { const d = b.clone().sub(a), t = THREE.MathUtils.clamp(v.clone().sub(a).dot(d) / d.lengthSq(), -0.4, 1.4), c = a.clone().addScaledVector(d, t); return { c, t, len: d.length(), off: v.distanceTo(c) }; }, A = seg(k[0], k[1]), B = seg(k[1], k[2]), w = smoothstep(A.t - (B.t > 0 ? -B.t : 0), 0.8, 1.2); row = lerp(A.t * A.len, up + B.t * B.len, w); const mid = A.c.lerp(B.c, w), r = v.distanceTo(mid); away = v.clone().sub(mid).normalize(); if (trim) v.addScaledVector(away, Math.max(Math.min(r, 0.038), r * (1 - 0.34 * smoothstep(row, 0.12, 0.34))) - r); /* a hand on a long gun: the forearm is drawn in, so it doesn't fill the view */ edge = smoothstep(row, 0, 0.04) * (1 - smoothstep(row, 0.41, 0.47)); }
    else { row = 1.5 - v.y; away = V(v.x * 0.8, 0, v.z - 0.03).normalize(); edge = smoothstep(1.47 - v.y, 0, 0.05) * smoothstep(v.y, 0.9, 0.98) * (v.z > 0.03 ? 1 : smoothstep(Math.abs(v.x), open ? 0.055 : 0.012, open ? 0.1 : 0.034)); }
    const a = Math.abs(Math.sin((row / step) * Math.PI)); v.addScaledVector(away, 0.0165 * (trim ? 1 - 0.45 * smoothstep(row, 0.12, 0.34) : 1) * a ** 0.55 * edge * smoothstep(off, 0.004, 0.05)); v.toArray(out, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  // normals from the new shape, shared where the cloth's pieces meet
  const sum = new Map(), I = g.index.array, key3 = (i) => `${Math.round(out[i * 3] * 8000)},${Math.round(out[i * 3 + 1] * 8000)},${Math.round(out[i * 3 + 2] * 8000)}`, ids = Array.from({ length: n }, (_, i) => key3(i)), P3 = (i) => V(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]);
  for (let i = 0; i < I.length; i += 3) { const a = P3(I[i]), f = P3(I[i + 1]).sub(a).cross(P3(I[i + 2]).sub(a)); for (let q = 0; q < 3; q++) { const m = ids[I[i + q]]; sum.has(m) ? sum.get(m).add(f) : sum.set(m, f.clone()); } }
  const nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) (sum.get(ids[i]) ?? V(0, 1, 0)).clone().normalize().toArray(nor, i * 3); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
});
// A slimmer leg: every ring of the cloth drawn in towards its own middle, below the hips.
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const slimmer = (geo, key, s, tuck, foot) => once('slim' + key + s + tuck, () => { const g = geo.clone(), p = g.attributes.position = geo.attributes.position.clone(), H = 60, box = Array.from({ length: H }, () => [9, -9, 9, -9]), row = (y) => Math.max(0, Math.min(H - 1, Math.floor(y / 0.02)));
  for (let i = 0; i < p.count; i++) { const b = box[row(p.getY(i))], x = p.getX(i), z = p.getZ(i); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], z); }
  const mid = (y, a) => { let sum = 0, n = 0; for (let k = -2; k <= 2; k++) { const b = box[Math.max(0, Math.min(H - 1, row(y) + k))]; if (b[0] < 9) { sum += (b[a] + b[a + 1]) / 2; n++; } } return sum / Math.max(1, n); }, soft = (y, a) => { const f = y / 0.02 - Math.floor(y / 0.02); return lerp(mid(y, a), mid(y + 0.02, a), f); };
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - (1 - s) * (1 - smoothstep(y, 0.58, 0.9)) * (0.82 + 0.18 * smoothstep(y, 0.1, 0.4)); const x = soft(y, 0), z = soft(y, 2); let dx = (p.getX(i) - x) * k, dz = (p.getZ(i) - z) * k, cx = x, cz = z;
    if (tuck) { const a = Math.atan2(dz, dx), r = Math.hypot(dx, dz), stack = smoothstep(y, tuck - 0.01, tuck + 0.04) * (1 - smoothstep(y, tuck + 0.13, tuck + 0.31)), into = 1 - smoothstep(y, tuck - 0.025, tuck + 0.025), R = lerp(r * (1 + stack * (0.055 * Math.sin(y * 104 + Math.sin(a) * 2.6 + Math.sin(a * 2 + 1) * 1.6) - 0.1 * (1 - smoothstep(y, tuck + 0.05, tuck + 0.29)))), Math.min(r, tuck > 0.3 ? 0.04 : 0.046), into); dx = Math.cos(a) * R; dz = Math.sin(a) * R; const lean = 1 - smoothstep(y, tuck - 0.01, tuck > 0.3 ? 0.9 : tuck + 0.21), line = lerp(foot.x, Math.sign(foot.x) * 0.088, clamp01((y - tuck) / (0.86 - tuck))); cx = lerp(lerp(x, line, 1 - smoothstep(y, 0.7, 0.88)), foot.x, lean * 0.35); cz = lerp(z, 0.006, lean); } // gathered in folds above the boot, then down inside it
    p.setX(i, cx + dx); p.setZ(i, cz + dz); }
  if (tuck) { const I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) if (Math.max(p.getY(I[i]), p.getY(I[i + 1]), p.getY(I[i + 2])) > tuck - 0.05) keep.push(I[i], I[i + 1], I[i + 2]); g.setIndex(keep); }
  if (tuck) { g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3)); g.computeVertexNormals(); const n = g.attributes.normal, seam = new Map(); for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 5e3)).join(); (seam.get(q) ?? seam.set(q, []).get(q)).push(i); } for (const s of seam.values()) if (s.length > 1) { const m = V(); for (const i of s) m.add(V(n.getX(i), n.getY(i), n.getZ(i))); m.normalize(); for (const i of s) n.setXYZ(i, m.x, m.y, m.z); } }
  return g; });
const knee = (y) => 0.02 * smoothstep(y, 0.16, 0.5) * (1 - smoothstep(y, 0.6, 0.86)); // the standing leg is straighter than the one the cloth was draped on
// Trousers sit inside a shirt that hangs over them.
const inside = (geo, key, y0) => once(key, () => { const g = geo.clone(), p = g.attributes.position = geo.attributes.position.clone(); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - (key.startsWith('sweats') ? 0.21 : 0.13) * smoothstep(y, y0, y0 + 0.09); p.setX(i, p.getX(i) * k); p.setZ(i, 0.035 + (p.getZ(i) - 0.035) * k + knee(y)); } return g; });
// A closer cut: the body of a shirt drawn in towards the spine below the chest, and each sleeve towards the arm inside it. `tucked` runs the hem down inside the waistband.
const INNER = 0.86; // how much closer a shirt lies under an open jacket
const close = (y, k) => lerp(k, 1, smoothstep(y, 1.2, 1.44)), WAIST = 0.968;
const tight = (S0, k) => ({ ...S0, face: (x, y, f, off) => { const q = close(y, k), v = S0.face(x / q, y, f, off); return V(v.x * q, v.y, 0.03 + (v.z - 0.03) * q); }, reach: (x, y) => S0.reach(x, y) * close(y, k), at: (a, y, off) => { const q = close(y, k), v = S0.at(a, y, off); return V(v.x * q, v.y, 0.03 + (v.z - 0.03) * q); } });
const tailored = (geo, key, k, belt) => once('close' + key + k + !!belt, () => { const g = geo.clone(), p = g.attributes.position = geo.attributes.position.clone(); for (let i = 0; i < p.count; i++) { const y = p.getY(i), q = close(y, k); let x = p.getX(i) * q, z = 0.03 + (p.getZ(i) - 0.03) * q; if (belt) { const w = 1 - smoothstep(y, WAIST + 0.012, WAIST + 0.12), e = belt.on(belt.angle(x, z), y < WAIST + 0.01 ? -0.009 : 0.011 * Math.exp(-(((y - WAIST - 0.036) / 0.022) ** 2)) - 0.004); x = lerp(x, e.x, w); z = lerp(z, e.z, w); } p.setX(i, x); p.setZ(i, z); } if (belt) { const I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) if (Math.max(p.getY(I[i]), p.getY(I[i + 1]), p.getY(I[i + 2])) > WAIST - 0.025) keep.push(I[i], I[i + 1], I[i + 2]); g.setIndex(keep); } return g; }); // over the belt the cloth blouses a little
const fitted = (geo, key, k, side, body, bk, tucked) => once('sleeve' + key + k + bk + !!tucked, () => { // the armhole goes where the body's cloth goes, so the seam stays shut
  const g = geo.clone(), src = geo.attributes.position, p = g.attributes.position = src.clone(), a = J['arm' + side], f = J['fore' + side], h = J['hand' + side], v = V(), near = (A, B) => { const d = B.clone().sub(A), t = v.clone().sub(A).dot(d) / d.lengthSq(); return [t, A.clone().addScaledVector(d, t)]; };
  const id = (q, i) => `${Math.round(q.getX(i) * 4000)},${Math.round(q.getY(i) * 4000)},${Math.round(q.getZ(i) * 4000)}`, was = body.attributes.position, seen = new Set(), seam = []; for (let i = 0; i < was.count; i++) if (Math.abs(was.getX(i)) > 0.1 && was.getY(i) > 1.1) seen.add(id(was, i)); for (let i = 0; i < src.count; i++) if (seen.has(id(src, i))) seam.push(V().fromBufferAttribute(src, i));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let far = 1; for (const s of seam) far = Math.min(far, s.distanceToSquared(v)); const free = smoothstep(Math.sqrt(far), 0, 0.09), bq = close(v.y, bk), as = V(v.x * bq, v.y, 0.03 + (v.z - 0.03) * bq), [t, c] = near(a, f), [, e] = near(f, h), m = c.lerp(e, smoothstep(t, 0.85, 1.15)), r = v.distanceTo(m), R = Math.max(Math.min(r, 0.036), r * k); v.sub(m).multiplyScalar(R / Math.max(1e-6, r)).add(m); as.lerp(v, free); p.setXYZ(i, as.x, as.y, as.z); } return g; });
// Collarbones and nape from the body, tucked in under the collar's seam and cut off where the cloth hides them.
const throat = (cut) => once('throat' + cut, () => {
  const g = mesh('base', 'neck').clone(), p = g.attributes.position = g.attributes.position.clone(), N = g.attributes.normal, I = g.index.array, c = mesh('base', 'collar_' + cut).attributes, rim = [], low = ['tee', 'knit'].includes(cut), at = (x, z) => Math.atan2(z - 0.03, x);
  for (let i = 0; i < c.position.count; i++) if (Math.abs(c.uv.getY(i) - 0.2) < 0.04) { const x = c.position.getX(i), z = c.position.getZ(i), r = Math.hypot(x, z - 0.03); for (const w of [-1, 0, 1]) rim.push([at(x, z) + w * Math.PI * 2, r]); } // where the collar is sewn on
  rim.sort((a, b) => a[0] - b[0]);
  const seam = (x, z) => { const q = at(x, z); let k = 0; while (rim[k + 1][0] < q) k++; return lerp(rim[k][1], rim[k + 1][1], (q - rim[k][0]) / Math.max(1e-6, rim[k + 1][0] - rim[k][0])); }, past = new Float32Array(p.count), keep = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const y = p.getY(i), up = smoothstep(y, 1.522, 1.55); past[i] = y > 1.55 ? -1 : Math.hypot(x, z - 0.03) - seam(x, z) - up * 0.03; const d = -0.02 * (low ? smoothstep(past[i], -0.03, 0.004) : smoothstep(past[i], -0.042, -0.016)); p.setXYZ(i, x + N.getX(i) * d, p.getY(i) + N.getY(i) * d, z + N.getZ(i) * d); }
  const M = g.attributes.normal = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), n = V(N.getX(i), N.getY(i), N.getZ(i)).normalize(), k = smoothstep(y, 1.5, 1.525) * (1 - smoothstep(z, 0.012, 0.06)); n.lerp(V(p.getX(i), 0.004, z - 0.004).normalize(), k).normalize(); M.setXYZ(i, n.x, n.y, n.z); } // meets the front of the neck without a line
  for (let i = 0; i < I.length; i += 3) if (Math.min(past[I[i]], past[I[i + 1]], past[I[i + 2]]) < (low ? -0.002 : -0.006)) keep.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(keep); return g;
});
// A crew neck: the ribbed band lies over on the shoulders instead of standing up the neck.
const crewed = (cut) => once('crewed' + cut, () => {
  const g = mesh('base', 'collar_' + cut).clone(), p = g.attributes.position = g.attributes.position.clone(), u = g.attributes.uv, foot = new Map(), key = (i) => Math.round(u.getX(i) * 400);
  for (let i = 0; i < p.count; i++) if (u.getY(i) < 0.02) foot.set(key(i), [p.getX(i), p.getY(i), p.getZ(i)]);
  for (let i = 0; i < p.count; i++) { const f = foot.get(key(i)); if (!f) continue; const v = u.getY(i), k = 1 - 0.42 * smoothstep(v, 0, 0.5); p.setXYZ(i, lerp(f[0], p.getX(i), k), lerp(f[1], p.getY(i), k), lerp(f[2], p.getZ(i), k)); }
  g.deleteAttribute('normal'); g.computeVertexNormals(); return g;
});
// `slim`: a closed collar hides the slope of the neck, which would otherwise come through it.
// The two long muscles from behind the ears to the notch between the collarbones, the hollow beside them and the voice box.
const sinew = (x, y, z) => { const a = Math.atan2(Math.abs(x), 0.004 - z), t = smoothstep(y, 1.476, 1.59), c = lerp(0.2, 1.75, t), b = Math.exp(-(((a - c) / 0.24) ** 2)), up = smoothstep(y, 1.468, 1.49) * (1 - smoothstep(y, 1.575, 1.605)); return up * (0.0027 * b - 0.0019 * Math.exp(-(((a - c + 0.42) / 0.26) ** 2)) * smoothstep(a, 0.05, 0.3) - 0.0015 * Math.exp(-(((a - c - 0.45) / 0.25) ** 2))) + 0.0021 * Math.exp(-((a / 0.26) ** 2) - (((y - 1.551) / 0.0105) ** 2)) - 0.004 * Math.exp(-((a / 0.22) ** 2) - (((y - 1.482) / 0.011) ** 2)); };
const weld = (g) => { const p = g.attributes.position, n = g.attributes.normal, m = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 5e4)).join(); (m.get(k) ?? m.set(k, []).get(k)).push(i); } for (const I of m.values()) if (I.length > 1) { const s = V(); for (const i of I) s.add(V().fromBufferAttribute(n, i)); s.normalize(); for (const i of I) n.setXYZ(i, s.x, s.y, s.z); } };
const windpipe = (slim) => once('windpipe' + slim, () => { const g = loft(vertical([...(slim ? [[1.474, 0.052, 0.043, 0.004], [1.5, 0.053, 0.048, 0.004], [1.515, 0.0555, 0.0525, 0.004]] : [[1.474, 0.079, 0.049, 0.013], [1.486, 0.074, 0.05, 0.0125], [1.5, 0.069, 0.0525, 0.0115], [1.515, 0.065, 0.0545, 0.009]]), [1.53, 0.0605, 0.0552, 0.0055], [1.55, 0.057, 0.0545, 0.003], [1.575, 0.055, 0.0535, 0.003], [1.62, 0.054, 0.052, 0.004]], 1.474, 1.62, (y) => { const q = smoothstep(y, 1.5, 1.575); return y < 1.5 ? ['chest', 1 - smoothstep(y, 1.478, 1.5), 'neck', smoothstep(y, 1.478, 1.5)] : ['neck', 1 - q, 'head', q]; }), 30, 60, [1, 1], [false, false]), p = g.attributes.position, n = g.attributes.normal, D = []; 
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = sinew(x, y, z), r = V(x, 0, z - 0.004).normalize(); D.push([x + r.x * h, y, z + r.z * h]); }
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...D[i]); g.computeVertexNormals(); weld(g);
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = smoothstep(z, 0.008, 0.05); if (k > 0) { p.setZ(i, z - 0.016 * k); p.setX(i, p.getX(i) * (1 - 0.12 * k)); } } return g; }); // it only shapes the front, so its back stays inside the neck
const bare = (k) => once('bare' + k, () => {
  const g = mesh('base', 'arm' + k), h = handShape(k, 'rest'), p = g.attributes.position, q = h.attributes.position;
  for (let i = 0; i < p.count; i++) for (let j = 0; j < q.count; j++) if (Math.abs(p.getX(i) - q.getX(j)) + Math.abs(p.getY(i) - q.getY(j)) + Math.abs(p.getZ(i) - q.getZ(j)) < 0.0006) { for (const n of ['skinIndex', 'skinWeight', 'normal']) { const a = g.attributes[n], b = h.attributes[n]; for (let m = 0; m < a.itemSize; m++) a.setComponent(i, m, b.getComponent(j, m)); } break; }
  const I = g.index.array, t = g.attributes.uv, keep = []; for (let i = 0; i < I.length; i += 3) if (Math.max(t.getY(I[i]), t.getY(I[i + 1]), t.getY(I[i + 2])) < 0.8) keep.push(I[i], I[i + 1], I[i + 2]); // the sleeve hides the rest
  const f = J['fore' + k], o = J['arm' + k], ax = f.clone().sub(o).normalize(), v = V(), side = V(0, 0, 1).cross(ax).normalize(), out = ax.clone().cross(side), B = 16, end = new Float32Array(B).fill(-1), where = (p) => { const d = p.clone().sub(o), s = d.dot(ax); return [s, (Math.atan2(d.dot(out), d.dot(side)) / (Math.PI * 2) + 1.5) * B]; };
  const e = mesh('tee', 'arm' + k).attributes.position; for (let i = 0; i < e.count; i++) { const [s, a] = where(v.fromBufferAttribute(e, i)); for (const j of [0, 1]) { const q = (Math.floor(a) + j) % B; end[q] = Math.max(end[q], s); } } // how far down the arm a short sleeve reaches, all the way round
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const [s, a] = where(v), q = Math.floor(a), hem = lerp(end[q % B], end[(q + 1) % B], a - q), w = 0.27 * smoothstep(hem - s, -0.006, 0.014); if (!w) continue; v.lerp(o.clone().addScaledVector(ax, s), w); p.setXYZ(i, v.x, v.y, v.z); } // slimmer where a sleeve covers it
  g.userData.near = I.slice(0, g.userData.wrist); g.setIndex(keep); return g;
});
const wrist = (k) => once('wrist' + k, () => { const g = bare(k).clone(); g.setIndex(new THREE.BufferAttribute(bare(k).userData.near, 1)); const p = g.attributes.position = g.attributes.position.clone(), t = g.attributes.uv, a = J['fore' + k], d = J['hand' + k].clone().sub(a).normalize(), v = V(); for (let i = 0; i < p.count; i++) { const q = 0.35 * smoothstep(t.getY(i), 0.13, 0.2); v.fromBufferAttribute(p, i); const c = a.clone().addScaledVector(d, v.clone().sub(a).dot(d)); v.lerp(c, q); p.setXYZ(i, v.x, v.y, v.z); } return g; }); // all a long sleeve leaves showing

const pile = (top) => { const m = std({ map: TX.clothTexture(top), roughness: 1, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; m.customProgramCacheKey = () => 'pile'; return m; }; // both sides lit as the outside of the pile
// Short pointed tufts standing off a garment, leaning down with the nap. Each keeps the cloth's own place in the pattern.
function tufts(src, n, all = false, long = 1, fluffy = false) {
  const p = src.attributes.position, N = src.attributes.normal, uv = src.attributes.uv, si = src.attributes.skinIndex, sw = src.attributes.skinWeight, I = src.index.array, pos = [], nor = [], tex = [], bi = [], bw = [], idx = [], a = V(), b = V(), c = V(), m = V(); let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const area = [0]; for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(p, I[i]); b.fromBufferAttribute(p, I[i + 1]); c.fromBufferAttribute(p, I[i + 2]); area.push(area.at(-1) + b.sub(a).cross(c.sub(a)).length()); }
  for (let k = 0; k < n; k++) {
    const want = r() * area.at(-1); let lo = 0, hi = area.length - 1; while (hi - lo > 1) { const q = (lo + hi) >> 1; area[q] < want ? (lo = q) : (hi = q); } const i = I[lo * 3 + Math.floor(r() * 3)]; if (!all && part2(p, i)) continue;
    a.fromBufferAttribute(p, i); m.fromBufferAttribute(N, i).normalize(); const side = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(m).normalize(), L = (0.015 + r() * 0.012) * long, w = (0.0017 + r() * 0.0012) * (fluffy ? 0.62 : 0.6 + 0.4 * long); a.addScaledVector(side, (r() - 0.5) * 0.02); const fly = V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(L * 0.75), q0 = pos.length / 3, tip = fluffy ? a.clone().addScaledVector(m, L * 0.95).add(fly).add(V(0, -L * 0.3, 0)) : a.clone().addScaledVector(m, L * (long > 1 ? 0.8 : 0.42)).add(V((r() - 0.5) * 0.008 * long, -L * 0.9, 0)), mid = fluffy ? a.clone().addScaledVector(m, L * 0.55).addScaledVector(fly, 0.35) : a.clone().addScaledVector(m, L * 0.36).add(V(0, -L * 0.35, 0)), dye = fluffy ? [uv.getX(i) + (r() - 0.5) * 0.12, uv.getY(i) + (r() - 0.5) * 0.05] : null;
    for (const [v, u] of [[a.clone().addScaledVector(side, -w), 0], [a.clone().addScaledVector(side, w), 0], [mid.clone().addScaledVector(side, -w * 0.8), 1], [mid.clone().addScaledVector(side, w * 0.8), 1], [tip, 2]]) { pos.push(v.x, v.y, v.z); nor.push(m.x, m.y, m.z); tex.push(dye ? dye[0] : uv.getX(i) + u * 0.002, dye ? dye[1] : uv.getY(i) - u * 0.004); for (let j = 0; j < 4; j++) { bi.push(si.getComponent(i, j)); bw.push(sw.getComponent(i, j)); } }
    idx.push(q0, q0 + 1, q0 + 2, q0 + 1, q0 + 3, q0 + 2, q0 + 2, q0 + 3, q0 + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bi), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bw, 4)); g.setIndex(idx); g.userData.light = true; return g;
}
const part2 = (p, i) => p.getZ(i) < -0.02 && Math.abs(p.getX(i)) < 0.092 && p.getY(i) > 0.8; // none on the open front
// A shirt collar turned down over its own stand: wide points at the front, resting on the cloth below it.
function foldedCollar(cut, big = 1, closed = false) {
  const src = ['body', 'armR', 'armL'].map((n) => mesh(cut, n).attributes).flatMap((a) => Array.from({ length: a.position.count }, (_, i) => [V().fromBufferAttribute(a.position, i), V(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i))])).filter(([p]) => p.y > 1.3 && Math.abs(p.x) < 0.2);
  const rest = (p, off) => { const c = V(), n = V(); let sum = 0; for (const [q, m] of src) { const w = Math.exp(-q.distanceToSquared(p) / 0.0004); if (w < 1e-4) continue; c.addScaledVector(q, w); n.addScaledVector(m, w); sum += w; } if (sum < 1e-3) return p; c.divideScalar(sum); n.normalize(); return p.clone().addScaledVector(n, c.sub(p).dot(n) + off); };
  const c = mesh('base', 'collar_' + cut).attributes.position, N = 60, rim = Array.from({ length: N }, () => V(0, -9, 0)), angle = (x, z) => Math.atan2(x, z - 0.03); // 0 at the nape
  for (let i = 0; i < c.count; i++) { const k = Math.round((angle(c.getX(i), c.getZ(i)) / (Math.PI * 2) + 0.5) * N) % N; if (c.getY(i) > rim[k].y) rim[k].set(c.getX(i), c.getY(i), c.getZ(i)); }
  const top = (a) => { const q = V(); let sum = 0; for (const p of rim) { if (p.y < 0) continue; let d = Math.abs(angle(p.x, p.z) - a); d = Math.min(d, Math.PI * 2 - d); const w = Math.exp(-d * d / 0.03); q.addScaledVector(p, w); sum += w; } return q.divideScalar(sum); };
  const A = 64, B = 9, end = closed ? 3.02 : 2.45, pos = [], uv = [], idx = [];
  for (let i = 0; i <= A; i++) {
    const a = lerp(-end, end, i / A), s = Math.sign(a) || 1, f = smoothstep(Math.abs(a), 1.1, end), P = top(a), r = V(Math.sin(a), 0, Math.cos(a)), go = V(r.x, -0.55, r.z).normalize().lerp(V(s * (closed ? 0.42 : 0.62), -0.95, -0.3).normalize(), f).normalize(), width = lerp(0.043, 0.074, f * f) * big;
    for (let j = 0; j <= B; j++) { const t = j / B, up = Math.sin(Math.min(1, t * 3.2) * Math.PI) * 0.004, p = P.clone().addScaledVector(go, width * Math.max(0, t - 0.08)).add(V(0, up, 0)).addScaledVector(r, 0.004 * smoothstep(t, 0, 0.15)); p.lerp(rest(p, j === B ? 0.0025 : 0.0065), smoothstep(t, 0.12, 0.5)); pos.push(p.x, p.y, p.z); uv.push((i / A) * 0.95, t * 0.5); }
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const q = i * (B + 1) + j, w = q + B + 1; idx.push(q, q + 1, w, q + 1, w + 1, w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Returns the skinned pieces, as [geometry, material, name], and the ones fixed to the chest. The names are promised to the rest of the game: see interfaces.md.
export function dress(look, fit, H) {
  const body = [], chain = [], add = (geo, mat, name = 'detail') => body.push([geo, mat, name]), pin = (geo, mat) => chain.push([geo, mat, 'chain']);
  const loose = fit.top.slim || fit.top.quilt || fit.top.zip, t = !loose && GUNS[look.gun]?.support ? { ...fit.top, slim: 0.96, slimArm: (fit.top.cut ?? '') === 'jacket' ? 0.66 : 0.78 } : fit.top, cut = t.cut ?? (t.sleeves ? (t.bulk ? 'hoodie' : 'knit') : 'tee'), long = cut !== 'tee'; let [kind, repeat] = WEAVE[cut], [ribHem, ribCuff] = RIB[cut] ?? [];
  if (['work', 'western'].includes(t.art)) ribHem = ribCuff = null;
  if (thin(t, cut)) { kind = 'jersey'; repeat = WEAVE.tee[1]; ribHem = null; }
  if (t.leather || t.art === 'varsity') { kind = 'leather'; repeat = [16, 12]; }
  const roughness = t.roughness ?? (cut === 'jacket' ? 0.5 : 0.92), fuzz = cut === 'jacket' || t.leather || t.art === 'varsity' ? 0.12 : 0.6, depth = t.roughness < 0.6 ? 0.25 : 0.55;
  const S0 = shell(cut + '/body', 'base/collar_' + cut, 'base/neck'), S = t.slim ? tight(S0, t.slim) : S0, under = [mesh(cut, 'body')], P = mesh(cut, 'body').attributes.position;
  const over = (x) => { let y = 0; for (let i = 0; i < P.count; i++) if (Math.abs(P.getX(i) - x) < 0.015 && Math.abs(P.getZ(i) - 0.03) < 0.03) y = Math.max(y, P.getY(i)); return y; };
  const T0 = once('top' + cut, () => { const v = mesh(cut, 'body').attributes.uv; let a = 0, n = 0; for (let i = 0; i < P.count; i++) if (P.getZ(i) < 0 && Math.abs(P.getX(i)) < 0.09 && P.getY(i) > 1.1) { a += P.getY(i) + (1 - v.getY(i)) * 0.72; n++; } return a / n; });
  const spot = (x, y, front = true, off = 0) => { const v = T0 - (330 + y) * 0.000554; return S.face(-x * 0.000554, t.crop && v < 1.2 ? 1.2 - (1.2 - v) * t.crop : v, front, off); }; // a painted point, in pixels from the middle of the chest
  const gape = (g) => once('gape' + cut + (t.crop ?? ''), () => { // an unzipped jacket: the cloth between its two edges is really gone, and the shirt inside is its own piece
    const h = g.clone(), p = h.attributes.position, I = h.index.array, P2 = TX.opening(t), keep = [], half = (y) => { const v = (T0 - (t.crop && y < 1.2 ? 1.2 - (1.2 - y) / t.crop : y)) / 0.000554 - 330; let i = 0; while (i < P2.length - 2 && P2[i + 1][1] < v) i++; const q = Math.min(1, Math.max(0, (v - P2[i][1]) / (P2[i + 1][1] - P2[i][1]))); return lerp(P2[i][0], P2[i + 1][0], q) * 0.000554; };
    for (let i = 0; i < I.length; i += 3) { const x = (p.getX(I[i]) + p.getX(I[i + 1]) + p.getX(I[i + 2])) / 3, y = (p.getY(I[i]) + p.getY(I[i + 1]) + p.getY(I[i + 2])) / 3, z = (p.getZ(I[i]) + p.getZ(I[i + 1]) + p.getZ(I[i + 2])) / 3; if (z > 0.02 || Math.abs(x) > half(y) - 0.002) keep.push(I[i], I[i + 1], I[i + 2]); } h.setIndex(keep); return h; });
  const low = fit.pants.low ? 1 : 0; // trousers hung low, with a raised hem and the waistband of the boxers showing
  const belted = () => once('belted' + fit.pants.kind, () => { const legs = fit.pants.kind === 'sweats' ? 'sweats' : 'jeans', W = shell(legs + '/legR', legs + '/legL'), at = WAIST - 0.004, r0 = (W.reach(0, 0.955) + 0.002) * 0.93, z0 = 0.03 + (W.face(0, 0.955, true).z - 0.03) * 0.95, z1 = 0.03 + (W.face(0, 0.955, false).z - 0.03) * 0.95, cz = (z0 + z1) / 2, rz = (z1 - z0) / 2, e = 2 / 2.3, s = (v) => Math.sign(v) * Math.abs(v) ** e, u = (v) => Math.sign(v) * Math.abs(v) ** (1 / e); return { at, r0, z0, cz, rz, angle: (x, z) => Math.atan2(u((z - cz) / rz), u(x / r0)), on: (a, o, dy = 0) => V(s(Math.cos(a)) * (r0 + o), at + dy, cz + s(Math.sin(a)) * (rz + o)) }; });
  const hike = (g, key, k) => raised(key, g, (y, x) => (y < 1.2 && Math.abs(x) < 0.26 ? 1.2 - (1.2 - y) * k : y)), boxy = (g, key) => once('boxy' + key, () => { const h = g.clone(), p = h.attributes.position = g.attributes.position.clone(); let low = 9; for (let i = 0; i < p.count; i++) low = Math.min(low, p.getY(i)); const band = low + 0.058; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - 0.055 * (1 - smoothstep(y, band - 0.008, band + 0.012)) + 0.045 * Math.exp(-(((y - band - 0.034) / 0.026) ** 2)) + 0.02 * (1 - smoothstep(y, band, 1.3)); p.setX(i, p.getX(i) * k); p.setZ(i, 0.03 + (p.getZ(i) - 0.03) * k); } return h; });
  const skirt = low ? raised(cut + 'low', mesh(cut, 'body'), (y, x) => (y < 1.13 && Math.abs(x) < 0.26 ? 1.13 - (1.13 - y) * { tee: 0.56, knit: 0.74, hoodie: 0.72, jacket: 0.74 }[cut] : y)) : t.slim ? tailored(mesh(cut, 'body'), cut, t.slim, fit.tucked && belted()) : mesh(cut, 'body'), sleeve = (k) => (t.slim ? fitted(mesh(cut, 'arm' + k), cut + k, t.slimArm ?? t.slim, k, mesh(cut, 'body'), t.slim, fit.tucked) : mesh(cut, 'arm' + k));
  const sheen = (m) => ({ roughness: 1, metalness: 1, roughnessMap: m, metalnessMap: m });
  add(t.wide ? gape(t.crop ? boxy(hike(skirt, cut + 'crop' + t.crop, t.crop), cut + t.crop) : skirt) : t.quilt ? puffed(skirt, cut + low, null, t.art === 'open') : skirt, cloth({ ...(t.wide ? { side: THREE.DoubleSide, envMapIntensity: 0.5, normalScale: new THREE.Vector2(1.6, 1.6) } : {}), map: TX.topTexture(t, cut, stretch(cut), t.art === 'jersey' || t.sleeve ? flat(cut) : null), normalMap: image(cut + '_body_n.jpg'), ...(t.quilt ? { normalScale: new THREE.Vector2(0.12, 0.12) } : {}), ...(t.panels ? { roughness: 0.62 } : t.wide ? { roughness: 1, roughnessMap: once('hideshine', TX.hideShine) } : t.sleeve ? sheen(TX.sleeveSheen(flat(cut), { roughness }, t.sleeve)) : t.biker && t.roughness < 0.8 ? { roughness: 1, roughnessMap: TX.openSheen(t, stretch(cut)) } : { roughness }) }, { kind, repeat, depth, fuzz: t.panels ? 0.2 : t.wide ? 0.04 : fuzz, rib: ribHem }), 'top');
  const sleeveMap = t.panels ? once('track' + JSON.stringify(t.panels) + t.color, () => TX.trackSleeve(t)) : TX.clothTexture(t.art === 'jersey' ? { color: t.under } : t.sleeve ? { color: t.sleeve.color } : t, cut), satin = t.sleeve ? { roughness: t.sleeve.roughness, metalness: t.sleeve.metalness ?? 0 } : { roughness }, plain = TX.clothTexture({ color: t.trim ?? (t.art === 'jersey' ? t.under : t.color), check: t.trim ? null : t.check, collar: true }, cut);
  for (const k of ['R', 'L']) {
    const skinned = t.wide && !t.panels && once('hidesleeve', TX.hideSleeve); add(t.quilt ? puffed(mesh(cut, 'arm' + k), cut + k, k, false, !!GUNS[look.gun]?.support) : sleeve(k), cloth({ map: skinned ? skinned.map : sleeveMap, ...(skinned ? { envMapIntensity: 0.5 } : {}), normalMap: image(`${cut}_arm${k}_n.jpg`), ...(t.quilt ? { normalScale: new THREE.Vector2(0.12, 0.12) } : {}), ...satin, ...(skinned ? { roughness: 1, roughnessMap: skinned.rough, normalScale: new THREE.Vector2(1.7, 1.7) } : {}), side: long ? THREE.DoubleSide : THREE.FrontSide /* the crook of a bent elbow folds over itself */ }, { kind, repeat: [16, 28], depth, fuzz: skinned ? 0.04 : fuzz, rib: ribCuff }), 'sleeve' + k);
    add(long ? wrist(k) : bare(k), H.arms[k], 'arm' + k); add(handFor(k, look.gun), H.inked?.[k] ?? H.hand, 'hand' + k);
  }
  if (t.wide) { const tee = { color: t.under, art: t.print }; add(once('teein' + (t.crop ?? ''), () => { const g = (t.crop ? hike(tailored(mesh('tee', 'body'), 'tee', INNER, false), 'teecrop' + t.crop, t.crop * 0.82) : tailored(mesh('tee', 'body'), 'tee', INNER, false)).clone(), I = g.index.array, p = g.attributes.position, keep = []; for (let i = 0; i < I.length; i += 3) if ([0, 1, 2].every((k) => Math.abs(p.getX(I[i + k])) < 0.15)) keep.push(I[i], I[i + 1], I[i + 2]); g.setIndex(keep); return g; }), once('teeinm' + JSON.stringify(tee), () => cloth({ map: TX.topTexture(tee, 'tee', stretch('tee')), normalMap: image('tee_body_n.jpg'), roughness: 0.94 }, { kind: 'jersey', repeat: WEAVE.tee[1], depth: 0.5, fuzz: 0.6 })), 'shirt'); }
  if (t.panels) { // a stand-up collar that runs from one zip round the neck to the other
    const g = once('stand' + cut, () => { // it rises from the jacket's own neck opening, leans in over the shoulders, then stands
      const N = 110, M = 22, FROM = 0.86, pos = [], uv = [], idx = [], P0 = V(), P1 = V(), P2 = V();
      for (let i = 0; i <= N; i++) { const a = lerp(FROM, Math.PI * 2 - FROM, i / N), c = Math.cos(a), n = Math.sin(a), y0 = 1.5 - 0.039 * Math.max(0, c) - 0.012 * Math.max(0, -c), x0 = 0.139 * Math.sign(n) * Math.abs(n) ** (c > 0 ? 1.6 : 0.6), end = Math.min(1, Math.min(i, N - i) / 9), h = (0.034 + 0.016 * Math.max(0, -c)) * (0.2 + 0.8 * Math.sqrt(end * (2 - end)));
        P0.set(x0 * 1.01, y0 - 0.004, 0.0215 - 0.0645 * c); P2.set(0.083 * n, y0 + 0.012 + h, 0.026 - 0.064 * c); P1.set(lerp(P0.x, P2.x, 0.92), y0 + 0.008, lerp(P0.z, P2.z, 0.92));
        for (let j = 0; j <= M; j++) { const q = (j / M) * 1.5, face = q < 1 ? 1 : -1, v = q < 1 ? q : 2 - q, u = 1 - v, x = u * u * P0.x + 2 * u * v * P1.x + v * v * P2.x, y = u * u * P0.y + 2 * u * v * P1.y + v * v * P2.y, z = u * u * P0.z + 2 * u * v * P1.z + v * v * P2.z, d = Math.hypot(x, z - 0.026) || 1, roll = Math.max(0, (v - 0.92) / 0.08), t2 = 0.0024 * Math.sqrt(Math.max(0, 1 - roll * roll)) * face + 0.0014 * Math.sin(a * 13 + v * 3) * v; pos.push(x + (x / d) * t2, y, z + ((z - 0.026) / d) * t2); uv.push(a * 2, v * 0.5); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return bind(g, ...under); });
    add(g, once('standm' + t.color, () => { const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: t.color }), roughness: 0.7 }, { kind: 'nylon', repeat: [2, 2], depth: 0.4, fuzz: 0.2 }); m.side = THREE.DoubleSide; return m; }), 'collar');
  }
  const ring = t.check || t.wide || t.biker || t.stitched ? once('ring' + cut, () => { const g = mesh('base', 'collar_' + cut).clone(), p = g.attributes.position, I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) if ([0, 1, 2].every((k) => p.getZ(I[i + k]) > 0 || Math.abs(p.getX(I[i + k])) > 0.058)) keep.push(I[i], I[i + 1], I[i + 2]); g.setIndex(keep); return g; }) : ['tee', 'knit'].includes(cut) ? crewed(cut) : mesh('base', 'collar_' + cut); // an open shirt's collar stops at the front
  if (t.panels) add(mesh('base', 'collar_tee'), once('inner' + t.under, () => cloth({ map: TX.clothTexture({ color: t.under }, 'tee'), normalMap: image('tee_body_n.jpg'), normalScale: new THREE.Vector2(0, 0) }, { kind: 'jersey', repeat: [26, 2], fuzz: 0.6, rib: [0, 1, 150, 0.5] })), 'shirt');
  else if (t.quilt) { const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: t.color }, cut), normalMap: image(cut + '_body_n.jpg'), normalScale: new THREE.Vector2(0, 0), roughness }, { kind, repeat: [30, 4], depth: depth * 0.6, fuzz }); for (const g of once('puffcollar', puffCollar)) add(g, m, 'collar'); if (fit.hood) add(once('restinghood', restingHood), m); }
  else add(ring, cloth({ map: plain, normalMap: image(cut + '_body_n.jpg'), normalScale: new THREE.Vector2(0, 0), roughness }, { kind, repeat: [26, 2], depth: depth * 0.6, fuzz, rib: cut === 'jacket' || t.check ? null : [0, 1, cut === 'tee' ? 150 : 110, 0.5] }), 'collar');
  if (look.neckInk) { // a tattooed word laid over the left side of the neck
    const N = 18, M = 6, pos = [], nor = [], uv = [], idx = [], si = [], sw = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = lerp(0.42, 1.36, i / N), y = lerp(1.524, 1.557, j / M) + 0.006 * (i / N), k = smoothstep(y, 1.53, 1.55), rx = lerp(0.0605, 0.057, k) + 0.0007, rz = lerp(0.0552, 0.0545, k) + 0.0007, cz = lerp(0.0055, 0.003, k), q = smoothstep(y, 1.5, 1.575), n = V(-Math.sin(a) / rx, 0, -Math.cos(a) / rz).normalize(); pos.push(-Math.sin(a) * rx, y, cz - Math.cos(a) * rz); nor.push(n.x, n.y, n.z); uv.push(i / N, j / M); si.push(IDX.neck, IDX.head, 0, 0); sw.push(1 - q, q, 0, 0); if (i < N && j < M) { const b = i * (M + 1) + j, d = b + M + 1; idx.push(b, d, b + 1, b + 1, d, d + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.userData.light = true; add(g, once('word' + look.neckInk.word, () => new THREE.MeshStandardMaterial({ map: TX.wordInk(look.neckInk.word), transparent: true, depthWrite: false, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })));
  }
  add(throat(t.wide ? 'tee' : cut), H.neck, 'neck'); add(windpipe(cut !== 'tee' && !t.wide), H.neck, 'neck');

  const sweats = fit.pants.kind === 'sweats', pants = sweats ? 'sweats' : 'jeans', wash = fit.pants.wash ?? 'blue';
  const map = once(pants + (sweats ? fit.pants.color : wash), () => (sweats ? TX.fleeceTexture(fit.pants.color) : wash === 'leather' ? TX.hideTexture() : TX.denimTexture(wash))), hide = wash === 'leather';
  const drop = (g, k) => (low ? once(pants + k + 'low', () => { // slung low: shorter in the rise and slimmer over the hips
    const h = g.clone(), p = h.attributes.position = g.attributes.position.clone();
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), q = 1 - 0.04 * smoothstep(y, 0.5, 0.78) * (1 - smoothstep(y, 0.86, 0.97)); p.setXYZ(i, p.getX(i) * q, y > 0.7 ? 0.7 + (y - 0.7) * 0.76 : y, 0.035 + (p.getZ(i) - 0.035) * q + knee(y)); }
    return h;
  }) : g);
  const narrow = (g, k) => (fit.pants.slim ? slimmer(g, pants + k + cut + low, fit.pants.slim, { sheepskin: 0.21, knee: 0.45 }[fit.shoes?.kind] ?? 0, J['foot' + k]) : g);
  const stacked = (g, k) => (fit.pants.stack ? once(pants + k + cut + low + 'stack' + fit.pants.stack + (fit.pants.slim ?? ''), () => { // too long for the leg: the cloth folds over itself above the shoe
    const h = g.clone(), p = h.attributes.position = g.attributes.position.clone(), n = h.attributes.normal = g.attributes.normal.clone(), foot = J['foot' + k], v = V(), m = V(), e = 0.0012, A = fit.pants.stack;
    const bend = (q) => { const y = q.y, w = smoothstep(y, 0.03, 0.09) * (1 - smoothstep(y, 0.24, 0.5)), cx = foot.x, cz = 0.02, a = Math.atan2(q.z - cz, q.x - cx), s = Math.sin(y * 58 + 1.5 * Math.sin(a + 0.7) + 0.8 * Math.sin(2 * a + (k === 'R' ? 0 : 2))), f = Math.sign(s) * Math.abs(s) ** 0.8, hug = 1 - smoothstep(y, 0.2, 0.62), d = Math.hypot(q.x - cx, q.z - cz), R = d * (1 + A * w * (0.13 * f + 0.05 * Math.sin(y * 31 + a * 2 + 1)) + A * 0.05 * hug); return m.set(cx + Math.cos(a) * R, y - A * 0.012 * w * f, cz + Math.sin(a) * R); };
    const a = V(), b = V(), c = V(), u = V(), t2 = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y > 0.64) continue; a.copy(bend(v)); p.setXYZ(i, a.x, a.y, a.z); const N = c.fromBufferAttribute(n, i).normalize(); u.set(0, 1, 0).cross(N).normalize(); t2.copy(N).cross(u); u.multiplyScalar(e).add(v); t2.multiplyScalar(e).add(v); const U = bend(u).clone().sub(a), W = bend(t2).clone().sub(a); b.copy(U).cross(W); if (b.dot(N) < 0) b.negate(); if (b.lengthSq() > 0) { b.normalize(); n.setXYZ(i, b.x, b.y, b.z); } }
    return h; }) : g);
  const waistband = (g, k) => (fit.tucked ? once(pants + k + 'waist' + (fit.pants.slim ?? ''), () => { const q = belted(), h = g.clone(), p = h.attributes.position = g.attributes.position.clone(); for (let i = 0; i < p.count; i++) { const y = p.getY(i), w = smoothstep(y, 0.86, 0.945); if (!w) continue; const a = q.angle(p.getX(i), p.getZ(i)), e = q.on(a, -0.004), side = Math.hypot(p.getX(i), p.getZ(i) - q.cz) / Math.hypot(e.x, e.z - q.cz); if (side < 0.62) continue; p.setX(i, lerp(p.getX(i), e.x, w)); p.setZ(i, lerp(p.getZ(i), e.z, w)); if (y > WAIST + 0.012) p.setY(i, WAIST + 0.012); } return h; }) : g);
  for (const k of ['R', 'L']) add(waistband(stacked(narrow(drop(low ? mesh(pants, 'leg' + k) : fit.tucked ? mesh(pants, 'leg' + k) : inside(mesh(pants, 'leg' + k), pants + k + cut, { tee: 0.745, knit: 0.82, hoodie: 0.77, jacket: 0.79 }[cut]), k), k), k), k), once(pants + k + (sweats ? fit.pants.color : wash) + (fit.pants.tint ?? ''), () => cloth({ map, normalMap: image(`${pants}_leg${k}_n.jpg`), color: fit.pants.tint ?? 0xffffff, roughness: hide ? 0.45 : 0.95 }, hide ? { kind: 'leather', repeat: [7, 14], depth: 0.35, fuzz: 0.05 } : sweats ? { kind: 'fleece', repeat: [18, 32], depth: 0.5, fuzz: 0.8, rib: [0.948, 1, 60, 0.6] } : { kind: 'denim', repeat: [20, 40], depth: 0.5, fuzz: wash === 'dusty' ? 0.03 : 0.35 })), 'trousers' + k);
  if (low) {
    const W = shell(pants + '/legR', pants + '/legL'), a = W.reach(0, 0.96) - 0.007, f = W.face(0, 0.96, true).z, b = W.face(0, 0.96, false).z, w = ['hips', 1];
    const tube = (y0, y1, n, off) => loft((q) => { const y = lerp(y0, y1, q); return { c: V(0, y, (f + b) / 2), rx: a + off(q), rz: (b - f) / 2 - 0.007 + off(q), x: X, z: Z, w }; }, n, 96, [1, 1], [false, false], 2.3);
    const cotton = tube(0.88, 0.962, 10, (q) => -0.02 * (1 - smoothstep(q, 0.1, 0.62))), p = cotton.attributes.position; // gathered into the band
    for (let i = 0; i < p.count; i++) { const an = Math.atan2(p.getZ(i) - 0.035, p.getX(i)), e = 0.0021 * smoothstep(p.getY(i), 0.9, 0.955) * (Math.sin(an * 46) + 0.6 * Math.sin(an * 29 + 1)); p.setX(i, p.getX(i) + Math.cos(an) * e); p.setZ(i, p.getZ(i) + Math.sin(an) * e); } cotton.computeVertexNormals();
    const look = { ...{ color: '#2d4a86', band: '#e9e9ec' }, ...(typeof fit.pants.low === 'object' ? fit.pants.low : {}) };
    add(cotton, cloth({ vertexColors: false, map: TX.boxerTexture(look), normalMap: image('knit_body_n.jpg'), normalScale: new THREE.Vector2(0, 0), roughness: 0.9 }, { kind: 'jersey', repeat: [40, 5], fuzz: 0.5 }), 'boxers');
    if (fit.belt) { // a wide belt with a plate buckle, sitting on the hips
      const c = typeof fit.belt === 'object' ? fit.belt : { color: 0xd3d0c8 }, at = 0.905, r0 = W.reach(0, 0.945) + 0.005, z0 = W.face(0, 0.945, true).z - 0.006, z1 = W.face(0, 0.945, false).z + 0.004;
      add(loft((q) => { const y = lerp(at - 0.021, at + 0.021, q), o = 0.0022 * Math.sin(q * Math.PI); return { c: V(0, y, (z0 + z1) / 2), rx: r0 + o, rz: (z1 - z0) / 2 + o, x: X, z: Z, w }; }, 4, 72, [1, 1], [false, false], 2.35), std({ color: c.color, roughness: 0.45 }), 'belt');
      if (c.eyelets) { const rings = [], cx = 0, cz = (z0 + z1) / 2, rz = (z1 - z0) / 2 + 0.003, rx = r0 + 0.003; for (let i = 0; i < 40; i++) for (const y of [-0.0095, 0.0095]) { const a = (i / 40) * Math.PI * 2 + 0.08, e = 2 / 2.35, x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e * rx, z = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e * rz; if (z < 0 && Math.abs(x) < 0.05) continue; const g = new THREE.TorusGeometry(0.0043, 0.0013, 6, 14); g.lookAt(V(x / rx / rx, 0, z / rz / rz).normalize()); g.translate(cx + x, at + y, cz + z); rings.push(g); }
        const pos = [], nor = [], idx = []; for (const g of rings) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (const k of g.index.array) idx.push(b + k); } const g = new THREE.BufferGeometry(), n = pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1; g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); add(g, METAL.silver); }
      const plate = new THREE.Shape(), bw = 0.041, bh = 0.027; plate.moveTo(-bw, -bh); plate.lineTo(bw, -bh); plate.lineTo(bw, bh); plate.lineTo(-bw, bh); plate.closePath();
      const box = (g, x, y, z) => { g.translate(x, y, z); const n = g.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1; g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; };
      add(box(new THREE.ExtrudeGeometry(plate, { depth: 0.003, bevelThickness: 0.0014, bevelSize: 0.0014, bevelSegments: 2 }), 0, at, z0 - 0.0075), METAL.silver);
      add(box(new THREE.BoxGeometry(0.066, 0.039, 0.0014), 0, at, z0 - 0.0092), std({ color: c.color, roughness: 0.35, metalness: 0.2 })); add(box(new THREE.TorusGeometry(0.012, 0.0024, 8, 5), 0, at, z0 - 0.0102), METAL.silver);
    }
    add(tube(0.957, 0.99, 6, (q) => 0.0012 + 0.0022 * Math.sin(Math.min(1, q * 1.05) * Math.PI)), cloth({ vertexColors: false, map: TX.bandTexture(look), normalMap: image('knit_body_n.jpg'), normalScale: new THREE.Vector2(0, 0), roughness: 0.85 }, { kind: 'knit', repeat: [60, 3], fuzz: 0.5, rib: [0, 1, 260, 0.35] }), 'boxers');
  }

  if (fit.tucked && fit.belt) { // a belt through the loops of trousers worn at the waist, studded all the way round
    const c = fit.belt, { at, r0, z0, cz, rz, on } = belted(), w = ['hips', 1], hip = (g) => { const n = g.attributes.position.count, sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1; g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; };
    add(loft((q) => { const o = 0.0018 * Math.sin(q * Math.PI); return { c: V(0, lerp(at - 0.018, at + 0.018, q), cz), rx: r0 + o, rz: rz + o, x: X, z: Z, w }; }, 4, 80, [1, 1], [false, false], 2.3), std({ color: c.color, roughness: 0.42 }), 'belt');
    if (c.studs) { const all = [], n = c.studs, u = new THREE.ConeGeometry(0.0044, 0.0042, 4).toNonIndexed(), pos = [], nor = [], m = new THREE.Matrix4(), qn = new THREE.Quaternion(), P0 = V(), N0 = V(); for (let i = 0; i < n; i++) for (const dy of [-0.0088, 0.0088]) { const a = (i / n) * Math.PI * 2, p = on(a, 0.003, dy); if (p.z < cz && Math.abs(p.x) < 0.03) continue; const o = V(Math.cos(a) / r0, 0, Math.sin(a) / rz).normalize(); m.compose(p, qn.setFromUnitVectors(V(0, 1, 0), o), V(1, 1, 1)); all.push(m.clone()); } for (const M of all) for (let i = 0; i < u.attributes.position.count; i++) { P0.fromBufferAttribute(u.attributes.position, i).applyMatrix4(M); N0.fromBufferAttribute(u.attributes.normal, i).transformDirection(M); pos.push(P0.x, P0.y, P0.z); nor.push(N0.x, N0.y, N0.z); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); add(hip(g), c.dark ? once('gunstud', () => std({ color: c.dark, metalness: 0.8, roughness: 0.3 })) : METAL.silver); }
    const frame = new THREE.TorusGeometry(0.021, 0.0032, 8, 4).rotateZ(Math.PI / 4).scale(1.25, 1.15, 1); frame.translate(0, at, z0 - 0.006); add(hip(frame.toNonIndexed ? frame : frame), METAL.silver); const pin2 = new THREE.CapsuleGeometry(0.0016, 0.03, 4, 8).rotateZ(Math.PI / 2); pin2.translate(0.004, at, z0 - 0.0085); add(hip(pin2), METAL.silver);
  }

  for (const [k, s] of [['R', 1], ['L', -1]]) {
    if (fit.shoes === 'boots') { const m = once('snake', () => std({ map: TX.snakeTexture(), roughness: 0.45 })); for (const g of once('boots' + k, () => bootGeometries(k))) add(g, m, 'shoe' + k); continue; }
    if (fit.shoes?.kind === 'knee') { const c = fit.shoes, hide = once('tall' + c.color, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: '#' + new THREE.Color(c.color).getHexString() }), roughness: 0.36 }, { kind: 'leather', repeat: [5, 7], depth: 0.35, fuzz: 0.05 })), gum = once('gumtall', () => std({ color: 0x0e0e10, roughness: 0.7 })); once('knee' + k, () => kneeGeometries(k)).forEach((g, i) => add(g, i < 2 ? hide : gum, 'shoe' + k)); if (c.wool) { const pile2 = once('wool' + c.wool, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: '#' + new THREE.Color(c.wool).getHexString() }), roughness: 1 }, { kind: 'fleece', repeat: [30, 2], depth: 1, fuzz: 0.9 })), x0 = J['foot' + k].x; add(once('kneewool' + k, () => loft((t) => { const y = lerp(0.385, 0.452, t), o = 0.007 * Math.sin(Math.min(1, t * 1.25 + 0.05) * Math.PI) ** 0.6; return { c: V(x0, y, lerp(0.011, 0.004, t)), rx: 0.0605 + o, rz: 0.066 + o, x: X, z: Z, w: ['shin' + k, 1] }; }, 10, 40, [1, 1], [false, false])), pile2); } continue; }
    if (fit.shoes?.kind === 'sheepskin') { const c = fit.shoes, hide = once('suede' + c.color, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: '#' + new THREE.Color(c.color).getHexString() }), roughness: 1 }, { kind: 'fleece', repeat: [6, 6], depth: 0.35, fuzz: 0.7 })), wool = once('wool' + c.wool, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: '#' + new THREE.Color(c.wool).getHexString() }), roughness: 1 }, { kind: 'fleece', repeat: [30, 2], depth: 1, fuzz: 0.9 })), gum = once('gum' + c.sole, () => std({ color: c.sole ?? 0x1b1b1e, roughness: 0.85 })); once('sheepskin' + k + !!c.clog, () => (c.clog ? clogGeometries(k) : sheepskinGeometries(k))).forEach((g, i) => add(g, [hide, hide, wool, gum][i], 'shoe' + k)); continue; }
    const x = J['foot' + k].x, at = [x, -0.022], shoe = typeof fit.shoes === 'object' ? fit.shoes : { color: fit.shoes };
    add(mirrored('base', 'shoeR', IDX['foot' + k], ...at), once('shoe' + JSON.stringify(shoe), () => cloth({ map: TX.shoeTexture(shoe), roughness: shoe.gloss ?? 0.6 }, { kind: 'leather', repeat: [9, 9], depth: 0.5, fuzz: 0.1 })), 'shoe' + k);
    add(mirrored('base', 'soleR', IDX['foot' + k], ...at), once('sole' + JSON.stringify(shoe), () => cloth({ map: TX.shoeTexture(shoe, true), roughness: 0.75 }, { kind: 'leather', repeat: [9, 9], depth: 0.4, fuzz: 0.1 })), 'shoe' + k);
  }

  // Everything that lies on the shirt.
  const lay = (key, make, mat) => add(once(key + cut + (t.slim ?? ''), () => bind(make(), ...under)), mat);
  if (fit.sweater) { const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: fit.sweater }), roughness: 0.95 }, { kind: 'knit', repeat: [7, 9], fuzz: 0.7 }); m.normalMap = image('knit_body_n.jpg'); m.normalScale.set(0, 0); once('sweater' + cut, () => sweaterGeometries(S, over).map((g) => bind(g, ...under))).forEach((g) => add(g, m)); }
  if (fit.drape) {
    const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: '#c9c1b8' }), normalMap: image('knit_body_n.jpg'), roughness: 1 }, { kind: 'knit', repeat: [7, 9], fuzz: 0.8 });
    for (const s of [-1, 1]) lay('drape' + s, () => band([S.face(s * 0.138, 1.01, true, 0.02), S.face(s * 0.127, 1.24, true, 0.021), S.face(s * 0.11, 1.4, true, 0.018), V(s * 0.108, over(0.108) + 0.02, 0.03), S.face(s * 0.117, 1.4, false, 0.02), S.face(s * 0.12, 1.25, false, 0.02), S.face(s * 0.124, 1.04, false, 0.02)], false, (q) => [0.05 - 0.02 * Math.sin(q * Math.PI) ** 10 + 0.004 * Math.sin(q * 40), 0.019 + 0.002 * Math.sin(q * 69)], () => ['chest', 1]), m);
  }
  if (t.check?.kind === 'fur') { // tufts that break the outline of the pile
    const m = once('pile' + t.color, () => pile({ color: t.color, check: t.check }));
    for (const part of ['body', 'armR', 'armL']) add(once('tufts' + cut + part, () => tufts(mesh(cut, part), part === 'body' ? 3000 : 1600)), m);
  }
  const leaf = !t.check?.kind || ['fur', 'crochet', 'camo', 'hibiscus', 'tweed'].includes(t.check.kind);
  if (t.art === 'open') { // the two edges of an open zip, meeting low on the chest, and the ring of the shirt under it
    for (const s of [-1, 1]) lay('open' + s + !!(t.check || t.stitched || t.biker) + !!t.wide + !!t.panels + !!fit.tucked, () => band((t.panels ? [[178, -214], ...TX.opening(t).slice(2)] : fit.tucked ? TX.opening(t).filter(([, y]) => T0 - (330 + y) * 0.000554 > WAIST + 0.03) : TX.opening(t)).map(([x, y]) => spot(s * x, y, true, 0.004)), false, () => (t.wide ? [0.0125, 0.0062] : [0.0075, 0.0034]), () => ['chest', 1], 60), once('edge' + !!t.wide + (t.biker?.braid ?? t.color) + !!t.check + t.check?.kind, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: t.biker?.braid ?? t.color, check: t.check }), roughness: 0.95 }, { kind: 'fleece', repeat: [2, 24], fuzz: 0.6 })));
    if (t.check?.kind === 'fur') add(once('foldpile' + cut, () => tufts(bind(foldedCollar(cut, 1.45), ...under), 1500, true)), once('pile' + t.color + 'fold', () => pile({ color: t.color, check: t.check, collar: true })));
    if (t.biker) { // a turned-down collar, wide notched lapels lying back from the opening, and a cord of beads if it has one
      const b = t.biker, skin2 = once('lapel' + t.color + !!b.velvet + !!b.braid, () => { const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: b.collar ?? t.color }), roughness: b.velvet ? 0.95 : t.roughness ?? 0.5 }, { kind: b.velvet ? 'fleece' : b.braid ? 'denim' : 'leather', repeat: [6, 14], depth: 0.4, fuzz: b.velvet ? 1 : b.braid ? 0.4 : 0.1 }); m.side = THREE.DoubleSide; return m; }), O = TX.opening(t), X0 = (y) => TX.lapelAt(y, O), wide = TX.lapelWide;
      if (!fit.ruff) lay('foldbk', () => foldedCollar(cut, 1.24), skin2);
      const sheet = (s) => { const N = 44, M = 8, pos = [], uv = [], idx = []; for (let i = 0; i <= N; i++) { const y = lerp(-262, 360, i / N); for (let j = 0; j <= M; j++) { const q = j / M, notch = 24 * Math.exp(-(((y + 74) / 11) ** 2)) * smoothstep(q, 0.5, 1), p = spot(s * (X0(y) - 3 + (wide(y) - notch) * q), y + 30 * q * smoothstep(-y, -300, 40), true, 0.0085 + 0.0065 * Math.sin(Math.PI * Math.min(1, q * 1.05)) + 0.003 * (1 - q)); pos.push(p.x, p.y, p.z); uv.push(q, i / N); if (i < N && j < M) { const a = i * (M + 1) + j, c = a + M + 1; if (s > 0) idx.push(a, c, a + 1, a + 1, c, c + 1); else idx.push(a, a + 1, c, a + 1, c + 1, c); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
      for (const s of [-1, 1]) { const leaf2 = once('lapel' + s + cut + (t.slim ?? ''), () => drape(sheet(s), under[0])); add(leaf2, skin2); if (b.bead) add(once('bead' + s + cut + (t.slim ?? ''), () => drape(band([-200, -140, -90, -40, 20, 110, 210, 300, 380, 500, 640].map((y) => spot(s * (X0(y) + (y < 360 ? wide(y) - 4 : 6)), y + (y < 360 ? 30 * smoothstep(-y, -300, 40) : 0), true, 0.0115)), false, (q) => [0.0026 + 0.0011 * Math.sin(q * 1100), 0.0024], () => ['chest', 1], 240, 6), under[0])), once('bead' + b.bead, () => std({ color: b.bead, metalness: 0.85, roughness: 0.25 }))); }
    }
    if (t.placket) lay('foldin' + !!t.underCheck, () => foldedCollar(cut, 0.92, true), once('leafin' + t.under + !!t.underCheck, () => { const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: t.under, check: t.underCheck, collar: true }), roughness: 0.9 }, { kind: 'jersey', repeat: [24, 6], fuzz: 0.3 }); m.side = THREE.DoubleSide; return m; }));
    if (t.stitched) lay('foldst' + !!t.collar, () => foldedCollar(cut, t.collar ? 1.42 : 1.12), once('leafst' + t.color + t.collar, () => { const m = cloth({ vertexColors: false, map: t.collar ? TX.clothTexture({ color: t.collar }) : TX.tippedCollar({ color: t.color, tip: t.stitched.ink }), roughness: 0.95 }, { kind: 'fleece', repeat: t.collar ? [9, 3] : [24, 6], depth: t.collar ? 1.6 : 0.6, fuzz: t.collar ? 1 : 0.3 }); m.side = THREE.DoubleSide; return m; }));
    if (t.check && leaf && !t.placket) lay('fold' + (t.check.kind === 'fur'), () => foldedCollar(cut, t.check.kind === 'fur' ? 1.45 : 1), once('leaf' + t.color + t.check?.kind, () => { const m = cloth({ vertexColors: false, map: TX.clothTexture({ color: t.color, check: t.check, collar: true }), roughness: 0.95 }, { kind: 'fleece', repeat: [24, 6], fuzz: 0.6 }); m.side = THREE.DoubleSide; return m; }));
    if (!t.check && !t.knitted && !t.biker) for (const s of [-1, 1]) lay('teeth' + s + !!t.wide + !!t.panels, () => band((t.panels ? TX.opening(t).slice(2) : TX.opening(t)).map(([x, y]) => spot(s * (x - (t.wide ? 21 : 13)), y, true, t.wide ? 0.0075 : 0.0048)), false, (q) => (t.wide ? [0.0031 + 0.0007 * Math.sin(q * 900), 0.0026] : [0.0022, 0.0018]), () => ['chest', 1], t.wide ? 260 : 90), t.wide ? METAL.steel ?? METAL.silver : METAL.silver);
    if (t.wide) for (const s of [-1, 1]) { const [x, y] = TX.opening(t).at(-1), p = spot(s * (x - 21), y - 26, true, 0.011), g = new THREE.BoxGeometry(0.008, 0.02, 0.0035); g.rotateZ(s * 0.08); g.translate(p.x, p.y, p.z); pin(g, METAL.silver); }
    if (!t.check && !t.wide && !t.knitted) t.biker || lay('closed', () => band([430, 520, 640, 760, 880].map((y) => spot(0, y, true, 0.0025)), false, () => [0.0026, 0.0018], () => ['chest', 1]), METAL.silver); if (!t.check && !t.wide && !t.knitted && !t.biker) { const p = spot(0, 452, true, 0.007), g = new THREE.BoxGeometry(0.008, 0.024, 0.003); g.translate(p.x, p.y, p.z); pin(g, METAL.silver); }
    if (!t.neckline) add(mesh('base', 'collar_tee'), once('inner' + (t.net ? 'net' : t.under), () => cloth({ map: TX.clothTexture({ color: t.net ? '#111113' : t.under }, 'tee'), normalMap: image('tee_body_n.jpg'), normalScale: new THREE.Vector2(0, 0) }, { kind: 'jersey', repeat: [26, 2], fuzz: 0.6, rib: [0, 1, 150, 0.5] })));
  }
  if (['work', 'western', 'rodeo', 'polo', 'button', 'club'].includes(t.art)) lay('fold' + (t.art === 'polo'), () => foldedCollar(cut, t.art === 'polo' ? 0.86 : 0.95, true), once('leafwork' + t.color + t.tip, () => { const m = cloth({ vertexColors: false, map: t.tip ? TX.tippedCollar(t) : TX.clothTexture({ color: t.color }), roughness: t.leather ? 0.42 : 0.92 }, { kind: t.leather ? 'leather' : 'fleece', repeat: [24, 6], fuzz: t.leather ? 0.1 : 0.4 }); m.side = THREE.DoubleSide; return m; }));
  if (t.inner) add(once('innergeo', () => { const g = mesh('base', 'collar_tee').clone(), p = g.attributes.position = g.attributes.position.clone(); for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.86, p.getY(i) + 0.007 + 0.012 * smoothstep(-p.getZ(i), -0.02, 0.05), 0.03 + (p.getZ(i) - 0.03) * 0.86); return g; }), once('inner' + t.inner, () => cloth({ map: TX.clothTexture({ color: t.inner }, 'tee'), normalMap: image('tee_body_n.jpg'), normalScale: new THREE.Vector2(0, 0) }, { kind: 'jersey', repeat: [26, 2], fuzz: 0.6, rib: [0, 1, 150, 0.5] })));
  if (fit.tie) { // a loosened tie: a small knot under the collar and a blade widening down the shirt
    const m2 = (k, big) => once('tie' + k + fit.tie.ground, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: fit.tie.ground, check: { ...fit.tie, big } }), roughness: 0.6 }, { kind: 'jersey', repeat: [8, 20], fuzz: 0.3 })), m = m2('', [3.6, 5.4]), y0 = 1.43, up = (h, o) => { const p = S.face(0, 1.425, true, o); return V(0, 1.425 + h, p.z + h * 0.42); }; lay('tie', () => band([S.face(0, y0 - 0.012, true, 0.012), S.face(0.004, 1.34, true, 0.011), S.face(0.006, 1.24, true, 0.012), S.face(0.002, 1.12, true, 0.012), S.face(-0.002, 1.02, true, 0.012), S.face(-0.002, 0.965, true, 0.013)], false, (q) => [lerp(0.0085, 0.0265, Math.min(1, q * 1.12)) * (q > 0.94 ? Math.max(0.06, 1 - ((q - 0.94) / 0.06) ** 1.4) : 1), 0.0026], () => ['chest', 1], 60, 10), m);
    lay('knot', () => band([up(0.034, 0.012), up(0.018, 0.0145), up(-0.004, 0.013)], false, (q) => [lerp(0.0175, 0.0095, q), 0.0078], () => ['chest', 1], 10, 14), m2('k', [2.6, 50]));
  }
  if (fit.scarf) { // a long wool scarf round the neck, one end lower than the other
    const g = once('scarf' + cut, () => bind(band([S.face(-0.075, 0.93, true, 0.016), S.face(-0.078, 1.08, true, 0.018), S.face(-0.08, 1.24, true, 0.022), S.face(-0.078, 1.37, true, 0.028), V(-0.094, over(0.108) + 0.012, -0.012), V(-0.088, 1.512, 0.075), V(0, 1.522, 0.128), V(0.088, 1.512, 0.075), V(0.094, over(0.108) + 0.012, -0.012), S.face(0.078, 1.37, true, 0.028), S.face(0.08, 1.24, true, 0.022), S.face(0.079, 1.12, true, 0.018), S.face(0.077, 1.0, true, 0.016)], false, (q) => [0.036 + 0.004 * Math.sin(q * 31) - 0.012 * Math.sin(q * Math.PI) ** 8, 0.0085 + 0.0022 * Math.sin(q * 57) + 0.007 * Math.sin(q * Math.PI) ** 6], () => ['chest', 1], 110, 16), ...under));
    add(g, once('scarfm' + fit.scarf, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: fit.scarf }), roughness: 1 }, { kind: 'fleece', repeat: [40, 5], depth: 1, fuzz: 0.9 })));
  }
  if (fit.ruff) { // a thick fur edge lying round the neck and down the chest
    const side = (s) => [S.face(s * 0.088, 1.27, true, 0.03), S.face(s * 0.098, 1.36, true, 0.034), V(s * 0.118, over(0.118) + 0.03, 0.0), V(s * 0.1, 1.505, 0.085)], path = [...side(-1), V(0, 1.515, 0.135), ...side(1).reverse()], g = once('ruff' + cut + fit.ruff.size, () => bind(band(path, false, (q) => { const e = Math.sin(Math.min(1, Math.min(q, 1 - q) * 9) * 1.57); const z = fit.ruff.size ?? 1; return [0.031 * z * (0.35 + 0.65 * e), 0.029 * z * (0.35 + 0.65 * e)]; }, () => ['chest', 1], 70, 14), ...under)), m = once('ruffpile' + fit.ruff.color, () => pile({ color: fit.ruff.color, check: { kind: 'fur', ground: fit.ruff.color, bars: fit.ruff.dark, light: fit.ruff.light }, collar: true }));
    add(g, m); add(once('rufftufts' + cut + fit.ruff.size, () => { const h = g.clone(), p = h.attributes.position, n = h.attributes.normal = h.attributes.normal.clone(), row = 15, c = V(); for (let i = 0; i + row <= p.count; i += row) { c.set(0, 0, 0); for (let k = 0; k < row - 1; k++) c.add(V().fromBufferAttribute(p, i + k)); c.divideScalar(row - 1); for (let k = 0; k < row; k++) { const q = V().fromBufferAttribute(p, i + k).sub(c).normalize(); n.setXYZ(i + k, q.x, q.y, q.z); } } return tufts(h, 11500, true, 1.55, true); }), m);
  }
  if (t.art === 'zip' || t.zip) lay('zip', () => band([0.93, 1.02, 1.12, 1.22, 1.3, 1.38, 1.45].map((y) => S.face(0, y, true, 0.002)), false, () => [0.0035, 0.002], () => ['chest', 1]), METAL.silver);
  if (typeof fit.hood === 'object') { const m = once('hoodcloth' + fit.hood.color, () => cloth({ vertexColors: false, map: TX.clothTexture({ color: fit.hood.color }), normalMap: image('hoodie_body_n.jpg'), roughness: 0.95 }, { kind: 'fleece', repeat: [16, 10], fuzz: 0.7 })); for (const g of once('openhood', openHood)) add(g, m); }
  else if (fit.hood && !t.quilt) { const m = cloth({ vertexColors: false, map: t.sleeve ? TX.clothTexture({ color: t.color }, cut) : sleeveMap, normalMap: image('hoodie_body_n.jpg'), roughness }, { kind, repeat: [16, 10], fuzz }), h = once('hood' + cut, () => { const { hood, cord } = hoodGeometries(S); return [hood, cord.map((g) => bind(g, ...under))]; }); add(h[0], m); for (const g of h[1]) add(g, once('cord', () => std({ color: 0x1b1c20, roughness: 0.9 }))); }

  const under2 = (!!t.check || !!t.stitched || !!t.biker) && leaf, c = fit.chain, Sc = t.wide ? tight(shell('tee/body', 'base/collar_tee', 'base/neck'), INNER) : S, hang = (key, drop, size, wire, mat, wide) => pin(once(['chain', t.wide, drop, size, wire, wide, cut, under2, t.slim].join(), () => links(necklace(Sc, drop, under2 ? Math.min(wide, 0.058) : wide, t.wide ? 'tee' : cut, 0.0025 + wire * 1.2), size, wire, true, under2 ? (c) => c.z > -0.004 : t.wide ? (c) => c.z > 0.03 : null)), mat);
  if (c === 'gold') hang('g', 0.052, 0.0021, 0.0007, METAL.gold);
  if (c === 'silver') { hang('s', 0.075, 0.0036, 0.0012, METAL.silver); hang('s', 0.135, 0.0021, 0.0007, METAL.silver); }
  if (c === 'chunky') { // oval links as thick as a pencil and a figure hung from them
    hang('k', 0.205, 0.0088, 0.0024, METAL.silver, 0.08); const p = S.face(0, 1.262, true, 0.012), ice = once('ice', () => std({ color: 0xe9edf2, metalness: 0.95, roughness: 0.28, bumpMap: TX.pave(), bumpScale: 3 })), ink = once('ink', () => std({ color: 0x0c0d10, roughness: 0.12, metalness: 0.3 })), lime = once('lime', () => std({ color: 0x7be03a, roughness: 0.3, metalness: 0.2 }));
    const place = (g, x, y, z, m) => { g.translate(p.x + x, p.y + y, p.z + z); pin(g, m); };
    place(new THREE.TorusGeometry(0.0075, 0.0022, 8, 20), 0, 0.03, 0, METAL.silver); place(new THREE.CylinderGeometry(0.004, 0.006, 0.013, 12), 0, 0.02, 0, ice); // an original visitor: big head, dark eyes, small body
    place(new THREE.SphereGeometry(1, 24, 18).scale(0.0195, 0.0165, 0.012), 0, 0.003, 0, ice); for (const s of [-1, 1]) { place(new THREE.SphereGeometry(1, 14, 10).scale(0.0062, 0.0045, 0.003).rotateZ(s * -0.5), s * 0.0078, 0.001, -0.0102, ink); place(new THREE.CapsuleGeometry(0.0031, 0.011, 4, 10).rotateZ(s * 0.5), s * 0.0105, -0.019, 0, ice); place(new THREE.SphereGeometry(1, 12, 8).scale(0.0062, 0.0036, 0.008), s * 0.0058, -0.034, -0.002, lime); }
    place(new THREE.CapsuleGeometry(0.0078, 0.011, 6, 14), 0, -0.02, 0, ice);
  }
  if (c === 'tags') hang('t', 0.165, 0.0023, 0.0008, METAL.silver);
  if (c === 'collar') hang('c', 0.062, 0.003, 0.0011, METAL.silver);
  if (c === 'curb') hang('u', 0.066, 0.0072, 0.0026, METAL.silver, 0.071);
  if (c === 'cuban') hang('cu', 0.058, 0.0105, 0.004, METAL.silver, 0.07);
  if (c === 'plate') { // a tennis chain and a block-letter plate of our own, set with stones
    const ice = once('ice', () => std({ color: 0xe9edf2, metalness: 0.95, roughness: 0.28, bumpMap: TX.pave(), bumpScale: 3 })); hang('p', 0.16, 0.0044, 0.002, ice, 0.078); const p = Sc.face(0, 1.302, true, 0.012), put = (g, x, y, z, m) => { g.translate(p.x + x, p.y + y, p.z + z); pin(g, m); };
    const bar = (w, h, x, y, rz = 0) => { const g = new THREE.BoxGeometry(w, h, 0.0062); if (rz) g.rotateZ(rz); put(g, x, y, 0, ice); }; for (const x of [-0.0225, -0.0085]) bar(0.0052, 0.03, x, 0); bar(0.0052, 0.03, -0.0155, 0, -0.36); for (const x of [0.0045, 0.0235]) bar(0.0052, 0.03, x, 0); bar(0.0048, 0.017, 0.0106, -0.0075, 0.4); bar(0.0048, 0.017, 0.0172, -0.0075, -0.4); bar(0.056, 0.0042, 0, 0.0172); put(new THREE.BoxGeometry(0.058, 0.04, 0.0024), 0, 0.001, 0.004, METAL.silver);
    put(new THREE.TorusGeometry(0.0062, 0.0021, 8, 20), 0, 0.0255, 0, METAL.silver); const s = new THREE.OctahedronGeometry(0.0052, 0); put(s, 0, 0.0215, -0.003, ice);
  }
  if (c === 'tennis') { const ice = once('ice', () => std({ color: 0xe9edf2, metalness: 0.95, roughness: 0.28, bumpMap: TX.pave(), bumpScale: 3 })); hang('n1', 0.075, 0.0046, 0.0021, ice); hang('n2', 0.128, 0.0052, 0.0023, ice, 0.077); }
  if (c === 'moon') { // heavy curb links and a stone-set moon with a face and a small star, our own
    hang('u', 0.2, 0.0086, 0.0029, METAL.silver, 0.08); const p = S.face(0, 1.262, true, 0.013), ice = once('ice', () => std({ color: 0xe9edf2, metalness: 0.95, roughness: 0.28, bumpMap: TX.pave(), bumpScale: 3 })), put = (g, x, y, z, m) => { g.translate(p.x + x, p.y + y, p.z + z); pin(g, m); };
    const moon = new THREE.Shape(); moon.absarc(0, 0, 0.0265, 0.95, 5.33, false); moon.quadraticCurveTo(0.0035, -0.013, 0.0042, -0.0065); moon.lineTo(0.0082, -0.0045); moon.quadraticCurveTo(0.004, 0.001, 0.0045, 0.006); moon.quadraticCurveTo(0.005, 0.014, Math.cos(0.95) * 0.0265, Math.sin(0.95) * 0.0265);
    put(new THREE.ExtrudeGeometry(moon, { depth: 0.0045, bevelThickness: 0.0018, bevelSize: 0.0016, bevelSegments: 2 }), 0, -0.004, -0.004, ice); put(new THREE.SphereGeometry(0.0021, 10, 8), -0.006, 0.004, -0.0062, once('ink', () => std({ color: 0x0c0d10, roughness: 0.12, metalness: 0.3 })));
    const star = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.314, q = i % 2 ? 0.0042 : 0.0095; star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); } put(new THREE.ExtrudeGeometry(star, { depth: 0.0034, bevelThickness: 0.0012, bevelSize: 0.001, bevelSegments: 2 }), 0.0165, -0.002, -0.0035, ice);
    put(new THREE.TorusGeometry(0.0068, 0.002, 8, 20), 0, 0.029, 0, METAL.silver); put(new THREE.CylinderGeometry(0.0036, 0.005, 0.009, 12), 0, 0.0225, 0, ice);
  }
  if (c === 'beads') { // a ball chain with a bunch of beaded strands
    hang('j', 0.175, 0.0026, 0.0012, METAL.silver); const top = S.face(0, 1.318, true, 0.011); for (let s = 0; s < 6; s++) for (let i = 0; i < 9; i++) { const g = new THREE.SphereGeometry(0.0031, 8, 6), f = (s - 2.5) * 0.0062, y = top.y - i * 0.0058, p = S.face(f * (0.5 + i * 0.07), y, true, 0.008 + (s % 2) * 0.003); g.translate(p.x, p.y, p.z); pin(g, METAL.silver); } const cap = new THREE.CylinderGeometry(0.006, 0.013, 0.012, 14); cap.translate(top.x, top.y + 0.006, top.z); pin(cap, METAL.silver);
  }
  if (c === 'spark') { // thick links and a jagged silver spark, our own
    hang('q', 0.17, 0.0078, 0.0021, METAL.silver, 0.078); const p = S.face(0, 1.3, true, 0.011), s = new THREE.Shape(); for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26, q = i % 2 ? 0.0085 : i % 4 ? 0.0215 : 0.0265; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.holes.push(new THREE.Path().absarc(0, 0, 0.0048, 0, Math.PI * 2));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.0028, bevelThickness: 0.0011, bevelSize: 0.0011, bevelSegments: 2 }); g.translate(p.x, p.y - 0.006, p.z - 0.002); pin(g, METAL.silver); const b = new THREE.TorusGeometry(0.0065, 0.0016, 8, 18); b.translate(p.x, p.y + 0.024, p.z); pin(b, METAL.silver);
  }
  if (c === 'charms') { // two thin chains with small things picked up along the way
    hang('m', 0.1, 0.0017, 0.0005, METAL.gold); hang('m', 0.15, 0.0019, 0.0006, METAL.silver);
    const at = (x, y, off = 0.006) => S.face(x, y, true, off), set = (g, p, m) => { g.translate(p.x, p.y, p.z); pin(g, m); }, tint = (n, color, metalness = 0.2) => once('charm' + n, () => std({ color, roughness: 0.25, metalness }));
    const f = J.neck.y - 0.1, low = f - 0.055, heart = new THREE.Shape(); heart.moveTo(0, -0.0065); heart.bezierCurveTo(-0.011, 0.001, -0.0065, 0.0085, 0, 0.0035); heart.bezierCurveTo(0.0065, 0.0085, 0.011, 0.001, 0, -0.0065);
    set(new THREE.ExtrudeGeometry(heart, { depth: 0.0014, bevelThickness: 0.0008, bevelSize: 0.0007, bevelSegments: 2 }), at(0, f), tint('heart', 0xc02a48)); set(new THREE.CapsuleGeometry(0.0027, 0.013, 4, 12), at(-0.007, low), tint('fuse', 0xb5371f)); set(new THREE.ConeGeometry(0.0026, 0.024, 6).rotateX(Math.PI), at(0.003, low - 0.004, 0.0075), METAL.silver); set(new THREE.OctahedronGeometry(0.0042).scale(0.8, 1.3, 0.6), at(0.011, low + 0.004), tint('stone', 0x4f7d5a));
  }
  if (c === 'fine' || c === 'pearls') hang('f', 0.13, 0.0024, 0.0008, METAL.silver);
  if (c === 'pearls') { const path = new THREE.CatmullRomCurve3(necklace(S, 0.084, 0.074, cut), true), n = 74, m = once('pearl', () => std({ color: 0xf6e6d2, roughness: 0.22 })); pin(once('pearls' + cut, () => { const u = new THREE.SphereGeometry(0.0036, 8, 6), pos = [], nor = [], idx = []; for (let i = 0; i < n; i++) { const p = path.getPointAt(i / n), b = pos.length / 3; for (let k = 0; k < u.attributes.position.count; k++) { pos.push(u.attributes.position.getX(k) + p.x, u.attributes.position.getY(k) + p.y, u.attributes.position.getZ(k) + p.z); nor.push(u.attributes.normal.getX(k), u.attributes.normal.getY(k), u.attributes.normal.getZ(k)); } for (const k of u.index.array) idx.push(b + k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; }), m); }
  const box = (w, h, d, p, mat, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(p.x, p.y, p.z); pin(g, mat); };
  if (c === 'rope' || c === 'cross') hang('ro', c === 'cross' ? 0.098 : 0.074, 0.0027, 0.0012, METAL.gold);
  if (c === 'cross') { const p = S.face(0, 1.394, true, 0.0085); box(0.0036, 0.03, 0.003, p, METAL.gold); box(0.017, 0.0036, 0.003, p.clone().setY(p.y + 0.0055), METAL.gold); }
  if (c === 'silver') { const p = S.face(0, 1.345, true, 0.008); box(0.005, 0.042, 0.004, p, METAL.silver); box(0.028, 0.005, 0.004, p.clone().setY(p.y + 0.007), METAL.silver); }
  if (c === 'tags') {
    const tag = new THREE.Shape(); tag.moveTo(-0.014, -0.016); tag.lineTo(-0.014, 0.016); tag.absarc(0, 0.016, 0.014, Math.PI, 0, true); tag.lineTo(0.014, -0.016); tag.absarc(0, -0.016, 0.014, 0, Math.PI, true);
    for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(tag, { depth: 0.0016, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 2 }); g.rotateZ(s * 0.35); const p = S.face(s * 0.009, 1.3, true, 0.007 + s * 0.002); g.translate(p.x, p.y, p.z); pin(g, s > 0 ? METAL.silver : METAL.plate); }
  }
  const cuff = (k, r, h, mat, along = 0.93) => { // a ring round the wrist
    const f = J['fore' + k], w = J['hand' + k], c0 = f.clone().lerp(w, along), T = w.clone().sub(f).normalize(), g = new THREE.TorusGeometry(r, h, 10, 36); g.scale(1, 0.86, 1.6); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Z, T)); g.translate(c0.x, c0.y, c0.z);
    const n = g.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = TWIST['fore' + k]; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); add(g, mat);
  };
  if (fit.watch === 'steel') { // a link bracelet with a round face
    const f = J.foreL, w = J.handL, p = f.clone().lerp(w, 0.9), T = w.clone().sub(f).normalize(), up = V(-0.75, 0.6, 0).addScaledVector(T, -V(-0.75, 0.6, 0).dot(T)).normalize(), side = T.clone().cross(up), rigid = (g) => { const n = g.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = TWIST.foreL; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g; };
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, n = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), at = p.clone().addScaledVector(up, Math.cos(a) * 0.0295).addScaledVector(side, Math.sin(a) * 0.0335), tan = T.clone().cross(n), g = new THREE.BoxGeometry(0.0066, 0.0036, 0.015); g.applyMatrix4(new THREE.Matrix4().makeBasis(tan, n, T).setPosition(at)); add(rigid(g), METAL.silver); }
    const disc = (r, h, o, m) => { const g = new THREE.CylinderGeometry(r, r * 1.04, h, 28); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up)); const q = p.clone().addScaledVector(up, o); g.translate(q.x, q.y, q.z); add(rigid(g), m); }; disc(0.0185, 0.009, 0.0315, METAL.silver); disc(0.0148, 0.0094, 0.0317, once('dial', () => std({ color: 0x14161b, roughness: 0.12, metalness: 0.2 })));
  } else if (fit.watch) { // chunky rubber watch
    const rubber = std({ color: 0x15161a, roughness: 0.65 }); cuff('L', 0.034, 0.0046, rubber, 0.9);
    const f = J.foreL, w = J.handL, p = f.clone().lerp(w, 0.9), T = w.clone().sub(f).normalize(), out = V(-0.75, 0.6, 0).addScaledVector(T, -V(-0.75, 0.6, 0).dot(T)).normalize();
    for (const [r, h, o, m] of [[0.0225, 0.012, 0.034, rubber], [0.0165, 0.0125, 0.0345, std({ color: 0x3c4038, roughness: 0.15, metalness: 0.3 })]]) { const g = new THREE.CylinderGeometry(r, r * 1.05, h, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), out)); const q = p.clone().addScaledVector(out, o); g.translate(q.x, q.y, q.z); const n = g.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = IDX.foreL; sw[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); add(g, m); }
  }
  if (fit.wristband) cuff('R', 0.0325, 0.0026, std({ color: fit.wristband, roughness: 0.6 }));
  if (fit.cuffs) for (const k of ['R', 'L']) { cuff(k, 0.034, 0.0032, std({ color: 0xefe2ca, roughness: 0.38 }), 0.9); cuff(k, 0.033, 0.003, METAL.silver, 0.95); }
  return { body, chain };
}

// Skin for the parts below the head.
export function skinSet(look) {
  const c = new THREE.Color(look.skin); c.r /= 0.55; c.g /= 0.55; c.b /= 0.55; const arm = { pores: [16, 30] };
  const inked = Object.fromEntries(Object.entries(look.handInk ?? {}).map(([k, ink]) => [k, skin({ color: c, map: TX.handSkin(ink, image('hand.jpg', true)), normalMap: image('hand_n.jpg'), vertexColors: true }, { pores: [9, 9] })]));
  return { inked, skin: std({ color: look.skin, roughness: 0.6 }), hand: skin({ color: c, map: image('hand.jpg', true), normalMap: image('hand_n.jpg'), vertexColors: true }, { pores: [9, 9] }), neck: skin({ map: TX.neckTexture(look) }, { pores: [24, 9], ...look.paint.neckLight }), arms: { R: skin({ map: TX.armTexture('R', look), normalMap: TX.armBumps() }, arm), L: skin({ map: TX.armTexture('L', look), normalMap: TX.armBumps() }, arm) } };
}
