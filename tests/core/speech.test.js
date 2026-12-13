// Законы этапа 12 (ИИ офлайн): разбор ответа whisper-cli, строки субтитров, SRT туда-обратно, тишина по громкости,
// что вырезать (паузы, «эээ»), вырезание со сдвигом (кадр каждого оставшегося момента - тот же), речь после вырезания,
// речь в файле проекта и устаревшая речь, субтитры на новой дорожке.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rng } from '../../web/core/rand.js';
import * as T from '../../web/core/timeline.js';
import * as S from '../../web/core/speech.js';
import { cleanSpeech } from '../../web/core/speechdata.js';
import { setTrack } from '../../web/core/tracks.js';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const EPS = 1e-6;

// Ответ whisper-cli со случайными фразами: токены с пробелом (новое слово) и без (часть слова, знак), служебные
function fakeWhisper(r, { dtw = true } = {}) {
  const transcription = [];
  let t = r() * 2;
  const n = 1 + Math.floor(r() * 8);
  for (let i = 0; i < n; i++) {
    const s = t;
    const tokens = [{ text: '[_BEG_]', offsets: { from: s * 1000, to: s * 1000 }, t_dtw: -1 }];
    let w = s;
    const k = 1 + Math.floor(r() * 12);
    const words = [];
    for (let j = 0; j < k; j++) {
      const word = r.pick(['привет', 'мир', 'quick', 'fox', 'эээ', 'um', 'dog', 'это', 'тест', 'FormatBox']);
      w += 0.1 + r() * 0.6;
      tokens.push({ text: ` ${word.slice(0, 3)}`, offsets: { from: (w - 0.2) * 1000, to: w * 1000 }, t_dtw: dtw ? Math.round(w * 100) : -1 });
      if (word.length > 3) tokens.push({ text: word.slice(3), offsets: { from: w * 1000, to: w * 1000 }, t_dtw: dtw ? Math.round(w * 100) : -1 });
      if (r() < 0.2) tokens.push({ text: r.pick(['.', ',', '?']), offsets: { from: w * 1000, to: w * 1000 }, t_dtw: dtw ? Math.round(w * 100) + 5 : -1 });
      words.push(word);
    }
    const e = w + r() * 0.5;
    tokens.push({ text: '[_TT_100]', offsets: { from: e * 1000, to: e * 1000 }, t_dtw: -1 });
    transcription.push({ offsets: { from: Math.round(s * 1000), to: Math.round(e * 1000) }, text: ` ${words.join(' ')}`, tokens });
    t = e + r() * 3;
  }
  return { result: { language: 'ru' }, transcription };
}

test('whisper: настоящий ответ (-ojf, DTW) - язык, 2 фразы, слова по порядку внутри фраз, без служебных токенов', () => {
  const d = S.parseWhisper(fs.readFileSync(path.join(FIX, 'speech-whisper.json'), 'utf8'));
  assert.equal(d.lang, 'en');
  assert.equal(d.segs.length, 2);
  assert.equal(d.segs[0].text, 'Hello world.');
  assert.deepEqual(d.segs[1].words.map((w) => w.w), ['The', 'quick', 'brown', 'fox', 'jumps', 'over', 'the', 'lazy', 'dog.']);
  // DTW отмечает конец слова: «world» кончается на 1,80 (не 2,00 по токену), «The» - 4,34
  assert.equal(d.segs[0].words[1].e, 1.8);
  assert.equal(d.segs[0].words[1].s, 0.34, 'слово начинается, где кончилось прошлое');
  assert.equal(d.segs[1].words[0].e, 4.34);
  assert.ok(d.segs.every((g) => !g.text.includes('[_')));
});

test('whisper: законы на случайных ответах (с DTW и без) - фразы по порядку, слова внутри своей фразы и по порядку, текст слов = текст фразы', () => {
  const r = rng(1201);
  for (let k = 0; k < 300; k++) {
    const dtw = r() < 0.5;
    const d = S.parseWhisper(JSON.stringify(fakeWhisper(r, { dtw })));
    let last = 0;
    for (const g of d.segs) {
      assert.ok(g.s >= last - EPS && g.e >= g.s);
      let wl = g.s;
      for (const w of g.words) {
        assert.ok(w.s >= wl - EPS && w.e >= w.s - EPS && w.e <= g.e + EPS, 'слово внутри фразы и по порядку');
        assert.ok(!w.w.startsWith('['), 'служебный токен - не слово');
        wl = w.e;
      }
      assert.equal(g.words.map((w) => w.w.replace(/[.,?]$/, '')).join(' '), g.text.replace(/[.,?]/g, '').trim().replace(/\s+/g, ' ').split(' ').join(' '));
      last = g.e;
    }
  }
  assert.throws(() => S.parseWhisper('{}'), /bad-whisper/);
  assert.throws(() => S.parseWhisper('не json'));
});

