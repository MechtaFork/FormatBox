// Видеоредактор, ИИ офлайн (п. 12 задания 10): «Разрезать по сценам» - смена плана по кадрам без нейросети и без сети.
// Кадр -> подпись: гистограмма цвета (3 x 8 корзин) и грубая сетка яркости 8x6; расстояние - половина суммы
// модулей разностей (0 - тот же кадр, 1 - совсем другой). Смена сцены - скачок расстояния выше порога и заметно выше
// обычного движения рядом (медиана соседних скачков), не чаще MIN_GAP; плавная смена (затемнение) - не рез.
// Граница уточняется делением отрезка пополам: середина ближе к левому кадру - рез правее.
export const STEP = 0.25;          // шаг выборки кадров, с
export const MIN_GAP = 0.6;        // сцены не короче, с
export const THRESH = 0.3;         // порог расстояния
export const RATIO = 3;            // во столько раз выше медианы соседних скачков
export const MAX_SAMPLES = 2400;   // кадров на клип не больше (10 минут при шаге 0,25)
export const SIG_W = 8, SIG_H = 6, BINS = 8;

export function frameSig(rgba, w, h) {
  if (!(w > 0 && h > 0) || rgba.length < w * h * 4) throw new Error('bad-frame');
  const hist = new Float32Array(3 * BINS), grid = new Float32Array(SIG_W * SIG_H), cnt = new Float32Array(SIG_W * SIG_H);
  for (let y = 0; y < h; y++) {
    const gy = Math.min(SIG_H - 1, Math.floor((y * SIG_H) / h));
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      hist[(r * BINS) >> 8]++; hist[BINS + ((g * BINS) >> 8)]++; hist[2 * BINS + ((b * BINS) >> 8)]++;
      const k = gy * SIG_W + Math.min(SIG_W - 1, Math.floor((x * SIG_W) / w));
      grid[k] += (0.299 * r + 0.587 * g + 0.114 * b) / 255; cnt[k]++;
    }
  }
  const n = w * h, out = new Float32Array(3 * BINS + SIG_W * SIG_H);
  for (let i = 0; i < 3 * BINS; i++) out[i] = hist[i] / (3 * n);
  for (let k = 0; k < SIG_W * SIG_H; k++) out[3 * BINS + k] = cnt[k] ? grid[k] / cnt[k] / (SIG_W * SIG_H) : 0;
  return out;
}

// 0..1: половина цветовой разницы + половина разницы сетки яркости
export function sigDistance(a, b) {
  let hc = 0, gr = 0;
  for (let i = 0; i < 3 * BINS; i++) hc += Math.abs(a[i] - b[i]);
  for (let i = 3 * BINS; i < a.length; i++) gr += Math.abs(a[i] - b[i]);
  return Math.min(1, hc / 2) * 0.5 + Math.min(1, gr) * 0.5;
}

const median = (xs) => { if (!xs.length) return 0; const s = [...xs].sort((x, y) => x - y); return s[s.length >> 1]; };

// Индексы кадров, с которых начинается новая сцена (времена - times[i])
export function sceneCuts(sigs, times, { thresh = THRESH, ratio = RATIO, minGap = MIN_GAP } = {}) {
  const d = [];
  for (let i = 1; i < sigs.length; i++) d.push(sigDistance(sigs[i - 1], sigs[i]));
  const cuts = [];
  let last = times.length ? times[0] : 0;
  for (let i = 1; i < sigs.length; i++) {
    const v = d[i - 1];
    if (v < thresh) continue;
    const near = [...d.slice(Math.max(0, i - 9), i - 1), ...d.slice(i, i + 8)];
    if (v < ratio * median(near)) continue;
    if (times[i] - last < minGap) continue;
    cuts.push(i); last = times[i];
  }
  return cuts;
}

// Шаг уточнения: середина ближе к левому кадру - граница правее (вернуть новый [lo, hi])
export function refineStep(lo, hi, sigLo, sigHi, sigMid) {
  const mid = (lo + hi) / 2;
  return sigDistance(sigMid, sigLo) <= sigDistance(sigMid, sigHi) ? [mid, hi] : [lo, mid];
}

// Времена выборки для клипа на шкале [start, end): шаг STEP, не больше MAX_SAMPLES (тогда шаг шире)
export function sampleTimes(start, end, step = STEP) {
  const len = Math.max(0, end - start);
  const s = Math.max(step, len / MAX_SAMPLES);
  const out = [];
  for (let t = start; t < end - 1e-6; t += s) out.push(Math.round(t * 1000) / 1000);
  return out;
}
