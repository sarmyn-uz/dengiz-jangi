import { FLEET, SIDES, SIZE, airCells, radarCells, shipCells, shipInside, torpedoPath } from '../docs/js/rules.js';

export const CAPTAIN = { name: 'Kapitan', avatar: 'captain', rating: null, tgId: null, bot: true };

// Har uzunlikdagi kema turishi mumkin bo'lgan barcha joylar, katak raqamlari bilan.
const SPOTS = {};
for (const len of new Set(FLEET)) {
  SPOTS[len] = [];
  for (const h of len === 1 ? [true] : [true, false])
    for (let i = 0; i < SIZE * SIZE; i++) {
      const ship = { x: i % SIZE, y: Math.floor(i / SIZE), len, h };
      if (shipInside(ship)) SPOTS[len].push(shipCells(ship).map(([x, y]) => y * SIZE + x));
    }
}

// foe: Game.view(kapitan).foe, ya'ni oddiy raqib ko'radigan narsa. Yashirin kemalar bu yerga kelmaydi.
// Yaralangan kema bo'lsa aynan uni tugatadi. Bo'lmasa kema sig'adigan joylardan tasodifiy tanlaydi:
// ko'proq kema sig'adigan katak ko'proq ehtimol bilan, shuning uchun u kuchli, lekin yutsa bo'ladi.
function weigh(foe) {
  const { shots } = foe;
  const left = [...FLEET];
  for (const s of foe.ships) left.splice(left.indexOf(s.len), 1);
  const wounded = shots.split('x').length - 1;

  const weight = Array(SIZE * SIZE).fill(0);
  for (const len of left)
    for (const cells of SPOTS[len]) {
      let hits = 0, free = true;
      for (const i of cells) {
        if (shots[i] === 'x') hits++;
        else if (shots[i] !== '.') { free = false; break; }
      }
      if (!free || hits !== wounded) continue;
      // yaralangan kemaning faqat yonidagi katak foydali (cells ketma-ket kataklar)
      cells.forEach((i, k) => {
        if (shots[i] === '.' && (!wounded || shots[cells[k - 1]] === 'x' || shots[cells[k + 1]] === 'x')) weight[i]++;
      });
    }
  for (const { x, y, n } of foe.scans ?? []) {
    const cells = radarCells(x, y).map(([a, b]) => b * SIZE + a);
    const found = cells.filter((i) => 'x#'.includes(shots[i])).length;
    for (const i of cells) if (n === 0) weight[i] = 0; else if (found < n) weight[i] *= 3;
  }
  return { weight, wounded };
}

export function aim(foe, random = Math.random) {
  const { weight } = weigh(foe);
  let r = random() * weight.reduce((a, b) => a + b, 0);
  let i = weight.findIndex((w) => w > 0 && (r -= w) < 0);
  if (i < 0) i = foe.shots.indexOf('.');
  return { x: i % SIZE, y: Math.floor(i / SIZE) };
}

export const KITS = [
  { radar: 1, torpedo: 1, air: 1, mine: 1 }, { radar: 1, torpedo: 0, air: 2, mine: 0 },
  { radar: 0, torpedo: 2, air: 1, mine: 0 }, { radar: 2, torpedo: 1, air: 0, mine: 3 },
];

// Arsenal rejimida: qurol ishlatish ({ w, ... }) yoki null, ya'ni oddiy otish.
export function pickWeapon({ me: { kit }, foe }, random = Math.random) {
  if (!kit) return null;
  const { weight, wounded } = weigh(foe);
  if (wounded) return null; // yaralangan kemani oddiy o'q bilan tugatadi
  const ready = Object.keys(kit).filter((w) => kit[w] > 0);
  if (!ready.length || random() > 0.4) return null;
  const w = ready[Math.floor(random() * ready.length)];
  const sum = (cells) => cells.reduce((a, [x, y]) => a + weight[y * SIZE + x], 0);
  const options = [];
  if (w === 'torpedo') {
    for (const side of SIDES) for (let i = 0; i < SIZE; i++) options.push([{ w, side, i }, sum(torpedoPath(side, i))]);
  } else {
    const [from, cells] = w === 'air' ? [0, airCells] : [1, radarCells];
    for (let y = from; y < SIZE - 1; y++) for (let x = from; x < SIZE - 1; x++) options.push([{ w, x, y }, sum(cells(x, y))]);
  }
  options.sort((a, b) => b[1] - a[1]);
  const [target, value] = options[Math.floor(random() * 5)];
  return value > 0 ? target : null;
}