test('whisper: фраза без токенов - одна фраза без слов; без времени - пропускается; DTW только у части слов - время по токенам', () => {
  const d = S.parseWhisper({ transcription: [{ offsets: { from: 0, to: 1000 }, text: ' Привет' }, { text: 'без времени' }, { offsets: { from: 1500, to: 3000 }, text: ' a b', tokens: [{ text: ' a', offsets: { from: 1600, to: 2000 }, t_dtw: 190 }, { text: ' b', offsets: { from: 2000, to: 2600 }, t_dtw: -1 }] }] });
  assert.equal(d.lang, 'auto');
  assert.equal(d.segs.length, 2);
  assert.deepEqual(d.segs[0].words, []);
  assert.deepEqual(d.segs[1].words, [{ w: 'a', s: 1.6, e: 2 }, { w: 'b', s: 2, e: 2.6 }]);
});

test('модель -> набор DTW: base, large-v3-turbo, квантованная; чужое имя - без DTW', () => {
  assert.equal(S.dtwPreset('C:/x/ggml-base.bin'), 'base');
  assert.equal(S.dtwPreset('ggml-large-v3-turbo.bin'), 'large.v3.turbo');
  assert.equal(S.dtwPreset('ggml-small.en-q5_1.bin'), 'small.en');
  assert.equal(S.dtwPreset('ggml-medium-q8_0.bin'), 'medium');
  assert.equal(S.dtwPreset('my-model.bin'), null);
  assert.equal(S.dtwPreset(''), null);
});

test('строки субтитров: каждая не длиннее 42 знаков (если слово не длиннее) и 6 с, по порядку, без нахлёста, все слова на месте', () => {
  const r = rng(1202);
  for (let k = 0; k < 300; k++) {
    const d = S.parseWhisper(fakeWhisper(r));
    const lines = S.linesOf(d.segs, { maxChars: 20 + Math.floor(r() * 30), maxDur: 2 + r() * 5 });
    let last = 0;
    for (const l of lines) {
      assert.ok(l.s >= last - EPS, 'по порядку, без нахлёста');
      assert.ok(l.e - l.s >= T.MIN_LEN - EPS);
      last = l.e;
    }
    // знаки у слов, а в тексте фразы их может не быть (короткая фраза идёт строкой целиком) - сверка без знаков
    const bare = (x) => x.replace(/[.,?]/g, '').replace(/\s+/g, ' ').trim();
    const all = d.segs.flatMap((g) => (g.words.length ? g.words.map((w) => w.w) : [g.text])).join(' ');
    assert.equal(bare(lines.map((l) => l.text).join(' ')), bare(all));
  }
  const words = Array.from({ length: 30 }, (_, i) => ({ w: `слово${i}`, s: i * 0.4, e: i * 0.4 + 0.3 }));
  const long = S.linesOf([{ s: 0, e: 12, text: words.map((w) => w.w).join(' '), words }]);
  assert.ok(long.length > 1);
  for (const l of long) { assert.ok(l.text.length <= S.LINE_CHARS, l.text); assert.ok(l.e - l.s <= S.LINE_DUR + EPS); }
  assert.equal(long[0].s, 0);
  assert.equal(long.at(-1).e, 12, 'края строк фразы - края фразы');
  // короткая фраза - одна строка с временем фразы
  assert.deepEqual(S.linesOf([{ s: 1, e: 2, text: 'Привет', words: [] }]), [{ s: 1, e: 2, text: 'Привет' }]);
  // длинная фраза без слов - одной строкой (резать не по чему)
  assert.equal(S.linesOf([{ s: 0, e: 9, text: 'а'.repeat(80), words: [] }]).length, 1);
});

