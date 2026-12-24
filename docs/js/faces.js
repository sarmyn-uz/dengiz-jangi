import { INK, fill, jit, line, puff, rnd, stroke, trace, wash } from './sketch.js';

// Reaksiyalar: keksa kapitanning olti kayfiyati. Tartibi rules.js dagi REACTIONS bilan bir xil.
const SKIN = '#d8a27c', HAIR = '#dcded8', NAVY = '#22384a', BRASS = '#c8963a';
const W = 0.042;

const path = (c, d) => { c.beginPath(); d(c); };
const arc = (c, x, y, r, a, b, w = W, col = INK) => { c.beginPath(); c.arc(x, y, r, a, b); stroke(c, w, col); };

// Yopiq shakl: bo'yoq, o'ng tomonda soya va shtrix, siyoh kontur.
function part(c, d, color, { shade = 0.35, from = 0.12, w = W } = {}) {
  path(c, d); fill(c, color);
  c.save(); c.clip();
  if (shade) {
    wash(c, 0.62, 0.3, 0.85, '40,30,40', shade);
    for (let i = 0; i < 16; i++) line(c, from + 0.26 + i * 0.045, -0.95 + rnd(i) * 0.1, from + i * 0.045 + jit(i, 0.03), 1, 0.009, 'rgba(20,29,37,.28)');
  }
  c.restore();
  path(c, d); stroke(c, w);
}

function head(c, m) {
  // soch va soqol
  const chin = m === 'laugh' ? 0.98 : 0.92;
  part(c, (p) => {
    p.moveTo(-0.6, -0.12);
    p.bezierCurveTo(-0.74, 0.12, -0.72, 0.42, -0.56, 0.6);
    p.quadraticCurveTo(-0.5, 0.78, -0.3, 0.8);
    p.quadraticCurveTo(-0.2, 0.93, 0, chin);
    p.quadraticCurveTo(0.2, 0.93, 0.3, 0.8);
    p.quadraticCurveTo(0.5, 0.78, 0.56, 0.6);
    p.bezierCurveTo(0.72, 0.42, 0.74, 0.12, 0.6, -0.12);
    p.closePath();
  }, HAIR, { shade: 0.22 });
  for (let i = 0; i < 17; i++) {
    const x = -0.5 + i * 0.0625, y = 0.62 + rnd(i) * 0.08 - Math.abs(x) * 0.2;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x * 0.95 + 0.02, y + 0.08, x * 0.86, y + 0.15 + rnd(i + 5) * 0.05); stroke(c, 0.015, 'rgba(20,29,37,.6)');
  }
  // yuz
  const skin = { angry: '#cf7a5e', shock: '#e2bd9f' }[m] ?? SKIN;
  part(c, (p) => {
    p.moveTo(-0.53, -0.3); p.bezierCurveTo(-0.6, 0.05, -0.56, 0.3, -0.36, 0.44);
    p.quadraticCurveTo(0, 0.6, 0.36, 0.44); p.bezierCurveTo(0.56, 0.3, 0.6, 0.05, 0.53, -0.3); p.closePath();
  }, skin, { shade: 0.3, w: W * 0.7 });
  c.save();
  path(c, (p) => p.ellipse(0, 0.08, 0.54, 0.44, 0, 0, 7)); c.clip();
  for (const x of [-0.36, 0.36]) wash(c, x, 0.2, 0.2, '190,70,50', m === 'shock' ? 0.12 : 0.42);
  c.restore();
}

