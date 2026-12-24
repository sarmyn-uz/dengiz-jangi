import { SIZE, TEAM_FLEET, TEAM_ROWS, WEAPONS, dealFleets, fitsMate, inside, shipCells, flakCells, validFlak, validFleet, validKit, validMines, weaponCells } from '../docs/js/rules.js';

// Maydon belgilari: '.' noma'lum, 'o' xato, '-' avtomatik bo'sh (cho'kkan kema atrofi),
// 'x' tegdi, '#' cho'kdi, 'm' portlagan mina.
const noStats = () => ({ shots: 0, hits: 0, sunk: 0 });
const emptyShots = (rows = SIZE) => Array(SIZE * rows).fill('.');
// Arsenal: kit — qolgan qurollar, mines — tirik minalar, flak — hali otmagan zenit joyi, scans — shu maydonga tushgan radarlar.
const noArsenal = () => ({ kit: null, mines: [], scans: [], flak: null });

export class Game {
  constructor(mode = 'classic', size = 2) {
    this.mode = mode;
    this.size = size; // 2, 3 yoki 4 (2 vs 2) o'yinchi
    this.rows = size === 4 ? TEAM_ROWS : SIZE;
    // 2 vs 2: jamoa dengizi { id, crew, ships, shots, mines, flaks, scans }. Nishon sifatida oddiy o'yinchi o'rnida turadi.
    this.teams = null;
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

  // Hali suzayotganlar; p dan keyingi navbat; p otmoqchi bo'lgan raqib (at — uning o'rni, ikki kishida shart emas).
  alive() {
    return this.players.filter((q) => !q.out && !q.left);
  }
  next(p) {
    if (this.teams) return this.pass(this.teams[1 - p.team]);
    const i = this.players.indexOf(p), n = this.players.length;
    for (let k = 1; k <= n; k++) {
      const q = this.players[(i + k) % n];
      if (!q.out && !q.left) return q;
    }
    return null;
  }
  // Navbat doim jamoadan jamoaga o'tadi, jamoa ichida sheriklar almashib otadi.
  pass(team) {
    const here = team.crew.filter((q) => !q.left);
    return (team.up = here.find((q) => q !== team.up) ?? here[0]);
  }
  mate(p) {
    return this.players.find((q) => q !== p && q.team === p.team) ?? null;
  }

  target(p, at) {
    if (this.teams) return this.teams[1 - p.team];
    if (this.size === 2) return this.other(p);
    const q = Number.isInteger(at) ? this.players[at] : null;
    return q && q !== p && !q.out && !q.left ? q : null;
  }

  add(info) {
    if (this.players.length >= this.size || this.phase !== 'waiting') return null;
    const room = (t) => this.players.filter((q) => q.team === t).length < 2;
    const team = this.size < 4 ? null : room(info.team ?? 0) ? info.team ?? 0 : room(0) ? 0 : 1;
    const p = { ...info, team, draft: null, wins: 0, ships: null, shots: emptyShots(), rematch: false, left: false, out: false, place: null, stats: noStats(), delta: null, ...noArsenal() };
    this.players.push(p);
    if (this.players.length === this.size) this.startPlacing();
    return p;
  }

  // Kutish xonasida narigi jamoaga o'tish.
  swap(p) {
    if (this.size !== 4 || this.phase !== 'waiting' || this.players.filter((q) => q.team !== p.team).length > 1) return false;
    p.team = 1 - p.team;
    return true;
  }

  startPlacing() {
    this.phase = 'placing';
    this.round = (this.round ?? 0) + 1;
    this.settled = false;
    this.turn = this.winner = this.reason = this.last = null;
    for (const p of this.players) Object.assign(p, { ships: null, shots: emptyShots(), rematch: false, out: false, place: null, stats: noStats(), delta: null, ...noArsenal() });
    if (this.size !== 4) return;
    this.teams = [0, 1].map((id) => ({ id, crew: this.players.filter((q) => q.team === id), ships: [], shots: emptyShots(this.rows), mines: [], flaks: [], scans: [], up: null }));
    for (const { crew } of this.teams) dealFleets().forEach((ships, i) => (crew[i].draft = { ships, mines: [], flak: null }));
  }

  // 2 vs 2: joylash paytidagi har bir surish. Sherik darhol ko'radi; uniki bilan to'qnashsa rad etiladi.
  draft(p, { ships, mines, flak }) {
    if (!this.teams || this.phase !== 'placing' || p.ships || !validFleet(ships, TEAM_FLEET, this.rows)) return false;
    const arsenal = this.mode === 'arsenal', count = arsenal && Array.isArray(mines) ? mines.length : 0;
    if (count > WEAPONS.mine.max || !validMines(arsenal ? mines : [], count, ships, this.rows)) return false;
    if (!validFlak(arsenal ? flak : null, arsenal && flak ? 1 : 0, this.rows)) return false;
    const next = {
      ships: ships.map(({ x, y, len, h }) => ({ x, y, len, h })),
      mines: arsenal ? mines.map(({ x, y }) => ({ x, y })) : [], flak: arsenal && flak ? { y: flak.y } : null,
    };
    if (!fitsMate(next, this.mate(p).draft)) return false;
    p.draft = next;
    return true;
  }

  placeTeam(p, kit, d) {
    if (this.mode === 'arsenal' && (!validKit(kit) || d.mines?.length !== kit.mine || !!d.flak !== !!kit.flak)) return false;
    if (!this.draft(p, d)) return false;
    if (this.mode === 'arsenal') p.kit = { radar: kit.radar, torpedo: kit.torpedo, air: kit.air, jet: kit.jet };
    p.ships = p.draft.ships;
    if (!this.players.every((q) => q.ships)) return true;
    for (const t of this.teams) for (const q of t.crew) {
      t.ships.push(...q.draft.ships.map((s) => ({ ...s, owner: q, hits: 0 })));
      t.mines.push(...q.draft.mines);
      if (q.draft.flak) t.flaks.push(q.draft.flak);
    }
    this.phase = 'battle';
    this.turn = this.pass(this.nextFirst ?? this.teams[Math.floor(Math.random() * 2)]);
    return true;
  }

  place(p, ships, kit, mines, flak) {
    if (this.teams) return this.placeTeam(p, kit, { ships, mines, flak });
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
      this.turn = this.nextFirst ?? this.players[Math.floor(Math.random() * this.size)];
    }
    return true;
  }

