// Полоса прокрутки дорожек видеоредактора (П-705, Алексей 12.12: «элемент, чтобы листать дорожки ... выглядит не очень»).
// Своя полоса под дорожками, как в монтажных программах: ползунок - видимая часть шкалы; тянуть ползунок - листать,
// щелчок мимо - перейти туда, тянуть края ползунка - приблизить или отдалить (второй край стоит на месте).
// Здесь только счёт, без DOM: размеры приходят числами (px полосы и прокрутки, секунды шкалы).

export const MIN_THUMB = 28;   // ползунок не уже 28 px: его всегда можно взять мышью и пальцем

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Ползунок по прокрутке: { left, width } в px полосы шириной bar. Всё видно (scrollWidth <= clientWidth + 1) -
 * ползунок во всю полосу, full = true. Ползунок не выходит за полосу и не уже MIN_THUMB (если полоса шире).
 */
export function thumbOf({ scrollLeft, scrollWidth, clientWidth, bar }) {
  const b = Math.max(0, bar);
  // лишний пиксель от округления ширины - ещё «всё видно»
  if (!(scrollWidth - clientWidth > 1) || b <= 0) return { left: 0, width: b, full: true };
  const width = clamp((clientWidth / scrollWidth) * b, Math.min(MIN_THUMB, b), b);
  const room = b - width, maxScroll = scrollWidth - clientWidth;
  const left = room * clamp(scrollLeft / maxScroll, 0, 1);
  return { left, width, full: false };
}

/** Прокрутка, при которой ползунок стоит левым краем в x (px полосы). Обратная к thumbOf. */
export function scrollForThumb(x, { scrollWidth, clientWidth, bar }) {
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  const { width } = thumbOf({ scrollLeft: 0, scrollWidth, clientWidth, bar });
  const room = bar - width;
  if (room <= 0 || maxScroll <= 0) return 0;
  return clamp((x / room) * maxScroll, 0, maxScroll);
}

/** Щелчок по полосе мимо ползунка в точке x: ползунок встаёт серединой туда (у краёв - упирается). */
export function scrollForClick(x, dims) {
  const { width } = thumbOf({ scrollLeft: 0, ...dims });
  return scrollForThumb(x - width / 2, dims);
}

/**
 * Край ползунка потянули: side 'l' | 'r', видимый кусок шкалы [t0, t1] (с), сдвиг края dx px на полосе шириной bar,
 * вся шкала span с. Возвращает новый видимый кусок: второй край стоит, кусок не короче minSpan и не длиннее span,
 * не выходит за [0, span].
 */
export function rangeForHandle({ side, t0, t1, dx, bar, span, minSpan }) {
  const s = Math.max(span, 1e-9), lo = Math.min(Math.max(minSpan, 1e-9), s);
  const dt = (dx / Math.max(1, bar)) * s;
  if (side === 'r') {
    const a = clamp(t0, 0, s - lo);
    return { t0: a, t1: clamp(t1 + dt, a + lo, s) };
  }
  const b = clamp(t1, lo, s);
  return { t0: clamp(t0 + dt, 0, b - lo), t1: b };
}
