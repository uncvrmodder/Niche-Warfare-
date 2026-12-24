// The player character: a skinned body built in code, posed from the head and two hands.
import * as THREE from 'three';
import * as TX from './textures.js';
import { createGun } from './gun.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { lerp, clamp, smoothstep } = THREE.MathUtils;
export const EYE_HEIGHT = 1.66;

// Rest pose in metres. The character faces -Z, so its right side is +X.
const ARM_DIR = (s) => V(s * Math.cos(0.9), -Math.sin(0.9), 0);
const UPPER = 0.28, FORE = 0.255, THIGH = 0.42, SHIN = 0.41;
const J = { hips: V(0, 0.95, 0), chest: V(0, 1.25, 0), neck: V(0, 1.48, 0.015), head: V(0, 1.56, 0) };
for (const [k, s] of [['R', 1], ['L', -1]]) {
  J['arm' + k] = V(s * 0.168, 1.412, 0.008);
  J['fore' + k] = J['arm' + k].clone().addScaledVector(ARM_DIR(s), UPPER);
  J['hand' + k] = J['fore' + k].clone().addScaledVector(ARM_DIR(s), FORE);
  J['leg' + k] = V(s * 0.085, 0.92, 0);
  J['shin' + k] = V(s * 0.085, 0.92 - THIGH, 0);
  J['foot' + k] = V(s * 0.085, 0.92 - THIGH - SHIN, 0);
}
const NAMES = Object.keys(J), IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));

