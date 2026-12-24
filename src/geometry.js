// Turns arena.js into drawable geometry. Pure maths, so tools/bake-light.mjs can run it to light the map ahead of time.
//   flats   big flat rectangles; each owns a patch of the light map
//   shapes  small or curved pieces; lit from the light volume
import { BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, Matrix4, Matrix3, Vector3, Euler, Quaternion } from 'three';
import { solids, props, ramps, LAMPS, ROOMS, MIRROR, PIT, DECK, CAR } from './arena.js';

export const METRES = { floor: 5, concrete: 4, brick: 2, block: 1.6, tile: 1.2, ribbed: 1.12, paint: 1.5, plate: 0.64, gravel: 2.2, wood: 1, crate: 0, card: 0.7, metal: 1.5 };
export const TEXELS = 12, LIGHT_W = 2048; // light-map texels per metre, atlas width
const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

const drawn = solids.filter((s) => !s.hide && !['rail', 'gate', 'bench', 'cabinet'].includes(s.k));
const walls = drawn.filter((s) => !s.soft).map((s) => ({ ...s, c: Math.cos(s.r), n: Math.sin(s.r) }));
const inside = (x, y, z, skip) => walls.some((s) => { if (s === skip || y < s.y + 1e-3 || y > s.y + s.h - 1e-3) return false; const dx = x - s.x, dz = z - s.z; return Math.abs(dx * s.c - dz * s.n) < s.w / 2 - 1e-3 && Math.abs(dx * s.n + dz * s.c) < s.d / 2 - 1e-3; });
const seen = (x, y, z) => ROOMS.some((r) => x > r.x0 - 0.35 && x < r.x1 + 0.4 && z > r.z0 - 0.05 && z < r.z1 + 0.4 && y > r.y0 - 0.05 && y < r.y1 + 0.3);

function boxFaces(s, src) {
  const c = Math.cos(s.r), n = Math.sin(s.r), W = s.w / 2, D = s.d / 2, tint = rgb(s.tint ?? 0xffffff), out = [];
  const P = (x, y, z) => V(s.x + x * c + z * n, s.y + y, s.z - x * n + z * c), T = (x, y, z) => V(x * c + z * n, y, -x * n + z * c);
  const all = { t: [[-W, s.h, D], [s.w, 0, 0], [0, 0, -s.d], [0, 1, 0]], b: [[-W, 0, -D], [s.w, 0, 0], [0, 0, s.d], [0, -1, 0]],
    s: [[-W, 0, D], [s.w, 0, 0], [0, s.h, 0], [0, 0, 1]], n: [[W, 0, -D], [-s.w, 0, 0], [0, s.h, 0], [0, 0, -1]], e: [[W, 0, D], [0, 0, -s.d], [0, s.h, 0], [1, 0, 0]], w: [[-W, 0, -D], [0, 0, s.d], [0, s.h, 0], [-1, 0, 0]] };
  for (const k of s.faces ?? 'tbsnew') {
    const [o, u, v, nn] = all[k], O = P(...o), U = T(...u), Vv = T(...v), N = T(...nn), lu = U.length(), lv = Vv.length(); if (lu < 0.01 || lv < 0.01) continue;
    let vis = 0; const m = (len) => Math.min(9, Math.max(3, Math.ceil(len / 0.8))), mu = m(lu), mv = m(lv);
    for (let i = 0; i < mu && !vis; i++) for (let j = 0; j < mv && !vis; j++) { const p = O.clone().addScaledVector(U, (i + 0.5) / mu).addScaledVector(Vv, (j + 0.5) / mv).addScaledVector(N, 0.012); if (seen(p.x, p.y, p.z) && !inside(p.x, p.y, p.z, src ?? s)) vis = 1; }
    if (!vis) continue;
    const M = METRES[s.m], a = O.clone().sub(V()), ud = U.clone().normalize(), vd = Vv.clone().normalize();
    // World-aligned texture on fixed walls, so neighbouring pieces line up; whole faces on crates.
    const turned = Math.abs(s.r) > 1e-4, u0 = M ? (turned ? (s.x * 1.7 + s.z) % 5 : a.dot(ud)) / M : 0, v0 = M ? (turned ? 0 : a.dot(vd)) / M : 0;
    out.push({ m: s.m, tint, O, U, V: Vv, N, uv: [u0, v0, M ? lu / M : 1, M ? lv / M : 1], lu, lv });
  }
  return out;
}

