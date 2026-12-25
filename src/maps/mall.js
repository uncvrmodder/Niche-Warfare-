// Palm Court: an empty shopping centre on two floors. Daylight falls through the roof onto dead escalators and a dry fountain.
import { DOOR } from '../arena.js';
import { ATLAS, PICS, PLACED, ON, GLOW } from './mall-signs.js';

const U = 4.2, C = 7.9, CREAM = 0xe2d9c6, ROSE = 0xc99a8c, SAGE = 0xa9b8a4, SAND = 0xcdbfa6;
const ROOMS = [
  { name: 'Atrium', x0: -13, x1: 13, z0: -6, z1: 6, y0: 0, y1: 9.2, echo: 0.95 },
  { name: 'Lower mall', x0: -17, x1: 17, z0: -10, z1: 10, y0: 0, y1: 3.9, echo: 0.8 }, { name: 'Vinyl Room', x0: -17, x1: -6, z0: -19, z1: -10, y0: 0, y1: 3.9, echo: 0.25 }, { name: 'Coin Op', x0: -6, x1: 7, z0: -19, z1: -10, y0: 0, y1: 3.9, echo: 0.25 }, { name: 'Goal Line', x0: 7, x1: 17, z0: -19, z1: -10, y0: 0, y1: 3.9, echo: 0.35 },
  { name: 'Cafe', x0: -17, x1: -4, z0: 10, z1: 19, y0: 0, y1: 3.9, echo: 0.4 }, { name: 'Front doors', x0: -4, x1: 5, z0: 10, z1: 19, y0: 0, y1: 3.9, echo: 0.6 }, { name: 'Toy Box', x0: 5, x1: 17, z0: 10, z1: 19, y0: 0, y1: 3.9, echo: 0.35 },
  { name: 'Meridian', x0: -27, x1: -17, z0: -19, z1: 19, y0: 0, y1: 3.9, echo: 0.4 }, { name: 'Cinema', x0: 17, x1: 27, z0: 5, z1: 19, y0: 0, y1: 3.9, echo: 0.12 }, { name: 'Ticket hall', x0: 17, x1: 27, z0: -19, z1: 5, y0: 0, y1: 3.9, echo: 0.4 },
  { name: 'Food hall', x0: -17, x1: 4, z0: -19, z1: -10, y0: U, y1: C, echo: 0.6 }, { name: 'Back office', x0: 4, x1: 17, z0: -19, z1: -10, y0: U, y1: C, echo: 0.25 }, { name: 'Bookshop', x0: -17, x1: -2, z0: 10, z1: 19, y0: U, y1: C, echo: 0.2 }, { name: 'Showroom', x0: -2, x1: 17, z0: 10, z1: 19, y0: U, y1: C, echo: 0.3 },
  { name: 'Meridian upstairs', x0: -27, x1: -17, z0: -19, z1: 19, y0: U, y1: C, echo: 0.45 }, { name: 'Lounge', x0: 17, x1: 27, z0: -19, z1: 19, y0: U, y1: C, echo: 0.3 }, { name: 'Upper mall', x0: -17, x1: 17, z0: -10, z1: 10, y0: U, y1: C, echo: 0.8 },
];

