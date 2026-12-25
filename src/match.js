// One match: who is in it, where they are, who shot whom, the score and the clock.
// The server runs this for online rooms and the browser runs the same thing for solo play, so there is one set of rules.
import { LOOKS } from './looks.js';
import { RULES } from './arena.js';
import { choose, layout } from './maps.js';
import { castWorld, blocked, groundAt, sees, use } from './physics.js';
import { castBody, gunFor, pellets, ZONES } from './weapons.js';
import { Bot, BOT_NAMES } from './bots.js';

export const TICK = 50, REWIND = 350;
const part = (a) => Array.isArray(a) && a.length === 7 && a.every(Number.isFinite) && Math.abs(Math.hypot(...a.slice(3)) - 1) < 0.02;
const r2 = (n) => Math.round(n * 100) / 100, r3 = (n) => Math.round(n * 1000) / 1000;
export const forward = ([, , , x, y, z, w]) => ({ x: -2 * (x * z + w * y), y: -2 * (y * z - w * x), z: -(1 - 2 * (x * x + y * y)) });
const cleanName = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').trim().slice(0, 12);

export function validPose(p, { x0, x1, z0, z1 }) {
  if (!p || !part(p.eye) || !Number.isFinite(p.f) || !Number.isFinite(p.scale) || p.scale < 0.8 || p.scale > 1.2 ||
    typeof p.who !== 'string' || !Object.hasOwn(LOOKS, p.who) || !Number.isInteger(p.fit) || !LOOKS[p.who].fits[p.fit]) return false;
  const [x, y, z] = p.eye, tall = y - p.f;
  if (tall < 0.35 || tall > 2.4 || x < x0 || x > x1 || z < z0 || z > z1) return false;
  const g = groundAt(x, z, p.f); if (g === -Infinity || p.f < g - 0.25 || p.f > g + 5) return false;
  if (blocked(x, z, Math.max(p.f, g), Math.min(tall, 1.2))) return false;
  return [p.R, p.L].every((a) => a === null || (part(a) && Math.hypot(a[0] - x, a[1] - y, a[2] - z) < 1.6));
}

export class Match {
  constructor({ bots = 0, skill = 1, limit = RULES.limit, minutes = RULES.minutes, now = 0, random = Math.random, map = 'random', first = null } = {}) {
    this.wantMap = map; this.map = first ? layout(first) : choose(map, null, random); this.nextMap = null; use(this.map.space);
    this.players = new Map(); this.next = 1; this.want = bots; this.skill = skill; this.limit = limit; this.length = minutes * 60000; this.random = random;
    this.phase = 'play'; this.ends = now + this.length; this.sent = -Infinity; this.last = now; this.noise = [];
    this.fill(now);
  }
  get humans() { return [...this.players.values()].filter((p) => !p.bot).length; }

  // Several matches can run side by side on different maps, so each says which one it means before it does anything.
  join(send, { name = '', vr = false, now = 0 } = {}) {
    use(this.map.space); const p = this.enter({ send, vr, name: cleanName(name) }, now);
    send({ type: 'welcome', id: p.id, limit: this.limit, phase: this.phase, map: this.map.wire });
    this.spawn(p, now); this.fill(now); return p;
  }
  enter(o, now) {
    const p = { id: this.next++, score: 0, deaths: 0, streak: 0, life: 0, fired: -Infinity, hp: RULES.hp, pose: null, who: null, dead: 0, hist: [], ammo: 0, loading: 0, hurt: -Infinity, shield: 0, moved: now, ...o };
    p.name ||= p.bot ? 'BOT' : 'PLAYER ' + p.id; this.players.set(p.id, p); return p;
  }
  leave(p, now = this.last) { use(this.map.space); this.players.delete(p.id); this.all({ type: 'left', id: p.id, name: p.name }); this.fill(now); }
  fill(now) { // bots make up the numbers and step aside for people
    const bots = [...this.players.values()].filter((p) => p.bot), need = Math.max(0, this.want - Math.max(0, this.humans - 1));
    for (const b of bots.slice(need)) { this.players.delete(b.id); this.all({ type: 'left', id: b.id }); }
    for (let i = bots.length; i < need; i++) {
      const taken = new Set([...this.players.values()].map((p) => p.name)), ids = Object.keys(LOOKS), used = new Set([...this.players.values()].map((p) => p.who));
      const free = ids.filter((k) => !used.has(k)), list = free.length ? free : ids, who = list[Math.floor(this.random() * list.length)];
      const p = this.enter({ bot: true, send() {}, name: BOT_NAMES.find((n) => !taken.has(n)), who, fit: Math.floor(this.random() * LOOKS[who].fits.length) }, now);
      p.brain = new Bot(p, this); this.spawn(p, now);
    }
  }
  all(msg, except) { for (const p of this.players.values()) if (p !== except && !p.bot) p.send(msg); }

