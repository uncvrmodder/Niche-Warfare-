// Depot 9: the whole map as plain data, shared by the renderer, the light baker, the bots and the server.
// Metres, y up, north is -z. A solid is a box: centre x/z, bottom y, size w (x) × h × d (z), optional turn r.
//   m   material name      tint  colour multiplier     k    how to draw it (default: a textured box)
//   walk false: nobody stands on it   shoot false: bullets pass   hide: never drawn   faces: which sides are drawn
export const SURFACES = ['concrete', 'metal', 'wood', 'brick', 'gravel', 'card', 'tile', 'body'];
export const ROOMS = [ // for call-outs, echo size and the baked light
  { name: 'Main hall', x0: -11, x1: 11, z0: -15, z1: 9, y0: -0.1, y1: 7, echo: 1 },
  { name: 'Upper deck', x0: -21, x1: -11, z0: -15, z1: 9, y0: 3.3, y1: 7, echo: 0.9 },
  { name: 'Generator', x0: -21, x1: -11, z0: -15, z1: -6.1, y0: 0, y1: 3.2, echo: 0.35 },
  { name: 'Stores', x0: -21, x1: -11, z0: -6.1, z1: 1.1, y0: 0, y1: 3.2, echo: 0.3 },
  { name: 'Lockers', x0: -21, x1: -11, z0: 1.1, z1: 9, y0: 0, y1: 3.2, echo: 0.4 },
  { name: 'South passage', x0: -21, x1: 11, z0: 9, z1: 12.4, y0: 0, y1: 3.2, echo: 0.45 },
  { name: 'Office', x0: -9, x1: 4, z0: 12.4, z1: 17, y0: 0, y1: 3.2, echo: 0.2 },
  { name: 'Freight tunnel', x0: 11, x1: 21.4, z0: -15, z1: 15, y0: -1.2, y1: 5.4, echo: 1 },
];
export const PIT = -1.1, DECK = 3.4;

