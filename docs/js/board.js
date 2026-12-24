import { SIZE, inside, shipCells, FLAK, bombSize, canPlace, fitsMate, layMines, radarCells, torpedoPath, weaponCells } from './rules.js';
import { burst, drawWeapon } from './weapons.js';
import { FOAM, INK, flame, jit, line, puff, rnd, ship as drawShip, stroke, wash, water } from './sketch.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SLOW = 45; // ms, sokin payt (suv, tutun) kadrlari orasi
const boards = new Set();
const scenes = new Set();

// Barcha canvaslar uchun bitta sikl.
let slowAt = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const slow = !calm && now - slowAt > SLOW;
  if (slow) slowAt = now;
  for (const b of boards) b.frame(now, slow);
  if (slow || calm) for (const s of scenes) s(now);
}
requestAnimationFrame(loop);

export function fit(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return null;
  const d = Math.min(3, devicePixelRatio || 1);
  const W = Math.round(w * d), H = Math.round(h * d);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = canvas.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  return { c, w, h, d };
}

// Bezak sahnalar (bosh sahifa va kutish ekrani).
export function scene(canvas, draw) {
  scenes.add((now) => {
    const f = fit(canvas);
    if (!f) return;
    f.c.clearRect(0, 0, f.w, f.h);
    draw(f.c, f.w, f.h, calm ? 2 : now / 1000, f.d);
  });
}

export class Board {
  constructor(canvas, colors) {
    Object.assign(this, { canvas, colors });
    this.ships = [];
    this.rows = SIZE; // 2 vs 2 da 14
    this.shots = '.'.repeat(100);
    this.mate = null; // sherikning { ships, mines, flak }: ko'rinadi, lekin surib bo'lmaydi
    this.mines = [];
    this.flak = null; // zenit qo'riqlaydigan joy
    this.scans = []; // radar natijalari: { x, y, n, cells }
    this.weapon = null; // qo'ldagi maxsus qurol
    this.flat = true; // qiruvchi zarbasi yotiq (4×2) yoki tik (2×4)
    this.effects = [];
    this.mode = 'view'; // view | aim | place
    this.aim = null;
    this.drag = null;
    this.lastShot = null;
    this.dirty = true;
    this.base = document.createElement('canvas');
    boards.add(this);
    new ResizeObserver(() => (this.dirty = true)).observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    // surishdan keyin brauzer "inersiya"si keyingi tugma bosilishini yutib yubormasin
    canvas.addEventListener('touchstart', (e) => this.mode !== 'view' && e.cancelable && e.preventDefault(), { passive: false });
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', () => { this.drag = this.aim = null; this.dirty = true; });
    canvas.addEventListener('keydown', (e) => this.key(e));
  }

  set(data) {
    if (data.rows && data.rows !== this.rows) {
      this.shots = '.'.repeat(SIZE * data.rows);
      this.cursor = null;
      this.canvas.style.aspectRatio = `1 / ${0.04 + 0.096 * data.rows}`;
    }
    Object.assign(this, data);
    this.dirty = true;
  }

  get metrics() {
    const w = this.canvas.clientWidth;
    const pad = Math.max(4, w * 0.02);
    const s = (w - pad * 2) / SIZE;
    return { w, pad, s, h: pad * 2 + s * this.rows };
  }

  // --- chizish ---
  frame(now, slow) {
    if (!this.effects.length && !slow && !this.dirty) return;
    const f = fit(this.canvas);
    if (!f) return;
    const { c, w, h, d } = f;
    if (this.dirty || this.base.width !== this.canvas.width || this.base.height !== this.canvas.height) {
      this.base.width = this.canvas.width;
      this.base.height = this.canvas.height;
      const bc = this.base.getContext('2d');
      bc.setTransform(d, 0, 0, d, 0, 0);
      this.paint(bc, w, d);
      this.dirty = false;
    }
    c.clearRect(0, 0, w, h);
    c.drawImage(this.base, 0, 0, w, h);
    this.paintLive(c, calm ? 1 : now / 1000);
    this.effects = this.effects.filter((e) => now - e.t0 < e.dur);
    for (const e of this.effects) this.paintEffect(c, e, Math.max(0, (now - e.t0) / e.dur));
  }

