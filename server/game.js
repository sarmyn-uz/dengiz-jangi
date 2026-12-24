import { SIZE, inside, shipCells, flakCells, validFlak, validFleet, validKit, validMines, weaponCells } from '../docs/js/rules.js';

// Maydon belgilari: '.' noma'lum, 'o' xato, '-' avtomatik bo'sh (cho'kkan kema atrofi),
// 'x' tegdi, '#' cho'kdi, 'm' portlagan mina.
const noStats = () => ({ shots: 0, hits: 0, sunk: 0 });
const emptyShots = () => Array(SIZE * SIZE).fill('.');
// Arsenal: kit — qolgan qurollar, mines — tirik minalar, flak — hali otmagan zenit joyi, scans — shu maydonga tushgan radarlar.
const noArsenal = () => ({ kit: null, mines: [], scans: [], flak: null });

export class Game {
  constructor(mode = 'classic') {
    this.mode = mode;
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
    const p = { ...info, wins: 0, ships: null, shots: emptyShots(), rematch: false, left: false, stats: noStats(), delta: null, ...noArsenal() };
    this.players.push(p);
    if (this.players.length === 2) this.startPlacing();
    return p;
  }

  startPlacing() {
    this.phase = 'placing';
    this.round = (this.round ?? 0) + 1;
    this.settled = false;
    this.turn = this.winner = this.reason = this.last = null;
    for (const p of this.players) Object.assign(p, { ships: null, shots: emptyShots(), rematch: false, stats: noStats(), delta: null, ...noArsenal() });
  }

  place(p, ships, kit, mines, flak) {
    if (this.phase !== 'placing' || p.ships || !validFleet(ships)) return false;
    if (this.mode === 'arsenal') {
      if (!validKit(kit) || !validMines(mines, kit.mine, ships) || !validFlak(flak, kit.flak)) return false;
      p.kit = { radar: kit.radar, torpedo: kit.torpedo, air: kit.air, jet: kit.jet };
      p.mines = mines.map(({ x, y }) => ({ x, y }));
      p.flak = flak ? { y: flak.y } : null;
    }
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
    if (foe.shots[y * SIZE + x] !== '.') return false;
    const result = this.strike(p, foe, x, y);
    if (result === 'miss' || result === 'mine') this.turn = foe;
    this.last = { no: ++this.shotNo, by: p, x, y, result };
    return true;
  }

  // Bitta katakka zarba: miss | hit | sunk | mine. Navbatni o'zgartirmaydi.
  strike(p, foe, x, y) {
    const at = y * SIZE + x;
    p.stats.shots++;
    if (this.explode(foe, x, y)) return 'mine';
    const ship = foe.ships.find((s) => shipCells(s).some(([cx, cy]) => cx === x && cy === y));
    if (!ship) {
      foe.shots[at] = 'o';
      return 'miss';
    }
    foe.shots[at] = 'x';
    ship.hits++;
    p.stats.hits++;
    if (ship.hits < ship.len) return 'hit';
    p.stats.sunk++;
    this.markSunk(foe, ship);
    if (foe.ships.every((s) => s.hits === s.len)) this.finish(p, 'sunk');
    return 'sunk';
  }

  explode(owner, x, y) {
    const i = owner.mines.findIndex((m) => m.x === x && m.y === y);
    if (i < 0) return false;
    owner.mines.splice(i, 1);
    owner.shots[y * SIZE + x] = 'm';
    return true;
  }

