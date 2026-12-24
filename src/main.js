import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/environments/RoomEnvironment.js';
import { Online, acquire, release } from './online.js';
import { HALF, CRATES, FIRE_GAP } from './arena.js';
import { EYE_HEIGHT } from './avatar.js';
import { LOOKS } from './looks.js';
import { LASER, MUZZLE } from './gun.js';
import { brickTexture, crateTexture, floorTexture } from './textures.js';

const SPEED = 3, SNAP = Math.PI / 4, DEADZONE = 0.15;
const WALL_H = 4, MIRROR = { w: 2.6, h: 2.5, z: -HALF };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const renderer = new THREE.WebGLRenderer({ antialias: true });
const gl = renderer.getContext();
const info = gl.getExtension('WEBGL_debug_renderer_info');
const software = info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
renderer.setPixelRatio(Math.min(devicePixelRatio, software ? 1 : 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);

// ---- Arena -------------------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07090a);
// Software WebGL can stall for minutes filtering the room environment.
if (software) {
  scene.add(new THREE.HemisphereLight(0xfff6ec, 0xb0b5cb, 0.76));
} else {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;
  pmrem.dispose();
}
scene.fog = new THREE.Fog(0x07090a, 9, 34);
// One hard work light from high beside the mirror, plus a dim cool fill from behind.
const sun = new THREE.DirectionalLight(0xffeed2, 2.1);
sun.position.set(2.5, 8.5, -9); sun.castShadow = true;
sun.shadow.mapSize.setScalar(software ? 512 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.015;
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, far: 30 });
const rim = new THREE.DirectionalLight(0x7f9fc4, 0.9); rim.position.set(-6, 5, 7); scene.add(rim);
scene.add(sun);
const portraitFill = new THREE.DirectionalLight(0xf1f5ff, 0.72);
portraitFill.position.set(-3,2,-5);
scene.add(portraitFill);

const solid = [], crates = []; // solid: what bullets hit
const block = (w, h, d, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); solid.push(m); return m;
};
const floorTex = floorTexture(); floorTex.repeat.set(10, 10);
// The floor carries on behind the mirror, where the reflection stands.
const floor = block(HALF * 4, 0.2, HALF * 4, new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }), 0, -0.1, -HALF);
const wallTex = brickTexture();
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 });
// Scale each wall's brick to its real size: one tile is 4 m square.
function wall(w, h, d, x, y, z) {
  const m = block(w, h, d, wallMat, x, y, z), p = m.geometry.attributes.position, n = m.geometry.attributes.normal, t = m.geometry.attributes.uv;
  for (let i = 0; i < p.count; i++) t.setXY(i, ((Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + z : p.getX(i) + x)) / 4, (p.getY(i) + y) / 4);
}
wall(0.3, WALL_H, HALF * 2, HALF + 0.15, WALL_H / 2, 0);
wall(0.3, WALL_H, HALF * 2, -HALF - 0.15, WALL_H / 2, 0);
wall(HALF * 2 + 0.6, WALL_H, 0.3, 0, WALL_H / 2, HALF + 0.15);
const sideW = HALF - MIRROR.w / 2;
for (const s of [-1, 1]) wall(sideW, WALL_H, 0.3, s * (MIRROR.w / 2 + sideW / 2), WALL_H / 2, -HALF - 0.15);
wall(MIRROR.w, WALL_H - MIRROR.h, 0.3, 0, (WALL_H + MIRROR.h) / 2, -HALF - 0.15);
const glass = new THREE.Mesh(new THREE.PlaneGeometry(MIRROR.w, MIRROR.h), new THREE.MeshStandardMaterial({ color: 0x9fb4c0, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.5 }));
glass.position.set(0, MIRROR.h / 2, -HALF); scene.add(glass); solid.push(glass);
const trim = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.5 });
for (const s of [-1, 1]) block(0.08, MIRROR.h, 0.1, trim, s * MIRROR.w / 2, MIRROR.h / 2, -HALF);
block(MIRROR.w + 0.08, 0.08, 0.1, trim, 0, MIRROR.h, -HALF);

