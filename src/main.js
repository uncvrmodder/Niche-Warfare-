// Niche Warfare: ties the maps, the match, the guns, the sound and the screens together, on a monitor, a phone or in VR.
import * as THREE from 'three';
import { createWorld, shared } from './world.js';
import { RULES, WALK, SPRINT, EYE } from './arena.js';
import { MAPS, MAP_IDS, layout, choose } from './maps.js';
import { walk, pushOut, castWorld, headroom } from './physics.js';
import { gunFor, pellets, castBody } from './weapons.js';
import { LOOKS } from './looks.js';
import { SKILLS } from './bots.js';
import { Net } from './net.js';
import { People, acquire, release, poseOn, muzzleOf, surfaceUnder, ground } from './people.js';
import { Sfx } from './sfx.js';
import { Vfx } from './vfx.js';
import { Blood, LEVELS as BLOOD } from './blood.js';
import { aside, clear, drop, stopAtWalls } from './hold.js';
import { UI, loadFonts } from './ui.js';
import { freeHand, workGun, CUES, styleOf } from './reload.js';
import { STAGE, atEase, lightStage, haze, Photos } from './stage.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), { clamp, lerp } = THREE.MathUtils, $ = (id) => document.getElementById(id);
const X = V(1, 0, 0), UP = V(0, 1, 0), DEAD = 0.15;

// ---- Renderer and scene --------------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, powerPreference: 'high-performance' });
const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), software = !!info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
const phone = navigator.maxTouchPoints > 1 && Math.min(innerWidth, innerHeight) < 900;
renderer.setPixelRatio(Math.min(devicePixelRatio, software ? 1 : phone ? 1.5 : 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.9; renderer.xr.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0.02, 0.024, 0.027);
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(74, 1, 0.04, 500); camera.rotation.order = 'YXZ'; rig.add(camera); const viewCam = new THREE.PerspectiveCamera(50, 1, 0.05, 90);
const overlay = $('ui'), pen = overlay.getContext('2d');
const photos = new Photos(renderer, scene);

// ---- Choices, remembered between visits -------------------------------------------------------------------
const ids = Object.keys(LOOKS), saved = (() => { try { return JSON.parse(localStorage.getItem('niche') ?? '{}'); } catch { return {}; } })();
const set = { who: ids.includes(saved.who) ? saved.who : ids[0], fit: 0, bots: saved.bots ?? 4, skill: saved.skill ?? 1, name: saved.name ?? '', level: 0, volume: saved.volume ?? 0.8, sens: saved.sens ?? 0.4, turn: saved.turn ?? 1, blood: BLOOD.includes(saved.blood) ? saved.blood : 'full', mode: 'solo', room: '' };
if (LOOKS[set.who].fits[saved.fit]) set.fit = saved.fit;
const keep = () => { try { localStorage.setItem('niche', JSON.stringify(set)); } catch { /* private windows */ } };
const invited = new URL(location.href).searchParams.get('room'); if (/^[A-Za-z0-9]{1,8}$/.test(invited ?? '')) { set.room = invited.toUpperCase(); set.mode = 'online'; }
const TURNS = ['30 deg', '45 deg', 'Smooth'], PLACES = ['random', ...MAP_IDS]; set.map = PLACES.includes(saved.map) ? saved.map : 'random';

// ---- The map -------------------------------------------------------------------------------------------------
// One map is on show. The next one is loaded quietly behind the results or the menu, then they change places.
let world, sfx, vfx, blood, people, spare = null, loading = null, news = null; // news: match news that arrives while its map is still loading
const same = (w, wire) => w?.map.id === wire.id && w.map.seed === wire.seed;
async function fetchMap(wire) { // builds a map without showing it
  while (loading) await loading.catch(() => {}); if (same(world, wire) || same(spare, wire)) return;
  loading = (async () => { const w = await createWorld(renderer, scene, layout(wire), { software }); if (world) { w.hide(); world.enter(); if (lit.stage) lightStage(1); spare?.leave(); spare = w; } else world = w; })(); try { await loading; } finally { loading = null; }
}
const lit = { stage: false };
function showMap() { const old = world; world = spare; spare = null; old.hide(); world.enter(); arrive(); old.leave(); }
function arrive() { Object.assign(STAGE, world.map.stage); vfx.setWorld(world); blood?.clear(); sfx.setMap(world.map); if (twin) world.reflect(twin.holder); if (mode === 'menu' && me) lobby(); }
async function travel(wire) { // go to this map, holding back the match until it is there
  if (same(world, wire)) return; news ??= []; try { await fetchMap(wire); } catch (e) { news = null; leave('The next map could not load: ' + e.message); return; }
  if (same(spare, wire)) showMap(); const list = news ?? []; news = null; let last = -1; list.forEach((m, i) => { if (m.type === 'state') last = i; }); list.forEach((m, i) => { if (m.type !== 'state' && m.type !== 'shot' || i === last) hear(m); });
}
let fresh = true; // nobody has played on the map in the menu yet
function nextUp() { // while the menu is open, have the map for the next match ready
  if (loading || mode !== 'menu' || (set.mode === 'online' && online)) return; const wrong = set.map !== 'random' && world.map.id !== set.map; if (fresh && !wrong) return;
  if (spare && (set.map === 'random' || spare.map.id === set.map)) { showMap(); fresh = true; return; } fetchMap(choose(set.map, world.map.id).wire).catch(() => { fresh = true; });
}
try { await loadFonts(); await fetchMap(choose(set.map).wire); } catch (e) { $('status').textContent = 'The map could not load: ' + e.message; throw e; }
sfx = new Sfx(); vfx = new Vfx(scene, world, sfx, { software }); blood = new Blood(scene, vfx, { phone: phone || software }); blood.set(set.blood); people = new People(scene, vfx, sfx, blood);

// ---- The player ----------------------------------------------------------------------------------------------
let me = null, twin = null; // twin is the copy the mirror shows
function dress() {
  const old = me, oldTwin = twin; me = acquire(set.who, set.fit); scene.add(me.holder); twin = acquire(set.who, set.fit, true); world.reflect(twin.holder);
  if (old && !old.fallen) release(old); if (oldTwin) release(oldTwin);
}
// Building a character takes a moment, so it happens in quiet seconds on the menu and behind a short wait before a match, never in a fight.
const built = new Set(); let crew = [], gather = false, quiet = 0; // gather: joining a room, waiting to hear who is in it
function build(who, fit) { const k = who + ':' + fit; if (built.has(k)) return; built.add(k); const a = acquire(who, fit); a.group.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const t of [m.map, m.normalMap, m.roughnessMap, m.bumpMap, m.alphaMap]) if (t?.image?.width) renderer.initTexture(t); }); if (mode === 'menu') { photos.take(a, who, fit); shelve(a, k); } release(a); }
function shelve(a, k) { // a phone cannot hold all fifteen at once: give back the memory of anyone who is not on the platform; they are loaded again before a match
  if (!phone || k === set.who + ':' + set.fit) return; built.delete(k); a.holder.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) for (const t of Object.values(m)) if (t?.isTexture) t.dispose(); });
}
function snapHere() { // while choosing in a headset: photograph only people who are already built, so nothing stutters
  const k = [[set.who, set.fit], ...ids.map((i) => [i, 0])].find(([w, f]) => built.has(w + ':' + f) && !photos.has(w, f)); if (k) { const a = acquire(...k); photos.take(a, ...k); release(a); }
}
const again = new Set(); // cloth folds arrive late, so everyone is photographed a second time
function rehearse() { // one small job at a time while nobody is fighting
  const cur = [set.who, set.fit]; if (!photos.has(...cur)) { built.delete(cur.join(':')); return build(...cur); } const next = ids.find((k) => (!phone && !built.has(k + ':0')) || !photos.has(k, 0)); if (next) { built.delete(next + ':0'); return build(next, 0); }
  if (clockT > 6) for (const k of [...ids.map((i) => i + ':0'), cur.join(':')]) if (!again.has(k)) { again.add(k); const [w, f] = k.split(':'), a = acquire(w, +f); photos.take(a, w, +f); shelve(a, k); release(a); return; }
}
const podium = () => mode === 'flat' && !!results && !sheet; // the winner stands under the lamp between matches
const staged = () => mode === 'menu' || (mode === 'flat' && sheet === 'menu') || podium(); // someone stands on the lit platform
let model = null; const stowed = [];
function standIn(dt) { // during a match the platform needs its own copy of the character, and nobody else in the picture
  const on = staged() && mode === 'flat', [w, f] = !on ? [] : podium() ? winner() : [set.who, set.fit], key = on ? w + ':' + f : '';
  if (model && model.key !== key) { release(model); model = null; } while (stowed.length) stowed.pop().visible = true; if (!on) return;
  if (!model) { model = acquire(w, f); scene.add(model.holder); } for (const a of [me, ...[...people.all.values()].map((p) => p.a), ...people.bodies.map((b) => b.a)]) for (const o of [a?.holder, a?.loose]) if (o?.visible) { o.visible = false; stowed.push(o); }
  model.detail?.(true); model.face?.(true); atEase(model, w, STAGE, dt, clockT, viewCam.position);
}
let since = 9; // seconds since someone else stepped up
const body = { x: 0, y: 0, z: 0 }, fall = { vy: 0, grounded: true };
let mode = 'menu', third = false, yaw = 0, pitch = 0, tall = EYE, scale = 1, seated = 0, settle = 0, panelView = null;
let id = 0, life = 0, hp = 100, ammo = 13, reloading = 0, cooldown = 0, kick = 0, heat = 0, shots = 0, ads = 0, speed = 0, stride = 0, fired = null, nextSend = 0, dead = null, shield = false, snapped = false, slow = V(), punch = 0, punchYaw = 0, shake = 0;
let match = null, feed = [], marker = null, hurts = [], banner = null, notice = '', noticeT = 0, clockT = 0, results = null, paused = false;
const gun = () => gunFor(set.who);
const place = (x, y, z, turn) => { body.x = x; body.y = y; body.z = z; fall.vy = 0; fall.grounded = true; slow.set(0, 0, 0); if (renderer.xr.isPresenting) { rig.rotation.y = 0; rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); const look = Math.atan2(-camera.getWorldDirection(V()).x, -camera.getWorldDirection(V()).z); if (turn !== undefined) rig.rotation.y = turn - look; rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); const e = camera.getWorldPosition(V()); rig.position.x += x - e.x; rig.position.z += z - e.z; } else { rig.position.set(x, y, z); if (turn !== undefined) { yaw = turn; pitch = 0; } } };

