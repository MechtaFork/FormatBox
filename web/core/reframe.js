// Видеоредактор, ИИ офлайн (п. 12): «Кадр по человеку» - клип заполняет вертикальный (или любой) кадр, а камера
// едет за главным предметом. Где предмет - центр масс маски U²-Net (ПК) по кадрам; путь сглаживается (скользящее
// среднее и предел скорости), клип не открывает пустые края; результат - масштаб «заполнить» и ключи x/y.
export const SAMPLE = 0.5;          // шаг кадров, с
export const MASK_MIN = 0.01;       // доля маски, ниже - предмета нет (берётся прошлое место)
export const SMOOTH = 2;            // скользящее среднее по стольким соседям с каждой стороны
export const MAX_SPEED = 0.35;      // доля ширины исходника в секунду, не быстрее

// Центр масс маски (0..255, w x h): { u, v, area } в долях; пусто - null
export function maskCenter(mask, w, h) {
  let s = 0, sx = 0, sy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const m = mask[y * w + x]; if (m < 32) continue; s += m; sx += m * (x + 0.5); sy += m * (y + 0.5); }
  const area = s / (255 * w * h);
  return area < MASK_MIN ? null : { u: sx / s / w, v: sy / s / h, area };
}

// Пропуски (null) - прошлым местом (в начале - первым найденным, нет вовсе - серединой), потом сглаживание
export function smoothPath(points, times, { smooth = SMOOTH, maxSpeed = MAX_SPEED } = {}) {
  const first = points.find(Boolean) || { u: 0.5, v: 0.5 };
  let prev = first;
  const filled = points.map((p) => (prev = p || prev));
  const avg = filled.map((_, i) => {
    let su = 0, sv = 0, n = 0;
    for (let k = Math.max(0, i - smooth); k <= Math.min(filled.length - 1, i + smooth); k++) { su += filled[k].u; sv += filled[k].v; n++; }
    return { u: su / n, v: sv / n };
  });
  const out = [];
  for (let i = 0; i < avg.length; i++) {
    if (!i) { out.push(avg[0]); continue; }
    const dt = Math.max(1e-6, times[i] - times[i - 1]), lim = maxSpeed * dt, p = out[i - 1];
    const cl = (a, b) => Math.max(a - lim, Math.min(a + lim, b));
    out.push({ u: cl(p.u, avg[i].u), v: cl(p.v, avg[i].v) });
  }
  return out;
}

// Масштаб «заполнить» (относительно «вписать», как в clipfx.frameRect) и центр клипа (x, y в долях кадра), чтобы точка
// исходника (u, v) была как можно ближе к середине кадра, а клип закрывал кадр целиком
export function coverScale(iw, ih, W, H) { return Math.max(W / iw, H / ih) / Math.min(W / iw, H / ih); }
export function centerFor(u, v, iw, ih, W, H) {
  const k = Math.max(W / iw, H / ih), w = iw * k, h = ih * k;
  const cx = W / 2 + (0.5 - u) * w, cy = H / 2 + (0.5 - v) * h;
  const clampC = (c, size, S) => Math.max(S - size / 2, Math.min(size / 2, c));
  return { x: clampC(cx, w, W) / W, y: clampC(cy, h, H) / H };
}

// Всё вместе: { scale, keys: [{ t, x, y }] } (t - время от начала клипа на шкале)
export function reframe(points, times, iw, ih, W, H, opts) {
  const path = smoothPath(points, times, opts);
  return { scale: coverScale(iw, ih, W, H), keys: path.map((p, i) => ({ t: times[i], ...centerFor(p.u, p.v, iw, ih, W, H) })) };
}
