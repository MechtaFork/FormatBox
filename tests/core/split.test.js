// Законы рабочего места редакторов (П-705): граница просмотра и дорожек всегда в пределах (просмотр >= TOP_MIN,
// дорожки >= TL_MIN), сохранённая доля возвращает ту же высоту, мусор - высота по умолчанию, перетаскивание
// монотонно, клавиши; масштаб фоторедактора: вписано по центру, пустых полос при увеличении нет, точка под курсором
// стоит, масштаб в пределах, 1:1 - пиксель в пиксель.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as S from '../../web/core/split.js';

const N = 400, EPS = 1e-6;

test('пределы дорожек: lo <= hi, дорожки >= TL_MIN; места хватает - просмотру остаётся >= TOP_MIN', () => {
  const r = rng(31);
  for (let i = 0; i < N; i++) {
    const total = r() < 0.1 ? r() * 300 : 200 + r() * 1600;
    const [lo, hi] = S.tlRange(total);
    assert.ok(lo <= hi, JSON.stringify({ total, lo, hi }));
    assert.equal(hi, Math.floor(Math.max(S.TL_MIN, total - S.TOP_MIN)));
    assert.ok(Number.isInteger(lo) && Number.isInteger(hi));
    assert.equal(lo, S.TL_MIN);
    if (total >= S.TL_MIN + S.TOP_MIN) assert.ok(total - hi >= S.TOP_MIN - EPS);
  }
  for (const bad of [NaN, -5, undefined, null, 'x', Infinity]) {
    const [lo, hi] = S.tlRange(bad);
    assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi, String(bad));
  }
});

test('по умолчанию - 40 % рабочего места в пределах; целое число px', () => {
  const r = rng(32);
  for (let i = 0; i < N; i++) {
    const total = 300 + r() * 1500, d = S.tlDefault(total), [lo, hi] = S.tlRange(total);
    assert.ok(d >= lo && d <= hi && Number.isInteger(d));
    const want = total * S.TL_SHARE;
    if (want >= lo && want <= hi) assert.ok(Math.abs(d - want) <= 0.5 + EPS, JSON.stringify({ total, d }));
  }
  assert.equal(S.tlDefault(1000), 400);
});

test('сохранённая доля: туда-обратно та же высота (±1 px), в другом окне - та же доля; мусор - по умолчанию', () => {
  const r = rng(33);
  for (let i = 0; i < N; i++) {
    const total = 400 + r() * 1400, [lo, hi] = S.tlRange(total);
    const hgt = Math.round(lo + r() * (hi - lo));
    const st = S.tlToStored(hgt, total);
    assert.ok(st > 0 && st <= 1);
    assert.ok(Math.abs(S.tlFromStored(st, total) - hgt) <= 1, JSON.stringify({ total, hgt, st }));
    assert.ok(Math.abs(S.tlFromStored(String(st), total) - hgt) <= 1, 'строка из localStorage');
    // любая доля (0..1] из хранилища даёт высоту в пределах - окно могло стать меньше, чем при сохранении (r6)
    const [lo0, hi0] = S.tlRange(total);
    for (const sh of [1, 0.99, 0.95, 0.5, 0.001]) { const v = S.tlFromStored(sh, total); assert.ok(v >= lo0 && v <= hi0, JSON.stringify({ total, sh, v })); }
    // окно выше вдвое: доля та же (если влезает в пределы)
    const t2 = total * 2, h2 = S.tlFromStored(st, t2), [lo2, hi2] = S.tlRange(t2);
    assert.ok(h2 >= lo2 && h2 <= hi2);
    if (st * t2 >= lo2 && st * t2 <= hi2) assert.ok(Math.abs(h2 / t2 - st) < 0.002);
  }
  for (const bad of [null, undefined, '', '  ', 'abc', 'NaN', '-0.3', '0', '1.5', 0, -1, 2, NaN, Infinity, {}, [], true]) {
    assert.equal(S.tlFromStored(bad, 900), S.tlDefault(900), JSON.stringify(bad));
  }
  assert.equal(S.tlToStored(100, 0), S.TL_SHARE);
});

