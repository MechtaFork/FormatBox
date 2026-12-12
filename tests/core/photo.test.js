// Законы фоторедактора (ядро): кадр и пропорции, поворот и отражение (рецепт и пиксели), выпрямление без пустых углов,
// кривая, ретушь, размытие, резкость, шумодав, виньетка, зерно, цвет как в видеоредакторе, размытие фона по маске,
// слои, файл рецепта, рецепт для пачки, размер и имя при экспорте.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as P from '../../web/core/photo.js';
import { pixelFn } from '../../web/core/color.js';

const EPS = 1e-6;
function img(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b, a = 255] = fn(x, y); const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a; }
  return { width: w, height: h, data };
}
const noise = (w, h, seed) => { const r = rng(seed); return img(w, h, () => [r.int(0, 255), r.int(0, 255), r.int(0, 255)]); };
const px = (im, x, y) => { const i = (y * im.width + x) * 4; return [im.data[i], im.data[i + 1], im.data[i + 2], im.data[i + 3]]; };
const same = (a, b) => a.width === b.width && a.height === b.height && a.data.every((v, i) => v === b.data[i]);
// поворот и отражение пикселей «как надо» - независимо от ядра
function rot90(im) { return img(im.height, im.width, (x, y) => px(im, y, im.height - 1 - x)); }
function mirror(im) { return img(im.width, im.height, (x, y) => px(im, im.width - 1 - x, y)); }

test('пропорция: рамка нужной пропорции, по центру, самая большая (упирается в край), в границах', () => {
  const r = rng(2001);
  for (let k = 0; k < 300; k++) {
    const W = r.int(10, 4000), H = r.int(10, 4000);
    for (const [id, ratio] of Object.entries(P.ASPECTS)) {
      if (!ratio || ratio === 'orig') continue;
      const c = P.aspectRect(W, H, ratio);
      assert.ok(Math.abs((c.w * W) / (c.h * H) - ratio) < 0.01 * ratio + 2 / Math.min(c.w * W, c.h * H), id);
      assert.ok(c.w === 1 || c.h === 1, 'упирается в край');
      assert.ok(c.x >= -1e-9 && c.y >= -1e-9 && c.w <= 1 + 1e-9 && c.h <= 1 + 1e-9, `в границах ${id} ${W}x${H}`);
      assert.ok(Math.abs(c.x - (1 - c.w) / 2) < 1e-3 && Math.abs(c.y - (1 - c.h) / 2) < 1e-3);
    }
  }
  assert.deepEqual(P.aspectRect(10, 10, null), { x: 0, y: 0, w: 1, h: 1 });
});

test('кадр: в границах, не меньше 2 %, пропорция держится; весь кадр - без рамки; «как у фото» - пропорция исходника', () => {
  const r = rng(2002);
  for (let k = 0; k < 500; k++) {
    let d = P.newPhoto({ width: r.int(20, 3000), height: r.int(20, 3000) });
    d = P.setAspect(d, r.pick(Object.keys(P.ASPECTS)));
    d = P.setCrop(d, { x: r() * 1.4 - 0.2, y: r() * 1.4 - 0.2, w: r() * 1.2, h: r() * 1.2 });
    const c = d.crop || { x: 0, y: 0, w: 1, h: 1 };
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1 + EPS && c.y + c.h <= 1 + EPS);
    assert.ok((c.w >= P.CROP_MIN - EPS && c.h >= P.CROP_MIN - 1e-3) || c.w === 1 || c.h === 1);
    const ratio = P.ASPECTS[d.aspect] === 'orig' ? d.w / d.h : P.ASPECTS[d.aspect];
    // доли округлены до 1e-4: у узкой рамки (пара точек) это заметная доля пропорции
    if (ratio && d.crop) { const [W, H] = P.orientedSize(d); assert.ok(Math.abs((c.w * W) / (c.h * H) - ratio) <= 0.02 * ratio + (2e-6 * Math.max(W, H) * (1 + ratio)) / Math.min(c.w * W, c.h * H), `${d.aspect} ${JSON.stringify([W, H, c])}`); }
  }
  const d = P.newPhoto({ width: 400, height: 300 });
  assert.equal(P.setCrop(d, { x: 0, y: 0, w: 1, h: 1 }).crop, null);
  assert.equal(P.setCrop(d, null).crop, null);
  assert.equal(P.setAspect(d, 'нет'), d);
  assert.deepEqual(P.outputSize(P.setAspect(d, '1:1')), [300, 300]);
  assert.deepEqual(P.outputSize(P.setAspect(P.setAspect(d, '1:1'), 'free')), [300, 300], 'свободная пропорция оставляет рамку');
  assert.deepEqual(P.outputSize(P.setAspect(P.setCrop(d, { x: 0.1, y: 0.1, w: 0.5, h: 0.9 }), 'orig')), [400, 300]);
});