// Fluorescent tubes: glowing shapes only, so they cost nothing to light.
const tube = new THREE.MeshBasicMaterial({ color: 0xf4f6e6, fog: false });
for (const [x, z, turn] of [[-5, 9.95, 0], [4, 9.95, 0], [-9.95, 0, 1], [9.95, 3, 1]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(turn ? 0.06 : 1.6, 0.06, turn ? 1.6 : 0.06), tube); m.position.set(x, 3.2, z); scene.add(m);
}

const crateMat = new THREE.MeshStandardMaterial({ map: crateTexture(), roughness: 0.9 });
for (const [x, z, w, h] of CRATES) {
  const m = block(w, h, w, crateMat, x, h / 2, z); m.castShadow = true; crates.push({ x, z, r: w / 2 });
}

// ---- Player ------------------------------------------------------------------------------------
const rig = new THREE.Group(); rig.position.set(0, 0, -7); scene.add(rig);
const camera = new THREE.PerspectiveCamera(70, 1, 0.04, 80);
camera.rotation.order = 'YXZ'; rig.add(camera);
const viewCam = new THREE.PerspectiveCamera(55, 1, 0.05, 80); // menu and third person

let who = 'nettspend', fitAt = 0, portrait = false;
let me = acquire(who, fitAt); scene.add(me.group);
// The mirror is a second copy of the player, flipped through the wall. It stays correct in stereo.
let reflection = acquire(who, fitAt); const flip = new THREE.Group();
flip.scale.z = -1; flip.position.z = 2 * MIRROR.z; flip.add(reflection.group); scene.add(flip);

// Swap the player and the mirror copy for another character or outfit.
function wear(id, fit = 0) {
  if (who === id && fit === fitAt) return;
  who = id; fitAt = fit;
  const next = acquire(id, fit), twin = acquire(id, fit);
  release(me); release(reflection); scene.add(next.group); flip.add(twin.group);
  me = next; reflection = twin; showChoice();
}
const nextWho = () => { const ids = Object.keys(LOOKS); wear(ids[(ids.indexOf(who) + 1) % ids.length]); };
const nextFit = () => { const n = LOOKS[who].fits.length; if (n > 1) wear(who, (fitAt + 1) % n); };
function showChoice() {
  const fill = (id, items, on, pick) => { const el = document.getElementById(id); el.replaceChildren(...items.map((label, i) => { const b = document.createElement('button'); b.className = 'pick'; b.textContent = label; b.setAttribute('aria-pressed', i === on); b.onclick = () => pick(i); return b; })); };
  const ids = Object.keys(LOOKS); fill('who', ids.map((k) => LOOKS[k].name), ids.indexOf(who), (i) => wear(ids[i])); fill('fits', LOOKS[who].fits.map((f) => f.name), fitAt, (i) => wear(who, i));
}
showChoice();

const controllers = {};
for (let i = 0; i < 2; i++) {
  const ray = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i); rig.add(ray, grip);
  ray.addEventListener('connected', ({ data }) => {
    if (data.gamepad && data.handedness !== 'none') controllers[data.handedness] = { ray, grip, pad: data.gamepad };
  });
  ray.addEventListener('disconnected', () => { for (const k in controllers) if (controllers[k].ray === ray) delete controllers[k]; });
}

const keys = new Set();
const pressed = [false, false]; // left X and Y
let mode = 'menu', third = false, yaw = 0, pitch = 0, snapReady = true, triggerDown = false, mouseDown = false;
let bodyScale = 1, settle = 0, seatedLift = 0, kick = 0, cooldown = 0;

function collide(p) {
  const pad = 0.3, lim = HALF - pad;
  for (const c of crates) {
    const dx = p.x - c.x, dz = p.z - c.z, r = c.r + pad;
    if (Math.abs(dx) < r && Math.abs(dz) < r) {
      if (Math.abs(dx) > Math.abs(dz)) p.x = c.x + Math.sign(dx) * r; else p.z = c.z + Math.sign(dz) * r;
    }
  }
  p.x = THREE.MathUtils.clamp(p.x, -lim, lim); p.z = THREE.MathUtils.clamp(p.z, -lim, lim);
}

