// Every weapon's model, built from bevelled side profiles and turned barrels. Original designs, no real maker's marks.
// Points are given as [forward, up] in metres: the grip is the origin and the barrel runs forward, down -Z.
import * as THREE from 'three';
import { GUNS } from './guns.js';
import { rng } from './textures.js';

export const MUZZLE = new THREE.Vector3(...GUNS.goldie.muzzle), LASER = new THREE.Vector3(...GUNS.goldie.laser);

const made = {};
function woodMap() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = rng(6); g.fillStyle = '#b9b0a6'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 170; i++) { const y = r() * 256, k = r(); g.strokeStyle = k > 0.4 ? `rgba(60,30,16,${0.08 + r() * 0.3})` : `rgba(255,236,210,${0.1 + r() * 0.2})`; g.lineWidth = 0.6 + r() * 3; g.beginPath(); g.moveTo(-5, y); g.bezierCurveTo(150, y + (r() - 0.5) * 26, 340, y + (r() - 0.5) * 26, 517, y); g.stroke(); }
  for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(40,18,8,.35)'; g.fillRect(r() * 512, r() * 256, 4 + r() * 12, 0.8); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(7, 14); t.anisotropy = 4; return t;
}
function scuffs(stipple) { // roughness: fingerprints and fine scratches, or moulded grip texture
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rng(stipple ? 9 : 4); g.fillStyle = stipple ? '#c0c0c0' : '#b4b4b4'; g.fillRect(0, 0, 256, 256);
  if (stipple) for (let i = 0; i < 5200; i++) { const v = r() > 0.5 ? 255 : 90; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  else { for (let i = 0; i < 26; i++) { const x = r() * 256, y = r() * 256, q = g.createRadialGradient(x, y, 0, x, y, 20 + r() * 50); q.addColorStop(0, `rgba(255,255,255,${0.1 + r() * 0.25})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); } for (let i = 0; i < 160; i++) { g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(40,40,40,.3)'; g.lineWidth = 0.5 + r(); const x = r() * 256, y = r() * 256, a = (r() - 0.5) * 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 50 * r(), y + Math.sin(a) * 50 * r()); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(12, 12); return t;
}
const once = (k, f) => made[k] ??= f();
const metal = (color, roughness, metalness = 1) => () => new THREE.MeshStandardMaterial({ color, roughness: roughness * 1.4, metalness, vertexColors: true, roughnessMap: once('scuffs', () => scuffs(false)) });
const plastic = (color, roughness = 0.62) => () => new THREE.MeshStandardMaterial({ color, roughness: roughness * 1.3, vertexColors: true, roughnessMap: once('stipple', () => scuffs(true)) });
const wood = (color) => () => new THREE.MeshStandardMaterial({ color, map: once('wood', woodMap), roughness: 0.42, vertexColors: true });
const MATS = {
  steel: metal(0x34373c, 0.38), black: metal(0x1d1f22, 0.46, 0.85), worn: metal(0x74777c, 0.36), chrome: metal(0xdadde1, 0.12), gold: metal(0xdcab4e, 0.2), brass: metal(0xc79a4c, 0.3), red: plastic(0x8a1f22, 0.4), oxblood: metal(0x6b1424, 0.32, 0.8),
  polymer: plastic(0x1a1b1e), grey: plastic(0x4a4e54), white: plastic(0xe9e6e2, 0.42), pink: plastic(0xf0b6c8, 0.42), mint: plastic(0xb4dccb, 0.42), rubber: plastic(0x0f1012, 0.85), walnut: wood(0x9a5a33), cherry: wood(0xa8482a), rosewood: wood(0x6b2c20),
  hole: () => new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 1 }), dot: () => new THREE.MeshBasicMaterial({ color: 0xf4f4ee }), glow: () => new THREE.MeshBasicMaterial({ color: 0xff3a2a }),
  smoke: () => new THREE.MeshStandardMaterial({ color: 0xe6c9d6, transparent: true, opacity: 0.45, roughness: 0.15, depthWrite: false }), glass: () => new THREE.MeshStandardMaterial({ color: 0x6d8fa8, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2, depthWrite: false }),
};

class Kit { // collects solids and joins them, one mesh for each moving part and material
  constructor() { this.bins = new Map(); this.at = 'body'; }
  put(mat, geo, edge = false) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = p.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = this.at + '|' + mat; let bin = this.bins.get(key); if (!bin) this.bins.set(key, bin = { pos: [], nor: [], uv: [], col: [] });
    const faces = [], corner = new Map(), id = (i) => `${Math.round(p.getX(i) * 2e5)},${Math.round(p.getY(i) * 2e5)},${Math.round(p.getZ(i) * 2e5)}`;
    for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const f = b.sub(a).cross(c.sub(a)).clone(); faces.push(f); for (let k = 0; k < 3; k++) { const s = id(i + k); corner.has(s) ? corner.get(s).push(f) : corner.set(s, [f]); } }
    for (let i = 0; i < n; i++) { // smooth across gentle bends, crisp at hard edges
      const f = faces[Math.floor(i / 3)], u = f.clone().normalize(), m = new THREE.Vector3(); for (const o of corner.get(id(i))) if (o.lengthSq() > 0 && u.dot(a.copy(o).normalize()) > 0.77) m.add(o); m.normalize();
      const sharp = edge && Math.max(Math.abs(u.x), Math.abs(u.y), Math.abs(u.z)) < 0.985 && Math.abs(u.x) > 0.2, v = sharp ? 1.9 : 1;
      bin.pos.push(p.getX(i), p.getY(i), p.getZ(i)); bin.nor.push(m.x, m.y, m.z); bin.uv.push(-p.getZ(i) + p.getX(i) * 0.7, p.getY(i) + p.getX(i) * 0.7); bin.col.push(v, v, v);
    }
    return this;
  }
  // A side profile with softened corners, as thick as `width`.
  side(mat, pts, width, { x = 0, bevel = 0.0012, round = 0.0015, holes = [] } = {}) {
    const trace = (P, r, path) => { const n = P.length; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), q = b[2] ?? r, ta = Math.min(q, la * 0.48) / la, tc = Math.min(q, lc * 0.48) / lc, s = [b[0] + (a[0] - b[0]) * ta, b[1] + (a[1] - b[1]) * ta], e = [b[0] + (c[0] - b[0]) * tc, b[1] + (c[1] - b[1]) * tc]; i ? path.lineTo(...s) : path.moveTo(...s); path.quadraticCurveTo(b[0], b[1], ...e); } path.closePath(); return path; };
    const shape = trace(pts, round, new THREE.Shape()); for (const h of holes) shape.holes.push(trace(h, 0.004, new THREE.Path()));
    const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, -width / 2 + bevel); g.rotateY(Math.PI / 2); g.translate(x, 0, 0); return this.put(mat, g, true);
  }
  box(mat, f0, f1, y0, y1, width, x = 0, tilt = 0) { const g = new THREE.BoxGeometry(width, y1 - y0, f1 - f0); if (tilt) g.rotateX(tilt); g.translate(x, (y0 + y1) / 2, -(f0 + f1) / 2); return this.put(mat, g); }
  pair(mat, f0, f1, y0, y1, width, x) { return this.box(mat, f0, f1, y0, y1, width, x).box(mat, f0, f1, y0, y1, width, -x); }
  tube(mat, f0, f1, y, r, { x = 0, r2 = r, seg = 20, open = false } = {}) { const g = new THREE.CylinderGeometry(r2, r, f1 - f0, seg, 1, open); g.rotateX(-Math.PI / 2); g.translate(x, y, -(f0 + f1) / 2); return this.put(mat, g); }
  turned(mat, rows, y, { x = 0, seg = 20 } = {}) { const g = new THREE.LatheGeometry(rows.map(([f, r]) => new THREE.Vector2(r, f)), seg); g.rotateX(-Math.PI / 2); g.translate(x, y, 0); return this.put(mat, g); }
  bore(y, f, r, x = 0) { return this.tube('hole', f - 0.02, f + 0.0004, y, r, { x, seg: 14 }); }
  pin(mat, f, y, r, width) { const g = new THREE.CylinderGeometry(r, r, width, 12); g.rotateZ(Math.PI / 2); g.translate(0, y, -f); return this.put(mat, g); }
  on(part) { this.at = part; return this; }
  build() {
    const group = new THREE.Group(), parts = {};
    for (const [key, b] of this.bins) { const [part, mat] = key.split('|'), g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['color', b.col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); (parts[part] ??= []).push([g, once('mat' + mat, MATS[mat])]); }
    return parts;
  }
}

// Shared pieces. Every weapon keeps the same grip, so the hand always fits.
const GRIP = [[-0.013, 0.036], [0.027, 0.036], [0.023, 0.014, 0.01], [0.0145, -0.02, 0.02], [0.007, -0.064], [-0.036, -0.064], [-0.029, -0.03, 0.03], [-0.0235, 0.004, 0.02], [-0.03, 0.026, 0.008], [-0.03, 0.036]];
function handle(k, mat, { base = mat, long = 0, panel = null, width = 0.0275 } = {}) {
  k.side(mat, GRIP, width, { bevel: 0.0045, round: 0.004 });
  if (panel) k.side(panel, [[0.018, 0.008], [0.004, -0.056], [-0.032, -0.056], [-0.02, 0.008]], width + 0.0014, { bevel: 0.002, round: 0.005 });
  for (let i = 0; i < 3; i++) k.box(mat, 0.0125 - i * 0.0036, 0.0165 - i * 0.0036, -0.01 - i * 0.017, -0.006 - i * 0.017, 0.02);
  if (long) { k.on('mag').side('black', [[0.003, -0.06], [-0.0045, -0.066 - long], [-0.038, -0.064 - long], [-0.031, -0.06]], 0.02, { bevel: 0.002 }); for (let i = 0; i < 5; i++) k.box('brass', -0.026 - i * 0.0016, -0.021 - i * 0.0016, -0.075 - i * long * 0.17, -0.071 - i * long * 0.17, 0.0204); }
  k.on('mag').side(base, [[0.0095 - long * 0.12, -0.063 - long], [0.0075 - long * 0.12, -0.0735 - long], [-0.0395 - long * 0.12, -0.0715 - long], [-0.0385 - long * 0.12, -0.0625 - long]], width + 0.0015, { bevel: 0.002 }).on('body');
}
function guard(k, mat, { front = 0.076, top = 0.036, low = 0.002, width = 0.0125, metal = 'steel' } = {}) { // trigger guard and trigger
  k.side(mat, [[0.016, top], [front, top], [front, low + 0.012, 0.008], [front - 0.01, low, 0.008], [0.026, low - 0.002, 0.008], [0.016, 0.006]], width, { bevel: 0.0018, holes: [[[0.0235, top - 0.0035], [front - 0.0045, top - 0.0035], [front - 0.0045, low + 0.0125, 0.007], [front - 0.0125, low + 0.0045, 0.007], [0.0285, low + 0.0035, 0.007]]] });
  k.on('trigger').side(metal, [[0.0365, 0.036], [0.0435, 0.036], [0.0445, 0.024, 0.008], [0.0495, 0.011], [0.0465, 0.0095], [0.039, 0.02, 0.008]], 0.0065, { bevel: 0.0012 }).on('body');
}
function grooves(k, mat, f0, n, step, y0, y1, width) { for (let i = 0; i < n; i++) k.box(mat, f0 + i * step, f0 + i * step + step * 0.45, y0, y1, width, 0); }
function sights(k, y, back, front, width = 0.0255) { k.side('black', [[back, y], [back + 0.009, y], [back + 0.007, y + 0.0068], [back + 0.001, y + 0.0068]], 0.0075, { x: 0.0066, bevel: 0.0006 }); k.side('black', [[back, y], [back + 0.009, y], [back + 0.007, y + 0.0068], [back + 0.001, y + 0.0068]], 0.0075, { x: -0.0066, bevel: 0.0006 }); k.side('black', [[front - 0.01, y], [front, y], [front, y + 0.007], [front - 0.004, y + 0.007]], 0.0034, { bevel: 0.0005 }); for (const x of [-0.0066, 0.0066]) k.box('dot', back + 0.0005, back + 0.0012, y + 0.0032, y + 0.0054, 0.0022, x); k.box('dot', front - 0.0108, front - 0.0098, y + 0.0036, y + 0.0058, 0.0022); }
function rail(k, mat, f0, f1, y, up = 1, width = 0.021) { k.box(mat, f0, f1, Math.min(y, y + up * 0.003), Math.max(y, y + up * 0.003), width * 0.76); for (let f = f0; f < f1 - 0.004; f += 0.01) k.box(mat, f, f + 0.0052, Math.min(y + up * 0.003, y + up * 0.0075), Math.max(y + up * 0.003, y + up * 0.0075), width); }
function lamp(k, spec, f0) { const [, y, z] = spec.laser, f1 = -z; k.side('black', [[f0, y - 0.0075], [f1 - 0.004, y - 0.0075], [f1, y - 0.004], [f1, y + 0.006], [f0, y + 0.008]], 0.0185, { bevel: 0.0015 }); k.tube('hole', f1 - 0.002, f1 + 0.0006, y, 0.0048); k.tube('glow', f1 - 0.002, f1 + 0.0009, y, 0.0018); k.pair('worn', f0 + 0.004, f0 + 0.011, y - 0.0025, y + 0.0025, 0.0012, 0.0094); }
// An open window with a red dot floating in it, 0.0217 above its base.
function dotSight(k, f, y) { k.side('black', [[f - 0.018, y], [f + 0.02, y], [f + 0.018, y + 0.009], [f - 0.018, y + 0.007]], 0.024); k.box('black', f + 0.002, f + 0.017, y + 0.006, y + 0.0112, 0.028); k.pair('black', f + 0.0035, f + 0.0155, y + 0.0085, y + 0.0355, 0.0028, 0.0126); k.box('black', f + 0.0035, f + 0.0155, y + 0.0332, y + 0.0364, 0.028); k.box('glass', f + 0.009, f + 0.0094, y + 0.0108, y + 0.0334, 0.0226); k.box('glow', f + 0.0086, f + 0.0088, y + 0.021, y + 0.0224, 0.0014); }

const DESIGNS = {
  goldie(k, s) { // compact gold pistol
    k.on('slide').side('gold', [[-0.0315, 0.0505], [0.158, 0.0505], [0.158, 0.071, 0.004], [0.152, 0.0785, 0.004], [-0.026, 0.0785, 0.003], [-0.0315, 0.073]], 0.0258, { bevel: 0.0022 });
    grooves(k, 'hole', -0.026, 8, 0.0044, 0.054, 0.0745, 0.0262); grooves(k, 'hole', 0.118, 5, 0.0044, 0.054, 0.0745, 0.0262); k.box('chrome', 0.034, 0.066, 0.0685, 0.0789, 0.019, 0.0028); k.box('hole', 0.066, 0.0672, 0.0685, 0.079, 0.0198, 0.003); sights(k, 0.0782, -0.029, 0.152);
    k.on('body').tube('chrome', 0.12, 0.1645, 0.062, 0.0078).bore(0.062, 0.1645, 0.0052); k.tube('steel', 0.13, 0.1595, 0.0525, 0.0044);
    k.side('polymer', [[-0.034, 0.05], [0.15, 0.05], [0.15, 0.0385], [0.146, 0.0335], [0.076, 0.0335], [0.03, 0.03], [-0.014, 0.03], [-0.04, 0.044, 0.006]], 0.0245, { bevel: 0.0016 }); rail(k, 'polymer', 0.09, 0.146, 0.0345, -1, 0.02); guard(k, 'polymer', { metal: 'gold' }); handle(k, 'polymer', { base: 'gold', panel: 'rubber' });
    k.pair('steel', 0.03, 0.05, 0.0435, 0.0475, 0.002, 0.0126); k.pair('gold', 0.0275, 0.0335, 0.0225, 0.0285, 0.003, 0.0137); lamp(k, s, 0.092); k.move = 0.03;
  },
  deadweight(k, s) { // a slab-sided magnum
    k.on('slide').side('black', [[-0.036, 0.052], [0.062, 0.052], [0.062, 0.0915, 0.004], [-0.028, 0.0915, 0.006], [-0.036, 0.08]], 0.0305, { bevel: 0.003 }); grooves(k, 'hole', -0.031, 9, 0.0046, 0.056, 0.086, 0.0309); k.box('chrome', 0.024, 0.062, 0.078, 0.0919, 0.02, 0.004);
    k.on('body').side('black', [[0.063, 0.05], [0.214, 0.05], [0.214, 0.083, 0.006], [0.2, 0.0915, 0.006], [0.063, 0.0915]], 0.0275, { bevel: 0.006 }); k.box('steel', 0.066, 0.2, 0.0905, 0.0945, 0.012); for (let i = 0; i < 9; i++) k.box('hole', 0.076 + i * 0.0125, 0.081 + i * 0.0125, 0.0925, 0.0948, 0.0124); for (let i = 0; i < 3; i++) k.box('hole', 0.176 + i * 0.009, 0.1805 + i * 0.009, 0.078, 0.0917, 0.024);
    k.bore(0.07, 0.2146, 0.0068); k.tube('steel', 0.2135, 0.2148, 0.07, 0.0092); sights(k, 0.0915, -0.03, 0.208);
    k.side('black', [[-0.036, 0.0515], [0.2, 0.0515], [0.196, 0.0365], [0.076, 0.033], [0.03, 0.03], [-0.014, 0.03], [-0.046, 0.0485, 0.008]], 0.0285, { bevel: 0.002 }); guard(k, 'black', { front: 0.08, metal: 'worn' }); handle(k, 'black', { panel: 'rubber', width: 0.029 }); k.side('steel', [[-0.05, 0.062], [-0.038, 0.058], [-0.034, 0.074], [-0.046, 0.08, 0.004]], 0.008); k.pair('worn', -0.022, -0.004, 0.056, 0.0605, 0.0022, 0.0155); lamp(k, s, 0.12); k.move = 0.036;
  },
  stitch(k, s) { // machine pistol with a compensator and a long magazine
    k.on('slide').side('black', [[-0.0315, 0.0505], [0.15, 0.0505], [0.15, 0.0785], [-0.026, 0.0785, 0.003], [-0.0315, 0.073]], 0.0258, { bevel: 0.002 }); for (const f of [0.074, 0.096, 0.118]) k.side('oxblood', [[f, 0.056], [f + 0.015, 0.056], [f + 0.019, 0.074], [f + 0.004, 0.074]], 0.0263, { bevel: 0.0006 }); grooves(k, 'hole', -0.026, 8, 0.0044, 0.054, 0.0745, 0.0262); k.box('oxblood', 0.034, 0.066, 0.0685, 0.0789, 0.019, 0.0028); sights(k, 0.0782, -0.029, 0.146);
    k.on('body').side('oxblood', [[0.154, 0.046], [0.213, 0.046], [0.213, 0.0745, 0.004], [0.207, 0.0795], [0.154, 0.0795]], 0.0262, { bevel: 0.002 }); for (let i = 0; i < 3; i++) k.box('hole', 0.166 + i * 0.014, 0.174 + i * 0.014, 0.062, 0.0798, 0.017); k.bore(0.062, 0.2134, 0.0058);
    k.side('polymer', [[-0.034, 0.05], [0.15, 0.05], [0.15, 0.036], [0.076, 0.0335], [0.03, 0.03], [-0.014, 0.03], [-0.04, 0.044, 0.006]], 0.0245, { bevel: 0.0016 }); rail(k, 'polymer', 0.088, 0.144, 0.0355, -1, 0.02); guard(k, 'polymer', { metal: 'oxblood' }); handle(k, 'polymer', { base: 'oxblood', long: 0.075, panel: 'rubber' }); k.pair('worn', -0.024, -0.014, 0.058, 0.064, 0.003, 0.0135); lamp(k, s, 0.09); k.move = 0.03;
  },
  wheel(k) { // big chrome revolver
    k.side('chrome', [[-0.036, 0.062, 0.01], [-0.022, 0.0925, 0.008], [0.098, 0.0925], [0.098, 0.033], [0.026, 0.0315], [-0.012, 0.033], [-0.034, 0.045, 0.01]], 0.019, { bevel: 0.0022, holes: [[[0.028, 0.0855], [0.084, 0.0855], [0.084, 0.0375], [0.028, 0.0375]]] });
    k.on('drum').turned('chrome', [[0.0295, 0.004], [0.0295, 0.0205], [0.032, 0.0222], [0.079, 0.0222], [0.0825, 0.0198], [0.0825, 0.004]], 0, { seg: 36 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, b = a + 0.5236; k.tube('hole', 0.045, 0.0829, Math.sin(b) * 0.0215, 0.0052, { x: Math.cos(b) * 0.0215, seg: 12 }); k.tube('brass', 0.0275, 0.0297, Math.sin(a) * 0.0135, 0.0062, { x: Math.cos(a) * 0.0135, seg: 14 }); k.tube('hole', 0.0825, 0.0829, Math.sin(a) * 0.0135, 0.0052, { x: Math.cos(a) * 0.0135, seg: 14 }); }
    k.on('body').turned('chrome', [[0.096, 0.0115], [0.25, 0.0112], [0.2605, 0.0105], [0.262, 0.0085], [0.262, 0.005]], 0.079, { seg: 24 }).bore(0.079, 0.2621, 0.0056); k.side('chrome', [[0.096, 0.056], [0.19, 0.056], [0.236, 0.061, 0.01], [0.244, 0.074], [0.096, 0.076]], 0.0145, { bevel: 0.0025 }); k.box('chrome', 0.094, 0.255, 0.0905, 0.0945, 0.0088); for (let i = 0; i < 6; i++) k.box('hole', 0.112 + i * 0.022, 0.124 + i * 0.022, 0.0885, 0.0918, 0.0092);
    k.side('black', [[0.235, 0.0945], [0.255, 0.0945], [0.25, 0.1035], [0.246, 0.1035]], 0.0034, { bevel: 0.0005 }); k.box('red', 0.2375, 0.2415, 0.0985, 0.1015, 0.0036); k.box('black', -0.016, -0.01, 0.0925, 0.0985, 0.013); k.box('hole', -0.0165, -0.0095, 0.0955, 0.099, 0.0032);
    k.on('hammer').side('chrome', [[-0.03, 0.07], [-0.018, 0.07], [-0.017, 0.09], [-0.03, 0.098], [-0.049, 0.0975, 0.003], [-0.046, 0.0915], [-0.034, 0.086]], 0.008).on('body'); guard(k, 'chrome', { front: 0.074, top: 0.036, metal: 'chrome', width: 0.011 }); k.side('chrome', [[-0.03, 0.05], [0.02, 0.036], [0.012, -0.055], [-0.03, -0.055]], 0.012);
    k.side('rosewood', [[-0.026, 0.034, 0.012], [0.02, 0.03, 0.012], [0.018, 0.008, 0.01], [0.012, -0.02, 0.02], [0.016, -0.062, 0.012], [-0.038, -0.067, 0.012], [-0.031, -0.03, 0.03], [-0.024, 0.006, 0.02]], 0.0285, { bevel: 0.006, round: 0.008 }); k.pin('gold', -0.004, -0.006, 0.005, 0.0295); k.pair('chrome', 0.004, 0.02, 0.0455, 0.054, 0.003, 0.0105); k.spin = 1;
  },
  pump(k) { // short pump shotgun with a pistol grip
    k.tube('black', 0.1, 0.558, 0.062, 0.0108).bore(0.062, 0.5583, 0.0092); k.tube('black', 0.1, 0.5, 0.0345, 0.0122).tube('worn', 0.5, 0.514, 0.0345, 0.0135); k.box('black', 0.47, 0.487, 0.03, 0.066, 0.016); k.box('black', 0.11, 0.545, 0.0735, 0.0762, 0.0068); for (let i = 0; i < 17; i++) k.box('black', 0.12 + i * 0.025, 0.124 + i * 0.025, 0.07, 0.074, 0.0055); k.tube('brass', 0.535, 0.541, 0.079, 0.0026);
    k.side('steel', [[-0.082, 0.046, 0.012], [-0.074, 0.0785, 0.012], [0.112, 0.0785], [0.112, 0.022], [0.02, 0.022], [-0.03, 0.0265]], 0.034, { bevel: 0.0035 }); k.box('hole', 0.038, 0.098, 0.05, 0.0705, 0.0345, 0.0004); k.box('worn', 0.041, 0.095, 0.052, 0.0685, 0.0335, 0.0011); k.box('hole', 0.02, 0.108, 0.0215, 0.03, 0.02); k.box('worn', -0.066, -0.052, 0.078, 0.0805, 0.009);
    k.box('rubber', 0.0, 0.1, 0.034, 0.058, 0.004, -0.0185); for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(0.0102, 0.0102, 0.05, 14); g.translate(-0.0295, 0.056, -0.012 - i * 0.0205); k.put('red', g); const b = new THREE.CylinderGeometry(0.0106, 0.0108, 0.013, 14); b.translate(-0.0295, 0.028, -0.012 - i * 0.0205); k.put('brass', b); }
    k.on('pump').turned('walnut', [[0.262, 0.0135], [0.264, 0.0215], [0.275, 0.0235], [0.42, 0.0235], [0.432, 0.0215], [0.434, 0.0135]], 0.0335, { seg: 24 }); for (let i = 0; i < 11; i++) k.turned('hole', [[0.28 + i * 0.0125, 0.0237], [0.2825 + i * 0.0125, 0.02385], [0.285 + i * 0.0125, 0.0237]], 0.0335, { seg: 24 }); k.pair('steel', 0.1, 0.27, 0.031, 0.036, 0.0025, 0.0145);
    k.on('body'); guard(k, 'black', { front: 0.078, top: 0.026, low: -0.006 }); k.side('walnut', [...GRIP.slice(1, 4), [0.012, -0.05, 0.014], [0.002, -0.072, 0.012], [-0.04, -0.07, 0.014], [-0.032, -0.03, 0.03], [-0.026, 0.002, 0.02], [-0.05, 0.03, 0.014], [-0.03, 0.036]], 0.0295, { bevel: 0.006, round: 0.006 }); k.pin('worn', -0.01, -0.03, 0.004, 0.03); k.side('black', [[0.42, 0.022], [0.5, 0.022], [0.504, 0.0365], [0.42, 0.0365]], 0.021); k.tube('glow', 0.499, 0.5046, 0.03, 0.002);
  },
  twobit(k) { // sawn-off side by side
    for (const x of [-0.0118, 0.0118]) k.turned('steel', [[0.1, 0.0135], [0.16, 0.0128], [0.42, 0.0114], [0.43, 0.0112], [0.43, 0.009]], 0.058, { x, seg: 22 }).bore(0.058, 0.4303, 0.0092, x); k.box('steel', 0.12, 0.425, 0.0655, 0.0685, 0.0072); k.tube('brass', 0.415, 0.421, 0.071, 0.0026); k.box('steel', 0.18, 0.425, 0.0465, 0.052, 0.006);
    k.side('worn', [[-0.05, 0.05, 0.012], [-0.03, 0.069, 0.01], [0.1, 0.0735], [0.1, 0.0335], [0.075, 0.027], [0.02, 0.028], [-0.035, 0.034, 0.01]], 0.043, { bevel: 0.005 }); for (const x of [-0.0217, 0.0217]) { const g = new THREE.TorusGeometry(0.0105, 0.0009, 6, 26); g.rotateY(Math.PI / 2); g.translate(x, 0.05, -0.045); k.put('brass', g); for (let i = 0; i < 7; i++) { const q = new THREE.TorusGeometry(0.0052, 0.0006, 5, 12, 4); q.rotateY(Math.PI / 2); q.translate(x, 0.05 + 0.0052 * Math.sin(i * 0.9), -0.045 - 0.0052 * Math.cos(i * 0.9)); k.put('brass', q); } }
    k.on('hammer'); for (const x of [-0.0145, 0.0145]) k.side('steel', [[-0.022, 0.06], [-0.01, 0.06], [-0.012, 0.079], [-0.024, 0.0885], [-0.037, 0.0885, 0.003], [-0.03, 0.079]], 0.0065, { x }); k.on('body').side('steel', [[-0.045, 0.066], [0.0, 0.0735], [0.004, 0.078], [-0.036, 0.0745]], 0.0085);
    k.side('walnut', [[0.105, 0.05], [0.33, 0.05, 0.02], [0.325, 0.033, 0.02], [0.26, 0.0235, 0.02], [0.13, 0.0255], [0.105, 0.031]], 0.043, { bevel: 0.009, round: 0.006 }); k.pin('brass', 0.21, 0.038, 0.0045, 0.0435); guard(k, 'steel', { front: 0.092, top: 0.03, low: 0 }); k.on('trigger').side('steel', [[0.0585, 0.034], [0.0645, 0.034], [0.0655, 0.024, 0.008], [0.0695, 0.013], [0.0665, 0.0115], [0.0605, 0.021, 0.008]], 0.0055, { bevel: 0.001 }).on('body');
    k.side('walnut', [[-0.05, 0.05, 0.012], [0.022, 0.036], [0.021, 0.012, 0.012], [0.0135, -0.02, 0.02], [0.004, -0.05, 0.014], [-0.008, -0.07, 0.016], [-0.044, -0.062, 0.016], [-0.032, -0.025, 0.03], [-0.03, 0.006, 0.02], [-0.052, 0.034, 0.014]], 0.0295, { bevel: 0.0075, round: 0.006 });
  },
  nightshift(k, s) { // quiet compact submachine gun
    k.side('black', [[-0.085, 0.036], [0.2, 0.036], [0.2, 0.0815], [-0.075, 0.0815, 0.004], [-0.085, 0.074]], 0.033, { bevel: 0.0035 }); k.box('hole', 0.04, 0.086, 0.055, 0.073, 0.0336, 0.0003); k.box('worn', 0.043, 0.083, 0.057, 0.071, 0.0328, 0.001); for (const y of [0.045, 0.0775]) k.pair('polymer', -0.07, 0.19, y - 0.0012, y + 0.0012, 0.0014, 0.0168); rail(k, 'black', -0.07, 0.19, 0.0815, 1, 0.021); dotSight(k, 0.045, 0.089);
    k.turned('polymer', [[0.19, 0.012], [0.193, 0.0185], [0.2, 0.0195], [0.36, 0.0195], [0.368, 0.018], [0.37, 0.007]], 0.066, { seg: 28 }).bore(0.066, 0.3703, 0.0062); for (let i = 0; i < 6; i++) k.turned('hole', [[0.215 + i * 0.024, 0.0197], [0.2175 + i * 0.024, 0.0199], [0.22 + i * 0.024, 0.0197]], 0.066, { seg: 28 });
    k.side('polymer', [[0.076, 0.038], [0.195, 0.038], [0.19, 0.02, 0.006], [0.084, 0.024]], 0.028, { bevel: 0.003 }); guard(k, 'polymer', { front: 0.082 }); handle(k, 'polymer', { base: 'black', long: 0.08, panel: 'rubber' }); k.on('slide').box('worn', 0.1, 0.112, 0.062, 0.0685, 0.022, -0.026).on('body');
    k.pair('black', -0.21, -0.08, 0.063, 0.069, 0.0045, 0.0165); k.side('black', [[-0.215, 0.012, 0.008], [-0.206, 0.012, 0.004], [-0.206, 0.078], [-0.215, 0.078, 0.008]], 0.04, { bevel: 0.003 }); k.side('black', [[0.2, 0.022], [0.288, 0.0215], [0.29, 0.038], [0.2, 0.0385]], 0.0185); k.tube('glow', 0.286, 0.2906, 0.03, 0.0018); k.move = 0.02;
  },
  hopper(k, s) { // pastel bullpup with a see-through magazine along the top
    k.side('white', [[-0.225, 0.058, 0.02], [-0.215, 0.078, 0.01], [0.21, 0.078, 0.014], [0.236, 0.064, 0.012], [0.23, 0.036, 0.016], [0.2, -0.03, 0.016], [0.166, -0.045, 0.014], [0.132, -0.03, 0.02], [0.104, 0.012, 0.02], [0.092, 0.036, 0.012], [-0.112, 0.036, 0.024], [-0.156, -0.022, 0.03], [-0.2, -0.038, 0.016], [-0.228, -0.03, 0.01]], 0.044, { bevel: 0.009, round: 0.006 });
    k.side('pink', [[-0.234, 0.076, 0.006], [-0.222, 0.08, 0.006], [-0.216, -0.036, 0.006], [-0.23, -0.034, 0.006]], 0.041, { bevel: 0.005 }); k.side('mint', [[0.1, 0.0785], [0.205, 0.0785], [0.222, 0.066, 0.01], [0.216, 0.05], [0.12, 0.054]], 0.0452, { bevel: 0.003 }); guard(k, 'white', { front: 0.082, top: 0.038, low: 0.002, metal: 'pink' }); k.side('mint', GRIP, 0.029, { bevel: 0.006, round: 0.005 }); k.side('pink', [[-0.038, -0.0635], [0.0085, -0.0635], [0.0085, -0.072, 0.003], [-0.038, -0.072, 0.003]], 0.0305, { bevel: 0.002 });
    k.side('smoke', [[-0.2, 0.079], [0.12, 0.079], [0.12, 0.0955, 0.004], [-0.2, 0.0955, 0.004]], 0.03, { bevel: 0.003 }); for (let i = 0; i < 26; i++) { const g = new THREE.CylinderGeometry(0.0036, 0.0036, 0.021, 8); g.rotateZ(Math.PI / 2); g.translate(0, 0.087, 0.192 - i * 0.0118); k.put('brass', g); } k.side('pink', [[0.118, 0.079], [0.134, 0.079], [0.13, 0.0965, 0.003], [0.118, 0.0965]], 0.031); k.side('pink', [[-0.212, 0.079], [-0.198, 0.079], [-0.198, 0.0965], [-0.208, 0.0965, 0.003]], 0.031);
    rail(k, 'white', 0.14, 0.2, 0.0785, 1, 0.02); dotSight(k, 0.168, 0.086); k.tube('steel', 0.22, 0.29, 0.07, 0.0085).turned('steel', [[0.276, 0.0088], [0.279, 0.0122], [0.306, 0.0122], [0.31, 0.0095], [0.31, 0.006]], 0.07).bore(0.07, 0.3103, 0.0052); for (let i = 0; i < 5; i++) k.turned('hole', [[0.283 + i * 0.0045, 0.0124], [0.2845 + i * 0.0045, 0.01255], [0.286 + i * 0.0045, 0.0124]], 0.07);
    for (let i = 0; i < 3; i++) { const g = new THREE.CylinderGeometry(0.0072 - i * 0.001, 0.0072 - i * 0.001, 0.0454, i === 1 ? 5 : 20); g.rotateZ(Math.PI / 2); g.translate(0, 0.016 - i * 0.02 + 0.03, 0.196 - i * 0.004); k.put(['pink', 'mint', 'pink'][i], g); } k.tube('glow', 0.2175, 0.2225, 0.028, 0.0022); k.tube('hole', 0.214, 0.222, 0.028, 0.0052);
  },
  redwood(k, s) { // short rifle in red wood and worn steel
    k.side('black', [[-0.115, 0.034], [0.155, 0.034], [0.155, 0.068], [-0.112, 0.068]], 0.031, { bevel: 0.002 }); k.on('body').side('steel', [[-0.114, 0.066], [0.15, 0.066], [0.15, 0.082, 0.008], [-0.1, 0.086, 0.012], [-0.114, 0.078, 0.008]], 0.0285, { bevel: 0.006 }); for (let i = 0; i < 6; i++) k.side('steel', [[-0.085 + i * 0.03, 0.068], [-0.077 + i * 0.03, 0.068], [-0.077 + i * 0.03, 0.0862], [-0.085 + i * 0.03, 0.0864]], 0.0292, { bevel: 0.0055 }); k.box('hole', 0.05, 0.128, 0.062, 0.074, 0.0312, 0.0008);
    k.on('slide').box('worn', 0.056, 0.124, 0.0635, 0.0725, 0.0302, 0.0014); k.box('worn', 0.104, 0.112, 0.0655, 0.0715, 0.026, 0.024).on('body'); k.side('worn', [[0.02, 0.05], [0.085, 0.0465], [0.085, 0.0425], [0.02, 0.04]], 0.0335);
    k.side('cherry', [[0.158, 0.034, 0.008], [0.16, 0.056], [0.348, 0.056], [0.35, 0.036, 0.006], [0.3, 0.022, 0.03], [0.19, 0.02, 0.02]], 0.037, { bevel: 0.009, round: 0.005 }); k.side('cherry', [[0.165, 0.064], [0.345, 0.064], [0.345, 0.087, 0.008], [0.165, 0.088, 0.008]], 0.029, { bevel: 0.008 }); for (let i = 0; i < 3; i++) k.box('hole', 0.2 + i * 0.045, 0.228 + i * 0.045, 0.057, 0.063, 0.031); k.box('steel', 0.345, 0.36, 0.03, 0.088, 0.024);
    k.tube('steel', 0.3, 0.5, 0.066, 0.0088).tube('steel', 0.355, 0.42, 0.083, 0.0078); k.side('steel', [[0.408, 0.056], [0.434, 0.056], [0.434, 0.09], [0.414, 0.092]], 0.02); k.side('steel', [[0.436, 0.06], [0.46, 0.06], [0.456, 0.098], [0.442, 0.098]], 0.0135, { bevel: 0.001 }); k.box('black', 0.448, 0.45, 0.096, 0.112, 0.0022); for (const x of [-0.008, 0.008]) k.side('steel', [[0.442, 0.096], [0.456, 0.096], [0.4525, 0.113, 0.004], [0.4455, 0.113, 0.004]], 0.002, { x, bevel: 0.0004 });
    k.turned('black', [[0.484, 0.0095], [0.486, 0.0128], [0.522, 0.0128], [0.53, 0.0115], [0.53, 0.006]], 0.066).bore(0.066, 0.5303, 0.0055); for (let i = 0; i < 2; i++) k.box('hole', 0.494 + i * 0.015, 0.503 + i * 0.015, 0.062, 0.0705, 0.0262); k.side('steel', [[0.14, 0.085], [0.178, 0.09], [0.178, 0.096], [0.14, 0.092]], 0.015); k.box('hole', 0.1395, 0.143, 0.0925, 0.099, 0.0034);
    const arc = [], n = 9; for (let i = 0; i <= n; i++) { const a = -0.05 + (i / n) * 0.62; arc.push([0.335 - Math.cos(a) * 0.235, 0.03 - Math.sin(a) * 0.3, 0]); } const back = arc.map(([f, y], i) => [f - 0.036 + i * 0.0007, y - 0.004 - i * 0.001, 0]).reverse(); k.on('mag').side('black', [...arc, ...back], 0.0235, { bevel: 0.002, round: 0 }); for (let i = 1; i < 5; i++) { const a = arc[i * 2 - 1], b = back[n - (i * 2 - 1)]; k.side('steel', [[a[0], a[1]], [a[0] + 0.001, a[1] - 0.004], [b[0] + 0.001, b[1] - 0.004], [b[0], b[1]]], 0.0245, { bevel: 0.0006, round: 0 }); }
    k.on('body'); guard(k, 'steel', { front: 0.074, top: 0.036, low: 0.003 }); k.side('cherry', GRIP, 0.029, { bevel: 0.006, round: 0.005 }); k.side('cherry', [[-0.112, 0.066], [-0.112, 0.036], [-0.18, 0.02, 0.01], [-0.3, -0.035, 0.01], [-0.312, 0.052, 0.01]], 0.031, { bevel: 0.0075, round: 0.004 }); k.side('steel', [[-0.31, 0.053], [-0.299, -0.036], [-0.304, -0.037], [-0.316, 0.053]], 0.032, { bevel: 0.002 }); k.side('black', [[0.35, 0.021], [0.398, 0.021], [0.4, 0.038], [0.35, 0.038]], 0.018); k.tube('glow', 0.396, 0.4006, 0.03, 0.0018); k.move = 0.045;
  },
  headliner(k, s) { // a stubby bullpup: the magazine and the works sit behind the grip, in the stock
    k.side('grey', [[-0.2, 0.0, 0.012], [-0.2, 0.07, 0.012], [-0.17, 0.088, 0.012], [-0.13, 0.094, 0.01], [0.17, 0.094, 0.01], [0.236, 0.083, 0.01], [0.24, 0.05, 0.01], [0.21, 0.034, 0.012], [0.1, 0.034, 0.006], [0.02, 0.036], [-0.034, 0.036], [-0.05, 0.012, 0.012], [-0.062, -0.012, 0.01], [-0.142, -0.012, 0.01], [-0.16, -0.03, 0.012], [-0.2, -0.036, 0.01]], 0.046, { bevel: 0.009, round: 0.006 });
    k.side('polymer', [[0.03, 0.037], [0.235, 0.037], [0.244, 0.052, 0.008], [0.238, 0.072], [0.12, 0.066], [0.03, 0.056]], 0.049, { bevel: 0.006 }); for (let i = 0; i < 5; i++) for (const x of [-0.0246, 0.0246]) k.side('hole', [[0.13 + i * 0.021, 0.044], [0.137 + i * 0.021, 0.044], [0.143 + i * 0.021, 0.062], [0.136 + i * 0.021, 0.062]], 0.0014, { x, bevel: 0.0002, round: 0.002 });
    k.side('rubber', [[-0.216, -0.038, 0.006], [-0.2, -0.038], [-0.2, 0.069], [-0.214, 0.071, 0.008]], 0.044, { bevel: 0.004 }); k.box('hole', -0.155, -0.092, 0.05, 0.0705, 0.0466, 0.0004); k.on('slide').box('worn', -0.151, -0.096, 0.052, 0.0685, 0.0462, 0.0009); k.box('worn', 0.075, 0.087, 0.079, 0.086, 0.014, -0.028).on('body'); k.box('hole', 0.02, 0.15, 0.0805, 0.0845, 0.0466, -0.0004);
    k.side('black', [[-0.13, 0.094], [-0.115, 0.108], [0.15, 0.108], [0.168, 0.094]], 0.016, { bevel: 0.002, holes: [[[-0.09, 0.0965], [-0.02, 0.0965], [-0.02, 0.1035], [-0.09, 0.1035]], [[0.03, 0.0965], [0.13, 0.0965], [0.13, 0.1035], [0.03, 0.1035]]] }); rail(k, 'black', -0.1, 0.14, 0.107, 1, 0.021); dotSight(k, 0.04, 0.1145);
    k.tube('steel', 0.23, 0.345, 0.066, 0.0088); k.turned('black', [[0.31, 0.009], [0.313, 0.0132], [0.36, 0.0132], [0.37, 0.0112], [0.37, 0.006]], 0.066).bore(0.066, 0.3703, 0.0055); for (let i = 0; i < 3; i++) k.box('hole', 0.32 + i * 0.013, 0.3275 + i * 0.013, 0.061, 0.071, 0.027); k.tube('steel', 0.236, 0.252, 0.066, 0.0125);
    k.on('mag').side('black', [[-0.072, 0.02], [-0.138, 0.02], [-0.142, -0.07, 0.03], [-0.128, -0.137], [-0.064, -0.123], [-0.074, -0.06, 0.04]], 0.024, { bevel: 0.002 }); for (let i = 0; i < 5; i++) k.box('steel', -0.13 + i * 0.001, -0.08 + i * 0.001, -0.03 - i * 0.018, -0.026 - i * 0.018, 0.0252); k.side('polymer', [[-0.062, -0.122], [-0.06, -0.134], [-0.128, -0.149], [-0.131, -0.137]], 0.027, { bevel: 0.002 });
    k.on('body'); guard(k, 'polymer', { front: 0.084, top: 0.038, low: -0.002, width: 0.016 }); handle(k, 'polymer', { panel: 'rubber' }); k.pair('worn', -0.024, -0.012, 0.046, 0.0505, 0.003, 0.0245); k.pin('steel', -0.02, 0.078, 0.0032, 0.0475).pin('steel', -0.172, 0.056, 0.0032, 0.0475).pin('steel', 0.1, 0.076, 0.0028, 0.0475); k.tube('glow', 0.286, 0.2904, 0.03, 0.0018); k.side('black', [[0.2, 0.022], [0.288, 0.0215], [0.29, 0.038], [0.2, 0.0385]], 0.0185); k.move = 0.045;
  },
  drumline(k, s) { // carbine fed by a twin drum
    k.side('black', [[-0.075, 0.05], [0.13, 0.05], [0.13, 0.0855], [-0.075, 0.0855]], 0.03, { bevel: 0.003 }); rail(k, 'black', -0.072, 0.352, 0.0855, 1, 0.021); k.side('black', [[-0.08, 0.052], [-0.076, 0.028, 0.01], [-0.02, 0.031], [0.05, 0.033], [0.056, 0.012], [0.124, 0.006], [0.128, 0.052]], 0.0285, { bevel: 0.0025 }); k.box('hole', 0.044, 0.098, 0.0585, 0.0735, 0.0306, 0.0006); k.on('slide').box('worn', 0.047, 0.095, 0.0605, 0.0715, 0.0302, 0.0012).on('body'); k.side('black', [[0.034, 0.056], [0.046, 0.06], [0.046, 0.074], [0.034, 0.066]], 0.012, { x: 0.012 }); k.tube('black', -0.09, -0.06, 0.079, 0.0055); k.box('black', -0.086, -0.078, 0.076, 0.0815, 0.03);
    k.side('grey', [[0.133, 0.044], [0.355, 0.044], [0.355, 0.0855], [0.133, 0.0855]], 0.036, { bevel: 0.007 }); for (let i = 0; i < 5; i++) for (const x of [-0.0178, 0.0178]) k.side('hole', [[0.15 + i * 0.04, 0.0605], [0.178 + i * 0.04, 0.0605], [0.178 + i * 0.04, 0.0685], [0.15 + i * 0.04, 0.0685]], 0.0014, { x, bevel: 0.0002, round: 0.004 });
    k.tube('steel', 0.35, 0.435, 0.07, 0.0085).tube('black', 0.38, 0.396, 0.07, 0.0115); k.turned('black', [[0.418, 0.009], [0.42, 0.0128], [0.464, 0.0128], [0.47, 0.0112], [0.47, 0.006]], 0.07).bore(0.07, 0.4703, 0.0052); for (let i = 0; i < 3; i++) { k.box('hole', 0.427 + i * 0.013, 0.4345 + i * 0.013, 0.066, 0.074, 0.0262); k.box('hole', 0.427 + i * 0.013, 0.4345 + i * 0.013, 0.076, 0.0832, 0.008); }
    k.on('mag').side('black', [[0.062, 0.012], [0.116, 0.008], [0.112, -0.04], [0.064, -0.04]], 0.0225); for (const x of [-0.034, 0.034]) { const at = (g) => { g.translate(x, -0.055, -0.088); return g; }, drum = new THREE.CylinderGeometry(0.0385, 0.0385, 0.056, 32), rim = (z) => new THREE.TorusGeometry(0.037, 0.0028, 8, 32).translate(0, 0, z), face = new THREE.CylinderGeometry(0.012, 0.012, 0.059, 6); drum.rotateX(Math.PI / 2); face.rotateX(Math.PI / 2); k.put('polymer', at(drum)); k.put('grey', at(rim(0.0275))); k.put('grey', at(rim(-0.0275))); k.put('brass', at(face)); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, g = new THREE.CylinderGeometry(0.0055, 0.0055, 0.0575, 10); g.rotateX(Math.PI / 2); g.translate(Math.cos(a) * 0.025, Math.sin(a) * 0.025, 0); k.put('hole', at(g)); } }
    k.on('body'); dotSight(k, 0.045, 0.093); guard(k, 'black', { front: 0.062, top: 0.034, low: 0.002 }); handle(k, 'polymer', { panel: 'rubber' }); k.tube('black', -0.2, -0.075, 0.069, 0.0145); k.side('polymer', [[-0.13, 0.086, 0.004], [-0.235, 0.086, 0.006], [-0.24, -0.02, 0.008], [-0.226, -0.022, 0.004], [-0.2, 0.034, 0.02], [-0.13, 0.05, 0.006]], 0.029, { bevel: 0.004 }); k.side('rubber', [[-0.236, 0.087], [-0.244, 0.087], [-0.25, -0.02], [-0.24, -0.021]], 0.031, { bevel: 0.002 }); k.side('black', [[0.27, 0.027], [0.358, 0.027], [0.36, 0.0455], [0.27, 0.0455]], 0.0185); k.tube('glow', 0.356, 0.3606, 0.036, 0.0018); k.move = 0.035;
  },
};

const kits = {};
export function createGun(id = 'goldie') {
  const spec = GUNS[id], kit = kits[id] ??= (() => { const k = new Kit(); DESIGNS[id](k, spec); return { parts: k.build(), move: k.move ?? 0, spin: k.spin ?? 0 }; })();
  const gun = new THREE.Group(), node = {};
  for (const [name, list] of Object.entries(kit.parts)) { const g = node[name] = new THREE.Group(); for (const [geo, mat] of list) { const m = new THREE.Mesh(geo, mat); m.castShadow = !mat.transparent && !mat.isMeshBasicMaterial; m.receiveShadow = true; g.add(m); } gun.add(g); }
  if (node.drum) node.drum.position.y = 0.0615;
  const pivot = (n, y, z) => { if (!n) return; for (const m of n.children) m.position.set(0, -y, -z); n.position.set(0, y, z); }; pivot(node.trigger, 0.034, -0.04); pivot(node.hammer, 0.066, 0.02);
  let turn = 0, last = 0;
  return {
    group: gun, spec, parts: node,
    // kick: 1 right after a shot, fading to 0. pull: 0..1 trigger travel.
    update(kick, pull) {
      if (node.slide) node.slide.position.z = kick * kit.move;
      if (node.pump) node.pump.position.z = Math.sin(Math.min(1, (1 - kick) * 1.15) * Math.PI) * (kick > 0 ? 0.085 : 0);
      if (node.trigger) node.trigger.rotation.x = pull * 0.35;
      if (node.hammer) node.hammer.rotation.x = kick > 0.4 ? -0.5 : pull * 0.45;
      if (node.drum) { if (kick > last + 0.3) turn++; last = kick; node.drum.rotation.z = (turn - Math.max(0, kick - 0.4)) * (Math.PI / 3); }
    },
  };
}
