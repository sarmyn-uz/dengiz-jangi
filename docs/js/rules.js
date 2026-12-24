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
