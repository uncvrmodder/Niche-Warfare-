// A light copy of a character for the distance and for shadows: one mesh for the body, one for the gun.
// It is made from the full model once per outfit, by welding nearby points together and painting the texture onto what is left.
import * as THREE from 'three';
import { lit } from './world.js';

const cache = new Map(), pix = new WeakMap(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function pixels(tex) { // small readable copy of a texture
  const im = tex?.image; if (!im?.width) return null; if (pix.has(im)) return pix.get(im); let r = null;
  try { if (ArrayBuffer.isView(im.data)) r = { d: im.data, w: im.width, h: im.height, flip: !tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace }; else { const w = Math.min(256, im.width), h = Math.min(256, im.height), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); r = { d: g.getImageData(0, 0, w, h).data, w, h, flip: !tex.flipY, srgb: tex.colorSpace === THREE.SRGBColorSpace }; } } catch { r = null; } pix.set(im, r); return r;
}
const lin = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

// Weld the points of one mesh onto a grid, coarser until it is under `target` triangles.
function weld(geo, matrix, mat, bone, target, cell, out) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight, ix = geo.index?.array, count = ix ? ix.length : P.count, n = P.count; if (!count) return;
  const map = pixels(mat.map), nm = new THREE.Matrix3().getNormalMatrix(matrix), p = V(), q = V(), X = new Float32Array(n * 3), Y = new Float32Array(n * 3), col = new Float32Array(n * 4), base = mat.color ?? new THREE.Color(1, 1, 1), glow = mat.isMeshBasicMaterial ? 1.5 : 1;
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(P, i).applyMatrix4(matrix).toArray(X, i * 3); (N ? q.fromBufferAttribute(N, i) : q.set(0, 1, 0)).applyMatrix3(nm).normalize().toArray(Y, i * 3); let r = base.r, g = base.g, b = base.b, a = 1;
    if (map && U) { const u = U.getX(i), v = U.getY(i), x = Math.min(map.w - 1, Math.floor((u - Math.floor(u)) * map.w)), vv = v - Math.floor(v), y = Math.min(map.h - 1, Math.floor((map.flip ? vv : 1 - vv) * map.h)), k = (y * map.w + x) * 4, f = map.srgb ? (c) => lin[c] : (c) => c / 255; r *= f(map.d[k]); g *= f(map.d[k + 1]); b *= f(map.d[k + 2]); a = map.d[k + 3] / 255; }
    if (C && mat.vertexColors) { r *= C.getX(i); g *= C.getY(i); b *= C.getZ(i); } col[i * 4] = r * glow; col[i * 4 + 1] = g * glow; col[i * 4 + 2] = b * glow; col[i * 4 + 3] = mat.alphaTest ? a : 1;
  }
  let to, tris, reps; const whole = count / 3 <= target;
  for (let pass = 0; pass < 9; pass++, cell *= 1.45) {
    to = new Int32Array(n); reps = 0; if (whole) { for (let i = 0; i < n; i++) to[i] = i; reps = n; } else { const seen = new Map(); for (let i = 0; i < n; i++) { const key = (Math.floor(X[i * 3] / cell) + 512) * 1048576 + (Math.floor(X[i * 3 + 1] / cell) + 512) * 1024 + Math.floor(X[i * 3 + 2] / cell) + 512; let k = seen.get(key); if (k === undefined) { k = reps++; seen.set(key, k); } to[i] = k; } }
    tris = []; const done = new Set(); for (let i = 0; i < count; i += 3) { const a0 = ix ? ix[i] : i, b0 = ix ? ix[i + 1] : i + 1, c0 = ix ? ix[i + 2] : i + 2; if (col[a0 * 4 + 3] + col[b0 * 4 + 3] + col[c0 * 4 + 3] < 1.4) continue; const a = to[a0], b = to[b0], c = to[c0]; if (a === b || b === c || a === c) continue; if (!whole) { const s = a < b ? (a < c ? [a, b, c] : [c, a, b]) : b < c ? [b, c, a] : [c, a, b], key = s[0] * 67108864 * 16 + s[1] * 32768 + s[2]; if (done.has(key)) continue; done.add(key); } tris.push(a, b, c); }
    if (whole || tris.length / 3 <= target) break;
  }
  const at = out.pos.length / 3, S = new Float32Array(reps * 9), W = new Float32Array(reps), first = new Int32Array(reps).fill(-1);
  for (let i = 0; i < n; i++) { const k = to[i]; W[k]++; for (let j = 0; j < 3; j++) { S[k * 9 + j] += X[i * 3 + j]; S[k * 9 + 3 + j] += Y[i * 3 + j]; S[k * 9 + 6 + j] += col[i * 4 + j]; } if (first[k] < 0) first[k] = i; }
  for (let k = 0; k < reps; k++) { const w = W[k], l = Math.hypot(S[k * 9 + 3], S[k * 9 + 4], S[k * 9 + 5]) || 1; for (let j = 0; j < 3; j++) { out.pos.push(S[k * 9 + j] / w); out.nor.push(S[k * 9 + 3 + j] / l); out.col.push(S[k * 9 + 6 + j] / w); } const i = first[k]; if (SI) { out.si.push(SI.getX(i), SI.getY(i), SI.getZ(i), SI.getW(i)); out.sw.push(SW.getX(i), SW.getY(i), SW.getZ(i), SW.getW(i)); } else { out.si.push(bone, 0, 0, 0); out.sw.push(1, 0, 0, 0); } }
  for (const t of tris) out.idx.push(t + at);
}
const bag = () => ({ pos: [], nor: [], col: [], si: [], sw: [], idx: [] });
function pack(b, skinned) { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(b.pos, 3)); g.setAttribute('normal', new F(b.nor, 3)); g.setAttribute('color', new F(b.col, 3)); if (skinned) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(b.si, 4)); g.setAttribute('skinWeight', new F(b.sw, 4)); } g.setIndex(b.idx); g.computeBoundingSphere(); return g; }

