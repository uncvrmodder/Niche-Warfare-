// Turns a map's layout (see maps.js) into drawable geometry. Pure maths, so tools/bake-light.mjs can run it to light the map ahead of time.
//   flats   big flat rectangles; each owns a patch of the light map
//   shapes  small or curved pieces; lit from the light volume
import { BufferGeometry, Float32BufferAttribute, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, Matrix4, Matrix3, Vector3, Euler, Quaternion } from 'three';

export const METRES = { floor: 5, concrete: 4, brick: 2, block: 1.6, tile: 1.2, ribbed: 1.12, paint: 1.5, plate: 0.64, gravel: 2.2, wood: 1, crate: 0, card: 0.7, metal: 1.5, roof: 4, plaster: 3, terrazzo: 2, carpet: 1.6 };
export const TEXELS = 12, LIGHT_W = 2048; // light-map texels per metre, atlas width
const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

const SPECIAL = ['rail', 'gate', 'bench', 'cabinet', 'glass'];

export function build(map) {
  const { solids, props, lamps: LAMPS, mirror: MIRROR } = map;
  const drawn = solids.filter((s) => !s.hide && !SPECIAL.includes(s.k) && !s.loose);
  const walls = drawn.filter((s) => !s.soft).map((s) => ({ ...s, c: Math.cos(s.r), n: Math.sin(s.r) }));
  const inside = (x, y, z, skip) => walls.some((s) => { if (s === skip || y < s.y + 1e-3 || y > s.y + s.h - 1e-3) return false; const dx = x - s.x, dz = z - s.z; return Math.abs(dx * s.c - dz * s.n) < s.w / 2 - 1e-3 && Math.abs(dx * s.n + dz * s.c) < s.d / 2 - 1e-3; });
  const seen = (x, y, z) => map.rooms.some((r) => x > r.x0 - 0.35 && x < r.x1 + 0.4 && z > r.z0 - 0.05 && z < r.z1 + 0.4 && y > r.y0 - 0.05 && y < r.y1 + 0.3);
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
  const flats = [], bags = {}, panes = [];
  for (const s of solids) { if (s.hide || s.loose || SPECIAL.includes(s.k)) continue; flats.push(...boxFaces(s)); }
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
      leaf: (a, b, c, w, t) => { // a blade that bends from a over b to a point at c, with two faces
        const A = V(...a), B = V(...b), C = V(...c), side = V(C.z - A.z, 0, A.x - C.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.setLength(w / 2); const P = [A.clone().addScaledVector(side, -0.5), A.clone().addScaledVector(side, 0.5), B.clone().add(side), B.clone().sub(side), C], n1 = P[1].clone().sub(P[0]).cross(P[3].clone().sub(P[0])).normalize(), n2 = P[2].clone().sub(P[3]).cross(P[4].clone().sub(P[3])).normalize(), nn = [n1, n1, n1.clone().add(n2).normalize(), n1.clone().add(n2).normalize(), n2], pos = [], nor = [];
        for (const f of [1, -1]) P.forEach((v, i) => { pos.push(...v.toArray()); nor.push(...nn[i].clone().multiplyScalar(f).toArray()); }); const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 5, 7, 6, 5, 8, 7, 8, 9, 7]); go('plaster', g, M4(0, 0, 0), t); },
      tube: (m, R, a, b, t, o = {}) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(), g = new CylinderGeometry(R, R, L, o.n ?? 8, 1, true); g.userData = { uv: [6.283 * R, L] }; const mt = new Matrix4().compose(A.add(B).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)); go(m, g, mt, t); },
    };
  }
  // A steel frame round a doorway in a wall along x or z.
  const frame = (axis, at_, a, b, y0, h, t = 0x5b4a1c) => { for (const s of [a, b]) axis === 'x' ? at0.box('paint', 0.12, h, 0.38, s, y0, at_, t) : at0.box('paint', 0.38, h, 0.12, at_, y0, s, t); axis === 'x' ? at0.box('paint', b - a + 0.12, 0.12, 0.38, (a + b) / 2, y0 + h - 0.02, at_, t) : at0.box('paint', 0.38, 0.12, b - a + 0.12, at_, y0 + h - 0.02, (a + b) / 2, t); };
  const W = at(0, 0, 0), at0 = W, YEL = 0xc08a18, DARK = 0x2b2c2e, STEEL = 0x8b8d8e;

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
    // ---- Rooftops
    acunit(o, { w = 1.6 }) { o.box('metal', w, 1.15, 0.95, 0, 0.14, 0, 0xd4d8d6); for (const s of [-1, 1]) { o.box('paint', w - 0.2, 0.92, 0.012, 0, 0.24, s * 0.476, 0x2a2d2f); o.box('paint', 0.012, 0.86, 0.72, s * (w / 2 + 0.001), 0.26, 0, 0x3a3e40); } for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) o.box('concrete', 0.18, 0.14, 1, x, 0, 0); const n = w > 1.4 ? 2 : 1; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w / n; o.cyl('paint', 0.36, 0.05, x, 1.29, 0, 0x5a6062, { n: 20 }); o.cyl('paint', 0.31, 0.02, x, 1.335, 0, 0x17191a, { n: 20 }); for (let k = 0; k < 4; k++) o.box('paint', 0.62, 0.015, 0.02, x, 1.35, 0, 0x8b9092, { r: k * 0.785 }); } for (let i = 0; i < 13; i++) for (const s of [-1, 1]) o.box('metal', w - 0.18, 0.045, 0.012, 0, 0.27 + i * 0.066, s * 0.487, 0xb8bdbb, { rx: s * 0.6 }); o.box('paint', 0.34, 0.3, 0.03, w / 2 - 0.3, 0.8, 0.485, 0xb4b8b6); },
    vent(o, { h = 1.1 }) { o.cyl('paint', 0.2, h, 0, 0, 0, 0x8f9698, { n: 16 }); o.cyl('paint', 0.34, 0.16, 0, h, 0, 0x7f8688, { n: 18, top: 0.1 }); o.ring('paint', 0.21, 0.02, 0, 0.05, 0, 0x55595a, { rx: Math.PI / 2 }); },
    tank(o) { // a wooden water tank on steel legs
      for (const x of [-1, 1]) for (const z of [-1, 1]) { o.tube('paint', 0.07, [x * 1.15, 0, z * 1.15], [x * 0.95, 1.7, z * 0.95], 0x3b3d3f); } for (const s of [-1, 1]) { o.tube('paint', 0.025, [-1.1, 0.2, s * 1.1], [0.98, 1.6, s * 0.98], 0x3b3d3f); o.tube('paint', 0.025, [s * 1.1, 0.2, -1.1], [s * 0.98, 1.6, 0.98], 0x3b3d3f); } o.box('paint', 2.5, 0.14, 2.5, 0, 1.68, 0, 0x34363a);
      for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; o.box('wood', 0.375, 2.5, 0.06, Math.cos(a) * 1.28, 1.82, Math.sin(a) * 1.28, i % 3 ? 0x8b7259 : 0x745d47, { r: -a + Math.PI / 2 }); } for (const y of [2.1, 2.7, 3.3, 3.9]) o.ring('paint', 1.32, 0.02, 0, y, 0, 0x2b2d2f, { rx: Math.PI / 2, n: 28 }); o.cyl('paint', 1.45, 0.75, 0, 4.32, 0, 0x4a4742, { n: 24, top: 0.05 }); },
    dish(o, { s = 0.55 }) { o.tube('paint', 0.03, [0, 0, 0], [0, 0.9, 0], 0x8b8d8e); const g = [0.02, 0.05, 0.1, 0.18]; g.forEach((d, i) => o.ring('paint', s * (1 - i * 0.22), 0.045, 0, 1.05, d - 0.1, 0xc6c9c8, { rx: 0.35, v: 5, n: 22 })); o.tube('paint', 0.012, [0, 0.8, -0.1], [0, 1.2, 0.45], 0x55595a); o.ball('paint', 0.04, 0, 1.2, 0.45, 0x2b2d2f); },
    antenna(o, { h = 4 }) { o.tube('paint', 0.03, [0, 0, 0], [0, h, 0], 0x9a9d9e); for (let i = 0; i < 5; i++) o.tube('paint', 0.01, [-0.5 + i * 0.05, h - 0.2 - i * 0.22, 0], [0.5 - i * 0.05, h - 0.2 - i * 0.22, 0], 0xb3b6b6, { n: 5 }); for (const s of [-1, 1]) o.tube('paint', 0.006, [0, h * 0.8, 0], [s * 1.2, 0, s * 0.7], 0x777a7b, { n: 4 }); },
    skylight(o, { w, d }) { for (const s of [-1, 1]) { o.box('paint', w + 0.2, 0.34, 0.12, 0, 0, s * (d / 2 + 0.04), 0x4d5254); o.box('paint', 0.12, 0.34, d + 0.2, s * (w / 2 + 0.04), 0, 0, 0x4d5254); } for (let i = 1; i < 4; i++) o.box('paint', 0.04, 0.05, d, -w / 2 + w * i / 4, 0.3, 0, 0x3a3e40); o.box('paint', w, 0.05, 0.04, 0, 0.3, 0, 0x3a3e40); },
    planter(o, { w = 1.6, tall = 0.9, seed = 1 }) { o.box('wood', w, 0.55, 0.6, 0, 0, 0, 0x7a6048); o.box('gravel', w - 0.1, 0.02, 0.5, 0, 0.54, 0, 0x5a4a3a); for (const y of [0.18, 0.36]) o.box('wood', w + 0.012, 0.012, 0.612, 0, y, 0, 0x2a2018); let r = seed * 7919 + 3; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, G = [0x5a7a48, 0x6b8a4c, 0x46663f, 0x7f9456]; for (let i = 0; i < w * 44; i++) { const x = (rnd() - 0.5) * (w - 0.2), z = (rnd() - 0.5) * 0.36, h = tall * (0.4 + rnd() * 0.65), a = rnd() * 6.28, l = 0.1 + rnd() * 0.42; o.leaf([x, 0.53, z], [x + Math.cos(a) * l * 0.45, 0.53 + h * 0.72, z + Math.sin(a) * l * 0.45], [x + Math.cos(a) * l * 1.2, 0.53 + h * (0.95 - l * 0.6), z + Math.sin(a) * l * 1.2], 0.035 + rnd() * 0.05, G[Math.floor(rnd() * 4)]); } },
    palm(o, { h = 3.2, seed = 1 }) { o.cyl('concrete', 0.55, 0.55, 0, 0, 0, 0xb9b2a4, { n: 20, top: 0.68 }); o.cyl('gravel', 0.6, 0.02, 0, 0.53, 0, 0x4a3d30, { n: 18 }); let r = seed * 6151 + 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 7; i++) o.cyl('wood', 0.085 - i * 0.005, h / 7, Math.sin(i * 0.5) * 0.03, 0.5 + i * h / 7, 0, i % 2 ? 0x6e5a44 : 0x7d6850, { n: 9, top: 0.07 - i * 0.004 }); for (let i = 0; i < 13; i++) { const a = i * 2.4, L = 1.1 + rnd() * 0.5, lift = 0.75 - i * 0.075; let p = [0, h + 0.5, 0]; for (let k = 1; k <= 5; k++) { const t = k / 5, q = [Math.cos(a) * L * t, h + 0.5 + lift * t * 1.5 - 1.7 * t * t * 0.75, Math.sin(a) * L * t]; o.tube('paint', 0.016, p, q, 0x55613a, { n: 3 }); for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { const m = [p[0] + (q[0] - p[0]) * j / 4, p[1] + (q[1] - p[1]) * j / 4, p[2] + (q[2] - p[2]) * j / 4]; const e = [m[0] + Math.cos(a + s * 0.95) * 0.34 * (1.2 - t * 0.7), m[1] - 0.12, m[2] + Math.sin(a + s * 0.95) * 0.34 * (1.2 - t * 0.7)]; o.leaf(m, [(m[0] + e[0]) / 2, (m[1] + e[1]) / 2 + 0.05, (m[2] + e[2]) / 2], e, 0.05, k % 2 ? 0x5c7a40 : 0x708848); } p = q; } } },
    table(o, { t = 0x8d6d4d }) { o.cyl('wood', 0.42, 0.035, 0, 0.72, 0, t, { n: 20 }); o.cyl('paint', 0.03, 0.72, 0, 0, 0, DARK, { n: 8 }); o.cyl('paint', 0.24, 0.03, 0, 0, 0, DARK, { n: 16 }); for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72; o.cyl('paint', 0.17, 0.04, x, 0.45, z, i === 1 ? 0x8f3a2c : 0x3b4a4c, { n: 14 }); for (let k = 0; k < 4; k++) { const b = k * 1.571; o.tube('paint', 0.011, [x + Math.cos(b) * 0.12, 0.46, z + Math.sin(b) * 0.12], [x + Math.cos(b) * 0.18, 0, z + Math.sin(b) * 0.18], DARK, { n: 4 }); } } o.cyl('paint', 0.035, 0.12, 0.1, 0.755, 0.12, 0x9c3a2a, { n: 8 }); },
    umbrella(o, { t = 0x9c3a2a }) { o.tube('paint', 0.025, [0, 0, 0], [0, 2.5, 0], 0xb9b5aa); o.cyl('paint', 0.28, 0.07, 0, 0, 0, 0x55595a, { n: 14 }); o.cyl('paint', 1.35, 0.5, 0, 2.05, 0, t, { n: 8, top: 0.04 }); },
    counter(o, { w = 3, t = 0x5b3f2c }) { o.box('wood', w, 0.98, 0.5, 0, 0, 0, t); o.box('wood', w + 0.16, 0.06, 0.68, 0, 0.98, 0, 0x8d6d4d); for (let i = 0; i < w / 0.5; i++) o.box('wood', 0.03, 0.86, 0.02, -w / 2 + 0.25 + i * 0.5, 0.06, 0.26, 0x3b2a1e); o.tube('paint', 0.02, [-w / 2, 0.2, 0.42], [w / 2, 0.2, 0.42], 0xa88a4a); },
    sofa(o, { w = 1.9, t = 0x5a2f33 }) { o.box('plaster', w, 0.4, 0.85, 0, 0.06, 0, t); o.box('plaster', w, 0.5, 0.24, 0, 0.36, -0.32, t); for (const s of [-1, 1]) o.box('plaster', 0.2, 0.58, 0.85, s * (w / 2 - 0.1), 0.06, 0, t); const n = w > 1.5 ? 2 : 1; for (let i = 0; i < n; i++) o.box('plaster', (w - 0.44) / n - 0.02, 0.14, 0.58, (i - (n - 1) / 2) * (w - 0.44) / n, 0.44, 0.1, t); for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) o.box('paint', 0.06, 0.07, 0.7, x, 0, 0, DARK); },
    speaker(o, { h = 1.5 }) { o.box('paint', 0.62, h, 0.5, 0, 0, 0, 0x1b1c1e); const n = Math.round(h / 0.6); for (let i = 0; i < n; i++) { const y = (i + 0.5) * h / n; o.cyl('paint', 0.24, 0.02, 0, y, 0.25, 0x0d0e0f, { rx: Math.PI / 2, n: 20, mid: true }); o.ring('paint', 0.23, 0.02, 0, y, 0.262, 0x4a4c4e, { n: 20 }); o.cyl('paint', 0.08, 0.03, 0, y, 0.262, 0x2c2e30, { rx: Math.PI / 2, n: 12, mid: true }); } },
    mixer(o) { o.box('wood', 2.5, 0.7, 0.9, 0, 0, 0, 0x4a3626); o.box('paint', 2.4, 0.08, 0.86, 0, 0.72, 0.02, 0x26282a, { rx: 0.12 }); for (let i = 0; i < 22; i++) { const x = -1.1 + i * 0.105; o.box('paint', 0.016, 0.02, 0.36, x, 0.79, 0.18, 0x0f1011, { rx: 0.12 }); o.box('paint', 0.035, 0.03, 0.05, x, 0.8 - ((i * 37) % 10) * 0.002, 0.08 + ((i * 53) % 10) * 0.022, i % 5 ? 0xc9c6bb : 0xb03a2a, { rx: 0.12 }); for (let k = 0; k < 4; k++) o.cyl('paint', 0.012, 0.02, x, 0.835 + k * 0.007, -0.06 - k * 0.07, [0x9aa0a2, 0x3f7f93, 0xc08a18, 0x9aa0a2][k], { n: 7 }); } o.box('wood', 2.6, 0.35, 0.12, 0, 0.78, -0.46, 0x5b3f2c); for (const x of [-0.85, 0.85]) { o.box('paint', 0.28, 0.42, 0.26, x, 1.13, -0.42, 0x17181a); o.cyl('paint', 0.1, 0.02, x, 1.3, -0.28, 0xd0ccbd, { rx: Math.PI / 2, n: 16, mid: true }); } },
    washer(o, { n = 1 }) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.72; o.box('paint', 0.69, 0.95, 0.7, x, 0, 0, 0xc9ccca); o.ring('paint', 0.21, 0.03, x, 0.46, 0.355, 0x83898a, { n: 22 }); o.cyl('paint', 0.19, 0.02, x, 0.46, 0.35, 0x14181a, { rx: Math.PI / 2, n: 20, mid: true }); o.box('paint', 0.62, 0.12, 0.02, x, 0.79, 0.352, 0x3a4144); o.cyl('paint', 0.03, 0.03, x + 0.2, 0.85, 0.37, 0xd0ccbd, { rx: Math.PI / 2, n: 10, mid: true }); } },
    clothes(o, { l = 5 }) { for (const x of [0, l]) o.tube('paint', 0.03, [x, 0, 0], [x, 2.2, 0], 0x6c7072); o.tube('paint', 0.006, [0, 2.15, 0], [l, 2.15, 0], 0xd0ccbd, { n: 4 }); const T = [0xb9b5a8, 0x7d3b34, 0x35506a, 0xc8c2b0, 0x4a5a48]; for (let i = 0; i < l / 0.8 - 1; i++) { const x = 0.6 + i * 0.8, h = 0.6 + (i * 37 % 5) * 0.1; o.box('plaster', 0.55, h, 0.015, x, 2.14 - h, 0, T[i % 5], { rx: 0.05 * (i % 3 - 1) }); } },
    billboard(o, { w, h, up = 1 }) { for (let x = -w / 2 + 0.3; x <= w / 2; x += (w - 0.6) / 3) { o.box('paint', 0.12, h + up, 0.12, x, 0, 0.16, 0x3b3d3f); o.tube('paint', 0.04, [x, 0.02, 1.7], [x, up + h * 0.7, 0.2], 0x3b3d3f); } o.box('paint', w, h, 0.1, 0, up, 0, 0x1c1e20); for (const y of [up - 0.05, up + h]) o.box('paint', w + 0.1, 0.08, 0.18, 0, y, 0, 0x55595a); for (const s of [-1, 1]) o.box('paint', 0.08, h, 0.18, s * w / 2, up, 0, 0x55595a); o.box('plate', w, 0.05, 0.6, 0, up - 0.3, 0.45, 0x8a8c8c); },
    door(o, { t = 0x4b5a55, w = 1 }) { o.box('paint', w, 2.1, 0.06, 0, 0, 0, t); o.box('paint', w * 0.4, 0.4, 0.07, 0, 1.45, 0, 0x14181a); o.box('paint', w * 0.66, 0.05, 0.12, 0, 1, 0, 0xa7abab); o.box('paint', w + 0.16, 0.08, 0.14, 0, 2.1, 0, 0x33393a); for (const s of [-1, 1]) o.box('paint', 0.08, 2.1, 0.14, s * (w / 2 + 0.04), 0, 0, 0x33393a); },
    bookcase(o, { len, low }) { const H = low ? 1.12 : 2.1, D = low ? 0.68 : 0.42, W1 = 0x7d6048; for (const x of [-len / 2 + 0.02, 0, len / 2 - 0.02]) o.box('wood', 0.04, H, D, x, 0, 0, W1); if (!low) o.box('wood', len, H, 0.02, 0, 0, -D / 2 + 0.01, W1); const ys = low ? [0.08, 0.62] : [0.06, 0.46, 0.86, 1.26, 1.66]; for (const y of [...ys, H - 0.03]) o.box('wood', len, 0.03, D, 0, y, 0, W1);
      let r = Math.round(len * 131) + (low ? 7 : 0); const rnd = () => (r = (r * 16807 + 11) % 2147483647) / 2147483647, T = [0x8f3a2c, 0x35506a, 0xc79a35, 0x4a5a48, 0xd8d2c0, 0x2b2c2e, 0x7a4a6a, 0x3f7f7a]; for (const y of ys) for (const s of low ? [-1, 1] : [1]) for (let x = -len / 2 + 0.08; x < len / 2 - 0.3;) { const run = 0.18 + rnd() * 0.5, h = low ? 0.31 : 0.2 + rnd() * 0.13; if (rnd() < 0.74 && x + run < len / 2 - 0.05) for (let k = 0; k < run / 0.09; k++) o.box('plaster', 0.078, h * (0.86 + rnd() * 0.14), low ? 0.3 : 0.26, x + k * 0.09 + 0.05, y + 0.03, low ? s * 0.17 : 0.03, T[Math.floor(rnd() * 8)], k % 7 === 6 ? { rz: 0.16 } : {}); x += run + 0.05 + rnd() * 0.22; } },
    rack(o, { w = 2, seed = 1 }) { for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) { o.tube('metal', 0.018, [x, 0.06, 0], [x, 1.5, 0], 0xb3b6b6, { n: 7 }); o.tube('metal', 0.018, [x, 0.06, -0.28], [x, 0.06, 0.28], 0xb3b6b6, { n: 7 }); } o.tube('metal', 0.018, [-w / 2, 1.5, 0], [w / 2, 1.5, 0], 0xb3b6b6, { n: 7 }); let r = seed * 6151 + 5; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, T = [0x7d3b34, 0x35506a, 0xc8c2b0, 0x4a5a48, 0x2b2c2e, 0xa08a5a, 0x6a4a70]; let t = T[Math.floor(rnd() * 7)]; for (let x = -w / 2 + 0.14; x < w / 2 - 0.12; x += 0.075 + rnd() * 0.05) { if (rnd() < 0.24) t = T[Math.floor(rnd() * 7)]; if (rnd() < 0.12) continue; const h = 0.66 + rnd() * 0.3, d = 0.4 + rnd() * 0.07; o.box('plaster', 0.045, h * 0.86, d, x, 1.38 - h, 0, t, { rz: (rnd() - 0.5) * 0.06 }); o.box('plaster', 0.04, 0.1, d * 0.62, x, 1.38 - h * 0.14, 0, t); o.tube('metal', 0.004, [x, 1.36, 0], [x, 1.52, 0], 0xb3b6b6, { n: 3 }); } },
    // ---- Mall
    shutter(o, { w, h, t = 0x7f8583 }) { for (let y = 0.04; y < h - 0.02; y += 0.11) o.box('paint', w, 0.098, 0.03, 0, y, 0.012 * ((y / 0.11 | 0) % 2), t); for (const s of [-1, 1]) o.box('paint', 0.07, h, 0.1, s * w / 2, 0, 0, 0x4a4f50); o.box('paint', w, 0.09, 0.07, 0, 0, 0, 0x4a4f50); },
    binn(o, { t = 0x3d5148 }) { o.cyl('paint', 0.27, 0.8, 0, 0, 0, t, { n: 18, top: 0.3 }); o.cyl('paint', 0.31, 0.07, 0, 0.8, 0, 0xa7abab, { n: 18 }); o.cyl('paint', 0.18, 0.02, 0, 0.865, 0, 0x101213, { n: 16 }); },
    seat(o, { w = 1.8 }) { for (let i = 0; i < 5; i++) o.box('wood', w, 0.035, 0.085, 0, 0.42, -0.2 + i * 0.1, 0xa8835a); for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) o.box('concrete', 0.18, 0.42, 0.48, x, 0, 0, 0xc6bfb0); },
    arcade(o, { t = 0x23304a }) { o.box('paint', 0.7, 1.75, 0.62, 0, 0, -0.08, t); o.box('paint', 0.7, 0.1, 0.4, 0, 0.92, 0.32, 0x15161a, { rx: 0.2 }); o.box('paint', 0.72, 0.24, 0.5, 0, 1.75, 0, 0x17181c); for (const s of [-1, 1]) o.box('paint', 0.03, 1.9, 0.84, s * 0.36, 0, 0.02, 0x101114); o.cyl('paint', 0.02, 0.1, -0.16, 1, 0.34, 0x9aa0a2, { n: 7 }); o.ball('paint', 0.032, -0.16, 1.12, 0.35, 0xb03a2a, { n: 8, v: 6 }); for (let i = 0; i < 4; i++) o.cyl('paint', 0.022, 0.02, 0.05 + (i % 2) * 0.08, 1.0, 0.3 + (i >> 1) * 0.08, [0xb03a2a, 0xc08a18, 0x3f7f93, 0x4c8a4f][i], { n: 9 }); },
    kiosk(o, { t = 0x8f3a2c }) { o.box('wood', 2.2, 1, 1.5, 0, 0, 0, 0x6e5440); o.box('paint', 2.3, 0.05, 1.6, 0, 1, 0, 0xc9c4b6); for (const x of [-1.05, 1.05]) for (const z of [-0.7, 0.7]) o.box('paint', 0.06, 1.35, 0.06, x, 1, z, 0x3b3d3f); for (let i = 0; i < 8; i++) o.box('plaster', 0.3, 0.04, 1.9, -1.05 + i * 0.3, 2.35, 0, i % 2 ? 0xd8d2c0 : t); o.box('paint', 2.4, 0.3, 0.04, 0, 2.3, 0.94, t); for (let i = 0; i < 5; i++) o.box('plaster', 0.3, 0.22, 0.24, -0.8 + i * 0.4, 1.05, -0.4, [0x35506a, 0x8f3a2c, 0xc79a35, 0x4a5a48, 0xb9b5a8][i]); },
    escalator(o, { L, H, w = 1.1 }) { // moves no more; climbs along +z
      const len = Math.hypot(L, H), a = Math.atan2(H, L); for (const s of [-1, 1]) { o.box('paint', 0.1, 0.62, len + 0.5, s * (w / 2 + 0.09), H / 2 + 0.05, L / 2, 0x8a9091, { rx: -a, mid: true }); o.box('paint', 0.05, 0.5, len + 0.4, s * (w / 2 + 0.09), H / 2 + 0.62, L / 2, 0x39474a, { rx: -a, mid: true }); o.box('paint', 0.1, 0.07, len + 0.7, s * (w / 2 + 0.09), H / 2 + 0.92, L / 2, 0x131415, { rx: -a, mid: true }); } o.box('paint', w + 0.3, 0.3, len, 0, H / 2 - 0.42, L / 2, 0x565c5d, { rx: -a, mid: true }); },
    fountain(o) { for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; o.box('tile', 0.62, 0.55, 0.3, Math.cos(a) * 2.25, 0, Math.sin(a) * 2.25, 0x8fb0ae, { r: -a + Math.PI / 2 }); o.box('concrete', 0.66, 0.07, 0.42, Math.cos(a) * 2.25, 0.55, Math.sin(a) * 2.25, 0xd8d0bf, { r: -a + Math.PI / 2 }); } o.cyl('tile', 2.15, 0.05, 0, 0.02, 0, 0x6f9694, { n: 28 }); o.cyl('concrete', 0.5, 0.9, 0, 0, 0, 0xcfc7b6, { n: 18, top: 0.3 }); o.cyl('concrete', 1, 0.16, 0, 0.9, 0, 0xd8d0bf, { n: 24, top: 1.15 }); o.cyl('concrete', 0.2, 0.7, 0, 1.05, 0, 0xcfc7b6, { n: 14 }); o.cyl('concrete', 0.5, 0.12, 0, 1.7, 0, 0xd8d0bf, { n: 18, top: 0.62 }); },
    seats(o, { n = 5, t = 0x6d2427 }) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.58; o.box('plaster', 0.48, 0.1, 0.46, x, 0.4, 0.05, t); o.box('plaster', 0.48, 0.62, 0.1, x, 0.46, -0.2, t, { rx: -0.14 }); o.box('paint', 0.05, 0.62, 0.42, x + 0.29, 0, 0.02, 0x1b1c1e); } o.box('paint', 0.05, 0.62, 0.42, -n * 0.29, 0, 0.02, 0x1b1c1e); },
  };
  for (const a of props) make[a.k]?.(at(a.x, a.y, a.z, a.r), a);
  for (const s of solids) if (s.loose && !s.hide && !SPECIAL.includes(s.k)) { const g = new BoxGeometry(s.w, s.h, s.d), M = METRES[s.m]; if (!M) g.userData = { uv: [1, 1] }; put(s.m, g, M4(s.x, s.y + s.h / 2, s.z, s.r), s.tint ?? 0xffffff); }
  for (const s of solids) if (s.m === 'card') tape(M4(0, 0, 0), s.w, s.h, s.d, s.x, s.y, s.z, s.r, Math.abs(Math.sin(s.x * 9)));
  for (const s of solids) {
    const o = at(s.x, s.y, s.z, s.r);
    if (s.k === 'rail') { const ax = s.w > s.d, L = ax ? s.w : s.d, n = Math.max(1, Math.round(L / 1.4)); const P = (t, y) => (ax ? [t, y, 0] : [0, y, t]); for (const y of [0.55, 1.03]) o.tube('paint', 0.021, P(-L / 2, y), P(L / 2, y), s.tint); for (let i = 0; i <= n; i++) o.tube('paint', 0.021, P(-L / 2 + L * i / n, 0), P(-L / 2 + L * i / n, 1.03), s.tint, { n: 6 }); o.box('paint', ax ? L : 0.012, 0.1, ax ? 0.012 : L, 0, 0, 0, s.tint); }
    if (s.k === 'cabinet') { o.box('paint', s.w, s.h, s.d, 0, 0, 0, s.tint); const long = s.d > s.w, n = Math.max(1, Math.round((long ? s.d : s.w) / 0.75)); for (let i = 0; i < n; i++) { const t = -0.5 + (i + 0.5) / n, side = s.x > 0 ? -1 : 1; if (long) { o.box('paint', 0.02, s.h - 0.16, s.d / n - 0.05, side * (s.w / 2 + 0.005), 0.08, t * s.d, s.tint); o.box('paint', 0.03, 0.14, 0.03, side * (s.w / 2 + 0.025), s.h * 0.5, t * s.d + s.d / n * 0.36, STEEL); } else { for (let k = 0; k < 4; k++) o.box('paint', s.w - 0.06, s.h / 4 - 0.03, 0.02, 0, k * s.h / 4 + 0.015, -s.d / 2 - 0.005, s.tint); } } }
    if (s.k === 'bench') { for (let i = 0; i < 4; i++) o.box('wood', 0.09, 0.035, s.d, -0.15 + i * 0.1, s.h - 0.035, 0, 0xb09472); for (const z of [-0.8, 0.8]) o.box('paint', 0.36, s.h - 0.04, 0.05, 0, 0, z, DARK); }
    if (s.k === 'glass') { // a frame here, the pane itself is drawn see-through
      const ax = s.w > s.d, L = ax ? s.w : s.d, n = Math.max(1, Math.round(L / (s.step ?? 1.5))), t = s.frame ?? 0x33393a, P = (u, y, len, h) => (ax ? o.box('paint', len, h, 0.07, u, y, 0, t) : o.box('paint', 0.07, h, len, 0, y, u, t)); panes.push(s);
      P(0, 0, L, 0.07); P(0, s.h - 0.07, L, 0.07); if (s.bar) P(0, s.bar, L, 0.05); if (s.step !== 0) for (let i = 0; i <= n; i++) P(-L / 2 + L * i / n, 0, 0.06, s.h);
    }
    if (s.k === 'gate') { const w = s.w; for (let x = -w / 2; x < w / 2; x += 0.16) o.box('metal', 0.045, s.h, 0.045, x, 0, 0, 0x4b4038); for (const y of [0.1, 1.2, 2.6, 4, 5.2]) o.box('metal', w, 0.09, 0.09, 0, y, 0, 0x54473c); }
  }
  map.extra?.({ W, quad, V, frame, at, YEL, DARK, STEEL, mirror: map.mirror });
  // Mirror frame
  if (MIRROR) { const m = MIRROR; for (const s of [-1, 1]) W.box('paint', 0.07, m.h + 0.14, 0.06, m.x + s * (m.w / 2 + 0.035), m.y - 0.07, m.z + 0.02, 0x3a3d3f); for (const y of [m.y - 0.07, m.y + m.h]) W.box('paint', m.w + 0.14, 0.07, 0.06, m.x, y, m.z + 0.02, 0x3a3d3f); }
  // Lamp bodies; the glowing parts are returned separately
  const glow = [];
  for (const l of LAMPS) {
    const o = at(l.x, l.y, l.z, l.r ?? 0);
    if (l.k === 'bay') { o.cyl('paint', 0.34, 0.3, 0, 0.02, 0, 0x5d6366, { top: 0.1, open: true, n: 20 }); o.cyl('paint', 0.1, 0.22, 0, 0.3, 0, DARK); o.tube('paint', 0.012, [0, 0.5, 0], [0, (l.top ?? 7) - l.y, 0], DARK, { n: 5 }); glow.push({ ...l, g: 'disc', s: 0.31 }); }
    if (l.k === 'tube') { o.box('paint', l.w + 0.1, 0.07, 0.16, 0, 0.03, 0, 0xb9bdb8); if (l.top) for (const s of [-1, 1]) o.tube('paint', 0.008, [s * l.w * 0.4, 0.1, 0], [s * l.w * 0.4, l.top - l.y, 0], DARK, { n: 4 }); glow.push({ ...l, g: 'bar', s: l.w }); }
    if (l.k === 'cage') { o.cyl('paint', 0.09, 0.05, 0, 0.09, 0, DARK, { n: 12 }); for (let i = 0; i < 4; i++) { const a = i * 1.571; o.tube('paint', 0.006, [Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08], [Math.cos(a) * 0.05, -0.1, Math.sin(a) * 0.05], DARK, { n: 4 }); } glow.push({ ...l, g: 'bulb', s: 0.06 }); }
    if (l.k === 'cone') { o.cyl('paint', 0.24, 0.16, 0, 0, 0, 0x2f4a3c, { top: 0.05, open: true, n: 18 }); o.tube('paint', 0.008, [0, 0.16, 0], [0, (l.top ?? 3.2) - l.y, 0], DARK, { n: 4 }); glow.push({ ...l, g: 'bulb', s: 0.055 }); }
    if (l.k === 'bulb') glow.push({ ...l, g: 'bulb', s: 0.035 });
    if (l.k === 'bar') glow.push({ ...l, g: 'bar', s: l.w, thin: true }); // a bare neon tube
    if (l.k === 'skylight') glow.push({ ...l, g: 'sky', s: 1, up: true });
    if (l.k === 'sodium') { o.box('paint', 0.34, 0.14, 0.24, 0, 0.02, 0, 0x3a3c3e); glow.push({ ...l, g: 'panel', s: 0.28 }); }
    if (l.k === 'grate') { for (let i = 0; i <= 10; i++) o.box('metal', l.w, 0.12, 0.03, 0, -0.1, -l.d / 2 + l.d * i / 10, 0x26282b); for (let i = 0; i <= 5; i++) o.box('metal', 0.04, 0.14, l.d, -l.w / 2 + l.w * i / 5, -0.11, 0, 0x26282b); glow.push({ ...l, g: 'sky', s: 1 }); }
  }

  // ---- Give every flat its patch of the light map (shelf packing, tallest first) -----------------------
  const list = flats.map((f) => { f.tw = Math.max(2, Math.ceil(f.lu * TEXELS)); f.th = Math.max(2, Math.ceil(f.lv * TEXELS)); f.turn = f.th > f.tw; return f; });
  let x = 0, y = 0, row = 0; const size = (f) => (f.turn ? [f.th, f.tw] : [f.tw, f.th]);
  for (const f of [...list].sort((a, b) => size(b)[1] - size(a)[1] || size(b)[0] - size(a)[0])) { const [w, h] = size(f); if (x + w + 2 > LIGHT_W) { x = 0; y += row; row = 0; } f.ax = x + 1; f.ay = y + 1; x += w + 2; row = Math.max(row, h + 2); }
  const lightH = Math.ceil((y + row) / 4) * 4;
  return { flats: list, shapes: bags, glow, panes, light: { w: LIGHT_W, h: lightH } };
}
// Corner k of a flat (0 at O, 1 +U, 2 +U+V, 3 +V) in light-map texels, at the centres of the edge texels.
export function lightUV(f, k) { const u = k === 1 || k === 2 ? 1 : 0, v = k >= 2 ? 1 : 0, a = 0.5 + u * (f.tw - 1), b = 0.5 + v * (f.th - 1); return f.turn ? [f.ax + b, f.ay + a] : [f.ax + a, f.ay + b]; }
