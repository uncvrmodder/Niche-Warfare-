import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_IDS, layout } from '../src/maps.js';
import { use, pushOut, groundAt, headroom } from '../src/physics.js';
import { aside, place, stopAtWalls, clear } from '../src/hold.js';
import { TABLE } from '../src/weapons.js';

const rot = ([a, b, c, w], x, y, z) => { const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return { x: x + w * tx + b * tz - c * ty, y: y + w * ty + c * tx - a * tz, z: z + w * tz + a * ty - b * tx }; };
const quat = (yaw, pitch) => { const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2); return [cy * sx, sy * cx, -sy * sx, cy * cx]; }, add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
for (const id of MAP_IDS) {
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, m = layout({ id, seed: 11 }), spots = []; use(m.space);
  // Stand people right up against things
  for (const [x, y, z] of m.points) for (let i = 0; i < 6; i++) { const a = rnd() * 6.28, p = { x: x + Math.cos(a) * 1.6, z: z + Math.sin(a) * 1.6 }; pushOut(p, y); if (Math.hypot(p.x - x, p.z - z) < 2.4 && Math.abs(groundAt(p.x, p.z, y + 0.1) - y) < 0.05 && headroom(p.x, p.z, y) > 1.8 && clear({ x, y: y + 1.4, z }, { x: p.x, y: y + 1.4, z: p.z })) spots.push([p.x, y, p.z]); }
  test(id + ': a gun on a screen or with a bot never goes through anything', () => {
    let bad = 0, n = 0; for (const [x, y, z] of spots) for (const gun of ['goldie', 'pump', 'redwood', 'wheel']) { const g = TABLE[gun], yaw = rnd() * 6.28, pitch = (rnd() - 0.5) * 0.7, q = quat(yaw, pitch), eye = { x, y: y + 1.66, z }, hand = [0.15, -0.2, -0.42]; const { back, dip, side } = aside(eye, q, hand, g.muzzle), [h, t] = place(q, hand, g.muzzle, back, dip, side).map((p) => add(eye, p)); n++; if (!clear(eye, h) || !clear(h, t)) bad++; }
    assert.ok(n > 300); assert.ok(bad / n < 0.01, `${bad} of ${n}`);
  });
  test(id + ': in a headset hands and barrels stop at the surface', () => {
    let bad = 0, n = 0, moved = 0; for (const [x, y, z] of spots) for (const gun of ['goldie', 'pump', 'redwood']) { const g = TABLE[gun], eye = { x, y: y + 1.66, z }, a = rnd() * 6.28, r = 0.2 + rnd() * 0.5, hand = { x: x + Math.cos(a) * r, y: y + 0.9 + rnd() * 0.9, z: z + Math.sin(a) * r }, q = quat(rnd() * 6.28, (rnd() - 0.5) * 2), tip = add(hand, rot(q, ...g.muzzle)), o = stopAtWalls(eye, hand, tip), h = add(hand, o), t = add(tip, o), from = { ...eye, y: eye.y - 0.16 }; n++; if (Math.hypot(o.x, o.y, o.z) > 0.001) moved++; else if (!clear(from, hand) || !clear(hand, tip)) assert.fail('left inside a wall'); if (!clear(from, h) || !clear(h, t)) bad++; }
    assert.ok(moved > 50); assert.ok(bad / n < 0.01, `${bad} of ${n}, ${moved} moved`);
  });
}