  paint(c, w, d) {
    const { pad, s, h } = this.metrics;
    const e = w - pad;
    const size = [w, h, d].join();
    if (this.seaSize !== size) { this.sea = water(w, d, this.colors, h); this.seaSize = size; }
    c.drawImage(this.sea, 0, 0, w, h);

    for (let i = 1; i < this.rows; i++) {
      const p = pad + i * s;
      if (i < SIZE) line(c, p + jit(i, 0.5), pad, p + jit(i + 9, 0.5), h - pad, Math.max(0.6, s * 0.024), `rgba(${FOAM},.42)`);
      line(c, pad, p + jit(i + 20, 0.5), e, p + jit(i + 30, 0.5), Math.max(0.6, s * 0.024), `rgba(${FOAM},.42)`);
    }

    const drag = this.drag?.moved ? this.drag : null;
    if (this.mate) {
      // sherikniki och rangda
      c.globalAlpha = 0.5;
      for (const sh of this.mate.ships) drawShip(c, pad + sh.x * s, pad + sh.y * s, sh.len, sh.h, s, d, 'ok');
      for (const m of this.mate.mines) drawWeapon(c, 'mine', pad + (m.x + 0.5) * s, pad + (m.y + 0.5) * s, s * 0.4);
      c.globalAlpha = 1;
    }
    for (const [i, sh] of this.ships.entries()) {
      if (drag?.i === i) continue;
      drawShip(c, pad + sh.x * s, pad + sh.y * s, sh.len, sh.h, s, d, sh.sunk ? 'sunk' : 'ok');
    }
    this.taken = new Set([...this.ships, ...(this.mate?.ships ?? [])].flatMap(shipCells).map(([x, y]) => y * SIZE + x));

    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < SIZE; x++) this.paintMark(c, this.shots[y * SIZE + x], pad + (x + 0.5) * s, pad + (y + 0.5) * s, s, x * 7 + y * 77);

    // cho'kkan kema ustidan qizil qalam chizig'i
    for (const sh of this.ships) {
      if (!sh.sunk) continue;
      const X = pad + (sh.x + (sh.h ? 0.02 : 0.22)) * s, Y = pad + (sh.y + (sh.h ? 0.78 : 0.02)) * s;
      const X2 = pad + (sh.x + (sh.h ? sh.len - 0.02 : 0.78)) * s, Y2 = pad + (sh.y + (sh.h ? 0.22 : sh.len - 0.02)) * s;
      line(c, X, Y, X2, Y2, Math.max(1.3, s * 0.075), '#d8493c');
    }