// ---- What the match tells us ------------------------------------------------------------------------------------
const nameOf = (i) => (i === id ? 'You' : match?.players.find((p) => p.id === i)?.name ?? 'Someone'), whoOf = (i) => (i === id ? set.who : match?.players.find((p) => p.id === i)?.pose?.who);
const say = (t, s = 3) => { notice = t; noticeT = s; $('say').textContent = t; };
const net = new Net((m) => { if (news) news.push(m); else hear(m); });
function hear(m) {
  switch (m.type) {
    case 'welcome': if (m.map && !same(world, m.map)) { travel(m.map); news.push(m); break; } id = m.id; match = null; feed = []; results = null; break;
    case 'spawn': { const again = dead; dead = null; life = m.life; hp = 100; ammo = gun().mag; reloading = 0; heat = 0; hurts = []; if (again || !me || me.fallen) dress(); me.holder.visible = true; place(m.x, m.y, m.z, m.yaw); results = null; sfx.play('spawn', { gain: 0.6, wet: 0.2 }); vrPanelIfOpen(); break; }
    case 'correct': place(m.x, m.y, m.z); break;
    case 'state': { match = m; const p = m.players.find((q) => q.id === id); if (p) { if (!dead) hp = p.hp; shield = p.shield; } if (gather) { gather = false; crew = unbuilt(m.players.filter((q) => q.id !== id && q.pose).map((q) => [q.pose.who, q.pose.fit ?? 0])); } if (!crew.length) people.state(m, id); break; }
    case 'reload': { const p = people.all.get(m.id); if (p?.last) { const g = gunFor(p.who); reloadSounds(g, p.last); p.reload = { t: 0, T: g.reload, n: loads(g) }; } break; }
    case 'shot': shotSeen(m); break;
    case 'kill': killSeen(m); break;
    case 'over': results = { board: m.board, next: m.next }; if (m.next) fetchMap(m.next).catch(() => {}); since = 0; sfx.play('over', { gain: 0.8, wet: 0.3 }); break;
    case 'begin': if (m.map && !same(world, m.map)) { travel(m.map); news.push(m); break; } people.clear(); vfx.clear(); blood.clear(); results = null; feed = []; sfx.play('begin', { gain: 0.8 }); break;
    case 'lost': say(m.reason === 'Room full' ? 'That room is full' : 'Lost the connection', 5); leave(m.reason === 'Room full' ? 'That room already has four people. Try another code.' : m.reason || 'The connection dropped. Press Play to join again.'); break;
  }
}
const force = (g) => (g.pellets > 1 ? 0.45 : g.sound === 'rifle' || g.sound === 'revolver' ? 1.35 : 1); // how hard one bullet hits
function shotSeen(m) {
  const mine = m.id === id, g = gunFor(whoOf(m.id) ?? set.who), o = V(...m.o);
  if (mine) { for (const [who, , zone, left] of m.hits) { if (left > 0) { marker = { t: 0, head: zone === 'head', at: V(...(m.ends.find((e) => e[3]) ?? m.ends[0])) }; sfx.play(zone === 'head' ? 'headshot' : 'hit', { gain: 0.7, wet: 0, ui: true, vary: 0.02 }); buzz(0.25, 25); } } return; }
  const p = people.fired(m.id), from = p?.a ? muzzleOf(p.a, p.who) : o; if (p?.a) { const d = V(m.ends[0][0], m.ends[0][1], m.ends[0][2]).sub(from).normalize(); vfx.muzzle(from, d, g.flash); eject(p.a, g, from); }
  sfx.shot(g.sound, from); const head = camera.getWorldPosition(V());
  m.ends.forEach((e, i) => {
    const end = V(e[0], e[1], e[2]), d = end.clone().sub(o), L = d.length() || 1; d.divideScalar(L); if (i % 2 === 0) vfx.tracer(from, end);
    if (e[3]) { const ids_ = m.hits.map((h) => h[0]), b = people.struck(ids_.filter((q) => q !== id), end), h = m.hits.find((q) => b ? people.all.get(q[0])?.a === b.a || people.bodies.some((x) => x.id === q[0] && x.a === b.a) : q[0] === id); const own = !b && ids_.includes(id); blood.hit(b?.a ?? (own ? me ?? people.bodies.findLast((x) => x.id === id)?.a : null), b?.at ?? end, d, h?.[2] ?? 'body', force(g)); } else { const w = castWorld(o, d, L + 0.1); if (w) hole(end, w, d, i > 1); }
    const k = clamp(head.clone().sub(o).dot(d), 0, L), near = o.clone().addScaledVector(d, k); if (i === 0 && k > 2 && k < L - 0.3 && near.distanceTo(head) < 1.3 && !m.hits.some((h) => h[0] === id)) sfx.play('whip', { at: near, gain: 0.8, wet: 0.25, vary: 0.12 });
  });
  for (const [who, dmg, , left] of m.hits) if (who === id) { hp = left; const f = camera.getWorldDirection(V()), a = Math.atan2(o.x - head.x, o.z - head.z), b = Math.atan2(f.x, f.z); hurts.push({ t: 0, a }); shake = Math.min(1, shake + dmg / 45); sfx.play('hurt', { gain: 0.8, wet: 0.05 }); buzz(0.7, 90, 'both'); }
}
const hole = (p, w, d, quiet) => { const n = V(w.nx, w.ny, w.nz); vfx.impact(p, n, w.surf); if (!quiet) sfx.impact(w.surf, p, w.surf !== 'wood' && w.surf !== 'card' && Math.abs(d.dot(n)) < 0.45 && Math.random() < 0.6); };
function killSeen(m) {
  const by = nameOf(m.by), victim = nameOf(m.id), gunName = gunFor(whoOf(m.by) ?? set.who).name; feed.unshift({ by, who: victim, gun: gunName, head: m.zone === 'head', mine: m.by === id, me: m.id === id, t: 0 }); feed.length = Math.min(feed.length, 5);
  if (m.by === id) { marker = { t: 0, kill: true, at: V(m.pose.eye[0], m.pose.eye[1] - 0.3, m.pose.eye[2]) }; banner = { t: 0, good: true, title: victim + ' down', sub: m.zone === 'head' ? 'Headshot' + (m.streak > 1 ? ', ' + m.streak + ' in a row' : '') : m.streak > 1 ? m.streak + ' in a row' : '' }; sfx.play('kill', { gain: 0.65, wet: 0.1, ui: true, vary: 0 }); buzz(0.6, 120); }
  if (m.id === id) {
    dead = { t: 0, wait: RULES.respawn, by: m.by === id ? '' : by, how: gunName + (m.zone === 'head' ? ', headshot' : ''), at: V(body.x, body.y, body.z), from: V(...m.dir) }; hp = 0; reloading = 0; sfx.play('down', { gain: 0.9, wet: 0.3 }); buzz(1, 260, 'both');
    me.face(true); me.fallen = true; people.drop(me, m, whoOf(m.by), slow.clone()); const mine = me; me = null; dress(); me.holder.visible = false; mine.fallen = false;
  } else people.fall(m, whoOf(m.by));
}

