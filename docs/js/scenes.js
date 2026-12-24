import { FOAM, INK, fill, jit, line, puff, rnd, sheet, stroke, trace, wash } from './sketch.js';

// ---------- linkor, yon tomondan. 1 birlik = kema uzunligining 1/10 qismi, y=0 suv chizig'i ----------
function paintWarship(c, px) {
  const lw = Math.max(0.022, 0.8 / px);
  // Shakl: bo'yoq, o'ng tomonida shtrix soya, siyoh kontur.
  const part = (pts, color, shade = 0.4) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    trace(c, pts); fill(c, color);
    c.save(); c.clip();
    const from = x1 - (x1 - x0) * shade;
    c.fillStyle = 'rgba(18,28,36,.28)'; c.fillRect(from, y0, x1 - from, y1 - y0);
    for (let y = y0 - 0.2; y < y1 + 0.2; y += 0.052) line(c, from + jit(y * 60, 0.04), y + 0.07, x1, y, lw * 0.55, 'rgba(14,22,29,.6)');
    wash(c, x0, y0, (y1 - y0) * 0.9, '225,232,230', 0.28);
    c.restore();
    trace(c, pts); stroke(c, lw);
  };
  const box = (x0, x1, y0, y1, color, shade) => part([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], color, shade);
  const G = '#8a979c', G2 = '#a3adae', D = '#5c6a72';

  // machtalar va arqonlar
  line(c, 1.5, -2.6, 1.46, -4.05, lw * 1.7); line(c, -1.55, -1.7, -1.6, -3.35, lw * 1.6);
  for (const [x, y, w] of [[1.47, -3.55, 0.42], [1.48, -3.15, 0.55], [-1.58, -2.8, 0.36]]) line(c, x - w, y, x + w, y - 0.02, lw);
  for (const [x1, y1, x2, y2] of [[1.46, -4, 4.8, -1.12], [1.46, -4, -1.6, -3.3], [-1.6, -3.3, -4.8, -0.75], [1.05, -3.55, 0.7, -1.2], [1.9, -3.55, 2.1, -1.2], [-1.94, -2.8, -2.1, -1.1], [-1.22, -2.8, -1, -1.1]])
  { c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + 0.12, x2, y2); stroke(c, lw * 0.5, 'rgba(20,29,37,.75)'); }

  // to'p minoralari
  const turret = (x, y, dir) => {
    for (const k of [0, 0.055]) {
      line(c, x + dir * 0.3, y - 0.17 - k, x + dir * 1.12, y - 0.33 - k, 0.075, INK);
      line(c, x + dir * 0.3, y - 0.18 - k, x + dir * 1.1, y - 0.34 - k, 0.03, G2);
    }
    box(x - 0.24, x + 0.24, y - 0.05, y + 0.32, D);
    const p = [[-0.42, -0.02], [-0.42, -0.26], [-0.2, -0.33], [0.2, -0.33], [0.42, -0.15], [0.42, -0.02]];
    part(p.map(([a, b]) => [x + dir * a, y + b]), G);
  };
  turret(2.68, -1.2, 1); turret(3.5, -0.92, 1); turret(-2.75, -1.06, -1); turret(-3.6, -0.74, -1);

  // trubalar
  for (const x of [-0.78, 0.12]) {
    part([[x, -1.1], [x + 0.03, -2.2], [x + 0.52, -2.24], [x + 0.58, -1.1]], G, 0.5);
    part([[x + 0.01, -2.02], [x + 0.03, -2.26], [x + 0.53, -2.3], [x + 0.55, -2.05]], '#2a343b', 0.4);
    line(c, x + 0.1, -2, x + 0.09, -1.15, lw * 0.8);
  }
  // orqa minora
  box(-2, -1.15, -1.45, -1, G); box(-1.85, -1.3, -1.8, -1.45, G2); box(-1.78, -1.4, -1.93, -1.8, D);
  // ko'prik
  box(0.95, 2.1, -1.55, -1, G); box(1.05, 1.98, -2, -1.55, G2); box(1.12, 1.88, -2.36, -2, G); box(1.22, 1.74, -2.7, -2.36, G2); box(1.05, 1.9, -2.83, -2.7, D);
  for (const [x0, x1, y] of [[1.12, 1.9, -1.85], [1.18, 1.82, -2.23], [1.28, 1.7, -2.58]]) line(c, x0, y, x1, y, 0.075, '#141d25');
  for (const [x, y] of [[0.95, -1.56], [1.05, -2.01], [1.12, -2.37]]) line(c, x - 0.07, y, x + 1.1, y, lw * 1.3);
  // paluba ustki qismi
  part([[-2.2, -0.75], [-2.15, -1.12], [2.15, -1.12], [2.3, -0.8]], G, 0.12);
  for (let x = -1.95; x < 2.1; x += 0.27) { c.beginPath(); c.arc(x, -0.95, 0.035, 0, 7); fill(c, INK); }
  for (const x of [-1.6, -0.95, -0.3, 0.35, 1]) { // yordamchi to'plar
    line(c, x, -1.2, x + 0.34, -1.36, lw * 1.7);
    part([[x - 0.13, -1.1], [x - 0.11, -1.25], [x + 0.07, -1.28], [x + 0.13, -1.1]], G2);
  }

  // korpus
  const hull = [[-5, -0.72], [-3, -0.76], [0, -0.8], [2.4, -0.9], [4, -1.02], [5.15, -1.2], [4.98, -0.7], [4.72, 0], [4.5, 0.7], [-4.6, 0.7], [-4.92, 0], [-5.05, -0.4]];
  trace(c, hull); fill(c, '#74828a');
  c.save(); c.clip();
  const g = c.createLinearGradient(0, -1, 0, 0.6);
  g.addColorStop(0, 'rgba(205,214,213,.4)'); g.addColorStop(0.45, 'rgba(60,76,86,.1)'); g.addColorStop(1, 'rgba(12,22,30,.75)');
  c.fillStyle = g; c.fillRect(-6, -2, 12, 3);
  c.fillStyle = 'rgba(120,42,34,.75)'; c.fillRect(-6, 0.02, 12, 1);
  for (let i = 0; i < 330; i++) { // korpus shtrixi: pastga qarab zichlashadi
    const x = -5 + (i / 330) * 10.2, y = -0.55 + rnd(i) * 0.5;
    line(c, x, y, x - 0.05, y + 0.2 + rnd(i + 4) * 0.5, lw * 0.5, 'rgba(14,22,29,.5)');
  }
  for (let i = 0; i < 16; i++) { // zang oqmalari
    const x = jit(i + 2, 4.7), y = -0.66 + rnd(i) * 0.3;
    line(c, x, y, x + 0.01, y + 0.2 + rnd(i + 1) * 0.3, 0.03, 'rgba(126,72,42,.4)');
  }
  c.restore();
  for (const dy of [0.17, 0.45]) { c.beginPath(); c.moveTo(-5, -0.72 + dy); c.quadraticCurveTo(1, -0.8 + dy, 4.95, -1.15 + dy); stroke(c, lw * 0.5, 'rgba(20,29,37,.6)'); }
  for (let x = -4.5; x < 4.4; x += 0.3) if (rnd(x * 3) > 0.2) { c.beginPath(); c.arc(x, -0.43 - Math.max(0, x) * 0.045, 0.034, 0, 7); fill(c, '#10181e'); }
  trace(c, hull); stroke(c, lw * 1.4);
  line(c, 4.55, -0.85, 4.5, -0.5, lw * 1.8); c.beginPath(); c.arc(4.5, -0.56, 0.11, 0.2, 2.9); stroke(c, lw * 1.8);
  // panjara va bayroq ustuni
  for (let x = -4.9; x < 5; x += 0.2) { const y = -0.73 - Math.max(0, x + 1) ** 2 * 0.0125; line(c, x, y, x, y - 0.13, lw * 0.5); }
  line(c, -4.92, -0.72, -5.1, -1.55, lw * 1.2);
  part([[-5.08, -1.52], [-5.35, -1.47], [-5.72, -1.56], [-5.68, -1.24], [-5.33, -1.16], [-5.02, -1.22]], '#a8322a', 0.3);
}

