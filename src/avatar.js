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
  J['arm' + k] = V(s * 0.168, 1.42, 0.008);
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
const TORSO = [ // a loose tee: height, half width, half depth, z offset
  [0.945, 0.17, 0.118, 0.002], [1.05, 0.165, 0.113, 0], [1.15, 0.166, 0.112, 0], [1.27, 0.176, 0.117, 0],
  [1.35, 0.182, 0.113, 0.003], [1.415, 0.188, 0.097, 0.008], [1.455, 0.163, 0.077, 0.012], [1.488, 0.1, 0.064, 0.014], [1.512, 0.058, 0.06, 0.015]];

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
const EYE = V(0.0315, 0.005, -0.0715), EYE_R = 0.0122;

// Skull and jaw outline by height: half width, depth in front, depth behind.
const SKULL = [
  // Below the nose the sides taper to the jaw corner; the jaw's edge itself is cut by JAW_EDGE.
[-0.1075, 0.0588, 0.0825, 0.06], [-0.081, 0.061, 0.0845, 0.066], [-0.064, 0.063, 0.0855, 0.072], [-0.045, 0.0662, 0.086, 0.083], [-0.02, 0.0695, 0.087, 0.096], [0.005, 0.0715, 0.088, 0.101], [0.03, 0.0735, 0.0895, 0.101],
  [0.06, 0.071, 0.083, 0.093], [0.085, 0.057, 0.064, 0.074], [0.098, 0.04, 0.044, 0.052], [0.105, 0.0225, 0.025, 0.03], [0.108, 0.002, 0.002, 0.003]];
// Height of the jaw's lower edge by distance from the middle: narrow flat chin, long straight diagonal, corner level with the mouth.
// Traced from the reference, scaled by the distance between the pupils.
const JAW_EDGE = [[0.0000, -0.1036], [0.0092, -0.1033], [0.0162, -0.1013], [0.0230, -0.0974], [0.0288, -0.0923], [0.0344, -0.0872], [0.0417, -0.0819], [0.0481, -0.0768], [0.0546, -0.0702], [0.0598, -0.0638]];
// Hair hangs from its own copy of the outline, so reshaping the jaw never moves it.
const HAIR_FORM = [
  [-0.116, 0.004, 0.044, -0.03], [-0.1145, 0.0155, 0.062, -0.012], [-0.11, 0.025, 0.0735, 0.004], [-0.1, 0.034, 0.081, 0.022], [-0.085, 0.0442, 0.0845, 0.042],
  [-0.065, 0.0538, 0.0855, 0.064], [-0.045, 0.0608, 0.086, 0.083], [-0.02, 0.0672, 0.087, 0.096], [0.005, 0.0715, 0.088, 0.101], [0.03, 0.0735, 0.0895, 0.101],
  [0.06, 0.071, 0.083, 0.093], [0.085, 0.057, 0.064, 0.074], [0.098, 0.04, 0.044, 0.052], [0.105, 0.0225, 0.025, 0.03], [0.108, 0.002, 0.002, 0.003]];

// Side view down the middle of the face, traced from the profile references: [height, distance in front of the head's axis].
const PROFILE = [[0.05, 0.0888], [0.03, 0.0922], [0.018, 0.095], [0.012, 0.095], [0.005, 0.0925], [-0.0016, 0.091], [-0.007, 0.0918], [-0.012, 0.0943], [-0.0205, 0.0984], [-0.027, 0.1022], [-0.032, 0.1054],
  [-0.036, 0.107], [-0.0395, 0.1063], [-0.0423, 0.1034], [-0.0445, 0.099], [-0.0465, 0.0946], [-0.049, 0.0933], [-0.053, 0.0937], [-0.0565, 0.0949], [-0.06, 0.0955], [-0.063, 0.0942], [-0.065, 0.0922], [-0.067, 0.0926], [-0.07, 0.0932],
  [-0.073, 0.0919], [-0.076, 0.088], [-0.08, 0.0854], [-0.085, 0.085], [-0.091, 0.0857], [-0.096, 0.0848], [-0.1, 0.0815], [-0.1036, 0.077]].reverse();