function move(x, y, dt) { // stick axes; forward is wherever you are looking
  const len = Math.hypot(x, y);
  const eye = camera.getWorldPosition(V()), start = eye.clone();
  if (len > DEADZONE) {
    const f = camera.getWorldDirection(V()).setY(0).normalize(), r = V(-f.z, 0, f.x);
    const amount = (Math.min(1, len) - DEADZONE) / (1 - DEADZONE) * SPEED * dt / len;
    eye.addScaledVector(f, -y * amount).addScaledVector(r, x * amount);
  }
  collide(eye);
  rig.position.x += eye.x - start.x; rig.position.z += eye.z - start.z;
}

function snapTurn(angle) { // pivot around the head, not the play-space centre
  const eye = camera.getWorldPosition(V());
  rig.position.sub(eye).applyAxisAngle(V(0, 1, 0), angle).add(eye); rig.rotation.y += angle;
}

// ---- Shooting ----------------------------------------------------------------------------------
const flash = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
const flashLight = new THREE.PointLight(0xffc877, 0, 6); scene.add(flash, flashLight); flash.visible = false;
const tracerGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 6).rotateX(Math.PI / 2);
const tracers = Array.from({ length: 12 }, () => {
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffe2a6, transparent: true, depthWrite: false }));
  m.visible = false; scene.add(m); return { m, life: 0 };
});
const holeMat = new THREE.MeshBasicMaterial({ color: 0x0c0c0d, polygonOffset: true, polygonOffsetFactor: -2 });
const holes = Array.from({ length: 60 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), holeMat); m.visible = false; scene.add(m); return m; });
const sparks = Array.from({ length: 30 }, () => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.014), new THREE.MeshBasicMaterial({ color: 0xffc266 }));
  m.visible = false; scene.add(m); return { m, v: V(), life: 0 };
});
// Laser sight: a beam and dot, repeated in the mirror.
const beamGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 6).rotateX(Math.PI / 2), dotGeo = new THREE.SphereGeometry(0.011, 10, 8);
const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a20, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const dotMat = new THREE.MeshBasicMaterial({ color: 0xff4436, fog: false });
const lasers = [scene, flip].map((parent) => {
  const beam = new THREE.Mesh(beamGeo, beamMat), dot = new THREE.Mesh(dotGeo, dotMat); beam.frustumCulled = false; parent.add(beam, dot); return { beam, dot };
});
function updateLaser() {
  me.group.updateMatrixWorld(true);
  const gun = me.gun.group, from = gun.localToWorld(LASER.clone()), back = gun.localToWorld(V(0, LASER.y, 0)), dir = from.clone().sub(back).normalize();
  raycaster.set(back, dir); raycaster.far = 60;
  const hit = raycaster.intersectObjects(solid, false)[0], end = hit ? hit.point : from.clone().addScaledVector(dir, 60);
  for (const { beam, dot } of lasers) {
    beam.position.copy(from).lerp(end, 0.5); beam.quaternion.setFromUnitVectors(V(0, 0, 1), dir); beam.scale.set(1, 1, Math.max(0.01, from.distanceTo(end)));
    dot.position.copy(end); dot.visible = !!hit;
  }
}

let fired = false, traceAt = 0, shots = 0, sparkAt = 0, audio, noise;
const raycaster = new THREE.Raycaster();

