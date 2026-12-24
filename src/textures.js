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
  g.save(); g.translate(1536, 350); g.scale(-1, 1);
  g.fillStyle = '#d9d8d2'; g.textAlign = 'center'; g.font = '700 70px "Trebuchet MS", "Segoe UI", Verdana, sans-serif';
  g.fillText('early life crisis.', 0, 0, 540); g.restore();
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
  g.fillStyle = '#25272c'; g.fillRect(0, 0, 512, 1024);
  g.save(); g.translate(384, 330); g.scale(0.55, 2); // worn thigh
  const q = g.createRadialGradient(0, 0, 0, 0, 0, 170);
  q.addColorStop(0, 'rgba(125,130,140,.42)'); q.addColorStop(1, 'rgba(125,130,140,0)');
  g.fillStyle = q; g.fillRect(-200, -200, 400, 400); g.restore();
  for (let i = 0; i < 70; i++) { // creases
    const x = r() * 512, y = r() * 1024, w = 40 + r() * 110, k = (r() - 0.5) * 40;
    for (const [o, col] of [[0, 'rgba(0,0,0,.33)'], [5, 'rgba(150,155,165,.15)']]) {
      g.strokeStyle = col; g.lineWidth = 3 + r() * 5; g.beginPath(); g.moveTo(x, y + o); g.quadraticCurveTo(x + w / 2, y + o + k, x + w, y + o + k * 0.6); g.stroke();
    }
  }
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

export function armTexture() { // u runs around the arm, v from shoulder to wrist
  const [c, g] = canvas(512, 1024), r = rng(21);
  g.fillStyle = '#d8b5a0'; g.fillRect(0, 0, 512, 1024);
  smudge(g, 512, 1024, 60, 90, 'rgba(150,90,75,.13)', 'rgba(255,235,220,.12)', 14);
  g.strokeStyle = 'rgba(38,48,54,.82)'; g.lineCap = 'round';
  const branch = (x, y, a, len, w) => {
    if (len < 7) return;
    const X = x + Math.cos(a) * len, Y = y + Math.sin(a) * len;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke();
    branch(X, Y, a + 0.2 + r() * 0.5, len * 0.78, w * 0.75);
    branch(X, Y, a - 0.2 - r() * 0.5, len * 0.78, w * 0.75);
  };
  branch(256, 790, -Math.PI / 2, 46, 9);
  grain(g, 512, 1024, 14);
  return texture(c, { repeat: false });
}

