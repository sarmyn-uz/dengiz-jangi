import { SIZE, inside, shipCells, canPlace } from './rules.js';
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
    this.shots = '.'.repeat(100);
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
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', () => { this.drag = this.aim = null; this.dirty = true; });
    canvas.addEventListener('keydown', (e) => this.key(e));
  }

  set(data) {
    Object.assign(this, data);
    this.dirty = true;
  }

  get metrics() {
    const w = this.canvas.clientWidth;
    const pad = Math.max(4, w * 0.02);
    return { w, pad, s: (w - pad * 2) / SIZE };
  }

  // --- chizish ---
  frame(now, slow) {
    if (!this.effects.length && !slow && !this.dirty) return;
    const f = fit(this.canvas);
    if (!f) return;
    const { c, w, d } = f;
    if (this.dirty || this.base.width !== this.canvas.width) {
      this.base.width = this.base.height = this.canvas.width;
      const bc = this.base.getContext('2d');
      bc.setTransform(d, 0, 0, d, 0, 0);
      this.paint(bc, w, d);
      this.dirty = false;
    }
    c.clearRect(0, 0, w, w);
    c.drawImage(this.base, 0, 0, w, w);
    this.paintLive(c, calm ? 1 : now / 1000);
    this.effects = this.effects.filter((e) => now - e.t0 < e.dur);
    for (const e of this.effects) this.paintEffect(c, e, Math.max(0, (now - e.t0) / e.dur));
  }

  paint(c, w, d) {
    const { pad, s } = this.metrics;
    const e = w - pad;
    if (this.sea?.width !== Math.round(w * d)) this.sea = water(w, d, this.colors);
    c.drawImage(this.sea, 0, 0, w, w);

    for (let i = 1; i < SIZE; i++) {
      const p = pad + i * s;
      line(c, p + jit(i, 0.5), pad, p + jit(i + 9, 0.5), e, Math.max(0.6, s * 0.024), `rgba(${FOAM},.42)`);
      line(c, pad, p + jit(i + 20, 0.5), e, p + jit(i + 30, 0.5), Math.max(0.6, s * 0.024), `rgba(${FOAM},.42)`);
    }

    const drag = this.drag?.moved ? this.drag : null;
    for (const [i, sh] of this.ships.entries()) {
      if (drag?.i === i) continue;
      drawShip(c, pad + sh.x * s, pad + sh.y * s, sh.len, sh.h, s, d, sh.sunk ? 'sunk' : 'ok');
    }
    this.taken = new Set(this.ships.flatMap(shipCells).map(([x, y]) => y * SIZE + x));

    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) this.paintMark(c, this.shots[y * SIZE + x], pad + (x + 0.5) * s, pad + (y + 0.5) * s, s, x * 7 + y * 77);

    // cho'kkan kema ustidan qizil qalam chizig'i
    for (const sh of this.ships) {
      if (!sh.sunk) continue;
      const X = pad + (sh.x + (sh.h ? 0.02 : 0.22)) * s, Y = pad + (sh.y + (sh.h ? 0.78 : 0.02)) * s;
      const X2 = pad + (sh.x + (sh.h ? sh.len - 0.02 : 0.78)) * s, Y2 = pad + (sh.y + (sh.h ? 0.22 : sh.len - 0.02)) * s;
      line(c, X, Y, X2, Y2, Math.max(1.3, s * 0.075), '#d8493c');
    }

    if (this.lastShot) this.paintCorner(c, pad + this.lastShot.x * s, pad + this.lastShot.y * s, s);
    if (drag) {
      const { ghost, ok } = drag;
      drawShip(c, pad + ghost.x * s, pad + ghost.y * s, ghost.len, ghost.h, s, d, ok ? 'ok' : 'bad');
    }
    this.paintFrame(c, w, pad, s);
    if (this.aim) this.paintAim(c, pad, s);
  }

  // Dengiz xaritalaridagi kabi oq-qora darajali ramka.
  paintFrame(c, w, pad, s) {
    c.fillStyle = '#eef0ea';
    for (const r of [[0, 0, w, pad], [0, w - pad, w, pad], [0, 0, pad, w], [w - pad, 0, pad, w]]) c.fillRect(...r);
    c.fillStyle = INK;
    const q = pad * 0.24, t = pad * 0.42;
    for (let i = 0; i < SIZE; i++) {
      const p = pad + i * s;
      if (i % 2) { c.fillRect(p, q, s, t); c.fillRect(q, p, t, s); }
      else { c.fillRect(p, w - q - t, s, t); c.fillRect(w - q - t, p, t, s); }
    }
    const lw = Math.max(0.8, pad * 0.13);
    c.strokeStyle = INK;
    for (const i of [lw / 2, q + t, pad]) { c.lineWidth = lw; c.strokeRect(i, i, w - 2 * i, w - 2 * i); }
  }

  paintCorner(c, X, Y, s) {
    const q = s * 0.06, l = s * 0.24, e = s - q;
    c.beginPath();
    for (const [x, y, dx, dy] of [[q, q, 1, 1], [e, q, -1, 1], [e, e, -1, -1], [q, e, 1, -1]]) {
      c.moveTo(X + x + dx * l, Y + y); c.lineTo(X + x, Y + y); c.lineTo(X + x, Y + y + dy * l);
    }
    stroke(c, Math.max(1.2, s * 0.055), '#f3d9a0');
  }

  paintMark(c, m, x, y, s, seed) {
    if (m === '-') {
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
    for (let i = 0; i < 26; i++) {
      const life = t * 0.22 + rnd(i + 5), q = life % 1, n = i * 13 + (Math.floor(life) % 50);
      const gx = rnd(n) * 9.4, gy = 0.2 + rnd(n + 0.3) * 9.5;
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

  paintAim(c, pad, s) {
    const { x, y } = this.aim;
    const free = this.shots[y * SIZE + x] === '.';
    const X = pad + (x + 0.5) * s, Y = pad + (y + 0.5) * s, E = pad + SIZE * s;
    const col = free ? '#ffdf9a' : 'rgba(236,243,241,.4)';
    c.fillStyle = `rgba(${FOAM},.13)`;
    c.fillRect(pad, pad + y * s, SIZE * s, s);
    c.fillRect(pad + x * s, pad, s, SIZE * s);
    const r = s * 0.62;
    for (const [w, k] of [[s * 0.11, 'rgba(12,22,30,.55)'], [s * 0.05, col]]) {
      c.beginPath();
      c.moveTo(pad, Y); c.lineTo(Math.max(pad, X - r * 0.45), Y); c.moveTo(Math.min(E, X + r * 0.45), Y); c.lineTo(E, Y);
      c.moveTo(X, pad); c.lineTo(X, Math.max(pad, Y - r * 0.45)); c.moveTo(X, Math.min(E, Y + r * 0.45)); c.lineTo(X, E);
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
    const { w, pad, s } = this.metrics;
    const x = pad + (e.x + 0.5) * s, y = pad + (e.y + 0.5) * s;
    const S = Math.max(s, 24); // kichik maydonda ham effekt ko'rinsin
    const out = 1 - (1 - t) ** 3;
    if (e.type === 'shell') {
      const at = (q) => {
        const px = w / 2 + (x - w / 2) * q, gy = w + (y - w) * q;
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

  // Yangi holatni o'q uchishi va portlash bilan ko'rsatadi.
  async strike({ x, y, result }, data, onImpact) {
    if (!calm) await this.effect('shell', x, y, 430);
    onImpact();
    this.set({ ...data, lastShot: { x, y } });
    if (result === 'miss') {
      if (!calm) this.effect('splash', x, y, 850);
      return wait(600);
    }
    const sunk = result === 'sunk';
    if (!calm) {
      this.effect('boom', x, y, sunk ? 1300 : 900, { big: sunk });
      this.canvas.classList.remove('shake');
      void this.canvas.offsetWidth;
      this.canvas.classList.add('shake');
    }
    return wait(sunk ? 900 : 600);
  }

  // --- boshqaruv ---
  cell(e) {
    const r = this.canvas.getBoundingClientRect();
    const { pad, s } = this.metrics;
    return { fx: (e.clientX - r.left - pad) / s, fy: (e.clientY - r.top - pad) / s };
  }

  setAim(fx, fy) {
    const x = Math.floor(fx), y = Math.floor(fy);
    const next = inside(x, y) ? { x, y } : null;
    if (next?.x !== this.aim?.x || next?.y !== this.aim?.y) this.set({ aim: next });
  }

  down(e) {
    if (!e.isPrimary || e.button > 0) return;
    const { fx, fy } = this.cell(e);
    if (this.mode === 'aim') {
      this.canvas.setPointerCapture(e.pointerId);
      this.setAim(fx, fy);
    } else if (this.mode === 'place') {
      const x = Math.floor(fx), y = Math.floor(fy);
      const i = this.ships.findIndex((s) => shipCells(s).some(([a, b]) => a === x && b === y));
      if (i < 0) return;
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
    const s = this.ships[d.i];
    const clamp = (v, max) => Math.min(max, Math.max(0, Math.round(v)));
    const ghost = {
      ...s,
      x: clamp(fx - d.dx, SIZE - (s.h ? s.len : 1)),
      y: clamp(fy - d.dy, SIZE - (s.h ? 1 : s.len)),
    };
    d.moved = true;
    d.ghost = ghost;
    d.ok = canPlace(ghost, this.ships.filter((_, k) => k !== d.i));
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
    if (d.moved) {
      if (d.ok) this.ships = this.ships.with(d.i, d.ghost);
      this.onPlace?.(d.ok);
    } else {
      const turned = this.turn(d.i, d.fx, d.fy);
      if (turned) this.ships = this.ships.with(d.i, turned);
      if (this.ships[d.i].len > 1) this.onPlace?.(!!turned);
    }
  }

  // Bosilgan joy atrofida aylantiradi; sig'masa eng yaqin bo'sh joyni topadi.
  turn(i, fx, fy) {
    const s = this.ships[i];
    if (s.len === 1) return null;
    const rest = this.ships.filter((_, k) => k !== i);
    const k = s.h ? Math.floor(fx) - s.x : Math.floor(fy) - s.y;
    const px = s.h ? s.x + k : s.x - k, py = s.h ? s.y - k : s.y + k;
    let best = null, dist = 3.5;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const t = { ...s, x, y, h: !s.h };
        const q = Math.hypot(x - px, y - py);
        if (q < dist && canPlace(t, rest)) { best = t; dist = q; }
      }
    return best;
  }

  fire(a) {
    if (this.mode === 'aim' && this.shots[a.y * SIZE + a.x] === '.') this.onFire?.(a);
  }

  key(e) {
    if (this.mode !== 'aim') return;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      e.preventDefault();
      const a = this.aim ?? { x: 4, y: 4 };
      this.setAim(Math.min(9, Math.max(0, a.x + dir[0])), Math.min(9, Math.max(0, a.y + dir[1])));
    } else if ((e.key === 'Enter' || e.key === ' ') && this.aim) {
      e.preventDefault();
      this.fire(this.aim);
    }
  }
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
