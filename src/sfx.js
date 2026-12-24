// Plays the sounds in 3D: distance, walls in the way, and the echo of whichever room you and the sound are in.
import { SOUNDS, RATE } from './sounds.js';
import { castWorld } from './physics.js';

const pick = {}; for (const k of Object.keys(SOUNDS)) { const m = /^(.*?)(\d)$/.exec(k); if (m) (pick[m[1]] ??= []).push(k); }
let map = null; const EMPTY = { name: '', echo: 0.5 };
export const roomAt = (x, y, z) => map?.rooms.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1 && y >= r.y0 - 0.2 && y < r.y1) ?? map?.rooms[0] ?? EMPTY;

export class Sfx {
  constructor() { this.ctx = null; this.volume = 0.9; this.ear = { x: 0, y: 1.6, z: 0 }; this.live = 0; this.last = {}; }
  // Browsers only allow sound after a press, so this runs from the first button.
  async wake() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const c = this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = c.createGain(); this.master.gain.value = this.volume; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16; comp.knee.value = 8;
    this.duck = c.createGain(); this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.duck.connect(this.muffle).connect(comp); this.ui = c.createGain(); this.ui.connect(comp); const soft = c.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2.5, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); } soft.curve = curve; const trim = c.createGain(); trim.gain.value = 0.4; // rounds off peaks instead of crackling
    comp.connect(trim).connect(soft).connect(this.master).connect(c.destination);
    this.hall = this.space(2.1, 0.019, 5200, 0.55); this.small = this.space(0.55, 0.006, 6500, 0.4);
    try {
      const a = new DataView(await (await fetch(new URL('./media/sfx.wav', import.meta.url))).arrayBuffer()), all = new Int16Array(a.buffer, 44, (a.byteLength - 44) >> 1); this.buffers = {};
      for (const [k, [from, len]] of Object.entries(SOUNDS)) { const b = c.createBuffer(1, len, RATE), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = all[from + i] / 32768; this.buffers[k] = b; }
      this.ambience();
    } catch (e) { console.warn('No sound: ' + e.message); }
  }
  space(length, gap, bright, level) { // an echo made from filtered noise, darker as it fades
    const c = this.ctx, n = Math.floor(c.sampleRate * length), b = c.createBuffer(2, n, c.sampleRate), start = Math.floor(gap * c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = start; i < n; i++) { const t = i / n, k = 1 - Math.exp(-6.283 * bright * (1 - t) ** 2.2 / c.sampleRate) + 0.012; y += ((Math.random() * 2 - 1) - y) * k; d[i] = y * Math.exp(-6.2 * t) / Math.sqrt(k) * (i - start < 200 ? (i - start) / 200 : 1); } for (let e = 0; e < 9; e++) { const i = start + Math.floor((0.004 + Math.random() * 0.07) * length * 0.5 * c.sampleRate); d[i] += (Math.random() < 0.5 ? -1 : 1) * (1.6 - e * 0.12); } }
    const v = c.createConvolver(); v.buffer = b; const g = c.createGain(); g.gain.value = level; v.connect(g).connect(this.duck); return v;
  }
  ambience() {
    const loop = (k, out, g) => { const s = this.ctx.createBufferSource(), a = this.ctx.createGain(); s.buffer = this.buffers[k]; s.loop = true; a.gain.value = g; s.connect(a).connect(out); s.start(0, Math.random() * 4); return a; };
    this.air = loop('room', this.duck, 0.05); this.wind = loop('tunnel', this.duck, 0); const p = this.hum = this.panner({ x: 0, y: -50, z: 0 }, 1.6, 1.5); p.connect(this.duck); this.engine = loop('engine', p, 0.42); if (map) this.setMap(map);
  }
  setMap(m) { map = m; const n = this.hum, e = m.sound.engine; if (!n) return; this.engine.gain.value = e ? 0.42 : 0; if (e) { if (n.positionX) { n.positionX.value = e[0]; n.positionY.value = e[1]; n.positionZ.value = e[2]; } else n.setPosition(...e); } }
  panner(p, ref = 1.6, roll = 1.1) { const n = this.ctx.createPanner(); n.panningModel = this.live > 10 ? 'equalpower' : 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = ref; n.rolloffFactor = roll; n.maxDistance = 80; if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; } else n.setPosition(p.x, p.y, p.z); return n; }
  // at: world position, or nothing for sounds inside your own head. wet: how much echo.
  play(name, { at, gain = 1, rate = 1, vary = 0.04, wet = 0.35, delay = 0, ref, roll, low, ui } = {}) {
    if (!this.buffers || this.ctx.state !== 'running' && this.ctx.state !== undefined && this.ctx.currentTime === 0) return;
    if (this.live > 42) return; // never drown the headset
    let k = name; const set = pick[name]; if (set) { do k = set[Math.floor(Math.random() * set.length)]; while (set.length > 1 && k === this.last[name]); this.last[name] = k; } const b = this.buffers[k]; if (!b) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = gain; let node = s;
    if (at || low) { const e = this.ear, d = at ? Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z) : 0; let cut = low ?? Math.max(1800, 19000 - d * 420); if (at && d > 1.2 && castWorld(e, { x: (at.x - e.x) / d, y: (at.y - e.y) / d, z: (at.z - e.z) / d }, d - 0.15, true)) { cut = Math.min(cut, 1300); g.gain.value *= 0.62; } const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; node.connect(f); node = f; if (d > 90) return; }
    node.connect(g); let out = g; if (at) { out = this.panner(at, ref, roll); g.connect(out); }
    out.connect(ui ? this.ui : this.duck);
    if (wet > 0 && !ui) { const r = roomAt(...(at ? [at.x, at.y, at.z] : [this.ear.x, this.ear.y, this.ear.z])), w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(r.echo > 0.6 ? this.hall : this.small); }
    this.live++; s.onended = () => { this.live--; out.disconnect(); g.disconnect(); }; s.start(delay ? c.currentTime + delay : 0); return s;
  }
  shot(kind, at) { // yours when there is no position
    if (!SOUNDS[kind + '0']) kind = 'pistol';
    if (!at) { this.play(kind, { gain: 0.95, vary: 0.025, wet: 0.5 }); return; }
    const e = this.ear, d = Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z); this.play(kind, { at, gain: 1.1, wet: 0.35 + Math.min(0.5, d / 40), ref: 3.2, roll: 1.15 }); if (d > 9) this.play(kind + 'Far', { at, gain: Math.min(1, (d - 6) / 16), ref: 8, roll: 0.8, wet: 0.5 });
  }
  impact(surf, at, ric) { const k = { concrete: 'concrete', brick: 'brick', metal: 'metal', wood: 'wood', tile: 'tile', gravel: 'gravel', card: 'card' }[surf] ?? 'concrete'; this.play(k, { at, gain: k === 'metal' ? 0.5 : 0.7, vary: 0.1, wet: 0.25 }); if (ric) this.play('ric', { at, gain: 0.4, vary: 0.15, wet: 0.4, delay: 0.01 }); }
  step(surf, at, loud = 1) { const k = surf === 'metal' ? 'metal' : surf === 'gravel' ? 'gravel' : surf === 'wood' || surf === 'card' ? 'wood' : 'concrete'; this.play('step_' + k, { at, gain: (at ? 0.75 : 0.22) * loud, vary: 0.09, wet: 0.16 }); }
  update(dt, pos, fwd, up, down) {
    this.ear = { x: pos.x, y: pos.y, z: pos.z }; const c = this.ctx; if (!c) return; const l = c.listener;
    if (l.positionX) { l.positionX.value = pos.x; l.positionY.value = pos.y; l.positionZ.value = pos.z; l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z; l.upX.value = up.x; l.upY.value = up.y; l.upZ.value = up.z; } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
    const r = roomAt(pos.x, pos.y, pos.z); if (this.wind) { this.wind.gain.setTargetAtTime(r.name === map?.sound.wind ? 0.15 : r.open ? 0.11 : 0.02, c.currentTime, 0.5); this.air.gain.setTargetAtTime(r.echo > 0.8 ? 0.06 : 0.035, c.currentTime, 0.5); }
    this.muffle.frequency.setTargetAtTime(down ? 700 : 18000, c.currentTime, down ? 0.05 : 0.25);
    this.drip = (this.drip ?? 3) - dt; const w = map?.sound.drip; if (this.drip < 0 && w) { this.drip = 2 + Math.random() * 7; this.play('drip', { at: { x: w[0] + Math.random() * w[1], y: w[2], z: w[3] + Math.random() * w[4] }, gain: 0.5, vary: 0.2, wet: 0.9 }); }
  }
}
