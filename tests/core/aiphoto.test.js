// Законы ядра ИИ фоторедактора (web/core/aiphoto.js): вход U²-Net как у rembg (NCHW, деление на максимум, среднее и
// разброс ImageNet, растяжка в квадрат), маска из выхода (min-max, 0 и 255 на краях диапазона, размер фото, порядок
// сохраняется), ×4 -> ×2 средним 2x2, ход realesrgan по выводу, вид выреза. Случайные входы с зерном.
import test from 'node:test';
import assert from 'node:assert/strict';
import { u2Input, u2Mask, halve, esrganProgress, cutMode, U2_SIZE, MEAN, STD, CUT_MODES, CUT_MODEL } from '../../web/core/aiphoto.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
const solid = (w, h, [r, g, b]) => { const a = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) a.set([r, g, b, 255], i * 4); return a; };

test('вход: длина 3xSxS; однотонная картинка - в каждом канале (v/max - среднее)/разброс, порядок R, G, B', () => {
  const S = 16;
  const x = u2Input(solid(7, 5, [200, 100, 50]), 7, 5, S);
  assert.equal(x.length, 3 * S * S);
  const want = [200 / 200, 100 / 200, 50 / 200].map((v, c) => (v - MEAN[c]) / STD[c]);
  for (let c = 0; c < 3; c++) for (let i = 0; i < S * S; i++) assert.ok(Math.abs(x[c * S * S + i] - want[c]) < 1e-5, `канал ${c}`);
  assert.equal(u2Input(solid(3, 3, [1, 1, 1]), 3, 3).length, 3 * U2_SIZE * U2_SIZE);
});

test('вход: деление на максимум - яркость всей картинки не меняет вход; прозрачность (альфа) в максимум не входит', () => {
  const r = rng(7);
  for (let k = 0; k < 20; k++) {
    const w = 2 + Math.floor(r() * 30), h = 2 + Math.floor(r() * 30);
    const a = new Uint8Array(w * h * 4);
    for (let i = 0; i < a.length; i++) a[i] = (i & 3) === 3 ? 255 : 1 + Math.floor(r() * 120);
    const b = a.map((v, i) => ((i & 3) === 3 ? 255 : v * 2));
    const xa = u2Input(a, w, h, 12), xb = u2Input(b, w, h, 12);
    for (let i = 0; i < xa.length; i++) assert.ok(Math.abs(xa[i] - xb[i]) < 1e-4);
    const c = a.map((v, i) => ((i & 3) === 3 ? 0 : v));
    const xc = u2Input(c, w, h, 12);
    for (let i = 0; i < xa.length; i++) assert.ok(Math.abs(xa[i] - xc[i]) < 1e-6);
  }
});

test('вход: левая половина фото - левая половина входа (растяжка без зеркала и сдвига)', () => {
  const w = 40, h = 10, a = solid(w, h, [0, 0, 0]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) a[(y * w + x) * 4] = 255;
  const S = 8, x = u2Input(a, w, h, S);
  const hi = (255 / 255 - MEAN[0]) / STD[0], lo = -MEAN[0] / STD[0];
  for (let y = 0; y < S; y++) { assert.ok(Math.abs(x[y * S] - hi) < 1e-5); assert.ok(Math.abs(x[y * S + S - 1] - lo) < 1e-5); }
});

test('вход: кривая картинка - ошибка, а не мусор', () => {
  assert.throws(() => u2Input(new Uint8Array(4), 0, 1), /bad-image/);
  assert.throws(() => u2Input(new Uint8Array(8), 2, 2), /bad-image/);
});

test('маска: min-max - самое малое 0, самое большое 255; размер фото; ровный выход - пусто (0)', () => {
  const r = rng(11);
  for (let k = 0; k < 20; k++) {
    const S = 4 + Math.floor(r() * 12), w = 1 + Math.floor(r() * 50), h = 1 + Math.floor(r() * 50);
    const p = Float32Array.from({ length: S * S }, () => r() * 6 - 3);
    const m = u2Mask(p, S, w, h);
    assert.equal(m.length, w * h);
    const same = u2Mask(p, S, S, S);                         // без увеличения - точки сети как есть
    assert.equal(Math.min(...same), 0); assert.equal(Math.max(...same), 255);
    for (const v of m) assert.ok(v >= 0 && v <= 255);
  }
  assert.ok(u2Mask(new Float32Array(16).fill(0.7), 4, 9, 9).every((v) => v === 0));
  // почти ровный выход (разброс меньше 1e-9 - шум вычислений) - тоже пусто, а не растянутый шум
  assert.ok(u2Mask(Float32Array.from({ length: 16 }, (_, i) => i * 1e-12), 4, 9, 9).every((v) => v === 0));
});

test('маска: порядок сохраняется (выше выход сети - не прозрачнее), левая часть сети - левая часть фото', () => {
  const S = 8, p = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) p[y * S + x] = x;   // слева направо растёт
  const m = u2Mask(p, S, 33, 5);
  for (let y = 0; y < 5; y++) for (let x = 1; x < 33; x++) assert.ok(m[y * 33 + x] >= m[y * 33 + x - 1]);
  assert.equal(m[0], 0); assert.equal(m[32], 255);
  assert.throws(() => u2Mask(new Float32Array(3), 2, 2, 2), /bad-output/);
});

test('×4 -> ×2: среднее 2x2 с округлением, размер пополам, ровный цвет не меняется', () => {
  const r = rng(5);
  for (let k = 0; k < 20; k++) {
    const w = 2 * (1 + Math.floor(r() * 10)), h = 2 * (1 + Math.floor(r() * 10));
    const a = Uint8ClampedArray.from({ length: w * h * 4 }, () => Math.floor(r() * 256));
    const o = halve(a, w, h);
    assert.equal(o.width, w / 2); assert.equal(o.height, h / 2); assert.equal(o.data.length, w * h);
    const x = Math.floor(r() * o.width), y = Math.floor(r() * o.height), c = Math.floor(r() * 4);
    const at = (xx, yy) => a[(yy * w + xx) * 4 + c];
    const sum = at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1);
    assert.equal(o.data[(y * o.width + x) * 4 + c], Math.floor((sum + 2) / 4));
  }
  const s = halve(solid(6, 4, [9, 99, 199]), 6, 4);
  for (let i = 0; i < s.data.length; i += 4) assert.deepEqual([...s.data.slice(i, i + 4)], [9, 99, 199, 255]);
});

test('ход realesrgan: последний процент из вывода, 0..1; без процентов - null', () => {
  assert.equal(esrganProgress('0.00%\n25.00%\n50.00%\n'), 0.5);
  assert.equal(esrganProgress('[0 NVIDIA]\n100.00%'), 1);
  assert.equal(esrganProgress('no numbers'), null);
  assert.equal(esrganProgress('250%'), 1);
});

test('вид выреза: только известные, иначе простой; у ИИ-видов своя модель', () => {
  for (const m of CUT_MODES) assert.equal(cutMode(m), m);
  assert.equal(cutMode('magic'), 'simple'); assert.equal(cutMode(undefined), 'simple');
  assert.deepEqual(CUT_MODEL, { ai: 'u2netp', aiFine: 'u2net' });
});
