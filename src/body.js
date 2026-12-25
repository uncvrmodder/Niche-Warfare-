// Reads the packed body and garment meshes, and measures them so jewellery, belts and prints can sit on the cloth.
import * as THREE from 'three';
import { META, MESHES } from './assets/meshes.js';
import { NAMES, IDX } from './shapes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const JOINTS = Object.fromEntries(Object.entries(META.J).map(([k, v]) => [k, V(...v)]));
export const GRIP = V(...META.grip); // the middle of a gun's grip, seen from the wrist
// The palm's own axes at rest: -Z runs to the fingers, +Y to the thumb.
export const HAND_REST = Object.fromEntries(Object.entries(META.hand).map(([k, m]) => [k, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(m[0][0], m[1][0], m[2][0]), V(m[0][1], m[1][1], m[2][1]), V(m[0][2], m[1][2], m[2][2])))]));

// Elbows and knees get a helper bone turned half as far as the lower limb, so a sleeve bends round the joint instead of collapsing into it.
export const HINGES = [['armR', 'foreR'], ['armL', 'foreL'], ['legR', 'shinR'], ['legL', 'shinL']];
// The forearm turns with the hand near the wrist and stays with the elbow at the other end, as real ones do.
export const TWISTS = [['foreR', 'handR'], ['foreL', 'handL']], TWIST = Object.fromEntries(TWISTS.map(([a], i) => [a, NAMES.length + HINGES.length + i]));
const turned = new WeakSet();
export function untwist(geo) {
  const p = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight; if (turned.has(sw)) return geo; turned.add(sw);
  const v = V(), axes = TWISTS.map(([a, b]) => { const o = JOINTS[a], d = JOINTS[b].clone().sub(o), l = d.length(); return { from: IDX[a], to: TWIST[a], o, d: d.divideScalar(l), l }; });
  for (let i = 0; i < p.count; i++) for (const { from, to, o, d, l } of axes) {
    let at = -1, free = -1; for (let k = 0; k < 4; k++) { if (sw.getComponent(i, k) < 0.002) free = k; else if (si.getComponent(i, k) === from) at = k; } if (at < 0) continue;
    const q = v.fromBufferAttribute(p, i).sub(o).dot(d) / l, t = Math.min(1, Math.max(0, (q - 0.12) / 0.8)), w = sw.getComponent(i, at), m = w * t * t * (3 - 2 * t); if (m < 0.004) continue;
    if (w - m < 0.004) { si.setComponent(i, at, to); continue; } if (free < 0) continue; si.setComponent(i, free, to); sw.setComponent(i, free, m); sw.setComponent(i, at, w - m);
  }
  return geo;
}
function soften(si, sw, n) {
  for (let i = 0; i < n; i++) HINGES.forEach(([a, b], h) => {
    let ia = -1, ib = -1, free = -1; for (let k = 0; k < 4; k++) { const q = i * 4 + k; if (!sw[q]) free = q; else if (si[q] === IDX[a]) ia = q; else if (si[q] === IDX[b]) ib = q; } if (ia < 0 || ib < 0) return;
    const t = sw[ia] + sw[ib], k = sw[ib] / t, mid = Math.round(t * (1 - Math.abs(1 - 2 * k))), low = k < 0.5 ? ib : ia, high = k < 0.5 ? ia : ib; si[low] = NAMES.length + h; sw[low] = mid; sw[high] = t - mid;
  });
}
const geos = {};
export function mesh(set, part) {
  const key = set + '/' + part; if (geos[key]) return geos[key];
  const m = MESHES[set][part], raw = atob(m.d), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  let at = 0; const take = (T, n) => { const a = new T(bytes.slice(at, at + n * T.BYTES_PER_ELEMENT).buffer); at += n * T.BYTES_PER_ELEMENT; return a; };
  const q = take(Uint16Array, m.n * 3), nor = take(Int8Array, m.n * 3), uq = take(Uint16Array, m.n * 2), si = take(Uint8Array, m.n * 4), sw = take(Uint8Array, m.n * 4), col = m.c ? take(Uint8Array, m.n) : null, idx = take(Uint16Array, m.t * 3);
  const pos = new Float32Array(m.n * 3), uv = new Float32Array(m.n * 2);
  for (let i = 0; i < pos.length; i++) pos[i] = m.lo[i % 3] + (q[i] / 65535) * (m.hi[i % 3] - m.lo[i % 3]);
  for (let i = 0; i < uv.length; i++) uv[i] = m.ul[i % 2] + (uq[i] / 65535) * (m.uh[i % 2] - m.ul[i % 2]);
  soften(si, sw, m.n);
  const g = new THREE.BufferGeometry(), set3 = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
  set3('position', pos, 3); set3('normal', nor, 3, true); set3('uv', uv, 2); set3('skinIndex', si, 4); set3('skinWeight', sw, 4, true);
  if (col) { const c = new Uint8Array(m.n * 3); for (let i = 0; i < m.n; i++) c.fill(col[i], i * 3, i * 3 + 3); set3('color', c, 3, true); }
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.userData.wrist = m.wrist;
  return geos[key] = g;
}
// The same part for the other side of the body.
export function mirrored(set, part, bone, x = 0, z = 0) {
  const key = `${set}/${part}/${bone}/${x}/${z}`; if (geos[key]) return geos[key];
  const g = mesh(set, part).clone(), p = g.attributes.position, n = g.attributes.normal, side = Math.sign(x) || 1;
  for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) * side + x, p.getY(i), p.getZ(i) + z); n.setX(i, n.getX(i) * side); }
  if (side < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
  g.attributes.skinIndex.array.fill(bone); return geos[key] = g;
}

