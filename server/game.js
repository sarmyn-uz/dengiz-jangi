import { SIZE, inside, shipCells, validFleet } from '../docs/js/rules.js';

// Maydon belgilari: '.' noma'lum, 'o' xato, '-' avtomatik bo'sh (cho'kkan kema atrofi),
// 'x' tegdi, '#' cho'kdi.
const noStats = () => ({ shots: 0, hits: 0, sunk: 0 });
const emptyShots = () => Array(SIZE * SIZE).fill('.');

export class Game {
  constructor() {
    this.players = [];
    this.phase = 'waiting'; // waiting | placing | battle | finished
    this.turn = null;
    this.last = null;
    this.shotNo = 0;
    this.winner = null;
    this.reason = null;
    this.nextFirst = null;
  }

  other(p) {
    return this.players.find((q) => q !== p) ?? null;
  }

  add(info) {
    if (this.players.length >= 2 || this.phase !== 'waiting') return null;
    const p = { ...info, wins: 0, ships: null, shots: emptyShots(), rematch: false, left: false, stats: noStats(), delta: null };
    this.players.push(p);
    if (this.players.length === 2) this.startPlacing();
    return p;
  }

  startPlacing() {
    this.phase = 'placing';
    this.round = (this.round ?? 0) + 1;
    this.settled = false;
    this.turn = this.winner = this.reason = this.last = null;
    for (const p of this.players) Object.assign(p, { ships: null, shots: emptyShots(), rematch: false, stats: noStats(), delta: null });
  }

  place(p, ships) {
    if (this.phase !== 'placing' || p.ships || !validFleet(ships)) return false;
    p.ships = ships.map(({ x, y, len, h }) => ({ x, y, len, h, hits: 0 }));
    if (this.players.every((q) => q.ships)) {
      this.phase = 'battle';
      this.turn = this.nextFirst ?? this.players[Math.random() < 0.5 ? 0 : 1];
    }
    return true;
  }

  // p.shots — p maydoniga tushgan o'qlar.
  shoot(p, x, y) {
    if (this.phase !== 'battle' || this.turn !== p) return false;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inside(x, y)) return false;
    const foe = this.other(p);
    const at = y * SIZE + x;
    if (foe.shots[at] !== '.') return false;

    const ship = foe.ships.find((s) => shipCells(s).some(([cx, cy]) => cx === x && cy === y));
    let result = 'miss';
    p.stats.shots++;
    if (!ship) {
      foe.shots[at] = 'o';
      this.turn = foe;
    } else {
      foe.shots[at] = 'x';
      ship.hits++;
      p.stats.hits++;
      result = 'hit';
      if (ship.hits === ship.len) {
        result = 'sunk';
        p.stats.sunk++;
        this.markSunk(foe, ship);
        if (foe.ships.every((s) => s.hits === s.len)) this.finish(p, 'sunk');
      }
    }
    this.last = { no: ++this.shotNo, by: p, x, y, result };
    return true;
  }

  markSunk(owner, ship) {
    for (const [cx, cy] of shipCells(ship)) {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const i = (cy + dy) * SIZE + cx + dx;
          if (inside(cx + dx, cy + dy) && owner.shots[i] === '.') owner.shots[i] = '-';
        }
    }
    for (const [cx, cy] of shipCells(ship)) owner.shots[cy * SIZE + cx] = '#';
  }

  finish(winner, reason) {
    this.phase = 'finished';
    this.turn = null;
    this.winner = winner;
    this.reason = reason;
    winner.wins++;
    this.nextFirst = this.other(winner); // revanshda yutqazgan boshlaydi
  }

  rematch(p) {
    const foe = this.other(p);
    if (this.phase !== 'finished' || !foe || foe.left) return false;
    p.rematch = true;
    if (foe.rematch) this.startPlacing();
    return true;
  }

  // O'yinchi butunlay chiqdi (o'zi yoki uzoq vaqt aloqasiz).
  leave(p) {
    const foe = this.other(p);
    if (this.phase === 'battle') this.finish(foe, 'left');
    if (this.phase === 'finished') {
      p.left = true;
      return;
    }
    this.players = this.players.filter((q) => q !== p);
    this.phase = 'waiting';
    this.nextFirst = null;
    for (const q of this.players) Object.assign(q, { ships: null, shots: emptyShots(), wins: 0 });
  }

  // Faqat shu o'yinchi ko'rishi mumkin bo'lgan holat. Raqibning tirik kemalari
  // faqat o'yin tugagandan keyin qo'shiladi.
  view(p) {
    const foe = this.other(p);
    const clean = ({ x, y, len, h, hits }) => ({ x, y, len, h, sunk: hits === len });
    const who = (q) => (q ? (q === p ? 'me' : 'foe') : null);
    return {
      phase: this.phase,
      turn: who(this.turn),
      winner: who(this.winner),
      reason: this.reason,
      last: this.last && { ...this.last, by: who(this.last.by) },
      me: {
        name: p.name, avatar: p.avatar, rating: p.rating, delta: p.delta, wins: p.wins, rematch: p.rematch, ready: !!p.ships,
        ships: p.ships?.map(clean) ?? null,
        shots: p.shots.join(''),
      },
      foe: foe && {
        name: foe.name, avatar: foe.avatar, rating: foe.rating, wins: foe.wins, rematch: foe.rematch, ready: !!foe.ships,
        online: !!foe.online, left: foe.left, bot: !!foe.bot,
        ships: (foe.ships ?? []).filter((s) => s.hits === s.len || this.phase === 'finished').map(clean),
        shots: foe.shots.join(''),
      },
    };
  }
}
