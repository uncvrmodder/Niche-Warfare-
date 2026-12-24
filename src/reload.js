// Reloading by hand: the free hand pulls the magazine, brings a fresh one and racks the gun. Shotguns take shells one by one, revolvers open.
import * as THREE from 'three';
import { lit } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const step = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const BELT = V(-0.13, -0.33, 0.14), DOWN = V(0, -1, 0.2).normalize(); // where spares come from, and the way a magazine leaves the grip
// How far into the reload each sound belongs, as a share of its length.
export const CUES = { magOut: 0.15, magIn: 0.6, rack: 0.8, open: 0.05, shells: 0.42, close: 0.82, first: 0.1, last: 0.74, pump: 0.78 };
export const styleOf = (spec) => (spec.type === 'revolver' ? 'drum' : spec.type === 'shotgun' ? 'tube' : spec.type === 'double barrel' ? 'break' : 'mag');

function kitOf(a) { // the parts that move, and the ones that only exist during a reload
  const g = a.gun; if (g.hands) return g.hands; const parts = g.parts, style = styleOf(g.spec), add = (geo, color, metal, to) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: metal })); lit(m); m.visible = false; to.add(m); return m; };
  const k = { style, extra: [], at: V(0, 0.03, -0.05) };
  if (style === 'mag' && parts.mag) { const b = new THREE.Box3(); for (const m of parts.mag.children) { m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox); } b.getCenter(k.at); if (b.max.y - b.min.y < 0.03) { const m = add(new THREE.BoxGeometry(0.021, 0.105, 0.032), 0x1b1c1f, 0.6, parts.mag); m.position.copy(k.at).addScaledVector(DOWN, -0.055); m.rotation.x = 0.2; k.extra.push(m); } } // a flush magazine shows its body only once it is out
  if (style === 'mag' && !parts.mag) k.at.set(0, 0.095, -0.06); // loaded from the top
  if (style === 'tube' || style === 'break') { k.at.set(0, style === 'tube' ? 0.012 : 0.07, style === 'tube' ? -0.1 : -0.06); k.shell = add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.058, 12).rotateX(Math.PI / 2), 0xa3231f, 0.05, a.gun.group); }
  if (style === 'drum') { k.at.set(-0.045, 0.06, -0.03); k.shell = add(new THREE.CylinderGeometry(0.016, 0.016, 0.034, 6).rotateX(Math.PI / 2), 0xc99a45, 0.85, a.gun.group); }
  return g.hands = k;
}
// Where the free hand is, in the gun's own space, and how tightly it is closed. `from` is where it started and goes back to.
function path(k, t, from, shells) {
  const p = V(), via = (list) => { let i = 0; while (i < list.length - 2 && t > list[i + 1][0]) i++; const [t0, a] = list[i], [t1, b] = list[i + 1]; p.lerpVectors(a, b, step(t, t0, t1)); }, at = k.at, low = at.clone().addScaledVector(DOWN, 0.17), rear = V(-0.02, 0.085, 0.02), back = V(-0.02, 0.085, 0.06);
  let grip = 0.55;
  if (k.style === 'mag') { const top = at.y > 0.06; via(top ? [[0, from], [0.15, at], [0.3, at.clone().add(V(-0.05, 0.1, 0.02))], [0.44, BELT], [0.6, at.clone().add(V(-0.01, 0.05, 0))], [0.66, at], [0.78, rear], [0.86, back], [1, from]] : [[0, from], [0.14, at], [0.28, low], [0.44, BELT], [0.56, low], [0.64, at], [0.77, rear], [0.85, back], [1, from]]); if (t < 0.1 || t > 0.9) grip = 0.15; }
  else if (k.style === 'tube') { const n = shells, a = CUES.first, b = CUES.last, u = (t - a) / (b - a) * n; if (t < a) p.lerpVectors(from, BELT, step(t, 0, a)); else if (t < b) { const f = u - Math.floor(u); p.lerpVectors(V(-0.07, -0.14, 0), at, f < 0.62 ? step(f, 0.05, 0.62) : 1 - step(f, 0.68, 1)); } else p.lerpVectors(V(-0.07, -0.14, 0), from, step(t, b, b + 0.05)); }
  else if (k.style === 'break') via([[0, from], [0.16, at], [0.3, BELT], [0.46, at], [0.56, BELT], [0.7, at], [0.82, from], [1, from]]);
  else via([[0, from], [0.12, k.at], [0.24, k.at.clone().add(V(-0.03, -0.03, 0.03))], [0.38, BELT], [0.52, k.at.clone().add(V(0, 0, 0.05))], [0.6, k.at], [0.72, V(-0.05, 0.06, -0.05)], [0.84, V(-0.028, 0.06, -0.05)], [1, from]]);
  return { p, grip };
}
// The free hand for time t (0 to 1). R is the gun hand; from is the world place the free hand rests at, or nothing for the support point.
export function freeHand(a, R, t, from, shells = 4) {
  const k = kitOf(a), inv = R.q.clone().invert(), s = a.gun.spec.support, start = from ? from.clone().sub(R.p).applyQuaternion(inv) : s ? V(...s) : V(-0.25, -0.5, 0.25), { p, grip } = path(k, t, start, shells);
  const near = Math.min(step(t, 0, 0.1), 1 - step(t, 0.9, 1)), roll = (k.style === 'mag' && k.at.y > 0.06 ? -0.5 : 0.75) * near; return { p: p.applyQuaternion(R.q).add(R.p), q: R.q.clone().multiply(Q().setFromEuler(new THREE.Euler(0.25 * near, -0.2 * near, roll))), squeeze: grip };
}
// Moves the gun's own parts. Call it after the pose; t = null puts everything back.
export function workGun(a, t, shells = 4) {
  if (t === null) { if (!a.gun.hands?.busy) return; } const k = kitOf(a), { parts, group } = a.gun, near = a.near === true; k.busy = t !== null; for (const m of k.extra) m.visible = false; if (k.shell) k.shell.visible = false;
  if (parts.mag) { parts.mag.position.set(0, 0, 0); parts.mag.visible = true; } if (parts.drum) parts.drum.position.x = 0; if (t === null) return;
  const local = path(k, t, V(-0.25, -0.5, 0.25), shells).p;
  if (k.style === 'mag') {
    if (parts.mag) { const out = t > 0.14 && t < 0.64; if (out) parts.mag.position.copy(local).sub(k.at); parts.mag.visible = !(t > 0.4 && t < 0.46); for (const m of k.extra) m.visible = near && out && parts.mag.visible; }
    if (parts.slide) parts.slide.position.z += 0.03 * step(t, 0.78, 0.85) * (1 - step(t, 0.86, 0.885));
  } else if (k.shell) {
    k.shell.position.copy(local); const u = k.style === 'tube' ? ((t - CUES.first) / (CUES.last - CUES.first) * shells) % 1 : 0;
    k.shell.visible = near && (k.style === 'tube' ? t > CUES.first && t < CUES.last && u < 0.64 : k.style === 'break' ? (t > 0.3 && t < 0.47) || (t > 0.56 && t < 0.71) : t > 0.4 && t < 0.6);
    if (k.style === 'tube' && parts.pump && t > CUES.pump) parts.pump.position.z = Math.sin(clamp((t - CUES.pump - 0.03) / 0.16) * Math.PI) * 0.085;
    if (parts.drum) { parts.drum.position.x = -0.036 * step(t, 0.06, 0.16) * (1 - step(t, 0.72, 0.82)); if (t > 0.84) parts.drum.rotation.z += (t - 0.84) * 14; }
  }
}
