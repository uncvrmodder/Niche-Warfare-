// The player character: a skinned body built in code, posed from the head and two hands.
import * as THREE from 'three';
import * as TX from './textures.js';
import { createGun } from './gun.js';
import { styledHair, accessories } from './lucy.js';
import { LOOKS } from './looks.js';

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
let F = LOOKS.nettspend.face; // the face being built; assets() sets it
const HEAD_MID = 0.095; // face centre above the head joint
const EYE = V(0.0315, 0.005, -0.0715), EYE_R = 0.0122;



// Hair hangs from its own copy of the outline, so reshaping the jaw never moves it.
const HAIR_FORM = [
  [-0.116, 0.004, 0.044, -0.03], [-0.1145, 0.0155, 0.062, -0.012], [-0.11, 0.025, 0.0735, 0.004], [-0.1, 0.034, 0.081, 0.022], [-0.085, 0.0442, 0.0845, 0.042],
  [-0.065, 0.0538, 0.0855, 0.064], [-0.045, 0.0608, 0.086, 0.083], [-0.02, 0.0672, 0.087, 0.096], [0.005, 0.0715, 0.088, 0.101], [0.03, 0.0735, 0.0895, 0.101],
  [0.06, 0.071, 0.083, 0.093], [0.085, 0.057, 0.064, 0.074], [0.098, 0.04, 0.044, 0.052], [0.105, 0.0225, 0.025, 0.03], [0.108, 0.002, 0.002, 0.003]];



function profileShift(px, py) {
  const now = sample(F.skull, py)[1] + face(0, py), want = sample(F.profile, py)[0];
  return (want - now) * (1 - smoothstep(py, 0.025, 0.05)) * Math.exp(-((px / sample(F.reach, py)[0]) ** 2));
}

function skull(az, y, out = 0, form = F.skull) { // point on the bare head; az 0 is the front, +az toward +X
  const [w, f, b] = sample(form, y), c = Math.cos(az), sn = Math.sin(az), e = c > 0 ? 0.88 + 0.3 * smoothstep(-y, 0.05, 0.1) : 1;
  return V(Math.sign(sn) * Math.abs(sn) ** e * (w + out), y, c > 0 ? -(c ** e) * (f + out) : -c * (b + out));
}

function face(px, py) { // sculpted relief, in metres, pushed forward from the skull
  const ax = Math.abs(px), S = smoothstep;
  let f = 0;
  const nx = ax / F.nose.width, ny = py - F.nose.lift; // nose space
  const tip = S(-ny, -0.012, 0.028), base = 0.0408 + 0.0036 * bump(nx, 0, 0, 0, 0.0058, 1) + 0.0012 * bump(nx, 0, 0.0165, 0, 0.004, 1), under = 1 - S(-ny, base - 0.0025, base + 0.0045); // lower edge: septum lowest, nostrils arched, wings between
  f += bump(nx, 0, 0, 0, 0.0078 + 0.0036 * tip, 1) * (0.003 + 0.0078 * tip) * S(-ny, -0.024, -0.002) * under;
  f += bump(nx, ny, 0, -0.0345, 0.0098, 0.0085) * 0.0048 * under;
  f += bump(nx, ny, 0.0134, -0.0365, 0.0055, 0.0068) * 0.0072 * under;
  if (F.nose.round) f += bump(nx, ny, 0.0065, -0.034, 0.0062, 0.0085) * F.nose.round * under; // fuller, rounder tip
  f -= bump(nx, ny, 0.0198, -0.0365, 0.0024, 0.0075) * 0.0016; // groove behind each wing
  f -= bump(ax, py, 0.031, 0.008, 0.017, 0.0105) * 0.0065 + bump(ax, py, 0.0145, 0.008, 0.0055, 0.008) * 0.0035;
  f += bump(ax, py, 0.03, 0.0225, 0.023, 0.0075) * 0.0042 + bump(px, py, 0, 0.022, 0.011, 0.01) * 0.0018;
  f += bump(ax, py, 0.038, -0.034, 0.02, 0.02) * 0.0045;
  f += bump(ax, py, 0.0265, -0.046, 0.009, 0.012) * 0.0012;
  // Mouth: a soft mound, then two gently rolled lips that follow the painted outline exactly.
  f += bump(px, py, 0, -0.065, 0.026, 0.016) * 0.0034;
  const m = TX.lips(ax * 100, F.lips), y = py * 100;
  if (m) {
    const up = (y - m.line) / (m.top - m.line), dn = (m.line - y) / (m.line - m.bottom);
    if (up > 0 && up < 1) f += 0.0006 * Math.min(1, (m.top - m.line) / 0.55) * Math.sin(Math.PI * up) ** 1.3;
    if (dn > 0 && dn < 1) f += 0.0018 * Math.min(1, (m.line - m.bottom) / 0.95) * Math.sin(Math.PI * dn ** 0.85) ** 1.2;
  }
  f -= bump(ax, py, F.lips.at(-1)[0] / 100 + 0.001, -0.0648, 0.0035, 0.003) * 0.0011;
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
    const p = skull(az, cap ? y : wall, cap ? 0.0025 : 0, cap ? HAIR_FORM : F.skull);
    if (!cap && wall < -0.01) { // ease the rows upward so the last one lands on the jaw's edge
      let edge = sample(F.jaw, Math.abs(p.x))[0];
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
  if (F.smoothCheeks && !cap) {
    // Blend the vertical shading across profile samples without moving the eyelids.
    const normal = g.attributes.normal, original = normal.clone(), step = nu+1;
    for (let i=4; i<nv-4; i++) for (let j=0; j<=nu; j++) {
      const k = i*step+j;
      if (pos[3*k+2] >= 0 || pos[3*k+1] > HEAD_MID-0.012) continue;
      const n = V();
      for (let d=-4; d<=4; d++) n.addScaledVector(V().fromBufferAttribute(original,k+d*step),5-Math.abs(d));
      normal.setXYZ(k,...n.normalize().toArray());
    }
  }
  return g;
}

function surfacePoint(head, x, y) { // nearest vertex on the front of the sculpt
  const p = head.attributes.position, at = V(), best = V(); let d = 1;
  for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i); const q = Math.hypot(at.x - x, at.y - HEAD_MID - y); if (at.z < 0 && q < d) { d = q; best.copy(at); } }
  return best;
}

