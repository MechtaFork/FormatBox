// Законы живого фона стартового экрана (лента с карточками файлов и коробка FormatBox)
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import { PAIRS, BELT, BELT_NARROW, MESH_FROM_IMAGE, realPair, createConveyor, step, cardView, hiddenShare } from '../../web/core/conveyor.js';
import { presetsFor } from '../../web/core/presets.js';
import { kindOf } from '../../web/core/formats.js';

const EPS = 1e-9;
const left = (st, c) => c.x - st.belt.card / 2;
const right = (st, c) => c.x + st.belt.card / 2;

test('закон: лента показывает только настоящие превращения (targetsFor или «В 3D из картинки»)', () => {
  for (const p of PAIRS) assert.ok(realPair(p), `${p.from} -> ${p.to} программа не умеет`);
  assert.ok(!realPair({ from: 'mp3', to: 'stl' }));
  assert.ok(!realPair({ from: 'pdf', to: 'mp4' }));
  assert.ok(realPair({ from: 'jpg', to: 'glb' }), 'картинка -> модель через «В 3D из картинки»');
  assert.deepEqual(MESH_FROM_IMAGE.map(kindOf), MESH_FROM_IMAGE.map(() => 'mesh'));
});

test('закон: подпись набора у пары - настоящий набор с тем же форматом (или литофания)', () => {
  for (const p of PAIRS.filter((x) => x.note)) {
    if (p.note === 'litho') { assert.equal(kindOf(p.from), 'image'); continue; }
    const preset = presetsFor(kindOf(p.from)).find((x) => x.id === p.note);
    assert.ok(preset, `нет набора ${p.note} для ${p.from}`);
    assert.equal(preset.to, p.to, `набор ${p.note} даёт ${preset.to}, а не ${p.to}`);
  }
});

test('закон: на ленте все виды файлов - видео, звук, картинки, документы, архивы, 3D', () => {
  const kinds = new Set(PAIRS.flatMap((p) => [kindOf(p.from), kindOf(p.to)]));
  for (const k of ['video', 'audio', 'image', 'doc', 'archive', 'mesh']) assert.ok(kinds.has(k), k);
});

for (const [name, belt] of [['широкая', BELT], ['телефон', BELT_NARROW]]) {
test(`закон (${name}): карточки не налезают друг на друга и идут слева направо (20 лент, случайный шаг кадра)`, () => {
  const r = rng(7);
  for (let seed = 1; seed <= 20; seed++) {
    const st = createConveyor({ seed, belt });
    const prevX = new Map();
    for (let n = 0; n < 1500; n++) {
      step(st, r() < 0.05 ? r() * 3 : r() * 0.05);
      for (let i = 1; i < st.cards.length; i++) {
        const gap = left(st, st.cards[i]) - right(st, st.cards[i - 1]);
        assert.ok(gap >= st.belt.gap - EPS, `зазор ${gap.toFixed(4)} < ${st.belt.gap} (зерно ${seed}, кадр ${n})`);
      }
      for (const c of st.cards) {
        if (prevX.has(c.id)) assert.ok(c.x >= prevX.get(c.id), 'карточка поехала назад');
        prevX.set(c.id, c.x);
      }
    }
  }
});

test(`закон (${name}): формат меняется только в коробке - до неё старый, после новый, внутри не виден`, () => {
  const st = createConveyor({ seed: 3, belt });
  const seen = new Map();
  for (let n = 0; n < 4000; n++) {
    step(st, 1 / 60);
    for (const c of st.cards) {
      const v = cardView(st, c);
      if (right(st, c) <= st.belt.box - st.belt.boxHalf) assert.deepEqual([v.stage, v.ext], ['in', c.from]);
      else if (left(st, c) >= st.belt.box + st.belt.boxHalf) assert.deepEqual([v.stage, v.ext], ['out', c.to]);
      else assert.equal(v.stage, 'box');
      assert.equal(v.kind, kindOf(v.ext));
      const h = hiddenShare(st, c);
      assert.ok(h >= 0 && h <= 1);
      if (v.stage !== 'box') assert.equal(h, 0);
      else assert.ok(h > 0);
      const order = seen.get(c.id) || [];
      if (order[order.length - 1] !== v.stage) order.push(v.stage);
      seen.set(c.id, order);
    }
  }
  // целиком прошедшие карточки: только in -> box -> out
  const full = [...seen.values()].filter((o) => o.includes('out') && o[0] === 'in');
  assert.ok(full.length > 10);
  for (const o of full) assert.deepEqual(o, ['in', 'box', 'out']);
});

test(`закон (${name}): лента не пустеет - на экране всегда есть карточки, просвет не больше двух мест`, () => {
  for (let seed = 1; seed <= 10; seed++) {
    const st = createConveyor({ seed, belt });
    for (let n = 0; n < 3000; n++) {
      step(st, 1 / 30);
      const xs = [0, ...st.cards.flatMap((c) => [left(st, c), right(st, c)]), 1].map((x) => Math.max(0, Math.min(1, x)));
      let worst = 0;
      for (let i = 0; i + 1 < xs.length; i += 2) worst = Math.max(worst, xs[i + 1] - xs[i]);
      assert.ok(worst <= 2 * (st.belt.card + st.belt.gap * 2.6), `просвет ${worst.toFixed(3)} (зерно ${seed})`);
      assert.ok(st.cards.length >= 3);
    }
  }
});
}

test('закон: за долгую работу проходят все пары, уходящие карточки убираются (память не растёт)', () => {
  const st = createConveyor({ seed: 11 });
  const pairs = new Set();
  let most = 0;
  for (let n = 0; n < 60 * 600; n++) {
    step(st, 1 / 60);
    for (const c of st.cards) pairs.add(`${c.from}>${c.to}`);
    most = Math.max(most, st.cards.length);
  }
  assert.equal(pairs.size, new Set(PAIRS.map((p) => `${p.from}>${p.to}`)).size);
  assert.ok(st.delivered > 100);
  assert.ok(most <= Math.ceil(1 / (BELT.card + BELT.gap)) + 3, `карточек ${most}`);
  assert.equal(st.spawned - st.delivered, st.cards.length);
});

test('закон: одно зерно - одна и та же лента; шаг кадра зажат (отрицательный и огромный dt)', () => {
  const a = createConveyor({ seed: 5 });
  const b = createConveyor({ seed: 5 });
  for (let n = 0; n < 500; n++) { step(a, 0.02); step(b, 0.02); }
  assert.deepEqual(a.cards, b.cards);
  const c = createConveyor({ seed: 5 });
  const xs = c.cards.map((x) => x.x);
  step(c, -5);
  assert.deepEqual(c.cards.map((x) => x.x), xs);
  step(c, 100);
  assert.ok(Math.abs(c.t - 0.25) < EPS);
  const empty = createConveyor({ seed: 2, fill: false });
  assert.equal(empty.cards.length, 0);
  step(empty, 0.01);
  assert.equal(empty.cards.length, 1);
  assert.equal(typeof empty.busy, 'number');
});
