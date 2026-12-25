// Shared rules, sizes and the building blocks every map is made of. Maps live in src/maps/ as plain data for the renderer, the light baker, the bots and the server.
// Metres, y up, north is -z. A solid is a box: centre x/z, bottom y, size w (x) × h × d (z), optional turn r.
//   m   material name      tint  colour multiplier     k    how to draw it (default: a textured box)
//   walk false: nobody stands on it   shoot false: bullets pass   hide: never drawn   faces: which sides are drawn   loose: changes from match to match, so it is not in the baked light
export const RULES = { hp: 100, humans: 4, limit: 20, minutes: 8, respawn: 3, shield: 1.6, regenAfter: 5, regen: 18, over: 10 };
export const EYE = 1.66, WALK = 3.4, SPRINT = 5.2;
export const DOOR = 2.25, T = 0.3; // door height, wall thickness

export function kit(loose = false) {
  const solids = [], ramps = [], props = [];
  const add = (m, x, y, z, w, h, d, o = {}) => { const s = { m, x, y, z, w, h, d, r: 0, ...(loose && { loose }), ...o }; solids.push(s); return s; };
  const span = (m, x0, x1, y0, y1, z0, z1, o) => add(m, (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, o);
  const prop = (k, x, y, z, o = {}) => props.push({ k, x, y, z, r: 0, ...o });
  // A wall along x (axis 'x', at z = at) or along z (axis 'z', at x = at), with holes [from, to, bottom, top].
  function wall(m, axis, at, a, b, y0, y1, holes = [], o = {}) {
    const put = (p, q, lo, hi) => { if (q - p < 0.01 || hi - lo < 0.01) return; axis === 'x' ? span(m, p, q, lo, hi, at - T / 2, at + T / 2, o) : span(m, at - T / 2, at + T / 2, lo, hi, p, q, o); };
    let p = a;
    for (const [f, t, lo, hi] of [...holes].sort((x, y) => x[0] - y[0])) { put(p, f, y0, y1); put(f, t, y0, lo); put(f, t, hi, y1); p = t; }
    put(p, b, y0, y1);
  }
  // Steps climb from z0 to z1, or with way 'x' from x0 to x1. People walk them as a slope.
  function stairs(x0, x1, z0, z1, y0, y1, n, m = 'plate', way = 'z') {
    ramps.push({ x0, x1, z0, z1, y0, y1, way });
    const [p0, p1] = way === 'x' ? [x0, x1] : [z0, z1], dp = (p1 - p0) / n, dy = (y1 - y0) / n;
    for (let i = 0; i < n; i++) { const a = p0 + dp * i, b = a + dp, lo = Math.min(a, b), hi = Math.max(a, b), y = y0 + dy * (i + 1), o = { walk: false, soft: true }; way === 'x' ? span(m, lo, hi, y - 0.06, y, z0, z1, { ...o, faces: 'tewb' }) : span(m, x0, x1, y - 0.06, y, lo, hi, { ...o, faces: 'tnsb' });
      const foot = Math.min(y0, y1), top = y - 0.12; if (Math.abs(y1 - y0) > 2 && top - foot > 0.5 && top - foot < 1.9) { const w = { hide: true, walk: false, shoot: false }; way === 'x' ? span(m, lo, hi, foot, top, z0, z1, w) : span(m, x0, x1, foot, top, lo, hi, w); } } // too low to stand under, so nobody can push their head through the steps
    if (way === 'x') for (const z of [z0, z1]) prop('stringer', x0, y0, z, { r: Math.PI / 2, z: z, z1: z + (x1 - x0), y1 }); else for (const x of [x0, x1]) prop('stringer', x, y0, z0, { z1, y1 });
  }
  const rail = (x0, z0, x1, z1, y) => { // see-through: bullets pass, people do not
    const ax = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    ax ? span('paint', x0, x1, y, y + 1.05, z0 - 0.04, z0 + 0.04, { k: 'rail', shoot: false, walk: false, tint: 0xb98a1e }) : span('paint', x0 - 0.04, x0 + 0.04, y, y + 1.05, z0, z1, { k: 'rail', shoot: false, walk: false, tint: 0xb98a1e });
  };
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
  function crate(x, y, z, s, r = 0, o = {}) { add('crate', x, y, z, s, s * (o.k2 ?? 1), s, { r, surf: 'wood' }); }
  function pallet(x, y, z, n, r = 0) { // stacked wooden pallets
    add('wood', x, y, z, 1.2, n * 0.145, 1, { r, hide: true, surf: 'wood' }); prop('pallets', x, y, z, { n, r });
  }
  function barrier(x, y, z, r) { add('concrete', x, y, z, 2, 0.95, 0.5, { r, hide: true, surf: 'concrete' }); prop('barrier', x, y, z, { r }); }
  function desk(x, z, r, y = 0) { prop('desk', x, y, z, { r }); add('wood', x, y, z, 1.6, 0.76, 0.8, { r, hide: true, surf: 'wood' }); }
  function shelf(x, y, z, len, r) { prop('shelf', x, y, z, { len, r }); add('paint', x, y, z, len, 2.05, 0.85, { r, hide: true, surf: 'card' }); }
  // Something heavy with a drawn model and a plain box to bump into.
  const thing = (k, x, y, z, w, h, d, r = 0, o = {}, surf = 'metal') => { prop(k, x, y, z, { r, ...o }); add('paint', x, y, z, w, h, d, { r, hide: true, surf }); };
  const barrel = (x, y, z, tint = 0x8d3a24) => thing('barrel', x, y, z, 0.58, 0.88, 0.58, 0, { tint });
  return { solids, ramps, props, add, span, prop, wall, stairs, rail, container, crate, pallet, barrier, desk, shelf, thing, barrel };
}
