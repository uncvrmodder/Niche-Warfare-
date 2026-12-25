// Rooftops: three roofs around a sunken terrace, at night after rain. A penthouse sits under the highest one.
import { DOOR } from '../arena.js';
import { ATLAS, PICS, PLACED, ON, GLOW } from './rooftops-signs.js';

const LOW = -3.2, TOP = 3.3;
const RED = 0x9c5f4a, DARK_RED = 0x7d4a3a, PALE = 0xb8b0a0;
const ROOMS = [
  { name: 'Penthouse', x0: 3, x1: 26, z0: -7.6, z1: 2, y0: 0, y1: 3.1, echo: 0.3 },
  { name: 'Corridor', x0: 3, x1: 26, z0: -10.4, z1: -7.6, y0: 0, y1: 3.1, echo: 0.4 },
  { name: 'Laundry', x0: 3, x1: 14, z0: -20, z1: -10.4, y0: 0, y1: 3.1, echo: 0.35 },
  { name: 'Studio', x0: 14, x1: 26, z0: -20, z1: -10.4, y0: 0, y1: 3.1, echo: 0.12 },
  { name: 'Stair house', x0: -16.4, x1: -11.6, z0: 0.6, z1: 5.4, y0: 0, y1: 2.8, echo: 0.3 },
  { name: 'Terrace', x0: -7, x1: 3, z0: -20, z1: 20, y0: LOW, y1: -0.3, echo: 0.5, open: true },
  { name: 'West roof', x0: -26, x1: -7, z0: -20, z1: 20, y0: -0.3, y1: 12, echo: 0.45, open: true },
  { name: 'Roof bar', x0: -7, x1: 26, z0: 2, z1: 20, y0: -0.3, y1: 12, echo: 0.45, open: true },
  { name: 'High roof', x0: -7, x1: 26, z0: -20, z1: 2, y0: 3.1, y1: 12, echo: 0.45, open: true },
];