// ---- Shooting -----------------------------------------------------------------------------------------------------
const hands = {}; // VR controllers by hand
function buzz(strength, ms, which = 'right') { for (const k of which === 'both' ? ['right', 'left'] : [which]) { const h = hands[k]?.pad.hapticActuators?.[0]; h?.pulse?.(strength, ms); } if (phone && ms > 60) navigator.vibrate?.(ms / 2); }
function eject(a, g, from) { if (g.sound === 'revolver' || g.sound === 'shotgun' && !g.auto && g.mag < 3) return; const q = a.gun.group.getWorldQuaternion(Q()), e = a.gun.spec?.eject, p = a.gun.group.localToWorld(e?.p ? V(...e.p) : Array.isArray(e) ? V(...e.slice(0, 3)) : V(0.015, 0.07, -0.05)); vfx.shell(p, V(1.5 + Math.random() * 0.8, 1.4 + Math.random() * 0.8, 0.25 + Math.random() * 0.4).applyQuaternion(q), g.sound); }
const loads = (g) => Math.min(4, g.mag); // shells shown going in, whatever the tube holds
function reloadSounds(g, at) {
  const T = g.reload, say_ = (name, k, gain = 0.8) => sfx.play(name, { delay: k * T, gain: at ? gain : gain * 0.7, at, wet: 0.18, vary: 0.05 }), style = styleOf(g);
  if (style === 'drum') { say_('cylinder', CUES.open); say_('shellIn', CUES.shells + 0.14); say_('cylinder', CUES.close - 0.04, 0.6); } else if (style === 'tube') { for (let i = 0; i < loads(g); i++) say_('shellIn', CUES.first + (CUES.last - CUES.first) * (i + 0.5) / loads(g)); say_('pump', CUES.pump); } else if (style === 'break') { say_('magOut', 0.12, 0.6); say_('shellIn', 0.42); say_('shellIn', 0.66); say_('rack', 0.8, 0.7); }
  else { say_('magOut', CUES.magOut - 0.02); say_('magIn', CUES.magIn - 0.05); say_('rack', CUES.rack - 0.05); }
}
function reload() { const g = gun(); if (reloading > 0 || ammo >= g.mag || dead) return; reloading = g.reload; reloadSounds(g); net.send({ ...packet, life, reload: true }); }
let packet = {}, near = { back: 0, dip: 0, side: 0 }; // near: how the gun is held back from a wall right now
const pack = (h) => h && [...h.p.toArray(), ...h.q.toArray()].map((n) => Math.round(n * 1e4) / 1e4);
// eye and right/left are { p, q } in the world, before any recoil animation.
function pull(eye, R, L, vr) {
  const g = gun(); if (cooldown > 0 || reloading > 0 || dead || results || !R) return false;
  if (ammo <= 0) { sfx.play('dry', { gain: 0.5, wet: 0.05 }); cooldown = 0.25; reload(); return false; }
  cooldown = g.gap; ammo--; shots++; const wide = clamp((vr ? 0.35 : lerp(1, 0.3, ads)) * (tall < 1.3 && !vr ? 0.75 : 1) + speed * 0.12 * (1 - ads * 0.6) + (fall.grounded ? 0 : 0.9) + heat * 0.55, 0.25, 2.5), n = (id * 4099 + shots * 7) | 0;
  const aim = vr ? R : eye, dir = V(0, 0, -1).applyQuaternion(aim.q), o = aim.p.clone(); if (vr) o.add(V(0, g.muzzle[1], 0).applyQuaternion(R.q));
  net.send({ ...pose(eye, R, L), fire: true, n, wide, at: net.now - net.delay });
  const muzzle = muzzleOf(me, set.who); let first = null;
  pellets(dir, g, n, wide).forEach((d, i) => { // draw what this shot does at once; the match confirms who it hit
    const w = castWorld(o, d, 80); let far = w?.t ?? 80, soft = false, struck = null; for (const p of people.all.values()) if (p.a && p.now) { const h = castBody(o, d, p.now, far); if (h) { far = h.t; soft = h.zone; struck = p.a; } }
    const end = o.clone().addScaledVector(d, far); first ??= end; if (i % 2 === 0) vfx.tracer(muzzle, end); if (soft) { blood.hit(struck, end, V(d.x, d.y, d.z), soft, force(g)); if (i < 2) sfx.play('flesh', { at: end, gain: 0.55, wet: 0.1 }); } else if (w) hole(end, w, V(d.x, d.y, d.z), i > 1); });
  vfx.muzzle(muzzle, first.clone().sub(muzzle).normalize(), g.flash, true); sfx.shot(g.sound); eject(me, g, muzzle); if (g.sound === 'shotgun' && !g.auto && g.mag > 2) sfx.play('pump', { gain: 0.5, delay: Math.min(0.2, g.gap * 0.35), wet: 0.1 });
  const r = g.kick ?? g.recoil ?? 1, power = typeof r === 'number' ? r : 1; kick = 1; heat = Math.min(1.6, heat + 0.22 + g.gap * 0.5); punch += 0.012 * power * (1 - ads * 0.3) * (1 + heat * 0.35); punchYaw += (Math.random() - 0.5) * 0.009 * power; shake = Math.min(1, shake + 0.08 * power);
  buzz(clamp(0.45 + power * 0.22, 0, 1), clamp(28 + power * 26, 30, 110)); if (L && hands.left && g.support) buzz(0.35, 30, 'left'); if (ammo === 0) setTimeout(() => ammo === 0 && !dead && mode !== 'menu' && reload(), 220); return true;
}
const pose = (eye, R, L) => (packet = { life, who: set.who, fit: set.fit, scale, f: Math.round(body.y * 1e3) / 1e3, eye: pack(eye), R: pack(R), L: pack(L), two: !!L });

// ---- Moving ---------------------------------------------------------------------------------------------------------
function step(dx, dz, dt, jump) {
  if (jump && fall.grounded) { fall.vy = 4.6; fall.grounded = false; sfx.play('raise', { gain: 0.25, wet: 0.05 }); }
  const x = body.x, z = body.z; fall.landed = 0; walk(body, dx, dz, dt, fall, Math.max(1, tall + 0.1)); if (fall.landed > 3) { sfx.play('land', { gain: Math.min(0.8, fall.landed / 9), wet: 0.15 }); shake = Math.min(1, shake + fall.landed / 14); buzz(0.4, 60, 'both'); }
  const d = Math.hypot(body.x - x, body.z - z); speed = lerp(speed, dt > 0 ? d / dt : 0, 0.3); slow.set((body.x - x) / (dt || 1), 0, (body.z - z) / (dt || 1)).clampLength(0, 6);
  if (fall.grounded) stride += d; if (stride > (speed > 4.2 ? 2.05 : 1.6)) { stride = 0; if (tall > 1.3) sfx.step(surfaceUnder(body.x, body.y, body.z), null, speed > 4.2 ? 1.5 : 1); }
}
const keysDown = new Set(), on = (...k) => (k.some((c) => keysDown.has(c)) ? 1 : 0);
const touch = phone || saved.touch ? { on: {}, stick: null, look: null, ids: {} } : null; let mouse = false, aimHeld = false, click = false;

