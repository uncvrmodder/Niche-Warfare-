// Every screen of the game, drawn on a canvas so the same menus work on a monitor, a phone and a panel in VR.
const INK = '#0b0c0c', PAPER = '#e7e0cd', RED = '#d43b2a', AMBER = '#dc9c2c', DIM = 'rgba(231,224,205,.62)', LINE = 'rgba(231,224,205,.2)';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export async function loadFonts() { await Promise.all([['Stencil', 'stencil', 800], ['Barlow', 'barlow500', 500], ['Barlow', 'barlow700', 700]].map(async ([f, file, weight]) => { try { const x = new FontFace(f, `url(${new URL('./media/' + file + '.woff2', import.meta.url).href})`, { weight: String(weight) }); await x.load(); document.fonts.add(x); } catch { /* the fallback font is fine */ } })); }

export class UI {
  constructor(act) { this.act = act; this.hot = null; this.spots = []; this.down = null; this.pad = null; this.t = 0; }
  begin(g, w, h) { this.g = g; this.w = w; this.h = h; this.spots = []; g.textBaseline = 'alphabetic'; }
  // ---- Drawing helpers
  font(size, face = 'Barlow', weight = face === 'Stencil' ? 800 : 700) { this.g.font = `${weight} ${size}px ${face}, "Arial Narrow", sans-serif`; }
  text(t, x, y, size, color = PAPER, { face, weight, align = 'left', max, shadow } = {}) { const g = this.g; this.font(size, face, weight); g.textAlign = align; if (shadow) { g.fillStyle = 'rgba(0,0,0,.7)'; g.fillText(t, x + size * 0.05, y + size * 0.06, max); } g.fillStyle = color; g.fillText(t, x, y, max); return this.g.measureText(t).width; }
  rect(x, y, w, h, c) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); }
  frame(x, y, w, h, c, l = 2) { this.g.strokeStyle = c; this.g.lineWidth = l; this.g.strokeRect(x + l / 2, y + l / 2, w - l, h - l); }
  spot(id, x, y, w, h, o = {}) { this.spots.push({ id, x, y, w, h, ...o }); return this.hot === id; }
  button(id, label, x, y, w, h, { kind = 'line', size = h * 0.42, off, on } = {}) {
    const hot = !off && this.spot(id, x, y, w, h), g = this.g; g.globalAlpha = off ? 0.38 : 1;
    if (kind === 'main') this.rect(x, y, w, h, hot ? '#ee5140' : RED); else if (on) this.rect(x, y, w, h, PAPER); else { this.rect(x, y, w, h, hot ? 'rgba(231,224,205,.16)' : 'rgba(11,12,12,.55)'); this.frame(x, y, w, h, hot ? PAPER : LINE, Math.max(1, h * 0.03)); }
    this.text(label, x + w / 2, y + h / 2 + size * 0.34, size, on ? INK : kind === 'main' ? '#fff' : PAPER, { align: 'center', max: w - 10 }); g.globalAlpha = 1;
  }
  arrow(id, x, y, s, dir) { const hot = this.spot(id, x, y, s, s), g = this.g; this.rect(x, y, s, s, hot ? PAPER : 'rgba(11,12,12,.55)'); this.frame(x, y, s, s, hot ? PAPER : LINE, 2); g.strokeStyle = hot ? INK : PAPER; g.lineWidth = s * 0.08; g.lineCap = 'square'; g.beginPath(); g.moveTo(x + s * (0.5 - dir * 0.1), y + s * 0.3); g.lineTo(x + s * (0.5 + dir * 0.1), y + s * 0.5); g.lineTo(x + s * (0.5 - dir * 0.1), y + s * 0.7); g.stroke(); }
  stepper(id, label, value, x, y, w, h, u) { this.text(label, x, y + h * 0.66, h * 0.42, DIM, { weight: 500 }); const s = h; this.arrow(id + '-', x + w - s * 2 - 96 * u, y, s, -1); this.arrow(id + '+', x + w - s, y, s, 1); this.text(value, x + w - s - 48 * u, y + h * 0.66, h * 0.45, PAPER, { align: 'center', max: 92 * u }); }
  slider(id, label, v, x, y, w, h) { const g = this.g, bx = x + w * 0.42, bw = w * 0.58, hot = this.spot(id, bx - 10, y, bw + 20, h, { drag: 1, x0: bx, x1: bx + bw }); this.text(label, x, y + h * 0.66, h * 0.44, DIM, { weight: 500 }); this.rect(bx, y + h / 2 - 2, bw, 4, LINE); this.rect(bx, y + h / 2 - 2, bw * v, 4, PAPER); this.rect(bx + bw * v - h * 0.09, y + h * 0.18, h * 0.18, h * 0.64, hot ? RED : PAPER); }

  // ---- Input. Coordinates are in the units the screen was drawn in.
  over(x, y) { for (let i = this.spots.length - 1; i >= 0; i--) { const s = this.spots[i]; if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return s; } return null; }
  move(x, y) { if (this.down?.drag) { this.act(this.down.id, clamp((x - this.down.x0) / (this.down.x1 - this.down.x0), 0, 1)); return true; } const s = this.over(x, y), id = s?.id ?? null, changed = id !== this.hot; this.hot = id; if (changed && id) this.act('hover'); return changed; }
  press(x, y) { this.down = this.over(x, y); if (this.down?.drag) this.move(x, y); }
  release(x, y) { const d = this.down; this.down = null; if (!d || d.drag) return; if (this.over(x, y)?.id === d.id) this.act(d.id); }

  // ---- Front screen -----------------------------------------------------------------------------------
  menu(s) {
    const { w, h, g } = this, tall = h > w * 1.05 && !s.panel; if (tall) return this.menuTall(s);
    const u = clamp(Math.min(w / 1280, h / 720), 0.5, 2.2), m = 48 * u, cw = 372 * u;
    if (!s.panel) { const a = g.createLinearGradient(0, 0, cw + m * 4, 0); a.addColorStop(0, 'rgba(8,9,9,.93)'); a.addColorStop(0.62, 'rgba(8,9,9,.72)'); a.addColorStop(1, 'rgba(8,9,9,0)'); this.rect(0, 0, cw + m * 4, h, a); }
    const k = Math.min(1, (h - 40 * u) / (680 * u)), v = u * k; let y = m * k + 82 * v;
    this.text('NICHE', m, y, 118 * v, PAPER, { face: 'Stencil', max: cw }); this.text('WARFARE', m, y + 84 * v, 88 * v, RED, { face: 'Stencil', max: cw }); y += 118 * v;
    this.tabs(s, m, y, cw, 48 * v); y += 66 * v;
    y = s.mode === 'online' ? this.onlineForm(s, m, y, cw, v) : this.soloForm(s, m, y, cw, v);
    y = Math.max(y + 8 * v, h - m * k - 122 * v); this.button('play', s.busy ?? (s.panel ? 'Play' : s.vrOK ? 'Play on this screen' : 'Play'), m, y, cw, 62 * v, { kind: 'main', size: 27 * v });
    if (!s.panel) { this.button('vr', s.vrOK ? 'Enter VR' : 'No headset found', m, y + 72 * v, cw * 0.62, 50 * v, { off: !s.vrOK, size: 21 * v }); this.button('controls', 'Controls', m + cw * 0.62 + 8 * v, y + 72 * v, cw * 0.38 - 8 * v, 50 * v, { size: 21 * v }); } else this.button('close', 'Back', m, y + 72 * v, cw, 50 * v, { size: 21 * v });
    const lw = 356 * u, lx = w - m - lw; const ly = Math.max(m * 0.8, h - m * k - 372 * v); this.label(s, lx, ly, lw, v); this.roster(s, lx, m * k, lw, ly - m * k - 14 * v, v);
    this.extras(s, u);
  }
  menuTall(s) {
    const { w, h, g } = this, u = clamp(w / 420, 0.7, 2.4), m = 18 * u, cw = w - m * 2, top = h - Math.min(h * 0.56, 430 * u);
    const a = g.createLinearGradient(0, top - 90 * u, 0, top + 30 * u); a.addColorStop(0, 'rgba(8,9,9,0)'); a.addColorStop(1, 'rgba(8,9,9,.9)'); this.rect(0, top - 90 * u, w, h - top + 90 * u, a);
    this.text('NICHE', m, m + 40 * u, 54 * u, PAPER, { face: 'Stencil', shadow: 1 }); this.text('WARFARE', m, m + 80 * u, 42 * u, RED, { face: 'Stencil', shadow: 1 });
    let y = top; this.arrow('who-', m, y, 44 * u, -1); this.arrow('who+', w - m - 44 * u, y, 44 * u, 1); this.text(s.names[s.who], w / 2, y + 22 * u, 28 * u, PAPER, { align: 'center', max: cw - 110 * u }); this.text(s.gun.name + ', ' + s.gun.type, w / 2, y + 42 * u, 15 * u, DIM, { align: 'center', weight: 500, max: cw - 110 * u }); y += 54 * u;
    y = this.fits(s, m, y, cw, u) + 6 * u; this.tabs(s, m, y, cw, 42 * u); y += 52 * u; y = s.mode === 'online' ? this.onlineForm(s, m, y, cw, u * 0.92) : this.soloForm(s, m, y, cw, u * 0.92);
    y = h - m - 56 * u; const vr = s.vrOK ? 120 * u : 0; this.button('play', s.busy ?? 'Play', m, y, cw - vr - 98 * u, 56 * u, { kind: 'main', size: 25 * u }); if (vr) this.button('vr', 'Enter VR', w - m - vr - 90 * u, y, vr - 8 * u, 56 * u, { size: 20 * u }); this.button('controls', 'Controls', w - m - 90 * u, y, 90 * u, 56 * u, { size: 18 * u });
    this.extras(s, u);
  }
  tabs(s, x, y, w, h) { ['solo', 'online'].forEach((id, i) => { const X = x + i * w / 2, on = s.mode === id, hot = this.spot('mode-' + id, X, y, w / 2, h); this.text(i ? 'With friends' : 'Solo', X + w / 4, y + h * 0.66, h * 0.5, on ? PAPER : hot ? '#fff' : DIM, { align: 'center' }); this.rect(X, y + h - 3, w / 2, on ? 4 : 1, on ? RED : LINE); }); }
  soloForm(s, x, y, w, u) { const h = 40 * u; this.stepper('bots', 'Opponents', String(s.bots), x, y, w, h, u); this.stepper('skill', 'Difficulty', s.skills[s.skill], x, y + 50 * u, w, h, u); return y + 100 * u; }
  onlineForm(s, x, y, w, u) {
    const h = 42 * u, field = (id, label, v, Y, hint) => { this.text(label, x, Y + h * 0.64, h * 0.42, DIM, { weight: 500 }); const hot = this.spot(id, x + w * 0.34, Y, w * 0.66, h); this.rect(x + w * 0.34, Y, w * 0.66, h, 'rgba(11,12,12,.6)'); this.frame(x + w * 0.34, Y, w * 0.66, h, hot ? PAPER : LINE, 2); this.text(v || hint, x + w * 0.34 + 12 * u, Y + h * 0.66, h * 0.5, v ? PAPER : DIM, { max: w * 0.62 }); };
    if (!s.onlineOK) { this.lines(s.onlineNote, x, y + 20 * u, w, 18 * u, DIM); return y + 100 * u; }
    field('edit-name', 'Your name', s.name, y, 'Tap to type'); field('edit-room', 'Room code', s.room, y + 50 * u, 'PUBLIC'); this.button('new-room', 'New private room', x, y + 100 * u, w * 0.5 - 4 * u, 38 * u, { size: 17 * u }); this.button('copy', s.copied ? 'Link copied' : 'Copy invite link', x + w * 0.5 + 4 * u, y + 100 * u, w * 0.5 - 4 * u, 38 * u, { size: 17 * u }); this.stepper('bots', 'Bots fill in', String(s.bots), x, y + 146 * u, w, 36 * u, u); return y + 188 * u;
  }
  lines(t, x, y, w, size, color) { this.font(size, 'Barlow', 500); const words = t.split(' '); let l = ''; for (const k of words) { if (this.g.measureText(l + k).width > w) { this.text(l, x, y, size, color, { weight: 500 }); y += size * 1.35; l = ''; } l += k + ' '; } this.text(l, x, y, size, color, { weight: 500 }); return y; }
  roster(s, x, y, w, h, u) { // the cast, as a numbered loading list in two columns
    const n = s.names.length, col = n > 5 ? 2 : 1, per = Math.ceil(n / col), row = Math.min(44 * u, h / per), cw = (w - (col - 1) * 5 * u) / col, top = y + h - row * per; if (row < 14 * u) return;
    s.names.forEach((name, i) => { const X = x + Math.floor(i / per) * (cw + 5 * u), Y = top + (i % per) * row, on = i === s.who, hot = this.spot('who-' + i, X, Y, cw, row - 4 * u); this.rect(X, Y, cw, row - 4 * u, on ? RED : hot ? 'rgba(231,224,205,.2)' : 'rgba(8,9,9,.66)'); this.text(String(i + 1).padStart(2, '0'), X + 10 * u, Y + row * 0.6, row * 0.4, on ? '#fff' : DIM, { face: 'Stencil' }); this.text(name, X + 42 * u, Y + row * 0.61, row * 0.47, on ? '#fff' : PAPER, { max: cw - 50 * u }); });
  }
  label(s, x, y, w, u) { // a shipping label for whoever is picked
    const g = this.g, h = 372 * u, p = 18 * u; this.rect(x, y, w, h, PAPER); this.frame(x + 6 * u, y + 6 * u, w - 12 * u, h - 12 * u, INK, 2 * u);
    this.text(s.names[s.who], x + p, y + 52 * u, 42 * u, INK, { face: 'Stencil', max: w - p * 2 }); this.rect(x + 6 * u, y + 66 * u, w - 12 * u, 2 * u, INK);
    this.text(s.gun.name, x + p, y + 96 * u, 25 * u, INK, { max: w * 0.6 }); this.text(s.gun.type, x + w - p, y + 96 * u, 19 * u, 'rgba(11,12,12,.65)', { align: 'right', weight: 500 });
    s.gun.bars.forEach(([k, v, t], i) => { const Y = y + 126 * u + i * 27 * u; this.text(k, x + p, Y, 17 * u, 'rgba(11,12,12,.75)', { weight: 500 }); const bx = x + w * 0.34, bw = w * 0.42; for (let j = 0; j < 14; j++) this.rect(bx + j * bw / 14, Y - 12 * u, bw / 14 - 2 * u, 13 * u, j < Math.round(v * 14) ? INK : 'rgba(11,12,12,.14)'); this.text(t, x + w - p, Y, 17 * u, INK, { align: 'right' }); });
    this.rect(x + 6 * u, y + 226 * u, w - 12 * u, 2 * u, INK); this.fits(s, x + p, y + 240 * u, w - p * 2, u, true, h - 252 * u);
  }
  fits(s, x, y, w, u, dark, room = 999) { const n = s.fits.length, col = n > 3 ? 2 : dark ? 1 : n, rows = Math.ceil(n / col), h = Math.min(34 * u, (room - 8 * u) / rows - 5 * u), cw = (w - (col - 1) * 6 * u) / col; s.fits.forEach((f, i) => { const X = x + (i % col) * (cw + 6 * u), Y = y + Math.floor(i / col) * (h + 5 * u), on = i === s.fit, hot = this.spot('fit-' + i, X, Y, cw, h); this.rect(X, Y, cw, h, on ? (dark ? INK : PAPER) : hot ? (dark ? 'rgba(11,12,12,.2)' : 'rgba(231,224,205,.2)') : 'rgba(0,0,0,.08)'); this.frame(X, Y, cw, h, dark ? INK : LINE, 1.5 * u); this.text(f, X + cw / 2, Y + h * 0.68, h * 0.52, on ? (dark ? PAPER : INK) : dark ? INK : PAPER, { align: 'center', max: cw - 8 }); }); return y + rows * (h + 5 * u); }
  extras(s, u) { if (s.controls) this.controls(s, u); if (s.edit) this.keys(s, u); }
  controls(s, u) {
    const { w, h } = this, W = Math.min(w - 24, 760 * u), H = Math.min(h - 24, 430 * u), x = (w - W) / 2, y = (h - H) / 2; this.spots = []; this.rect(0, 0, w, h, 'rgba(0,0,0,.72)'); this.rect(x, y, W, H, '#111312'); this.frame(x, y, W, H, LINE, 2); this.spot('controls', 0, 0, w, h);
    const rows = s.touch ? [['', 'Touch', 'Headset'], ['Move', 'Left thumb, push far to sprint', 'Left stick, click it to sprint'], ['Look and turn', 'Drag on the right side', 'Your head, right stick turns'], ['Shoot, aim', 'Fire and Aim buttons', 'Right trigger'], ['Steady a long gun', '', 'Left grip near the barrel'], ['Reload', 'Load button', 'B, or point the gun down'], ['Jump, crouch', 'Jump button', 'A, or really crouch'], ['Menu', 'Top left button', 'Left Y'], ['Scores', 'In the menu', 'Left X']] : [['', 'Keyboard and mouse', 'Headset'], ['Move', 'W A S D, Shift sprints', 'Left stick, click it to sprint'], ['Look and turn', 'Mouse', 'Your head, right stick turns'], ['Shoot, aim', 'Left click, right click', 'Right trigger'], ['Steady a long gun', '', 'Left grip near the barrel'], ['Reload', 'R', 'B, or point the gun down'], ['Jump, crouch', 'Space, Ctrl', 'A, or really crouch'], ['Scores', 'Tab', 'Left X'], ['Menu', 'Esc or P', 'Left Y'], ['Third person', 'V', '']], r = H / (rows.length + 1.2);
    rows.forEach((q, i) => { const Y = y + r * (i + 0.95); q.forEach((t, j) => this.text(t, x + W * [0.04, 0.3, 0.64][j], Y, r * (i ? 0.46 : 0.52), i === 0 ? RED : j ? PAPER : DIM, { weight: i && j ? 500 : 700, max: W * (j === 0 ? 0.25 : j === 1 ? 0.32 : 0.33) })); if (i) this.rect(x + W * 0.04, Y - r * 0.68, W * 0.92, 1, LINE); });
  }
  keys(s, u) { // type a name or a room code with a mouse, a thumb or a laser pointer
    const { w, h } = this, k = Math.min(56 * u, (w - 40) / 10.5), W = k * 10 + 24, H = k * 6.1, x = (w - W) / 2, y = Math.max(8, (h - H) / 2); this.spots = []; this.rect(0, 0, w, h, 'rgba(0,0,0,.72)'); this.spot('edit-done', 0, 0, w, h); this.rect(x, y, W, H, '#111312'); this.frame(x, y, W, H, LINE, 2); this.spot('none', x, y, W, H);
    this.text(s.edit === 'room' ? 'Room code' : 'Your name', x + 14, y + k * 0.5, k * 0.36, DIM, { weight: 500 }); this.text((s[s.edit] || '') + (Math.floor(this.t * 2) % 2 ? '|' : ''), x + 14, y + k * 1.12, k * 0.62, PAPER);
    [...'1234567890'].forEach((c, i) => this.button('key-' + c, c, x + 12 + i * k, y + k * 1.4, k - 5, k - 5, { size: k * 0.46 })); ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].forEach((l, r) => [...l].forEach((c, i) => this.button('key-' + c, c, x + 12 + (i + r * 0.5) * k, y + k * (2.4 + r), k - 5, k - 5, { size: k * 0.46 }))); this.button('key-back', 'Del', x + 12 + 8.5 * k, y + k * 4.4, k * 1.5 - 5, k - 5, { size: k * 0.38 }); this.button('edit-done', 'Done', x + 12, y + k * 5.4 - 1, W - 24, k * 0.62, { kind: 'main', size: k * 0.38 });
  }

  // ---- Pause and results --------------------------------------------------------------------------------
  pause(s) {
    const { w, h } = this, u = clamp(Math.min(w / (s.panel ? 900 : 480), h / 640), 0.45, 2), cw = Math.min(400 * u, w - 30), x = s.panel ? 60 * u : (w - cw) / 2; if (!s.panel) this.rect(0, 0, w, h, 'rgba(7,8,8,.74)'); let y = h / 2 - 250 * u;
    this.text(s.solo ? 'Paused' : 'Menu', x, y + 48 * u, 62 * u, PAPER, { face: 'Stencil' }); if (!s.solo) this.text('Room ' + s.room + ' keeps playing', x, y + 76 * u, 19 * u, DIM, { weight: 500 }); y += 96 * u;
    for (const [id, t, k] of [['resume', 'Back to the match', 'main'], ['change', 'Change character'], ['controls', 'Controls'], ['leave', s.solo ? 'End match' : 'Leave room']]) { this.button(id, t, x, y, cw, 52 * u, { kind: k, size: 23 * u }); y += 61 * u; }
    y += 6 * u; this.slider('volume', 'Volume', s.volume, x, y, cw, 38 * u); y += 44 * u; if (!s.panel) this.slider('sens', 'Look speed', s.sens, x, y, cw, 38 * u); else this.stepper('turn', 'Turning', s.turn, x, y, cw, 38 * u, u);
    if (s.panel) this.board(s, w * 0.52, h * 0.12, w * 0.42, u * 0.95); this.extras(s, u);
  }
  board(s, x, y, w, u, title = 'Scores') {
    const r = 38 * u; this.text(title, x, y + 34 * u, 44 * u, PAPER, { face: 'Stencil', max: w * 0.62 }); this.text('Kills', x + w * 0.8, y + 34 * u, 18 * u, DIM, { align: 'right', weight: 500 }); this.text('Downs', x + w, y + 34 * u, 18 * u, DIM, { align: 'right', weight: 500 }); y += 50 * u;
    s.rows.forEach((p, i) => { const Y = y + i * r; this.rect(x, Y, w, r - 3 * u, p.me ? RED : i % 2 ? 'rgba(231,224,205,.05)' : 'rgba(231,224,205,.1)'); this.text(String(i + 1), x + 12 * u, Y + r * 0.63, r * 0.42, p.me ? '#fff' : DIM, { face: 'Stencil' }); const n = this.text(p.name, x + 42 * u, Y + r * 0.64, r * 0.5, '#fff', { max: w * 0.34 }); this.text(p.who, x + Math.max(w * 0.4, 52 * u + Math.min(n, w * 0.34)), Y + r * 0.62, r * 0.4, p.me ? 'rgba(255,255,255,.8)' : DIM, { weight: 500, max: w * 0.27 }); this.text(String(p.score), x + w * 0.8, Y + r * 0.65, r * 0.55, '#fff', { align: 'right' }); this.text(String(p.deaths), x + w - 12 * u, Y + r * 0.63, r * 0.46, DIM, { align: 'right', weight: 500 }); });
  }
  results(s) { const { w, h } = this, u = clamp(Math.min(w / 1000, h / 640), 0.42, 2), W = Math.min(620 * u, w - 30); this.rect(0, 0, w, h, 'rgba(7,8,8,.68)'); this.text(s.won ? 'You won' : s.rows[0].name + ' won', w / 2, h * 0.19, 84 * u, s.won ? RED : PAPER, { face: 'Stencil', align: 'center', max: w - 30 }); this.board(s, (w - W) / 2, h * 0.27, W, u, 'Final scores'); this.text('Next round in ' + s.next, w / 2, h * 0.93, 24 * u, DIM, { align: 'center', weight: 500 }); }

  // ---- In the match ----------------------------------------------------------------------------------------
  hud(s) {
    const { w, h, g } = this, tall = h > w, u = clamp(Math.min(w / (tall ? 620 : 1280), h / 720), 0.55, 2.2), m = 34 * u, cx = w / 2, cy = h / 2, now = s.now;
    if (s.hp < 45 && !s.dead) { const a = (1 - s.hp / 45) * (0.4 + 0.1 * Math.sin(now * 6)), r = g.createRadialGradient(cx, cy, Math.min(w, h) * 0.32, cx, cy, Math.hypot(w, h) * 0.56); r.addColorStop(0, 'rgba(120,10,4,0)'); r.addColorStop(1, `rgba(120,10,4,${a.toFixed(3)})`); this.rect(0, 0, w, h, r); }
    for (const d of s.hurts) { const a = clamp(1 - d.t / 0.9, 0, 1), R = Math.min(w, h) * 0.2; g.save(); g.translate(cx, cy); g.rotate(d.angle); g.strokeStyle = `rgba(222,48,32,${a})`; g.lineWidth = 9 * u; g.lineCap = 'butt'; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2 - 0.36, -Math.PI / 2 + 0.36); g.stroke(); g.restore(); }
    if (!s.dead && !s.third2) { // crosshair opens up as the gun gets less steady
      if (s.ads < 0.6) { const gap = (5 + s.spread * 15) * u, l = 9 * u; g.globalAlpha = 1 - s.ads / 0.6; for (const [c, t] of [['rgba(0,0,0,.65)', 4.4], [PAPER, 2]]) { g.strokeStyle = c; g.lineWidth = t * u; g.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + x * gap, cy + y * gap); g.lineTo(cx + x * (gap + l), cy + y * (gap + l)); } g.stroke(); } g.globalAlpha = 1; }
      this.rect(cx - 1.5 * u, cy - 1.5 * u, 3 * u, 3 * u, s.ads > 0.5 ? RED : PAPER);
    }
    this.marker(cx, cy, s.marker, u);
    // Health, bottom left
    const hy = h - m, bw = 250 * u * (tall ? 0.8 : 1), low = s.hp < 35; this.text(String(s.hp), m, hy, 58 * u, low ? RED : PAPER, { face: 'Stencil', shadow: 1 }); const hx = m + 100 * u; this.rect(hx - 2, hy - 20 * u, bw + 4, 16 * u, 'rgba(0,0,0,.6)'); this.rect(hx, hy - 18 * u, bw * s.hp / 100, 12 * u, low ? RED : PAPER); for (let i = 1; i < 4; i++) this.rect(hx + bw * i / 4 - 1, hy - 18 * u, 2, 12 * u, 'rgba(0,0,0,.6)'); if (s.shield) this.text('Spawn shield', hx, hy - 28 * u, 18 * u, AMBER, { shadow: 1 });
    // Ammo, bottom right (above the thumb buttons on a phone)
    const ay = s.touch ? h - m - 210 * u : hy; const lowA = s.ammo <= s.mag * 0.25; const aw = this.text(String(s.mag), w - m, ay, 28 * u, DIM, { align: 'right', shadow: 1 }); this.text(String(s.ammo), w - m - aw - 10 * u, ay, 74 * u, lowA ? RED : PAPER, { face: 'Stencil', align: 'right', shadow: 1 }); this.text(s.gunName, w - m, ay - 66 * u, 20 * u, DIM, { align: 'right', weight: 500, shadow: 1 });
    if (s.reload > 0) { const R = 26 * u; g.lineWidth = 5 * u; g.strokeStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(cx, cy + 62 * u, R, 0, 6.283); g.stroke(); g.strokeStyle = PAPER; g.beginPath(); g.arc(cx, cy + 62 * u, R, -Math.PI / 2, -Math.PI / 2 + 6.283 * s.reload); g.stroke(); } else if (s.ammo === 0 && !s.dead) this.text('Reload', cx, cy + 66 * u, 24 * u, RED, { align: 'center', shadow: 1 }); else if (lowA && !s.touch && !s.dead) this.text('R to reload', cx, cy + 66 * u, 20 * u, DIM, { align: 'center', shadow: 1 });
    // Clock and race to the limit, top centre
    const bx = 74 * u; this.rect(cx - bx * 2.1, m * 0.55, bx * 4.2, 46 * u, 'rgba(8,9,9,.62)'); this.text(s.clock, cx, m * 0.55 + 34 * u, 34 * u, s.hurry ? RED : PAPER, { face: 'Stencil', align: 'center' }); this.text(String(s.score), cx - bx * 1.1, m * 0.55 + 33 * u, 31 * u, RED, { align: 'right', face: 'Stencil' }); this.text('You', cx - bx * 1.95, m * 0.55 + 30 * u, 17 * u, DIM, { weight: 500 }); this.text(String(s.lead), cx + bx * 1.1, m * 0.55 + 33 * u, 31 * u, PAPER, { face: 'Stencil' }); this.text(s.leadName, cx + bx * 1.98, m * 0.55 + 30 * u, 17 * u, DIM, { align: 'right', weight: 500, max: bx * 0.62 }); this.text('First to ' + s.limit, cx, m * 0.55 + 64 * u, 16 * u, DIM, { align: 'center', weight: 500, shadow: 1 });
    s.feed.forEach((f, i) => { const fs = 19 * u, Y = m * (tall ? 3.8 : 0.9) + 18 * u + i * 29 * u, a = clamp((6 - f.t) * 2, 0, 1); g.globalAlpha = a; this.font(fs); const parts = [[f.by, f.mine ? RED : PAPER], ['  ' + f.gun + (f.head ? ', head' : '') + '  ', DIM], [f.who, f.me ? RED : PAPER]], tw = parts.reduce((n, [t]) => n + g.measureText(t).width, 0); this.rect(w - m - tw - 14 * u, Y - fs, tw + 20 * u, fs * 1.35, 'rgba(8,9,9,.6)'); let X = w - m - tw - 4 * u; for (const [t, c] of parts) X += this.text(t, X, Y, fs, c); g.globalAlpha = 1; });
    if (s.banner && s.banner.t < 1.7) { const b = s.banner, k = Math.min(1, b.t / 0.09), a = clamp((1.7 - b.t) * 3, 0, 1); g.globalAlpha = a; this.text(b.title, cx, cy + 128 * u, 46 * u * (1.35 - 0.35 * k), b.good ? PAPER : RED, { face: 'Stencil', align: 'center', shadow: 1 }); if (b.sub) this.text(b.sub, cx, cy + 156 * u, 22 * u, b.good ? AMBER : PAPER, { align: 'center', shadow: 1 }); g.globalAlpha = 1; }
    if (s.dead) { const a = clamp(s.dead.t * 1.6, 0, 1); g.globalAlpha = a; const gr = g.createLinearGradient(0, h * 0.58, 0, h); gr.addColorStop(0, 'rgba(6,7,7,0)'); gr.addColorStop(1, 'rgba(6,7,7,.86)'); this.rect(0, h * 0.58, w, h * 0.42, gr); this.text(s.dead.by ? s.dead.by + ' got you' : 'You are down', cx, h * 0.78, 56 * u, PAPER, { face: 'Stencil', align: 'center', max: w - 40, shadow: 1 }); this.text(s.dead.how, cx, h * 0.78 + 32 * u, 22 * u, DIM, { align: 'center', weight: 500 }); this.rect(cx - 130 * u, h * 0.78 + 52 * u, 260 * u, 6 * u, LINE); this.rect(cx - 130 * u, h * 0.78 + 52 * u, 260 * u * clamp(s.dead.t / s.dead.wait, 0, 1), 6 * u, RED); g.globalAlpha = 1; }
    if (s.board) { const W = Math.min(620 * u, w - 30); this.rect(cx - W / 2 - 20 * u, h * 0.17, W + 40 * u, (74 + s.rows.length * 38) * u, 'rgba(7,8,8,.82)'); this.board(s, cx - W / 2, h * 0.17 + 12 * u, W, u); }
    if (s.touch) this.thumbs(s, u, m);
    if (s.notice) this.text(s.notice, cx, h - m - 70 * u, 20 * u, AMBER, { align: 'center', shadow: 1 });
  }
  marker(cx, cy, k, u) { // white cross for a hit, amber for the head, a big red one with a ring for a kill
    if (!k) return; const { g } = this, kill = k.kill, life = kill ? 0.5 : 0.2, t = k.t / life; if (t >= 1) return;
    const pop = 1 + Math.max(0, 1 - t * 5) * 0.5, a = kill ? 13 * u * pop : 7 * u * pop, b = kill ? 30 * u * pop : 18 * u * pop; g.globalAlpha = 1 - Math.max(0, t - 0.5) * 2; g.lineCap = 'butt';
    for (const [c, l] of [['rgba(0,0,0,.75)', kill ? 9 : 5.5], [kill ? RED : k.head ? AMBER : '#fff', kill ? 5.5 : 2.8]]) { g.strokeStyle = c; g.lineWidth = l * u; g.beginPath(); for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(cx + x * a * 0.72, cy + y * a * 0.72); g.lineTo(cx + x * b * 0.72, cy + y * b * 0.72); } g.stroke(); }
    if (kill) { g.strokeStyle = `rgba(212,59,42,${(1 - t).toFixed(3)})`; g.lineWidth = 4 * u * (1 - t) + 1; g.beginPath(); g.arc(cx, cy, (24 + 46 * (1 - (1 - t) ** 3)) * u, 0, 6.283); g.stroke(); } g.globalAlpha = 1;
  }
  thumbs(s, u, m) {
    const { w, h, g } = this, ring = (x, y, r, t, on) => { g.fillStyle = on ? 'rgba(212,59,42,.55)' : 'rgba(8,9,9,.4)'; g.strokeStyle = 'rgba(231,224,205,.55)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); g.stroke(); if (t) this.text(t, x, y + r * 0.16, r * 0.42, PAPER, { align: 'center' }); }; const B = s.touch.buttons = { fire: [w - 92 * u, h - 104 * u, 58 * u, 'Fire'], aim: [w - 214 * u, h - 78 * u, 38 * u, 'Aim'], reload: [w - 210 * u, h - 176 * u, 34 * u, 'Load'], jump: [w - 60 * u, h - 214 * u, 34 * u, 'Jump'], pause: [44 * u, 44 * u, 26 * u, 'II'] };
    for (const k in B) ring(...B[k], s.touch.on?.[k]); const st = s.touch.stick; if (st) { ring(st.x, st.y, 62 * u); ring(st.x + st.dx * 50 * u, st.y + st.dy * 50 * u, 26 * u, '', true); } else ring(118 * u, h - 170 * u, 62 * u, 'Move');
  }
  // The small panel that floats low in view in a headset
  strip(s) {
    const { w, h, g } = this, u = w / 1024; g.clearRect(0, 0, w, h);
    if (s.dead) { this.text(s.dead.by ? s.dead.by + ' got you' : 'You are down', w / 2, 70 * u, 74 * u, PAPER, { face: 'Stencil', align: 'center', shadow: 1, max: w - 20 }); this.text('Back in ' + Math.max(1, Math.ceil(s.dead.wait - s.dead.t)), w / 2, 126 * u, 44 * u, DIM, { align: 'center', shadow: 1 }); return; }
    if (s.banner && s.banner.t < 1.7) { this.text(s.banner.title, w / 2, 62 * u, 66 * u, s.banner.good ? PAPER : RED, { face: 'Stencil', align: 'center', shadow: 1 }); if (s.banner.sub) this.text(s.banner.sub, w / 2, 104 * u, 34 * u, AMBER, { align: 'center', shadow: 1 }); } else if (s.notice) this.text(s.notice, w / 2, 80 * u, 40 * u, AMBER, { align: 'center', shadow: 1 });
    const y = 218 * u, low = s.hp < 35; this.rect(0, 140 * u, w, 100 * u, 'rgba(8,9,9,.55)'); this.text(String(s.hp), 24 * u, y, 78 * u, low ? RED : PAPER, { face: 'Stencil' }); this.rect(164 * u, y - 34 * u, 210 * u, 18 * u, 'rgba(231,224,205,.18)'); this.rect(164 * u, y - 34 * u, 210 * u * s.hp / 100, 18 * u, low ? RED : PAPER);
    this.text(s.clock, w / 2, y - 18 * u, 48 * u, s.hurry ? RED : PAPER, { face: 'Stencil', align: 'center' }); this.text('You ' + s.score + ', top ' + s.lead, w / 2, y + 12 * u, 26 * u, DIM, { align: 'center', weight: 500 }); const aw = this.text('/' + s.mag, w - 24 * u, y, 36 * u, DIM, { align: 'right' }); this.text(s.reload > 0 ? 'Reloading' : String(s.ammo), w - 34 * u - aw, y, (s.reload > 0 ? 44 : 78) * u, s.ammo <= s.mag * 0.25 ? RED : PAPER, { face: 'Stencil', align: 'right' });
  }
}