// Rotation whose -Y runs along dir and whose +Z leans toward ref.
function frame(dir, ref) {
  const y = dir.clone().negate().normalize();
  const x = y.clone().cross(ref).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
}
const BACK = V(0, 0, 1);
const ARM_BIND = { R: frame(ARM_DIR(1), BACK).invert(), L: frame(ARM_DIR(-1), BACK).invert() };
const LEG_BIND = frame(V(0, -1, 0), BACK).invert();
// Hands are modelled pointing down -Z, thumb up.
const handFrame = (dir, up) => {
  const z = dir.clone().negate(), x = up.clone().cross(z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
};
const HAND_BIND = { R: handFrame(ARM_DIR(1), V(0, 0, -1)).invert(), L: handFrame(ARM_DIR(-1), V(0, 0, -1)).invert() };

// Interpolates [t, a, b, ...] rows smoothly.
function sample(keys, t) {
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
function loft(ring, n, seg, uv = [1, 1], caps = [true, true], square = 2) {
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

const X = V(1, 0, 0), Z = V(0, 0, 1);
const TORSO = [ // height, half width, half depth, z offset
  [0.955, 0.153, 0.104, 0], [1.05, 0.143, 0.097, 0], [1.15, 0.148, 0.102, 0], [1.27, 0.166, 0.112, 0],
  [1.35, 0.176, 0.111, 0.003], [1.41, 0.182, 0.095, 0.008], [1.445, 0.158, 0.076, 0.012], [1.475, 0.096, 0.062, 0.014], [1.5, 0.057, 0.058, 0.014]];

function vertical(keys, y0, y1, weights, wrinkle = () => 0) {
  return (t) => {
    const y = lerp(y0, y1, t), [rx, rz, z = 0, x = 0] = sample(keys, y), k = wrinkle(y);
    return { c: V(x, y, z), rx: rx + k, rz: rz + k, x: X, z: Z, w: weights(y) };
  };
}
const torsoWeights = (y) => { const k = smoothstep(y, 1.0, 1.25); return ['hips', 1 - k, 'chest', k]; };

function armRing(side, s, keys, from, to, wrinkle = () => 0) {
  const dir = ARM_DIR(s), across = dir.clone().cross(BACK).normalize();
  return (t) => {
    const d = lerp(from, to, t), [r1, r2] = sample(keys, d), k = wrinkle(d);
    let w;
    if (d < 0.07) { const q = smoothstep(d, -0.07, 0.07); w = ['chest', 1 - q, 'arm' + side, q]; }
    else if (d < 0.4) { const q = smoothstep(d, UPPER - 0.05, UPPER + 0.05); w = ['arm' + side, 1 - q, 'fore' + side, q]; }
    else { const q = smoothstep(d, 0.47, 0.545); w = ['fore' + side, 1 - q, 'hand' + side, q]; }
    return { c: J['arm' + side].clone().addScaledVector(dir, d), rx: r1 + k, rz: r2 + k, x: across, z: BACK, w };
  };
}

// ---- Head ------------------------------------------------------------------------------------
const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
const HEAD_MID = 0.095; // face centre above the head joint

function headGeometry() {
  const nu = 104, nv = 84, pos = [], uv = [], idx = [];
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
    const v = (i / nv) * Math.PI, t = (j / nu) * 2 - 1;
    const a = Math.sign(t) * Math.abs(t) ** 1.45 * Math.PI; // more detail at the front
    const y = Math.cos(v), sx = Math.sin(v) * Math.sin(a), sz = -Math.sin(v) * Math.cos(a);
    const low = smoothstep(-y, 0.1, 0.95), front = smoothstep(-sz, 0.05, 0.6);
    let px = Math.sign(sx) * Math.abs(sx) ** 0.92 * 0.075 * (1 - 0.24 * low), py = y * (y > 0 ? 0.108 : 0.113);
    let pz = sz > 0 ? sz * 0.1 * (1 - 0.35 * low) : -(Math.abs(sz) ** 0.82) * (0.089 - 0.006 * low);
    const ax = Math.abs(px);
    let f = 0;
    const tip = smoothstep(-py, -0.018, 0.027);
    f += bump(px, 0, 0, 0, 0.0085 + 0.003 * tip, 1) * (0.005 + 0.017 * tip) * smoothstep(-py, -0.03, -0.004) * (1 - smoothstep(-py, 0.026, 0.036));
    f += bump(ax, py, 0.011, -0.028, 0.006, 0.006) * 0.006;
    f -= bump(ax, py, 0.031, 0.006, 0.017, 0.011) * 0.0075;
    f += bump(ax, py, 0.031, 0.004, 0.012, 0.0075) * 0.0035;
    f += bump(ax, py, 0.028, 0.025, 0.024, 0.008) * 0.0035;
    f += bump(ax, py, 0.045, -0.018, 0.014, 0.014) * 0.004;
    f -= bump(ax, py, 0.044, -0.052, 0.014, 0.018) * 0.004;
    f += bump(px, py, 0, -0.0525, 0.02, 0.0045) * 0.005 + bump(px, py, 0, -0.0605, 0.017, 0.0045) * 0.005;
    f -= bump(px, py, 0, -0.071, 0.017, 0.005) * 0.002;
    f += bump(px, py, 0, -0.095, 0.02, 0.014) * 0.006;
    pz -= f * front;
    pos.push(px, py + HEAD_MID, pz); uv.push(px / 0.2 + 0.5, py / 0.26 + 0.5);
  }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
    const a = i * (nu + 1) + j, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const BLONDE = new THREE.Color('#e9dfc3'), SAND = new THREE.Color('#a48a62'), INK = new THREE.Color('#14100f');
function hairColor(y, jitter, tint) {
  const k = y + jitter, c = new THREE.Color();
  if (k > -0.015) c.lerpColors(SAND, BLONDE, smoothstep(k, -0.015, 0.03)); else c.lerpColors(INK, SAND, smoothstep(k, -0.05, -0.015));
  return c.multiplyScalar(tint);
}

// Centre-parted hair: overlapping locks that fall from the parting to the shoulders.
function hairGeometry() {
  const r = TX.rng(77), pos = [], col = [], idx = [];
  const at = (az, el, k) => V(Math.sin(az) * Math.cos(el) * 0.079 * k, Math.sin(el) * 0.113 * k, -Math.cos(az) * Math.cos(el) * 0.1 * k);
  const lock = (side, az, width, length, puff, part) => {
    const root = at(part > 0.5 ? Math.PI : 0, lerp(0.74, Math.PI / 2, 1 - Math.abs(part * 2 - 1)), 1.045);
    root.x += side * 0.002;
    const A = side * az, out = 1.1 + puff;
    const pts = [root, at(A, 0.95, 1.07 + puff * 0.6), at(A, 0.45, out), at(A, -0.05, out + 0.05)];
    const end = at(A, -0.05, out + 0.05 + r() * 0.24);
    end.y = -length; pts.push(end.clone().setY(-length * 0.55).multiplyScalar(1.02), end);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = 16, m = 4;
    const jit = (r() - 0.5) * 0.03, tint = 0.86 + r() * 0.2, base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t), tan = curve.getTangent(t);
      const normal = V(p.x, p.y > 0 ? p.y : 0, p.z).normalize(), side3 = tan.cross(normal).normalize();
      const w = width * (0.45 + 0.55 * smoothstep(t, 0, 0.25)) * (1 - 0.92 * smoothstep(t, 0.62, 1));
      const c = hairColor(p.y, jit, tint);
      for (let j = 0; j <= m; j++) {
        const u = (j / m) * 2 - 1, q = p.clone().addScaledVector(side3, u * w).addScaledVector(normal, (1 - u * u) * w * 0.38);
        pos.push(q.x, q.y + HEAD_MID, q.z);
        const sh = 0.8 + 0.2 * (1 - u * u); col.push(c.r * sh, c.g * sh, c.b * sh);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j, b = a + m + 1; idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 19; i++) {
      const f = (i + r() * 0.7) / 19, az = lerp(0.82, Math.PI + 0.08, f);
      lock(side, az, 0.011 + r() * 0.006, 0.12 + r() * 0.075, layer * 0.045 + r() * 0.03, clamp(f * 0.9 + r() * 0.1, 0, 1));
    }
    for (let i = 0; i < 13; i++) // curtain pieces that frame the face
      lock(side, 0.42 + r() * 0.42, 0.004 + r() * 0.006, 0.07 + r() * 0.09, 0.05 + r() * 0.06, r() * 0.12);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---- Hands and accessories --------------------------------------------------------------------
function handGroup(s, mat, gripping) {
  const g = new THREE.Group();
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const bone = (a, b, r) => {
    const m = add(new THREE.CapsuleGeometry(r, a.distanceTo(b), 4, 10), 0, 0, 0);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
  };
  const chain = (r, ...p) => { for (let i = 1; i < p.length; i++) bone(p[i - 1], p[i], r * (1 - 0.07 * i)); };
  // The hand's origin is the wrist; the palm sits on the outside, and fingers wrap toward the other side.
  const o = s * 0.022, palm = add(new THREE.SphereGeometry(1, 20, 16), o, -0.004, -0.048);
  palm.scale.set(0.0165, 0.041, 0.052);
  add(new THREE.SphereGeometry(1, 16, 12), s * 0.008, 0, -0.006).scale.set(0.0195, 0.0255, 0.042);
  for (let i = 0; i < 4; i++) {
    const y = 0.026 - i * 0.0195, r = 0.0092 - (i === 3 ? 0.0014 : 0);
    if (gripping && i === 0) chain(r, V(o, y + 0.004, -0.082), V(o, y + 0.006, -0.118), V(s * 0.012, y + 0.003, -0.132), V(-s * 0.002, y, -0.128));
    else if (gripping) chain(r, V(o, y, -0.078), V(s * 0.019, y, -0.109), V(-s * 0.012, y, -0.114), V(-s * 0.021, y, -0.088));
    else { const k = 1 - Math.abs(i - 1) * 0.08; chain(r, V(o, y, -0.085), V(s * 0.017, y, -0.085 - 0.036 * k), V(s * 0.003, y - 0.002, -0.085 - 0.06 * k), V(-s * 0.013, y - 0.003, -0.085 - 0.068 * k)); }
  }
  if (gripping) chain(0.0108, V(s * 0.012, 0.018, -0.03), V(-s * 0.012, 0.036, -0.056), V(-s * 0.02, 0.036, -0.094));
  else chain(0.0108, V(s * 0.012, 0.018, -0.03), V(-s * 0.01, 0.042, -0.055), V(-s * 0.014, 0.05, -0.085));
  return g;
}

function bagGroup() {
  const g = new THREE.Group();
  const canvas = new THREE.MeshStandardMaterial({ map: TX.canvasTexture(), roughness: 0.85 });
  canvas.map.repeat.set(11, 11);
  const leather = new THREE.MeshStandardMaterial({ color: 0x3f2a1c, roughness: 0.55 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d8f92, metalness: 0.9, roughness: 0.3 });
  const shape = new THREE.Shape();
  shape.moveTo(-0.155, 0.03); shape.quadraticCurveTo(0, 0.052, 0.155, 0.03);
  shape.bezierCurveTo(0.14, -0.03, 0.08, -0.078, 0, -0.078); shape.bezierCurveTo(-0.08, -0.078, -0.14, -0.03, -0.155, 0.03);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelSize: 0.009, bevelThickness: 0.014, bevelSegments: 4, curveSegments: 24 });
  const body = new THREE.Mesh(geo, canvas);
  const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shape.getSpacedPoints(48).slice(0, -1).map((p) => V(p.x * 1.05, p.y * 1.08, 0.009)), true), 96, 0.0032, 6, true), leather);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.0035, 0.002), metal); zip.position.set(0, 0.022, 0.0335);
  const pull = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.03, 0.003), leather); pull.position.set(0.085, 0.006, 0.035);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.003), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 })); tag.position.set(0, -0.012, 0.0335);
  g.add(body, rim, zip, pull, tag);
  for (const m of g.children) m.castShadow = true;
  return g;
}

