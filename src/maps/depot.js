// Depot 9: an underground freight depot with a hall, an upper deck, back rooms and a train tunnel.
import { DOOR } from '../arena.js';
import { ATLAS, PICS, PLACED, ON } from './depot-signs.js';

const PIT = -1.1, DECK = 3.4;
const ROOMS = [ // for call-outs, echo size and the baked light
  { name: 'Main hall', x0: -11, x1: 11, z0: -15, z1: 9, y0: -0.1, y1: 7, echo: 1 },
  { name: 'Upper deck', x0: -21, x1: -11, z0: -15, z1: 9, y0: 3.3, y1: 7, echo: 0.9 },
  { name: 'Generator', x0: -21, x1: -11, z0: -15, z1: -6.1, y0: 0, y1: 3.2, echo: 0.35 },
  { name: 'Stores', x0: -21, x1: -11, z0: -6.1, z1: 1.1, y0: 0, y1: 3.2, echo: 0.3 },
  { name: 'Lockers', x0: -21, x1: -11, z0: 1.1, z1: 9, y0: 0, y1: 3.2, echo: 0.4 },
  { name: 'South passage', x0: -21, x1: 11, z0: 9, z1: 12.4, y0: 0, y1: 3.2, echo: 0.45 },
  { name: 'Office', x0: -9, x1: 4, z0: 12.4, z1: 17, y0: 0, y1: 3.2, echo: 0.2 },
  { name: 'Pump room', x0: -21, x1: -9, z0: 12.6, z1: 22, y0: -1.2, y1: 4.4, echo: 0.75 },
  { name: 'Freight tunnel', x0: 11, x1: 21.4, z0: -15, z1: 15, y0: -1.2, y1: 5.4, echo: 1 },
];
function build(k) {
  const { add, span, prop, wall, stairs, rail, container, desk, shelf, thing } = k;
  // ---- Shell ---------------------------------------------------------------------------------------
  const fl = { faces: 't' }, ce = { faces: 'b', walk: false };
  span('floor', -21.3, 15, -0.3, 0, -15.3, 9.15, fl);            // hall, west wing and platform
  span('floor', -21.3, 15, -0.3, 0, 9.15, 16.4, fl); span('floor', -9.3, 15, -0.3, 0, 16.4, 17.2, fl);
  span('gravel', 15, 21.4, PIT - 0.3, PIT, -15.3, 15.3, fl);     // track bed
  span('concrete', 14.7, 15, PIT, 0, -13.2, 13.2, { faces: 'e', walk: false }); // platform edge
  span('concrete', -11, 11, 7, 7.3, -15, 9, ce);                 // hall ceiling
  span('concrete', -21.3, -11, 7, 7.3, -15.3, 9, ce);
  span('concrete', -21.3, 11, 3.2, 3.5, 9, 12.4, ce);            // south passage
  span('concrete', -9.3, 4.3, 3.2, 3.5, 12.4, 17.2, ce);
  span('concrete', 11, 21.7, 5.4, 5.7, -15.3, 15.3, { ...ce, hide: true }); // tunnel vault is drawn separately
  span('concrete', -21, -11.15, 3.2, DECK - 0.06, -15, 9, { faces: 'b' });  // under the upper deck
  span('plate', -21, -11, DECK - 0.06, DECK, -15, 9, { faces: 'te' });
  wall('brick', 'z', -21.15, -15.3, 12.5, 0, 7);                  // far west
  wall('brick', 'x', -15.15, -21.3, 11.15, 0, 7);                 // north
  wall('brick', 'x', 9.15, -21, 11, 0, 7, [[-17.2, -15.6, 0, DOOR], [-7.6, -4.4, 0, 2.7], [3.4, 6.6, 0, 2.7]]); // hall / south passage
  wall('brick', 'z', 11.15, -15, 9, 0, 7, [[-11.5, -7.5, 0, 3.1], [-3.4, -0.6, DECK, 5.7], [2.4, 6.4, 0, 3.1]]); // hall / tunnel
  wall('brick', 'z', 11.15, 9, 12.4, 0, 5.4, [[9.5, 11.9, 0, 2.5]]); // passage / tunnel
  wall('block', 'x', 12.55, -21.3, 11.3, 0, 3.4, [[-19.6, -17.4, 0, 2.6], [-12.6, -11.1, 0, DOOR], [-8.4, -6.9, 0, DOOR], [-5.6, -2.2, 0.95, 2.2], [-1, 2.4, 0.95, 2.2]]); // passage / office
  wall('concrete', 'z', 21.55, -15.3, 15.3, PIT, 5.4);
  wall('concrete', 'z', 11.15, 12.4, 15.3, 0, 5.4);
  wall('block', 'z', -9.15, 12.7, 17.2, 0, 4.6, [[13.2, 14.6, 0, DOOR]]); wall('block', 'z', 4.15, 12.7, 17.2, 0, 3.3); wall('block', 'x', 17.05, -9, 4, 0, 3.3);
  // Gates close the tunnel; the dark beyond them is only scenery.
  for (const s of [-1, 1]) span('metal', 11.3, 21.4, PIT, 5.4, s > 0 ? 15 : -15.3, s > 0 ? 15.3 : -15, { k: 'gate', shoot: true, surf: 'metal' });

  // ---- West wing: generator, stores, lockers, with the deck above ------------------------------------
  wall('block', 'z', -11.15, -15, 9, 0, 3.2, [[-12.4, -10.9, 0, DOOR], [-4.6, -1.4, 0, 2.6], [4.2, 5.8, 0, DOOR]]);
  wall('block', 'x', -6.1, -21, -11.3, 0, 3.2, [[-19.6, -18, 0, DOOR]]);
  wall('tile', 'x', 1.1, -21, -11.3, 0, 3.2, [[-14.4, -12.8, 0, DOOR]]);
  // Generator room
  prop('generator', -16.4, 0, -11.2); add('paint', -16.4, 0, -11.2, 4.2, 1.9, 1.7, { hide: true, surf: 'metal' });
  add('paint', -20.55, 0, -9.4, 0.9, 2.1, 3, { tint: 0x5d6f66, k: 'cabinet', surf: 'metal' });
  for (const [x, z] of [[-12.2, -14.2], [-12.95, -14.35], [-20.3, -14.3]]) prop('barrel', x, 0, z, { tint: x < -20 ? 0x2f5d78 : 0x8d3a24 });
  add('paint', -12.55, 0, -14.27, 1.4, 0.9, 0.7, { hide: true, surf: 'metal' }); add('paint', -20.3, 0, -14.3, 0.62, 0.9, 0.62, { hide: true, surf: 'metal' });
  // Stores: racks of boxes
  shelf(-16.1, 0, -4.6, 4.2, 0); shelf(-17.4, 0, -0.55, 4.8, 0);
  shelf(-20.45, 0, -2.6, 2.6, Math.PI / 2);
  // Locker room, with the mirror on its south-west wall
  for (const [x, z, n] of [[-17.8, 4.4, 5], [-17.8, 5.05, 5]]) prop('lockers', x, 0, z, { n, r: z > 4.7 ? 0 : Math.PI });
  add('paint', -17.8, 0, 4.725, 2.35, 1.95, 1.15, { hide: true, surf: 'metal' });
  prop('lockers', -20.72, 0, 6.9, { n: 8, r: Math.PI / 2 }); add('paint', -20.72, 0, 6.9, 0.52, 1.95, 3.7, { hide: true, surf: 'metal' });
  add('wood', -13.2, 0, 7.2, 0.42, 0.46, 2, { k: 'bench', surf: 'wood' });
  const mirror = { x: -17.6, y: 0.1, z: 1.255, w: 2.5, h: 2.35 }; // hangs on the locker room's north wall, facing +z

  // ---- Stairs, deck rail and bridge ------------------------------------------------------------------
  stairs(-10.95, -9.35, -3.6, -10.4, 0, DECK, 18);
  span('plate', -11, -9.3, DECK - 0.1, DECK, -12.2, -10.4);
  rail(-9.32, -12.2, -9.32, -10.4, DECK); rail(-11, -12.2, -9.32, -12.2, DECK);
  stairs(-10.95, -9.35, 0.6, 7.2, 0, DECK, 18);
  span('plate', -11, -9.3, DECK - 0.1, DECK, 7.2, 9);
  rail(-9.32, 7.2, -9.32, 9, DECK);
  for (const [a, b] of [[-15, -12.2], [-10.4, -2.9], [-1.1, 7.2]]) rail(-11.02, a, -11.02, b, DECK);
  span('plate', -11, 11, DECK - 0.1, DECK, -2.9, -1.1);          // the bridge
  rail(-11, -2.86, 11, -2.86, DECK); rail(-11, -1.14, 11, -1.14, DECK);
  span('plate', 11, 13.6, DECK - 0.1, DECK, -3.4, -0.6);         // perch over the platform
  rail(13.56, -3.4, 13.56, -1.5, DECK); rail(11.3, -3.38, 13.6, -3.38, DECK);
  for (const x of [-4, 4]) for (const z of [-2.75, -1.25]) prop('hanger', x, DECK, z, { h: 7 - DECK });
  // Upper deck: racking and boxes for cover
  shelf(-17.6, DECK, -7.4, 4.8, 0); shelf(-17.6, DECK, 3.2, 4.8, 0);

  // ---- Main hall -------------------------------------------------------------------------------------
  for (const [x, z] of [[-6, -5.6], [6.6, -0.2], [-6, 4.4], [3.2, -12.6]]) { span('concrete', x - 0.32, x + 0.32, 0, 7, z - 0.32, z + 0.32, { faces: 'nsew', walk: false }); prop('guard', x, 0, z); }
  container(-2.2, 0, -9.6, 0.06, 0x9c3b25, 2);
  container(6.7, 0, -7.6, Math.PI / 2, 0x2c5a72, 0); container(6.5, 2.6, -7.2, Math.PI / 2 + 0.09, 0xa87a22, 0);
  container(1.2, 0, 4.6, Math.PI / 2 - 0.1, 0x3f5b43, 1);
  prop('forklift', 4.4, 0, 0.9, { r: 2.5 }); add('paint', 4.4, 0, 0.9, 1.15, 2.05, 2.3, { hide: true, surf: 'metal', r: 2.5, walk: false });
  prop('cable', -1.2, 0, 7.1, { r: 0.7 }); add('wood', -1.2, 0, 7.1, 0.9, 1.2, 1.2, { hide: true, surf: 'wood', r: 0.7 });
  for (const [x, z, t] of [[10.4, -5.2, 0x8d3a24], [10.35, -5.95, 0x8d3a24], [-8.3, 8.3, 0x2f5d78], [2.4, -14.4, 0x6c6f2c], [1.7, -14.5, 0x2f5d78]]) { prop('barrel', x, 0, z, { tint: t }); add('paint', x, 0, z, 0.58, 0.88, 0.58, { hide: true, surf: 'metal' }); }

  // ---- South passage and office ------------------------------------------------------------------------
  // ---- Pump room: a walkway along the door side, and a lower floor with the pumps ------------------------
  span('tile', -21.3, -9, PIT - 0.3, PIT, 16.4, 22.2, { ...fl, tint: 0xa9b8ae }); span('concrete', -21.3, -9, PIT, 0, 16.36, 16.4, { faces: 's', walk: false }); span('concrete', -21.3, -9, 4.4, 4.7, 12.4, 22.2, ce);
  wall('brick', 'z', -21.15, 12.5, 22.3, PIT, 4.4); wall('brick', 'x', 22.15, -21, -9, PIT, 4.4); wall('brick', 'z', -9.15, 17.2, 22.3, PIT, 4.4); span('block', -9.3, -9, PIT, 0, 16.4, 17.2); wall('block', 'x', 12.55, -21.3, -9, 3.4, 4.4);
  stairs(-21, -19.2, 16.4, 18.8, 0, PIT, 6, 'concrete'); stairs(-11.1, -9.3, 16.4, 18.8, 0, PIT, 6, 'concrete'); rail(-19.2, 16.36, -11.1, 16.36, 0);
  for (const x of [-17.2, -13.2]) thing('pump', x, PIT, 19.4, 1.5, 1.7, 2.6); add('paint', -20.6, 0, 13.9, 0.55, 1.9, 1.6, { tint: 0x5d6f66, k: 'cabinet', surf: 'metal' });
  desk(-3.6, 14.9, 0); desk(0.4, 15.4, 0.2);
  add('paint', -8.55, 0, 16.2, 0.8, 1.35, 0.55, { tint: 0x6b6f6a, k: 'cabinet', surf: 'metal' }); add('paint', 3.5, 0, 14.2, 0.6, 1.35, 1, { tint: 0x55625c, k: 'cabinet', surf: 'metal' });

  // ---- Freight tunnel: platform, sunken track and a boxcar you can fight through ------------------------
  const CAR = { x: 18.1, z: -2.2, w: 2.9, l: 12.4, h: 2.75 };
  {
    const { x, z, w, l, h } = CAR, x0 = x - w / 2, x1 = x + w / 2, z0 = z - l / 2, z1 = z + l / 2, t = 0.1, tint = 0x7a3b2a, o = { tint, surf: 'metal', k: 'car' };
    span('plate', x0, x1, -0.16, 0, z0, z1); span('metal', x0 + 0.2, x1 - 0.2, -0.5, -0.16, z0, z1, { walk: false, tint: 0x33302d });
    for (const [a, b] of [[z0, z - 4], [z - 1.8, z + 1.8], [z + 4, z1]]) { span('ribbed', x0, x0 + t, 0, h, a, b, o); }
    for (const [a, b] of [[z0, z - 1.3], [z + 1.3, z1]]) span('ribbed', x1 - t, x1, 0, h, a, b, o);
    span('ribbed', x0, x1, 0, h, z0, z0 + t, o); span('ribbed', x0, x1, 0, h, z1 - t, z1, o);
    span('ribbed', x0, x1, h, h + 0.1, z0, z1, { ...o, walk: true });
    for (const s of [-4.4, 4.4]) { prop('bogie', x, PIT, z + s); span('metal', x0 + 0.3, x1 - 0.3, PIT, -0.5, z + s - 1.1, z + s + 1.1, { hide: true, walk: false, surf: 'metal' }); }
    for (const s of [-2.9, 2.9]) span('plate', 14.9, x0 + 0.05, -0.08, 0.01, z + s - 0.8, z + s + 0.8); // dock plates
  }
  stairs(15, 16.5, 10.7, 13.1, PIT, 0, 6, 'concrete'); span('floor', 15, 16.5, -0.3, 0, 13.1, 15, {}); span('concrete', 15, 16.5, PIT, -0.3, 13.1, 15, { faces: 'ew', walk: false });
  stairs(15, 16.5, -10.7, -13.1, PIT, 0, 6, 'concrete'); span('floor', 15, 16.5, -0.3, 0, -15, -13.1, {}); span('concrete', 15, 16.5, PIT, -0.3, -15, -13.1, { faces: 'ew', walk: false });
  for (const z of [-12.4, -5, 5.4, 11.4]) span('concrete', 14.1, 14.6, 0, 5.4, z - 0.25, z + 0.25, { faces: 'nsew', walk: false });
  prop('rails', 18.1, PIT, 0);
  return { mirror, CAR };
}

