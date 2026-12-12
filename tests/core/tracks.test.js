// Законы этапа 2 редактора (дорожки): проект v2, дорожки сколько угодно, поверх (картинка в картинке), звук
// отдельно от видео, заглушить / скрыть / замок / громкость дорожки, перевод проекта v1 в v2
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as K from '../../web/core/tracks.js';
import { removeClips, snapPoints } from '../../web/core/snap.js';
import { removeSelection } from '../../web/core/strip.js';

const EPS = 1e-6;
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Случайный проект v2: главная, 0-2 дорожки поверх, 1-3 звука, 1-2 подписей
export function project(r) {
  let p = T.newProject(pick(r, ['16:9', '9:16', '1:1']));
  for (let i = 0; i < 1 + Math.floor(r() * 4); i++) {
    p = T.addClip(p, { src: `v${i}`, name: `v${i}.mp4`, kind: r() < 0.2 ? 'image' : 'video', dur: 0.5 + r() * 8 });
    const c = p.video.at(-1);
    if (r() < 0.4) p = T.setSpeed(p, c.id, 0.5 + r() * 2);
    if (r() < 0.3) p = T.setTransition(p, c.id, 'fade', r());
  }
  for (let i = 0; i < Math.floor(r() * 3); i++) p = K.addTrack(p, 'overlay');
  for (let i = 0; i < Math.floor(r() * 3); i++) p = K.addTrack(p, 'audio');
  if (r() < 0.5) p = K.addTrack(p, 'text');
  for (let i = 0; i < Math.floor(r() * 4); i++) {
    const tr = K.tracksOf(p, 'overlay');
    p = K.addOverlay(p, { src: `o${i}`, name: `o${i}.mp4`, kind: r() < 0.3 ? 'image' : 'video', dur: 0.5 + r() * 6 }, { track: tr.length ? pick(r, tr).id : undefined, start: r() * 6 });
    const o = p.overlay.at(-1);
    p = K.updateOverlay(p, o.id, { x: r(), y: r(), scale: 0.1 + r() * 1.5, opacity: r(), speed: 0.5 + r() * 2 });
  }
  for (let i = 0; i < Math.floor(r() * 4); i++) p = T.addAudio(p, { src: `a${i}`, name: `a${i}.wav`, dur: 0.5 + r() * 6, start: r() * 6, track: pick(r, K.tracksOf(p, 'audio')).id });
  for (let i = 0; i < Math.floor(r() * 3); i++) { const s = r() * 6; p = T.addText(p, { text: `t${i}`, start: s, end: s + 1, track: pick(r, K.tracksOf(p, 'text')).id }); }
  return p;
}

test('новый проект - v2: главная дорожка, по одной звука и подписей; звук и подпись встают на них', () => {
  let p = T.newProject();
  assert.equal(p.v, 2);
  assert.deepEqual(p.tracks.map((t) => t.kind), ['main', 'audio', 'text']);
  p = T.addAudio(p, { src: 'a', dur: 2 });
  p = T.addText(p, { text: 'x' });
  assert.equal(p.audio[0].track, K.firstTrack(p, 'audio').id);
  assert.equal(p.text[0].track, K.firstTrack(p, 'text').id);
  assert.equal(K.withTracks(p), p, 'v2 уже с дорожками - не трогается');
  // чужая дорожка (не того вида) не подходит
  assert.equal(T.addAudio(p, { src: 'a', dur: 1, track: K.firstTrack(p, 'text').id }), p);
});

test('дорожки: добавить сколько угодно, главную и последнюю звука/подписей не удалить, с дорожкой уходит только её', () => {
  const r = rng(31);
  for (let k = 0; k < 200; k++) {
    const p = project(r);
    assert.equal(K.removeTrack(p, K.MAIN), p);
    assert.equal(K.addTrack(p, 'main'), p, 'вторую главную не добавить');
    const ids = new Set(p.tracks.map((t) => t.id));
    assert.equal(ids.size, p.tracks.length, 'id дорожек не повторяются');
    for (const it of [...p.overlay, ...p.audio, ...p.text]) assert.ok(ids.has(it.track), 'предмет на существующей дорожке');
    const t = pick(r, p.tracks.filter((x) => x.kind !== 'main'));
    const q = K.removeTrack(p, t.id);
    const items = K.ITEMS_OF[t.kind];
    if (t.kind !== 'overlay' && K.tracksOf(p, t.kind).length < 2) { assert.equal(q, p); continue; }
    assert.ok(!q.tracks.some((x) => x.id === t.id));
    assert.deepEqual(q[items].map((x) => x.id), p[items].filter((x) => x.track !== t.id).map((x) => x.id));
    for (const other of ['video', 'overlay', 'audio', 'text'].filter((x) => x !== items)) assert.equal(q[other], p[other]);
  }
});

