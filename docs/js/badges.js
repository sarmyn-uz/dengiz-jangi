import { INK, fill, line, rnd, stroke, wash } from './sketch.js';
import { face } from './faces.js';

// Profil belgilari: dumaloq nishon ichida tush va akvarel. Birlik: nishon radiusi = 1.
const W = 0.05, BRASS = '#c8963a', RED = '#a8322a', PALE = '#eceee8', WOOD = '#8a5a36';
const TINT = { anchor: '#5f8792', wheel: '#c9b48a', compass: '#a9b9a6', lighthouse: '#7f97a8', octopus: '#8fb0ae', buoy: '#6f9aa6', ship: '#c79a72', captain: '#9db3bb' };

const shape = (c, d, color, w = W) => { c.beginPath(); d(c); if (color) fill(c, color); stroke(c, w); };
const dot = (c, x, y, r, color, w = W) => shape(c, (p) => p.arc(x, y, r, 0, 7), color, w);
// Avval siyoh, ustidan rang: konturli qalin chiziq.
const rope = (c, d, w, color) => { c.beginPath(); d(c); stroke(c, w + W * 1.8); c.beginPath(); d(c); stroke(c, w, color); };
const waves = (c, y, color) => {
  shape(c, (p) => { p.moveTo(-1.1, y); for (let x = -1.1; x < 1.1; x += 0.36) p.quadraticCurveTo(x + 0.18, y - 0.13, x + 0.36, y); p.lineTo(1.1, 1.1); p.lineTo(-1.1, 1.1); p.closePath(); }, color, W * 0.8);
  for (const [x, dy] of [[-0.5, 0.17], [0.15, 0.14], [-0.15, 0.3], [0.42, 0.29]]) line(c, x, y + dy, x + 0.24, y + dy - 0.01, 0.028, 'rgba(236,243,241,.75)');
};