function eyes(c, m) {
  const X = 0.235, Y = 0;
  const open = (x, r, look = [0, 0], pupil = 0.55) => {
    c.beginPath(); c.arc(x, Y, r, 0, 7); fill(c, '#f6f4ec'); stroke(c, W * 0.8);
    c.beginPath(); c.arc(x + look[0] * r, Y + look[1] * r, r * pupil, 0, 7); fill(c, INK);
    c.beginPath(); c.arc(x + look[0] * r - r * 0.18, Y + look[1] * r - r * 0.2, r * 0.15, 0, 7); fill(c, '#fff');
  };
  const brow = (x, y1, y2, w = 0.095) => {
    c.beginPath(); c.moveTo(x - 0.16, y1); c.quadraticCurveTo(x, (y1 + y2) / 2 - 0.05, x + 0.16, y2); stroke(c, w + 0.035);
    c.beginPath(); c.moveTo(x - 0.16, y1); c.quadraticCurveTo(x, (y1 + y2) / 2 - 0.05, x + 0.16, y2); stroke(c, w - 0.03, HAIR);
  };
  if (m === 'laugh') {
    for (const x of [-X, X]) arc(c, x, Y + 0.06, 0.12, Math.PI * 1.08, Math.PI * 1.92, 0.06);
    brow(-X, -0.16, -0.2); brow(X, -0.2, -0.16);
  } else if (m === 'shock') {
    open(-X, 0.165, [0, 0.05], 0.3); open(X, 0.165, [0, 0.05], 0.3);
    brow(-X, -0.25, -0.31); brow(X, -0.31, -0.25);
  } else if (m === 'angry') {
    for (const x of [-X, X]) { open(x, 0.115, [x > 0 ? -0.25 : 0.25, 0.1], 0.5); }
    brow(-X, -0.2, -0.02, 0.12); brow(X, -0.02, -0.2, 0.12);
    line(c, -0.05, -0.12, -0.035, -0.02, W * 0.7); line(c, 0.05, -0.12, 0.035, -0.02, W * 0.7);
  } else if (m === 'cry') {
    for (const x of [-X, X]) { open(x, 0.115, [0, 0.35]); arc(c, x, Y + 0.02, 0.125, Math.PI * 1.02, Math.PI * 1.98, 0.055); }
    brow(-X, -0.1, -0.22); brow(X, -0.22, -0.1);
  } else if (m === 'smug') {
    arc(c, -X, Y - 0.03, 0.12, Math.PI * 0.12, Math.PI * 0.88, 0.06); brow(-X, -0.12, -0.1);
    open(X, 0.115, [-0.2, 0]); brow(X, -0.22, -0.25);
  } else {
    open(-X, 0.115, [0.15, -0.05]); open(X, 0.115, [0.15, -0.05]);
    brow(-X, -0.15, -0.17); brow(X, -0.17, -0.15);
  }
}

function mouth(c, m) {
  const hole = (d) => { path(c, d); fill(c, '#4a1a1c'); };
  if (m === 'laugh') {
    const d = (p) => { p.moveTo(-0.3, 0.36); p.quadraticCurveTo(0, 0.44, 0.3, 0.36); p.quadraticCurveTo(0.26, 0.76, 0, 0.77); p.quadraticCurveTo(-0.26, 0.76, -0.3, 0.36); };
    hole(d); c.save(); c.clip();
    c.beginPath(); c.ellipse(0, 0.76, 0.17, 0.12, 0, 0, 7); fill(c, '#c4554c');
    c.fillStyle = '#f3f0e4'; c.fillRect(-0.3, 0.34, 0.6, 0.13); c.restore();
    path(c, d); stroke(c, W);
  } else if (m === 'shock') {
    const d = (p) => p.ellipse(0, 0.58, 0.12, 0.16, 0, 0, 7);
    hole(d); path(c, d); stroke(c, W);
  } else if (m === 'angry') {
    const d = (p) => { p.moveTo(-0.26, 0.6); p.quadraticCurveTo(0, 0.42, 0.26, 0.6); p.quadraticCurveTo(0, 0.68, -0.26, 0.6); };
    path(c, d); fill(c, '#f3f0e4'); stroke(c, W);
    line(c, -0.2, 0.585, 0.2, 0.585, 0.02); for (const x of [-0.1, 0, 0.1]) line(c, x, 0.52, x, 0.63, 0.02);
  } else if (m === 'cry') arc(c, 0, 0.72, 0.17, Math.PI * 1.2, Math.PI * 1.8, 0.055);
  else if (m === 'smug') { c.beginPath(); c.moveTo(-0.2, 0.52); c.quadraticCurveTo(0.05, 0.62, 0.24, 0.47); stroke(c, 0.055); }
  else arc(c, 0, 0.36, 0.22, Math.PI * 0.22, Math.PI * 0.78, 0.055);

  // mo'ylov
  const tip = { cry: 0.56, angry: 0.52, laugh: 0.24, smug: 0.34 }[m] ?? 0.4;
  for (const k of [-1, 1]) {
    const d = (p) => {
      p.moveTo(0, 0.3); p.quadraticCurveTo(k * 0.2, 0.22, k * 0.32, 0.36); p.quadraticCurveTo(k * 0.42, 0.4, k * 0.52, tip);
      p.quadraticCurveTo(k * 0.44, 0.55, k * 0.24, 0.5); p.quadraticCurveTo(k * 0.08, 0.48, 0, 0.38); p.closePath();
    };
    path(c, d); fill(c, '#eceee8'); stroke(c, W * 0.85);
    for (let i = 0; i < 4; i++) line(c, k * (0.1 + i * 0.08), 0.31 + i * 0.012, k * (0.16 + i * 0.085), 0.41 + i * 0.012, 0.014, 'rgba(20,29,37,.6)');
  }
  // burun
  const nose = (p) => { p.moveTo(-0.055, 0.02); p.bezierCurveTo(-0.17, 0.2, -0.15, 0.32, 0, 0.32); p.bezierCurveTo(0.15, 0.32, 0.17, 0.2, 0.055, 0.02); };
  path(c, nose); fill(c, m === 'angry' || m === 'laugh' ? '#c96a50' : '#cf8a68'); stroke(c, W * 0.8);
  wash(c, -0.04, 0.2, 0.07, '255,235,215', 0.55);
}