test('замок: любая правка предмета на запертой дорожке - тот же проект; снял замок - правится', () => {
  const r = rng(32);
  for (let k = 0; k < 150; k++) {
    let p = project(r);
    for (const t of p.tracks) p = K.setTrack(p, t.id, { locked: true });
    const c = p.video[0], a = p.audio[0], x = p.text[0], o = p.overlay[0];
    const edits = [
      (q) => T.trimClip(q, c.id, c.in + 0.1, c.out), (q) => T.setSpeed(q, c.id, 2), (q) => T.removeClip(q, c.id), (q) => T.moveClip(q, c.id, 5),
      (q) => T.splitAt(q, T.videoDuration(q) / 2), (q) => T.addClip(q, { src: 'z', dur: 2 }), (q) => T.setTransition(q, c.id, 'fade'),
      (q) => removeClips(q, q.video.map((v) => v.id)),
      (q) => T.addAudio(q, { src: 'z', dur: 1 }), (q) => T.addText(q, { text: 'z' }),
    ];
    if (a) edits.push((q) => T.updateAudio(q, a.id, { start: 3 }), (q) => T.removeAudio(q, a.id));
    if (x) edits.push((q) => T.updateText(q, x.id, { text: 'zz' }), (q) => T.removeText(q, x.id));
    if (o) edits.push((q) => K.updateOverlay(q, o.id, { x: 0.1 }), (q) => K.removeOverlay(q, o.id), (q) => K.moveToTrack(q, 'overlay', o.id, K.addTrack(q, 'overlay').tracks.at(-1).id));
    if (c.hasAudio) edits.push((q) => K.detachAudio(q, 'video', c.id));
    for (const e of edits) assert.equal(e(p), p);
    const all = [...p.video.map((v) => ({ track: 'video', id: v.id })), ...p.overlay.map((v) => ({ track: 'overlay', id: v.id })), ...p.audio.map((v) => ({ track: 'audio', id: v.id })), ...p.text.map((v) => ({ track: 'text', id: v.id }))];
    assert.deepEqual(K.unlocked(p, all), []);
    assert.equal(removeSelection(p, all).video, p.video);
    // открыли главную - клип режется
    const q = K.setTrack(p, K.MAIN, { locked: false });
    assert.notEqual(T.trimClip(q, c.id, c.in + 0.05, c.out - 0.05), q);
  }
});

test('удаление со сдвигом: запертые дорожки стоят на месте, остальное едет; поверх едет вместе с главной', () => {
  const r = rng(33);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    if (p.video.length < 2) continue;
    const lockedT = pick(r, p.tracks.filter((t) => t.kind !== 'main'));
    p = K.setTrack(p, lockedT.id, { locked: true });
    const q = removeClips(p, [p.video[0].id]);
    const cut = T.layout(p)[0].len;
    for (const items of ['overlay', 'audio', 'text']) {
      for (const it of q[items]) {
        const was = p[items].find((x) => x.id === it.id);
        if (it.track === lockedT.id) assert.equal(it.start, was.start, 'запертая не едет');
        else if (was.start >= cut - EPS) assert.ok(it.start <= was.start + EPS && it.start >= was.start - cut - EPS, `${items} едет не дальше удалённого куска`);
      }
    }
  }
});