function eyeGeometry() { // unit-mapped so the iris texture faces forward
  const g = new THREE.SphereGeometry(EYE_R, 28, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / (2 * EYE_R) + 0.5, p.getY(i) / (2 * EYE_R) + 0.5);
  return g;
}

const PLATINUM = new THREE.Color('#f7f3e8'), ASH = new THREE.Color('#b5a992'), ROOT = new THREE.Color('#b3a993'), INK = new THREE.Color('#1a1513');

// Layered hair for the two long-haired characters.
// Each lock is a curved ribbon tapering to a point, with a strand texture that frays at the tip.
function hairGeometry(style = 'long') {
  const r = TX.rng(1234), pos = [], col = [], uv = [], nor = [], idx = [];
  const lock = ({ side, az, width, end, off, part, black = false, wave = 0.005, shade = 1, tuck = 0.5 }) => {
    const drift = (r() - 0.5) * 0.24, ph = r() * 6, low = (y) => Math.max(y, black ? -0.06 : -0.03);
    const on = (a, y, o) => { const p = skull(side * a, low(y), o, HAIR_FORM); p.y = y; return p; };
    // Front locks start at the parting and open out, leaving a pointed arch of forehead.
    const arch = 1 - smoothstep(az, 0.6, 1.5), zr = lerp(-0.067, 0.062, part);
    const root = V(side * (0.0015 + r() * 0.002), 0.1085 - (zr - 0.004) ** 2 * 5 + (black ? -0.002 : 0.004), zr);
    const pts = [root, V(side * 0.021, root.y + (black ? -0.004 : 0.002), zr * 0.96), on(az * lerp(0.85, 0.42, arch), 0.09, 0.0095 + off), on(az * lerp(1, 0.76, arch), 0.062, 0.0085 + off), on(az * lerp(1, 0.94, arch), 0.026, 0.0095 + off),
      on(az + drift * 0.5, lerp(0.02, end, 0.5), 0.01 + off), on(az + drift, end, 0.012 + off * 0.6 + (tuck - 0.5) * 0.045)];
    const brunette = style !== 'long', bare = style === 'shag';
    if (brunette && !bare) {
      // Start under the knit cuff and let the ends curl away from the neck.
      pts.splice(0,5,on(az,0.028,-0.006),on(az,0.006,-0.002),
        on(az+drift,-0.016,0.007+off));
      const flick = style === 'flipped' ? 0.033 : 0.012;
      const angle = r()*Math.PI*2;
      pts.splice(-1,0,on(az+0.095*Math.sin(angle),0.73*end,0.016+off+0.007*Math.cos(angle)));
      pts.at(-1).x += side*flick*(0.25+r());
      pts.at(-1).y += flick*r();
    }
    if (bare) {
      pts[0].y += 0.019; pts[1].y += 0.025;
      pts[2].y += 0.016;
      // Side-swept fringe with a few shorter pieces over the eyebrows.
      if (az < 0.74) {
        pts[4].x += 0.016;
        pts[5].x += 0.01;
        pts[6].x += 0.009;
      } else {
        pts[6].x += side*0.021;
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = 16, m = 3;
    const tint = (0.84 + r() * 0.26) * shade, warm = r() ** 2 * 0.4, fade = -0.012 - r() * 0.026, u0 = r() * 0.7, base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t), tan = curve.getTangent(t);
      const normal = V(p.x, Math.max(p.y - 0.01, 0), p.z).normalize(), across = tan.cross(normal).normalize();
      p.addScaledVector(across, Math.sin(t * (brunette ? 17 : 7) + ph) * wave * t);
      if (brunette) p.addScaledVector(normal, 0.01 * Math.cos(t*17+ph)*t);
      const w = width * (0.35 + 0.65 * smoothstep(t, 0, 0.35)) * (1 - 0.85 * smoothstep(t, 0.72, 1));
      const c = ROOT.clone().lerp(PLATINUM, smoothstep(t, 0, 0.1)).lerp(ASH, Math.min(1, warm + smoothstep(-p.y, -fade - 0.024, -fade)));
      c.lerp(INK, smoothstep(-p.y, -fade - 0.004, -fade + 0.024));
      if (brunette) {
        c.set(0x291b1a).lerp(new THREE.Color(0x684232), warm + 0.18*t);
        c.multiplyScalar(0.62+0.38*smoothstep(t,0.1,0.57));
      }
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
  if (style !== 'long') {
    const bare = style === 'shag', length = { waves:0.161, chopped:0.101, flipped:0.105, shag:0.055 }[style];
    for (const side of [-1,1]) {
      for (let i=0; i<108; i++) {
        const f = (i+r())/108, layer = r();
        lock({ side, az:lerp(bare ? 0.96 : 1.1,Math.PI+0.08,f), width:0.005+r()*0.007,
          end:-length-0.04*r()+0.045*layer, off:layer*(bare ? 0.024 : 0.009), part:0.15+0.78*f,
          wave:0.009+r()*0.008, tuck:0.42+0.32*r(), shade:0.63+0.6*layer });
      }
      if (bare) for (let i=0; i<59; i++) {
        lock({ side, az:0.04+0.76*r(), width:0.004+r()*0.008, end:0.012+r()*0.025,
          off:0.012+r()*0.018, part:0.04+r()*0.38, wave:0.012, tuck:0.8 });
      }
    }
  } else {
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
  }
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

// A flat band swept along a path that wraps the body; it bulges away from the spine.
function band(points, closed, size, weights, n = 60, seg = 12) {
  const curve = new THREE.CatmullRomCurve3(points, closed);
  return loft((t) => {
    const u = closed ? t % 1 : t, c = curve.getPoint(u), T = curve.getTangent(u), out = V(c.x, 0, c.z - 0.01).normalize();
    const x = out.clone().cross(T).normalize(), [w, d] = size(u);
    return { c, rx: w, rz: d, x, z: T.clone().cross(x), w: weights(c.y) };
  }, n, seg, [1, 4], closed ? [false, false] : [true, true], 2.4);
}
function onTorso(x, y, front, off = 0) { // a point on the shirt
  const [rx, rz, z] = sample(TORSO, y), k = Math.max(0, 1 - Math.abs(x / rx) ** 2.25) ** (1 / 2.25);
  return V(x, y, z + (front ? -1 : 1) * (rz * k + off));
}
const chestOnly = () => ['chest', 1];

function sweaterGeometries() { // worn over the right shoulder and tied across the front
  const g = [], size = (a, b, d) => (t) => [lerp(a, b, t), d];
  g.push(band([onTorso(-0.02, 1.255, 1, 0.016), onTorso(0.05, 1.345, 1, 0.014), onTorso(0.1, 1.42, 1, 0.016), V(0.128, 1.462, 0), onTorso(0.12, 1.41, 0, 0.02), onTorso(0.1, 1.33, 0, 0.02)], false, size(0.03, 0.05, 0.014), torsoWeights));
  g.push(band([onTorso(-0.01, 1.255, 1, 0.018), onTorso(-0.08, 1.185, 1, 0.018), onTorso(-0.142, 1.13, 1, 0.024), V(-0.192, 1.11, 0.005), onTorso(-0.14, 1.12, 0, 0.026), onTorso(-0.08, 1.15, 0, 0.024), onTorso(0, 1.21, 0, 0.022), onTorso(0.075, 1.28, 0, 0.02)], false, size(0.032, 0.05, 0.015), torsoWeights));
  g.push(band([onTorso(0.02, 1.27, 1, 0.026), onTorso(0.055, 1.2, 1, 0.024), onTorso(0.09, 1.11, 1, 0.018), onTorso(0.115, 1.045, 1, 0.014)], false, (t) => [0.027 + 0.008 * Math.sin(t * 5), 0.012], torsoWeights)); // hanging sleeve
  g.push(band([onTorso(0.025, 1.285, 1, 0.03), onTorso(-0.005, 1.255, 1, 0.036), onTorso(-0.035, 1.23, 1, 0.028)], false, (t) => [0.02 + 0.016 * Math.sin(t * Math.PI), 0.016], torsoWeights, 20)); // the knot
  g.push(band([onTorso(0.105, 1.4, 0, 0.022), onTorso(0.075, 1.25, 0, 0.034), onTorso(0.055, 1.1, 0, 0.036), onTorso(0.05, 0.99, 0, 0.036)], false, (t) => [lerp(0.05, 0.095, smoothstep(t, 0, 0.6)), 0.016 + 0.004 * Math.sin(t * 9)], torsoWeights)); // body of the sweater down the back
  return g;
}
function hoodGeometries() { // hood lying down the back, with a crossed front
  const ring = [], n = 14;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, back = (1 + Math.sin(a)) / 2; ring.push(V(Math.cos(a) * lerp(0.066, 0.088, back), lerp(1.462, 1.505, back ** 0.6), 0.012 + Math.sin(a) * lerp(0.076, 0.092, back))); }
  const hood = band(ring, true, (t) => { const b = (1 - Math.cos(t * Math.PI * 2)) / 2; return [lerp(0.02, 0.05, b), lerp(0.013, 0.034, b)]; }, chestOnly, 64, 14);
  const cord = [-1, 1].map((s) => band([onTorso(s * 0.028, 1.445, 1, 0.014), onTorso(s * 0.034, 1.38, 1, 0.008), onTorso(s * 0.032, 1.31, 1, 0.006)], false, () => [0.0028, 0.0028], torsoWeights, 16, 6));
  return { hood, cord };
}
function necklaceGeometry(drop, r) {
  const pts = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, f = Math.max(0, -Math.sin(a)) ** 1.6; pts.push(i && f > 0.02 ? onTorso(Math.cos(a) * 0.07, 1.485 - f * drop, 1, 0.004) : V(Math.cos(a) * 0.07, 1.492, 0.018 + Math.sin(a) * 0.07)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, r, 6, true);
}
function sneakerGeometries(k, s) {
  const x = J['foot' + k].x, w = ['foot' + k, 1], up = V(0, 1, 0);
  const tube = (keys, z0, z1, sq) => loft((t) => { const z = lerp(z0, z1, t), [a, b, y] = sample(keys, z); return { c: V(x, y, z), rx: a, rz: b, x: X, z: up, w }; }, 28, 24, [1, 1], [true, true], sq);
  const upper = tube([[-0.198, 0.026, 0.02, 0.042], [-0.18, 0.044, 0.03, 0.05], [-0.12, 0.05, 0.036, 0.058], [-0.06, 0.047, 0.048, 0.07], [0, 0.043, 0.06, 0.082], [0.045, 0.041, 0.056, 0.084], [0.07, 0.03, 0.042, 0.078]], -0.198, 0.07, 2.5);
  const sole = tube([[-0.206, 0.024, 0.012, 0.018], [-0.185, 0.047, 0.016, 0.018], [-0.12, 0.053, 0.017, 0.018], [-0.04, 0.046, 0.018, 0.019], [0.04, 0.046, 0.019, 0.02], [0.076, 0.032, 0.016, 0.02]], -0.206, 0.076, 4);
  return [upper, sole];
}

// ---- Curly hair, hats and ears -------------------------------------------------------------------
// Curls grow from a dark inner volume, an ellipsoid around the skull.
const AFRO = { c: V(0, 0.045, 0.012), side: 0.112, up: 0.094, down: 0.122, front: 0.119, back: 0.112 };
const afroPoint = (d, k = 1) => V(AFRO.c.x + d.x * AFRO.side * k, AFRO.c.y + d.y * (d.y > 0 ? AFRO.up : AFRO.down) * k, AFRO.c.z + d.z * (d.z < 0 ? AFRO.front : AFRO.back) * k);
// Lowest height hair reaches at an angle round the head: hairline, temples, over the ears, nape.
const hairFloor = (az) => (az < 0.95 ? 0.06 : az < 1.45 ? lerp(0.06, -0.012, smoothstep(az, 0.95, 1.45)) : lerp(-0.012, -0.066, smoothstep(az, 1.45, 2)));
const azOf = (p) => Math.abs(Math.atan2(p.x, -(p.z - 0.004)));

function curlGeometry(hat) {
  const r = TX.rng(77), pos = [], nor = [], col = [], idx = [], N = 22;
  const dark = new THREE.Color('#0b0807'), mid = new THREE.Color('#2a1d16'), tipC = new THREE.Color('#5a3f2e');
  const curl = (root, axis, len, rad, turns, w, shade) => {
    const a = axis.clone().normalize(), u = a.clone().cross(V(0.3, 1, 0.2)).normalize(), v = a.clone().cross(u), ph = r() * 6.28, dir = r() > 0.5 ? 1 : -1, base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = i / N, q = ph + dir * t * turns * 6.28, R = rad * smoothstep(t, -0.1, 0.35) * (1 - 0.35 * t);
      const ringOut = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q)), p = root.clone().addScaledVector(a, t * len).addScaledVector(ringOut, R); p.y -= t * t * len * 0.22;
      const c = dark.clone().lerp(mid, smoothstep(t, 0.1, 0.7) * shade).lerp(tipC, smoothstep(t, 0.6, 1) * shade * 0.6), half = w * (1 - 0.55 * t ** 3);
      const n = p.clone().sub(AFRO.c).normalize().lerp(ringOut, 0.55).normalize();
      for (const k of [-1, 1]) { const e = p.clone().addScaledVector(a, k * half); pos.push(e.x, e.y + HEAD_MID, e.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); }
    }
    for (let i = 0; i < N; i++) { const b = base + i * 2; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  };
  const total = hat ? 1500 : 1500, down = V(0, -1, 0);
  for (let i = 0; i < total; i++) { // even spread over the ball, kept where hair grows
    const y = 1 - ((i + 0.5) / total) * 2, q = i * 2.39996 + r() * 0.3, m = Math.sqrt(1 - y * y), d = V(Math.cos(q) * m, y, Math.sin(q) * m), p = afroPoint(d, 0.9), az = azOf(p);
    if (p.y < hairFloor(az) + r() * 0.012) continue;
    if (hat) { // only what escapes below the hat
      if (p.y > 0.012 || az < 1.02) continue;
      p.x *= 0.84; p.z = lerp(p.z, 0.012, 0.12);
      curl(p, d.clone().multiplyScalar(0.35).add(down), 0.024 + r() * 0.02, 0.0042 + r() * 0.003, 2 + r(), 0.001 + r() * 0.0006, 0.5 + r() * 0.7); continue;
    }
    const side = 1 - Math.max(0, d.y);
    curl(p, d.clone().addScaledVector(down, 0.25 + side * 0.55).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.7)), 0.02 + r() * 0.022, 0.0048 + r() * 0.0036, 1.9 + r() * 1.2, 0.0011 + r() * 0.0008, 0.4 + r() * 0.8);
  }
  for (let i = 0; i < (hat ? 9 : 300); i++) { // fringe: loose rings dropping over the forehead
    const side = r() > 0.5 ? 1 : -1, az = hat ? 0.86 + r() * 0.3 : r() * 1.0, y = hat ? 0.02 - r() * 0.012 : 0.062 + r() * 0.03, p = skull(side * az, y, (hat ? 0.004 : 0.006) + r() * (hat ? 0.005 : 0.016), HAIR_FORM);
    curl(p, V(side * 0.2 * r(), -1, -0.12 - r() * 0.25), (hat ? 0.018 : 0.028) + r() * 0.024 + Math.max(0, az - 0.6) * 0.03, 0.0036 + r() * 0.0026, 2.4 + r() * 1.4, (hat ? 0.001 : 0.0014) + r() * 0.0007, 0.5 + r() * 0.7);
  }
  if (!hat) for (let i = 0; i < 150; i++) { // soften the edge from temple to ear
    const side = i % 2 ? 1 : -1, az = 0.85 + r() * 0.75, p = skull(side * az, hairFloor(az) + 0.004 + r() * 0.03, 0.008 + r() * 0.026, HAIR_FORM);
    curl(p, V(side * (0.15 + r() * 0.5), -1, (r() - 0.6) * 0.7), 0.016 + r() * 0.02, 0.0042 + r() * 0.0028, 2 + r(), 0.001 + r() * 0.0006, 0.4 + r() * 0.7);
  }
  const g = new THREE.BufferGeometry();
  for (const [n, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  g.setIndex(idx); return g;
}
// A single indexed mesh of tapered twists with copper-dipped ends.
function twists() {
  const rand = TX.rng(81), pos = [], colors = [], index = [];
  for (let j = 0; j < 84; j++) {
    const a = j * 2.39996, c = Math.cos(a), s = Math.sin(a), layer = rand();
    const front = Math.max(0,c);
    const end = 0.025 - rand()*0.08 + front**6 * 0.17;
    const curve = new THREE.CatmullRomCurve3([
      V(s*0.018,0.19,-c*0.02),
      V(s*0.066,0.223-layer*0.02,-c*0.078),
      V(s*0.099,0.167+layer*0.02,-c*0.118),
      V(s*(0.09+layer*0.024),end,-c*0.119+rand()*0.014)
    ]);
    const tube = new THREE.TubeGeometry(curve, 26, 0.009, 7, false);
    const base = pos.length/3, tip = rand()<0.23 ? '#b76436' : '#382321';
    for (let i=0;i<tube.attributes.position.count;i++) {
      const t = Math.floor(i/8)/26, u = i%8;
      const n = V().fromBufferAttribute(tube.attributes.normal,i);
      const p = V().fromBufferAttribute(tube.attributes.position,i);
      p.addScaledVector(n,0.0011*Math.sin(t*54+u*1.8)-0.008*t**9);
      pos.push(...p.toArray());
      const col = new THREE.Color('#171118').lerp(new THREE.Color(tip),smoothstep(t,0.68,1));
      colors.push(...col.toArray());
    }
    for (const i of tube.index.array) index.push(base+i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}

function afroShell() { // the dark volume under the curls; below the hairline it tucks inside the head
  const g = new THREE.SphereGeometry(1, 72, 48), p = g.attributes.position, d = V();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); const q = afroPoint(d, 0.9 * (1 + 0.035 * Math.sin(d.x * 23 + d.y * 17) * Math.sin(d.z * 21 + d.y * 13)));
    const low = hairFloor(azOf(q)) + 0.006, under = smoothstep(low - q.y, -0.012, 0.03);
    if (q.y < low) q.y = low; q.x *= 1 - 0.45 * under; q.z = lerp(q.z, 0.02, 0.45 * under); p.setXYZ(i, q.x, q.y + HEAD_MID, q.z);
  }
  g.computeVertexNormals(); return g;
}
function beanieGeometry() { // ribbed knit with a turned-up cuff
  const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [], A = 160, rows = 40;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= A; j++) {
    const t = i / rows, a = (j / A) * Math.PI * 2, front = (1 - Math.cos(a)) / 2, cuff = t < 0.3;
    const lat = lerp(-0.02, Math.PI / 2, Math.max(0, (t - 0.05) / 0.95)), low = lerp(-0.012, 0.03, front);
    const rib = 0.0011 * Math.cos(j * Math.PI / 1.0) , puff = (cuff ? 0.0055 * Math.min(1, t / 0.05) * Math.min(1, (0.3 - t) / 0.03) : 0) + rib * (1 - t * 0.8), m = Math.cos(lat) ** 0.72 || 0;
    pos.push(Math.sin(a) * (0.0845 + puff) * m, HEAD_MID + lerp(low, 0.138, Math.sin(Math.max(0, lat)) ** 1.05), 0.006 + Math.cos(a) * ((front > 0.5 ? 0.1015 : 0.112) + puff) * m); uv.push(j / A, t);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function earGeometry(s) { // shell-shaped, with a rolled rim and a hollow
  const pos = [], idx = [], A = 40, R = 14;
  for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) {
    const k = i / R, a = (j / A) * Math.PI * 2, lobe = smoothstep(-Math.sin(a), 0.2, 1), w = 0.0175 * (1 - 0.32 * lobe), z = Math.cos(a) * w * k, y = Math.sin(a) * 0.031 * k;
    const rim = Math.exp(-(((k - 0.86) / 0.11) ** 2)) * (1 - 0.6 * lobe), bowl = Math.exp(-(((z + 0.004) / 0.0075) ** 2 + ((y + 0.004) / 0.011) ** 2));
    const outX = 0.004 + (z + 0.0175) * 0.42 + rim * 0.0035 - bowl * 0.0065 - (k > 0.93 ? (k - 0.93) * 0.09 : 0);
    pos.push(s * outX, y, z);
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; s > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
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
const heads = {}, bodies = {}, std = (o) => new THREE.MeshStandardMaterial(o);
function headAssets(id) {
  if (heads[id]) return heads[id];
  const look = LOOKS[id]; F = look.face;
  return heads[id] = {
    head: headGeometry(), cap: headGeometry(true), eye: eyeGeometry(), iris: TX.eyeTexture(look.iris), face: TX.faceTexture(look),
    skin: std({ color: look.skin, roughness: 0.6 }), ink: look.tattoos ? std({ map: TX.handInkTexture(), transparent: true, depthWrite: false, roughness: 0.6 }) : null,
    neck: std({ map: TX.neckTexture(look), roughness: 0.6 }),
    arms: { R: std({ map: TX.armTexture('R', look), roughness: 0.6 }), L: std({ map: TX.armTexture('L', look), roughness: 0.6 }) },
  };
}
const hairCache = {};
function hair(kind) {
  if (hairCache[kind]) return hairCache[kind];
  if (['locs','crop','platinum'].includes(kind)) return hairCache[kind] = styledHair(kind);
  if (kind === 'twists') return hairCache[kind] = { geo: twists(), shell: afroShell() };
  if (['long','waves','chopped','flipped','shag'].includes(kind)) {
    const shell = ['long','shag'].includes(kind) ? null : beanieGeometry();
    return hairCache[kind] = { geo: hairGeometry(kind), map: TX.hairTexture(), shell };
  }
  const hat = kind === 'beanie';
  return hairCache[kind] = { geo: curlGeometry(hat), shell: hat ? beanieGeometry() : afroShell() };
}

function assets(id, fitIndex) {
  const key = id + fitIndex; if (bodies[key]) return bodies[key];
  const look = LOOKS[id], fit = look.fits[fitIndex], H = headAssets(id), body = [], add = (geo, mat) => body.push([geo, mat]);
  const metal = std({ color: 0xc9ccd0, metalness: 0.95, roughness: 0.25 }), gold = std({ color: 0xd9b878, metalness: 0.9, roughness: 0.3 }), plate = std({ color: 0x4a463e, metalness: 0.7, roughness: 0.55 });
  const roughness = fit.top.roughness ?? 0.92;
  const top = std({ map: TX.topTexture(fit.top), roughness }), cloth = std({ map: TX.clothTexture(fit.top), roughness });
  const sweats = fit.pants.kind === 'sweats', legs = std(sweats ? { map: TX.fleeceTexture(), roughness: 1 } : { map: TX.denimTexture(), color: fit.pants.tint ?? 0xffffff, roughness: 0.95 });
  const leather = std({ map: TX.leatherTexture(), roughness: 0.55 });
  const folds = (y) => (0.0026 * Math.sin(y * 88) + 0.0016 * Math.sin(y * 47 + 1)) * (1 - smoothstep(y, 0.99, 1.17));
  const bulk = fit.top.bulk ?? 0; // thicker fabric stands further off the body
  const collar = fit.top.crew ? 1.4885 : 1.512;
  add(loft(vertical(TORSO, 0.945, collar, torsoWeights, (y) => folds(y) + bulk * (1 - smoothstep(y, 1.4, 1.49))), 56, 48, [1, (collar - 0.945) / 0.567], [true, false], 2.25), top);
  if (fit.top.crew) { // bare collarbones inside a ribbed crew neck
    add(loft(vertical(TORSO, 1.44, 1.512, () => ['chest', 1], () => -0.004), 10, 48, [1, 1], [false, false], 2.25), H.skin);
    const rib = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rib.push(V(Math.cos(a) * 0.098, 1.489, 0.014 + Math.sin(a) * 0.064)); }
    add(band(rib, true, () => [0.0095, 0.0032], () => ['chest', 1], 48, 10), cloth);
  }
  if (fit.belt) add(loft(vertical([[0.897, 0.169, 0.119], [0.94, 0.167, 0.116]], 0.897, 0.94, () => ['hips', 1]), 2, 48, [1, 1], [false, false], 2.25), leather);
  if (sweats) {
    add(loft(vertical([[0.925, 0.164, 0.115], [0.965, 0.164, 0.115]], 0.925, 0.965, () => ['hips', 1]), 2, 48, [1, 1], [false, false], 2.25), std({ map: TX.boxerTexture(), roughness: 0.8 }));
    add(loft(vertical([[0.892, 0.176, 0.126], [0.91, 0.18, 0.13], [0.932, 0.174, 0.124]], 0.892, 0.932, () => ['hips', 1], (y) => 0), 6, 48, [3, 0.1], [false, false], 2.25), legs);
    const cord = std({ color: 0x15161a, roughness: 0.9 }), at = (x, y) => V(x, y, -0.136 - 0.002 * Math.cos(x * 60));
    for (const s of [-1, 1]) { add(band([at(0, 0.91), at(s * 0.022, 0.925), at(s * 0.034, 0.908), at(s * 0.016, 0.9), at(0, 0.909)], false, () => [0.0045, 0.003], () => ['hips', 1], 24, 6), cord); add(band([at(0, 0.91), at(s * 0.01, 0.885), at(s * 0.017, 0.862)], false, () => [0.0045, 0.003], () => ['hips', 1], 12, 6), cord); }
  }
  add(loft(vertical(sweats ? [[0.74, 0.09, 0.07], [0.79, 0.16, 0.115], [0.85, 0.18, 0.13], [0.92, 0.177, 0.127]] : [[0.77, 0.08, 0.055], [0.8, 0.142, 0.098], [0.85, 0.166, 0.118], [0.95, 0.162, 0.112]], sweats ? 0.74 : 0.77, sweats ? 0.92 : 0.95, () => ['hips', 1]), 12, 40, [2, 0.22], [true, true], 2.25), legs);
  add(loft(vertical([[1.44, 0.054, 0.056, 0.018], [1.52, 0.05, 0.053, 0.018], [1.6, 0.051, 0.055, 0.016]], 1.44, 1.6,
    (y) => { const q = smoothstep(y, 1.47, 1.57); return y < 1.46 ? ['chest', 1] : ['neck', 1 - q, 'head', q]; }), 12, 28), H.neck);
  for (const [k, s] of [['R', 1], ['L', -1]]) {
    const arm = [[0, 0.046, 0.05], [0.1, 0.044, 0.049], [0.2, 0.039, 0.043], [0.28, 0.036, 0.037], [0.34, 0.036, 0.039], [0.44, 0.029, 0.031], [0.52, 0.022, 0.027], [0.55, 0.02, 0.026]];
    add(loft(armRing(k, s, arm, 0.04, 0.55), 36, 24, [1, -1]), H.arms[k]);
    if (fit.wristband && k === 'L') {
      const band = [[0.48,0.032,0.035],[0.499,0.031,0.034]];
      add(loft(armRing(k,s,band,0.48,0.499),4,32), std({color:0x16161a,roughness:0.55}));
    }
    if (fit.cuffs) {
      const ivory = std({color:0xefe2ca, roughness:0.38});
      for (const d of [0.485,0.498]) {
        const cuff = [[d,0.032,0.034],[d+0.009,0.032,0.034]];
        add(loft(armRing(k,s,cuff,d,d+0.009),3,24),d===0.485 ? ivory : metal);
      }
    }
    const short = [[-0.05, 0.012, 0.02], [-0.025, 0.038, 0.047], [0.01, 0.052, 0.061], [0.06, 0.059, 0.064], [0.13, 0.062, 0.067], [0.225, 0.065, 0.071]];
    if (!fit.top.sleeves) add(loft(armRing(k, s, short, -0.05, 0.225, (d) => 0.0022 * Math.sin(d * 85 + s)), 26, 28, [1, 0.8], [true, true]), cloth);
    else { // long sleeves: a fitted jersey, or a heavy hoodie bunched above a ribbed cuff
      const b = bulk ? 1 : 0, long = [[-0.05, 0.012, 0.02], [-0.025, 0.038, 0.047], [0.01, 0.052, 0.061], [0.08, 0.053 + b * 0.008, 0.059 + b * 0.008], [0.2, 0.045 + b * 0.016, 0.05 + b * 0.016], [0.28, 0.042 + b * 0.017, 0.044 + b * 0.017], [0.4, 0.036 + b * 0.019, 0.038 + b * 0.019], [0.475, 0.031 + b * 0.017, 0.034 + b * 0.016], [0.5, 0.028 + b * 0.004, 0.032 + b * 0.003], [0.54, 0.026 + b * 0.003, 0.03 + b * 0.002]];
      add(loft(armRing(k, s, long, -0.05, 0.54, (d) => (0.0012 + b * 0.0016) * Math.sin(d * 90 + s) * smoothstep(d, 0, 0.1) * (1 - smoothstep(d, 0.46, 0.5))), 60, 28, [1, 0.95], [true, true]), cloth);
    }
    const x = s * 0.085;
    // Baggy, straight jeans that break over the shoe; sweats are wider still and pool on the floor.
    const leg = sweats ? [[0.012, 0.118, 0.135, -0.03, x * 1.35], [0.07, 0.122, 0.138, -0.02, x * 1.35], [0.2, 0.108, 0.118, 0, x * 1.25], [0.45, 0.1, 0.108, 0, x * 1.15], [0.7, 0.097, 0.112, 0, x * 1.04], [0.86, 0.09, 0.122, 0.002, x * 0.98]]
      : [[0.045, 0.082, 0.098, -0.008, x * 1.1], [0.12, 0.08, 0.094, 0, x * 1.1], [0.3, 0.076, 0.086, 0.004, x * 1.08], [0.5, 0.078, 0.086, -0.004, x * 1.05], [0.7, 0.082, 0.097, 0, x], [0.86, 0.084, 0.112, 0.002, x * 0.96]];
    const w = (y) => { if (y > 0.7) { const q = smoothstep(y, 0.8, 0.94); return ['leg' + k, 1 - q, 'hips', q]; } const q = smoothstep(y, 0.44, 0.56); return ['shin' + k, 1 - q, 'leg' + k, q]; };
    const stack = (y) => (0.0065 * Math.sin(y * 74 + s) + 0.003 * Math.sin(y * 131)) * (1 - smoothstep(y, 0.12, 0.34)) + 0.0022 * Math.sin(y * 38 + s);
    add(loft(vertical(leg, leg[0][0], 0.86, w, stack), 70, 32, [1, 1], [true, true]), legs);
    if (fit.shoes === 'boots') { const boot = std({ map: TX.snakeTexture(), roughness: 0.45 }); for (const g of bootGeometries(k, s)) add(g, boot); }
    else { const [upper, sole] = sneakerGeometries(k, s); add(upper, std({ color: fit.shoes, roughness: 0.6 })); add(sole, std({ color: 0xe4e1da, roughness: 0.7 })); }
  }
  if (fit.drape) {
    const knit = std({map:TX.clothTexture({color:'#c9c1b8',art:'chest'}),roughness:1});
    for (const s of [-1,1]) {
      const path = [onTorso(s*0.138,1.01,1,0.025),onTorso(s*0.127,1.24,1,0.026),
        onTorso(s*0.112,1.408,1,0.023),V(s*0.111,1.456,0),onTorso(s*0.117,1.41,0,0.024),
        onTorso(s*0.12,1.25,0,0.024),onTorso(s*0.124,1.04,0,0.025)];
      add(band(path,false,t=>[0.05-0.025*Math.sin(t*Math.PI)**10,0.021+0.002*Math.sin(t*69)],torsoWeights),knit);
    }
  }
  if (fit.top.art === 'zip') {
    add(loft(vertical([[1.47,0.085,0.076,0.013],[1.53,0.071,0.065,0.014]],1.47,1.53,chestOnly),6,44,[1,0.2]),cloth);
    const zip = [0.956,1.12,1.27,1.36,1.415,1.47,1.52].map(y=>onTorso(0,y,true,0.013));
    add(band(zip,false,()=>[0.003,0.002],torsoWeights),metal);
  }
  if (fit.sweater) { const m = std({ map: TX.clothTexture({ color: fit.sweater, art: 'chest' }), roughness: 0.95 }); for (const g of sweaterGeometries()) add(g, m); }
  if (fit.hood) { const { hood, cord } = hoodGeometries(); add(hood, cloth); for (const g of cord) add(g, std({ color: 0x101114, roughness: 0.9 })); }
  const chain = fit.chain === 'gold' ? [[chainGeometry(), gold]] : fit.chain === 'silver' ? [[necklaceGeometry(0.045, 0.0022), metal], [necklaceGeometry(0.105, 0.0014), metal]] : [];
  if (fit.chain === 'fine' || fit.chain === 'pearls') {
    chain.push([necklaceGeometry(0.126,0.0018),metal]);
    if (fit.chain === 'pearls') {
      chain.push([necklaceGeometry(0.084,0.003),plate]);
      const pearl = std({color:0xfce5c6,roughness:0.27});
      for (let i=-8; i<=8; i++) {
        const x = 0.0075*i, y = 1.485-0.084*(1-(x/0.07)**2)**0.8;
        const p = onTorso(x,y,1,0.008);
        chain.push([new THREE.SphereGeometry(0.0047,10,8).translate(...p.toArray()),i%3 ? pearl : metal]);
      }
    }
  }
  if (fit.chain === 'tags') chain.push([necklaceGeometry(0.145, 0.0025), metal]);
  if (fit.chain === 'collar') chain.push([necklaceGeometry(0.062,0.0016), metal]);
  const knit = fit.hat && fit.hair !== 'beanie' ? TX.knitTexture(fit.hat,fit.emblem) : null;
  return bodies[key] = { ...H, knit, body, chain, leather, metal, gold, plate, hair: hair(fit.hair), look, fit };
}

export class Avatar {
  constructor(id = 'nettspend', fitIndex = 0) {
    const a = assets(id, fitIndex), { look, fit } = a;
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
    const long = fit.hair === 'long', capMat = std({ color: long ? 0xa89f8c : 0x15100d, roughness: 0.9 });
    const hairMat = a.hair.map ? std({ map: a.hair.map, alphaTest: 0.5, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); // no shine: it turned dark curls grey
    const eyeMat = std({ map: a.iris, roughness: 0.12 });
    // Slightly larger than life, scaled about the eyes so the view still lines up.
    const skullGroup = new THREE.Group(), k = 1.12; skullGroup.scale.setScalar(k); skullGroup.position.set(0, 0.1 * (1 - k), -0.088 * (1 - k)); this.bones.head.add(skullGroup);
    this.headMats = [skinMat, capMat, hairMat, eyeMat];
    const put = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; skullGroup.add(m); if (!this.headMats.includes(mat)) this.headMats.push(mat); return m; };
    put(a.head, skinMat); if (long || fit.hair === 'shag') put(a.cap, capMat); put(a.hair.geo, hairMat).castShadow = !!a.hair.map; // no received shadows: hair this close to skin only makes streaks
    for (const s of [1, -1]) { const m = put(a.eye, eyeMat, s * EYE.x, EYE.y + HEAD_MID, EYE.z); m.rotation.y = Math.PI; m.castShadow = false; }
    if (a.hair.shell) {
      const mat = std({ color: fit.hat ?? 0x0d0a08, roughness: 1, side: THREE.DoubleSide });
      if (a.knit) { mat.map = a.knit; mat.color.set(0xffffff); }
      const shell = put(a.hair.shell, mat);
      if (a.knit) {
        shell.scale.set(1.065,1.065,1.065);
        shell.position.y = fit.lowHat ? -0.02 : -0.012;
        if (fit.lowHat) shell.rotation.z = -0.025;
      }
    }
    if (look.ears) { const ear = std({ color: look.skin, roughness: 0.6, side: THREE.DoubleSide }), stud = a.metal.clone();
      for (const s of [1, -1]) { const e = put(earGeometry(s), ear, s * 0.0655, HEAD_MID - 0.018, 0.006); e.rotation.x = -0.12; put(new THREE.SphereGeometry(0.0024, 12, 8), stud, s * 0.0745, HEAD_MID - 0.043, 0.005); } }
    if (look.shades) {
      const frame = a.metal.clone(), lens = std({ color: 0x321725, metalness: 0.46, roughness: 0.14 });
      put(new THREE.BoxGeometry(0.025,0.003,0.004),frame,0,0.105,-0.104);
      for (const s of [-1,1]) {
        const rim = put(new THREE.TorusGeometry(0.029,0.0022,8,48),frame,s*0.036,0.1,-0.1);
        rim.scale.y = 0.62; rim.rotation.y = s*0.19;
        const glass = put(new THREE.SphereGeometry(1,28,16),lens,s*0.036,0.1,-0.1);
        glass.scale.set(0.029,0.018,0.004); glass.rotation.y = s*0.19;
        put(new THREE.BoxGeometry(0.004,0.005,0.106),frame,s*0.07,0.103,-0.043).rotation.y = s*0.11;
      }
    }
    const surface = (x,y) => surfacePoint(a.head,x,y);
    if (look.piercings) accessories(put, fit, surface);
    if (look.lipStud || fit.lipStud) put(new THREE.SphereGeometry(fit.lipStud ? 0.0017 : 0.0011, 12, 8), a.metal.clone(), ...surface(-0.0137,-0.0736).toArray());
    for (const [geo, mat] of a.chain) { const m = new THREE.Mesh(geo, mat); m.position.copy(J.chest).negate(); this.bones.chest.add(m); }
    if (fit.chain === 'tags') {
      const tag = new THREE.Shape();
      tag.moveTo(-0.014,-0.016); tag.lineTo(-0.014,0.016);
      tag.absarc(0,0.016,0.014,Math.PI,0,true);
      tag.lineTo(0.014,-0.016); tag.absarc(0,-0.016,0.014,0,Math.PI,true);
      const geo = new THREE.ExtrudeGeometry(tag,{ depth:0.002, bevelThickness:0.001, bevelSize:0.001, bevelSegments:2 });
      for (const s of [-1,1]) {
        const pendant = new THREE.Mesh(geo,s===1 ? a.metal : a.plate);
        pendant.position.copy(onTorso(s*0.009,1.319,1,0.011+s*0.003)).sub(J.chest);
        pendant.rotation.z = s*0.35;
        this.bones.chest.add(pendant);
      }
    }
    if (fit.chain === 'silver') { // cross pendant
      const p = onTorso(0, 1.375, 1, 0.007).sub(J.chest); for (const [w, h] of [[0.005, 0.042], [0.03, 0.005]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.004), a.metal); m.position.copy(p); if (w > h) m.position.y += 0.006; this.bones.chest.add(m); }
    }
    if (fit.belt) { const buckle = beltBuckle(a.leather, a.plate); buckle.position.set(0, 0.918 - J.hips.y, -0.119); this.bones.hips.add(buckle); }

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
