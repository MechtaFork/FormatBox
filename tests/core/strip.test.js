// Законы этапа 1 редактора (шкала), часть 2: миниатюры кадров, волна звука, J/K/L, клавиши одной таблицей,
// удаление выделенного на всех дорожках, выделение с Ctrl
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import { thumbTimes, THUMB_STEP, peaks, peakSlice, waveHeight, WAVE_FLOOR, shuttle, SHUTTLE_MAX, KEYS, keyAction, removeSelection, toggleSelect } from '../../web/core/strip.js';
import { removeClips } from '../../web/core/snap.js';

const EPS = 1e-6;

test('миниатюры: ровно столько, сколько помещается (с округлением вверх), по возрастанию, внутри обрезки, с краёв клипа', () => {
  const r = rng(21);
  for (let k = 0; k < 400; k++) {
    const dur = 0.2 + r() * 60;
    const a = r() * dur * 0.8, b = Math.min(dur, a + 0.1 + r() * dur);
    const clip = { in: a, out: b };
    const w = 1 + r() * 3000, tw = 20 + r() * 100;
    const ts = thumbTimes(clip, w, tw);
    assert.equal(ts.length, Math.max(1, Math.ceil(w / tw)));
    for (let i = 0; i < ts.length; i++) {
      assert.ok(ts[i] >= a - EPS && ts[i] <= Math.max(a, b - 0.01) + EPS, 'внутри [in, out)');
      if (i) assert.ok(ts[i] >= ts[i - 1] - EPS, 'по возрастанию');
    }
    // первая - у начала, последняя - у конца (не дальше ячейки и шага округления)
    const cell = ((b - a) * tw) / w;
    assert.ok(ts[0] - a <= cell + THUMB_STEP, 'первая у начала');
    if (ts.length > 2) assert.ok(b - ts.at(-1) <= cell + THUMB_STEP + 0.01, 'последняя у конца');
  }
  assert.deepEqual(thumbTimes({ in: 0, out: 3 }, 0, 50), []);
  assert.deepEqual(thumbTimes({ in: 0, out: 3 }, 100, 0), []);
  // сдвиг масштаба на пиксель не плодит новых мест в кэше: времена кратны шагу
  for (const t of thumbTimes({ in: 0, out: 10 }, 777, 60)) assert.ok(Math.abs(t / THUMB_STEP - Math.round(t / THUMB_STEP)) < 1e-6);
});

test('пики: в каждом куске - наибольшая громкость по всем каналам; тишина - ноль; ничего не теряется', () => {
  const r = rng(22);
  for (let k = 0; k < 200; k++) {
    const len = 1 + Math.floor(r() * 3000), nb = 1 + Math.floor(r() * 200);
    const chs = Array.from({ length: 1 + Math.floor(r() * 2) }, () => Float32Array.from({ length: len }, () => (r() * 2 - 1) * r()));
    const pk = peaks(chs, nb);
    assert.equal(pk.length, nb);
    let all = 0;
    for (const ch of chs) for (const v of ch) all = Math.max(all, Math.abs(v));
    assert.ok(Math.abs(Math.max(...pk) - all) < 1e-6, 'самый громкий отсчёт не теряется');
    for (const v of pk) assert.ok(v >= 0 && v <= 1);
    // каждый кусок не тише любого своего отсчёта
    for (let b = 0; b < nb; b++) {
      const a = Math.floor((b * len) / nb), z = Math.max(a + 1, Math.floor(((b + 1) * len) / nb));
      for (const ch of chs) for (let i = a; i < z && i < len; i++) assert.ok(pk[b] >= Math.abs(ch[i]) - 1e-6);
    }
  }
  assert.deepEqual([...peaks([new Float32Array(500)], 10)], new Array(10).fill(0));
  assert.equal(peaks([], 5).length, 5);
  assert.equal(peaks([new Float32Array(5)], 0).length, 0);
  // перегруз не выше 1
  assert.equal(peaks([Float32Array.from([3, -2])], 1)[0], 1);
});

