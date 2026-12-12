// Видеоредактор, этап 7в: стикеры и фигуры. Стикер - картинка «поверх» (PNG рисует окно), всё о нём - в имени
// файла: sticker-<вид>-<цвет>.png. Поэтому проект сохраняется как обычно, а при открытии окно рисует стикер заново
// (файл искать не нужно). Фигуры - многоугольники в квадрате 0..1 (кривые - ломаными), смайлы - символы шрифта.

export const SHAPES = ['rect', 'round', 'circle', 'star', 'heart', 'arrow', 'bubble', 'check', 'cross', 'burst'];
export const EMOJI = ['1f600', '1f602', '1f60e', '1f60d', '1f525', '2764', '1f44d', '2b50', '1f389', '1f4af', '2728', '1f3b5'];
export const STICKERS = [...SHAPES, ...EMOJI.map((c) => `e${c}`)];
export const isEmoji = (id) => /^e[0-9a-f]{4,5}$/.test(id) && EMOJI.includes(id.slice(1));
export const emojiChar = (id) => String.fromCodePoint(parseInt(id.slice(1), 16));
export const DEFAULT_COLOR = '#ffd60a';
const HEX = /^#[0-9a-f]{6}$/;

export function stickerName(id, color = DEFAULT_COLOR) {
  const c = HEX.test(String(color).toLowerCase()) ? String(color).toLowerCase() : DEFAULT_COLOR;
  return `sticker-${id}-${isEmoji(id) ? 'emoji' : c.slice(1)}.png`;
}
// Имя файла -> { id, color } или null (чужое имя)
export function parseSticker(name) {
  const m = /^sticker-([a-z0-9]+)-([0-9a-f]{6}|emoji)\.png$/.exec(String(name));
  if (!m || !STICKERS.includes(m[1])) return null;
  if (isEmoji(m[1]) !== (m[2] === 'emoji')) return null;
  return { id: m[1], color: m[2] === 'emoji' ? null : `#${m[2]}` };
}

const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
function roundRect(x0, y0, x1, y1, r, n = 6) {
  return [...arc(x1 - r, y0 + r, r, r, -Math.PI / 2, 0, n), ...arc(x1 - r, y1 - r, r, r, 0, Math.PI / 2, n),
    ...arc(x0 + r, y1 - r, r, r, Math.PI / 2, Math.PI, n), ...arc(x0 + r, y0 + r, r, r, Math.PI, Math.PI * 1.5, n)];
}
function starPts(n, ro, ri) {
  return Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / n; const r = i % 2 ? ri : ro; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; });
}
// Контур фигуры: массив точек [x, y] в квадрате 0..1 (по часовой стрелке на экране)
export function shapePoints(id) {
  switch (id) {
    case 'rect': return [[0.06, 0.18], [0.94, 0.18], [0.94, 0.82], [0.06, 0.82]];
    case 'round': return roundRect(0.06, 0.18, 0.94, 0.82, 0.14);
    case 'circle': return arc(0.5, 0.5, 0.44, 0.44, 0, Math.PI * 2, 48).slice(0, -1);
    case 'star': return starPts(5, 0.46, 0.19);
    case 'burst': return starPts(12, 0.46, 0.33);
    case 'heart': {
      // кардиоида-сердце: x = 16 sin^3 t, y = 13 cos t - 5 cos 2t - 2 cos 3t - cos 4t
      return Array.from({ length: 64 }, (_, i) => { const t = (i / 64) * Math.PI * 2; return [0.5 + (16 * Math.sin(t) ** 3) / 36, 0.47 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 36]; });
    }
    case 'arrow': return [[0.06, 0.38], [0.58, 0.38], [0.58, 0.18], [0.94, 0.5], [0.58, 0.82], [0.58, 0.62], [0.06, 0.62]];
    case 'bubble': {
      const r = roundRect(0.06, 0.12, 0.94, 0.7, 0.16);
      // хвостик снизу слева: разрез нижней стороны
      const k = r.findIndex(([x, y]) => y > 0.69 && x < 0.5);
      return [...r.slice(0, k), [0.42, 0.7], [0.24, 0.9], [0.28, 0.7], ...r.slice(k)];
    }
    case 'check': return [[0.08, 0.52], [0.2, 0.4], [0.4, 0.6], [0.8, 0.18], [0.92, 0.3], [0.4, 0.84]];
    case 'cross': {
      const a = 0.11;
      return [[0.5, 0.5 - a * 1.41], [0.83 - a, 0.09], [0.91, 0.17 + a], [0.5 + a * 1.41, 0.5], [0.91, 0.83 - a], [0.83 - a, 0.91], [0.5, 0.5 + a * 1.41], [0.17 + a, 0.91], [0.09, 0.83 - a], [0.5 - a * 1.41, 0.5], [0.09, 0.17 + a], [0.17 + a, 0.09]];
    }
    default: return [];
  }
}
// Площадь многоугольника (для законов)
export const area = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0)) / 2;
// Точка внутри многоугольника (чётность пересечений)
export function inside(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
