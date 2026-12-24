import test from 'node:test';
import assert from 'node:assert/strict';
import { SPAWNS, WAYPOINTS } from '../src/arena.js';
import { groundAt, blocked, walk } from '../src/physics.js';
import { LINKS } from '../src/nav.js';
import { links } from '../tools/bake-nav.mjs';
import { Match } from '../src/match.js';

test('every spawn point and waypoint has a floor and room to stand', () => {
  for (const [x, y, z] of [...SPAWNS, ...WAYPOINTS]) { assert.ok(Math.abs(groundAt(x, z, y + 0.1) - y) < 0.05, `${x},${y},${z}`); assert.ok(!blocked(x, z, y, 1.7, 0.3), `${x},${y},${z}`); }
});
test('the walking routes match the map and nowhere is cut off', () => {
  assert.deepEqual(LINKS, links());
  const reach = (A) => { const q = [0], v = new Set(q); while (q.length) for (const j of A[q.pop()]) if (!v.has(j)) { v.add(j); q.push(j); } return v.size; };
  const back = LINKS.map(() => []); LINKS.forEach((l, i) => l.forEach((j) => back[j].push(i)));
  assert.equal(reach(LINKS), WAYPOINTS.length); assert.equal(reach(back), WAYPOINTS.length);
});
test('walking blindly never leaves the map', () => {
  let a = 1; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
  for (const [x, y, z] of SPAWNS) { const p = { x, y, z }, s = { vy: 0, grounded: true }; let d = 0; for (let i = 0; i < 1500; i++) { if (i % 40 === 0) d = rnd() * 6.28; walk(p, Math.cos(d) * 0.08, Math.sin(d) * 0.08, 1 / 60, s); assert.ok(p.y > -1.2 && Math.abs(p.x) < 21.6 && p.z > -15.2 && p.z < 17, JSON.stringify(p)); } }
});
test('a match ends at the kill limit, shows the board and starts again', () => {
  const m = new Match({ bots: 5, skill: 2, limit: 3 }), seen = []; m.all = (x) => seen.push(x.type); let t = 0;
  while (m.phase === 'play' && t < 400000) m.step(t += 50); assert.equal(m.phase, 'over'); assert.equal(m.players.get(m.board()[0]).score, 3);
  while (m.phase === 'over' && t < 500000) m.step(t += 50); assert.ok(seen.includes('begin')); assert.ok([...m.players.values()].every((p) => p.score === 0 && !p.dead));
});
