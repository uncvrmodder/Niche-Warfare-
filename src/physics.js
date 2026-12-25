// Collision and ray tests against a map. No rendering code, so the server runs exactly the same rules.
export const RADIUS = 0.3, STEP = 0.42;
const SURF = { floor: 'concrete', concrete: 'concrete', gravel: 'gravel', brick: 'brick', block: 'brick', tile: 'tile', plate: 'metal', metal: 'metal', paint: 'metal', ribbed: 'metal', crate: 'wood', wood: 'wood', card: 'card', roof: 'concrete', plaster: 'brick', terrazzo: 'tile', carpet: 'card' };
const CELL = 4;
// One version of one map, ready to be bumped into. use() makes it the one that every function below talks about.
export class Space {
  constructor({ solids, ramps }) {
    this.boxes = solids.map((s) => ({ x: s.x, z: s.z, hw: s.w / 2, hd: s.d / 2, y0: s.y, y1: s.y + s.h, c: Math.cos(s.r), s: Math.sin(s.r), turned: Math.abs(s.r) > 1e-4,
      reach: Math.hypot(s.w, s.d) / 2, surf: s.surf ?? SURF[s.m], walk: s.walk !== false, soft: !!s.soft, shoot: s.shoot !== false, hard: s.shoot !== false || s.k === 'glass' }));
    // People bump into these; stairs are walked as slopes instead.
    this.bodies = this.boxes.filter((b) => !b.soft); this.targets = this.boxes.filter((b) => b.shoot); this.hard = this.boxes.filter((b) => b.hard); // hard: guns and hands stop here, glass included
    this.ramps = ramps.map((r) => ({ ...r, xa: Math.min(r.x0, r.x1), xb: Math.max(r.x0, r.x1), za: Math.min(r.z0, r.z1), zb: Math.max(r.z0, r.z1) })); this.cells = new Map(); // which boxes are near each 4 m square
    for (const b of this.bodies) { const ex = Math.abs(b.hw * b.c) + Math.abs(b.hd * b.s) + 0.7, ez = Math.abs(b.hw * b.s) + Math.abs(b.hd * b.c) + 0.7; for (let i = Math.floor((b.x - ex) / CELL); i <= Math.floor((b.x + ex) / CELL); i++) for (let j = Math.floor((b.z - ez) / CELL); j <= Math.floor((b.z + ez) / CELL); j++) { const k = i * 1000 + j; this.cells.get(k)?.push(b) ?? this.cells.set(k, [b]); } }
  }
  near(x, z) { return this.cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? NONE; }
}
const NONE = [];
let S = new Space({ solids: [], ramps: [] });
export const use = (space) => { S = space; }, current = () => S;

export function groundAt(x, z, from) { // the highest floor no more than a step above `from`
  let best = -Infinity;
  for (const b of S.near(x, z)) {
    if (!b.walk || b.y1 > from + STEP || b.y1 <= best) continue;
    const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz > b.reach * b.reach) continue;
    const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd) best = b.y1;
  }
  for (const r of S.ramps) {
    const along = r.way === 'x'; if (along ? z < r.za || z > r.zb : x < r.xa || x > r.xb) continue;
    const t = along ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0); if (t < -0.02 || t > 1.02) continue;
    const y = r.y0 + (r.y1 - r.y0) * Math.min(1, Math.max(0, t));
    if (y <= from + STEP && y > best) best = y;
  }
  return best;
}

// Push a standing person (feet at y, head at y + tall) out of everything solid. Changes p.x and p.z.
export function pushOut(p, y, tall = 1.75, r = RADIUS) {
  let touched = false;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of S.near(p.x, p.z)) {
      if (b.y1 <= y + STEP || b.y0 >= y + tall) continue;
      const dx = p.x - b.x, dz = p.z - b.z, reach = b.reach + r; if (dx * dx + dz * dz > reach * reach) continue;
      const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
      let nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz), push;
      if (d >= r) continue;
      if (d > 1e-6) { push = r - d; nx /= d; nz /= d; }
      else { const ox = b.hw - Math.abs(lx), oz = b.hd - Math.abs(lz); if (ox < oz) { nx = Math.sign(lx) || 1; nz = 0; push = ox + r; } else { nx = 0; nz = Math.sign(lz) || 1; push = oz + r; } }
      p.x += (nx * b.c + nz * b.s) * push; p.z += (-nx * b.s + nz * b.c) * push; moved = touched = true;
    }
    if (!moved) break;
  }
  return touched;
}
export function blocked(x, z, y, tall = 1.2, r = 0.12) { const p = { x, z }; pushOut(p, y, tall, r); return Math.hypot(p.x - x, p.z - z) > 0.08; }
export const headroom = (x, z, y) => { let top = y + 9; for (const b of S.near(x, z)) if (b.y0 > y + 0.6 && b.y0 < top) { const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) < b.hw + 0.12 && Math.abs(lz) < b.hd + 0.12) top = b.y0; } return top - y; };

