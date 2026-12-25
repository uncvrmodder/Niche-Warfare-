// Things worn on the head: glasses, a trucker cap, a crown and small studs. All of it sits in the head's own space and follows its shape.
import * as THREE from 'three';
import { V } from './shapes.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils, MID = 0.095, once = {}, kept = (k, f) => (once[k] ??= f());
const std = (o) => new THREE.MeshStandardMaterial(o);
const bend = (x, wrap = 1) => -0.1035 + 0.034 * wrap * (Math.abs(x) / 0.072) ** 2.4; // how glasses curve back round the face
const Y0 = MID + 0.007, L0 = (k) => k === 'specs';
// Outlines of the right-hand lens: x outwards, y up, in metres from the pupils' height. r rounds the corners.
const LENS = {
  square: { pts: [[0.0075, 0.0195], [0.069, 0.0245], [0.064, -0.0265], [0.0155, -0.026]], r: [0.006, 0.007, 0.018, 0.016], frame: 0.0024, temple: 0.0052 },
  rect: { pts: [[0.0092, 0.0172], [0.0672, 0.0186], [0.0645, -0.0185], [0.0128, -0.0185]], r: [0.005, 0.005, 0.007, 0.007], frame: 0.0023, temple: 0.0054 },
  specs: { pts: [[0.0088, 0.0172], [0.0665, 0.0192], [0.0625, -0.0212], [0.0132, -0.0205]], r: [0.004, 0.004, 0.009, 0.009], frame: 0.0031, temple: 0.0068, rivets: true, flat: [0.0041, 0.0036] },
  slab: { pts: [[0.0095, 0.0125], [0.068, 0.0152], [0.0665, -0.0135], [0.0125, -0.0145]], r: [0.004, 0.004, 0.005, 0.006], frame: 0.0047, temple: 0.0105, flat: [0.0058, 0.0048] },
  clear: { pts: [[0.0085, 0.0155], [0.062, 0.0165], [0.0595, -0.0185], [0.0125, -0.0185]], r: [0.006, 0.006, 0.01, 0.01], frame: 0.0024, temple: 0.0036 },
  browline: { pts: [[0.0085, 0.0165], [0.065, 0.0185], [0.0605, -0.0165], [0.013, -0.0165]], r: [0.005, 0.005, 0.015, 0.014], frame: 0.0011, temple: 0.004, bar: true },
  rimless: { pts: [[0.0088, 0.0165], [0.0665, 0.0185], [0.0632, -0.0165], [0.0128, -0.0158]], r: [0.005, 0.005, 0.009, 0.009], frame: 0.0005, temple: 0.0014, metal: true },
  wrap: { pts: [[0.007, 0.0145], [0.0725, 0.0205], [0.07, -0.0055], [0.014, -0.0175]], r: [0.005, 0.004, 0.012, 0.012], frame: 0.0026, temple: 0.0058 },
};
function outline({ pts, r }, n = 72) { // a closed run of points with rounded corners
  const s = new THREE.Shape(), m = pts.length; pts.forEach((b, i) => { const a = pts[(i + m - 1) % m], c = pts[(i + 1) % m], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), p = [b[0] + (a[0] - b[0]) * r[i] / la, b[1] + (a[1] - b[1]) * r[i] / la], q = [b[0] + (c[0] - b[0]) * r[i] / lc, b[1] + (c[1] - b[1]) * r[i] / lc]; i ? s.lineTo(...p) : s.moveTo(...p); s.quadraticCurveTo(b[0], b[1], ...q); }); s.closePath(); return s.getSpacedPoints(n).slice(0, n);
}
function pane(line, s, bulge, wrap, off = 0) { // a lens: rings from the middle out to the rim
  const n = line.length, R = 7, pos = [], uv = [], idx = [], cx = line.reduce((a, p) => a + p.x, 0) / n, cy = line.reduce((a, p) => a + p.y, 0) / n;
  for (let i = 0; i <= R; i++) for (let j = 0; j < n; j++) { const k = i / R, x = lerp(cx, line[j].x, k), y = lerp(cy, line[j].y, k); pos.push(s * x, Y0 + y, bend(x, wrap) - bulge * (1 - k * k) - off); uv.push(x / 0.15 + 0.5, clamp((y + 0.03) / 0.06, 0, 1)); }
  for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, c, b, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// A frame cut from sheet: flat faces, square edges, bent round the face.
function sheet(outer, inner, s, depth) {
  const n = outer.length, pos = [], idx = []; for (const [line, back] of [[outer, 0], [inner, 0], [inner, 1], [outer, 1]]) for (const p of line) pos.push(s * p.x, Y0 + p.y, bend(p.x) - 0.0012 + back * depth);
  for (let k = 0; k < 4; k++) for (let j = 0; j < n; j++) { const a = k * n + j, b = k * n + (j + 1) % n, c = ((k + 1) % 4) * n + j, d = ((k + 1) % 4) * n + (j + 1) % n; s > 0 ? idx.push(a, b, c, c, b, d) : idx.push(a, c, b, c, d, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
const slabTemple = (s, x, y, h) => { // an arm as tall as the frame is thick
  const path = [[x - 0.001, bend(x) + 0.0015, 0], [0.0745, -0.066, 0.0004], [0.0775, -0.045, 0.0002], [0.0798, -0.012, -0.002], [0.0785, 0.008, -0.007], [0.0768, 0.022, -0.017]], pos = [], idx = []; path.forEach(([px, pz, dy], i) => { const H = h * (i > 3 ? 0.7 : 1 - 0.06 * i); for (const [o, v] of [[0.0012, 0.5], [0.0012, -0.5], [-0.0012, -0.5], [-0.0012, 0.5]]) pos.push(s * (px + o), Y0 + y + dy + v * H, pz); if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 4 + k, b = (i - 1) * 4 + (k + 1) % 4, c = a + 4, d = b + 4; s > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, c, b, d); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
};
const tube = (pts, r, closed = false, n = 80) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 7, closed);
const temple = (s, x, y, r) => tube([V(s * x, Y0 + y, bend(x) + 0.001), V(s * 0.0768, Y0 + y + 0.0005, -0.052), V(s * 0.0798, Y0 + y - 0.002, -0.012), V(s * 0.0775, Y0 + y - 0.016, 0.02)], r, false, 22);
// A leather strap across the forehead with a buckle, a steel ring let into it and a row of eyelets.
export function harness() { return kept('harness', () => {
  const hide = std({ color: 0x17161a, roughness: 0.42, envMapIntensity: 0.7, side: THREE.DoubleSide }), steel = std({ color: 0xc9ccd2, roughness: 0.24, metalness: 0.95 }), N = 90, pos = [], idx = [], at = (a, y, o) => V(Math.sin(a) * (0.1025 + o), MID + 0.056 + y - 0.004 * Math.cos(a), 0.006 - Math.cos(a) * (Math.cos(a) > 0 ? 0.1185 + o : 0.137 + o)), prof = [[-0.0075, 0], [-0.007, 0.0024], [0.007, 0.0024], [0.0075, 0]], out = [];
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; for (const [y, o] of prof) { const p = at(a, y, o); pos.push(p.x, p.y, p.z); } if (i < N) for (let k = 0; k < 3; k++) { const q = i * 4 + k; idx.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); out.push([f, hide]);
  const place = (geo, a, y, o, m) => { const p = at(a, y, o); geo.rotateY(-a); geo.translate(p.x, p.y, p.z); out.push([geo, m]); };
  place(new THREE.TorusGeometry(0.0132, 0.0016, 10, 32), 0.42, -0.002, 0.0046, steel); for (const s of [-1, 1]) place(new THREE.TorusGeometry(0.0085, 0.0014, 8, 24), s * 1.35, -0.008, 0.005, steel);
  const frame = (w, h, t) => { const q = new THREE.Shape(); q.moveTo(-w, -h); q.lineTo(w, -h); q.lineTo(w, h); q.lineTo(-w, h); q.closePath(); const k = new THREE.Path(); k.moveTo(-w + t, -h + t); k.lineTo(-w + t, h - t); k.lineTo(w - t, h - t); k.lineTo(w - t, -h + t); k.closePath(); q.holes.push(k); return new THREE.ExtrudeGeometry(q, { depth: 0.0016, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 2 }); }; place(frame(0.0062, 0.0105, 0.0022), -0.36, 0, 0.0042, steel); place(new THREE.BoxGeometry(0.009, 0.0013, 0.0014), -0.4, 0, 0.0052, steel);
  for (let i = 0; i < 5; i++) place(new THREE.TorusGeometry(0.0019, 0.0006, 6, 14), -0.2 + i * 0.095, 0, 0.0029, steel); return out; }); }
// kind: one of LENS, or 'shield', a single visor. Returns [geometry, material] pairs.
export function eyewear({ kind = 'wrap', lens = 0x0a0a0c, low = null, frame = 0x101012, mirror = false, clear = false, up = false, down = 0 }) {
  if (down) return kept('down' + down + kind + lens + frame, () => eyewear({ kind, lens, low, frame, mirror, clear }).map(([g, m]) => [g.clone().translate(0, -down, 0), m]));
  if (up) return kept('up' + kind + lens + frame, () => { const m = new THREE.Matrix4().makeTranslation(0, Y0 + 0.086, -0.0945).multiply(new THREE.Matrix4().makeRotationX(0.5)).multiply(new THREE.Matrix4().makeScale(0.92, 0.88, 0.92)).multiply(new THREE.Matrix4().makeTranslation(0, -Y0, 0.1035)); return eyewear({ kind, lens, low, frame, mirror, clear }).map(([g, mat]) => [g.clone().applyMatrix4(m), mat]); }); // pushed up on top of the head
  const key = JSON.stringify([kind, lens, low, frame, mirror, clear]); return kept('w' + key, () => {
    const tint = low == null ? null : (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 64), hex = (v) => '#' + v.toString(16).padStart(6, '0'); q.addColorStop(0.1, hex(lens)); q.addColorStop(0.95, hex(low)); g.fillStyle = q; g.fillRect(0, 0, 4, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const glass = std({ color: tint ? 0xffffff : lens, map: tint, roughness: mirror ? 0.06 : 0.08, metalness: mirror ? 0.95 : 0.3, side: THREE.DoubleSide, ...(clear ? { transparent: true, opacity: L0(kind) ? 0.09 : low != null ? 0.42 : 0.16, metalness: 0, depthWrite: false } : {}) });
    if (mirror) glass.envMapIntensity = 1.5;
    const L = LENS[kind], rim = std({ color: frame, roughness: L?.metal ? 0.25 : 0.28, metalness: L?.metal ? 0.95 : 0.02, ...(frame === 0x8d9198 ? { transparent: true, opacity: 0.82 } : {}) }), steel = std({ color: 0xd2d5da, roughness: 0.22, metalness: 0.95 }), out = [], flatRim = std({ color: frame, roughness: 0.34, envMapIntensity: 0.35, side: THREE.DoubleSide });
    if (kind === 'shield') { // one piece from temple to temple, notched over the nose
      const line = []; for (let i = 0; i <= 60; i++) { const x = lerp(-0.0735, 0.0735, i / 60), k = Math.abs(x) / 0.0735; line.push(V(x, 0.0215 - 0.004 * k ** 3 - 0.012 * smoothstep(k, 0.9, 1), 0)); } for (let i = 60; i >= 0; i--) { const x = lerp(-0.0735, 0.0735, i / 60), k = Math.abs(x) / 0.0735; line.push(V(x, -0.0245 + 0.018 * Math.exp(-((x / 0.0125) ** 2)) + 0.0125 * smoothstep(k, 0.55, 1) ** 1.6, 0)); }
      const pos = [], uv = [], idx = [], A = 60, B = 12; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const t = line[i], b = line[line.length - 1 - i], v = j / B, y = lerp(b.y, t.y, v); pos.push(t.x, Y0 + y, bend(t.x) - 0.0035 - 0.0035 * Math.sin(v * Math.PI)); uv.push(i / A, v); if (i < A && j < B) { const a = i * (B + 1) + j, c = a + B + 1; idx.push(a, c, a + 1, c, c + 1, a + 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); out.push([g, glass], [tube(line.slice(0, 61).filter((_, i) => i % 4 === 0).map((p) => V(p.x, Y0 + p.y + 0.0008, bend(p.x) - 0.0032)), 0.0022), rim]); for (const s of [-1, 1]) out.push([temple(s, 0.0735, 0.004, 0.0052), rim]); return out;
    }
    const line = outline(L); for (const s of [-1, 1]) {
      out.push([pane(line, s, kind === 'square' ? 0.0032 : 0.0018, 1), glass]); if (L.flat) { const [w, d] = L.flat, cx = line.reduce((a, p) => a + p.x, 0) / line.length, cy = line.reduce((a, p) => a + p.y, 0) / line.length, hx = Math.max(...line.map((p) => Math.abs(p.x - cx))), hy = Math.max(...line.map((p) => Math.abs(p.y - cy))); out.push([sheet(line.map((p) => ({ x: cx + (p.x - cx) * (1 + w / hx * 0.55), y: cy + (p.y - cy) * (1 + w / hy * 0.6) })), line.map((p) => ({ x: cx + (p.x - cx) * (1 - w / hx * 0.55), y: cy + (p.y - cy) * (1 - w / hy * 0.5) })), s, d), flatRim]); } else out.push([tube(line.map((p) => V(s * p.x, Y0 + p.y, bend(p.x) - 0.0003)), L.frame, true, 96), L.bar ? steel : kind === 'rimless' ? std({ color: 0xdfe8ec, roughness: 0.1, transparent: true, opacity: 0.55, depthWrite: false }) : rim]);
      if (L.rivets) for (const dy of [0, 0.0042]) { const x = L.pts[1][0] + 0.0006, g = new THREE.SphereGeometry(0.0013, 10, 8); g.translate(s * x, Y0 + L.pts[1][1] - 0.0055 - dy, bend(x) - 0.0012); out.push([g, steel]); }
      if (L.bar) out.push([tube([0.0085, 0.02, 0.034, 0.05, 0.064, 0.0705].map((x) => V(s * x, Y0 + 0.0165 + 0.002 * (x - 0.0085) / 0.056, bend(x) - 0.0008)), 0.0043, false, 30), rim]);
      const top = kind === 'rimless' ? 0.0085 : L.pts[1][1] - 0.006, x = L.pts[1][0] + (kind === 'rimless' ? -0.001 : 0.0035); out.push(L.flat ? [slabTemple(s, x, top, L.temple), flatRim] : [temple(s, x, top, L.temple * 0.62), rim]); if (kind === 'rimless') { for (const q of [0.0022, -0.0035]) { const g = new THREE.SphereGeometry(0.0012, 10, 8); g.translate(s * (x - 0.003), Y0 + top + q, bend(x) - 0.0014); out.push([g, rim]); } out.push([tube([V(s * (x - 0.004), Y0 + top + 0.0022, bend(x) - 0.0008), V(s * (x + 0.0022), Y0 + top + 0.0004, bend(x) + 0.0006), V(s * (x - 0.004), Y0 + top - 0.0035, bend(x) - 0.0008)], 0.0009, false, 14), rim]); }
    }
    const b = kind === 'rimless' ? 0.0068 : 0.0085, x = L.pts[0][0] + 0.001; out.push([tube([V(-x, Y0 + b, bend(x) - 0.001), V(-x * 0.4, Y0 + b + 0.003, bend(0) - 0.0055), V(x * 0.4, Y0 + b + 0.003, bend(0) - 0.0055), V(x, Y0 + b, bend(x) - 0.001)], Math.max(0.0011, L.frame * 0.95), false, 16), L.bar ? steel : rim]); return out;
  });
}

// A trucker cap: tall front panel, mesh behind, curved brim. `patch` draws our own badge on the front.
const DOME = { c: V(0, MID + 0.028, 0.006), r: V(0.0885, 0.0905, 0.108) };
function capTexture({ front, back, line }) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), hex = (v) => '#' + v.toString(16).padStart(6, '0'); g.fillStyle = hex(back); g.fillRect(0, 0, 1024, 512); g.fillStyle = 'rgba(0,0,0,.45)'; for (let y = 4; y < 512; y += 9) for (let x = (y % 18) / 2; x < 1024; x += 9) { g.beginPath(); g.arc(x, y, 2.7, 0, 7); g.fill(); }
  g.fillStyle = hex(front); g.fillRect(330, 0, 364, 512); g.fillStyle = 'rgba(0,0,0,.05)'; for (let y = 0; y < 512; y += 4) g.fillRect(330, y, 364, 1.5); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; for (const x of [330, 694]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } g.setLineDash([7, 5]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for (const x of [340, 684]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } g.setLineDash([]);
  g.save(); g.translate(512, 318); g.fillStyle = '#f0ece0'; g.beginPath(); g.roundRect(-92, -62, 184, 124, 20); g.fill(); g.strokeStyle = line; g.lineWidth = 6; g.beginPath(); g.roundRect(-83, -53, 166, 106, 14); g.stroke(); g.fillStyle = line; g.textAlign = 'center'; g.font = '900 46px Impact, "Arial Black", sans-serif'; g.fillText('SPARE', 0, -4); g.fillText('PARTS', 0, 42); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function cap({ front = 0xb3202a, back = 0xb3202a, line = '#8c1720', tilt = 0.1 } = {}) {
  return kept('cap' + [front, back, line, tilt], () => {
    const pos = [], uv = [], idx = [], N = 72, M = 18, low = -0.2; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = (i / N) * Math.PI * 2, lat = lerp(low, Math.PI / 2, j / M), f = (1 - Math.cos(a)) / 2, peak = 1 + 0.07 * f * smoothstep(Math.sin(Math.max(0, lat)), 0.2, 0.85) * (1 - smoothstep(Math.sin(Math.max(0, lat)), 0.92, 1)), m = Math.cos(lat) ** 0.82 || 0; pos.push(DOME.c.x + Math.sin(a) * DOME.r.x * m, DOME.c.y + Math.sin(lat) * DOME.r.y * peak, DOME.c.z + Math.cos(a) * DOME.r.z * m * peak); uv.push(1 - i / N, 1 - (j / M) ** 0.9); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const dome = new THREE.BufferGeometry(); dome.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dome.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); dome.setIndex(idx); dome.computeVertexNormals();
    const bp = [], bi = [], A = 40, B = 10; for (const top of [1, -1]) for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const a = lerp(-1.02, 1.02, i / A), t = j / B, rx = DOME.r.x * Math.cos(low) ** 0.82, rz = DOME.r.z * Math.cos(low) ** 0.82, x0 = Math.sin(a) * rx, z0 = DOME.c.z - Math.cos(a) * rz, reach = 0.069 * Math.cos(a * 1.45) ** 0.62, x = x0 * (1 + 0.05 * t), droop = 0.013 * (Math.abs(x) / 0.075) ** 2; bp.push(x, DOME.c.y + Math.sin(low) * DOME.r.y + 0.003 - 0.012 * t - droop * (0.5 + 0.9 * t) + top * 0.0014 * (1 - t ** 6), z0 - (reach || 0) * t); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const o = k * (A + 1) * (B + 1), a = o + i * (B + 1) + j, b = a + B + 1; k ? bi.push(a, b, a + 1, b, b + 1, a + 1) : bi.push(a, a + 1, b, b, a + 1, b + 1); }
    const brim = new THREE.BufferGeometry(); brim.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); brim.setIndex(bi); brim.computeVertexNormals(); const cloth = std({ color: front, roughness: 0.92, side: THREE.DoubleSide }), button = new THREE.SphereGeometry(0.0062, 14, 8).scale(1, 0.5, 1).translate(0, DOME.c.y + DOME.r.y + 0.001, DOME.c.z);
    const all = [[dome, std({ map: capTexture({ front, back, line }), roughness: 0.92, side: THREE.DoubleSide })], [brim, cloth], [button, cloth]], turn = new THREE.Matrix4().makeTranslation(0, DOME.c.y, DOME.c.z).multiply(new THREE.Matrix4().makeRotationX(tilt)).multiply(new THREE.Matrix4().makeTranslation(0, -DOME.c.y, -DOME.c.z)); for (const [g] of all) g.applyMatrix4(turn); return all;
  });
}

// A black iron crown of thorns-like spikes, tall ones and short ones in turn.
export function crown() {
  return kept('crown', () => {
    const iron = std({ color: 0x17171b, roughness: 0.42, metalness: 0.85 }), out = [], ring = (y, r) => { const p = []; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; p.push(V(Math.sin(a) * 0.092, MID + y + 0.004 * Math.cos(a), 0.008 - Math.cos(a) * 0.108)); } return tube(p, r, true, 120); };
    out.push([ring(0.071, 0.0032), iron], [ring(0.088, 0.0026), iron]);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, tall = i % 2 ? 0.034 : 0.062, g = new THREE.ConeGeometry(0.0058, tall + 0.02, 6); g.translate(0, (tall + 0.02) / 2, 0); g.rotateX(-0.12); g.rotateY(-a); g.translate(Math.sin(a) * 0.092, MID + 0.069 + 0.004 * Math.cos(a), 0.008 - Math.cos(a) * 0.108); out.push([g, iron]); const b = new THREE.SphereGeometry(0.0042, 8, 6); b.translate(Math.sin(a) * 0.0935, MID + 0.0795 + 0.004 * Math.cos(a), 0.008 - Math.cos(a) * 0.1095); out.push([b, iron]); }
    return out;
  });
}