test('строки: после точки строка заканчивается, если набрала половину длины', () => {
  const ws = ['Первое', 'предложение', 'тут.', 'Второе', 'идёт', 'дальше', 'и', 'длинное', 'очень'].map((w, i) => ({ w, s: i * 0.3, e: i * 0.3 + 0.25 }));
  const lines = S.linesOf([{ s: 0, e: 3, text: ws.map((w) => w.w).join(' '), words: ws }], { maxChars: 40, maxDur: 6 });
  assert.equal(lines[0].text, 'Первое предложение тут.');
});

test('SRT: туда и обратно - те же строки (время до мс), CRLF, BOM, точка вместо запятой, теги и пустые блоки', () => {
  const r = rng(1203);
  for (let k = 0; k < 200; k++) {
    let t = 0;
    const lines = Array.from({ length: 1 + Math.floor(r() * 10) }, () => { const s = t + r() * 100; t = s + 0.2 + r() * 5; return { s: Math.round(s * 1000) / 1000, e: Math.round(t * 1000) / 1000, text: r() < 0.3 ? 'две\nстроки' : `строка ${Math.floor(r() * 1000)}` }; });
    assert.deepEqual(S.parseSrt(S.toSrt(lines)), lines);
    assert.deepEqual(S.parseSrt('\uFEFF' + S.toSrt(lines).replace(/\n/g, '\r\n')), lines);
  }
  assert.equal(S.srtTime(3723.456), '01:02:03,456');
  assert.equal(S.srtTime(-1), '00:00:00,000');
  assert.deepEqual(S.parseSrt('1\n00:00:01.5 --> 00:00:02.25\n<i>Привет</i>\n\nмусор\n\n2\n00:00:05,000 --> 00:00:04,000\nназад\n\n3\n00:00:06,000 --> 00:00:07,000\n\n'), [{ s: 1.5, e: 2.25, text: 'Привет' }]);
});

// Звук: тишина и «речь» (тон) кусками
function signal(parts, sr = 16000) {
  const n = Math.round(parts.reduce((s, p) => s + p.d, 0) * sr);
  const a = new Float32Array(n);
  let i = 0;
  for (const p of parts) {
    const m = Math.round(p.d * sr);
    for (let j = 0; j < m && i < n; j++, i++) a[i] = p.loud ? p.loud * Math.sin((2 * Math.PI * 220 * j) / sr) : (p.noise || 0) * (((j * 7919) % 200) / 100 - 1);
  }
  return a;
}

test('тишина: куски тише самого громкого на 30 дБ и не короче min - на своих местах (±2 окна); всё тихое - нечего резать', () => {
  const r = rng(1204);
  for (let k = 0; k < 60; k++) {
    const parts = [];
    let t = 0;
    const want = [];
    for (let i = 0; i < 2 + Math.floor(r() * 5); i++) {
      // у самой границы min (0,6 с) окна громкости решают на волосок - таких длин не берём
      let d = 0.2 + r() * 1.5;
      if (d > 0.55 && d < 0.66) d += 0.12;
      const quiet = i % 2 === 1;
      parts.push({ d, loud: quiet ? 0 : 0.3 + r() * 0.6, noise: quiet ? 0.001 : 0 });
      if (quiet && d >= 0.6) want.push([t, t + d]);
      t += d;
    }
    const got = S.silences(signal(parts), 16000);
    assert.equal(got.length, want.length, JSON.stringify({ got, want }));
    got.forEach(([a, b], i) => { assert.ok(Math.abs(a - want[i][0]) <= 0.04 && Math.abs(b - want[i][1]) <= 0.04, JSON.stringify({ got, want })); });
  }
  assert.deepEqual(S.silences(new Float32Array(16000), 16000), []);
  assert.deepEqual(S.silences(new Float32Array(0), 16000), []);
  // тихая запись (громкое место -40 дБ): порог не ниже -60 дБ - паузы всё равно видны
  const q = S.silences(signal([{ d: 1, loud: 0.014 }, { d: 1, loud: 0 }, { d: 1, loud: 0.014 }]), 16000);
  assert.equal(q.length, 1);
});