  // p.shots — p maydoniga tushgan o'qlar.
  shoot(p, x, y, to) {
    if (this.phase !== 'battle' || this.turn !== p) return false;
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inside(x, y, this.rows)) return false;
    const foe = this.target(p, to);
    if (foe?.shots[y * SIZE + x] !== '.') return false;
    const result = this.strike(p, foe, x, y);
    if (result === 'miss' || result === 'mine') this.turn = this.next(p);
    this.last = { no: ++this.shotNo, by: p, to: foe, x, y, result };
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
    if (foe.ships.every((s) => s.hits === s.len)) this.eliminate(foe, 'sunk');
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
    const cells = weaponCells(target, this.rows);
    const foe = this.target(p, target.at);
    if (!foe) return false;
    const mark = ([x, y]) => foe.shots[y * SIZE + x];
    if (!cells?.some((c) => mark(c) === '.')) return false;
    p.kit[w]--;
    const last = { no: ++this.shotNo, by: p, to: foe, weapon: w, x: target.x, y: target.y, hits: [] };

    if (w === 'radar') {
      const alive = new Set(foe.ships.flatMap(shipCells).filter((c) => mark(c) === '.').map(String));
      const found = cells.filter((c) => alive.has(String(c)));
      last.count = found.length;
      last.result = 'scan';
      foe.scans.push({ by: p, x: target.x, y: target.y, n: last.count, cells: found });
    } else if (w === 'air' || w === 'jet') {
      if (w === 'jet') last.h = target.h;
      const guard = (foe.flaks ?? [foe.flak]).find((f) => f && flakCells(f).some(([a, b]) => cells.some(([x, y]) => x === a && y === b)));
      if (guard) {
        // zenit samolyotni bomba tashlashidan oldin uradi va shu bilan sarflanadi
        if (foe.flaks) foe.flaks = foe.flaks.filter((f) => f !== guard);
        else foe.flak = null;
        last.result = 'flak';
      } else for (const [x, y] of cells.filter((c) => mark(c) === '.')) {
        // oldingi bomba kemani cho'ktirib, bu katakni yopgan yoki o'yinni tugatgan bo'lishi mumkin
        if (mark([x, y]) === '.' && !foe.out) last.hits.push({ x, y, result: this.strike(p, foe, x, y) });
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
    if (this.phase === 'battle' && ['miss', 'mine', 'flak'].includes(last.result)) this.turn = this.next(p);
    this.last = last;
    return true;
  }

  markSunk(owner, ship) {
    for (const [cx, cy] of shipCells(ship)) {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const i = (cy + dy) * SIZE + cx + dx;
          if (inside(cx + dx, cy + dy, this.rows) && owner.shots[i] === '.') owner.shots[i] = '-';
        }
    }
    for (const [cx, cy] of shipCells(ship)) owner.shots[cy * SIZE + cx] = '#';
  }