function strapGeometry() { // ribbon from the left shoulder, around to under the right arm
  const pos = [], uv = [], idx = [], n = 80, line = (x) => 1.285 - 1.0 * x;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2; let y = 1.28, p;
    for (let k = 0; k < 40; k++) { const [rx, rz, z] = sample(TORSO, y); p = V(Math.cos(a) * rx * 1.05, y, Math.sin(a) * rz * 1.08 + z); y = lerp(y, clamp(line(p.x), 1.08, 1.45), 0.3); }
    const across = V(0.7, 0.7, 0).multiplyScalar(0.016);
    for (const s of [-1, 1]) { pos.push(p.x + across.x * s, p.y + across.y * s, p.z); uv.push(i, (s + 1) / 2); }
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

function bootGeometries(k, s) {
  const x = J['foot' + k].x, w = ['foot' + k, 1], up = V(0, 1, 0);
  const keys = [[-0.205, 0.024, 0.016, 0.022], [-0.19, 0.036, 0.024, 0.027], [-0.13, 0.044, 0.032, 0.034], [-0.06, 0.04, 0.045, 0.05], [0, 0.038, 0.058, 0.07], [0.045, 0.036, 0.055, 0.072], [0.062, 0.022, 0.035, 0.07]];
  const foot = loft((t) => { const z = lerp(-0.205, 0.062, t), [a, b, y] = sample(keys, z); return { c: V(x, y + 0.004, z), rx: a, rz: b, x: X, z: up, w }; }, 28, 24, [1, 1], [true, true], 2.5);
  const shaft = loft(vertical([[0.07, 0.044, 0.052, 0.012, x], [0.14, 0.042, 0.047, 0.006, x], [0.23, 0.048, 0.052, 0, x]], 0.07, 0.23,
    (y) => { const q = smoothstep(y, 0.08, 0.17); return ['foot' + k, 1 - q, 'shin' + k, q]; }), 10, 24);
  const heel = loft((t) => ({ c: V(x, lerp(0.001, 0.05, t), 0.036), rx: 0.034, rz: 0.028, x: X, z: Z, w }), 1, 20, [1, 1], [true, true], 4);
  return [foot, shaft, heel];
}

// ---- Avatar ------------------------------------------------------------------------------------
let shared;
function assets() {
  if (shared) return shared;
  const shirt = new THREE.MeshStandardMaterial({ map: TX.shirtTexture(), roughness: 0.62 });
  const pants = new THREE.MeshStandardMaterial({ map: TX.pantsTexture(), bumpMap: TX.pantsBump(), bumpScale: 1, metalness: 0.85, roughness: 0.3 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe3bda6, roughness: 0.6 });
  const black = new THREE.MeshStandardMaterial({ color: 0x131315, roughness: 0.85 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.33 });
  const body = [];
  const add = (geo, mat) => body.push([geo, mat]);
  add(loft(vertical(TORSO, 0.955, 1.5, torsoWeights, (y) => 0.0016 * Math.sin(y * 95) * (1 - smoothstep(y, 1.0, 1.2))), 44, 48, [5, 3], [true, false], 2.25), shirt);
  add(loft(vertical([[0.9, 0.149, 0.1], [0.965, 0.147, 0.099]], 0.9, 0.965, () => ['hips', 1]), 3, 40, [1, 1], [false, false], 2.25), black);
  add(loft(vertical([[0.79, 0.075, 0.05], [0.815, 0.13, 0.092], [0.86, 0.154, 0.107], [0.925, 0.152, 0.104]], 0.79, 0.925, () => ['hips', 1]), 12, 40, [2.8, 0.4], [true, true], 2.25), pants);
  add(loft(vertical([[1.44, 0.054, 0.056, 0.018], [1.52, 0.048, 0.052, 0.018], [1.6, 0.049, 0.055, 0.014]], 1.44, 1.6,
    (y) => { const q = smoothstep(y, 1.47, 1.57); return y < 1.46 ? ['chest', 1] : ['neck', 1 - q, 'head', q]; }), 12, 28), skin);
  for (const [k, s] of [['R', 1], ['L', -1]]) {
    const armMat = new THREE.MeshStandardMaterial({ map: k === 'R' ? TX.armTexture() : null, color: k === 'R' ? 0xffffff : 0xe3bda6, roughness: 0.6 });
    const arm = [[0, 0.046, 0.05], [0.1, 0.044, 0.049], [0.2, 0.039, 0.043], [0.28, 0.036, 0.037], [0.34, 0.036, 0.039], [0.44, 0.029, 0.031], [0.52, 0.022, 0.027], [0.55, 0.02, 0.026]];
    add(loft(armRing(k, s, arm, 0.04, 0.55), 36, 24, [1, -1]), armMat);
    const sleeve = [[-0.05, 0.012, 0.02], [-0.025, 0.036, 0.046], [0.01, 0.049, 0.059], [0.06, 0.053, 0.059], [0.12, 0.05, 0.055], [0.185, 0.049, 0.053]];
    add(loft(armRing(k, s, sleeve, -0.05, 0.185, (d) => 0.0012 * Math.sin(d * 130)), 20, 28, [2.4, 1.4], [true, false]), shirt);
    const x = s * 0.085;
    const leg = [[0.13, 0.057, 0.06, 0, x], [0.3, 0.056, 0.061, 0.004, x], [0.42, 0.057, 0.062, 0.002, x], [0.5, 0.059, 0.064, -0.004, x], [0.7, 0.073, 0.082, 0, x], [0.86, 0.079, 0.098, 0.002, x * 0.92]];
    const w = (y) => { if (y > 0.7) { const q = smoothstep(y, 0.8, 0.94); return ['leg' + k, 1 - q, 'hips', q]; } const q = smoothstep(y, 0.44, 0.56); return ['shin' + k, 1 - q, 'leg' + k, q]; };
    // fabric stacks up above the boots
    const stack = (y) => (0.0058 * Math.sin(y * 165 + s) + 0.002 * Math.sin(y * 73)) * (1 - smoothstep(y, 0.24, 0.5)) + 0.0014 * Math.sin(y * 60 + s);
    add(loft(vertical(leg, 0.13, 0.86, w, stack), 100, 32, [1.4, 2.4], [true, true]), pants);
    for (const g of bootGeometries(k, s)) add(g, boot);
  }
  shared = { body, skin, head: headGeometry(), hair: hairGeometry(), face: TX.faceTexture(), strap: strapGeometry(),
    strapMat: new THREE.MeshStandardMaterial({ map: TX.strapTexture(), roughness: 0.8, side: THREE.DoubleSide }) };
  return shared;
}

export class Avatar {
  constructor() {
    const a = assets();
    this.group = new THREE.Group();
    this.bones = {};
    for (const n of NAMES) { const b = this.bones[n] = new THREE.Bone(); b.position.copy(J[n]); this.group.add(b); }
    this.group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(NAMES.map((n) => this.bones[n]));
    for (const [geo, mat] of a.body) {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
      this.group.add(m); m.bind(skeleton);
    }
    this.headMats = [
      new THREE.MeshStandardMaterial({ map: a.face, roughness: 0.58 }),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })];
    [a.head, a.hair].forEach((geo, i) => {
      const m = new THREE.Mesh(geo, this.headMats[i]); m.castShadow = true; m.receiveShadow = i === 0; this.bones.head.add(m);
    });
    const bag = bagGroup(); // modelled facing +Z, worn facing -Z
    bag.position.set(0.035, 1.25 - J.chest.y, -0.113); bag.scale.setScalar(0.92); bag.rotation.set(0, Math.PI, 0); bag.rotateZ(0.8);
    const strap = new THREE.Mesh(a.strap, a.strapMat); strap.position.copy(J.chest).negate(); strap.castShadow = true;
    this.bones.chest.add(bag, strap);

    this.hands = {};
    for (const [k, s] of [['R', 1], ['L', -1]]) { this.hands[k] = handGroup(s, a.skin, k === 'R'); this.group.add(this.hands[k]); }
    this.gun = createGun(); this.gun.group.position.set(0, 0, -0.088); this.hands.R.add(this.gun.group);
    const watch = new THREE.Mesh(new THREE.TorusGeometry(0.0255, 0.0045, 8, 24), new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.95, roughness: 0.25 }));
    watch.scale.set(0.95, 1.1, 1.6); watch.position.z = 0.016; this.hands.R.add(watch);

    this.yaw = null; this.phase = 0; this.stride = 0; this.velocity = V(); this.last = V();
  }

  // In first person the head still casts a shadow but is not drawn.
  setHeadVisible(on) { for (const m of this.headMats) { m.colorWrite = on; m.depthWrite = on; } }

  setBone(name, pos, quat) { this.bones[name].position.copy(pos); this.bones[name].quaternion.copy(quat); }

  limb(a, b, l1, l2, pole) { // returns the elbow or knee position
    const d = b.clone().sub(a), dist = Math.max(d.length(), 0.05), k = Math.max(1, dist / ((l1 + l2) * 0.999));
    l1 *= k; l2 *= k; d.normalize();
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const out = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return { mid: a.clone().addScaledVector(d, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along))), out };
  }

  // eye: {p, q}; hands: {R: {p, q} | null, L: ...} where p is the grip. All in world space.
  pose(dt, eye, hands, scale = 1, kick = 0, pull = 0) {
    this.group.scale.setScalar(scale);
    const e = eye.p.clone().divideScalar(scale), q = eye.q;
    const fwd = V(0, 0, -1).applyQuaternion(q), up = V(0, 1, 0).applyQuaternion(q);
    // Looking straight up or down leaves no usable heading, so borrow it from the top of the head.
    const flat = fwd.clone().addScaledVector(up, -fwd.y).setY(0);
    const want = Math.atan2(-flat.x, -flat.z);
    if (this.yaw === null) { this.yaw = want; this.last.copy(e); }
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += turn * (Math.abs(turn) > 1 ? 1 - Math.abs(1 / turn) : 1 - Math.exp(-dt * 7));
    const yawQ = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw);
    const local = (x, y, z) => V(x, y, z).applyQuaternion(yawQ);

    const moved = e.clone().sub(this.last).setY(0).divideScalar(Math.max(dt, 1e-3)); this.last.copy(e);
    if (moved.length() > 12) moved.set(0, 0, 0); // teleport or snap turn
    this.velocity.lerp(moved, 1 - Math.exp(-dt * 10));

    // Head, then a spine that leans as the player crouches.
    const head = e.clone().sub(V(0, EYE_HEIGHT - J.head.y, -0.088).applyQuaternion(q));
    const drop = clamp(J.head.y - head.y, 0, 1.2), lean = Math.min(drop * 0.9, 0.7);
    const neck = head.clone().add(local(0, -0.08, 0.015));
    const spineQ = yawQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, -lean));
    const hipQ = yawQ.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, -lean * 0.6));
    const spine = (joint) => neck.clone().add(joint.clone().sub(J.neck).applyQuaternion(spineQ));
    const hips = spine(J.hips);
    if (hips.y < 0.2) hips.y = 0.2;
    this.setBone('head', head, q); this.setBone('neck', neck, spineQ.clone().slerp(q, 0.4));
    this.setBone('chest', spine(J.chest), spineQ); this.setBone('hips', hips, hipQ);

    // Legs: a walk cycle that follows the actual direction of travel.
    const speed = this.velocity.length();
    this.stride = lerp(this.stride, clamp(speed / 2.2, 0, 1), 1 - Math.exp(-dt * 9));
    this.phase += dt * (3 + speed * 2.6);
    const dir = speed > 0.05 ? this.velocity.clone().divideScalar(speed) : V();
    for (const [k, s] of [['R', 1], ['L', -1]]) {
      const ph = this.phase + (s > 0 ? 0 : Math.PI), lift = Math.max(0, Math.cos(ph)) * this.stride;
      const hip = hips.clone().add(J['leg' + k].clone().sub(J.hips).applyQuaternion(hipQ));
      const foot = hips.clone().setY(0).add(local(s * 0.105, 0, drop * -0.12 + (s > 0 ? 0.03 : -0.03)))
        .addScaledVector(dir, Math.sin(ph) * 0.27 * this.stride);
      foot.y = J.footR.y + lift * 0.13;
      const toe = local(s * 0.35, 0, -1).normalize(), L = this.limb(hip, foot, THIGH, SHIN, toe);
      const back = L.out.clone().negate();
      this.setBone('leg' + k, hip, frame(L.mid.clone().sub(hip), back).multiply(LEG_BIND));
      this.setBone('shin' + k, L.mid, frame(foot.clone().sub(L.mid), back).multiply(LEG_BIND));
      this.setBone('foot' + k, foot, yawQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-lift * 0.45, -s * 0.16, 0, 'YXZ'))));
    }

    for (const [k, s] of [['R', 1], ['L', -1]]) {
      const shoulder = spine(J['arm' + k]);
      let wrist, hq;
      if (hands[k]) {
        hq = hands[k].q.clone(); wrist = hands[k].p.clone().divideScalar(scale).add(V(0, 0, 0.088).applyQuaternion(hq));
      } else { // hang at the side, swinging with the walk
        const swing = Math.sin(this.phase + (s > 0 ? Math.PI : 0)) * 0.35 * this.stride;
        const d = local(s * 0.16, -1, -0.12 - swing).normalize();
        wrist = shoulder.clone().addScaledVector(d, 0.52); hq = handFrame(d, local(0, 0, -1));
      }
      const reach = wrist.clone().sub(shoulder), far = reach.length() - (UPPER + FORE);
      if (far > 0) shoulder.addScaledVector(reach.normalize(), Math.min(far, 0.06));
      const A = this.limb(shoulder, wrist, UPPER, FORE, local(s * 0.45, -1, 0.35));
      const roll = A.out.clone().addScaledVector(V(0, 1, 0).applyQuaternion(hq), -0.8);
      this.setBone('arm' + k, shoulder, frame(A.mid.clone().sub(shoulder), A.out).multiply(ARM_BIND[k]));
      this.setBone('fore' + k, A.mid, frame(wrist.clone().sub(A.mid), roll).multiply(ARM_BIND[k]));
      this.setBone('hand' + k, wrist, hq.clone().multiply(HAND_BIND[k]));
      this.hands[k].position.copy(wrist); this.hands[k].quaternion.copy(hq);
    }
    this.gun.update(kick, pull);
  }
}
