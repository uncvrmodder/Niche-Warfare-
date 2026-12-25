// The player character: a skinned body built in code, posed from the head and two hands.
import * as THREE from 'three';
import * as TX from './textures.js';
import { createGun } from './gun.js';
import { styledHair, accessories } from './lucy.js';
import { hold } from './hands.js';
import { HINGES, TWISTS, untwist, JOINTS as J, HAND_REST } from './body.js';
import { dress, skinSet, METAL } from './outfit.js';
import { skin } from './fabric.js';
import { clipped, bristles, bristleMaterial, roundTop, haircut, hairMaterial, underlay, underMaterial, headband, shaved, ropeMaterial, headscarf } from './hair.js';
import { V, X, Z, BACK, NAMES, frame, sample } from './shapes.js';
import { LOOKS } from './looks.js';
import { warp, reshape } from './form.js';
import { eyewear, cap, crown, harness } from './extras.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
export const EYE_HEIGHT = 1.66;

// The character faces -Z, so its right side is +X. Joints come from the body mesh.
const len = (a, b) => J[a].distanceTo(J[b]);
const UPPER = len('armR', 'foreR'), FORE = len('foreR', 'handR'), THIGH = len('legR', 'shinR'), SHIN = len('shinR', 'footR');
export const JOINTS = J, LIMBS = { UPPER, FORE, THIGH, SHIN };
export const BONES = NAMES;

