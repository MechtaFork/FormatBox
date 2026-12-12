// Законы каталога форматов (сетка выбора «во что», поиск, строка «из - в», быстрые пары)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../web/core/catalog.js';
import { targetsFor, kindOf, FORMATS } from '../../web/core/formats.js';

test('закон: сетка - каждый формат ровно в одной группе своего вида, порядок видов постоянный', () => {
  for (const desktop of [false, true]) {
    const all = C.allTargets({ desktop });
    const groups = C.groupFormats(all);
    assert.deepEqual(groups.flatMap((g) => g.list).sort(), all.filter((x) => C.KINDS.includes(kindOf(x))).sort());
    for (const g of groups) for (const x of g.list) assert.equal(kindOf(x), g.kind);
    assert.deepEqual(groups.map((g) => g.kind), C.KINDS.filter((k) => groups.some((g) => g.kind === k)));
    assert.ok(groups.every((g) => g.list.length > 0));
  }
  assert.deepEqual(C.groupFormats([]), []);
  assert.deepEqual(C.groupFormats(['gcode']), [], 'не показываемые виды не попадают в сетку');
});

test('закон: всё из «в любой формат» умеет хоть один вход; входы - только известные виды', () => {
  const all = C.allTargets();
  for (const to of all) assert.ok(Object.keys(FORMATS).some((from) => targetsFor(from).includes(to)), to);
  for (const s of C.allSources()) assert.ok(C.KINDS.includes(kindOf(s)));
  assert.ok(C.allTargets({ desktop: true }).length >= all.length);
});

test('закон: поиск - пустой находит всё; найденное содержит слово в имени, синониме или виде', () => {
  const all = C.allTargets({ desktop: true });
  assert.deepEqual(C.searchFormats(all, ''), all);
  assert.deepEqual(C.searchFormats(all, '   '), all);
  assert.ok(C.searchFormats(all, 'jpeg').includes('jpg'));
  assert.ok(C.searchFormats(all, '.PNG').includes('png'));
  assert.ok(C.searchFormats(all, 'музыка').includes('mp3'));
  assert.ok(C.searchFormats(all, 'word').includes('docx'));
  assert.deepEqual(C.searchFormats(all, 'видео').map(kindOf).filter((k) => k !== 'video'), []);
  assert.ok(C.searchFormats(all, '3d').every((x) => kindOf(x) === 'mesh'));
  assert.deepEqual(C.searchFormats(all, 'qqqzzz'), []);
  assert.ok(C.matches('mp3', 'MP3 музыка'), 'несколько слов - все должны найтись');
  assert.ok(!C.matches('mp3', 'mp3 видео'));
});

test('закон: пара «из - в» верна ровно тогда, когда программа это умеет; цель файла - желанная, если можно', () => {
  for (const from of ['', ...C.allSources()]) {
    for (const to of C.allTargets({ desktop: true })) {
      const ok = C.canConvert(from, to);
      const real = from ? targetsFor(from).includes(to) : C.allTargets().includes(to);
      assert.equal(ok, real, `${from} -> ${to}`);
    }
  }
  assert.equal(C.canConvert('mp4', ''), false);
  assert.equal(C.targetFor({ ext: 'mp4' }, 'mp3', 'webm'), 'mp3');
  assert.equal(C.targetFor({ ext: 'png' }, 'mp3', 'jpg'), 'jpg', 'картинку в mp3 нельзя - обычная цель');
  assert.equal(C.targetFor({ ext: 'png' }, '', 'jpg'), 'jpg');
  for (const [a, b] of C.popularPairs()) assert.ok(C.canConvert(a, b));
  assert.ok(C.popularPairs().length >= 6);
});

test('закон: цель по умолчанию - доступная и не тот же формат, если есть другой (mp4 -> mp3, а не mp4)', () => {
  for (const desktop of [false, true]) {
    for (const ext of [...C.allSources(), 'gcode']) {
      const to = C.defaultTargetFor(ext, { desktop });
      const list = targetsFor(ext, { desktop });
      if (ext === 'gcode') { assert.equal(to, 'gcode'); continue; }
      if (!list.length) { assert.equal(to, null, ext); continue; }
      assert.ok(list.includes(to), `${ext} -> ${to}`);
      if (list.some((x) => x !== ext)) assert.notEqual(to, ext, `${ext}: та же цель`);
    }
  }
  assert.equal(C.defaultTargetFor('mp4'), 'mp3');
  assert.equal(C.defaultTargetFor('mov'), 'mp4');
  assert.equal(C.defaultTargetFor('png'), 'webp');
  assert.equal(C.defaultTargetFor('xyz'), null);
});

test('пустой конвертер: каждый вид - свои форматы (не больше 6 на виду) и «ещё N» ровно до полного числа', async () => {
  const { kindsOverview, KINDS, SHOW } = await import('../../web/core/catalog.js');
  const { FORMATS } = await import('../../web/core/formats.js');
  const o = kindsOverview();
  assert.deepEqual(o.map((k) => k.kind), KINDS);
  for (const k of o) {
    const all = Object.keys(FORMATS).filter((x) => FORMATS[x].kind === k.kind);
    assert.ok(k.shown.length <= SHOW && k.shown.length > 0);
    assert.ok(k.shown.every((x) => FORMATS[x].kind === k.kind));
    assert.equal(k.shown.length + k.more, all.length);
  }
});