test('поворот: 4 раза по часовой = как было; туда-обратно = как было; рамка, слои и ретушь едут вместе', () => {
  const r = rng(2003);
  for (let k = 0; k < 200; k++) {
    let d = P.newPhoto({ width: r.int(20, 500), height: r.int(20, 500) });
    d = P.setCrop(d, { x: r() * 0.5, y: r() * 0.5, w: 0.2 + r() * 0.5, h: 0.2 + r() * 0.5 });
    d = P.addHeal(d, { x: r(), y: r() });
    d = P.addLayer(d, 'sticker', { x: r(), y: r() }).doc;
    d = P.addLayer(d, 'draw', { pts: [[r(), r()], [r(), r()]] }).doc;
    const four = P.rotate(P.rotate(P.rotate(P.rotate(d))));
    const back = P.rotate(P.rotate(d, 1), -1);
    for (const q of [four, back]) {
      assert.equal(q.rot, d.rot);
      for (const key of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(q.crop[key] - d.crop[key]) < 2e-4, key);
      assert.ok(Math.abs(q.heal[0].x - d.heal[0].x) < 2e-4 && Math.abs(q.layers[0].y - d.layers[0].y) < 2e-4);
      assert.ok(Math.abs(q.layers[1].pts[1][0] - d.layers[1].pts[1][0]) < 2e-4);
    }
    const once = P.rotate(d);
    assert.deepEqual(P.orientedSize(once), [d.h, d.w]);
    assert.ok(Math.abs(once.crop.w - d.crop.h) < 2e-4, 'рамка повёрнута');
    // по часовой точка (x, y) переезжает в (1 - y, x): ретушь, слой и штрих едут вместе с картинкой
    const turn = ([x, y]) => [1 - y, x];
    const near = (a, b) => Math.abs(a[0] - b[0]) < 2e-4 && Math.abs(a[1] - b[1]) < 2e-4;
    assert.ok(near([once.heal[0].x, once.heal[0].y], turn([d.heal[0].x, d.heal[0].y])), 'ретушь едет');
    assert.ok(near([once.layers[0].x, once.layers[0].y], turn([d.layers[0].x, d.layers[0].y])), 'слой едет');
    assert.ok(near(once.layers[1].pts[0], turn(d.layers[1].pts[0])), 'штрих едет');
  }
});