  // O'yindan chiqdi: kemalari tugadi yoki tashlab ketdi. Bitta odam qolsa, o'yin tugaydi.
  eliminate(p, reason) {
    if (this.teams) {
      p.out = true;
      return this.finish(this.teams[1 - p.id], reason);
    }
    p.place = this.alive().length;
    p.out = true;
    const [winner, ...rest] = this.alive();
    if (!rest.length) this.finish(winner, reason);
  }

  finish(winner, reason) {
    this.phase = 'finished';
    this.turn = null;
    this.winner = winner;
    this.reason = reason;
    if (this.teams) {
      for (const q of winner.crew) q.wins++;
      this.nextFirst = null; // jamoalar revanshda qaytadan tuziladi, boshlovchi tasodifiy
      return;
    }
    winner.wins++;
    winner.place = 1;
    // odatda bu yerda hamma o'rnini olgan; kapitanlar o'zaro qolganda o'yin muddatidan oldin tugatiladi
    const floats = (q) => q.ships.filter((s) => s.hits < s.len).length;
    this.players.filter((q) => !q.place).sort((a, b) => floats(b) - floats(a)).forEach((q, i) => (q.place = i + 2));
    this.nextFirst = this.players.find((q) => q.place === this.players.length); // revanshda oxirgi o'rin boshlaydi
  }

  rematch(p) {
    if (this.phase !== 'finished' || this.players.length < this.size || this.players.some((q) => q.left)) return false;
    p.rematch = true;
    if (this.players.every((q) => q.rematch)) this.startPlacing();
    return true;
  }

  // O'yinchi butunlay chiqdi (o'zi yoki uzoq vaqt aloqasiz).
  leave(p) {
    if (this.teams && this.phase === 'battle') {
      p.left = true;
      const team = this.teams[p.team];
      if (team.crew.every((q) => q.left)) this.eliminate(team, 'left');
      else if (this.turn === p) this.turn = this.pass(team);
      return;
    }
    if (this.phase === 'battle' && !p.out) {
      this.eliminate(p, 'left');
      if (this.turn === p) this.turn = this.next(p);
    }
    if (this.phase === 'battle' || this.phase === 'finished') {
      p.left = true;
      return;
    }
    this.players = this.players.filter((q) => q !== p);
    this.phase = 'waiting';
    this.nextFirst = this.teams = null;
    for (const q of this.players) Object.assign(q, { draft: null, ships: null, shots: emptyShots(), wins: 0, ...noArsenal() });
  }