test('поверх: в кадре только видимые дорожки, снизу вверх по порядку дорожек; время исходника внутри обрезки', () => {
  const r = rng(34);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    if (!p.overlay.length) p = K.addOverlay(p, { src: 'x', dur: 3 }, { start: 0 });
    const hidden = r() < 0.5 ? pick(r, K.tracksOf(p, 'overlay')).id : null;
    if (hidden) p = K.setTrack(p, hidden, { hidden: true });
    const order = K.tracksOf(p, 'overlay').map((t) => t.id);
    for (let s = 0; s < 20; s++) {
      const t = r() * (T.duration(p) + 1);
      const vis = K.overlaysAt(p, t);
      const want = p.overlay.filter((o) => o.track !== hidden && t >= o.start && t < o.start + K.overlayLen(o));
      assert.deepEqual(vis.map((v) => v.o.id).sort(), want.map((o) => o.id).sort());
      for (let i = 1; i < vis.length; i++) assert.ok(order.indexOf(vis[i - 1].o.track) <= order.indexOf(vis[i].o.track), 'снизу вверх');
      for (const v of vis) assert.ok(v.srcT >= v.o.in - EPS && v.srcT <= v.o.out + EPS);
    }
    assert.ok(T.duration(p) >= Math.max(0, ...p.overlay.map((o) => o.start + K.overlayLen(o))) - EPS, 'проект не короче своих предметов поверх');
  }
});

test('поверх: границы положения, размера, прозрачности; прямоугольник в кадре по центру x, y и вписан при scale 1', () => {
  const r = rng(35);
  let p = K.addOverlay(T.newProject(), { src: 's', dur: 4 });
  const id = p.overlay[0].id;
  for (let k = 0; k < 300; k++) {
    p = K.updateOverlay(p, id, { x: r() * 3 - 1, y: r() * 3 - 1, scale: r() * 6 - 1, opacity: r() * 3 - 1, speed: r() * 10, volume: r() * 5 - 1, in: r() * 5 - 1, out: r() * 6 - 1, start: r() * 4 - 2 });
    const o = p.overlay[0];
    assert.ok(o.x >= 0 && o.x <= 1 && o.y >= 0 && o.y <= 1 && o.opacity >= 0 && o.opacity <= 1);
    assert.ok(o.scale >= K.SCALE[0] && o.scale <= K.SCALE[1] && o.speed >= T.SPEEDS[0] && o.speed <= T.SPEEDS[1]);
    assert.ok(o.in >= 0 && o.out <= o.dur && o.out - o.in >= T.MIN_LEN - EPS && o.start >= 0);
    const iw = 1 + r() * 4000, ih = 1 + r() * 4000, W = 720 + r() * 1200, H = 720 + r() * 1200;
    const box = K.overlayRect(o, iw, ih, W, H);
    assert.ok(Math.abs(box.x + box.w / 2 - o.x * W) < 1e-6 && Math.abs(box.y + box.h / 2 - o.y * H) < 1e-6, 'центр в x, y');
    assert.ok(Math.abs(box.w / box.h - iw / ih) < 1e-6, 'пропорции исходника');
    const fit = K.overlayRect({ ...o, scale: 1 }, iw, ih, W, H);
    assert.ok(fit.w <= W + 1e-6 && fit.h <= H + 1e-6 && (Math.abs(fit.w - W) < 1e-6 || Math.abs(fit.h - H) < 1e-6), 'scale 1 - вписан в кадр');
  }
});

test('звук отдельно: кусок на дорожке звука там же и той же длины, у клипа звук выключен, повтор - ничего; громкость не удваивается', () => {
  const r = rng(36);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    const items = r() < 0.5 || !p.overlay.length ? 'video' : 'overlay';
    const c = pick(r, p[items]);
    const q = K.detachAudio(p, items, c.id);
    if (!c.hasAudio) { assert.equal(q, p); continue; }
    const a = q.audio.at(-1);
    assert.equal(q.audio.length, p.audio.length + 1);
    assert.equal(K.trackOf(q, a.track).kind, 'audio');
    const start = items === 'video' ? T.layout(p).find((x) => x.id === c.id).start : c.start;
    const len = items === 'video' ? T.clipLen(c) : K.overlayLen(c);
    assert.ok(Math.abs(a.start - start) < EPS && Math.abs(K.audioLen(a) - len) < EPS, 'там же и той же длины');
    assert.equal(a.src, c.src);
    assert.ok(q[items].find((x) => x.id === c.id).audioOff);
    assert.equal(K.detachAudio(q, items, c.id), q, 'второй раз - ничего');
    assert.ok(Math.abs(T.duration(q) - T.duration(p)) < EPS, 'длина проекта та же');
    // отмена возвращает прежний проект
    assert.equal(T.undo(T.commit(T.createHistory(p), q)).present, p);
    // запертые дорожки звука - новая своя
    let lockedAll = p;
    for (const t of K.tracksOf(p, 'audio')) lockedAll = K.setTrack(lockedAll, t.id, { locked: true });
    const z = K.detachAudio(lockedAll, items, c.id);
    const named = K.detachAudio(lockedAll, items, c.id, { track: K.firstTrack(lockedAll, 'audio').id });
    assert.ok(!K.trackOf(named, named.audio.at(-1).track).locked, 'названа запертая - кладётся на новую');
    assert.ok(!K.trackOf(z, z.audio.at(-1).track).locked);
  }
});