test('пиксели: поворот на 90° и отражение - ровно перестановка точек (с рамкой тоже)', () => {
  const r = rng(2004);
  for (let k = 0; k < 40; k++) {
    const src = noise(8 * r.int(1, 5), 8 * r.int(1, 5), 100 + k);
    let d = P.newPhoto({ width: src.width, height: src.height });
    if (k % 2) d = P.setCrop(d, { x: 0.125, y: 0.375, w: 0.5, h: 0.5 });   // не по центру: отражение рамки видно
    const base = P.renderPhoto(d, src);
    assert.ok(same(P.renderPhoto(P.rotate(d), src), rot90(base)), 'по часовой');
    assert.ok(same(P.renderPhoto(P.flip(d, 'h'), src), mirror(base)), 'отражение ↔');
    assert.ok(same(P.renderPhoto(P.flip(P.flip(d, 'v'), 'v'), src), base));
    assert.ok(same(P.renderPhoto(P.rotate(P.rotate(d)), src), rot90(rot90(base))));
    assert.ok(same(P.renderPhoto(P.rotate(d, -1), src), rot90(rot90(rot90(base)))));
  }
  const src = noise(16, 8, 7);
  assert.ok(same(P.renderPhoto(P.newPhoto({ width: 16, height: 8 }), src), src), 'пустой рецепт - та же картинка');
  assert.notEqual(P.renderPhoto(P.newPhoto({ width: 16, height: 8 }), src).data, src.data, 'исходник не меняется');
  const before = Uint8ClampedArray.from(src.data);
  P.renderPhoto(P.addHeal(P.newPhoto({ width: 16, height: 8 }), { x: 0.5, y: 0.5, r: 0.2 }), src);
  assert.deepEqual(src.data, before, 'ретушь не пишет в исходник');
});

test('выпрямление: углы кадра попадают в повёрнутую картинку (без пустых углов), увеличение наименьшее; ровная картинка остаётся ровной', () => {
  const r = rng(2005);
  for (let k = 0; k < 500; k++) {
    const W = r.int(10, 4000), H = r.int(10, 4000), deg = (r() * 2 - 1) * P.STRAIGHTEN_MAX;
    const s = P.straightenScale(W, H, deg);
    const a = (-deg * Math.PI) / 180;
    let worst = 0;
    for (const [x, y] of [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]]) {
      const sx = (x * Math.cos(a) - y * Math.sin(a)) / s, sy = (x * Math.sin(a) + y * Math.cos(a)) / s;
      assert.ok(Math.abs(sx) <= W / 2 + 1e-6 && Math.abs(sy) <= H / 2 + 1e-6, 'угол внутри');
      worst = Math.max(worst, Math.abs(sx) / (W / 2), Math.abs(sy) / (H / 2));
    }
    assert.ok(worst > 1 - 1e-6, 'хотя бы один угол на краю - больше не увеличено');
  }
  assert.equal(P.straightenScale(100, 50, 0), 1);
  const flat = img(30, 20, () => [90, 140, 200]);
  const out = P.renderPhoto(P.setStraighten(P.newPhoto({ width: 30, height: 20 }), 12.34), flat);
  assert.deepEqual([out.width, out.height], [30, 20]);
  assert.ok(out.data.every((v, i) => Math.abs(v - [90, 140, 200, 255][i % 4]) <= 1));
  assert.equal(P.setStraighten(P.newPhoto(), 99).straighten, 45);
  assert.equal(P.setStraighten(P.newPhoto(), 'x').straighten, 0);
});

test('кривая: без кривой - как есть; проходит через свои точки; по возрастающим точкам - не убывает; за крайними - их значение', () => {
  const r = rng(2006);
  const id = P.curveTable(null);
  assert.ok(id.every((v, i) => v === i));
  for (let k = 0; k < 400; k++) {
    const n = r.int(2, 8);
    const xs = [...new Set(Array.from({ length: n }, () => r.int(0, 255)))].sort((a, b) => a - b);
    let y = r.int(0, 60);
    const pts = xs.map((x) => [x, (y = Math.min(255, y + r.int(0, 80)))]);
    const c = P.cleanCurve(pts);
    if (!c) continue;
    const t = P.curveTable(c);
    for (const [x, yy] of c) assert.equal(t[x], yy, 'через точку');
    for (let i = 1; i < 256; i++) assert.ok(t[i] >= t[i - 1], 'не убывает');
    for (let i = 0; i <= c[0][0]; i++) assert.equal(t[i], c[0][1]);
    for (let i = c.at(-1)[0]; i < 256; i++) assert.equal(t[i], c.at(-1)[1]);
  }
  assert.equal(P.cleanCurve([[0, 0], [255, 255]]), null, 'прямая - нет кривой');
  assert.equal(P.cleanCurve([[10, 20]]), null);
  assert.equal(P.cleanCurve('x'), null);
  assert.deepEqual(P.cleanCurve([[300, -5], [0, 10], [0, 12], ['a', 1]]), [[0, 12], [255, 0]]);
  // кривая в картинке: тёмное светлеет
  const d = P.setCurve(P.newPhoto({ width: 4, height: 4 }), [[0, 0], [64, 128], [255, 255]]);
  assert.equal(px(P.renderPhoto(d, img(4, 4, () => [64, 64, 64])), 1, 1)[0], 128);
});

