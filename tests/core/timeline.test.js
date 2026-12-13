// Законы ядра видеоредактора: длительность, обрезка, разрез, переходы, отмена, сохранение, план ffmpeg
import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import { exportPlan, atempoChain } from '../../web/core/editplan.js';

const EPS = 1e-6;
const near = (a, b, m = '') => assert.ok(Math.abs(a - b) < EPS, `${m} ${a} != ${b}`);

// Случайный проект: клипы видео и картинки, обрезки, скорости, переходы, звук и подписи
function randomProject(r) {
  let p = T.newProject(['16:9', '9:16', '1:1'][Math.floor(r() * 3)]);
  const n = 1 + Math.floor(r() * 6);
  for (let i = 0; i < n; i++) {
    const image = r() < 0.25;
    p = T.addClip(p, { src: `f${i}`, name: `f${i}`, kind: image ? 'image' : 'video', dur: 0.2 + r() * 20, hasAudio: r() < 0.7 });
    const c = p.video[p.video.length - 1];
    p = T.trimClip(p, c.id, r() * c.dur * 0.5, c.dur * (0.5 + r() * 0.5));
    p = T.setSpeed(p, c.id, 0.1 + r() * 5);
    if (r() < 0.6) p = T.setTransition(p, c.id, T.TRANSITIONS[Math.floor(r() * 2)], r() * 3);
  }
  for (let i = 0; i < Math.floor(r() * 3); i++) {
    p = T.addAudio(p, { src: `m${i}`, name: `m${i}`, dur: 1 + r() * 30, start: r() * 10 });
    p = T.updateAudio(p, p.audio[p.audio.length - 1].id, { volume: r() * 3, fadeIn: r() * 5, fadeOut: r() * 5, in: r() * 2 });
  }
  for (let i = 0; i < Math.floor(r() * 3); i++) p = T.addText(p, { text: `t${i}`, start: r() * 8, end: r() * 12 });
  return p;
}

test('закон: длительность видео = сумма длин клипов минус перекрытия переходов', () => {
  const r = rng(11);
  for (let k = 0; k < 400; k++) {
    const p = randomProject(r);
    const sum = p.video.reduce((s, c) => s + T.clipLen(c), 0);
    const ov = p.video.reduce((s, c, i) => s + T.overlapAt(p.video, i), 0);
    near(T.videoDuration(p), sum - ov, 'длительность');
    // клипы идут без дыр: начало следующего = конец прошлого минус перекрытие
    const l = T.layout(p);
    for (let i = 1; i < l.length; i++) near(l[i].start, l[i - 1].end - l[i].overlap, 'стык');
    assert.ok(T.duration(p) >= T.videoDuration(p) - EPS);
  }
});

test('закон: перекрытие перехода не длиннее половины каждого соседа, у первого клипа перехода нет', () => {
  const r = rng(12);
  for (let k = 0; k < 300; k++) {
    const p = randomProject(r);
    assert.equal(T.overlapAt(p.video, 0), 0);
    assert.equal(p.video[0].trans, null);
    for (let i = 1; i < p.video.length; i++) {
      const ov = T.overlapAt(p.video, i);
      assert.ok(ov <= T.clipLen(p.video[i]) / 2 + EPS && ov <= T.clipLen(p.video[i - 1]) / 2 + EPS && ov <= T.TRANS_MAX);
    }
  }
  let p = T.addClip(T.newProject(), { src: 'a', dur: 5 });
  assert.equal(T.setTransition(p, p.video[0].id, 'fade', 1), p, 'первому клипу переход не ставится');
  p = T.addClip(p, { src: 'b', dur: 5 });
  p = T.setTransition(p, p.video[1].id, 'fade', 1);
  assert.equal(T.setTransition(p, p.video[1].id, 'нет', 1).video[1].trans, null, 'неизвестный переход - снять');
  p = T.moveClip(p, p.video[1].id, 0);
  assert.equal(p.video[0].trans, null, 'переставленный в начало клип теряет переход');
  p = T.removeClip(T.setTransition(p, p.video[1].id, 'slide', 1), p.video[0].id);
  assert.equal(p.video[0].trans, null, 'после удаления первого - тоже');
});

test('закон: обрезка не выходит за клип и не короче MIN_LEN', () => {
  const r = rng(13);
  for (let k = 0; k < 1000; k++) {
    let p = T.addClip(T.newProject(), { src: 'a', dur: 0.1 + r() * 30, kind: r() < 0.2 ? 'image' : 'video' });
    const id = p.video[0].id;
    p = T.trimClip(p, id, (r() - 0.3) * 40, (r() - 0.3) * 40);
    if (r() < 0.5) p = T.trimClip(p, id, r() * 40, null);
    const c = p.video[0];
    assert.ok(c.in >= 0 && c.out <= c.dur + EPS && c.out - c.in >= T.MIN_LEN - EPS, JSON.stringify(c));
  }
  const p = T.newProject();
  assert.equal(T.trimClip(p, 99, 0, 1), p, 'нет клипа - проект тот же');
});

