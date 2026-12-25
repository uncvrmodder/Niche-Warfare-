// The workshop every weapon is built in: worn metal, oiled wood and moulded plastic, and a kit of bevelled profiles, turned parts, screws and engraving.
// Points are given as [forward, up] in metres: the grip is the origin and the barrel runs forward, down -Z. The right side is +X.
import * as THREE from 'three';
import { rng } from './textures.js';

const made = {};
export const once = (k, f) => made[k] ??= f();

// ---- Pictures, all drawn here ----
function grunge() { // red: broad blotches. green: fine grain. blue: hairline scratches
  const N = 512, r = rng(31), grid = (n) => Float32Array.from({ length: n * n }, () => r()), d = new Uint8Array(N * N * 4), lay = [[4, 0.42], [9, 0.28], [21, 0.18], [48, 0.12]].map(([n, k]) => [n, k, grid(n)]), fine = [[128, 0.5], [256, 0.5]].map(([n, k]) => [n, k, grid(n)]);
  const at = (n, g, x, y) => { const X = x * n / N, Y = y * n / N, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, s) => g[(p % n) + (s % n) * n]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  const lines = new Float32Array(N * N); for (let i = 0; i < 150; i++) { let x = r() * N, y = r() * N; const a = (r() - 0.5) * 1.1 + (r() > 0.85 ? 1.4 : 0), L = 10 + r() * r() * 150, h = 0.3 + r() * 0.7; for (let t = 0; t < L; t++) { const k = ((Math.floor(y) + N) % N) * N + (Math.floor(x) + N) % N; lines[k] = Math.max(lines[k], h * Math.min(1, t / 8, (L - t) / 8)); x += Math.cos(a); y += Math.sin(a); } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0; for (const [n, k, g] of lay) a += k * at(n, g, x, y); for (const [n, k, g] of fine) b += k * at(n, g, x, y); const i = (y * N + x) * 4; d[i] = Math.max(0, Math.min(1, (a - 0.5) * 1.9 + 0.5)) * 255; d[i + 1] = b * 255; d[i + 2] = lines[y * N + x] * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function woodMap() { // long grain with a slow wave in it, dark pores and a little figure across
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rng(6); g.fillStyle = '#c2b6a8'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) { const y = r() * H, h = 20 + r() * 60, q = g.createLinearGradient(0, y - h, 0, y + h); q.addColorStop(0, 'rgba(66,34,18,0)'); q.addColorStop(0.5, `rgba(66,34,18,${0.12 + r() * 0.24})`); q.addColorStop(1, 'rgba(66,34,18,0)'); g.fillStyle = q; for (const o of [-H, 0, H]) { g.save(); g.translate(0, o); g.fillRect(0, y - h, W, h * 2); g.restore(); } }
  const line = (y, k, w, col) => { g.strokeStyle = col; g.lineWidth = w; for (const o of [-H, 0, H]) { g.beginPath(); for (let x = 0; x <= W; x += 32) g.lineTo(x, o + y + Math.sin(x / W * 6.283 + k) * 9 + Math.sin(x / W * 12.566 + k * 2.7) * 4); g.stroke(); } };
  for (let i = 0; i < 300; i++) line(r() * H, 1.5 + r() * 0.9, 0.5 + r() * 1.6, r() > 0.35 ? `rgba(46,22,12,${0.08 + r() * 0.3})` : `rgba(255,232,204,${0.05 + r() * 0.16})`);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(30,13,7,${0.2 + r() * 0.35})`; g.fillRect(r() * W, r() * H, 5 + r() * 20, 0.9); }
  for (let i = 0; i < 26; i++) { const x = r() * W, w = 10 + r() * 34, q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, 'rgba(255,226,190,0)'); q.addColorStop(0.5, `rgba(255,226,190,${0.05 + r() * 0.1})`); q.addColorStop(1, 'rgba(255,226,190,0)'); g.fillStyle = q; g.fillRect(x, 0, w, H); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(4.5, 11); t.anisotropy = 4; return t;
}
// Our own stamps. No real maker, model or serial number is on any weapon.
export const STAMPS = ['GOLDIE', 'PUMP 12', 'STITCH', 'BIG WHEEL', 'NIGHTSHIFT', 'HOPPER', 'TWO BIT', 'REDWOOD', 'DEADWEIGHT', 'DRUMLINE', 'HEADLINER', 'LOUDMOUTH', 'HEARTTHROB', 'NIGHT OWL', 'AFTERPARTY', 'NICHE WARFARE WORKS', 'SAFE    SEMI    FULL', 'ONE LOUD NIGHT', 'S', 'F', '@crown', '@note', '@scroll', '@heart', '@owl', '@star'];
const CELL = [512, 96];
function stamps() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 2048; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineCap = 'round';
  STAMPS.forEach((s, i) => { const x = (i % 2) * 512 + 256, y = Math.floor(i / 2) * 96 + 48; g.save(); g.translate(x, y);
    if (s[0] !== '@') { g.font = `bold ${s.length > 14 ? 40 : 62}px "Arial Narrow", Arial, sans-serif`; const w = g.measureText(s).width; g.scale(Math.min(1, 470 / w), 1); g.fillText(s, 0, 4); }
    else if (s === '@crown') { g.beginPath(); g.moveTo(-38, 26); g.lineTo(-44, -18); g.lineTo(-20, 2); g.lineTo(0, -32); g.lineTo(20, 2); g.lineTo(44, -18); g.lineTo(38, 26); g.closePath(); g.fill(); }
    else if (s === '@note') { g.lineWidth = 9; g.beginPath(); g.moveTo(-14, 24); g.lineTo(-14, -30); g.lineTo(26, -36); g.lineTo(26, 16); g.stroke(); for (const [a, b] of [[-26, 26], [14, 18]]) { g.beginPath(); g.ellipse(a, b, 14, 10, -0.3, 0, 7); g.fill(); } }
    else if (s === '@heart') { g.beginPath(); g.moveTo(0, 34); g.bezierCurveTo(-62, -8, -30, -48, 0, -16); g.bezierCurveTo(30, -48, 62, -8, 0, 34); g.fill(); }
    else if (s === '@owl') { g.lineWidth = 7; for (const k of [-19, 19]) { g.beginPath(); g.arc(k, -4, 17, 0, 7); g.stroke(); g.beginPath(); g.arc(k, -4, 6, 0, 7); g.fill(); } g.beginPath(); g.moveTo(-40, -36); g.lineTo(0, -14); g.lineTo(40, -36); g.stroke(); g.beginPath(); g.moveTo(-6, 12); g.lineTo(6, 12); g.lineTo(0, 26); g.fill(); }
    else if (s === '@star') { g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * 0.6283 - 1.571, R = k % 2 ? 15 : 38; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.fill(); }
    else { g.lineWidth = 4.5; for (const k of [-1, 1]) for (const [ox, R, t] of [[52, 32, 1], [126, 25, -1], [186, 18, 1]]) { g.beginPath(); for (let a = 0; a < 11; a += 0.2) { const q = R * (1 - a / 12.5); g.lineTo(k * (ox + Math.cos(a) * q), t * Math.sin(a) * q); } g.stroke(); g.beginPath(); g.moveTo(k * (ox + R), 0); g.quadraticCurveTo(k * (ox + R + 14), t * -30, k * (ox + R + 30), t * -24); g.stroke(); g.beginPath(); g.ellipse(k * (ox + R + 8), t * 22, 13, 5, k * t * 0.7, 0, 7); g.fill(); } g.beginPath(); g.ellipse(0, 0, 9, 22, 0, 0, 7); g.fill(); }
    g.restore(); });
  // Two larger pictures below the stamps: cut checkering for wooden grips, and scrollwork for a receiver.
  const cut = (x0, y0, w, h, ang, gap) => { g.save(); g.beginPath(); g.roundRect(x0, y0, w, h, 40); g.clip(); g.translate(x0 + w / 2, y0 + h / 2); for (const d of [ang, -ang]) for (const [o, col, lw] of [[0, 'rgba(18,8,4,.95)', gap * 0.42], [gap * 0.34, 'rgba(255,205,160,.14)', gap * 0.14]]) { g.save(); g.rotate(d); g.fillStyle = col; for (let i = -900; i < 900; i += gap) g.fillRect(i + o, -900, lw, 1800); g.restore(); } g.restore(); g.strokeStyle = 'rgba(18,8,4,.9)'; g.lineWidth = 8; g.beginPath(); g.roundRect(x0 + 5, y0 + 5, w - 10, h - 10, 36); g.stroke(); };
  cut(8, 1296, 496, 744, 0.5, 23); g.strokeStyle = g.fillStyle = '#fff';
  { g.save(); g.translate(768, 1480); g.lineWidth = 6; g.strokeRect(-240, -160, 480, 320); g.lineWidth = 2.5; g.strokeRect(-228, -148, 456, 296); g.lineWidth = 5; const curl = (x, y, R, a0, d) => { g.beginPath(); for (let a = 0; a < 12; a += 0.15) { const q = R * Math.exp(-a * 0.2); g.lineTo(x + Math.cos(a0 + a * d) * q, y + Math.sin(a0 + a * d) * q); } g.stroke(); for (let i = 0; i < 9; i++) { const a = a0 + i * 0.55 * d, q = R * Math.exp(-i * 0.11) * 1.12; g.save(); g.translate(x + Math.cos(a) * q, y + Math.sin(a) * q); g.rotate(a + d * 1.1); g.beginPath(); g.ellipse(0, 0, 15 - i, 5.5 - i * 0.35, 0, 0, 7); g.fill(); g.restore(); } }; for (const u of [-1, 1]) for (const v of [-1, 1]) { curl(u * 150, v * 74, 58, u > 0 ? 3.14 : 0, u * v); curl(u * 62, v * 92, 34, v > 0 ? -1.57 : 1.57, -u * v); } g.beginPath(); g.ellipse(0, 0, 56, 74, 0, 0, 7); g.stroke(); g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * 0.3927 - 1.571, R = k % 2 ? 17 : 46; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---- Materials: bare metal shows on the edges that rub, scratches cross the flats, grease dulls the hollows ----
const f3 = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
function finish(m, { bare = 0x9b9ea3, chip = 1, scratch = 0.5, grain = 0.06, scale = 34, blotch = 0.3, shine = 0.3, bareMetal = 1 } = {}) {
  const key = [bare, chip, scratch, grain, scale, blotch, shine, bareMetal].join(), F = (v) => Number(v).toFixed(4);
  m.onBeforeCompile = (s) => {
    s.uniforms.grunge = { value: once('grunge', grunge) };
    s.vertexShader = 'attribute float wear;\nvarying float vWear;\nvarying vec2 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear; vG = uv;');
    s.fragmentShader = 'uniform sampler2D grunge;\nvarying float vWear;\nvarying vec2 vG;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gA = texture2D(grunge, vG * 6.3).rgb, gB = texture2D(grunge, vG * ${F(scale)} + 0.37).rgb, gC = texture2D(grunge, vG * 11.0 + 0.71).rgb;
        float rub = smoothstep(0.4, 0.74, vWear * (0.42 + (gA.r - 0.5) * 0.75 + (gB.g - 0.5) * 0.5)) * ${F(chip)};
        rub = max(rub, smoothstep(0.35, 0.95, gC.b) * smoothstep(0.35, 0.75, gA.r) * ${F(scratch)});
        diffuseColor.rgb *= 1.0 + (gA.r - 0.5) * ${F(blotch)};
        diffuseColor.rgb = mix(diffuseColor.rgb, ${f3(bare)}, rub);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(clamp(roughnessFactor * (0.86 + 0.28 * gA.r) + (gB.g - 0.5) * 0.12, 0.04, 1.0), ${F(shine)}, rub);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, ${F(bareMetal)}, rub);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(normal + (vec3(gB.g, texture2D(grunge, vG.yx * ${F(scale)} + 0.13).g, 0.5) - 0.5) * ${F(grain)});`);
  };
  m.customProgramCacheKey = () => 'gun' + key; return m;
}
const of = (kind, m) => { m.userData.kind = kind; return m; };
const metal = (color, roughness, o = {}, metalness = 1) => () => of('metal', finish(new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true }), o));
const plastic = (color, roughness = 0.62, o = {}) => () => of('plastic', finish(new THREE.MeshStandardMaterial({ color, roughness, vertexColors: true }), { bare: new THREE.Color(color).lerp(new THREE.Color(0xb9bcc2), 0.16).getHex(), chip: 0.5, scratch: 0.12, grain: 0.16, scale: 46, blotch: 0.12, shine: 0.4, bareMetal: 0, ...o }));
const wood = (color, edge) => () => of('wood', finish(new THREE.MeshStandardMaterial({ color, map: once('wood', woodMap), roughness: 0.36, vertexColors: true }), { bare: edge, chip: 0.3, scratch: 0.18, grain: 0.05, blotch: 0.35, shine: 0.5, bareMetal: 0 }));
export const MATS = {
  steel: metal(0x4b4f56, 0.38, { bare: 0xa0a3a8, chip: 0.85 }), black: metal(0x2c2e32, 0.5, { bare: 0x8d9096, chip: 0.8 }, 0.8), worn: metal(0xa3a5a9, 0.33, { bare: 0xd2d4d6, scratch: 0.6, blotch: 0.5 }), satin: metal(0x8b8b8d, 0.4, { bare: 0xc9cacc, scratch: 0.35, grain: 0.1, blotch: 0.14 }), chrome: metal(0xe2e4e8, 0.13, { bare: 0xffffff, scratch: 0.25, grain: 0.012, blotch: 0.1, shine: 0.2 }),
  blued: metal(0x2a2f39, 0.34, { bare: 0x9a9ea6, chip: 0.8, scratch: 0.35, grain: 0.02, blotch: 0.4 }), park: metal(0x55584f, 0.62, { bare: 0xa7a99f, grain: 0.14 }, 0.85), gold: metal(0xe0ad4c, 0.2, { bare: 0xfff0c4, scratch: 0.35, grain: 0.015, blotch: 0.14, shine: 0.16 }), brass: metal(0xc59a50, 0.32, { bare: 0xf2d391, blotch: 0.5, grain: 0.05 }), red: plastic(0x8f2023, 0.42, { grain: 0.03 }), oxblood: metal(0x7c1a2b, 0.32, { bare: 0xc9a9ac, grain: 0.03 }, 0.8),
  polymer: plastic(0x26272b, 0.6), stipple: plastic(0x222327, 0.78, { grain: 0.75, scale: 24, chip: 0.3 }), grey: plastic(0x53575d, 0.6), tan: plastic(0x8d7a5e, 0.66), white: plastic(0xe9e6e2, 0.4, { grain: 0.03, chip: 0.2 }), pink: plastic(0xf0b6c8, 0.38, { grain: 0.03, chip: 0.2 }), mint: plastic(0xb4dccb, 0.38, { grain: 0.03, chip: 0.2 }), rubber: plastic(0x17181a, 0.9, { grain: 0.3, chip: 0.1 }),
  walnut: wood(0x8a5a36, 0xc49a6c), cherry: wood(0x85472a, 0xd09a70), rosewood: wood(0x66331f, 0xa86a4e), ebony: wood(0x4c3a30, 0x86705e),
  hole: () => new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 1 }), dot: () => new THREE.MeshBasicMaterial({ color: 0xf4f4ee }), night: () => new THREE.MeshBasicMaterial({ color: 0x9dffb8 }), glow: () => new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
  etch: () => new THREE.MeshStandardMaterial({ map: once('stamps', stamps), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.5, metalness: 0.3, vertexColors: true }),
  smoke: () => new THREE.MeshStandardMaterial({ color: 0xe6c9d6, transparent: true, opacity: 0.38, roughness: 0.12, depthWrite: false }), glass: () => new THREE.MeshStandardMaterial({ color: 0x6d8fa8, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2, depthWrite: false }),
};