test('ретушь: тёмное пятно на ровном фоне исчезает (как фон ±2), всё вне круга не тронуто; точки - в границах, не больше 200', () => {
  const r = rng(2007);
  for (let k = 0; k < 30; k++) {
    const W = r.int(30, 80), H = r.int(30, 80), bg = [r.int(40, 220), r.int(40, 220), r.int(40, 220)];
    const cx = r.int(10, W - 10), cy = r.int(10, H - 10), rad = r.int(2, 6);
    const src = img(W, H, (x, y) => ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= (rad - 1) ** 2 ? [5, 5, 5] : bg));
    const out = P.renderPhoto(P.addHeal(P.newPhoto({ width: W, height: H }), { x: cx / W, y: cy / H, r: (rad + 1) / Math.min(W, H) }), src);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = px(out, x, y);
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(p[c] - bg[c]) <= 2, `(${x},${y}) ${p} != ${bg}`);
    }
  }
  // градиент: края круга - те же, середина - между краями
  const g = img(40, 40, (x) => [x * 6, 0, 0]);
  const out = P.renderPhoto(P.addHeal(P.newPhoto({ width: 40, height: 40 }), { x: 0.5, y: 0.5, r: 0.1 }), g);
  assert.ok(Math.abs(px(out, 20, 20)[0] - 120) <= 8, `середина ${px(out, 20, 20)[0]}`);
  assert.ok(px(out, 23, 20)[0] - px(out, 17, 20)[0] > 15, 'внутри круга тот же наклон, а не ровное пятно');
  assert.deepEqual(px(out, 2, 2), px(g, 2, 2));
  let d = P.newPhoto();
  for (let i = 0; i < 205; i++) d = P.addHeal(d, { x: 5, y: -1, r: 9 });
  assert.equal(d.heal.length, P.HEAL_MAX);
  assert.deepEqual(d.heal[0], { x: 1, y: 0, r: 0.2 });
  assert.equal(P.clearHeal(d).heal.length, 0);
});

test('размытие: ровное остаётся ровным, среднее сохраняется, перепад становится плавным; радиус 0 - как есть', () => {
  const flat = img(20, 10, () => [10, 200, 30]);
  assert.ok(same(P.blurImage(flat, 3), flat));
  const n = noise(24, 16, 5);
  assert.ok(same(P.blurImage(n, 0), n));
  const b = P.blurImage(n, 2);
  const mean = (im) => im.data.reduce((s, v, i) => (i % 4 === 0 ? s + v : s), 0) / (im.width * im.height);
  assert.ok(Math.abs(mean(b) - mean(n)) < 3);
  const step = img(40, 4, (x) => (x < 20 ? [0, 0, 0] : [255, 255, 255]));
  const s = P.blurImage(step, 3);
  assert.ok(px(s, 19, 1)[0] > 40 && px(s, 20, 1)[0] < 215, 'перепад плавный');
  assert.equal(px(s, 0, 1)[0], 0);
});