const DRAW = {
  anchor(c) {
    const stock = (p) => { p.moveTo(-0.3, -0.27); p.lineTo(0.3, -0.27); };
    rope(c, (p) => p.arc(0, -0.56, 0.12, 0, 7), 0.07, PALE);
    rope(c, (p) => { p.moveTo(0, -0.42); p.lineTo(0, 0.56); p.moveTo(-0.5, 0.16); p.quadraticCurveTo(-0.42, 0.58, 0, 0.6); p.quadraticCurveTo(0.42, 0.58, 0.5, 0.16); }, 0.12, PALE);
    for (const k of [-1, 1]) shape(c, (p) => { p.moveTo(k * 0.53, 0.02); p.lineTo(k * 0.66, 0.3); p.lineTo(k * 0.35, 0.26); p.closePath(); }, PALE);
    rope(c, stock, 0.11, BRASS);
    rope(c, (p) => { p.moveTo(0.1, -0.52); p.bezierCurveTo(0.62, -0.42, 0.3, -0.02, 0, 0.06); p.bezierCurveTo(-0.34, 0.16, -0.2, 0.42, 0.16, 0.36); }, 0.045, '#d9c08c');
  },
  wheel(c) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, x = Math.cos(a), y = Math.sin(a);
      rope(c, (p) => { p.moveTo(x * 0.1, y * 0.1); p.lineTo(x * 0.76, y * 0.76); }, 0.085, WOOD);
    }
    rope(c, (p) => p.arc(0, 0, 0.48, 0, 7), 0.13, '#a06c42');
    for (let i = 0; i < 26; i++) { const a = i * 0.2417; line(c, Math.cos(a) * 0.45, Math.sin(a) * 0.45, Math.cos(a + 0.05) * 0.52, Math.sin(a + 0.05) * 0.52, 0.016, 'rgba(20,29,37,.45)'); }
    dot(c, 0, 0, 0.17, BRASS); dot(c, 0, 0, 0.06, INK, 0.01);
  },
  compass(c) {
    dot(c, 0, 0, 0.7, BRASS); dot(c, 0, 0, 0.58, '#f3f0e4');
    for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12, r = i % 6 ? 0.5 : 0.44; line(c, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * 0.55, Math.sin(a) * 0.55, i % 6 ? 0.02 : 0.045); }
    c.save(); c.rotate(0.6);
    shape(c, (p) => { p.moveTo(0, -0.47); p.lineTo(0.13, 0); p.lineTo(-0.13, 0); p.closePath(); }, RED, W * 0.7);
    shape(c, (p) => { p.moveTo(0, 0.47); p.lineTo(0.13, 0); p.lineTo(-0.13, 0); p.closePath(); }, '#4d5c66', W * 0.7);
    c.restore(); dot(c, 0, 0, 0.05, BRASS, 0.03);
  },
  lighthouse(c) {
    c.fillStyle = 'rgba(250,226,150,.75)';
    c.beginPath(); c.moveTo(0, -0.5); c.lineTo(-1.1, -0.85); c.lineTo(-1.1, -0.25); c.moveTo(0, -0.5); c.lineTo(1.1, -0.85); c.lineTo(1.1, -0.25); c.fill();
    const at = (y) => 0.17 + (y + 0.36) * 0.13;
    for (let i = 0; i < 4; i++) { const y = -0.36 + i * 0.25, z = y + 0.25; shape(c, (p) => { p.moveTo(-at(y), y); p.lineTo(at(y), y); p.lineTo(at(z), z); p.lineTo(-at(z), z); p.closePath(); }, i % 2 ? PALE : RED, W * 0.8); }
    for (let i = 0; i < 12; i++) line(c, 0.09 + rnd(i) * 0.03, -0.32 + i * 0.08, 0.17 + i * 0.008, -0.35 + i * 0.08, 0.016, 'rgba(20,29,37,.55)');
    shape(c, (p) => p.rect(-0.13, -0.6, 0.26, 0.2), '#fbe39a', W * 0.8);
    shape(c, (p) => p.rect(-0.24, -0.42, 0.48, 0.07), '#2a343b', W * 0.6);
    shape(c, (p) => { p.moveTo(-0.2, -0.6); p.quadraticCurveTo(0, -0.86, 0.2, -0.6); p.closePath(); }, '#2a343b', W * 0.8);
    waves(c, 0.55, '#3f6675');
  },
  octopus(c) {
    const S = '#b5563f';
    for (const k of [-1, 1]) for (const [x, y, x2, y2] of [[0.62, 0.1, 0.72, -0.2], [0.62, 0.42, 0.78, 0.22], [0.42, 0.68, 0.62, 0.62], [0.16, 0.74, 0.26, 0.76]])
      rope(c, (p) => { p.moveTo(k * 0.12, 0.12); p.quadraticCurveTo(k * x * 0.75, y + 0.16, k * x, y); p.quadraticCurveTo(k * (x + 0.08), y - 0.12, k * x2, y2); }, 0.11, S);
    shape(c, (p) => { p.moveTo(-0.27, 0.22); p.bezierCurveTo(-0.3, 0, -0.5, -0.1, -0.46, -0.36); p.bezierCurveTo(-0.4, -0.82, 0.4, -0.82, 0.46, -0.36); p.bezierCurveTo(0.5, -0.1, 0.3, 0, 0.27, 0.22); p.quadraticCurveTo(0, 0.36, -0.27, 0.22); }, S);
    wash(c, -0.16, -0.46, 0.24, '255,220,190', 0.5);
    for (let i = 0; i < 9; i++) line(c, 0.24 + rnd(i) * 0.03, -0.52 + i * 0.06, 0.39, -0.56 + i * 0.06, 0.018, 'rgba(20,29,37,.5)');
    for (const k of [-1, 1]) { dot(c, k * 0.15, -0.02, 0.1, '#f6f4ec', W * 0.7); line(c, k * 0.15 - 0.06, -0.02, k * 0.15 + 0.06, -0.02, 0.055); line(c, k * 0.06, -0.15, k * 0.26, -0.18, 0.05); }
  },
  buoy(c) {
    rope(c, (p) => p.arc(0, 0, 0.5, 0, 7), 0.25, PALE);
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2) + 0.45; shape(c, (p) => { p.arc(0, 0, 0.625, a, a + 0.68); p.arc(0, 0, 0.375, a + 0.68, a, true); p.closePath(); }, RED, W * 0.8); }
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2); c.beginPath(); c.arc(0, 0, 0.7, a + 0.02, a + Math.PI / 2 - 0.02); stroke(c, 0.035); dot(c, Math.cos(a) * 0.67, Math.sin(a) * 0.67, 0.055, BRASS, 0.03); }
    for (let i = 0; i < 14; i++) { const a = -0.2 + i * 0.09; line(c, Math.cos(a) * 0.54, Math.sin(a) * 0.54, Math.cos(a) * 0.61, Math.sin(a) * 0.61, 0.018, 'rgba(20,29,37,.5)'); }
  },
  ship(c) {
    line(c, 0, -0.76, 0, 0.32, 0.06); line(c, -0.42, -0.42, -0.42, 0.3, 0.05);
    shape(c, (p) => { p.moveTo(0.02, -0.68); p.quadraticCurveTo(0.6, -0.36, 0.56, 0.16); p.quadraticCurveTo(0.3, 0.06, 0.02, 0.16); p.quadraticCurveTo(0.18, -0.26, 0.02, -0.68); }, '#f3f0e4');
    shape(c, (p) => { p.moveTo(-0.4, -0.38); p.quadraticCurveTo(-0.02, -0.16, -0.06, 0.16); p.quadraticCurveTo(-0.24, 0.08, -0.4, 0.16); p.quadraticCurveTo(-0.3, -0.12, -0.4, -0.38); }, '#f3f0e4');
    for (let i = 0; i < 9; i++) line(c, 0.34 + i * 0.012, -0.32 + i * 0.05, 0.45 + i * 0.012, -0.3 + i * 0.05, 0.018, 'rgba(20,29,37,.45)');
    shape(c, (p) => { p.moveTo(0, -0.78); p.lineTo(-0.26, -0.7); p.lineTo(0, -0.62); }, RED, W * 0.7);
    shape(c, (p) => { p.moveTo(-0.72, 0.18); p.quadraticCurveTo(0, 0.36, 0.76, 0.14); p.quadraticCurveTo(0.64, 0.6, 0.42, 0.66); p.lineTo(-0.5, 0.66); p.quadraticCurveTo(-0.7, 0.5, -0.72, 0.18); }, WOOD);
    c.beginPath(); c.moveTo(-0.68, 0.36); c.quadraticCurveTo(0, 0.5, 0.68, 0.34); stroke(c, 0.04, BRASS);
    waves(c, 0.56, '#3f6675');
  },
};

export function badge(kind, size) {
  if (!TINT[kind]) kind = 'anchor';
  const el = document.createElement('canvas'), d = Math.min(3, devicePixelRatio || 1);
  el.width = el.height = Math.round(size * d);
  el.style.width = el.style.height = `${size}px`;
  el.className = 'badge';
  const c = el.getContext('2d');
  c.translate(el.width / 2, el.height / 2);
  c.scale(el.width / 2.1, el.height / 2.1);
  c.save();
  c.beginPath(); c.arc(0, 0, 0.97, 0, 7); c.clip();
  c.fillStyle = TINT[kind]; c.fillRect(-1, -1, 2, 2);
  wash(c, -0.35, -0.45, 0.9, '240,243,236', 0.55);
  wash(c, 0.6, 0.6, 0.8, '18,28,36', 0.3);
  if (kind === 'captain') { const f = face('salute', size); c.drawImage(f, -0.82, -0.8, 1.72, 1.72); }
  else { c.scale(0.96, 0.96); DRAW[kind](c); }
  c.restore();
  c.beginPath(); c.arc(0, 0, 0.98, 0, 7); stroke(c, 0.06, INK);
  return el;
}