// Closest solid along a ray. Returns null or { t, nx, ny, nz, surf }. o and d are {x, y, z}; d is unit length.
export function castWorld(o, d, max = 80, any = false, list = S.targets) {
  let best = max, hit = null, axis = 0;
  for (const b of list) {
    const ox = o.x - b.x, oz = o.z - b.z;
    // quick reject: closest approach in plan
    const along = -(ox * d.x + oz * d.z), len2 = d.x * d.x + d.z * d.z, k = len2 > 1e-9 ? Math.max(0, along / len2) : 0;
    const ax = ox + d.x * k, az = oz + d.z * k; if (ax * ax + az * az > b.reach * b.reach + 1e-6) continue;
    const lx = ox * b.c - oz * b.s, lz = ox * b.s + oz * b.c, ex = d.x * b.c - d.z * b.s, ez = d.x * b.s + d.z * b.c;
    let t0 = 0, t1 = best, a = -1;
    let i = 1 / ex, p = (-b.hw - lx) * i, q = (b.hw - lx) * i; if (Math.abs(ex) < 1e-9) { if (Math.abs(lx) > b.hw) continue; } else { if (p > q) [p, q] = [q, p]; if (p > t0) { t0 = p; a = 0; } if (q < t1) t1 = q; if (t0 > t1) continue; }
    i = 1 / d.y; p = (b.y0 - o.y) * i; q = (b.y1 - o.y) * i; if (Math.abs(d.y) < 1e-9) { if (o.y < b.y0 || o.y > b.y1) continue; } else { if (p > q) [p, q] = [q, p]; if (p > t0) { t0 = p; a = 1; } if (q < t1) t1 = q; if (t0 > t1) continue; }
    i = 1 / ez; p = (-b.hd - lz) * i; q = (b.hd - lz) * i; if (Math.abs(ez) < 1e-9) { if (Math.abs(lz) > b.hd) continue; } else { if (p > q) [p, q] = [q, p]; if (p > t0) { t0 = p; a = 2; } if (q < t1) t1 = q; if (t0 > t1) continue; }
    if (a < 0) continue; // started inside: let the shot out
    if (t0 < best) { best = t0; hit = b; axis = a; if (any) return { t: t0 }; hit.ex = ex; hit.ez = ez; }
  }
  if (!hit) return null;
  const b = hit; let nx = 0, ny = 0, nz = 0;
  if (axis === 1) ny = -Math.sign(d.y); else { const lx = axis === 0 ? -Math.sign(b.ex) : 0, lz = axis === 2 ? -Math.sign(b.ez) : 0; nx = lx * b.c + lz * b.s; nz = -lx * b.s + lz * b.c; }
  return { t: best, nx, ny, nz, surf: b.surf };
}
export const castSolid = (o, d, max) => castWorld(o, d, max, false, S.hard);
export function nudge(p, r) { // how far a small ball has to move to stop touching anything hard, or null
  let x = p.x, y = p.y, z = p.z, moved = false;
  for (const b of S.near(x, z)) { if (!b.hard || y > b.y1 + r || y < b.y0 - r) continue; const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) > b.hw + r || Math.abs(lz) > b.hd + r) continue;
    const o = [b.hw + r - Math.abs(lx), b.y1 + r - y, b.hd + r - Math.abs(lz), y - b.y0 + r], i = o.indexOf(Math.min(...o)); if (o[i] <= 1e-6) continue; moved = true; if (i === 1) y += o[1]; else if (i === 3) y -= o[3]; else { const nx = i === 0 ? Math.sign(lx) || 1 : 0, nz = i === 2 ? Math.sign(lz) || 1 : 0; x += (nx * b.c + nz * b.s) * o[i]; z += (-nx * b.s + nz * b.c) * o[i]; } }
  return moved ? { x: x - p.x, y: y - p.y, z: z - p.z } : null;
}
export function sees(a, b) { // clear line between two points
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z); if (l < 0.01) return true;
  d.x /= l; d.y /= l; d.z /= l; return !castWorld(a, d, l - 0.02, true);
}

// Walk `p` {x, y, z} by (dx, dz) with stairs, ledges and gravity. state.vy is the fall speed.
export function walk(p, dx, dz, dt, state, tall = 1.75) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
  for (let i = 0; i < n; i++) { p.x += dx / n; p.z += dz / n; pushOut(p, p.y, tall); const g = groundAt(p.x, p.z, p.y); if (state.grounded && g > p.y - STEP && state.vy <= 0) p.y = g; }
  const g = groundAt(p.x, p.z, p.y);
  if (state.vy > 0 || p.y > g + 0.004) {
    state.vy -= 14 * dt; p.y += state.vy * dt; state.grounded = false;
    if (state.vy > 0 && headroom(p.x, p.z, p.y) < tall) state.vy = 0;
    if (p.y <= g && state.vy <= 0) { state.landed = -state.vy; p.y = g; state.vy = 0; state.grounded = true; }
  } else { state.vy = 0; state.grounded = true; }
  return p;
}