function build(k) {
  const { add, span, prop, wall, stairs, rail, crate, pallet, thing, barrel } = k;
  const fl = { faces: 't' }, out = { hide: true, shoot: false, walk: false };
  // Nobody jumps off: unseen walls stand above every outer edge, and bullets pass through them.
  const guard = (x0, x1, z0, z1, y0 = LOW) => span('paint', x0, x1, y0, 14, z0, z1, out);
  guard(-27, -26, -21, 21); guard(26, 27, -21, 21); guard(-27, 27, -21, -20); guard(-27, 27, 20, 21);
  const parapet = (x0, x1, z0, z1, y, h = 1.05) => { span('brick', x0, x1, y, y + h, z0, z1, { tint: RED, walk: false }); const cap = 0.06; span('concrete', x0 - cap, x1 + cap, y + h, y + h + 0.09, z0 - cap, z1 + cap, { tint: PALE, walk: false }); };

  // ---- West roof -------------------------------------------------------------------------------------
  span('roof', -26, -7, -0.3, 0, -20, 20, fl); span('brick', -7.3, -7, LOW, -0.3, -20, 20, { faces: 'e', tint: RED }); span('concrete', -7.3, -6.96, -0.3, 0.002, -20, 20, { faces: 'e', tint: PALE });
  parapet(-26, -25.7, -20, 20, 0); parapet(-25.7, -7, -20, -19.7, 0); parapet(-25.7, -7, 19.7, 20, 0);
  parapet(-7.3, -7, -19.7, -12.2, 0, 0.8); parapet(-7.3, -7, -4, 1.4, 0, 0.8); parapet(-7.3, -7, 3.2, 10.2, 0, 0.8); parapet(-7.3, -7, 12.2, 19.7, 0, 0.8);
  span('brick', -7.3, -7, 0, 0.8, -10.2, -4, { tint: RED, walk: false }); span('concrete', -7.36, -6.94, 0.8, 0.89, -10.2, -4, { tint: PALE, walk: false });
  // Stair house with two doors and a roof you can see over
  const sh = [-16.4, -11.6, 0.6, 5.4]; wall('brick', 'x', 0.6, -16.55, -11.45, 0, 2.8, [[-14.7, -13.3, 0, DOOR]], { tint: DARK_RED }); wall('brick', 'x', 5.4, -16.55, -11.45, 0, 2.8, [[-14.7, -13.3, 0, DOOR]], { tint: DARK_RED });
  wall('brick', 'z', -16.4, 0.75, 5.25, 0, 2.8, [], { tint: DARK_RED }); wall('brick', 'z', -11.6, 0.75, 5.25, 0, 2.8, [[2.4, 3.8, 1, 2]], { tint: DARK_RED }); span('concrete', -16.7, -11.3, 2.8, 3, 0.3, 5.7, { tint: PALE, walk: false });
  span('concrete', -16.25, -11.75, 0, 0.02, 0.75, 5.25, { faces: 't' }); add('paint', -15.9, 0, 4.4, 0.5, 1.4, 1, { tint: 0x5d6f66, k: 'cabinet', surf: 'metal' });
  // Water-tank platform, its stairs, and the catwalk over the terrace
  span('plate', -25, -15, TOP - 0.12, TOP, -18.6, -11.4, {}); for (const [x, z] of [[-24.6, -18.2], [-24.6, -11.8], [-15.4, -11.8], [-20, -11.8], [-20, -18.2], [-15.4, -15.7]]) span('metal', x - 0.11, x + 0.11, 0, TOP - 0.12, z - 0.11, z + 0.11, { tint: 0x4a4d50, walk: false, faces: 'nsew' });
  stairs(-8.4, -15, -18.6, -17.2, 0, TOP, 18, 'plate', 'x');
  prop('tank', -22.3, TOP, -14.8); add('paint', -22.3, TOP, -14.8, 2.4, 4.4, 2.4, { hide: true, surf: 'wood' });
  rail(-25, -11.42, -15, -11.42, TOP); rail(-24.98, -18.6, -24.98, -11.4, TOP); rail(-25, -18.58, -15, -18.58, TOP); rail(-15.02, -17.2, -15.02, -15.7, TOP); rail(-15.02, -13.9, -15.02, -11.4, TOP);
  span('plate', -15, 3, TOP - 0.12, TOP, -15.7, -13.9, {}); rail(-15, -15.68, 3, -15.68, TOP); rail(-15, -13.92, 3, -13.92, TOP);
  for (const x of [-8, 3]) for (const z of [-15.6, -14]) prop('hanger', x - 0.4, TOP - 0.12, z, { h: 0.1 });
  // Greenhouse: glass you can shoot through but not walk through
  const g = (x0, x1, z0, z1) => span('paint', x0, x1, 0, 2.5, z0, z1, { k: 'glass', shoot: false, walk: false, surf: 'tile', bar: 0.8, frame: 0xb9bdb8 });
  g(-24.2, -20, 7.96, 8.04); g(-18.4, -14, 7.96, 8.04); g(-24.2, -20, 16.96, 17.04); g(-18.4, -14, 16.96, 17.04); g(-24.24, -24.16, 8, 17); g(-14.04, -13.96, 8, 11.4); g(-14.04, -13.96, 13.4, 17);
  prop('greenhouse', -19.1, 0, 12.5, { w: 10.2, d: 9 }); for (const [x, z] of [[-22.4, 10.6], [-22.4, 14.4], [-16, 10.2], [-16, 15]]) { prop('planter', x, 0, z, { w: 2.6, tall: 1, seed: Math.abs(x * 3 + z) | 0 }); add('wood', x, 0, z, 2.6, 0.9, 0.6, { hide: true, surf: 'wood' }); }
  // Skylights and machines that never move
  for (const [x, z, w, d] of [[-20.4, -5.4, 3, 2], [-20.4, 2.6, 2.4, 1.6], [-10, -8.6, 1.8, 2.6]]) { prop('skylight', x, 0, z, { w, d }); add('paint', x, 0, z, w + 0.24, 0.36, d + 0.24, { hide: true, surf: 'metal' }); }
  thing('acunit', -12.6, 0, -4.2, 2.2, 1.32, 0.95, 0, { w: 2.2 }); thing('acunit', -12.6, 0, -5.9, 2.2, 1.32, 0.95, 0, { w: 2.2 }); span('brick', -25, -23.4, 0, 2.3, -8.6, -7.8, { tint: DARK_RED, walk: false }); prop('vent', -24.6, 2.3, -8.2, { h: 0.4 }); prop('vent', -23.8, 2.3, -8.2, { h: 0.4 });
  prop('billboard', -17, 0, 19.2, { w: 9, h: 3.6, up: 1.3 });
  span('paint', -21.6, -12.4, 0, 1.2, 18.95, 19.35, { hide: true, shoot: false, walk: false });

  // ---- Terrace, one floor down -------------------------------------------------------------------------
  span('concrete', -7, 3, LOW - 0.3, LOW, -20, 20, { faces: 't', tint: 0xb3b0a8 }); parapet(-7, 3, -20, -19.7, LOW); parapet(-7, 3, 19.7, 20, LOW);
  stairs(-6.9, -5.4, 4, 10.4, LOW, 0, 18); span('plate', -7, -5.4, -0.1, 0, 10.4, 12); rail(-5.42, 10.4, -5.42, 12, 0); rail(-7, 11.98, -5.4, 11.98, 0);
  stairs(-6.9, -5.4, -4, -10.4, LOW, 0, 18); span('plate', -7, -5.4, -0.1, 0, -12, -10.4); rail(-5.42, -12, -5.42, -10.4, 0); rail(-7, -11.98, -5.4, -11.98, 0);
  stairs(1.4, 2.9, 8, 14.4, LOW, 0, 18); span('plate', 1.4, 3, -0.1, 0, 14.4, 16); rail(1.42, 14.4, 1.42, 16, 0); rail(1.4, 15.98, 3, 15.98, 0);
  stairs(1.4, 2.9, -2, -8.4, LOW, 0, 18); span('plate', 1.4, 3, -0.1, 0, -10, -8.4); rail(1.42, -10, 1.42, -8.4, 0); rail(1.4, -9.98, 3, -9.98, 0);
  span('plate', -7, 3, -0.12, 0, 1.4, 3.2, {}); rail(-7, 1.42, 3, 1.42, 0); rail(-7, 3.18, 3, 3.18, 0); // the short bridge
  prop('clothes', -4.6, LOW, 13.4, { l: 5.4, r: 0.12 }); prop('clothes', -4.4, LOW, -15.2, { l: 5, r: -0.1 });
  thing('acunit', -1, LOW, -19, 1.6, 1.32, 0.95, 0, { w: 1.6 }); thing('acunit', 1.2, LOW, 18.8, 1.6, 1.32, 0.95, 0, { w: 1.6 });
  for (const [x, z, r] of [[2.94, 4.6, -Math.PI / 2], [-6.94, -15.6, Math.PI / 2], [2.94, -14.6, -Math.PI / 2]]) prop('door', x, LOW, z, { r, t: 0x55625c });

  // ---- Roof bar -------------------------------------------------------------------------------------------
  span('roof', 3, 26, -0.3, 0, 2, 20, fl); span('brick', 3, 3.3, LOW, -0.3, 2, 20, { faces: 'w', tint: RED }); span('concrete', 2.96, 3.3, -0.3, 0.002, 2, 20, { faces: 'w', tint: PALE });
  span('wood', 9, 20, 0, 0.12, 9, 16.6, { tint: 0xb9a58c }); // the deck under the bar
  parapet(25.7, 26, 2, 20, 0); parapet(3, 25.7, 19.7, 20, 0); parapet(3, 3.3, 3.2, 8, 0, 0.8); parapet(3, 3.3, 8, 14.2, 0, 0.8); parapet(3, 3.3, 16, 19.7, 0, 0.8);
  thing('counter', 14.5, 0.12, 15.6, 4.4, 1.04, 0.68, Math.PI, { w: 4.4 }, 'wood'); span('wood', 12, 17, 0.12, 2.5, 16.4, 16.6, { tint: 0x6b4c36, walk: false }); prop('shelfbar', 14.5, 0.12, 16.3, { w: 4.6 });
  for (const [x, z] of [[9.1, 9.1], [19.9, 9.1], [9.1, 16.5], [19.9, 16.5]]) { span('wood', x - 0.06, x + 0.06, 0, 2.9, z - 0.06, z + 0.06, { tint: 0x8d7355, walk: false, faces: 'nsew' }); }
  thing('acunit', 23.8, 0, 5.4, 2.2, 1.32, 0.95, Math.PI / 2, { w: 2.2 }); thing('acunit', 22.2, 0, 5.4, 2.2, 1.32, 0.95, Math.PI / 2, { w: 2.2 });
  stairs(12.4, 19, 2.2, 3.7, 0, TOP, 18, 'plate', 'x'); span('plate', 19, 20.6, TOP - 0.1, TOP, 2, 3.7); rail(20.58, 2.1, 20.58, 3.7, TOP); rail(19, 3.68, 20.6, 3.68, TOP);

  // ---- Under the high roof: penthouse, corridor, laundry and studio ----------------------------------------
  const plas = (t) => ({ tint: t });
  span('wood', 3, 26, -0.3, 0, -7.45, 2, { faces: 't', tint: 0xa98f74 }); span('carpet', 3, 26, -0.3, 0, -10.25, -7.45, fl); span('tile', 3, 13.85, -0.3, 0, -20, -10.25, { faces: 't', tint: 0xcfd6d2 }); span('wood', 13.85, 26, -0.3, 0, -20, -10.25, { faces: 't', tint: 0x7d5f48 });
  span('plaster', 3.15, 25.85, 3.05, 3.1, -19.85, 1.85, { faces: 'b', walk: false, tint: 0xd8d2c6 });
  wall('brick', 'z', 3.15, -20, 2, LOW, TOP, [[-9.9, -8.5, 0, DOOR]], { tint: RED }); wall('brick', 'z', 25.85, -20, 2, 0, TOP, [[-6, -2.4, 0.9, 2.4], [-17.4, -14.6, 0.9, 2.2]], { tint: RED }); wall('brick', 'x', -19.85, 3.3, 25.7, 0, TOP, [[5.4, 8.4, 1, 2.2]], { tint: RED });
  wall('brick', 'x', 1.85, 3.3, 25.7, 0, TOP, [[4.8, 7.2, 0, 2.4], [8.4, 11.6, 0.5, 2.5], [21.4, 23.8, 0, 2.4], [13.4, 17.2, 0.9, 2.1]], { tint: RED });
  const pane = (x0, x1, y0, y1, z0, z1, step) => span('paint', x0, x1, y0, y1, z0, z1, { k: 'glass', shoot: false, walk: false, surf: 'tile', step });
  pane(8.4, 11.6, 0.5, 2.5, 1.81, 1.89); pane(13.4, 17.2, 0.9, 2.1, 1.81, 1.89); pane(25.81, 25.89, 0.9, 2.4, -6, -2.4); pane(25.81, 25.89, 0.9, 2.2, -17.4, -14.6); pane(5.4, 8.4, 1, 2.2, -19.89, -19.81);
  wall('plaster', 'x', -7.6, 3.3, 25.7, 0, 3.06, [[9.8, 12.4, 0, 2.4], [21.6, 23.2, 0, DOOR]], plas(0x9fb0ab)); wall('plaster', 'x', -10.4, 3.3, 25.7, 0, 3.06, [[7, 8.6, 0, DOOR], [18.8, 20.4, 0, DOOR]], plas(0xb59a86)); wall('plaster', 'z', 14, -19.7, -10.55, 0, 3.06, [[-16.6, -15, 0, DOOR]], plas(0x8c5a4c));
  thing('washer', 9.4, 0, -19.3, 5.04, 0.96, 0.7, 0, { n: 7 }); thing('washer', 4, 0, -14.6, 2.9, 0.96, 0.7, Math.PI / 2, { n: 4 }); add('wood', 9.6, 0, -14.8, 2.6, 0.82, 0.9, { tint: 0xc9c4b6, surf: 'wood' });
  thing('mixer', 20, 0, -13.2, 2.6, 0.95, 0.9, Math.PI, {}, 'wood'); wall('plaster', 'x', -15.6, 16.6, 25.7, 0, 3.06, [[17.6, 23, 1, 2.3], [23.9, 25.2, 0, DOOR]], plas(0x5a4a55)); pane(17.6, 23, 1, 2.3, -15.64, -15.56, 1.8);
  thing('speaker', 24.9, 0, -12, 0.62, 1.5, 0.5, -Math.PI / 2, { h: 1.5 }, 'wood'); thing('speaker', 15.1, 0, -11.4, 0.62, 1.5, 0.5, Math.PI / 2, { h: 1.5 }, 'wood'); thing('sofa', 20.6, 0, -11.2, 2, 0.8, 0.85, Math.PI, { w: 2 }, 'card');
  thing('counter', 21.4, 0, -3.2, 3, 1.04, 0.68, Math.PI / 2, { w: 3, t: 0x3b4a4c }, 'wood'); add('paint', 24.9, 0, -0.6, 1.2, 0.95, 0.65, { tint: 0x55625c, surf: 'metal' });
  span('concrete', 13.7, 14.3, 0, 3.06, -3.3, -2.7, { tint: 0xc9c2b4, faces: 'nsew', walk: false }); span('concrete', 7.1, 7.6, 0, 3.06, -3.3, -2.8, { tint: 0xc9c2b4, faces: 'nsew', walk: false });

  // ---- High roof --------------------------------------------------------------------------------------------
  span('gravel', 3, 26, 3.1, TOP, -20, 2, { faces: 't', tint: 0xcfd2d6 }); parapet(3, 3.3, -13.9, 2, TOP, 0.8); parapet(3, 3.3, -20, -15.7, TOP, 0.8); parapet(25.7, 26, -20, 2, TOP); parapet(3.3, 25.7, -20, -19.7, TOP); parapet(3.3, 19, 1.7, 2, TOP, 0.8); parapet(20.6, 25.7, 1.7, 2, TOP, 0.8);
  for (const [x, z] of [[8, -14.8], [14, -14.8], [20, -9], [20, -3]]) span('plate', x - 3, x + 3, TOP, TOP + 0.03, z - 0.6, z + 0.6, { faces: 't', soft: true });
  span('brick', 15.4, 19.4, TOP, TOP + 2.6, -13.4, -10, { tint: DARK_RED, walk: false }); span('concrete', 15.1, 19.7, TOP + 2.6, TOP + 2.78, -13.7, -9.7, { tint: PALE, walk: false, show: 'b' }); prop('door', 18.6, TOP, -9.98, { t: 0x6e3a30 });
  thing('acunit', 7, TOP, -5, 2.2, 1.32, 0.95, 0, { w: 2.2 }); thing('acunit', 7, TOP, -7, 2.2, 1.32, 0.95, 0, { w: 2.2 }); thing('acunit', 23.4, TOP, -16.8, 2.2, 1.32, 0.95, Math.PI / 2, { w: 2.2 });
  span('brick', 10.6, 12.2, TOP, TOP + 1.9, -18.8, -17.9, { tint: DARK_RED, walk: false }); prop('vent', 11, TOP + 1.9, -18.35, { h: 0.4 }); prop('vent', 11.8, TOP + 1.9, -18.35, { h: 0.4 });
  for (const [x, z] of [[22.6, -6.4], [5, -17.6], [13.2, -1]]) { prop('skylight', x, TOP, z, { w: 1.6, d: 1.6 }); add('paint', x, TOP, z, 1.84, 0.36, 1.84, { hide: true, surf: 'metal' }); }
  prop('antenna', 24.6, TOP, -1, { h: 5 }); prop('antenna', 4.4, TOP, -11.8, { h: 4 }); prop('dish', 24.4, TOP, -12.2, { r: 2.4 }); prop('dish', 17, TOP + 2.78, -11, { r: 2.8 }); prop('dish', -25, 0, 5, { r: 1.7 }); prop('antenna', -24.8, 0, 18.8, { h: 5 });
  return {};
}