function cap(c, lift) {
  c.save(); c.translate(0, -lift); if (lift) c.rotate(-0.1);
  part(c, (p) => {
    p.moveTo(-0.58, -0.4); p.quadraticCurveTo(-0.86, -0.5, -0.8, -0.66); p.bezierCurveTo(-0.6, -0.96, 0.6, -0.96, 0.8, -0.66);
    p.quadraticCurveTo(0.86, -0.5, 0.58, -0.4); p.closePath();
  }, '#f1f1ea', { shade: 0.32 });
  part(c, (p) => { p.moveTo(-0.6, -0.5); p.quadraticCurveTo(0, -0.64, 0.6, -0.5); p.lineTo(0.57, -0.27); p.quadraticCurveTo(0, -0.4, -0.57, -0.27); p.closePath(); }, NAVY, { shade: 0.3 });
  path(c, (p) => { p.moveTo(-0.57, -0.3); p.quadraticCurveTo(0, -0.42, 0.57, -0.3); p.quadraticCurveTo(0.3, -0.13, 0, -0.13); p.quadraticCurveTo(-0.3, -0.13, -0.57, -0.3); });
  fill(c, '#121b23'); stroke(c, W * 0.8);
  c.beginPath(); c.moveTo(-0.36, -0.25); c.quadraticCurveTo(-0.1, -0.31, 0.12, -0.28); stroke(c, 0.022, 'rgba(236,243,241,.6)');
  // langar nishoni
  c.beginPath(); c.arc(0, -0.5, 0.125, 0, 7); fill(c, BRASS); stroke(c, W * 0.7);
  c.beginPath(); c.moveTo(0, -0.58); c.lineTo(0, -0.42); c.moveTo(-0.045, -0.54); c.lineTo(0.045, -0.54); c.moveTo(-0.06, -0.47); c.quadraticCurveTo(0, -0.38, 0.06, -0.47); stroke(c, 0.026);
  c.restore();
}

function tear(c, x, y, r) {
  path(c, (p) => { p.moveTo(x, y - r * 1.7); p.quadraticCurveTo(x + r * 1.3, y, x, y + r); p.quadraticCurveTo(x - r * 1.3, y, x, y - r * 1.7); });
  fill(c, '#8cc3d6'); stroke(c, W * 0.6);
}

