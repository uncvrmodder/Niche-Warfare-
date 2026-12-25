// Everyone you can see: characters, their guns, smooth movement between updates, footsteps, and bodies.
import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { MUZZLE } from './gun.js';
import { gunFor } from './weapons.js';
import { castWorld } from './physics.js';
import { Ragdoll, jointsOf } from './ragdoll.js';
import { lit, shared } from './world.js';
import { lighten } from './light.js';
import { freeHand, workGun } from './reload.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const spare = new Map();
// Characters are reused when someone changes outfit, falls or leaves.
export function acquire(who, fit, mirror = false) { // the mirror's copies are drawn differently, so they are kept apart
  const key = who + ':' + fit + (mirror ? ':mirror' : ''); let a = spare.get(key)?.pop();
  if (!a) { a = new Avatar(who, fit); a.gun.group.traverse((o) => { for (const m of [o.material].flat()) if (m) m.userData.clean = true; }); a.key = key; a.holder = new THREE.Group(); a.holder.add(a.group); lit(a.holder); a.stub = false; a.stub = new THREE.Box3().setFromObject(a.gun.group).applyMatrix4(a.gun.group.matrixWorld.clone().invert()).min.z - gunFor(who).muzzle[2] > 0.08; if (!mirror) lighten(a, who + ':' + fit); }
  a.yaw = null; a.wounds = null; a.velocity?.setScalar(0); a.detail?.(true); a.face?.(true); a.holder.position.y = 0; a.holder.visible = true; return a;
}
export function release(a) { workGun(a, null); a.holder.removeFromParent(); if (a.loose) { a.loose.removeFromParent(); a.loose = null; } if (!spare.has(a.key)) spare.set(a.key, []); spare.get(a.key).push(a); }
// Characters stand on y = 0 in their own space; the holder lifts them to whatever floor they are on.
export function poseOn(a, f, dt, eye, hands, scale, kick = 0, pull = 0) { a.holder.position.y = f; const low = (h) => h && { p: h.p.clone().setY(h.p.y - f), q: h.q, squeeze: h.squeeze }; a.pose(dt, low(eye), { R: low(hands.R), L: low(hands.L) }, scale, kick, pull); }
// Darkens the ground right under everyone's feet and under the fallen, which the lamp shadow alone leaves too light.
export function ground(standing, fallen, from) {
  const spots = []; for (const a of standing) if (a?.holder.visible && a.holder.parent) for (const n of ['footR', 'footL']) { const m = a.bones[n].matrixWorld; spots.push([V().setFromMatrixPosition(m).add(V(-m.elements[8], 0, -m.elements[10]).multiplyScalar(0.075)).add(V(0, -0.07, 0)), 0.19]); }
  for (const a of fallen) if (a.holder.visible) for (const [n, r] of [['chest', 0.34], ['hips', 0.32], ['kneeR', 0.17], ['kneeL', 0.17]]) if (a.bones[n]) spots.push([V().setFromMatrixPosition(a.bones[n].matrixWorld).add(V(0, -0.1, 0)), r]);
  spots.sort((a, b) => a[0].distanceToSquared(from) - b[0].distanceToSquared(from)); shared.uTouchN.value = Math.min(16, spots.length); spots.slice(0, 16).forEach(([p, r], i) => shared.uTouch.value[i].set(p.x, p.y, p.z, r));
}
// `stub` marks a character whose long gun has no model of its own yet, so effects still leave the barrel you can see.
export const muzzleOf = (a, who) => { a.holder.updateMatrixWorld(true); return a.gun.group.localToWorld(a.stub ? MUZZLE.clone() : V(...gunFor(who).muzzle)); };
export const surfaceUnder = (x, y, z) => castWorld({ x, y: y + 0.4, z }, { x: 0, y: -1, z: 0 }, 1.2)?.surf ?? 'concrete';

