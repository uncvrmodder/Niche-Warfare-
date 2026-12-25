// Keeps guns and hands on the right side of walls. Plain maths, shared by the screen player, the headset player, bots and the server.
import { castSolid, nudge } from './physics.js';

const SLACK = 0.05, BACK = 0.2, STOW = 1.68; // metres of air kept in front of the barrel, and how far the hand can be drawn in before the gun has to dip
const turn = ([a, b, c, w], x, y, z) => { const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return { x: x + w * tx + b * tz - c * ty, y: y + w * ty + c * tx - a * tz, z: z + w * tz + a * ty - b * tx }; };

// Screen players and bots: how much too far a level gun would reach. eye {x,y,z}, q its turn, hand [x,y,z] from the eye, muzzle from the hand.
export function reach(eye, q, hand, muzzle) {
  const f = turn(q, 0, 0, -1), need = -hand[2] - muzzle[2] + SLACK; let free = need;
  for (const [x, y] of [[hand[0], hand[1] + muzzle[1]], [hand[0], hand[1] - 0.06], [hand[0] * 0.4, hand[1] * 0.4]]) { const o = turn(q, x, y, 0); o.x += eye.x; o.y += eye.y; o.z += eye.z; const w = castSolid(o, f, need); if (w) free = Math.min(free, w.t); }
  return need - free;
}
// What to do about it: draw the hand in first, then dip the barrel, or raise it when something low is in the way. { back, dip, side }: metres, radians, and 1 when the hand has to come in to the middle.
export function aside(eye, q, hand, muzzle) {
  const over = Math.max(0, reach(eye, q, hand, muzzle)), m = Math.hypot(muzzle[1], muzzle[2]) + SLACK; if (!over && good(eye, q, hand, muzzle, 0, 0, 0)) return { back: 0, dip: 0, side: 0 };
  const left = Math.max(0, over - BACK), need = left ? Math.acos(Math.max(0.1, Math.min(1, (m - left) / m))) : 0;
  for (const side of [0, 1]) for (const [back, dip] of [[Math.min(BACK, over), need], ...(left ? [[BACK, need + 0.2], [0.27, 1.25]] : [[BACK, 0.35]]), [0.27, 1.5], [BACK, -need], [BACK, -0.7], [BACK, -1.1], [0.36, 1.5], [0.36, STOW], [0.27, -1.45], [0.36, -1.5]]) if (good(eye, q, hand, muzzle, back, dip, side)) return { back, dip, side };
  return { back: 0.36, dip: STOW, side: 1 };
}
export const drop = (dip) => -0.13 * Math.min(1, Math.max(0, dip)) - Math.max(0, dip - 1.5) * 2.4; // a dipped gun is also held lower, down by the hip when there is no room at all
export function place(q, [x, y0, z], muzzle, back, dip, side) { // where hand and barrel end up, from the eye
  const c = Math.cos(dip), s = Math.sin(dip), y = y0 + drop(dip), h = turn(q, x * (1 - side * 0.7), y, z + back), t = turn(q, x * (1 - side * 0.7), y + muzzle[1] * c + muzzle[2] * s, z + back + muzzle[2] * c - muzzle[1] * s); return [h, t];
}
function good(eye, q, hand, muzzle, back, dip, side) { const [h, t] = place(q, hand, muzzle, back, dip, side).map((p) => ({ x: p.x + eye.x, y: p.y + eye.y, z: p.z + eye.z })), k = 1 + 0.02 / Math.hypot(muzzle[1], muzzle[2]); return clear(eye, h) && clear(h, { x: h.x + (t.x - h.x) * k, y: h.y + (t.y - h.y) * k, z: h.z + (t.z - h.z) * k }); }

// Headset players: the real hand may be past a wall. Returns how far to move hand and gun back so that both stay on this side.
// eye {x,y,z}; hand {x,y,z}; tip {x,y,z}, the end of the barrel (or the same as hand for an empty one).
export function stopAtWalls(eye, hand, tip) {
  const off = { x: 0, y: 0, z: 0 }, at = (p) => ({ x: p.x + off.x, y: p.y + off.y, z: p.z + off.z }), long = Math.hypot(tip.x - hand.x, tip.y - hand.y, tip.z - hand.z), from = { x: eye.x, y: eye.y - 0.16, z: eye.z };
  const ray = (a, b, room) => { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z); if (l < 1e-4) return false; d.x /= l; d.y /= l; d.z /= l; const w = castSolid(a, d, l + room); if (!w) return false; const deep = Math.max(0, -(d.x * w.nx + d.y * w.ny + d.z * w.nz) * (l - w.t)) + room; off.x += w.nx * deep; off.y += w.ny * deep; off.z += w.nz * deep; return true; };
  for (let i = 0; i < 6; i++) {
    let hit = ray(from, at(hand), 0.05); if (long > 0.02) hit = ray(at(hand), at(tip), 0.025) || hit;
    for (let k = 0, n = long > 0.02 ? 5 : 1; k < n; k++) { const t = n > 1 ? k / (n - 1) : 0, p = at({ x: hand.x + (tip.x - hand.x) * t, y: hand.y + (tip.y - hand.y) * t, z: hand.z + (tip.z - hand.z) * t }), m = nudge(p, k ? 0.028 : 0.05); if (m) { off.x += m.x; off.y += m.y; off.z += m.z; hit = true; } }
    if (!hit) return off;
  }
  // Wedged into a corner: bring it back towards the body until it is clear.
  for (let t = 0.8; t > 0; t -= 0.2) { const o = { x: (from.x - hand.x) * (1 - t), y: (from.y - hand.y) * (1 - t), z: (from.z - hand.z) * (1 - t) }, h = { x: hand.x + o.x, y: hand.y + o.y, z: hand.z + o.z }, e = { x: tip.x + o.x, y: tip.y + o.y, z: tip.z + o.z }; if (clear(from, h) && clear(h, e)) return o; }
  return { x: from.x - hand.x, y: from.y - hand.y - 0.15, z: from.z - hand.z };
}
export function clear(a, b) { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z); if (l < 1e-4) return true; d.x /= l; d.y /= l; d.z /= l; return !castSolid(a, d, l); }