// ---- Cover that changes from match to match: one line is one spot and what may stand there -------------------
const spin = (r, a) => (r() - 0.5) * a;
const boxes = (x, y, z, s = 1.2) => (k, r) => { k.crate(x, y, z, s, spin(r, 0.5)); if (r() < 0.8) k.crate(x + s * 0.92, y, z + 0.2, s * 0.75, spin(r, 0.8)); if (r() < 0.55) k.crate(x + 0.1, y + s, z, s * 0.7, spin(r, 1)); };
const one = (x, y, z, s = 1.1) => (k, r) => k.crate(x, y, z, s, spin(r, 0.6)), pile = (x, y, z) => (k, r) => k.pallet(x, y, z, 5 + Math.floor(r() * 5), spin(r, 0.6)), block = (x, y, z, a = 0) => (k, r) => k.barrier(x, y, z, a + spin(r, 0.3));
const drums = (x, y, z) => (k, r) => { k.barrel(x, y, z, 0x2f5d78); k.barrel(x + 0.62, y, z + 0.12, 0x8d3a24); if (r() < 0.5) k.barrel(x + 0.25, y, z + 0.64, 0x6c6f2c); };
const carton = (x, y, z) => (k, r) => { k.add('card', x, y, z, 0.7, 0.55, 0.6, { r: spin(r, 0.8), surf: 'card' }); k.add('card', x - 0.7, y, z - 0.1, 0.5, 0.42, 0.5, { r: spin(r, 2), surf: 'card' }); if (r() < 0.6) k.add('card', x, y + 0.55, z, 0.5, 0.4, 0.5, { r: spin(r, 2), surf: 'card' }); };
const E = Math.PI / 2, slots = [
  [one(-13, 0, -5.2, 0.9), carton(-13, 0, -5.2), null], [one(-12.9, 0, 0.35, 0.8), drums(-13.2, 0, 0.2), null], [one(-13.2, DECK, -6.2), pile(-13.4, DECK, -6.2), drums(-13.4, DECK, -6.3)], [boxes(-14.4, DECK, 1.6), block(-13.8, DECK, 1.4), null], [one(-19.8, DECK, -2), pile(-19.6, DECK, -2.1), null], [one(-13, DECK, -13.6), carton(-13, DECK, -13.8), drums(-13.2, DECK, -13.8)], [pile(-16.2, DECK, -2.1), block(-16.2, DECK, -2, E), boxes(-16.4, DECK, -2.1, 1)], [pile(-18.4, DECK, 7.2), boxes(-18.6, DECK, 7.4, 1.1), null],
  [boxes(-3.4, 0, -1.2, 1.3), block(-3, 0, -1), pile(-3, 0, -1.1)], [boxes(8.4, 0, -13.6), pile(8.8, 0, -13.4), drums(8.6, 0, -13.8)], [boxes(-7.9, 0, -13.6), drums(-7.6, 0, -13.8), null], [one(9.6, 0, 0.6), drums(9.4, 0, 0.6), null], [boxes(8.4, 0, 7.7, 1.1), block(8.8, 0, 7.4, 0.4), carton(8.8, 0, 7.8)], [pile(-4.6, 0, 7.5), block(-4.4, 0, 7.3, 0.2), one(-4.6, 0, 7.4, 1.2)], [pile(1.9, 0, -5.2), boxes(1.4, 0, -5.3, 1.1), block(1.8, 0, -5.2)], [pile(-7.2, 0, 1.2), block(-7, 0, 1.2, E), boxes(-7.4, 0, 1.2, 1.1)],
  [block(8.6, 0, -9.7, E), drums(8.8, 0, -10), null], [block(8.7, 0, 4.2, E), one(8.8, 0, 4.2, 1.2), null], [block(-0.6, 0, -13.2), boxes(-0.8, 0, -13.4, 1), null], [one(-12.6, 0, 11.6, 1), carton(-12.4, 0, 11.7), null], [block(0.2, 0, 10.2), one(0.2, 0, 10, 1), carton(0.4, 0, 10)], [carton(8.6, 0, 11.7), one(8.6, 0, 11.6, 0.9), null],
  [one(18.7, 0, -7.4, 1), carton(18.6, 0, -7.4), null], [one(17.3, 0, -2, 0.9), carton(17.6, 0, -2), null], [one(18.6, 0, 3.1, 1.1), drums(18.4, 0, 2.8), null], [block(13.2, 0, 1.2), pile(12.8, 0, 1.2), null], [one(12.1, 0, -5.6, 1.2), drums(12, 0, -5.8), null], [boxes(12.2, 0, 8.3, 1.1), block(12.8, 0, 8.3), carton(12.8, 0, 8.4)], [pile(12.2, 0, -13.6), boxes(12.2, 0, -13.8, 1), null],
  [block(18.6, PIT, 8.6), boxes(18.4, PIT, 8.6, 1), null], [one(20.4, PIT, 11.8, 1.2), pile(20.2, PIT, 11.8), null], [one(20.3, PIT, -11.4, 1.3), drums(20.2, PIT, -11.6), null], [block(18.4, PIT, -11.4), boxes(18.2, PIT, -11.6, 1), null],
  [boxes(-15.6, 0, 14.9, 1), drums(-15.4, 0, 14.8), block(-15.4, 0, 14.9)], [one(-15.2, PIT, 18.2, 1.1), pile(-15.2, PIT, 19), drums(-15.4, PIT, 18.8)], [boxes(-19.8, PIT, 21.3, 0.9), pile(-20, PIT, 21.2), null],
];

