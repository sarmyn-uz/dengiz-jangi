// Client ham, server ham ishlatadigan umumiy qoidalar.
export const SIZE = 10;
// Reaksiyalar: tarmoqda faqat tartib raqami yuriladi, ixtiyoriy matn yuborib bo'lmaydi.
export const REACTIONS = ['salute', 'laugh', 'shock', 'angry', 'cry', 'smug'];
export const REACT_COOLDOWN = 1000; // ms

// Profil belgilari va reytingga qarab unvonlar.
export const BADGES = ['anchor', 'wheel', 'compass', 'lighthouse', 'octopus', 'buoy', 'ship', 'captain'];
const RANKS = [[1500, 'Admiral'], [1300, 'Kapitan'], [1150, 'Shturman'], [1050, 'Bosman'], [950, 'Matros'], [0, 'Yunga']];
export const rankOf = (rating) => RANKS.find(([from]) => rating >= from)[1];

export const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

// Kema: { x, y, len, h } — h=true gorizontal, (x, y) chap/yuqori katak.
export function shipCells(s) {
  return Array.from({ length: s.len }, (_, i) => (s.h ? [s.x + i, s.y] : [s.x, s.y + i]));
}

export const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export function shipInside(s) {
  return s.x >= 0 && s.y >= 0 && s.x + (s.h ? s.len : 1) <= SIZE && s.y + (s.h ? 1 : s.len) <= SIZE;
}

// Kemalar bir-biriga burchak bilan ham tegmasligi kerak.
export function shipsTouch(a, b) {
  const ax2 = a.x + (a.h ? a.len : 1), ay2 = a.y + (a.h ? 1 : a.len);
  const bx2 = b.x + (b.h ? b.len : 1), by2 = b.y + (b.h ? 1 : b.len);
  return a.x <= bx2 && b.x <= ax2 && a.y <= by2 && b.y <= ay2;
}

export const canPlace = (ship, others) => shipInside(ship) && !others.some((o) => shipsTouch(ship, o));

export function validFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return false;
  for (const s of ships) {
    if (!s || typeof s !== 'object' || typeof s.h !== 'boolean') return false;
    if (![s.x, s.y, s.len].every(Number.isInteger)) return false;
  }
  const lens = ships.map((s) => s.len).sort((a, b) => b - a);
  if (lens.some((l, i) => l !== FLEET[i])) return false;
  return ships.every((s, i) => canPlace(s, ships.slice(0, i)));
}

export function randomFleet() {
  for (;;) {
    const ships = [];
    for (const len of FLEET) {
      const options = [];
      for (const h of len === 1 ? [true] : [true, false])
        for (let y = 0; y < SIZE; y++)
          for (let x = 0; x < SIZE; x++) {
            const s = { x, y, len, h };
            if (canPlace(s, ships)) options.push(s);
          }
      if (!options.length) break;
      ships.push(options[Math.floor(Math.random() * options.length)]);
    }
    if (ships.length === FLEET.length) return ships;
  }
}

// ---------- Arsenal rejimi ----------
export const MODES = ['classic', 'arsenal'];
export const BUDGET = 15; // tanga
export const WEAPONS = {
  radar: { cost: 2, max: 2 },
  torpedo: { cost: 3, max: 3 },
  air: { cost: 4, max: 2 },
  jet: { cost: 7, max: 2 },
  mine: { cost: 1, max: 4 },
  flak: { cost: 3, max: 1 },
};
export const DEFAULT_KIT = { radar: 1, torpedo: 1, air: 0, jet: 1, mine: 0, flak: 1 };
export const kitCost = (kit) => Object.keys(WEAPONS).reduce((sum, w) => sum + WEAPONS[w].cost * kit[w], 0);
export const validKit = (kit) => !!kit && typeof kit === 'object'
  && Object.entries(WEAPONS).every(([w, { max }]) => Number.isInteger(kit[w]) && kit[w] >= 0 && kit[w] <= max)
  && kitCost(kit) <= BUDGET;

// Mina bo'sh katakka qo'yiladi, kema yonida turishi mumkin.
export function validMines(mines, count, ships) {
  if (!Array.isArray(mines) || mines.length !== count) return false;
  const busy = new Set(ships.flatMap(shipCells).map(String));
  return mines.every((m) => {
    if (!m || !Number.isInteger(m.x) || !Number.isInteger(m.y) || !inside(m.x, m.y)) return false;
    const key = String([m.x, m.y]);
    return !busy.has(key) && !!busy.add(key);
  });
}

// keep: joyida qolishi mumkin bo'lgan minalar; qolganlariga tasodifiy bo'sh katak topiladi.
export function layMines(count, ships, keep = []) {
  const busy = new Set(ships.flatMap(shipCells).map(String));
  const mines = [];
  for (const { x, y } of keep) {
    if (mines.length < count && !busy.has(`${x},${y}`)) { mines.push({ x, y }); busy.add(`${x},${y}`); }
  }
  while (mines.length < count) {
    const x = Math.floor(Math.random() * SIZE), y = Math.floor(Math.random() * SIZE);
    if (!busy.has(`${x},${y}`)) { mines.push({ x, y }); busy.add(`${x},${y}`); }
  }
  return mines;
}

// Zenit butun eni bo'ylab FLAK qatorni qo'riqlaydi: y — yuqori qator. Kema va minalar bilan ustma-ust tushishi mumkin.
export const FLAK = 4;
export const flakCells = ({ y }) => block(0, y, SIZE, FLAK);
export const validFlak = (flak, count) => (count ? !!flak && Number.isInteger(flak.y) && flak.y >= 0 && flak.y <= SIZE - FLAK : !flak);
export const layFlak = (count) => (count ? { y: Math.floor(Math.random() * (SIZE - FLAK + 1)) } : null);

export const SIDES = ['l', 'r', 't', 'b'];
// Torpeda yo'li: chetdan (chap, o'ng, tepa, past) qarama-qarshi chetgacha kataklar.
export const torpedoPath = (side, i) => Array.from({ length: SIZE }, (_, k) => {
  const far = SIZE - 1 - k;
  return { l: [k, i], r: [far, i], t: [i, k], b: [i, far] }[side];
});
const block = (x, y, w, h) => Array.from({ length: w * h }, (_, k) => [x + (k % w), y + Math.floor(k / w)]);
export const radarCells = (x, y) => block(x - 1, y - 1, 3, 3); // (x, y) markaz
// Bombardimon o'lchami [eni, bo'yi]; h=true yotiq. (x, y) chap yuqori katak.
export const bombSize = (w, h) => (w === 'air' ? [2, 2] : h ? [4, 2] : [2, 4]);

// Qurol qamrab oladigan kataklar; nishon noto'g'ri bo'lsa null.
export function weaponCells({ w, x, y, h, side, i }) {
  const within = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (w === 'air' || (w === 'jet' && typeof h === 'boolean')) {
    const [a, b] = bombSize(w, h);
    return within(x, 0, SIZE - a) && within(y, 0, SIZE - b) ? block(x, y, a, b) : null;
  }
  if (w === 'radar') return within(x, 1, SIZE - 2) && within(y, 1, SIZE - 2) ? radarCells(x, y) : null;
  if (w === 'torpedo') return SIDES.includes(side) && within(i, 0, SIZE - 1) ? torpedoPath(side, i) : null;
  return null;
}