function build(k) {
  const { add, span, prop, wall, rail, thing, ramps } = k, top = { faces: 't' };
  // ---- Floors ------------------------------------------------------------------------------------------
  const ground = (m, x0, x1, z0, z1, tint) => span(m, x0, x1, -0.3, 0, z0, z1, { faces: 't', tint }), upper = (m, x0, x1, z0, z1, tint) => { span(m, x0, x1, U - 0.06, U, z0, z1, { faces: 't', tint }); span('plaster', x0, x1, U - 0.3, U - 0.06, z0, z1, { faces: 'nsewb', tint: 0xd5cdbd }); };
  ground('terrazzo', -17, 17, -10, 10, 0xffffff); ground('wood', -17, -6, -19.2, -10, 0xb49a7c); ground('carpet', -6, 7, -19.2, -10); ground('concrete', 7, 17, -19.2, -10, 0xc4c8c4); ground('tile', -17, -4, 10, 19.2, 0xd8cfc0); ground('terrazzo', -4, 5, 10, 19.2, 0xd9d2c8); ground('carpet', 5, 17, 10, 19.2, 0xd6e2ff); ground('terrazzo', -27.2, -17, -19.2, 19.2, 0xe6d9c8); ground('carpet', 17, 27.2, -19.2, 19.2, 0xe8b8b8);
  upper('tile', -17, 4, -19.2, -10, 0xe4ddd0); upper('concrete', 4, 17, -19.2, -10, 0xb9bcb6); upper('terrazzo', -17, 17, -10, -6); upper('terrazzo', -17, 17, 6, 10); upper('terrazzo', -17, -13, -6, 6); upper('terrazzo', 13, 17, -6, 6); upper('terrazzo', 2, 4.4, -6, 6); upper('wood', -17, -2, 10, 19.2, 0x9a7d62); upper('wood', -2, 17, 10, 19.2, 0xc7b093);
  upper('concrete', -24.8, -17, -19.2, 19.2, 0xd6cdbd); upper('concrete', -27.2, -24.8, -19.2, 2, 0xd6cdbd); upper('concrete', -27.2, -24.8, 10, 19.2, 0xd6cdbd); upper('carpet', 17, 24.8, -19.2, 19.2, 0xbfd0e8); upper('carpet', 24.8, 27.2, -2, 19.2, 0xbfd0e8); upper('carpet', 24.8, 27.2, -19.2, -10, 0xbfd0e8);
  // ---- Outside walls, ceiling and the glass roof ---------------------------------------------------------
  wall('plaster', 'x', -19, -27.15, 27.15, 0, C, [[-13, -7, U + 1, U + 2.6], [18.6, 25.4, U + 0.9, U + 2.7]], { tint: SAND }); wall('plaster', 'x', 19, -27.15, 27.15, 0, C, [[-3.2, 4.2, 0, 3], [3, 9, U + 1, U + 2.6]], { tint: SAND }); wall('plaster', 'z', -27, -18.85, 18.85, 0, C, [[-15, -9, U + 1, U + 2.6]], { tint: SAND }); wall('plaster', 'z', 27, -18.85, 18.85, 0, C, [[4, 12, U + 0.9, U + 2.7]], { tint: SAND });
  const pane = (x0, x1, y0, y1, z0, z1, o = {}) => span('paint', x0, x1, y0, y1, z0, z1, { k: 'glass', shoot: false, walk: false, surf: 'tile', ...o }), hard = { shoot: true };
  pane(-3.2, 4.2, 0, 3, 18.96, 19.04, { step: 1.24, bar: 1, ...hard }); pane(-13, -7, U + 1, U + 2.6, -19.04, -18.96, hard); pane(18.6, 25.4, U + 0.9, U + 2.7, -19.04, -18.96, hard); pane(3, 9, U + 1, U + 2.6, 18.96, 19.04, hard); pane(-27.04, -26.96, U + 1, U + 2.6, -15, -9, hard); pane(26.96, 27.04, U + 0.9, U + 2.7, 4, 12, hard);
  const ceil = (x0, x1, z0, z1) => span('plaster', x0, x1, C, C + 0.3, z0, z1, { faces: 'b', tint: 0xe6e0d4, walk: false }); ceil(-27.2, 27.2, -19.2, -4.5); ceil(-27.2, 27.2, 4.5, 19.2); ceil(-27.2, -11, -4.5, 4.5); ceil(11, 27.2, -4.5, 4.5);
  for (const [x0, x1, z0, z1, f] of [[-11.2, 11.2, -4.7, -4.5, 's'], [-11.2, 11.2, 4.5, 4.7, 'n'], [-11.2, -11, -4.5, 4.5, 'e'], [11, 11.2, -4.5, 4.5, 'w']]) span('plaster', x0, x1, C, C + 1.4, z0, z1, { faces: f, tint: 0xf0ebe0, walk: false });

  // ---- Shop fronts and party walls -----------------------------------------------------------------------
  const low = [0, U - 0.3], up = [U, C], W = (axis, at, a, b, [y0, y1], holes, tint) => wall('plaster', axis, at, a, b, y0, y1, holes.map(([p, q, lo = 0, hi = 2.95]) => [p, q, y0 + lo, y0 + hi]), { tint });
  W('x', -10, -16.85, 16.85, low, [[-14.6, -9.8], [-9.2, -6.6, 0.4, 2.8], [-2, 3], [8.6, 11.6], [12.2, 16.4, 0.4, 2.8]], CREAM); W('x', 10, -16.85, 16.85, low, [[-13.4, -8.4], [-7.8, -4.6, 0.4, 2.8], [-3, 4], [5.8, 8.6, 0.4, 2.8], [9.2, 13.4]], CREAM);
  W('z', -17, -18.85, 18.85, low, [[-16.8, -15.4, 0, DOOR], [-3, 3, 0, 3.2], [14.6, 16.2, 0, DOOR]], ROSE); W('z', 17, -18.85, 18.85, low, [[-16.2, -14.7, 0, DOOR], [-3, 3, 0, 3.2], [13.9, 15.5, 0, DOOR]], ROSE);
  W('z', -6, -18.85, -10.15, low, [[-17.6, -16.1, 0, DOOR]], 0x8f6f9a); W('z', 7, -18.85, -10.15, low, [[-17.6, -16.1, 0, DOOR]], 0x7d8fa0); W('z', -4, 10.15, 18.85, low, [[13, 14.6, 0, DOOR]], SAGE); W('z', 5, 10.15, 18.85, low, [[13, 14.6, 0, DOOR]], 0xd7b36a); W('x', 5, 17.15, 26.85, low, [[18.4, 20.4, 0, 2.5]], 0x5a3b44);
  W('x', -10, 4.15, 16.85, up, [[5.6, 10.6, 0.8, 2.6], [11.8, 13.3, 0, DOOR]], CREAM); W('z', 4, -18.85, -10.15, up, [[-17.6, -16.1, 0, DOOR]], SAGE); W('x', 10, -16.85, 16.85, up, [[-13.4, -8.4], [-7.6, -3, 0.4, 2.8], [-1, 3.4, 0.4, 2.8], [5, 9], [10, 15, 0.4, 2.8]], CREAM);
  W('z', -2, 10.15, 18.85, up, [[13, 14.6, 0, DOOR]], SAND); W('z', -17, -18.85, 18.85, up, [[-16.8, -15.4, 0, DOOR], [-3, 3, 0, 3.1], [14.6, 16.2, 0, DOOR]], ROSE); W('z', 17, -18.85, 18.85, up, [[-16.2, -14.7, 0, DOOR], [-3, 3, 0, 3.1], [13.9, 15.5, 0, DOOR]], 0x8fa3b0);
  const front = (a, b, z, y, h0 = 0.4, h1 = 2.8) => pane(a, b, y + h0, y + h1, z - 0.04, z + 0.04); front(-9.2, -6.6, -10, 0); front(12.2, 16.4, -10, 0); front(-7.8, -4.6, 10, 0); front(5.8, 8.6, 10, 0); front(5.6, 10.6, -10, U, 0.8, 2.6); front(-7.6, -3, 10, U); front(-1, 3.4, 10, U); front(10, 15, 10, U);
  // Columns: tall ones round the atrium, short ones in the food hall
  for (const x of [-13.35, -4.4, 5.4, 13.35]) for (const z of [-6.35, 6.35]) { span('plaster', x - 0.32, x + 0.32, 0, C, z - 0.32, z + 0.32, { tint: 0xe9e2d2, walk: false, faces: 'nsew' }); for (const y of [0, U]) span('tile', x - 0.36, x + 0.36, y, y + 0.9, z - 0.36, z + 0.36, { tint: 0x7fa39c, walk: false, soft: true, faces: 'nsewt' }); }
  for (const x of [-12, -5.4, 1]) span('plaster', x - 0.25, x + 0.25, U, C, -10.25, -9.75, { tint: 0xe9e2d2, walk: false, faces: 'nsew' });

  // ---- Ways up: two dead escalators, the grand stair, and a stair at each end ----------------------------------
  for (const z of [-3.5, 3.5]) { // steps of brushed metal between rubber handrails
    ramps.push({ x0: -4, x1: -13, z0: z - 0.6, z1: z + 0.6, y0: 0, y1: U, way: 'x' }); const n = 21; for (let i = 0; i < n; i++) { const a = -4 - 9 * i / n, y = U * (i + 1) / n; span('plate', a - 9 / n, a, y - 0.2, y, z - 0.6, z + 0.6, { walk: false, soft: true, faces: 'te', tint: 0xb6babb }); }
    prop('escalator', -4, 0, z, { r: -Math.PI / 2, L: 9, H: U, w: 1.2 }); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) add('paint', -4.5 - i, U * i / 9 - 0.1, z + s * 0.69, 1, 1.5, 0.1, { hide: true, walk: false, surf: 'metal' });
  }
  k.stairs(5, 13, -1.4, 1.4, 0, U, 24, 'concrete', 'x'); for (const z of [-1.4, 1.4]) for (let i = 0; i < 8; i++) add('paint', 5.5 + i, U * i / 8, z, 1, 1.3, 0.08, { hide: true, walk: false, shoot: false });
  k.stairs(-26.7, -24.95, 2, 10, 0, U, 24); k.stairs(24.95, 26.7, -2, -10, 0, U, 24);
  rail(-24.82, 2, -24.82, 10, U); rail(-26.85, 2, -24.82, 2, U); rail(24.82, -10, 24.82, -2, U); rail(24.82, -2, 26.85, -2, U);
  for (const [x, z0, z1] of [[-24.85, 4, 10], [24.85, -10, -4]]) span('plaster', x - 0.06, x + 0.06, 0, U - 0.3, z0, z1, { tint: 0xb9ae9c, walk: false });
  const guard = (x0, x1, z0, z1) => pane(x0, x1, U, U + 1.08, z0, z1, { frame: 0x8b9092, step: 1.5 }); // glass balustrades
  guard(-13, 2, -6.04, -5.96); guard(4.4, 13, -6.04, -5.96); guard(-13, 2, 5.96, 6.04); guard(4.4, 13, 5.96, 6.04); guard(-13.04, -12.96, -6, -4.2); guard(-13.04, -12.96, -2.8, 2.8); guard(-13.04, -12.96, 4.2, 6); guard(12.96, 13.04, -6, -1.45); guard(12.96, 13.04, 1.45, 6); guard(1.96, 2.04, -6, 6); guard(4.36, 4.44, -6, 6);

  // ---- Atrium ------------------------------------------------------------------------------------------------
  prop('fountain', -0.8, 0, 0); for (let i = 0; i < 4; i++) add('tile', -0.8, 0, 0, 4.7, 0.62, 1.95, { r: i * Math.PI / 4, hide: true, surf: 'tile' }); add('concrete', -0.8, 0, 0, 1.1, 1.8, 1.1, { hide: true, walk: false });
  for (const [x, z, h, s] of [[9.2, -4.7, 4.6, 1], [9.2, 4.7, 5.2, 2], [-0.8, 4.75, 5, 3], [-0.8, -4.75, 4.4, 4]]) { prop('palm', x, 0, z, { h, seed: s }); add('concrete', x, 0, z, 1.25, 0.56, 1.25, { hide: true }); add('wood', x, 0.5, z, 0.24, h, 0.24, { hide: true, walk: false, surf: 'wood' }); }
  // ---- Shops that kept their fittings -------------------------------------------------------------------------
  const desk = (x, z, w, y = 0, r = 0, t = 0x5b3f2c) => thing('counter', x, y, z, w, 1.04, 0.68, r, { w, t }, 'wood'); desk(-15.2, -17.9, 2.6); desk(12, -17.8, 3.4, 0, 0, 0x35506a); desk(-13.6, 17.4, 5, 0, Math.PI, 0x4a5a48); desk(13.6, 17.8, 3, 0, Math.PI, 0x9c3a2a); desk(22, -6.8, 4.4, 0, 0, 0x6d2427); desk(-20.4, -8, 3, 0, Math.PI / 2); desk(-11.6, -17.6, 7, U, 0, 0x7d3b34); desk(-2.6, -17.6, 6.4, U, 0, 0x35506a); desk(-15.4, 12.2, 2.4, U, Math.PI / 2);
  for (const [x, r] of [[-5.45, Math.PI / 2], [6.45, -Math.PI / 2]]) for (const z of [-15.2, -14.3, -13.4, -12.5]) { if (x > 0 && z < -15) continue; thing('arcade', x, 0, z, 0.74, 1.95, 0.8, r, { t: [0x23304a, 0x4a2338, 0x1f4038, 0x4a3a1c][Math.round(-z * 7) % 4] }, 'wood'); } for (const x of [-2.6, -1.7, -0.8, 1.6, 2.5, 3.4]) thing('arcade', x, 0, -18.4, 0.74, 1.95, 0.8, 0, { t: x < 0 ? 0x4a2338 : 0x23304a }, 'wood');
  for (const [z, n] of [[8.6, 9], [10.1, 9], [11.6, 9], [13.1, 9]]) { prop('seats', 23, 0, z, { n: 10 }); add('plaster', 23, 0, z, 5.9, 0.5, 0.5, { hide: true, surf: 'card' }); add('plaster', 23, 0.45, z - 0.2, 5.9, 0.62, 0.12, { hide: true, walk: false, surf: 'card' }); }
  span('wood', 18.6, 26.8, 0, 0.5, 17.4, 18.85, { tint: 0x4a3626 }); // the little stage under the screen
  for (const [x, z, len, r] of [[-12.6, 14.2, 3.6, 0], [-6.4, 16.4, 4, 1.571], [-12.6, 16.6, 3.6, 0]]) thing('bookcase', x, U, z, len, 2.1, 0.44, r, { len }, 'wood'); thing('bookcase', -9.4, 0, -14, 3.6, 1.2, 0.7, 1.571, { len: 3.6, low: true }, 'wood'); thing('bookcase', -13, 0, -14, 3.6, 1.2, 0.7, 1.571, { len: 3.6, low: true }, 'wood');
  k.desk(14.6, -17.6, Math.PI, U); k.desk(7.4, -13.2, 0, U); add('paint', 16.4, U, -13.4, 0.55, 1.4, 2.4, { tint: 0x5d6f66, k: 'cabinet', surf: 'metal' });
  return {};
}

