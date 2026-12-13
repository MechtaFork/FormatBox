// Видеоредактор, этап 9: холст - виды кадра 16:9, 9:16, 1:1, 4:5, 21:9 и свой размер; фон там, где клип не закрывает
// кадр (вертикальное видео в 16:9 и наоборот): чёрный, цвет, размытый сам клип, картинка. Поле проекта bg = { kind,
// color, blur, name, src } (чёрного - поля нет). Просмотр и план ffmpeg берут числа отсюда.

export const ASPECTS = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1080, 1080], '4:5': [1080, 1350], '21:9': [1680, 720] };
export const SIZE_MIN = 256, SIZE_MAX = 4096;
export const BG_KINDS = ['black', 'color', 'blur', 'image'];
export const BG_COLOR = '#1e1e2e';
const HEX = /^#[0-9a-f]{6}$/;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const even = (v) => Math.round(v / 2) * 2;

export function cleanSize(s) {
  if (!Array.isArray(s)) return null;
  const [w, h] = s.map(Number);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return null;
  return [clamp(even(w), SIZE_MIN, SIZE_MAX), clamp(even(h), SIZE_MIN, SIZE_MAX)];
}
// Размер кадра проекта в точках
export function frameSize(p) {
  if (p.aspect === 'custom') return cleanSize(p.size) || ASPECTS['16:9'];
  return ASPECTS[p.aspect] || ASPECTS['16:9'];
}
export const isAspect = (a) => a === 'custom' || Object.hasOwn(ASPECTS, a);

export function cleanBg(b) {
  if (!b || typeof b !== 'object' || !BG_KINDS.includes(b.kind) || b.kind === 'black') return null;
  if (b.kind === 'color') return { kind: 'color', color: HEX.test(String(b.color).toLowerCase()) ? String(b.color).toLowerCase() : BG_COLOR };
  if (b.kind === 'blur') { const k = Math.round(+b.blur); return { kind: 'blur', blur: Number.isFinite(k) ? clamp(k, 1, 100) : 50 }; }
  const name = String(b.name || '');
  if (!name) return null;
  return { kind: 'image', name, src: b.src ?? null };
}
export const bgOf = (p) => cleanBg(p.bg);
// Сигма размытия фона для кадра высотой H
export const bgSigma = (k, H) => Math.max(1, (k / 100) * (H / 18));
// Прямоугольник «покрыть кадр» для картинки iw x ih (центр, обрезка лишнего)
export function coverRect(iw, ih, W, H) {
  const k = Math.max(W / iw, H / ih);
  return { x: (W - iw * k) / 2, y: (H - ih * k) / 2, w: iw * k, h: ih * k };
}

// Правки (новый проект)
export function setAspect(p, aspect, size) {
  if (!isAspect(aspect)) return p;
  if (aspect !== 'custom') { const { size: _s, ...rest } = p; return { ...rest, aspect }; }
  const s = cleanSize(size || p.size || frameSize(p));
  return s ? { ...p, aspect, size: s } : p;
}
export function setBg(p, bg) {
  const b = cleanBg(bg);
  if (!b) { const { bg: _b, ...rest } = p; return rest; }
  return { ...p, bg: b };
}