  spawn(p, now) {
    const foes = [...this.players.values()].filter((o) => o !== p && !o.dead && o.pose);
    let best = null, top = -Infinity;
    for (const s of this.map.spawns) {
      let near = 40, seen = 0;
      for (const o of foes) { const [x, y, z] = o.pose.eye, d = Math.hypot(x - s[0], (y - s[1] - 1.6) * 2, z - s[2]); near = Math.min(near, d); if (d < 30 && !castWorld({ x: s[0], y: s[1] + 1.6, z: s[2] }, { x: (x - s[0]) / d, y: (y - s[1] - 1.6) / d, z: (z - s[2]) / d }, d - 0.3, true)) seen++; }
      const v = Math.min(near, 16) - seen * 40 + this.random() * 5 - (p.lastSpawn === s ? 6 : 0);
      if (v > top) { top = v; best = s; }
    }
    p.lastSpawn = best; const [x, y, z, yaw] = best;
    Object.assign(p, { x, y, z, yaw, hp: RULES.hp, pose: null, life: p.life + 1, shield: now + RULES.shield * 1000, moved: now, dead: 0, hist: [], loading: 0, ammo: gunFor(p.who).mag });
    p.send({ type: 'spawn', id: p.id, x, y, z, yaw, life: p.life }); p.brain?.spawned(now);
  }

  message(p, m, now) {
    if (!m || typeof m !== 'object') return;
    if (m.name !== undefined) { p.name = cleanName(m.name) || p.name; return; }
    use(this.map.space); if (m.life !== p.life || p.dead || !validPose(m, this.map.bounds)) return;
    const [x, , z] = m.eye;
    if (Math.hypot(x - p.x, z - p.z) > 0.45 + Math.min(now - p.moved, 1000) * 0.0085) { p.send({ type: 'correct', x: p.x, y: p.y, z: p.z }); return; }
    if (Math.hypot(x - p.x, z - p.z) < 0.6 && Math.abs(m.f - p.y) < 0.5 && !sees({ x: p.x, y: p.y + 1, z: p.z }, { x, y: m.f + 1, z })) { p.send({ type: 'correct', x: p.x, y: p.y, z: p.z }); return; } // nobody walks through a wall
    this.place(p, m, now);
    if (m.reload === true) this.reload(p, now);
    if (m.fire === true) this.fire(p, now, m);
  }
  place(p, { eye, R, L, scale, who, fit, f, two }, now) {
    if (who !== p.who) { p.who = who; p.ammo = gunFor(who).mag; p.loading = 0; }
    p.fit = fit; Object.assign(p, { x: eye[0], y: f, z: eye[2], moved: now, pose: { eye, R, L, scale, who, fit, f, two: !!two } });
    p.hist.push({ at: now, pose: p.pose }); while (p.hist.length > 24) p.hist.shift();
  }
  reload(p, now) { const g = gunFor(p.who); if (p.loading > now || p.ammo >= g.mag) return; p.loading = now + g.reload * 1000; this.all({ type: 'reload', id: p.id }, p); }

