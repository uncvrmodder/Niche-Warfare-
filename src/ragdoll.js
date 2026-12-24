// Falling bodies: sixteen joints held together by their bones, dropped into the real map.
import * as THREE from 'three';
import { current } from './physics.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const NAMES = ['hips', 'chest', 'neck', 'head', 'armR', 'foreR', 'handR', 'legR', 'shinR', 'footR', 'armL', 'foreL', 'handL', 'legL', 'shinL', 'footL'];
const SIZE = { head: 0.11, neck: 0.07, chest: 0.15, hips: 0.14, arm: 0.06, fore: 0.045, hand: 0.045, leg: 0.085, shin: 0.06, foot: 0.055 };
const MASS = { head: 5, neck: 3, chest: 18, hips: 16, arm: 3, fore: 1.8, hand: 0.8, leg: 8, shin: 4, foot: 1.6 };
const radius = (n) => SIZE[n] ?? SIZE[n.slice(0, -1)], mass = (n) => MASS[n] ?? MASS[n.slice(0, -1)];
const STICKS = [['hips', 'chest'], ['chest', 'neck'], ['neck', 'head'], ['hips', 'neck'], ['chest', 'head', 0.4],
  ...['R', 'L'].flatMap((s) => [['arm' + s, 'fore' + s], ['fore' + s, 'hand' + s], ['leg' + s, 'shin' + s], ['shin' + s, 'foot' + s], ['arm' + s, 'neck'], ['arm' + s, 'chest'], ['arm' + s, 'hips'], ['leg' + s, 'hips'], ['leg' + s, 'chest'], ['arm' + s, 'leg' + s, 0.6]]),
  ['armR', 'armL'], ['legR', 'legL'], ['armR', 'legL', 0.6], ['armL', 'legR', 0.6]];
// A body on the ground unfolds instead of staying tucked over its own legs: these pairs push apart, gently, when they are nearer than a share of their standing distance.
const OPEN = ['R', 'L'].flatMap((s) => [['shin' + s, 'chest', 0.9], ['foot' + s, 'chest', 0.78], ['foot' + s, 'hips', 0.72], ['shin' + s, 'neck', 0.84]]);
const STEP = 1 / 90;

