// Sweeps: tubes and bands that follow the skeleton.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { lerp, smoothstep } = THREE.MathUtils;
export const NAMES = ['hips', 'chest', 'neck', 'head', 'armR', 'foreR', 'handR', 'legR', 'shinR', 'footR', 'armL', 'foreL', 'handL', 'legL', 'shinL', 'footL'], IDX = Object.fromEntries(NAMES.map((n, i) => [n, i])); // the order the meshes were packed in

// Rotation whose -Y runs along dir and whose +Z leans toward ref.
export function frame(dir, ref) {
  const y = dir.clone().negate().normalize();
  const x = y.clone().cross(ref).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
export const BACK = V(0, 0, 1);
// Interpolates [t, a, b, ...] rows smoothly.
export function sample(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const a = keys[i - 1], b = keys[i], k = (t - a[0]) / (b[0] - a[0]);
    const p = keys[i - 2] || a, n = keys[i + 1] || b;
    return a.slice(1).map((_, j) => {
      const [p0, p1, p2, p3] = [p[j + 1], a[j + 1], b[j + 1], n[j + 1]];
      return p1 + 0.5 * k * (p2 - p0 + k * (2 * p0 - 5 * p1 + 4 * p2 - p3 + k * (3 * (p1 - p2) + p3 - p0)));
    });
  }
  return keys.at(-1).slice(1);
}

// Skins a tube over n rings. ring(t) -> { c, rx, rz, x, z, w: [bone, weight, bone, weight] }
export function loft(ring, n, seg, uv = [1, 1], caps = [true, true], square = 2) {
  const pos = [], uvs = [], si = [], sw = [], idx = [];
  const push = (p, u, v, w) => {
    pos.push(p.x, p.y, p.z); uvs.push(u, v);
    si.push(IDX[w[0]], IDX[w[2] ?? w[0]], 0, 0); sw.push(w[1], w[3] ?? 0, 0, 0);
  };
  for (let i = 0; i <= n; i++) {
    const r = ring(i / n);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / square;
      push(r.c.clone().addScaledVector(r.x, Math.sign(c) * Math.abs(c) ** e * r.rx)
        .addScaledVector(r.z, Math.sign(s) * Math.abs(s) ** e * r.rz), (j / seg) * uv[0], (i / n) * uv[1], r.w);
    }
  }
  const W = seg + 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) {
    const a = i * W + j, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  caps.forEach((on, k) => {
    if (!on) return;
    const r = ring(k), c = pos.length / 3; push(r.c, 0, k, r.w);
    for (let j = 0; j < seg; j++) { const a = k * n * W + j; k ? idx.push(c, a, a + 1) : idx.push(c, a + 1, a); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  // Rings must wind outward whichever way the tube runs.
  const q = ring(0), d = ring(1).c.clone().sub(q.c);
  if (q.x.clone().cross(q.z).dot(d) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; // hide the seam
  for (let i = 0; i <= n; i++) {
    const a = i * W, b = a + seg, v = V().fromBufferAttribute(N, a).add(V().fromBufferAttribute(N, b)).normalize();
    N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}

export const X = V(1, 0, 0), Z = V(0, 0, 1);
export function vertical(keys, y0, y1, weights, wrinkle = () => 0) {
  return (t) => {
    const y = lerp(y0, y1, t), [rx, rz, z = 0, x = 0] = sample(keys, y), k = wrinkle(y);
    return { c: V(x, y, z), rx: rx + k, rz: rz + k, x: X, z: Z, w: weights(y) };
  };
}
export const torsoWeights = (y) => { const k = smoothstep(y, 1.0, 1.25); return ['hips', 1 - k, 'chest', k]; };

// A flat band swept along a path that wraps the body; it bulges away from the spine.
export function band(points, closed, size, weights, n = 60, seg = 12) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  return loft((t) => {
    const u = closed ? t % 1 : t, c = curve.getPoint(u), T = curve.getTangent(u), out = V(c.x, 0, c.z - 0.01).normalize();
    const x = out.clone().cross(T).normalize(), [w, d] = size(u);
    return { c, rx: w, rz: d, x, z: T.clone().cross(x), w: weights(c.y) };
  }, n, seg, [1, 4], closed ? [false, false] : [true, true], 2.4);
}
