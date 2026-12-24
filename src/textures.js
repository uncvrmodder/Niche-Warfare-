// Every texture is painted in code, so there are no image files to load.
import * as THREE from 'three';

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c, { repeat = true, color = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function grain(g, w, h, amount, seed = 1) {
  const img = g.getImageData(0, 0, w, h), r = rng(seed), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}

// Soft dark and light patches: creases, stains, grime.
function smudge(g, w, h, count, size, dark, light, seed) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const s = size * (0.3 + r()), col = r() > 0.45 ? dark : light;
    g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 3); g.scale(1, 0.25 + r() * 0.6);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, s);
    q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = q; g.fillRect(-s, -s, s * 2, s * 2); g.restore();
  }
}

// Wraps the torso once. The chest is at u = 0.75, and u runs right to left as seen from the front.
export function teeTexture() {
  const [c, g] = canvas(2048, 1024);
  g.fillStyle = '#212124'; g.fillRect(0, 0, 2048, 1024);
  smudge(g, 2048, 1024, 90, 150, 'rgba(0,0,0,.4)', 'rgba(95,95,100,.13)', 5);
  g.save(); g.translate(1536, 330); g.scale(-1, 1);
  g.fillStyle = '#e9e8e4'; g.textAlign = 'center'; g.font = '900 98px "Helvetica Neue", Helvetica, Arial, Roboto, sans-serif'; g.letterSpacing = '-5px';
  g.fillText('early life crisis.', 0, 0, 640); g.restore();
  grain(g, 2048, 1024, 16);
  return texture(c);
}
export function clothTexture() { // matching plain black for the sleeves
  const [c, g] = canvas(512);
  g.fillStyle = '#212124'; g.fillRect(0, 0, 512, 512);
  smudge(g, 512, 512, 40, 90, 'rgba(0,0,0,.4)', 'rgba(95,95,100,.13)', 6);
  grain(g, 512, 512, 16);
  return texture(c);
}

export function denimTexture() { // one leg: u around, v from hem to hip
  const [c, g] = canvas(512, 1024), r = rng(12);
  g.fillStyle = '#2a3546'; g.fillRect(0, 0, 512, 1024);
  g.save(); g.translate(384, 330); g.scale(0.55, 2); // worn thigh
  const q = g.createRadialGradient(0, 0, 0, 0, 0, 170);
  q.addColorStop(0, 'rgba(134,156,184,.62)'); q.addColorStop(1, 'rgba(134,156,184,0)');
  g.fillStyle = q; g.fillRect(-200, -200, 400, 400); g.restore();
  g.filter = 'blur(5px)';
  for (let i = 0; i < 70; i++) { // creases
    const x = r() * 512, y = r() * 1024, w = 40 + r() * 110, k = (r() - 0.5) * 40;
    for (const [o, col] of [[0, 'rgba(0,0,0,.33)'], [5, 'rgba(150,155,165,.15)']]) {
      g.strokeStyle = col; g.lineWidth = 3 + r() * 5; g.beginPath(); g.moveTo(x, y + o); g.quadraticCurveTo(x + w / 2, y + o + k, x + w, y + o + k * 0.6); g.stroke();
    }
  }
  g.filter = 'none';
  for (let i = 0; i < 2600; i++) { g.fillStyle = r() > 0.5 ? 'rgba(170,175,185,.07)' : 'rgba(0,0,0,.14)'; g.fillRect(r() * 512, r() * 1024, 1, 10 + r() * 50); }
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, 5, 1024); g.fillRect(253, 0, 5, 1024);
  grain(g, 512, 1024, 22);
  return texture(c);
}

export function leatherTexture() { // scuffed white belt with punched holes
  const [c, g] = canvas(1024, 64), r = rng(8);
  g.fillStyle = '#d3d0c8'; g.fillRect(0, 0, 1024, 64);
  smudge(g, 1024, 64, 50, 40, 'rgba(70,60,50,.28)', 'rgba(255,255,255,.3)', 7);
  g.strokeStyle = 'rgba(80,72,62,.6)'; g.lineWidth = 2; g.setLineDash([7, 5]); g.strokeRect(-9, 7, 1050, 50);
  g.fillStyle = '#2a2622'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(690 - i * 26, 32, 4, 0, 7); g.fill(); }
  grain(g, 1024, 64, 20);
  return texture(c);
}

