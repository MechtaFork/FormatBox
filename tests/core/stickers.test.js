// Законы этапа 7в редактора (стикеры и фигуры): имя файла - всё о стикере (туда и обратно), фигуры - простые
// многоугольники в квадрате 0..1 без самопересечений, симметричные там, где должны; проект со стикером
// сохраняется и открывается (стикер без файла - «нет источника», окно рисует его по имени)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import * as S from '../../web/core/stickers.js';

const SW = ['#ffffff', '#111111', '#ffd60a', '#ff4d6d', '#4cc9f0', '#80ed99', '#b388ff', '#ff9f1c'];

test('имя стикера: туда и обратно для каждого вида и цвета; смайл без цвета; чужие имена - null', () => {
  assert.ok(S.STICKERS.length >= 20);
  for (const id of S.STICKERS) for (const c of SW) {
    const n = S.stickerName(id, c);
    assert.match(n, /^sticker-[a-z0-9]+-([0-9a-f]{6}|emoji)\.png$/);
    assert.deepEqual(S.parseSticker(n), { id, color: S.isEmoji(id) ? null : c });
  }
  assert.equal(S.stickerName('star', 'red'), 'sticker-star-ffd60a.png');
  for (const bad of ['', 'clip.png', 'sticker-star-ffd60a.jpg', 'sticker-nope-ffffff.png', 'sticker-star-emoji.png', 'sticker-e1f600-ffffff.png', 'sticker-e1f601-emoji.png', 'sticker-star-FFD60A.png'])
    assert.equal(S.parseSticker(bad), null, bad);
  assert.equal(S.emojiChar('e1f525'), '🔥');
});

const cross = (a, b, c, d) => {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
  // стороны на одной прямой, налезающие друг на друга (контур «сложился»), - тоже пересечение
  if (o(a, b, c) === 0 && o(a, b, d) === 0) {
    const ax = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? 0 : 1;
    const [p0, p1] = [Math.min(a[ax], b[ax]), Math.max(a[ax], b[ax])], [q0, q1] = [Math.min(c[ax], d[ax]), Math.max(c[ax], d[ax])];
    return Math.min(p1, q1) - Math.max(p0, q0) > 1e-9;
  }
  return false;
};
test('фигуры: точки в квадрате 0..1, контур без самопересечений, площадь разумная; симметрия - у симметричных', () => {
  const MIRROR_X = ['rect', 'round', 'circle', 'star', 'heart', 'burst', 'cross'];
  const MIRROR_Y = ['rect', 'round', 'circle', 'arrow', 'cross'];
  for (const id of S.SHAPES) {
    const pts = S.shapePoints(id);
    assert.ok(pts.length >= 3, id);
    for (const [x, y] of pts) assert.ok(x >= 0 && x <= 1 && y >= 0 && y <= 1, `${id}: ${x},${y}`);
    for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) {
      if (i === 0 && j === pts.length - 1) continue;
      assert.ok(!cross(pts[i], pts[(i + 1) % pts.length], pts[j], pts[(j + 1) % pts.length]), `${id}: пересекаются стороны ${i} и ${j}`);
    }
    const a = S.area(pts);
    assert.ok(a > 0.12 && a < 0.75, `${id}: площадь ${a}`);
    let mx = 0, my = 0, n = 0;
    for (let y = 0.025; y < 1; y += 0.05) for (let x = 0.025; x < 1; x += 0.05) {
      const v = S.inside(pts, x, y);
      if (v !== S.inside(pts, 1 - x, y)) mx++;
      if (v !== S.inside(pts, x, 1 - y)) my++;
      n++;
    }
    if (MIRROR_X.includes(id)) assert.ok(mx / n < 0.02, `${id}: не симметрична слева-справа (${mx})`);
    if (MIRROR_Y.includes(id)) assert.ok(my / n < 0.02, `${id}: не симметрична сверху-снизу (${my})`);
  }
  // своё у каждой: центр звезды, сердца, круга и крестика - внутри; у стрелки острие справа
  for (const id of ['star', 'heart', 'circle', 'cross', 'rect', 'burst']) assert.ok(S.inside(S.shapePoints(id), 0.5, 0.5), id);
  assert.ok(S.inside(S.shapePoints('arrow'), 0.9, 0.5) && !S.inside(S.shapePoints('arrow'), 0.1, 0.25));
  assert.ok(!S.inside(S.shapePoints('cross'), 0.5, 0.12) && S.inside(S.shapePoints('cross'), 0.22, 0.22) && !S.inside(S.shapePoints('cross'), 0.12, 0.12));
  assert.ok(S.inside(S.shapePoints('bubble'), 0.28, 0.8));
  assert.deepEqual(S.shapePoints('мусор'), []);
});

test('проект со стикером: сохраняется и открывается; без файла стикер - в «нет источника» по своему имени', () => {
  let p = T.addClip(T.newProject(), { src: 'a', name: 'a.mp4', dur: 3 });
  p = K.addOverlay(p, { src: 'm9', name: S.stickerName('heart', '#ff4d6d'), kind: 'image', dur: 3 }, { start: 1 });
  const q = T.loadProject(T.saveProject(p));
  assert.deepEqual(T.missingSources(q), ['a.mp4', 'sticker-heart-ff4d6d.png']);
  assert.deepEqual(S.parseSticker(q.overlay[0].name), { id: 'heart', color: '#ff4d6d' });
  assert.equal(T.attachSource(q, q.overlay[0].name, 'm1').overlay[0].src, 'm1');
});
