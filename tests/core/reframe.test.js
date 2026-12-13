// Законы «Кадр по человеку» (web/core/reframe.js): центр маски - центр масс; пусто - null; пропуски берут прошлое
// место; путь не быстрее предела и сглажен; клип в режиме «заполнить» закрывает кадр в любой точке пути, предмет у
// середины, когда это возможно; масштаб «заполнить» для 16:9 в 9:16 = (16/9)^2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { maskCenter, smoothPath, centerFor, coverScale, reframe, MAX_SPEED } from '../../web/core/reframe.js';
import { frameRect } from '../../web/core/clipfx.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

test('центр маски: прямоугольник - его середина; пусто и почти пусто - null', () => {
  const w = 40, h = 20, m = new Uint8Array(w * h);
  for (let y = 5; y < 15; y++) for (let x = 24; x < 34; x++) m[y * w + x] = 255;
  const c = maskCenter(m, w, h);
  assert.ok(Math.abs(c.u - 29 / 40) < 1e-9 && Math.abs(c.v - 10 / 20) < 1e-9);
  assert.equal(maskCenter(new Uint8Array(w * h), w, h), null);
  const one = new Uint8Array(w * h); one[0] = 255;
  assert.equal(maskCenter(one, w, h), null);
});

test('путь: пропуски - прошлым местом (в начале - первым найденным), скорость не выше предела, без предмета - середина', () => {
  const times = [0, 0.5, 1, 1.5, 2];
  const p = smoothPath([null, { u: 0.8, v: 0.5 }, null, { u: 0.8, v: 0.5 }, null], times, { smooth: 0 });
  assert.ok(p.every((x) => x.u === 0.8));
  assert.deepEqual(smoothPath([null, null], [0, 0.5]), [{ u: 0.5, v: 0.5 }, { u: 0.5, v: 0.5 }]);
  const r = rng(9);
  const pts = Array.from({ length: 40 }, () => (r() < 0.2 ? null : { u: r(), v: r() }));
  const tt = pts.map((_, i) => i * 0.5);
  const q = smoothPath(pts, tt);
  for (let i = 1; i < q.length; i++) { assert.ok(Math.abs(q[i].u - q[i - 1].u) <= MAX_SPEED * 0.5 + 1e-9); assert.ok(Math.abs(q[i].v - q[i - 1].v) <= MAX_SPEED * 0.5 + 1e-9); }
});

test('сглаживание: одиночный выброс гасится (меньше половины скачка)', () => {
  const pts = [0.5, 0.5, 0.5, 0.9, 0.5, 0.5, 0.5].map((u) => ({ u, v: 0.5 }));
  const q = smoothPath(pts, pts.map((_, i) => i * 0.5), { maxSpeed: 10 });
  assert.ok(q[3].u - 0.5 < 0.2);
});

test('кадр «заполнить»: клип закрывает кадр при любом месте предмета; предмет у середины, если клип позволяет', () => {
  const iw = 1920, ih = 1080, W = 720, H = 1280;
  assert.ok(Math.abs(coverScale(iw, ih, W, H) - (16 / 9) ** 2) < 1e-9);
  const r = rng(4);
  for (let k = 0; k < 50; k++) {
    const u = r(), v = r();
    const c = centerFor(u, v, iw, ih, W, H);
    const rect = frameRect({ x: c.x, y: c.y, scale: coverScale(iw, ih, W, H) }, iw, ih, W, H);
    assert.ok(rect.x <= 1e-6 && rect.y <= 1e-6 && rect.x + rect.w >= W - 1e-6 && rect.y + rect.h >= H - 1e-6, `дыра при u=${u}`);
    const subj = rect.x + u * rect.w;
    const room = Math.min(u * rect.w, (1 - u) * rect.w) >= W / 2;
    if (room) assert.ok(Math.abs(subj - W / 2) < 1e-6);
  }
});

test('всё вместе: ключ на каждый кадр выборки, время то же, масштаб «заполнить»', () => {
  const times = [0, 0.5, 1];
  const rf = reframe([{ u: 0.3, v: 0.5 }, null, { u: 0.35, v: 0.5 }], times, 1920, 1080, 720, 1280);
  assert.deepEqual(rf.keys.map((k) => k.t), times);
  assert.ok(rf.keys.every((k) => k.x >= -1 && k.x <= 2 && k.y >= -1 && k.y <= 2));   // в границах ключей (keys.RANGE)
  assert.ok(rf.scale > 3);
});

test('центр маски: слабый шум сети по всему кадру (меньше 32 из 255) не тянет центр к середине', () => {
  const w = 40, h = 20, m = new Uint8Array(w * h).fill(20);
  for (let y = 5; y < 15; y++) for (let x = 2; x < 10; x++) m[y * w + x] = 255;
  const c = maskCenter(m, w, h);
  assert.ok(Math.abs(c.u - 6 / 40) < 1e-9);
});