test('резкость, шумодав, виньетка, зерно: ровное не трогается резкостью и шумодавом; перепад резче; шум тише, край цел; углы темнее; зерно одно и то же', () => {
  const W = 60, H = 40;
  const flat = img(W, H, () => [120, 120, 120]);
  const d0 = P.newPhoto({ width: W, height: H });
  for (const fx of ['sharpen', 'denoise']) assert.ok(same(P.renderPhoto(P.setFx(d0, fx, 80), flat), flat), fx);
  const step = img(W, H, (x) => (x < 30 ? [80, 80, 80] : [170, 170, 170]));
  const sh = P.renderPhoto(P.setFx(d0, 'sharpen', 100), step);
  assert.ok(px(sh, 29, 20)[0] < 80 && px(sh, 30, 20)[0] > 170, 'у края перепад больше');
  const r = rng(9);
  const noisy = img(W, H, (x) => { const v = (x < 30 ? 80 : 170) + r.int(-6, 6); return [v, v, v]; });
  const dn = P.renderPhoto(P.setFx(d0, 'denoise', 100), noisy);
  const dev = (im) => { let s = 0, n = 0; for (let y = 5; y < H - 5; y++) for (let x = 5; x < 25; x++) { s += (px(im, x, y)[0] - 80) ** 2; n++; } return Math.sqrt(s / n); };
  assert.ok(dev(dn) < dev(noisy) * 0.75, `шум ${dev(dn)} от ${dev(noisy)}`);
  assert.ok(px(dn, 2, 20)[0] < 100 && px(dn, 57, 20)[0] > 150, 'край цел');
  assert.ok(px(dn, 29, 20)[0] < 100 && px(dn, 30, 20)[0] > 150, 'перепад не размыт шумодавом');
  const vg = P.renderPhoto(P.setFx(d0, 'vignette', 60), flat);
  assert.ok(Math.abs(px(vg, 30, 20)[0] - 120) <= 1, 'середина как была');
  assert.ok(px(vg, 0, 0)[0] < px(vg, 15, 10)[0] && px(vg, 15, 10)[0] <= px(vg, 30, 20)[0], 'к углам темнее');
  const g1 = P.renderPhoto(P.setFx(d0, 'grain', 70), flat), g2 = P.renderPhoto(P.setFx(d0, 'grain', 70), flat);
  assert.ok(same(g1, g2), 'зерно одно и то же');
  assert.ok(!same(g1, flat));
  assert.equal(P.setFx(d0, 'нет', 5), d0);
  assert.deepEqual(P.setFx(P.setFx(d0, 'grain', 50), 'grain', 0).fx, {});
  assert.deepEqual(P.setFx(d0, 'sharpen', 500).fx, { sharpen: 100 });
});

test('цвет как в видеоредакторе: точка итога = pixelFn(цвет, набор) от точки исходника; сброс - как было', () => {
  const r = rng(2010);
  const src = noise(16, 12, 3);
  for (let k = 0; k < 30; k++) {
    let d = P.newPhoto({ width: 16, height: 12 });
    d = P.setColor(d, { bright: r.int(-100, 100), contrast: r.int(-100, 100), sat: r.int(-100, 100), temp: r.int(-100, 100) });
    if (k % 2) d = P.setFilter(d, r.pick(['vivid', 'noir', 'sepia', 'mint']), r.int(0, 100));
    const out = P.renderPhoto(d, src);
    const fn = pixelFn(d, d);
    for (let i = 0; i < 20; i++) { const x = r.int(0, 15), y = r.int(0, 11); const s = px(src, x, y); assert.deepEqual(px(out, x, y).slice(0, 3), fn(s[0], s[1], s[2])); }
    assert.ok(same(P.renderPhoto(P.resetColor(d), src), src));
  }
  const lut = 'LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1';
  const inv = 'LUT_3D_SIZE 2\n1 1 1\n0 1 1\n1 0 1\n0 0 1\n1 1 0\n0 1 0\n1 0 0\n0 0 0';
  const a = P.addLut(P.newPhoto({ width: 2, height: 2 }), 'inv.cube', inv);
  const d = P.setLut(a.doc, a.id, 100);
  assert.deepEqual(px(P.renderPhoto(d, img(2, 2, () => [0, 0, 0])), 0, 0).slice(0, 3), [255, 255, 255], 'LUT наоборот');
  assert.equal(P.setLut(d, 'lut99'), d);
  assert.equal(P.setLut(d, null).lut, null);
  assert.equal(P.addLut(d, 'again', inv).id, a.id, 'тот же LUT - тот же id');
  assert.ok(P.addLut(d, 'id', lut).id !== a.id);
  assert.equal(P.setFilter(d, 'нет').filter, null);
});