  fire(p, now, m) {
    const gun = gunFor(p.who), { eye, R } = p.pose;
    if (this.phase !== 'play' || !R || now - p.fired < gun.gap * 1000 - 18) return;
    if (p.loading) { if (now < p.loading - 120) return; p.loading = 0; p.ammo = gun.mag; }
    if (p.ammo <= 0) { this.reload(p, now); return; }
    p.ammo--; p.fired = now; p.shield = 0; this.noise.push({ x: p.x, y: p.y + 1.5, z: p.z, id: p.id, at: now });
    // On a screen the shot leaves from the eye along the crosshair; in a headset it leaves the tracked gun.
    const aim = p.vr ? R : eye, dir = forward(aim), o = { x: aim[0], y: aim[1], z: aim[2] };
    if (p.vr) { // a hand pushed through a wall cannot shoot from the other side
      const up = gun.muzzle[1], [qx, qy, qz, qw] = R.slice(3); o.x += 2 * (qx * qy - qw * qz) * up; o.y += (1 - 2 * (qx * qx + qz * qz)) * up; o.z += 2 * (qy * qz + qw * qx) * up;
      const e = { x: eye[0], y: eye[1], z: eye[2] }, l = Math.hypot(o.x - e.x, o.y - e.y, o.z - e.z);
      const w = l > 0.05 && castWorld(e, { x: (o.x - e.x) / l, y: (o.y - e.y) / l, z: (o.z - e.z) / l }, l); if (w) { this.all({ type: 'shot', id: p.id, n: p.fired | 0, o: [r3(e.x), r3(e.y), r3(e.z)], ends: [[r3(e.x + (o.x - e.x) / l * w.t), r3(e.y + (o.y - e.y) / l * w.t), r3(e.z + (o.z - e.z) / l * w.t), 0]], hits: [] }); return; } // the wall takes it
    }
    const seed = Number.isInteger(m.n) ? m.n : p.fired | 0, wide = Math.min(2.5, Math.max(0.25, Number.isFinite(m.wide) ? m.wide : 1));
    const at = Number.isFinite(m.at) ? Math.max(now - REWIND, Math.min(now, m.at)) : now, ends = [], hurt = new Map();
    for (const d of pellets(dir, gun, seed, wide)) {
      const w = castWorld(o, d, 80); let max = w ? w.t : 80, hit = null;
      for (const q of this.players.values()) {
        if (q === p || q.dead || !q.pose || q.shield > now) continue;
        const h = castBody(o, d, this.past(q, at), max); if (h) { max = h.t; hit = { q, zone: h.zone }; }
      }
      ends.push([r3(o.x + d.x * max), r3(o.y + d.y * max), r3(o.z + d.z * max), hit ? 1 : 0]);
      if (hit) { const c = hurt.get(hit.q) ?? { dmg: 0, zone: hit.zone }, far = Math.max(0.45, Math.min(1, 1.25 - max / (gun.range * 1.6))); c.dmg += gun.damage * (gun.pellets > 1 && hit.zone === 'head' ? 1.2 : ZONES[hit.zone]) * far; if (hit.zone === 'head') c.zone = 'head'; hurt.set(hit.q, c); }
    }
    const hits = [];
    for (const [q, { dmg, zone }] of hurt) {
      const n = Math.max(1, Math.round(dmg)); q.hp = Math.max(0, q.hp - n); q.hurt = now; hits.push([q.id, n, zone, q.hp]); q.brain?.hit(p, now);
      if (q.hp === 0) this.kill(p, q, zone, dir, now);
    }
    this.all({ type: 'shot', id: p.id, n: seed, o: [r3(o.x), r3(o.y), r3(o.z)], ends, hits });
  }
  past(q, at) { // where this player was when the shooter saw them
    const h = q.hist; for (let i = h.length - 1; i > 0; i--) if (h[i - 1].at <= at) {
      const a = h[i - 1], b = h[i], k = Math.min(1, (at - a.at) / Math.max(1, b.at - a.at)), eye = b.pose.eye.map((v, j) => (j < 3 ? a.pose.eye[j] + (v - a.pose.eye[j]) * k : v));
      return { ...b.pose, eye, f: a.pose.f + (b.pose.f - a.pose.f) * k };
    }
    return h[0]?.pose ?? q.pose;
  }
  kill(p, q, zone, dir, now) {
    p.score++; p.streak++; q.deaths++; q.streak = 0; q.dead = now + RULES.respawn * 1000;
    this.all({ type: 'kill', by: p.id, id: q.id, zone, gun: gunFor(p.who).id ?? gunFor(p.who).name, dir: [r2(dir.x), r2(dir.y), r2(dir.z)], streak: p.streak, pose: q.pose });
    if (p.score >= this.limit) this.finish(now);
  }
  finish(now) { this.phase = 'over'; this.ends = now + RULES.over * 1000; this.nextMap = choose(this.wantMap, this.map.id, this.random); this.all({ type: 'over', board: this.board(), next: this.nextMap.wire }); }
  board() { return [...this.players.values()].sort((a, b) => b.score - a.score || a.deaths - b.deaths).map((p) => p.id); }

  step(now) {
    use(this.map.space);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)); this.last = now;
    this.noise = this.noise.filter((n) => now - n.at < 700);
    if (now >= this.ends) {
      if (this.phase === 'play') this.finish(now);
      else { this.phase = 'play'; this.ends = now + this.length; for (const p of this.players.values()) Object.assign(p, { score: 0, deaths: 0, streak: 0 }); this.map = this.nextMap ?? this.map; this.nextMap = null; use(this.map.space); this.all({ type: 'begin', map: this.map.wire }); for (const p of this.players.values()) this.spawn(p, now); }
    }
    for (const p of this.players.values()) {
      if (p.dead) { if (now >= p.dead && this.phase === 'play') this.spawn(p, now); continue; }
      if (p.loading && now >= p.loading) { p.loading = 0; p.ammo = gunFor(p.who).mag; }
      if (p.hp < RULES.hp && now - p.hurt > RULES.regenAfter * 1000) p.hp = Math.min(RULES.hp, p.hp + RULES.regen * dt);
      if (this.phase === 'play') p.brain?.think(dt, now);
    }
    if (now - this.sent >= TICK - 2) { this.sent = now; this.all(this.state(now)); }
  }
  state(now) {
    const q = (a) => a && a.map(r3);
    return { type: 'state', at: Math.round(now), phase: this.phase, left: Math.max(0, Math.round(this.ends - now)), players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, bot: !!p.bot, hp: Math.ceil(p.hp), score: p.score, deaths: p.deaths, life: p.life, dead: !!p.dead, shield: p.shield > now,
      pose: p.pose && { ...p.pose, eye: q(p.pose.eye), R: q(p.pose.R), L: q(p.pose.L), f: r3(p.pose.f) } })) };
  }
}