  // Faqat shu o'yinchi ko'rishi mumkin bo'lgan holat. Raqibning tirik kemalari
  // faqat o'yin tugagandan keyin qo'shiladi.
  view(p) {
    if (this.size === 4) return this.viewTeam(p);
    const over = this.phase === 'finished', seat = (q) => this.players.indexOf(q);
    const clean = ({ x, y, len, h, hits }) => ({ x, y, len, h, sunk: hits === len });
    const who = (q) => (q ? (q === p ? 'me' : 'foe') : null);
    // Uch kishilikda har bir maydondagi otishlar hammaga ko'rinadi, radar natijasi esa faqat uni ishlatganga.
    const foeView = (foe) => ({
      seat: seat(foe), name: foe.name, avatar: foe.avatar, rating: foe.rating, wins: foe.wins, rematch: foe.rematch, ready: !!foe.ships,
      online: !!foe.online, left: foe.left, bot: !!foe.bot, out: foe.out, place: foe.place, delta: over ? foe.delta : null,
      ships: (foe.ships ?? []).filter((s) => s.hits === s.len || over).map(clean),
      shots: foe.shots.join(''),
      scans: foe.scans.filter((s) => s.by === p).map(({ by, ...s }) => s), mines: over ? foe.mines : [], flak: over ? foe.flak : null,
    });
    const i = seat(p), foes = [...this.players.slice(i + 1), ...this.players.slice(0, i)].map(foeView); // navbat tartibida
    let last = null;
    if (this.last) {
      const { by, to, count, ...rest } = this.last;
      last = { ...rest, by: who(by), from: seat(by), to: seat(to), ...(count !== undefined && (by === p || to === p) && { count }) };
    }
    return {
      mode: this.mode,
      size: this.size,
      phase: this.phase,
      turn: who(this.turn),
      turnSeat: this.turn ? seat(this.turn) : null,
      winner: who(this.winner),
      reason: this.reason,
      last,
      me: {
        seat: i, name: p.name, avatar: p.avatar, rating: p.rating, delta: p.delta, wins: p.wins, rematch: p.rematch, ready: !!p.ships, out: p.out, place: p.place,
        ships: p.ships?.map(clean) ?? null,
        shots: p.shots.join(''),
        kit: p.kit, mines: p.mines, flak: p.flak,
      },
      foes,
      foe: foes[0] ?? null,
    };
  }
  // 2 vs 2: me/foe maydonlari jamoaniki. Sherik kemalari, radari va minalari ko'rinadi, raqibniki yo'q.
  viewTeam(p) {
    const over = this.phase === 'finished', placing = this.phase === 'placing', seat = (q) => this.players.indexOf(q);
    const side = (q) => (q === p ? 'me' : q.team === p.team ? 'mate' : 'foe');
    const clean = ({ x, y, len, h, hits, owner }) => ({ x, y, len, h, sunk: hits === len, mine: owner === p });
    const info = (q) => ({
      seat: seat(q), side: side(q), team: q.team, name: q.name, avatar: q.avatar, rating: q.rating, wins: q.wins,
      rematch: q.rematch, ready: !!q.ships, online: !!q.online, left: q.left, bot: !!q.bot, delta: over ? q.delta : null,
    });
    const ours = this.teams?.[p.team], theirs = this.teams?.[1 - p.team], mate = this.mate(p);
    const sea = (t) => (t ? { shots: t.shots.join(''), left: t.ships.filter((s) => s.hits < s.len).length } : {});
    let last = null;
    if (this.last) {
      const { by, to, count, ...rest } = this.last;
      last = { ...rest, by: side(by), from: seat(by), to: to === ours ? 'me' : 'foe', ...(count !== undefined && by.team === p.team && { count }) };
    }
    const crew = this.players.map(info);
    return {
      mode: this.mode, size: 4, rows: this.rows, phase: this.phase,
      turn: this.turn ? side(this.turn) : null, turnSeat: this.turn ? seat(this.turn) : null,
      winner: this.winner ? (this.winner === ours ? 'me' : 'foe') : null, reason: this.reason, last, crew,
      me: {
        ...info(p), ...sea(ours), kit: p.kit,
        ships: placing ? p.draft.ships : ours?.ships.map(clean) ?? null,
        mines: placing ? p.draft.mines : ours?.mines ?? [],
        flaks: placing ? [p.draft.flak].filter(Boolean) : ours?.flaks ?? [],
      },
      mate: mate && { ...info(mate), ...(placing && mate.draft) },
      foes: crew.filter((q) => q.side === 'foe'),
      foe: theirs ? {
        ...sea(theirs), ships: theirs.ships.filter((s) => s.hits === s.len || over).map(clean),
        scans: theirs.scans.map(({ by, ...s }) => s), mines: over ? theirs.mines : [], flaks: over ? theirs.flaks : [],
      } : null,
    };
  }
}