test('что вырезать: паузы без краёв (воздух keep), начало и конец - до края; «эээ» - словом; по порядку, без нахлёста, не короче 0,2 с', () => {
  const speech = { segs: [{ s: 1, e: 3, text: 'эээ привет', words: [{ w: 'Эээ...', s: 1, e: 1.5 }, { w: 'привет', s: 1.5, e: 3 }] }, { s: 5, e: 6, text: 'um ok', words: [{ w: 'Umm', s: 5, e: 5.1 }, { w: 'ok', s: 5.1, e: 6 }] }], sil: [[0, 1], [3, 5], [6, 6.3], [6.5, 8]] };
  assert.deepEqual(S.cutRanges(speech, { pauses: true }, 8), [[0, 0.85], [3.15, 4.85], [6.65, 8]]);
  assert.deepEqual(S.cutRanges(speech, { pauses: false, fillers: true }, 8), [[1, 1.5]], '«Umm» 0,1 с - короче 0,2 с, не режется');
  assert.deepEqual(S.cutRanges(speech, { pauses: true, fillers: true }, 8), [[0, 0.85], [1, 1.5], [3.15, 4.85], [6.65, 8]]);
  assert.deepEqual(S.cutRanges(null, { pauses: true, fillers: true }, 8), []);
  const r = rng(1205);
  for (let k = 0; k < 300; k++) {
    const dur = 5 + r() * 60;
    const sil = [];
    for (let t = r(); t < dur; t += 0.3 + r() * 4) { const b = Math.min(dur, t + r() * 3); sil.push([t, b]); t = b; }
    const out = S.cutRanges({ segs: [], sil }, { pauses: true, min: r(), keep: r() * 0.3 }, dur);
    let last = -1;
    for (const [a, b] of out) { assert.ok(a > last && b - a >= S.CUT_MIN - EPS && a >= 0 && b <= dur + EPS); last = b; }
  }
});

test('«эээ»: повторы букв и знаки не важны; обычные слова - не «эээ»', () => {
  for (const w of ['э', 'Эээ', 'эээ...', 'Ммм', 'хмм', 'um', 'Ummm,', 'uh', 'Erm', 'hmm']) assert.ok(S.isFiller(w), w);
  for (const w of ['это', 'мама', 'а', 'ну', 'and', 'umbrella', 'hello', '']) assert.ok(!S.isFiller(w), w);
  assert.equal(S.fillerKey('Ээээ!!'), 'э');
});

test('куски: слияние соседних (зазор до 0,05 с), обрезка по [0, dur], короткие уходят', () => {
  assert.deepEqual(S.mergeRanges([[2, 3], [1, 2.03], [-1, 0.5], [9, 12], [5, 5.1]], 10), [[0, 0.5], [1, 3], [9, 10]]);
  assert.equal(S.mapTime(5, [[1, 2], [3, 4]]), 3);
  assert.equal(S.mapTime(1.5, [[1, 2]]), 1, 'момент внутри куска - на месте разреза');
  assert.equal(S.mapTime(0.5, [[1, 2]]), 0.5);
});

function project(r, { trans = true } = {}) {
  let p = T.newProject();
  const n = 1 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    p = T.addClip(p, { src: `f${i}`, name: `f${i}`, kind: r() < 0.15 ? 'image' : 'video', dur: 2 + r() * 12 });
    const c = p.video.at(-1);
    if (r() < 0.4) p = T.setSpeed(p, c.id, 0.5 + r() * 2);
    if (trans && r() < 0.3) p = T.setTransition(p, c.id, 'fade', r());
  }
  for (let i = 0; i < Math.floor(r() * 4); i++) { const s = r() * T.videoDuration(p); p = T.addText(p, { text: `t${i}`, start: s, end: s + 0.3 + r() * 3 }); }
  return p;
}
const frameKey = (f) => (f ? `${f.a.id}|${f.a.src}|${Math.round(f.aT * 100) / 100}` : null);