test('размытие фона по маске: передний план (маска 255) не тронут, фон размыт; без маски - ничего', () => {
  const W = 40, H = 30;
  const src = img(W, H, (x, y) => ((x + y) % 2 ? [0, 0, 0] : [255, 255, 255]));
  const d = P.setFx(P.newPhoto({ width: W, height: H }), 'blurBg', 100);
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) mask[y * W + x] = 255;
  const out = P.renderPhoto(d, src, { mask });
  assert.deepEqual(px(out, 5, 5), px(src, 5, 5), 'передний план');
  assert.ok(Math.abs(px(out, 35, 15)[0] - 128) < 30, `фон размыт: ${px(out, 35, 15)[0]}`);
  assert.ok(same(P.renderPhoto(d, src), src), 'без маски не размывается');
  assert.ok(same(P.renderPhoto(d, src, { mask: new Uint8Array(3) }), src), 'маска не того размера - как без неё');
});

test('слои: добавить, править (всё в границах), удалить, порядок; штрих меньше двух точек и чужой вид - не добавляются; слои едут при отражении', () => {
  let d = P.newPhoto({ width: 100, height: 50 });
  const t = P.addLayer(d, 'text', { text: 'Привет', size: 9, color: 'red', bold: false, outline: null, x: 0.2, y: 0.3, anim: { in: 'fade' } });
  d = t.doc;
  assert.equal(d.layers[0].size, 0.5);
  assert.equal(d.layers[0].color, '#ffffff');
  assert.equal(d.layers[0].bold, false);
  assert.equal(d.layers[0].outline, null);
  assert.equal(d.layers[0].x, 0.2);
  assert.ok(!('anim' in d.layers[0]));
  d = P.addLayer(d, 'sticker', { sticker: 'нет', size: 99 }).doc;
  assert.equal(d.layers[1].sticker, 'star');
  assert.equal(d.layers[1].size, 2);
  d = P.addLayer(d, 'shape', { shape: 'ellipse', fill: '#00FF00', stroke: 'x' }).doc;
  assert.deepEqual([d.layers[2].fill, d.layers[2].stroke], ['#00ff00', null]);
  assert.equal(P.addLayer(d, 'shape', { fill: null, stroke: null }).doc.layers[3].stroke, '#ffffff', 'без заливки и обводки - обводка');
  assert.equal(P.addLayer(d, 'draw', { pts: [[0.1, 0.1]] }).id, null);
  assert.equal(P.addLayer(d, 'видео').id, null);
  d = P.addLayer(d, 'draw', { pts: [[0.1, 0.1], [0.9, 0.2], ['x', 1]], width: 5 }).doc;
  assert.equal(d.layers[3].pts.length, 2);
  assert.equal(d.layers[3].width, 0.2);
  const ids = d.layers.map((l) => l.id);
  assert.deepEqual(P.moveLayer(d, ids[0], 1).layers.map((l) => l.id), [ids[1], ids[0], ids[2], ids[3]]);
  assert.equal(P.moveLayer(d, ids[0], -1), d);
  assert.equal(P.moveLayer(d, 99, 1), d);
  const u = P.updateLayer(d, ids[0], { text: 'Пока', rot: 400, opacity: -1, kind: 'sticker' });
  assert.deepEqual([u.layers[0].text, u.layers[0].rot, u.layers[0].opacity, u.layers[0].kind], ['Пока', 180, 0, 'text']);
  assert.equal(P.updateLayer(d, 99, {}), d);
  assert.equal(P.removeLayer(d, ids[1]).layers.length, 3);
  assert.equal(P.removeLayer(d, 99), d);
  const f = P.flip(d, 'h');
  assert.equal(f.layers[0].x, 0.8);
  assert.equal(f.layers[3].pts[0][0], 0.9);
  const b = P.layerBox(d.layers[3], 100, 50);
  assert.ok(Math.abs(b.w - 80) < 1e-6 && Math.abs(b.cx - 50) < 1e-6);
  assert.deepEqual(P.layerBox(d.layers[1], 100, 50), { cx: 50, cy: 25, w: 100, h: 100 });
  assert.equal(P.layerBox(d.layers[2], 100, 50).w, 30);
  assert.equal(P.layerBox(d.layers[0], 100, 50).h, 25);
});

