import { FLEET, SIDES, SIZE, TEAM_FLEET, TEAM_ROWS, radarCells, shipCells, shipInside, weaponCells } from '../docs/js/rules.js';

const bot = (name, avatar) => ({ name, avatar, rating: null, tgId: null, bot: true });
export const CREW = [bot('Kapitan', 'captain'), bot('Qaroqchi', 'octopus'), bot('Mayoqchi', 'lighthouse')];

// Har uzunlikdagi kema turishi mumkin bo'lgan barcha joylar, katak raqamlari bilan.
const spots = (rows) => Object.fromEntries([...new Set(FLEET)].map((len) => {
  const list = [];
  for (const h of len === 1 ? [true] : [true, false])
    for (let i = 0; i < SIZE * rows; i++) {
      const ship = { x: i % SIZE, y: Math.floor(i / SIZE), len, h };
      if (shipInside(ship, rows)) list.push(shipCells(ship).map(([x, y]) => y * SIZE + x));
    }
  return [len, list];
}));
const SPOTS = { [SIZE]: spots(SIZE), [TEAM_ROWS]: spots(TEAM_ROWS) };
const rowsOf = (foe) => foe.shots.length / SIZE;

// foe: Game.view(kapitan).foe, ya'ni oddiy raqib ko'radigan narsa. Yashirin kemalar bu yerga kelmaydi.
// Yaralangan kema bo'lsa aynan uni tugatadi. Bo'lmasa kema sig'adigan joylardan tasodifiy tanlaydi:
// ko'proq kema sig'adigan katak ko'proq ehtimol bilan, shuning uchun u kuchli, lekin yutsa bo'ladi.
function weigh(foe) {
  const { shots } = foe, rows = rowsOf(foe);
  const left = rows === TEAM_ROWS ? [...TEAM_FLEET, ...TEAM_FLEET] : [...FLEET];
  for (const s of foe.ships) left.splice(left.indexOf(s.len), 1);
  const wounded = shots.split('x').length - 1;

  // kemalar tegmaydi: yonida begona yarador katak bo'lgan joyda kema turolmaydi (bir nechta kema yarador bo'lishi mumkin)
  const burnt = [...shots].flatMap((c, i) => (c === 'x' ? [i] : []));
  const near = (a, b) => Math.abs((a % SIZE) - (b % SIZE)) < 2 && Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE)) < 2;
  const weight = Array(shots.length).fill(0);
  for (const len of left)
    for (const cells of SPOTS[rows][len]) {
      let hits = 0, free = true;
      for (const i of cells) {
        if (shots[i] === 'x') hits++;
        else if (shots[i] !== '.') { free = false; break; }
      }
      if (!free || (wounded && !hits) || burnt.some((b) => !cells.includes(b) && cells.some((i) => near(i, b)))) continue;
      // yaralangan kemaning faqat yonidagi katak foydali (cells ketma-ket kataklar)
      cells.forEach((i, k) => {
        if (shots[i] === '.' && (!wounded || shots[cells[k - 1]] === 'x' || shots[cells[k + 1]] === 'x')) weight[i]++;
      });
    }
  // radar ko'rgan kemalar birinchi nishon, u bo'sh degan kataklarga otilmaydi
  const seen = new Set();
  for (const { x, y, cells } of foe.scans ?? []) {
    const ships = new Set(cells.map(([a, b]) => b * SIZE + a));
    for (const [a, b] of radarCells(x, y)) {
      const i = b * SIZE + a;
      if (!ships.has(i)) weight[i] = 0;
      else if (weight[i] > 0) seen.add(i);
    }
  }
  if (seen.size) weight.forEach((_, i) => { if (!seen.has(i)) weight[i] = 0; });
  return { weight, wounded, spotted: seen.size > 0 };
}

export function aim(foe, random = Math.random) {
  const { weight } = weigh(foe);
  let r = random() * weight.reduce((a, b) => a + b, 0);
  let i = weight.findIndex((w) => w > 0 && (r -= w) < 0);
  if (i < 0) i = foe.shots.indexOf('.');
  return { x: i % SIZE, y: Math.floor(i / SIZE) };
}

// Uch kishilik jangda kimga otish: ko'pincha yarador kemasi bor raqibga, bo'lmasa tasodifan.
export function pickFoe(foes, random = Math.random) {
  const live = foes.filter((f) => !f.out && !f.left);
  const hurt = live.filter((f) => { const { wounded, spotted } = weigh(f); return wounded || spotted; });
  const list = hurt.length && random() < 0.75 ? hurt : live;
  return list[Math.floor(random() * list.length)];
}

export const KITS = [
  { radar: 1, torpedo: 1, air: 0, jet: 1, mine: 0, flak: 1 }, { radar: 2, torpedo: 0, air: 1, jet: 1, mine: 0, flak: 0 },
  { radar: 0, torpedo: 2, air: 1, jet: 0, mine: 2, flak: 1 }, { radar: 0, torpedo: 0, air: 0, jet: 2, mine: 1, flak: 0 },
];

// Arsenal rejimida: qurol ishlatish ({ w, ... }) yoki null, ya'ni oddiy otish.
export function pickWeapon({ me: { kit }, foe }, random = Math.random) {
  if (!kit) return null;
  const { weight, wounded, spotted } = weigh(foe), rows = rowsOf(foe);
  if (wounded || spotted) return null; // yaralangan yoki radarda ko'ringan kemani oddiy o'q bilan tugatadi
  const ready = Object.keys(kit).filter((w) => kit[w] > 0);
  if (!ready.length || random() > 0.4) return null;
  const w = ready[Math.floor(random() * ready.length)];
  const targets = [];
  if (w === 'torpedo') for (const side of SIDES) for (let i = 0; i < rows; i++) targets.push({ w, side, i });
  else for (let k = 0; k < SIZE * rows; k++) for (const h of w === 'jet' ? [true, false] : [true]) targets.push({ w, x: k % SIZE, y: Math.floor(k / SIZE), h });
  const options = targets.map((q) => [q, weaponCells(q, rows)]).filter(([, cells]) => cells)
    .map(([q, cells]) => [q, cells.reduce((sum, [x, y]) => sum + weight[y * SIZE + x], 0)]);
  options.sort((a, b) => b[1] - a[1]);
  const [target, value] = options[Math.floor(random() * 5)];
  return value > 0 ? target : null;
}