    for (const [i, m] of this.mines.entries()) if (drag?.mine !== i) drawWeapon(c, 'mine', pad + (m.x + 0.5) * s, pad + (m.y + 0.5) * s, s * 0.4);
    const flak = drag?.flak ? drag.ghost : this.flak;
    for (const f of [this.mate?.flak, flak]) if (f) this.paintFlak(c, f, pad, s);
    for (const scan of this.scans) this.paintScan(c, scan, pad, s);
    if (this.lastShot) this.paintCorner(c, pad + this.lastShot.x * s, pad + this.lastShot.y * s, s, ...(this.lastShot.size ?? [1, 1]));
    if (drag?.mine >= 0) {
      c.globalAlpha = drag.ok ? 1 : 0.4;
      drawWeapon(c, 'mine', pad + (drag.ghost.x + 0.5) * s, pad + (drag.ghost.y + 0.5) * s, s * 0.5);
      c.globalAlpha = 1;
    } else if (drag && !drag.flak) {
      const { ghost, ok } = drag;
      drawShip(c, pad + ghost.x * s, pad + ghost.y * s, ghost.len, ghost.h, s, d, ok ? 'ok' : 'bad');
    }
    this.paintFrame(c, w, h, pad, s);
    if (this.aim) this.paintAim(c, pad, s);
  }

  // Dengiz xaritalaridagi kabi oq-qora darajali ramka.
  paintFrame(c, w, h, pad, s) {
    c.fillStyle = '#eef0ea';
    for (const r of [[0, 0, w, pad], [0, h - pad, w, pad], [0, 0, pad, h], [w - pad, 0, pad, h]]) c.fillRect(...r);
    c.fillStyle = INK;
    const q = pad * 0.24, t = pad * 0.42;
    for (let i = 0; i < this.rows; i++) {
      const p = pad + i * s, wide = i < SIZE;
      if (i % 2) { if (wide) c.fillRect(p, q, s, t); c.fillRect(q, p, t, s); }
      else { if (wide) c.fillRect(p, h - q - t, s, t); c.fillRect(w - q - t, p, t, s); }
    }
    const lw = Math.max(0.8, pad * 0.13);
    c.strokeStyle = INK;
    for (const i of [lw / 2, q + t, pad]) { c.lineWidth = lw; c.strokeRect(i, i, w - 2 * i, h - 2 * i); }
  }

  paintFlak(c, { y }, pad, s) {
    const X = pad, Y = pad + y * s, l = s * SIZE, m = s * FLAK;
    c.fillStyle = 'rgba(240,196,110,.17)'; c.fillRect(X, Y, l, m);
    c.setLineDash([s * 0.3, s * 0.18]);
    for (const [w, col] of [[s * 0.12, 'rgba(20,29,37,.55)'], [s * 0.06, '#f0c46e']]) { c.beginPath(); c.rect(X + s * 0.04, Y + s * 0.04, l - s * 0.08, m - s * 0.08); stroke(c, Math.max(1, w), col); }
    c.setLineDash([]);
    const r = Math.max(8, s * 0.5), cx = X + l - r * 0.75, cy = Y + r * 0.75;
    c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fillStyle = '#f0c46e'; c.fill(); stroke(c, Math.max(0.8, s * 0.05));
    drawWeapon(c, 'flak', cx, cy, r * 0.72);
  }

  // Radar doirasi: topilgan kema kataklari yashil belgi bilan, burchagida ularning soni. Hammasi ochilgach kerak emas.
  paintScan(c, { x, y, n, cells }, pad, s) {
    if (!radarCells(x, y).some(([a, b]) => this.shots[b * SIZE + a] === '.')) return;
    const X = pad + (x - 1) * s, Y = pad + (y - 1) * s;
    c.fillStyle = 'rgba(150,226,180,.13)'; c.fillRect(X, Y, s * 3, s * 3);
    c.setLineDash([s * 0.16, s * 0.2]);
    c.strokeStyle = '#a9e6bd'; c.lineWidth = Math.max(1, s * 0.05); c.strokeRect(X + s * 0.05, Y + s * 0.05, s * 2.9, s * 2.9);
    c.setLineDash([]);
    for (const [a, b] of cells) {
      if (this.shots[b * SIZE + a] !== '.') continue;
      const cx = pad + (a + 0.5) * s, cy = pad + (b + 0.5) * s;
      wash(c, cx, cy, s * 0.62, '150,240,185', 0.75);
      c.beginPath(); c.arc(cx, cy, s * 0.27, 0, 7); stroke(c, Math.max(2, s * 0.13), 'rgba(12,30,28,.65)'); stroke(c, Math.max(1, s * 0.07), '#c9ffdb');
      c.beginPath(); c.arc(cx, cy, s * 0.09, 0, 7); c.fillStyle = '#eafff1'; c.fill();
    }
    const r = Math.max(6, s * 0.3);
    c.beginPath(); c.arc(X + r * 0.8, Y + r * 0.8, r, 0, 7); c.fillStyle = '#a9e6bd'; c.fill(); stroke(c, Math.max(0.8, s * 0.04));
    c.fillStyle = INK; c.font = `800 ${r * 1.5}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(n, X + r * 0.8, Y + r * 0.88);
  }

  paintCorner(c, X, Y, s, w = 1, h = 1) {
    const q = s * 0.06, l = s * 0.24, e = s * w - q, f = s * h - q;
    c.beginPath();
    for (const [x, y, dx, dy] of [[q, q, 1, 1], [e, q, -1, 1], [e, f, -1, -1], [q, f, 1, -1]]) {
      c.moveTo(X + x + dx * l, Y + y); c.lineTo(X + x, Y + y); c.lineTo(X + x, Y + y + dy * l);
    }
    stroke(c, Math.max(1.2, s * 0.055), '#f3d9a0');
  }

  paintMark(c, m, x, y, s, seed) {
    if (m === 'm') burst(c, x, y, s, seed);
    else if (m === '-') {
      c.beginPath(); c.arc(x, y, Math.max(0.9, s * 0.045), 0, 7);
      c.fillStyle = `rgba(${FOAM},.7)`; c.fill();
    } else if (m === 'o') {
      // suvdagi halqalar
      wash(c, x, y, s * 0.36, FOAM, 0.55);
      for (const [r, w, a] of [[0.13, 0.07, 1], [0.25, 0.05, 0.9], [0.38, 0.03, 0.6]]) {
        for (let i = 0; i < 3; i++) {
          const from = rnd(seed + r * 9) * 6 + i * 2.1;
          c.beginPath(); c.ellipse(x, y, r * s, r * s * 0.86, 0, from, from + 1.75);
          stroke(c, Math.max(0.8, s * w), `rgba(${FOAM},${a})`);
        }
      }
    } else if (m === 'x' || m === '#') {
      wash(c, x, y, s * 0.5, '12,12,12', m === 'x' ? 0.8 : 0.25);
      for (let i = 0; i < (m === 'x' ? 9 : 0); i++) {
        const a = (i / 9) * 6.28 + rnd(seed + i), r = s * (0.24 + rnd(seed + i + 3) * 0.2);
        line(c, x + Math.cos(a) * s * 0.13, y + Math.sin(a) * s * 0.13, x + Math.cos(a) * r, y + Math.sin(a) * r, Math.max(0.6, s * 0.03), 'rgba(10,10,10,.75)');
      }
    }
  }

  // Doimiy harakat: suv yaltirashi, yong'in va tutun.
  paintLive(c, t) {
    const { pad, s } = this.metrics;
    for (let i = 0; i < 2.6 * this.rows; i++) {
      const life = t * 0.22 + rnd(i + 5), q = life % 1, n = i * 13 + (Math.floor(life) % 50);
      const gx = rnd(n) * 9.4, gy = 0.2 + rnd(n + 0.3) * (this.rows - 0.5);
      if (this.taken?.has(Math.floor(gy) * SIZE + Math.floor(gx)) || this.taken?.has(Math.floor(gy) * SIZE + Math.floor(gx + 0.5))) continue;
      const x = pad + (gx + q * 0.15) * s, y = pad + gy * s, l = s * 0.42;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * 0.4, y - l * 0.25, x + l, y);
      stroke(c, Math.max(0.6, s * 0.032), `rgba(${FOAM},${Math.sin(q * Math.PI) * 0.65})`);
    }
    for (let i = 0; i < this.shots.length; i++) {
      if (this.shots[i] !== 'x') continue;
      const x = pad + ((i % SIZE) + 0.5) * s, y = pad + (Math.floor(i / SIZE) + 0.5) * s;
      flame(c, x, y + s * 0.08, s * 0.36, t, i);
      for (let k = 0; k < 3; k++) {
        const q = (t * 0.3 + k / 3 + rnd(i)) % 1;
        puff(c, x + s * 0.45 * q, y - s * (0.2 + 0.75 * q), s * (0.2 + 0.36 * q), 'dark', i + k, 0.75 * (1 - q));
      }
    }
  }

  // Qurol qamrovi: kataklar yoritiladi, torpedada chetdan o'q chiqadi.
  paintTarget(c, pad, s) {
    const cells = weaponCells(this.aim, this.rows);
    const free = cells.some(([x, y]) => this.shots[y * SIZE + x] === '.');
    const col = free ? '#ffdf9a' : 'rgba(236,243,241,.4)';
    const xs = cells.map((p) => p[0]), ys = cells.map((p) => p[1]);
    const X = pad + Math.min(...xs) * s, Y = pad + Math.min(...ys) * s;
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
    c.fillStyle = `rgba(255,223,154,${free ? 0.24 : 0.08})`; c.fillRect(X, Y, w, h);
    for (const [k, q] of [[s * 0.12, 'rgba(12,22,30,.55)'], [s * 0.06, col]]) { c.beginPath(); c.rect(X, Y, w, h); stroke(c, k, q); }
    if (this.aim.w !== 'torpedo') return;
    const [[ax, ay], [bx, by]] = cells;
    const a = Math.atan2(by - ay, bx - ax);
    drawWeapon(c, 'torpedo', pad + (ax + 0.5) * s, pad + (ay + 0.5) * s, s * 0.62, a);
    for (let i = 2; i < cells.length; i += 2) {
      const x = pad + (cells[i][0] + 0.5) * s, y = pad + (cells[i][1] + 0.5) * s, l = s * 0.22;
      c.beginPath();
      c.moveTo(x - Math.cos(a - 0.8) * l, y - Math.sin(a - 0.8) * l); c.lineTo(x, y); c.lineTo(x - Math.cos(a + 0.8) * l, y - Math.sin(a + 0.8) * l);
      stroke(c, s * 0.08, col);
    }
  }

  paintAim(c, pad, s) {
    if (this.aim.w) return this.paintTarget(c, pad, s);
    const { x, y } = this.aim;
    const free = this.shots[y * SIZE + x] === '.';
    const X = pad + (x + 0.5) * s, Y = pad + (y + 0.5) * s, E = pad + SIZE * s, B = pad + this.rows * s;
    const col = free ? '#ffdf9a' : 'rgba(236,243,241,.4)';
    c.fillStyle = `rgba(${FOAM},.13)`;
    c.fillRect(pad, pad + y * s, SIZE * s, s);
    c.fillRect(pad + x * s, pad, s, this.rows * s);
    const r = s * 0.62;
    for (const [w, k] of [[s * 0.11, 'rgba(12,22,30,.55)'], [s * 0.05, col]]) {
      c.beginPath();
      c.moveTo(pad, Y); c.lineTo(Math.max(pad, X - r * 0.45), Y); c.moveTo(Math.min(E, X + r * 0.45), Y); c.lineTo(E, Y);
      c.moveTo(X, pad); c.lineTo(X, Math.max(pad, Y - r * 0.45)); c.moveTo(X, Math.min(B, Y + r * 0.45)); c.lineTo(X, B);
      stroke(c, w * 0.7, k);
      c.beginPath(); c.arc(X, Y, r, 0, 7); stroke(c, w, k);
      c.beginPath(); c.arc(X, Y, s * 0.04, 0, 7); stroke(c, w, k);
    }
  }

  // --- effektlar ---
  effect(type, x, y, dur, extra = {}) {
    const e = { type, x, y, dur, t0: performance.now(), seed: Math.random() * 99, ...extra };
    this.effects.push(e);
    return new Promise((r) => setTimeout(r, dur));
  }

  paintEffect(c, e, t) {
    const { w, h: H, pad, s } = this.metrics;
    const x = pad + (e.x + 0.5) * s, y = pad + (e.y + 0.5) * s;
    const S = Math.max(s, 24); // kichik maydonda ham effekt ko'rinsin
    const out = 1 - (1 - t) ** 3;
    if (e.type === 'torpedo') {
      const X = pad + (e.from[0] + 0.5 + (e.x - e.from[0]) * t) * s, Y = pad + (e.from[1] + 0.5 + (e.y - e.from[1]) * t) * s;
      const X0 = pad + (e.from[0] + 0.5) * s, Y0 = pad + (e.from[1] + 0.5) * s;
      for (const k of [-1, 1]) {
        const ox = -Math.sin(e.angle) * k * s * 0.13, oy = Math.cos(e.angle) * k * s * 0.13;
        const g = c.createLinearGradient(X0, Y0, X + 0.01, Y + 0.01);
        g.addColorStop(0, `rgba(${FOAM},0)`); g.addColorStop(1, `rgba(${FOAM},.85)`);
        line(c, X0 + ox, Y0 + oy, X + ox * 0.4, Y + oy * 0.4, S * 0.07, g);
      }
      for (let i = 0; i < 8; i++) {
        const q = Math.max(0, t - i * 0.03);
        puff(c, X0 + (X - X0) * (t ? q / t : 0) + jit(i + e.seed, s * 0.1), Y0 + (Y - Y0) * (t ? q / t : 0) + jit(i * 3, s * 0.1), S * 0.2, 'light', i, 0.6 - i * 0.07);
      }
      drawWeapon(c, 'torpedo', X, Y, S * 0.62, e.angle);
    } else if (e.type === 'plane') {
      if (e.cut) this.paintTracers(c, e, t);
      if (e.cut && t > e.cut) return;
      // maydonni chapdan o'ngga (tik zarbada pastdan yuqoriga) kesib o'tadi, nishon ustida bomba tashlaydi
      const run = -S * 2 + ((e.up ? H : w) + S * 4) * t, drift = S * 0.8 * (0.5 - t);
      const X = e.up ? pad + e.x * s + drift : run, Y = e.up ? H - run : pad + e.y * s + drift;
      c.globalAlpha = 0.28;
      c.beginPath(); c.ellipse(X - S * 0.3, Y + S * 1.4, S * 1.1, S * 0.5, 0, 0, 7); c.fillStyle = '#0c161e'; c.fill();
      c.globalAlpha = 1;
      drawWeapon(c, e.kind, X, Y, S * (e.kind === 'jet' ? 2.1 : 1.75), (e.up ? -Math.PI / 2 : 0) - 0.06);
    } else if (e.type === 'sonar') {
      const R = s * 1.5, a = t * Math.PI * 4;
      c.save(); c.beginPath(); c.rect(x - R, y - R, R * 2, R * 2); c.clip();
      c.globalAlpha = Math.min(1, (1 - t) * 4);
      wash(c, x, y, R * 1.4, '120,214,160', 0.4);
      for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, R * 1.45, a - i * 0.09 - 0.1, a - i * 0.09); c.fillStyle = `rgba(190,245,208,${0.5 - i * 0.04})`; c.fill(); }
      for (const k of [0, 0.5]) { const q = (t * 2 + k) % 1; c.beginPath(); c.arc(x, y, R * 1.4 * q, 0, 7); stroke(c, S * 0.06, `rgba(200,250,216,${1 - q})`); }
      c.restore(); c.globalAlpha = 1;
    } else if (e.type === 'shell') {
      const at = (q) => {
        const px = w / 2 + (x - w / 2) * q, gy = H + (y - H) * q;
        return [px, gy - Math.sin(q * Math.PI) * w * 0.22, gy];
      };
      const [px, py, gy] = at(t);
      c.beginPath(); c.ellipse(px, gy, S * 0.14, S * 0.06, 0, 0, 7); c.fillStyle = 'rgba(8,18,26,.35)'; c.fill();
      for (let i = 7; i > 0; i--) {
        const [ax, ay] = at(Math.max(0, t - i * 0.022));
        const [bx, by] = at(Math.max(0, t - (i - 1) * 0.022));
        line(c, ax, ay, bx, by, S * 0.1 * (1 - i / 8), `rgba(255,226,160,${0.7 * (1 - i / 8)})`);
      }
      const [qx, qy] = at(Math.max(0, t - 0.02));
      const a = Math.atan2(py - qy, px - qx);
      line(c, px - Math.cos(a) * S * 0.16, py - Math.sin(a) * S * 0.16, px, py, S * 0.15, INK);
    } else if (e.type === 'splash') {
      // suv ustuni
      const fade = 1 - t ** 3;
      for (const k of [0.55, 1]) {
        c.beginPath(); c.ellipse(x, y, S * 0.95 * k * out, S * 0.5 * k * out, 0, 0, 7);
        stroke(c, S * 0.07 * (1.2 - t), `rgba(${FOAM},${0.8 * fade})`);
      }
      const rise = Math.sin(Math.min(1, t * 1.15) * Math.PI) * S * 1.9;
      for (let i = 0; i < 15; i++) {
        const lean = jit(e.seed + i, 0.34), h = rise * (0.45 + rnd(e.seed + i * 2) * 0.55);
        const x0 = x + jit(e.seed + i * 4, S * 0.16);
        c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo(x0 + lean * h * 0.3, y - h * 0.7, x0 + lean * h, y - h);
        stroke(c, S * (0.05 + rnd(i) * 0.09), i % 4 ? `rgba(${FOAM},${0.85 * fade})` : `rgba(52,82,96,${0.7 * fade})`);
      }
      for (let i = 0; i < 4; i++) puff(c, x + jit(e.seed + i, S * 0.3), y - rise * (0.2 + i * 0.24), S * (0.3 + 0.2 * out), 'light', i, 0.7 * fade);
      for (let i = 0; i < 12; i++) {
        const a = jit(e.seed + i * 7, 1.1), v = S * (1 + rnd(e.seed + i) * 1.2);
        c.beginPath(); c.arc(x + Math.sin(a) * v * out, y - Math.cos(a) * v * 1.3 * out + S * 2.4 * t * t, S * 0.035, 0, 7);
        c.fillStyle = `rgba(${FOAM},${fade})`; c.fill();
      }
    } else if (e.type === 'boom') {
      const big = e.big ? 1.45 : 1;
      if (t < 0.3) wash(c, x, y, S * 2.6 * big, '255,214,130', 0.9 * (1 - t / 0.3));
      for (let i = 0; i < 11; i++) {
        const a = rnd(e.seed + i) * 6.28, r = S * big * (0.25 + rnd(e.seed + i * 3) * 0.65) * out;
        puff(c, x + Math.cos(a) * r + S * 0.3 * t, y + Math.sin(a) * r * 0.8 - S * 1.1 * t * big, S * big * (0.35 + out * 0.5), 'dark', i, 0.95 * (1 - t ** 2));
      }
      for (let i = 0; i < 8; i++) {
        const a = rnd(e.seed + i * 5) * 6.28, r = S * big * 0.5 * rnd(i + e.seed) * out;
        puff(c, x + Math.cos(a) * r, y + Math.sin(a) * r - S * 0.3 * t, S * big * (0.3 + out * 0.35), 'fire', i, 1 - Math.min(1, t * 1.7));
      }
      wash(c, x, y, S * 0.75 * big, '255,238,180', Math.max(0, 1 - t * 2.4));
      for (let i = 0; i < 14; i++) {
        const a = rnd(e.seed + i * 11) * 6.28, v = S * big * (1.2 + rnd(e.seed + i) * 1.3);
        const r1 = v * out, r0 = r1 * 0.8, g = S * t * t;
        line(c, x + Math.cos(a) * r0, y + Math.sin(a) * r0 + g, x + Math.cos(a) * r1, y + Math.sin(a) * r1 + g, S * 0.045, i % 3 ? `rgba(20,20,20,${1 - t})` : `rgba(250,190,90,${1 - t})`);
      }
    }
  }

  // Zenit otishi: pastdan ketma-ket izlar va samolyot atrofida qora portlashlar.
  paintTracers(c, e, t) {
    const { w, h, pad, s } = this.metrics, S = Math.max(s, 24);
    const x = pad + e.x * s, y = pad + e.y * s;
    for (let i = 0; i < 14; i++) {
      const q = (t / e.cut) * 2.6 - 0.9 - i * 0.055;
      if (q < 0 || q > 1) continue;
      const x0 = w * (0.3 + rnd(e.seed + (i % 3)) * 0.4), tx = x + jit(e.seed + i, S), ty = y + jit(i * 3, S * 0.7);
      const at = (k) => [x0 + (tx - x0) * k, h + (ty - h) * k];
      line(c, ...at(Math.max(0, q - 0.09)), ...at(q), S * 0.08, '#ffe3a0');
    }
    for (let i = 0; i < 7; i++) {
      const q = (t / e.cut - 0.5 - i * 0.07) * 2.2;
      if (q > 0 && q < 1) puff(c, x + jit(e.seed + i * 5, S * 1.7), y + jit(e.seed + i * 9, S * 1.2), S * (0.25 + q * 0.4), 'dark', i, 1 - q);
    }
  }

  // Yangi holatni o'q uchishi va portlash bilan ko'rsatadi.
  async strike(last, data, onImpact) {
    const { x, y, result, weapon } = last;
    if (weapon) return this.special(last, data, onImpact);
    if (!calm) await this.effect('shell', x, y, 430);
    onImpact();
    this.set({ ...data, lastShot: { x, y } });
    if (result === 'miss') {
      if (!calm) this.effect('splash', x, y, 850);
      return wait(600);
    }
    const sunk = result === 'sunk';
    this.explode(x, y, sunk);
    return wait(sunk ? 900 : 600);
  }

  explode(x, y, big) {
    if (!calm) {
      this.effect('boom', x, y, big ? 1300 : 900, { big });
      this.canvas.classList.remove('shake');
      void this.canvas.offsetWidth;
      this.canvas.classList.add('shake');
    }
  }

  // Torpeda, aviazarba va radar.
  async special({ x, y, h, weapon, side, i, hits, result }, data, onImpact) {
    const show = (lastShot) => { onImpact(); this.set({ ...data, lastShot }); };
    if (weapon === 'radar') {
      if (!calm) await this.effect('sonar', x, y, 1100);
      show(null);
      return wait(900);
    }
    if (weapon === 'torpedo') {
      const [from, next] = torpedoPath(side, i, this.rows);
      const run = Math.abs(x - from[0]) + Math.abs(y - from[1]);
      if (!calm) await this.effect('torpedo', x, y, 250 + run * 95, { from, angle: Math.atan2(next[1] - from[1], next[0] - from[0]) });
      show({ x, y });
      if (hits.length) this.explode(x, y, result === 'sunk');
      return wait(result === 'sunk' ? 1000 : 800);
    }
    const [cols, rows] = bombSize(weapon, h), up = rows > cols;
    if (!calm) {
      const extra = { kind: weapon, up };
      if (result === 'flak') {
        const { w, h: H, s, pad } = this.metrics, S = Math.max(s, 24), mid = pad + (up ? this.rows - y - rows / 2 : x + cols / 2) * s;
        extra.cut = Math.max(0.35, (mid + S * 2) / ((up ? H : w) + S * 4));
        this.effect('plane', x + cols / 2, y + rows / 2, 1700, extra);
        await wait(1700 * extra.cut);
        show(null);
        this.explode(x + cols / 2 - 0.5, y + rows / 2 - 0.5, true);
        return wait(1200);
      }
      this.effect('plane', x + cols / 2, y + rows / 2, 1300, extra);
      await wait(250 + 90 * (up ? this.rows - y - rows : x));
    }
    if (result === 'flak') { show(null); return wait(1200); }
    show({ x, y, size: [cols, rows] });
    // bombalar samolyot yo'nalishi bo'yicha ketma-ket tushadi
    for (const b of up ? hits.toSorted((p, q) => q.y - p.y) : hits.toSorted((p, q) => p.x - q.x)) {
      if (b.result === 'miss') { if (!calm) this.effect('splash', b.x, b.y, 850); }
      else this.explode(b.x, b.y, b.result === 'sunk');
      if (!calm) await wait(80);
    }
    return wait(900);
  }

  // --- boshqaruv ---
  cell(e) {
    const r = this.canvas.getBoundingClientRect();
    const { pad, s } = this.metrics;
    return { fx: (e.clientX - r.left - pad) / s, fy: (e.clientY - r.top - pad) / s };
  }

  setAim(fx, fy) {
    const x = Math.floor(fx), y = Math.floor(fy);
    const next = inside(x, y, this.rows) ? this.target(fx, fy, x, y) : null;
    if (JSON.stringify(next) !== JSON.stringify(this.aim)) this.set({ aim: next });
  }

  target(fx, fy, x, y) {
    const w = this.weapon, { rows } = this;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    if (w === 'air' || w === 'jet') {
      const h = this.flat, [a, b] = bombSize(w, h);
      return { w, x: clamp(Math.round(fx - a / 2), 0, SIZE - a), y: clamp(Math.round(fy - b / 2), 0, rows - b), ...(w === 'jet' && { h }) };
    }
    if (w === 'radar') return { w, x: clamp(x, 1, SIZE - 2), y: clamp(y, 1, rows - 2) };
    if (w !== 'torpedo') return { x, y };
    // torpeda barmoqqa eng yaqin chetdan chiqadi
    const side = Object.entries({ l: fx, r: SIZE - fx, t: fy, b: rows - fy }).sort((a, b) => a[1] - b[1])[0][0];
    return { w, side, i: side === 'l' || side === 'r' ? y : x };
  }

  down(e) {
    if (!e.isPrimary || e.button > 0) return;
    const { fx, fy } = this.cell(e);
    if (this.mode === 'aim') {
      this.canvas.setPointerCapture(e.pointerId);
      this.setAim(fx, fy);
    } else if (this.mode === 'place') {
      const x = Math.floor(fx), y = Math.floor(fy);
      const mine = this.mines.findIndex((m) => m.x === x && m.y === y);
      if (mine >= 0) {
        this.canvas.setPointerCapture(e.pointerId);
        this.drag = { mine, fx, fy, moved: false, ghost: { x, y }, ok: true };
        return;
      }
      const i = this.ships.findIndex((s) => shipCells(s).some(([a, b]) => a === x && b === y));
      if (i < 0) {
        const f = this.flak;
        if (!f || y < f.y || y >= f.y + FLAK) return;
        this.canvas.setPointerCapture(e.pointerId);
        this.drag = { flak: true, fx, fy, dy: fy - f.y, moved: false, ghost: { ...f }, ok: true };
        return;
      }
      this.canvas.setPointerCapture(e.pointerId);
      const s = this.ships[i];
      this.drag = { i, fx, fy, dx: fx - s.x, dy: fy - s.y, moved: false, ghost: { ...s }, ok: true };
    }
  }

  move(e) {
    const { fx, fy } = this.cell(e);
    if (this.mode === 'aim' && e.isPrimary && (e.buttons || e.pointerType === 'mouse')) return this.setAim(fx, fy);
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(fx - d.fx, fy - d.fy) < 0.3) return;
    if (d.mine >= 0) {
      const cell = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v)));
      const x = cell(fx, SIZE), y = cell(fy, this.rows);
      const busy = [...this.ships.flatMap(shipCells), ...this.mines.filter((_, k) => k !== d.mine).map((m) => [m.x, m.y])];
      Object.assign(d, { moved: true, ghost: { x, y }, ok: !busy.some(([a, b]) => a === x && b === y) && (!this.mate || fitsMate({ ships: [], mines: [{ x, y }] }, this.mate)) });
      this.dirty = true;
      return;
    }
    const clamp = (v, max) => Math.min(max, Math.max(0, Math.round(v)));
    if (d.flak) {
      d.moved = true;
      d.ghost = { y: clamp(fy - d.dy, this.rows - FLAK) };
      this.dirty = true;
      return;
    }
    const s = this.ships[d.i];
    const ghost = {
      ...s,
      x: clamp(fx - d.dx, SIZE - (s.h ? s.len : 1)),
      y: clamp(fy - d.dy, this.rows - (s.h ? 1 : s.len)),
    };
    d.moved = true;
    d.ghost = ghost;
    d.ok = this.free(ghost, d.i);
    this.dirty = true;
  }

  up(e) {
    if (this.mode === 'aim' && this.aim) {
      const a = this.aim;
      this.set({ aim: null });
      this.fire(a);
    }
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.dirty = true;
    if (d.flak) {
      if (d.moved) { this.flak = d.ghost; this.onPlace?.(true); this.onChange?.(); }
      return;
    }
    if (d.mine >= 0) {
      if (!d.moved) return;
      if (d.ok) this.mines = this.mines.with(d.mine, d.ghost);
      this.onChange?.();
      return this.onPlace?.(d.ok, true);
    }
    if (d.moved) {
      if (d.ok) this.ships = this.ships.with(d.i, d.ghost);
      this.onPlace?.(d.ok);
    } else {
      const turned = this.turn(d.i, d.fx, d.fy);
      if (turned) this.ships = this.ships.with(d.i, turned);
      if (this.ships[d.i].len > 1) this.onPlace?.(!!turned);
    }
    this.mines = layMines(this.mines.length, this.ships, this.mines, this.rows, this.mate); // kema ostida qolgan mina boshqa joyga suriladi
    this.onChange?.();
  }

  // i-kemani shu yerga qo'yish mumkinmi: o'zimizning va sherikning kemalari orasida
  free(ship, i) {
    return canPlace(ship, this.ships.filter((_, k) => k !== i), this.rows) && (!this.mate || fitsMate({ ships: [ship], mines: [] }, this.mate));
  }

  // Bosilgan joy atrofida aylantiradi; sig'masa eng yaqin bo'sh joyni topadi.
  turn(i, fx, fy) {
    const s = this.ships[i];
    if (s.len === 1) return null;
    const k = s.h ? Math.floor(fx) - s.x : Math.floor(fy) - s.y;
    const px = s.h ? s.x + k : s.x - k, py = s.h ? s.y - k : s.y + k;
    let best = null, dist = 3.5;
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < SIZE; x++) {
        const t = { ...s, x, y, h: !s.h };
        const q = Math.hypot(x - px, y - py);
        if (q < dist && this.free(t, i)) { best = t; dist = q; }
      }
    return best;
  }

  fire(a) {
    const cells = a.w ? weaponCells(a, this.rows) : [[a.x, a.y]];
    if (this.mode === 'aim' && cells.some(([x, y]) => this.shots[y * SIZE + x] === '.')) this.onFire?.(a);
  }

  key(e) {
    if (this.mode !== 'aim') return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const a = (this.cursor ??= { x: 4, y: 4 });
      a.x = Math.min(9, Math.max(0, a.x + dir[0]));
      a.y = Math.min(this.rows - 1, Math.max(0, a.y + dir[1]));
      this.setAim(a.x + 0.5, a.y + 0.5);
    } else if ((e.key === 'Enter' || e.key === ' ') && this.aim) {
      e.preventDefault();
      this.fire(this.aim);
    }
  }
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
