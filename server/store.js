// O'yinchilar, statistika va reyting. SQL bitta: serverda Postgres (pg), lokalda va testda PGlite.
const SCHEMA = `
create table if not exists players (
  id bigint primary key,
  name text not null,
  custom boolean not null default false,
  avatar text not null default 'anchor',
  rating int not null default 1000,
  games int not null default 0,
  wins int not null default 0,
  shots int not null default 0,
  hits int not null default 0,
  sunk int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists players_top on players (rating desc, wins desc) where games > 0;
create table if not exists games (
  id bigserial primary key,
  at timestamptz not null default now(),
  winner bigint not null references players(id),
  loser bigint not null references players(id),
  reason text not null,
  win_delta int not null,
  lose_delta int not null
);
create index if not exists games_winner on games (winner, id desc);
create index if not exists games_loser on games (loser, id desc);
alter table games add column if not exists mode text not null default 'classic';
create table if not exists arsenal (
  id bigint primary key references players(id),
  rating int not null default 1000,
  games int not null default 0,
  wins int not null default 0,
  shots int not null default 0,
  hits int not null default 0,
  sunk int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0
);
create index if not exists arsenal_top on arsenal (rating desc, wins desc) where games > 0;
create table if not exists trio (
  id bigint primary key references players(id),
  rating int not null default 1000,
  games int not null default 0,
  wins int not null default 0,
  shots int not null default 0,
  hits int not null default 0,
  sunk int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0
);
create index if not exists trio_top on trio (rating desc, wins desc) where games > 0;
create table if not exists trio_games (
  id bigserial primary key,
  at timestamptz not null default now(),
  mode text not null,
  players bigint[] not null,
  deltas int[] not null
);
create index if not exists trio_games_players on trio_games using gin (players);
create table if not exists team (
  id bigint primary key references players(id),
  rating int not null default 1000,
  games int not null default 0,
  wins int not null default 0,
  shots int not null default 0,
  hits int not null default 0,
  sunk int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0
);
create index if not exists team_top on team (rating desc, wins desc) where games > 0;
create table if not exists team_games (
  id bigserial primary key,
  at timestamptz not null default now(),
  mode text not null,
  players bigint[] not null, -- avval ikki g'olib, keyin ikki mag'lub
  deltas int[] not null
);
create index if not exists team_games_players on team_games using gin (players);
`;

// Klassik reyting players jadvalining o'zida, Arsenal, uch kishilik va 2 vs 2 (ikkala rejimi birga) alohida.
const TABLE = { classic: 'players', arsenal: 'arsenal', trio: 'trio', team: 'team' };
const K = 32;
const FLOOR = 100;
// Bir xil juftlik kuniga shuncha o'yindan keyin reyting olmaydi (kelishib ball yig'ishga qarshi).
export const PAIR_LIMIT = 5;

export function elo(winner, loser) {
  const expected = 1 / (1 + 10 ** ((loser - winner) / 400));
  const d = Math.max(1, Math.round(K * (1 - expected)));
  return { win: d, lose: -Math.min(d, Math.max(0, loser - FLOOR)) };
}

export class Store {
  // db: { query(sql, params) -> { rows }, tx(fn(query)) }
  constructor(db) {
    this.db = db;
  }

  static async open(db, { exec }) {
    await exec(SCHEMA);
    return new Store(db);
  }

  async login(id, name) {
    const { rows } = await this.db.query(
      `insert into players (id, name) values ($1, $2)
       on conflict (id) do update set name = case when players.custom then players.name else excluded.name end
       returning *`, [id, name]);
    return this.full(rows[0]);
  }

  async edit(id, { name, avatar }) {
    const { rows } = await this.db.query(
      `update players set custom = custom or name <> $2, name = $2, avatar = $3 where id = $1 returning *`, [id, name, avatar]);
    return rows[0] && this.full(rows[0]);
  }

  async get(id, mode = 'classic') {
    const { rows } = await this.db.query('select * from players where id = $1', [id]);
    if (!rows[0] || mode === 'classic') return rows[0] && this.full(rows[0]);
    const s = await this.db.query(`select * from ${TABLE[mode]} where id = $1`, [id]);
    const none = { rating: 1000, games: 0, wins: 0, shots: 0, hits: 0, sunk: 0, streak: 0, best_streak: 0 };
    return this.full({ ...rows[0], ...none, ...s.rows[0] }, mode);
  }