function wakeAudio() {
  if (!audio) {
    audio = new AudioContext(); noise = audio.createBuffer(1, audio.sampleRate * 0.3, audio.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 5;
  }
  audio.resume();
}
function bang() {
  if (!audio) return;
  const t = audio.currentTime, src = audio.createBufferSource(), low = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = noise; low.type = 'lowpass'; low.frequency.setValueAtTime(7000, t); low.frequency.exponentialRampToValueAtTime(500, t + 0.2);
  g.gain.value = 0.5; src.connect(low).connect(g).connect(audio.destination); src.start();
  const o = audio.createOscillator(), og = audio.createGain();
  o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  og.gain.setValueAtTime(0.55, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  o.connect(og).connect(audio.destination); o.start(); o.stop(t + 0.17);
}

function trace(muzzle, end) {
  const tr = tracers[traceAt++ % tracers.length];
  tr.m.position.copy(muzzle).lerp(end, 0.5); tr.m.lookAt(end); tr.m.scale.set(1, 1, muzzle.distanceTo(end)); tr.life = 1; tr.m.visible = true;
}

function shoot(aim) { // aim: optional world point the desktop crosshair is on
  if (cooldown > 0) return;
  cooldown = FIRE_GAP; kick = 1; shots++;
  me.group.updateMatrixWorld(true);
  const gun = me.gun.group, muzzle = gun.localToWorld(MUZZLE.clone());
  // Start behind the muzzle so pressing the barrel into a wall can't shoot through it.
  const breech = gun.localToWorld(V(0, MUZZLE.y, 0));
  const dir = (aim ? aim.clone() : muzzle.clone()).sub(breech).normalize();
  raycaster.set(breech, dir); raycaster.far = 60;
  const hit = raycaster.intersectObjects(solid, false)[0], end = hit ? hit.point : breech.clone().addScaledVector(dir, 60);
  trace(muzzle, end);
  fired = true;
  flash.position.copy(muzzle); flash.rotation.set(Math.random() * 6, Math.random() * 6, 0); flashLight.position.copy(muzzle);
  if (hit) {
    const n = hit.face.normal, h = holes[shots % holes.length];
    h.position.copy(hit.point).addScaledVector(n, 0.003); h.lookAt(hit.point.clone().add(n)); h.visible = true;
    for (let i = 0; i < 6; i++) {
      const s = sparks[sparkAt++ % sparks.length]; s.m.position.copy(h.position); s.life = 1; s.m.visible = true;
      s.v.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(3).addScaledVector(n, 2);
    }
  }
  bang();
  controllers.right?.pad.hapticActuators?.[0]?.pulse?.(0.8, 60);
}

function updateEffects(dt) {
  cooldown -= dt; kick = Math.max(0, kick - dt * 9);
  flash.visible = kick > 0.55; flashLight.intensity = flash.visible ? 6 : 0;
  for (const t of tracers) if (t.m.visible) { t.life -= dt * 11; t.m.material.opacity = Math.max(0, t.life); t.m.visible = t.life > 0; }
  for (const s of sparks) if (s.m.visible) {
    s.life -= dt * 2.6; s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.scale.setScalar(Math.max(0.01, s.life)); s.m.visible = s.life > 0;
  }
}

// ---- Per-frame ---------------------------------------------------------------------------------
const recoil = new THREE.Quaternion(), xAxis = V(1, 0, 0);
const withRecoil = (h) => ({ p: h.p.clone().add(V(0, 0.012 * kick, 0.03 * kick).applyQuaternion(h.q)), q: h.q.clone().multiply(recoil.setFromAxisAngle(xAxis, kick * 0.16)) });

function updateVR(dt) {
  rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); camera.updateMatrixWorld(true);
  const { left, right } = controllers;
  const stick = (c) => (c ? [c.pad.axes[2] ?? c.pad.axes[0] ?? 0, c.pad.axes[3] ?? c.pad.axes[1] ?? 0] : [0, 0]);
  const tx = stick(right)[0];
  if (Math.abs(tx) < 0.4) snapReady = true;
  else if (snapReady && Math.abs(tx) > 0.7) { snapReady = false; snapTurn(-Math.sign(tx) * SNAP); rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); camera.updateMatrixWorld(true); }
  move(...stick(left), dt);
  [nextWho, nextFit].forEach((go, i) => { const on = !!left?.pad.buttons[4 + i]?.pressed; if (on && !pressed[i]) go(); pressed[i] = on; });

  // Fit the body to the player once tracking has settled; lift seated players to standing height.
  const eyeY = camera.getWorldPosition(V()).y - seatedLift;
  settle += dt;
  if (settle > 1 && settle - dt <= 1) {
    if (eyeY < 1.3) seatedLift = EYE_HEIGHT - eyeY; else bodyScale = THREE.MathUtils.clamp(eyeY / EYE_HEIGHT, 0.8, 1.2);
  }
  if (seatedLift && eyeY > 1.45) { seatedLift = 0; bodyScale = THREE.MathUtils.clamp(eyeY / EYE_HEIGHT, 0.8, 1.2); }
  rig.position.y = seatedLift;
  rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); camera.updateMatrixWorld(true);

  const hand = (c) => (c && c.ray.visible ? { p: (c.grip.visible ? c.grip : c.ray).getWorldPosition(V()), q: c.ray.getWorldQuaternion(new THREE.Quaternion()) } : null);
  const R = hand(right), L = hand(left), pull = right?.pad.buttons[0]?.value ?? 0;
  // The shared camera sits on one eye, so average both to centre the body.
  const eyes = renderer.xr.getCamera().cameras, mid = V();
  for (const c of eyes) mid.add(V().setFromMatrixPosition(c.matrixWorld));
  const eye = { p: eyes.length ? mid.divideScalar(eyes.length) : camera.getWorldPosition(mid), q: camera.getWorldQuaternion(new THREE.Quaternion()) };
  if (pull > 0.55 && !triggerDown && R) { triggerDown = true; me.pose(dt, eye, { R, L }, bodyScale, 0, pull); shoot(); dt = 0; }
  if (pull < 0.35) triggerDown = false;
  pose(dt, eye, { R: R && withRecoil(R), L }, pull, { R, L });
}

