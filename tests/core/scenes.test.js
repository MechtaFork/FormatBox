// Законы «Разрезать по сценам» (web/core/scenes.js): подпись кадра - доли (гистограмма в сумме 1), тот же кадр - 0,
// разные - больше порога; смена плана находится там, где она есть, ровное движение и плавное затемнение - не рез,
// сцены не короче MIN_GAP; уточнение пополам сходится к границе; выборка не длиннее MAX_SAMPLES.
import test from 'node:test';
import assert from 'node:assert/strict';
import { frameSig, sigDistance, sceneCuts, refineStep, sampleTimes, THRESH, MIN_GAP, MAX_SAMPLES, STEP, BINS } from '../../web/core/scenes.js';

const W = 32, H = 18;
const solid = ([r, g, b]) => { const a = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) a.set([r, g, b, 255], i * 4); return frameSig(a, W, H); };
const box = (bg, fg, x0) => { const a = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a.set(x >= x0 && x < x0 + 8 && y > 4 && y < 12 ? fg : bg, (y * W + x) * 4); return frameSig(a, W, H); };
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

test('подпись: гистограмма в сумме 1, тот же кадр - 0, совсем разные - больше порога, симметрия', () => {
  const a = solid([200, 30, 30]), b = solid([20, 60, 200]);
  const sum = [...a.slice(0, 3 * BINS)].reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(sum - 1) < 1e-5);
  assert.equal(sigDistance(a, a), 0);
  assert.ok(sigDistance(a, b) > THRESH);
  assert.equal(sigDistance(a, b), sigDistance(b, a));
  assert.throws(() => frameSig(new Uint8Array(4), 2, 2), /bad-frame/);
  const r = rng(3);
  for (let k = 0; k < 30; k++) { const c = [0, 0, 0].map(() => Math.floor(r() * 256)), d = [0, 0, 0].map(() => Math.floor(r() * 256)); const v = sigDistance(solid(c), solid(d)); assert.ok(v >= 0 && v <= 1); }
});

test('смена плана - рез ровно на первом кадре новой сцены; движение предмета внутри сцены - не рез', () => {
  const times = [], sigs = [];
  for (let i = 0; i < 24; i++) {
    times.push(i * STEP);
    sigs.push(i < 8 ? box([200, 30, 30], [255, 255, 255], i) : i < 16 ? box([20, 60, 200], [255, 220, 0], 20 - i) : solid([30, 160, 60]));
  }
  assert.deepEqual(sceneCuts(sigs, times), [8, 16]);
});

test('плавное затемнение (по 1/12 за кадр) - не рез; два реза ближе MIN_GAP - только первый', () => {
  const sigs = [], times = [];
  for (let i = 0; i <= 12; i++) { const k = 1 - i / 12; sigs.push(solid([Math.round(220 * k), Math.round(200 * k), Math.round(180 * k)])); times.push(i * STEP); }
  assert.deepEqual(sceneCuts(sigs, times), []);
  const s2 = [solid([200, 0, 0]), solid([200, 0, 0]), solid([0, 0, 200]), solid([0, 200, 0]), solid([0, 200, 0]), solid([0, 200, 0])];
  const t2 = [0, 0.5, 1, 1.25, 1.5, 1.75];
  const c = sceneCuts(s2, t2);
  assert.deepEqual(c, [2]);
  assert.ok(t2[3] - t2[2] < MIN_GAP);
});

test('уточнение пополам сходится к настоящей границе (4 шага - до 1/16 шага)', () => {
  const cut = 1.37, A = solid([200, 30, 30]), B = solid([20, 60, 200]);
  let lo = 1.25, hi = 1.5;
  for (let k = 0; k < 4; k++) [lo, hi] = refineStep(lo, hi, A, B, (lo + hi) / 2 < cut ? A : B);
  assert.ok(lo <= cut && cut <= hi);
  assert.ok(hi - lo <= 0.25 / 16 + 1e-9);
});

test('выборка: шаг STEP, длинный клип - не больше MAX_SAMPLES, всё внутри клипа', () => {
  const a = sampleTimes(2, 4);
  assert.equal(a.length, 8); assert.equal(a[0], 2); assert.ok(a.at(-1) < 4);
  const b = sampleTimes(0, 3600);
  assert.ok(b.length <= MAX_SAMPLES + 1);
  assert.deepEqual(sampleTimes(5, 5), []);
});

test('та же гистограмма, другое расположение (свет и тень поменялись местами) - другой план: сетка яркости видит', () => {
  const half = (leftWhite) => { const a = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a.set((x < W / 2) === leftWhite ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * W + x) * 4); return frameSig(a, W, H); };
  const a = half(true), b = half(false);
  assert.deepEqual([...a.slice(0, 3 * BINS)], [...b.slice(0, 3 * BINS)]);
  assert.ok(sigDistance(a, b) > THRESH);
});