// ---- What changes from match to match -------------------------------------------------------------------------------
const spin = (r, a) => (r() - 0.5) * a, pick = (r, l) => l[Math.floor(r() * l.length)];
const kiosk = (x, y, z, a = 0) => (k, r) => k.thing('kiosk', x, y, z, 2.2, 1.05, 1.5, a + spin(r, 0.2), { t: pick(r, [0x8f3a2c, 0x2f6d6a, 0xc08a18, 0x35506a]) }, 'wood');
const seat = (x, y, z, a = 0) => (k) => { k.thing('seat', x, y, z, 1.8, 0.46, 0.5, a, {}, 'wood'); k.thing('binn', x + Math.cos(a) * 1.4, y, z - Math.sin(a) * 1.4, 0.56, 0.88, 0.56); };
const boxes = (x, y, z) => (k, r) => { k.crate(x, y, z, 1.1, spin(r, 0.6)); k.crate(x + 1, y, z + 0.2, 0.8, spin(r, 1)); if (r() < 0.6) k.add('card', x, y + 1.1, z, 0.6, 0.45, 0.5, { r: spin(r, 2) }); };
const sofa = (x, y, z, a = 0) => (k, r) => k.thing('sofa', x, y, z, 1.9, 0.86, 0.85, a + spin(r, 0.3), { w: 1.9, t: pick(r, [0x7d3b34, 0x35606a, 0xa08a5a, 0x5a5f4a]) }, 'card');
const racks = (x, y, z, a = 0) => (k, r) => k.thing('rack', x, y, z, 2, 1.45, 0.6, a + spin(r, 0.3), { w: 2, seed: 1 + Math.floor(r() * 90) }, 'card');
const plant = (x, y, z, a = 0) => (k, r) => k.thing('planter', x, y, z, 2, 1.15, 0.6, a, { w: 2, tall: 0.95, seed: 1 + Math.floor(r() * 90) }, 'wood');
const table = (x, y, z) => (k, r) => k.thing('table', x, y, z, 0.8, 0.76, 0.8, r() * 3, { t: 0xb9a58c }, 'wood');
const shelf = (x, y, z, a = 0) => (k, r) => k.shelf(x, y, z, 3.2, a + spin(r, 0.1));
const shut = (x, y, z, w, h, a = 0) => (k) => k.thing('shutter', x, y, z, w, h, 0.12, a, { w, h }); // a shop that stays shut this time
const slots = [
  [kiosk(-8.8, 0, -8.2), seat(-8.8, 0, -8, 0), null], [kiosk(0.8, 0, -8.2), plant(0.6, 0, -8.2), boxes(0.4, 0, -8.2)], [seat(9.6, 0, -8, 0), kiosk(9.4, 0, -8.1), plant(9.4, 0, -8)], [kiosk(-9, 0, 8.1), plant(-9, 0, 8), boxes(-9.2, 0, 8)], [seat(0.6, 0, 8, 0), kiosk(0.6, 0, 8.2), null], [plant(10, 0, 7.8), kiosk(10, 0, 8.1), boxes(10, 0, 8)],
  [seat(-15, 0, 0, 1.571), plant(-15.2, 0, 0, 1.571), kiosk(-15, 0, 0, 1.571)], [plant(15, 0, 0, 1.571), kiosk(15, 0, 0, 1.571), seat(15.2, 0, 0, 1.571)], [boxes(-9.6, 0, 0), kiosk(-9.8, 0, 0, 0), null], [plant(5.6, 0, -3.4, 0.3), boxes(5.2, 0, 3.6), seat(4.8, 0, -3.4, 0)],
  [racks(-21.4, 0, -14), shelf(-21.4, 0, -14), sofa(-21.4, 0, -14)], [racks(-23.4, 0, -11), racks(-23.4, 0, -11, 1.571), null], [racks(-21.6, 0, -2, 1.571), shelf(-21.6, 0, -2, 1.571), boxes(-21.8, 0, -2)], [racks(-21.2, 0, 6), sofa(-21.2, 0, 6), shelf(-21.2, 0, 6)], [racks(-22.4, 0, 13, 0.4), shelf(-22.4, 0, 13), boxes(-22.4, 0, 13)],
  [boxes(9.8, 0, -13.6), shelf(10, 0, -13.6), racks(10, 0, -13.6)], [racks(14, 0, -13.4, 1.571), shelf(14, 0, -13.4, 1.571), null], [table(-14.4, 0, 13.4), sofa(-14.4, 0, 13.4), null], [table(-10.8, 0, 13), plant(-10.8, 0, 13, 0), boxes(-10.8, 0, 13)], [table(-7.2, 0, 15.4), sofa(-7.2, 0, 15.6, Math.PI), null], [boxes(0.4, 0, 14.4), plant(0.4, 0, 14.4, 0), kiosk(0.4, 0, 14.4)],
  [shelf(8.6, 0, 14, 1.571), boxes(8.6, 0, 14), racks(8.6, 0, 14, 1.571)], [shelf(12.4, 0, 14, 1.571), sofa(12.4, 0, 14, 1.571), null], [boxes(20, 0, -13), plant(20.4, 0, -13, 0), sofa(20.4, 0, -13)], [sofa(20.6, 0, 0.8, 0), plant(20.6, 0, 0.8, 1.571), null], [boxes(23.4, 0, -16.6), kiosk(23.4, 0, -16.6), null],
  [shut(-0.5 + 1, 0, -10, 5, 2.95), null, null], [shut(11.3, 0, 10, 4.2, 2.95), null, null], [shut(-10.9, U, 10, 5, 2.95), null, null], [shut(-12.2, 0, -10, 4.8, 2.95), null, null, null],
  [kiosk(-8.6, U, -8, 0), seat(-8.6, U, -8, 0), boxes(-8.8, U, -8)], [plant(8.8, U, -8, 0), seat(8.8, U, -8, 0), null], [seat(-8.4, U, 8, 0), plant(-8.4, U, 8, 0), kiosk(-8.4, U, 8.2)], [boxes(8.8, U, 8), kiosk(8.6, U, 8.1), null], [plant(-15.2, U, 0, 1.571), seat(-15.2, U, 0, 1.571), null], [seat(15, U, 5, 1.571), plant(15.2, U, 5, 1.571), null],
  [table(-14, U, -13.4), sofa(-14, U, -13.4), boxes(-14, U, -13.4)], [table(-9.6, U, -14), plant(-9.6, U, -14, 0), null], [table(-4.8, U, -13.2), kiosk(-4.8, U, -13.4), null], [table(-0.4, U, -14.2), plant(-0.4, U, -14, 0), boxes(-0.4, U, -14)], [boxes(10.6, U, -16), shelf(10.6, U, -15.6), sofa(10.6, U, -15.8)],
  [sofa(1.4, U, 13.6, 0), racks(1.4, U, 13.6), null], [sofa(7, U, 14.8, 1.571), table(7, U, 14.8), boxes(7, U, 14.8)], [sofa(12.6, U, 14, Math.PI), shelf(12.6, U, 14), null], [boxes(-21.6, U, -12), racks(-21.6, U, -12), shelf(-21.6, U, -12)], [racks(-22, U, -3, 1.571), sofa(-22, U, -3, 1.571), null], [shelf(-20.8, U, 6, 1.571), racks(-20.8, U, 6, 1.571), boxes(-20.8, U, 6)], [racks(-22, U, 14), boxes(-22, U, 14), null],
  [sofa(21.6, U, -14, 0), table(21.6, U, -14), plant(21.6, U, -14, 0)], [sofa(21, U, -5, 1.571), boxes(21, U, -5), null], [table(22, U, 3), sofa(22, U, 3, 0.4), plant(22, U, 3, 0)], [sofa(22.6, U, 11, Math.PI), kiosk(22.4, U, 11), boxes(22.4, U, 11)],
];