function updateFlat(dt) {
  const play = mode === 'flat' && !dead && !results && !crew.length && !news; let ix = 0, iy = 0;
  if (play) { ix = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'); iy = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'); if (touch?.stick) { ix = touch.stick.dx; iy = touch.stick.dy; } }
  const crouch = play && on('ControlLeft', 'KeyC'), run = play && !crouch && ads < 0.3 && (on('ShiftLeft', 'ShiftRight') || touch?.stick && touch.stick.dy < -0.92) && iy < 0, l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  const want = crouch ? 1.12 : EYE; if (want < tall || headroom(body.x, body.z, body.y) > 1.75) tall += (want - tall) * (1 - Math.exp(-dt * 11)); ads += ((play && (aimHeld || touch?.on.aim) && !run && reloading <= 0 && Math.abs(near.dip) < 0.25 ? 1 : 0) - ads) * (1 - Math.exp(-dt * 13));
  const v = (run ? SPRINT : WALK) * (crouch ? 0.52 : 1) * lerp(1, 0.58, ads), c = Math.cos(yaw), s = Math.sin(yaw), tx = (ix * c + iy * s) * v, tz = (-ix * s + iy * c) * v, k = 1 - Math.exp(-dt * (fall.grounded ? 12 : 3)); updateFlat.vx = lerp(updateFlat.vx ?? 0, tx, k); updateFlat.vz = lerp(updateFlat.vz ?? 0, tz, k);
  if (mode === 'flat' && !dead) step(updateFlat.vx * dt, updateFlat.vz * dt, dt, play && (keysDown.has('Space') || touch?.on.jump));
  // Recoil lifts the view, then most of it settles back by itself.
  const settleK = 1 - Math.exp(-dt * 7); if (play) { const settled = punch * settleK; pitch = clamp(pitch + punch * (1 - Math.exp(-dt * 30)) * 0.28, -1.5, 1.5); punch -= settled; punchYaw -= punchYaw * settleK; } const bob = Math.sin(stride * 3.9) * Math.min(1, speed / 4) * (1 - ads * 0.8);
  rig.rotation.y = 0; rig.position.set(body.x, body.y, body.z); camera.position.set(0, tall + bob * 0.012, 0); camera.rotation.set(clamp(pitch + punch * 1.6, -1.55, 1.55), yaw + punchYaw, 0); rig.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const fov = lerp(run && speed > 4 ? 80 : 74, gun().zoom ?? 52, ads); shared.uNear.value = gun().near * ads; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, 1 - Math.exp(-dt * 12)); camera.updateProjectionMatrix(); }
  const eye = { p: camera.getWorldPosition(V()), q: camera.getWorldQuaternion(Q()) }, g = gun(), at = (x, y, z) => ({ p: V(x, y, z).applyQuaternion(eye.q).add(eye.p), q: eye.q.clone() });
  const sight = (g.sight ?? g.muzzle[1] + 0.026), sway = Math.sin(clockT * 1.7) * 0.0025, low = run && speed > 4 ? 1 : 0; updateFlat.low = lerp(updateFlat.low ?? 0, low, 1 - Math.exp(-dt * 10)); const lo = updateFlat.low, rt = reloading > 0 ? 1 - reloading / g.reload : 0, load = Math.min(1, rt * 7, (1 - rt) * 7) * (reloading > 0 ? 1 : 0), lean = load * load * (3 - 2 * load), drum = styleOf(g) === 'drum';
  // Close to a wall the gun is drawn in, then dipped, so it never goes through.
  const hx = lerp(0.15, 0, ads), hy = lerp(-0.17, -sight, ads), hz = lerp(-0.44, -g.hold, ads), away = mode === 'menu' ? { back: 0, dip: 0, side: 0 } : aside(eye.p, eye.q.toArray(), [hx, hy, hz], g.muzzle); for (const n in away) near[n] = lerp(near[n], away[n], 1 - Math.exp(-dt * (Math.abs(away[n]) > Math.abs(near[n]) ? 26 : 9))); const { back, dip, side } = near, dipped = Q().setFromAxisAngle(X, -dip), tuck = (h) => { h.p.add(V(-hx * 0.7 * side, drop(dip), back).applyQuaternion(eye.q)); h.q.multiply(dipped); return h; };
  let R = mode === 'menu' ? null : at(lerp(0.15, 0, ads) + bob * 0.006 - lo * 0.05 - lean * 0.035, lerp(-0.17, -sight, ads) - scoped() * 0.35 + sway + Math.abs(bob) * 0.004 - lo * 0.05 + lean * (g.support ? 0.05 : 0.075), hz); if (R) tuck(R); if (R && (lo > 0.01 || lean > 0.01)) R.q.multiply(Q().setFromEuler(new THREE.Euler(-lo * 0.5 + lean * (drum ? 0.75 : 0.5), lo * 0.6 + lean * 0.22, lean * (drum ? -0.15 : -0.55), 'YXZ')));
  if (play && R) { const fire = touch ? touch.on.fire : mouse; if (cooldown <= 0 && (g.auto ? fire || click : click)) { click = false; poseMe(dt, eye, tuck(at(hx, hy, hz)), null, 1); if (pull(eye, R, support(R, g), false)) fired = 1; } }
  finish(dt, eye, R, R && g.support ? (dip > -0.45 && dip < 0.9 ? support(R, g) : { p: V(-0.2, -0.62, 0.02).applyQuaternion(Q().setFromAxisAngle(UP, yaw)).add(eye.p), q: eye.q.clone() }) : null, kick); // a gun held right up or down is carried in one hand
}
const scoped = () => (mode === 'flat' && !third && gun().zoom ? clamp((ads - 0.8) / 0.18, 0, 1) : 0); // 1 once the eye is right behind the glass: the gun drops away and the screen shows the scope
const support = (R, g) => (g.support ? { p: V(...g.support).applyQuaternion(R.q).add(R.p), q: R.q.clone() } : null);

function updateVR(dt) {
  rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); camera.updateMatrixWorld(true);
  const { left, right } = hands, stick = (h) => (h ? [h.pad.axes[2] ?? h.pad.axes[0] ?? 0, h.pad.axes[3] ?? h.pad.axes[1] ?? 0] : [0, 0]), press = (h, i) => { const now = !!h?.pad.buttons[i]?.pressed, was = h && (h.was ??= [])[i]; if (h) h.was[i] = now; return now && !was; }, open = !!panelView, still = open || dead || results;
  const [tx] = stick(right), smooth = set.turn === 2; if (!open && smooth && Math.abs(tx) > 0.2) turn(-tx * 2.4 * dt); else if (Math.abs(tx) < 0.4) snapped = false; else if (!open && !smooth && !snapped && Math.abs(tx) > 0.7) { snapped = true; turn(-Math.sign(tx) * (set.turn ? Math.PI / 4 : Math.PI / 6)); }
  // Fit the body to the player once tracking has settled; lift people who play sitting down.
  const local = camera.getWorldPosition(V()).y - rig.position.y; settle += dt; if (settle > 1 && settle - dt <= 1) { if (local < 1.3) seated = EYE - local; else scale = clamp(local / EYE, 0.8, 1.2); } if (seated && local > 1.45) { seated = 0; scale = clamp(local / EYE, 0.8, 1.2); }
  tall = local + seated; const e = camera.getWorldPosition(V()), rx = e.x - body.x, rz = e.z - body.z; let [ix, iy] = stick(left), mag = Math.hypot(ix, iy), dx = 0, dz = 0;
  if (!still && mag > DEAD) { const f = camera.getWorldDirection(V()).setY(0).normalize(), sprint = left?.pad.buttons[3]?.pressed || updateVR.run; if (press(left, 3)) updateVR.run = true; const v = (Math.min(1, mag) - DEAD) / (1 - DEAD) * (sprint && iy < -0.5 ? SPRINT : WALK) * dt / mag; dx = (f.x * -iy - f.z * ix) * v; dz = (f.z * -iy + f.x * ix) * v; } else updateVR.run = false;
  if (!dead) { step(dx + rx, dz + rz, dt, !still && press(right, 4)); speed = Math.hypot(dx, dz) / (dt || 1); } rig.position.x += body.x - e.x; rig.position.z += body.z - e.z; if (dead) { rig.position.x = rig.position.x; } rig.position.y = body.y + seated; rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); camera.updateMatrixWorld(true);
  const eyes = renderer.xr.getCamera().cameras, mid = V(); for (const c of eyes) mid.add(V().setFromMatrixPosition(c.matrixWorld)); const eye = { p: eyes.length ? mid.divideScalar(eyes.length) : camera.getWorldPosition(mid), q: camera.getWorldQuaternion(Q()) };
  const hand = (h) => (h && h.ray.visible ? { p: (h.grip.visible ? h.grip : h.ray).getWorldPosition(V()), q: h.ray.getWorldQuaternion(Q()) } : null); let R = hand(right), L = hand(left); if (L) L.squeeze = left.pad.buttons[1]?.value ?? 0; const g = gun();
  // Second hand on a long gun: the barrel follows the line between the hands.
  if (R && L && g.support) { const want = V(...g.support).applyQuaternion(R.q).add(R.p), grip = (left.pad.buttons[1]?.value ?? 0) > 0.5; if (grip && (updateVR.two ? Math.abs(L.p.distanceTo(R.p) - V(...g.support).length()) < 0.28 : want.distanceTo(L.p) < 0.2)) { updateVR.two = true; const d = L.p.clone().sub(R.p).normalize(), base = V(...g.support).normalize().applyQuaternion(R.q); if (d.dot(base) > 0.5) R.q.premultiply(Q().setFromUnitVectors(base, d)); L = support(R, g); } else updateVR.two = false; }
  // The hands and the gun stop at walls even when the real hands go on, and slide back out smoothly.
  const hold = (h, tip, k) => { const o = h && !still ? stopAtWalls(eye.p, h.p, tip) : { x: 0, y: 0, z: 0 }, was = (updateVR[k] ??= V()), t = V(o.x, o.y, o.z); if (t.length() >= was.length()) was.copy(t); else was.lerp(t, 1 - Math.exp(-dt * 13)); if (h && !still && was.distanceToSquared(t) > 1e-8) { const a = h.p.clone().add(was), b = V(tip.x, tip.y, tip.z).add(was); if (!clear({ x: eye.p.x, y: eye.p.y - 0.16, z: eye.p.z }, a) || !clear(a, b)) was.copy(t); } if (h && was.lengthSq() > 1e-8) h.p.add(was); return t.length(); };
  if (R) { const push = hold(R, V(...g.muzzle).applyQuaternion(R.q).add(R.p), 'offR'); if (push > 0.02 && !updateVR.touching) buzz(0.25, 25, 'right'); updateVR.touching = push > 0.02; } if (updateVR.two) L = { ...support(R, g), squeeze: L?.squeeze }; else if (L) hold(L, L.p, 'offL');
  const load = reloading > 0 ? Math.sin(Math.PI * clamp(1 - reloading / g.reload, 0, 1)) : 0, trig = right?.pad.buttons[0]?.value ?? 0; ads = updateVR.two ? 0.6 : 0;
  if (press(left, 5)) (open ? closePanel() : openPanel('pause')); updateVR.board = !!left?.pad.buttons[4]?.pressed;
  if (open) pointer(right, trig);
  else if (!still && R) {
    if (press(right, 5) || (V(0, 0, -1).applyQuaternion(R.q).y < -0.86 && ammo < g.mag)) reload();
    if (trig > 0.55 && (g.auto || !updateVR.held) && cooldown <= 0) { poseMe(dt, eye, R, L, trig); if (pull(eye, R, L, true)) fired = 1; updateVR.held = true; } if (trig < 0.35) updateVR.held = false;
  }
  if (R && load) R.q.multiply(Q().setFromEuler(new THREE.Euler(load * 0.2, 0, load * 0.35))); finish(dt, eye, R, L, trig);
}
function turn(a) { const e = camera.getWorldPosition(V()); rig.position.sub(e).applyAxisAngle(UP, a).add(e); rig.rotation.y += a; rig.updateMatrixWorld(true); renderer.xr.updateCamera(camera); camera.updateMatrixWorld(true); }

