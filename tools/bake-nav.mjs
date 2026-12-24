// Works out which waypoints a person can walk (or drop) between, using the game's own collision. Run after changing the map.
import fs from 'node:fs';
import { MAP_IDS, plain } from '../src/maps.js';
import { walk, use, Space } from '../src/physics.js';
export function links(id) {
  const map = plain(id), { points } = map; use(new Space(map));
  const go = (a, b) => {
    const p = { x: a[0], y: a[1], z: a[2] }, s = { vy: 0, grounded: true }, L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    for (let i = 0; i < L / 0.12 * 1.35 + 6; i++) {
      const dx = b[0] - p.x, dz = b[2] - p.z, l = Math.hypot(dx, dz); if (l < 0.25) return Math.abs(p.y - b[1]) < 0.3;
      walk(p, dx / l * Math.min(l, 0.12), dz / l * Math.min(l, 0.12), 0.04, s);
    }
    return false;
  };
  return points.map((a, i) => points.flatMap((b, j) => (i !== j && Math.hypot(a[0] - b[0], a[2] - b[2]) <= 8.5 && go(a, b) ? [j] : [])));
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  fs.writeFileSync(new URL('../src/nav.js', import.meta.url), '// Made by tools/bake-nav.mjs. LINKS[map][i] lists the waypoints you can reach on foot from waypoint i of that map.\nexport const LINKS = {\n' + MAP_IDS.map((id) => `  ${id}: ${JSON.stringify(links(id))},\n`).join('') + '};\n');
  console.log('src/nav.js written');
}