// Strands run along v; the last part of v frays into points.
export function hairTexture() {
  const [c, g] = canvas(256, 512), r = rng(31);
  g.fillStyle = 'rgb(205,205,205)'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 420; i++) {
    const x = r() * 256, v = Math.floor(118 + r() * 137);
    g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = 0.7 + r() * 2.2;
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (r() - 0.5) * 14, 170, x + (r() - 0.5) * 14, 340, x + (r() - 0.5) * 22, 512); g.stroke();
  }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let x = -4; x < 260;) { // cut gaps upward from the tip (canvas bottom)
    const w = 7 + r() * 24, h = 70 + r() * 260;
    g.beginPath(); g.moveTo(x, 513); g.lineTo(x + w / 2 + (r() - 0.5) * 4, 512 - h); g.lineTo(x + w, 513); g.fill(); x += w + r() * 9;
  }
  const t = texture(c, { repeat: false }); t.flipY = false; return t;
}

export function armTexture(side) { // u runs around the arm, v from shoulder to wrist
  const [c, g] = canvas(512, 1024), r = rng(21);
  g.fillStyle = '#dcb9a4'; g.fillRect(0, 0, 512, 1024);
  smudge(g, 512, 1024, 60, 90, 'rgba(150,90,75,.13)', 'rgba(255,235,220,.12)', 14);
  g.strokeStyle = 'rgba(38,48,54,.8)'; g.lineCap = 'round';
  if (side === 'R') {
    // A tree beside the elbow: dense crown above, roots trailing down the forearm.
    const branch = (x, y, a, len, w) => {
      if (len < 6) return;
      const X = x + Math.cos(a) * len, Y = y + Math.sin(a) * len;
      g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
      for (const s of [-1, 1]) branch(X, Y, a + s * (0.2 + r() * 0.5), len * 0.77, w * 0.76);
    };
    g.save(); g.filter = 'blur(6px)'; g.fillStyle = 'rgba(38,48,54,.4)'; g.beginPath(); g.ellipse(200, 432, 40, 40, 0, 0, 7); g.fill(); g.restore();
    branch(200, 512, -Math.PI / 2, 30, 8); branch(192, 500, -1.9, 22, 5); branch(208, 500, -1.2, 22, 5);
    for (const a of [1.2, 1.57, 1.95]) branch(200, 508, a, 27, 5);
    // small lettering across the outside of the wrist
    g.lineWidth = 3.2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(142 + i * 12, 950); for (let k = 0; k < 4; k++) g.lineTo(142 + i * 12 + r() * 9, 932 + r() * 20); g.stroke(); }
  } else { g.lineWidth = 4; g.beginPath(); g.moveTo(130, 968); g.quadraticCurveTo(256, 980, 385, 962); g.stroke(); } // thin line across the wrist
  grain(g, 512, 1024, 14);
  return texture(c); // v runs negative down the arm, so this one has to wrap
}

// Lip outline in centimetres, traced from the reference: [distance from the middle, top edge, line between the lips, bottom edge].
const LIPS = [[0, -5.96, -6.5, -7.48], [0.25, -5.93, -6.5, -7.475], [0.5, -5.865, -6.47, -7.46], [0.8, -5.82, -6.41, -7.41], [1.1, -5.87, -6.375, -7.29],
  [1.4, -5.98, -6.375, -7.08], [1.7, -6.12, -6.39, -6.8], [2, -6.29, -6.42, -6.56], [2.25, -6.45, -6.45, -6.45]];
export function lips(x) { // smooth curve through the table, or null outside the mouth
  if (x >= 2.25) return null;
  let i = 0; while (x > LIPS[i + 1][0]) i++;
  const b = LIPS[i], c = LIPS[i + 1], a = LIPS[i - 1] ?? [-c[0], ...c.slice(1)], d = LIPS[i + 2] ?? c, h = c[0] - b[0], t = (x - b[0]) / h;
  const at = (k) => {
    const m0 = ((c[k] - a[k]) / (c[0] - a[0])) * h, m1 = ((d[k] - b[k]) / (d[0] - b[0])) * h;
    return (2 * t ** 3 - 3 * t * t + 1) * b[k] + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * c[k] + (t ** 3 - t * t) * m1;
  };
  return { top: at(1), line: at(2), bottom: at(3) };
}