// ---- Cover that changes from match to match. Each line is one spot and what may stand there; null leaves it empty. ----
const spin = (r, a) => (r() - 0.5) * a;
const boxes = (x, y, z) => (k, r) => { k.crate(x, y, z, 1.2, spin(r, 0.6)); k.crate(x + 1.1, y, z + 0.2, 0.85, spin(r, 1)); if (r() < 0.6) k.crate(x + 0.1, y + 1.2, z, 0.8, spin(r, 1)); };
const ac = (x, y, z, a = 0) => (k, r) => k.thing('acunit', x, y, z, 1.6, 1.32, 0.95, a + spin(r, 0.2), { w: 1.6 });
const wall_ = (x, y, z, a = 0) => (k) => k.barrier(x, y, z, a);
const pile = (x, y, z) => (k, r) => k.pallet(x, y, z, 6 + Math.floor(r() * 4), spin(r, 0.8));
const drums = (x, y, z) => (k, r) => { k.barrel(x, y, z, 0x2f5d78); k.barrel(x + 0.62, y, z + 0.1, 0x8d3a24); if (r() < 0.5) k.barrel(x + 0.25, y, z + 0.62, 0x6c6f2c); };
const green = (x, y, z, a = 0) => (k, r) => k.thing('planter', x, y, z, 2, 1.15, 0.6, a, { w: 2, tall: 0.95, seed: 1 + Math.floor(r() * 90) }, 'wood');
const seat = (x, y, z, a = 0) => (k, r) => k.thing('sofa', x, y, z, 1.9, 0.86, 0.85, a + spin(r, 0.3), { w: 1.9, t: [0x5a2f33, 0x35506a, 0x4a5a48][Math.floor(r() * 3)] }, 'card');
const round = (x, y, z, sun) => (k, r) => { k.thing('table', x, y, z, 0.8, 0.76, 0.8, r() * 3, {}, 'wood'); if (sun) k.prop('umbrella', x, y, z, { t: [0x9c3a2a, 0x2f5d78, 0xc08a18][Math.floor(r() * 3)] }); };
const slots = [
  [boxes(-10, 0, -15.4), ac(-10, 0, -14.8), null], [boxes(-19, 0, -9), pile(-18.4, 0, -9.2), wall_(-18.6, 0, -9, 0.3)], [ac(-16.6, 0, -2.4, 0.2), green(-16.6, 0, -2, 0), null], [wall_(-10, 0, -1.2, 1.4), drums(-10.2, 0, -1.4), boxes(-10.4, 0, -1.6)],
  [boxes(-22.6, 0, 5.2), pile(-22.4, 0, 5.6), null], [green(-10.4, 0, 7, 1.57), wall_(-10.4, 0, 7, 1.5), boxes(-10.6, 0, 7.4)], [drums(-11, 0, 15.4), ac(-10.8, 0, 15.6, 0.1), pile(-10.8, 0, 15.6)], [boxes(-20.4, 0, -14.8), drums(-20, 0, -15), null], [pile(-19.2, 0, 12.4), green(-19.2, 0, 12.4, 0), null],
  [boxes(-1.6, LOW, -6.4), wall_(-1.6, LOW, -6.2, 0.1), green(-1.6, LOW, -6.2)], [pile(-2.6, LOW, 1.8), boxes(-2.4, LOW, 0.4), drums(-2.2, LOW, 0.6)], [wall_(-1.4, LOW, 8, 0.2), ac(-1.6, LOW, 7.8, 1.5), null], [boxes(-0.6, LOW, 15.8), drums(-1, LOW, 16), seat(-1, LOW, 16.2, 0.3)], [seat(-3.4, LOW, -12.4, 1.4), pile(-3.2, LOW, -12.6), null],
  [round(11, 0.12, 11.6, true), seat(11, 0.12, 11.4, 1.57), null], [round(14.6, 0.12, 11, true), green(14.6, 0.12, 11.2, 0)], [round(18, 0.12, 12.4, true), seat(18, 0.12, 12.4, -1.57), null], [green(8, 0, 6.6, 0), wall_(8, 0, 6.6, 0.1), boxes(7.8, 0, 6.8)], [boxes(22.6, 0, 12), pile(22.8, 0, 12.4), drums(22.6, 0, 12)], [green(7, 0, 17.6, 0), wall_(6.8, 0, 17.4, 0.4), null], [boxes(17, 0, 6.6), wall_(17, 0, 6.4, -0.2), null], [pile(22.2, 0, 17.4), green(22.2, 0, 17.4, 0), null],
  [seat(10.6, 0, -4.6, 0), seat(10.4, 0, -0.8, Math.PI), round(10.4, 0, -4.4)], [seat(17.6, 0, -4.8, 0), round(17.4, 0, -4.4), boxes(17, 0, -4.8)], [round(17.6, 0, -0.6), green(17.6, 0, 0.6, 0), null], [boxes(5, 0, -12), pile(5, 0, -12.2), null], [boxes(23.4, 0, -18.4), seat(20, 0, -18.4, 0), null], [drums(16, 0, -9.6), null, null],
  [ac(11.4, TOP, -10.6, 0.1), boxes(11, TOP, -10.4), wall_(11.2, TOP, -10.4, 0.2)], [boxes(13, TOP, -5.6), pile(13.4, TOP, -5.6), drums(13.2, TOP, -5.6)], [ac(21.6, TOP, -10.8, 1.57), wall_(21.6, TOP, -10.4, 1.5), null], [wall_(17.6, TOP, -1.2, 0), green(17.4, TOP, -1.2, 0), null], [boxes(17.6, TOP, -17.6), ac(17.6, TOP, -17.4), null], [pile(5.6, TOP, -1.2), ac(5.6, TOP, -1), null],
];

