// A face's own proportions. One smooth warp moves the finished head and everything on it (paint, eyes, ears, hair, glasses, rings),
// so no two characters have to share a skull. Lengths are millimetres, `...W` and `size` are shares: 0.1 is a tenth wider.
//   forehead nose lip chin        how much taller each part of the face is
//   temple cheek jaw chinW        width at the temples, cheekbones, jaw corners and chin
//   noseW bridgeW bridge tip tipUp  the nose: wings, bridge width, how far bridge and tip stand out, how far the tip turns up
//   mouthW lips pout              mouth width, thickness of the lips, how far they stand out
//   eyes apart tilt eyeY          eye size, distance from the middle, outer corner up, height
//   brow front chinOut mid fat    how far the brow, forehead, chin and middle of the face stand out; fullness of the lower cheeks
import * as THREE from 'three';

const { smoothstep: S } = THREE.MathUtils, MID = 0.095, E = [0.0315, 0.005], { exp, abs } = Math;
const KEYS = ['forehead', 'nose', 'lip', 'chin', 'temple', 'cheek', 'jaw', 'chinW', 'noseW', 'bridgeW', 'bridge', 'tip', 'tipUp', 'mouthW', 'lips', 'pout', 'eyes', 'apart', 'tilt', 'eyeY', 'brow', 'front', 'chinOut', 'mid', 'fat'], read = new WeakMap();
const bell = (d, s) => { const q = d / s; return q > 4 || q < -4 ? 0 : exp(-q * q); }; // a soft bump, nothing at all past four widths

export function warp(f, p) { // p is in the head's space, changed in place
  let v = read.get(f); if (!v) read.set(f, v = Float64Array.from(KEYS, (k) => f[k] ?? 0));
  const [forehead, nose, lip, chin, temple, cheek, jaw, chinW, noseW, bridgeW, bridge, tip, tipUp, mouthW, lips, pout, eyes, apart, tilt, eyeY, brow, brim, chinOut, mid, plump] = v;
  const mm = 0.001, x = p.x, Y = p.y - MID, z = p.z, ax = abs(x), s = x < 0 ? -1 : 1, front = S(-z, -0.03, 0.05), fore = S(-z, 0.03, 0.075); let dx = 0, dy = 0, dz = 0;
  if (fore > 0) {
    // eyes: grow, shift and tilt as a whole, so lids stay on the eyeballs
    const ex = ax - E[0], ey = Y - E[1]; if (abs(ex) < 0.03 && abs(ey) < 0.03) { const eye = (1 - S(Math.hypot(ex, ey * 1.25), 0.0165, 0.029)) * fore; dx += s * (ex * eyes + apart * mm - ey * tilt * 0.055) * eye; dy += (ey * eyes + ex * tilt * 0.055 + eyeY * mm) * eye; dz += (z + 0.0715) * eyes * eye; }
    if (ax < 0.084) { // nose, in its own small box
      const n = bell(x, 0.021) * bell(Y + 0.033, 0.0155) * fore, b = bell(x, 0.0135) * bell(Y + 0.006, 0.019) * fore;
      dx += x * (noseW * n + bridgeW * b); dz -= (tip * bell(x, 0.011) * bell(Y + 0.031, 0.0125) + bridge * b) * mm * fore; dy += tipUp * mm * bell(x, 0.0115) * bell(Y + 0.034, 0.012) * fore;
      // mouth
      const low = bell(Y + 0.066, 0.0145); if (low) { dx += x * mouthW * bell(x, 0.033) * low * fore; dy += (Y + 0.065) * lips * bell(x, 0.031) * bell(Y + 0.065, 0.0125) * fore; dz -= pout * mm * bell(x, 0.024) * bell(Y + 0.066, 0.0125) * fore; }
    }
    // relief
    dz -= (brow * bell(ax - 0.024, 0.026) * bell(Y - 0.023, 0.0095) + chinOut * S(-Y, 0.074, 0.094) * bell(x, 0.034) + brim * bell(x, 0.05) * bell(Y - 0.066, 0.026) + mid * bell(x, 0.045) * bell(Y + 0.05, 0.026)) * mm * fore;
  }
  // widths, seen from the front, eased off towards the back of the head
  const side = 0.45 + 0.55 * S(-z, -0.06, 0.02); dx += x * side * (temple * bell(Y - 0.045, 0.034) + cheek * bell(Y + 0.018, 0.026) + jaw * bell(Y + 0.068, 0.025) + chinW * bell(Y + 0.102, 0.017));
  if (plump) { const fat = bell(ax - 0.046, 0.021) * bell(Y + 0.058, 0.021) * S(-z, 0, 0.05) * mm * plump; dx += s * fat * 0.6; dz -= fat * 0.8; }
  // heights: everything under a stretched part moves down with it
  if (front > 0) dy -= (nose * S(-Y, 0.004, 0.04) + lip * S(-Y, 0.043, 0.058) + chin * S(-Y, 0.077, 0.1)) * mm * front; dy += forehead * mm * S(Y, 0.02, 0.092);
  p.set(x + dx, Y + dy + MID, z + dz); return p;
}

const A1 = new THREE.Vector3(), A2 = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), R = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Vector3(), kept = new WeakMap();
// A mirrored part (the left lens of a pair) comes out with its triangles facing in: turn them round again.
const turn = (g, n, pos, nor) => {
  if (g.index) { const I = g.index.array = g.index.array.slice(); for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; return; }
  const uv = g.attributes.uv?.array, col = g.attributes.color, swap = (a, k, i) => { for (let j = 0; j < k; j++) [a[i * k + j], a[(i + 1) * k + j]] = [a[(i + 1) * k + j], a[i * k + j]]; };
  for (let i = 0; i < n; i += 3) { swap(pos, 3, i); if (nor) swap(nor, 3, i); if (uv) swap(uv, 2, i); if (col) swap(col.array, col.itemSize, i); }
};
// A warped copy of a geometry that sits in the head group at `m`. Copies of shared geometry are kept by character.
export function reshape(geo, form, who, m) {
  const mine = kept.get(geo) ?? kept.set(geo, {}).get(geo); if (mine[who]) return mine[who];
  const g = geo.clone().applyMatrix4(m), old = g.attributes.position, nor = g.attributes.normal, n = old.count, pos = new Float32Array(n * 3), out = nor && new Float32Array(n * 3), e = 0.0007, exact = n < 60000;
  for (let i = 0; i < n; i++) {
    P.fromBufferAttribute(old, i); warp(form, Q.copy(P)); Q.toArray(pos, i * 3); if (!nor) continue; N.fromBufferAttribute(nor, i);
    if (exact && Q.distanceToSquared(P) > 1e-10) { // turn the normal by how the warp bends the surface here
      const a = Math.abs(N.x) < 0.7 ? R.set(1, 0, 0) : R.set(0, 1, 0), u = A1.crossVectors(N, a).normalize(), v = A2.crossVectors(N, u);
      u.multiplyScalar(e).add(P); v.multiplyScalar(e).add(P); warp(form, u).sub(Q); warp(form, v).sub(Q); M.crossVectors(u, v); if (M.lengthSq() > 0) N.copy(M).normalize();
    }
    N.toArray(out, i * 3);
  }
  if (m.determinant() < 0) turn(g, n, pos, out); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return mine[who] = g;
}