let hull = null;
function warship(u, d) {
  const px = Math.round(u * d);
  if (hull?.px !== px) {
    const el = sheet(12.4 * px, 5.4 * px), c = el.getContext('2d');
    c.scale(px, px);
    c.translate(6.2, 4.5);
    paintWarship(c, px);
    hull = { px, el };
  }
  return hull.el;
}

let sky = null;
function paintSky(w, h, hy, d) {
  const key = [w, h, d].join();
  if (sky?.key === key) return sky.el;
  const el = sheet(w * d, h * d), c = el.getContext('2d');
  c.scale(d, d);
  const g = c.createLinearGradient(0, 0, 0, hy);
  g.addColorStop(0, '#e6e9e4'); g.addColorStop(0.45, '#cdd6d5'); g.addColorStop(0.85, '#d9cdb2'); g.addColorStop(1, '#b9b8a8');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  wash(c, w * 0.78, hy * 0.86, w * 0.5, '232,190,120', 0.55);
  for (let i = 0; i < 26; i++) { // bulutlar
    const x = rnd(i) * w * 1.1, y = hy * (0.42 + rnd(i + 30) * 0.45);
    c.save(); c.translate(x, y); c.scale(2.6, 1);
    wash(c, 0, 0, w * (0.04 + rnd(i + 3) * 0.07), i % 3 ? '92,112,122' : '240,241,235', 0.3);
    c.restore();
  }
  for (let i = 0; i < 90; i++) { // osmon shtrixi
    const y = hy * (0.45 + rnd(i) * 0.52), x = rnd(i + 200) * w, l = 20 + rnd(i + 9) * 70;
    line(c, x, y, x + l, y - l * 0.03, 0.5, 'rgba(28,42,52,.2)');
  }
  // uzoqdagi kemalar
  for (const [x, k] of [[0.09, 0.9], [0.9, 1.1]]) {
    const X = w * x, s = 5 * k;
    trace(c, [[-5, 0], [-5.5, -1], [-2, -1], [-1.8, -2], [-0.8, -2], [-0.7, -3], [-0.1, -3], [0, -2], [0.6, -2], [0.7, -4.2], [1, -4.2], [1.1, -2], [2, -1.8], [2.2, -1], [6, -1.4], [5.2, 0]].map(([a, b]) => [X + a * s, hy + 3 + b * s]));
    fill(c, 'rgba(62,80,90,.6)');
  }
  // chag'alaylar
  for (const [x, y, s] of [[0.14, 0.58, 9], [0.23, 0.52, 6], [0.87, 0.55, 7]]) {
    const X = w * x, Y = hy * y;
    c.beginPath(); c.moveTo(X - s, Y - s * 0.3); c.quadraticCurveTo(X - s * 0.4, Y - s * 0.6, X, Y); c.quadraticCurveTo(X + s * 0.5, Y - s * 0.7, X + s, Y - s * 0.45);
    stroke(c, 1.1, INK);
  }
  sky = { key, el };
  return el;
}

