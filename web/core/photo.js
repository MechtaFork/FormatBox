// Фоторедактор (П-596, после видеоредактора): ядро без окна. Правка - простые данные (doc), каждая правка возвращает
// НОВЫЙ doc (отмена и повтор - как в видеоредакторе, без предела). Пиксели исходника в doc не лежат: doc - рецепт,
// renderPhoto(doc, src) собирает картинку {width, height, data RGBA}. Все места - в долях (0..1), поэтому тот же рецепт
// годится для пачки фото другого размера (пакетная обработка).
//
// Порядок сборки: поворот на 90° и отражения -> выпрямление (наклон до 45°, кадр без пустых углов) -> кадрирование ->
// ретушь (точечное восстановление) -> цвет (core/color.js: насыщенность, тон, набор, LUT) -> кривая -> шумодав ->
// резкость -> размытие фона по маске (core/image/background.js) -> виньетка -> зерно. Слои (текст, стикеры, фигуры,
// рисование) рисует окно поверх - здесь их поля, границы и место в кадре.
import { cleanColor, PRESETS, pixelFn, isPlainColor, cleanLuts, addLut as addLutColor } from './color.js';
import { vignetteFactor, grainAmp } from './effects.js';
import { STICKERS, DEFAULT_COLOR as STICKER_COLOR } from './stickers.js';
import { cleanStyle, FONTS } from './text.js';

export const ASPECTS = { free: null, orig: 'orig', '1:1': 1, '4:5': 4 / 5, '3:2': 3 / 2, '4:3': 4 / 3, '16:9': 16 / 9, '9:16': 9 / 16 };
export const STRAIGHTEN_MAX = 45;
export const CROP_MIN = 0.02;                   // кадр не уже 2 % стороны
export const FX = ['sharpen', 'denoise', 'blurBg', 'vignette', 'grain'];
export const LAYER_KINDS = ['text', 'sticker', 'shape', 'draw'];
export const SHAPES = ['rect', 'ellipse', 'line', 'arrow'];
export const HEAL_MAX = 200;
export const DRAW_MAX = 4000;                   // точек в одном штрихе
export const FORMATS = ['jpg', 'png', 'webp'];
export const LONG = ['orig', 'x2', 4096, 3840, 2560, 1920, 1280, 1080, 800];
export const UPSCALE_MAX = 8192;               // «Увеличить ×2» - не больше по длинной стороне
const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const r4 = (v) => Math.round(v * 10000) / 10000;
const r6 = (v) => Math.round(v * 1e6) / 1e6;          // рамка кадра - точнее: у узкой рамки 1e-4 - заметная доля

// ---------- рецепт ----------
export function newPhoto({ name = 'photo', width = 1, height = 1 } = {}) {
  return { v: 1, kind: 'photo-project', name: String(name), w: Math.max(1, Math.round(num(width, 1))), h: Math.max(1, Math.round(num(height, 1))), rot: 0, flipH: false, flipV: false, straighten: 0, aspect: 'free', crop: null, color: {}, filter: null, lut: null, luts: {}, curve: null, fx: {}, cutout: false, heal: [], layers: [], nextId: 1 };
}
// Размер после поворота на 90° (выпрямление размер не меняет - кадр тот же)
export const orientedSize = (d) => (d.rot % 180 ? [d.h, d.w] : [d.w, d.h]);
// Итоговый размер в точках (до уменьшения при экспорте)
export function outputSize(d) {
  const [W, H] = orientedSize(d);
  const c = d.crop || { x: 0, y: 0, w: 1, h: 1 };
  return [Math.max(1, Math.round(c.w * W)), Math.max(1, Math.round(c.h * H))];
}

