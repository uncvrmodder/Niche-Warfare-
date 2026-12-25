// Computer players. They use the same poses, collision, guns and hit rules as people.
import { WALK } from './arena.js';
import { walk, sees, blocked, groundAt } from './physics.js';
import { gunFor } from './weapons.js';
import { aside, drop } from './hold.js';

export const BOT_NAMES = ['RELAY', 'MOTH', 'FUSEBOX', 'CINDER', 'STATIC', 'LOWBEAM', 'TARMAC', 'GRIT'];
export const SKILLS = [ // reaction seconds, aim error (radians), how fast the aim settles, turn speed, pause between bursts
  { name: 'Easy', react: 0.75, err: 0.12, settle: 0.8, turn: 3.6, rest: 1.0, pace: 0.8 },
  { name: 'Normal', react: 0.45, err: 0.075, settle: 1.5, turn: 6, rest: 0.55, pace: 0.95 },
  { name: 'Hard', react: 0.24, err: 0.045, settle: 2.8, turn: 9, rest: 0.28, pace: 1.12 },
];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function route({ points, links }, from, to) { // A* over the waypoints
  const dist = (i, j) => Math.hypot(points[i][0] - points[j][0], (points[i][1] - points[j][1]) * 1.4, points[i][2] - points[j][2]);
  const g = new Map([[from, 0]]), came = new Map(), open = new Set([from]), done = new Set();
  while (open.size) {
    let at = -1, best = Infinity; for (const i of open) { const f = g.get(i) + dist(i, to); if (f < best) { best = f; at = i; } }
    if (at === to) { const p = [to]; while (came.has(p[0])) p.unshift(came.get(p[0])); return p; }
    open.delete(at); done.add(at);
    for (const j of links[at]) { if (done.has(j)) continue; const c = g.get(at) + dist(at, j); if (c < (g.get(j) ?? Infinity)) { g.set(j, c); came.set(j, at); open.add(j); } }
  }
  return null;
}
function nearest({ points, dead }, x, y, z) { let b = 0, m = Infinity; points.forEach((w, i) => { if (dead.has(i)) return; const d = Math.hypot(w[0] - x, (w[1] - y) * 3, w[2] - z); if (d < m) { m = d; b = i; } }); return b; }

export class Bot {
  constructor(me, match) { this.me = me; this.match = match; this.seed = Math.floor(match.random() * 1e6); }
  spawned(now) {
    const { me } = this; Object.assign(this, { p: { x: me.x, y: me.y, z: me.z }, fall: { vy: 0, grounded: true }, yaw: me.yaw, pitch: 0, vx: 0, vz: 0, path: null, foe: null, seenAt: -1e9, last: null, react: 0, track: 0, burst: 0, wait: 0, side: this.match.random() < 0.5 ? 1 : -1, flip: 0, look: 0, tall: 1.66, squat: 0, ex: 0, ey: 0, stuck: 0, kick: 0 });
    this.pose(now);
  }
  hit(by, now) { if (!this.foe || this.match.random() < 0.5) { this.last = { x: by.x, y: by.y, z: by.z }; this.seenAt = now; this.alert = now; } }