test('закон: разрез сохраняет длительность и исходник; переход остаётся у левой половины', () => {
  const r = rng(14);
  for (let k = 0; k < 400; k++) {
    const p = randomProject(r);
    const t = r() * T.videoDuration(p);
    const q = T.splitAt(p, t);
    near(T.videoDuration(q), T.videoDuration(p), 'длительность после разреза');
    if (q === p) continue;
    assert.equal(q.video.length, p.video.length + 1);
    const i = q.video.findIndex((c, j) => p.video[j]?.id !== c.id || p.video[j].out !== c.out);
    const [a, b] = [q.video[i], q.video[i + 1]];
    near(a.out, b.in, 'шов');
    assert.equal(b.trans, null);
    assert.deepEqual(a.trans, p.video[i].trans);
    assert.notEqual(a.id, b.id);
  }
  const one = T.addClip(T.newProject(), { src: 'a', dur: 4 });
  assert.equal(T.splitAt(one, 0.01), one, 'у самого края не режем');
  assert.equal(T.splitAt(one, 10), one);
});

test('закон: отмена возвращает ровно прежний проект, повтор - ровно отменённый', () => {
  const r = rng(15);
  const ops = [
    (p) => T.addClip(p, { src: 'x', dur: 1 + r() * 9 }),
    (p) => (p.video.length ? T.removeClip(p, p.video[Math.floor(r() * p.video.length)].id) : p),
    (p) => (p.video.length ? T.moveClip(p, p.video[0].id, Math.floor(r() * 5)) : p),
    (p) => T.splitAt(p, r() * T.videoDuration(p)),
    (p) => (p.video.length ? T.setSpeed(p, p.video[p.video.length - 1].id, r() * 4) : p),
    (p) => T.addText(p, { text: 'a', start: r() * 3 }),
    (p) => T.setAspect(p, '9:16'),
  ];
  for (let run = 0; run < 60; run++) {
    let h = T.createHistory(T.newProject());
    const states = [JSON.stringify(h.present)];
    for (let k = 0; k < 25; k++) {
      const before = h;
      h = T.commit(h, ops[Math.floor(r() * ops.length)](h.present));
      if (h !== before) states.push(JSON.stringify(h.present));
    }
    for (let k = states.length - 2; k >= 0; k--) { h = T.undo(h); assert.equal(JSON.stringify(h.present), states[k]); }
    assert.equal(T.undo(h), h, 'отменять нечего');
    for (let k = 1; k < states.length; k++) { h = T.redo(h); assert.equal(JSON.stringify(h.present), states[k]); }
    assert.equal(T.redo(h), h, 'повторять нечего');
  }
  let h = T.createHistory(T.newProject(), 3);
  for (let k = 0; k < 6; k++) h = T.commit(h, T.addText(h.present, { text: String(k) }));
  assert.equal(h.past.length, 3, 'история не растёт без края');
  assert.equal(T.commit(h, h.present), h, 'пустая правка не пишется');
  const u = T.undo(h);
  assert.equal(T.commit(u, T.addText(u.present, {})).future.length, 0, 'новая правка стирает повтор');
});

test('закон: правка не меняет прежний проект (неизменяемость)', () => {
  const r = rng(16);
  for (let k = 0; k < 200; k++) {
    const p = randomProject(r);
    const snap = JSON.stringify(p);
    T.splitAt(p, r() * 5); T.removeClip(p, p.video[0].id); T.moveClip(p, p.video[0].id, 3);
    T.updateAudio(p, p.audio[0]?.id, { volume: 0 }); T.updateText(p, p.text[0]?.id, { text: 'x' });
    assert.equal(JSON.stringify(p), snap);
  }
});

test('закон: кадр в момент t - клип, чьё время идёт, исходник внутри обрезки; переход смешивает 0..1', () => {
  const r = rng(17);
  for (let k = 0; k < 300; k++) {
    const p = randomProject(r);
    const d = T.videoDuration(p);
    for (let s = 0; s < 20; s++) {
      const t = r() * d;
      const f = T.frameAt(p, t);
      assert.ok(f.aT >= f.a.in - EPS && f.aT <= f.a.out + EPS);
      if (f.b) { assert.ok(f.mix >= -EPS && f.mix <= 1 + EPS); assert.ok(f.bT >= f.b.in - EPS && f.bT <= f.b.out + EPS); }
    }
    assert.equal(T.frameAt(p, -1), null);
    assert.equal(T.frameAt(p, d + 1), null);
  }
  assert.equal(T.frameAt(T.newProject(), 0), null);
  // ровно в конце - последний клип
  const p = T.addClip(T.newProject(), { src: 'a', dur: 2 });
  assert.equal(T.frameAt(p, 2).a.id, p.video[0].id);
});