// ---------- кадр ----------
// Самая большая рамка нужной пропорции по центру (в долях стороны) для картинки W x H
export function aspectRect(W, H, ratio) {
  if (!ratio) return { x: 0, y: 0, w: 1, h: 1 };
  let w = 1, h = (W / ratio) / H;
  if (h > 1) { h = 1; w = (H * ratio) / W; }
  return { x: r4((1 - w) / 2), y: r4((1 - h) / 2), w: r4(w), h: r4(h) };
}
const ratioOf = (d) => { const a = ASPECTS[d.aspect]; if (a === 'orig') return d.w / d.h; return a || null; };
// Рамка в границах, не меньше CROP_MIN; у пропорции - подгонка (ширина главная, не влезла - высота)
export function cleanCrop(d, c) {
  if (!c) return null;
  const [W, H] = orientedSize(d);
  let w = clamp(num(c.w, 1), CROP_MIN, 1), h = clamp(num(c.h, 1), CROP_MIN, 1);
  const ratio = ratioOf(d);
  if (ratio) {
    // ширина округляется ДО расчёта высоты: открытый из файла кадр чистится в тот же самый (без дрожи в 1e-4)
    w = r6(w);
    h = (w * W) / ratio / H;
    if (((w + 1e-6) * W) / ratio / H > 1) { h = 1; w = Math.floor(((H * ratio) / W) * 1e6) / 1e6; }      // во всю высоту (и когда до неё меньше шага округления)
    // не уже 2 %; у очень вытянутого фото пропорция важнее (рамка во всю ширину, высота - по пропорции)
    if (h < CROP_MIN) { h = CROP_MIN; w = (h * H * ratio) / W; if (w > 1) { w = 1; h = W / ratio / H; } }
  }
  const x = clamp(num(c.x, 0), 0, 1 - w), y = clamp(num(c.y, 0), 0, 1 - h);
  const out = { x: r6(x), y: r6(y), w: r6(w), h: r6(h) };
  return out.x === 0 && out.y === 0 && out.w === 1 && out.h === 1 ? null : out;
}
export const setCrop = (d, c) => ({ ...d, crop: cleanCrop(d, c) });
export function setAspect(d, aspect) {
  if (!(aspect in ASPECTS)) return d;
  const q = { ...d, aspect };
  const [W, H] = orientedSize(q);
  const r = ratioOf(q);
  return { ...q, crop: r ? cleanCrop(q, aspectRect(W, H, r)) : d.crop };
}
// Поворот на 90° по часовой (dir 1) или против (-1): рамка поворачивается вместе с картинкой, слои и ретушь тоже
export function rotate(d, dir = 1) {
  const cw = dir >= 0;
  const turn = (x, y) => (cw ? [1 - y, x] : [y, 1 - x]);
  const c = d.crop;
  let crop = null;
  if (c) {
    const [ax, ay] = turn(c.x, c.y), [bx, by] = turn(c.x + c.w, c.y + c.h);
    crop = { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
  }
  const pt = (o) => { const [x, y] = turn(o.x, o.y); return { ...o, x: r4(x), y: r4(y) }; };
  const q = { ...d, rot: (d.rot + (cw ? 90 : 270)) % 360, heal: d.heal.map(pt), layers: d.layers.map((l) => (l.kind === 'draw' ? { ...l, pts: l.pts.map(([x, y]) => turn(x, y).map(r4)) } : pt(l))) };
  // пропорция «как у фото» после поворота - та же рамка, остальные - перевёрнутая (4:3 -> 3:4 нет в списке: свободная)
  const aspect = d.aspect === 'free' || d.aspect === 'orig' ? d.aspect : ({ '16:9': '9:16', '9:16': '16:9' }[d.aspect] || (d.aspect === '1:1' ? '1:1' : 'free'));
  const q2 = { ...q, aspect };
  return { ...q2, crop: crop ? cleanCrop(q2, crop) : null };
}
export function flip(d, axis = 'h') {
  const h = axis === 'h';
  const m = (x, y) => (h ? [1 - x, y] : [x, 1 - y]);
  const c = d.crop;
  const crop = c ? { x: h ? 1 - c.x - c.w : c.x, y: h ? c.y : 1 - c.y - c.h, w: c.w, h: c.h } : null;
  const pt = (o) => { const [x, y] = m(o.x, o.y); return { ...o, x: r4(x), y: r4(y) }; };
  return { ...d, flipH: h ? !d.flipH : d.flipH, flipV: h ? d.flipV : !d.flipV, crop: crop ? cleanCrop(d, crop) : null, heal: d.heal.map(pt), layers: d.layers.map((l) => (l.kind === 'draw' ? { ...l, pts: l.pts.map(([x, y]) => m(x, y).map(r4)) } : pt(l))) };
}
export const setStraighten = (d, deg) => ({ ...d, straighten: Math.round(clamp(num(deg, 0), -STRAIGHTEN_MAX, STRAIGHTEN_MAX) * 10) / 10 || 0 });   // без -0
// Во сколько раз увеличить повёрнутую на deg картинку W x H, чтобы кадр W x H был без пустых углов
export function straightenScale(W, H, deg) {
  const a = Math.abs((deg * Math.PI) / 180), c = Math.cos(a), s = Math.sin(a);
  return Math.max((W * c + H * s) / W, (W * s + H * c) / H);
}

// ---------- цвет, кривая, эффекты ----------
export const setColor = (d, patch) => ({ ...d, color: cleanColor({ ...d.color, ...patch }) });
export const setFilter = (d, id, k = 100) => ({ ...d, filter: PRESETS[id] ? { id, k: clamp(Math.round(num(k, 100)), 0, 100) } : null });
export function addLut(d, name, text) {
  const r = addLutColor(d, name, text);
  return { doc: r.project, id: r.id };
}
export const setLut = (d, id, k = 100) => (id == null ? { ...d, lut: null } : d.luts[id] ? { ...d, lut: { id, k: clamp(Math.round(num(k, 100)), 0, 100) } } : d);
export const resetColor = (d) => ({ ...d, color: {}, filter: null, lut: null, curve: null });
// Кривая: точки [x, y] 0..255 по возрастанию x, концы - на краях; меньше двух точек или прямая - нет кривой
export function cleanCurve(pts) {
  if (!Array.isArray(pts)) return null;
  const m = new Map();
  for (const p of pts) if (Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])) m.set(clamp(Math.round(+p[0]), 0, 255), clamp(Math.round(+p[1]), 0, 255));
  const out = [...m.entries()].sort((a, b) => a[0] - b[0]).slice(0, 16);
  if (out.length < 2 || out.every(([x, y]) => x === y)) return null;
  return out;
}
export const setCurve = (d, pts) => ({ ...d, curve: cleanCurve(pts) });
// Таблица 256 по кривой: монотонная кубическая (Фрич-Карлсон) - без выбросов между точками; до первой и после
// последней точки - ровно их значение
export function curveTable(pts) {
  const t = new Uint8ClampedArray(256);
  if (!pts) { for (let i = 0; i < 256; i++) t[i] = i; return t; }
  const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const dl = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) dl.push((ys[i + 1] - ys[i]) / Math.max(1, xs[i + 1] - xs[i]));
  m[0] = dl[0]; m[n - 1] = dl[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dl[i - 1] * dl[i] <= 0 ? 0 : (dl[i - 1] + dl[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (dl[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / dl[i], b = m[i + 1] / dl[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * dl[i]; m[i + 1] = k * b * dl[i]; }
  }
  for (let x = 0; x < 256; x++) {
    if (x <= xs[0]) { t[x] = ys[0]; continue; }
    if (x >= xs[n - 1]) { t[x] = ys[n - 1]; continue; }
    let i = 0;
    while (xs[i + 1] < x) i++;
    const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h;
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
    t[x] = Math.round(h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]);
  }
  return t;
}
// Убрать фон: прозрачно там, где маска говорит «фон» (маску считает окно - core/image/background.js)
export const setCutout = (d, on) => ({ ...d, cutout: Boolean(on) });
export function setFx(d, id, k) {
  if (!FX.includes(id)) return d;
  const fx = { ...d.fx };
  const v = clamp(Math.round(num(k, 0)), 0, 100);
  if (v) fx[id] = v; else delete fx[id];
  return { ...d, fx };
}

// ---------- ретушь ----------
// Точка восстановления: место (доли кадра ПОСЛЕ поворота и отражений, до кадрирования) и радиус (доля короткой стороны)
export function addHeal(d, { x, y, r = 0.03 }) {
  if (d.heal.length >= HEAL_MAX) return d;
  return { ...d, heal: [...d.heal, { x: r4(clamp(num(x, 0.5), 0, 1)), y: r4(clamp(num(y, 0.5), 0, 1)), r: r4(clamp(num(r, 0.03), 0.003, 0.2)) }] };
}
export const clearHeal = (d) => ({ ...d, heal: [] });

// ---------- слои ----------
const TEXT_KEYS = ['bold', 'italic', 'align', 'outline', 'shadow', 'bg'];
const LAYER_DEFAULTS = {
  text: { text: 'Текст', font: 'sans', size: 0.08, color: '#ffffff', bold: true, italic: false, align: 'center', outline: { color: '#000000', w: 12 }, shadow: null, bg: null },
  sticker: { sticker: 'star', color: STICKER_COLOR, size: 0.25 },
  shape: { shape: 'rect', w: 0.3, h: 0.2, fill: null, stroke: '#ffffff', strokeW: 0.008 },
  draw: { pts: [], color: '#ff3b30', width: 0.01 },
};
function cleanLayer(kind, l) {
  const o = { id: l.id, kind, x: r4(clamp(num(l.x, 0.5), -0.5, 1.5)), y: r4(clamp(num(l.y, 0.5), -0.5, 1.5)), rot: Math.round(clamp(num(l.rot, 0), -180, 180)), opacity: r4(clamp(num(l.opacity, 1), 0, 1)) };
  const D = LAYER_DEFAULTS[kind];
  if (kind === 'text') {
    o.text = String(l.text ?? D.text).slice(0, 2000);
    o.font = FONTS.includes(l.font) ? l.font : D.font;
    o.size = r4(clamp(num(l.size, D.size), 0.01, 0.5));
    o.color = HEX.test(l.color || '') ? l.color.toLowerCase() : D.color;
    // стиль - через границы подписей видео (core/text.js); место x, y и анимации у слоя свои
    const st = cleanStyle({}, Object.fromEntries(TEXT_KEYS.filter((k) => k in l).map((k) => [k, l[k]])));
    for (const k of TEXT_KEYS) o[k] = st[k];
  } else if (kind === 'sticker') {
    o.sticker = STICKERS.includes(l.sticker) ? l.sticker : D.sticker;
    o.color = HEX.test(l.color || '') ? l.color.toLowerCase() : D.color;
    o.size = r4(clamp(num(l.size, D.size), 0.02, 2));
  } else if (kind === 'shape') {
    o.shape = SHAPES.includes(l.shape) ? l.shape : D.shape;
    o.w = r4(clamp(num(l.w, D.w), 0.005, 2)); o.h = r4(clamp(num(l.h, D.h), 0.005, 2));
    o.fill = HEX.test(l.fill || '') ? l.fill.toLowerCase() : null;
    o.stroke = HEX.test(l.stroke || '') ? l.stroke.toLowerCase() : null;
    o.strokeW = r4(clamp(num(l.strokeW, D.strokeW), 0, 0.1));
    if (!o.fill && !o.stroke) o.stroke = D.stroke;
  } else {
    o.pts = (Array.isArray(l.pts) ? l.pts : []).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).slice(0, DRAW_MAX).map(([x, y]) => [r4(clamp(+x, -0.5, 1.5)), r4(clamp(+y, -0.5, 1.5))]);
    o.color = HEX.test(l.color || '') ? l.color.toLowerCase() : D.color;
    o.width = r4(clamp(num(l.width, D.width), 0.001, 0.2));
  }
  return o;
}
export function addLayer(d, kind, props = {}) {
  if (!LAYER_KINDS.includes(kind)) return { doc: d, id: null };
  const id = d.nextId;
  const l = cleanLayer(kind, { ...LAYER_DEFAULTS[kind], ...props, id });
  if (kind === 'draw' && l.pts.length < 2) return { doc: d, id: null };
  return { doc: { ...d, nextId: id + 1, layers: [...d.layers, l] }, id };
}
export function updateLayer(d, id, patch) {
  const l = d.layers.find((x) => x.id === id);
  if (!l) return d;
  return { ...d, layers: d.layers.map((x) => (x.id === id ? cleanLayer(l.kind, { ...l, ...patch, id }) : x)) };
}
export const removeLayer = (d, id) => (d.layers.some((x) => x.id === id) ? { ...d, layers: d.layers.filter((x) => x.id !== id) } : d);
// Порядок слоёв: dir +1 - выше (позже рисуется), -1 - ниже
export function moveLayer(d, id, dir) {
  const i = d.layers.findIndex((x) => x.id === id);
  const j = i + (dir > 0 ? 1 : -1);
  if (i < 0 || j < 0 || j >= d.layers.length) return d;
  const layers = [...d.layers];
  [layers[i], layers[j]] = [layers[j], layers[i]];
  return { ...d, layers };
}

// ---------- файл рецепта ----------
export const savePhoto = (d) => JSON.stringify({ app: 'FormatBox', ...d });
export function loadPhoto(json) {
  let x;
  try { x = typeof json === 'string' ? JSON.parse(json) : json; } catch { throw new Error('bad-project'); }
  if (!x || x.kind !== 'photo-project' || x.v !== 1) throw new Error('bad-project');
  let d = newPhoto({ name: x.name, width: x.w, height: x.h });
  d = { ...d, rot: [0, 90, 180, 270].includes(x.rot) ? x.rot : 0, flipH: Boolean(x.flipH), flipV: Boolean(x.flipV), aspect: x.aspect in ASPECTS ? x.aspect : 'free' };
  d = setStraighten(d, x.straighten);
  d = setCrop(d, x.crop);
  d = { ...d, luts: cleanLuts(x.luts), color: cleanColor(x.color) };
  if (x.filter) d = setFilter(d, x.filter.id, x.filter.k);
  if (x.lut) d = setLut(d, x.lut.id, x.lut.k);
  d = setCurve(d, x.curve);
  for (const k of FX) d = setFx(d, k, x.fx && x.fx[k]);
  d = setCutout(d, x.cutout);
  for (const h of Array.isArray(x.heal) ? x.heal : []) d = addHeal(d, h);
  for (const l of Array.isArray(x.layers) ? x.layers : []) d = addLayer(d, l && l.kind, l || {}).doc;
  return d;
}
// Для пачки: тот же цвет, кривая, эффекты, поворот, выпрямление, кадр и слои - на фото другого размера; ретушь - нет
// (точки восстановления - про это фото)
export function recipeFor(d, { name, width, height }) {
  return { ...d, name: String(name), w: Math.max(1, Math.round(num(width, 1))), h: Math.max(1, Math.round(num(height, 1))), heal: [], crop: d.crop ? cleanCrop({ ...d, w: width, h: height }, d.crop) : null };
}

// ---------- пиксели ----------
const newImage = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
// Билинейная выборка (x, y в точках, центр точки - +0,5); вне картинки - ближайший край
function sample(img, x, y, out, o) {
  const W = img.width, H = img.height, s = img.data;
  const fx = clamp(x - 0.5, 0, W - 1), fy = clamp(y - 0.5, 0, H - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
  const ax = fx - x0, ay = fy - y0;
  for (let c = 0; c < 4; c++) {
    const a = s[(y0 * W + x0) * 4 + c] * (1 - ax) + s[(y0 * W + x1) * 4 + c] * ax;
    const b = s[(y1 * W + x0) * 4 + c] * (1 - ax) + s[(y1 * W + x1) * 4 + c] * ax;
    out[o + c] = a * (1 - ay) + b * ay;
  }
}
// Поворот на 90° и отражения - без потерь (перестановка точек)
export function orient(img, d) {
  const [W, H] = d.rot % 180 ? [img.height, img.width] : [img.width, img.height];
  const out = newImage(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let ox = d.flipH ? W - 1 - x : x, oy = d.flipV ? H - 1 - y : y;
      let sx, sy;
      if (d.rot === 90) { sx = oy; sy = img.height - 1 - ox; } else if (d.rot === 180) { sx = img.width - 1 - ox; sy = img.height - 1 - oy; } else if (d.rot === 270) { sx = img.width - 1 - oy; sy = ox; } else { sx = ox; sy = oy; }
      const i = (y * W + x) * 4, j = (sy * img.width + sx) * 4;
      out.data[i] = img.data[j]; out.data[i + 1] = img.data[j + 1]; out.data[i + 2] = img.data[j + 2]; out.data[i + 3] = img.data[j + 3];
    }
  }
  return out;
}
// Выпрямление и кадр одним проходом: точка итога -> точка повёрнутой и увеличенной (без пустых углов) картинки
function straightenCrop(img, d) {
  const W = img.width, H = img.height;
  const c = d.crop || { x: 0, y: 0, w: 1, h: 1 };
  const ow = Math.max(1, Math.round(c.w * W)), oh = Math.max(1, Math.round(c.h * H));
  if (!d.straighten && !d.crop) return img;
  const out = newImage(ow, oh);
  const a = (-d.straighten * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const k = 1 / straightenScale(W, H, d.straighten);
  const cx = W / 2, cy = H / 2;
  const px = new Float64Array(4);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const fx = c.x * W + x + 0.5 - cx, fy = c.y * H + y + 0.5 - cy;
      const sx = (fx * ca - fy * sa) * k + cx, sy = (fx * sa + fy * ca) * k + cy;
      const i = (y * ow + x) * 4;
      if (!d.straighten) { const j = (Math.floor(sy) * W + Math.floor(sx)) * 4; for (let q = 0; q < 4; q++) out.data[i + q] = img.data[j + q]; continue; }
      sample(img, sx, sy, px, 0);
      for (let q = 0; q < 4; q++) out.data[i + q] = px[q];
    }
  }
  return out;
}
// Точка итога (доли кадра итога u, v) -> место в повёрнутой картинке до выпрямления и кадра (доли) - туда кладётся ретушь
export function toSource(d, u, v) {
  const [W, H] = orientedSize(d);
  const c = d.crop || { x: 0, y: 0, w: 1, h: 1 };
  const a = (-d.straighten * Math.PI) / 180, k = 1 / straightenScale(W, H, d.straighten);
  const fx = (c.x + u * c.w) * W - W / 2, fy = (c.y + v * c.h) * H - H / 2;
  return [((fx * Math.cos(a) - fy * Math.sin(a)) * k + W / 2) / W, ((fx * Math.sin(a) + fy * Math.cos(a)) * k + H / 2) / H];
}
// Точечное восстановление: круг заполняется от края внутрь (диффузия - каждая точка = среднее соседей), край не меняется
export function healSpot(img, cx, cy, r) {
  const W = img.width, H = img.height, s = img.data;
  const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(W - 1, Math.ceil(cx + r + 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(H - 1, Math.ceil(cy + r + 1));
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const inside = new Uint8Array(bw * bh);
  const buf = new Float32Array(bw * bh * 3);
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = (y - y0) * bw + (x - x0);
    inside[k] = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r ? 1 : 0;
    n += inside[k];
    for (let c = 0; c < 3; c++) buf[k * 3 + c] = s[(y * W + x) * 4 + c];
  }
  if (!n) return;
  // начало - среднее края круга (диффузия сходится быстрее)
  const ring = [0, 0, 0];
  let rn = 0;
  for (let k = 0; k < bw * bh; k++) {
    if (inside[k]) continue;
    const x = k % bw, y = (k / bw) | 0;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside[(y + dy) * bw + x + dx] && x + dx >= 0 && x + dx < bw && y + dy >= 0 && y + dy < bh)) { for (let c = 0; c < 3; c++) ring[c] += buf[k * 3 + c]; rn++; }
  }
  if (rn) for (let k = 0; k < bw * bh; k++) if (inside[k]) for (let c = 0; c < 3; c++) buf[k * 3 + c] = ring[c] / rn;
  const iters = Math.min(400, Math.ceil(r * 3) + 20);
  for (let it = 0; it < iters; it++) {
    for (let k = 0; k < bw * bh; k++) {
      if (!inside[k]) continue;
      const x = k % bw, y = (k / bw) | 0;
      for (let c = 0; c < 3; c++) {
        let sum = 0, m = 0;
        if (x > 0) { sum += buf[(k - 1) * 3 + c]; m++; }
        if (x < bw - 1) { sum += buf[(k + 1) * 3 + c]; m++; }
        if (y > 0) { sum += buf[(k - bw) * 3 + c]; m++; }
        if (y < bh - 1) { sum += buf[(k + bw) * 3 + c]; m++; }
        buf[k * 3 + c] = sum / m;
      }
    }
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = (y - y0) * bw + (x - x0);
    if (inside[k]) for (let c = 0; c < 3; c++) s[(y * W + x) * 4 + c] = Math.round(buf[k * 3 + c]);
  }
}
// Размытие (быстрое гауссово - 3 прохода коробкой) копии картинки; радиус в точках
export function blurImage(img, radius) {
  const W = img.width, H = img.height;
  const out = { width: W, height: H, data: new Uint8ClampedArray(img.data) };
  const r = Math.max(0, Math.round(radius));
  if (!r) return out;
  const a = Float32Array.from(img.data), b = new Float32Array(a.length);
  const pass = (src, dst, horiz) => {
    const len = horiz ? W : H, lines = horiz ? H : W;
    for (let l = 0; l < lines; l++) {
      const at = (i, c) => { const q = clamp(i, 0, len - 1); return (horiz ? l * W + q : q * W + l) * 4 + c; };
      for (let c = 0; c < 4; c++) {
        let acc = 0;
        for (let i = -r; i <= r; i++) acc += src[at(i, c)];
        for (let i = 0; i < len; i++) {
          dst[at(i, c)] = acc / (2 * r + 1);
          acc += src[at(i + r + 1, c)] - src[at(i - r, c)];
        }
      }
    }
  };
  for (let k = 0; k < 3; k++) { pass(a, b, true); pass(b, a, false); }
  out.data.set(a);
  return out;
}
// Резкость (нерезкая маска): x + k*(x - размытое); шумодав - смесь с размытым, но только там, где соседи похожи (края целы)
function sharpen(img, k) {
  const b = blurImage(img, Math.max(1, Math.round(Math.min(img.width, img.height) / 400)));
  const amt = (k / 100) * 1.5;
  for (let i = 0; i < img.data.length; i += 4) for (let c = 0; c < 3; c++) img.data[i + c] = img.data[i + c] + amt * (img.data[i + c] - b.data[i + c]);
}
function denoise(img, k) {
  const b = blurImage(img, Math.max(1, Math.round(Math.min(img.width, img.height) / 300)));
  const t = 6 + (k / 100) * 40;                 // разница больше - это край, не шум
  for (let i = 0; i < img.data.length; i += 4) {
    let dmax = 0;
    for (let c = 0; c < 3; c++) dmax = Math.max(dmax, Math.abs(img.data[i + c] - b.data[i + c]));
    const w = (k / 100) * Math.max(0, 1 - dmax / t);
    for (let c = 0; c < 3; c++) img.data[i + c] = img.data[i + c] * (1 - w) + b.data[i + c] * w;
  }
}
// Псевдослучайное число по месту (зерно одинаковое в просмотре и экспорте)
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Собрать картинку по рецепту; mask (если есть) - Uint8Array 0..255 «где передний план» размера итога (размытие фона)
export function renderPhoto(d, src, { mask } = {}) {
  let img = d.rot || d.flipH || d.flipV ? orient(src, d) : { width: src.width, height: src.height, data: new Uint8ClampedArray(src.data) };
  const [W, H] = [img.width, img.height];
  // ретушь - до выпрямления и кадра (точки в долях повёрнутой картинки)
  for (const h of d.heal) healSpot(img, h.x * W, h.y * H, h.r * Math.min(W, H));
  img = straightenCrop(img, d);
  if (img.data === src.data) img = { ...img, data: new Uint8ClampedArray(img.data) };
  const data = img.data;
  if (!isPlainColor(d, d)) {
    const fn = pixelFn(d, d);
    for (let i = 0; i < data.length; i += 4) { const [r, g, b] = fn(data[i], data[i + 1], data[i + 2]); data[i] = r; data[i + 1] = g; data[i + 2] = b; }
  }
  if (d.curve) { const t = curveTable(d.curve); for (let i = 0; i < data.length; i += 4) { data[i] = t[data[i]]; data[i + 1] = t[data[i + 1]]; data[i + 2] = t[data[i + 2]]; } }
  const fx = d.fx;
  if (fx.denoise) denoise(img, fx.denoise);
  if (fx.sharpen) sharpen(img, fx.sharpen);
  if (fx.blurBg && mask && mask.length === img.width * img.height) {
    const b = blurImage(img, (fx.blurBg / 100) * Math.min(img.width, img.height) / 40);
    for (let p = 0, i = 0; p < mask.length; p++, i += 4) { const w = mask[p] / 255; for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * w + b.data[i + c] * (1 - w); }
  }
  if (d.cutout && mask && mask.length === img.width * img.height) for (let p = 0; p < mask.length; p++) data[p * 4 + 3] = Math.min(data[p * 4 + 3], mask[p]);
  if (fx.vignette) {
    const ow = img.width, oh = img.height, hd = Math.hypot(ow / 2, oh / 2);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const f = vignetteFactor(fx.vignette, Math.hypot(x + 0.5 - ow / 2, y + 0.5 - oh / 2) / hd), i = (y * ow + x) * 4;
      data[i] *= f; data[i + 1] *= f; data[i + 2] *= f;
    }
  }
  if (fx.grain) {
    const a = grainAmp(fx.grain);
    for (let y = 0, i = 0; y < img.height; y++) for (let x = 0; x < img.width; x++, i += 4) { const v = (hash(x, y) * 2 - 1) * a; data[i] += v; data[i + 1] += v; data[i + 2] += v; }
  }
  return img;
}