class Body { // someone who has just been shot
  constructor(scene, vfx, sfx, avatar, joints, facing, velocity, m) {
    this.a = avatar; this.t = 0; this.vfx = vfx; this.sfx = sfx; const g = gunFor(m.who), dir = V(...m.dir), power = g.pellets > 1 ? 6.2 : g.sound === "rifle" || g.sound === "revolver" ? 4.6 : 3.6;
    this.doll = new Ragdoll(joints, facing, velocity, dir, m.zone, power); avatar.holder.position.y = 0; avatar.holder.updateMatrixWorld(true);
    const gun = avatar.poseJoints(this.doll.p, { facing: this.doll.facing, dropGun: true }) ?? null; if (gun) { avatar.loose = gun; if (!gun.parent || gun.parent === avatar.hands.R) scene.attach(gun); this.gun = { o: gun, p: gun.position.clone(), v: velocity.clone().add(V((Math.random() - 0.5) * 1.6, 1.3, (Math.random() - 0.5) * 1.6)).addScaledVector(dir, 0.7), w: V(Math.random() * 6 - 3, Math.random() * 6 - 3, 5), down: false }; }
  }
  update(dt) {
    this.t += dt; const b = this.doll.bumped; if (this.doll.update(dt)) this.a.poseJoints(this.doll.p, { facing: this.doll.facing });
    if (this.doll.bumped > 1.6 && !(this.thud > this.t - 0.22)) { this.thud = this.t; this.sfx.play('land', { at: this.doll.p.hips, gain: Math.min(1, this.doll.bumped / 5), wet: 0.2 }); } this.doll.bumped = Math.min(b, 0);
    const g = this.gun; if (g && !g.down) { g.v.y -= 9.8 * dt; const s = g.v.clone().multiplyScalar(dt), l = s.length(), w = castWorld(g.p, s.clone().divideScalar(l || 1), l + 0.03); if (w) { const n = V(w.nx, w.ny, w.nz), d = g.v.dot(n); g.v.addScaledVector(n, -1.35 * d).multiplyScalar(0.6); g.w.multiplyScalar(0.4); if (d < -1) this.sfx.play('metal', { at: g.p, gain: 0.18, rate: 1.5 }); if (w.ny > 0.6 && Math.abs(d) < 1) { g.down = true; const f = V(0, 0, -1).applyQuaternion(g.o.quaternion).setY(0).normalize(); g.o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 1, 0).cross(f).negate(), f.clone().negate())); g.p.y = g.p.y - w.t + 0.022; } } else { g.p.add(s); const a = g.w.length(); g.o.quaternion.premultiply(Q().setFromAxisAngle(g.w.clone().divideScalar(a), a * dt)); } g.o.position.copy(g.p); }
    if (this.t > 6) { this.vfx.burst(this.doll.p.chest); release(this.a); return false; } return true;
  }
}

