// Законы этапа 1 редактора (шкала): привязка к краям и отметке, удаление выделенного со сдвигом (ripple)
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import { snapPoints, snap, snapSpan, removeClips } from '../../web/core/snap.js';

const EPS = 1e-6;
function project(r) {
  let p = T.newProject();
  const n = 2 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    p = T.addClip(p, { src: `f${i}`, name: `f${i}`, kind: r() < 0.2 ? 'image' : 'video', dur: 0.5 + r() * 12 });
    const c = p.video.at(-1);
    p = T.setSpeed(p, c.id, 0.5 + r() * 2);
    if (r() < 0.5) p = T.setTransition(p, c.id, 'fade', r() * 1.5);
  }
  for (let i = 0; i < Math.floor(r() * 4); i++) p = T.addAudio(p, { src: `m${i}`, dur: 1 + r() * 10, start: r() * T.videoDuration(p) });
  for (let i = 0; i < Math.floor(r() * 4); i++) { const s = r() * T.videoDuration(p); p = T.addText(p, { text: `t${i}`, start: s, end: s + 0.5 + r() * 3 }); }
  return p;
}

test('привязка: точка в пределах допуска - ровно на неё (ближайшая), дальше допуска - время не меняется', () => {
  const r = rng(11);
  for (let k = 0; k < 300; k++) {
    const pts = [...new Set(Array.from({ length: 1 + Math.floor(r() * 8) }, () => Math.round(r() * 1000) / 100))].sort((a, b) => a - b);
    const t = r() * 11, tol = r() * 0.5;
    const s = snap(t, pts, tol);
    const near = pts.filter((q) => Math.abs(q - t) <= tol);
    if (!near.length) { assert.equal(s.to, null); assert.equal(s.t, t); continue; }
    assert.ok(pts.includes(s.t));
    for (const q of near) assert.ok(Math.abs(s.t - t) <= Math.abs(q - t) + EPS, 'ближайшая');
  }
});

test('точки привязки: 0, края всех клипов, звука, подписей и отметка; то, что тянут, к себе не липнет', () => {
  const r = rng(12);
  for (let k = 0; k < 100; k++) {
    const p = project(r);
    const l = T.layout(p);
    const pts = snapPoints(p, { playhead: 1.234 });
    const has = (v) => pts.some((q) => Math.abs(q - v) < 0.001);
    assert.ok(has(0) && has(1.234));
    for (const x of l) assert.ok(has(x.start) && has(x.end));
    for (const a of p.audio) assert.ok(has(a.start) && has(a.start + a.out - a.in));
    for (const x of p.text) assert.ok(has(x.start) && has(x.end));
    for (let i = 1; i < pts.length; i++) assert.ok(pts[i] > pts[i - 1], 'по возрастанию, без повторов');
    if (p.audio.length) {
      const a = p.audio[0];
      const own = snapPoints(p, { exclude: [a.id] });
      const others = [...l.flatMap((x) => [x.start, x.end]), ...p.audio.slice(1).flatMap((b) => [b.start, b.start + b.out - b.in]), ...p.text.flatMap((x) => [x.start, x.end]), 0];
      if (!others.some((v) => Math.abs(v - a.start) < 0.001)) assert.ok(!own.some((q) => Math.abs(q - a.start) < 0.001), 'свой край исключён');
    }
  }
});

test('привязка отрезка: ложится тем краем, что ближе к точке, длина не меняется; нечего - на месте', () => {
  const r = rng(13);
  for (let k = 0; k < 300; k++) {
    const pts = Array.from({ length: 1 + Math.floor(r() * 6) }, () => Math.round(r() * 1000) / 100).sort((a, b) => a - b);
    const start = r() * 10, len = 0.1 + r() * 3, tol = r() * 0.4;
    const s = snapSpan(start, len, pts, tol);
    if (s.to === null) { assert.equal(s.start, start); continue; }
    assert.ok(pts.includes(s.to));
    assert.ok(Math.abs(s.start - s.to) < EPS || Math.abs(s.start + len - s.to) < EPS, 'край на точке');
    assert.ok(Math.abs(s.start - start) <= tol + EPS, 'сдвиг не больше допуска');
    const a = snap(start, pts, tol).to, b = snap(start + len, pts, tol).to;
    const best = Math.min(a === null ? Infinity : Math.abs(a - start), b === null ? Infinity : Math.abs(b - start - len));
    assert.ok(Math.abs(s.start - start) <= best + EPS, 'ближним краем');
  }
  // оба края у точек: начало в 0,3 от 1, конец в 0,05 от 5 - ложится концом
  assert.ok(Math.abs(snapSpan(1.3, 3.75, [1, 5], 0.4).start - 1.25) < EPS);
});

test('удаление выделенного со сдвигом: остальные клипы в прежнем порядке, видео не длиннее прежнего, звук и подписи едут со своим клипом', () => {
  const r = rng(14);
  for (let k = 0; k < 300; k++) {
    const p = project(r);
    const ids = p.video.filter(() => r() < 0.4).map((c) => c.id);
    const q = removeClips(p, ids);
    if (!ids.length) { assert.equal(q, p); continue; }
    assert.deepEqual(q.video.map((c) => c.id), p.video.filter((c) => !ids.includes(c.id)).map((c) => c.id));
    assert.equal(q.audio.length, p.audio.length); assert.equal(q.text.length, p.text.length);
    assert.ok(T.videoDuration(q) <= T.videoDuration(p) + EPS);
    const lp = new Map(T.layout(p).map((x) => [x.id, x.start])), lq = T.layout(q);
    // всё, что начиналось внутри оставшегося клипа, стоит относительно его начала там же
    for (const [i, a] of p.audio.entries()) {
      const host = lq.filter((x) => lp.get(x.id) <= a.start + EPS).pop();
      if (host) assert.ok(Math.abs((q.audio[i].start - host.start) - (a.start - lp.get(host.id))) < 1e-6 || q.audio[i].start === 0);
      else assert.ok(Math.abs(q.audio[i].start - a.start) < EPS, 'до первого оставшегося - на месте');
    }
    for (const [i, x] of p.text.entries()) assert.ok(Math.abs((q.text[i].end - q.text[i].start) - (x.end - x.start)) < 1e-6 || q.text[i].start === 0, 'длина подписи та же');
    // без ripple звук и подписи не двигаются
    const s = removeClips(p, ids, { ripple: false });
    assert.deepEqual(s.audio, p.audio); assert.deepEqual(s.text, p.text);
  }
});

test('удаление со сдвигом входит в отмену: undo возвращает ровно прежний проект', () => {
  const r = rng(15);
  for (let k = 0; k < 50; k++) {
    const p = project(r);
    let h = T.createHistory(p);
    h = T.commit(h, removeClips(p, [p.video[0].id]));
    assert.deepEqual(T.undo(h).present, p);
  }
});