test('перетаскивание: в пределах, монотонно (ниже тянешь - дорожки ниже), 0 - на месте', () => {
  const r = rng(34);
  for (let i = 0; i < N; i++) {
    const total = 300 + r() * 1500, [lo, hi] = S.tlRange(total);
    const h0 = Math.round(lo + r() * (hi - lo));
    const a = (r() - 0.5) * 2000, b = a + r() * 500;
    const ha = S.tlDrag(h0, a, total), hb = S.tlDrag(h0, b, total);
    assert.ok(ha >= lo && ha <= hi && hb >= lo && hb <= hi);
    assert.ok(hb <= ha, JSON.stringify({ h0, a, b, ha, hb }));
    assert.equal(S.tlDrag(h0, 0, total), h0);
    if (h0 - a >= lo && h0 - a <= hi) assert.ok(Math.abs(ha - (h0 - a)) <= 0.5 + EPS);
  }
});

test('клавиши границы: стрелки на шаг (Shift - втрое), Home/End - края, Enter - по умолчанию, чужая - null', () => {
  const r = rng(35);
  for (let i = 0; i < N; i++) {
    const total = 400 + r() * 1400, [lo, hi] = S.tlRange(total);
    const hgt = Math.round(lo + r() * (hi - lo));
    const up = S.tlKey(hgt, 'ArrowUp', total), dn = S.tlKey(hgt, 'ArrowDown', total);
    assert.equal(up, Math.min(hi, hgt + S.KEY_STEP));
    assert.equal(dn, Math.max(lo, hgt - S.KEY_STEP));
    assert.equal(S.tlKey(hgt, 'ArrowUp', total, true), Math.min(hi, hgt + 3 * S.KEY_STEP));
    assert.equal(S.tlKey(hgt, 'ArrowDown', total, true), Math.max(lo, hgt - 3 * S.KEY_STEP));
    assert.equal(S.tlKey(hgt, 'Home', total), hi);
    assert.equal(S.tlKey(hgt, 'End', total), lo);
    assert.equal(S.tlKey(hgt, 'Enter', total), S.tlDefault(total));
    for (const k of ['a', 'ArrowLeft', 'Tab', ' ', 'Escape']) assert.equal(S.tlKey(hgt, k, total), null);
  }
});

function viewCase(r) {
  const cw = 200 + r() * 1600, ch = 200 + r() * 1000, iw = 20 + r() * 6000, ih = 20 + r() * 6000;
  return { cw, ch, iw, ih };
}

test('вписано (z = 1, без сдвига): картинка внутри холста по центру, касается двух краёв, пропорции те же', () => {
  const r = rng(36);
  for (let i = 0; i < N; i++) {
    const { cw, ch, iw, ih } = viewCase(r), v = S.photoView(cw, ch, iw, ih);
    assert.ok(v.x >= -EPS && v.y >= -EPS && v.x + v.w <= cw + EPS && v.y + v.h <= ch + EPS);
    assert.ok(Math.abs(v.w - cw) < EPS || Math.abs(v.h - ch) < EPS);
    assert.ok(Math.abs(v.w / v.h - iw / ih) < 1e-6 * (iw / ih));
    assert.ok(Math.abs(v.x - (cw - v.w) / 2) < EPS && Math.abs(v.y - (ch - v.h) / 2) < EPS);
    assert.ok(Math.abs(v.k - v.fit) < EPS);
  }
});

test('любой масштаб и сдвиг: шире холста - пустых полос нет, уже - по середине; масштаб в пределах', () => {
  const r = rng(37);
  for (let i = 0; i < N; i++) {
    const { cw, ch, iw, ih } = viewCase(r);
    const z = r() < 0.1 ? [0, -3, 1e6, NaN][i % 4] : 0.05 + r() * 40;
    const pan = [(r() - 0.5) * 1e5, (r() - 0.5) * 1e5];
    const v = S.photoView(cw, ch, iw, ih, z, pan);
    assert.ok(v.z >= S.ZOOM_MIN - EPS && v.z <= S.ZOOM_MAX + EPS, String(z));
    for (const [pos, size, box] of [[v.x, v.w, cw], [v.y, v.h, ch]]) {
      if (size > box + EPS) assert.ok(pos <= EPS && pos + size >= box - EPS, JSON.stringify({ pos, size, box }));
      else assert.ok(Math.abs(pos - (box - size) / 2) < 1e-6 * box, JSON.stringify({ pos, size, box }));
    }
    // сдвиг уже в пределах: тот же вид с возвращённым сдвигом
    const v2 = S.photoView(cw, ch, iw, ih, z, v.pan);
    assert.ok(Math.abs(v2.x - v.x) < EPS && Math.abs(v2.y - v.y) < EPS);
  }
});

