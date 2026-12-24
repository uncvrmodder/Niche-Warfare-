import { WebSocketServer, WebSocket } from 'ws';
import { Ray, Vector3, Quaternion, Box3 } from './vendor/three.core.js';
import { LOOKS } from './src/looks.js';
import { HALF, CRATES, FIRE_GAP } from './src/arena.js';

const spawns = [[0, 7], [0, -7], [8, 0], [-8, 0]];
const cover = CRATES.map(([x,z,w,h]) => new Box3(
  new Vector3(x-w/2, 0, z-w/2), new Vector3(x+w/2, h, z+w/2)
));
const position = a => new Vector3().fromArray(a);
const rotation = a => new Quaternion().fromArray(a, 3).normalize();
const validPart = a => Array.isArray(a) && a.length === 7 && a.every(Number.isFinite)
  && Math.abs(Math.hypot(...a.slice(3)) - 1) < 0.02;

function validPose(p) {
  if (!p || !validPart(p.eye) || !Number.isFinite(p.scale) || p.scale < 0.8 || p.scale > 1.2 ||
      typeof p.who !== 'string' || !Object.hasOwn(LOOKS, p.who) ||
      !Number.isInteger(p.fit) || !LOOKS[p.who].fits[p.fit]) return false;
  const eye = position(p.eye);
  if (Math.max(Math.abs(eye.x), Math.abs(eye.z)) > HALF - 0.25 || eye.y < 0.2 || eye.y > 2.4 ||
      cover.some(box => box.containsPoint(new Vector3(eye.x, 0, eye.z)))) return false;
  return [p.R, p.L].every(a => a === null || (validPart(a) && position(a).distanceTo(eye) < 1.6));
}

function send(socket, data) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
}

function spawn(player, room, now) {
  const others = [...room].filter(p => p !== player);
  const distance = ([x,z]) => Math.min(...others.map(p => Math.hypot(x-p.x, z-p.z)));
  const [x,z] = [...spawns].sort((a,b) => distance(b) - distance(a))[0];
  Object.assign(player, { x, z, hp: 100, pose: null, life: player.life+1, shield: now+1800, moved: now });
  send(player.socket, { type:'spawn', id:player.id, x, z, life:player.life });
}

function fire(player, room, now) {
  const { eye, R } = player.pose;
  if (!R || now - player.fired < FIRE_GAP * 1000 - 10) return;
  player.fired = now;
  player.shield = 0;
  const aim = player.vr ? R : eye;
  const origin = position(aim);
  if (player.vr) origin.add(new Vector3(0,0.062,0).applyQuaternion(rotation(R)));
  const ray = new Ray(origin, new Vector3(0,0,-1).applyQuaternion(rotation(aim)));
  const start = new Vector3(0,0.062,-0.165).applyQuaternion(rotation(R)).add(position(R));
  // A tracked hand poking through a crate cannot shoot through it.
  const reach = new Ray(position(eye), origin.clone().sub(position(eye)).normalize());
  const reachLength = origin.distanceTo(reach.origin);
  let nearest = 35, victim = null;
  for (const box of cover) {
    if (player.vr && reachLength > 0) {
      const blocked = reach.intersectBox(box, new Vector3());
      if (blocked && blocked.distanceTo(reach.origin) <= reachLength) return;
    }
    const hit = ray.intersectBox(box, new Vector3());
    if (hit) nearest = Math.min(nearest, hit.distanceTo(origin));
  }
  for (const other of room) {
    if (other === player || !other.pose || other.shield > now) continue;
    const { x,z,pose } = other, r = 0.24 * pose.scale;
    const box = new Box3(new Vector3(x-r, 0, z-r), new Vector3(x+r, pose.eye[1]+0.12*pose.scale, z+r));
    const hit = ray.intersectBox(box, new Vector3());
    if (hit && hit.distanceTo(origin) < nearest) {
      nearest = hit.distanceTo(origin);
      victim = other;
    }
  }
  if (victim) victim.hp -= 25;
  const kill = victim?.hp === 0;
  const end = ray.at(nearest, new Vector3()).toArray();
  for (const p of room) send(p.socket, { type:'shot', id:player.id, start:start.toArray(), end, hit:victim?.id, kill });
  if (kill) {
    player.score++;
    spawn(victim, room, now);
  }
}

export function attach(server) {
  const rooms = new Map();
  const wss = new WebSocketServer({ server, path:'/play', maxPayload: 1024 });
  let next = 1;
  wss.on('connection', (socket, req) => {
    socket.on('error', () => socket.terminate());
    const params = new URLSearchParams(req.url.split('?')[1]);
    const code = params.get('room');
    if (!/^[A-Z0-9]{1,8}$/.test(code ?? '')) return socket.close(1008, 'Invalid room');
    const room = rooms.get(code) ?? new Set();
    if (room.size >= spawns.length) return socket.close(1008, 'Room full');
    rooms.set(code, room);
    const p = { socket, id:next++, vr:params.get('vr') === '1', score:0, life:0, fired:-Infinity };
    room.add(p);
    spawn(p, room, performance.now());
    socket.on('close', () => {
      room.delete(p);
      if (!room.size) rooms.delete(code);
    });
    let last = performance.now(), count = 0, since = last;
    socket.on('message', raw => {
      const now = performance.now();
      if (now-since >= 1000) { count = 0; since = now; }
      if (++count > 75) return socket.close(1008, 'Too many updates');
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg?.life !== p.life || !validPose(msg)) return;
      const { eye, R, L, scale, who, fit } = msg;
      const [x,,z] = eye;
      if (Math.hypot(x-p.x,z-p.z) > 0.35 + Math.min(now-p.moved, 1000)*0.006) {
        send(socket, { type:'correct', x:p.x, z:p.z });
        return;
      }
      last = now;
      Object.assign(p, { x, z, moved:now, pose:{ eye, R, L, scale, who, fit } });
      if (msg.fire === true) fire(p, room, now);
    });
    const idle = setInterval(() => {
      if (performance.now()-last > 30000) socket.terminate();
    }, 10000);
    socket.on('close', () => clearInterval(idle));
  });
  const tick = setInterval(() => {
    for (const room of rooms.values()) {
      const players = [...room].map(({id, pose, hp, score, life, shield}) =>
        ({ id, pose, hp, score, life, shield:shield > performance.now() }));
      const data = JSON.stringify({ type:'state', players });
      for (const {socket} of room) {
        if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 32768) socket.send(data);
      }
    }
  }, 50);
  wss.on('close', () => clearInterval(tick));
  return wss;
}