  async full(p, mode = 'classic') {
    let place = null;
    if (p.games > 0) {
      const { rows } = await this.db.query(
        `select count(*)::int as n from ${TABLE[mode]} where games > 0 and (rating, wins, -id) > ($1::int, $2::int, -$3::bigint)`,
        [p.rating, p.wins, p.id]);
      place = rows[0].n + 1;
    }
    return {
      id: Number(p.id), name: p.name, avatar: p.avatar, rating: p.rating, place,
      games: p.games, wins: p.wins, shots: p.shots, hits: p.hits, sunk: p.sunk,
      streak: p.streak, bestStreak: p.best_streak,
    };
  }

  async recent(id, mode = 'classic', limit = 6) {
    if (mode === 'trio') {
      const { rows } = await this.db.query(
        `select g.at, array_position(g.players, $1::bigint) as place, g.deltas[array_position(g.players, $1::bigint)] as delta,
           (select json_agg(json_build_object('name', p.name, 'avatar', p.avatar) order by array_position(g.players, p.id)) from players p where p.id = any(g.players) and p.id <> $1) as foes
         from trio_games g where g.players @> array[$1::bigint] order by g.id desc limit $2`, [id, limit]);
      return rows.map((r) => ({ at: new Date(r.at).getTime(), won: r.place === 1, place: r.place, delta: r.delta, name: r.foes.map((f) => f.name).join(', '), avatar: r.foes[0].avatar }));
    }
    if (mode === 'team') {
      const { rows } = await this.db.query(
        `with mine as (select *, array_position(players, $1::bigint) as i from team_games where players @> array[$1::bigint] order by id desc limit $2)
         select g.at, g.i <= 2 as won, g.deltas[g.i] as delta, a.name as a, b.name as b, a.avatar from mine g
         join players a on a.id = g.players[case when g.i <= 2 then 3 else 1 end] join players b on b.id = g.players[case when g.i <= 2 then 4 else 2 end]
         order by g.id desc`, [id, limit]);
      return rows.map((r) => ({ at: new Date(r.at).getTime(), won: r.won, delta: r.delta, name: `${r.a}, ${r.b}`, avatar: r.avatar }));
    }
    const { rows } = await this.db.query(
      `select g.at, g.winner = $1 as won, case when g.winner = $1 then g.win_delta else g.lose_delta end as delta, o.name, o.avatar
       from games g join players o on o.id = case when g.winner = $1 then g.loser else g.winner end
       where (g.winner = $1 or g.loser = $1) and g.mode = $2 order by g.id desc limit $3`, [id, mode, limit]);
    return rows.map((r) => ({ at: new Date(r.at).getTime(), won: r.won, delta: r.delta, name: r.name, avatar: r.avatar }));
  }

  async top(mode = 'classic', limit = 50) {
    const { rows } = await this.db.query(
      `select p.id, p.name, p.avatar, s.rating, s.wins, s.games from ${TABLE[mode]} s join players p on p.id = s.id
       where s.games > 0 order by s.rating desc, s.wins desc, s.id limit $1`, [limit]);
    return rows.map((r) => ({ ...r, id: Number(r.id) }));
  }

  save(query, table, p, won, delta) {
    return query(
      `update ${table} set rating = rating + $2, games = games + 1, wins = wins + $3, shots = shots + $4, hits = hits + $5, sunk = sunk + $6,
       streak = case when $3 = 1 then streak + 1 else 0 end,
       best_streak = greatest(best_streak, case when $3 = 1 then streak + 1 else 0 end)
       where id = $1`, [p.id, delta, won, p.shots, p.hits, p.sunk]);
  }