// ---- Light fixtures (baked), kinds decide the look ------------------------------------------------------
const LAMPS = [
  ...[[-4.6, -7.6], [3.2, -9.4], [-2.4, 2.4], [6.8, 3.4]].map(([x, z]) => ({ k: 'bay', x, y: 5.75, z, c: [1, 0.93, 0.8], p: 118 })),
  { k: 'grate', x: 1.6, y: 6.98, z: -3.8, w: 4.4, d: 2.4, c: [0.42, 0.62, 1], p: 95 },
  { k: 'grate', x: -7.4, y: 6.98, z: -12.6, w: 3, d: 1.8, c: [0.42, 0.62, 1], p: 45 },
  ...[[-16, -10.4], [-16, -0.8], [-16, 6]].map(([x, z]) => ({ k: 'tube', x, y: 6.4, z, w: 2.4, c: [0.82, 1, 0.86], p: 30, top: 7 })),
  { k: 'cage', x: -14, y: 3.02, z: -8.2, c: [1, 0.24, 0.13], p: 9 }, { k: 'cage', x: -19.4, y: 3.02, z: -13.4, c: [1, 0.24, 0.13], p: 8 }, { k: 'tube', x: -16.4, y: 3.05, z: -13.2, w: 1.5, c: [1, 0.88, 0.66], p: 24 },
  { k: 'tube', x: -17, y: 3.1, z: -2.6, w: 2.4, c: [0.78, 1, 0.84], p: 24 }, { k: 'tube', x: -12.9, y: 3.1, z: -2.9, w: 1.2, c: [0.78, 1, 0.84], p: 11 },
  { k: 'tube', x: -17.6, y: 3.1, z: 2.9, w: 2.4, c: [1, 0.97, 0.9], p: 26 }, { k: 'tube', x: -14.6, y: 3.1, z: 6.8, w: 2.4, c: [1, 0.97, 0.9], p: 24 },
  ...[-18, -9.8, -1.2, 7.2].map((x) => ({ k: 'tube', x, y: 3.1, z: 10.8, w: 1.5, c: [0.8, 1, 0.84], p: 15 })),
  { k: 'tube', x: -18.4, y: 4.2, z: 14.4, w: 2.4, c: [0.78, 1, 0.84], p: 24 }, { k: 'tube', x: -12, y: 4.2, z: 14.4, w: 1.5, c: [0.78, 1, 0.84], p: 15 }, { k: 'cage', x: -20.8, y: 2.4, z: 20, c: [1, 0.55, 0.2], p: 14 }, { k: 'cage', x: -9.5, y: 2.4, z: 20, c: [1, 0.55, 0.2], p: 14 }, { k: 'cage', x: -15.2, y: 3.4, z: 21.8, c: [1, 0.55, 0.2], p: 15 },
  { k: 'cone', x: -3.4, y: 2.45, z: 14.8, c: [1, 0.68, 0.36], p: 15 }, { k: 'cone', x: 0.6, y: 2.45, z: 15.2, c: [1, 0.68, 0.36], p: 13 },
  ...[-11.8, -6.6, 0.6, 7.6, 12.6].map((z, i) => ({ k: 'sodium', x: 14.4, y: 4.45, z, c: [1, 0.5, 0.14], p: i === 2 ? 22 : 40 })),
  ...[-12.6, 9.6].map((z) => ({ k: 'sodium', x: 21.1, y: 2.9, z, c: [1, 0.5, 0.14], p: 22 })),
  { k: 'cage', x: 18.1, y: 2.6, z: -5.6, c: [1, 0.78, 0.5], p: 7 }, { k: 'cage', x: 18.1, y: 2.6, z: 1.4, c: [1, 0.78, 0.5], p: 7 },
  { k: 'cage', x: 1.45, y: 2.42, z: 3, c: [1, 0.8, 0.55], p: 5 },
];