function poseMe(dt, eye, R, L, trigger) { poseOn(me, body.y, dt, eye, { R, L }, scale, 0, trigger); }
let grip = null;
function aimAt(o, f) { let far = castWorld(o, f, 60)?.t ?? 60; for (const p of people.all.values()) if (p.a && p.now) far = castBody(o, f, p.now, far)?.t ?? far; return far; }
function finish(dt, eye, R, L, trigger) {
  const now = performance.now(); if (mode !== 'menu' && !dead && id && life && !news && (fired || now >= nextSend)) { const p = pose(eye, R, L); if (!fired) net.send(p); nextSend = now + 45; } fired = null; if (dead) return;
  if (mode === 'menu') { atEase(me, set.who, STAGE, dt, clockT, viewCam.position); return; }
  const g = gun(), big = g.support ? 0.6 : 1, jolt = (h) => h && { p: h.p.clone().add(V(0, 0.012 * kick * big, 0.034 * kick).applyQuaternion(R.q)), q: h.q.clone().multiply(Q().setFromAxisAngle(X, kick * 0.15 * big)), squeeze: h.squeeze }, load = reloading > 0 && mode === 'flat' && R ? 1 - reloading / g.reload : null, held = { R: jolt(R), L: g.support && L && !(renderer.xr.isPresenting && !updateVR.two) ? jolt(L) : L };
  if (load !== null) held.L = freeHand(me, held.R, load, g.support ? null : V(-0.24, -0.7, 0.02).applyQuaternion(eye.q).add(eye.p), loads(g));
  grip = held.R; poseOn(me, body.y, dt, eye, held, scale, kick, trigger); const work = reloading > 0 ? 1 - reloading / g.reload : null; workGun(me, work, loads(g)); if (renderer.xr.isPresenting && R && !panelView && !results && !(reloading > 0)) { const o = muzzleOf(me, set.who), f = V(0, 0, -1).applyQuaternion(R.q), w = aimAt(o, f), at = o.clone().addScaledVector(f, w - 0.02); laser.position.copy(at); laser.quaternion.copy(eye.q); laser.scale.setScalar(clamp(0.0034 * at.distanceTo(eye.p), 0.004, 0.06)); laser.visible = w > 0.5; }
  if (world.flip.visible && twin) { poseOn(twin, body.y, dt, eye, held, scale, kick, trigger); workGun(twin, work, loads(g)); }
}

// ---- Screens ------------------------------------------------------------------------------------------------------------
const ui = new UI(act); let sheet = null, edit = null, online = false, controls = false, busy = null, copied = 0, showBoard = false, vrOK = false, lostNote = '';
const SPEEDS = { pistol: 'Pistol', heavy: 'Heavy pistol', revolver: 'Revolver', smg: 'SMG', shotgun: 'Shotgun', rifle: 'Rifle' };
function gunCard() { const g = gun(), hit = Math.round(g.damage * g.pellets), rate = Math.round(60 / g.gap); return { name: g.name, type: SPEEDS[g.sound] ?? g.type, bars: [['Damage', clamp(hit / 110, 0.05, 1), g.pellets > 1 ? g.damage + ' x ' + g.pellets : String(hit)], ['Rate', clamp(rate / 950, 0.05, 1), String(rate)], ['Magazine', clamp(g.mag / 40, 0.05, 1), String(g.mag)], ['Reach', clamp(g.range / 60, 0.05, 1), g.range + ' m']] }; }
const rows = () => (match?.players ?? []).slice().sort((a, b) => b.score - a.score || a.deaths - b.deaths).map((p) => ({ name: p.id === id && !set.name ? 'YOU' : p.name, who: LOOKS[p.id === id ? set.who : p.pose?.who ?? people.all.get(p.id)?.who]?.name ?? '', score: p.score, deaths: p.deaths, me: p.id === id }));
const menuState = (panel) => ({ panel, since, pic: (i, f) => photos.get(ids[i], f), mode: set.mode, map: PLACES.indexOf(set.map), maps: PLACES.map((k) => MAPS[k]?.name ?? 'Random'), who: ids.indexOf(set.who), names: ids.map((k) => LOOKS[k].name), fits: LOOKS[set.who].fits.map((f) => f.name), fit: set.fit, gun: gunCard(), bots: set.bots, skill: set.skill, skills: SKILLS.map((s) => s.name), name: set.name, room: set.room, vrOK, onlineOK: online, onlineNote: lostNote || 'Playing with friends needs the hosted version of the game. This page can only run solo matches.', busy, copied: copied > 0, controls, edit, touch: phone });
const pauseState = (panel) => ({ panel, solo: net.kind !== 'online', room: set.room || 'PUBLIC', volume: set.volume, sens: set.sens, turn: TURNS[set.turn], blood: set.blood, rows: rows(), controls, edit, touch: phone });
function winner() { const top = (match?.players ?? []).slice().sort((a, b) => b.score - a.score || a.deaths - b.deaths)[0], p = people.all.get(top?.id); return !top || top.id === id ? [set.who, set.fit] : [top.pose?.who ?? p?.who ?? set.who, top.pose?.fit ?? p?.fit ?? 0]; }
const finalState = () => { const all = rows(), w = winner(); return { nextMap: MAPS[results?.next?.id]?.name ?? '', since, rows: all, won: all[0]?.me, win: [Math.max(0, ids.indexOf(w[0])), w[1]], pic: (i, f) => photos.get(ids[i], f), panel: renderer.xr.isPresenting }; };
function hudState() {
  const all = match?.players ?? [], mine = all.find((p) => p.id === id), best = all.filter((p) => p.id !== id).sort((a, b) => b.score - a.score)[0], left = Math.ceil((match?.left ?? RULES.minutes * 60000) / 1000), g = gun(), f = camera.getWorldDirection(V()), look = Math.atan2(f.x, f.z);
  return { hp, dead, shield, ammo, mag: g.mag, gunName: g.name, reload: reloading > 0 ? 1 - reloading / g.reload : 0, clock: Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), hurry: left < 30, score: mine?.score ?? 0, lead: best?.score ?? 0, leadName: best?.name ?? '', limit: RULES.limit, feed, marker, banner, notice, board: showBoard, rows: showBoard ? rows() : [], spread: clamp((tall < 1.3 ? 0.4 : 0.7) + speed * 0.13 + heat * 0.8 + (fall.grounded ? 0 : 1), 0, 3), ads, scope: dead ? 0 : scoped(), now: clockT, touch, third2: false, hurts: hurts.map((h) => ({ t: h.t, angle: look - h.a })) };
}
function drawScreen() {
  const r = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; if (overlay.width !== Math.round(w * r) || overlay.height !== Math.round(h * r)) { overlay.width = Math.round(w * r); overlay.height = Math.round(h * r); }
  pen.setTransform(r, 0, 0, r, 0, 0); pen.clearRect(0, 0, w, h); ui.begin(pen, w, h); ui.t = clockT;
  if (mode === 'menu') ui.menu(menuState(false)); else if (sheet === 'menu') { ui.menu({ ...menuState(false), busy: 'Back to the match', vrOK: false }); } else if (sheet === 'pause') ui.pause(pauseState(false)); else if (results) ui.results({ ...finalState(), next: Math.ceil((match?.left ?? 0) / 1000) }); else ui.hud(hudState());
  overlay.classList.toggle('point', !!ui.hot);
}
function act(what, v) {
  if (what === 'hover') { sfx.play('ui', { gain: 0.16, ui: true, wet: 0 }); return; } if (what === 'none') return; if (v === undefined) sfx.play('ui', { gain: 0.4, ui: true, wet: 0 }); const [a, b] = what.split(/-(.*)/);
  const cycle = (n, d, max) => (n + d + max) % max;
  if (what === 'volume') { set.volume = v; if (sfx.master) sfx.master.gain.value = v; sfx.volume = v; keep(); return; } if (what === 'sens') { set.sens = v; keep(); return; }
  if (what === 'play') return sheet || panelView ? (sheet = null, panelView ? closePanel() : resume()) : start('flat'); if (what === 'vr') return enterVR(); if (what === 'controls') { controls = !controls; return; } if (what === 'close') return panelView ? openPanel('pause') : (sheet = null);
  if (what === 'resume') return panelView ? closePanel() : resume(); if (what === 'change') { panelView ? openPanel('menu') : (sheet = 'menu'); return; } if (what === 'leave') { if (renderer.xr.isPresenting) renderer.xr.getSession().end(); leave(); return; }
  if (a === 'mode') { set.mode = b; lostNote = ''; } else if (a === 'who') { wear(b === '-' || b === '+' ? ids[cycle(ids.indexOf(set.who), b === '+' ? 1 : -1, ids.length)] : ids[+b], 0); } else if (a === 'fit') wear(set.who, +b);
  else if (what === 'random') { let k; do k = ids[Math.floor(Math.random() * ids.length)]; while (k === set.who && ids.length > 1); wear(k, Math.floor(Math.random() * LOOKS[k].fits.length)); } else if (a === 'blood' && BLOOD.includes(b)) { set.blood = b; blood.set(b); } else if (a === 'skill' && /^\d$/.test(b)) set.skill = +b; else if (a === 'map') { set.map = b === '+' || b === '-' ? PLACES[cycle(PLACES.indexOf(set.map), b === '+' ? 1 : -1, PLACES.length)] : PLACES[+b] ?? 'random'; } else if (what === 'bots+' || what === 'bots-') set.bots = clamp(set.bots + (what.endsWith('+') ? 1 : -1), 0, 5); else if (what === 'skill+' || what === 'skill-') set.skill = cycle(set.skill, what.endsWith('+') ? 1 : -1, 3); else if (what === 'turn+' || what === 'turn-') set.turn = cycle(set.turn, what.endsWith('+') ? 1 : -1, 3); else if (what === 'who+' || what === 'who-') wear(ids[cycle(ids.indexOf(set.who), what.endsWith('+') ? 1 : -1, ids.length)], 0);
  else if (what === 'edit-name' || what === 'edit-room') edit = b; else if (what === 'edit-done') edit = null; else if (a === 'key') type(b); else if (what === 'new-room') { set.room = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); } else if (what === 'copy') { const u = new URL(location.href); u.search = ''; u.hash = ''; if (set.room) u.searchParams.set('room', set.room); navigator.clipboard?.writeText(u.href).then(() => { copied = 2; }, () => say('Could not copy. The room code is ' + (set.room || 'PUBLIC'))); }
  keep();
}
function type(c) { if (!edit) return; const max = edit === 'room' ? 8 : 12; if (c === 'back') set[edit] = set[edit].slice(0, -1); else if (/^[A-Z0-9]$/.test(c) && set[edit].length < max) set[edit] += c; if (edit === 'name' && net.kind) net.send({ name: set.name }); keep(); }
function wear(who, fit) { if (who === set.who && fit === set.fit) return; const newGun = who !== set.who; set.who = who; set.fit = fit; if (staged() || panelView) since = since > 0.7 ? 0 : 0.3; /* fast picking never strobes */ if (!dead) dress(); if (newGun) { ammo = gun().mag; reloading = 0; sfx.play('raise', { gain: 0.6, wet: 0.1 }); } keep(); }