test('закон: звук - затухания вместе не длиннее куска, громкость 0..2, кусок внутри файла', () => {
  const r = rng(18);
  for (let k = 0; k < 500; k++) {
    let p = T.addAudio(T.newProject(), { src: 'm', dur: 0.2 + r() * 20, start: (r() - 0.2) * 9 });
    const id = p.audio[0].id;
    p = T.updateAudio(p, id, { in: (r() - 0.2) * 25, out: (r() - 0.2) * 25, volume: (r() - 0.3) * 5, fadeIn: r() * 30, fadeOut: r() * 30, start: (r() - 0.5) * 9 });
    const a = p.audio[0];
    const len = a.out - a.in;
    assert.ok(a.start >= 0 && a.in >= 0 && a.out <= a.dur + EPS && len >= T.MIN_LEN - EPS);
    assert.ok(a.volume >= 0 && a.volume <= 2);
    assert.ok(a.fadeIn + a.fadeOut <= len + EPS);
    // громкость по времени: не выше заданной, 0 вне куска, по краям с затуханием - 0
    for (let s = 0; s < 10; s++) assert.ok(T.audioGain(a, a.start + r() * len) <= a.volume + EPS);
    assert.equal(T.audioGain(a, a.start - 0.01), 0);
    if (a.fadeIn > 0) near(T.audioGain(a, a.start), 0);
    if (a.fadeOut > 0) near(T.audioGain(a, a.start + len), 0);
  }
  const p = T.addAudio(T.newProject(), { src: 'm', dur: 5 });
  assert.equal(T.updateAudio(p, 99, {}), p);
  assert.equal(T.removeAudio(p, 99), p);
  assert.equal(T.removeAudio(p, p.audio[0].id).audio.length, 0);
});