// How far to each side the traced profile reaches: narrow along the nose, wide over the brow, lips and chin.
const PROFILE_REACH = [[-0.104, 0.024], [-0.092, 0.019], [-0.078, 0.02], [-0.066, 0.024], [-0.06, 0.022], [-0.054, 0.0155], [-0.049, 0.0105], [-0.044, 0.0088], [-0.036, 0.0086], [-0.025, 0.008], [-0.01, 0.0075], [0.005, 0.008], [0.018, 0.02], [0.04, 0.03]];
function profileShift(px, py) {
  const now = sample(SKULL, py)[1] + face(0, py), want = sample(PROFILE, py)[0];
  return (want - now) * (1 - smoothstep(py, 0.025, 0.05)) * Math.exp(-((px / sample(PROFILE_REACH, py)[0]) ** 2));
}

function skull(az, y, out = 0, form = SKULL) { // point on the bare head; az 0 is the front, +az toward +X
  const [w, f, b] = sample(form, y), c = Math.cos(az), sn = Math.sin(az), e = c > 0 ? 0.88 + 0.3 * smoothstep(-y, 0.05, 0.1) : 1;
  return V(Math.sign(sn) * Math.abs(sn) ** e * (w + out), y, c > 0 ? -(c ** e) * (f + out) : -c * (b + out));
}

function face(px, py) { // sculpted relief, in metres, pushed forward from the skull
  const ax = Math.abs(px), S = smoothstep;
  let f = 0;
  const tip = S(-py, -0.012, 0.028), base = 0.0408 + 0.0036 * bump(px, 0, 0, 0, 0.0058, 1) + 0.0012 * bump(ax, 0, 0.0165, 0, 0.004, 1), under = 1 - S(-py, base - 0.0025, base + 0.0045); // lower edge: septum lowest, nostrils arched, wings between
  f += bump(px, 0, 0, 0, 0.0078 + 0.0036 * tip, 1) * (0.003 + 0.0078 * tip) * S(-py, -0.024, -0.002) * under;
  f += bump(px, py, 0, -0.0345, 0.0098, 0.0085) * 0.0048 * under;
  f += bump(ax, py, 0.0134, -0.0365, 0.0055, 0.0068) * 0.0072 * under;
  f -= bump(ax, py, 0.0198, -0.0365, 0.0024, 0.0075) * 0.0016; // groove behind each wing
  f -= bump(ax, py, 0.031, 0.008, 0.017, 0.0105) * 0.0065 + bump(ax, py, 0.0145, 0.008, 0.0055, 0.008) * 0.0035;
  f += bump(ax, py, 0.03, 0.0225, 0.023, 0.0075) * 0.0042 + bump(px, py, 0, 0.022, 0.011, 0.01) * 0.0018;
  f += bump(ax, py, 0.038, -0.034, 0.02, 0.02) * 0.0045;
  f += bump(ax, py, 0.0265, -0.046, 0.009, 0.012) * 0.0012;
  // Mouth: a soft mound, then two gently rolled lips that follow the painted outline exactly.
  f += bump(px, py, 0, -0.065, 0.026, 0.016) * 0.0034;
  const m = TX.lips(ax * 100), y = py * 100;
  if (m) {
    const up = (y - m.line) / (m.top - m.line), dn = (m.line - y) / (m.line - m.bottom);
    if (up > 0 && up < 1) f += 0.0006 * Math.min(1, (m.top - m.line) / 0.55) * Math.sin(Math.PI * up) ** 1.3;
    if (dn > 0 && dn < 1) f += 0.0018 * Math.min(1, (m.line - m.bottom) / 0.95) * Math.sin(Math.PI * dn ** 0.85) ** 1.2;
  }
  f -= bump(ax, py, 0.0235, -0.0648, 0.0035, 0.003) * 0.0011;
  f -= bump(px, py, 0, -0.0505, 0.003, 0.0055) * 0.0011;
  // Chin: a crease under the lip, a flat pad, and hollows either side that sharpen the jawline.
  f -= bump(px, py, 0, -0.0782, 0.016, 0.004) * 0.0028;
  f += bump(px, py, 0, -0.0905, 0.0165, 0.0095) * 0.0034;
  f -= bump(ax, py, 0.03, -0.076, 0.01, 0.01) * 0.001;
  return f;
}