export const solids = [], ramps = [], props = [];
const add = (m, x, y, z, w, h, d, o = {}) => { const s = { m, x, y, z, w, h, d, r: 0, ...o }; solids.push(s); return s; };
const span = (m, x0, x1, y0, y1, z0, z1, o) => add(m, (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o);
const prop = (k, x, y, z, o = {}) => props.push({ k, x, y, z, r: 0, ...o });
const T = 0.3;
// A wall along x (axis 'x', at z = at) or along z (axis 'z', at x = at), with holes [from, to, bottom, top].
function wall(m, axis, at, a, b, y0, y1, holes = [], o = {}) {
  const put = (p, q, lo, hi) => { if (q - p < 0.01 || hi - lo < 0.01) return; axis === 'x' ? span(m, p, q, lo, hi, at - T / 2, at + T / 2, o) : span(m, at - T / 2, at + T / 2, lo, hi, p, q, o); };
  let p = a;
  for (const [f, t, lo, hi] of [...holes].sort((x, y) => x[0] - y[0])) { put(p, f, y0, y1); put(f, t, y0, lo); put(f, t, hi, y1); p = t; }
  put(p, b, y0, y1);
}
const DOOR = 2.25;

// ---- Shell ---------------------------------------------------------------------------------------
const fl = { faces: 't' }, ce = { faces: 'b', walk: false };
span('floor', -21.3, 15, -0.3, 0, -15.3, 9.15, fl);            // hall, west wing and platform
span('floor', -21.3, 15, -0.3, 0, 9.15, 17.2, fl);
span('gravel', 15, 21.4, PIT - 0.3, PIT, -15.3, 15.3, fl);     // track bed
span('concrete', 14.7, 15, PIT, -0.3, -13.2, 13.2, { faces: 'e', walk: false }); // platform edge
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
wall('block', 'x', 12.55, -21.3, 11.3, 0, 3.4, [[-8.4, -6.9, 0, DOOR], [-5.6, -2.2, 0.95, 2.2], [-1, 2.4, 0.95, 2.2]]); // passage / office
wall('concrete', 'z', 21.55, -15.3, 15.3, PIT, 5.4);
wall('concrete', 'z', 11.15, 12.4, 15.3, 0, 5.4);
wall('block', 'z', -9.15, 12.7, 17.2, 0, 3.3); wall('block', 'z', 4.15, 12.7, 17.2, 0, 3.3); wall('block', 'x', 17.05, -9, 4, 0, 3.3);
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
crate(-13, 0, -5.2, 0.9); crate(-12.9, 0, 0.35, 0.8);
// Locker room, with the mirror on its south-west wall
for (const [x, z, n] of [[-17.8, 4.4, 5], [-17.8, 5.05, 5]]) prop('lockers', x, 0, z, { n, r: z > 4.7 ? Math.PI : 0 });
add('paint', -17.8, 0, 4.725, 2.35, 1.95, 1.15, { hide: true, surf: 'metal' });
prop('lockers', -20.72, 0, 6.9, { n: 8, r: Math.PI / 2 }); add('paint', -20.72, 0, 6.9, 0.52, 1.95, 3.7, { hide: true, surf: 'metal' });
add('wood', -13.2, 0, 7.2, 0.42, 0.46, 2, { k: 'bench', surf: 'wood' });
export const MIRROR = { x: -17.6, y: 0.1, z: 1.255, w: 2.5, h: 2.35 }; // hangs on the locker room's north wall, facing +z

// ---- Stairs, deck rail and bridge ------------------------------------------------------------------
function stairs(x0, x1, z0, z1, y0, y1, n, m = 'plate') { // climbs from z0 to z1
  ramps.push({ x0, x1, z0, z1, y0, y1 });
  const dz = (z1 - z0) / n, dy = (y1 - y0) / n;
  for (let i = 0; i < n; i++) { const a = z0 + dz * i, b = a + dz; span(m, x0, x1, y0 + dy * (i + 1) - 0.06, y0 + dy * (i + 1), Math.min(a, b), Math.max(a, b), { walk: false, soft: true, faces: 'tnsb' }); }
  for (const x of [x0, x1]) prop('stringer', x, y0, z0, { z1, y1 });
}
const rail = (x0, z0, x1, z1, y) => { // see-through: bullets pass, people do not
  const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  ax ? span('paint', x0, x1, y, y + 1.05, z0 - 0.04, z0 + 0.04, { k: 'rail', shoot: false, walk: false, tint: 0xb98a1e }) : span('paint', x0 - 0.04, x0 + 0.04, y, y + 1.05, z0, z1, { k: 'rail', shoot: false, walk: false, tint: 0xb98a1e });
};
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
crate(-13.2, DECK, -6.2, 1.1); crate(-13.4, DECK, 1.6, 1.2); crate(-14.4, DECK, 1.8, 0.8); crate(-19.8, DECK, -2, 1.2); crate(-13, DECK, -13.6, 1.2);
pallet(-16.2, DECK, -2.1, 5); pallet(-18.4, DECK, 7.2, 8);

// ---- Main hall -------------------------------------------------------------------------------------
for (const [x, z] of [[-6, -5.6], [6.6, -0.2], [-6, 4.4], [3.2, -12.6]]) { span('concrete', x - 0.32, x + 0.32, 0, 7, z - 0.32, z + 0.32, { faces: 'nsew', walk: false }); prop('guard', x, 0, z); }
function container(x, y, z, r, tint, open) {
  const L = 6.06, W = 2.44, H = 2.6, t = 0.09, c = Math.cos(r), s = Math.sin(r);
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  prop('container', x, y, z, { r, tint, open });
  const o = { hide: true, surf: 'metal', r, occlude: true };
  if (!open) { add('paint', x, y, z, L, H, W, o); return; }
  for (const k of [-1, 1]) { const [a, b] = at(0, k * (W / 2 - t / 2)); add('paint', a, y, b, L, H, t, o); }
  add('paint', x, y + H - t, z, L, t, W, o);
  if (open === 1) { const [a, b] = at(-L / 2 + t / 2, 0); add('paint', a, y, b, t, H, W, o); }
}
container(-2.2, 0, -9.6, 0.06, 0x9c3b25, 2);
container(6.7, 0, -7.6, Math.PI / 2, 0x2c5a72, 0); container(6.5, 2.6, -7.2, Math.PI / 2 + 0.09, 0xa87a22, 0);
container(1.2, 0, 4.6, Math.PI / 2 - 0.1, 0x3f5b43, 1);
function crate(x, y, z, s, r = 0, o = {}) { add('crate', x, y, z, s, s * (o.k2 ?? 1), s, { r, surf: 'wood' }); }
function pallet(x, y, z, n, r = 0) { // stacked wooden pallets
  add('wood', x, y, z, 1.2, n * 0.145, 1, { r, hide: true, surf: 'wood' }); prop('pallets', x, y, z, { n, r });
}
crate(-3.4, 0, -1.2, 1.3, 0.12); crate(-2.2, 0, -0.8, 1, -0.1); crate(-3.2, 1.3, -1.15, 0.9, 0.5);
crate(9.4, 0, -13.3, 1.4, 0.05); crate(8.1, 0, -13.7, 1, 0.3); crate(9.5, 1.4, -13.4, 1, 0.4);
crate(-7.9, 0, -13.6, 1.2, 0.2); crate(-6.7, 0, -14, 0.9);
crate(9.6, 0, 0.6, 1.2, 0.08); crate(9.3, 0, 7.6, 1.2, -0.1); crate(8.2, 0, 7.9, 0.9, 0.4);
pallet(-4.6, 0, 7.5, 7, 0.1); pallet(1.9, 0, -5.2, 6, 0.3); pallet(-7.2, 0, 1.2, 7, 0.05);
prop('forklift', 4.4, 0, 0.9, { r: 2.5 }); add('paint', 4.4, 0, 0.9, 1.15, 2.05, 2.3, { hide: true, surf: 'metal', r: 2.5, walk: false });
prop('cable', -1.2, 0, 7.1, { r: 0.7 }); add('wood', -1.2, 0, 7.1, 0.9, 1.2, 1.2, { hide: true, surf: 'wood', r: 0.7 });
function barrier(x, y, z, r) { add('concrete', x, y, z, 2, 0.95, 0.5, { r, hide: true, surf: 'concrete' }); prop('barrier', x, y, z, { r }); }
barrier(8.6, 0, -9.7, Math.PI / 2 + 0.1); barrier(8.7, 0, 4.2, Math.PI / 2 - 0.08); barrier(-0.6, 0, -13.2, 0.1);
for (const [x, z, t] of [[10.4, -5.2, 0x8d3a24], [10.35, -5.95, 0x8d3a24], [-8.3, 8.3, 0x2f5d78], [2.4, -14.4, 0x6c6f2c], [1.7, -14.5, 0x2f5d78]]) { prop('barrel', x, 0, z, { tint: t }); add('paint', x, 0, z, 0.58, 0.88, 0.58, { hide: true, surf: 'metal' }); }

// ---- South passage and office ------------------------------------------------------------------------
crate(-12.6, 0, 11.7, 1, 0.1); barrier(0.2, 0, 10.2, 0.05); add('card', 8.6, 0, 11.8, 0.7, 0.55, 0.6, { r: 0.2, surf: 'card' }); add('card', 8, 0, 11.7, 0.5, 0.42, 0.5, { r: 0.6, surf: 'card' });
add('card', 8.55, 0.55, 11.8, 0.5, 0.4, 0.5, { r: 0.5, surf: 'card' });
desk(-3.6, 14.9, 0); desk(0.4, 15.4, 0.2);
function desk(x, z, r) { prop('desk', x, 0, z, { r }); add('wood', x, 0, z, 1.6, 0.76, 0.8, { r, hide: true, surf: 'wood' }); }
add('paint', -8.55, 0, 16.2, 0.8, 1.35, 0.55, { tint: 0x6b6f6a, k: 'cabinet', surf: 'metal' }); add('paint', 3.5, 0, 14.2, 0.6, 1.35, 1, { tint: 0x55625c, k: 'cabinet', surf: 'metal' });

// ---- Freight tunnel: platform, sunken track and a boxcar you can fight through ------------------------
export const CAR = { x: 18.1, z: -2.2, w: 2.9, l: 12.4, h: 2.75 };
{
  const { x, z, w, l, h } = CAR, x0 = x - w / 2, x1 = x + w / 2, z0 = z - l / 2, z1 = z + l / 2, t = 0.1, tint = 0x7a3b2a, o = { tint, surf: 'metal', k: 'car' };
  span('plate', x0, x1, -0.16, 0, z0, z1); span('metal', x0 + 0.2, x1 - 0.2, -0.5, -0.16, z0, z1, { walk: false, tint: 0x33302d });
  for (const [a, b] of [[z0, z - 4], [z - 1.8, z + 1.8], [z + 4, z1]]) { span('ribbed', x0, x0 + t, 0, h, a, b, o); }
  for (const [a, b] of [[z0, z - 1.3], [z + 1.3, z1]]) span('ribbed', x1 - t, x1, 0, h, a, b, o);
  span('ribbed', x0, x1, 0, h, z0, z0 + t, o); span('ribbed', x0, x1, 0, h, z1 - t, z1, o);
  span('ribbed', x0, x1, h, h + 0.1, z0, z1, { ...o, walk: true });
  for (const s of [-4.4, 4.4]) { prop('bogie', x, PIT, z + s); span('metal', x0 + 0.3, x1 - 0.3, PIT, -0.5, z + s - 1.1, z + s + 1.1, { hide: true, walk: false, surf: 'metal' }); }
  for (const s of [-2.9, 2.9]) span('plate', 14.9, x0 + 0.05, -0.08, 0.01, z + s - 0.8, z + s + 0.8); // dock plates
  crate(18.7, 0, z - 5.2, 1); crate(17.3, 0, z + 0.2, 0.9, 0.2); crate(18.6, 0, z + 5.3, 1.1, 0.1);
}
stairs(15, 16.5, 10.7, 13.1, PIT, 0, 6, 'concrete'); span('floor', 15, 16.5, -0.3, 0, 13.1, 15, {}); span('concrete', 15, 16.5, PIT, -0.3, 13.1, 15, { faces: 'ew', walk: false });
stairs(15, 16.5, -10.7, -13.1, PIT, 0, 6, 'concrete'); span('floor', 15, 16.5, -0.3, 0, -15, -13.1, {}); span('concrete', 15, 16.5, PIT, -0.3, -15, -13.1, { faces: 'ew', walk: false });
barrier(13.2, 0, 1.2, 0.05); crate(12.1, 0, -5.6, 1.2, 0.1); crate(12.2, 0, 8.3, 1.1, 0.15); crate(13.2, 0, 8.5, 0.8, 0.4); pallet(12.2, 0, -13.6, 9, 0.05);
barrier(18.6, PIT, 8.6, 0.12); crate(20.4, PIT, 11.8, 1.2, 0.2); crate(20.3, PIT, -11.4, 1.3, -0.2); barrier(18.4, PIT, -11.4, -0.2);
for (const z of [-12.4, -5, 5.4, 11.4]) span('concrete', 14.1, 14.6, 0, 5.4, z - 0.25, z + 0.25, { faces: 'nsew', walk: false });
prop('rails', 18.1, PIT, 0);

function shelf(x, y, z, len, r) { prop('shelf', x, y, z, { len, r }); add('paint', x, y, z, len, 2.05, 0.85, { r, hide: true, surf: 'card' }); }

// ---- Light fixtures (baked), kinds decide the look ------------------------------------------------------
export const LAMPS = [
  ...[[-4.6, -7.6], [3.2, -9.4], [-2.4, 2.4], [6.8, 3.4]].map(([x, z]) => ({ k: 'bay', x, y: 5.75, z, c: [1, 0.93, 0.8], p: 118 })),
  { k: 'grate', x: 1.6, y: 6.98, z: -3.8, w: 4.4, d: 2.4, c: [0.42, 0.62, 1], p: 95 },
  { k: 'grate', x: -7.4, y: 6.98, z: -12.6, w: 3, d: 1.8, c: [0.42, 0.62, 1], p: 45 },
  ...[[-16, -10.4], [-16, -0.8], [-16, 6]].map(([x, z]) => ({ k: 'tube', x, y: 6.4, z, w: 2.4, c: [0.82, 1, 0.86], p: 30, h: 6.4 })),
  { k: 'cage', x: -14, y: 3.02, z: -8.2, c: [1, 0.24, 0.13], p: 9 }, { k: 'cage', x: -19.4, y: 3.02, z: -13.4, c: [1, 0.24, 0.13], p: 8 }, { k: 'tube', x: -16.4, y: 3.05, z: -13.2, w: 1.5, c: [1, 0.88, 0.66], p: 24 },
  { k: 'tube', x: -17, y: 3.1, z: -2.6, w: 2.4, c: [0.78, 1, 0.84], p: 24 }, { k: 'tube', x: -12.9, y: 3.1, z: -2.9, w: 1.2, c: [0.78, 1, 0.84], p: 11 },
  { k: 'tube', x: -17.6, y: 3.1, z: 2.9, w: 2.4, c: [1, 0.97, 0.9], p: 26 }, { k: 'tube', x: -14.6, y: 3.1, z: 6.8, w: 2.4, c: [1, 0.97, 0.9], p: 24 },
  ...[-18, -9.8, -1.2, 7.2].map((x) => ({ k: 'tube', x, y: 3.1, z: 10.8, w: 1.5, c: [0.8, 1, 0.84], p: 15 })),
  { k: 'cone', x: -3.4, y: 2.45, z: 14.8, c: [1, 0.68, 0.36], p: 15 }, { k: 'cone', x: 0.6, y: 2.45, z: 15.2, c: [1, 0.68, 0.36], p: 13 },
  ...[-11.8, -6.6, 0.6, 7.6, 12.6].map((z, i) => ({ k: 'sodium', x: 14.4, y: 4.45, z, c: [1, 0.5, 0.14], p: i === 2 ? 22 : 40 })),
  ...[-12.6, 9.6].map((z) => ({ k: 'sodium', x: 21.1, y: 2.9, z, c: [1, 0.5, 0.14], p: 22 })),
  { k: 'cage', x: 18.1, y: 2.6, z: -5.6, c: [1, 0.78, 0.5], p: 7 }, { k: 'cage', x: 18.1, y: 2.6, z: 1.4, c: [1, 0.78, 0.5], p: 7 },
  { k: 'cage', x: 1.45, y: 2.42, z: 3, c: [1, 0.8, 0.55], p: 5 },
];

// ---- Where people start and where bots walk -----------------------------------------------------------
export const SPAWNS = [ // x, floor y, z, facing yaw (0 looks north)
  [-9.6, 0, -14, 3.6], [9.8, 0, -11.4, 1.3], [0.2, 0, -14.2, 3.14], [-19.4, 0, -7.4, 5], [-12.4, 0, -13.2, 1.7], [-20, 0, 8, 5.6], [-12.4, 0, 2.2, 2.6],
  [-20, DECK, -13.6, 4.2], [-19.6, DECK, 0.4, 4.7], [-19.6, 0, 11, 4.7], [9.6, 0, 10.4, 1.6], [2.8, 0, 16, 0.9], [-7.6, 0, 16.2, 6], [12.8, 0, 13.8, 0.2],
  [20.4, PIT, 13.6, 0.2], [20.4, PIT, -13.6, 3], [12.7, 0, -12, 3], [9.8, 0, 2.2, 1.6], [-8.6, 0, 6.4, 5.4],
];
export const WAYPOINTS = [
  // hall
  [-8, 0, -12], [-8, 0, -8.4], [-6.6, 0, -11.6], [-8.2, 0, -4], [-8.2, 0, -1.4], [-4.6, 0, -7], [-2.2, 0, -9.6], [-6, 0, -9.7], [1.6, 0, -9.4], [-3, 0, -12.6], [1.4, 0, -12.4], [5.6, 0, -13.2], [9.8, 0, -11.4], [9.5, 0, -7.6], [3.8, 0, -9.4], [3.8, 0, -6],
  [0, 0, -7.2], [-0.4, 0, -3.4], [-5, 0, -3.6], [3.2, 0, -2.6], [8.3, 0, -3], [-5.2, 0, 1.4], [-1.6, 0, 1.2], [1.4, 0, 0.6], [6.8, 0, 2], [8, 0, 6.2], [9.7, 0, 3], [4.4, 0, 4.2], [4.8, 0, 7.4], [1, 0, 6.4], [1.4, 0, 3], [-1.4, 0, 4.4], [-3.4, 0, 5.6], [-6, 0, 7.4], [-8.2, 0, 4.6], [-8.4, 0, 7],
  // stairs, deck, bridge, perch
  [-10.15, 0, -3], [-10.15, DECK, -11.3], [-10.15, 0, 0], [-10.15, DECK, 8], [-12, DECK, -11.3], [-12, DECK, 8], [-12, DECK, -2], [-12, DECK, -8], [-12, DECK, 4.8], [-15.6, DECK, -12], [-19.8, DECK, -12], [-20.4, DECK, -5.4], [-15, DECK, -4.4], [-15.2, DECK, 0.4], [-18, DECK, 0.6], [-20.4, DECK, 5.2], [-15.6, DECK, 5.4],
  [-6, DECK, -2], [0, DECK, -2], [6, DECK, -2], [10, DECK, -2], [12.4, DECK, -2.4], [12.4, DECK, -1.2], [12.6, 0, 0.1],
  // west rooms
  [-12.6, 0, -11.6], [-13.4, 0, -8.4], [-18.8, 0, -7.4], [-16, 0, -8.2], [-19, 0, -13.2], [-14.4, 0, -13.4], [-10.2, 0, -12.9], [-18.8, 0, -5.2], [-19, 0, -2.6], [-15, 0, -2.6], [-12.4, 0, -3], [-13.6, 0, 0.1], [-13.6, 0, 2.4], [-15.6, 0, 3], [-20.2, 0, 3], [-15.4, 0, 6.4], [-18.4, 0, 6.8], [-12.4, 0, 5], [-9.1, 0, 0.1], [-16.4, 0, 8.2],
  // south
  [-16.4, 0, 10.6], [-20, 0, 10.8], [-10.4, 0, 10.4], [-6, 0, 10.6], [-7.6, 0, 11.6], [-7.6, 0, 13.8], [-6, 0, 16], [-1.8, 0, 14], [2.4, 0, 13.8], [-1.6, 0, 16.3], [-2, 0, 11.4], [2.4, 0, 11.4], [5, 0, 10.4], [9.6, 0, 10.6],
  // tunnel
  [12.8, 0, 10.6], [13, 0, 13.4], [15.8, 0, 13.9], [15.8, PIT, 10], [18.6, PIT, 11.6], [20.6, PIT, 9], [20.6, PIT, 5], [16, PIT, 6], [20.55, PIT, -2.2], [20.6, PIT, -8.8], [18.6, PIT, -13], [15.8, PIT, -10], [15.8, 0, -13.9], [13.2, 0, -12], [13, 0, -9.4], [13.4, 0, -7.2], [13.4, 0, -4.4], [14.2, 0, -1.8], [13.4, 0, 3.4], [13.2, 0, 6.6], [9.8, 0, -9.6], [9.9, 0, 4.4], [16.2, 0.01, -5.1], [18, 0, -5.1], [16.2, 0.01, 0.7], [18, 0, 0.9], [18.4, 0, -2.2], [19.2, 0, -2.2],
];

// ---- Match rules ---------------------------------------------------------------------------------------
export const RULES = { hp: 100, humans: 4, limit: 20, minutes: 8, respawn: 3, shield: 1.6, regenAfter: 5, regen: 18, over: 10 };
export const EYE = 1.66, WALK = 3.4, SPRINT = 5.2;