export class People {
  constructor(scene, vfx, sfx, blood) { this.blood = blood; this.scene = scene; this.vfx = vfx; this.sfx = sfx; this.all = new Map(); this.bodies = []; this.budget = { near: 12, count: 4 }; }
  clear() { for (const p of this.all.values()) if (p.a) release(p.a); this.all.clear(); for (const b of this.bodies) release(b.a); this.bodies = []; }
  state(m, me) {
    const here = new Set();
    for (const s of m.players) {
      if (s.id === me) continue; here.add(s.id); let p = this.all.get(s.id); if (!p) this.all.set(s.id, p = { id: s.id, buf: [], kick: 0, walk: 0, life: -1 }); p.info = s;
      if (s.dead || !s.pose) { if (!s.pose) p.buf = []; continue; }
      if (p.life !== s.life) { p.life = s.life; p.buf = []; p.last = null; p.reload = null; if (p.a) { release(p.a); p.a = null; } }
      if (p.gone === s.life) continue;
      const { who, fit } = s.pose; if (!p.a || p.who !== who || p.fit !== fit) { if (p.a) release(p.a); p.a = acquire(who, fit); p.who = who; p.fit = fit; this.scene.add(p.a.holder); }
      p.buf.push({ at: m.at, s: s.pose }); if (p.buf.length > 12) p.buf.shift();
    }
    for (const [id, p] of this.all) if (!here.has(id)) { if (p.a) release(p.a); this.all.delete(id); }
  }
  fired(id) { const p = this.all.get(id); if (p) p.kick = 1; return p; }
  fall(m, who) { // m is a kill message; who shot
    const p = this.all.get(m.id); if (!p?.a) return; p.gone = p.life; const a = p.a; p.a = null; this.drop(a, m, who, p.vel ?? V());
  }
  // Which character a shot landed on: `who` when it is known, else the nearest of the ones it hurt. Moves the point to where that character is drawn.
  struck(ids, end) { let best = null; for (const id of ids) { const p = this.all.get(id), a = p?.a ?? this.bodies.findLast((b) => b.id === id)?.a; if (!a) continue; const l = p?.buf.at(-1)?.s.eye, shift = p?.a && l && p.now ? V(p.now.eye[0] - l[0], p.now.eye[1] - l[1], p.now.eye[2] - l[2]) : V(), at = end.clone().add(shift), d = V().setFromMatrixPosition(a.bones.chest.matrixWorld).distanceTo(at); if (!best || d < best.d) best = { a, at, d }; } return best && best.d < 1.6 ? best : null; }
  drop(a, m, who, vel) { workGun(a, null); const j = jointsOf(a), f = V().crossVectors(V().subVectors(j.neck, j.hips), V().subVectors(j.armR, j.armL)); if (f.lengthSq() < 1e-6) f.set(0, 0, -1); while (this.bodies.length > 4) release(this.bodies.shift().a); const b = new Body(this.scene, this.vfx, this.sfx, a, j, f, vel, { ...m, who }); b.id = m.id; this.bodies.push(b); b.doll.others = this.bodies.map((x) => x.doll); return b; }
  update(dt, at, from) {
    for (const p of this.all.values()) {
      if (!p.a || !p.buf.length) continue; const b = p.buf; let i = b.length - 1; while (i > 0 && b[i].at > at) i--; const A = b[i], B = b[Math.min(i + 1, b.length - 1)], k = A === B ? 0 : Math.min(1, Math.max(0, (at - A.at) / (B.at - A.at)));
      const part = (n) => { const a = A.s[n], c = B.s[n] ?? a; return a && { p: V(a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k), q: Q().fromArray(a, 3).slerp(Q().fromArray(c, 3), k) }; };
      const eye = part('eye'), R = part('R'), L = part('L'), f = A.s.f + (B.s.f - A.s.f) * k; p.kick = Math.max(0, p.kick - dt * 10); p.now = { eye: [...eye.p.toArray(), ...eye.q.toArray()], f, scale: A.s.scale };
      if (p.last && dt > 0) { const v = V().subVectors(eye.p, p.last).divideScalar(dt); if (v.length() < 12) (p.vel ??= V()).lerp(v, 0.2); const d = Math.hypot(eye.p.x - p.last.x, eye.p.z - p.last.z); if (d < 1) p.walk += d; if (p.walk > 1.65) { p.walk = 0; if (eye.p.y - f > 1.3) this.sfx.step(surfaceUnder(eye.p.x, f, eye.p.z), { x: eye.p.x, y: f, z: eye.p.z }, 0.9); } } p.last = eye.p.clone();
      if (R && p.kick > 0) { R.p.add(V(0, 0.012 * p.kick, 0.03 * p.kick).applyQuaternion(R.q)); R.q.multiply(Q().setFromAxisAngle(V(1, 0, 0), p.kick * 0.14)); }
      if (p.reload && (p.reload.t += dt / p.reload.T) >= 1) p.reload = null; const load = p.reload && R ? p.reload.t : null;
      if (load !== null) { const tip = Math.sin(Math.PI * load); R.p.y -= tip * 0.07; R.q.multiply(Q().setFromEuler(new THREE.Euler(tip * 0.3, 0, tip * 0.4))); }
      poseOn(p.a, f, dt, eye, { R, L: load === null ? L : freeHand(p.a, R, load, gunFor(p.who).support ? null : V(-0.24, -0.72, 0).applyQuaternion(eye.q).add(eye.p), p.reload.n) }, A.s.scale, p.kick, p.kick); workGun(p.a, load, p.reload?.n);
    }
    this.bodies = this.bodies.filter((b) => b.update(dt));
    // Only the closest few get the full model; everyone else, and every shadow, uses the light one.
    const list = [...[...this.all.values()].filter((p) => p.a && p.last).map((p) => [p.a, p.last]), ...this.bodies.map((b) => [b.a, b.doll.p.chest])].map(([a, at_]) => [a, at_.distanceTo(from)]).sort((x, y) => x[1] - y[1]);
    list.forEach(([a, d], i) => a.detail(i < this.budget.count && d < this.budget.near * (a.near ? 1.12 : 1)));
  }
}
