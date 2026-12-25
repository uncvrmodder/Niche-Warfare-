// A light copy of a character for the distance and for shadows: one mesh for the body, one for the gun.
// It is made from the full model once per outfit, by welding nearby points together. Skin and clothes share one small sheet of their pictures.
import * as THREE from 'three';
import { lit } from './world.js';

const cache = new Map(), pix = new WeakMap(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function pixels(tex) { // small readable copy of a texture
  const im = tex?.image; if (!im?.width) return null; if (pix.has(im)) return pix.get(im); let r = null;
  try { if (ArrayBuffer.isView(im.data)) r = { d: im.data, w: im.width, h: im.height, flip: !tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace }; else { const w = Math.min(256, im.width), h = Math.min(256, im.height), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); r = { d: g.getImageData(0, 0, w, h).data, w, h, flip: !tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace }; } } catch { r = null; } pix.set(im, r); return r;
}
// The sheet: four large tiles, sixteen small ones, and a white corner for parts without a picture.
const SHEET = [2048, 1024], TILES = [...[0, 1, 2, 3].map((i) => [(i % 2) * 512, (i >> 1) * 512, 512]), ...Array.from({ length: 16 }, (_, i) => [1024 + (i % 4) * 256, (i >> 2) * 256, 256])];
class Sheet {
  constructor() { this.c = document.createElement('canvas'); [this.c.width, this.c.height] = SHEET; this.g = this.c.getContext('2d'); this.g.fillStyle = '#fff'; this.g.fillRect(0, 0, ...SHEET); this.free = [TILES.slice(0, 4), TILES.slice(4, 19)]; this.done = new Map(); this.white = [(TILES[19][0] + 128) / SHEET[0], 1 - (TILES[19][1] + 128) / SHEET[1]]; }
  place(map, big, folds) { // where a picture sits on the sheet, or null when it cannot go there
    const im = map?.image; if (!im?.width || ArrayBuffer.isView(im.data) || map.colorSpace !== THREE.SRGBColorSpace) return null; if (this.done.has(im)) return this.done.get(im);
    const t = (big ? this.free[0].shift() : null) ?? this.free[1].shift() ?? null; let at = null; if (t) try { const [x, y, s] = t; this.g.save(); if (!map.flipY) { this.g.translate(0, 2 * y + s); this.g.scale(1, -1); } this.g.drawImage(im, x, y, s, s); this.g.restore(); if (folds?.image?.width && !ArrayBuffer.isView(folds.image.data)) this.shade(folds.image, x, y, s); at = (u, v) => [(x + 1.5 + Math.min(1, Math.max(0, u)) * (s - 3)) / SHEET[0], 1 - (y + 1.5 + (1 - Math.min(1, Math.max(0, v))) * (s - 3)) / SHEET[1]]; } catch { at = null; }
    this.done.set(im, at); return at;
  }
}
// Folds painted into the picture: darker down in the creases, lighter on the side that faces up. Blue holds the depth, green the slope.
Sheet.prototype.shade = function (im, x, y, s) {
  const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.drawImage(im, 0, 0, s, s); const d = g.getImageData(0, 0, s, s), glow = new Uint8Array(s * s);
  for (let i = 0; i < d.data.length; i += 4) { const deep = d.data[i + 2] / 127.5 - 1, up = d.data[i + 1] / 127.5 - 1, k = Math.max(0, Math.min(1, 0.82 * (1 + deep * (deep < 0 ? 0.62 : 0.2)) * (1 + 0.5 * up))); glow[i >> 2] = Math.max(0, Math.min(30, 26 * (0.55 * deep + up))); d.data[i] = d.data[i + 1] = d.data[i + 2] = 255 * k; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); this.g.save(); this.g.globalCompositeOperation = 'multiply'; this.g.drawImage(c, x, y, s, s);
  for (let i = 0; i < d.data.length; i += 4) { const v = glow[i >> 2]; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; } g.putImageData(d, 0, 0); this.g.globalCompositeOperation = 'lighter'; this.g.drawImage(c, x, y, s, s); this.g.restore(); // so black cloth shows its folds too
};
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