test('закон: подпись - конец после начала, размер 12..200, цвет и место только из допустимых', () => {
  const r = rng(19);
  for (let k = 0; k < 300; k++) {
    let p = T.addText(T.newProject(), { text: 'a', start: (r() - 0.3) * 10, end: (r() - 0.3) * 10 });
    const id = p.text[0].id;
    p = T.updateText(p, id, { start: (r() - 0.3) * 10, end: (r() - 0.3) * 10, size: r() * 400, color: r() < 0.5 ? '#AbCdEf' : 'red', pos: r() < 0.5 ? 'top' : 'left', font: r() < 0.5 ? 'serif' : 'comic' });
    const x = p.text[0];
    assert.ok(x.start >= 0 && x.end >= x.start + T.MIN_LEN - EPS && x.size >= 12 && x.size <= 200);
    assert.match(x.color, /^#[0-9a-f]{6}$/);
    assert.ok(T.TEXT_POS.includes(x.pos) && T.FONTS.includes(x.font));
    assert.deepEqual(T.textsAt(p, x.start).map((y) => y.id), [id]);
    assert.deepEqual(T.textsAt(p, x.end), []);
  }
  const p = T.addText(T.newProject(), { text: 'a' });
  assert.equal(T.updateText(p, 5, {}), p);
  assert.equal(T.removeText(p, 5), p);
  assert.equal(T.removeText(p, p.text[0].id).text.length, 0);
});

test('закон: проект сохраняется и открывается без потерь (кроме файлов), чужой файл - ошибка', () => {
  const r = rng(20);
  for (let k = 0; k < 200; k++) {
    const p = randomProject(r);
    const q = T.loadProject(T.saveProject(p));
    near(T.duration(q), T.duration(p), 'длительность после открытия');
    assert.deepEqual(q.video.map((c) => [c.name, c.kind, c.in, c.out, c.speed, c.trans]), p.video.map((c) => [c.name, c.kind, c.in, c.out, c.speed, c.trans]));
    assert.deepEqual(q.text.map((x) => [x.text, x.start, x.end, x.size]), p.text.map((x) => [x.text, x.start, x.end, x.size]));
    assert.equal(q.aspect, p.aspect);
    assert.deepEqual(T.missingSources(q).sort(), [...p.video, ...p.audio].map((x) => x.name).sort());
    let z = q;
    for (const name of T.missingSources(q)) z = T.attachSource(z, name, { file: name });
    assert.deepEqual(T.missingSources(z), []);
  }
  for (const bad of ['{', '[]', '{"kind":"x"}', '{"kind":"video-project","v":2,"video":[],"audio":[],"text":[]}', 'null']) {
    assert.throws(() => T.loadProject(bad), /bad-project/);
  }
});

test('закон: скорость 0,25..4, соотношение только из списка, вставка по месту', () => {
  let p = T.addClip(T.newProject('2:1'), { src: 'a', dur: 3 });
  assert.equal(p.aspect, '16:9');
  const id = p.video[0].id;
  assert.equal(T.setSpeed(p, id, 99).video[0].speed, 4);
  assert.equal(T.setSpeed(p, id, 0).video[0].speed, 0.25);
  assert.equal(T.setSpeed(p, id, 'x').video[0].speed, 1);
  assert.equal(T.setClipVolume(p, id, 7).video[0].volume, 2);
  assert.equal(T.setAspect(p, '4:3'), p);
  assert.equal(T.setAspect(p, '1:1').aspect, '1:1');
  p = T.addClip(p, { src: 'b', dur: 1 }, 0);
  assert.equal(p.video[0].src, 'b');
  assert.equal(T.moveClip(p, 999, 0), p);
  assert.equal(T.removeClip(p, 999), p);
  const img = T.addClip(T.newProject(), { src: 'i', kind: 'image' }).video[0];
  assert.equal(img.out - img.in, T.IMAGE_LEN);
  assert.equal(img.hasAudio, false);
});

test('закон плана ffmpeg: вход на каждый клип, кусок звука и подпись; длина итога = длительность проекта', () => {
  const r = rng(21);
  for (let k = 0; k < 300; k++) {
    const p = randomProject(r);
    const files = { video: p.video.map((c, i) => `v${i}.mp4`), audio: p.audio.map((a, i) => `a${i}.mp3`), text: p.text.map((x, i) => `t${i}.png`) };
    const plan = exportPlan(p, files);
    assert.equal(plan.args.filter((x) => x === '-i').length, p.video.length + p.audio.length + p.text.length);
    assert.equal(plan.inputs, p.video.length + p.audio.length + p.text.length);
    near(plan.duration, T.duration(p));
    const g = plan.args[plan.args.indexOf('-filter_complex') + 1];
    // переходов столько, сколько клипов с перекрытием; склеек встык - остальные
    const withOv = p.video.filter((c, i) => T.overlapAt(p.video, i) > 0).length;
    assert.equal((g.match(/xfade=/g) || []).length, withOv);
    assert.equal((g.match(/concat=n=2:v=1/g) || []).length, Math.max(0, p.video.length - 1 - withOv));
    assert.equal((g.match(/overlay=0:0/g) || []).length, p.text.length);
    // переход начинается там, где на таймлайне начинается клип, и длится его перекрытие
    const lay = T.layout(p);
    const fades = [...g.matchAll(/xfade=transition=\w+:duration=([\d.]+):offset=([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    const want = lay.filter((x) => x.overlap > 0).map((x) => [x.overlap, x.start]);
    assert.equal(fades.length, want.length);
    fades.forEach(([d, o], i) => { assert.ok(Math.abs(d - want[i][0]) < 2e-3 && Math.abs(o - want[i][1]) < 2e-3, `переход ${i}: ${d}@${o} вместо ${want[i]}`); });
    // каждая метка, которую читают, где-то создана
    const made = new Set();
    for (const seg of g.split(';')) {
      const ins = [...seg.match(/^(\[[^\]]+\])*/)[0].matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
      for (const x of ins) if (!/^\d+:/.test(x)) assert.ok(made.has(x), `метка ${x} читается раньше, чем создана`);
      made.add(seg.match(/\[([^\]]+)\]$/)[1]);
    }
    assert.equal(plan.args.at(-1), 'out.mp4');
    const [w, h] = T.ASPECTS[p.aspect];
    assert.ok(g.includes(`scale=${w}:${h}`) || !p.video.length);
  }
  assert.throws(() => exportPlan(T.newProject(), { video: [], audio: [], text: [] }), /empty-project/);
  // только музыка: чёрный кадр на всю длину
  const m = T.addAudio(T.newProject(), { src: 'm', dur: 4 });
  assert.match(exportPlan(m, { video: [], audio: ['m.mp3'], text: [] }).args.join(' '), /color=c=black/);
});

test('закон: atempo - произведение множителей равно скорости, каждый в 0,5..2', () => {
  for (const s of [0.25, 0.3, 0.5, 0.9, 1, 1.5, 2, 3, 4]) {
    const parts = atempoChain(s).map((x) => +x.split('=')[1]);
    assert.ok(parts.every((x) => x >= 0.5 && x <= 2));
    near(parts.reduce((a, b) => a * b, 1), s);
  }
  assert.deepEqual(atempoChain(1), []);
});