export class Kit { // collects solids and joins them, one mesh for each moving part and material
  constructor() { this.bins = new Map(); this.at = 'body'; }
  put(mat, geo, edge = false, tint = null) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = this.at + '|' + mat; let bin = this.bins.get(key); if (!bin) this.bins.set(key, bin = { pos: [], nor: [], uv: [], col: [], wear: [] });
    const faces = [], corner = new Map(), id = (i) => `${Math.round(p.getX(i) * 2e5)},${Math.round(p.getY(i) * 2e5)},${Math.round(p.getZ(i) * 2e5)}`, T = tint ? new THREE.Color(tint) : null;
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const f = b.sub(a).cross(c.sub(a)).clone(); faces.push(f); for (let k = 0; k < 3; k++) { const s = id(i + k); corner.has(s) ? corner.get(s).push(f) : corner.set(s, [f]); } }
    for (let i = 0; i < n; i++) { // smooth across gentle bends, crisp at hard edges
      const f = faces[Math.floor(i / 3)]; if (f.lengthSq() < 1e-22) continue; // slivers with no area
      const u = f.clone().normalize(), m = new THREE.Vector3(); for (const o of corner.get(id(i))) if (o.lengthSq() > 0 && u.dot(a.copy(o).normalize()) > 0.77) m.add(o); m.normalize();
      const big = Math.max(Math.abs(u.x), Math.abs(u.y), Math.abs(u.z)), wear = edge === 'turn' ? (Math.abs(u.z) > 0.3 && Math.abs(u.z) < 0.97 ? 0.8 : 0) : edge && big < 0.985 && Math.abs(u.x) > 0.2 && Math.abs(u.x) < 0.97 ? edge : 0;
      bin.pos.push(p.getX(i), p.getY(i), p.getZ(i)); bin.nor.push(m.x, m.y, m.z); if (tint) { bin.uv.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i)); bin.col.push(T.r, T.g, T.b); } else { bin.uv.push(-p.getZ(i) + p.getX(i) * 0.7, p.getY(i) + p.getX(i) * 0.7); bin.col.push(1, 1, 1); } bin.wear.push(wear);
    }
    return this;
  }
  // A side profile with softened corners, as thick as `width`. Holes go right through.
  side(mat, pts, width, { x = 0, bevel = 0.0012, round = 0.0015, holes = [], turn = null } = {}) {
    const mm = (P) => P.map(([f, y, q]) => (q === undefined ? [f * 1000, y * 1000] : [f * 1000, y * 1000, q * 1000])), trace = (P0, r0, path, bev = 0) => { // a rounded corner has to be wider than the edge that will be cut on it, or it stays sharp
      const P = mm(P0), n = P.length, way = Math.sign(P.reduce((s, p, i) => s + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0));
      for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), most = Math.min(la, lc) * 0.48, u = [(b[0] - a[0]) / la, (b[1] - a[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc], cross = (u[0] * v[1] - u[1] * v[0]) * way, half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2; let q = Math.min(b[2] ?? r0 * 1000, most);
        if (bev && cross > 0 && q > 0) { const need = bev * 1.08 * Math.sin(half) / Math.cos(half) ** 2; if (q < need) q = most >= need && q > need * 0.4 ? need : 0; }
        if (q < 0.01) { i ? path.lineTo(b[0], b[1]) : path.moveTo(b[0], b[1]); continue; } const s = [b[0] - u[0] * q, b[1] - u[1] * q], e = [b[0] + v[0] * q, b[1] + v[1] * q]; i ? path.lineTo(...s) : path.moveTo(...s); path.quadraticCurveTo(b[0], b[1], ...e); } path.closePath(); return path; };
    const div = round < 0.001 ? 2 : 4, seg = bevel >= 0.006 ? 4 : bevel >= 0.0028 ? 2 : 1, loops = [[trace(pts, round, new THREE.Shape(), bevel * 1000), bevel * 1000, seg], ...holes.map((h) => [trace(h, 0.004, new THREE.Path()), Math.min(bevel, 0.0009) * 1000, 1])].map(([path, bev, n], hole) => {
      let P = path.getPoints(div); P = P.filter((p, i) => p.distanceTo(P[(i + 1) % P.length]) > 0.004); if (THREE.ShapeUtils.isClockWise(P) !== hole > 0) P.reverse(); // the outside runs one way, openings the other, so "inwards" is always to the left
      const N = P.map((p, i) => { const q = P[(i + P.length - 1) % P.length], r = P[(i + 1) % P.length], a = p.clone().sub(q).normalize(), b = r.clone().sub(p).normalize(), m = new THREE.Vector2(-a.y - b.y, a.x + b.x), l = m.length(); if (l < 1e-4) return new THREE.Vector2(-a.y, a.x); m.divideScalar(l); return m.multiplyScalar(Math.min(1.42, 1 / Math.max(0.2, m.x * -a.y + m.y * a.x))); });
      const ring = (inset) => P.map((p, i) => p.clone().addScaledVector(N[i], inset)); return { rings: Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI / 2; return [ring(bev * (1 - Math.sin(a))), bev * (1 - Math.cos(a))]; }), n };
    });
    // The two faces, then a strip round every edge. The first ring of each loop lies in the face, the last one on the flank.
    const half = width * 500, out = [], tri = (a, b, c) => out.push(...a, ...b, ...c), faces = loops.map((l) => l.rings[0][0]), flat = faces.flat(), T = THREE.ShapeUtils.triangulateShape(faces[0].slice(), faces.slice(1).map((h) => h.slice())), v = (p, z) => [p.x, p.y, z];
    for (const [i, j, l] of T) { const [a, b, c] = [flat[i], flat[j], flat[l]], ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0, [q, r] = ccw ? [b, c] : [c, b]; tri(v(a, half), v(q, half), v(r, half)); tri(v(a, -half), v(r, -half), v(q, -half)); }
    for (const { rings } of loops) { const all = [...rings.map(([p, d]) => [p, half - d]), ...rings.slice().reverse().map(([p, d]) => [p, d - half])]; for (let k = 0; k + 1 < all.length; k++) { const [A, za] = all[k], [B, zb] = all[k + 1]; if (Math.abs(za - zb) < 1e-6) continue; for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length; tri(v(A[i], za), v(B[i], zb), v(B[j], zb)); tri(v(A[i], za), v(B[j], zb), v(A[j], za)); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.map((x) => x / 1000), 3)); g.rotateY(Math.PI / 2); if (turn) turn(g); g.translate(x, 0, 0); return this.put(mat, g, Math.min(1, 0.45 + 0.0022 / bevel)); // broad curves rub less than crisp edges
  }
  sides(mat, pts, width, x, o = {}) { return this.side(mat, pts, width, { ...o, x }).side(mat, pts, width, { ...o, x: -x }); } // the same piece on both flanks
  box(mat, f0, f1, y0, y1, width, x = 0, tilt = 0) { const g = new THREE.BoxGeometry(width, y1 - y0, f1 - f0); if (tilt) g.rotateX(tilt); g.translate(x, (y0 + y1) / 2, -(f0 + f1) / 2); return this.put(mat, g); }
  pair(mat, f0, f1, y0, y1, width, x) { return this.box(mat, f0, f1, y0, y1, width, x).box(mat, f0, f1, y0, y1, width, -x); }
  tube(mat, f0, f1, y, r, { x = 0, r2 = r, seg = 20, open = false } = {}) { const g = new THREE.CylinderGeometry(r2, r, f1 - f0, seg, 1, open); g.rotateX(-Math.PI / 2); g.translate(x, y, -(f0 + f1) / 2); return this.put(mat, g); }
  turned(mat, rows, y, { x = 0, seg = 20 } = {}) { const g = new THREE.LatheGeometry(rows.map(([f, r]) => new THREE.Vector2(r, f)), seg); g.rotateX(-Math.PI / 2); g.translate(x, y, 0); return this.put(mat, g, 'turn'); }
  barrel(mat, rows, y, r, { x = 0, seg = 24, deep = 0.024 } = {}) { const f = rows[rows.length - 1][0]; this.turned(mat, [...rows, [f, r + 0.0006], [f - 0.0008, r], [f - deep, r]], y, { x, seg }); return this.tube('hole', f - deep - 0.001, f - deep + 0.0006, y, r * 1.01, { x, seg: 14 }); } // a real hollow at the end
  bore(y, f, r, x = 0) { return this.tube('hole', f - 0.02, f + 0.0004, y, r, { x, seg: 14 }); }
  pin(mat, f, y, r, width) { const g = new THREE.CylinderGeometry(r, r, width, 14); g.rotateZ(Math.PI / 2); g.translate(0, y, -f); return this.put(mat, g); }
  across(mat, rows, f, y, { seg = 20, x = 0 } = {}) { const g = new THREE.LatheGeometry(rows.map(([d, r]) => new THREE.Vector2(r, d)), seg); g.rotateZ(-Math.PI / 2); g.translate(x, y, -f); return this.put(mat, g, false); } // turned about an axis that runs left to right
  screw(mat, f, y, r, x, slot = 0.4) { // a domed head with a slot, standing on the face at `x`
    const s = Math.sign(x), rows = [[0, r], [0.0006, r], [0.0011, r * 0.72], [0.0012, 0.00001]].map(([d, q]) => new THREE.Vector2(q, d)), g = new THREE.LatheGeometry(rows, 16); g.rotateZ(-s * Math.PI / 2); g.translate(x, y, -f); this.put(mat, g);
    const b = new THREE.BoxGeometry(0.0006, r * 0.26, r * 1.7); b.rotateX(slot); b.translate(x + s * 0.001, y, -f); return this.put('hole', b);
  }
  screws(mat, list, r, x) { list.forEach(([f, y], i) => { this.screw(mat, f, y, r, x, i * 1.3 + 0.4); this.screw(mat, f, y, r, -x, i * 0.9 - 0.5); }); return this; }
  stamp(what, f, y, h, x, tint = 0xc9ccd0) { // engraving centred at f, y, h tall, on the side that x is on
    const i = STAMPS.indexOf(what), w = h * CELL[0] / CELL[1], g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, u0 = (i % 2) * 0.5, v0 = 1 - (Math.floor(i / 2) + 1) * 96 / 2048; for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v0 + uv.getY(k) * 96 / 2048); g.rotateY(Math.sign(x) * Math.PI / 2); g.translate(x + Math.sign(x) * 0.00015, y, -f); return this.put('etch', g, false, tint);
  }
  plate(kind, f, y, w, h, x, lean = 0, tint = 0xffffff) { // the larger pictures: 'check' (cut checkering) or 'scroll' (scrollwork)
    const [u0, v0, u1, v1] = kind === 'check' ? [8, 1296, 504, 2040] : [522, 1314, 1014, 1646], g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (u0 + uv.getX(k) * (u1 - u0)) / 1024, 1 - (v1 - uv.getY(k) * (v1 - v0)) / 2048); g.rotateY(Math.sign(x) * Math.PI / 2); g.rotateX(-lean); g.translate(x + Math.sign(x) * 0.0002, y, -f); return this.put('etch', g, false, tint);
  }
  ring(mat, f, y, R, r, x = 0, axis = 'x') { const g = new THREE.TorusGeometry(R, r, 8, 20); if (axis === 'x') g.rotateY(Math.PI / 2); g.translate(x, y, -f); return this.put(mat, g); }
  on(part) { this.at = part; return this; }
  build() {
    const parts = {};
    for (const [key, b] of this.bins) { const [part, mat] = key.split('|'), g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['color', b.col, 3], ['wear', b.wear, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); (parts[part] ??= []).push([g, once('mat' + mat, MATS[mat]), mat]); }
    return parts;
  }
}