test('файл рецепта: сохранить - открыть = то же (случайные рецепты); битый файл - ошибка; мусор в полях - в границах', () => {
  const r = rng(2012);
  for (let k = 0; k < 150; k++) {
    let d = P.newPhoto({ name: `ф${k}.jpg`, width: r.int(10, 5000), height: r.int(10, 5000) });
    if (r() < 0.5) d = P.rotate(d, r() < 0.5 ? 1 : -1);
    if (r() < 0.3) d = P.flip(d, 'h');
    d = P.setAspect(d, r.pick(Object.keys(P.ASPECTS)));
    d = P.setCrop(d, { x: r() * 0.3, y: r() * 0.3, w: 0.3 + r() * 0.6, h: 0.3 + r() * 0.6 });
    d = P.setStraighten(d, r() * 20 - 10);
    d = P.setColor(d, { bright: r.int(-50, 50), sat: r.int(-50, 50) });
    if (r() < 0.5) d = P.setFilter(d, 'warm', r.int(0, 100));
    if (r() < 0.5) d = P.setCurve(d, [[0, 10], [128, r.int(100, 160)], [255, 250]]);
    d = P.setFx(d, r.pick(P.FX), r.int(1, 100));
    d = P.addHeal(d, { x: r(), y: r(), r: 0.05 });
    d = P.addLayer(d, r.pick(['text', 'sticker', 'shape']), { x: r(), y: r() }).doc;
    d = P.addLayer(d, 'draw', { pts: [[r(), r()], [r(), r()]] }).doc;
    const back = P.loadPhoto(P.savePhoto(d));
    assert.deepEqual(back, { ...d, nextId: back.nextId, layers: d.layers.map((l, i) => ({ ...l, id: back.layers[i].id })) });
  }
  assert.throws(() => P.loadPhoto('{'), /bad-project/);
  assert.throws(() => P.loadPhoto({ kind: 'video-project', v: 1 }), /bad-project/);
  const d = P.loadPhoto({ kind: 'photo-project', v: 1, w: -5, h: 'x', rot: 45, aspect: 'нет', straighten: 400, fx: { blur: 5, grain: 999 }, heal: 'x', layers: [null, { kind: 'text', text: 5 }], luts: { lut1: { text: 'битый' } }, lut: { id: 'lut1' } });
  assert.deepEqual([d.w, d.h, d.rot, d.aspect, d.straighten], [1, 1, 0, 'free', 45]);
  assert.deepEqual(d.fx, { grain: 100 });
  assert.deepEqual(d.luts, {});
  assert.equal(d.lut, null);
  assert.equal(d.layers.length, 1);
  assert.equal(d.layers[0].text, '5');
});

test('пачка: рецепт на фото другого размера - тот же цвет, эффекты, поворот и слои, рамка подогнана под пропорцию, ретуши нет', () => {
  let d = P.newPhoto({ name: 'a.jpg', width: 400, height: 300 });
  d = P.setAspect(d, '1:1');
  d = P.setColor(d, { bright: 20 });
  d = P.setFx(d, 'vignette', 40);
  d = P.addHeal(d, { x: 0.5, y: 0.5 });
  d = P.rotate(d);
  d = P.addLayer(d, 'text', { text: 'x' }).doc;
  const q = P.recipeFor(d, { name: 'b.jpg', width: 1000, height: 500 });
  assert.deepEqual([q.name, q.w, q.h, q.rot, q.heal.length], ['b.jpg', 1000, 500, 90, 0]);
  assert.deepEqual([q.color, q.fx, q.layers], [d.color, d.fx, d.layers]);
  const [W, H] = P.outputSize(q);
  assert.equal(W, H, 'квадрат и на другом фото');
  assert.equal(P.recipeFor(P.newPhoto(), { name: 'c', width: 10, height: 10 }).crop, null);
});

