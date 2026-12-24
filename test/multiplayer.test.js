import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { attach } from '../multiplayer.js';
import { gunFor } from '../src/weapons.js';
import { Match, TICK } from '../src/match.js';

async function arena(t) {
  const server = createServer(), wss = attach(server);
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => { for (const ws of wss.clients) ws.terminate(); wss.close(); server.close(); });
  const connect = (room = 'TEST') => {
    const socket = new WebSocket('ws://127.0.0.1:' + server.address().port + '/play?map=depot&room=' + room);
    const wait = (type, check = () => true) => new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Missing ' + type)), 5000);
      socket.on('message', function receive(raw) { const m = JSON.parse(raw); if (m.type === type && check(m)) { clearTimeout(timeout); socket.off('message', receive); resolve(m); } });
    });
    return { socket, wait, send: (m) => socket.send(JSON.stringify(m)) };
  };
  return { connect, match: (code) => wss.rooms.get(code) };
}
const pose = (x, z, o = {}) => ({ life: 1, who: 'nettspend', fit: 0, scale: 1, f: 0, eye: [x, 1.66, z, 0, 0, 0, 1], R: [x, 1.52, z - 0.4, 0, 0, 0, 1], L: null, ...o });
// Put a player somewhere without waiting for them to walk there.
const put = (m, id, x, z) => { const p = m.players.get(id); Object.assign(p, { x, z, y: 0, shield: 0, moved: performance.now() }); };

test('rooms isolate people, reject a fifth and free the place on exit', async (t) => {
  const { connect } = await arena(t), clients = [];
  for (let i = 0; i < 4; i++) { const c = connect(); await c.wait('spawn'); clients.push(c); }
  const other = connect('OTHER');
  assert.equal((await other.wait('state')).players.length, 1);
  assert.equal((await clients[0].wait('state')).players.length, 4);
  const [code, reason] = await once(connect().socket, 'close');
  assert.equal(code, 1008); assert.equal(String(reason), 'Room full');
  clients[1].socket.close(); await clients[0].wait('state', (m) => m.players.length === 3);
  await connect().wait('spawn');
});

test('damage, fire rate, kills, respawn and scores', async (t) => {
  const { connect, match } = await arena(t), a = connect(), A = await a.wait('spawn'), b = connect(), B = await b.wait('spawn'), m = match('TEST');
  b.send({ ...pose(0, 0), fit: 99 }); b.send({ ...pose(0, 0), eye: null }); // nonsense is ignored
  await delay(60); assert.equal(m.players.get(B.id).pose, null);
  put(m, A.id, 0.4, -2); put(m, B.id, 0.4, -6.4); a.send(pose(0.4, -2)); b.send(pose(0.4, -6.4));
  await a.wait('state', (s) => s.players.every((p) => p.pose && !p.shield));
  const gun = gunFor('nettspend'); let hp = 100, n = 0;
  const dead = b.wait('kill');
  while (hp > 0) {
    const shot = a.wait('shot'); a.send({ ...pose(0.4, -2), fire: true, n: ++n, wide: 0.25 }); a.send({ ...pose(0.4, -2), fire: true, n: 99 });
    const { hits } = await shot; assert.equal(hits[0][0], B.id); assert.equal(hits[0][2], 'head'); hp -= hits[0][1]; assert.equal(hits[0][3], Math.max(0, hp)); await delay(gun.gap * 1000 + 30);
  }
  const k = await dead; assert.equal(k.by, A.id); assert.equal(k.id, B.id); assert.ok(k.dir[2] < -0.9);
  const s = await a.wait('state', (q) => q.players.find((p) => p.id === B.id).dead);
  assert.equal(s.players.find((p) => p.id === A.id).score, 1); assert.equal(s.players.find((p) => p.id === B.id).deaths, 1);
  assert.equal((await b.wait('spawn')).life, 2);
  b.send(pose(0.4, -6.4)); await delay(60); assert.equal(m.players.get(B.id).pose, null, 'a pose from the last life is ignored');
});

test('cover stops bullets, walls stop people and impossible moves are corrected', async (t) => {
  const { connect, match } = await arena(t), a = connect(), A = await a.wait('spawn'), b = connect(), B = await b.wait('spawn'), m = match('TEST');
  put(m, A.id, 0, 0); a.send(pose(8.3, -3)); assert.equal((await a.wait('correct')).x, 0);
  put(m, A.id, -6, 6.4); put(m, B.id, -6, 2.6); a.send(pose(-6, 6.4)); b.send(pose(-6, 2.6)); // a pillar stands between them
  await a.wait('state', (s) => s.players.every((p) => p.pose));
  const shot = a.wait('shot'); a.send({ ...pose(-6, 6.4), fire: true, n: 1, wide: 0.25 }); const { hits, ends } = await shot;
  assert.equal(hits.length, 0); assert.ok(Math.abs(ends[0][2] - 4.72) < 0.01);
  put(m, A.id, -6, 5.2); a.send(pose(-6, 4.4)); await delay(60); assert.ok(m.players.get(A.id).z > 5, 'nobody can stand inside a pillar');
});

test('headset shots follow the tracked gun, not the head', async (t) => {
  const { connect, match } = await arena(t), a = connect('VR&vr=1'), A = await a.wait('spawn'), m = match('VR');
  put(m, A.id, 0, 0); const p = pose(0, 0); p.R = [0, 1.4, 0, 0, -Math.SQRT1_2, 0, Math.SQRT1_2];
  const shot = a.wait('shot'); a.send({ ...p, fire: true, n: 1, wide: 0.25 }); const s = await shot;
  assert.ok(s.ends[0][0] > 3); assert.ok(Math.abs(s.ends[0][2]) < 0.2);
});

test('bots fill a room and make way for people', async (t) => {
  const { connect } = await arena(t), a = connect('BOTS&bots=3&skill=2'); await a.wait('spawn');
  assert.equal((await a.wait('state')).players.filter((p) => p.bot).length, 3);
  const b = connect('BOTS'); await b.wait('spawn'); await a.wait('state', (s) => s.players.filter((p) => p.bot).length === 2);
});

test('bots find each other and fight, from any start', () => {
  for (let start = 1; start <= 30; start++) { // simulated time, so it does not depend on how fast this machine is
    let seed = start * 7919, now = 0, shots = 0, kills = 0; const m = new Match({ map: 'depot', bots: 3, skill: 2, now, random: () => (seed = (seed * 16807) % 2147483647) / 2147483647 });
    m.join((x) => { if (x.type === 'shot') shots++; if (x.type === 'kill') kills++; }, { name: 'A', now });
    while (now < 60000 && !kills) m.step(now += TICK);
    assert.ok(shots && kills, 'start ' + start + ': ' + shots + ' shots and ' + kills + ' kills in a minute');
  }
});