function updateFlat(dt) {
  camera.position.set(0, EYE_HEIGHT, 0); camera.rotation.set(pitch, yaw, 0); rig.updateMatrixWorld(true);
  const on = (...k) => (k.some((c) => keys.has(c)) ? 1 : 0);
  if (mode === 'flat') move(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'), dt);
  rig.updateMatrixWorld(true);
  const eye = { p: camera.getWorldPosition(V()), q: camera.getWorldQuaternion(new THREE.Quaternion()) };
  const at = (x, y, z) => ({ p: V(x, y, z).applyQuaternion(eye.q).add(eye.p), q: eye.q.clone() });
  const R = mode === 'menu' ? null : at(0.15, -0.17, -0.44);
  if (mouseDown) { mouseDown = false; if (cooldown <= 0) {
    me.pose(dt, eye, { R }, 1);
    raycaster.setFromCamera(new THREE.Vector2(), camera); raycaster.far = 60;
    shoot(raycaster.intersectObjects(solid, false)[0]?.point); dt = 0;
  } }
  pose(dt, eye, { R: R && withRecoil(R), L: null }, kick);
}


function pose(dt, eye, hands, pull, tracked = hands) {
  me.pose(dt, eye, hands, bodyScale, kick, pull); reflection.pose(dt, eye, hands, bodyScale, kick, pull);
  online.update(dt, eye, fired ? tracked : hands, bodyScale, who, fitAt, fired);
  fired = false;
  if (mode !== 'menu') updateLaser();
}

const online = new Online(scene, camera, (x, z, spawn) => {
  const eye = camera.getWorldPosition(V());
  rig.position.x += x - eye.x;
  rig.position.z += z - eye.z;
  if (spawn && mode === 'flat') {
    yaw = Math.atan2(x,z);
    pitch = 0;
  }
}, trace);

const clock = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  clock.update(time); const dt = THREE.MathUtils.clamp(clock.getDelta(), 0, 0.05); // the headset clock can start behind the page clock
  updateEffects(dt);
  const vr = renderer.xr.isPresenting;
  if (vr) updateVR(dt); else updateFlat(dt);
  let view = camera;
  if (!vr && (mode === 'menu' || third)) {
    view = viewCam;
    const p = camera.getWorldPosition(V());
    if (mode === 'menu') { // Keep the preview clear of the wardrobe controls.
      const narrow = innerWidth <= 720;
      viewCam.setViewOffset(innerWidth, innerHeight, narrow ? 0 : -190, narrow ? innerHeight * 0.25 : 0, innerWidth, innerHeight);
      viewCam.zoom = (narrow ? 0.58 : 1.08) * (portrait ? 3.9 : 1);
      viewCam.updateProjectionMatrix();
      const a = Math.sin(time / 2600) * (portrait ? 0.32 : 0.6);
      viewCam.position.set(p.x + Math.sin(a) * 2.6, portrait ? 1.64 : 1.4, p.z - Math.cos(a) * 2.6);
      viewCam.lookAt(p.x, portrait ? 1.545 : 0.98, p.z);
    } else {
      viewCam.zoom = 1;
      viewCam.clearViewOffset();
      viewCam.position.copy(V(0.55, 0.15, 2.3).applyQuaternion(camera.quaternion).add(p)); viewCam.position.y = Math.max(0.2, viewCam.position.y); viewCam.quaternion.copy(camera.quaternion); }
  }
  me.setHeadVisible(view !== camera);
  renderer.render(scene, view);
});

