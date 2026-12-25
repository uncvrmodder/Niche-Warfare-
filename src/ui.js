// Every screen of the game, drawn on a canvas so the same menus work on a monitor, a phone and a panel in VR.
// The look: a dark depot, one lamp, thin wide-set capitals, hairlines instead of boxes, and one warm accent.
const INK = '#08090a', PAPER = '#ece7da', AMBER = '#e3a23c', RED = '#d2432f', LINE = 'rgba(236,231,218,.2)', DIM = 'rgba(236,231,218,.6)', SOFT = 'rgba(236,231,218,.86)', FAINT = 'rgba(236,231,218,.38)';
const FACES = { thin: ['Saira Thin', 300], cap: ['Saira', 500], logo: ['Stencil', 800] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3, UP = (t) => String(t).toUpperCase();
export async function loadFonts() { await Promise.all([['Stencil', 'stencil', 800], ['Saira Thin', 'saira300', 300], ['Saira', 'saira500', 500]].map(async ([f, file, weight]) => { try { const x = new FontFace(f, `url(${new URL('./media/' + file + '.woff2', import.meta.url).href})`, { weight: String(weight) }); await x.load(); document.fonts.add(x); } catch { /* the fallback font is fine */ } })); }

let grain = null;
function film() { if (!grain) { grain = document.createElement('canvas'); grain.width = grain.height = 192; const g = grain.getContext('2d'), im = g.createImageData(192, 192); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random(); im.data[i] = im.data[i + 1] = im.data[i + 2] = v > 0.5 ? 255 : 0; im.data[i + 3] = Math.abs(v - 0.5) * 34; } g.putImageData(im, 0, 0); } return grain; }

export class UI {
  constructor(act) { this.act = act; this.hot = null; this.spots = []; this.down = null; this.t = 0; }
  begin(g, w, h) { this.g = g; this.w = w; this.h = h; this.spots = []; g.textBaseline = 'alphabetic'; }

  // ---- Drawing helpers. track is the space between letters, as a share of the size.
  font(size, f = 'cap') { const [face, weight] = FACES[f]; this.g.font = `${weight} ${size}px "${face}", "Arial Narrow", sans-serif`; }
  wide(t, size, f = 'cap', track = f === 'cap' ? 0.12 : 0.01) { this.font(size, f); return this.g.measureText(t).width + [...t].length * track * size - track * size; }
  text(t, x, y, size, color = PAPER, { f = 'cap', align = 'left', max, shadow, track = f === 'cap' ? 0.12 : 0.01 } = {}) {
    const g = this.g; t = String(t); let w = this.wide(t, size, f, track); if (max && w > max) { size *= max / w; w = this.wide(t, size, f, track); } g.textAlign = 'left'; const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const run = (ox, oy, c) => { g.fillStyle = c; if (!track) { g.fillText(t, x0 + ox, y + oy); return; } let X = x0 + ox; for (const ch of t) { g.fillText(ch, X, y + oy); X += g.measureText(ch).width + track * size; } };
    if (shadow) run(Math.max(1, size * 0.03), Math.max(1, size * 0.05), `rgba(0,0,0,${shadow === true ? 0.75 : shadow})`); run(0, 0, color); return w;
  }
  rect(x, y, w, h, c) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  frame(x, y, w, h, c, l = 1) { this.g.strokeStyle = c; this.g.lineWidth = l; this.g.strokeRect(x + l / 2, y + l / 2, w - l, h - l); }
  fade(x, y, w, h, stops, across = true) { const a = across ? this.g.createLinearGradient(x, 0, x + w, 0) : this.g.createLinearGradient(0, y, 0, y + h); stops.forEach(([p, v]) => a.addColorStop(p, `rgba(5,6,7,${v})`)); this.rect(x, y, w, h, a); }
  spot(id, x, y, w, h, o = {}) { this.spots.push({ id, x, y, w, h, ...o }); return this.hot === id; }
  // A word you can press. Picked words are bright with a short warm line under them.
  word(id, t, x, y, size, { on, align = 'left', off, track, pad = size * 0.9, shadow } = {}) {
    const w = this.wide(t, size, 'cap', track), x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x, hot = !off && this.spot(id, x0 - pad * 0.6, y - size - pad * 0.7, w + pad * 1.2, size + pad * 1.5);
    this.text(t, x0, y, size, off ? FAINT : on || hot ? PAPER : shadow ? SOFT : DIM, { track, shadow }); if (on) this.rect(x0, y + size * 0.52, Math.min(w, size * 1.7), Math.max(2, size * 0.13), AMBER); else if (hot) this.rect(x0, y + size * 0.52, w, 1, PAPER); return w;
  }
  button(id, t, x, y, w, h, { main, size = h * 0.34, off } = {}) { const hot = !off && this.spot(id, x, y, w, h); if (main) this.rect(x, y, w, h, hot ? '#fff' : PAPER); else { this.rect(x, y, w, h, hot ? 'rgba(236,231,218,.14)' : 'rgba(5,6,7,.62)'); this.frame(x, y, w, h, hot ? PAPER : LINE, Math.max(1, h * 0.02)); } this.text(t, x + w / 2, y + h / 2 + size * 0.36, size, off ? FAINT : main ? INK : PAPER, { align: 'center', max: w - h * 0.4 }); }
  sign(id, x, y, s, plus) { const hot = this.spot(id, x - s * 0.35, y - s * 0.35, s * 1.7, s * 1.7), l = Math.max(1.5, s * 0.08), c = hot ? AMBER : PAPER; this.rect(x + s * 0.2, y + s / 2 - l / 2, s * 0.6, l, c); if (plus) this.rect(x + s / 2 - l / 2, y + s * 0.2, l, s * 0.6, c); }
  slider(id, label, v, x, y, w, size) { const bx = x + w * 0.42, bw = w * 0.58, hot = this.spot(id, bx - size, y - size * 1.6, bw + size * 2, size * 2.6, { drag: 1, x0: bx, x1: bx + bw }); this.text(label, x, y, size, DIM); this.rect(bx, y - size * 0.4, bw, 1.5, LINE); this.rect(bx, y - size * 0.4 - 0.5, bw * v, 2.5, PAPER); this.rect(bx + bw * v - 1.5, y - size, 3, size * 1.2, hot ? AMBER : PAPER); }

