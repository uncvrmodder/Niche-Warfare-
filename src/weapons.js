// What each character carries, plus the shot maths the browser and the server must agree on.
import { LOOKS } from './looks.js';
import { GUNS } from './guns.js';

const RANGE = { pistol: 32, heavy: 36, revolver: 42, smg: 25, shotgun: 10, rifle: 50 }; // metres before damage starts to fade
const SIGHT = { goldie: 0.0865, pump: 0.0845, stitch: 0.0865, wheel: 0.1055, nightshift: 0.1107, hopper: 0.1077, twobit: 0.077, redwood: 0.101, deadweight: 0.0995, drumline: 0.1147, headliner: 0.1362, loudmouth: 0.099, heartthrob: 0.0955, afterparty: 0.0965 }; // height of the line of sight: over the post, or through the dot
const BUTT = { hopper: 0.23, redwood: 0.31, drumline: 0.24, headliner: 0.15, loudmouth: 0.21, nightowl: 0.21, afterparty: 0.21 }; // how far the stock reaches behind the hand
export const TABLE = Object.fromEntries(Object.entries(GUNS).map(([id, g]) => [id, { ...g, id, sight: SIGHT[id] ?? g.sight ?? g.muzzle[1] + 0.026, near: id === 'loudmouth' ? 0.26 : 0.2, hold: g.support ? Math.min(0.43, Math.max(0.3, Math.min(0.67 + g.support[2], (BUTT[id] ?? 0) + 0.2))) : 0.4, gap: g.rate, support: g.support ?? null, range: RANGE[g.sound] ?? 30, kick: g.recoil.pitch / 0.16 }]));
export const gunFor = (who) => TABLE[LOOKS[who]?.gun] ?? TABLE.goldie;
export const ZONES = { head: 1.7, body: 1, legs: 0.75 };

export function seeded(n) { // small deterministic random, the same on both sides of a match
  let a = (n * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Every pellet of one trigger pull. `wide` is how unsteady the shooter is (1 = standing still, unaimed).
export function pellets(dir, gun, seed, wide = 1) {
  const r = seeded(seed), up = Math.abs(dir.y) > 0.99 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  let ax = dir.y * up.z - dir.z * up.y, ay = dir.z * up.x - dir.x * up.z, az = dir.x * up.y - dir.y * up.x; const l = Math.hypot(ax, ay, az); ax /= l; ay /= l; az /= l;
  const bx = ay * dir.z - az * dir.y, by = az * dir.x - ax * dir.z, bz = ax * dir.y - ay * dir.x, out = [];
  for (let i = 0; i < gun.pellets; i++) {
    const s = gun.spread * (gun.pellets > 1 ? 0.55 + 0.45 * wide : wide) * Math.sqrt(r()), a = r() * Math.PI * 2, u = Math.cos(a) * s, v = Math.sin(a) * s;
    const x = dir.x + ax * u + bx * v, y = dir.y + ay * u + by * v, z = dir.z + az * u + bz * v, k = 1 / Math.hypot(x, y, z);
    out.push({ x: x * k, y: y * k, z: z * k });
  }
  return out;
}

// ---- Where a bullet can touch a person ---------------------------------------------------------------
function capsule(o, d, a, b, r, max) { // distance along the ray to a capsule, or Infinity
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, ox = o.x - a.x, oy = o.y - a.y, oz = o.z - a.z;
  const bb = bx * bx + by * by + bz * bz, bd = bx * d.x + by * d.y + bz * d.z, bo = bx * ox + by * oy + bz * oz, od = ox * d.x + oy * d.y + oz * d.z, oo = ox * ox + oy * oy + oz * oz;
  const A = bb - bd * bd, B = bb * od - bo * bd, C = bb * oo - bo * bo - r * r * bb, h = B * B - A * C;
  if (h >= 0 && A > 1e-9) { const t = (-B - Math.sqrt(h)) / A, y = bo + t * bd; if (y > 0 && y < bb && t > 0) return t < max ? t : Infinity; }
  let best = Infinity;
  for (const e of [a, b]) { const x = o.x - e.x, y = o.y - e.y, z = o.z - e.z, q = x * d.x + y * d.y + z * d.z, k = q * q - (x * x + y * y + z * z - r * r); if (k >= 0) { const t = -q - Math.sqrt(k); if (t > 0 && t < max) best = Math.min(best, t); } }
  return best;
}
// body: { eye: [x,y,z,qx,qy,qz,qw], f: floor height, scale }. Returns { t, zone } or null.
export function castBody(o, d, body, max) {
  const [x, y, z, qx, qy, qz, qw] = body.eye, k = body.scale ?? 1, f = body.f ?? 0;
  const back = { x: 2 * (qx * qz + qw * qy), z: 1 - 2 * (qx * qx + qy * qy) }, n = Math.hypot(back.x, back.z) || 1, cx = x + back.x / n * 0.09 * k, cz = z + back.z / n * 0.09 * k;
  const tall = y - f, P = (h) => ({ x: cx, y: f + h, z: cz });
  let best = null; const test = (a, b, r, zone) => { const t = capsule(o, d, a, b, r * k, max); if (t < (best?.t ?? max)) best = { t, zone }; };
  test(P(tall - 0.05 * k), P(tall + 0.06 * k), 0.125, 'head');
  test(P(tall * 0.62), P(tall - 0.38 * k), 0.2, 'body');
  test(P(0.16), P(tall * 0.55), 0.17, 'legs');
  return best;
}