function resize() {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight);
  for (const c of [camera, viewCam]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); }
}
addEventListener('resize', resize); resize();

// ---- Menu and input ----------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
$('portrait').onclick = () => {
  portrait = !portrait;
  $('portrait').setAttribute('aria-pressed', portrait);
  $('portrait').textContent = portrait ? 'Full body' : 'Close-up';
};
const room = $('room');
$('online').onchange = () => { room.disabled = !$('online').checked; };
room.oninput = () => { room.value = room.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
function setMode(m) {
  mode = m;
  portraitFill.visible = m === 'menu';
  for (const {beam,dot} of lasers) beam.visible = dot.visible = m !== 'menu';
  document.body.classList.toggle('playing', m !== 'menu');
  document.body.classList.toggle('fp', m === 'flat' && !third);
  keys.clear();
  mouseDown = triggerDown = false;
  if (m === 'menu') {
    online.leave();
    rig.position.set(0,0,-7);
    yaw = pitch = 0;
  } else if ($('online').checked) online.join(room.value || 'PUBLIC', m === 'vr');
}

setMode('menu');
const vrOK = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
$('vr').disabled = !vrOK;
$('status').textContent = vrOK ? 'Headset ready.' : self !== top ? 'VR is not available inside this embedded page.' : isSecureContext ? 'No VR headset found in this browser.' : 'VR needs an https:// address.';
$('vr').onclick = async () => {
  wakeAudio();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    settle = 0; seatedLift = 0; bodyScale = 1; yaw = pitch = 0;
    session.addEventListener('end', () => { rig.position.y = 0; rig.rotation.y = 0; bodyScale = 1; setMode('menu'); setTimeout(resize); });
    await renderer.xr.setSession(session); renderer.xr.setFoveation(1); setMode('vr');
  } catch (e) { $('status').textContent = 'Could not start VR: ' + e.message; }
};
$('flat').onclick = () => { wakeAudio(); setMode('flat'); renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); };
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'flat') setMode('menu'); });
addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement) return;
  yaw -= e.movementX * 0.0022; pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.45, 1.45);
});
addEventListener('mousedown', (e) => { if (mode === 'flat' && e.button === 0 && e.target === renderer.domElement) mouseDown = true; });
addEventListener('keydown', (e) => {
  if (mode !== 'flat') return;
  if (e.code === 'Escape') { document.exitPointerLock?.(); setMode('menu'); return; }
  if (!e.repeat && e.code === 'KeyC') nextWho(); if (!e.repeat && e.code === 'KeyF') nextFit();
  keys.add(e.code); if (e.code === 'KeyV' && !e.repeat) { third = !third; document.body.classList.toggle('fp', !third); }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

window.__game = { get me() { return me; }, get reflection() { return reflection; }, wear, camera, viewCam, rig, scene, renderer, get shots() { return shots; }, look(y, p) { yaw = y; pitch = p; } };
