// Законы своей полосы прокрутки дорожек (П-705): ползунок внутри полосы, не уже MIN_THUMB, прокрутка <-> ползунок
// обратимы, щелчок ставит середину ползунка, края ползунка меняют масштаб, второй край стоит.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import { MIN_THUMB, thumbOf, scrollForThumb, scrollForClick, rangeForHandle } from '../../web/core/hbar.js';

const N = 400, EPS = 1e-6;
function dims(r) {
  const clientWidth = 200 + r() * 1400;
  const scrollWidth = r() < 0.15 ? clientWidth * r() : clientWidth * (1 + r() * 40);
  return { clientWidth, scrollWidth, bar: 60 + r() * 1400 };
}

test('ползунок внутри полосы, не уже MIN_THUMB; всё видно - во всю полосу', () => {
  const r = rng(11);
  for (let i = 0; i < N; i++) {
    const d = dims(r), sl = r() * Math.max(0, d.scrollWidth - d.clientWidth) * 1.2 - 5;
    const th = thumbOf({ ...d, scrollLeft: sl });
    assert.ok(th.left >= -EPS && th.left + th.width <= d.bar + EPS, JSON.stringify({ d, th }));
    assert.ok(th.width >= Math.min(MIN_THUMB, d.bar) - EPS);
    if (d.scrollWidth <= d.clientWidth + 1) assert.deepEqual(th, { left: 0, width: d.bar, full: true });
    else {
      assert.equal(th.full, false);
      // доля ползунка = видимая доля шкалы, пока не упёрлись в MIN_THUMB
      const want = (d.clientWidth / d.scrollWidth) * d.bar;
      if (want >= MIN_THUMB) assert.ok(Math.abs(th.width - want) < EPS);
    }
  }
  // лишний 1 px от округления ширины - тоже «всё видно» (случайные размеры почти не попадают ровно в 1 px, r6)
  for (const cw of [300, 1000.5, 2000]) assert.deepEqual(thumbOf({ scrollLeft: 0, scrollWidth: cw + 1, clientWidth: cw, bar: 400 }), { left: 0, width: 400, full: true });
});

test('ползунок у левого края при прокрутке 0 и у правого - в конце', () => {
  const r = rng(12);
  for (let i = 0; i < N; i++) {
    const d = dims(r);
    if (d.scrollWidth <= d.clientWidth + 1) continue;
    const a = thumbOf({ ...d, scrollLeft: 0 }), b = thumbOf({ ...d, scrollLeft: d.scrollWidth - d.clientWidth });
    assert.ok(Math.abs(a.left) < EPS);
    assert.ok(Math.abs(b.left + b.width - d.bar) < EPS);
  }
});

test('прокрутка -> ползунок -> прокрутка: та же прокрутка', () => {
  const r = rng(13);
  for (let i = 0; i < N; i++) {
    const d = dims(r);
    const max = Math.max(0, d.scrollWidth - d.clientWidth), sl = r() * max;
    const th = thumbOf({ ...d, scrollLeft: sl });
    const back = scrollForThumb(th.left, d);
    if (th.full) assert.equal(back, 0);
    else assert.ok(Math.abs(back - sl) < 1e-4 * Math.max(1, max), `${back} != ${sl}`);
    assert.ok(back >= 0 && back <= max + EPS);
  }
});

test('ползунок тянут вправо - шкала листается вправо (монотонно), не дальше конца', () => {
  const r = rng(14);
  for (let i = 0; i < N; i++) {
    const d = dims(r), x = r() * d.bar, dx = r() * 200;
    const a = scrollForThumb(x, d), b = scrollForThumb(x + dx, d);
    assert.ok(b >= a - EPS);
    assert.ok(b <= Math.max(0, d.scrollWidth - d.clientWidth) + EPS);
  }
});

test('щелчок мимо ползунка: середина ползунка встаёт в точку щелчка (если не упёрлась в край)', () => {
  const r = rng(15);
  for (let i = 0; i < N; i++) {
    const d = dims(r);
    if (d.scrollWidth <= d.clientWidth + 1) continue;
    const x = r() * d.bar, sl = scrollForClick(x, d), th = thumbOf({ ...d, scrollLeft: sl });
    const mid = th.left + th.width / 2;
    const free = x - th.width / 2 >= 0 && x + th.width / 2 <= d.bar;
    if (free) assert.ok(Math.abs(mid - x) < 1e-3, `${mid} vs ${x}`);
    else assert.ok(th.left < EPS || th.left + th.width > d.bar - 1e-3);
  }
});

test('край ползунка: второй край стоит, кусок в [minSpan, span] и внутри шкалы', () => {
  const r = rng(16);
  for (let i = 0; i < N; i++) {
    const span = 1 + r() * 300, minSpan = 0.2 + r() * 5;
    let t0 = r() * span, t1 = t0 + r() * (span - t0);
    if (t1 - t0 < minSpan) { t0 = Math.max(0, t1 - minSpan); t1 = Math.min(span, t0 + minSpan); }
    const side = r() < 0.5 ? 'l' : 'r', dx = (r() - 0.5) * 900, bar = 100 + r() * 1200;
    const g = rangeForHandle({ side, t0, t1, dx, bar, span, minSpan });
    const lo = Math.min(minSpan, span);
    assert.ok(g.t0 >= -EPS && g.t1 <= span + EPS && g.t1 - g.t0 >= lo - 1e-6, JSON.stringify({ g, span, minSpan }));
    if (side === 'r' && t0 <= span - lo) assert.ok(Math.abs(g.t0 - t0) < EPS, 'левый край сдвинулся');
    if (side === 'l' && t1 >= lo) assert.ok(Math.abs(g.t1 - t1) < EPS, 'правый край сдвинулся');
  }
});

test('правый край вправо - кусок длиннее (отдалили), влево - короче (приблизили)', () => {
  const r = rng(17);
  for (let i = 0; i < N; i++) {
    const span = 20 + r() * 100, t0 = r() * 5, t1 = t0 + 5 + r() * 5, bar = 800, minSpan = 0.5;
    const wider = rangeForHandle({ side: 'r', t0, t1, dx: 30, bar, span, minSpan });
    const narrow = rangeForHandle({ side: 'r', t0, t1, dx: -30, bar, span, minSpan });
    assert.ok(wider.t1 - wider.t0 > t1 - t0);
    assert.ok(narrow.t1 - narrow.t0 < t1 - t0);
    const wl = rangeForHandle({ side: 'l', t0: t0 + 5, t1: t1 + 5, dx: -30, bar, span, minSpan });
    assert.ok(wl.t1 - wl.t0 > t1 - t0);
  }
});

test('полоса нулевой ширины и шкала без длины не ломают счёт', () => {
  assert.deepEqual(thumbOf({ scrollLeft: 5, scrollWidth: 900, clientWidth: 300, bar: 0 }), { left: 0, width: 0, full: true });
  assert.equal(scrollForThumb(10, { scrollWidth: 300, clientWidth: 300, bar: 200 }), 0);
  const g = rangeForHandle({ side: 'r', t0: 0, t1: 0, dx: 50, bar: 0, span: 0, minSpan: 1 });
  assert.ok(Number.isFinite(g.t0) && Number.isFinite(g.t1));
});