export class Ragdoll {
  // points: { name: Vector3 } in the world. velocity: how the body was moving. dir and power: the shot.
  constructor(points, facing, velocity, dir, zone, power) {
    this.names = NAMES; this.p = {}; this.q = {}; this.time = 0; this.left = 0; this.still = 0; this.facing = facing.clone().setY(0).normalize(); this.bumped = 0; this.others = [];
    for (const n of NAMES) this.p[n] = points[n].clone();
    this.sticks = STICKS.map(([a, b, k = 1]) => ({ a: this.p[a], b: this.p[b], A: a, B: b, len: this.p[a].distanceTo(this.p[b]), k, wa: 1 / mass(a), wb: 1 / mass(b) }));
    const L = { shin: 0.88, foot: 1.3 }; this.open = OPEN.map(([a, b, k]) => ({ a: this.p[a], b: this.p[b], min: (L[a.slice(0, -1)] + (b === 'hips' ? -0.42 : b === 'neck' ? 0.2 : 0)) * k, wa: 1 / mass(a), wb: 1 / mass(b) }));
    this.w = Object.fromEntries(NAMES.map((n) => [n, 1 / mass(n)])); this.r = Object.fromEntries(NAMES.map((n) => [n, radius(n)]));
    // The push lands where the bullet did and pulls the rest along; the legs give way under it.
    const side = Math.random() < 0.5 ? 'R' : 'L', at = zone === 'head' ? { head: 1.5, neck: 1, armR: 0.5, armL: 0.5, chest: 0.35 } : zone === 'legs' ? { ['shin' + side]: 1.5, ['leg' + side]: 1, ['foot' + side]: 0.8 } : { chest: 1.05, neck: 0.8, ['arm' + side]: 1.5, hips: 0.4, head: 0.35 };
    const right = V(-this.facing.z, 0, this.facing.x);
    for (const n of NAMES) {
      const v = velocity.clone().multiplyScalar(0.9).addScaledVector(dir, power * (at[n] ?? 0.14)); if (zone !== 'legs') v.y += power * 0.1 * (at[n] ?? 0);
      if (n.startsWith('shin')) v.addScaledVector(this.facing, 0.9 + Math.random() * 0.8); if (n === 'hips') v.y -= 0.7; v.addScaledVector(right, (Math.random() - 0.5) * 0.35);
      if (v.length() > 8) v.setLength(8); this.q[n] = this.p[n].clone().addScaledVector(v, -STEP);
    }
    this.near(); this.gun = null; for (let i = 0; i < 4; i++) for (const n of NAMES) { const a = this.p[n].clone(), q = this.q[n].clone(); this.collide(n); this.q[n].copy(q).add(this.p[n]).sub(a); } this.bumped = 0; // someone pressed against a wall starts clear of it, without a kick
  }
  near() { const c = this.p.hips; this.home = c.clone(); this.boxes = current().boxes.filter((b) => b.shoot && Math.hypot(b.x - c.x, b.z - c.z) < b.reach + 2.6 && b.y0 < c.y + 2.4 && b.y1 > c.y - 2.6); }
  collide(n) {
    const p = this.p[n], q = this.q[n], r = this.r[n];
    for (const b of this.boxes) {
      const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) > b.hw + r || Math.abs(lz) > b.hd + r || p.y > b.y1 + r || p.y < b.y0 - r) continue;
      const cx = Math.max(-b.hw, Math.min(b.hw, lx)), cy = Math.max(b.y0, Math.min(b.y1, p.y)), cz = Math.max(-b.hd, Math.min(b.hd, lz)); let nx = lx - cx, ny = p.y - cy, nz = lz - cz, d = Math.hypot(nx, ny, nz), push;
      if (d >= r) continue;
      if (d > 1e-5) { push = r - d; nx /= d; ny /= d; nz /= d; } else { // centre is inside: leave by the nearest face, and prefer up
        const o = [b.hw - Math.abs(lx), (b.y1 - p.y) * 0.8, b.hd - Math.abs(lz), p.y - b.y0 + 0.2], i = o.indexOf(Math.min(...o)); nx = ny = nz = 0; if (i === 0) nx = Math.sign(lx) || 1; else if (i === 1) ny = 1; else if (i === 2) nz = Math.sign(lz) || 1; else ny = -1; push = (i === 1 ? b.y1 - p.y : i === 3 ? p.y - b.y0 : o[i]) + r; }
      const wx = nx * b.c + nz * b.s, wz = -nx * b.s + nz * b.c; const vx = p.x - q.x, vy = p.y - q.y, vz = p.z - q.z, vn = vx * wx + vy * ny + vz * wz; if (vn < -0.035) this.bumped = Math.max(this.bumped, -vn / STEP);
      p.x += wx * push; p.y += ny * push; p.z += wz * push;
      // Friction: most of the sliding is lost, a little bounce is kept.
      const tx = vx - vn * wx, ty = vy - vn * ny, tz = vz - vn * wz, f = 0.42, e = vn < 0 ? -vn * 0.08 : vn; q.x = p.x - tx * (1 - f) - wx * e; q.y = p.y - ty * (1 - f) - ny * e; q.z = p.z - tz * (1 - f) - wz * e;
    }
  }
  hinge(root, mid, end, forward) { // knees and elbows only fold one way, and never fully shut
    const a = this.p[root], m = this.p[mid], e = this.p[end], ax = V().subVectors(e, a), l = ax.length() || 1e-4; ax.divideScalar(l); const off = V().subVectors(m, a); off.addScaledVector(ax, -off.dot(ax)); const bad = off.dot(forward);
    if (bad < 0.012) { const k = (0.012 - bad) * 0.5; m.addScaledVector(forward, k); a.addScaledVector(forward, -k * 0.4); e.addScaledVector(forward, -k * 0.4); }
    const min = (this.min ??= {})[root] ??= (a.distanceTo(m) + m.distanceTo(e)) * 0.42; if (l < min) { const k = (min - l) / 2; a.addScaledVector(ax, -k * 0.5); e.addScaledVector(ax, k * 1.5); }
  }
  tick() {
    this.time += STEP; const drag = 0.9985 - Math.min(0.05, Math.max(0, this.time - 1.5) * 0.05);
    for (const n of NAMES) { const p = this.p[n], q = this.q[n], x = p.x, y = p.y, z = p.z; let vx = (x - q.x) * drag, vy = (y - q.y) * drag, vz = (z - q.z) * drag; const s = Math.hypot(vx, vy, vz), m = 0.12; if (s > m) { vx *= m / s; vy *= m / s; vz *= m / s; } p.set(x + vx, y + vy - 9.8 * STEP * STEP, z + vz); q.set(x, y, z); }
    // The way the chest faces, worked out from the shoulders and spine.
    const across = V().subVectors(this.p.armR, this.p.armL), spine = V().subVectors(this.p.neck, this.p.hips), f = V().crossVectors(spine, across); if (f.lengthSq() > 1e-6) this.facing.lerp(f.normalize(), 0.5).normalize();
    const back = this.facing.clone().negate();
    for (let i = 0; i < 9; i++) {
      for (const s of this.sticks) { const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, dz = s.b.z - s.a.z, d = Math.hypot(dx, dy, dz) || 1e-5, k = (d - s.len) / d * s.k / (s.wa + s.wb); s.a.x += dx * k * s.wa; s.a.y += dy * k * s.wa; s.a.z += dz * k * s.wa; s.b.x -= dx * k * s.wb; s.b.y -= dy * k * s.wb; s.b.z -= dz * k * s.wb; }
      if (i % 3 === 0) for (const s of ['R', 'L']) { this.hinge('leg' + s, 'shin' + s, 'foot' + s, this.facing); this.hinge('arm' + s, 'fore' + s, 'hand' + s, back); }
      if (i === 4) { const tone = 0.055 * Math.min(1, this.time * 1.6) * Math.max(0, Math.min(1, 3 - this.time)); for (const o of this.open) { const d = V().subVectors(o.b, o.a), l = d.length() || 1e-4; if (l < o.min) { d.multiplyScalar((o.min - l) / l * tone / (o.wa + o.wb)); o.a.addScaledVector(d, -o.wa); o.b.addScaledVector(d, o.wb); } } }
      if (i % 2 === 0) for (const n of NAMES) this.collide(n);
    }
    // Bodies lie against each other, not inside each other.
    for (const o of this.others) if (o !== this && o.p.hips.distanceToSquared(this.p.hips) < 5) for (const n of NAMES) for (const [m, r] of [['chest', 0.19], ['hips', 0.18], ['head', 0.13]]) { const d = V().subVectors(this.p[n], o.p[m]), l = d.length(), R = r + this.r[n]; if (l < R && l > 1e-4) this.p[n].addScaledVector(d, (R - l) / l * 0.35); }
    // Arms do not pass through the chest.
    for (const s of ['R', 'L']) for (const n of ['hand', 'fore']) { const h = this.p[n + s], d = V().subVectors(h, this.p.chest), l = d.length(); if (l < 0.21 && l > 1e-4) h.addScaledVector(d, (0.21 - l) / l * 0.7); }
  }
  update(dt) {
    if (this.still > 0.6) return false; this.left += Math.min(dt, 0.05);
    while (this.left >= STEP) { this.left -= STEP; this.tick(); }
    if (this.home.distanceTo(this.p.hips) > 0.7) this.near();
    let v = 0; for (const n of NAMES) v = Math.max(v, this.p[n].distanceTo(this.q[n])); this.still = v / STEP < 0.09 && this.time > 0.8 ? this.still + dt : 0; if (this.time > 7) this.still = 1;
    return true;
  }
}

export const jointsOf = (avatar) => { avatar.holder?.updateMatrixWorld(true); return Object.fromEntries(Object.entries(avatar.joints()).map(([k, v]) => [k, v.clone()])); };