// ---- Starting, pausing and leaving ----------------------------------------------------------------------------------------
function start(m) {
  sfx.volume = set.volume; sfx.wake(); mode = m; sheet = null; controls = false; edit = null; lostNote = ''; third = false; people.clear(); feed = []; banner = null; marker = null; dead = null; results = null; life = 0; id = 0; punch = heat = kick = 0; const o = { bots: set.bots, skill: set.skill, name: set.name, vr: m === 'vr', map: set.map, first: (set.map === 'random' || world.map.id === set.map) && fresh ? world.map.wire : null }; fresh = false; news = null;
  if (set.mode === 'online' && online) { net.online({ ...o, room: set.room || 'PUBLIC' }); say('Joining room ' + (set.room || 'PUBLIC'), 3); } else net.solo({ ...o, bots: Math.max(1, set.bots) }); gather = !net.match; crew = net.match ? unbuilt([...net.match.players.values()].filter((p) => p.bot).map((p) => [p.who, p.fit])) : []; setTimeout(() => sfx.play('begin', { gain: 0.7 }), 350); if (m === 'flat' && !touch) lock();
}
const unbuilt = (list) => list.filter(([k, f], i) => LOOKS[k] && !built.has(k + ':' + f) && list.findIndex((x) => x[0] === k && x[1] === f) === i);
const lock = () => { overlay.focus(); overlay.requestPointerLock?.()?.catch?.(() => {}); };
function leave(note = '') { net.leave(); news = null; vfx.clear(); blood.clear(); crew = []; people.clear(); mode = 'menu'; sheet = null; panelView = null; results = null; dead = null; match = null; showBoard = false; lostNote = note; id = life = 0; keysDown.clear(); mouse = aimHeld = click = false; if (document.pointerLockElement) document.exitPointerLock(); if (!me || !me.holder.visible) dress(); lobby(); }
function pause() { if (mode === 'flat' && !sheet) { sheet = 'pause'; keysDown.clear(); mouse = aimHeld = click = false; if (document.pointerLockElement) document.exitPointerLock(); } }
function resume() { sheet = null; controls = false; if (mode === 'flat' && !touch) lock(); }
function lobby() { rig.rotation.set(0, 0, 0); tall = EYE; scale = 1; seated = 0; ads = 0; camera.fov = 74; camera.updateProjectionMatrix(); place(STAGE.x, STAGE.y, STAGE.z, STAGE.yaw); if (me) { me.yaw = null; me.holder.visible = true; } since = 0.42; }

async function enterVR() {
  sfx.wake(); try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }); settle = 0; seated = 0; scale = 1; yaw = pitch = 0; tall = EYE;
    session.addEventListener('end', () => { rig.rotation.y = 0; if (mode !== 'menu') leave(); lobby(); setTimeout(resize); }); await renderer.xr.setSession(session); renderer.xr.setFoveation(1); session.updateTargetFrameRate?.(session.supportedFrameRates?.includes(90) ? 90 : 72)?.catch?.(() => {}); start('vr');
  } catch (e) { say('Could not start VR: ' + e.message, 6); lostNote = 'Could not start VR: ' + e.message; }
}
for (let i = 0; i < 2; i++) { const ray = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i); rig.add(ray, grip); ray.addEventListener('connected', ({ data }) => { if (data.gamepad && data.handedness !== 'none') hands[data.handedness] = { ray, grip, pad: data.gamepad }; }); ray.addEventListener('disconnected', () => { for (const k in hands) if (hands[k].ray === ray) delete hands[k]; }); }