export function build() {
  const flats = [], bags = {};
  for (const s of solids) { if (s.hide || ['rail', 'gate', 'bench', 'cabinet'].includes(s.k)) continue; flats.push(...boxFaces(s)); }
  const quad = (m, O, U, Vv, tint = 0xffffff, uv) => { const N = U.clone().cross(Vv).normalize(), lu = U.length(), lv = Vv.length(), M = METRES[m]; flats.push({ m, tint: rgb(tint), O, U, V: Vv, N, uv: uv ?? [0, 0, lu / M, lv / M], lu, lv }); };

  // ---- Shape helpers -----------------------------------------------------------------------------
  const nm = new Matrix3(), p = V(), q = V();
  function put(m, geo, mat, tint = 0xffffff, scale = 1, rough = 0) {
    const b = (bags[m] ??= { pos: [], nor: [], uv: [], tint: [], idx: [] }), P = geo.attributes.position, N = geo.attributes.normal, base = b.pos.length / 3, c = rgb(tint), M = (METRES[m] || 1) / scale;
    nm.getNormalMatrix(mat);
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); q.fromBufferAttribute(N, i); const ax = Math.abs(q.x), ay = Math.abs(q.y), az = Math.abs(q.z);
      const [ou, ov] = geo.userData?.off ?? [0, 0]; if (geo.userData?.uv) { const t = geo.attributes.uv; b.uv.push(t.getX(i) * geo.userData.uv[0] / M, t.getY(i) * geo.userData.uv[1] / M); } else if (ay > ax && ay > az) b.uv.push(p.x / M + ou, p.z / M + ov); else if (ax > az) b.uv.push(p.z / M + ou, p.y / M + ov); else b.uv.push(p.x / M + ou, p.y / M + ov);
      p.applyMatrix4(mat); q.applyMatrix3(nm).normalize(); b.pos.push(p.x, p.y, p.z); b.nor.push(q.x, q.y, q.z); b.tint.push(...c);
    }
    const ix = geo.index.array; for (let i = 0; i < ix.length; i++) b.idx.push(ix[i] + base);
  }
  const M4 = (x, y, z, r = 0, rx = 0, rz = 0) => new Matrix4().compose(V(x, y, z), new Quaternion().setFromEuler(new Euler(rx, r, rz, 'YXZ')), V(1, 1, 1));
  // A cardboard box gets a strip of tape over the lid and a paper label on both ends.
  function tape(root, w, h, d, X, Y, Z, r, k) {
    const m = root.clone().multiply(M4(X, Y, Z, r)), bit = (a, b, c, x, y, z, t) => put('paint', new BoxGeometry(a, b, c), m.clone().multiply(M4(x, y, z)), t);
    bit(0.055, h * 0.24, d + 0.004, 0, h * 0.88 + 0.002, 0, 0xa8854f); for (const s of [-1, 1]) { const x = s * (k < 0.5 ? 0.24 : -0.22) * w, lw = Math.min(0.15, w * 0.3); if (k < 0.85) { bit(lw, lw * 0.72, 0.003, x, h * 0.42, s * (d / 2 + 0.001), 0xe4dfd2); for (let i = 0; i < 3; i++) bit(lw * (0.75 - i * 0.18), 0.007, 0.004, x - s * lw * i * 0.09, h * 0.42 + lw * (0.2 - i * 0.18), s * (d / 2 + 0.0015), 0x2c2c2c); } }
  }
  function at(x, y, z, r = 0) { // a little workshop with its own origin
    const root = M4(x, y, z, r), go = (m, geo, mat, t, k) => put(m, geo, root.clone().multiply(mat), t, k);
    return {
      box: (m, w, h, d, X, Y, Z, t, o = {}) => { if (m === 'card' && h > 0.2) { const k = Math.abs(Math.sin(w * 91 + d * 47)); if (t === 0xffffff) t = [0xffffff, 0xe6dccb, 0xd2bfa4, 0xf4ead8][Math.floor(k * 4)]; tape(root, w, h, d, X, Y, Z, o.r ?? 0, k); } const g = new BoxGeometry(w, h, d); if (o.off) g.userData = { off: o.off }; go(m, g, M4(X, Y + (o.mid ? 0 : h / 2), Z, o.r, o.rx, o.rz), t, o.k); },
      cyl: (m, R, h, X, Y, Z, t, o = {}) => { const n = o.n ?? 14, g = new CylinderGeometry(o.top ?? R, R, h, n, 1, !!o.open); g.userData = { uv: [6.283 * R, h] }; go(m, g, M4(X, Y + (o.mid ? 0 : h / 2), Z, o.r, o.rx, o.rz), t, o.k); },
      ball: (m, R, X, Y, Z, t, o = {}) => go(m, new SphereGeometry(R, o.n ?? 12, o.v ?? 8), M4(X, Y, Z), t),
      ring: (m, R, w, X, Y, Z, t, o = {}) => go(m, new TorusGeometry(R, w, o.v ?? 6, o.n ?? 20), M4(X, Y, Z, o.r, o.rx, o.rz), t),
      tube: (m, R, a, b, t, o = {}) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(), g = new CylinderGeometry(R, R, L, o.n ?? 8, 1, true); g.userData = { uv: [6.283 * R, L] }; const mt = new Matrix4().compose(A.add(B).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)); go(m, g, mt, t); },
    };
  }
  const W = at(0, 0, 0), YEL = 0xc08a18, DARK = 0x2b2c2e, STEEL = 0x8b8d8e;

  // ---- Props -------------------------------------------------------------------------------------
  const make = {
    barrel(o, { tint }) { o.cyl('paint', 0.29, 0.88, 0, 0, 0, tint, { n: 20 }); for (const y of [0.02, 0.3, 0.58, 0.86]) o.ring('paint', 0.292, 0.012, 0, y, 0, tint, { rx: Math.PI / 2, v: 5, n: 20 }); o.cyl('paint', 0.03, 0.02, 0.15, 0.88, 0.08, STEEL, { n: 8 }); },
    guard(o) { for (const x of [-0.34, 0.34]) for (const z of [-0.34, 0.34]) o.box('paint', 0.07, 1.15, 0.07, x, 0, z, YEL); for (const y of [0.35, 0.95]) for (const s of [-1, 1]) { o.box('paint', 0.7, 0.09, 0.03, 0, y, s * 0.365, YEL); o.box('paint', 0.03, 0.09, 0.7, s * 0.365, y, 0, YEL); } },
    stringer(o, a) { const L = Math.hypot(a.z1 - a.z, a.y1 - a.y), ang = Math.atan2(a.y1 - a.y, a.z1 - a.z), mid = (a.z1 - a.z) / 2, my = (a.y1 - a.y) / 2, up = a.y1 - a.y > 1.5; o.box(up ? 'paint' : 'concrete', 0.05, 0.3, L, 0, my - 0.1, mid, up ? 0x46484a : 0xffffff, { rx: -ang, mid: true });
      if (up) { for (const h of [0.52, 0.98]) o.tube('paint', 0.021, [0, h, 0], [0, h + a.y1 - a.y, a.z1 - a.z], YEL); for (let i = 0; i <= 4; i++) { const k = i / 4; o.tube('paint', 0.019, [0, k * (a.y1 - a.y), k * (a.z1 - a.z)], [0, 0.98 + k * (a.y1 - a.y), k * (a.z1 - a.z)], YEL, { n: 6 }); } } },
    hanger(o, { h }) { o.tube('paint', 0.014, [0, -0.1, 0], [0, h, 0], STEEL, { n: 6 }); o.box('paint', 0.12, 0.02, 0.12, 0, 0, 0, STEEL); },
    pallets(o, { n }) { for (let i = 0; i < n; i++) { const y = i * 0.145, j = Math.sin(i * 7.3) * 0.02; for (const z of [-0.44, 0, 0.44]) o.box('wood', 1.2, 0.08, 0.09, j, y + 0.02, z, 0xb9a78e); for (let k = 0; k < 6; k++) o.box('wood', 0.13, 0.02, 1, -0.53 + k * 0.212 + j, y + 0.1, 0, k % 2 ? 0xc6b59b : 0xa99679); for (const x of [-0.5, 0, 0.5]) o.box('wood', 0.1, 0.02, 1, x + j, y, 0, 0xa39075); } },
    barrier(o) { const C = { off: [0.25, 0.125] }; o.box('concrete', 2, 0.16, 0.5, 0, 0, 0, 0xffffff, C); for (const s of [-1, 1]) { o.box('concrete', 2, 0.26, 0.05, 0, 0.14, s * 0.155, 0xffffff, { rx: s * -0.62, ...C }); } o.box('concrete', 2, 0.2, 0.3, 0, 0.14, 0, 0xffffff, C); o.box('concrete', 2, 0.72, 0.2, 0, 0.23, 0, 0xffffff, C); for (const x of [-0.6, 0.6]) o.box('paint', 0.28, 0.12, 0.204, x, 0.72, 0, YEL); },
    cable(o) { for (const x of [-0.4, 0.4]) o.cyl('wood', 0.6, 0.06, x, 0.6, 0, 0xa8957a, { mid: true, rz: Math.PI / 2, n: 24 }); o.cyl('paint', 0.42, 0.74, 0, 0.6, 0, 0x1c1c1e, { mid: true, rz: Math.PI / 2, n: 20 }); for (let i = 0; i < 9; i++) o.ring('paint', 0.42, 0.045, -0.33 + i * 0.083, 0.6, 0, i % 4 === 1 ? 0x55221c : 0x232326, { r: Math.PI / 2, v: 5 }); },
    container(o, { tint, open }) {
      const L = 6.06, w = 2.44, h = 2.6, side = 0x9a9a9a;
      for (const s of [-1, 1]) { o.box('paint', L, 0.16, 0.1, 0, 0, s * (w / 2 - 0.05), tint); o.box('paint', L, 0.1, 0.1, 0, h - 0.1, s * (w / 2 - 0.05), tint); for (const e of [-1, 1]) o.box('paint', 0.14, h, 0.14, e * (L / 2 - 0.07), 0, s * (w / 2 - 0.07), tint); o.box('ribbed', L - 0.2, h - 0.24, 0.05, 0, 0.15, s * (w / 2 - 0.06), tint); }
      o.box('ribbed', L - 0.1, 0.05, w - 0.1, 0, h - 0.06, 0, tint); o.box('wood', L - 0.1, 0.03, w - 0.16, 0, 0.005, 0, 0x8a7c69);
      for (const e of [-1, 1]) {
        o.box('paint', 0.12, 0.16, w, e * (L / 2 - 0.06), h - 0.16, 0, tint);
        const door = open === 2 || (open === 1 && e === 1); if (e === -1 && !door) { o.box('ribbed', 0.05, h - 0.3, w - 0.24, -L / 2 + 0.06, 0.14, 0, tint); continue; }
        for (const s of [-1, 1]) { // closed doors, or swung back flat against the sides
          const X = door ? e * (L / 2 + 0.02 - 0.58) : e * (L / 2 - 0.03), Z = door ? s * (w / 2 + 0.05) : s * 0.57, rr = door ? 0 : Math.PI / 2; o.box('paint', 1.12, h - 0.34, 0.05, X, 0.16, Z, tint, { r: rr });
          for (const k of [-0.28, 0.12]) { const zz = door ? Z + s * 0.045 : Z + k * 1, xx = door ? X + k : X + e * 0.045; o.tube('paint', 0.017, [xx, 0.12, zz], [xx, h - 0.14, zz], side, { n: 6 }); o.box('paint', door ? 0.2 : 0.03, 0.035, door ? 0.03 : 0.2, xx, 1.1, zz, side); }
        }
      }
    },
    generator(o) {
      o.box('paint', 4.2, 0.22, 1.5, 0, 0, 0, 0x2f3133); o.box('paint', 1.9, 1.15, 1.05, -0.75, 0.22, 0, 0x5c7a55); o.box('paint', 1.7, 0.35, 0.8, -0.75, 1.37, 0, 0x4c6746); o.cyl('paint', 0.5, 1.1, 0.95, 0.8, 0, 0x5c7a55, { mid: true, rz: Math.PI / 2, n: 22 });
      for (let i = 0; i < 6; i++) { o.box('paint', 0.18, 0.2, 0.9, -1.5 + i * 0.3, 1.66, 0, 0x33453a); o.ring('paint', 0.5, 0.016, 0.5 + i * 0.17, 0.8, 0, 0x4c6746, { r: Math.PI / 2, v: 5 }); }
      o.box('paint', 0.16, 1.5, 1.45, -2, 0.22, 0, 0x26282a); for (let i = 0; i < 9; i++) o.box('paint', 0.04, 0.03, 1.36, -2.09, 0.34 + i * 0.15, 0, 0x54585a);
      o.box('paint', 0.5, 1.1, 0.75, 1.85, 0.62, 0, 0x6e7478); o.box('paint', 0.02, 0.3, 0.45, 2.11, 1.2, 0, 0x101214);
      o.tube('paint', 0.1, [-0.2, 1.8, 0.2], [-0.2, 2.6, 0.2], 0x7a4a2d); o.tube('paint', 0.1, [-0.2, 2.6, 0.2], [-0.2, 2.6, -3.75], 0x7a4a2d); o.ball('paint', 0.1, -0.2, 2.6, 0.2, 0x7a4a2d);
      for (const z of [-0.5, 0.5]) o.tube('paint', 0.04, [1.6, 0.3, z], [2.6, 0.03, z * 1.6], 0x1a1a1b);
    },
    lockers(o, { n }) { const w = 0.46, x0 = -n * w / 2; for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w, t = i % 3 === 1 ? 0x566a73 : 0x5f757e; o.box('paint', w - 0.012, 1.95, 0.5, x, 0, 0.02 * Math.sign(1), t); o.box('paint', w - 0.05, 1.82, 0.02, x, 0.07, 0.275, i === 3 ? 0x7a8d92 : t); for (let k = 0; k < 4; k++) o.box('paint', 0.22, 0.012, 0.012, x, 1.6 + k * 0.045, 0.287, 0x23282b); o.box('paint', 0.03, 0.1, 0.03, x + 0.15, 0.95, 0.295, STEEL); } },
    forklift(o) {
      const Y = 0xb8791a; o.box('paint', 1, 0.5, 1.35, 0, 0.28, 0.25, Y); o.box('paint', 1, 0.62, 0.42, 0, 0.42, 0.92, 0x2f3032); o.box('paint', 0.62, 0.12, 0.5, 0, 0.8, 0.35, 0x17181a); o.box('paint', 0.6, 0.55, 0.12, 0, 0.9, 0.62, 0x17181a, { rx: 0.12 });
      for (const x of [-0.45, 0.45]) { o.tube('paint', 0.03, [x, 0.75, -0.35], [x, 2.02, -0.2], DARK); o.tube('paint', 0.03, [x, 0.95, 1.05], [x, 2.02, 0.75], DARK); o.tube('paint', 0.03, [x, 2.02, -0.2], [x, 2.02, 0.75], DARK); o.box('metal', 0.1, 2.05, 0.12, x * 0.62, 0.08, -0.62, 0x3a3b3d);
        for (const [z, R] of [[-0.42, 0.3], [0.78, 0.24]]) { o.cyl('paint', R, 0.2, x * 1.05, R, z, 0x151516, { mid: true, rz: Math.PI / 2, n: 20 }); o.cyl('paint', R * 0.5, 0.21, x * 1.05, R, z, Y, { mid: true, rz: Math.PI / 2, n: 12 }); } o.box('metal', 0.12, 0.04, 1.05, x * 0.55, 0.14, -1.2, 0x4a4b4d); }
      for (let i = 0; i < 5; i++) o.box('paint', 0.92, 0.025, 0.05, 0, 2.02, -0.16 + i * 0.2, DARK); for (const y of [0.5, 1.1, 2]) o.box('metal', 0.68, 0.08, 0.06, 0, y, -0.64, 0x3a3b3d); o.box('metal', 0.9, 0.45, 0.05, 0, 0.16, -0.71, 0x3a3b3d); o.tube('paint', 0.02, [0, 0.8, -0.1], [0, 1.12, 0], DARK); o.ring('paint', 0.16, 0.016, 0, 1.12, 0, DARK, { rx: 1.2 });
    },
    desk(o) { o.box('wood', 1.6, 0.05, 0.8, 0, 0.71, 0, 0x8d6d4d); for (const x of [-0.56, 0.56]) { o.box('paint', 0.42, 0.68, 0.7, x, 0.02, 0, 0x4c5350); for (let i = 0; i < 3; i++) o.box('paint', 0.36, 0.19, 0.02, x, 0.06 + i * 0.215, 0.36, 0x5b635f); }
      o.box('paint', 0.42, 0.34, 0.36, -0.2, 0.78, -0.1, 0xa39d8a, { r: 0.2 }); o.box('paint', 0.34, 0.25, 0.01, -0.165, 0.825, 0.08, 0x0c1410, { r: 0.2 }); o.box('paint', 0.42, 0.03, 0.15, -0.1, 0.76, 0.26, 0x8d8876, { r: 0.1 }); o.box('card', 0.24, 0.05, 0.32, 0.45, 0.76, 0.05, 0xd8d2bf, { r: 0.3 }); o.cyl('paint', 0.04, 0.09, 0.2, 0.76, 0.2, 0x8a2f24, { n: 10 }); },
    bogie(o) { for (const z of [-0.75, 0.75]) { for (const x of [-0.72, 0.72]) { o.cyl('metal', 0.42, 0.12, x, 0.58, z, 0x5b4a3d, { mid: true, rz: Math.PI / 2, n: 24 }); o.cyl('metal', 0.47, 0.04, x * 0.92, 0.58, z, 0x7a7571, { mid: true, rz: Math.PI / 2, n: 24 }); } o.tube('metal', 0.06, [-0.7, 0.58, z], [0.7, 0.58, z], 0x4a4037); } for (const x of [-0.92, 0.92]) { o.box('metal', 0.14, 0.24, 2.1, x, 0.46, 0, 0x3a332d); for (const z of [-0.25, 0, 0.25]) o.cyl('metal', 0.07, 0.3, x, 0.2, z, 0x5b5047, { n: 8 }); } },
    rails(o) { for (const x of [-0.72, 0.72]) { o.box('metal', 0.07, 0.06, 30, x, 0.12, 0, 0x8d8279); o.box('metal', 0.14, 0.02, 30, x, 0, 0, 0x5d4a3b); o.box('metal', 0.02, 0.1, 30, x, 0.02, 0, 0x5d4a3b); } for (let z = -14.6; z < 15; z += 0.72) o.box('wood', 2.4, 0.09, 0.24, 0, -0.05, z, 0x5b4c3d); },
    shelf(o, { len }) {
      const n = Math.max(2, Math.round(len / 1.6)), D = 0.85; for (let i = 0; i <= n; i++) for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) o.box('paint', 0.06, 2.05, 0.06, -len / 2 + i * len / n * 0.988 + 0.03, 0, z, 0x2f4d66);
      for (const y of [0.12, 0.78, 1.42, 2.0]) { for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) o.box('paint', len, 0.08, 0.04, 0, y - 0.06, z, 0xa85a1c); o.box('wood', len - 0.04, 0.02, D - 0.08, 0, y + 0.02, 0, 0x9b8a72); }
      let r = Math.floor(len * 97); const rnd = () => (r = (r * 16807 + 11) % 2147483647) / 2147483647; for (const y of [0.16, 0.82, 1.46]) for (let x = -len / 2 + 0.12; x < len / 2 - 0.4;) { const w = 0.34 + rnd() * 0.34, h = 0.3 + rnd() * 0.24, d = 0.5 + rnd() * 0.22; if (x + w > len / 2 - 0.08) break; if (rnd() < 0.9) o.box(rnd() < 0.82 ? 'card' : 'crate', w, h, d, x + w / 2, y, (rnd() - 0.5) * 0.08, 0xffffff, { r: (rnd() - 0.5) * 0.1 }); x += w + 0.03 + rnd() * 0.06; }
    },
  };
  for (const a of props) make[a.k]?.(at(a.x, a.y, a.z, a.k === 'stringer' ? 0 : a.r), a);
  for (const s of solids) if (s.m === 'card') tape(M4(0, 0, 0), s.w, s.h, s.d, s.x, s.y, s.z, s.r, Math.abs(Math.sin(s.x * 9)));
  for (const s of solids) {
    const o = at(s.x, s.y, s.z, s.r);
    if (s.k === 'rail') { const ax = s.w > s.d, L = ax ? s.w : s.d, n = Math.max(1, Math.round(L / 1.4)); const P = (t, y) => (ax ? [t, y, 0] : [0, y, t]); for (const y of [0.55, 1.03]) o.tube('paint', 0.021, P(-L / 2, y), P(L / 2, y), s.tint); for (let i = 0; i <= n; i++) o.tube('paint', 0.021, P(-L / 2 + L * i / n, 0), P(-L / 2 + L * i / n, 1.03), s.tint, { n: 6 }); o.box('paint', ax ? L : 0.012, 0.1, ax ? 0.012 : L, 0, 0, 0, s.tint); }
    if (s.k === 'cabinet') { o.box('paint', s.w, s.h, s.d, 0, 0, 0, s.tint); const long = s.d > s.w, n = Math.max(1, Math.round((long ? s.d : s.w) / 0.75)); for (let i = 0; i < n; i++) { const t = -0.5 + (i + 0.5) / n, side = s.x > 0 ? -1 : 1; if (long) { o.box('paint', 0.02, s.h - 0.16, s.d / n - 0.05, side * (s.w / 2 + 0.005), 0.08, t * s.d, s.tint); o.box('paint', 0.03, 0.14, 0.03, side * (s.w / 2 + 0.025), s.h * 0.5, t * s.d + s.d / n * 0.36, STEEL); } else { for (let k = 0; k < 4; k++) o.box('paint', s.w - 0.06, s.h / 4 - 0.03, 0.02, 0, k * s.h / 4 + 0.015, -s.d / 2 - 0.005, s.tint); } } }
    if (s.k === 'bench') { for (let i = 0; i < 4; i++) o.box('wood', 0.09, 0.035, s.d, -0.15 + i * 0.1, s.h - 0.035, 0, 0xb09472); for (const z of [-0.8, 0.8]) o.box('paint', 0.36, s.h - 0.04, 0.05, 0, 0, z, DARK); }
    if (s.k === 'gate') { const w = s.w; for (let x = -w / 2; x < w / 2; x += 0.16) o.box('metal', 0.045, s.h, 0.045, x, 0, 0, 0x4b4038); for (const y of [0.1, 1.2, 2.6, 4, 5.2]) o.box('metal', w, 0.09, 0.09, 0, y, 0, 0x54473c); }
  }
  // Overhead: roof trusses, the tunnel's curved lining, ducts, pipes and cable trays
  for (const z of [-12.8, -9, -5.4, 0.8, 4.6, 7.8]) { W.box('paint', 22, 0.09, 0.16, 0, 6.05, z, 0x3c4044); W.box('paint', 22, 0.09, 0.16, 0, 6.85, z, 0x3c4044); for (let x = -11; x < 10.9; x += 1.1) { const up = Math.round((x + 11) / 1.1) % 2; W.tube('paint', 0.03, [x, up ? 6.1 : 6.88, z], [x + 1.1, up ? 6.88 : 6.1, z], 0x3c4044, { n: 5 }); } }
  for (let z = -13; z < 9; z += 5.4) W.box('paint', 9.8, 0.24, 0.14, -16, 6.72, z, 0x3c4044);
  { const cx = 16.35, cy = 2.9, rx = 5.2, ry = 2.5, n = 12, X = (a) => cx + Math.cos(a) * rx, Y = (a) => cy + Math.sin(a) * ry; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; quad('concrete', V(X(a), Y(a), -15), V(0, 0, 30), V(X(b) - X(a), Y(b) - Y(a), 0), 0xd8d2c6); }
    for (let z = -13.5; z < 15; z += 3) for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; W.tube('concrete', 0.13, [X(a), Y(a), z], [X(b), Y(b), z], 0xcfc8bb, { n: 6 }); }
    for (const [dy, t, r] of [[0, 0x6d3a24, 0.07], [0.22, 0x394850, 0.05], [0.36, 0x222325, 0.03]]) W.tube('paint', r, [21.28, 3.35 + dy, -15], [21.28, 3.35 + dy, 15], t); }
  const duct = 0x9aa0a2; W.box('paint', 0.62, 0.5, 23.4, -9.9, 5.4, -3, duct); W.box('paint', 20, 0.42, 0.5, 0, 5.45, -14.5, duct); for (let z = -13; z < 9; z += 2.4) W.box('paint', 0.68, 0.56, 0.06, -9.9, 5.37, z, 0x7c8284);
  W.box('paint', 31, 0.32, 0.42, -5, 2.82, 12.12, duct); for (const [z, r, t] of [[9.5, 0.05, 0x6d3a24], [9.66, 0.035, 0x3f5b43]]) W.tube('paint', r, [-21, 3.02, z], [11, 3.02, z], t);
  for (const [x, z0, z1] of [[-20.7, -15, 9], [-11.45, -15, 9]]) { W.tube('paint', 0.05, [x, 2.98, z0], [x, 2.98, z1], 0x6d3a24); W.tube('paint', 0.03, [x + 0.12, 3.05, z0], [x + 0.12, 3.05, z1], 0x394850); }
  for (const [x, y, z, h] of [[10.86, 0, -12.6, 6], [10.86, 0, 8.4, 6], [-20.86, DECK, -9, 3.3], [-20.86, DECK, 6, 3.3], [21.3, PIT, 3, 4.4], [21.3, PIT, -7, 4.4]]) { W.tube('paint', 0.06, [x, y, z], [x, y + h, z], 0x6d3a24); W.tube('paint', 0.035, [x, y, z + 0.17], [x, y + h, z + 0.17], 0x4a4d50); W.ring('paint', 0.11, 0.02, x + (x > 0 ? -0.1 : 0.1), y + 1.1, z, 0x8d2b20, { r: Math.PI / 2 }); }
  // Roller doors rolled up over the big openings, steel frames round every doorway
  const frame = (axis, at_, a, b, y0, h, t = 0x5b4a1c) => { for (const s of [a, b]) axis === 'x' ? W.box('paint', 0.12, h, 0.38, s, y0, at_, t) : W.box('paint', 0.38, h, 0.12, at_, y0, s, t); axis === 'x' ? W.box('paint', b - a + 0.12, 0.12, 0.38, (a + b) / 2, y0 + h - 0.02, at_, t) : W.box('paint', 0.38, 0.12, b - a + 0.12, at_, y0 + h - 0.02, (a + b) / 2, t); };
  frame('z', 11.15, -11.5, -7.5, 0, 3.1, YEL); frame('z', 11.15, 2.4, 6.4, 0, 3.1, YEL); frame('x', 9.15, -7.6, -4.4, 0, 2.7); frame('x', 9.15, 3.4, 6.6, 0, 2.7); frame('x', 9.15, -17.2, -15.6, 0, 2.25); frame('z', 11.15, 9.5, 11.9, 0, 2.5); frame('z', 11.15, -3.4, -0.6, DECK, 2.3);
  for (const [a, b, h] of [[-12.4, -10.9, 2.25], [-4.6, -1.4, 2.6], [4.2, 5.8, 2.25]]) frame('z', -11.15, a, b, 0, h, 0x34403a); frame('x', -6.1, -19.6, -18, 0, 2.25, 0x34403a); frame('x', 1.1, -14.4, -12.8, 0, 2.25, 0x34403a); frame('x', 12.55, -8.4, -6.9, 0, 2.25, 0x4c3b2c);
  for (const z of [-9.5, 4.4]) { W.cyl('ribbed', 0.26, 4.2, 10.72, 3.45, z, 0x8f9496, { mid: true, rx: Math.PI / 2, n: 16 }); for (const s of [-2.12, 2.12]) W.box('paint', 0.5, 0.6, 0.06, 10.75, 3.14, z + s, YEL); }
  // Mirror frame
  { const m = MIRROR; for (const s of [-1, 1]) W.box('paint', 0.07, m.h + 0.14, 0.06, m.x + s * (m.w / 2 + 0.035), m.y - 0.07, m.z + 0.02, 0x3a3d3f); for (const y of [m.y - 0.07, m.y + m.h]) W.box('paint', m.w + 0.14, 0.07, 0.06, m.x, y, m.z + 0.02, 0x3a3d3f); }
  // Lamp bodies; the glowing parts are returned separately
  const glow = [];
  for (const l of LAMPS) {
    const o = at(l.x, l.y, l.z);
    if (l.k === 'bay') { o.cyl('paint', 0.34, 0.3, 0, 0.02, 0, 0x5d6366, { top: 0.1, open: true, n: 20 }); o.cyl('paint', 0.1, 0.22, 0, 0.3, 0, DARK); o.tube('paint', 0.012, [0, 0.5, 0], [0, 7 - l.y, 0], DARK, { n: 5 }); glow.push({ ...l, g: 'disc', s: 0.31 }); }
    if (l.k === 'tube') { o.box('paint', l.w + 0.1, 0.07, 0.16, 0, 0.03, 0, 0xb9bdb8); if (l.h) for (const s of [-1, 1]) o.tube('paint', 0.008, [s * l.w * 0.4, 0.1, 0], [s * l.w * 0.4, 7 - l.y, 0], DARK, { n: 4 }); glow.push({ ...l, g: 'bar', s: l.w }); }
    if (l.k === 'cage') { o.cyl('paint', 0.09, 0.05, 0, 0.09, 0, DARK, { n: 12 }); for (let i = 0; i < 4; i++) { const a = i * 1.571; o.tube('paint', 0.006, [Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08], [Math.cos(a) * 0.05, -0.1, Math.sin(a) * 0.05], DARK, { n: 4 }); } glow.push({ ...l, g: 'bulb', s: 0.06 }); }
    if (l.k === 'cone') { o.cyl('paint', 0.24, 0.16, 0, 0, 0, 0x2f4a3c, { top: 0.05, open: true, n: 18 }); o.tube('paint', 0.008, [0, 0.16, 0], [0, 3.2 - l.y, 0], DARK, { n: 4 }); glow.push({ ...l, g: 'bulb', s: 0.055 }); }
    if (l.k === 'sodium') { o.box('paint', 0.34, 0.14, 0.24, 0, 0.02, 0, 0x3a3c3e); glow.push({ ...l, g: 'panel', s: 0.28 }); }
    if (l.k === 'grate') { for (let i = 0; i <= 10; i++) o.box('metal', l.w, 0.12, 0.03, 0, -0.1, -l.d / 2 + l.d * i / 10, 0x26282b); for (let i = 0; i <= 5; i++) o.box('metal', 0.04, 0.14, l.d, -l.w / 2 + l.w * i / 5, -0.11, 0, 0x26282b); glow.push({ ...l, g: 'sky', s: 1 }); }
  }

  // ---- Give every flat its patch of the light map (shelf packing, tallest first) -----------------------
  const list = flats.map((f) => { f.tw = Math.max(2, Math.ceil(f.lu * TEXELS)); f.th = Math.max(2, Math.ceil(f.lv * TEXELS)); f.turn = f.th > f.tw; return f; });
  let x = 0, y = 0, row = 0; const size = (f) => (f.turn ? [f.th, f.tw] : [f.tw, f.th]);
  for (const f of [...list].sort((a, b) => size(b)[1] - size(a)[1] || size(b)[0] - size(a)[0])) { const [w, h] = size(f); if (x + w + 2 > LIGHT_W) { x = 0; y += row; row = 0; } f.ax = x + 1; f.ay = y + 1; x += w + 2; row = Math.max(row, h + 2); }
  const lightH = Math.ceil((y + row) / 4) * 4;
  return { flats: list, shapes: bags, glow, light: { w: LIGHT_W, h: lightH } };
}
// Corner k of a flat (0 at O, 1 +U, 2 +U+V, 3 +V) in light-map texels, at the centres of the edge texels.
export function lightUV(f, k) { const u = k === 1 || k === 2 ? 1 : 0, v = k >= 2 ? 1 : 0, a = 0.5 + u * (f.tw - 1), b = 0.5 + v * (f.th - 1); return f.turn ? [f.ax + b, f.ay + a] : [f.ax + a, f.ay + b]; }
export const VOLUME = { x0: -21.2, y0: -1.0, z0: -15.1, step: [0.62, 0.68, 0.62], n: [70, 12, 53] };
