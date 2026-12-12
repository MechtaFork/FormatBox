// Законы этапа 12 (ПК): поиск whisper-cli и моделей, сохранённый путь, чтение WAV, аргументы (DTW у известной модели),
// ход из вывода; настоящий whisper.cpp (если есть: FORMATBOX_WHISPER или whisper-cli в PATH) распознаёт речь монтажа
// во времени шкалы, тишина - на месте паузы, остановка - «canceled».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findWhisper, checkWhisper, modelDirs, listModels, loadSaved, saveSaved, readWav16, whisperArgs, parseWhisperProgress, transcribe, analyzePauses } from '../../electron/backend/whisper.js';
import { findFfmpeg } from '../../electron/backend/ffmpeg.js';
import * as T from '../../web/core/timeline.js';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');
const tmpDir = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const big = (file, mb) => { const fd = fs.openSync(file, 'w'); fs.ftruncateSync(fd, Math.round(mb * 1024 * 1024)); fs.closeSync(fd); };

test('модели: только ggml-*.bin больше 1 МБ, одно имя - из первой папки, от лёгкой к тяжёлой; нет папки - не беда', () => {
  const a = tmpDir('fb-m1-'), b = tmpDir('fb-m2-');
  try {
    big(path.join(a, 'ggml-large-v3-turbo.bin'), 1.2);   // по имени она после base, по размеру - раньше
    big(path.join(a, 'ggml-base.bin'), 3);
    big(path.join(b, 'GGML-BASE.bin'), 2);
    big(path.join(b, 'ggml-tiny.bin'), 0.5);
    big(path.join(b, 'model.bin'), 2);
    fs.mkdirSync(path.join(b, 'ggml-dir.bin'));
    const list = listModels([path.join(a, 'нет'), a, b]);
    assert.deepEqual(list.map((m) => m.name), ['ggml-large-v3-turbo.bin', 'ggml-base.bin']);
    assert.equal(list[1].path, path.join(a, 'ggml-base.bin'));
    assert.deepEqual(listModels([]), []);
  } finally { fs.rmSync(a, { recursive: true, force: true }); fs.rmSync(b, { recursive: true, force: true }); }
});

test('папки моделей: своя переменная, ~/.cache/whisper, папка настроек, рядом с программой; без программы - без её папок', () => {
  const d = modelDirs({ env: { FORMATBOX_WHISPER_MODELS: 'X:/m' }, userData: 'U:/fb', bin: 'C:/w/bin/whisper-cli.exe' });
  assert.equal(d[0], 'X:/m');
  assert.equal(d[1], path.join(os.homedir(), '.cache', 'whisper'));
  assert.ok(d.includes(path.join('U:/fb', 'models')));
  assert.ok(d.includes(path.dirname('C:/w/bin/whisper-cli.exe')));
  assert.ok(d.includes(path.join('C:/w/bin', '..', 'models')));
  assert.equal(modelDirs({ env: {}, bin: 'whisper-cli' }).length, 1);
});