// ---- Light: a low moon, the glow of the city, neon and whatever people left on ----------------------------------------
const warm = [1, 0.72, 0.42], pink = [1, 0.2, 0.42], teal = [0.16, 0.85, 0.9], tube = [0.8, 1, 0.9];
const LAMPS = [
  { k: 'moon', x: -0.62, y: 0.62, z: 0.48, c: [0.36, 0.48, 0.74], p: 1.1 },
  { k: 'neon', x: -17, y: 3.1, z: 18.9, w: 7.6, d: 2.4, n: [0, 0, -1], c: pink, p: 60 }, { k: 'neon', x: 2.8, y: -0.62, z: 4.6, w: 1.2, d: 0.6, r: Math.PI / 2, n: [-1, 0, 0], c: teal, p: 16 }, { k: 'neon', x: 14.5, y: 2.05, z: 16.25, w: 3.8, d: 0.7, n: [0, 0, -1], c: pink, p: 20 },
  { k: 'neon', x: 16.8, y: TOP + 1.9, z: -9.8, w: 2.4, d: 0.6, n: [0, 0, 1], c: teal, p: 17 }, { k: 'neon', x: -14, y: 2.45, z: 0.36, w: 1.4, d: 0.4, n: [0, 0, -1], c: [1, 0.3, 0.12], p: 9 }, { k: 'neon', x: 20, y: 2.55, z: -19.6, w: 4, d: 0.5, n: [0, 0, 1], c: [0.62, 0.3, 1], p: 18 },
  { k: 'skylight', x: -20.4, y: 0.3, z: -5.4, w: 3, d: 2, c: warm, p: 26 }, { k: 'skylight', x: -20.4, y: 0.3, z: 2.6, w: 2.4, d: 1.6, c: warm, p: 18 }, { k: 'skylight', x: -10, y: 0.3, z: -8.6, w: 1.8, d: 2.6, c: warm, p: 20 }, { k: 'skylight', x: 22.6, y: TOP + 0.3, z: -6.4, w: 1.6, d: 1.6, c: warm, p: 12 }, { k: 'skylight', x: 5, y: TOP + 0.3, z: -17.6, w: 1.6, d: 1.6, c: tube, p: 12 }, { k: 'skylight', x: 13.2, y: TOP + 0.3, z: -1, w: 1.6, d: 1.6, c: warm, p: 12 },
  ...[[-24.6, -9.6, 3.1], [-15.2, -11.2, 3]].map(([x, z, y]) => ({ k: 'sodium', x, y, z, c: [1, 0.55, 0.18], p: 24 })), { k: 'cage', x: -14, y: 2.62, z: 3, c: [1, 0.9, 0.7], p: 8 }, { k: 'cage', x: -11.42, y: 2.4, z: 4.6, c: warm, p: 8 },
  ...[[-6.8, -14, -0.7], [-6.8, 14.6, -0.7], [2.8, -12, -0.7]].map(([x, z, y]) => ({ k: 'cage', x, y, z, c: [1, 0.62, 0.28], p: 16 })), { k: 'tube', x: -2, y: -0.2, z: 2.3, w: 2.4, c: tube, p: 14 },
  ...Array.from({ length: 12 }, (_, i) => ({ k: 'bulb', x: 9.4 + (i % 6) * 2, y: 2.62 - Math.abs((i % 6) - 2.5) * -0.06, z: i < 6 ? 10.4 : 13.6, c: warm, p: 3.4 })), ...[-15, -4].flatMap((z) => [{ k: 'cone', x: 9.4, y: 2.35, z: z + (z > -10 ? 0.6 : 0), top: 3.05, c: z > -10 ? warm : [0.85, 1, 0.95], p: z > -10 ? 36 : 22 }]),
  { k: 'cone', x: 17.6, y: 2.35, z: -3, top: 3.05, c: warm, p: 34 }, { k: 'cone', x: 22.6, y: 2.35, z: -3.2, top: 3.05, c: warm, p: 30 }, { k: 'tube', x: 6.6, y: 2.95, z: -12.6, w: 1.5, c: [0.85, 1, 0.95], p: 14 }, { k: 'tube', x: 7.4, y: 2.95, z: -9, w: 1.2, c: [1, 0.8, 0.55], p: 17 }, { k: 'tube', x: 15.6, y: 2.95, z: -9, w: 1.2, c: [1, 0.8, 0.55], p: 17 }, { k: 'tube', x: 23.4, y: 2.95, z: -9, w: 1.2, c: [1, 0.8, 0.55], p: 17 }, { k: 'cage', x: 25.6, y: 2.4, z: -13.4, c: [1, 0.7, 0.42], p: 11 }, { k: 'cage', x: 5, y: 2.5, z: 1.6, c: warm, p: 12 }, { k: 'cage', x: 24.6, y: 2.6, z: -7, c: warm, p: 12 }, { k: 'cage', x: 13.6, y: 2.6, z: 1.5, c: warm, p: 11 },
  { k: 'cone', x: 20, y: 2.3, z: -13, top: 3.05, c: [1, 0.7, 0.42], p: 30 }, { k: 'cage', x: 15.6, y: 2.85, z: -17.8, c: [0.62, 0.4, 1], p: 18 }, { k: 'cage', x: 20, y: TOP + 2.4, z: -13.9, c: [1, 0.62, 0.28], p: 10 }, { k: 'sodium', x: 10.6, y: TOP + 2.6, z: 1.6, c: [1, 0.55, 0.18], p: 16 },
];
const SPAWNS = [
  [-25, 0, 14.6, 5.2], [-24.6, 0, -1, 4.7], [-8.2, 0, -11.6, 1.2], [-9, 0, 18.4, 0.6], [-23.8, 0, -18.8, 3.8], [-24.2, TOP, -12.4, 5.6], [-14, 0, 3, 0], [-2.4, LOW, -18, 3.1], [-2.6, LOW, 18.6, 0.1], [0.4, LOW, -12, 2.2], [-0.2, LOW, 4.6, 1.2],
  [5, 0, 18.4, 5.6], [24.6, 0, 18.4, 0.8], [24.6, 0, 8.4, 1.4], [4.4, 0, -6.4, 4], [24.6, 0, -6.8, 1.3], [4.4, 0, -18.6, 3.9], [12.6, 0, -11.6, 0.9], [24.8, 0, -18.8, 2.4], [15, 0, -14, 4.6], [24.6, TOP, -18.8, 2.3], [4.4, TOP, -4, 4.8], [24.8, TOP, -8.6, 1.5], [9, TOP, -18.8, 3.6],
];