// Размер при экспорте: длинная сторона не больше long (или как есть), не больше исходного
export function exportSize([w, h], long) {
  if (long === 'x2') { const k = Math.min(2, UPSCALE_MAX / Math.max(w, h)); return k <= 1 ? [w, h] : [Math.round(w * k), Math.round(h * k)]; }
  if (long === 'orig' || !(+long > 0) || Math.max(w, h) <= +long) return [w, h];
  const k = +long / Math.max(w, h);
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}
// Имя готового: «имя-photo.jpg»
export const exportName = (name, fmt) => `${String(name || 'photo').replace(/\.[a-z0-9]{1,5}$/i, '') || 'photo'}-photo.${fmt}`;
// Место слоя в итоговом кадре (точки): центр и размер по короткой/длинной стороне
export function layerBox(l, W, H) {
  const m = Math.min(W, H);
  if (l.kind === 'sticker') return { cx: l.x * W, cy: l.y * H, w: l.size * m, h: l.size * m };
  if (l.kind === 'shape') return { cx: l.x * W, cy: l.y * H, w: l.w * W, h: l.h * H };
  if (l.kind === 'text') return { cx: l.x * W, cy: l.y * H, w: 0, h: l.size * H };
  const xs = l.pts.map((p) => p[0] * W), ys = l.pts.map((p) => p[1] * H);
  const ax = Math.min(...xs), bx = Math.max(...xs), ay = Math.min(...ys), by = Math.max(...ys);
  return { cx: (ax + bx) / 2, cy: (ay + by) / 2, w: bx - ax, h: by - ay };
}