test('сохранённый путь: записать - прочитать то же; битый или чужой файл - как нет', () => {
  const d = tmpDir('fb-ws-');
  try {
    const f = path.join(d, 'sub', 'whisper.json');
    assert.equal(loadSaved(f), null);
    saveSaved(f, 'C:/w/whisper-cli.exe');
    assert.equal(loadSaved(f), 'C:/w/whisper-cli.exe');
    fs.writeFileSync(f, '{битое');
    assert.equal(loadSaved(f), null);
    fs.writeFileSync(f, '{"bin": 5}');
    assert.equal(loadSaved(f), null);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

function wav(samples, { ch = 1, extra = false } = {}) {
  const data = Buffer.alloc(samples.length * 2 * ch);
  samples.forEach((v, i) => { for (let c = 0; c < ch; c++) data.writeInt16LE(Math.round(v * 32767) * (c ? -1 : 1), (i * ch + c) * 2); });
  const fmt = Buffer.alloc(24);
  fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(ch, 10); fmt.writeUInt32LE(16000, 12);
  const list = extra ? Buffer.concat([Buffer.from('LIST'), Buffer.from([3, 0, 0, 0]), Buffer.from('abc'), Buffer.from([0])]) : Buffer.alloc(0);
  const head = Buffer.alloc(12); head.write('RIFF', 0); head.write('WAVE', 8);
  const dh = Buffer.alloc(8); dh.write('data', 0); dh.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, fmt, list, dh, data]);
}

test('WAV 16 бит: первый канал, нечётный кусок пропускается; без data - ошибка', () => {
  const s = [0, 0.5, -0.5, 0.25];
  const a = readWav16(wav(s));
  assert.deepEqual([...a].map((v) => Math.round(v * 100) / 100), s);
  const b = readWav16(wav(s, { ch: 2, extra: true }));
  assert.deepEqual([...b].map((v) => Math.round(v * 100) / 100), s);
  assert.throws(() => readWav16(Buffer.from('RIFF0000WAVEjunk')), /bad-wav/);
});

test('аргументы whisper-cli: модель, файл, язык из списка (чужой -> auto), JSON и ход; DTW только у известной модели', () => {
  const a = whisperArgs({ model: 'C:/m/ggml-base.bin', wav: 'x.wav', lang: 'ru', out: 'o', threads: 4 });
  assert.deepEqual(a.slice(0, 6), ['-m', 'C:/m/ggml-base.bin', '-f', 'x.wav', '-l', 'ru']);
  assert.ok(a.includes('-ojf') && a.includes('-pp'));
  assert.deepEqual(a.slice(-3), ['-dtw', 'base', '-nfa']);
  const b = whisperArgs({ model: 'C:/m/ggml-my.bin', wav: 'x.wav', lang: 'rm -rf', out: 'o', threads: 2 });
  assert.equal(b[5], 'auto');
  assert.ok(!b.includes('-dtw'));
  assert.equal(parseWhisperProgress('whisper_print_progress_callback: progress =  5%\n... progress = 45%'), 0.45);
  assert.equal(parseWhisperProgress('ничего'), null);
});

test('проверка программы: пусто или не whisper - null; поиск без программы - null', async () => {
  assert.equal(await checkWhisper(''), null);
  assert.equal(await checkWhisper(process.execPath), null);
  assert.equal(await findWhisper({ env: { PATH: '' }, saved: process.execPath }), null);
});

test('распознавание без программы или модели - понятная ошибка, ничего не запускается', async () => {
  await assert.rejects(transcribe({ whisper: null, ffBin: 'ffmpeg', models: [] }, {}, { model: 'x' }), /no-whisper/);
  await assert.rejects(transcribe({ whisper: { bin: 'w' }, ffBin: 'ffmpeg', models: [{ name: 'ggml-base.bin', path: 'p' }] }, {}, { model: 'ggml-tiny.bin' }), /no-model/);
});

// Проект: один клип speech.mp4 («Hello world.» 0,1-0,9 с - тишина - «The quick brown fox...» с 4,2 с)
function speechProject() {
  let p = T.newProject();
  p = T.addClip(p, { src: 's', name: 'speech.mp4', kind: 'video', dur: 7.48 });
  return { project: T.saveProject(p), sources: { video: [path.join(FIX, 'speech.mp4')], overlay: [], audio: [], bg: null } };
}

const ff = await findFfmpeg();
test('тишина монтажа (только ffmpeg): пауза между фразами ~0,9-4,2 с найдена (по громкости: «Hello world.» кончается на 0,9 с)', { skip: ff ? false : 'ffmpeg not installed', timeout: 120000 }, async () => {
  const { sil } = await analyzePauses(ff.bin, speechProject());
  const gap = sil.find(([a, b]) => b - a > 1.5);
  assert.ok(gap, JSON.stringify(sil));
  assert.ok(gap[0] > 0.75 && gap[0] < 1.05 && gap[1] > 4.05 && gap[1] < 4.4, JSON.stringify(sil));
});

const wh = await findWhisper();
const models = listModels(modelDirs({ bin: wh?.bin }));
const base = models.find((m) => m.name.toLowerCase() === 'ggml-base.bin');
test('настоящий whisper.cpp: речь монтажа - английский, слова на месте, вторая фраза после паузы; тишина есть; остановка - canceled', { skip: ff && wh && base ? false : 'whisper.cpp or ggml-base.bin not found', timeout: 300000 }, async () => {
  const r = await transcribe({ whisper: wh, ffBin: ff.bin, models }, speechProject(), { model: base.name, lang: 'auto', threads: 4 });
  assert.equal(r.lang, 'en');
  assert.equal(r.model, 'ggml-base.bin');
  const text = r.segs.map((g) => g.text).join(' ').toLowerCase();
  assert.match(text, /hello world/);
  assert.match(text, /quick brown fox/);
  const fox = r.segs.find((g) => /fox/i.test(g.text));
  assert.ok(fox.s > 3.5 && fox.s < 4.6, `вторая фраза после паузы: ${fox.s}`);
  assert.ok(r.sil.some(([a, b]) => b - a > 1.5));
  const ctl = new AbortController();
  // стоп посреди самого whisper-cli (ход > 0,15 - звук уже готов), а не на ffmpeg
  let seen = 0;
  const p = transcribe({ whisper: wh, ffBin: ff.bin, models }, speechProject(), { model: base.name }, { signal: ctl.signal, progress: (v) => { seen = v; if (v > 0.16) ctl.abort(); } });
  await assert.rejects(p, /canceled/);
  assert.ok(seen > 0.15, `стоп на whisper-cli: ход ${seen}`);
});
