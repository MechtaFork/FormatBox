// Рабочее место редакторов (П-705, Алексей 12.12: «фоторедактор и видеоредактор выглядят, будто дополнение к проекту»;
// планка: «полноценный видео- и фоторедактор»). Видеоредактор во всё окно, как монтажные программы: сверху просмотр
// и свойства, снизу дорожки; граница между ними тянется мышью и стрелками. Фоторедактор: масштаб и сдвиг просмотра.
// Здесь только счёт, без DOM.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

export const TOP_MIN = 220;      // просмотр не ниже 220 px: кадр, время и кнопки видны всегда
export const TL_MIN = 150;       // дорожки не ниже 150 px: шкала, одна дорожка и полоса прокрутки
export const TL_SHARE = 0.4;     // по умолчанию дорожки - 40 % высоты рабочего места
export const KEY_STEP = 24;      // шаг стрелки по границе, px (Shift - втрое)

/**
 * Пределы высоты дорожек при высоте рабочего места total (без панели кнопок): [lo, hi], целые px. Места мало на обоих -
 * дорожки получают своё TL_MIN, просмотр - остаток (lo = hi).
 */
export function tlRange(total) {
  const t = Math.max(0, num(total) || 0);
  const hi = Math.floor(Math.max(TL_MIN, t - TOP_MIN));   // целые px: округление не выводит за предел
  return [Math.min(TL_MIN, hi), hi];
}

/** Высота дорожек по умолчанию для рабочего места total. */
export const tlDefault = (total) => { const [lo, hi] = tlRange(total); return Math.round(clamp((num(total) || 0) * TL_SHARE, lo, hi)); };

/**
 * Высота дорожек из сохранённой настройки: доля (0..1] высоты рабочего места. Мусор, NaN, 0 и отрицательное -
 * высота по умолчанию; всё - в пределах tlRange.
 */
export function tlFromStored(stored, total) {
  const s = num(typeof stored === 'string' && stored.trim() !== '' ? +stored : stored);
  if (!(s > 0 && s <= 1)) return tlDefault(total);
  const [lo, hi] = tlRange(total);
  return Math.round(clamp(s * (num(total) || 0), lo, hi));
}

/** Доля для сохранения: высота дорожек tl при рабочем месте total, (0..1], 4 знака. */
export const tlToStored = (tl, total) => { const t = num(total); return t > 0 ? Math.round(clamp(num(tl) / t, 0.0001, 1) * 1e4) / 1e4 : TL_SHARE; };

/** Границу потянули на dy px (вниз - положительно): дорожки ниже на dy. Начало h0, всё в пределах. */
export const tlDrag = (h0, dy, total) => { const [lo, hi] = tlRange(total); return Math.round(clamp((num(h0) || 0) - (num(dy) || 0), lo, hi)); };

/**
 * Клавиша на границе: ArrowUp - дорожки выше на KEY_STEP (Shift - втрое), ArrowDown - ниже, Home - самые высокие,
 * End - самые низкие, Enter - по умолчанию. Другая клавиша - null (не наша).
 */
export function tlKey(h, key, total, shift = false) {
  const [lo, hi] = tlRange(total), step = KEY_STEP * (shift ? 3 : 1);
  switch (key) {
    case 'ArrowUp': return Math.round(clamp(h + step, lo, hi));
    case 'ArrowDown': return Math.round(clamp(h - step, lo, hi));
    case 'Home': return hi;
    case 'End': return lo;
    case 'Enter': return tlDefault(total);
    default: return null;
  }
}

// ---------- масштаб просмотра фоторедактора ----------
export const ZOOM_MIN = 0.1;     // от вписанного: 10 % ... 32x
export const ZOOM_MAX = 32;
export const ZOOM_STEP = 1.25;

/**
 * Вид картинки iw x ih на холсте cw x ch: вписать (z = 1) и умножить на z, сдвиг pan [px, px] от середины.
 * Сдвиг ограничен: картинка шире холста - её край не отходит от края холста (пустых полос нет); уже - стоит по середине. Возвращает { x, y, w, h, k, pan, fit }.
 */
export function photoView(cw, ch, iw, ih, z = 1, pan = [0, 0]) {
  const fit = Math.min(cw / iw, ch / ih);
  const zz = clamp(num(z) || 1, ZOOM_MIN, ZOOM_MAX);
  const k = fit * zz, w = iw * k, h = ih * k;
  const lim = (img, box) => Math.max(0, (img - box) / 2);
  const px = clamp(num(pan?.[0]) || 0, -lim(w, cw), lim(w, cw)), py = clamp(num(pan?.[1]) || 0, -lim(h, ch), lim(h, ch));
  return { x: (cw - w) / 2 + px, y: (ch - h) / 2 + py, w, h, k, pan: [px, py], fit, z: zz };
}

/**
 * Масштаб в f раз вокруг точки (ax, ay) холста: точка картинки под курсором остаётся под курсором (пока сдвиг не упёрся
 * в предел). Возвращает { z, pan }.
 */
export function zoomAround(cw, ch, iw, ih, z, pan, f, ax, ay) {
  const v0 = photoView(cw, ch, iw, ih, z, pan);
  const z1 = clamp(v0.z * f, ZOOM_MIN, ZOOM_MAX);
  const u = (ax - v0.x) / v0.w, v = (ay - v0.y) / v0.h;          // доля картинки под курсором
  const k1 = v0.fit * z1, w1 = iw * k1, h1 = ih * k1;
  const p = [ax - u * w1 - (cw - w1) / 2, ay - v * h1 - (ch - h1) / 2];
  const v1 = photoView(cw, ch, iw, ih, z1, p);
  return { z: v1.z, pan: v1.pan };
}

/** Масштаб «пиксель в пиксель» (100 %) в долях вписанного. */
export const zoomActual = (cw, ch, iw, ih) => clamp(1 / Math.min(cw / iw, ch / ih), ZOOM_MIN, ZOOM_MAX);

/** Подпись масштаба: проценты от настоящего размера картинки (вписано в 400 px картинку 800 px - «50 %»). */
export const zoomLabel = (k) => `${Math.max(1, Math.round((num(k) || 0) * 100))} %`;