// ---- Shared pieces. Every weapon keeps the same grip, so the hand always fits. ----
export const GRIP = [[-0.013, 0.036], [0.027, 0.036], [0.023, 0.014, 0.01], [0.0145, -0.02, 0.02], [0.007, -0.064], [-0.036, -0.064], [-0.029, -0.03, 0.03], [-0.0235, 0.004, 0.02], [-0.03, 0.026, 0.008], [-0.03, 0.036]];
const PANEL = [[0.0165, 0.012, 0.006], [0.0095, -0.02, 0.01], [0.0025, -0.055, 0.005], [-0.0315, -0.055, 0.005], [-0.0255, -0.028, 0.02], [-0.02, 0.006, 0.01], [-0.0215, 0.014, 0.005]];
export function handle(k, mat, { base = mat, long = 0, panel = 'stipple', width = 0.0275 } = {}) {
  k.side(mat, GRIP, width, { bevel: 0.0062, round: 0.004 }); if (panel) k.sides(panel, PANEL, 0.002, width / 2 - 0.0004, { bevel: 0.0008, round: 0.004 });
  for (let i = 0; i < 9; i++) k.box(mat, 0.0125 - i * 0.00098, 0.0172 - i * 0.00098, -0.0105 - i * 0.0056, -0.0082 - i * 0.0056, 0.0155); // front strap ridges
  k.pin('steel', -0.0215, 0.021, 0.0016, width + 0.0003);
  if (long) { k.on('mag').side('black', [[0.003, -0.06], [-0.0045 - long * 0.03, -0.066 - long], [-0.038 - long * 0.03, -0.064 - long], [-0.031, -0.06]], 0.02, { bevel: 0.002 }); k.sides('black', [[-0.008, -0.066], [-0.014 - long * 0.03, -0.06 - long], [-0.017 - long * 0.03, -0.06 - long], [-0.011, -0.066]], 0.0008, 0.0102, { bevel: 0.0003, round: 0 }); for (let i = 0; i < 6; i++) k.pair('hole', -0.0275 - i * 0.0014, -0.0245 - i * 0.0014, -0.0745 - i * long * 0.15, -0.0715 - i * long * 0.15, 0.0004, 0.01).pair('brass', -0.0268 - i * 0.0014, -0.0252 - i * 0.0014, -0.0738 - i * long * 0.15, -0.0722 - i * long * 0.15, 0.0005, 0.0101); }
  k.on('mag').side(base, [[0.0105 - long * 0.12, -0.0635 - long], [0.0085 - long * 0.12, -0.0735 - long, 0.003], [-0.0395 - long * 0.12, -0.0715 - long, 0.003], [-0.0385 - long * 0.12, -0.063 - long]], width + 0.0012, { bevel: 0.0022 }).box('hole', -0.0385 - long * 0.12, 0.01 - long * 0.12, -0.0668 - long, -0.0662 - long, width + 0.0014).on('body');
}
export function guard(k, mat, { front = 0.076, top = 0.036, low = 0.002, width = 0.0125, metal: tm = 'steel', blade = false } = {}) { // trigger guard and trigger
  k.side(mat, [[0.016, top], [front, top], [front, low + 0.012, 0.008], [front - 0.01, low, 0.008], [0.026, low - 0.002, 0.008], [0.016, 0.006]], width, { bevel: 0.0022, holes: [[[0.0235, top - 0.0035], [front - 0.0045, top - 0.0035], [front - 0.0045, low + 0.0125, 0.007], [front - 0.0125, low + 0.0045, 0.007], [0.0285, low + 0.0035, 0.007]]] });
  k.on('trigger').side(tm, [[0.035, 0.037], [0.0435, 0.037], [0.0438, 0.028, 0.006], [0.0418, 0.0195, 0.008], [0.0462, 0.0105, 0.004], [0.0432, 0.0092], [0.0372, 0.018, 0.008], [0.0372, 0.028, 0.006]], 0.0068, { bevel: 0.0014, round: 0.002 }); if (blade) k.side('polymer', [[0.0436, 0.03], [0.045, 0.029], [0.0436, 0.02, 0.005], [0.0462, 0.0135], [0.0448, 0.013], [0.042, 0.0195, 0.005]], 0.0026, { bevel: 0.0005, round: 0.001 }); k.on('body');
}
// Raised ribs a hand can hold, leaning by `lean`.
export function ribs(k, mat, f0, n, step, y0, y1, width, { lean = 0, fat = 0.55, high = 0.0007 } = {}) { for (let i = 0; i < n; i++) { const f = f0 + i * step, w = step * fat; k.side(mat, [[f, y0], [f + w, y0], [f + w + lean, y1], [f + lean, y1]], width + high * 2, { bevel: high * 0.7, round: 0 }); } k.pair('hole', f0 + Math.min(0, lean), f0 + n * step - step * (1 - fat) + Math.max(0, lean), y0 + 0.0006, y1 - 0.0006, 0.0002, width / 2); }
export function sights(k, y, back, front, { night = 'dot' } = {}) {
  k.side('black', [[back, y - 0.001], [back + 0.0115, y - 0.001], [back + 0.009, y + 0.0028, 0.002], [back + 0.001, y + 0.003]], 0.0215, { bevel: 0.0008 }); k.sides('black', [[back + 0.0005, y], [back + 0.0095, y], [back + 0.0072, y + 0.0068, 0.0012], [back + 0.0012, y + 0.0068]], 0.0072, 0.0066, { bevel: 0.0006 });
  k.side('black', [[front - 0.0125, y - 0.001], [front, y - 0.001], [front - 0.001, y + 0.0068, 0.001], [front - 0.0055, y + 0.007, 0.001]], 0.0036, { bevel: 0.0005 }); const disc = (f, h, x) => { const g = new THREE.CircleGeometry(0.0011, 12); g.translate(x, h, -f); k.put(night, g); }; for (const x of [-0.0066, 0.0066]) disc(back + 0.0006, y + 0.0043, x); disc(front - 0.0088, y + 0.0046, 0);
}
export function rail(k, mat, f0, f1, y, up = 1, width = 0.021) { const Y = (a) => y + up * a; k.box(mat, f0, f1, Math.min(Y(0), Y(0.0032)), Math.max(Y(0), Y(0.0032)), width * 0.74); const n = Math.max(1, Math.floor((f1 - f0 + 0.0048) / 0.01)), rest = (f1 - f0 - (n * 0.01 - 0.0048)) / 2; for (let i = 0; i < n; i++) { const f = f0 + rest + i * 0.01, g = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.37, 0.0030], [0.37, 0.0030], [0.5, 0.0052], [0.4, 0.0074], [-0.4, 0.0074], [-0.5, 0.0052]].map(([a, b]) => new THREE.Vector2(a * width, b * up)).slice()), { depth: 0.0052, bevelEnabled: false }); g.translate(0, y, -f - 0.0052); k.put(mat, g, true); } }
export function lamp(k, spec, f0) { // the light and laser box under a barrel
  const [, y, z] = spec.laser, f1 = -z; k.side('black', [[f0, y - 0.0075, 0.002], [f1 - 0.006, y - 0.0075], [f1 - 0.001, y - 0.004], [f1 - 0.001, y + 0.006], [f0 + 0.004, y + 0.0085], [f0, y + 0.005]], 0.0185, { bevel: 0.0028 }); k.turned('black', [[f1 - 0.012, 0.0072], [f1 - 0.0005, 0.0076], [f1 + 0.0006, 0.0068], [f1 + 0.0006, 0.0055], [f1 - 0.004, 0.005]], y, { seg: 22 }); k.tube('hole', f1 - 0.005, f1 - 0.0036, y, 0.0052); k.tube('glow', f1 - 0.004, f1 - 0.002, y, 0.0019); k.pair('worn', f0 + 0.005, f0 + 0.012, y - 0.0022, y + 0.0022, 0.0014, 0.0094); k.screws('steel', [[f0 + 0.02, y]], 0.0022, 0.0092); for (let i = 0; i < 4; i++) k.pair('hole', f1 - 0.017 + i * 0.0026, f1 - 0.0158 + i * 0.0026, y - 0.005, y + 0.005, 0.0003, 0.0093);
}
// An open window with a red dot floating in it, 0.0217 above its base.
export function dotSight(k, f, y) {
  k.side('black', [[f - 0.02, y, 0.001], [f + 0.021, y, 0.001], [f + 0.021, y + 0.0055], [f + 0.018, y + 0.0095, 0.003], [f - 0.018, y + 0.0075, 0.003], [f - 0.02, y + 0.004]], 0.024, { bevel: 0.0018 }); k.box('black', f + 0.001, f + 0.0175, y + 0.006, y + 0.0112, 0.028);
  k.sides('black', [[f - 0.001, y + 0.0085], [f + 0.0175, y + 0.0085], [f + 0.016, y + 0.0362, 0.003], [f + 0.0032, y + 0.0362, 0.003]], 0.0028, 0.0126, { bevel: 0.0009 }); k.box('black', f + 0.0034, f + 0.0158, y + 0.0334, y + 0.0364, 0.0262); k.box('glass', f + 0.009, f + 0.0094, y + 0.0108, y + 0.0334, 0.0226); k.box('glow', f + 0.0086, f + 0.0088, y + 0.021, y + 0.0224, 0.0014);
  k.across('black', [[0.0118, 0.0001], [0.0118, 0.0052], [0.0148, 0.0052], [0.0155, 0.0044], [0.0155, 0.0001]], f - 0.0075, y + 0.0042); k.screw('steel', f + 0.008, y + 0.0035, 0.0024, 0.0121, 0.9); k.screw('steel', f + 0.008, y + 0.0035, 0.0024, -0.0121, 0.2); k.screw('steel', f - 0.013, y + 0.0035, 0.0016, -0.0121, 1.2);
}
// A receiver with a real opening on its right side: a wall on the left, dark inside, and a bolt that slides back to show the chamber.
export function works(k, mat, pts, width, [f0, f1, y0, y1], { bevel = 0.0028, bolt = 'worn', round = 0.002, wall = 0.004, holes = [], deep = 0.0022, r = 0.002 } = {}) {
  k.side(mat, pts, width, { bevel, round, holes: [[[f0, y0, r], [f1, y0, r], [f1, y1, r], [f0, y1, r]], ...holes] }); const lx = -(width / 2 - wall / 2 - bevel * 0.2); k.box(mat, f0 - 0.001, f1 + 0.001, y0 - 0.001, y1 + 0.001, wall, lx); k.box('hole', f0 - 0.0005, f1 + 0.0005, y0 - 0.0005, y1 + 0.0005, 0.0006, lx + wall / 2 + 0.0004);
  const was = k.at, w = width - wall - deep - bevel * 0.2, bx = (width / 2 - deep) - w / 2, h = y1 - y0; k.on('slide').side(bolt, [[f0 - 0.012, y0 + 0.0004], [f1 - 0.0016, y0 + 0.0004], [f1 - 0.0016, y1 - 0.0004], [f0 - 0.012, y1 - 0.0004]], w, { x: bx, bevel: 0.0011, round: 0 }); k.box('hole', f0 + 0.004, f1 - 0.006, y0 + h * 0.16, y0 + h * 0.2, 0.0004, width / 2 - deep); k.box('steel', f1 - 0.017, f1 - 0.0022, y0 + h * 0.42, y0 + h * 0.66, 0.0008, width / 2 - deep + 0.0002); k.pin('hole', f1 - 0.0135, y0 + h * 0.54, 0.0008, (width / 2 - deep + 0.0007) * 2); k.on(was);
}
// A pistol slide with a cut-out over the chamber. The barrel sits still inside it.
export function slide(k, mat, { f0 = -0.0315, f1 = 0.158, y0 = 0.0505, y1 = 0.0785, width = 0.0258, port = [0.03, 0.066], nose = 0.006, bevel = 0.0026, hood = 'worn', floor = 0.0675 } = {}) {
  k.on('slide').side(mat, [[f0, y0, 0.001], [f1, y0, 0.001], [f1, y1 - nose, 0.003], [f1 - nose, y1, 0.003], [port[1], y1, 0], [port[1], floor, 0.001], [port[0], floor, 0.001], [port[0], y1, 0], [f0 + 0.005, y1, 0.003], [f0, y1 - 0.005, 0.003]], width, { bevel }); k.side(mat, [[port[0] - 0.001, floor - 0.001, 0], [port[1] + 0.001, floor - 0.001, 0], [port[1] + 0.001, y1, 0], [port[0] - 0.001, y1, 0]], 0.0042, { x: -(width / 2 - 0.0021 - 0.0003), bevel: 0.001 });
  k.box('steel', port[0] - 0.013, port[0] + 0.0004, floor + 0.0012, floor + 0.0042, 0.0014, width / 2 + 0.0001); // extractor
  k.on('body').side(hood, [[port[0] + 0.0012, floor - 0.004], [port[1] - 0.0008, floor - 0.004], [port[1] - 0.0008, y1 - 0.0004, 0.001], [port[0] + 0.0012, y1 - 0.0004, 0.001]], width - 0.0088, { x: 0.0016, bevel: 0.0014 });
}