test('кусок волны: столбец - наибольший пик своего отрезка, щёлочка видна при любом масштабе', () => {
  const r = rng(23);
  for (let k = 0; k < 200; k++) {
    const rate = 50 + Math.floor(r() * 150);
    const pk = Float32Array.from({ length: 100 + Math.floor(r() * 1000) }, () => r() * 0.3);
    const spike = Math.floor(r() * pk.length);
    pk[spike] = 1;
    const dur = pk.length / rate;
    const from = r() * dur * 0.5, to = from + 0.05 + r() * (dur - from);
    const cols = 1 + Math.floor(r() * 400);
    const s = peakSlice(pk, rate, from, to, cols);
    assert.equal(s.length, cols);
    const inside = spike / rate >= from && spike / rate < to - 1 / rate;
    if (inside) assert.equal(Math.max(...s), 1, 'щёлочка не пропала');
    for (const v of s) assert.ok(v >= 0 && v <= 1);
  }
  assert.equal(peakSlice(new Float32Array(10), 10, 1, 1, 5).every((v) => v === 0), true);
  assert.equal(peakSlice(new Float32Array(0), 10, 0, 1, 5).length, 5);
});

test('высота волны: тишина и ниже порога - 0, 0 дБ - вся высота, громче - выше; -20 дБ видно больше половины', () => {
  assert.equal(waveHeight(0), 0); assert.equal(waveHeight(-1), 0); assert.equal(waveHeight(NaN), 0);
  assert.equal(waveHeight(1), 1); assert.equal(waveHeight(5), 1);
  assert.equal(waveHeight(10 ** (WAVE_FLOOR / 20) / 2), 0);
  assert.ok(waveHeight(0.1) > 0.5, 'тихий тон -20 дБ не ниточкой');
  const r = rng(27);
  for (let k = 0; k < 500; k++) {
    const a = r(), b = r();
    const [lo, hi] = a < b ? [a, b] : [b, a];
    assert.ok(waveHeight(lo) <= waveHeight(hi) + 1e-12, 'по возрастанию');
    assert.ok(waveHeight(a) >= 0 && waveHeight(a) <= 1);
  }
});

test('J/K/L: L - вперёд и вдвое быстрее до предела, J - так же назад, K - стоп; смена направления - с ×1', () => {
  let v = 0;
  const seq = [];
  for (const key of ['l', 'l', 'l', 'l', 'l', 'k', 'j', 'j', 'j', 'j', 'j', 'l', 'j']) { v = shuttle(v, key); seq.push(v); }
  assert.deepEqual(seq, [1, 2, 4, 8, 8, 0, -1, -2, -4, -8, -8, 1, -1]);
  const r = rng(24);
  for (let k = 0; k < 500; k++) {
    const from = [0, 1, 2, 4, 8, -1, -2, -4, -8][Math.floor(r() * 9)];
    const key = 'jklx'[Math.floor(r() * 4)];
    const to = shuttle(from, key);
    assert.ok(Math.abs(to) <= SHUTTLE_MAX);
    if (key === 'k') assert.equal(to, 0);
    if (key === 'l') assert.ok(to > 0);
    if (key === 'j') assert.ok(to < 0);
    if (key === 'x') assert.equal(to, from);
  }
});