test('вырезать со сдвигом: длина уменьшается ровно на ушедшие куски; кадр каждого оставшегося момента - тот же (клип и время исходника)', () => {
  const r = rng(1206);
  let cutAny = 0;
  for (let k = 0; k < 250; k++) {
    const p = project(r, { trans: k % 2 === 0 });
    const vd = T.videoDuration(p);
    const raw = [];
    for (let i = 0; i < 1 + Math.floor(r() * 4); i++) { const a = r() * vd; raw.push([a, a + 0.2 + r() * 2]); }
    const { project: q, removed } = S.removeRanges(p, raw);
    const cut = removed.reduce((s, [a, b]) => s + (b - a), 0);
    assert.ok(Math.abs(T.videoDuration(q) - (vd - cut)) < 1e-3, 'длина = было - вырезано');
    if (removed.length) cutAny += 1;
    let last = -1;
    for (const [a, b] of removed) { assert.ok(a > last - EPS && b > a); last = b; }
    // оставшиеся моменты (не у краёв кусков и не в переходах) показывают тот же кадр
    for (let j = 0; j < 30; j++) {
      const t = r() * vd;
      if (removed.some(([a, b]) => t > a - 0.02 && t < b + 0.02)) continue;
      const f = T.frameAt(p, t);
      if (!f || f.b) continue;
      const g = T.frameAt(q, S.mapTime(t, removed));
      if (!g || g.b) continue;
      assert.equal(g.a.src, f.a.src);
      assert.ok(Math.abs(g.aT - f.aT) < 0.02, `t=${t} ${frameKey(f)} -> ${frameKey(g)}`);
    }
    // подписи: внутри куска - ушли, остальные сдвинуты по обоим краям
    for (const x of q.text) assert.ok(x.end - x.start >= T.MIN_LEN - EPS);
  }
  assert.ok(cutAny > 150, `вырезалось в ${cutAny} из 250`);
});

test('вырезать: ничего не попало - тот же проект; главная заперта - тот же; запертая дорожка подписей стоит на месте', () => {
  let p = T.newProject();
  p = T.addClip(p, { src: 'a', name: 'a', dur: 10 });
  p = T.addText(p, { text: 'x', start: 6, end: 8 });
  assert.equal(S.removeRanges(p, []).project, p);
  assert.equal(S.removeRanges(p, [[20, 30]]).project, p);
  const locked = setTrack(p, 'main', { locked: true });
  assert.equal(S.removeRanges(locked, [[1, 2]]).project, locked);
  const tl = setTrack(p, p.text[0].track, { locked: true });
  const r = S.removeRanges(tl, [[1, 3]]);
  assert.deepEqual(r.removed, [[1, 3]]);
  assert.equal(r.project.text[0].start, 6, 'запертая подпись не едет');
  const r2 = S.removeRanges(p, [[1, 3]]);
  assert.equal(r2.project.text[0].start, 4);
  assert.equal(r2.project.text[0].end, 6);
  // подпись поперёк куска укорачивается, подпись внутри уходит
  const p3 = T.addText(T.addText(p, { text: 'поперёк', start: 0.5, end: 2.5 }), { text: 'внутри', start: 1.2, end: 1.8 });
  const r3 = S.removeRanges(p3, [[1, 2]]).project;
  assert.deepEqual(r3.text.map((x) => [x.text, x.start, x.end]), [['x', 5, 7], ['поперёк', 0.5, 1.5]]);
});

test('речь после вырезания: слова внутри кусков уходят, остальные сдвинуты; фраза без слов уходит; тишина сдвинута; отпечаток - новый', () => {
  let p = T.newProject();
  p = T.addClip(p, { src: 'a', name: 'a', dur: 10 });
  p = S.setSpeech(p, { lang: 'ru', model: 'ggml-base.bin', segs: [{ s: 0.5, e: 2, text: 'эээ привет', words: [{ w: 'эээ', s: 0.5, e: 1 }, { w: 'привет', s: 1, e: 2 }] }, { s: 4, e: 5, text: 'пока', words: [{ w: 'пока', s: 4, e: 5 }] }, { s: 6, e: 7, text: 'без слов', words: [] }], sil: [[2, 4], [5, 6], [7, 10]] });
  assert.ok(S.speechFresh(p));
  const { project: q, removed } = S.removeRanges(p, [[0.5, 1], [2.15, 3.85], [6, 7]]);
  assert.deepEqual(removed, [[0.5, 1], [2.15, 3.85], [6, 7]]);
  assert.deepEqual(q.speech.segs.map((g) => [g.text, g.s, g.e]), [['привет', 0.5, 1.5], ['пока', 1.8, 2.8]]);
  assert.deepEqual(q.speech.sil, [[1.5, 1.8], [2.8, 3.8], [3.8, 6.8]].filter(([a, b]) => b - a > 0.05));
  assert.ok(S.speechFresh(q), 'после своего вырезания речь не устарела');
  // клип подвинули руками - речь устарела
  const moved = T.trimClip(q, q.video[0].id, 0.3, q.video[0].out);
  assert.ok(!S.speechFresh(moved));
  assert.ok(!S.speechFresh(T.newProject()));
  // устаревшая речь при вырезании не трогается и свежей не становится
  const cut2 = S.removeRanges(moved, [[1, 1.5]]).project;
  assert.deepEqual(cut2.speech, moved.speech);
  assert.ok(!S.speechFresh(cut2));
});