export function lighten(a, key) { // gives an avatar a.detail(true | false)
  let waiting = false; a.group.traverse((o) => { if (o.isMesh && o.material.map && !o.material.map.image?.width) waiting = true; });
  const names = Object.keys(a.bones), skinnedOne = []; a.group.traverse((o) => { if (o.isSkinnedMesh) skinnedOne.push(o); }); const skeleton = skinnedOne[0].skeleton, inGun = new Set(); a.gun.group.traverse((o) => { if (o.isMesh) inGun.add(o); });
  let g = cache.get(key);
  const make = () => {
    // Measure rigid parts against the bone that carries them, in the rest pose the skeleton was bound in.
    a.group.updateMatrixWorld(true); const body = bag(), gun = bag(), root = a.group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), rest = skeleton.boneInverses.map((x) => x.clone().invert());
    const owner = (o) => { for (let x = o; x; x = x.parent) { const i = names.findIndex((n) => a.bones[n] === x); if (i >= 0) return skeleton.bones.indexOf(x); for (const s of ['R', 'L']) if (a.hands[s] === x) return skeleton.bones.indexOf(a.bones['hand' + s]); } return 0; };
    a.group.traverse((o) => {
      if (!o.isMesh || o.userData.lightCopy) return; const mat = Array.isArray(o.material) ? o.material[0] : o.material; if (inGun.has(o)) { m.copy(a.gun.group.matrixWorld).invert().multiply(o.matrixWorld); weld(o.geometry, m, mat, 0, 160, 0.006, gun); return; }
      if (o.isSkinnedMesh) { weld(o.geometry, new THREE.Matrix4(), mat, 0, 1500, 0.014, body); return; }
      const i = owner(o); m.copy(rest[i]).multiply(new THREE.Matrix4().copy(skeleton.bones[i].matrixWorld).invert()).multiply(o.matrixWorld); const tris = (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; weld(o.geometry, m, mat, i, tris > 20000 ? 1700 : tris > 3000 ? 900 : 120, tris > 3000 ? 0.008 : 0.005, body);
    });
    return { body: pack(body, true), gun: pack(gun, false) };
  };
  if (!g) cache.set(key, g = { ...make(), mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.35, side: THREE.DoubleSide }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 }), ghost: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }) });
  const body = new THREE.SkinnedMesh(g.body, g.mat), gun = new THREE.Mesh(g.gun, g.metal), full = []; body.userData.lightCopy = gun.userData.lightCopy = true; body.frustumCulled = false; body.receiveShadow = true;
  a.group.traverse((o) => { if (o.isMesh) { full.push(o); o.castShadow = false; } }); a.group.add(body); body.bind(skeleton, new THREE.Matrix4()); a.gun.group.add(gun); lit(body); lit(gun); body.castShadow = gun.castShadow = true;
  a.detail = (on) => { if (a.near === on) return; a.near = on; for (const o of full) o.visible = on; a.faced = on; body.material = on ? g.ghost : g.mat; gun.material = on ? g.ghost : g.metal; }; a.detail(true);
  // Your own head is left out of your own view; its shadow still comes from the light copy.
  const skull = []; a.bones.head.traverse((o) => { if (o.isMesh) skull.push(o); }); a.face = (on) => { if (a.faced === on) return; a.faced = on; for (const o of skull) o.visible = on && a.near; };
  // Some pictures arrive after the model does. Paint the copy again once they are here.
  if (waiting) setTimeout(() => { if (!g.fresh) { g.fresh = make(); g.body.copy(g.fresh.body); g.gun.copy(g.fresh.gun); for (const x of [g.body, g.gun]) for (const k in x.attributes) x.attributes[k].needsUpdate = true; } }, 2500);
  a.lightTris = (g.body.index.count + g.gun.index.count) / 3; return a;
}