// Pipes, cables, string lights, door frames, and the greenhouse's roof.
function extra({ W, V, frame, at }) {
  const T1 = 0x55595a, CU = 0x6d3a24; for (const [a, b] of [[[-26, 0.12, -10.6], [-14, 0.12, -10.6]], [[-14, 0.12, -10.6], [-14, 0.12, -6.6]], [[-25.4, 0.12, 6.6], [-25.4, 0.12, 18]], [[10, TOP + 0.12, -9.2], [10, TOP + 0.12, -17.6]], [[8.2, TOP + 0.12, -6], [15.2, TOP + 0.12, -6.4]]]) W.tube('paint', 0.05, a, b, T1);
  W.box('paint', 0.5, 0.42, 6.4, -13.9, 0.1, -8.9, 0x9aa0a2); W.box('paint', 0.5, 0.42, 5, 25.1, TOP + 0.1, -13.4, 0x9aa0a2); for (const z of [-19, -13, -6.6, 6.4, 17]) { W.tube('paint', 0.05, [-6.92, LOW, z], [-6.92, -0.2, z], CU); W.tube('paint', 0.045, [2.92, LOW, z * 0.9 + 0.6], [2.92, z < 0 ? 3.2 : -0.2, z * 0.9 + 0.6], CU); }
  for (const z of [10.4, 13.6]) for (let i = 0; i < 12; i++) { const X = (k) => 9.1 + k * 0.9, Y = (k) => 2.86 - Math.sin((k % 2.22) / 2.22 * Math.PI) * 0.12; W.tube('paint', 0.007, [X(i), Y(i), z], [X(i + 1), Y(i + 1), z], 0x1b1c1e, { n: 3 }); } for (const z of [9.1, 16.5]) W.box('wood', 10.9, 0.12, 0.09, 14.5, 2.86, z, 0x8d7355); for (const x of [9.1, 14.5, 19.9]) W.box('wood', 0.09, 0.12, 7.4, x, 2.86, 12.8, 0x8d7355);
  frame('x', 0.6, -14.7, -13.3, 0, DOOR, 0x4a4f50); frame('x', 5.4, -14.7, -13.3, 0, DOOR, 0x4a4f50); frame('z', 3.15, -9.9, -8.5, 0, DOOR, 0x4a4f50); frame('x', 1.85, 4.8, 7.2, 0, 2.4, 0x2b2d2f); frame('x', 1.85, 21.4, 23.8, 0, 2.4, 0x2b2d2f);
  for (const [z, a, b, h] of [[-7.6, 9.8, 12.4, 2.4], [-7.6, 21.6, 23.2, DOOR], [-10.4, 7, 8.6, DOOR], [-10.4, 18.8, 20.4, DOOR], [-15.6, 23.9, 25.2, DOOR]]) frame('x', z, a, b, 0, h, 0x5b4636); frame('z', 14, -16.6, -15, 0, DOOR, 0x5b4636);
  // greenhouse roof ribs
  for (let i = 0; i <= 6; i++) { const z = 8 + i * 1.5; W.tube('paint', 0.03, [-24.2, 2.5, z], [-19.1, 3.5, z], 0xb9bdb8, { n: 5 }); W.tube('paint', 0.03, [-14, 2.5, z], [-19.1, 3.5, z], 0xb9bdb8, { n: 5 }); } W.tube('paint', 0.04, [-19.1, 3.5, 8], [-19.1, 3.5, 17], 0xb9bdb8);
  // bottles behind the bar, acoustic panels in the studio, a rug
  for (let i = 0; i < 26; i++) W.cyl('paint', 0.035, 0.24 + (i * 37 % 7) * 0.012, 12.4 + i * 0.168, 1.3 + (i % 2) * 0.45, 16.3, [0x3f7f5a, 0x8f3a2c, 0xc79a35, 0x35506a, 0xd0ccbd][i % 5], { n: 7, top: 0.014 }); for (const y of [1.26, 1.71]) W.box('wood', 4.7, 0.04, 0.2, 14.5, y, 16.3, 0x8d6d4d);
  for (let i = 0; i < 6; i++) W.box('plaster', 0.9, 0.9, 0.07, 17 + i * 1.5, 1.2 + (i % 2) * 0.35, -19.66, [0x5a3f6a, 0x35506a, 0x7d3b34][i % 3]); W.box('carpet', 4.4, 0.02, 3, 10.4, 0, -2.6, 0xffffff); W.box('carpet', 3.6, 0.02, 2.6, 17.6, 0, -2.6, 0xd8b0a0);
  for (const x of [9, 13, 17, 21]) W.box('wood', 0.16, 0.2, 9.2, x, 2.86, -2.8, 0x6b4c36);
}