// Hands are modelled pointing down -Z, thumb up.
const handFrame = (dir, up) => {
  const z = dir.clone().negate(), x = up.clone().cross(z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
};
// Undo each bone's rest direction, so a pose can be given as plain directions.
const ARM_BIND = {}, FORE_BIND = {}, HAND_BIND = {}, LEG_BIND = {}, SHIN_BIND = {};
const bend = (a, b, c) => { const d = c.clone().sub(a).normalize(), e = b.clone().sub(a); return e.addScaledVector(d, -e.dot(d)).normalize(); }; // which way the joint points
for (const k of ['R', 'L']) {
  const a = J['arm' + k], f = J['fore' + k], h = J['hand' + k], out = bend(a, f, h);
  ARM_BIND[k] = frame(f.clone().sub(a), out).invert(); FORE_BIND[k] = frame(h.clone().sub(f), out).invert(); HAND_BIND[k] = HAND_REST[k].clone().invert();
  LEG_BIND[k] = frame(J['shin' + k].clone().sub(J['leg' + k]), BACK).invert(); SHIN_BIND[k] = frame(J['foot' + k].clone().sub(J['shin' + k]), BACK).invert();
}

// Where a VR controller sits in a hand that holds nothing: the middle of the palm.
const PALM = { R: V(-0.026, 0.004, -0.078), L: V(0.026, 0.004, -0.078) };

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
  const soft = F.soft ?? 0; f -= bump(nx, ny, 0.0198, -0.0365, 0.0024, 0.0075) * 0.0016 * (1 - 0.6 * soft); // groove behind each wing
  if (soft) f += (bump(ax, py, 0.034, -0.05, 0.02, 0.02) * 0.0024 + bump(ax, py, 0.026, -0.046, 0.01, 0.014) * 0.001) * soft; // the fuller cheeks of a young face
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
  f -= bump(ax, py, 0.03, -0.076, 0.01, 0.01) * 0.001 * (1 - soft);
  if (F.build) { // a face's own bones, each by how much it stands out or sinks in, in millimetres
    const b = { bone: 0, hollow: 0, ridge: 0, brow: 0, hood: 0, corner: 0, ...F.build };
    f += (bump(ax, py, 0.045, -0.021, 0.017, 0.0105) * b.bone - bump(ax, py, 0.043, -0.053, 0.013, 0.019) * b.hollow + bump(nx, 0, 0, 0, 0.0056, 1) * b.ridge * S(-py, -0.012, 0.004) * (1 - S(-py, 0.022, 0.034))) * 0.001;
    f += (bump(ax, py, 0.029, 0.0195, 0.02, 0.0062) * b.brow + bump(ax, py, 0.036, 0.0125, 0.017, 0.0042) * b.hood + bump(ax, py, 0.052, -0.072, 0.012, 0.012) * b.corner) * 0.001;
  }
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

const lidded = (s) => { // the white darkens towards the corners and under the upper lid
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 ball;').replace('#include <begin_vertex>', '#include <begin_vertex>\nball = normalize(normal);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 ball;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat shade = (1. - .62 * smoothstep(.38, .86, abs(ball.x))) * (1. - .5 * smoothstep(.02, .42, ball.y)); diffuseColor.rgb *= shade * mix(vec3(1., .93, .9), vec3(1.), shade);');
};
function eyeGeometry() { // unit-mapped so the iris texture faces forward
  const g = new THREE.SphereGeometry(EYE_R, 28, 20), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / (2 * EYE_R) + 0.5, p.getY(i) / (2 * EYE_R) + 0.5);
  const I = g.index.array, lite = []; for (let i = 0; i < I.length; i += 3) if (p.getZ(I[i]) + p.getZ(I[i + 1]) + p.getZ(I[i + 2]) > 1.2 * EYE_R) lite.push(I[i], I[i + 1], I[i + 2]); g.userData.lite = lite; // the part that shows between the lids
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
// A ring through the middle of the nose: an arm comes down out of each nostril and curves in, with a gap between the two tapered ends.
function septumRing(at, size = 1) {
  const W = 0.0096 * size, H = 0.0092 * size, gap = 0.46 * size, N = 56, M = 12, pos = [], nor = [], idx = [], c = V(at.x, at.y + 0.0024 - 0.0016 * (1 - size), at.z - 0.0022), lean = 0.1;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = lerp(gap, Math.PI * 2 - gap, t), thick = 0.00135 * (0.4 + 0.6 * size) * (0.45 + 0.55 * smoothstep(Math.min(t, 1 - t), 0, 0.09)) * (i === 0 || i === N ? 0.05 : 1), dir = V(Math.sin(a) / W, -Math.cos(a) / H, 0).normalize(); // 0 is straight down
    for (let k = 0; k <= M; k++) { const b = (k / M) * Math.PI * 2, n = dir.clone().multiplyScalar(Math.cos(b)).add(V(0, 0, Math.sin(b))), p = V(Math.sin(a) * W, -Math.cos(a) * H, 0).addScaledVector(n, thick); const y = p.y; p.y = y * Math.cos(lean); p.z += -y * Math.sin(lean); pos.push(p.x + c.x, p.y + c.y, p.z + c.z); nor.push(n.x, n.y, n.z); }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const EAR = [[0.0045, -0.0135], [0.0088, -0.004], [0.0088, 0.005], [0.006, 0.0115]], EAR_ARMS = [[[0.006, 0.0115], [0.0025, 0.018]], [[0.006, 0.0115], [-0.003, 0.0135]]]; // the inner fold, and its two arms at the top
function earGeometry(s) { // a rolled rim, the fold inside it, the bowl and the small flap in front of it. z runs from the face to the back of the head
  const pos = [], idx = [], col = [], A = 72, R = 34, bell = (d, w) => Math.exp(-((d / w) ** 2)), seg = (z, y, [a, b]) => { const dz = b[0] - a[0], dy = b[1] - a[1], t = clamp(((z - a[0]) * dz + (y - a[1]) * dy) / (dz * dz + dy * dy), 0, 1); return Math.hypot(z - a[0] - dz * t, y - a[1] - dy * t); };
  for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) {
    const k = i / R, an = (j / A) * Math.PI * 2, sn = Math.sin(an), cs = Math.cos(an), lobe = smoothstep(-sn, 0.35, 1), back = cs > 0 ? 1 : 0, w = back ? 0.0178 - 0.0075 * lobe + 0.0016 * smoothstep(sn, 0, 0.8) : 0.0142 - 0.003 * lobe, z = cs * w * k + 0.0012 * sn * k, y = sn * (sn > 0 ? 0.0305 : 0.0315) * k;
    const front = smoothstep(-cs, 0.55, 0.95) * (1 - smoothstep(sn, 0.35, 0.75)), roll = (1 - 0.75 * lobe) * (1 - front), rim = bell(k - 0.9, 0.075) * roll, gutter = bell(k - 0.74, 0.07) * roll * smoothstep(sn, -0.7, -0.2);
    const fold = Math.max(...[0, 1, 2].map((q) => bell(seg(z, y, [EAR[q], EAR[q + 1]]), 0.0029)), ...EAR_ARMS.map((q) => 0.8 * bell(seg(z, y, q), 0.0024))), bowl = Math.exp(-(((z + 0.0012) / 0.0072) ** 2) - ((y + 0.0035) / 0.0095) ** 2), dish = 0.55 * Math.exp(-(((z + 0.004) / 0.006) ** 2) - ((y - 0.0085) / 0.0034) ** 2);
    const flap = Math.exp(-(((z + 0.0122) / 0.0034) ** 2) - ((y + 0.0055) / 0.0055) ** 2), knob = Math.exp(-(((z - 0.0015) / 0.004) ** 2) - ((y + 0.0165) / 0.0032) ** 2);
    const outX = 0.0035 + (z + 0.0145) * 0.44 + rim * 0.0036 - gutter * 0.0022 + fold * 0.0032 - (bowl + dish) * 0.0078 + flap * 0.0042 + knob * 0.0026 + lobe * 0.0012 * bell(k - 0.6, 0.35) - (k > 0.94 ? ((k - 0.94) / 0.06) ** 2 * 0.0065 : 0);
    pos.push(s * outX, y, z); const v = clamp(1 - 0.62 * bowl - 0.5 * dish - 0.34 * gutter + 0.06 * (rim + fold), 0.3, 1.06); col.push(v, v * (0.9 + 0.1 * v), v * (0.86 + 0.14 * v));
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; s > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---- Avatar ------------------------------------------------------------------------------------
const heads = {}, bodies = {}, std = (o) => new THREE.MeshStandardMaterial(o);
function headAssets(id) {
  if (heads[id]) return heads[id];
  const look = LOOKS[id]; F = look.face;
  return heads[id] = {
    head: headGeometry(), cap: headGeometry(true), eye: eyeGeometry(), iris: TX.eyeTexture(look.iris), face: TX.faceTexture(look),
    ink: look.tattoos ? std({ map: TX.handInkTexture(), transparent: true, depthWrite: false, roughness: 0.6 }) : null, ...skinSet(look),
  };
}
const hairCache = {};
function hair(kind, hat, cap) {
  if (kind.cut) { const key = JSON.stringify(kind) + !!hat + !!cap; return hairCache[key] ??= { cut: kind, geo: haircut(kind.cut, { ...kind, hat: !!(hat || cap) }), shell: hat ? beanieGeometry() : null }; }
  if (hairCache[kind]) return hairCache[kind];
  if (['locs','crop','platinum'].includes(kind)) return hairCache[kind] = styledHair(kind);
  if (kind === 'twists') return hairCache[kind] = { geo: twists(), shell: afroShell() };
  if (['long','waves','chopped','flipped','shag'].includes(kind)) {
    const shell = ['long','shag'].includes(kind) ? null : beanieGeometry();
    return hairCache[kind] = { geo: hairGeometry(kind), map: TX.hairTexture(), shell };
  }
  hat = kind === 'beanie';
  return hairCache[kind] = { geo: curlGeometry(hat), shell: hat ? beanieGeometry() : afroShell() };
}

function assets(id, fitIndex) {
  const key = id + fitIndex; if (bodies[key]) return bodies[key];
  const look = LOOKS[id], fit = look.fits[fitIndex], H = headAssets(id);
  const { body, chain } = dress(look, fit, H);
  const knit = fit.hat && fit.hair !== 'beanie' ? TX.knitTexture(fit.hat,fit.emblem) : null;
  return bodies[key] = { ...H, knit, body, chain, metal: METAL.silver, hair: hair(fit.hair, fit.hat, fit.cap), look, fit };
}

export class Avatar {
  constructor(id = 'nettspend', fitIndex = 0) {
    const a = assets(id, fitIndex), { look, fit } = a;
    this.group = new THREE.Group();
    this.bones = {}; this.slim = look.slim ?? 0.014; this.shrug = look.shrug ?? 0; // how much narrower the shoulders are than the base body's, on each side
    for (const n of NAMES) { const b = this.bones[n] = new THREE.Bone(); b.position.copy(J[n]); this.group.add(b); }
    this.group.updateMatrixWorld(true);
    const hinges = HINGES.map(([a, b]) => { const h = new THREE.Bone(), A = this.bones[a], B = this.bones[b]; h.updateMatrix = function () { this.position.copy(B.position); this.quaternion.slerpQuaternions(A.quaternion, B.quaternion, 0.5); this.matrix.compose(this.position, this.quaternion, this.scale); }; h.position.copy(J[b]); this.group.add(h); return h; });
    const twists = TWISTS.map(([a, b]) => { // only the part of the hand's turn that goes round the forearm
      const t = new THREE.Bone(), A = this.bones[a], B = this.bones[b], d = J[b].clone().sub(J[a]).normalize(), q = new THREE.Quaternion(); t.position.copy(J[a]); this.group.add(t);
      t.updateMatrix = function () { q.copy(A.quaternion).invert().multiply(B.quaternion); const s = q.x * d.x + q.y * d.y + q.z * d.z; q.set(d.x * s, d.y * s, d.z * s, q.w).normalize(); this.position.copy(A.position); this.quaternion.copy(A.quaternion).multiply(q); this.matrix.compose(this.position, this.quaternion, this.scale); }; return t;
    });
    this.group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton([...NAMES.map((n) => this.bones[n]), ...hinges, ...twists]);
    for (const [geo, mat, name] of a.body) {
      const m = new THREE.SkinnedMesh(untwist(geo), mat); m.name = name;
      m.castShadow = !geo.userData.light; m.receiveShadow = true; m.frustumCulled = false;
      this.group.add(m); m.bind(skeleton); if (geo.morphAttributes.position) { if (this.palms) this.palms.L = m; else this.palms = { R: m }; } // the right hand comes first
    }
    this.bones.chest.scale.x = look.narrow ?? 0.95; if (look.deep) { this.bones.chest.scale.z = look.deep; this.bones.hips.scale.set(look.hips ?? 1, 1, look.hips ?? 1); } // a slighter build: the ribs and shirt draw in, and the arms follow by `slim`
    const skinMat = id === 'nettspend' ? new THREE.MeshStandardMaterial({ map: a.face, alphaTest: 0.5, roughness: 0.55 }) : skin({ map: a.face, alphaTest: 0.5, roughness: look.paint.rough ?? 0.5 }); // eye openings are cut by alpha
    const long = fit.hair === 'long', capMat = std({ color: long ? 0xa89f8c : 0x15100d, roughness: 0.9 });
    const hairMat = ['dreads', 'locs'].includes(a.hair.cut?.cut) ? ropeMaterial() : a.hair.cut ? hairMaterial({ cloud: 'curl', curls: 'wisp', loops: 'wisp', skullet: 'wisp', crop: 'wisp', round: 'curl' }[a.hair.cut.cut] ?? 'fine', a.hair.cut.shine ?? (['cloud', 'round'].includes(a.hair.cut.cut) ? 0.03 : 0.5)) : a.hair.map ? std({ map: a.hair.map, alphaTest: 0.5, vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); // no shine: it turned dark curls grey
    const eyeMat = std({ map: a.iris, roughness: look.paint.eyeShine ? 0.34 : 0.12, envMapIntensity: look.paint.eyeShine ?? 1 });
    if (id !== 'nettspend') { eyeMat.onBeforeCompile = lidded; eyeMat.customProgramCacheKey = () => 'lidded'; skinMat.alphaToCoverage = true; } // soft lid edges, and eyes that sit in the lids' shade
    if (a.hair.cut?.lift) hairMat.color.set('#fff6ea').multiplyScalar(a.hair.cut.lift); // bleached hair, brighter than its curl texture
    // Slightly larger than life, scaled about the eyes so the view still lines up.
    const skullGroup = new THREE.Group(), k = 1.12; skullGroup.scale.setScalar(k); skullGroup.position.set(0, 0.1 * (1 - k), -0.088 * (1 - k)); this.bones.head.add(skullGroup);
    this.headMats = [skinMat, capMat, hairMat, eyeMat];
    const put = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.name = geo === a.head ? 'head' : geo === a.eye ? 'eye' : mat === hairMat || mat === capMat ? 'hair' : 'headDetail'; skullGroup.add(m); if (!this.headMats.includes(mat)) this.headMats.push(mat); return m; };
    put(a.head, skinMat); if (a.hair.cut) {
      capMat.color.set(a.hair.cut.root).multiplyScalar({ cloud: 0.8, curls: 1, loops: 1 }[a.hair.cut.cut] ?? 0.45); capMat.envMapIntensity = 0.2; capMat.roughness = 1; const inside = ['skullet', 'dreads', 'locs', 'crop', 'round'].includes(a.hair.cut.cut) ? (a.shaved ??= shaved(a.head, a.hair.cut.root, ['dreads', 'locs'].includes(a.hair.cut.cut), a.hair.cut.cut === 'crop', a.hair.cut.line, a.hair.cut.cut === 'round')) : a.hair.cut.cut === 'buzz' ? null : underlay(a.hair.cut.cut, a.hair.cut); if (inside) put(inside, underMaterial(a.hair.cut.cut)).castShadow = !a.shaved;
      if (a.hair.cut.cut === 'buzz') { a.shaved = true; a.clipped ??= clipped(a.head, a.hair.cut, look.skin); put(...a.clipped).castShadow = false; if (!fit.hat) put(a.bristles ??= bristles(a.head, a.hair.cut), a.bristleMat ??= bristleMaterial()).castShadow = false; }
      if (a.hair.cut.cut === 'round' && !fit.hat && !fit.cap) { const m = put(roundTop(a.hair.cut), underMaterial('cloud')); if (a.hair.cut.lift) m.material.color.set('#fff6ea').multiplyScalar(a.hair.cut.lift * 0.6); }
      if (!a.shaved) put(new THREE.SphereGeometry(0.03, 20, 6, 0, Math.PI * 2, 0, 0.75).scale(1, 0.55, 1.2).translate(0, HEAD_MID + 0.0945, 0), capMat); // closes the crown
      if (a.hair.cut.scarf === true) put(headscarf(), std({ map: TX.scarfTexture(), roughness: 0.78, envMapIntensity: 0.6, side: THREE.DoubleSide }));
      if (a.hair.cut.band) put(headband(), std({ map: TX.towelTexture(a.hair.cut.band), roughness: 1 }));
    }
     if (long || fit.hair === 'shag' || (a.hair.cut && !a.shaved)) put(a.cap, capMat); if (a.hair.geo.attributes.position.count) put(a.hair.geo, hairMat).castShadow = !!a.hair.map || !!a.hair.cut; // no received shadows: hair this close to skin only makes streaks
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
    if (look.ears) { const ear = std({ color: new THREE.Color(look.skin).multiply(new THREE.Color(0.72, 0.695, 0.677)), vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), stud = a.metal.clone();
      for (const s of [1, -1]) { const e = put(earGeometry(s), ear, s * 0.0655, HEAD_MID - 0.018, 0.006); e.rotation.x = -0.12; e.scale.setScalar(look.earSize ?? 1); if (look.earIce) { // a cluster of stones as wide as the lobe
          const ice = std({ color: 0xeef2f6, metalness: 0.9, roughness: 0.16, envMapIntensity: 1.6 }), at = [[0, 0, 0.0031], ...Array.from({ length: 7 }, (_, i) => [Math.cos(i * 0.898) * 0.0046, Math.sin(i * 0.898) * 0.0046, 0.0019])]; for (const [z, y, q] of at) put(new THREE.OctahedronGeometry(q, 1), ice, s * (0.0752 - 0.0012 * (q < 0.003)), HEAD_MID - 0.043 + y, 0.003 + z).rotation.set(0.4, 0.3, 0.2);
        } else if (look.hoops) { const gilt = std({ color: 0xd9ae5c, metalness: 1, roughness: 0.24 }); // a small hoop, with a thin cross on the left one
          const at = (g, x, y, z) => { const m = put(g, gilt, s * (0.0762 + x), HEAD_MID + y, z); return m; }; at(new THREE.TorusGeometry(0.0052, 0.0008, 8, 28), 0, -0.0505, 0.004).rotation.y = Math.PI / 2 - s * 0.35; if (s < 0 || look.hoops === 2) { at(new THREE.CylinderGeometry(0.0007, 0.0007, 0.015, 8), 0.0008, -0.064, 0.004); const b = at(new THREE.CylinderGeometry(0.0007, 0.0007, 0.0072, 8), 0.0008, -0.061, 0.004); b.rotation.set(Math.PI / 2, 0, 0); }
        } else put(new THREE.SphereGeometry(0.0024, 12, 8), stud, s * 0.0745, HEAD_MID - 0.043, 0.005); } }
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
    if (fit.shades) { // dark wrap glasses
      const [glass, frame] = [std({ color: fit.shades.lens ?? 0x08080a, roughness: 0.08, metalness: 0.35 }), std({ color: fit.shades.frame ?? 0x0b0b0d, roughness: 0.3 })], y0 = HEAD_MID + EYE.y + 0.002, bend = (x) => -0.1035 + 0.034 * (Math.abs(x) / 0.072) ** 2.4;
      for (const s of [-1, 1]) {
        const pos = [], idx = [], rim = [], A = 22, B = 8, half = (u) => 0.0168 * (1 - 0.28 * u) * (1 - Math.abs(2 * u - 1) ** 5) ** 0.42; for (let i = 0; i <= A; i++) { const u = i / A, x = lerp(0.0075, 0.071, u), h = half(u), lift = 0.0045 * u; for (let j = 0; j <= B; j++) { const v = (j / B) * 2 - 1, q = Math.sqrt(1 - v * v); pos.push(s * x, y0 + lift + v * h, bend(x) - 0.0035 * q); if (i < A && j < B) { const a = i * (B + 1) + j, b = a + B + 1; idx.push(...(s < 0 ? [a, a + 1, b, a + 1, b + 1, b] : [a, b, a + 1, a + 1, b, b + 1])); } } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); glass.side = THREE.DoubleSide; put(g, glass); for (const d of [1, -1]) for (let i = 0; i <= A; i++) { const u = d > 0 ? i / A : 1 - i / A, x = lerp(0.0075, 0.071, u); rim.push(V(s * x, y0 + 0.0045 * u + d * half(u), bend(x) - 0.0005)); }
        put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 80, 0.0017, 6, true), frame); put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.071, y0 + 0.006, -0.07), V(s * 0.0775, y0 + 0.006, -0.05), V(s * 0.0795, y0 + 0.004, -0.01), V(s * 0.077, y0 - 0.012, 0.022)]), 20, 0.0026, 6), frame);
      }
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.009, y0 + 0.004, -0.1035), V(0, y0 + 0.007, -0.108), V(0.009, y0 + 0.004, -0.1035)]), 10, 0.002, 6), frame);
    }
    if (fit.eyewear) for (const [g, m] of eyewear(fit.eyewear)) { const e = put(g, m); if (m.transparent) e.castShadow = false; }
    if (fit.cap) for (const [g, m] of cap(fit.cap)) put(g, m);
    if (fit.crown) for (const [g, m] of crown()) put(g, m);
    if (fit.harness) for (const [g, m] of harness()) put(g, m);
    for (const [x, y, r = 0.00125] of look.studsAt ?? []) put(new THREE.SphereGeometry(r, 12, 8), a.metal.clone(), ...surface(x, y).toArray());
    if (look.piercings) accessories(put, fit, surface);
    if (look.septum) put(septumRing(surface(0.0001, -0.0466), look.septum.size), std({ color: fit.septum ?? look.septum.color, metalness: fit.septum ? 0.95 : 0.1, roughness: 0.3 }));
    if (look.browStud) put(new THREE.SphereGeometry(0.0012, 12, 8), a.metal.clone(), ...surface(...look.browStud).toArray());
    if (look.lipStud || fit.lipStud) put(new THREE.SphereGeometry(fit.lipStud ? 0.0017 : 0.0011, 12, 8), a.metal.clone(), ...surface(-0.0137,-0.0736).toArray());
    const form = look.face.form; if (form) for (const m of skullGroup.children) {
      if (m.geometry === a.eye) { warp(form, m.position); m.scale.setScalar(1 + (form.eyes ?? 0)); continue; } // eyeballs stay round
      m.updateMatrix(); m.geometry = reshape(m.geometry, form, id, m.matrix); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
    }
    for (const [geo, mat, name] of a.chain) { const m = new THREE.Mesh(geo, mat); m.name = name; m.position.copy(J.chest).negate(); this.bones.chest.add(m); }
    this.hands = {};
    for (const k of ['R', 'L']) { this.hands[k] = new THREE.Group(); this.group.add(this.hands[k]); }
    this.gun = createGun(look.gun); this.grip = hold(look.gun); this.takeGun(); this.finger = 0; this.under = 0; this.squeeze = 0;

    this.yaw = null; this.phase = 0; this.stride = 0; this.velocity = V(); this.last = V();
  }

  // Puts the gun in the right hand, the way that hand was fitted to it.
  takeGun() { const g = this.gun.group, back = this.grip.R.q.clone().invert(); this.hands.R.add(g); g.position.copy(this.grip.R.p).negate().applyQuaternion(back); g.quaternion.copy(back); g.scale.setScalar(1); }
  curl(k, ...w) { const m = this.palms?.[k]?.morphTargetInfluences; if (m) w.forEach((x, i) => { m[i] = x; }); }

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
    const neck = head.clone().add(local(0, -0.068 + (this.shrug ?? 0), 0.015)); // a little closer than the rest pose, for a shorter neck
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
      const foot = hips.clone().setY(0).add(local(s * 0.145, 0, drop * -0.12 - 0.011 + (s > 0 ? 0.03 : -0.03)))
        .addScaledVector(dir, Math.sin(ph) * 0.27 * this.stride);
      foot.y = J.footR.y + lift * 0.13;
      const gap = hip.distanceTo(foot) * 1.0006 / (THIGH + SHIN), fit = gap > 0.985 && gap < 1 ? gap : 1; // stand on a straight leg, not a hair short of one
      const toe = local(s * 0.12, 0, -1).normalize(), L = this.limb(hip, foot, THIGH * fit, SHIN * fit, toe);
      const back = L.out.clone().negate();
      this.setBone('leg' + k, hip, frame(L.mid.clone().sub(hip), back).multiply(LEG_BIND[k]));
      this.setBone('shin' + k, L.mid, frame(foot.clone().sub(L.mid), back).multiply(SHIN_BIND[k]));
      this.setBone('foot' + k, foot, yawQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-lift * 0.45, -s * 0.16, 0, 'YXZ'))));
    }

    if (this.gun.group.parent !== this.hands.R) this.takeGun();
    // The free hand holds up a long gun, and lets go when it is taken away to reload or the player moves it off.
    const { support } = this.gun.spec;
    if (support && !hands.R) { // nobody is aiming it: a long gun is carried low across the body, muzzle down and away
      const sway = Math.sin(this.phase) * 0.012 * this.stride, low = hips.clone().add(local(0.165, 0.135 + sway, -0.235 - this.stride * 0.02)); hands = { ...hands, R: { p: low.multiplyScalar(scale), q: yawQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, 0.72, 0.12, 'YXZ'))) } };
    }
    const spot = support && hands.R ? V(...support).applyQuaternion(hands.R.q).multiplyScalar(scale).add(hands.R.p) : null;
    if (spot && !hands.L) hands = { R: hands.R, L: { p: spot, q: hands.R.q } };
    const ease = (now, want, rate) => now + (want - now) * (1 - Math.exp(-dt * rate));
    this.under = ease(this.under, spot && hands.L.p.distanceTo(spot) < 0.05 * scale ? 1 : 0, 16); this.squeeze = ease(this.squeeze, hands.L?.squeeze ?? 0, 22);
    this.alert = pull > 0.02 || kick > 0.02 ? 0.9 : (this.alert ?? 0) - dt; this.finger = ease(this.finger, this.alert > 0 ? 1 : 0, this.alert > 0 ? 40 : 7);
    const pulled = Math.min(1, Math.max(pull, kick)); this.curl('R', this.finger * (1 - pulled), this.finger * pulled, 0); this.curl('L', this.under, this.squeeze * (1 - this.under));
    for (const [k, s] of [['R', 1], ['L', -1]]) {
      const shoulder = spine(J['arm' + k]);
      let wrist, hq;
      if (hands[k]) {
        const gq = hands[k].q, at = hands[k].p.clone().divideScalar(scale), open = { p: PALM[k].clone().negate(), q: new THREE.Quaternion() }, held = k === 'R' ? this.grip.R : this.grip.S, w = k === 'R' ? 1 : this.under;
        if (held) { open.p.lerp(held.p, w); open.q.slerp(held.q, w); } hq = gq.clone().multiply(open.q); wrist = open.p.applyQuaternion(gq).add(at);
      } else { // hang at the side, swinging with the walk
        const swing = Math.sin(this.phase + (s > 0 ? Math.PI : 0)) * 0.35 * this.stride;
        const d = local(s * (this.a?.fit?.top?.slim ? 0.115 : 0.15), -1, -0.1 - swing).normalize();
        wrist = shoulder.clone().addScaledVector(d, 0.52); hq = handFrame(d, local(0, 0, -1));
      }
      const low = clamp((shoulder.y - wrist.y) / 0.42, 0, 1); shoulder.add(local(-s * (0.009 * low + this.slim), -0.017 * low - this.slim * 0.4, 0)); // shoulders slope when the arms are down
      const reach = wrist.clone().sub(shoulder), far = reach.length() - (UPPER + FORE);
      if (far > 0) shoulder.addScaledVector(reach.normalize(), Math.min(far, 0.06));
      const A = this.limb(shoulder, wrist, UPPER, FORE, local(s * (hands[k] ? 0.45 : 0.2), hands[k] ? -1 : -0.3, hands[k] ? 0.35 : 1));
      this.setBone('arm' + k, shoulder, frame(A.mid.clone().sub(shoulder), A.out).multiply(ARM_BIND[k]));
      this.setBone('fore' + k, A.mid, frame(wrist.clone().sub(A.mid), A.out).multiply(FORE_BIND[k]));
      this.setBone('hand' + k, wrist, hq.clone().multiply(HAND_BIND[k]));
      this.hands[k].position.copy(wrist); this.hands[k].quaternion.copy(hq);
    }
    this.gun.update(kick, pull);
  }

  // Where every joint is now, in the world: the start of a fall.
  joints() { this.group.updateMatrixWorld(true); return Object.fromEntries(NAMES.map((n) => [n, this.bones[n].getWorldPosition(V())])); }

  // Poses the body from loose joints (world space), for a ragdoll. The next pose() puts everything back.
  // dropGun lets go of the gun, leaves it beside the avatar and returns it.
  poseJoints(points, { facing = null, dropGun = false } = {}) {
    this.group.updateMatrixWorld(true);
    const p = Object.fromEntries(NAMES.map((n) => [n, this.group.worldToLocal(points[n].clone())])), Q = {};
    const back = (r, l, up) => { const b = p[r].clone().sub(p[l]).cross(up); if (b.lengthSq() < 1e-8) b.copy(facing ?? Z).multiplyScalar(facing ? -1 : 1); return b.normalize(); };
    const up = p.neck.clone().sub(p.chest), waist = p.chest.clone().sub(p.hips), chestBack = back('armR', 'armL', up), hipBack = back('legR', 'legL', waist);
    const turn = (a, b, ref) => frame(p[a].clone().sub(p[b]), ref).multiply(frame(J[a].clone().sub(J[b]), BACK).invert());
    Q.chest = turn('chest', 'neck', chestBack); Q.hips = turn('hips', 'chest', hipBack); Q.head = turn('neck', 'head', chestBack); Q.neck = Q.chest.clone().slerp(Q.head, 0.5);
    for (const k of ['R', 'L']) for (const [a, b, c, root, out, bind] of [['arm', 'fore', 'hand', 'chest', bend(J['arm' + k], J['fore' + k], J['hand' + k]), ARM_BIND[k]], ['leg', 'shin', 'foot', 'hips', BACK, LEG_BIND[k]]]) {
      const [A, B, C] = [p[a + k], p[b + k], p[c + k]], d = C.clone().sub(A).normalize(), e = B.clone().sub(A), ref = out.clone().applyQuaternion(Q[root]);
      e.addScaledVector(d, -e.dot(d)); if (a === 'leg') e.negate(); ref.multiplyScalar(0.03).add(e).normalize();
      Q[a + k] = frame(B.clone().sub(A), ref).multiply(bind);
      const now = C.clone().sub(B).normalize(), rest = J[c + k].clone().sub(J[b + k]).normalize().applyQuaternion(Q[a + k]);
      Q[c + k] = Q[b + k] = new THREE.Quaternion().setFromUnitVectors(rest, now).multiply(Q[a + k]);
    }
    for (const n of NAMES) this.setBone(n, p[n], Q[n]);
    for (const k of ['R', 'L']) { this.hands[k].position.copy(p['hand' + k]); this.hands[k].quaternion.copy(Q['hand' + k]).multiply(HAND_REST[k]); }
    this.group.updateMatrixWorld(true);
    if (dropGun) { this.curl('R', 0, 0, 1); this.curl('L', 0, 0); } if (dropGun && this.group.parent) { this.group.parent.attach(this.gun.group); return this.gun.group; }
  }
}