// Screens inside the headset: a board you point at, a strip low in view, and a marker where the bullet landed.
const plate = (w, h, W, H, o = {}) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...o })); m.renderOrder = 100; m.visible = false; return { m, c, g: c.getContext('2d'), t }; };
const board = plate(1.75, 1.094, 1920, 1200), strip = plate(0.8, 0.125, 1024, 160), sign = plate(0.72, 0.18, 1024, 256), tag = plate(0.1, 0.05, 256, 128), veil = plate(2.6, 2.6, 256, 256), cross = plate(1, 1, 128, 128), spot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 8), new THREE.MeshBasicMaterial({ color: 0xd43b2a, depthTest: false, toneMapped: false })), beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 1, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe7e0cd, transparent: true, opacity: 0.5, depthTest: false, toneMapped: false }));
const laser = new THREE.Mesh(new THREE.CircleGeometry(1, 16), new THREE.MeshBasicMaterial({ color: 0xff3a26, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); laser.visible = false; // in a headset a small red dot shows where the barrel points
scene.add(board.m, cross.m, spot, beam, laser); spot.renderOrder = 102; beam.renderOrder = 101; spot.visible = beam.visible = false; strip.m.position.set(-0.04, -0.47, -1); strip.m.rotation.x = -0.4; sign.m.position.set(0, 0.27, -1.1); sign.m.rotation.x = 0.2; veil.m.position.set(0, 0, -0.9); veil.m.renderOrder = 98; camera.add(strip.m, sign.m, veil.m); scene.add(tag.m);
const drawn = new Map(); function redraw(p, w, h, key, fn) { if (drawn.get(p) === key) return; drawn.set(p, key); ui.g = p.g; ui.w = w; ui.h = h; fn(); p.t.needsUpdate = true; }
function openPanel(kind) { const fresh = !panelView; panelView = kind; controls = false; if (fresh) { const e = camera.getWorldPosition(V()), f = camera.getWorldDirection(V()).setY(0).normalize(); board.m.position.copy(e).addScaledVector(f, 1.55).add(V(0, -0.05, 0)); board.m.rotation.set(0, Math.atan2(-f.x, -f.z), 0); } }
function closePanel() { panelView = null; ui.hot = null; controls = false; edit = null; updateVR.held = true; }
function vrPanelIfOpen() { if (panelView) { const k = panelView; panelView = null; openPanel(k); } }
function pointer(h, trig) {
  beam.visible = spot.visible = false; if (!h?.ray.visible) return; const o = h.ray.getWorldPosition(V()), d = V(0, 0, -1).applyQuaternion(h.ray.getWorldQuaternion(Q())), n = V(0, 0, 1).applyQuaternion(board.m.quaternion), t = board.m.position.clone().sub(o).dot(n) / d.dot(n); if (!(t > 0 && t < 6)) return;
  const p = o.clone().addScaledVector(d, t), l = board.m.worldToLocal(p.clone()), x = (l.x / 1.75 + 0.5) * 1280, y = (0.5 - l.y / 1.094) * 800; if (ui.move(x, y)) buzz(0.12, 12); beam.visible = spot.visible = true; spot.position.copy(p); beam.position.copy(o).lerp(p, 0.5); beam.quaternion.setFromUnitVectors(V(0, 0, 1), d); beam.scale.set(1, 1, t);
  if (trig > 0.55 && !pointer.held) { pointer.held = true; ui.press(x, y); } if (trig < 0.35 && pointer.held) { pointer.held = false; ui.release(x, y); }
}
function vrScreens() {
  const vr = renderer.xr.isPresenting, open = vr && (panelView || results || updateVR.board); board.m.visible = !!open; if (!vr || !panelView) beam.visible = spot.visible = false;
  if (open) { if (!panelView && !vrScreens.was) { const k = panelView; panelView = null; openPanel('x'); panelView = k; } const g = board.g; g.setTransform(1.5, 0, 0, 1.5, 0, 0); g.clearRect(0, 0, 1280, 800); g.fillStyle = 'rgba(6,7,8,.97)'; g.fillRect(0, 0, 1280, 800); ui.begin(g, 1280, 800); ui.t = clockT; if (panelView === 'menu') ui.menu({ ...menuState(true), busy: 'Back to the match' }); else if (panelView === 'pause') ui.pause(pauseState(true)); else if (results) ui.results({ ...finalState(), next: Math.ceil((match?.left ?? 0) / 1000) }); else ui.board({ rows: rows() }, 230, 90, 820, 1.4); board.t.needsUpdate = true; } vrScreens.was = open;
  const seen = vr && !panelView && !results; strip.m.visible = seen && !dead; sign.m.visible = false; tag.m.visible = seen && !dead && !!grip;
  if (seen) { // health and time rest near the lower edge, news sits above the fight, and the ammo count rides beside the gun
    const h = hudState(), b = banner && banner.t < 1.7 ? banner : null; sign.m.visible = !!(dead || b || notice);
    if (strip.m.visible) redraw(strip, 1024, 160, [h.hp, h.shield, h.clock, h.score, h.lead].join(), () => ui.strip(h)); if (sign.m.visible) redraw(sign, 1024, 256, [dead && Math.ceil(dead.wait - dead.t), b?.title, b?.sub, notice].join(), () => ui.news(h));
    if (tag.m.visible) { redraw(tag, 256, 128, [h.ammo, h.mag, Math.round(h.reload * 16)].join(), () => ui.tag(h)); tag.m.position.set(-0.1, gun().support ? 0.1 : 0.075, gun().support ? -0.06 : 0).applyQuaternion(grip.q).add(grip.p); tag.m.quaternion.copy(camera.getWorldQuaternion(Q())); }
  }
  const hurt = vr && (hurts.length || hp < 45 || dead); if (hurt || veil.m.visible) { veil.m.visible = !!hurt; const g = veil.g; g.clearRect(0, 0, 256, 256); const a = dead ? 0.75 : clamp((45 - hp) / 45, 0, 1) * 0.6, r = g.createRadialGradient(128, 128, dead ? 10 : 58, 128, 128, 128); r.addColorStop(0, dead ? 'rgba(8,9,9,.45)' : 'rgba(120,10,4,0)'); r.addColorStop(1, dead ? 'rgba(8,9,9,.92)' : `rgba(120,10,4,${a})`); g.fillStyle = r; g.fillRect(0, 0, 256, 256); const f = camera.getWorldDirection(V()), look = Math.atan2(f.x, f.z); for (const h of hurts) { g.save(); g.translate(128, 128); g.rotate(look - h.a); g.strokeStyle = `rgba(222,48,32,${1 - h.t / 0.9})`; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 44, -Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4); g.stroke(); g.restore(); } veil.t.needsUpdate = true; }
  cross.m.visible = vr && !!marker; if (cross.m.visible) { cross.g.clearRect(0, 0, 128, 128); ui.g = cross.g; ui.marker(64, 64, marker, 1); cross.t.needsUpdate = true; const e = camera.getWorldPosition(V()), d = e.distanceTo(marker.at); cross.m.position.copy(marker.at); cross.m.quaternion.copy(camera.getWorldQuaternion(Q())); cross.m.scale.setScalar(0.11 * d); }
}

// ---- Every frame ---------------------------------------------------------------------------------------------------------------
const timer = new THREE.Timer();
// Slow machines get a softer picture and simpler far-off people instead of a low frame rate.
const LEVELS = [{ px: 1, near: 6, count: 2 }, { px: 0.85, near: 4.5, count: 1 }, { px: 0.7, near: 3, count: 1 }, { px: 0.5, near: 2.2, count: 1, plain: true }], pace = { level: clamp(saved.level ?? 0, 0, 3), t: 0, n: 0, wait: 3 }, sharp = renderer.getPixelRatio();
function applyLevel() { const l = LEVELS[pace.level]; if (!renderer.xr.isPresenting) { renderer.setPixelRatio(sharp * l.px); } renderer.shadowMap.enabled = !l.plain; set.level = pace.level; keep(); }
function watchPace(dt) {
  if (document.hidden || dt > 0.4) { pace.t = pace.n = 0; pace.wait = 2; return; } if ((pace.wait -= dt) > 0) return; pace.t += dt; pace.n++; if (pace.t < 2.5) return;
  const fps = pace.n / pace.t; pace.t = pace.n = 0; const want = renderer.xr.isPresenting ? 60 : 40; if (fps < want && pace.level < 3) { pace.level++; pace.wait = 1.5; applyLevel(); } else if (fps > 58 && pace.level && !pace.fixed && (pace.good = (pace.good ?? 0) + 1) > 6) { pace.fixed = true; pace.level--; pace.wait = 1.5; applyLevel(); } else if (fps <= 58) pace.good = 0;
}
function frame(time) {
  timer.update(time); watchPace(timer.getDelta()); const dt = clamp(timer.getDelta(), 0, 0.05); clockT += dt; shared.uNear.value = 0; const vr = renderer.xr.isPresenting; paused = net.kind === 'solo' && (!!sheet || !!panelView || crew.length > 0 || !!news);
  if (news && mode !== 'menu') { notice = 'Loading the map'; noticeT = 0.3; } else if (mode === 'menu') nextUp();
  if (crew.length) { if (crew.seen) build(...crew.shift()); crew.seen = true; if (!crew.length) notice = ''; else { notice = 'Getting everyone ready'; noticeT = 1; } } else if (mode === 'menu') { if ((quiet += dt) > 0.7) { quiet = 0; rehearse(); } } else if (results && !phone && (quiet += dt) > 0.9) { quiet = 0; const [k] = unbuilt(ids.map((i) => [i, 0])); if (k) build(...k); } else if (panelView === 'menu' || sheet === 'menu') { if ((quiet += dt) > 0.4) { quiet = 0; built.add(set.who + ':' + set.fit); snapHere(); } }
  net.step(dt, paused); const live = paused ? 0 : dt; cooldown -= live; kick = Math.max(0, kick - live * 9); heat = Math.max(0, heat - live * 1.7); shake = Math.max(0, shake - dt * 3); copied -= dt; if ((noticeT -= dt) < 0) notice = '';
  if (reloading > 0 && (reloading -= live) <= 0) { reloading = 0; ammo = gun().mag; } if (marker && (marker.t += dt) > 0.6) marker = null; if (banner) banner.t += dt; feed = feed.filter((f) => (f.t += dt) < 6); hurts = hurts.filter((h) => (h.t += dt) < 0.9); if (dead) dead.t += live;
  laser.visible = false; if (vr) updateVR(dt); else updateFlat(live || (mode === 'menu' ? dt : 0)); click = false;
  people.budget = vr || phone ? { near: pace.level ? 2 : 3, count: 1 } : LEVELS[pace.level]; people.update(live, net.now - net.delay, camera.getWorldPosition(V())); vfx.update(live); blood.update(live, [me, ...[...people.all.values()].map((p) => p.a), ...people.bodies.map((b) => b.a)], people.bodies, camera.getWorldPosition(V())); since += dt; standIn(dt);
  let view = camera; const eye = camera.getWorldPosition(V());
  if (!vr) {
    if (staged()) { view = viewCam; menuCamera(); }
    else if (dead) { view = viewCam; const at = people.bodies.at(-1)?.doll.p.chest ?? dead.at, k = 1 - Math.exp(-dead.t * 2.5), back = dead.from.clone().setY(0).normalize().multiplyScalar(-1), a = Math.sin(dead.t * 0.25) * 0.5; const want = at.clone().add(back.applyAxisAngle(UP, 0.5 + a).multiplyScalar(0.6 + 2.1 * k)).add(V(0, 0.9 + 0.7 * k, 0)), d = want.clone().sub(at), L = d.length(); d.divideScalar(L); const w = castWorld({ x: at.x, y: at.y + 0.15, z: at.z }, d, L); viewCam.position.copy(at).addScaledVector(d, w ? Math.max(0.3, w.t - 0.2) : L); viewCam.lookAt(at); viewCam.clearViewOffset(); viewCam.zoom = 1; if (viewCam.fov !== 62) { viewCam.fov = 62; } viewCam.updateProjectionMatrix(); }
    else if (third) { view = viewCam; viewCam.clearViewOffset(); viewCam.zoom = 1; viewCam.fov = camera.fov; const o = V(0.5, 0.12, 2.1).applyQuaternion(camera.quaternion), L = o.length(), w = castWorld(eye, o.clone().divideScalar(L), L + 0.2); viewCam.position.copy(eye).addScaledVector(o.divideScalar(L), Math.min(L, (w?.t ?? 99) - 0.2)); viewCam.quaternion.copy(camera.quaternion); viewCam.updateProjectionMatrix(); }
    else if (shake > 0.01) { camera.rotation.z = Math.sin(clockT * 47) * shake * 0.006; camera.rotation.x += Math.sin(clockT * 61) * shake * 0.004; camera.updateMatrixWorld(true); }
  }
  me?.face(view !== camera); view.updateMatrixWorld(); const from = view.getWorldPosition(V()); ground([me, model, ...[...people.all.values()].map((p) => p.a)], people.bodies.map((b) => b.a), from); world.update(clockT, from, staged() ? STAGE : { x: body.x, y: body.y, z: body.z }); if (staged() && !vr) { lightStage(1); haze(scene, true); frame.lit = lit.stage = true; } else if (frame.lit) { frame.lit = lit.stage = false; lightStage(0); haze(scene, false); shared.uFlashC.value.forEach((v) => v.set(0, 0, 0)); }
  sfx.update(dt, from, view.getWorldDirection(V()), V(0, 1, 0).applyQuaternion(view.getWorldQuaternion(Q())), !!dead); if (vr || board.m.visible || strip.m.visible) vrScreens(); if (!vr) { board.m.visible = strip.m.visible = sign.m.visible = tag.m.visible = veil.m.visible = cross.m.visible = false; drawScreen(); }
  renderer.render(scene, view);
}
function menuCamera() { // thigh-up portrait framing that drifts a little and settles back after each change
  const w = innerWidth, h = innerHeight, tallScreen = h > w * 1.05, k = Math.exp(-since * 4), a = STAGE.yaw + Math.sin(clockT / 5) * 0.05 + 0.1 + k * 0.07, D = (tallScreen ? 4.9 : 3.05) - k * 0.22, aim = tallScreen ? 1.02 : 1.19; viewCam.fov = 30; viewCam.zoom = 1;
  viewCam.setViewOffset(w, h, tallScreen ? 0 : w * (podium() ? 0.27 : -0.17), tallScreen ? h * 0.06 : 0, w, h); viewCam.position.set(STAGE.x - Math.sin(a) * D, STAGE.y + 1.3 + Math.sin(clockT / 7) * 0.01, STAGE.z - Math.cos(a) * D); viewCam.lookAt(STAGE.x, STAGE.y + aim, STAGE.z); viewCam.updateProjectionMatrix();
}
function resize() { if (renderer.xr.isPresenting) return; renderer.setSize(innerWidth, innerHeight); for (const c of [camera, viewCam]) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } }
addEventListener('resize', resize); resize();