// ---- Light: a white sky and a low sun through the roof, shop tubes that still work, and neon in the dark corners -------------
const white = [0.93, 0.97, 1], warm = [1, 0.8, 0.58], pink = [1, 0.22, 0.5], teal = [0.15, 0.85, 0.95], violet = [0.55, 0.3, 1];
const tubes = (list, y, c, p) => list.map(([x, z, r = 0]) => ({ k: 'tube', x, y: y - 0.12, z, w: 1.5, r, c, p }));
const LAMPS = [
  { k: 'moon', x: 0.46, y: 0.82, z: 0.34, c: [1, 0.86, 0.66], p: 17 },
  ...tubes([[-14.4, -13], [-11, -16.8], [-8, -12.4]], 3.9, warm, 15), ...tubes([[9.4, -12.4], [14.4, -16.6], [10, -16.4]], 3.9, white, 15), ...tubes([[-14, 14.4], [-8, 13], [-9, 17]], 3.9, warm, 14), ...tubes([[0.5, 13]], 3.9, white, 11), ...tubes([[8, 16.8], [13.6, 13]], 3.9, [1, 0.92, 0.75], 15),
  ...tubes([[-22, -15], [-20, -5], [-22.4, 4], [-21, 15]], 3.9, white, 17), ...tubes([[20.4, -15.6], [22.4, -6.4]], 3.9, warm, 14), ...tubes([[-6, -8.4], [9, -8.4], [-6, 8.4], [9, 8.4], [-15.4, 5], [15.4, -5]], 3.9, white, 7),
  ...tubes([[-13, -15.6], [-2, -15.6]], C, warm, 20), ...tubes([[8, -13], [13.4, -16]], C, [0.85, 1, 0.93], 17), ...tubes([[-13, 12.6], [-8, 16.6], [-4, 13]], C, warm, 16), ...tubes([[4, 16.6], [12.6, 13]], C, warm, 17), ...tubes([[-21, -8], [-21, 6], [-22, 16]], C, white, 16), ...tubes([[21, -9], [20.4, 5]], C, warm, 14),
  { k: 'neon', x: 0.5, y: 3.35, z: -9.7, w: 4.4, d: 0.8, n: [0, 0, 1], c: pink, p: 26 }, { k: 'bar', x: -5.7, y: 3.2, z: -14, w: 7, r: Math.PI / 2, n: [1, 0, 0], c: teal, p: 16 }, { k: 'bar', x: 6.7, y: 3.2, z: -14, w: 7, r: Math.PI / 2, n: [-1, 0, 0], c: violet, p: 18 }, { k: 'bar', x: 0.5, y: 3.4, z: -18.7, w: 9, n: [0, 0, 1], c: pink, p: 18 },
  { k: 'neon', x: 16.7, y: 3.5, z: 0, w: 4.6, d: 0.7, r: Math.PI / 2, n: [-1, 0, 0], c: teal, p: 22 }, { k: 'neon', x: 23, y: 2.2, z: 18.5, w: 6.4, d: 2.6, n: [0, 0, -1], c: [0.62, 0.76, 1], p: 60 }, { k: 'neon', x: 22, y: 2.6, z: -7.6, w: 3.4, d: 0.5, n: [0, 0, 1], c: pink, p: 12 }, { k: 'neon', x: -7, y: U + 3.1, z: -18.6, w: 8, d: 0.6, n: [0, 0, 1], c: [1, 0.5, 0.16], p: 26 },
  { k: 'cage', x: 17.4, y: 3.2, z: 9, c: [1, 0.3, 0.16], p: 5 }, { k: 'cage', x: 26.6, y: 3.2, z: -4, c: warm, p: 10 }, { k: 'cage', x: -26.6, y: 3.2, z: 4, c: warm, p: 10 }, { k: 'cage', x: 26.6, y: U + 2.8, z: 0, c: warm, p: 11 },
];
const SPAWNS = [
  [-15.6, 0, -11.6, 4], [-7.2, 0, -18, 3.4], [4.6, 0, -11.4, 0.6], [15.8, 0, -18, 2.4], [-16, 0, 18, 5.4], [-5, 0, 11.4, 1], [15.8, 0, 11.4, 1.4], [6.4, 0, 18, 5.6], [-26, 0, -18, 3.9], [-26, 0, 17.8, 5.6], [-18.2, 0, -10, 1.6], [26, 0, -18, 2.4], [18.4, 0, 3.4, 4.7], [18.2, 0, 17, 5.4], [26.4, 0, 6, 0.9],
  [-16, U, -11.4, 4], [3, U, -18, 2.6], [5.2, U, -18, 3.6], [16, U, -11.4, 1], [-16, U, 18, 5.5], [-3, U, 11.4, 1], [-1, U, 18, 5.6], [16, U, 18, 0.7], [-26, U, -18, 3.9], [-26, U, 17.8, 5.6], [26, U, -18, 2.4], [26, U, 17.8, 0.8], [18.2, U, 6, 4.7], [-18.2, U, 9.4, 1.5],
];