test('масштаб вокруг курсора: точка картинки под курсором стоит (пока сдвиг не упёрся), туда-обратно - тот же масштаб', () => {
  const r = rng(38);
  let checked = 0;
  for (let i = 0; i < N; i++) {
    const { cw, ch, iw, ih } = viewCase(r);
    const z = 1 + r() * 8, f = r() < 0.5 ? S.ZOOM_STEP : 1 / S.ZOOM_STEP;
    const v0 = S.photoView(cw, ch, iw, ih, z, [(r() - 0.5) * 2000, (r() - 0.5) * 2000]);
    const ax = v0.x + r() * v0.w, ay = v0.y + r() * v0.h;
    const out = S.zoomAround(cw, ch, iw, ih, v0.z, v0.pan, f, ax, ay);
    assert.ok(Math.abs(out.z - Math.min(S.ZOOM_MAX, Math.max(S.ZOOM_MIN, v0.z * f))) < 1e-9);
    const v1 = S.photoView(cw, ch, iw, ih, out.z, out.pan);
    // упора нет: картинка шире холста с запасом по обеим осям до и после
    const free = (v) => v.x < -1 && v.x + v.w > cw + 1 && v.y < -1 && v.y + v.h > ch + 1;
    const u0 = (ax - v0.x) / v0.w, w0 = (ay - v0.y) / v0.h, u1 = (ax - v1.x) / v1.w, w1 = (ay - v1.y) / v1.h;
    const want = [ax - u0 * v1.w - (cw - v1.w) / 2, ay - w0 * v1.h - (ch - v1.h) / 2];
    const lim = [Math.max(0, (v1.w - cw) / 2), Math.max(0, (v1.h - ch) / 2)];
    if (free(v0) && free(v1) && Math.abs(want[0]) < lim[0] && Math.abs(want[1]) < lim[1]) {
      checked += 1;
      assert.ok(Math.abs(u1 - u0) < 1e-6 && Math.abs(w1 - w0) < 1e-6, JSON.stringify({ u0, u1, w0, w1 }));
      const back = S.zoomAround(cw, ch, iw, ih, out.z, out.pan, 1 / f, ax, ay);
      assert.ok(Math.abs(back.z - v0.z) < 1e-9);
    }
  }
  assert.ok(checked > 50, `проверено без упора ${checked}`);
});

test('масштаб упирается в пределы и не уходит за них при повторах', () => {
  let z = 1, pan = [0, 0];
  for (let i = 0; i < 80; i++) ({ z, pan } = S.zoomAround(800, 600, 400, 300, z, pan, S.ZOOM_STEP, 400, 300));
  assert.equal(z, S.ZOOM_MAX);
  for (let i = 0; i < 80; i++) ({ z, pan } = S.zoomAround(800, 600, 400, 300, z, pan, 1 / S.ZOOM_STEP, 10, 10));
  assert.equal(z, S.ZOOM_MIN);
  assert.deepEqual(pan, [0, 0]);
});

test('1:1 - пиксель картинки = пиксель холста; подпись в процентах настоящего размера', () => {
  const r = rng(39);
  for (let i = 0; i < N; i++) {
    const { cw, ch, iw, ih } = viewCase(r), z = S.zoomActual(cw, ch, iw, ih), v = S.photoView(cw, ch, iw, ih, z);
    if (z > S.ZOOM_MIN && z < S.ZOOM_MAX) assert.ok(Math.abs(v.k - 1) < 1e-9, JSON.stringify({ cw, ch, iw, ih, z }));
  }
  assert.equal(S.zoomLabel(1), '100 %');
  assert.equal(S.zoomLabel(0.334), '33 %');
  assert.equal(S.zoomLabel(2.5), '250 %');
  assert.equal(S.zoomLabel(0.001), '1 %');
  assert.equal(S.zoomLabel(NaN), '1 %');
});
