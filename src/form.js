// A face's own proportions. One smooth warp moves the finished head and everything on it (paint, eyes, ears, hair, glasses, rings),
// so no two characters have to share a skull. Lengths are millimetres, `...W` and `size` are shares: 0.1 is a tenth wider.
//   forehead nose lip chin        how much taller each part of the face is
//   temple cheek jaw chinW        width at the temples, cheekbones, jaw corners and chin
//   noseW bridgeW bridge tip tipUp  the nose: wings, bridge width, how far bridge and tip stand out, how far the tip turns up
//   mouthW lips pout              mouth width, thickness of the lips, how far they stand out
//   eyes apart tilt eyeY          eye size, distance from the middle, outer corner up, height
//   brow front chinOut mid fat    how far the brow, forehead, chin and middle of the face stand out; fullness of the lower cheeks
import * as THREE from 'three';

const { smoothstep: S } = THREE.MathUtils, MID = 0.095, E = [0.0315, 0.005];
const at = (v, c, s) => Math.exp(-(((v - c) / s) ** 2));

export function warp(f, p) { // p is in the head's space, changed in place
  const g = (k) => f[k] ?? 0, mm = 0.001; let x = p.x, y = p.y - MID, z = p.z; const s = Math.sign(x) || 1, ax = Math.abs(x);
  const front = S(-z, -0.03, 0.05), fore = S(-z, 0.03, 0.075), X = x, Y = y;
  // eyes: grow, shift and tilt as a whole, so lids stay on the eyeballs
  const ex = ax - E[0], ey = Y - E[1], eye = (1 - S(Math.hypot(ex, ey * 1.25), 0.0165, 0.029)) * fore;
  let dx = 0, dy = 0, dz = 0;
  dx += s * (ex * g('eyes') + g('apart') * mm - ey * g('tilt') * 0.055) * eye; dy += (ey * g('eyes') + ex * g('tilt') * 0.055 + g('eyeY') * mm) * eye; dz += (z + 0.0715) * g('eyes') * eye;
  // nose, in its own small box
  const n = at(X, 0, 0.021) * at(Y, -0.033, 0.0155) * fore, b = at(X, 0, 0.0135) * at(Y, -0.006, 0.019) * fore;
  dx += X * (g('noseW') * n + g('bridgeW') * b); dz -= (g('tip') * at(X, 0, 0.011) * at(Y, -0.031, 0.0125) + g('bridge') * b) * mm * fore; dy += g('tipUp') * mm * at(X, 0, 0.0115) * at(Y, -0.034, 0.012) * fore;
  // mouth
  const m = at(X, 0, 0.033) * at(Y, -0.066, 0.0145) * fore; dx += X * g('mouthW') * m; dy += (Y + 0.065) * g('lips') * at(X, 0, 0.031) * at(Y, -0.065, 0.0125) * fore; dz -= g('pout') * mm * at(X, 0, 0.024) * at(Y, -0.066, 0.0125) * fore;
  // widths, seen from the front, eased off towards the back of the head
  const side = 0.45 + 0.55 * S(-z, -0.06, 0.02); dx += X * side * (g('temple') * at(Y, 0.045, 0.034) + g('cheek') * at(Y, -0.018, 0.026) + g('jaw') * at(Y, -0.068, 0.025) + g('chinW') * at(Y, -0.102, 0.017));
  // relief
  dz -= (g('brow') * at(ax, 0.024, 0.026) * at(Y, 0.023, 0.0095) + g('chinOut') * S(-Y, 0.074, 0.094) * at(X, 0, 0.034) + g('front') * at(X, 0, 0.05) * at(Y, 0.066, 0.026) + g('mid') * at(X, 0, 0.045) * at(Y, -0.05, 0.026)) * mm * fore;
  const fat = at(ax, 0.046, 0.021) * at(Y, -0.058, 0.021) * S(-z, 0, 0.05) * mm * g('fat'); dx += s * fat * 0.6; dz -= fat * 0.8;
  // heights: everything under a stretched part moves down with it
  dy -= (g('nose') * S(-Y, 0.004, 0.04) + g('lip') * S(-Y, 0.043, 0.058) + g('chin') * S(-Y, 0.077, 0.1)) * mm * front; dy += g('forehead') * mm * S(Y, 0.02, 0.092);
  p.set(x + dx, Y + dy + MID, z + dz); return p;
}

const P = new THREE.Vector3(), Q = new THREE.Vector3(), R = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Vector3(), kept = new WeakMap();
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
    if (exact) { // turn the normal by how the warp bends the surface here
      const a = Math.abs(N.x) < 0.7 ? R.set(1, 0, 0) : R.set(0, 1, 0), u = new THREE.Vector3().crossVectors(N, a).normalize(), v = new THREE.Vector3().crossVectors(N, u);
      u.multiplyScalar(e).add(P); v.multiplyScalar(e).add(P); warp(form, u).sub(Q); warp(form, v).sub(Q); M.crossVectors(u, v); if (M.lengthSq() > 0) N.copy(M).normalize();
    }
    N.toArray(out, i * 3);
  }
  if (m.determinant() < 0) turn(g, n, pos, out); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return mine[who] = g;
}
