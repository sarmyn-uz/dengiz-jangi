// Tush va akvarel uslubidagi chizish vositalari.
export const INK = '#141d25';
export const RED = '#b5342a';
export const FOAM = '236,243,241';

export const rnd = (n) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
export const jit = (n, a) => (rnd(n) - 0.5) * 2 * a;

export function sheet(w, h) {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.round(w));
  el.height = Math.max(1, Math.round(h));
  return el;
}

export function trace(c, pts, close = true) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}

export function stroke(c, w, color = INK) {
  c.lineWidth = w;
  c.strokeStyle = color;
  c.lineJoin = c.lineCap = 'round';
  c.stroke();
}
export const fill = (c, color) => { c.fillStyle = color; c.fill(); };

export function line(c, x1, y1, x2, y2, w, color) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); stroke(c, w, color);
}

// Yumshoq akvarel dog'i.
export function wash(c, x, y, r, rgb, a) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.55, `rgba(${rgb},${a * 0.65})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

// Tutun: bir nechta dog' va ustidan yupqa siyoh jingalaklari.
const puffs = {};
function puffSheet(tone, k) {
  return (puffs[tone + k] ??= (() => {
    const el = sheet(128, 128), c = el.getContext('2d');
    const rgb = tone === 'dark' ? '34,38,42' : tone === 'fire' ? '226,110,38' : FOAM;
    for (let i = 0; i < 11; i++) {
      const a = rnd(k * 50 + i) * 6.28, q = rnd(k * 50 + i + 20) * 30;
      wash(c, 64 + Math.cos(a) * q, 64 + Math.sin(a) * q, 16 + rnd(k * 9 + i) * 17, rgb, 0.42);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.28 + k, q = 26 + rnd(k + i) * 8;
      c.beginPath();
      c.arc(64 + Math.cos(a) * q, 64 + Math.sin(a) * q, 9 + rnd(i + k * 3) * 6, a - 1.1, a + 1.0);
      stroke(c, 1.6, tone === 'light' ? 'rgba(40,60,70,.35)' : 'rgba(10,14,18,.5)');
    }
    return el;
  })());
}
export function puff(c, x, y, r, tone, k, alpha = 1) {
  if (alpha <= 0) return;
  c.globalAlpha = alpha;
  c.drawImage(puffSheet(tone, Math.floor(k) % 5), x - r, y - r, r * 2, r * 2);
  c.globalAlpha = 1;
}

// Olov: konturli "til"lar emas, bir-biriga singgan bo'yoq dog'lari.
export function flame(c, x, y, r, t, seed) {
  wash(c, x, y, r * 1.5, '224,96,30', 0.5 + 0.1 * Math.sin(t * 11 + seed));
  for (let i = 0; i < 5; i++) {
    const q = (t * 0.9 + i / 5 + rnd(seed)) % 1;
    puff(c, x + jit(seed + i, r * 0.4) + r * 0.25 * q, y + r * (0.15 - q * 0.95), r * (0.75 - q * 0.4), 'fire', seed + i, 0.95 * (1 - q));
  }
  wash(c, x, y + r * 0.1, r * 0.55, '255,226,150', 0.85 + 0.15 * Math.sin(t * 17 + seed));
}

// ---------- kemalar (tepadan ko'rinish) ----------
const STEEL = '#87949a', TOP = '#a7b1b3', DARK = '#56646c', TEAK = '#a98f68';

function paintShip(c, len, L, lw) {
  // L — soya yo'nalishi (mahalliy koordinatada), 1 birlik = 1 katak
  const a = len / 2 - 0.07;
  const b = { 4: 0.31, 3: 0.265, 2: 0.245, 1: 0.17 }[len];
  const hull = (k = 0) => {
    const A = a + k, B = b + k;
    c.beginPath();
    c.moveTo(-A, -B * 0.5);
    c.quadraticCurveTo(-A + 0.03, -B * 0.95, -A + 0.3 * a, -B);
    c.lineTo(A * 0.12, -B);
    c.bezierCurveTo(A * 0.55, -B, A * 0.84, -B * 0.42, A, 0);
    c.bezierCurveTo(A * 0.84, B * 0.42, A * 0.55, B, A * 0.12, B);
    c.lineTo(-A + 0.3 * a, B);
    c.quadraticCurveTo(-A + 0.03, B * 0.95, -A, B * 0.5);
    c.quadraticCurveTo(-A - 0.04, 0, -A, -B * 0.5);
    c.closePath();
  };
  const raised = (path, z, color) => {
    c.save(); c.translate(L[0] * z, L[1] * z); path(); fill(c, 'rgba(10,17,23,.5)'); c.restore();
    path(); fill(c, color); stroke(c, lw);
  };
  const box = (x, y, w, h, z, color = TOP, cut = 0.25) => raised(() => {
    const X = w / 2, Y = h / 2, q = Math.min(w, h) * cut;
    trace(c, [[x - X, y - Y + q], [x - X + q, y - Y], [x + X - q, y - Y], [x + X, y - Y + q], [x + X, y + Y - q], [x + X - q, y + Y], [x - X + q, y + Y], [x - X, y + Y - q]]);
  }, z, color);
  const disc = (x, y, rx, ry, z, color) => raised(() => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); }, z, color);
  const turret = (x, dir, z, n) => {
    const w = z * 0.42;
    disc(x, 0, z * 0.5, z * 0.5, 0.03, DARK);
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) / 2) * w * 0.62, x1 = x + dir * z * 0.4, x2 = x + dir * z * 1.45;
      line(c, x1 + L[0] * 0.07, y + L[1] * 0.07, x2 + L[0] * 0.07, y + L[1] * 0.07, z * 0.13, 'rgba(10,17,23,.4)');
      line(c, x1, y, x2, y, z * 0.17, INK);
      line(c, x1, y, x2 - dir * 0.01, y, z * 0.07, '#8d999d');
    }
    raised(() => trace(c, [[x - dir * z * 0.5, -w * 0.8], [x + dir * z * 0.15, -w], [x + dir * z * 0.5, -w * 0.6], [x + dir * z * 0.5, w * 0.6], [x + dir * z * 0.15, w], [x - dir * z * 0.5, w * 0.8]]), 0.07, TOP);
    line(c, x - dir * z * 0.3, -w * 0.5, x - dir * z * 0.3, w * 0.5, lw * 0.7);
  };
  const funnel = (x, rx, ry) => {
    disc(x, 0, rx, ry, 0.16, DARK);
    c.beginPath(); c.ellipse(x, 0, rx * 0.65, ry * 0.65, 0, 0, 7); fill(c, '#0d1318');
  };
  const gun = (x, y, dx, dy) => { disc(x, y, 0.045, 0.045, 0.03, TOP); line(c, x, y, x + dx, y + dy, lw * 1.3); };

  // suvdagi soya va ko'pik
  for (let i = 4; i > 0; i--) {
    c.save(); c.translate(L[0] * 0.13, L[1] * 0.13); hull(i * 0.018); fill(c, 'rgba(8,20,28,.13)'); c.restore();
  }
  hull(0.035); stroke(c, 0.06, `rgba(${FOAM},.3)`);
  c.save();
  c.setLineDash([0.16, 0.07, 0.05, 0.09]);
  hull(0.055); stroke(c, lw * 1.1, `rgba(${FOAM},.75)`);
  c.restore();

  hull();
  fill(c, len === 1 ? '#4d5b63' : STEEL);
  c.save();
  c.clip();
  if (len > 1) {
    c.save(); hull(-0.045); fill(c, len === 4 ? TEAK : '#98a3a5'); c.clip();
    for (let y = -b; y < b; y += len === 4 ? 0.036 : 0.075) line(c, -a, y, a, y + jit(y * 90, 0.004), lw * 0.45, 'rgba(30,26,20,.38)');
    if (len < 4) for (let x = -a; x < a; x += 0.24) line(c, x, -b, x, b, lw * 0.45, 'rgba(20,28,34,.3)');
    c.restore();
  }
  // soya tomondagi shtrix
  for (let x = -a; x < a; x += 0.055) line(c, x, b * (0.55 + rnd(x * 7) * 0.2), x + 0.05, b * 1.05, lw * 0.6, 'rgba(16,24,31,.5)');
  for (let i = 0; i < 5 * len; i++) wash(c, jit(i + len, a), jit(i * 3 + len, b), 0.09 + rnd(i) * 0.12, i % 2 ? '96,58,36' : '20,30,38', 0.14);
  c.restore();
  hull(); stroke(c, lw * 1.5);

  if (len > 1) {
    // langar zanjirlari va to'lqin qaytargich
    for (const k of [-1, 1]) line(c, a * 0.93, k * 0.02, a - 0.36, k * b * 0.3, lw * 0.8);
    trace(c, [[a - 0.5, -b * 0.62], [a - 0.42, 0], [a - 0.5, b * 0.62]], false); stroke(c, lw);
  }
  if (len === 4) {
    turret(1.12, 1, 0.32, 3); turret(0.68, 1, 0.32, 3); turret(-1.4, -1, 0.32, 3);
    box(-0.25, 0, 1.35, 0.4, 0.05, '#929da0');
    for (const x of [-0.75, -0.42, -0.08]) for (const k of [-1, 1]) gun(x, k * 0.235, 0.09, k * 0.05);
    box(0.24, 0, 0.3, 0.3, 0.12); box(0.28, 0, 0.16, 0.2, 0.16, '#bcc4c4'); line(c, 0.27, -0.17, 0.27, 0.17, lw * 1.8);
    funnel(-0.14, 0.12, 0.085); funnel(-0.46, 0.12, 0.085);
    box(-0.8, 0, 0.2, 0.22, 0.12); disc(-0.8, 0, 0.05, 0.05, 0.05, DARK);
    for (const k of [-1, 1]) disc(-1.05, k * 0.17, 0.09, 0.028, 0.03, '#d8d4c6');
  } else if (len === 3) {
    turret(0.72, 1, 0.27, 2); turret(-0.98, -1, 0.27, 2);
    box(-0.12, 0, 0.98, 0.3, 0.05, '#8d999d');
    box(0.23, 0, 0.25, 0.25, 0.12); line(c, 0.24, -0.14, 0.24, 0.14, lw * 1.8);
    funnel(-0.06, 0.085, 0.07); funnel(-0.32, 0.085, 0.07);
    for (const x of [-0.45, 0.02]) for (const k of [-1, 1]) gun(x, k * 0.19, 0.08, k * 0.04);
    box(-0.55, 0, 0.14, 0.16, 0.1);
  } else if (len === 2) {
    turret(0.42, 1, 0.21, 1); turret(-0.68, -1, 0.21, 1);
    box(0.08, 0, 0.26, 0.22, 0.09); line(c, 0.1, -0.12, 0.1, 0.12, lw * 1.6);
    funnel(-0.17, 0.07, 0.055);
    for (const k of [-1, 0, 1]) line(c, -0.46, k * 0.045, -0.28, k * 0.045, lw * 1.7, k ? INK : DARK);
  } else {
    line(c, -a * 0.8, 0, a * 0.85, 0, lw * 0.7, 'rgba(10,16,20,.7)');
    line(c, -a + 0.05, -0.12, -a + 0.05, 0.12, lw * 2);
    line(c, 0.17, 0, 0.29, 0, lw * 1.6);
    disc(0.01, 0, 0.13, 0.075, 0.12, '#6d7b82');
    disc(0.03, 0, 0.025, 0.02, 0.02, '#0d1318');
    disc(-0.2, 0, 0.03, 0.03, 0.01, '#6d7b82');
  }
}

const cache = new Map();
// px — bitta katakning qurilma pikselidagi o'lchami. Atrofida yarim katak zaxira bor.
function shipSheet(len, h, px, look) {
  const key = [len, h, px, look].join();
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 90) cache.clear();
  const el = sheet((h ? len + 1 : 2) * px, (h ? 2 : len + 1) * px), c = el.getContext('2d');
  c.scale(px, px);
  c.translate((h ? len + 1 : 2) / 2, (h ? 2 : len + 1) / 2);
  if (!h) c.rotate(-Math.PI / 2);
  paintShip(c, len, h ? [0.5, 0.85] : [-0.85, 0.5], Math.max(0.022, 0.9 / px));
  if (look !== 'ok') {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = look === 'bad' ? 'rgba(181,52,42,.6)' : 'rgba(28,38,46,.42)';
    c.fillRect(-9, -9, 18, 18);
    if (look === 'sunk') for (let i = 0; i < len * 4; i++) wash(c, jit(i + 3, len / 2), jit(i * 5, 0.25), 0.15, '6,8,10', 0.5);
  }
  cache.set(key, el);
  return el;
}

export function ship(c, x, y, len, h, s, d, look = 'ok') {
  const el = shipSheet(len, h, Math.round(s * d), look);
  c.drawImage(el, x - s / 2, y - s / 2, (h ? len + 1 : 2) * s, (h ? 2 : len + 1) * s);
}

// ---------- suv ----------
export function water(w, d, { base, deep, light }, H = w) {
  const el = sheet(w * d, H * d), c = el.getContext('2d');
  c.scale(d, d);
  c.fillStyle = base;
  c.fillRect(0, 0, w, H);
  for (let i = 0; i < 46 * (H / w); i++) wash(c, rnd(i) * w, rnd(i + 99) * H, w * (0.1 + rnd(i + 7) * 0.2), i % 5 < 3 ? deep : light, 0.2);
  // gravyuradagi kabi to'lqin shtrixlari
  const k = w / 370, step = Math.max(3.4, 6.4 * k);
  let n = 0;
  for (let y = step; y < H; y += step)
    for (let x = -10 * k; x < w; n++) {
      const l = (9 + rnd(n) * 20) * Math.max(0.6, k);
      const density = 0.5 + 0.5 * Math.sin(x / (47 * k) + Math.sin(y / (31 * k)) * 2.2);
      if (rnd(n + 0.5) < 0.25 + density * 0.55) {
        const Y = y + jit(n, step * 0.35), h = l * (0.1 + rnd(n + 3) * 0.1);
        c.beginPath();
        c.moveTo(x, Y);
        c.quadraticCurveTo(x + l * 0.3, Y - h, x + l * 0.55, Y - h * 0.2);
        c.quadraticCurveTo(x + l * 0.75, Y + h * 0.5, x + l, Y);
        stroke(c, Math.max(0.45, (0.5 + rnd(n + 8) * 0.6) * k), rnd(n + 5) < 0.62 ? `rgba(${deep},.5)` : `rgba(${light},.42)`);
      }
      x += l * (1.05 + rnd(n + 11) * 0.5);
    }
  return el;
}