// Head surface, or with cap set, a slightly larger shell that stops at the hairline.
function headGeometry(cap = false) {
  const nu = cap ? 64 : 128, nv = cap ? 50 : 200, pos = [], uv = [], idx = [], keep = [];
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
    const k = i / nv, t = (j / nu) * 2 - 1, az = Math.sign(t) * Math.abs(t) ** 1.4 * Math.PI; // finer at the front
    const y = lerp(0.108, cap ? -0.116 : -0.1075, k < 0.12 ? k * k / 0.24 + k * 0.5 : k); // finer at the crown
    const u = cap ? 0 : clamp((k - 0.93) / 0.07, 0, 1), wall = lerp(0.108, -0.1075, k < 0.12 ? k * k / 0.24 + k * 0.5 : Math.min(1, k / 0.93)); // u: progress across the underside
    const p = skull(az, cap ? y : wall, cap ? 0.0025 : 0, cap ? HAIR_FORM : SKULL);
    if (!cap && wall < -0.01) { // ease the rows upward so the last one lands on the jaw's edge
      let edge = sample(JAW_EDGE, Math.abs(p.x))[0];
      if (p.z > 0) edge = lerp(edge, -0.0605, smoothstep(p.z, 0, 0.05)); // rises toward the ear
      p.y = wall + ((wall + 0.01) / 0.0975) ** 2 * (edge + 0.1075);
      const round = smoothstep(-wall, 0.101, 0.1075) ** 2 * 0.0014; p.x *= 1 - round / 0.055; p.z += p.z < 0 ? round : 0;
    }
    const front = smoothstep(Math.cos(az), 0.05, 0.55);
    if (!cap && p.z < 0) {
      p.z -= (face(p.x, p.y) + profileShift(p.x, p.y)) * front;
      // Eyelids wrap over the eyeball.
      const dx = Math.abs(p.x) - EYE.x, dy = p.y - EYE.y, q = (EYE_R + 0.0011) ** 2 - dx * dx - dy * dy;
      if (q > 0) { const lid = EYE.z - Math.sqrt(q), k2 = clamp(0.5 + (p.z - lid) / 0.005, 0, 1); p.z = lerp(p.z, lid, k2) - 0.00125 * k2 * (1 - k2) * 4; }
    }
    if (u > 0) { const q = u ** 1.2; p.set(p.x * (1 - q), lerp(p.y, -0.097, q) + 0.002 * Math.sin(u * Math.PI) * -0.3, lerp(p.z, -0.024, q)); }
    pos.push(p.x, p.y + HEAD_MID, p.z); uv.push(p.x / 0.2 + 0.5, p.y / 0.26 + 0.5);
    const a = Math.abs(az); keep.push(p.y > (a < 1.25 ? lerp(0.08, 0.03, smoothstep(a, 0.1, 1.25)) : lerp(0.03, -0.07, smoothstep(a, 1.25, 1.9))));
  }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
    const a = i * (nu + 1) + j, b = a + nu + 1;
    if (!cap || (keep[a] && keep[a + 1] && keep[b] && keep[b + 1])) idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function studPosition(head) { // the piercing sits on the skin just below the lower lip, on the character's left
  const p = head.attributes.position, at = V(), best = V(); let d = 1;
  for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i); const q = Math.hypot(at.x + 0.0137, at.y - HEAD_MID + 0.0736); if (at.z < 0 && q < d) { d = q; best.copy(at); } }
  return best;
}

function eyeGeometry() { // unit-mapped so the iris texture faces forward
  const g = new THREE.SphereGeometry(EYE_R, 28, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / (2 * EYE_R) + 0.5, p.getY(i) / (2 * EYE_R) + 0.5);
  return g;
}

const PLATINUM = new THREE.Color('#f7f3e8'), ASH = new THREE.Color('#b5a992'), ROOT = new THREE.Color('#b3a993'), INK = new THREE.Color('#1a1513');

