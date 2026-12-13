// Видеоредактор, этап 6: текст. Ядро без окна: поля подписи (стиль, обводка, тень, подложка, место, выравнивание),
// шаблоны и анимации появления / исчезновения. Рисует подпись окно (web/app/editor.js drawCaption - одна функция и
// для просмотра, и для PNG экспорта), анимацию считает animAt здесь - и для просмотра, и для плана ffmpeg
// (core/editplan.js: fade по альфе, сдвиг выражением overlay, размер - perspective).
import { ease, pwlExpr } from './keys.js';

export const FONTS = ['sans', 'serif', 'mono', 'round', 'condensed', 'impact', 'script', 'hand'];
export const ALIGNS = ['left', 'center', 'right'];
export const ANIM_IN = ['fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'pop', 'zoom'];
export const ANIM_OUT = ANIM_IN;
export const ANIM_D = 0.5;              // длина анимации по умолчанию, с
export const STEPS = 12;                // сдвиг в плане ffmpeg - ломаная из стольких отрезков
const HEX = /^#[0-9a-f]{6}$/i;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d) => (Number.isFinite(+v) ? +v : d);

export const TEXT_STYLE = { bold: true, italic: false, align: 'center', x: 0.5, outline: { color: '#000000', w: 12 }, shadow: null, bg: null, anim: { in: null, out: null } };

// Шаблоны (как в CapCut): готовые сочетания шрифта, цвета, обводки, тени и подложки
export const TEMPLATES = {
  title: { font: 'impact', size: 96, color: '#ffffff', bold: true, italic: false, outline: { color: '#000000', w: 8 }, shadow: { color: '#000000', blur: 18, dx: 0, dy: 6 }, bg: null },
  subtitle: { font: 'sans', size: 44, color: '#ffffff', bold: true, italic: false, outline: null, shadow: null, bg: { color: '#000000', alpha: 60, pad: 30, radius: 20 } },
  neon: { font: 'round', size: 72, color: '#b8f7ff', bold: true, italic: false, outline: null, shadow: { color: '#00e5ff', blur: 36, dx: 0, dy: 0 }, bg: null },
  comic: { font: 'hand', size: 72, color: '#ffd60a', bold: true, italic: false, outline: { color: '#111111', w: 22 }, shadow: { color: '#111111', blur: 0, dx: 6, dy: 6 }, bg: null },
  minimal: { font: 'sans', size: 40, color: '#ffffff', bold: false, italic: false, outline: null, shadow: { color: '#000000', blur: 12, dx: 0, dy: 2 }, bg: null },
  quote: { font: 'serif', size: 56, color: '#fff4dc', bold: false, italic: true, outline: null, shadow: { color: '#000000', blur: 16, dx: 0, dy: 3 }, bg: null },
  tag: { font: 'condensed', size: 40, color: '#111111', bold: true, italic: false, outline: null, shadow: null, bg: { color: '#ffd60a', alpha: 100, pad: 24, radius: 10 } },
  cinema: { font: 'serif', size: 52, color: '#f2f2f2', bold: false, italic: false, outline: null, shadow: null, bg: { color: '#000000', alpha: 35, pad: 18, radius: 0 } },
};

// ---------- поля ----------
// Стиль подписи из правки или файла: всё в границах; чего нет - по умолчанию (подписи до 12.12 открываются как были)
export function cleanStyle(x, patch = {}) {
  const f = { ...TEXT_STYLE, ...pick(x) };
  const n = { ...f };
  if ('bold' in patch) n.bold = Boolean(patch.bold);
  if ('italic' in patch) n.italic = Boolean(patch.italic);
  if ('align' in patch) n.align = ALIGNS.includes(patch.align) ? patch.align : 'center';
  if ('x' in patch) n.x = clamp(num(patch.x, f.x), 0, 1);
  if ('y' in patch) n.y = patch.y == null ? undefined : clamp(num(patch.y, 0.5), 0, 1);
  if ('outline' in patch) n.outline = patch.outline && HEX.test(patch.outline.color || '') ? { color: patch.outline.color.toLowerCase(), w: clamp(Math.round(num(patch.outline.w, 12)), 0, 40) } : null;
  if ('shadow' in patch) {
    const s = patch.shadow;
    n.shadow = s && HEX.test(s.color || '') ? { color: s.color.toLowerCase(), blur: clamp(Math.round(num(s.blur, 12)), 0, 60), dx: clamp(Math.round(num(s.dx, 0)), -40, 40), dy: clamp(Math.round(num(s.dy, 4)), -40, 40) } : null;
  }
  if ('bg' in patch) {
    const b = patch.bg;
    n.bg = b && HEX.test(b.color || '') ? { color: b.color.toLowerCase(), alpha: clamp(Math.round(num(b.alpha, 60)), 0, 100), pad: clamp(Math.round(num(b.pad, 24)), 0, 120), radius: clamp(Math.round(num(b.radius, 12)), 0, 80) } : null;
  }
  if ('anim' in patch) {
    const a = patch.anim || {};
    const one = (v, list) => (v && list.includes(v.type) ? { type: v.type, d: clamp(Math.round(num(v.d, ANIM_D) * 100) / 100, 0.1, 5) } : null);
    n.anim = { in: 'in' in a ? one(a.in, ANIM_IN) : f.anim.in, out: 'out' in a ? one(a.out, ANIM_OUT) : f.anim.out };
  }
  if (n.y === undefined) delete n.y;
  return n;
}
const KEYS = [...Object.keys(TEXT_STYLE), 'y'];
const pick = (x) => { const o = {}; for (const k of KEYS) if (x && k in x && x[k] !== undefined) o[k] = x[k]; return o; };
export const style = (x) => ({ ...TEXT_STYLE, ...pick(x) });

// ---------- анимация ----------
// Длины появления и исчезновения: вместе не дольше подписи
export function animSpans(x) {
  const s = style(x);
  const D = Math.max(0, x.end - x.start);
  let din = s.anim.in ? s.anim.in.d : 0, dout = s.anim.out ? s.anim.out.d : 0;
  if (din + dout > D) { const k = D / (din + dout); din *= k; dout *= k; }
  return { din, dout };
}
const SLIDE = { slideUp: [0, 0.15], slideDown: [0, -0.15], slideLeft: [0.2, 0], slideRight: [-0.2, 0] };
const SCALE0 = { pop: 0.6, zoom: 1.6 };
// Вид в момент t (секунды шкалы): прозрачность 0..1, сдвиг dx, dy (доли кадра), размер вокруг центра подписи
export function animAt(x, t) {
  const s = style(x);
  const { din, dout } = animSpans(x);
  let alpha = 1, dx = 0, dy = 0, scale = 1;
  const apply = (type, k) => {               // k: 0 - совсем «не здесь», 1 - на месте
    alpha *= k;
    const e = ease('out', k);
    if (SLIDE[type]) { dx += SLIDE[type][0] * (1 - e); dy += SLIDE[type][1] * (1 - e); }
    if (SCALE0[type]) scale *= SCALE0[type] + (1 - SCALE0[type]) * e;
  };
  const u = t - x.start, v = x.end - t;
  if (s.anim.in && din > 0 && u < din) apply(s.anim.in.type, clamp(u / din, 0, 1));
  if (s.anim.out && dout > 0 && v < dout) {
    // исходящая: сдвиг в другую сторону (уезжает туда, откуда въехала бы обратная)
    const type = s.anim.out.type;
    const k = clamp(v / dout, 0, 1);
    alpha *= k;
    const e = ease('out', k);
    if (SLIDE[type]) { dx -= SLIDE[type][0] * (1 - e); dy -= SLIDE[type][1] * (1 - e); }
    if (SCALE0[type]) scale *= SCALE0[type] + (1 - SCALE0[type]) * e;
  }
  return { alpha, dx, dy, scale };
}
export const isAnimated = (x) => Boolean(style(x).anim.in || style(x).anim.out);
export const needsScale = (x) => { const a = style(x).anim; return Boolean((a.in && SCALE0[a.in.type]) || (a.out && SCALE0[a.out.type])); };
export const needsSlide = (x) => { const a = style(x).anim; return Boolean((a.in && SLIDE[a.in.type]) || (a.out && SLIDE[a.out.type])); };

// Центр блока подписи в кадре W x H (для размера вокруг центра): высота строки 1,2 размера, как рисует окно
export function textCenter(x, W, H) {
  const s = style(x);
  const px = x.size * (H / 720);
  const lh = px * 1.2;
  const blockH = lh * String(x.text).split('\n').length;
  const cy = s.y != null ? s.y * H : x.pos === 'top' ? H * 0.08 + blockH / 2 : x.pos === 'center' ? H / 2 : H * 0.92 - blockH / 2;
  return { cx: s.x * W, cy };
}

// Ломаная [[t, v]] свойства анимации (dx, dy, scale) по времени шкалы: изломы на краях появления и исчезновения,
// плавные куски - STEPS отрезков; для выражений ffmpeg
export function animCurve(x, prop) {
  const { din, dout } = animSpans(x);
  const pts = [];
  const add = (a, b) => { for (let j = 0; j <= STEPS; j++) { const t = a + ((b - a) * j) / STEPS; pts.push([t, animAt(x, t)[prop]]); } };
  if (din > 0) add(x.start, x.start + din);
  else pts.push([x.start, animAt(x, x.start)[prop]]);
  if (dout > 0) add(x.end - dout, x.end);
  else pts.push([x.end, animAt(x, x.end)[prop]]);
  const out = [];
  for (const p of pts) if (!out.length || p[0] > out[out.length - 1][0] + 1e-9) out.push(p);
  return out.every((p) => p[1] === out[0][1]) ? [[0, out[0][1]]] : out;
}
export const animExpr = (x, prop, tv = 't') => pwlExpr(animCurve(x, prop), tv);
