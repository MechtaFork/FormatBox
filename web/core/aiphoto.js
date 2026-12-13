// Фоторедактор, ИИ офлайн (ПК-версия): вырез фона нейросетью U²-Net (u2netp - быстро, u2net - аккуратно) и
// увеличение Real-ESRGAN. Ядро без окна: вход сети из картинки (как у rembg: 320x320, деление на максимум, среднее и
// разброс ImageNet, NCHW), маска из выхода (растяжка min-max, плавное увеличение до размера фото), смешивание маски
// с прозрачностью, уменьшение результата ×4 до ×2 (среднее по 2x2), разбор хода realesrgan-ncnn-vulkan.
export const U2_SIZE = 320;
export const MEAN = [0.485, 0.456, 0.406];
export const STD = [0.229, 0.224, 0.225];
export const CUT_MODES = ['simple', 'ai', 'aiFine'];      // однотонный фон по краям / u2netp / u2net
export const CUT_MODEL = { ai: 'u2netp', aiFine: 'u2net' };

// Плавная выборка (билинейная) канала c из картинки w x h с шагом stride
function sample(src, w, h, stride, c, x, y) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x))), y0 = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, x - x0)), fy = Math.max(0, Math.min(1, y - y0));
  const a = src[(y0 * w + x0) * stride + c], b = src[(y0 * w + x1) * stride + c];
  const d = src[(y1 * w + x0) * stride + c], e = src[(y1 * w + x1) * stride + c];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
}

// Вход сети: Float32Array 1x3xSxS. Картинка растягивается в квадрат (как в rembg), делится на свой максимум,
// потом (v - среднее) / разброс по каналу.
export function u2Input(rgba, w, h, S = U2_SIZE) {
  if (!(w > 0 && h > 0) || rgba.length < w * h * 4) throw new Error('bad-image');
  const out = new Float32Array(3 * S * S);
  let max = 0;
  for (let i = 0; i < w * h * 4; i++) if ((i & 3) !== 3 && rgba[i] > max) max = rgba[i];
  const k = 1 / Math.max(max, 1e-6);
  for (let y = 0; y < S; y++) {
    const sy = (y + 0.5) * h / S - 0.5;
    for (let x = 0; x < S; x++) {
      const sx = (x + 0.5) * w / S - 0.5;
      for (let c = 0; c < 3; c++) out[c * S * S + y * S + x] = (sample(rgba, w, h, 4, c, sx, sy) * k - MEAN[c]) / STD[c];
    }
  }
  return out;
}

// Маска из выхода сети (SxS, любые числа): растянуть на 0..1 (min-max), плавно увеличить до w x h, 0..255
export function u2Mask(pred, S, w, h) {
  if (pred.length < S * S) throw new Error('bad-output');
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < S * S; i++) { const v = pred[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const span = hi - lo > 1e-9 ? hi - lo : 1;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = (y + 0.5) * S / h - 0.5;
    for (let x = 0; x < w; x++) {
      const v = (sample(pred, S, S, 1, 0, (x + 0.5) * S / w - 0.5, sy) - lo) / span;
      out[y * w + x] = Math.round(Math.max(0, Math.min(1, v)) * 255);
    }
  }
  return out;
}

// ×4 -> ×2: среднее каждого квадрата 2x2 (rgba, w и h - размер после ×4)
export function halve(rgba, w, h) {
  const W = w >> 1, H = h >> 1, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      for (let c = 0; c < 4; c++) {
        const i = ((2 * y) * w + 2 * x) * 4 + c;
        out[(y * W + x) * 4 + c] = (rgba[i] + rgba[i + 4] + rgba[i + w * 4] + rgba[i + w * 4 + 4] + 2) >> 2;
      }
    }
  }
  return { data: out, width: W, height: H };
}

// Последний процент из вывода realesrgan-ncnn-vulkan («42.50%»), 0..1; нет - null
export function esrganProgress(text) {
  const re = /(\d+(?:\.\d+)?)%/g; let v = null, m;
  while ((m = re.exec(String(text)))) v = Math.min(1, +m[1] / 100);
  return v;
}

export const cutMode = (m) => (CUT_MODES.includes(m) ? m : 'simple');
