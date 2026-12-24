// Step 1 of lighting the map: writes the scene for bake-light.py. Usage: node --import ./tools/three.mjs tools/bake-light.mjs <map> <folder>
import fs from 'node:fs';
import { build } from '../src/geometry.js';
import { plain } from '../src/maps.js';
const [, , id, out] = process.argv, map = plain(id), g = build(map), ALB = { floor: [0.26, 0.25, 0.24], concrete: [0.36, 0.34, 0.31], brick: [0.5, 0.48, 0.42], block: [0.46, 0.45, 0.4], tile: [0.6, 0.62, 0.58], ribbed: [0.5, 0.48, 0.46], paint: [0.52, 0.52, 0.5], plate: [0.17, 0.17, 0.17], gravel: [0.12, 0.11, 0.1], wood: [0.28, 0.2, 0.13], crate: [0.3, 0.21, 0.13], card: [0.38, 0.27, 0.16], metal: [0.45, 0.44, 0.42], roof: [0.07, 0.07, 0.075], plaster: [0.6, 0.58, 0.52], terrazzo: [0.4, 0.37, 0.32], carpet: [0.06, 0.04, 0.06], glass: [0, 0, 0] };
const lin = (c) => c ** 2.2, alb = (m, t) => ALB[m].map((a, i) => a * lin(t[i]));
const F = [], T = [], A = [];
for (const f of g.flats) { F.push([...f.O.toArray(), ...f.U.toArray(), ...f.V.toArray(), ...f.N.toArray(), f.ax, f.ay, f.tw, f.th, f.turn ? 1 : 0]); A.push(alb(f.m, f.dado ? [0.6, 0.62, 0.5] : f.tint)); }
for (const m in g.shapes) { const b = g.shapes[m], p = (i) => b.pos.slice(b.idx[i] * 3, b.idx[i] * 3 + 3); for (let i = 0; i < b.idx.length; i += 3) { T.push([...p(i), ...p(i + 1), ...p(i + 2)]); A.push(alb(m, b.tint.slice(b.idx[i] * 3, b.idx[i] * 3 + 3))); } }
fs.writeFileSync(out + '/scene.json', JSON.stringify({ F, T, A, map: id, lamps: map.lamps, sky: map.sky ?? null, light: g.light, volume: map.volume }));
console.log('flats', F.length, 'triangles', T.length, 'light map', g.light);