// ---- Mouse, keys and thumbs --------------------------------------------------------------------------------------------------------
const covered = () => mode === 'menu' || !!sheet, spin = (dx, dy, k = 1) => { const s = (0.0007 + set.sens * 0.0035) * lerp(1, 0.55 * ((gun().zoom ?? 52) / 52), ads) * k; yaw -= dx * s; pitch = clamp(pitch - dy * s, -1.45, 1.45); };
overlay.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' && !covered()) return thumbMove(e); if (covered()) ui.move(e.clientX, e.clientY); });
addEventListener('mousemove', (e) => { if (document.pointerLockElement && mode === 'flat' && !dead) spin(e.movementX, e.movementY); });
overlay.addEventListener('pointerdown', (e) => {
  sfx.wake(); if (covered()) { ui.move(e.clientX, e.clientY); ui.press(e.clientX, e.clientY); return; } if (e.pointerType === 'touch') return thumbDown(e);
  if (!document.pointerLockElement) { lock(); return; } if (e.button === 0) { mouse = true; click = true; } if (e.button === 2) aimHeld = true;
});
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' && touch) thumbUp(e); if (covered()) ui.release(e.clientX, e.clientY); if (e.button === 0) mouse = false; if (e.button === 2) aimHeld = false; });
addEventListener('pointercancel', (e) => { if (touch) thumbUp(e); }); addEventListener('contextmenu', (e) => e.preventDefault());
function thumbDown(e) { if (!touch) return; const b = Object.entries(touch.buttons ?? {}).find(([, [x, y, r]]) => Math.hypot(e.clientX - x, e.clientY - y) < r * 1.25); if (b) { const k = b[0]; if (k === 'pause') return pause(); if (k === 'reload') return reload(); if (k === 'aim') { touch.on.aim = !touch.on.aim; return; } touch.on[k] = true; if (k === 'fire') click = true; touch.ids[e.pointerId] = { k, x: e.clientX, y: e.clientY }; } else if (e.clientX < innerWidth * 0.42) { touch.stick = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; touch.ids[e.pointerId] = { k: 'stick' }; } else touch.ids[e.pointerId] = { k: 'look', x: e.clientX, y: e.clientY }; }
function thumbMove(e) { const t = touch?.ids[e.pointerId]; if (!t) return; if (t.k === 'stick') { let dx = (e.clientX - touch.stick.x) / 52, dy = (e.clientY - touch.stick.y) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } touch.stick.dx = dx; touch.stick.dy = dy; } else { spin(e.clientX - t.x, e.clientY - t.y, 2.4); t.x = e.clientX; t.y = e.clientY; } }
function thumbUp(e) { const t = touch.ids[e.pointerId]; if (!t) return; delete touch.ids[e.pointerId]; if (t.k === 'stick') touch.stick = null; else if (t.k !== 'look') touch.on[t.k] = false; }
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'flat' && !sheet) pause(); });
addEventListener('keydown', (e) => {
  if (edit) { if (e.code === 'Backspace') type('back'); else if (e.code === 'Enter' || e.code === 'Escape') edit = null; else if (/^[a-z0-9]$/i.test(e.key ?? '')) type(e.key.toUpperCase()); e.preventDefault?.(); return; }
  if (mode === 'menu') { if (e.code === 'Enter' && !e.repeat) start('flat'); if (e.code === 'ArrowRight' || e.code === 'ArrowDown') act('who+'); if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') act('who-'); if (e.code === 'KeyR' && !e.repeat) act('random'); return; }
  if (mode !== 'flat') return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code) || e.ctrlKey) e.preventDefault?.(); if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) { sheet ? resume() : pause(); return; } if (sheet) return;
  keysDown.add(e.code); if (e.code === 'Tab') showBoard = true; if (!e.repeat && e.code === 'KeyR') reload(); if (!e.repeat && e.code === 'KeyV') third = !third;
});
addEventListener('keyup', (e) => { keysDown.delete(e.code); if (e.code === 'Tab') showBoard = false; }); addEventListener('blur', () => { keysDown.clear(); mouse = aimHeld = false; });

// ---- Ready ----------------------------------------------------------------------------------------------------------------------------
dress(); arrive(); lobby(); if (pace.level) applyLevel(); renderer.setAnimationLoop(frame); $('load').remove();
fetch(new URL('./rooms', location.href)).then((r) => r.json()).then((r) => { online = !!r.online; }).catch(() => {}).finally(() => { if (!online && set.mode === 'online' && !invited) set.mode = 'solo'; });
navigator.xr?.isSessionSupported('immersive-vr').then((ok) => { vrOK = ok; }).catch(() => {});
window.__game = { gunNow: gun, setOnline(v) { online = v; }, renderer, scene, camera, viewCam, rig, get world() { return world; }, get spare() { return spare; }, get held() { return news; }, travel, people, net, ui, sfx, vfx, get blood() { return blood; }, set, body, start, leave, act, reload, wear, get me() { return me; }, get mode() { return mode; }, get hp() { return hp; }, get ammo() { return ammo; }, get dead() { return dead; }, get results() { return results; }, get match() { return match; }, get id() { return id; }, get shots() { return shots; }, get marker() { return marker; }, get banner() { return banner; }, get hands() { return hands; }, get panel() { return panelView; }, get sheet() { return sheet; }, get touch() { return touch; }, look(y, p) { yaw = y; pitch = p; }, place, act2: (x, y) => { ui.move(x, y); ui.press(x, y); ui.release(x, y); } };