test('речь в файле проекта: сохранить - открыть = то же, отпечаток совпадает (id клипов при открытии новые); битая речь - без поля', () => {
  const r = rng(1207);
  for (let k = 0; k < 60; k++) {
    let p = project(r);
    const d = S.parseWhisper(fakeWhisper(r));
    p = S.setSpeech(p, { ...d, model: 'ggml-base.bin', sil: [[0, 0.5], [3, 4]] });
    const back = T.loadProject(T.saveProject(p));
    assert.deepEqual(back.speech, p.speech);
    assert.ok(S.speechFresh(back));
  }
  let p = T.addClip(T.newProject(), { src: 'a', name: 'a', dur: 5 });
  const json = JSON.parse(T.saveProject(p));
  for (const bad of [null, 5, 'x', { segs: 'нет' }]) assert.equal(T.loadProject({ ...json, speech: bad }).speech, undefined);
  const c = cleanSpeech({ lang: 'Русский', model: 'a/b..\\c.bin', segs: [{ s: 2, e: 1, text: '', words: [{ w: 'a', s: 5, e: 0.5 }, { w: '  ', s: 1, e: 2 }, null] }, { s: 'x', e: 1 }, { s: 0, e: 1, text: '  ' }], sil: [[2, 1], [1, 2], [1.5, 3], 'x'] });
  assert.equal(c.lang, 'auto');
  assert.equal(c.model, 'ab..c.bin');
  assert.deepEqual(c.segs, [{ s: 2, e: 2, text: 'a', words: [{ w: 'a', s: 2, e: 2 }] }]);
  assert.deepEqual(c.sil, [[1, 2], [2, 3]]);
  assert.equal(c.stamp, '');
  p = S.setSpeech(p, { segs: 'битое' });
  assert.equal(p.speech, undefined);
});

test('субтитры: новая дорожка подписей, строка = подпись со стилем «Субтитры» на своём времени; прочее не тронуто; отмена одним шагом', () => {
  const r = rng(1208);
  for (let k = 0; k < 100; k++) {
    const p = project(r);
    const lines = S.linesOf(S.parseWhisper(fakeWhisper(r)).segs);
    const q = S.addSubtitles(p, lines);
    assert.equal(q.tracks.length, p.tracks.length + 1);
    const tid = q.tracks.at(-1).id;
    assert.equal(q.tracks.at(-1).kind, 'text');
    const subs = q.text.filter((x) => x.track === tid);
    assert.deepEqual(subs.map((x) => [x.text, x.start, x.end]), lines.map((l) => [l.text, Math.max(0, l.s), Math.max(l.s + T.MIN_LEN, l.e)]));
    for (const x of subs) { assert.equal(x.font, 'sans'); assert.equal(x.bg.color, '#000000'); }
    assert.deepEqual(q.text.filter((x) => x.track !== tid), p.text);
    assert.deepEqual(q.video, p.video);
    assert.deepEqual(S.linesOfTrack(q, tid), subs.map((x) => ({ s: x.start, e: x.end, text: x.text })));
    const h = T.commit(T.createHistory(p), q);
    assert.equal(T.undo(h).present, p);
  }
  const p = T.newProject();
  assert.equal(S.addSubtitles(p, []), p);
  assert.equal(S.linesOfTrack(p).length, 0);
  assert.deepEqual(S.phraseRange({ s: 1, e: 2 }), [1, 2]);
});