// ---- Where people start and where bots walk -----------------------------------------------------------
const SPAWNS = [ // x, floor y, z, facing yaw (0 looks north)
  [-9.6, 0, -14, 3.6], [9.8, 0, -11.4, 1.3], [0.2, 0, -14.2, 3.14], [-19.4, 0, -7.4, 5], [-12.4, 0, -13.2, 1.7], [-20, 0, 8, 5.6], [-12.4, 0, 2.2, 2.6],
  [-20, DECK, -13.6, 4.2], [-19.6, DECK, 0.4, 4.7], [-19.6, 0, 11, 4.7], [9.6, 0, 10.4, 1.6], [2.8, 0, 16, 0.9], [-7.6, 0, 16.2, 6], [12.8, 0, 13.8, 0.2],
  [20.4, PIT, 13.6, 0.2], [20.4, PIT, -13.6, 3], [12.7, 0, -12, 3], [9.8, 0, 2.2, 1.6], [-8.6, 0, 6.4, 5.4],
];
// Roof steel, the tunnel's curved lining, ducts, pipes, roller doors and door frames.
function extra({ W, quad, V, frame, YEL }) {
  // Overhead: roof trusses, the tunnel's curved lining, ducts, pipes and cable trays
  for (const z of [-12.8, -9, -5.4, 0.8, 4.6, 7.8]) { W.box('paint', 22, 0.09, 0.16, 0, 6.05, z, 0x3c4044); W.box('paint', 22, 0.09, 0.16, 0, 6.85, z, 0x3c4044); for (let x = -11; x < 10.9; x += 1.1) { const up = Math.round((x + 11) / 1.1) % 2; W.tube('paint', 0.03, [x, up ? 6.1 : 6.88, z], [x + 1.1, up ? 6.88 : 6.1, z], 0x3c4044, { n: 5 }); } }
  for (let z = -13; z < 9; z += 5.4) W.box('paint', 9.8, 0.24, 0.14, -16, 6.72, z, 0x3c4044);
  { const cx = 16.35, cy = 3.3, rx = 5.2, ry = 2.07, n = 18, soft = (v) => Math.sign(v) * Math.abs(v) ** 0.27, X = (a) => cx + soft(Math.cos(a)) * rx, Y = (a) => cy + soft(Math.max(0, Math.sin(a))) * ry; for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; quad('concrete', V(X(a), Y(a), -15), V(0, 0, 30), V(X(b) - X(a), Y(b) - Y(a), 0), 0xd8d2c6); }
    for (let z = -13.5; z < 15; z += 3) for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; W.tube('concrete', 0.13, [X(a), Y(a), z], [X(b), Y(b), z], 0xcfc8bb, { n: 6 }); }
    for (const [dy, t, r] of [[0, 0x6d3a24, 0.07], [0.22, 0x394850, 0.05], [0.36, 0x222325, 0.03]]) W.tube('paint', r, [21.28, 3.35 + dy, -15], [21.28, 3.35 + dy, 15], t); }
  const duct = 0x9aa0a2; W.box('paint', 0.62, 0.5, 23.4, -9.9, 5.4, -3, duct); W.box('paint', 20, 0.42, 0.5, 0, 5.45, -14.5, duct); for (let z = -13; z < 9; z += 2.4) W.box('paint', 0.68, 0.56, 0.06, -9.9, 5.37, z, 0x7c8284);
  W.box('paint', 31, 0.32, 0.42, -5, 2.82, 12.12, duct); for (const [z, r, t] of [[9.5, 0.05, 0x6d3a24], [9.66, 0.035, 0x3f5b43]]) W.tube('paint', r, [-21, 3.02, z], [11, 3.02, z], t);
  for (const [x, z0, z1] of [[-20.7, -15, 9], [-11.45, -15, 9]]) { W.tube('paint', 0.05, [x, 2.98, z0], [x, 2.98, z1], 0x6d3a24); W.tube('paint', 0.03, [x + 0.12, 3.05, z0], [x + 0.12, 3.05, z1], 0x394850); }
  for (const [x, y, z, h] of [[10.86, 0, -12.6, 6], [10.86, 0, 8.4, 6], [-20.86, DECK, -9, 3.3], [-20.86, DECK, 6, 3.3], [21.3, PIT, 3, 4.4], [21.3, PIT, -7, 4.4]]) { W.tube('paint', 0.06, [x, y, z], [x, y + h, z], 0x6d3a24); W.tube('paint', 0.035, [x, y, z + 0.17], [x, y + h, z + 0.17], 0x4a4d50); W.ring('paint', 0.11, 0.02, x + (x > 0 ? -0.1 : 0.1), y + 1.1, z, 0x8d2b20, { r: Math.PI / 2 }); }
  // Roller doors rolled up over the big openings, steel frames round every doorway
  frame('z', 11.15, -11.5, -7.5, 0, 3.1, YEL); frame('z', 11.15, 2.4, 6.4, 0, 3.1, YEL); frame('x', 9.15, -7.6, -4.4, 0, 2.7); frame('x', 9.15, 3.4, 6.6, 0, 2.7); frame('x', 9.15, -17.2, -15.6, 0, 2.25); frame('z', 11.15, 9.5, 11.9, 0, 2.5); frame('z', 11.15, -3.4, -0.6, DECK, 2.3);
  for (const [a, b, h] of [[-12.4, -10.9, 2.25], [-4.6, -1.4, 2.6], [4.2, 5.8, 2.25]]) frame('z', -11.15, a, b, 0, h, 0x34403a); frame('x', -6.1, -19.6, -18, 0, 2.25, 0x34403a); frame('x', 1.1, -14.4, -12.8, 0, 2.25, 0x34403a); frame('x', 12.55, -8.4, -6.9, 0, 2.25, 0x4c3b2c);
  for (const z of [-9.5, 4.4]) { W.cyl('ribbed', 0.26, 4.2, 10.72, 3.45, z, 0x8f9496, { mid: true, rx: Math.PI / 2, n: 16 }); for (const s of [-2.12, 2.12]) W.box('paint', 0.5, 0.6, 0.06, 10.75, 3.14, z + s, YEL); }
}