const covered = (map) => { const m = pixels(map); if (!m) return false; let on = 0, k = 3; for (; k < m.d.length; k += 28) if (m.d[k] > 128) on++; return on / (m.d.length / 28) > 0.85; }; // skin with a cut edge, as opposed to cards of hair
// Weld the points of one mesh onto a grid, coarser until it is under `target` triangles.
function weld(geo, matrix, mat, bone, target, cell, out, sheet) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, ix = geo.index?.array, count = ix ? ix.length : P.count, n = P.count; if (!count) return;
  let flat = true; const uv = U && mat.map ? new Float32Array(n * 2) : null; if (uv) { mat.map.updateMatrix(); const t = new THREE.Vector2(); for (let i = 0; i < n; i++) { t.fromBufferAttribute(U, i).applyMatrix3(mat.map.matrix).toArray(uv, i * 2); if (t.x < -0.05 || t.x > 1.05 || t.y < -0.05 || t.y > 1.05) flat = false; } }
  const solid = !mat.alphaTest || covered(mat.map), spot = solid && flat && uv ? sheet?.place(mat.map, count > 12000, ['jersey', 'knit', 'fleece', 'leather', 'nylon', 'denim'].includes(mat.userData.kind) && mat.normalScale.x > 0.5 ? mat.normalMap : null) : null, map = spot ? null : pixels(mat.map), hair = !!(map && !solid) || (!mat.map && count > 45000 && !SI), nm = new THREE.Matrix3().getNormalMatrix(matrix), p = V(), q = V(), X = new Float32Array(n * 3), Y = new Float32Array(n * 3), col = new Float32Array(n * 4), base = mat.color ?? new THREE.Color(1, 1, 1), glow = mat.isMeshBasicMaterial ? 1.5 : 1;
  let tone = null; if (hair && map) { let R = 0, G = 0, B = 0, w = 0; const f = map.srgb ? (c) => lin[c] : (c) => c / 255; for (let k = 0; k < map.d.length; k += 16) if (map.d[k + 3] > 128) { R += f(map.d[k]); G += f(map.d[k + 1]); B += f(map.d[k + 2]); w++; } if (w) tone = [R / w, G / w, B / w]; } // cards of hair take their average colour
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i).applyMatrix4(matrix).toArray(X, i * 3); (N ? q.fromBufferAttribute(N, i) : q.set(0, 1, 0)).applyMatrix3(nm).normalize().toArray(Y, i * 3); let r = base.r, g = base.g, b = base.b, a = 1;
    if (map && uv) { const u = uv[i * 2], v = uv[i * 2 + 1], x = Math.min(map.w - 1, Math.floor((u - Math.floor(u)) * map.w)), vv = v - Math.floor(v), y = Math.min(map.h - 1, Math.floor((map.flip ? vv : 1 - vv) * map.h)), k = (y * map.w + x) * 4, f = map.srgb ? (c) => lin[c] : (c) => c / 255; r *= tone ? tone[0] : f(map.d[k]); g *= tone ? tone[1] : f(map.d[k + 1]); b *= tone ? tone[2] : f(map.d[k + 2]); a = map.d[k + 3] / 255; }
    if (C && mat.vertexColors) { r *= C.getX(i); g *= C.getY(i); b *= C.getZ(i); } col[i * 4] = r * glow; col[i * 4 + 1] = g * glow; col[i * 4 + 2] = b * glow; col[i * 4 + 3] = mat.alphaTest && !spot ? a : 1;
  }
  let to, tris, reps, corners; const whole = count / 3 <= target;
  const size = 2 ** Math.ceil(Math.log2(Math.max(n, count / 3) * 2 + 8)), mask = size - 1, slot = new Int32Array(size), A = new Int32Array(size), B = new Int32Array(size), C3 = new Int32Array(size);
  const find = (a, b, c) => { let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791); h = (h ^ (h >>> 15)) & mask; while (slot[h] && (A[h] !== a || B[h] !== b || C3[h] !== c)) h = (h + 1) & mask; return h; }; // a small table instead of a Map: a head of hair has a hundred thousand points
  for (let pass = 0; pass < 9; pass++) {
    to = new Int32Array(n); reps = 0; if (whole) { for (let i = 0; i < n; i++) to[i] = i; reps = n; } else { slot.fill(0); for (let i = 0; i < n; i++) { const a = Math.floor(X[i * 3] / cell), b = Math.floor(X[i * 3 + 1] / cell), c = Math.floor(X[i * 3 + 2] / cell), h = find(a, b, c); if (!slot[h]) { slot[h] = ++reps; A[h] = a; B[h] = b; C3[h] = c; } to[i] = slot[h] - 1; } }
    tris = []; corners = []; slot.fill(0);
    for (let i = 0; i < count; i += 3) { const a0 = ix ? ix[i] : i, b0 = ix ? ix[i + 1] : i + 1, c0 = ix ? ix[i + 2] : i + 2; if (col[a0 * 4 + 3] + col[b0 * 4 + 3] + col[c0 * 4 + 3] < 1.4) continue; const a = to[a0], b = to[b0], c = to[c0]; if (a === b || b === c || a === c) continue; if (!whole) { const x = a < b ? (a < c ? a : c) : b < c ? b : c, y = x === a ? b : x === b ? c : a, z = x === a ? c : x === b ? a : b, h = find(x, y, z); if (slot[h]) continue; slot[h] = 1; A[h] = x; B[h] = y; C3[h] = z; } tris.push(a, b, c); corners.push(a0, b0, c0); }
    if (whole || tris.length / 3 <= target) break; cell *= Math.max(1.12, Math.min(1.9, Math.sqrt(tris.length / 3 / target) * 0.98)); // jump close to the size that fits
  }
  const S = new Float32Array(reps * 9), W = new Float32Array(reps), first = new Int32Array(reps).fill(-1);
  for (let i = 0; i < n; i++) { const k = to[i]; W[k]++; for (let j = 0; j < 3; j++) { S[k * 9 + j] += X[i * 3 + j]; S[k * 9 + 3 + j] += Y[i * 3 + j]; S[k * 9 + 6 + j] += col[i * 4 + j]; } if (first[k] < 0) first[k] = i; }
  // Points on both sides of a seam share a place but keep their own spot on the picture.
  const at = out.pos.length / 3, subs = new Map(), sub = new Int32Array(n), list = []; for (let i = 0; i < n; i++) { const key = spot ? to[i] * 4096 + (Math.floor(uv[i * 2] * 7.99) + 1) * 64 + Math.floor(uv[i * 2 + 1] * 7.99) + 1 : to[i]; let k = subs.get(key); if (k === undefined) { k = list.length; subs.set(key, k); list.push([to[i], 0, 0, 0]); } sub[i] = k; if (spot) { const e = list[k]; e[1] += uv[i * 2]; e[2] += uv[i * 2 + 1]; e[3]++; } }
  const mid = V(); if (hair) { for (let k = 0; k < reps; k++) mid.add(V(S[k * 9] / W[k], S[k * 9 + 1] / W[k], S[k * 9 + 2] / W[k])); mid.divideScalar(reps); mid.y -= 0.03; }
  for (const [k, u, v, m] of list) {
    const w = W[k]; let nx = S[k * 9 + 3], ny = S[k * 9 + 4], nz = S[k * 9 + 5]; if (hair) { nx = S[k * 9] / w - mid.x; ny = S[k * 9 + 1] / w - mid.y; nz = S[k * 9 + 2] / w - mid.z; } const l = Math.hypot(nx, ny, nz) || 1; out.nor.push(nx / l, ny / l, nz / l);
    for (let j = 0; j < 3; j++) { out.pos.push(S[k * 9 + j] / w); out.col.push(S[k * 9 + 6 + j] / w); } out.uv.push(...(spot ? spot(u / m, v / m) : sheet?.white ?? [0, 0]));
    const i = first[k]; if (SI) { out.si.push(SI.getX(i), SI.getY(i), SI.getZ(i), SI.getW(i)); out.sw.push(SW.getX(i), SW.getY(i), SW.getZ(i), SW.getW(i)); } else { out.si.push(bone, 0, 0, 0); out.sw.push(1, 0, 0, 0); }
  }
  for (const c of corners) out.idx.push(sub[c] + at);
}
const bag = () => ({ pos: [], nor: [], col: [], uv: [], si: [], sw: [], idx: [] });
function pack(b, skinned) { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(b.pos, 3)); g.setAttribute('normal', new F(b.nor, 3)); g.setAttribute('color', new F(b.col, 3)); g.setAttribute('uv', new F(b.uv, 2)); if (skinned) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.si, 4)); g.setAttribute('skinWeight', new F(b.sw, 4)); } g.setIndex(b.idx); g.computeBoundingSphere(); return g; }