const swell = (x, t, k) => Math.sin(x * 0.021 + t * 0.7 + k * 2) * 0.55 + Math.sin(x * 0.047 - t * 0.9 + k * 5) * 0.3 + Math.sin(x * 0.011 + t * 0.35 + k) * 0.5;

function sea(c, w, h, y, amp, t, k, top, bottom) {
  const at = (x) => y - swell(x, t, k) * amp;
  c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, at(x));
  c.lineTo(w + 8, h); c.closePath();
  const g = c.createLinearGradient(0, y - amp, 0, Math.min(h, y + amp * 11));
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.fillStyle = g; c.fill();
  // to'lqin bo'ylab ketadigan siyoh va ko'pik chiziqlari
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < w / 34; i++) {
      const n = k * 100 + r * 31 + i, x = rnd(n) * w * 1.05 - 10, l = 12 + rnd(n + 1) * 34;
      const off = r * amp * 0.62 + rnd(n + 2) * 5;
      c.beginPath();
      for (let q = 0; q <= 4; q++) { const X = x + (l * q) / 4; q ? c.lineTo(X, at(X) + off) : c.moveTo(X, at(X) + off); }
      stroke(c, r ? 0.8 : 1.6, r === 0 || n % 4 === 0 ? `rgba(${FOAM},${r ? 0.32 : 0.8})` : 'rgba(10,20,28,.42)');
    }
  }
}

