// The front screen's picture: one lamp over the character in the freight tunnel, and the small photographs of everyone.
import * as THREE from 'three';
import { shared } from './world.js';
import { gunFor } from './weapons.js';
import { poseOn } from './people.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), Y = V(0, 1, 0);
export const STAGE = { x: 13.9, y: 0, z: -8.6, yaw: 0 }; // where the character stands and which way they face; each map has its own spot
const local = (yaw, x, y, z) => V(x, y, z).applyAxisAngle(Y, yaw);

// Stands the character at ease with their gun across the body. t makes them breathe; lookAt is where the eyes go.
export function atEase(a, who, at, dt, t = 0, lookAt = null) {
  const g = gunFor(who), b = Math.sin(t * 1.5) * 0.004, yaw = at.yaw, eye = V(at.x, at.y + 1.66 + b, at.z).add(local(yaw, Math.sin(t * 0.6) * 0.006, 0, 0)), q = Q().setFromAxisAngle(Y, yaw);
  if (lookAt) { const d = lookAt.clone().sub(eye), turn = Math.atan2(-d.x, -d.z) - yaw, k = Math.atan2(Math.sin(turn), Math.cos(turn)); q.setFromEuler(new THREE.Euler(THREE.MathUtils.clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.2, 0.12), yaw + THREE.MathUtils.clamp(k, -0.5, 0.5), 0, 'YXZ')); }
  const long = !!g.support, R = { p: V(at.x, at.y, at.z).add(local(yaw, long ? 0.17 : 0.2, (long ? 1.13 : 1.08) + b * 1.5, long ? -0.2 : -0.27)), q: Q().setFromEuler(new THREE.Euler(long ? -0.42 : -0.5, yaw + (long ? 0.95 : 0.55), long ? 0.12 : 0, 'YXZ')) };
  const L = long ? { p: V(...g.support).applyQuaternion(R.q).add(R.p), q: R.q.clone() } : null;
  poseOn(a, at.y, dt, { p: eye, q }, { R, L });
}
// Lit haze behind the character, so dark hair stands out from the dark.
let glow = null;
export function haze(scene, on, at = STAGE) {
  if (!glow) { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128); for (let i = 0; i <= 12; i++) { const t = i / 12; r.addColorStop(t, `rgba(255,255,255,${((1 - t) ** 2 * (1 + 2 * t)).toFixed(3)})`); } g.fillStyle = r; g.fillRect(0, 0, 256, 256); glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(0.043, 0.053, 0.058), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); glow.userData.haze = true; }
  if (on && glow.parent !== scene) scene.add(glow); glow.visible = on; glow.scale.set(2.5, 2.9, 1); glow.position.copy(V(at.x, at.y + 1.5, at.z).add(local(at.yaw, 0.1, 0, 0.75)));
}
// Lights for the front screen: the lamp, a cool edge from behind and a faint warm fill from the camera's side.
export function lightStage(on, at = STAGE, k = 1) {
  shared.uStage.value = on; if (!on) return; shared.uKey.value.copy(V(at.x, at.y, at.z).add(local(at.yaw, 0.95, 2.95, -1.15))); shared.uKeyC.value.set(1, 0.93, 0.82).multiplyScalar(8.6 * k);
  const lamp = (i, x, y, z, c, e) => { shared.uFlashP.value[i].copy(V(at.x, at.y, at.z).add(local(at.yaw, x, y, z))); shared.uFlashC.value[i].set(...c).multiplyScalar(e * k); };
  lamp(0, -0.75, 2.75, 1.05, [0.62, 0.82, 1], 17); // high behind: draws the edge of hair and shoulders
  lamp(1, -1.5, 1.75, -2.1, [0.95, 0.86, 0.78], 2.5); // low and soft from the dark side, so the whole face reads
}

const SIZE = [512, 640];
export class Photos { // takes each character's picture with the game's own models
  constructor(renderer, scene) { this.renderer = renderer; this.scene = scene; this.all = new Map(); this.rt = null; this.cam = new THREE.PerspectiveCamera(25, SIZE[0] / SIZE[1], 0.1, 12); }
  get(who, fit) { return this.all.get(who + ':' + fit) ?? this.all.get(who + ':0'); }
  has(who, fit) { return this.all.has(who + ':' + fit); }
  take(a, who, fit) {
    const { renderer, scene, cam } = this, at = { ...STAGE, yaw: 0.32 }, hidden = [], bg = scene.background, mask = shared.uStage.value;
    for (const o of scene.children) if (!o.isLight && o !== a.holder && o.visible) { hidden.push(o); o.visible = false; } const up = a.holder.parent, lit = glow?.visible ?? false; scene.add(a.holder); haze(scene, true, at); a.holder.visible = true; a.detail?.(true); a.face?.(true); a.yaw = null;
    cam.position.set(at.x, at.y + 1.4, at.z - 2.75); cam.lookAt(at.x, at.y + 1.25, at.z); cam.updateMatrixWorld(true); atEase(a, who, at, 1, 0, cam.position); lightStage(1, { ...at, yaw: 0 }, 1.1); scene.background = new THREE.Color(0x060708);
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(...SIZE, { samples: 4, colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8' }); this.rt.isXRRenderTarget = true; } // finished colours, as on the screen
    const [w, h] = SIZE, was = renderer.getRenderTarget(), xr = renderer.xr.enabled, px = new Uint8Array(w * h * 4), row = w * 4; renderer.xr.enabled = false; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(this.rt, 0, 0, w, h, px); renderer.setRenderTarget(was); renderer.xr.enabled = xr;
    let c = this.all.get(who + ':' + fit); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; } const g = c.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); this.all.set(who + ':' + fit, c);
    scene.background = bg; for (const o of hidden) o.visible = true; if (up) up.add(a.holder); else a.holder.removeFromParent(); shared.uStage.value = mask; haze(scene, lit); a.yaw = null;
  }
}