  // Uch kishilik: players o'rin bo'yicha. Har kim o'zidan pastdagini yutgan hisoblanadi, har juftlik yarim ball beradi.
  async recordTrio({ players, mode }) {
    const ids = players.map((p) => p.id);
    return this.db.tx(async (query) => {
      await query('insert into trio (id) select id from players where id = any($1::bigint[]) order by id on conflict do nothing', [ids]);
      const { rows } = await query('select id, rating from trio where id = any($1::bigint[]) order by id for update', [ids]);
      const rating = ids.map((id) => rows.find((r) => Number(r.id) === id).rating);
      const deltas = [0, 0, 0];
      for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
        const played = await query(`select count(*)::int as n from trio_games where at > now() - interval '1 day' and players @> array[$1::bigint, $2::bigint]`, [ids[i], ids[j]]);
        if (played.rows[0].n >= PAIR_LIMIT) continue;
        const d = Math.max(1, Math.round(elo(rating[i], rating[j]).win / 2));
        deltas[i] += d;
        deltas[j] -= d;
      }
      deltas.forEach((d, i) => (deltas[i] = Math.max(d, Math.min(0, FLOOR - rating[i]))));
      for (const [i, p] of players.entries()) await this.save(query, 'trio', p, i ? 0 : 1, deltas[i]);
      await query('insert into trio_games (mode, players, deltas) values ($1, $2::bigint[], $3::int[])', [mode, ids, deltas]);
      return deltas.map((delta, i) => ({ delta, rating: rating[i] + delta }));
    });
  }

  // 2 vs 2: players — avval g'oliblar. Har bir raqib bilan juftlik yarim ball. Tashlab ketgan (left) g'alaba olmaydi.
  async recordTeam({ players, mode }) {
    const ids = players.map((p) => p.id);
    return this.db.tx(async (query) => {
      await query('insert into team (id) select id from players where id = any($1::bigint[]) order by id on conflict do nothing', [ids]);
      const { rows } = await query('select id, rating from team where id = any($1::bigint[]) order by id for update', [ids]);
      const rating = ids.map((id) => rows.find((r) => Number(r.id) === id).rating);
      const deltas = [0, 0, 0, 0];
      for (const [i, j] of [[0, 2], [0, 3], [1, 2], [1, 3]]) {
        const played = await query(
          `select count(*)::int as n from team_games where at > now() - interval '1 day' and players @> array[$1::bigint, $2::bigint]
           and (array_position(players, $1::bigint) <= 2) <> (array_position(players, $2::bigint) <= 2)`, [ids[i], ids[j]]);
        if (played.rows[0].n >= PAIR_LIMIT) continue;
        const d = Math.max(1, Math.round(elo(rating[i], rating[j]).win / 2));
        deltas[i] += d;
        deltas[j] -= d;
      }
      const won = (i) => i < 2 && !players[i].left;
      deltas.forEach((d, i) => (deltas[i] = i < 2 && !won(i) ? 0 : Math.max(d, Math.min(0, FLOOR - rating[i]))));
      for (const [i, p] of players.entries()) await this.save(query, 'team', p, won(i) ? 1 : 0, deltas[i]);
      await query('insert into team_games (mode, players, deltas) values ($1, $2::bigint[], $3::int[])', [mode, ids, deltas]);
      return deltas.map((delta, i) => ({ delta, rating: rating[i] + delta }));
    });
  }

  // winner/loser: { id, shots, hits, sunk }
  async record({ winner, loser, reason, mode = 'classic' }) {
    const table = TABLE[mode];
    return this.db.tx(async (query) => {
      if (mode !== 'classic') await query(`insert into ${table} (id) select id from players where id = $1 or id = $2 order by id on conflict do nothing`, [winner.id, loser.id]);
      // id tartibida qulflaymiz, shunda ikki o'yin bir-birini kutib qolmaydi
      const { rows } = await query(`select id, rating from ${table} where id = $1 or id = $2 order by id for update`, [winner.id, loser.id]);
      const rating = (id) => rows.find((r) => Number(r.id) === id).rating;
      const played = await query(
        `select count(*)::int as n from games where mode = $3 and at > now() - interval '1 day'
         and ((winner = $1 and loser = $2) or (winner = $2 and loser = $1))`, [winner.id, loser.id, mode]);
      const d = played.rows[0].n < PAIR_LIMIT ? elo(rating(winner.id), rating(loser.id)) : { win: 0, lose: 0 };
      await this.save(query, table, winner, 1, d.win);
      await this.save(query, table, loser, 0, d.lose);
      await query('insert into games (winner, loser, reason, win_delta, lose_delta, mode) values ($1, $2, $3, $4, $5, $6)',
        [winner.id, loser.id, reason, d.win, d.lose, mode]);
      return { win: d.win, lose: d.lose, winnerRating: rating(winner.id) + d.win, loserRating: rating(loser.id) + d.lose };
    });
  }
}

export async function openPostgres(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8000, query_timeout: 8000 });
  pool.on('error', (e) => console.log('baza:', e.code ?? e.name));
  const db = {
    query: (sql, params) => pool.query(sql, params),
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query('begin');
        const out = await fn((sql, params) => c.query(sql, params));
        await c.query('commit');
        c.release();
        return out;
      } catch (e) {
        await c.query('rollback').catch(() => {});
        c.release(e);
        throw e;
      }
    },
  };
  return Store.open(db, { exec: (sql) => pool.query(sql) });
}

// Lokal ishlab chiqish va testlar uchun: dir berilmasa xotirada.
export async function openLocal(dir) {
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = await PGlite.create(dir);
  const db = { query: (sql, params) => lite.query(sql, params), tx: (fn) => lite.transaction((t) => fn((sql, params) => t.query(sql, params))) };
  return Store.open(db, { exec: (sql) => lite.exec(sql) });
}