// 12.12 (мутанты mut-e12): точечные законы краёв
test('края: фразы whisper внахлёст - не внахлёст; длинная по времени фраза - строки не дольше 6 с; строки не внахлёст', () => {
  const j = { transcription: [
    { offsets: { from: 0, to: 2000 }, text: ' one two', tokens: [{ text: ' one', offsets: { from: 0, to: 900 } }, { text: ' two', offsets: { from: 900, to: 2000 } }] },
    { offsets: { from: 1500, to: 3000 }, text: ' three', tokens: [{ text: ' three', offsets: { from: 1500, to: 3000 } }] },
  ] };
  const { segs } = S.parseWhisper(j);
  assert.ok(segs[1].s >= segs[0].e - EPS, `фразы внахлёст ${segs[0].e} > ${segs[1].s}`);
  // 3 коротких слова на 15 с: по знакам влезает в строку, по времени - нет
  const slow = [{ s: 0, e: 15, text: 'a b c', words: [{ w: 'a', s: 0, e: 1 }, { w: 'b', s: 7, e: 8 }, { w: 'c', s: 14, e: 15 }] }];
  const lines = S.linesOf(slow);
  assert.ok(lines.length >= 2);
  for (const l of lines.slice(1, -1)) assert.ok(l.e - l.s <= S.LINE_DUR + EPS);
  assert.ok(lines.every((l) => l.text.split(' ').length < 3), 'фраза разрезана по времени');
  const over = S.linesOf([{ s: 0, e: 2, text: 'x', words: [] }, { s: 1, e: 3, text: 'y', words: [] }]);
  assert.ok(over[1].s >= over[0].e - EPS, 'строки не внахлёст');
});

test('края: тишина - и по отношению к громкому (-30 дБ), и не громче пола (-60 дБ); длинное «эээ» (дольше 1,2 с) не режется', () => {
  const sr = 1000;
  const tone = (n, a) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(i));
  const join = (...xs) => { const o = new Float32Array(xs.reduce((s, x) => s + x.length, 0)); let k = 0; for (const x of xs) { o.set(x, k); k += x.length; } return o; };
  // громко 1 с, -40 дБ (тише громкого на 40, но громче пола) 1 с, громко 1 с: тишина по отношению
  const rel = S.silences(join(tone(1000, 1), tone(1000, 0.01), tone(1000, 1)), sr);
  assert.equal(rel.length, 1);
  assert.ok(Math.abs(rel[0][0] - 1) < 0.05 && Math.abs(rel[0][1] - 2) < 0.05);
  // тихая запись: громкое -50 дБ, «тише на 30» = -80 - ниже пола; кусок -65 дБ тише пола -60 - тишина по полу
  const quiet = S.silences(join(tone(1000, 0.0045), tone(1000, 0.0008), tone(1000, 0.0045)), sr);
  assert.equal(quiet.length, 1, JSON.stringify(quiet));
  const speech = { segs: [{ s: 0, e: 5, text: 'эээ', words: [{ w: 'эээ', s: 1, e: 1 + S.FILLER_MAX + 0.5 }, { w: 'мм', s: 3, e: 3.4 }] }], sil: [] };
  const r = S.cutRanges(speech, { pauses: false, fillers: true });
  assert.deepEqual(r, [[3, 3.4]]);
});

test('края: отпечаток раскладки без id (открытие проекта даёт новые id) и меняется от обрезки начала; слово не выходит за фразу', () => {
  let p = T.newProject();
  p = T.addClip(p, { src: 'a', dur: 10 });
  p = T.addClip(p, { src: 'b', dur: 10 });
  const st = S.layoutStamp(p);
  const renum = { ...p, video: p.video.map((c, i) => ({ ...c, id: 100 + i })) };
  assert.equal(S.layoutStamp(renum), st, 'новые id - тот же отпечаток');
  const trimmed = T.trimClip(p, p.video[1].id, 2, 10);
  const shifted = { ...trimmed, video: trimmed.video.map((c, i) => (i === 1 ? { ...c, in: 0, out: 8 } : c)) };
  assert.notEqual(S.layoutStamp(trimmed), S.layoutStamp(shifted), 'тот же размер, другое начало исходника - другой отпечаток');
  const sp = cleanSpeech({ lang: 'ru', segs: [{ s: 1, e: 2, text: 'да', words: [{ w: 'да', s: 1.5, e: 9 }] }], sil: [] });
  assert.ok(sp.segs[0].words[0].e <= sp.segs[0].e + EPS, 'слово кончается внутри фразы');
});