const EXTRA = {
  laugh(c) { tear(c, -0.5, 0.13, 0.075); tear(c, 0.5, 0.13, 0.075); },
  cry(c) {
    for (const x of [-0.26, 0.26]) {
      path(c, (p) => { p.moveTo(x - 0.05, 0.11); p.lineTo(x + 0.05, 0.11); p.quadraticCurveTo(x + 0.09 * Math.sign(x), 0.3, x + 0.07 + Math.sign(x) * 0.05, 0.42); p.lineTo(x - 0.07 + Math.sign(x) * 0.05, 0.42); p.closePath(); });
      fill(c, '#8cc3d6'); stroke(c, W * 0.5);
    }
    tear(c, 0.4, 0.74, 0.075); tear(c, -0.42, 0.68, 0.065);
  },
  shock(c) {
    for (const a of [-2.55, -2.2, -0.94, -0.59]) line(c, Math.cos(a) * 0.86, Math.sin(a) * 0.6 + 0.12, Math.cos(a) * 1, Math.sin(a) * 0.72 + 0.12, 0.045);
    tear(c, 0.66, -0.06, 0.075);
  },
  angry(c) {
    for (const k of [-1, 1]) for (const [x, y, r] of [[0.74, -0.1, 0.17], [0.88, -0.28, 0.14]]) { puff(c, k * x, y, r * 1.5, 'light', x * 9, 1); c.beginPath(); c.arc(k * x, y, r * 0.72, k > 0 ? -2.4 : -0.9, k > 0 ? 1.2 : 4.1); stroke(c, W * 0.75); }
  },
  smug(c) {
    c.beginPath(); c.moveTo(0.2, 0.5); c.quadraticCurveTo(0.42, 0.62, 0.62, 0.6); stroke(c, 0.12); stroke(c, 0.055, '#7a4a2c');
    path(c, (p) => { p.moveTo(0.56, 0.38); p.lineTo(0.86, 0.38); p.quadraticCurveTo(0.87, 0.7, 0.7, 0.7); p.quadraticCurveTo(0.56, 0.69, 0.56, 0.38); });
    fill(c, '#7a4a2c'); stroke(c, W);
    c.beginPath(); c.ellipse(0.71, 0.38, 0.15, 0.045, 0, 0, 7); fill(c, '#e07a2e'); stroke(c, W * 0.7);
    c.beginPath(); c.moveTo(0.72, 0.28); c.bezierCurveTo(0.58, 0.16, 0.92, 0.08, 0.78, -0.08); c.bezierCurveTo(0.7, -0.18, 0.9, -0.22, 0.86, -0.32); stroke(c, 0.1, 'rgba(120,134,142,.55)'); stroke(c, 0.03, 'rgba(20,29,37,.75)');
  },
  salute(c) {
    part(c, (p) => { p.moveTo(0.98, 0.98); p.lineTo(0.62, 0.98); p.lineTo(0.7, 0.42); p.lineTo(0.97, 0.46); p.closePath(); }, NAVY, { shade: 0.2 });
    line(c, 0.69, 0.55, 0.96, 0.585, 0.05, BRASS); line(c, 0.68, 0.66, 0.96, 0.695, 0.05, BRASS);
    part(c, (p) => {
      p.moveTo(0.72, 0.42); p.quadraticCurveTo(0.68, 0.24, 0.6, 0.1); p.lineTo(0.36, -0.2); p.quadraticCurveTo(0.36, -0.3, 0.47, -0.27);
      p.lineTo(0.84, -0.02); p.quadraticCurveTo(0.98, 0.16, 0.95, 0.45); p.closePath();
    }, SKIN, { shade: 0.2 });
    line(c, 0.5, -0.13, 0.74, 0.08, 0.02); line(c, 0.58, -0.02, 0.76, 0.17, 0.02);
    c.beginPath(); c.moveTo(0.64, 0.15); c.quadraticCurveTo(0.56, 0.22, 0.6, 0.32); c.quadraticCurveTo(0.68, 0.34, 0.74, 0.26); fill(c, SKIN); stroke(c, W * 0.75);
  },
};

export function face(mood, size) {
  const el = document.createElement('canvas'), d = Math.min(3, devicePixelRatio || 1);
  el.width = el.height = size * d;
  el.style.width = el.style.height = `${size}px`;
  const c = el.getContext('2d');
  c.translate(el.width / 2, el.height / 2);
  c.scale(el.width / 2.12, el.height / 2.12);
  if (mood === 'laugh') c.rotate(-0.13);
  if (mood === 'shock') c.translate(0, 0.07);
  if (mood === 'angry') EXTRA.angry(c);
  head(c, mood);
  eyes(c, mood);
  mouth(c, mood);
  cap(c, mood === 'shock' ? 0.13 : 0);
  if (mood !== 'angry') EXTRA[mood]?.(c);
  return el;
}