test('дорожка: заглушить - 0, громкость 0..2; перенос предмета только на дорожку того же вида', () => {
  const r = rng(37);
  for (let k = 0; k < 200; k++) {
    let p = project(r);
    if (!p.audio.length) continue;
    const a = p.audio[0];
    const t = K.itemTrack(p, 'audio', a.id);
    p = K.setTrack(p, t.id, { volume: r() * 5 - 1 });
    const v = K.trackOf(p, t.id).volume;
    assert.ok(v >= 0 && v <= 2);
    assert.equal(K.trackGain(p, 'audio', a.id), v);
    assert.equal(K.trackGain(K.setTrack(p, t.id, { muted: true }), 'audio', a.id), 0);
    const other = K.addTrack(p, 'audio');
    const dest = other.tracks.at(-1).id;
    const moved = K.moveToTrack(other, 'audio', a.id, dest);
    assert.equal(moved.audio.find((x) => x.id === a.id).track, dest);
    assert.equal(K.moveToTrack(other, 'audio', a.id, K.firstTrack(other, 'text').id), other, 'на дорожку подписей нельзя');
    assert.equal(K.moveToTrack(other, 'audio', a.id, 'нет'), other);
  }
  assert.equal(K.setTrack(T.newProject(), 'нет', { muted: true }).tracks.length, 3);
});

test('магнит v2: края предметов поверх и звука со скоростью - точки привязки', () => {
  const r = rng(38);
  for (let k = 0; k < 100; k++) {
    const p = project(r);
    const pts = snapPoints(p);
    const has = (v) => pts.some((q) => Math.abs(q - v) < 0.001);
    for (const o of p.overlay) assert.ok(has(o.start) && has(o.start + K.overlayLen(o)));
    for (const a of p.audio) assert.ok(has(a.start) && has(a.start + K.audioLen(a)));
  }
});