  think(dt, now) {
    const { me, match, p } = this, sk = SKILLS[match.skill] ?? SKILLS[1], gun = gunFor(me.who), rnd = match.random, eye = { x: p.x, y: p.y + this.tall, z: p.z };
    // Look around about ten times a second.
    if (now >= this.look) {
      this.look = now + 90 + rnd() * 40; let best = null, score = Infinity;
      for (const o of match.players.values()) {
        if (o === me || o.dead || !o.pose || o.shield > now) continue;
        const [x, y, z] = o.pose.eye, d = Math.hypot(x - eye.x, y - eye.y, z - eye.z), off = Math.abs(wrap(Math.atan2(-(x - eye.x), -(z - eye.z)) - this.yaw));
        if (d > 45 || (off > (now - (this.alert ?? -1e9) < 1500 ? 2.6 : 1.15) && d > 2.5 && o !== this.foe)) continue;
        const mid = { x, y: o.pose.f + (y - o.pose.f) * 0.72, z }; if (!sees(eye, { x, y, z }) && !sees(eye, mid)) continue;
        const v = d * (o === this.foe ? 0.6 : 1); if (v < score) { score = v; best = o; }
      }
      if (best) { if (best !== this.foe) { this.react = sk.react * (0.7 + rnd() * 0.7) * (now - this.seenAt < 1500 ? 0.5 : 1); this.track = 0; const a = rnd() * 6.283; this.ex = Math.cos(a); this.ey = Math.sin(a) * 0.6; } this.foe = best; this.seenAt = now; this.last = { x: best.x, y: best.y, z: best.z }; }
      else { if (this.foe) this.path = null; this.foe = null; for (const n of match.noise) if (n.id !== me.id && Math.hypot(n.x - p.x, n.z - p.z) < 17 && now - this.seenAt > 1200) { this.last = { x: n.x, y: n.y - 1.5, z: n.z }; this.seenAt = now; this.path = null; } }
    }
    const foe = this.foe && !this.foe.dead && this.foe.pose ? this.foe : null, hurt = me.hp < 38;
    let gx = 0, gz = 0, wantYaw = this.yaw, wantPitch = 0;
    if (foe) {
      const [x, y, z] = foe.pose.eye, dx = x - eye.x, dz = z - eye.z, flat = Math.hypot(dx, dz), aimY = foe.pose.f + (y - foe.pose.f) * (match.skill > 1 ? 0.86 : 0.74), prefer = gun.pellets > 1 ? 5 : gun.type === 'rifle' ? 14 : 9;
      this.track += dt; this.react -= dt;
      const e = sk.err * Math.exp(-this.track * sk.settle) + sk.err * 0.16 + Math.hypot(this.vx, this.vz) * 0.0035 + this.kick * 0.02;
      this.ex += (rnd() - 0.5) * dt * 6; this.ey += (rnd() - 0.5) * dt * 6; const el = Math.hypot(this.ex, this.ey) || 1; if (el > 1) { this.ex /= el; this.ey /= el; }
      wantYaw = Math.atan2(-dx, -dz) + this.ex * e; wantPitch = Math.atan2(aimY - eye.y, flat) + this.ey * e;
      // Strafe, close in or back off, but never into a wall or over an edge.
      if (now > this.flip) { this.flip = now + 500 + rnd() * 1100; if (rnd() < 0.65) this.side *= -1; this.squat = flat > 7 && rnd() < 0.25 ? 1 : 0; }
      const fx = dx / (flat || 1), fz = dz / (flat || 1), push = hurt ? -0.9 : clamp((flat - prefer) / 4, -0.8, 0.9);
      gx = fx * push - fz * this.side * 0.75; gz = fz * push + fx * this.side * 0.75;
      const nx = p.x + gx * 0.7, nz = p.z + gz * 0.7; if (blocked(nx, nz, p.y, 1.6, 0.3) || groundAt(nx, nz, p.y) < p.y - 0.6) { this.side *= -1; gx = gz = 0; }
      const off = Math.hypot(wrap(this.yaw - Math.atan2(-dx, -dz)) * Math.cos(this.pitch), this.pitch - Math.atan2(aimY - eye.y, flat));
      this.wait -= dt;
      if (this.react <= 0 && this.wait <= 0 && off < Math.max(0.35 / Math.max(flat, 1), 0.03) * 1.7 && me.loading <= now && me.ammo > 0) this.shoot(now, gun, sk, flat);
    } else {
      this.squat = 0; this.track = 0;
      if (!this.path?.length) {
        const map = match.map, here = nearest(map, p.x, p.y, p.z); let goal;
        if (this.last && now - this.seenAt < 9000 && !hurt) { goal = nearest(map, this.last.x, this.last.y, this.last.z); this.last = null; }
        else do goal = Math.floor(rnd() * map.points.length); while (map.dead.has(goal));
        this.path = route(map, here, goal) ?? [here]; if (this.path.length > 1 && Math.hypot(map.points[here][0] - p.x, map.points[here][2] - p.z) < 0.5) this.path.shift();
      }
      const w = match.map.points[this.path[0]], dx = w[0] - p.x, dz = w[2] - p.z, d = Math.hypot(dx, dz);
      if (d < 0.4) { this.path.shift(); this.stuck = 0; }
      else { gx = dx / d; gz = dz / d; this.stuck += dt; if (this.stuck > 4) { this.path = null; this.stuck = 0; } }
      wantYaw = d > 0.2 ? Math.atan2(-dx, -dz) + Math.sin(now / 900 + this.seed) * 0.35 : this.yaw;
      if (me.ammo < gun.mag * 0.45) match.reload(me, now);
    }
    if (me.ammo <= 0) match.reload(me, now);
    // Keep out of each other's way.
    for (const o of match.players.values()) if (o !== me && !o.dead && Math.abs(o.y - p.y) < 1) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < 0.8 && d > 0.01) { gx += dx / d * (0.8 - d) * 2.5; gz += dz / d * (0.8 - d) * 2.5; } }
    const l = Math.hypot(gx, gz), v = WALK * sk.pace * (this.squat ? 0.35 : 1), k = 1 - Math.exp(-dt * 8); if (l > 1) { gx /= l; gz /= l; }
    this.vx += (gx * v - this.vx) * k; this.vz += (gz * v - this.vz) * k; walk(p, this.vx * dt, this.vz * dt, dt, this.fall);
    const max = sk.turn * dt, dy = wrap(wantYaw - this.yaw), dp = wantPitch - this.pitch; this.yaw = wrap(this.yaw + clamp(dy * Math.min(1, dt * 12), -max, max)); this.pitch += clamp(dp * Math.min(1, dt * 12), -max, max);
    this.tall += ((this.squat ? 1.15 : 1.66) - this.tall) * (1 - Math.exp(-dt * 7)); this.kick *= Math.exp(-dt * 7);
    this.pose(now);
  }
  shoot(now, gun, sk, flat) {
    const { me, match } = this, rnd = match.random; if (now - me.fired < gun.gap * 1000) return;
    if (this.burst <= 0) this.burst = gun.auto ? 3 + Math.floor(rnd() * (flat < 7 ? 8 : 4)) : 1 + Math.floor(rnd() * 3);
    this.kick = Math.min(2, this.kick + 1); this.pose(now); match.fire(me, now, { n: (this.seed++) | 0, wide: 1 + this.kick * 0.25 });
    if (--this.burst <= 0) this.wait = sk.rest * (0.6 + rnd() * 0.9); else if (!gun.auto) this.wait = 0.09 + rnd() * 0.16 / sk.pace;
  }
  pose(now) {
    const { me, p } = this, cy = Math.cos(this.yaw / 2), sy = Math.sin(this.yaw / 2), cx = Math.cos(this.pitch / 2), sx = Math.sin(this.pitch / 2), q = [cy * sx, sy * cx, -sy * sx, cy * cx];
    const e = [p.x, p.y + this.tall, p.z], at = (x, y, z) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [e[0] + x + w * tx + b * tz - c * ty, e[1] + y + w * ty + c * tx - a * tz, e[2] + z + w * tz + a * ty - b * tx, ...q]; };
    const gun = gunFor(me.who), s = gun.support, want = aside({ x: e[0], y: e[1], z: e[2] }, q, [0.15, -0.2, -0.42], gun.muzzle), was = (this.gunAt ??= { back: 0, dip: 0, side: 0 }); for (const n in want) was[n] += (want[n] - was[n]) * 0.4; const { back, dip, side } = was, R = [0.15 * (1 - side * 0.7), -0.2 + drop(dip), -0.42 + back], cd = Math.cos(dip), sd = Math.sin(dip), h = Math.sin(-dip / 2), k = Math.cos(dip / 2);
    const low = [q[0] * k + q[3] * h, q[1] * k + q[2] * h, q[2] * k - q[1] * h, q[3] * k - q[0] * h], tilt = (p) => [...p.slice(0, 3), ...low]; // the gun dips in front of a wall
    this.match.place(me, { eye: [...e, ...q], R: tilt(at(...R)), L: s ? tilt(at(R[0] + s[0], R[1] + s[1] * cd + s[2] * sd, R[2] + s[2] * cd - s[1] * sd)) : null, scale: 1, who: me.who, fit: me.fit, f: p.y, two: !!s }, now);
  }
}