export function hero(c, w, h, t, d) {
  const hy = h * 0.565; // ufq
  c.drawImage(paintSky(w, h, hy, d), 0, 0, w, h);
  const u = Math.min(w / 10.9, h * 0.075, 62), amp = Math.max(5, u * 0.17);
  sea(c, w, h, hy + 6, amp * 0.5, t * 0.6, 1, '#7d959b', '#48626d');
  const x = w / 2, y = hy + u * 0.95;
  for (let i = 9; i >= 0; i--) {
    const q = (t * 0.075 + i / 10) % 1;
    for (const f of [-0.5, 0.4]) puff(c, x + u * (f - q * 5.6), y - u * (2.35 + q * 1.5 + Math.sin(q * 7 + i) * 0.12), u * (0.28 + q * 1.15), 'dark', i, 0.62 * (1 - q) * Math.min(1, q * 9));
  }
  c.save();
  c.translate(x, y + Math.sin(t * 0.8) * u * 0.06);
  c.rotate(Math.sin(t * 0.55) * 0.014);
  c.drawImage(warship(u, d), -6.2 * u, -4.5 * u, 12.4 * u, 5.4 * u);
  c.restore();
  // burun oldidagi ko'pik
  for (let i = 0; i < 9; i++) {
    const q = (t * 0.45 + i / 9) % 1;
    puff(c, x + u * (4.75 - q * 2.2), y + u * (0.02 + rnd(i) * 0.2 - Math.sin(q * 3.14) * 0.16), u * (0.16 + q * 0.3), 'light', i, 0.85 * (1 - q));
  }
  sea(c, w, h, y + u * 0.1, amp, t, 2, '#4f6c77', '#2a434f');
  sea(c, w, h, y + u * 1.35, amp * 1.4, t * 1.1, 3, '#34505d', '#182c38');
  sea(c, w, h, y + u * 2.9, amp * 1.8, t * 1.2, 4, '#213a47', '#0f1f29');
}

// Kutish ekrani: gravyura uslubidagi kompas, mili sekin tebranadi.
export function compass(c, w, h, t) {
  const R = Math.min(w, h) / 2 - 4;
  c.save();
  c.translate(w / 2, h / 2);
  for (const [r, l] of [[1, 1.6], [0.95, 0.7], [0.8, 0.7], [0.4, 0.6]]) { c.beginPath(); c.arc(0, 0, R * r, 0, 7); stroke(c, l); }
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2, r = i % 10 ? (i % 5 ? 0.91 : 0.87) : 0.81;
    line(c, Math.cos(a) * R * r, Math.sin(a) * R * r, Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, i % 10 ? 0.6 : 1.3);
  }
  const ray = (a, len, wide) => {
    c.save(); c.rotate(a);
    for (const k of [-1, 1]) {
      trace(c, [[0, 0], [k * R * wide, -R * wide], [0, -R * len]]);
      fill(c, k < 0 ? '#f3f4ef' : '#2c3e4a'); stroke(c, 0.9);
    }
    c.restore();
  };
  for (let i = 0; i < 8; i++) ray((i + 0.5) * (Math.PI / 4), 0.42, 0.06);
  for (let i = 0; i < 4; i++) ray((i + 0.5) * (Math.PI / 2), 0.6, 0.09);
  for (let i = 0; i < 4; i++) ray(i * (Math.PI / 2), 0.78, 0.11);
  c.rotate(0.5 + Math.sin(t * 0.9) * 0.16 + Math.sin(t * 2.3) * 0.04);
  trace(c, [[-R * 0.045, 0], [0, -R * 0.74], [R * 0.045, 0]]); fill(c, '#a8322a'); stroke(c, 0.9);
  trace(c, [[-R * 0.045, 0], [0, R * 0.6], [R * 0.045, 0]]); fill(c, '#d9ddd8'); stroke(c, 0.9);
  c.beginPath(); c.arc(0, 0, R * 0.075, 0, 7); fill(c, '#c8902f'); stroke(c, 1.1);
  c.restore();
}
