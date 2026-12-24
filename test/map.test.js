import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, MAP_IDS, layout, choose, plain } from '../src/maps.js';
import { groundAt, blocked, walk, use, Space, sees } from '../src/physics.js';
import { LINKS } from '../src/nav.js';
import { links } from '../tools/bake-nav.mjs';
import { Match } from '../src/match.js';

const SEEDS = [1, 2, 3, 44, 555, 6666, 77777, 123456];
const reach = (A, live) => { const q = [live[0]], v = new Set(q); while (q.length) for (const j of A[q.pop()]) if (!v.has(j)) { v.add(j); q.push(j); } return v.size; };
for (const id of MAP_IDS) {
  test(id + ': every spawn point and waypoint has a floor and room to stand', () => {
    const m = plain(id); use(new Space(m));
    for (const [x, y, z] of [...m.spawns, ...m.points]) { assert.ok(Math.abs(groundAt(x, z, y + 0.1) - y) < 0.05, `floor ${x},${y},${z}`); assert.ok(!blocked(x, z, y, 1.7, 0.3), `room ${x},${y},${z}`); }
  });
  test(id + ': the walking routes match the map', () => { assert.deepEqual(LINKS[id], links(id)); });
  test(id + ': every version can be walked end to end, with somewhere safe to start', () => {
    for (const seed of SEEDS) {
      const m = layout({ id, seed }), live = m.points.map((_, i) => i).filter((i) => !m.dead.has(i)), back = m.points.map(() => []); m.links.forEach((l, i) => l.forEach((j) => back[j].push(i)));
      assert.equal(reach(m.links, live), live.length); assert.equal(reach(back, live), live.length); assert.ok(live.length > m.points.length * 0.7, 'too much floor is covered');
      use(m.space); assert.ok(m.spawns.length >= 12, 'only ' + m.spawns.length + ' starting points');
      for (const [x, y, z] of m.spawns) { assert.ok(Math.abs(groundAt(x, z, y + 0.1) - y) < 0.05); assert.ok(!blocked(x, z, y, 1.7, 0.3)); }
      for (const [x, y, z] of m.spawns) assert.ok(m.spawns.some(([a, b, c]) => !sees({ x, y: y + 1.6, z }, { x: a, y: b + 1.6, z: c })), 'a start in sight of every other');
      const again = layout({ id, seed, picks: m.picks }); assert.deepEqual(again.picks, m.picks);
    }
  });
  test(id + ': walking blindly never leaves the map', () => {
    let a = 1; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647, m = layout({ id, seed: 7 }), b = m.bounds; use(m.space);
    for (const [x, y, z] of m.spawns) { const p = { x, y, z }, s = { vy: 0, grounded: true }; let d = 0; for (let i = 0; i < 1500; i++) { if (i % 40 === 0) d = rnd() * 6.28; if (s.grounded && rnd() < 0.02) { s.vy = 4.6; s.grounded = false; } walk(p, Math.cos(d) * 0.08, Math.sin(d) * 0.08, 1 / 60, s); assert.ok(p.y >= b.y0 && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1, JSON.stringify(p)); } }
  });
}
test('two places never come up twice in a row, and a chosen one always does', () => {
  let last = null; if (MAP_IDS.length > 1) for (let i = 0; i < 60; i++) { const m = choose('random', last); assert.notEqual(m.id, last); last = m.id; }
  for (const id of MAP_IDS) assert.equal(choose(id, id).id, id); assert.ok(Object.values(MAPS).every((m) => m.name));
});
test('a match ends at the kill limit, shows the board and starts again somewhere else', () => {
  const m = new Match({ bots: 5, skill: 2, limit: 3 }), seen = [], was = m.map.wire; m.all = (x) => seen.push(x); let t = 0;
  while (m.phase === 'play' && t < 600000) m.step(t += 50); assert.equal(m.phase, 'over'); assert.equal(m.players.get(m.board()[0]).score, 3);
  while (m.phase === 'over' && t < 700000) m.step(t += 50); const next = seen.find((x) => x.type === 'begin'); assert.ok(next); assert.deepEqual(next.map, seen.find((x) => x.type === 'over').next); assert.notDeepEqual(next.map, was); assert.ok([...m.players.values()].every((p) => p.score === 0 && !p.dead));
});