const loader = new THREE.TextureLoader(), images = {};
export function image(name, color = false) {
  if (images[name]) return images[name];
  const t = images[name] = loader.load(new URL('./assets/' + name, import.meta.url).href, () => { t.ready = true; for (const f of t.wait) f(); }); t.wait = [];
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A map of how far the clothes reach from the body's axis at each angle and height.
const AXIS = 0.04, A = 144, ROWS = 150, Y0 = 0.8, Y1 = 1.56, shells = {};
export function shell(...parts) {
  const key = parts.join(); if (shells[key]) return shells[key];
  const r = new Float32Array(A * ROWS), a = V(), b = V(), c = V(), p = V();
  for (const id of parts) {
    const g = mesh(...id.split('/')), P = g.attributes.position, I = g.index.array;
    for (let t = 0; t < I.length; t += 3) {
      a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]);
      if (Math.max(a.y, b.y, c.y) < Y0 || Math.min(a.y, b.y, c.y) > Y1) continue;
      const n = Math.min(12, Math.max(1, Math.ceil(Math.sqrt(Math.max(a.distanceToSquared(b), b.distanceToSquared(c), c.distanceToSquared(a))) / 0.002))); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        p.set(0, 0, 0).addScaledVector(a, i / n).addScaledVector(b, j / n).addScaledVector(c, 1 - (i + j) / n);
        const y = Math.round(((p.y - Y0) / (Y1 - Y0)) * (ROWS - 1)); if (y < 0 || y >= ROWS || Math.abs(p.x) > 0.26) continue;
        const k = y * A + ((Math.round((Math.atan2(p.z - AXIS, p.x) / (2 * Math.PI)) * A) + A) % A), d = Math.hypot(p.x, p.z - AXIS); if (d > r[k]) r[k] = d;
      }
    }
  }
  const reach = (ang, y) => { // smoothed, so a chain bridges the folds instead of dipping into them
    let s = 0, w = 0, top = 0; const u = (ang / (2 * Math.PI)) * A, v = ((y - Y0) / (Y1 - Y0)) * (ROWS - 1);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const row = Math.round(v) + j; if (row < 0 || row >= ROWS) continue; const q = r[row * A + ((Math.round(u) + i + 4 * A) % A)]; if (!q) continue;
      const k = Math.exp(-((Math.round(u) + i - u) ** 2 + (row - v) ** 2) / 3); s += k * q; w += k; top = Math.max(top, q * k);
    }
    return w ? s / w : 0.1;
  };
  const at = (ang, y, off = 0) => { const d = reach(ang, y) + off; return V(Math.cos(ang) * d, y, AXIS + Math.sin(ang) * d); };
  // The point on the front (or back) at a given x.
  const face = (x, y, front, off = 0) => { let ang = front ? -Math.PI / 2 : Math.PI / 2; for (let i = 0; i < 12; i++) { const d = reach(ang, y), q = Math.acos(Math.max(-0.999, Math.min(0.999, x / d))); ang = front ? -q : q; } return at(ang, y, off); };
  return shells[key] = { at, face, reach };
}