// Some geometry brings its own short list of triangles (`userData.lite`): locks of hair, the front of an eye. Keep just the points it uses.
function brief(geo) {
  const I = geo.userData.lite, at = new Map(), list = [], g = new THREE.BufferGeometry(); g.setIndex(I.map((i) => { let k = at.get(i); if (k === undefined) { at.set(i, k = list.length); list.push(i); } return k; }));
  for (const n of ['position', 'normal', 'uv', 'color']) { const A = geo.attributes[n]; if (!A) continue; const s = A.itemSize, out = new Float32Array(list.length * s); list.forEach((i, k) => { for (let j = 0; j < s; j++) out[k * s + j] = A.getComponent(i, j); }); g.setAttribute(n, new THREE.BufferAttribute(out, s)); }
  return g;
}
export function lighten(a, key) { // gives an avatar a.detail(true | false)
  let waiting = false; a.group.traverse((o) => { if (o.isMesh && o.material.map && !o.material.map.image?.width) waiting = true; });
  const names = Object.keys(a.bones), skinnedOne = []; a.group.traverse((o) => { if (o.isSkinnedMesh) skinnedOne.push(o); }); const skeleton = skinnedOne[0].skeleton, inGun = new Set(); a.gun.group.traverse((o) => { if (o.isMesh) inGun.add(o); });
  let g = cache.get(key);
  const make = () => {
    // Measure rigid parts against the bone that carries them, in the rest pose the skeleton was bound in.
    a.group.updateMatrixWorld(true); const body = bag(), gun = bag(), sheet = new Sheet(), root = a.group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), rest = skeleton.boneInverses.map((x) => x.clone().invert());
    const owner = (o) => { for (let x = o; x; x = x.parent) { const i = names.findIndex((n) => a.bones[n] === x); if (i >= 0) return skeleton.bones.indexOf(x); for (const s of ['R', 'L']) if (a.hands[s] === x) return skeleton.bones.indexOf(a.bones['hand' + s]); } return 0; };
    a.group.traverse((o) => {
      if (!o.isMesh || o.userData.lightCopy) return; const mat = Array.isArray(o.material) ? o.material[0] : o.material; if (inGun.has(o)) { m.copy(a.gun.group.matrixWorld).invert().multiply(o.matrixWorld); weld(o.geometry, m, mat, 0, 420, 0.004, gun); return; }
      if (o.isSkinnedMesh) { weld(o.geometry, new THREE.Matrix4(), mat, 0, 2200, 0.011, body, sheet); return; }
      const i = owner(o); m.copy(rest[i]).multiply(new THREE.Matrix4().copy(skeleton.bones[i].matrixWorld).invert()).multiply(o.matrixWorld); if (o.geometry.userData.lite) { weld(brief(o.geometry), m, mat, i, 1e6, 0.004, body, sheet); return; } const tris = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; weld(o.geometry, m, mat, i, tris > 20000 ? 3000 : tris > 3000 ? 900 : 120, tris > 3000 ? 0.0065 : 0.005, body, sheet);
    });
    const map = new THREE.CanvasTexture(sheet.c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.generateMipmaps = true; return { body: pack(body, true), gun: pack(gun, false), map };
  };
  if (!g) { const m = make(); cache.set(key, g = { ...m, mat: new THREE.MeshLambertMaterial({ map: m.map, vertexColors: true, side: THREE.DoubleSide }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 }), ghost: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) }); }
  const body = new THREE.SkinnedMesh(g.body, g.mat), gun = new THREE.Mesh(g.gun, g.metal), full = []; body.userData.lightCopy = gun.userData.lightCopy = true; body.frustumCulled = false; body.receiveShadow = true;
  a.group.traverse((o) => { if (o.isMesh) { full.push(o); o.castShadow = false; } }); a.group.add(body); body.bind(skeleton, new THREE.Matrix4()); a.gun.group.add(gun); lit(body); lit(gun); body.castShadow = gun.castShadow = true;
  a.detail = (on) => { if (a.near === on) return; a.near = on; for (const o of full) o.visible = on; a.faced = on; body.material = on ? g.ghost : g.mat; gun.material = on ? g.ghost : g.metal; }; a.detail(true);
  // Your own head is left out of your own view; its shadow still comes from the light copy.
  const skull = []; a.bones.head.traverse((o) => { if (o.isMesh) skull.push(o); }); a.face = (on) => { if (a.faced === on) return; a.faced = on; for (const o of skull) o.visible = on && a.near; };
  // Some pictures arrive after the model does. Paint the copy again once they are here.
  if (waiting) setTimeout(() => { if (!g.fresh) { g.fresh = make(); g.body.copy(g.fresh.body); g.gun.copy(g.fresh.gun); g.map.image = g.fresh.map.image; g.map.needsUpdate = true; for (const x of [g.body, g.gun]) for (const k in x.attributes) x.attributes[k].needsUpdate = true; } }, 2500);
  a.lightTris = (g.body.index.count + g.gun.index.count) / 3; return a;
}