// One long, centre-parted cut: silver-platinum that fades through ash into black from about nose level.
// Each lock is a curved ribbon tapering to a point, with a strand texture that frays at the tip.
function hairGeometry() {
  const r = TX.rng(1234), pos = [], col = [], uv = [], nor = [], idx = [];
  const lock = ({ side, az, width, end, off, part, black = false, wave = 0.005, shade = 1, tuck = 0.5 }) => {
    const drift = (r() - 0.5) * 0.24, ph = r() * 6, low = (y) => Math.max(y, black ? -0.06 : -0.03);
    const on = (a, y, o) => { const p = skull(side * a, low(y), o, HAIR_FORM); p.y = y; return p; };
    // Front locks start at the parting and open out, leaving a pointed arch of forehead.
    const arch = 1 - smoothstep(az, 0.6, 1.5), zr = lerp(-0.067, 0.062, part);
    const root = V(side * (0.0015 + r() * 0.002), 0.1085 - (zr - 0.004) ** 2 * 5 + (black ? -0.002 : 0.004), zr);
    const pts = [root, V(side * 0.021, root.y + (black ? -0.004 : 0.002), zr * 0.96), on(az * lerp(0.85, 0.42, arch), 0.09, 0.0095 + off), on(az * lerp(1, 0.76, arch), 0.062, 0.0085 + off), on(az * lerp(1, 0.94, arch), 0.026, 0.0095 + off),
      on(az + drift * 0.5, lerp(0.02, end, 0.5), 0.01 + off), on(az + drift, end, 0.012 + off * 0.6 + (tuck - 0.5) * 0.045)];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = 16, m = 3;
    const tint = (0.84 + r() * 0.26) * shade, warm = r() ** 2 * 0.4, fade = -0.012 - r() * 0.026, u0 = r() * 0.7, base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t), tan = curve.getTangent(t);
      const normal = V(p.x, Math.max(p.y - 0.01, 0), p.z).normalize(), across = tan.cross(normal).normalize();
      p.addScaledVector(across, Math.sin(t * 7 + ph) * wave * t);
      const w = width * (0.35 + 0.65 * smoothstep(t, 0, 0.35)) * (1 - 0.85 * smoothstep(t, 0.72, 1));
      const c = ROOT.clone().lerp(PLATINUM, smoothstep(t, 0, 0.1)).lerp(ASH, Math.min(1, warm + smoothstep(-p.y, -fade - 0.024, -fade)));
      c.lerp(INK, smoothstep(-p.y, -fade - 0.004, -fade + 0.024));
      c.multiplyScalar(tint);
      for (let j = 0; j <= m; j++) {
        const u = (j / m) * 2 - 1, q = p.clone().addScaledVector(across, u * w).addScaledVector(normal, (1 - u * u) * w * 0.55);
        pos.push(q.x, q.y + HEAD_MID, q.z); col.push(c.r, c.g, c.b); uv.push(u0 + (j / m) * 0.28, t);
        const N = normal.clone().addScaledVector(across, u * 0.7).normalize(); nor.push(N.x, N.y, N.z);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = base + i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 46; i++) { // black lengths, close to the neck
      const f = (i + r()) / 46;
      lock({ side, az: lerp(1.35, Math.PI + 0.1, f), width: 0.013 + r() * 0.008, end: -0.135 - r() * 0.055, off: -0.007 + r() * 0.009, part: 0.55 + f * 0.4, black: true, tuck: 0.3 });
    }
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 24; i++) {
      const f = (i + r()) / 24;
      lock({ side, az: lerp(0.86, Math.PI + 0.1, f), width: 0.0085 + r() * 0.006, end: (r() < 0.25 ? -0.055 : -0.115) - r() * 0.05 + layer * 0.004,
        off: layer * 0.0035 + r() * 0.004, part: clamp(0.1 + f * 0.85 + (r() - 0.5) * 0.15, 0, 1), shade: 0.62 + layer * 0.19, tuck: 0.4 + r() * 0.6 });
    }
    for (let i = 0; i < 15; i++) { // front pieces that sweep past the outer brow
      const k = (i + r()) / 15;
      lock({ side, az: 0.62 + k * 0.36, width: 0.005 + r() * 0.005, end: lerp(-0.035, -0.12, k) - r() * 0.04, off: r() * 0.007, part: r() * 0.2, tuck: 0.3 });
    }
    for (let i = 0; i < 11; i++) // loose wisps over the forehead
      lock({ side, az: 0.42 + r() * 0.3, width: 0.0014 + r() * 0.0016, end: 0.012 - r() * 0.05, off: -0.002 + r() * 0.006, part: r() * 0.12, wave: 0.007 });
  }
  // On one side a few longer strands fall past the eye to the jaw.
  for (let i = 0; i < 6; i++) lock({ side: -1, az: 0.52 + i * 0.06, width: 0.0022 + r() * 0.0022, end: -0.055 - r() * 0.05, off: 0.001 + r() * 0.005, part: r() * 0.1, wave: 0.006, tuck: 0.2 });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// ---- Hands and accessories --------------------------------------------------------------------
