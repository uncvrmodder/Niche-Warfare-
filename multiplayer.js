// Online rooms. Each room is one Match that runs here; browsers send what they do and the server decides what it hit.
import { WebSocketServer, WebSocket } from 'ws';
import { Match, TICK } from './src/match.js';
import { RULES } from './src/arena.js';

export function attach(server, { tick = TICK } = {}) {
  const rooms = new Map(), wss = new WebSocketServer({ server, path: '/play', maxPayload: 2048 }), clock = () => performance.now();
  wss.on('connection', (socket, req) => {
    socket.on('error', () => socket.terminate());
    const q = new URLSearchParams(req.url.split('?')[1]), code = q.get('room');
    if (!/^[A-Z0-9]{1,8}$/.test(code ?? '')) return socket.close(1008, 'Invalid room');
    let room = rooms.get(code);
    if (room && room.humans >= RULES.humans) return socket.close(1008, 'Room full');
    if (!room) { // whoever opens the room picks its bots and map
      const n = (k, d, max) => Math.max(0, Math.min(max, Math.floor(Number(q.get(k) ?? d)) || 0));
      rooms.set(code, room = new Match({ bots: n('bots', 0, 5), skill: n('skill', 1, 2), map: q.get('map') ?? 'random', now: clock() }));
    }
    const send = (m) => { if (socket.readyState === WebSocket.OPEN && (m.type !== 'state' || socket.bufferedAmount < 65536)) socket.send(JSON.stringify(m)); };
    const p = room.join(send, { name: q.get('name') ?? '', vr: q.get('vr') === '1', now: clock() });
    let last = clock(), count = 0, since = last;
    socket.on('message', (raw) => {
      const now = clock(); if (now - since >= 1000) { count = 0; since = now; }
      if (++count > 90) return socket.close(1008, 'Too many updates');
      let m; try { m = JSON.parse(raw); } catch { return; }
      last = now;
      if (m?.type === 'ping') return send({ type: 'pong', c: m.c, at: now });
      room.message(p, m, now);
    });
    const idle = setInterval(() => { if (clock() - last > 30000) socket.terminate(); }, 10000);
    socket.on('close', () => { clearInterval(idle); room.leave(p, clock()); if (!room.humans) rooms.delete(code); });
  });
  const timer = setInterval(() => { const now = clock(); for (const r of rooms.values()) r.step(now); }, tick);
  wss.on('close', () => clearInterval(timer)); wss.rooms = rooms;
  return wss;
}