// Skylight ribs, ceiling grids, pipes, trims and the bits people left behind.
function extra({ W, frame }) {
  for (let i = 0; i <= 11; i++) W.box('paint', 0.08, 0.16, 9.1, -11 + i * 2, C + 1.3, 0, 0x8f9a98); for (let i = 0; i <= 4; i++) W.box('paint', 22.1, 0.1, 0.07, 0, C + 1.34, -4.5 + i * 2.25, 0x8f9a98);
  for (const y of [0, U]) for (const [x, r] of [[-17, 1], [17, -1]]) frame('z', x, -3, 3, y, y ? 3.1 : 3.2, 0x8b9092);
  const f = (axis, at, a, b, y = 0, h = DOOR, t = 0x6e5a48) => frame(axis, at, a, b, y, h, t); f('z', -17, -16.8, -15.4); f('z', -17, 14.6, 16.2); f('z', 17, -16.2, -14.7); f('z', 17, 13.9, 15.5); f('z', -6, -17.6, -16.1); f('z', 7, -17.6, -16.1); f('z', -4, 13, 14.6); f('z', 5, 13, 14.6); f('x', 5, 18.4, 20.4, 0, 2.5, 0x3a262c);
  f('z', 4, -17.6, -16.1, U); f('x', -10, 11.8, 13.3, U); f('z', -2, 13, 14.6, U); f('z', -17, -16.8, -15.4, U); f('z', -17, 14.6, 16.2, U); f('z', 17, -16.2, -14.7, U); f('z', 17, 13.9, 15.5, U);
  for (const [z, a, b] of [[-10, -14.6, -9.8], [-10, -2, 3], [-10, 8.6, 11.6], [10, -13.4, -8.4], [10, 9.2, 13.4]]) f('x', z, a, b, 0, 2.95, 0x8b9092); f('x', 10, -13.4, -8.4, U, 2.95, 0x8b9092); f('x', 10, 5, 9, U, 2.95, 0x8b9092);
  for (const [z, s] of [[-6, 1], [6, -1]]) { W.box('paint', 26.1, 0.1, 0.05, 0, U - 0.16, z + s * 0.03, 0x7fa39c); W.box('paint', 26.1, 0.03, 0.05, 0, U - 0.3, z + s * 0.03, 0xc99a8c); } for (const [x, s] of [[-13, 1], [13, -1]]) W.box('paint', 0.05, 0.1, 12, x + s * 0.03, U - 0.16, 0, 0x7fa39c);
  for (const x of [-15, 15]) W.tube('metal', 0.16, [x, C - 0.35, -9.5], [x, C - 0.35, 9.5], 0x9aa0a2); for (const z of [-14.4, 14.4]) W.tube('metal', 0.14, [-16.6, C - 0.4, z], [16.6, C - 0.4, z], 0x9aa0a2); W.tube('metal', 0.15, [-22, C - 0.4, -18.6], [-22, C - 0.4, 18.6], 0x9aa0a2);
  let r = 5; const R = () => (r = (r * 16807) % 2147483647) / 2147483647; // leaves and paper on the floor
  for (let i = 0; i < 150; i++) { const x = -12 + R() * 24, z = (R() - 0.5) * 11.4, a = R() * 6.28, l = 0.05 + R() * 0.07; if (Math.hypot(x + 0.8, z) < 2.6 || Math.abs(z) < 1.5 && x > 4.8) continue; W.leaf([x, 0.006, z], [x + Math.cos(a) * l, 0.02, z + Math.sin(a) * l], [x + Math.cos(a) * l * 2.2, 0.008, z + Math.sin(a) * l * 2.2], 0.05, [0x8a6a3a, 0x9a7a44, 0x6f5a34, 0x7d7a3e][i % 4]); }
  for (let i = 0; i < 60; i++) { const y = i % 2 ? U : 0, x = (R() - 0.5) * 50, z = (R() - 0.5) * 36; if (y && Math.abs(x) < 14 && Math.abs(z) < 7 || Math.abs(x) > 24 && Math.abs(z) < 11) continue; W.box('plaster', 0.21, 0.002, 0.29, x, y + 0.004, z, [0xe9e4d8, 0xd8cfb8, 0xd7b36a][i % 3], { r: R() * 6 }); }
}