  // ---- Input. Coordinates are in the units the screen was drawn in.
  over(x, y) { for (let i = this.spots.length - 1; i >= 0; i--) { const s = this.spots[i]; if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return s; } return null; }
  move(x, y) { if (this.down?.drag) { this.act(this.down.id, clamp((x - this.down.x0) / (this.down.x1 - this.down.x0), 0, 1)); return true; } const s = this.over(x, y), id = s?.id ?? null, changed = id !== this.hot; this.hot = id; if (changed && id) this.act('hover'); return changed; }
  press(x, y) { this.down = this.over(x, y); if (this.down?.drag) this.move(x, y); }
  release(x, y) { const d = this.down; this.down = null; if (!d || d.drag) return; if (this.over(x, y)?.id === d.id) this.act(d.id); }

  // ---- Front screen: the character fills the picture and everything else stays out of the way ------------------
  menu(s) {
    const { w, h, g } = this; if (h > w * 1.05 && !s.panel) return this.menuTall(s);
    const u = clamp(Math.min(w / 1280, h / 720), 0.5, 2.4), q = s.panel ? 1.42 : u < 0.72 ? 1.25 : 1, m = 44 * u, lw = (s.panel ? 500 : 440) * u, R = w - m;
    if (s.panel) { const p = s.pic(s.who, s.fit); this.rect(0, 0, w, h, '#060708'); if (p) { const ph = h * 1.02, pw = ph * p.width / p.height; g.drawImage(p, w * 0.7 - pw / 2, h - ph, pw, ph); } }
    this.fade(0, 0, w * 0.62, h, [[0, 0.93], [0.52, 0.72], [1, 0]]); this.fade(0, h * 0.5, w, h * 0.5, [[0, 0], [1, 0.82]], false); this.fade(0, 0, w, 110 * u, [[0, 0.8], [1, 0]], false); if (!s.panel) this.grain();
    // Top line
    const ty = 50 * u, lo = this.text('NICHE', m, ty, 30 * u, PAPER, { f: 'logo', track: 0.02 }); const lx = m + lo + 9 * u + this.text('WARFARE', m + lo + 9 * u, ty, 30 * u, AMBER, { f: 'logo', track: 0.02 }); let x = lx + 46 * u; const ts = 14 * u * q;
    if (!s.panel) { x += this.word('mode-solo', 'SOLO', x, ty - 3 * u, ts, { on: s.mode === 'solo' }) + 34 * u; this.word('mode-online', 'WITH FRIENDS', x, ty - 3 * u, ts, { on: s.mode === 'online' }); }
    if (s.panel) this.word('close', 'BACK', R, ty - 3 * u, ts, { align: 'right' }); else { const cw = this.word('controls', 'CONTROLS', R, ty - 3 * u, ts, { align: 'right' }); if (s.vrOK) this.button('vr', 'ENTER VR', R - cw - 176 * u, ty - 28 * u, 140 * u, 38 * u, { size: 14 * u }); else this.text('NO HEADSET FOUND', R - cw - 34 * u, ty - 3 * u, ts * 0.86, FAINT, { align: 'right' }); }
    this.rect(m, 72 * u, w - m * 2, 1, 'rgba(236,231,218,.13)');
    // Settings along the bottom left, portraits above them
    const fy = h - 40 * u; let y = fy; if (!s.panel) { y = s.mode === 'online' ? this.friends(s, m, y, lw, u * (q > 1 ? 1.15 : 1)) : this.solo(s, m, y, lw, u * (q > 1 ? 1.15 : 1)); y -= 26 * u; } else y -= 6 * u;
    const top = this.cast(s, m, y, lw, y - 118 * u, u, 5, q); this.text('CHOOSE YOUR CHARACTER', m, top - 16 * u, 13.5 * u * q, PAPER); this.text(String(s.names.length), m + lw, top - 16 * u, 13.5 * u * q, DIM, { align: 'right' });
    // Who it is, over the picture
    const by = h - 40 * u - 52 * u; const pw = 208 * u, rw = 132 * u; this.button('play', UP(s.busy ?? (s.vrOK && !s.panel ? 'Play here' : 'Play')), R - pw, by, pw, 52 * u, { main: 1, size: 18 * u, }); this.button('random', 'RANDOM', R - pw - rw - 10 * u, by, rw, 52 * u, { size: 14 * u * Math.min(q, 1.2) });
    y = this.outfits(s, R, by - 28 * u, w * 0.46, u, q); y -= 24 * u * q; this.meters(s, R, y, u, q); y -= 40 * u * q; this.who(s, R, y, w * 0.5, 104 * u, u, q, 'right'); this.extras(s, u); if (!s.panel) this.blink(s);
  }
  menuTall(s) {
    const { w, h } = this, u = clamp(w / 390, 0.7, 2.4), m = 18 * u, W = w - m * 2; const F = s.names.length > 5 ? (s.mode === 'online' ? 0.2 : 0.26) : 0.3; this.fade(0, h * F, w, h * 0.3, [[0, 0], [0.6, 0.72], [1, 0.9]], false); this.rect(0, h * (F + 0.3) - 1, w, h * (0.7 - F) + 1, 'rgba(5,6,7,.9)'); this.fade(0, 0, w, 90 * u, [[0, 0.8], [1, 0]], false); this.grain();
    const ty = 38 * u, lo = this.text('NICHE', m, ty, 25 * u, PAPER, { f: 'logo', track: 0.02 }); this.text('WARFARE', m + lo + 7 * u, ty, 25 * u, AMBER, { f: 'logo', track: 0.02 }); this.word('controls', 'CONTROLS', w - m, ty - 3 * u, 13 * u, { align: 'right' });
    let y = h - 18 * u; const vr = s.vrOK ? 118 * u : 0; this.button('play', UP(s.busy ?? 'Play'), m, y - 52 * u, W - (vr ? vr + 8 * u : 0) - 100 * u, 52 * u, { main: 1, size: 18 * u }); this.button('random', 'RANDOM', w - m - 92 * u - (vr ? vr + 8 * u : 0), y - 52 * u, 92 * u, 52 * u, { size: 13 * u }); if (vr) this.button('vr', 'ENTER VR', w - m - vr, y - 52 * u, vr, 52 * u, { size: 13 * u }); y -= 78 * u;
    y = s.mode === 'online' ? this.friends(s, m, y, W, u) : this.solo(s, m, y, W, u); y -= 30 * u; const a = this.word('mode-solo', 'SOLO', m, y, 14 * u, { on: s.mode === 'solo' }); this.word('mode-online', 'WITH FRIENDS', m + a + 30 * u, y, 14 * u, { on: s.mode === 'online' }); y -= 34 * u;
    y = this.cast(s, m, y, W, h * 0.27, u, 5, 1, s.names.length > 5) - 20 * u; y = this.outfits(s, m, y, W, u, 1, 'left') - 20 * u; this.who(s, m, y, W, 64 * u, u, 1, 'left'); this.extras(s, u); this.blink(s);
  }
  grain() { const g = this.g, f = film(); g.globalAlpha = 0.55; g.save(); const o = Math.floor(this.t * 14); g.translate(-(o * 71 % 192), -(o * 113 % 192)); g.fillStyle = g.createPattern(f, 'repeat'); g.fillRect(0, 0, this.w + 192, this.h + 192); g.restore(); g.globalAlpha = 1; }
  blink(s) { const t = s.since ?? 9; if (t < 0.42) { const a = t < 0.05 ? 0.6 : 0.6 * (1 - (t - 0.05) / 0.37) ** 2.4; this.rect(0, 0, this.w, this.h, `rgba(255,252,244,${a.toFixed(3)})`); } } // a camera flash between characters
  who(s, x, y, max, size, u, q, align) {
    const k = ease((s.since ?? 9) / 0.5), dx = (1 - k) * 34 * u * (align === 'right' ? 1 : -1), name = UP(s.names[s.who]); const w = this.text(name, x + dx, y, size, PAPER, { f: 'thin', align, max, shadow: 0.6, track: 0.015 + (1 - k) * 0.12 }); const ns = 14 * u * q, num = String(s.who + 1).padStart(2, '0'), g2 = UP(s.gun.name) + '   ' + UP(s.gun.type);
    const Y = y - Math.min(size, size * max / Math.max(w, max)) * 0.82 - 14 * u; if (align === 'right') { const a = this.text(g2, x, Y, ns, PAPER, { align, shadow: 0.7 }); this.text(num, x - a - 16 * u, Y, ns, AMBER, { align, shadow: 0.7 }); } else { const a = this.text(num, x, Y, ns, AMBER, { shadow: 0.7 }); this.text(g2, x + a + 12 * u, Y, ns, PAPER, { shadow: 0.7 }); }
  }
  meters(s, R, y, u, q) { let x = R; for (const [k, v] of [...s.gun.bars].reverse()) { const bw = 62 * u * (q > 1 ? 1.15 : 1), sz = 11.5 * u * q; this.rect(x - bw, y - sz * 0.42, bw, 1.5, 'rgba(236,231,218,.25)'); this.rect(x - bw, y - sz * 0.42 - 1, bw * v, 3, PAPER); x -= bw + 8 * u; x -= this.text(UP(k), x, y, sz, DIM, { align: 'right', shadow: 0.7 }) + 20 * u; } }
  outfits(s, x, y, max, u, q, align = 'right') { // the names of the outfits, wrapped onto as many lines as they need
    const sz = 13 * u * q, gap = 24 * u, rows = [[]]; let n = 0; s.fits.forEach((f, i) => { const w = this.wide(UP(f), sz); if (n + w > max && rows.at(-1).length) { rows.push([]); n = 0; } rows.at(-1).push([i, UP(f), w]); n += w + gap; });
    const lh = sz * 2.35; rows.reverse().forEach((r, k) => { const tw = r.reduce((a, b) => a + b[2] + gap, -gap); let X = align === 'right' ? x - tw : x; for (const [i, t, w] of r) { this.word('fit-' + i, t, X, y - k * lh, sz, { on: i === s.fit, pad: sz * 0.8, shadow: 0.8 }); X += w + gap; } }); return y - (rows.length - 1) * lh - sz;
  }
  // The cast as a sheet of small photographs. Returns the top edge.
  cast(s, x, bottom, w, room, u, cols, q, low = false) { // low: shorter tiles that show the face only
    const A = low ? 0.78 : 1.26, n = s.names.length, gap = 7 * u; let c = cols; while (((w - (c - 1) * gap) / c) * A * Math.ceil(n / c) + gap * Math.ceil(n / c) > room && c < 10) c++; const tw = (w - (c - 1) * gap) / c, th = tw * A, rows = Math.ceil(n / c), top = bottom - rows * th - (rows - 1) * gap, g = this.g;
    s.names.forEach((name, i) => {
      const X = x + (i % c) * (tw + gap), Y = top + Math.floor(i / c) * (th + gap), on = i === s.who, hot = this.spot('who-' + i, X, Y, tw, th), p = s.pic(i, on ? s.fit : 0); this.rect(X, Y, tw, th, '#0c0e0f');
      if (p) { const k = p.width * (low ? 0.5 : 0.62), kh = k * th / tw; g.globalAlpha = on ? 1 : hot ? 0.95 : 0.62; g.drawImage(p, (p.width - k) / 2, p.height * (low ? 0.05 : 0.03), k, kh, X, Y, tw, th); g.globalAlpha = 1; } else this.text(UP(name[0]), X + tw / 2, Y + th * 0.6, tw * 0.5, 'rgba(236,231,218,.2)', { f: 'thin', align: 'center' });
      this.fade(X, Y + th * 0.6, tw, th * 0.4, [[0, 0], [1, 0.92]], false); this.text(UP(name), X + tw / 2, Y + th - (low ? 5 : 7) * u, Math.min(11 * u * q, tw * 0.15), on || hot ? PAPER : DIM, { align: 'center', max: tw - 8 * u, track: 0.06 });
      if (on) { this.frame(X - 3 * u, Y - 3 * u, tw + 6 * u, th + 6 * u, PAPER, Math.max(1.5, 1.6 * u)); this.rect(X - 3 * u, Y - 3 * u, tw * 0.3, 4 * u, AMBER); } else if (hot) this.frame(X, Y, tw, th, DIM, 1);
    }); return top;
  }
  row(id, label, value, x, y, w, u) { const sz = 14 * u; this.text(label, x, y, sz, DIM); this.sign(id + '-', x + w * 0.42, y - sz * 1.12, 22 * u); this.text(value, x + w * 0.42 + 46 * u, y, sz, PAPER, { align: 'center' }); this.sign(id + '+', x + w * 0.42 + 70 * u, y - sz * 1.12, 22 * u, 1); }
  mapRow(s, x, y, w, u) { const sz = 14 * u, a = x + w * 0.42, W = w * 0.58; this.text('MAP', x, y, sz, DIM); this.sign('map--', a, y - sz * 1.12, 22 * u); this.text(UP(s.maps[s.map]), a + W / 2, y, sz, PAPER, { align: 'center', max: W - 60 * u }); this.sign('map-+', a + W - 22 * u, y - sz * 1.12, 22 * u, 1); }
  solo(s, x, y, w, u) { const sz = 14 * u; this.text('DIFFICULTY', x, y, sz, DIM); let X = x + w * 0.42; s.skills.forEach((k, i) => { X += this.word('skill-' + i, UP(k), X, y, sz, { on: i === s.skill, pad: sz * 0.9 }) + 24 * u; }); this.row('bots', 'OPPONENTS', String(s.bots), x, y - 36 * u, w, u); this.mapRow(s, x, y - 72 * u, w, u); return y - 94 * u; }
  friends(s, x, y, w, u) {
    const sz = 14 * u; if (!s.onlineOK) { return this.lines(s.onlineNote, x, y, w, sz, DIM) - 22 * u; }
    const field = (id, label, v, Y, hint) => { this.text(label, x, Y, sz, DIM); const fx = x + w * 0.42, fw = w * 0.58, hot = this.spot(id, fx, Y - 24 * u, fw, 34 * u); this.text(UP(v || hint), fx, Y, sz * 1.15, v ? PAPER : FAINT, { max: fw }); this.rect(fx, Y + 9 * u, fw, 1, hot ? PAPER : LINE); };
    this.mapRow(s, x, y, w, u); y -= 34 * u; this.row('bots', 'BOTS FILL IN', String(s.bots), x, y, w, u); y -= 34 * u; const a = this.word('new-room', 'NEW PRIVATE ROOM', x, y, sz); this.word('copy', s.copied ? 'LINK COPIED' : 'COPY INVITE LINK', Math.max(x + w * 0.42, x + a + 18 * u), y, sz, { on: s.copied }); y -= 40 * u; field('edit-room', 'ROOM CODE', s.room, y, 'PUBLIC'); field('edit-name', 'YOUR NAME', s.name, y - 40 * u, 'Tap to type'); return y - 66 * u;
  }
  lines(t, x, bottom, w, size, color) { const out = ['']; for (const k of t.split(' ')) { if (this.wide(out.at(-1) + k, size, 'cap', 0.03) > w) out.push(''); out[out.length - 1] += k + ' '; } out.forEach((l, i) => this.text(l, x, bottom - (out.length - 1 - i) * size * 1.5, size, color, { track: 0.03 })); return bottom - out.length * size * 1.5; }
  extras(s, u) { if (s.controls) this.controls(s, u); if (s.edit) this.keys(s, u); }
  controls(s, u) {
    const { w, h } = this, tall = h > w, sz = tall ? 13 * u : 15 * u * (s.panel ? 1.35 : 1), W = Math.min(w - 36 * u, 900 * u), x = (w - W) / 2; this.spots = []; this.rect(0, 0, w, h, 'rgba(5,6,7,.93)'); this.spot('controls', 0, 0, w, h);
    const rows = s.touch ? [['Move', 'Left thumb, push far to sprint', 'Left stick, click it to sprint'], ['Look and turn', 'Drag on the right side', 'Your head, right stick turns'], ['Shoot, aim', 'Fire and Aim buttons', 'Right trigger'], ['Steady a long gun', '', 'Left grip near the barrel'], ['Reload', 'Load button', 'B, or point the gun down'], ['Jump, crouch', 'Jump button', 'A, or really crouch'], ['Menu', 'Top left button', 'Left Y'], ['Scores', 'In the menu', 'Left X']] : [['Move', 'W A S D, Shift sprints', 'Left stick, click it to sprint'], ['Look and turn', 'Mouse', 'Your head, right stick turns'], ['Shoot, aim', 'Left click, right click', 'Right trigger'], ['Steady a long gun', '', 'Left grip near the barrel'], ['Reload', 'R', 'B, or point the gun down'], ['Jump, crouch', 'Space, Ctrl', 'A, or really crouch'], ['Scores', 'Tab', 'Left X'], ['Menu', 'Esc or P', 'Left Y'], ['Third person', 'V', '']];
    const rh = Math.min(sz * 2.7, h * 0.72 / rows.length), y0 = (h - rows.length * rh) / 2 + rh * 0.8, C = [0, tall ? 0.29 : 0.3, 0.65]; this.text('CONTROLS', x, y0 - rh * 1.1 - sz * 1.2, sz * 2.8, PAPER, { f: 'thin' }); this.text(s.touch ? 'TOUCH' : 'KEYBOARD AND MOUSE', x + W * C[1], y0 - rh * 0.95, sz * 0.86, AMBER, { max: W * 0.33 }); this.text('HEADSET', x + W * C[2], y0 - rh * 0.95, sz * 0.86, AMBER);
    rows.forEach((r, i) => { const Y = y0 + i * rh; this.rect(x, Y - rh * 0.66, W, 1, 'rgba(236,231,218,.14)'); r.forEach((t, j) => this.text(t, x + W * C[j], Y, sz, j ? PAPER : DIM, { max: W * [C[1] - 0.02, C[2] - C[1] - 0.02, 1 - C[2]][j], track: 0.03 })); }); this.text('PRESS ANYWHERE TO CLOSE', x, y0 + rows.length * rh + sz * 0.6, sz * 0.86, FAINT);
  }
  keys(s, u) { // type a name or a room code with a mouse, a thumb or a laser pointer
    const { w, h } = this, k = Math.min(58 * u, (w - 30) / 10.4), W = k * 10, x = (w - W) / 2, y = Math.max(8, (h - k * 6.4) / 2); this.spots = []; this.rect(0, 0, w, h, 'rgba(5,6,7,.93)'); this.spot('edit-done', 0, 0, w, h); this.spot('none', x - 10, y, W + 20, k * 6.6);
    this.text(s.edit === 'room' ? 'ROOM CODE' : 'YOUR NAME', x, y + k * 0.4, k * 0.27, DIM); this.text((s[s.edit] || '') + (Math.floor(this.t * 2) % 2 ? '|' : ' '), x, y + k * 1.16, k * 0.86, PAPER, { f: 'thin', track: 0.08 }); this.rect(x, y + k * 1.4, W, 1, LINE);
    const key = (id, t, X, Y, kw) => { const hot = this.spot(id, X, Y, kw, k - 5); this.rect(X, Y, kw, k - 5, hot ? PAPER : 'rgba(236,231,218,.07)'); this.text(t, X + kw / 2, Y + k * 0.6, t.length > 1 ? k * 0.27 : k * 0.4, hot ? INK : PAPER, { align: 'center', track: t.length > 1 ? 0.1 : 0 }); };
    [...'1234567890'].forEach((c, i) => key('key-' + c, c, x + i * k, y + k * 1.6, k - 5)); ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].forEach((l, r) => [...l].forEach((c, i) => key('key-' + c, c, x + (i + r * 0.5) * k, y + k * (2.6 + r), k - 5))); key('key-back', 'DELETE', x + 8.4 * k, y + k * 4.6, k * 1.6 - 5); this.button('edit-done', 'DONE', x, y + k * 5.7, W - 5, k * 0.8, { main: 1, size: k * 0.3 });
  }

  // ---- Pause and results --------------------------------------------------------------------------------
  pause(s) {
    const { w, h } = this, tall = h > w && !s.panel, u = clamp(Math.min(w / (tall ? 390 : 1280), h / (tall ? 780 : 720)), 0.5, 2.2), q = s.panel ? 1.4 : u < 0.72 ? 1.3 : 1, m = (tall ? 24 : 72) * u, cw = tall ? w - m * 2 : 380 * u, x = m; if (s.panel) this.rect(0, 0, w, h, '#060708'); else { this.rect(0, 0, w, h, 'rgba(5,6,7,.6)'); this.fade(0, 0, w * 0.7, h, [[0, 0.9], [1, 0]]); this.grain(); }
    let y = tall ? h * 0.16 : h * 0.22; this.text(s.solo ? 'PAUSED' : 'MENU', x, y, 84 * u, PAPER, { f: 'thin' }); if (!s.solo) this.text('ROOM ' + s.room + ' KEEPS PLAYING', x, y + 26 * u * q, 13 * u * q, DIM); y += (s.solo ? 62 : 78) * u * Math.min(q, 1.2);
    for (const [id, t] of [['resume', 'Back to the match'], ['change', 'Change character'], ['controls', 'Controls'], ['leave', s.solo ? 'End match' : 'Leave room']]) { const sz = 21 * u * Math.min(q, 1.25), hot = this.spot(id, x - 12 * u, y - sz * 1.45, cw + 12 * u, sz * 2.25); if (hot) this.rect(x - 14 * u, y - sz * 0.95, 3 * u, sz * 1.2, AMBER); this.text(UP(t), x + (hot ? 6 * u : 0), y, sz, hot || id === 'resume' ? PAPER : DIM); y += sz * 2.3; }
    y += 12 * u; this.slider('volume', 'VOLUME', s.volume, x, y, cw, 14 * u * q); y += 44 * u; if (!s.panel) this.slider('sens', 'LOOK SPEED', s.sens, x, y, cw, 14 * u * q); else this.turning(s, x, y + 6 * u, cw, 14 * u * q);
    y += 40 * u; { const sz = 14 * u * q; this.text('BLOOD', x, y, sz, DIM); let X = x + cw * 0.42; for (const k of ['full', 'low', 'off']) X += this.word('blood-' + k, UP(k), X, y, sz, { on: s.blood === k, pad: sz * 0.9 }) + 22 * u; }
    if (tall) this.board(s, x, y + 34 * u, cw, u * 0.92); else this.board(s, w * 0.53, h * 0.22 - 40 * u, w * 0.47 - m, u * Math.min(q, 1.25)); this.extras(s, u);
  }
  turning(s, x, y, w, sz) { this.text('TURNING', x, y, sz, DIM); this.word('turn+', UP(s.turn), x + w * 0.42, y, sz, { on: 1 }); }
  board(s, x, y, w, u, title = 'Scores') {
    const r = 42 * u, sz = 15 * u; this.text(UP(title), x, y + 30 * u, 40 * u, PAPER, { f: 'thin' }); this.text('KILLS', x + w * 0.84, y + 30 * u, sz * 0.8, DIM, { align: 'right' }); this.text('DOWNS', x + w, y + 30 * u, sz * 0.8, DIM, { align: 'right' }); y += 48 * u;
    s.rows.forEach((p, i) => { const Y = y + i * r; this.rect(x, Y, w, 1, 'rgba(236,231,218,.16)'); if (p.me) { this.fade(x, Y + 1, w, r - 1, [[0, 0], [1, 0]]); this.rect(x, Y + 1, w, r - 1, 'rgba(236,231,218,.07)'); this.rect(x, Y + 1, 3 * u, r - 1, AMBER); } const c = p.me ? PAPER : 'rgba(236,231,218,.85)', b = Y + r * 0.63; this.text(String(i + 1), x + 14 * u, b, sz, p.me ? AMBER : FAINT); this.text(p.name, x + 44 * u, b, sz * 1.1, c, { max: w * 0.32 }); this.text(UP(p.who), x + w * 0.42, b, sz * 0.82, DIM, { max: w * 0.3 }); this.text(String(p.score), x + w * 0.84, b + 3 * u, sz * 1.75, c, { f: 'thin', align: 'right' }); this.text(String(p.deaths), x + w, b, sz, DIM, { align: 'right' }); });
  }
  results(s) {
    const { w, h, g } = this, tall = h > w, u = clamp(Math.min(w / (tall ? 390 : 1280), h / 720), 0.45, 2.2), q = s.panel ? 1.3 : 1; if (s.panel) this.rect(0, 0, w, h, '#060708'); else if (tall) this.fade(0, h * 0.2, w, h * 0.8, [[0, 0], [0.35, 0.8], [1, 0.95]], false); else { this.fade(w * 0.3, 0, w * 0.7, h, [[0, 0], [0.3, 0.72], [1, 0.9]]); this.fade(0, h * 0.7, w, h * 0.3, [[0, 0], [1, 0.8]], false); } const p = s.panel && s.pic?.(s.win?.[0] ?? 0, s.win?.[1] ?? 0); if (p) { const ph = h * 1.04, pw = ph * p.width / p.height; g.globalCompositeOperation = 'lighten'; g.drawImage(p, w * 0.2 - pw / 2, h - ph, pw, ph); g.globalCompositeOperation = 'source-over'; this.fade(0, h * 0.55, w, h * 0.45, [[0, 0], [1, 0.9]], false); } if (!s.panel) this.grain();
    const x = tall ? 22 * u : w * 0.45, W = w - x - (tall ? 22 : 72) * u, name = s.won ? 'YOU WON' : UP(s.rows[0].name) + ' WON'; this.text(name, x, h * (tall ? 0.5 : 0.27), (tall ? 62 : 112) * u, s.won ? AMBER : PAPER, { f: 'thin', max: W }); this.board(s, x, h * (tall ? 0.53 : 0.33), W, u * (tall ? 0.95 : 1.05) * Math.min(q, 1.15), 'Final scores'); this.text((s.nextMap ? UP(s.nextMap) + ' IN ' : 'NEXT ROUND IN ') + s.next, x, h - 44 * u, 15 * u * q, DIM); if (!s.panel) this.blink(s);
  }

  // ---- In the match ----------------------------------------------------------------------------------------
  hud(s) {
    const { w, h, g } = this, tall = h > w, u = clamp(Math.min(w / (tall ? 560 : 1280), h / 720), 0.6, 2.2), m = 34 * u, cx = w / 2, cy = h / 2, now = s.now;
    if (s.scope > 0) { // the view through a rifle scope: a round window, hairlines, black around it
      const R = Math.min(w, h) * 0.43, r = g.createRadialGradient(cx, cy, R * 0.8, cx, cy, R); g.globalAlpha = s.scope; r.addColorStop(0, 'rgba(3,4,5,0)'); r.addColorStop(0.72, 'rgba(3,4,5,.28)'); r.addColorStop(1, 'rgba(3,4,5,1)');
      g.fillStyle = r; g.beginPath(); g.arc(cx, cy, R + 1, 0, 6.2832); g.fill(); g.fillStyle = '#030405'; g.beginPath(); g.rect(-1, -1, w + 2, h + 2); g.arc(cx, cy, R, 0, 6.2832); g.fill('evenodd');
      const thin = Math.max(1, 1.1 * u), wide = Math.max(2.5, 3.4 * u), a = R * 0.5; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const [from, to, t] of [[R * 0.02, a, thin], [a, R * 0.98, wide]]) { if (y < 0 && t === wide) continue; g.fillStyle = 'rgba(4,5,6,.92)'; g.fillRect(cx + (x < 0 ? -to : x ? from : -t / 2), cy + (y < 0 ? -to : y ? from : -t / 2), x ? to - from : t, y ? to - from : t); }
      for (let i = 1; i < 5; i++) { g.fillRect(cx - 4 * u, cy + i * a / 5, 8 * u, thin); g.fillRect(cx - i * a / 5, cy - 4 * u, thin, 8 * u); g.fillRect(cx + i * a / 5, cy - 4 * u, thin, 8 * u); } g.globalAlpha = 1;
    }
    if (s.hp < 45 && !s.dead) { const a = (1 - s.hp / 45) * (0.36 + 0.08 * Math.sin(now * 6)), r = g.createRadialGradient(cx, cy, Math.min(w, h) * 0.36, cx, cy, Math.hypot(w, h) * 0.56); r.addColorStop(0, 'rgba(110,14,6,0)'); r.addColorStop(1, `rgba(110,14,6,${a.toFixed(3)})`); this.rect(0, 0, w, h, r); }
    for (const d of s.hurts) { const a = clamp(1 - d.t / 0.9, 0, 1), R = Math.min(w, h) * 0.17; g.save(); g.translate(cx, cy); g.rotate(d.angle); g.strokeStyle = `rgba(226,72,48,${a})`; g.lineWidth = 3 * u; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2 - 0.3, -Math.PI / 2 + 0.3); g.stroke(); g.restore(); }
    if (!s.dead) { // the crosshair opens up as the gun gets less steady
      if (s.ads < 0.6) { const gap = (4 + s.spread * 13) * u, l = 6 * u; g.globalAlpha = 1 - s.ads / 0.6; for (const [c, t] of [['rgba(0,0,0,.55)', 3], [PAPER, 1.4]]) { g.strokeStyle = c; g.lineWidth = t * Math.max(1, u); g.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1]]) { g.moveTo(cx + x * gap, cy + y * gap); g.lineTo(cx + x * (gap + l), cy + y * (gap + l)); } g.stroke(); } g.globalAlpha = 1; }
      const d = Math.max(2, 2 * u); this.rect(cx - d / 2, cy - d / 2, d, d, s.ads > 0.5 ? AMBER : PAPER);
    }
    this.marker(cx, cy, s.marker, u);
    const pool = (...a) => this.pool(...a); // soft shade so thin type reads over bright floors
    pool(0, h, 330 * u, 130 * u, 0.6); pool(w, s.touch ? h - 240 * u : h, 215 * u, 125 * u, 0.6); pool(cx, 0, 330 * u, 105 * u, 0.62); if (s.feed.length) pool(w, m * (tall ? 3.4 : 0.62), 420 * u, (50 + s.feed.length * 24) * u, 0.55);
    // Health, bottom left: a thin number and a hairline
    const hy = h - m, low = s.hp < 35, bw = 132 * u, nw = this.text(String(s.hp), m, hy, 46 * u, low ? RED : PAPER, { f: 'thin', shadow: true }), hx = m + Math.max(nw, 56 * u) + 14 * u; this.rect(hx, hy - 4 * u, bw, 3 * u, 'rgba(0,0,0,.5)'); this.rect(hx, hy - 4 * u, bw, 1.5 * u, 'rgba(236,231,218,.28)'); this.rect(hx, hy - 4.5 * u, bw * s.hp / 100, 3 * u, low ? RED : PAPER); if (s.shield) this.text('SHIELD', hx, hy - 14 * u, 11 * u, AMBER, { shadow: true });
    // Ammo, bottom right (above the thumb buttons on a phone)
    const ay = s.touch ? h - m - 232 * u : hy, lowA = s.ammo <= s.mag * 0.25, aw = this.text(String(s.mag), w - m, ay, 19 * u, SOFT, { f: 'thin', align: 'right', shadow: true }); this.rect(w - m - aw - 9 * u, ay - 20 * u, 1, 22 * u, DIM); this.text(String(s.ammo), w - m - aw - 17 * u, ay, 46 * u, lowA ? RED : PAPER, { f: 'thin', align: 'right', shadow: true }); this.text(UP(s.gunName), w - m, ay - 46 * u, 11 * u, SOFT, { align: 'right', shadow: true });
    if (s.reload > 0) { const W = 64 * u, Y = cy + 40 * u; this.rect(cx - W / 2, Y, W, 2 * u, 'rgba(0,0,0,.5)'); this.rect(cx - W / 2, Y, W * s.reload, 2 * u, PAPER); this.text('RELOADING', cx, Y + 18 * u, 10.5 * u, SOFT, { align: 'center', shadow: true }); } else if (s.ammo === 0 && !s.dead) this.text('RELOAD', cx, cy + 50 * u, 13 * u, RED, { align: 'center', shadow: true }); else if (lowA && !s.touch && !s.dead) this.text('R  RELOAD', cx, cy + 50 * u, 11 * u, SOFT, { align: 'center', shadow: true });
    // Clock and race to the limit, top centre
    const ty = m * 0.62 + 24 * u; this.text(s.clock, cx, ty, 27 * u, s.hurry ? RED : PAPER, { f: 'thin', align: 'center', shadow: true, track: 0.04 }); this.text(String(s.score), cx - 56 * u, ty, 27 * u, AMBER, { f: 'thin', align: 'right', shadow: true }); this.text(String(s.lead), cx + 56 * u, ty, 27 * u, PAPER, { f: 'thin', shadow: true }); this.text('YOU', cx - 86 * u, ty - 3 * u, 11 * u, SOFT, { align: 'right', shadow: true }); this.text(s.leadName, cx + 86 * u, ty - 3 * u, 11 * u, SOFT, { max: 110 * u, shadow: true }); const L = 84 * u; this.rect(cx - L, ty + 9 * u, L * 2, 1, 'rgba(236,231,218,.22)'); this.rect(cx - L * clamp(s.score / s.limit, 0, 1), ty + 8.5 * u, L * clamp(s.score / s.limit, 0, 1), 2, AMBER); this.rect(cx, ty + 8.5 * u, L * clamp(s.lead / s.limit, 0, 1), 2, PAPER);
    s.feed.forEach((f, i) => { const fs = 13.5 * u, Y = m * (tall ? 3.4 : 0.62) + 20 * u + i * 21 * u; g.globalAlpha = clamp((6 - f.t) * 2, 0, 1); let X = w - m; X -= this.text(UP(f.who), X, Y, fs, f.me ? RED : PAPER, { align: 'right', shadow: true }) + 9 * u; if (f.head) { g.strokeStyle = AMBER; g.lineWidth = 1.4 * u; g.beginPath(); g.arc(X - 5 * u, Y - fs * 0.36, 4 * u, 0, 6.283); g.stroke(); this.rect(X - 6 * u, Y - fs * 0.36 - 1 * u, 2 * u, 2 * u, AMBER); X -= 18 * u; } X -= this.text(UP(f.gun), X, Y, fs * 0.8, SOFT, { align: 'right', shadow: true }) + 9 * u; this.text(UP(f.by), X, Y, fs, f.mine ? AMBER : PAPER, { align: 'right', shadow: true }); g.globalAlpha = 1; });
    if (s.banner && s.banner.t < 1.6) { const b = s.banner, k = ease(b.t / 0.16); g.globalAlpha = clamp((1.6 - b.t) * 3.5, 0, 1); const Y = h * (tall ? 0.2 : 0.225); pool(cx, Y - 4 * u, 230 * u, 62 * u, 0.6 * g.globalAlpha); const tw = this.text(UP(b.title), cx, Y, 34 * u, PAPER, { f: 'thin', align: 'center', shadow: true, track: 0.05 + (1 - k) * 0.35 }); this.rect(cx - tw / 2 * k, Y + 10 * u, tw * k, 1.5 * u, b.good ? AMBER : RED); if (b.sub) this.text(UP(b.sub), cx, Y + 31 * u, 13 * u, AMBER, { align: 'center', shadow: true }); g.globalAlpha = 1; }
    if (s.dead) { const a = ease(s.dead.t * 1.4); g.globalAlpha = a; this.fade(0, h * 0.52, w, h * 0.48, [[0, 0], [1, 0.9]], false); const Y = h * 0.8, t = s.dead.by ? s.dead.by + ' GOT YOU' : 'YOU ARE DOWN'; this.text(UP(t), cx, Y, 58 * u, PAPER, { f: 'thin', align: 'center', max: w - 40, shadow: true, track: 0.03 + (1 - a) * 0.1 }); this.text(UP(s.dead.how), cx, Y + 28 * u, 13 * u, SOFT, { align: 'center' }); const W = 180 * u; this.rect(cx - W / 2, Y + 48 * u, W, 1.5 * u, LINE); this.rect(cx - W / 2, Y + 47.5 * u, W * clamp(s.dead.t / s.dead.wait, 0, 1), 2.5 * u, AMBER); g.globalAlpha = 1; }
    if (s.board) { const W = Math.min(620 * u, w - 30); this.rect(0, 0, w, h, 'rgba(5,6,7,.66)'); this.board(s, cx - W / 2, h * 0.2, W, u); }
    if (s.touch) this.thumbs(s, u); if (s.notice) this.text(UP(s.notice), cx, h - m - 58 * u, 13 * u, AMBER, { align: 'center', shadow: true });
  }
  marker(cx, cy, k, u) { // four short ticks for a hit, warm for the head; for a kill they turn red, land wider and send out a ring
    if (!k) return; const { g } = this, kill = k.kill, life = kill ? 0.46 : 0.2, t = k.t / life; if (t >= 1) return; const v = Math.max(1, u);
    const pop = 1 + Math.max(0, 1 - t * 5) * 0.6, a = (kill ? 8 : 5) * v * pop, b = (kill ? 19 : 12) * v * pop; g.globalAlpha = 1 - Math.max(0, t - 0.5) * 2; g.lineCap = 'butt';
    for (const [c, l] of [['rgba(0,0,0,.6)', kill ? 4.6 : 3.4], [kill ? '#ee4a33' : k.head ? AMBER : '#fff', kill ? 2.6 : 1.7]]) { g.strokeStyle = c; g.lineWidth = l * v; g.beginPath(); for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(cx + x * a * 0.72, cy + y * a * 0.72); g.lineTo(cx + x * b * 0.72, cy + y * b * 0.72); } g.stroke(); }
    if (kill) { g.strokeStyle = `rgba(238,74,51,${((1 - t) * 0.8).toFixed(3)})`; g.lineWidth = 1.4 * v; g.beginPath(); g.arc(cx, cy, (16 + 20 * ease(t)) * v, 0, 6.283); g.stroke(); } g.globalAlpha = 1;
  }
  thumbs(s, u) {
    const { w, h, g } = this, ring = (x, y, r, t, on) => { g.fillStyle = on ? 'rgba(227,162,60,.4)' : 'rgba(5,6,7,.3)'; g.strokeStyle = 'rgba(236,231,218,.42)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); g.stroke(); if (t) this.text(UP(t), x, y + r * 0.13, Math.max(10, r * 0.3), PAPER, { align: 'center' }); }; const B = s.touch.buttons = { fire: [w - 92 * u, h - 104 * u, 58 * u, 'Fire'], aim: [w - 214 * u, h - 78 * u, 38 * u, 'Aim'], reload: [w - 210 * u, h - 176 * u, 36 * u, 'Load'], jump: [w - 60 * u, h - 214 * u, 36 * u, 'Jump'], pause: [44 * u, 44 * u, 26 * u, ''] };
    for (const k in B) ring(...B[k], s.touch.on?.[k]); const [px, py] = B.pause; this.rect(px - 6 * u, py - 8 * u, 3 * u, 16 * u, PAPER); this.rect(px + 3 * u, py - 8 * u, 3 * u, 16 * u, PAPER); const st = s.touch.stick; if (st) { ring(st.x, st.y, 62 * u); ring(st.x + st.dx * 50 * u, st.y + st.dy * 50 * u, 26 * u, '', true); } else ring(118 * u, h - 170 * u, 62 * u, 'Move');
  }
  // In a headset there are three small signs: health and time near the lower edge, news above the fight, ammo beside the gun
  pool(x, y, rx, ry, k) { const { g } = this; g.save(); g.translate(x, y); g.scale(rx, ry); const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(5,6,7,${k})`); r.addColorStop(0.55, `rgba(5,6,7,${k * 0.6})`); r.addColorStop(1, 'rgba(5,6,7,0)'); this.rect(-1, -1, 2, 2, r); g.restore(); }
  strip(s) {
    const { w, h, g } = this, y = 112, low = s.hp < 35; g.clearRect(0, 0, w, h); this.pool(170, 84, 170, 76, 0.8); this.pool(w * 0.64, 92, 300, 62, 0.75);
    const nw = this.text(String(s.hp), 24, y, 92, low ? RED : PAPER, { shadow: true, track: 0.02 }); this.rect(24, y + 14, 250, 4, LINE); this.rect(24, y + 13, 250 * s.hp / 100, 6, low ? RED : PAPER); if (s.shield) this.text('SHIELD', 38 + nw, y, 26, AMBER, { shadow: true });
    this.text(s.clock, w * 0.64, y, 56, s.hurry ? RED : PAPER, { align: 'center', shadow: true, track: 0.04 }); this.text(String(s.score), w * 0.64 - 112, y, 56, AMBER, { align: 'right', shadow: true, track: 0.02 }); this.text(String(s.lead), w * 0.64 + 112, y, 56, PAPER, { shadow: true, track: 0.02 });
  }
  news(s) {
    const { w, h, g } = this; g.clearRect(0, 0, w, h); this.pool(w / 2, 120, w * 0.46, 116, 0.72); const [a, b] = s.dead ? [s.dead.by ? s.dead.by + ' got you' : 'You are down', 'Back in ' + Math.max(1, Math.ceil(s.dead.wait - s.dead.t))] : s.banner && s.banner.t < 1.7 ? [s.banner.title, s.banner.sub] : [s.notice, ''];
    this.text(UP(a), w / 2, 136, s.dead || s.banner ? 84 : 48, PAPER, { align: 'center', shadow: true, track: 0.05, max: w - 60 }); if (b) this.text(UP(b), w / 2, 192, 36, AMBER, { align: 'center', shadow: true });
  }
  tag(s) {
    const { w, h, g } = this; g.clearRect(0, 0, w, h); this.pool(w / 2, h / 2, w / 2, h / 2, 0.8); if (s.reload > 0) { this.rect(48, 62, 160, 5, LINE); this.rect(48, 62, 160 * s.reload, 5, AMBER); return; }
    const c = s.ammo <= s.mag * 0.25 ? RED : PAPER, m = this.text(String(s.mag), w - 34, 90, 38, SOFT, { align: 'right', shadow: true, track: 0.02 }); this.text(String(s.ammo), w - 48 - m, 90, 78, c, { align: 'right', shadow: true, track: 0.02 });
  }
}
