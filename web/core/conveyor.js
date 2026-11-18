// Живой фон стартового экрана: лента везёт карточки файлов в коробку FormatBox, из коробки они выходят уже
// в новом формате. Только расчёт (без рисования): где каждая карточка, какой у неё формат сейчас, когда
// пускать следующую. Рисует web/app/menu.js. Превращения на ленте - только настоящие (законы в
// tests/core/conveyor.test.js сверяют их с targetsFor и картинками в 3D).
import { targetsFor, kindOf } from './formats.js';
import { rng } from './rand.js';

// Пары «из чего - во что» с подписью набора (если превращение - это набор из «Готовых наборов»)
export const PAIRS = [
  { from: 'mov', to: 'mp4', note: 'phone' },
  { from: 'png', to: 'stl', note: 'litho' },
  { from: 'wav', to: 'mp3' },
  { from: 'heic', to: 'jpg' },
  { from: 'docx', to: 'pdf' },
  { from: 'mp4', to: 'gif' },
  { from: 'rar', to: 'zip' },
  { from: 'obj', to: 'stl' },
  { from: 'mp4', to: 'mp3', note: 'audioFromVideo' },
  { from: 'jpg', to: 'webp', note: 'web' },
  { from: 'flac', to: 'opus' },
  { from: 'md', to: 'pdf' },
  { from: 'mkv', to: 'mp4', note: 'discord10' },
  { from: 'png', to: 'ico', note: 'icon' },
  { from: '3mf', to: 'stl' },
  { from: '7z', to: 'zip' },
];

// Картинка превращается в 3D-модель через «В 3D из картинки» (литофания, рельеф, брелок...)
export const MESH_FROM_IMAGE = ['stl', '3mf', 'obj', 'ply', 'glb'];

export function realPair({ from, to }) {
  if (targetsFor(from).includes(to)) return true;
  return kindOf(from) === 'image' && MESH_FROM_IMAGE.includes(to);
}

// Размеры в долях ширины ленты: коробка в середине, карточка шириной CARD, промежуток не меньше GAP
export const BELT = { box: 0.5, boxHalf: 0.09, card: 0.07, gap: 0.05, speed: 0.045 };
// Узкий экран (телефон): лента та же по смыслу, но карточки крупнее относительно ширины
export const BELT_NARROW = { box: 0.5, boxHalf: 0.16, card: 0.17, gap: 0.07, speed: 0.07 };

export function createConveyor({ seed = 1, belt = BELT, fill = true } = {}) {
  const st = { t: 0, belt: { ...belt }, cards: [], nextId: 1, pair: 0, rnd: rng(seed), spawned: 0, delivered: 0 };
  st.pair = Math.floor(st.rnd() * PAIRS.length);
  // Сразу полная лента: карточки от левого края до правого (на первом кадре нет пустоты)
  if (fill) {
    for (let x = 1; x > -belt.card / 2; x -= belt.card + belt.gap + spacing(st)) spawn(st, x);
    st.cards.sort((a, b) => a.x - b.x);
  }
  return st;
}

function spacing(st) { return st.rnd() * st.belt.gap * 1.6; }

function spawn(st, x) {
  const p = PAIRS[st.pair % PAIRS.length];
  st.pair++;
  st.spawned++;
  st.cards.push({ id: st.nextId++, from: p.from, to: p.to, note: p.note || null, x, room: spacing(st) });
}

// Что видно: формат, вид (для цвета) и стадия: до коробки, внутри (не рисуется), после
export function cardView(st, c) {
  const { box, boxHalf, card } = st.belt;
  const left = c.x - card / 2;
  const right = c.x + card / 2;
  if (right > box - boxHalf && left < box + boxHalf) return { stage: 'box', ext: c.x < box ? c.from : c.to, kind: kindOf(c.x < box ? c.from : c.to) };
  if (c.x < box) return { stage: 'in', ext: c.from, kind: kindOf(c.from) };
  return { stage: 'out', ext: c.to, kind: kindOf(c.to) };
}

// Насколько карточка вошла в коробку (0 - снаружи, 1 - целиком внутри): для щели рисуется только видимая часть
export function hiddenShare(st, c) {
  const { box, boxHalf, card } = st.belt;
  const left = c.x - card / 2;
  const right = c.x + card / 2;
  const a = Math.max(left, box - boxHalf);
  const b = Math.min(right, box + boxHalf);
  return Math.max(0, Math.min(1, (b - a) / card));
}

export function step(st, dt) {
  const d = Math.max(0, Math.min(dt, 0.25));
  st.t += d;
  const { speed, card, gap } = st.belt;
  for (const c of st.cards) c.x += speed * d;
  const before = st.cards.length;
  st.cards = st.cards.filter((c) => c.x - card / 2 <= 1);
  st.delivered += before - st.cards.length;
  const first = st.cards[0];
  // новая карточка встаёт за левым краем, когда предыдущая отъехала от края на промежуток + случайный запас
  if (!first || first.x - card / 2 >= gap + first.room) {
    spawn(st, -card / 2);
    st.cards.sort((a, b) => a.x - b.x);
  }
  // свечение коробки: сколько карточек сейчас внутри (рисунок подсвечивает крышку)
  st.busy = st.cards.filter((c) => cardView(st, c).stage === 'box').length;
  return st;
}