export default {
  id: 'mall', name: 'Palm Court', about: 'An empty shopping centre on two floors', rooms: ROOMS, lamps: LAMPS, spawns: SPAWNS, build, slots, extra,
  bounds: { x0: -27.5, x1: 27.5, z0: -19.5, z1: 19.5, y0: -0.1 }, stage: { x: 0.5, y: 0, z: -13.2, yaw: 0 }, haze: [0.05, 0.055, 0.058],
  sky: [[1.5, 1.75, 2.1], [2.0, 2.05, 2.05]], day: { sun: [0.46, 0.82, 0.34] },
  volume: { x0: -26.6, y0: 0.25, z0: -18.6, step: [0.83, 0.75, 0.83], n: [65, 11, 46] }, probe: { at: [3, 5.6, 0], lo: [-17, 0, -10], hi: [17, 9.2, 10] },
  roof: (f) => (f.y > U - 0.6 ? C - 0.2 : Math.abs(f.x) < 13 && Math.abs(f.z) < 6 ? 5.6 : U - 0.35),
  signs: { ATLAS, PICS, PLACED, ON, GLOW }, dust: [[-11, 22, -5, 10, 0, 8], [-26, 52, -18, 36, 0, 8]],
  sound: { engine: [22.4, 1, -7], drip: [-0.8, 0, 0.62, -3, 3], wind: 'Atrium' },
};