// Painted in centimetres: x -10..10, y -13..13, origin at the middle of the face.
export function faceTexture() {
  const [c, g] = canvas(1024), r = rng(17);
  g.fillStyle = '#d6b29d'; g.fillRect(0, 0, 1024, 1024);
  g.translate(512, 512); g.scale(51.2, -39.385); g.lineCap = 'round';
  const blob = (x, y, rx, ry, col, rot = 0) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, `rgba(${col})`); q.addColorStop(1, `rgba(${col.replace(/[\d.]+$/, '0')})`);
    g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore();
  };
  for (let i = 0; i < 260; i++) blob(r() * 18 - 9, r() * 24 - 12, 0.3 + r() * 1.2, 0.3 + r(), r() > 0.5 ? '165,100,82,0.07' : '255,232,215,0.07');
  // big planes of the face
  blob(0, 6.8, 5, 3, '240,212,192,0.35');
  blob(0, -1.2, 0.8, 3.2, '248,222,204,0.45');
  blob(0, -2.9, 1.7, 1, '185,105,88,0.38');
  blob(0, -9.4, 2, 1.3, '240,208,188,0.3');
  blob(0, -7.35, 2, 0.6, '110,62,50,0.42');
  blob(0, -11.8, 7, 2.6, '95,58,48,0.5');
  for (const s of [-1, 1]) {
    blob(s * 4.3, -2.2, 2.4, 1.6, '200,118,100,0.25');
    blob(s * 6.1, -5.8, 1.7, 4.2, '110,68,56,0.42', s * -0.3);
    blob(s * 1.15, -1.4, 0.6, 3, '130,80,66,0.32');
    blob(s * 1.65, -4.4, 0.5, 1.5, '125,72,60,0.28', s * 0.4);
    blob(s * 7.4, 3.5, 2.2, 5, '110,68,56,0.35');
    blob(s * 1.5, 1.0, 1, 1.4, '95,54,46,0.5');
    blob(s * 3.1, 0.75, 2.5, 1.45, '88,50,44,0.62');
    blob(s * 3.0, -0.75, 1.8, 0.55, '120,72,68,0.42', s * 0.12);
    blob(s * 0.78, -3.3, 0.42, 0.24, '52,24,20,0.95');
    g.save(); g.scale(s, 1); // draw one eye, x growing outward
    const lid = new Path2D('M1.75 .12 C2.2 .62 3.5 .92 4.6 .42 C4.1 -.1 2.7 -.3 1.75 .12Z');
    g.fillStyle = '#b9aca4'; g.fill(lid);
    g.save(); g.clip(lid);
    g.fillStyle = '#1d2422'; g.beginPath(); g.arc(3.12, 0.33, 0.6, 0, 7); g.fill();
    g.fillStyle = '#4c5b58'; g.beginPath(); g.arc(3.12, 0.28, 0.45, 0, 7); g.fill();
    g.fillStyle = '#080909'; g.beginPath(); g.arc(3.12, 0.32, 0.25, 0, 7); g.fill();
    blob(3.1, 0.88, 1.9, 0.55, '18,8,8,0.95');
    blob(1.9, 0.15, 0.4, 0.3, '140,75,68,0.7');
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(3.12 + s * 0.18, 0.44, 0.075, 0, 7); g.fill();
    g.strokeStyle = '#1b100e'; g.lineWidth = 0.2; g.stroke(new Path2D('M1.75 .12 C2.2 .62 3.5 .92 4.72 .38'));
    g.strokeStyle = 'rgba(85,45,38,.75)'; g.lineWidth = 0.09; g.stroke(new Path2D('M4.6 .4 C4.1 -.1 2.7 -.3 1.75 .12'));
    g.stroke(new Path2D('M1.95 .62 C2.7 1.12 3.8 1.2 4.8 .72'));
    for (let i = 0; i < 150; i++) { // brow hairs: low and nearly straight
      const t = r(), x = 1.25 + t * 4, y = 1.62 + Math.sin(t * 2.6) * 0.42 - t * 0.12 + (r() - 0.5) * 0.52 * (1 - t * 0.6);
      g.strokeStyle = `rgba(${48 + r() * 25},${34 + r() * 16},${27 + r() * 12},.75)`; g.lineWidth = 0.05 + r() * 0.05;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.35, y + 0.2 - t * 0.28); g.stroke();
    }
    g.restore();
  }
  g.save(); g.translate(0, -0.7); g.scale(0.9, 0.86);
  g.fillStyle = '#b57f72';
  g.fill(new Path2D('M-2.4 -5.6 C-1.5 -5.15 -.7 -4.85 0 -5.05 C.7 -4.85 1.5 -5.15 2.4 -5.6 C1.5 -6.75 -1.5 -6.75 -2.4 -5.6Z'));
  blob(0, -5.25, 2.1, 0.32, '120,66,58,0.45');
  g.strokeStyle = '#5a2d29'; g.lineWidth = 0.13;
  g.stroke(new Path2D('M-2.5 -5.68 C-1.2 -5.45 -.5 -5.62 0 -5.53 C.5 -5.62 1.2 -5.45 2.5 -5.68'));
  blob(0, -6.05, 1.2, 0.3, '225,175,162,0.5'); g.restore();
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,62,48,${0.1 + r() * 0.25})`; g.beginPath(); g.arc((r() - 0.5) * 12, -5 + r() * 5, 0.03 + r() * 0.035, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(70,38,32,.85)'; g.beginPath(); g.arc(-3.9, -4.4, 0.09, 0, 7); g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0); grain(g, 1024, 1024, 13);
  return texture(c, { repeat: false });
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
