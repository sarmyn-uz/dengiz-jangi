import { FLEET, SIZE, shipCells, shipInside } from '../docs/js/rules.js';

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
export function aim(foe, random = Math.random) {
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
  let r = random() * weight.reduce((a, b) => a + b, 0);
  let i = weight.findIndex((w) => w > 0 && (r -= w) < 0);
  if (i < 0) i = shots.indexOf('.');
  return { x: i % SIZE, y: Math.floor(i / SIZE) };
}