function handGroup(s, mat, gripping, ink) {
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
  if (ink) { // tattoo on the back of the hand, a hair above the skin
    const m = add(palm.geometry, o, -0.004, -0.048); m.material = ink; m.castShadow = false; m.scale.copy(palm.scale).multiplyScalar(1.012);
  }
  if (gripping) chain(0.0108, V(s * 0.012, 0.018, -0.03), V(-s * 0.012, 0.036, -0.056), V(-s * 0.02, 0.036, -0.094));
  else chain(0.0108, V(s * 0.012, 0.018, -0.03), V(-s * 0.01, 0.042, -0.055), V(-s * 0.014, 0.05, -0.085));
  return g;
}

function beltBuckle(leather, metal) { // sits on the hips, facing -Z
  const g = new THREE.Group();
  const add = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
  add(0.078, 0.047, 0.007, 0, 0, -0.005, metal);
  add(0.066, 0.036, 0.003, 0, 0, -0.0095, metal);
  add(0.012, 0.045, 0.009, -0.055, 0, -0.001, leather);
  return g;
}

function chainGeometry() { // lies on the collar and dips at the front
  const pts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, f = Math.max(0, -Math.sin(a)); // f: 1 at the front
    pts.push(V(Math.cos(a) * 0.056, 1.532 - f ** 1.5 * 0.019, 0.017 + Math.sin(a) * (0.056 + f ** 2 * 0.007)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 120, 0.0012, 6, true);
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
  const tee = new THREE.MeshStandardMaterial({ map: TX.teeTexture(), roughness: 0.92 });
  const cloth = new THREE.MeshStandardMaterial({ map: TX.clothTexture(), roughness: 0.92 });
  const denim = new THREE.MeshStandardMaterial({ map: TX.denimTexture(), roughness: 0.95 });
  const leather = new THREE.MeshStandardMaterial({ map: TX.leatherTexture(), roughness: 0.55 });
  const plate = new THREE.MeshStandardMaterial({ color: 0x4a463e, metalness: 0.7, roughness: 0.55 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9b878, metalness: 0.9, roughness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 0.95, roughness: 0.25 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xdcb9a4, roughness: 0.6 });
  const boot = new THREE.MeshStandardMaterial({ map: TX.snakeTexture(), roughness: 0.45 });
  const body = [];
  const add = (geo, mat) => body.push([geo, mat]);
  const folds = (y) => (0.0026 * Math.sin(y * 88) + 0.0016 * Math.sin(y * 47 + 1)) * (1 - smoothstep(y, 0.99, 1.17));
  add(loft(vertical(TORSO, 0.945, 1.512, torsoWeights, folds), 56, 48, [1, 1], [true, false], 2.25), tee);
  add(loft(vertical([[0.897, 0.169, 0.119], [0.94, 0.167, 0.116]], 0.897, 0.94, () => ['hips', 1]), 2, 48, [1, 1], [false, false], 2.25), leather);
  add(loft(vertical([[0.77, 0.08, 0.055], [0.8, 0.142, 0.098], [0.85, 0.166, 0.118], [0.95, 0.162, 0.112]], 0.77, 0.95, () => ['hips', 1]), 12, 40, [2, 0.22], [true, true], 2.25), denim);
  add(loft(vertical([[1.44, 0.054, 0.056, 0.018], [1.52, 0.05, 0.053, 0.018], [1.6, 0.051, 0.055, 0.016]], 1.44, 1.6,
    (y) => { const q = smoothstep(y, 1.47, 1.57); return y < 1.46 ? ['chest', 1] : ['neck', 1 - q, 'head', q]; }), 12, 28), new THREE.MeshStandardMaterial({ map: TX.neckTexture(), roughness: 0.6 }));
  for (const [k, s] of [['R', 1], ['L', -1]]) {
    const armMat = new THREE.MeshStandardMaterial({ map: TX.armTexture(k), roughness: 0.6 });
    const arm = [[0, 0.046, 0.05], [0.1, 0.044, 0.049], [0.2, 0.039, 0.043], [0.28, 0.036, 0.037], [0.34, 0.036, 0.039], [0.44, 0.029, 0.031], [0.52, 0.022, 0.027], [0.55, 0.02, 0.026]];
    add(loft(armRing(k, s, arm, 0.04, 0.55), 36, 24, [1, -1]), armMat);
    const sleeve = [[-0.05, 0.012, 0.02], [-0.025, 0.038, 0.047], [0.01, 0.052, 0.061], [0.06, 0.059, 0.064], [0.13, 0.062, 0.067], [0.225, 0.065, 0.071]];
    add(loft(armRing(k, s, sleeve, -0.05, 0.225, (d) => 0.0022 * Math.sin(d * 85 + s)), 26, 28, [1, 0.8], [true, true]), cloth);
    const x = s * 0.085;
    // Baggy, straight jeans that break over the shoe.
    const leg = [[0.045, 0.082, 0.098, -0.008, x * 1.1], [0.12, 0.08, 0.094, 0, x * 1.1], [0.3, 0.076, 0.086, 0.004, x * 1.08], [0.5, 0.078, 0.086, -0.004, x * 1.05], [0.7, 0.082, 0.097, 0, x], [0.86, 0.084, 0.112, 0.002, x * 0.96]];
    const w = (y) => { if (y > 0.7) { const q = smoothstep(y, 0.8, 0.94); return ['leg' + k, 1 - q, 'hips', q]; } const q = smoothstep(y, 0.44, 0.56); return ['shin' + k, 1 - q, 'leg' + k, q]; };
    const stack = (y) => (0.0065 * Math.sin(y * 74 + s) + 0.003 * Math.sin(y * 131)) * (1 - smoothstep(y, 0.12, 0.34)) + 0.0022 * Math.sin(y * 38 + s);
    add(loft(vertical(leg, 0.045, 0.86, w, stack), 70, 32, [1, 1], [true, true]), denim);
    for (const g of bootGeometries(k, s)) add(g, boot);
  }
  const ink = new THREE.MeshStandardMaterial({ map: TX.handInkTexture(), transparent: true, depthWrite: false, roughness: 0.6 });
  shared = { body, skin, ink, head: headGeometry(), cap: headGeometry(true), hair: hairGeometry(), eye: eyeGeometry(), iris: TX.eyeTexture(), face: TX.faceTexture(), strands: TX.hairTexture(), chain: chainGeometry(), leather, metal, plate, gold };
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
    const skinMat = new THREE.MeshStandardMaterial({ map: a.face, alphaTest: 0.5, roughness: 0.55 }); // eye openings are cut by alpha
    const capMat = new THREE.MeshStandardMaterial({ color: 0xa89f8c, roughness: 0.9 });
    const hairMat = new THREE.MeshStandardMaterial({ map: a.strands, alphaTest: 0.5, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    const eyeMat = new THREE.MeshStandardMaterial({ map: a.iris, roughness: 0.12 });
    // Slightly larger than life, scaled about the eyes so the view still lines up.
    const skullGroup = new THREE.Group(), k = 1.12; skullGroup.scale.setScalar(k); skullGroup.position.set(0, 0.1 * (1 - k), -0.088 * (1 - k)); this.bones.head.add(skullGroup);
    this.headMats = [skinMat, capMat, hairMat, eyeMat];
    for (const [geo, mat, x] of [[a.head, skinMat], [a.cap, capMat], [a.hair, hairMat], [a.eye, eyeMat, 1], [a.eye, eyeMat, -1]]) {
      const m = new THREE.Mesh(geo, mat); // no received shadows: hair this close to skin only makes streaks
      if (x) m.position.set(x * EYE.x, EYE.y + HEAD_MID, EYE.z); else m.castShadow = true;
      if (x) m.rotation.y = Math.PI;
      skullGroup.add(m);
    }
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0011, 12, 8), a.metal.clone()); stud.position.copy(studPosition(a.head)); skullGroup.add(stud); this.headMats.push(stud.material);
    const chain = new THREE.Mesh(a.chain, a.gold); chain.position.copy(J.chest).negate();
    this.bones.chest.add(chain);
    const buckle = beltBuckle(a.leather, a.plate); buckle.position.set(0, 0.918 - J.hips.y, -0.119); this.bones.hips.add(buckle);

    this.hands = {};
    for (const [k, s] of [['R', 1], ['L', -1]]) { this.hands[k] = handGroup(s, a.skin, k === 'R', k === 'R' ? a.ink : null); this.group.add(this.hands[k]); }
    this.gun = createGun(); this.gun.group.position.set(0, 0, -0.088); this.hands.R.add(this.gun.group);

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
