import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { attach } from '../multiplayer.js';

async function arena(t) {
  const server = createServer();
  const wss = attach(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    for (const ws of wss.clients) ws.terminate();
    wss.close();
    server.close();
  });
  return (room='TEST') => {
    const socket = new WebSocket('ws://127.0.0.1:' + server.address().port + '/play?room=' + room);
    const wait = (type, check=()=>true) => new Promise((resolve,reject) => {
      const timeout = setTimeout(() => reject(Error('Missing '+type)),3000);
      function receive(raw) {
        const msg = JSON.parse(raw);
        if (msg.type === type && check(msg)) {
          clearTimeout(timeout);
          socket.off('message',receive);
          resolve(msg);
        }
      }
      socket.on('message',receive);
    });
    return { socket, wait, send:pose=>socket.send(JSON.stringify(pose)) };
  };
}

const pose = (x,z) => ({
  life:1, who:'vesper', fit:2, scale:1,
  eye:[x,1.66,z,0,0,0,1], R:[x,1.52,z-0.4,0,0,0,1], L:null
});

test('rooms isolate peers, reject a fifth client and free slots on exit',async t=>{
  const connect = await arena(t);
  const clients = [];
  for (let i=0;i<4;i++) {
    const c = connect();
    await c.wait('spawn');
    clients.push(c);
  }
  const [a,b] = clients;
  const other = connect('OTHER');
  assert.equal((await other.wait('state')).players.length,1);
  assert.equal((await a.wait('state')).players.length,4);
  const [code,reason] = await once(connect().socket,'close');
  assert.equal(code,1008);
  assert.equal(String(reason),'Room full');
  b.socket.close();
  await a.wait('state', m=>m.players.length===3);
  await connect().wait('spawn');
});

test('appearance, damage, fire cooldown, scores and stale life protection',async t=>{
  const connect = await arena(t);
  const a = connect(), first = await a.wait('spawn');
  const b = connect(), second = await b.wait('spawn');
  const p = pose(first.x,first.z), q = pose(second.x,second.z);
  b.send({...q,fit:-1});
  b.send({...q,eye:null});
  assert.equal((await a.wait('state')).players[1].pose,null);
  b.send(q);
  const ready = await a.wait('state', m=>!!m.players[1].pose && !m.players[1].shield);
  assert.deepEqual(ready.players[1].pose.eye,q.eye);
  assert.equal(ready.players[1].pose.fit,2);
  for (let i=1;i<=4;i++) {
    const respawn = i===4 && b.wait('spawn');
    const shot = a.wait('shot');
    a.send({...p,fire:true});
    a.send({...p,fire:true});
    assert.equal((await shot).hit,second.id);
    if (respawn) assert.equal((await respawn).life,2);
    const {players} = await a.wait('state');
    assert.equal(players[1].hp,i===4 ? 100 : 100-25*i);
    assert.equal(players[0].score,i===4 ? 1 : 0);
    await delay(150);
  }
  b.send(q);
  assert.equal((await a.wait('state')).players[1].pose,null);
});

test('a crate blocks the shot and an impossible position gets corrected', async t=>{
  const connect = await arena(t);
  const a = connect();
  await a.wait('spawn');
  const b = connect();
  await b.wait('spawn');
  a.send(pose(8,0));
  assert.equal((await a.wait('correct')).z,7);
  await delay(1900);
  a.send(pose(5.2,7));
  b.send(pose(5.2,-7));
  await a.wait('state',m=>m.players.every(p=>p.pose));
  a.send({...pose(5.2,7),fire:true});
  const shot = await a.wait('shot');
  assert.equal(shot.hit,undefined);
  assert.ok(Math.abs(shot.end[2]+0.4)<0.001);
});

test('VR shots follow the tracked controller independently of the head', async t=>{
  const connect = await arena(t);
  const a = connect('VR&vr=1');
  await a.wait('spawn');
  const p = pose(0,7);
  p.R = [0,1.4,7,0,Math.SQRT1_2,0,Math.SQRT1_2];
  a.send({...p,fire:true});
  const shot = await a.wait('shot');
  assert.ok(shot.end[0]<-9);
  assert.ok(Math.abs(shot.end[2]-7)<0.001);
});

for (const [who,count] of [['lucy',4], ['overtonight',5]]) {
  test(`All ${who} outfits reach an existing peer`, async t=>{
    const connect = await arena(t);
    const a = connect();
    const spawn = await a.wait('spawn');
    const b = connect();
    await b.wait('spawn');
    for (let fit=0; fit<count; fit++) {
      a.send({...pose(spawn.x,spawn.z),who,fit});
      const state = await b.wait('state',m=>m.players[0].pose?.fit === fit);
      assert.equal(state.players[0].pose.who,who);
    }
  });
}
