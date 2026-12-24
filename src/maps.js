// The maps, and how each match gets its own version of one: cover, closed doors and spawn points are drawn from a seed.
// Everyone in a room gets the same { id, seed, picks } from the server, so everyone stands in the same place.
import { kit } from './arena.js';
import { Space, use, blocked, castWorld } from './physics.js';
import { POINTS, LINKS } from './nav.js';
import depot from './maps/depot.js';
import rooftops from './maps/rooftops.js';
import mall from './maps/mall.js';

export const MAPS = { depot, rooftops, mall };
export const MAP_IDS = Object.keys(MAPS);
export const random = (seed) => { let a = (Math.imul(seed | 0, 48271) ^ 0x5bd1e995) & 0x7fffffff || 1; return () => (a = (a * 16807) % 2147483647) / 2147483647; };

const bases = {}, made = new Map();
function base(id) { // the part of a map that never changes; its light is baked
  if (bases[id]) return bases[id]; const def = MAPS[id], points = def.points ?? POINTS[id] ?? [], k = kit(), more = def.build(k) ?? {};
  return bases[id] = { ...def, ...more, solids: k.solids, ramps: k.ramps, props: k.props, points, links: LINKS[id] ?? points.map(() => []) };
}
export const plain = (id) => { const b = base(id); return { ...b, seed: 0, picks: [], spawns: b.spawns }; }; // the bare map, for the tools

const PERSON = 0.34; // half a person, with a little air
function hits(s, x, z, y0, y1, grow = PERSON) { if (s.y >= y1 || s.y + s.h <= y0) return false; const c = Math.cos(s.r), n = Math.sin(s.r), dx = x - s.x, dz = z - s.z; return Math.abs(dx * c - dz * n) < s.w / 2 + grow && Math.abs(dx * n + dz * c) < s.d / 2 + grow; }
function crosses(s, a, b) { // does the walk from a to b run into this box?
  if (s.y >= Math.max(a[1], b[1]) + 1.7 || s.y + s.h <= Math.min(a[1], b[1]) + 0.42) return false;
  const c = Math.cos(s.r), n = Math.sin(s.r), P = (p) => [(p[0] - s.x) * c - (p[2] - s.z) * n, (p[0] - s.x) * n + (p[2] - s.z) * c], A = P(a), B = P(b), H = [s.w / 2 + PERSON, s.d / 2 + PERSON]; let t0 = 0, t1 = 1;
  for (let i = 0; i < 2; i++) { const d = B[i] - A[i]; if (Math.abs(d) < 1e-9) { if (Math.abs(A[i]) > H[i]) return false; continue; } let p = (-H[i] - A[i]) / d, q = (H[i] - A[i]) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return false; }
  return true;
}
const whole = (points, links, dead) => { // can everyone still get from everywhere to everywhere?
  const live = points.map((_, i) => i).filter((i) => !dead.has(i)), walk = (A) => { const q = [live[0]], v = new Set(q); while (q.length) for (const j of A[q.pop()]) if (!v.has(j)) { v.add(j); q.push(j); } return v.size; };
  const back = points.map(() => []); links.forEach((l, i) => l.forEach((j) => back[j].push(i))); return walk(links) === live.length && walk(back) === live.length;
};

export function layout({ id, seed, picks }) {
  const key = id + ':' + seed; if (made.has(key)) return made.get(key);
  const b = base(id), slots = b.slots ?? [], solids = [...b.solids], props = [...b.props], chosen = []; let links = b.links, dead = new Set();
  slots.forEach((options, i) => {
    const rnd = random(seed * 131 + i * 7919 + 17); rnd(); let n = Math.floor(rnd() * options.length), at = picks ? picks[i] : n;
    for (let tries = 0; tries <= options.length; tries++, at = (at + 1) % options.length) {
      if (at < 0 || at === undefined) { at = -1; break; } if (!options[at]) break;
      const k = kit(true); options[at](k, random(seed * 131 + i * 7919 + 9001 + at)); let L = links, D = dead;
      if (b.links.some((l) => l.length)) { // leave out anything that would wall somebody in
        D = new Set(dead); b.points.forEach((p, j) => { if (k.solids.some((s) => hits(s, p[0], p[2], p[1] + 0.42, p[1] + 1.7))) D.add(j); });
        L = links.map((l, j) => (D.has(j) ? [] : l.filter((m) => !D.has(m) && !k.solids.some((s) => crosses(s, b.points[j], b.points[m])))));
        if (!picks && !whole(b.points, L, D)) { if (tries === options.length) { at = -1; break; } continue; }
      }
      links = L; dead = D; solids.push(...k.solids); props.push(...k.props); break;
    }
    chosen.push(at);
  });
  const map = { ...b, seed, picks: chosen, solids, props, links, dead, wire: { id, seed, picks: chosen } }; map.space = new Space(map); let spots = null;
  // Starting points: the map's own corners plus a fresh handful from anywhere there is room to stand.
  Object.defineProperty(map, 'spawns', { get() {
    if (spots) return spots; use(map.space); const rnd = random(seed * 977 + 5), free = (x, y, z) => !blocked(x, z, y, 1.7, 0.42), pool = [...b.spawns.filter(([x, y, z]) => free(x, y, z)).map((s) => [rnd() * 0.75, s]), ...b.points.filter(([x, y, z], i) => !dead.has(i) && free(x, y, z) && !b.ramps.some((r) => x > Math.min(r.x0, r.x1) - 0.3 && x < Math.max(r.x0, r.x1) + 0.3 && z > Math.min(r.z0, r.z1) - 0.3 && z < Math.max(r.z0, r.z1) + 0.3)).map((p) => [rnd(), p])].sort((p, q) => p[0] - q[0]);
    spots = []; for (const [, s] of pool) { if (spots.length >= 24) break; const [x, y, z] = s; if (spots.some((o) => Math.hypot(o[0] - x, (o[1] - y) * 2, o[2] - z) < 4)) continue; let yaw = s[3]; if (yaw === undefined) { let far = -1; const turn = rnd(); for (let i = 0; i < 10; i++) { const a = (i + turn) * 0.6283, h = Math.min(12, castWorld({ x, y: y + 1.5, z }, { x: -Math.sin(a), y: 0, z: -Math.cos(a) }, 12)?.t ?? 12) + rnd() * 3; if (h > far) { far = h; yaw = a; } } } spots.push([x, y, z, yaw]); }
    return spots;
  } });
  made.set(key, map); if (made.size > 40) made.delete(made.keys().next().value); return map;
}
// A map for the next match: never the same one twice in a row, unless the host asked for one.
export function choose(want, last, rnd = Math.random) { const pool = MAP_IDS.filter((k) => k !== last || MAP_IDS.length === 1), id = MAPS[want] ? want : pool[Math.floor(rnd() * pool.length)]; return layout({ id, seed: 1 + Math.floor(rnd() * 1e6) }); }