export default {
  id: 'depot', name: 'Depot 9', about: 'Underground freight depot', rooms: ROOMS, lamps: LAMPS, spawns: SPAWNS, build, extra,
  slots, bounds: { x0: -22, x1: 22, z0: -18, z1: 22.6, y0: -1.2 }, stage: { x: 13.9, y: 0, z: -8.6, yaw: 0 }, haze: [0.020, 0.024, 0.027], dado: { y: [0, DECK], x: -11.3 },
  volume: { x0: -21.2, y0: -1.0, z0: -15.1, step: [0.62, 0.68, 0.62], n: [70, 12, 61] }, probe: { at: [0, 2.6, -3], lo: [-21, -0.2, -15], hi: [21, 7, 15] },
  roof: (f) => (f.y > DECK - 0.6 ? 6.6 : f.z > 12.6 && f.x < -9 ? 4.2 : f.x < -11.2 || f.z > 9.2 ? 3.1 : 5.3), // how high the light that casts people's shadows hangs
  mirrorSeen: (e) => e.x < -11 && e.z > 1.255 && e.z < 9.2 && e.y < 3.2,
  signs: { ATLAS, PICS, PLACED, ON },
  dust: [[-10, 21, -14, 22, 0, 6], [12, 8, -12, 24, 0, 6]], // x, width, z, depth, y, height
  sound: { engine: [-16.4, 1, -11.2], drip: [16, 4, -0.8, -13, 26], wind: 'Freight tunnel' },
};
