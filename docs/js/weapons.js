import { FOAM, INK, fill, line, rnd, stroke, wash } from './sketch.js';

// Qurol rasmlari. Birlik: rasm markazdan 1 gacha, samolyot va torpeda o'ngga (+x) qaragan.
const W = 0.05, STEEL = '#87949a', PALE = '#c9d0cf', DARK = '#3a474f', RED = '#a8322a', BRASS = '#c8963a';
const shape = (c, d, color, w = W) => { c.beginPath(); d(c); if (color) fill(c, color); if (w) stroke(c, w); };
const hatch = (c, n, f, w = 0.018) => { for (let i = 0; i < n; i++) line(c, ...f(i), w, 'rgba(20,29,37,.5)'); };

const DRAW = {
  torpedo(c) {
    for (const k of [-1, 1]) shape(c, (p) => { p.moveTo(-0.62, k * 0.12); p.lineTo(-0.94, k * 0.36); p.lineTo(-0.8, k * 0.08); p.closePath(); }, DARK);
    shape(c, (p) => p.ellipse(-0.93, 0, 0.05, 0.24, 0, 0, 7), BRASS);
    shape(c, (p) => { p.moveTo(-0.86, -0.07); p.lineTo(-0.55, -0.19); p.lineTo(0.55, -0.19); p.quadraticCurveTo(0.94, -0.17, 0.96, 0); p.quadraticCurveTo(0.94, 0.17, 0.55, 0.19); p.lineTo(-0.55, 0.19); p.lineTo(-0.86, 0.07); p.closePath(); }, STEEL);
    shape(c, (p) => { p.moveTo(0.5, -0.19); p.lineTo(0.55, -0.19); p.quadraticCurveTo(0.94, -0.17, 0.96, 0); p.quadraticCurveTo(0.94, 0.17, 0.55, 0.19); p.lineTo(0.5, 0.19); p.closePath(); }, RED);
    line(c, -0.5, -0.09, 0.42, -0.09, 0.035, 'rgba(236,243,241,.75)');
    hatch(c, 19, (i) => [-0.52 + i * 0.053, 0.06, -0.55 + i * 0.053, 0.17]);
    for (const x of [-0.4, 0.2]) line(c, x, -0.18, x, 0.18, 0.025);
  },
  air(c) {
    const wing = (k) => shape(c, (p) => { p.moveTo(0.34, k * 0.08); p.quadraticCurveTo(0.3, k * 0.7, 0.2, k * 0.92); p.quadraticCurveTo(0.08, k * 0.98, 0, k * 0.9); p.lineTo(-0.1, k * 0.08); p.closePath(); }, STEEL);
    const tail = (k) => shape(c, (p) => { p.moveTo(-0.62, k * 0.04); p.lineTo(-0.7, k * 0.36); p.lineTo(-0.86, k * 0.34); p.lineTo(-0.84, k * 0.02); p.closePath(); }, STEEL);
    for (const k of [-1, 1]) {
      wing(k); tail(k);
      shape(c, (p) => p.arc(0.12, k * 0.6, 0.13, 0, 7), PALE, 0.03); shape(c, (p) => p.arc(0.12, k * 0.6, 0.055, 0, 7), RED, 0);
      hatch(c, 9, (i) => [0.02 - 0.012 * i * 0.5, k * (0.14 + i * 0.045), 0.1, k * (0.16 + i * 0.045)]);
    }
    shape(c, (p) => { p.moveTo(0.72, 0); p.quadraticCurveTo(0.7, -0.14, 0.4, -0.14); p.quadraticCurveTo(-0.3, -0.13, -0.9, -0.03); p.lineTo(-0.9, 0.03); p.quadraticCurveTo(-0.3, 0.13, 0.4, 0.14); p.quadraticCurveTo(0.7, 0.14, 0.72, 0); }, PALE);
    shape(c, (p) => p.ellipse(0.2, 0, 0.17, 0.07, 0, 0, 7), '#5f8792', 0.035);
    line(c, -0.86, 0, -0.5, 0, 0.05); hatch(c, 11, (i) => [-0.62 + i * 0.06, 0.03, -0.64 + i * 0.06, 0.1]);
    shape(c, (p) => p.ellipse(0.78, 0, 0.035, 0.32, 0, 0, 7), 'rgba(20,29,37,.35)', 0.02);
  },
  // og'ir qiruvchi: ikki motor va qo'sh dum
  jet(c) {
    shape(c, (p) => { p.moveTo(0.3, -0.12); p.quadraticCurveTo(0.24, -0.72, 0.1, -0.97); p.lineTo(-0.02, -0.95); p.lineTo(-0.1, 0); p.lineTo(-0.02, 0.95); p.lineTo(0.1, 0.97); p.quadraticCurveTo(0.24, 0.72, 0.3, 0.12); p.closePath(); }, '#6f7f74');
    shape(c, (p) => p.rect(-0.92, -0.46, 0.14, 0.92), '#6f7f74');
    for (const k of [-1, 1]) {
      shape(c, (p) => { p.moveTo(0.62, k * 0.42); p.quadraticCurveTo(0.6, k * 0.3, 0.3, k * 0.3); p.lineTo(-0.94, k * 0.37); p.lineTo(-0.94, k * 0.46); p.lineTo(0.3, k * 0.53); p.quadraticCurveTo(0.6, k * 0.53, 0.62, k * 0.42); }, '#8d9b8d');
      shape(c, (p) => p.ellipse(0.66, k * 0.42, 0.035, 0.24, 0, 0, 7), 'rgba(20,29,37,.35)', 0.02);
      shape(c, (p) => p.arc(0.08, k * 0.76, 0.11, 0, 7), PALE, 0.03); shape(c, (p) => p.arc(0.08, k * 0.76, 0.048, 0, 7), RED, 0);
      hatch(c, 13, (i) => [-0.8 + i * 0.08, k * 0.42 + 0.02, -0.82 + i * 0.08, k * 0.42 + 0.075]);
      shape(c, (p) => { p.moveTo(-0.96, k * 0.415 - 0.035); p.lineTo(-0.68, k * 0.415); p.lineTo(-0.96, k * 0.415 + 0.035); p.closePath(); }, RED, 0.025);
    }
    shape(c, (p) => { p.moveTo(0.92, 0); p.quadraticCurveTo(0.84, -0.13, 0.4, -0.14); p.quadraticCurveTo(-0.1, -0.13, -0.34, 0); p.quadraticCurveTo(-0.1, 0.13, 0.4, 0.14); p.quadraticCurveTo(0.84, 0.13, 0.92, 0); }, '#a3b0a2');
    shape(c, (p) => p.ellipse(0.24, 0, 0.2, 0.08, 0, 0, 7), '#5f8792', 0.035);
    for (const y of [-0.05, 0.05]) line(c, 0.84, y, 1.02, y, 0.035);
  },
  radar(c) {
    shape(c, (p) => p.arc(0, 0, 0.86, 0, 7), BRASS); shape(c, (p) => p.arc(0, 0, 0.72, 0, 7), '#1f4a4c', 0.04);
    c.save(); c.beginPath(); c.arc(0, 0, 0.7, 0, 7); c.clip();
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.72, -0.75 - i * 0.12, -0.63 - i * 0.12); c.fillStyle = `rgba(150,226,180,${0.5 - i * 0.05})`; c.fill(); }
    for (const r of [0.24, 0.47]) { c.beginPath(); c.arc(0, 0, r, 0, 7); stroke(c, 0.025, 'rgba(180,232,200,.65)'); }
    line(c, -0.7, 0, 0.7, 0, 0.022, 'rgba(180,232,200,.5)'); line(c, 0, -0.7, 0, 0.7, 0.022, 'rgba(180,232,200,.5)');
    line(c, 0, 0, 0.52, -0.47, 0.05, '#d8f5df');
    for (const [x, y] of [[0.05, -0.45], [-0.36, 0.2], [0.3, 0.3]]) { wash(c, x, y, 0.17, '216,245,223', 0.9); shape(c, (p) => p.arc(x, y, 0.055, 0, 7), '#eafbee', 0); }
    c.restore();
  },
  // zenit to'pi, yondan
  flak(c) {
    for (const k of [-1, 1]) line(c, 0, 0.3, k * 0.66, 0.82, 0.14);
    shape(c, (p) => { p.moveTo(-0.78, 0.92); p.lineTo(-0.66, 0.72); p.lineTo(0.66, 0.72); p.lineTo(0.78, 0.92); p.closePath(); }, DARK);
    c.save(); c.translate(-0.12, 0.12); c.rotate(-0.86);
    for (const y of [-0.13, 0.13]) { shape(c, (p) => p.rect(0.05, y - 0.05, 0.98, 0.1), PALE); shape(c, (p) => p.rect(0.88, y - 0.08, 0.17, 0.16), DARK, 0.035); for (let i = 0; i < 5; i++) line(c, 0.42 + i * 0.08, y - 0.04, 0.42 + i * 0.08, y + 0.04, 0.022); }
    shape(c, (p) => p.rect(-0.42, -0.24, 0.62, 0.48), STEEL); hatch(c, 8, (i) => [-0.34 + i * 0.065, 0.02, -0.38 + i * 0.065, 0.2]);
    c.restore();
    shape(c, (p) => p.arc(-0.02, 0.3, 0.24, 0, 7), '#6f7f86'); shape(c, (p) => p.arc(-0.02, 0.3, 0.09, 0, 7), BRASS, 0.035);
    shape(c, (p) => { p.moveTo(-0.62, 0.34); p.lineTo(-0.56, -0.14); p.lineTo(-0.28, -0.3); p.lineTo(-0.3, 0.36); p.closePath(); }, STEEL);
  },
  mine(c) {
    for (let i = 0; i < 8; i++) {
      const a = i * (Math.PI / 4) + 0.39, x = Math.cos(a), y = Math.sin(a);
      line(c, x * 0.5, y * 0.5, x * 0.8, y * 0.8, 0.15); shape(c, (p) => p.arc(x * 0.8, y * 0.8, 0.085, 0, 7), BRASS, 0.04);
    }
    shape(c, (p) => p.arc(0, 0, 0.58, 0, 7), DARK, 0.06);
    wash(c, -0.2, -0.22, 0.34, '225,232,230', 0.75);
    c.beginPath(); c.ellipse(0, 0.02, 0.57, 0.17, 0, 0.1, 3.04); stroke(c, 0.035);
    hatch(c, 11, (i) => [0.42 - i * 0.05, 0.2 + i * 0.028, 0.3 - i * 0.045, 0.4 + i * 0.012], 0.022);
    shape(c, (p) => p.arc(0, -0.08, 0.1, 0, 7), RED, 0.035);
  },
};

export function drawWeapon(c, kind, x, y, r, angle = 0) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(r, r);
  DRAW[kind](c);
  c.restore();
}

export function icon(kind, size) {
  const el = document.createElement('canvas'), d = Math.min(3, devicePixelRatio || 1);
  el.width = el.height = Math.round(size * d);
  el.style.width = el.style.height = `${size}px`;
  const c = el.getContext('2d');
  drawWeapon(c, kind, el.width / 2, el.height / 2, el.width / 2.08, ['torpedo', 'air', 'jet'].includes(kind) ? -0.6 : 0);
  return el;
}

// Portlagan mina: suvdagi qora dog' va bo'laklar.
export function burst(c, x, y, s, seed) {
  wash(c, x, y, s * 0.48, '20,24,28', 0.75);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + rnd(seed + i) * 0.4;
    line(c, x + Math.cos(a) * s * 0.2, y + Math.sin(a) * s * 0.2, x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4, Math.max(0.8, s * 0.06), '#e0b25c');
  }
  c.beginPath(); c.arc(x, y, s * 0.13, 0, 7); stroke(c, Math.max(0.8, s * 0.05), `rgba(${FOAM},.9)`);
}
