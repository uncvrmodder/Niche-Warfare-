// Works out where bots can walk, using the game's own collision. Run after changing a map: node tools/bake-nav.mjs
// A map may list its own points; for the others this finds them by walking everywhere from the starting points.
import fs from 'node:fs';
import { MAPS, MAP_IDS, plain } from '../src/maps.js';
import { walk, use, Space, blocked } from '../src/physics.js';
const go = (a, b, slack = 0.25) => { // walk straight from a to b; where do we end up?
  const p = { x: a[0], y: a[1], z: a[2] }, s = { vy: 0, grounded: true }, L = Math.hypot(b[0] - a[0], b[2] - a[2]);
  for (let i = 0; i < L / 0.12 * 1.35 + 6; i++) { const dx = b[0] - p.x, dz = b[2] - p.z, l = Math.hypot(dx, dz); if (l < slack) { for (let k = 0; k < 60 && !s.grounded; k++) walk(p, 0, 0, 0.04, s); return p; } walk(p, dx / l * Math.min(l, 0.12), dz / l * Math.min(l, 0.12), 0.04, s); }
  return null;
};
export function links(id, points = plain(id).points, far = MAPS[id].points ? 8.5 : 6) {
  use(new Space(plain(id))); return points.map((a, i) => points.flatMap((b, j) => { if (i === j || Math.hypot(a[0] - b[0], a[2] - b[2]) > far) return []; const p = go(a, b); return p && Math.abs(p.y - b[1]) < 0.3 ? [j] : []; }));
}
function explore(id) {
  const map = plain(id), G = 0.5, seen = new Map(), key = (x, y, z) => Math.round(x / G) + ',' + Math.round(z / G) + ',' + Math.round(y * 1.5), q = []; use(new Space(map));
  const [sx, sy, sz] = map.spawns[0], first = go([sx, sy, sz], [Math.round(sx / G) * G, sy, Math.round(sz / G) * G], 0.02); q.push([Math.round(sx / G) * G, first.y, Math.round(sz / G) * G, null]); seen.set(key(...q[0]), q[0]);
  for (let i = 0; i < q.length; i++) { const a = q[i]; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = [a[0] + dx * G, a[1], a[2] + dz * G], p = go(a, b, 0.02); if (!p || Math.abs(p.y - a[1]) > 0.6) continue; const c = [b[0], Math.round(p.y * 1000) / 1000, b[2], a], k = key(...c); if (!seen.has(k)) { seen.set(k, c); q.push(c); } } }
  const air = (c) => [0.95, 0.75, 0.55, 0.42].findIndex((r) => !blocked(c[0], c[2], c[1], 1.7, r)), list = q.map((c, i) => [air(c), i, c]).filter(([a]) => a >= 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]), points = [], d = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 2.5, a[2] - b[2]);
  for (const [a, , c] of list) if (points.every((p) => d(p, c) > (a ? 2.2 : 3.1))) points.push(c);
  for (let round = 0; round < 40; round++) { // join up anything that was left out
    const A = links(id, points), walkable = (B) => { const s = [0], v = new Set(s); while (s.length) for (const j of B[s.pop()]) if (!v.has(j)) { v.add(j); s.push(j); } return v; }, back = points.map(() => []); A.forEach((l, i) => l.forEach((j) => back[j].push(i))); const ok = walkable(A), ok2 = walkable(back), lost = points.findIndex((_, i) => !ok.has(i) || !ok2.has(i));
    if (lost < 0) return points.map(([x, y, z]) => [Math.round(x * 100) / 100, y, Math.round(z * 100) / 100]);
    let c = points[lost], n = 0, added = false; while (c[3]) { c = c[3]; if (++n % 2 === 0 && points.every((p) => d(p, c) > 0.4)) { points.push(c); added = true; } if (points.some((p, i) => i !== lost && ok.has(i) && ok2.has(i) && d(p, c) < 0.6)) break; } if (round > 30) console.log(points[lost].slice(0, 3), A[lost].length, back[lost].length, added, ok.size, points.length); if (!added) points.splice(lost, 1);
  }
  throw new Error(id + ' has places nobody can reach');
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const P = {}, L = {}; for (const id of MAP_IDS) { if (!MAPS[id].points) P[id] = explore(id); L[id] = links(id, P[id] ?? MAPS[id].points); console.log(id, 'points', L[id].length, 'links', L[id].flat().length); }
  fs.writeFileSync(new URL('../src/nav.js', import.meta.url), '// Made by tools/bake-nav.mjs. POINTS[map] are places to stand; LINKS[map][i] lists the ones you can reach on foot from point i.\nexport const POINTS = {\n' + Object.keys(P).map((id) => `  ${id}: ${JSON.stringify(P[id])},\n`).join('') + '};\nexport const LINKS = {\n' + MAP_IDS.map((id) => `  ${id}: ${JSON.stringify(L[id])},\n`).join('') + '};\n');
}