test('сохранить и открыть v2: то же самое без файлов; v1 открывается в v2 с тем же содержимым и длиной', () => {
  const r = rng(39);
  const strip = (p) => JSON.parse(JSON.stringify({ ...p, video: p.video.map(({ src, ...x }) => x), overlay: p.overlay.map(({ src, ...x }) => x), audio: p.audio.map(({ src, ...x }) => x) }));
  const shape = (p) => ({
    aspect: p.aspect, d: Math.round(T.duration(p) * 1000),
    tracks: p.tracks.map(({ id, ...t }) => t),
    video: p.video.map(({ id, src, ...x }) => x),
    overlay: p.overlay.map(({ id, src, track, ...x }) => ({ ...x, t: p.tracks.findIndex((k) => k.id === track) })),
    audio: p.audio.map(({ id, src, track, ...x }) => ({ ...x, t: p.tracks.findIndex((k) => k.id === track) })),
    text: p.text.map(({ id, track, ...x }) => ({ ...x, t: p.tracks.findIndex((k) => k.id === track) })),
  });
  for (let k = 0; k < 150; k++) {
    let p = project(r);
    for (const t of p.tracks) if (r() < 0.3) p = K.setTrack(p, t.id, { muted: r() < 0.5, hidden: r() < 0.5, locked: r() < 0.5, volume: r() * 2 });
    if (p.video[0].hasAudio && !K.trackOf(p, K.MAIN).locked) p = K.detachAudio(p, 'video', p.video[0].id);
    const q = T.loadProject(T.saveProject(p));
    { const A = shape(q), B = shape(strip(p)); for (const key of Object.keys(B)) assert.deepEqual(A[key], B[key], key); }
    assert.deepEqual(T.missingSources(q).sort(), [...new Set([...p.video, ...p.overlay, ...p.audio].map((x) => x.name))].sort());
  }
  // v1 (как сохранял FormatBox до 12.12)
  for (let k = 0; k < 100; k++) {
    let v1 = { v: 1, aspect: '16:9', nextId: 1, video: [], audio: [], text: [] };
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) v1 = { ...v1, video: [...v1.video, { id: i + 1, name: `c${i}.mp4`, kind: 'video', dur: 4, in: r(), out: 2 + r() * 2, speed: 1, volume: 1, trans: null, hasAudio: true }] };
    v1.audio = [{ id: 10, name: 'm.wav', dur: 5, in: 0, out: 3, start: r() * 3, volume: 0.8, fadeIn: 0.2, fadeOut: 0.3 }];
    v1.text = [{ id: 11, text: 'привет', start: 1, end: 2, size: 40, color: '#ffd60a', pos: 'top', font: 'serif' }];
    const q = T.loadProject(JSON.stringify({ app: 'FormatBox', kind: 'video-project', ...v1 }));
    assert.equal(q.v, 2);
    assert.ok(Math.abs(T.duration(q) - T.duration({ ...v1, overlay: [] })) < EPS);
    assert.deepEqual(q.video.map((c) => [c.name, c.in, c.out]), v1.video.map((c) => [c.name, c.in, c.out]));
    assert.equal(q.audio[0].track, K.firstTrack(q, 'audio').id);
    assert.deepEqual([q.audio[0].start, q.audio[0].volume, q.audio[0].fadeIn, q.audio[0].speed], [v1.audio[0].start, 0.8, 0.2, 1]);
    assert.deepEqual([q.text[0].text, q.text[0].color, q.text[0].pos, q.text[0].track], ['привет', '#ffd60a', 'top', K.firstTrack(q, 'text').id]);
  }
  assert.throws(() => T.loadProject('{"kind":"video-project","v":2,"video":[],"audio":[],"text":[]}'), /bad-project/);
  assert.throws(() => T.loadProject('{"kind":"video-project","v":3,"video":[],"audio":[],"text":[]}'), /bad-project/);
});

test('подписи со скрытой дорожки не видны; удаление выделенного поверх', () => {
  let p = T.addText(T.newProject(), { text: 'a', start: 0, end: 2 });
  assert.equal(T.textsAt(p, 1).length, 1);
  p = K.setTrack(p, K.firstTrack(p, 'text').id, { hidden: true });
  assert.equal(T.textsAt(p, 1).length, 0);
  p = K.addOverlay(p, { src: 'o', dur: 2 });
  const q = removeSelection(p, [{ track: 'overlay', id: p.overlay[0].id }]);
  assert.equal(q.overlay.length, 0);
});

// ---------- план экспорта v2 ----------
import { exportPlan } from '../../web/core/editplan.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findFfmpeg, probe } from '../../electron/backend/ffmpeg.js';

const filesOf = (p) => ({ video: p.video.map((c, i) => `v${i}.mp4`), overlay: p.overlay.map((o, i) => `o${i}.mp4`), audio: p.audio.map((a, i) => `a${i}.wav`), text: p.text.map((x, i) => `t${i}.png`) });
function graphLabels(g) {
  const made = new Set();
  for (const seg of g.split(';')) {
    const ins = [...seg.match(/^(\[[^\]]+\])*/)[0].matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
    for (const x of ins) if (!/^\d+:/.test(x)) assert.ok(made.has(x), `метка ${x} читается раньше, чем создана`);
    made.add(seg.match(/\[([^\]]+)\]$/)[1]);
  }
}