test('клавиши: одна таблица, у сочетания одно действие; каждое из таблицы находится; S в русской раскладке режет', () => {
  const combo = (x) => `${x.key}|${Boolean(x.ctrl)}|${Boolean(x.shift)}`;
  assert.equal(new Set(KEYS.map(combo)).size, KEYS.length, 'сочетания не повторяются');
  for (const x of KEYS) assert.equal(keyAction({ key: x.key, ctrlKey: Boolean(x.ctrl), shiftKey: Boolean(x.shift) }), x.act);
  assert.equal(keyAction({ key: 'S' }), 'split');
  assert.equal(keyAction({ key: 'ы', code: 'KeyS' }), 'split');
  assert.equal(keyAction({ key: 'о', code: 'KeyJ' }), 'shuttle-j');
  assert.equal(keyAction({ key: 's', ctrlKey: true }), 'save', 'Ctrl+S не режет');
  assert.equal(keyAction({ key: 'z', metaKey: true }), 'undo');
  assert.equal(keyAction({ key: 'Spacebar' }), 'play');
  assert.equal(keyAction({ key: 'Delete', altKey: true }), null);
  assert.equal(keyAction({ key: 'q' }), null);
  assert.equal(keyAction({ key: 'ы', code: 'Digit1' }), null);
  assert.equal(keyAction(), null);
  // что делает окно, есть в таблице: каждое действие - хотя бы одно сочетание
  for (const act of ['play', 'split', 'delete', 'undo', 'redo', 'shuttle-j', 'shuttle-k', 'shuttle-l', 'select-all', 'magnet', 'zoom-in', 'zoom-out']) assert.ok(KEYS.some((x) => x.act === act), act);
});

function project(r) {
  let p = T.newProject();
  for (let i = 0; i < 2 + Math.floor(r() * 5); i++) p = T.addClip(p, { src: `f${i}`, name: `f${i}`, dur: 0.5 + r() * 8 });
  for (let i = 0; i < Math.floor(r() * 4); i++) p = T.addAudio(p, { src: `m${i}`, dur: 1 + r() * 5, start: r() * T.videoDuration(p) });
  for (let i = 0; i < Math.floor(r() * 4); i++) { const s = r() * T.videoDuration(p); p = T.addText(p, { text: `t${i}`, start: s, end: s + 1 }); }
  return p;
}

test('удаление выделенного: уходит ровно выделенное на всех дорожках, видео со сдвигом как у removeClips, отмена возвращает то же', () => {
  const r = rng(25);
  for (let k = 0; k < 300; k++) {
    const p = project(r);
    const sel = [
      ...p.video.filter(() => r() < 0.3).map((c) => ({ track: 'video', id: c.id })),
      ...p.audio.filter(() => r() < 0.5).map((a) => ({ track: 'audio', id: a.id })),
      ...p.text.filter(() => r() < 0.5).map((x) => ({ track: 'text', id: x.id })),
    ];
    const q = removeSelection(p, sel);
    const gone = (track) => new Set(sel.filter((s) => s.track === track).map((s) => s.id));
    for (const track of ['video', 'audio', 'text']) {
      assert.deepEqual(q[track].map((x) => x.id), p[track].filter((x) => !gone(track).has(x.id)).map((x) => x.id), track);
    }
    // звук и подписи, что остались, стоят там же, где их поставил бы removeClips (сдвиг от удалённого видео)
    const ref = removeClips(p, [...gone('video')]);
    for (const a of q.audio) assert.equal(a.start, ref.audio.find((b) => b.id === a.id).start);
    for (const x of q.text) assert.equal(x.start, ref.text.find((y) => y.id === x.id).start);
    const h = T.undo(T.commit(T.createHistory(p), q));
    assert.equal(h.present, p);
  }
  const p = project(rng(26));
  assert.equal(removeSelection(p, []), p);
  const off = removeSelection(p, [{ track: 'video', id: p.video[0].id }], { ripple: false });
  assert.deepEqual(off.audio.map((a) => a.start), p.audio.map((a) => a.start), 'без сдвига звук на месте');
});

test('выделение: щелчок - только он; с Ctrl - добавить, повторно - убрать; порядок прочих не меняется', () => {
  const a = { track: 'video', id: 1 }, b = { track: 'audio', id: 1 }, c = { track: 'text', id: 7 };
  assert.deepEqual(toggleSelect([a, b], c, false), [c]);
  assert.deepEqual(toggleSelect([a, b], c, true), [a, b, c]);
  assert.deepEqual(toggleSelect([a, b, c], { track: 'audio', id: 1 }, true), [a, c]);
  assert.deepEqual(toggleSelect([], a, true), [a]);
  // тот же id на другой дорожке - другой клип
  assert.deepEqual(toggleSelect([a], { track: 'audio', id: 1 }, true), [a, { track: 'audio', id: 1 }]);
});