test('экспорт: длинная сторона не больше выбранной, пропорция та же, больше исходного - нет; имя «имя-photo.формат»', () => {
  assert.deepEqual(P.exportSize([4000, 3000], 1920), [1920, 1440]);
  assert.deepEqual(P.exportSize([3000, 4000], 1920), [1440, 1920]);
  assert.deepEqual(P.exportSize([800, 600], 1920), [800, 600]);
  assert.deepEqual(P.exportSize([800, 600], 'orig'), [800, 600]);
  assert.deepEqual(P.exportSize([1, 9000], 800), [1, 800]);
  assert.equal(P.exportName('Отпуск.JPEG', 'webp'), 'Отпуск-photo.webp');
  assert.equal(P.exportName('', 'png'), 'photo-photo.png');
  assert.equal(P.exportName('.jpg', 'jpg'), 'photo-photo.jpg');
});

test('место ретуши: точка итога -> точка исходника (после выпрямления и кадра) - там, где рисует сборка', () => {
  const r = rng(2014);
  for (let k = 0; k < 60; k++) {
    const W = 80, H = 60;
    const tx = r.int(25, 55), ty = r.int(20, 40);
    // яркая метка 3x3 на тёмном
    const src = img(W, H, (x, y) => (Math.abs(x - tx) <= 1 && Math.abs(y - ty) <= 1 ? [255, 255, 255] : [0, 0, 0]));
    let d = P.newPhoto({ width: W, height: H });
    d = P.setStraighten(d, r() * 20 - 10);
    d = P.setCrop(d, { x: 0.1 + r() * 0.1, y: 0.1 + r() * 0.1, w: 0.7, h: 0.7 });
    const out = P.renderPhoto(d, src);
    // самая яркая точка итога
    let best = -1, bx = 0, by = 0;
    for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) { const v = px(out, x, y)[0]; if (v > best) { best = v; bx = x; by = y; } }
    if (best < 60) continue;
    const [u, v] = P.toSource(d, (bx + 0.5) / out.width, (by + 0.5) / out.height);
    assert.ok(Math.abs(u * W - (tx + 0.5)) < 2.5 && Math.abs(v * H - (ty + 0.5)) < 2.5, `${u * W},${v * H} != ${tx},${ty}`);
  }
  const d = P.newPhoto({ width: 10, height: 10 });
  assert.deepEqual(P.toSource(d, 0.25, 0.75), [0.25, 0.75]);
});

test('убрать фон: прозрачно, где маска - фон; без маски или выключено - как было; «Увеличить ×2» - вдвое, не больше 8192', () => {
  const src = img(4, 2, () => [200, 100, 50]);
  const mask = Uint8Array.from([255, 255, 0, 0, 255, 255, 0, 0]);
  const d = P.setCutout(P.newPhoto({ width: 4, height: 2 }), true);
  const out = P.renderPhoto(d, src, { mask });
  assert.deepEqual([px(out, 0, 0)[3], px(out, 3, 0)[3], px(out, 1, 1)[3]], [255, 0, 255]);
  assert.ok(same(P.renderPhoto(d, src), src));
  assert.ok(same(P.renderPhoto(P.setCutout(d, false), src, { mask }), src));
  assert.equal(P.loadPhoto(P.savePhoto(d)).cutout, true);
  assert.deepEqual(P.exportSize([1000, 500], 'x2'), [2000, 1000]);
  assert.deepEqual(P.exportSize([6000, 3000], 'x2'), [8192, 4096]);
  assert.deepEqual(P.exportSize([9000, 3000], 'x2'), [9000, 3000]);
});