test('план v2: вход на каждый предмет (кроме заглушённого звука), поверх - только видимые, по порядку дорожек; скрытые подписи не входят', () => {
  const r = rng(40);
  for (let k = 0; k < 300; k++) {
    let p = project(r);
    for (const t of p.tracks) if (r() < 0.25) p = K.setTrack(p, t.id, { muted: r() < 0.5, hidden: r() < 0.5, volume: r() < 0.2 ? 0 : 0.5 + r() });
    if (r() < 0.4 && p.video[0].hasAudio && !K.trackOf(p, K.MAIN).locked) p = K.detachAudio(p, 'video', p.video[0].id);
    for (const x of p.audio) if (r() < 0.5) p = T.updateAudio(p, x.id, { speed: pick(r, [0.5, 1.5, 2, 3]) });
    const plan = exportPlan(p, filesOf(p));
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    const tp = (id) => K.trackOf(p, id);
    const audioIn = p.audio.filter((a) => !tp(a.track).muted && tp(a.track).volume > 0).length;
    const textIn = p.text.filter((x) => !tp(x.track).hidden).length;
    assert.equal(plan.inputs, p.video.length + p.overlay.length + audioIn + textIn);
    assert.equal(plan.args.filter((x) => x === '-i').length, plan.inputs);
    graphLabels(g);
    const vis = p.overlay.filter((o) => !tp(o.track).hidden);
    assert.equal((g.match(/overlay=x=/g) || []).length, vis.length, 'поверх - только видимые');
    const order = K.tracksOf(p, 'overlay').map((t) => t.id);
    const drawn = [...g.matchAll(/\]\[o(\d+)\]overlay/g)].map((m) => p.overlay[+m[1]].track);
    for (let i = 1; i < drawn.length; i++) assert.ok(order.indexOf(drawn[i - 1]) <= order.indexOf(drawn[i]), 'снизу вверх');
    // скорость куска звука - atempo в его цепочке (метка [mK])
    p.audio.forEach((a, k) => {
      const seg = g.split(';').find((x) => x.endsWith(`[m${k}]`));
      if (!seg) return;
      assert.equal(/atempo=/.test(seg), Math.abs((a.speed || 1) - 1) > 1e-9, `скорость звука ${k}`);
    });
    // звук отключённого клипа и заглушённой главной не звучит
    const main = tp(K.MAIN);
    p.video.forEach((c, i) => {
      const own = new RegExp(`\\[${i}:a\\]`).test(g);
      assert.equal(own, Boolean(c.hasAudio && c.kind !== 'image' && !c.audioOff && !main.muted && main.volume > 0), `звук клипа ${i}`);
    });
    if (main.hidden && p.video.length) assert.match(g, /drawbox=c=black:t=fill/);
    near(plan.duration, T.duration(p));
  }
});
function near(a, b) { assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`); }

const ff = await findFfmpeg();
test('план v2 на настоящем ffmpeg: поверх, заглушённая дорожка, отделённый звук, скорость звука - файл собирается нужной длины', { skip: ff ? false : 'ffmpeg not installed', timeout: 240000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-tr-'));
  try {
    const fix = (f) => path.join(import.meta.dirname, '..', 'fixtures', f);
    for (const [from, to] of [['clip.mp4', 'v0.mp4'], ['photo.jpg', 'v1.jpg'], ['short.mp4', 'o0.mp4'], ['photo.jpg', 'o1.jpg'], ['tone.wav', 'a0.wav'], ['tone.wav', 'a1.wav']]) fs.copyFileSync(fix(from), path.join(dir, to));
    let p = T.newProject('9:16');
    p = T.addClip(p, { src: 'v0', name: 'clip.mp4', dur: 3 });
    p = T.addClip(p, { src: 'v1', name: 'photo.jpg', kind: 'image' });
    p = T.setTransition(p, p.video[1].id, 'fade', 0.5);
    p = K.addOverlay(p, { src: 'o0', name: 'short.mp4', dur: 1 }, { start: 0.5 });
    p = K.updateOverlay(p, p.overlay[0].id, { x: 0.3, y: 0.25, scale: 0.4, opacity: 0.7, speed: 0.5 });
    p = K.addOverlay(p, { src: 'o1', name: 'photo.jpg', kind: 'image' }, { start: 4 });
    p = K.detachAudio(p, 'video', p.video[0].id);
    p = T.updateAudio(p, p.audio[0].id, { speed: 2 });
    p = T.addAudio(p, { src: 'a0', name: 'tone.wav', dur: 2, start: 1 });
    p = K.addTrack(p, 'audio');
    p = T.addAudio(p, { src: 'a1', name: 'tone.wav', dur: 2, start: 2, track: p.tracks.at(-1).id });
    p = K.setTrack(p, p.tracks.at(-1).id, { muted: true });
    p = T.addText(p, { text: 'x', start: 0, end: 1 });
    const files = { video: ['v0.mp4', 'v1.jpg'], overlay: ['o0.mp4', 'o1.jpg'], audio: ['v0.mp4', 'a0.wav', 'a1.wav'], text: ['t0.png'] };
    // подпись - прозрачный PNG во весь кадр
    assert.equal(spawnSync(ff.bin, ['-hide_banner', '-y', '-f', 'lavfi', '-i', 'color=c=white@0.0:s=720x1280,format=rgba', '-frames:v', '1', path.join(dir, 't0.png')]).status, 0);
    const plan = exportPlan(p, files, { output: 'out.mp4' });
    const r = spawnSync(ff.bin, plan.args, { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr.split('\n').slice(-15).join('\n'));
    const info = await probe(ff.bin, path.join(dir, 'out.mp4'));
    assert.ok(Math.abs(info.duration - T.duration(p)) < 0.15, `${info.duration} != ${T.duration(p)}`);
    assert.equal(`${info.width}x${info.height}`, '720x1280');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('withTracks: проект v1 в памяти -> v2 (по дорожке звука и подписей, всё старое на них), второй раз - без изменений', () => {
  const v1 = { v: 1, aspect: '16:9', nextId: 5, video: [], audio: [{ id: 1, start: 0, in: 0, out: 1, dur: 1 }], text: [{ id: 2, text: 'a', start: 0, end: 1 }] };
  const p = K.withTracks(v1);
  assert.equal(p.v, 2);
  assert.deepEqual(p.tracks.map((t) => t.kind), ['main', 'audio', 'text']);
  assert.equal(p.audio[0].track, K.firstTrack(p, 'audio').id);
  assert.equal(p.audio[0].speed, 1);
  assert.equal(p.text[0].track, K.firstTrack(p, 'text').id);
  assert.deepEqual(p.overlay, []);
  assert.equal(K.withTracks(p), p);
  assert.equal(v1.v, 1, 'старый не меняется');
});

test('фон в видео: клип переходит на копию куска - с 0, та же длина на шкале, место, эффекты; метка alpha переживает сохранение и даёт декодер libvpx-vp9; запертая дорожка - без изменений', async () => {
  const { exportPlan } = await import('../../web/core/editplan.js');
  let p = T.newProject('16:9');
  p = T.addClip(p, { src: 'v', name: 'bg.mp4', dur: 10 });
  p = K.addOverlay(p, { src: 'o', name: 'man.mp4', dur: 8 }, { start: 1 });
  const id = p.overlay[0].id;
  p = K.updateOverlay(p, id, { in: 2, out: 5, x: 0.3 });
  p = K.setFx(p, 'overlay', id, { flipH: true });
  const len0 = K.overlayLen(p.overlay[0]);
  const q = K.swapSource(p, 'overlay', id, { src: 'cut', name: 'man-bg.webm', dur: 3.02, hasAudio: true });
  const o = q.overlay[0];
  assert.deepEqual([o.src, o.name, o.in, o.start, o.x, o.flipH, o.alpha], ['cut', 'man-bg.webm', 0, 1, 0.3, true, true]);
  assert.ok(Math.abs(K.overlayLen(o) - len0) < 1e-9, 'длина на шкале та же');
  assert.equal(K.swapSource(q, 'overlay', id, { src: 'x', dur: 0 }), q, 'пустая копия - без изменений');
  const back = T.loadProject(T.saveProject(q));
  assert.equal(back.overlay[0].alpha, true);
  const files = { video: ['bg.mp4'], overlay: ['man-bg.webm'], audio: [], text: [] };
  const args = exportPlan(back, files).args;
  const at = args.indexOf('man-bg.webm');
  assert.deepEqual(args.slice(at - 3, at), ['-c:v', 'libvpx-vp9', '-i']);
  assert.ok(!exportPlan(p, { ...files, overlay: ['man.mp4'] }).args.includes('libvpx-vp9'), 'обычный клип - обычный декодер');
  const locked = K.setTrack(p, p.overlay[0].track, { locked: true });
  assert.equal(K.swapSource(locked, 'overlay', id, { src: 'cut', dur: 3 }), locked);
  const img = K.addOverlay(p, { src: 'i', name: 'a.png', kind: 'image' });
  assert.equal(K.swapSource(img, 'overlay', img.overlay[1].id, { src: 'cut', dur: 3 }), img, 'картинка - не видео');
});
