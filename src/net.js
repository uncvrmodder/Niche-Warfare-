// Joins a match. Solo play runs the match right here; online play talks to the server. The rest of the game cannot tell which.
import { Match } from './match.js';

export class Net {
  constructor(on) { this.on = on; this.kind = null; this.offset = 0; }
  get delay() { return this.kind === 'online' ? 110 : 45; } // how far in the past other people are drawn, to smooth them out
  solo({ bots, skill, name, vr, map, first }) { this.leave(); this.kind = 'solo'; this.clock = 0; this.match = new Match({ bots, skill, map, first, now: 0 }); this.me = this.match.join((m) => this.on(m), { name, vr, now: 0 }); }
  online({ room, name, bots, skill, vr, map }) {
    this.leave(); this.kind = 'online'; this.offset = -Infinity; const u = new URL('./play', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; u.search = new URLSearchParams({ room, name, bots, skill, map, vr: vr ? 1 : 0 });
    const s = this.socket = new WebSocket(u); s.onmessage = (e) => { if (s !== this.socket) return; const m = JSON.parse(e.data); if (m.type === 'state') { const o = m.at - performance.now(); this.offset = this.offset === -Infinity || Math.abs(o - this.offset) > 400 ? o : this.offset + (o - this.offset) * (o > this.offset ? 0.3 : 0.01); } this.on(m); };
    s.onclose = (e) => { if (s !== this.socket) return; this.socket = null; this.kind = null; this.on({ type: 'lost', reason: e.reason }); }; s.onerror = () => {};
  }
  get now() { return this.kind === 'solo' ? this.clock : performance.now() + (this.offset === -Infinity ? 0 : this.offset); }
  send(m) { if (this.kind === 'solo') this.match.message(this.me, JSON.parse(JSON.stringify(m)), this.clock); else if (this.socket?.readyState === 1 && this.socket.bufferedAmount < 16384) this.socket.send(JSON.stringify(m)); }
  step(dt, paused) { if (this.kind !== 'solo' || paused) return; this.clock += dt * 1000; this.match.step(this.clock); }
  leave() { const s = this.socket; this.socket = null; this.kind = null; this.match = null; s?.close(); }
}