export default {
  id: 'rooftops', name: 'Rooftops', about: 'Three roofs and a penthouse after rain', rooms: ROOMS, lamps: LAMPS, spawns: SPAWNS, build, slots, extra,
  bounds: { x0: -26.5, x1: 26.5, z0: -20.5, z1: 20.5, y0: LOW - 0.1 }, stage: { x: 9.4, y: 0, z: -8.9, yaw: -Math.PI / 2 }, haze: [0.016, 0.021, 0.034],
  sky: [[0.012, 0.017, 0.03], [0.11, 0.075, 0.07]], night: { moon: [-0.62, 0.62, 0.48] },
  volume: { x0: -25.9, y0: LOW + 0.2, z0: -19.9, step: [0.72, 0.74, 0.72], n: [73, 14, 56] }, probe: { at: [0, 5, 6], lo: [-60, LOW, -60], hi: [60, 40, 60] },
  roof: (f) => (f.x > 3 && f.z < 2 && f.y < 2.4 ? 3 : f.y > 2.4 ? f.y + 3.4 : f.y < -1 ? 0.2 : f.x < -11 && f.x > -17 && f.z > 0.5 && f.z < 5.5 ? 2.8 : 4.4),
  signs: { ATLAS, PICS, PLACED, ON, GLOW }, dust: [[-26, 52, -20, 40, -3, 9]],
  sound: { engine: [23, 1, 5.4], drip: [-6, 8, LOW, -18, 36], wind: 'High roof' },
};