  // Maxsus qurol. Radar navbatni olmaydi; torpeda va bombalar tegsa, yana otiladi.
  use(p, target) {
    const { w, side, i } = target;
    if (this.phase !== 'battle' || this.turn !== p || !p.kit || !Object.hasOwn(p.kit, w) || p.kit[w] < 1) return false;
    const cells = weaponCells(target);
    const foe = this.other(p);
    const mark = ([x, y]) => foe.shots[y * SIZE + x];
    if (!cells?.some((c) => mark(c) === '.')) return false;
    p.kit[w]--;
    const last = { no: ++this.shotNo, by: p, weapon: w, x: target.x, y: target.y, hits: [] };

    if (w === 'radar') {
      const alive = new Set(foe.ships.flatMap(shipCells).filter((c) => mark(c) === '.').map(String));
      const found = cells.filter((c) => alive.has(String(c)));
      last.count = found.length;
      last.result = 'scan';
      foe.scans.push({ x: target.x, y: target.y, n: last.count, cells: found });
    } else if (w === 'air' || w === 'jet') {
      if (w === 'jet') last.h = target.h;
      const guarded = new Set(foe.flak ? flakCells(foe.flak).map(String) : []);
      if (cells.some((c) => guarded.has(String(c)))) {
        // zenit samolyotni bomba tashlashidan oldin uradi va shu bilan sarflanadi
        foe.flak = null;
        last.result = 'flak';
      } else for (const [x, y] of cells.filter((c) => mark(c) === '.')) {
        // oldingi bomba kemani cho'ktirib, bu katakni yopgan yoki o'yinni tugatgan bo'lishi mumkin
        if (mark([x, y]) === '.' && this.phase === 'battle') last.hits.push({ x, y, result: this.strike(p, foe, x, y) });
      }
    } else {
      Object.assign(last, { side, i });
      for (const [x, y] of cells) {
        [last.x, last.y] = [x, y];
        const live = mark([x, y]) === '.' && foe.ships.some((s) => shipCells(s).some(([a, b]) => a === x && b === y));
        if (live || foe.mines.some((m) => m.x === x && m.y === y)) {
          last.hits.push({ x, y, result: this.strike(p, foe, x, y) });
          break;
        }
        if (mark([x, y]) === '.') foe.shots[y * SIZE + x] = '-'; // o'tib ketdi, demak bo'sh
      }
      if (!last.hits.length) p.stats.shots++;
    }
    last.result ??= ['sunk', 'hit', 'mine'].find((r) => last.hits.some((h) => h.result === r)) ?? 'miss';
    if (this.phase === 'battle' && ['miss', 'mine', 'flak'].includes(last.result)) this.turn = foe;
    this.last = last;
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
    for (const q of this.players) Object.assign(q, { ships: null, shots: emptyShots(), wins: 0, ...noArsenal() });
  }

  // Faqat shu o'yinchi ko'rishi mumkin bo'lgan holat. Raqibning tirik kemalari
  // faqat o'yin tugagandan keyin qo'shiladi.
  view(p) {
    const foe = this.other(p);
    const clean = ({ x, y, len, h, hits }) => ({ x, y, len, h, sunk: hits === len });
    const who = (q) => (q ? (q === p ? 'me' : 'foe') : null);
    return {
      mode: this.mode,
      phase: this.phase,
      turn: who(this.turn),
      winner: who(this.winner),
      reason: this.reason,
      last: this.last && { ...this.last, by: who(this.last.by) },
      me: {
        name: p.name, avatar: p.avatar, rating: p.rating, delta: p.delta, wins: p.wins, rematch: p.rematch, ready: !!p.ships,
        ships: p.ships?.map(clean) ?? null,
        shots: p.shots.join(''),
        kit: p.kit, mines: p.mines, flak: p.flak,
      },
      foe: foe && {
        name: foe.name, avatar: foe.avatar, rating: foe.rating, wins: foe.wins, rematch: foe.rematch, ready: !!foe.ships,
        online: !!foe.online, left: foe.left, bot: !!foe.bot,
        ships: (foe.ships ?? []).filter((s) => s.hits === s.len || this.phase === 'finished').map(clean),
        shots: foe.shots.join(''),
        scans: foe.scans, mines: this.phase === 'finished' ? foe.mines : [], flak: this.phase === 'finished' ? foe.flak : null,
      },
    };
  }
}