// Painted in centimetres: x -10..10, y -13..13, origin at the middle of the face.
// The sculpt does most of the shading; this adds colour, soft creases, brows, lashes and lips.
export function faceTexture() {
  const N = 2048, [c, g] = canvas(N), r = rng(17);
  g.fillStyle = '#dfbca8'; g.fillRect(0, 0, N, N);
  g.translate(N / 2, N / 2); g.scale(N / 20, -N / 26); g.lineCap = 'round';
  const blob = (x, y, rx, ry, col, rot = 0) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1), a = +col.match(/[\d.]+$/)[0], rgb = col.replace(/,[^,]+$/, '');
    for (let i = 0; i <= 6; i++) q.addColorStop(i / 6, `rgba(${rgb},${a * (0.5 + 0.5 * Math.cos((i / 6) * Math.PI))})`);
    g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  for (let i = 0; i < 420; i++) blob(r() * 18 - 9, r() * 24 - 12, 0.25 + r() * 1.1, 0.25 + r() * 0.9, r() > 0.5 ? '178,108,90,0.07' : '255,236,220,0.08');
  blob(0, -2.9, 1.9, 1.1, '196,116,98,0.3'); blob(0, -3.45, 0.6, 0.42, '255,236,224,0.6');
  blob(0, -8.8, 2, 1.0, '214,140,120,0.14');
  blob(0, -4.4, 1.5, 0.42, '255,196,170,0.95');
  blob(0, -7.85, 1.5, 0.35, '140,84,72,0.2');
  blob(0, -11.6, 8, 1.4, '95,58,48,0.45');
  for (const s of [-1, 1]) {
    blob(s * 4.6, -2.6, 2.6, 2, '205,118,100,0.14');
    blob(s * 1.3, 0.9, 0.9, 1.5, '105,60,52,0.5');
    blob(s * 3.15, 0.75, 2.4, 1.35, '96,54,48,0.62');
    blob(s * 3.0, -0.75, 1.9, 0.5, '150,94,88,0.28', s * 0.1);
    blob(s * 0.95, -4.18, 0.42, 0.14, '64,26,20,1', s * -0.2);
    blob(s * 1.88, -3.6, 0.2, 0.6, '150,88,74,0.35');
    blob(s * 6.8, -6.5, 1.6, 4, '130,82,68,0.14', s * -0.25);
    g.save(); g.scale(s, 1); // one eye, x growing outward
    const top = 'M1.75 .22 C2.2 .56 3.0 .74 3.65 .66 C4.15 .58 4.5 .36 4.66 .1', lid = new Path2D(top + ' C4.1 -.1 3.5 -.16 2.95 -.12 C2.4 -.07 2.0 .06 1.75 .22Z');
    g.strokeStyle = 'rgba(160,88,80,.7)'; g.lineWidth = 0.13; g.stroke(lid);
    g.save(); g.translate(0, 0.05); g.strokeStyle = '#23130f'; g.lineWidth = 0.19; g.stroke(new Path2D(top)); g.restore();
    for (let i = 0; i < 26; i++) { // lashes
      const t = i / 25, x = 2.1 + t * 2.6, y = 0.5 + Math.sin(t * 2.5 + 0.25) * 0.2 - t * 0.34;
      g.strokeStyle = 'rgba(30,17,13,.6)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.06 + t * 0.16, y + 0.2 + r() * 0.08); g.stroke();
    }
    g.strokeStyle = 'rgba(110,62,54,.6)'; g.lineWidth = 0.1; g.stroke(new Path2D('M1.95 .62 C2.6 .98 3.7 1.08 4.75 .5')); // lid fold
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(lid); g.globalCompositeOperation = 'source-over';
    blob(3.3, 1.98, 2.3, 0.5, '110,76,56,0.55');
    for (let i = 0; i < 420; i++) { // soft, low, nearly straight brow
      const t = r(), thick = 0.72 * Math.sin(Math.min(1, t * 1.5 + 0.35) * 1.57) * (1 - t * 0.72), x = 1.35 + t * 3.9;
      const y = 1.62 + Math.sin(t * 2.5) * 0.26 - t * 0.08 + (r() - 0.5) * thick;
      g.strokeStyle = `rgba(${112 + r() * 34},${84 + r() * 24},${66 + r() * 20},.4)`; g.lineWidth = 0.025 + r() * 0.025;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.2 + t * 0.12, y + 0.17 - t * 0.25); g.stroke();
    }
    g.restore();
  }
  // Mouth: no outline. Colour is close to the skin and fades out at the edges.
  const trace = (a, b) => {
    const p = new Path2D(), xs = Array.from({ length: 61 }, (_, i) => (i / 30 - 1) * 2.24);
    xs.forEach((x, i) => p[i ? 'lineTo' : 'moveTo'](x, lips(Math.abs(x))[a]));
    if (b) { xs.reverse().forEach((x) => p.lineTo(x, lips(Math.abs(x))[b])); p.closePath(); }
    return p;
  };
  g.save(); g.filter = 'blur(7px)';
  g.fillStyle = '#bd837e'; g.fill(trace('top', 'line')); g.fillStyle = '#da8d92'; g.fill(trace('line', 'bottom'));
  g.filter = 'none'; g.save(); g.clip(trace('top', 'bottom'));
  for (const s of [-1, 1]) { blob(s * 1.5, -6.2, 0.8, 0.35, '120,68,60,0.4'); blob(s * 1.5, -6.85, 0.55, 0.5, '165,98,90,0.35'); }
  for (const s of [-1, 1]) { blob(s * 2.0, -6.2, 0.75, 0.3, '196,146,128,0.8'); blob(s * 1.75, -6.85, 0.5, 0.42, '214,160,144,0.7'); }
  blob(0, -6.44, 1.8, 0.13, '130,56,56,0.3'); blob(0, -6.9, 1.05, 0.26, '246,182,186,0.45');
  for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 3.2; g.strokeStyle = r() > 0.5 ? 'rgba(150,76,74,.06)' : 'rgba(250,206,200,.07)'; g.lineWidth = 0.02 + r() * 0.02; g.beginPath(); g.moveTo(x, -6.55); g.lineTo(x * 1.05, -6.8 - r() * 0.35); g.stroke(); }
  g.restore();
  g.filter = 'blur(2.5px)'; g.strokeStyle = 'rgba(84,32,30,.9)'; g.lineWidth = 0.085; g.stroke(trace('line'));
  for (const s of [-1, 1]) blob(s * 2.28, -6.46, 0.24, 0.13, '96,54,42,0.55');
  blob(0, -7.6, 1.0, 0.13, '110,60,46,0.5'); // shadow tucked under the lower lip
  blob(-1.37, -7.37, 0.17, 0.17, '70,36,28,0.7'); // around the lip stud
  g.restore();
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(140,84,64,${0.08 + r() * 0.2})`; g.beginPath(); g.arc((r() - 0.5) * 11, -4.5 + r() * 5, 0.02 + r() * 0.03, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(84,48,40,.8)'; g.beginPath(); g.arc(-3.9, -4.6, 0.075, 0, 7); g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0); grain(g, N, N, 12);
  const t = texture(c, { repeat: false }); t.anisotropy = 8; return t;
}

// Neck skin: black line-work over soft grey shading, then the jaw's shadow, a U that hangs lowest under the chin.
// u = 0.75 is the front. Drawn at 1024 x 512.
export function neckTexture() {
  const [c, g] = canvas(1024, 512), r = rng(8), INK = 'rgba(24,24,30,.86)';
  g.fillStyle = '#dcb9a4'; g.fillRect(0, 0, 1024, 512);
  const line = (d, w = 3.2) => { g.lineWidth = w; g.stroke(new Path2D(d)); };
  const smoke = (x, y, rx, ry, a) => { g.save(); g.filter = 'blur(7px)'; g.fillStyle = `rgba(44,46,54,${a})`; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(x + (r() - 0.5) * rx, y + (r() - 0.5) * ry, rx * (0.25 + r() * 0.3), ry * (0.25 + r() * 0.3), r() * 3, 0, 7); g.fill(); } g.restore(); };
  g.lineCap = g.lineJoin = 'round';
  const curl = (x, y, q, turns, dir, w) => { g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = dir * t * turns * 6.28 + x, R = q * (1 - t * 0.9); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * R, y + Math.sin(a) * R); } g.stroke(); };
  const creature = (n) => { // a spiked, wobbling body packed with curls, hatching and scribble
    smoke(0, 6, 52, 40, 0.5); smoke(-14, 14, 26, 20, 0.45);
    g.lineWidth = 3.4; g.beginPath();
    for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, q = (i % n) % 2 ? 26 + r() * 8 : 38 + r() * 16; g[i ? 'quadraticCurveTo' : 'moveTo'](...(i ? [Math.cos(a - 0.18) * 30, Math.sin(a - 0.18) * 26] : []), Math.cos(a) * q, Math.sin(a) * q * 0.85); }
    g.stroke();
    curl(-10, -4, 15, 1.6, 1, 2.8); curl(13, 6, 11, 1.4, -1, 2.6); curl(2, 17, 8, 1.2, 1, 2.4);
    for (let i = 0; i < 12; i++) { const x = -24 + i * 4; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, 12 + r() * 6); g.lineTo(x + 5, 22 + r() * 8); g.stroke(); }
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(8, -14); for (let i = 0; i < 16; i++) g.lineTo(8 + (r() - 0.5) * 22, -14 + (r() - 0.5) * 14); g.stroke();
  };
  const wing = () => {
    smoke(0, 8, 60, 26, 0.45);
    line('M-48 14 C-30 -28 10 -40 48 -30 C36 -24 34 -16 40 -10 C28 -10 22 -2 26 6 C14 4 8 12 10 20 C-4 14 -10 22 -10 30 C-22 20 -36 24 -48 14Z'); line('M-38 12 C-20 -10 6 -24 34 -26', 2); line('M-26 16 C-12 2 6 -8 24 -10', 2); line('M-14 20 C-6 10 2 4 12 4', 2);
  };
  const snake = () => {
    smoke(4, 0, 46, 46, 0.5);
    line('M-30 36 C-52 10 -34 -18 -6 -14 C18 -10 18 18 -2 18 C-18 18 -18 0 -4 0', 4); line('M-20 42 C-2 50 34 38 34 4 C34 -26 8 -40 -10 -40 C-24 -40 -30 -48 -22 -54 C-12 -60 2 -54 4 -46', 4); line('M4 -46 L14 -50 M4 -46 L13 -42', 2);
    for (let i = 0; i < 22; i++) { const a = -1.5 + i * 0.13; line(`M${Math.cos(a) * 32 + 2} ${Math.sin(a) * 38 + 2} l${-Math.cos(a) * 9} ${-Math.sin(a) * 7}`, 1.8); }
  };
  const thorns = () => { smoke(0, 0, 36, 36, 0.6); let d = ''; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, q = i % 2 ? 9 : i % 4 ? 22 : 38; d += `${i ? 'L' : 'M'}${Math.cos(a) * q} ${Math.sin(a) * q} `; } line(d + 'Z', 2.8); g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); };
  g.strokeStyle = g.fillStyle = INK;
  for (let i = 0; i < 26; i++) smoke(70 + r() * 884, 130 + r() * 140, 34, 20, 0.2 + r() * 0.18); // loose shading between the pieces
  // [piece, x, y, size, turn]; x 768 is the throat.
  for (const [m, x, y, k, a] of [[creature, 588, 166, 0.82, -0.2], [snake, 660, 214, 0.72, 0.3], [wing, 600, 240, 0.62, 0.2], [thorns, 706, 252, 0.42, 0.2], [wing, 736, 240, 0.5, -0.3], [creature, 790, 250, 0.5, 0.4], [snake, 838, 222, 0.55, -0.3], [thorns, 846, 176, 0.34, 0], [wing, 872, 250, -0.6, 0.2], [creature, 938, 160, 0.85, 0.1], [snake, 930, 234, 0.6, 0.8], [thorns, 984, 226, 0.5, 0], [thorns, 548, 226, 0.55, 0.3], [snake, 506, 170, 0.85, 0.4], [wing, 448, 232, 0.8, 0], [creature, 420, 150, 0.85, 0.2], [snake, 340, 200, 0.9, -0.3], [creature, 250, 170, 0.9, 1], [wing, 170, 220, 0.8, 0.3], [snake, 90, 170, 0.85, 0], [creature, 40, 235, 0.55, 0.5], [thorns, 300, 250, 0.5, 0], [thorns, 130, 140, 0.5, 0]]) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(k, Math.abs(k)); g.fillStyle = INK; m(15); g.restore();
  }
  g.filter = 'blur(10px)'; g.fillStyle = 'rgba(70,38,30,.5)';
  g.beginPath(); g.moveTo(-40, -40); g.lineTo(-40, 120);
  g.bezierCurveTo(400, 120, 500, 128, 580, 160); g.bezierCurveTo(660, 196, 690, 262, 768, 262); g.bezierCurveTo(846, 262, 876, 196, 956, 160); g.quadraticCurveTo(990, 132, 1024, 120); g.lineTo(1064, 120); g.lineTo(1064, -40); g.fill();
  g.filter = 'none'; grain(g, 1024, 512, 10);
  const t = texture(c, { repeat: false }); t.anisotropy = 8; return t;
}

// A hand-drawn star in a circle on the back of the right hand, on a clear ground. Laid out for the palm's sphere mapping; units are centimetres.
export function handInkTexture() {
  const [c, g] = canvas(1024, 1024);
  g.clearRect(0, 0, 1024, 1024); g.translate(512, 490); g.scale(31.3, 79.5); g.lineCap = g.lineJoin = 'round'; g.rotate(0.15);
  g.strokeStyle = 'rgba(34,48,52,.85)'; g.lineWidth = 0.17;
  g.beginPath(); g.ellipse(0, 0, 1.45, 1.38, 0.3, 0, 7); g.stroke();
  g.beginPath(); for (let i = 0; i <= 5; i++) { const a = -1.6 + ((i * 2) % 5) * 1.2566; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 1.4, Math.sin(a) * 1.34); } g.stroke();
  return texture(c, { repeat: false });
}

export function eyeTexture() { // the eyeball seen straight on
  const [c, g] = canvas(256), r = rng(2);
  g.fillStyle = '#cfc4bc'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#20221f'; g.beginPath(); g.arc(128, 128, 62, 0, 7); g.fill();
  const q = g.createRadialGradient(128, 128, 18, 128, 128, 58); q.addColorStop(0, '#8a9490'); q.addColorStop(0.45, '#8ea0a4'); q.addColorStop(1, '#4a5a60');
  g.fillStyle = q; g.beginPath(); g.arc(128, 128, 57, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const a = r() * 6.28; g.strokeStyle = r() > 0.5 ? 'rgba(170,180,165,.2)' : 'rgba(10,14,14,.28)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(128 + Math.cos(a) * 24, 128 + Math.sin(a) * 24); g.lineTo(128 + Math.cos(a) * 54, 128 + Math.sin(a) * 54); g.stroke(); }
  g.fillStyle = '#070707'; g.beginPath(); g.arc(128, 128, 25, 0, 7); g.fill();
  const lid = g.createLinearGradient(0, 40, 0, 120); lid.addColorStop(0, 'rgba(20,10,8,.95)'); lid.addColorStop(1, 'rgba(20,10,8,0)'); // shade under the upper lid
  g.fillStyle = lid; g.fillRect(0, 0, 256, 120);
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(144, 106, 6, 0, 7); g.fill();
  return texture(c, { repeat: false });
}

export function snakeTexture() { // cream skin with dark-edged scales
  const [c, g] = canvas(256), img = g.createImageData(256, 256), r = rng(9), n = 8;
  const pts = Array.from({ length: n * n }, () => [0.5 + (r() - 0.5) * 0.7, 0.5 + (r() - 0.5) * 0.7]);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const X = (x / 256) * n, Y = (y / 256) * n, ix = Math.floor(X), iy = Math.floor(Y); let a = 9, b = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((iy + j + n) % n) * n + ((ix + i + n) % n)], d = Math.hypot(ix + i + p[0] - X, iy + j + p[1] - Y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const e = Math.min(1, (b - a) / 0.16) ** 2, o = (y * 256 + x) * 4;
    [[62, 150], [55, 142], [46, 126]].forEach(([d, l], k) => { img.data[o + k] = d + (l - d) * e - a * 30; }); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); grain(g, 256, 256, 20);
  return texture(c);
}

export function floorTexture() { // stained, cracked concrete
  const [c, g] = canvas(1024), r = rng(3);
  g.fillStyle = '#5d5f5c'; g.fillRect(0, 0, 1024, 1024);
  smudge(g, 1024, 1024, 130, 200, 'rgba(18,20,18,.3)', 'rgba(150,150,140,.13)', 4);
  g.strokeStyle = 'rgba(12,12,12,.7)';
  for (let i = 0; i < 9; i++) {
    let x = r() * 1024, y = r() * 1024, a = r() * 6; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); } g.stroke();
  }
  g.lineWidth = 5; g.strokeRect(0, 0, 1024, 1024);
  grain(g, 1024, 1024, 34);
  return texture(c);
}

export function brickTexture() { // painted block: dark dado below, faded green above
  const [c, g] = canvas(1024), r = rng(5), rows = 16;
  g.fillStyle = '#1d2422'; g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < rows; y++) for (let x = -1; x < 8; x++) {
    const k = 0.82 + r() * 0.3, base = y > 10 ? [40, 58, 56] : [92, 106, 98];
    g.fillStyle = `rgb(${base.map((v) => v * k).join()})`;
    g.fillRect(x * 128 + (y & 1) * 64 + 3, y * 64 + 3, 122, 58);
    g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x * 128 + (y & 1) * 64 + 3, y * 64 + 3, 122, 4);
  }
  smudge(g, 1024, 1024, 100, 170, 'rgba(10,12,10,.2)', 'rgba(150,145,120,.1)', 9);
  for (let i = 0; i < 40; i++) { const x = r() * 1024, y = r() * 700, h = 60 + r() * 260, q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, 'rgba(15,12,8,.35)'); q.addColorStop(1, 'rgba(15,12,8,0)'); g.fillStyle = q; g.fillRect(x, y, 3 + r() * 10, h); }
  grain(g, 1024, 1024, 26);
  return texture(c);
}

export function crateTexture() {
  const [c, g] = canvas(512), r = rng(6);
  const plank = (x, y, w, h) => {
    const k = 0.8 + r() * 0.35; g.fillStyle = `rgb(${[134, 102, 68].map((v) => v * k).join()})`; g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(40,24,12,${0.1 + r() * 0.25})`; g.lineWidth = 1 + r() * 2; g.beginPath();
      if (w > h) { const Y = y + r() * h; g.moveTo(x, Y); g.bezierCurveTo(x + w / 3, Y + r() * 10 - 5, x + w * 0.66, Y + r() * 10 - 5, x + w, Y); }
      else { const X = x + r() * w; g.moveTo(X, y); g.bezierCurveTo(X + r() * 10 - 5, y + h / 3, X + r() * 10 - 5, y + h * 0.66, X, y + h); } g.stroke(); }
    g.restore(); g.strokeStyle = 'rgba(15,9,5,.85)'; g.lineWidth = 4; g.strokeRect(x, y, w, h);
  };
  for (let i = 0; i < 5; i++) plank(0, i * 102.4, 512, 102.4);
  plank(0, 0, 62, 512); plank(450, 0, 62, 512); plank(62, 0, 388, 58); plank(62, 454, 388, 58);
  g.fillStyle = '#26211c'; for (const x of [31, 481]) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x, 30 + i * 90, 5, 0, 7); g.fill(); }
  smudge(g, 512, 512, 40, 130, 'rgba(12,8,4,.35)', 'rgba(190,160,110,.1)', 11);
  grain(g, 512, 512, 26);
  return texture(c);
}
